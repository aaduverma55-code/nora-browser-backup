'use strict';

const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const NoraVPNBackend = require('./server');

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk.toString());
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, body });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function runTest() {
  console.log('Testing NORA VPN Backend Service...');
  const backend = new NoraVPNBackend({ port: 4099 });
  await backend.start();

  try {
    // 1. Health Check
    const health = await request({ host: '127.0.0.1', port: 4099, path: '/health', method: 'GET' });
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.body.service, 'NORA VPN Backend');
    console.log('✔ Health endpoint verified');

    // 2. Servers List (Initial 9 target countries)
    const serversRes = await request({ host: '127.0.0.1', port: 4099, path: '/api/servers', method: 'GET' });
    assert.strictEqual(serversRes.status, 200);
    assert.strictEqual(serversRes.body.count, 11); // 11 initial nodes across 9 countries (2 in IN, 2 in US)
    const countries = new Set(serversRes.body.servers.map(s => s.country));
    ['India', 'USA', 'UK', 'Germany', 'Singapore', 'Japan', 'Canada', 'France', 'Australia'].forEach(c => {
      assert(countries.has(c), `Missing country: ${c}`);
    });
    // All must be awaiting_configuration (zero fake servers)
    serversRes.body.servers.forEach(s => {
      assert.strictEqual(s.status, 'awaiting_configuration');
      assert.strictEqual(s.endpoint, null);
      assert.strictEqual(s.publicKey, null);
    });
    console.log('✔ Target countries and awaiting_configuration status verified (zero fake servers)');

    // 3. Admin Authentication
    const loginRes = await request({
      host: '127.0.0.1',
      port: 4099,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { username: 'admin', password: 'NoraAdmin2026!Secure' });

    assert.strictEqual(loginRes.status, 200);
    assert(loginRes.body.token, 'Must return JWT token');
    const adminToken = loginRes.body.token;
    console.log('✔ Admin authentication and JWT token generation verified');

    // 4. Admin Server Update (Register a real node endpoint)
    const updateRes = await request({
      host: '127.0.0.1',
      port: 4099,
      path: '/api/admin/servers/in-bom-1',
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, {
      endpoint: '198.51.100.1',
      port: 51820,
      publicKey: 'dGhpcyBpcyBhIHZhbGlkIDMyLWJ5dGUgcHVibGljIGtleSA='
    });
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.body.server.status, 'configured');
    console.log('✔ Admin server registration verified');

    // 5. WireGuard Peer Registration with valid Curve25519 key
    const validCurve25519Key = '4Wn49R+fSsmJ1/Q0B5QjR+o/62iY8i6yZz7bKk8qX0E=';
    const peerRes = await request({
      host: '127.0.0.1',
      port: 4099,
      path: '/api/peer/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      serverId: 'in-bom-1',
      clientPublicKey: validCurve25519Key
    });
    assert.strictEqual(peerRes.status, 200);
    assert.strictEqual(peerRes.body.success, true);
    assert.strictEqual(peerRes.body.clientIP, '10.66.0.2/32');
    console.log('✔ Peer registration with Curve25519 key and IP allocation verified');

    // 6. Reset server in-bom-1 back to awaiting_configuration to preserve zero fake servers
    await request({
      host: '127.0.0.1',
      port: 4099,
      path: '/api/admin/servers/in-bom-1',
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, {
      endpoint: null,
      publicKey: null,
      status: 'awaiting_configuration'
    });
    console.log('✔ Server registry reset to awaiting_configuration');

    console.log('ALL VPN BACKEND TESTS PASSED 100%!');
  } finally {
    await backend.stop();
  }
}

runTest().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
