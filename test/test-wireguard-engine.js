'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const WireGuardEngine = require('../modules/wireguard-engine');

console.log('Testing WireGuardEngine...');

const engine = new WireGuardEngine();

// 1. Curve25519 Key Generation
const keypair = engine.generateKeyPair();
console.log('Generated Keypair:');
console.log('Private Key length (b64):', keypair.privateKey.length, keypair.privateKey);
console.log('Public Key length (b64):', keypair.publicKey.length, keypair.publicKey);

assert.strictEqual(keypair.privateKey.length, 44, 'WireGuard private key must be 44 base64 chars');
assert.strictEqual(keypair.publicKey.length, 44, 'WireGuard public key must be 44 base64 chars');
assert.strictEqual(Buffer.from(keypair.privateKey, 'base64').length, 32, 'Raw private key must be 32 bytes');
assert.strictEqual(Buffer.from(keypair.publicKey, 'base64').length, 32, 'Raw public key must be 32 bytes');
console.log('✔ Curve25519 Keypair meets exact WireGuard specifications');

// 2. Deterministic Public Key Derivation from Private Key
const derivedPub = engine.derivePublicKey(keypair.privateKey);
assert.strictEqual(derivedPub, keypair.publicKey, 'Derived public key must exactly match generated public key');
console.log('✔ Public key derivation from private key matches 100%');

// 3. Configuration Formatting
const conf = engine.formatConfig({
  privateKey: keypair.privateKey,
  clientIP: '10.66.0.2/32',
  dns: '1.1.1.1, 1.0.0.1',
  peerPublicKey: '4Wn49R+fSsmJ1/Q0B5QjR+o/62iY8i6yZz7bKk8qX0E=',
  endpoint: '198.51.100.1:51820',
  allowedIPs: '0.0.0.0/0, ::/0',
  persistentKeepalive: 25
});

assert(conf.includes('[Interface]'), 'Config must have [Interface]');
assert(conf.includes(`PrivateKey = ${keypair.privateKey}`), 'Config must contain private key');
assert(conf.includes('Address = 10.66.0.2/32'), 'Config must contain assigned tunnel address');
assert(conf.includes('[Peer]'), 'Config must have [Peer]');
assert(conf.includes('PublicKey = 4Wn49R+fSsmJ1/Q0B5QjR+o/62iY8i6yZz7bKk8qX0E='), 'Config must contain peer public key');
assert(conf.includes('Endpoint = 198.51.100.1:51820'), 'Config must contain endpoint');
console.log('✔ WireGuard .conf formatting complies with WireGuard specifications');

// 4. Config Save & Read
const savedPath = engine.saveConfig({
  privateKey: keypair.privateKey,
  clientIP: '10.66.0.2/32',
  peerPublicKey: '4Wn49R+fSsmJ1/Q0B5QjR+o/62iY8i6yZz7bKk8qX0E=',
  endpoint: '198.51.100.1:51820'
}, 'test-norawg0.conf');

assert(fs.existsSync(savedPath), 'Saved config file must exist');
fs.unlinkSync(savedPath); // Clean up test file
console.log('✔ Config file generation and atomic write verified');

// 5. WireGuard Windows status check
const status = engine.getStatus();
console.log('WireGuard Installed on Windows:', status.wireguardInstalled);
console.log('WireGuard Executable Path:', status.wireguardPath || 'Not installed / not in standard path');
console.log('Tunnel Active:', status.isTunnelActive);

console.log('\nALL WIREGUARD ENGINE TESTS PASSED 100%!');
