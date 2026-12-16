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
    this._nodeCache = new Map();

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
    } else if (fs.existsSync(this.defaultServersPath)) {
      try {
        const defaults = JSON.parse(fs.readFileSync(this.defaultServersPath, 'utf8'));
        const existingIds = new Set(this.db.servers.map(s => s.id));
        let added = false;
        for (const srv of defaults) {
          if (srv && srv.id && !existingIds.has(srv.id)) {
            this.db.servers.push(srv);
            added = true;
          }
        }
        if (added) this.saveDatabase();
      } catch (_) {}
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

          // --- Live Proxy Discovery & Pre-Warm Endpoint ---
          if ((pathname === '/api/live-proxies' || pathname === '/api/resolve-node' || pathname === '/api/prewarm') && method === 'GET') {
            const net = require('net');
            const serverId = (parsedUrl.query.serverId || '').toLowerCase();
            let country = (parsedUrl.query.country || '').toUpperCase();
            if (!country && serverId) {
              if (serverId.includes('auto')) {
                country = 'ALL';
              } else {
                const matched = this.serverController.getServerById(serverId);
                country = (matched && matched.countryCode) ? matched.countryCode.toUpperCase() : serverId.slice(0, 2).toUpperCase().replace('UK', 'GB');
              }
            }
            if (!country || country === 'AUTO') country = 'ALL';
            const isAll = country === 'ALL';
            const protocol = (parsedUrl.query.protocol || 'all').toLowerCase();

            const fetchJsonOrText = (targetUrl, timeout = 4000) => new Promise((resolve) => {
              const lib = targetUrl.startsWith('https') ? https : http;
              const apiReq = lib.get(targetUrl, { timeout }, (apiRes) => {
                if (apiRes.statusCode !== 200) { apiRes.resume(); return resolve(null); }
                let data = '';
                apiRes.on('data', chunk => { data += chunk; });
                apiRes.on('end', () => resolve(data));
              });
              apiReq.on('error', () => resolve(null));
              apiReq.on('timeout', () => { apiReq.destroy(); resolve(null); });
            });

            const seen = new Set();
            const proxies = [];
            const addProxy = (host, port, pType) => {
              const h = String(host || '').trim();
              const pn = Number(port);
              const np = (pType === 'https' || pType === 'http') ? 'http' : (pType === 'socks5h' ? 'socks5' : String(pType || '').toLowerCase());
              if (!h || !Number.isFinite(pn) || pn <= 0 || pn > 65535) return;
              if (np !== 'http' && np !== 'socks5' && np !== 'socks4') return;
              if (protocol !== 'all' && np !== protocol) return;
              const k = `${np}://${h}:${pn}`;
              if (!seen.has(k)) { seen.add(k); proxies.push({ host: h, port: pn, protocol: np }); }
            };

            const proxiflyUrl = isAll
              ? 'https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/all/data.json'
              : `https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/countries/${country}/data.json`;
            const geonodeUrl = isAll
              ? 'https://proxylist.geonode.com/api/proxy-list?limit=30&page=1&sort_by=lastChecked&sort_type=desc'
              : `https://proxylist.geonode.com/api/proxy-list?limit=30&page=1&sort_by=lastChecked&sort_type=desc&country=${country}`;

            const [proxiflyRaw, geonodeRaw, psSocksRaw, psHttpRaw, psSocks4Raw] = await Promise.all([
              fetchJsonOrText(proxiflyUrl),
              fetchJsonOrText(geonodeUrl),
              fetchJsonOrText(`https://api.proxyscrape.com/v2/?request=displayproxies&protocol=socks5&timeout=3000&country=${country.toLowerCase()}`),
              fetchJsonOrText(`https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=3000&country=${country.toLowerCase()}&ssl=yes`),
              fetchJsonOrText(`https://api.proxyscrape.com/v2/?request=displayproxies&protocol=socks4&timeout=3000&country=${country.toLowerCase()}`)
            ]);

            if (proxiflyRaw) {
              try {
                let count = 0;
                for (const p of JSON.parse(proxiflyRaw)) {
                  if (p) { addProxy(p.ip, p.port, p.protocol); count++; if (isAll && count >= 80) break; }
                }
              } catch (_) {}
            }
            if (geonodeRaw) {
              try {
                const parsed = JSON.parse(geonodeRaw);
                for (const row of (parsed.data || [])) {
                  for (const rp of (row.protocols || [])) addProxy(row.ip, row.port, rp);
                }
              } catch (_) {}
            }
            for (const [rawText, pType] of [[psSocksRaw, 'socks5'], [psHttpRaw, 'http'], [psSocks4Raw, 'socks4']]) {
              if (!rawText) continue;
              for (const line of rawText.split(/\r?\n/)) {
                const clean = line.trim();
                if (clean.includes(':')) {
                  const [host, port] = clean.split(':');
                  addProxy(host, port, pType);
                }
              }
            }
            const protoOrder = { socks5: 0, http: 1, socks4: 2 };
            proxies.sort((a, b) => (protoOrder[a.protocol] ?? 3) - (protoOrder[b.protocol] ?? 3));

            if (pathname === '/api/resolve-node' || pathname === '/api/prewarm') {
              const cachedEntry = this._nodeCache.get(country);
              if (cachedEntry && (Date.now() - cachedEntry.cachedAt) < 180000 && cachedEntry.nodes.length > 0) {
                return this.sendJson(res, 200, {
                  success: true,
                  cached: true,
                  country,
                  node: cachedEntry.nodes[0],
                  poolSize: cachedEntry.nodes.length,
                  reachableCount: cachedEntry.nodes.length
                });
              }
              const probeTcp = (cand) => new Promise((resolve) => {
                const start = Date.now();
                const sock = new net.Socket();
                let done = false;
                const finish = (ok) => {
                  if (done) return;
                  done = true;
                  try { sock.destroy(); } catch (_) {}
                  resolve(ok ? { ...cand, latencyMs: Date.now() - start } : null);
                };
                sock.setTimeout(1800, () => finish(false));
                sock.on('error', () => finish(false));
                sock.connect(cand.port, cand.host, () => finish(true));
              });
              const tested = (await Promise.all(proxies.slice(0, 40).map(probeTcp))).filter(Boolean);
              tested.sort((a, b) => a.latencyMs - b.latencyMs);
              if (tested.length > 0) {
                this._nodeCache.set(country, { nodes: tested.slice(0, 8), cachedAt: Date.now() });
              }
              return this.sendJson(res, 200, {
                success: tested.length > 0,
                cached: false,
                country,
                node: tested[0] || null,
                poolSize: Math.min(tested.length, 8),
                checked: Math.min(proxies.length, 40),
                reachableCount: tested.length
              });
            }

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
