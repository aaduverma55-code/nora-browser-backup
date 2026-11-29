'use strict';

class PeerController {
  constructor(db) {
    this.db = db;
    // Subnet: 10.66.0.0/24 (Client IPs 10.66.0.2 to 10.66.0.254)
    this.baseSubnet = '10.66.0.';
    this.minHost = 2;
    this.maxHost = 254;
  }

  isValidWireGuardKey(key) {
    if (typeof key !== 'string') return false;
    // Standard WireGuard Curve25519 public key: exactly 44 base64 characters ending in '=' or valid base64
    const b64Regex = /^[A-Za-z0-9+/]{43}=$/;
    return b64Regex.test(key) && Buffer.from(key, 'base64').length === 32;
  }

  getNextAvailableIP(serverId) {
    const peersOnServer = this.db.peers.filter(p => p.serverId === serverId && p.active);
    const usedHosts = new Set(peersOnServer.map(p => {
      const parts = p.clientIP.split('.');
      return parseInt(parts[3], 10);
    }));

    for (let host = this.minHost; host <= this.maxHost; host++) {
      if (!usedHosts.has(host)) {
        return `${this.baseSubnet}${host}/32`;
      }
    }
    throw new Error('Server capacity reached: no available tunnel IPs');
  }

  registerPeer(userId, serverId, clientPublicKey) {
    if (!clientPublicKey) {
      throw new Error('Client WireGuard public key is required');
    }
    if (!this.isValidWireGuardKey(clientPublicKey)) {
      throw new Error('Invalid WireGuard public key format (must be 32 bytes base64 encoded)');
    }

    const server = this.db.servers.find(s => s.id === serverId);
    if (!server) {
      throw new Error(`Server ${serverId} not found`);
    }

    if (server.status === 'awaiting_configuration' || !server.endpoint || !server.publicKey) {
      throw new Error(`Server ${server.name} is currently awaiting configuration. Please select a configured server.`);
    }

    // Allocate client IP
    const clientIP = this.getNextAvailableIP(serverId);

    // Save or update peer session
    let peer = this.db.peers.find(p => p.clientPublicKey === clientPublicKey && p.serverId === serverId);
    if (!peer) {
      peer = {
        id: 'peer_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        userId: userId || 'anonymous',
        serverId,
        clientPublicKey,
        clientIP,
        registeredAt: new Date().toISOString(),
        lastActive: new Date().toISOString(),
        active: true
      };
      this.db.peers.push(peer);
    } else {
      peer.clientIP = clientIP;
      peer.active = true;
      peer.lastActive = new Date().toISOString();
    }

    // Update server active sessions counter
    const activeCount = this.db.peers.filter(p => p.serverId === serverId && p.active).length;
    server.capacity.activeSessions = activeCount;

    this.db.save();

    return {
      success: true,
      serverId: server.id,
      serverName: server.name,
      serverEndpoint: `${server.endpoint}:${server.port}`,
      serverPublicKey: server.publicKey,
      clientIP: peer.clientIP,
      dns: server.dns || '1.1.1.1, 1.0.0.1',
      allowedIPs: server.allowedIPs || '0.0.0.0/0, ::/0',
      persistentKeepalive: 25
    };
  }

  deregisterPeer(clientPublicKey) {
    if (!clientPublicKey) return { success: false };

    const peer = this.db.peers.find(p => p.clientPublicKey === clientPublicKey);
    if (peer) {
      peer.active = false;
      peer.disconnectedAt = new Date().toISOString();

      const server = this.db.servers.find(s => s.id === peer.serverId);
      if (server) {
        server.capacity.activeSessions = Math.max(0, this.db.peers.filter(p => p.serverId === server.id && p.active).length);
      }
      this.db.save();
    }
    return { success: true };
  }

  getActiveSessions() {
    return this.db.peers.filter(p => p.active);
  }
}

module.exports = PeerController;
