'use strict';

const net = require('net');

class ServerController {
  constructor(db) {
    this.db = db;
  }

  getServers(filter = {}) {
    let servers = [...this.db.servers];
    if (filter.country) {
      servers = servers.filter(s => s.country.toLowerCase() === filter.country.toLowerCase() || s.countryCode.toLowerCase() === filter.country.toLowerCase());
    }
    if (filter.onlineOnly) {
      servers = servers.filter(s => s.status === 'online');
    }
    // Return sanitized server list (safe for client consumption)
    return servers.map(s => ({
      id: s.id,
      name: s.name,
      country: s.country,
      countryCode: s.countryCode,
      city: s.city,
      flag: s.flag,
      endpoint: s.endpoint,
      port: s.port,
      publicKey: s.publicKey,
      status: s.status,
      health: s.health || { pingMs: null, online: false },
      capacity: s.capacity || { maxSessions: 500, activeSessions: 0 }
    }));
  }

  getServerById(id) {
    const s = this.db.servers.find(srv => srv.id === id);
    if (!s) return null;
    return { ...s };
  }

  addServer(data) {
    if (!data.name || !data.country || !data.city) {
      throw new Error('Name, country, and city are required');
    }

    const id = data.id || `${(data.countryCode || data.country.slice(0, 2)).toLowerCase()}-${data.city.slice(0, 3).toLowerCase()}-${Date.now().toString().slice(-4)}`;
    
    // Check duplication
    if (this.db.servers.some(s => s.id === id)) {
      throw new Error(`Server ID ${id} already exists`);
    }

    const newServer = {
      id,
      name: data.name,
      country: data.country,
      countryCode: data.countryCode || data.country.slice(0, 2).toUpperCase(),
      city: data.city,
      flag: data.flag || '🌐',
      endpoint: data.endpoint || null,
      port: Number(data.port) || 51820,
      publicKey: data.publicKey || null,
      allowedIPs: data.allowedIPs || '0.0.0.0/0, ::/0',
      dns: data.dns || '1.1.1.1, 1.0.0.1',
      status: (data.endpoint && data.publicKey) ? 'configured' : 'awaiting_configuration',
      health: { pingMs: null, lastChecked: null, online: false },
      capacity: {
        maxSessions: Number(data.maxSessions) || 500,
        activeSessions: 0
      },
      createdAt: new Date().toISOString()
    };

    this.db.servers.push(newServer);
    this.db.save();
    return newServer;
  }

  updateServer(id, updates) {
    const s = this.db.servers.find(srv => srv.id === id);
    if (!s) {
      throw new Error(`Server ${id} not found`);
    }

    const allowedUpdates = ['name', 'endpoint', 'port', 'publicKey', 'allowedIPs', 'dns', 'status', 'capacity', 'flag'];
    for (const key of allowedUpdates) {
      if (updates[key] !== undefined) {
        s[key] = updates[key];
      }
    }

    if (s.endpoint && s.publicKey && s.status === 'awaiting_configuration') {
      s.status = 'configured';
    }

    this.db.save();
    return s;
  }

  deleteServer(id) {
    const idx = this.db.servers.findIndex(srv => srv.id === id);
    if (idx === -1) {
      throw new Error(`Server ${id} not found`);
    }
    const removed = this.db.servers.splice(idx, 1)[0];
    this.db.save();
    return removed;
  }

  async checkHealth(id, timeoutMs = 3000) {
    const s = this.db.servers.find(srv => srv.id === id);
    if (!s) {
      throw new Error(`Server ${id} not found`);
    }

    if (!s.endpoint) {
      s.health = { pingMs: null, lastChecked: new Date().toISOString(), online: false, error: 'Awaiting server endpoint configuration' };
      s.status = 'awaiting_configuration';
      this.db.save();
      return s.health;
    }

    const startTime = Date.now();
    try {
      await new Promise((resolve, reject) => {
        const socket = new net.Socket();
        socket.setTimeout(timeoutMs);

        socket.on('connect', () => {
          socket.destroy();
          resolve(true);
        });

        socket.on('timeout', () => {
          socket.destroy();
          reject(new Error('Connection timed out'));
        });

        socket.on('error', (err) => {
          socket.destroy();
          // WireGuard uses UDP, so a TCP connect might get RST/ECONNREFUSED immediately from host,
          // which actually proves the host IP is online and reachable!
          if (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET') {
            resolve(true);
          } else {
            reject(err);
          }
        });

        socket.connect(s.port || 51820, s.endpoint);
      });

      const pingMs = Date.now() - startTime;
      s.health = { pingMs, lastChecked: new Date().toISOString(), online: true };
      s.status = 'online';
    } catch (err) {
      s.health = { pingMs: null, lastChecked: new Date().toISOString(), online: false, error: err.message };
      s.status = 'offline';
    }

    this.db.save();
    return s.health;
  }
}

module.exports = ServerController;
