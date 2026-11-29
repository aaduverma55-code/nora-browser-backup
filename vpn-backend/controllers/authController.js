'use strict';

const crypto = require('crypto');

class AuthController {
  constructor(db, secretKey) {
    this.db = db;
    this.secretKey = secretKey || crypto.randomBytes(32).toString('hex');
  }

  hashPassword(password, salt) {
    salt = salt || crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return { salt, hash };
  }

  verifyPassword(password, salt, storedHash) {
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return hash === storedHash;
  }

  generateToken(user, expiresInMs = 24 * 60 * 60 * 1000) {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      id: user.id,
      username: user.username,
      role: user.role || 'user',
      exp: Date.now() + expiresInMs
    })).toString('base64url');
    
    const signature = crypto
      .createHmac('sha256', this.secretKey)
      .update(`${header}.${payload}`)
      .digest('base64url');

    return `${header}.${payload}.${signature}`;
  }

  verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [header, payload, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.secretKey)
      .update(`${header}.${payload}`)
      .digest('base64url');

    if (signature !== expectedSig) return null;

    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (decoded.exp && decoded.exp < Date.now()) {
        return null; // Expired
      }
      return decoded;
    } catch {
      return null;
    }
  }

  register(username, password, role = 'user') {
    if (!username || !password || username.length < 3 || password.length < 6) {
      throw new Error('Username must be >= 3 chars, password >= 6 chars');
    }
    const existing = this.db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (existing) {
      throw new Error('Username already exists');
    }

    const { salt, hash } = this.hashPassword(password);
    const user = {
      id: 'usr_' + crypto.randomBytes(8).toString('hex'),
      username,
      salt,
      hash,
      role: role === 'admin' ? 'admin' : 'user',
      createdAt: new Date().toISOString()
    };

    this.db.users.push(user);
    this.db.save();

    const token = this.generateToken(user);
    return {
      token,
      user: { id: user.id, username: user.username, role: user.role }
    };
  }

  login(username, password) {
    if (!username || !password) {
      throw new Error('Username and password are required');
    }
    const user = this.db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (!user) {
      throw new Error('Invalid credentials');
    }

    const valid = this.verifyPassword(password, user.salt, user.hash);
    if (!valid) {
      throw new Error('Invalid credentials');
    }

    const token = this.generateToken(user);
    return {
      token,
      user: { id: user.id, username: user.username, role: user.role }
    };
  }
}

module.exports = AuthController;
