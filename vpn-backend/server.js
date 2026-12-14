'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');

const AuthController = require('./controllers/authController');
const ServerController = require('./controllers/serverController');
const PeerController = require('./controllers/peerController');

class NoraVPNBackend {
  constructor(options = {}) {
    this.port = Number(options.port || process.env.PORT || 4000);
    this.host = options.host || '127.0.0.1'; // Secure local binding by default
    this.dataDir = options.dataDir || process.env.NORA_VPN_DATA_DIR || (process.env.NORA_DATA_DIR ? path.join(process.env.NORA_DATA_DIR, 'vpn-backend') : path.join(__dirname, 'data'));
    this.dbPath = path.join(this.dataDir, 'db.json');
    this.defaultServersPath = path.join(__dirname, 'config', 'default-servers.json');

    this.initDatabase();

    this.authController = new AuthController(this.db, options.secretKey);
    this.serverController = new ServerController(this.db);
    this.peerController = new PeerController(this.db);

    this.server = null;
  }

  initDatabase() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }

    if (fs.existsSync(this.dbPath)) {
      try {
        const raw = fs.readFileSync(this.dbPath, 'utf8');
        this.db = JSON.parse(raw);
      } catch (err) {
        console.error('[NORA-VPN-BACKEND] Failed reading existing db.json, creating new', err);
        this.db = null;
      }
    }

    if (!this.db || !Array.isArray(this.db.servers)) {
      let defaultServers = [];
      if (fs.existsSync(this.defaultServersPath)) {
        try {
          defaultServers = JSON.parse(fs.readFileSync(this.defaultServersPath, 'utf8'));
        } catch {
          defaultServers = [];
        }
      }
      this.db = {
        users: [],
        servers: defaultServers,
        peers: [],
        settings: {
          killSwitchDefault: true,
          dnsResolvers: ['1.1.1.1', '1.0.0.1'],
          version: '1.0.0'
        }
      };
      this.saveDatabase();
    }

    // Attach save helper to db object
    this.db.save = () => this.saveDatabase();

    // Ensure default admin user exists if no users
    if (this.db.users.length === 0) {
      const auth = new AuthController(this.db);
      // Default initial admin (can be updated from UI)
      auth.register('admin', 'NoraAdmin2026!Secure', 'admin');
    }
  }

  saveDatabase() {
    try {
      const cleanDb = {
        users: this.db.users,
        servers: this.db.servers,
        peers: this.db.peers,
        settings: this.db.settings
      };
      fs.writeFileSync(this.dbPath, JSON.stringify(cleanDb, null, 2), 'utf8');
    } catch (err) {
      console.error('[NORA-VPN-BACKEND] Error saving database:', err);
    }
  }

  sendJson(res, statusCode, data) {
    const json = JSON.stringify(data);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(json),
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end(json);
  }

  parseBody(req) {
    return new Promise((resolve, reject) => {
      let body = '';
      req.on('data', chunk => {
        body += chunk.toString();
        if (body.length > 1e6) { // 1MB limit
          req.connection.destroy();
          reject(new Error('Payload too large'));
        }
      });
      req.on('end', () => {
        if (!body) return resolve({});
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(new Error('Invalid JSON format in request body'));
        }
      });
      req.on('error', reject);
    });
  }

  authenticateRequest(req, requireAdmin = false) {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const token = authHeader.slice(7).trim();
    const decoded = this.authController.verifyToken(token);
    if (!decoded) return null;
    if (requireAdmin && decoded.role !== 'admin') return null;
    return decoded;
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer(async (req, res) => {
        // Handle CORS Preflight
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Max-Age': '86400'
          });
          return res.end();
        }

        const parsedUrl = url.parse(req.url, true);
        const pathname = parsedUrl.pathname;
        const method = req.method.toUpperCase();

        try {
          // --- Health Check ---
          if (pathname === '/health' && method === 'GET') {
            return this.sendJson(res, 200, {
              status: 'ok',
              service: 'NORA VPN Backend',
              version: '1.0.0',
              uptime: process.uptime(),
              timestamp: new Date().toISOString()
            });
          }

          // --- Authentication Routes ---
          if (pathname === '/api/auth/register' && method === 'POST') {
            const body = await this.parseBody(req);
            const result = this.authController.register(body.username, body.password);
            return this.sendJson(res, 201, result);
          }

          if (pathname === '/api/auth/login' && method === 'POST') {
            const body = await this.parseBody(req);
            const result = this.authController.login(body.username, body.password);
            return this.sendJson(res, 200, result);
          }

          if (pathname === '/api/auth/me' && method === 'GET') {
            const user = this.authenticateRequest(req);
            if (!user) return this.sendJson(res, 401, { error: 'Unauthorized or token expired' });
            return this.sendJson(res, 200, { user });
          }

          // --- Client Server Routes ---
          if (pathname === '/api/servers' && method === 'GET') {
            const filter = {
              country: parsedUrl.query.country,
              onlineOnly: parsedUrl.query.online === 'true'
            };
            const servers = this.serverController.getServers(filter);
            return this.sendJson(res, 200, { count: servers.length, servers });
          }

          if (pathname.startsWith('/api/servers/') && !pathname.endsWith('/health') && method === 'GET') {
            const id = pathname.replace('/api/servers/', '');
            const server = this.serverController.getServerById(id);
            if (!server) return this.sendJson(res, 404, { error: 'Server not found' });
            return this.sendJson(res, 200, { server });
          }

          if (pathname.startsWith('/api/servers/') && pathname.endsWith('/health') && method === 'POST') {
            const id = pathname.replace('/api/servers/', '').replace('/health', '');
            const health = await this.serverController.checkHealth(id);
            return this.sendJson(res, 200, { serverId: id, health });
          }

          // --- Live Proxy Discovery Endpoint ---
          if (pathname === '/api/live-proxies' && method === 'GET') {
            const country = (parsedUrl.query.country || 'US').toLowerCase();
            const protocol = (parsedUrl.query.protocol || 'socks5').toLowerCase();
            const url = `https://api.proxyscrape.com/v2/?request=displayproxies&protocol=${protocol}&timeout=5000&country=${country}&ssl=all&anonymity=all`;

            const proxies = await new Promise((resolve) => {
              const apiReq = https.get(url, { timeout: 5000 }, (apiRes) => {
                let data = '';
                apiRes.on('data', chunk => { data += chunk; });
                apiRes.on('end', () => {
                  const list = data.split(/\r?\n/)
                    .map(s => s.trim())
                    .filter(s => s && s.includes(':'))
                    .map(line => {
                      const [host, port] = line.split(':');
                      return { host, port: Number(port), protocol };
                    });
                  resolve(list);
                });
              });
              apiReq.on('error', () => resolve([]));
              apiReq.on('timeout', () => { apiReq.destroy(); resolve([]); });
            });

            return this.sendJson(res, 200, { count: proxies.length, country, protocol, proxies });
          }

          // --- WireGuard Peer Registration ---
          if (pathname === '/api/peer/register' && method === 'POST') {
            const body = await this.parseBody(req);
            const user = this.authenticateRequest(req);
            const result = this.peerController.registerPeer(
              user ? user.id : 'anon',
              body.serverId,
              body.clientPublicKey
            );
            return this.sendJson(res, 200, result);
          }

          if (pathname === '/api/peer/deregister' && method === 'POST') {
            const body = await this.parseBody(req);
            const result = this.peerController.deregisterPeer(body.clientPublicKey);
            return this.sendJson(res, 200, result);
          }

          // --- Admin Management Routes (Protected) ---
          if (pathname.startsWith('/api/admin/')) {
            const admin = this.authenticateRequest(req, true);
            if (!admin) {
              return this.sendJson(res, 403, { error: 'Forbidden: Admin access required' });
            }

            if (pathname === '/api/admin/servers' && method === 'GET') {
              return this.sendJson(res, 200, { servers: this.db.servers });
            }

            if (pathname === '/api/admin/servers' && method === 'POST') {
              const body = await this.parseBody(req);
              const created = this.serverController.addServer(body);
              return this.sendJson(res, 201, { success: true, server: created });
            }

            if (pathname.startsWith('/api/admin/servers/') && method === 'PUT') {
              const id = pathname.replace('/api/admin/servers/', '');
              const body = await this.parseBody(req);
              const updated = this.serverController.updateServer(id, body);
              return this.sendJson(res, 200, { success: true, server: updated });
            }

            if (pathname.startsWith('/api/admin/servers/') && method === 'DELETE') {
              const id = pathname.replace('/api/admin/servers/', '');
              const deleted = this.serverController.deleteServer(id);
              return this.sendJson(res, 200, { success: true, server: deleted });
            }

            if (pathname === '/api/admin/sessions' && method === 'GET') {
              const sessions = this.peerController.getActiveSessions();
              return this.sendJson(res, 200, { count: sessions.length, sessions });
            }

            if (pathname === '/api/admin/stats' && method === 'GET') {
              const servers = this.db.servers;
              const onlineCount = servers.filter(s => s.status === 'online').length;
              const configuredCount = servers.filter(s => s.status === 'configured').length;
              const awaitingCount = servers.filter(s => s.status === 'awaiting_configuration').length;
              const sessions = this.peerController.getActiveSessions().length;

              return this.sendJson(res, 200, {
                totalServers: servers.length,
                onlineServers: onlineCount,
                configuredServers: configuredCount,
                awaitingConfiguration: awaitingCount,
                activeSessions: sessions,
                totalUsers: this.db.users.length
              });
            }
          }

          // Default 404
          this.sendJson(res, 404, { error: `Endpoint ${pathname} not found` });
        } catch (err) {
          console.error('[NORA-VPN-BACKEND] Request error:', err);
          this.sendJson(res, 400, { error: err.message || 'Server error' });
        }
      });

      this.server.listen(this.port, this.host, () => {
        console.log(`[NORA-VPN-BACKEND] Service running at http://${this.host}:${this.port}`);
        resolve({ port: this.port, host: this.host });
      });

      this.server.on('error', reject);
    });
  }

  stop() {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          this.server = null;
          resolve();
        });
      } else {
        resolve();
      }
    });
  }
}

// CLI runner if executed directly
if (require.main === module) {
  const backend = new NoraVPNBackend();
  backend.start().catch(err => {
    console.error('Failed to start Nora VPN Backend:', err);
    process.exit(1);
  });
}

module.exports = NoraVPNBackend;
