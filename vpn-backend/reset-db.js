'use strict';

const fs = require('fs');
const path = require('path');

const defaultServersPath = path.join(__dirname, 'config', 'default-servers.json');
const dbPath = path.join(__dirname, 'data', 'db.json');

const defaultServers = JSON.parse(fs.readFileSync(defaultServersPath, 'utf8'));
let db = { users: [], servers: defaultServers, peers: [], settings: { killSwitchDefault: true, dnsResolvers: ['1.1.1.1', '1.0.0.1'], version: '1.0.0' } };

if (fs.existsSync(dbPath)) {
  try {
    const existing = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    db.users = existing.users || [];
  } catch {}
}

fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');
console.log('Reset db.json to pristine state with all 11 servers awaiting_configuration.');
