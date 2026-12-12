'use strict';

const http = require('http');
const https = require('https');
const url = require('url');
const fs = require('fs');
const path = require('path');

class VPNClient {
  constructor(options = {}) {
    this.backendUrl = options.backendUrl || 'http://127.0.0.1:4000';
    this.token = options.token || null;
    this.tokenFile = options.tokenFile || path.join(__dirname, '..', 'data', 'vpn-auth.json');
    this.loadToken();
  }

  loadToken() {
    if (fs.existsSync(this.tokenFile)) {
      try {
        const data = JSON.parse(fs.readFileSync(this.tokenFile, 'utf8'));
        this.token = data.token || null;
        this.user = data.user || null;
      } catch {
        this.token = null;
      }
    }
  }

  saveToken(token, user) {
    this.token = token;
    this.user = user;
    try {
      const dir = path.dirname(this.tokenFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.tokenFile, JSON.stringify({ token, user, savedAt: new Date().toISOString() }, null, 2), 'utf8');
    } catch (err) {
      console.error('[VPNClient] Failed to save auth token:', err);
    }
  }

  clearToken() {
    this.token = null;
    this.user = null;
    try {
      if (fs.existsSync(this.tokenFile)) fs.unlinkSync(this.tokenFile);
    } catch {}
  }

  request(pathname, method = 'GET', data = null, customHeaders = {}) {
    return new Promise((resolve, reject) => {
      const fullUrl = url.parse(`${this.backendUrl}${pathname}`);
      const isHttps = fullUrl.protocol === 'https:';
      const client = isHttps ? https : http;

      const headers = {
        'Accept': 'application/json',
        ...customHeaders
      };

      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }

      let payload = null;
      if (data) {
        payload = typeof data === 'string' ? data : JSON.stringify(data);
        headers['Content-Type'] = 'application/json';
        headers['Content-Length'] = Buffer.byteLength(payload);
      }

      const reqOptions = {
        hostname: fullUrl.hostname,
        port: fullUrl.port || (isHttps ? 443 : 80),
        path: fullUrl.path,
        method: method.toUpperCase(),
        headers,
        timeout: 5000
      };

      const req = client.request(reqOptions, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk.toString());
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(body);
          } catch {
            parsed = body;
          }

          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            const msg = (parsed && parsed.error) ? parsed.error : `HTTP ${res.statusCode}: ${body}`;
            reject(new Error(msg));
          }
        });
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error(`Request to VPN backend timed out (${this.backendUrl}${pathname})`));
      });

      req.on('error', (err) => {
        reject(new Error(`VPN backend connection failed: ${err.message}`));
      });

      if (payload) {
        req.write(payload);
      }
      req.end();
    });
  }

  async checkBackendHealth() {
    try {
      const res = await this.request('/health', 'GET');
      return { online: true, ...res };
    } catch (err) {
      return { online: false, error: err.message };
    }
  }

  async login(username, password) {
    const res = await this.request('/api/auth/login', 'POST', { username, password });
    if (res.token) {
      this.saveToken(res.token, res.user);
    }
    return res;
  }

  async register(username, password) {
    const res = await this.request('/api/auth/register', 'POST', { username, password });
    if (res.token) {
      this.saveToken(res.token, res.user);
    }
    return res;
  }

  async listServers(filter = {}) {
    let query = '';
    const params = [];
    if (filter.country) params.push(`country=${encodeURIComponent(filter.country)}`);
    if (filter.onlineOnly) params.push('online=true');
    if (params.length > 0) query = '?' + params.join('&');

    return this.request(`/api/servers${query}`, 'GET');
  }

  async getServer(id) {
    return this.request(`/api/servers/${encodeURIComponent(id)}`, 'GET');
  }

  async checkServerHealth(id) {
    return this.request(`/api/servers/${encodeURIComponent(id)}/health`, 'POST');
  }

  async registerPeer(serverId, clientPublicKey) {
    return this.request('/api/peer/register', 'POST', { serverId, clientPublicKey });
  }

  async deregisterPeer(clientPublicKey) {
    return this.request('/api/peer/deregister', 'POST', { clientPublicKey });
  }

  // Admin APIs
  async adminGetServers() {
    return this.request('/api/admin/servers', 'GET');
  }

  async adminAddServer(data) {
    return this.request('/api/admin/servers', 'POST', data);
  }

  async adminUpdateServer(id, data) {
    return this.request(`/api/admin/servers/${encodeURIComponent(id)}`, 'PUT', data);
  }

  async adminDeleteServer(id) {
    return this.request(`/api/admin/servers/${encodeURIComponent(id)}`, 'DELETE');
  }

  async adminGetStats() {
    return this.request('/api/admin/stats', 'GET');
  }

  async adminGetSessions() {
    return this.request('/api/admin/sessions', 'GET');
  }
}

module.exports = VPNClient;
