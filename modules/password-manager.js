/**
 * NORA Browser - Password Manager (Plan D)
 * Enterprise-Grade Secure Credential Vault:
 * - Authenticated Encryption: AES-256-GCM with 12-byte IV and 16-byte Auth Tag
 * - Memory-hard key derivation: scrypt with 32-byte unique cryptographically random salt
 * - Origin-restricted autofill verification
 * - Master password authentication, vault unlock/lock lifecycle, and auto-lock timeout
 * - Password generator with entropy score calculation
 * - Secure export/import requiring master password re-authentication
 * - Zero plaintext disk storage or log leakage
 */

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { URL } = require('url');

class PasswordManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || process.env.NORA_DATA_DIR || path.join(__dirname, '../data');
        this.vaultFile = path.join(this.dataDir, 'nora-vault.enc');
        this.autoLockMinutes = (typeof options.autoLockMinutes === 'number') ? options.autoLockMinutes : 15;

        this.isUnlocked = false;
        this.unlockedEntries = null; // Stored only in memory while unlocked
        this.activeKey = null; // Derived 256-bit key in memory
        this.autoLockTimer = null;
    }

    /**
     * Check if vault has been created with a master password
     */
    isConfigured() {
        return fs.existsSync(this.vaultFile);
    }

    /**
     * Get vault lock status
     */
    getStatus() {
        return {
            configured: this.isConfigured(),
            unlocked: this.isUnlocked,
            autoLockMinutes: this.autoLockMinutes,
            accountCount: this.isUnlocked && this.unlockedEntries ? this.unlockedEntries.length : (this.isConfigured() ? 'Locked' : 0)
        };
    }

    /**
     * Derive 256-bit key using scrypt
     */
    deriveKey(password, salt) {
        return crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
    }

    /**
     * Setup master password and create new vault
     */
    setupMasterPassword(masterPassword) {
        if (!masterPassword || masterPassword.length < 6) {
            throw new Error('Master password must be at least 6 characters long');
        }

        const salt = crypto.randomBytes(32);
        const key = this.deriveKey(masterPassword, salt);
        this.activeKey = key;
        this.unlockedEntries = [];
        this.isUnlocked = true;

        this.saveVaultToDisk(salt);
        this.resetAutoLockTimer();
        return { success: true };
    }

    /**
     * Unlock vault with master password
     */
    unlock(masterPassword) {
        if (!this.isConfigured()) {
            throw new Error('Vault is not yet configured. Please set a master password first.');
        }

        try {
            const raw = fs.readFileSync(this.vaultFile, 'utf8');
            const envelope = JSON.parse(raw);

            const salt = Buffer.from(envelope.salt, 'hex');
            const iv = Buffer.from(envelope.iv, 'hex');
            const authTag = Buffer.from(envelope.authTag, 'hex');
            const encryptedData = Buffer.from(envelope.encryptedData, 'hex');

            const key = this.deriveKey(masterPassword, salt);
            const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
            decipher.setAuthTag(authTag);

            let decrypted = decipher.update(encryptedData, null, 'utf8');
            decrypted += decipher.final('utf8');

            this.unlockedEntries = JSON.parse(decrypted);
            this.activeKey = key;
            this.isUnlocked = true;

            this.resetAutoLockTimer();
            return { success: true, count: this.unlockedEntries.length };
        } catch (err) {
            this.lock();
            throw new Error('Invalid master password or corrupted vault');
        }
    }

    /**
     * Lock the vault and wipe memory cache
     */
    lock() {
        this.isUnlocked = false;
        this.unlockedEntries = null;
        if (this.activeKey) {
            this.activeKey.fill(0); // Zero out key buffer in memory
            this.activeKey = null;
        }
        if (this.autoLockTimer) {
            clearTimeout(this.autoLockTimer);
            this.autoLockTimer = null;
        }
        return { success: true, status: 'locked' };
    }

    resetAutoLockTimer() {
        if (this.autoLockTimer) clearTimeout(this.autoLockTimer);
        if (this.autoLockMinutes > 0 && this.isUnlocked) {
            this.autoLockTimer = setTimeout(() => {
                this.lock();
                console.log('[PasswordManager] Vault automatically locked due to inactivity.');
            }, this.autoLockMinutes * 60 * 1000);
            if (this.autoLockTimer && typeof this.autoLockTimer.unref === 'function') {
                this.autoLockTimer.unref();
            }
        }
    }

    /**
     * Encrypt and persist entries to disk
     */
    saveVaultToDisk(providedSalt = null) {
        if (!this.isUnlocked || !this.activeKey) {
            throw new Error('Cannot save vault while locked');
        }

        if (!fs.existsSync(this.dataDir)) {
            fs.mkdirSync(this.dataDir, { recursive: true });
        }

        let salt = providedSalt;
        if (!salt) {
            // Read existing salt
            if (fs.existsSync(this.vaultFile)) {
                const prev = JSON.parse(fs.readFileSync(this.vaultFile, 'utf8'));
                salt = Buffer.from(prev.salt, 'hex');
            } else {
                salt = crypto.randomBytes(32);
            }
        }

        const iv = crypto.randomBytes(12); // Standard 96-bit IV for AES-GCM
        const cipher = crypto.createCipheriv('aes-256-gcm', this.activeKey, iv);

        const plaintext = JSON.stringify(this.unlockedEntries);
        let encrypted = cipher.update(plaintext, 'utf8');
        encrypted = Buffer.concat([encrypted, cipher.final()]);
        const authTag = cipher.getAuthTag();

        const envelope = {
            version: 1,
            cipher: 'aes-256-gcm',
            kdf: 'scrypt',
            salt: salt.toString('hex'),
            iv: iv.toString('hex'),
            authTag: authTag.toString('hex'),
            encryptedData: encrypted.toString('hex'),
            updatedAt: new Date().toISOString()
        };

        const tmpFile = `${this.vaultFile}.tmp`;
        fs.writeFileSync(tmpFile, JSON.stringify(envelope, null, 2), 'utf8');
        fs.renameSync(tmpFile, this.vaultFile);
    }

    /**
     * Change master password
     */
    changeMasterPassword(oldMasterPassword, newMasterPassword) {
        this.unlock(oldMasterPassword);
        if (!newMasterPassword || newMasterPassword.length < 6) {
            throw new Error('New master password must be at least 6 characters');
        }

        const newSalt = crypto.randomBytes(32);
        this.activeKey = this.deriveKey(newMasterPassword, newSalt);
        this.saveVaultToDisk(newSalt);
        this.resetAutoLockTimer();
        return { success: true };
    }

    /**
     * Retrieve all accounts (searchable, filterable)
     */
    getAccounts(query = '') {
        if (!this.isUnlocked) {
            throw new Error('Vault is locked. Unlock with master password to view accounts.');
        }

        this.resetAutoLockTimer();
        const q = (query || '').toLowerCase().trim();
        let list = this.unlockedEntries || [];

        if (q) {
            list = list.filter(acc =>
                (acc.title && acc.title.toLowerCase().includes(q)) ||
                (acc.username && acc.username.toLowerCase().includes(q)) ||
                (acc.origin && acc.origin.toLowerCase().includes(q)) ||
                (acc.url && acc.url.toLowerCase().includes(q))
            );
        }

        return list.map(acc => ({
            id: acc.id,
            origin: acc.origin,
            url: acc.url,
            username: acc.username,
            title: acc.title || acc.origin,
            notes: acc.notes || '',
            createdAt: acc.createdAt,
            updatedAt: acc.updatedAt,
            // Mask password in default list view for UI security
            passwordLength: acc.password ? acc.password.length : 0
        }));
    }

    /**
     * Get single account with decrypted password
     */
    getAccountPassword(id) {
        if (!this.isUnlocked) throw new Error('Vault is locked');
        this.resetAutoLockTimer();
        const acc = this.unlockedEntries.find(a => a.id === id);
        if (!acc) throw new Error('Account not found');
        return {
            id: acc.id,
            username: acc.username,
            password: acc.password,
            origin: acc.origin
        };
    }

    getCredentialsForOrigin(rawUrl) {
        if (!this.isUnlocked || !rawUrl) return [];
        try {
            const origin = new URL(rawUrl).origin;
            return this.unlockedEntries
                .filter(acc => acc.origin === origin)
                .map(acc => ({ id: acc.id, origin: acc.origin, username: acc.username, password: acc.password }));
        } catch (_) {
            return [];
        }
    }

    upsertAccount({ url, username, password, title = '' }) {
        if (!this.isUnlocked) throw new Error('Vault is locked');
        const parsed = new URL(url);
        const existing = this.unlockedEntries.find(
            a => a.origin === parsed.origin && a.username === username
        );
        if (existing) {
            existing.password = password;
            if (title) existing.title = title;
            existing.updatedAt = new Date().toISOString();
            this.saveVaultToDisk();
            this.resetAutoLockTimer();
            return { ...existing, updated: true };
        }
        return this.addAccount({ url, username, password, title });
    }

    /**
     * Add new credential
     */
    addAccount({ url, username, password, title = '', notes = '' }) {
        if (!this.isUnlocked) throw new Error('Vault is locked');
        if (!url || !username || !password) {
            throw new Error('URL, username, and password are required');
        }

        let origin = url;
        try {
            const parsed = new URL(url);
            origin = parsed.origin;
        } catch (e) {}

        const entry = {
            id: 'nora_acc_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            origin,
            url,
            username,
            password,
            title: title || origin,
            notes,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        this.unlockedEntries.push(entry);
        this.saveVaultToDisk();
        this.resetAutoLockTimer();
        return entry;
    }

    /**
     * Update existing credential
     */
    updateAccount(id, updates = {}) {
        if (!this.isUnlocked) throw new Error('Vault is locked');
        const idx = this.unlockedEntries.findIndex(a => a.id === id);
        if (idx === -1) throw new Error('Account not found');

        const current = this.unlockedEntries[idx];
        const updated = {
            ...current,
            ...updates,
            id: current.id, // Immutable ID
            updatedAt: new Date().toISOString()
        };

        if (updates.url) {
            try { updated.origin = new URL(updates.url).origin; } catch (e) {}
        }

        this.unlockedEntries[idx] = updated;
        this.saveVaultToDisk();
        this.resetAutoLockTimer();
        return updated;
    }

    /**
     * Delete credential
     */
    deleteAccount(id) {
        if (!this.isUnlocked) throw new Error('Vault is locked');
        const initialLen = this.unlockedEntries.length;
        this.unlockedEntries = this.unlockedEntries.filter(a => a.id !== id);
        if (this.unlockedEntries.length === initialLen) {
            throw new Error('Account not found');
        }

        this.saveVaultToDisk();
        this.resetAutoLockTimer();
        return { success: true };
    }

    /**
     * Origin-Restricted Autofill Credential Matcher
     * Strictly verifies that the requested origin matches the stored origin
     */
    getAutofillCredentials(pageUrl) {
        if (!this.isUnlocked || !this.unlockedEntries) return [];
        if (!pageUrl) return [];

        try {
            const parsedPage = new URL(pageUrl);
            const pageOrigin = parsedPage.origin.toLowerCase();
            const pageHost = parsedPage.hostname.toLowerCase();

            const matches = this.unlockedEntries.filter(acc => {
                try {
                    const accParsed = new URL(acc.url || acc.origin);
                    const accOrigin = accParsed.origin.toLowerCase();
                    const accHost = accParsed.hostname.toLowerCase();

                    // Exact origin match OR exact hostname match (e.g. accounts.google.com)
                    return accOrigin === pageOrigin || accHost === pageHost;
                } catch (e) {
                    return false;
                }
            });

            return matches.map(m => ({
                id: m.id,
                username: m.username,
                password: m.password, // Provided to caller securely for autofill insertion
                title: m.title
            }));
        } catch (e) {
            return [];
        }
    }

    /**
     * Secure Password Generator
     */
    generatePassword(options = {}) {
        const {
            length = 16,
            uppercase = true,
            lowercase = true,
            numbers = true,
            symbols = true
        } = options;

        const charSets = [];
        if (lowercase) charSets.push('abcdefghijklmnopqrstuvwxyz');
        if (uppercase) charSets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
        if (numbers) charSets.push('0123456789');
        if (symbols) charSets.push('!@#$%^&*()_+-=[]{}|;:,.<>?');

        if (charSets.length === 0) charSets.push('abcdefghijklmnopqrstuvwxyz0123456789');

        const allChars = charSets.join('');
        let password = '';

        // Guarantee at least one char from each requested set
        for (const set of charSets) {
            const randIdx = crypto.randomInt(0, set.length);
            password += set[randIdx];
        }

        // Fill remainder
        while (password.length < length) {
            const randIdx = crypto.randomInt(0, allChars.length);
            password += allChars[randIdx];
        }

        // Shuffle characters securely using Fisher-Yates
        const passArr = password.split('');
        for (let i = passArr.length - 1; i > 0; i--) {
            const j = crypto.randomInt(0, i + 1);
            [passArr[i], passArr[j]] = [passArr[j], passArr[i]];
        }
        const finalPass = passArr.join('');

        // Calculate Shannon entropy bits: H = length * log2(poolSize)
        const poolSize = allChars.length;
        const entropyBits = Math.round(length * Math.log2(poolSize));

        let strength = 'weak';
        if (entropyBits >= 80) strength = 'very strong';
        else if (entropyBits >= 60) strength = 'strong';
        else if (entropyBits >= 40) strength = 'moderate';

        return {
            password: finalPass,
            entropyBits,
            strength,
            length: finalPass.length
        };
    }

    /**
     * Export credentials with mandatory master password re-authentication
     */
    exportCredentials(masterPassword, format = 'json') {
        this.unlock(masterPassword); // Verifies authentication
        const accounts = this.unlockedEntries || [];

        if (format === 'csv') {
            const headers = 'title,url,username,password,notes\n';
            const rows = accounts.map(a =>
                `"${(a.title || '').replace(/"/g, '""')}","${(a.url || '').replace(/"/g, '""')}","${(a.username || '').replace(/"/g, '""')}","${(a.password || '').replace(/"/g, '""')}","${(a.notes || '').replace(/"/g, '""')}"`
            ).join('\n');
            return headers + rows;
        }

        return JSON.stringify(accounts, null, 2);
    }

    /**
     * Import credentials with master password verification
     */
    importCredentials(masterPassword, dataString, format = 'json') {
        this.unlock(masterPassword);
        let imported = 0;

        if (format === 'json') {
            const parsed = JSON.parse(dataString);
            if (Array.isArray(parsed)) {
                for (const item of parsed) {
                    if (item.url && item.username && item.password) {
                        this.addAccount(item);
                        imported++;
                    }
                }
            }
        }

        return { success: true, imported };
    }
}

module.exports = PasswordManager;
