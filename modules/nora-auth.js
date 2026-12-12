const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { URL } = require('url');
const { app, BrowserWindow, session, shell } = require('electron');

const DEFAULT_GOOGLE_CLIENT_ID = '479150754323-erk12ci28q4q02lon7o8tu20k88hqc12.apps.googleusercontent.com';
const DESKTOP_AUTH_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const AUTH_PARTITION = 'persist:nora-google-auth';

const NORA_WOLF_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="34" height="34" aria-hidden="true">
  <defs>
    <linearGradient id="noraSilver" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="60%" stop-color="#cbd5e1" />
      <stop offset="100%" stop-color="#94a3b8" />
    </linearGradient>
    <linearGradient id="noraIce" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7dd3fc" />
      <stop offset="50%" stop-color="#38bdf8" />
      <stop offset="100%" stop-color="#0284c7" />
    </linearGradient>
  </defs>
  <g>
    <path d="M 230,140 L 174,65 L 142,205 L 122,272 L 165,302 L 192,362 L 256,432" fill="none" stroke="url(#noraSilver)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M 282,140 L 338,65 L 370,205 L 390,272 L 347,302 L 320,362 L 256,432" fill="none" stroke="url(#noraSilver)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M 196,208 L 164,275 L 218,312 L 242,376" fill="none" stroke="url(#noraSilver)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M 316,208 L 348,275 L 294,312 L 270,376" fill="none" stroke="url(#noraSilver)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M 228,194 L 256,215 L 284,194" fill="none" stroke="url(#noraIce)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="256" cy="432" r="8" fill="url(#noraIce)" />
  </g>
</svg>`;

function toBase64Url(buf) {
    return buf
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeEmailKey(email) {
    const clean = String(email || '').trim().toLowerCase();
    const slug = clean.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return slug || 'guest';
}

class NoraAuth {
    constructor(options = {}) {
        this.userDataDir = options.userDataDir
            ? path.resolve(options.userDataDir)
            : ((app && typeof app.getPath === 'function')
                ? app.getPath('userData')
                : path.join(__dirname, '..', 'pendrive-store', 'userData'));

        this.dataDir = options.dataDir
            ? path.resolve(options.dataDir)
            : (process.env.NORA_DATA_DIR
                ? path.resolve(process.env.NORA_DATA_DIR)
                : path.join(__dirname, '..', 'data'));

        this.accountFile = path.join(this.dataDir, 'nora-account.json');
        this.accountsFile = path.join(this.dataDir, 'nora-accounts.json');
        this.legacyAccountFile = path.join(this.userDataDir, 'nora-account.json');
        this.configFile = this.resolveConfigPath(options.configPath);
        this.getParentWindow = typeof options.getParentWindow === 'function' ? options.getParentWindow : () => null;
        this.activeServer = null;
        this.activeTimer = null;
        this.activeAuthWindow = null;

        this.ensureTemplateConfig();
        this.migrateLegacyAccountsIfNeeded();
        this.account = this.loadAccount();
    }

    static getPartitionForEmail(email) {
        if (!email || !String(email).trim()) {
            return 'persist:nora_acc_guest';
        }
        return `persist:nora_acc_${sanitizeEmailKey(email)}`;
    }

    getActivePartition() {
        return NoraAuth.getPartitionForEmail(this.account && this.account.email);
    }

    resolveConfigPath(customPath = null) {
        if (customPath) return path.resolve(customPath);
        return path.join(this.dataDir, 'nora-auth.json');
    }

    readRawAuthFile() {
        try {
            if (fs.existsSync(this.configFile)) {
                const parsed = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    return parsed;
                }
            }
        } catch (err) {
            console.warn('[NoraAuth] Failed to read nora-auth.json:', err.message);
        }
        return {};
    }

    writeRawAuthFile(mutatorFn) {
        if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
        const dir = path.dirname(this.configFile);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        const current = this.readRawAuthFile();
        const next = typeof mutatorFn === 'function' ? (mutatorFn({ ...current }) || current) : current;
        if (!next.googleClientId) {
            next.googleClientId = DEFAULT_GOOGLE_CLIENT_ID;
        }
        const tmp = `${this.configFile}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
        fs.renameSync(tmp, this.configFile);
        return next;
    }

    ensureTemplateConfig() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const dir = path.dirname(this.configFile);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            if (!fs.existsSync(this.configFile)) {
                fs.writeFileSync(
                    this.configFile,
                    JSON.stringify({
                        googleClientId: DEFAULT_GOOGLE_CLIENT_ID,
                        activeAccountEmail: null,
                        accounts: []
                    }, null, 2) + '\n',
                    'utf8'
                );
            }
        } catch (err) {
            console.warn('[NoraAuth] Could not initialize nora-auth.json:', err.message);
        }
    }

    migrateLegacyAccountsIfNeeded() {
        try {
            const raw = this.readRawAuthFile();
            const existingAccounts = Array.isArray(raw.accounts) ? [...raw.accounts] : [];
            let changed = !Array.isArray(raw.accounts);
            let nextActive = typeof raw.activeAccountEmail === 'string' && raw.activeAccountEmail.trim()
                ? raw.activeAccountEmail.trim().toLowerCase()
                : null;

            const addIfMissing = (acc) => {
                if (!acc || !acc.email) return;
                const cleanEmail = String(acc.email).trim().toLowerCase();
                if (!cleanEmail) return;
                const found = existingAccounts.find(a => a && String(a.email).toLowerCase() === cleanEmail);
                if (!found) {
                    const cleanName = String(acc.name || cleanEmail).trim();
                    existingAccounts.push({
                        sub: acc.sub || '',
                        email: cleanEmail,
                        name: cleanName,
                        givenName: acc.givenName || cleanName.split(/\s+/)[0] || cleanName,
                        picture: acc.picture || '',
                        provider: acc.provider || 'nora-cloud',
                        partition: NoraAuth.getPartitionForEmail(cleanEmail),
                        passwordSalt: acc.passwordSalt || '',
                        passwordHash: acc.passwordHash || '',
                        createdAt: acc.createdAt || acc.signedInAt || new Date().toISOString(),
                        updatedAt: acc.updatedAt || new Date().toISOString(),
                        signedInAt: acc.signedInAt || new Date().toISOString()
                    });
                    changed = true;
                }
            };

            if (fs.existsSync(this.accountsFile)) {
                try {
                    const legacyListParsed = JSON.parse(fs.readFileSync(this.accountsFile, 'utf8'));
                    const list = Array.isArray(legacyListParsed)
                        ? legacyListParsed
                        : (Array.isArray(legacyListParsed?.accounts) ? legacyListParsed.accounts : []);
                    list.forEach(addIfMissing);
                } catch (_) {}
            }

            for (const candidate of [this.accountFile, this.legacyAccountFile]) {
                try {
                    if (candidate && fs.existsSync(candidate)) {
                        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
                        if (parsed && parsed.email) {
                            addIfMissing(parsed);
                            if (!nextActive && !Object.prototype.hasOwnProperty.call(raw, 'activeAccountEmail')) {
                                nextActive = String(parsed.email).trim().toLowerCase();
                                changed = true;
                            }
                        }
                    }
                } catch (_) {}
            }

            if (changed) {
                this.writeRawAuthFile((doc) => {
                    doc.accounts = existingAccounts;
                    doc.activeAccountEmail = nextActive;
                    return doc;
                });
            }
        } catch (err) {
            console.warn('[NoraAuth] Legacy migration warning:', err.message);
        }
    }

    loadConfig() {
        const parsed = this.readRawAuthFile();
        const id = typeof parsed?.googleClientId === 'string' ? parsed.googleClientId.trim() : '';
        const secret = typeof parsed?.googleClientSecret === 'string'
            ? parsed.googleClientSecret.trim()
            : (typeof parsed?.client_secret === 'string' ? parsed.client_secret.trim() : '');
        return {
            googleClientId: id || DEFAULT_GOOGLE_CLIENT_ID,
            googleClientSecret: secret
        };
    }

    saveClientId(clientId, clientSecret = '') {
        const clean = String(clientId || '').trim();
        if (!clean || !clean.includes('.apps.googleusercontent.com')) {
            return {
                ok: false,
                error: 'Please enter a valid Google OAuth Client ID ending in .apps.googleusercontent.com'
            };
        }
        try {
            const existing = this.loadConfig();
            const nextSecret = String(clientSecret || existing.googleClientSecret || '').trim();
            this.writeRawAuthFile((doc) => {
                doc.googleClientId = clean;
                if (nextSecret) doc.googleClientSecret = nextSecret;
                return doc;
            });
            return { ok: true, status: this.getStatus() };
        } catch (err) {
            return { ok: false, error: err && err.message ? err.message : 'Failed to save Client ID.' };
        }
    }

    hashPassword(password, saltHex = null) {
        const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
        const derived = crypto.scryptSync(String(password), salt, 64);
        return {
            salt: salt.toString('hex'),
            hash: derived.toString('hex')
        };
    }

    verifyPassword(password, saltHex, hashHex) {
        if (!password || !saltHex || !hashHex) return false;
        try {
            const derived = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), 64);
            const expected = Buffer.from(hashHex, 'hex');
            if (derived.length !== expected.length) return false;
            return crypto.timingSafeEqual(derived, expected);
        } catch (_) {
            return false;
        }
    }

    loadStoredAccounts() {
        const raw = this.readRawAuthFile();
        return Array.isArray(raw.accounts) ? raw.accounts : [];
    }

    saveStoredAccounts(accounts, activeEmailOverride = undefined) {
        this.writeRawAuthFile((doc) => {
            doc.accounts = Array.isArray(accounts) ? accounts : [];
            if (activeEmailOverride !== undefined) {
                doc.activeAccountEmail = activeEmailOverride ? String(activeEmailOverride).trim().toLowerCase() : null;
            }
            doc.updatedAt = new Date().toISOString();
            return doc;
        });
    }

    sanitizePublicAccount(parsed) {
        if (!parsed || !parsed.email) return null;
        const cleanEmail = String(parsed.email).trim().toLowerCase();
        const cleanName = String(parsed.name || cleanEmail).trim();
        return {
            sub: parsed.sub || '',
            name: cleanName,
            givenName: parsed.givenName || cleanName.split(/\s+/)[0] || cleanName,
            email: cleanEmail,
            picture: parsed.picture || '',
            provider: parsed.provider || 'nora-cloud',
            partition: parsed.partition || NoraAuth.getPartitionForEmail(cleanEmail),
            signedInAt: parsed.signedInAt || new Date().toISOString()
        };
    }

    loadAccount() {
        const raw = this.readRawAuthFile();
        const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
        const activeEmail = typeof raw.activeAccountEmail === 'string'
            ? raw.activeAccountEmail.trim().toLowerCase()
            : '';
        if (activeEmail) {
            const match = accounts.find(a => a && String(a.email).toLowerCase() === activeEmail);
            if (match) return this.sanitizePublicAccount(match);
        }
        return null;
    }

    saveAccount(account, extraSecretFields = null) {
        const clean = this.sanitizePublicAccount(account);
        if (!clean) return null;

        const now = new Date().toISOString();
        const accounts = [...this.loadStoredAccounts()];
        const idx = accounts.findIndex(a => a && String(a.email).toLowerCase() === clean.email);
        const prev = idx !== -1 ? accounts[idx] : {};

        const storedRecord = {
            ...prev,
            ...clean,
            ...(extraSecretFields || {}),
            createdAt: prev.createdAt || now,
            updatedAt: now,
            signedInAt: clean.signedInAt || now
        };

        if (idx !== -1) {
            accounts[idx] = storedRecord;
        } else {
            accounts.push(storedRecord);
        }
        this.saveStoredAccounts(accounts, clean.email);
        this.account = clean;

        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmp = `${this.accountFile}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(clean, null, 2), 'utf8');
            fs.renameSync(tmp, this.accountFile);
        } catch (_) {}

        return clean;
    }

    getAccountsList() {
        const activeEmail = this.account && this.account.email ? this.account.email.toLowerCase() : '';
        return this.loadStoredAccounts()
            .map(a => this.sanitizePublicAccount(a))
            .filter(Boolean)
            .map(a => ({
                ...a,
                active: Boolean(activeEmail && a.email === activeEmail)
            }));
    }

    switchAccount(email) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return { ok: false, error: 'Account email is required.' };
        const accounts = [...this.loadStoredAccounts()];
        const idx = accounts.findIndex(a => a && String(a.email).toLowerCase() === cleanEmail);
        if (idx === -1) {
            return { ok: false, error: 'Saved account not found.' };
        }
        const now = new Date().toISOString();
        accounts[idx] = {
            ...accounts[idx],
            partition: accounts[idx].partition || NoraAuth.getPartitionForEmail(cleanEmail),
            signedInAt: now,
            updatedAt: now
        };
        this.saveStoredAccounts(accounts, cleanEmail);
        this.account = this.sanitizePublicAccount(accounts[idx]);
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmp = `${this.accountFile}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(this.account, null, 2), 'utf8');
            fs.renameSync(tmp, this.accountFile);
        } catch (_) {}
        return { ok: true, status: this.getStatus() };
    }

    removeAccount(email) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail) return { ok: false, error: 'Account email is required.' };

        const accounts = this.loadStoredAccounts();
        const remaining = accounts.filter(a => a && String(a.email).toLowerCase() !== cleanEmail);
        if (remaining.length === accounts.length) {
            return { ok: false, error: 'Account not found.' };
        }

        const wasActive = Boolean(this.account && this.account.email === cleanEmail);
        let nextActiveEmail = this.account ? this.account.email : null;
        if (wasActive) {
            nextActiveEmail = remaining.length > 0 ? String(remaining[0].email).toLowerCase() : null;
        }
        this.saveStoredAccounts(remaining, nextActiveEmail);
        this.account = nextActiveEmail ? this.sanitizePublicAccount(remaining.find(a => String(a.email).toLowerCase() === nextActiveEmail)) : null;

        if (!this.account) {
            for (const candidate of [this.accountFile, this.legacyAccountFile]) {
                try {
                    if (candidate && fs.existsSync(candidate)) fs.rmSync(candidate, { force: true });
                } catch (_) {}
            }
        }
        return { ok: true, status: this.getStatus() };
    }

    getStatus() {
        const cfg = this.loadConfig();
        const hasClientId = Boolean(cfg.googleClientId);
        return {
            signedIn: Boolean(this.account && this.account.email),
            account: this.account,
            accounts: this.getAccountsList(),
            activePartition: this.getActivePartition(),
            hasClientId,
            hasClientSecret: Boolean(cfg.googleClientSecret),
            clientIdPreview: hasClientId
                ? `${cfg.googleClientId.slice(0, 14)}...${cfg.googleClientId.slice(-26)}`
                : ''
        };
    }

    registerCloudAccount({ name = '', email = '', password = '' } = {}) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanPassword = String(password || '');
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return { ok: false, error: 'Please enter a valid email address.' };
        }
        if (cleanPassword.length < 6) {
            return { ok: false, error: 'Password must be at least 6 characters long.' };
        }

        const accounts = this.loadStoredAccounts();
        const existingIdx = accounts.findIndex(a => a && String(a.email).toLowerCase() === cleanEmail);
        if (existingIdx !== -1 && accounts[existingIdx].passwordHash) {
            return { ok: false, error: 'An account with this email already exists. Please Sign In instead.' };
        }

        const cleanName = String(name || '').trim() || cleanEmail.split('@')[0];
        const { salt, hash } = this.hashPassword(cleanPassword);
        const now = new Date().toISOString();
        const sub = (existingIdx !== -1 && accounts[existingIdx].sub)
            ? accounts[existingIdx].sub
            : `nora-${crypto.randomBytes(6).toString('hex')}`;

        this.saveAccount({
            sub,
            email: cleanEmail,
            name: cleanName,
            givenName: cleanName.split(/\s+/)[0],
            picture: '',
            provider: 'nora-cloud',
            partition: NoraAuth.getPartitionForEmail(cleanEmail),
            signedInAt: now
        }, {
            passwordSalt: salt,
            passwordHash: hash
        });
        return { ok: true, status: this.getStatus() };
    }

    signInCloudAccount({ email = '', password = '' } = {}) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanPassword = String(password || '');
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return { ok: false, error: 'Please enter a valid email address.' };
        }
        if (!cleanPassword) {
            return { ok: false, error: 'Please enter your password.' };
        }

        const accounts = this.loadStoredAccounts();
        const record = accounts.find(a => a && String(a.email).toLowerCase() === cleanEmail);
        if (!record) {
            return { ok: false, error: 'No NORA Cloud account found for this email. Click Sign Up to create one.' };
        }

        let extraSecrets = null;
        if (record.passwordHash && record.passwordSalt) {
            if (!this.verifyPassword(cleanPassword, record.passwordSalt, record.passwordHash)) {
                return { ok: false, error: 'Incorrect password. Please try again.' };
            }
        } else {
            if (cleanPassword.length < 6) {
                return { ok: false, error: 'Password must be at least 6 characters long.' };
            }
            const { salt, hash } = this.hashPassword(cleanPassword);
            extraSecrets = { passwordSalt: salt, passwordHash: hash };
        }

        this.saveAccount({
            ...record,
            provider: 'nora-cloud',
            signedInAt: new Date().toISOString()
        }, extraSecrets);
        return { ok: true, status: this.getStatus() };
    }

    signInLocalAccount({ name = '', email = '', password = '' } = {}) {
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return { ok: false, error: 'Please enter a valid email address.' };
        }

        const accounts = this.loadStoredAccounts();
        const existing = accounts.find(a => a && String(a.email).toLowerCase() === cleanEmail);

        if (existing && existing.passwordHash) {
            if (!password) {
                return { ok: false, error: 'This email has a password. Use the NORA Cloud Sign In modal.' };
            }
            return this.signInCloudAccount({ email: cleanEmail, password });
        }

        if (password && String(password).length >= 6) {
            return this.registerCloudAccount({ name, email: cleanEmail, password });
        }

        const cleanName = String(name || '').trim() || (existing && existing.name) || cleanEmail.split('@')[0];
        const now = new Date().toISOString();
        const sub = (existing && existing.sub) || `local-${crypto.randomBytes(6).toString('hex')}`;

        this.saveAccount({
            sub,
            email: cleanEmail,
            name: cleanName,
            givenName: cleanName.split(/\s+/)[0],
            picture: '',
            provider: 'local',
            partition: NoraAuth.getPartitionForEmail(cleanEmail),
            signedInAt: now
        });
        return { ok: true, status: this.getStatus() };
    }

    configureAuthSessionHeaders(authSession) {
        if (!authSession) return;
        try {
            if (typeof authSession.setUserAgent === 'function') {
                authSession.setUserAgent(DESKTOP_AUTH_USER_AGENT);
            }
            if (authSession.webRequest && typeof authSession.webRequest.onBeforeSendHeaders === 'function') {
                authSession.webRequest.onBeforeSendHeaders(
                    {
                        urls: [
                            'https://accounts.google.com/*',
                            'https://*.google.com/*',
                            'https://accounts.youtube.com/*',
                            'https://*.gstatic.com/*'
                        ]
                    },
                    (details, callback) => {
                        const headers = { ...(details.requestHeaders || {}) };
                        for (const key of Object.keys(headers)) {
                            const lower = key.toLowerCase();
                            if (lower === 'user-agent' || lower.startsWith('sec-ch-ua') || lower === 'x-requested-with') {
                                delete headers[key];
                            }
                        }
                        headers['User-Agent'] = DESKTOP_AUTH_USER_AGENT;
                        callback({ cancel: false, requestHeaders: headers });
                    }
                );
            }
        } catch (err) {
            console.warn('[NoraAuth] Could not configure auth session headers:', err.message);
        }
    }

    cancelPendingAuth() {
        if (this.activeTimer) {
            clearTimeout(this.activeTimer);
            this.activeTimer = null;
        }
        if (this.activeAuthWindow) {
            const win = this.activeAuthWindow;
            this.activeAuthWindow = null;
            try {
                if (!win.isDestroyed()) win.close();
            } catch (_) {}
        }
        if (this.activeServer) {
            try { this.activeServer.close(); } catch (_) {}
            this.activeServer = null;
        }
    }

    readJsonBody(req) {
        return new Promise((resolve, reject) => {
            let body = '';
            req.on('data', (chunk) => {
                body += chunk;
                if (body.length > 64 * 1024) {
                    reject(new Error('Request payload too large'));
                }
            });
            req.on('end', () => {
                try {
                    resolve(body ? JSON.parse(body) : {});
                } catch (err) {
                    reject(err);
                }
            });
            req.on('error', reject);
        });
    }

    buildGoogleAuthUrl({ clientId, redirectUri, codeChallenge, state, promptMode }) {
        const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        authUrl.searchParams.set('client_id', clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('scope', 'openid email profile');
        authUrl.searchParams.set('code_challenge', codeChallenge);
        authUrl.searchParams.set('code_challenge_method', 'S256');
        authUrl.searchParams.set('state', state);
        authUrl.searchParams.set('prompt', promptMode);
        return authUrl.toString();
    }

    async exchangeGoogleCode({ clientId, clientSecret, code, codeVerifier, redirectUri }) {
        const tokenParams = {
            client_id: clientId,
            code,
            code_verifier: codeVerifier,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri
        };
        if (clientSecret) {
            tokenParams.client_secret = clientSecret;
        }

        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(tokenParams).toString(),
            signal: AbortSignal.timeout(12000)
        });
        const tokenData = await tokenRes.json().catch(() => ({}));
        return { ok: tokenRes.ok && Boolean(tokenData.access_token), status: tokenRes.status, data: tokenData };
    }

    async startGoogleOAuth(mode = 'signin') {
        this.cancelPendingAuth();

        const authMode = mode === 'signup' ? 'signup' : 'signin';
        const cfg = this.loadConfig();
        const codeVerifier = toBase64Url(crypto.randomBytes(32));
        const codeChallenge = toBase64Url(crypto.createHash('sha256').update(codeVerifier).digest());
        const expectedState = crypto.randomBytes(16).toString('hex');
        const promptMode = authMode === 'signup' ? 'select_account consent' : 'select_account';

        return new Promise((resolve) => {
            let settled = false;
            let launchedExternalFallback = false;

            const finish = (payload) => {
                if (settled) return;
                settled = true;
                this.cancelPendingAuth();
                resolve(payload);
            };

            const notifyModalPage = (noticeKey) => {
                if (!this.activeAuthWindow || this.activeAuthWindow.isDestroyed() || !this.activeServer) return;
                const address = this.activeServer.address();
                if (!address || !address.port) return;
                const nextUrl = `http://127.0.0.1:${address.port}/auth?mode=${authMode}&notice=${encodeURIComponent(noticeKey)}`;
                this.activeAuthWindow.loadURL(nextUrl, { userAgent: DESKTOP_AUTH_USER_AGENT }).catch(() => {});
            };

            const server = http.createServer(async (req, res) => {
                try {
                    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

                    if (reqUrl.pathname === '/auth' && req.method === 'GET') {
                        const pageMode = reqUrl.searchParams.get('mode') === 'signup' ? 'signup' : authMode;
                        const noticeParam = reqUrl.searchParams.get('notice') || '';
                        const waitingExternal = reqUrl.searchParams.get('waiting') === '1';
                        const savedProfiles = this.loadStoredAccounts().map(a => ({
                            email: a.email,
                            name: a.name,
                            hasPassword: Boolean(a.passwordHash)
                        }));
                        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end(this.renderInAppAuthPage(pageMode, savedProfiles, noticeParam, waitingExternal));
                        return;
                    }

                    if (reqUrl.pathname === '/google-oauth' && req.method === 'GET') {
                        if (!cfg.googleClientId || /PASTE_/i.test(cfg.googleClientId) || !cfg.googleClientId.includes('.apps.googleusercontent.com')) {
                            res.writeHead(302, { Location: `/auth?mode=${authMode}&notice=google_unconfigured` });
                            res.end();
                            return;
                        }
                        const address = server.address();
                        const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
                        const googleUrl = this.buildGoogleAuthUrl({
                            clientId: cfg.googleClientId,
                            redirectUri,
                            codeChallenge,
                            state: expectedState,
                            promptMode
                        });
                        res.writeHead(302, { Location: googleUrl });
                        res.end();
                        return;
                    }

                    if (reqUrl.pathname === '/google-oauth-external' && req.method === 'POST') {
                        if (!cfg.googleClientId || /PASTE_/i.test(cfg.googleClientId) || !cfg.googleClientId.includes('.apps.googleusercontent.com')) {
                            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
                            res.end(JSON.stringify({ ok: false, error: 'Google OAuth Client ID is not configured.' }));
                            return;
                        }
                        const address = server.address();
                        const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
                        const googleUrl = this.buildGoogleAuthUrl({
                            clientId: cfg.googleClientId,
                            redirectUri,
                            codeChallenge,
                            state: expectedState,
                            promptMode
                        });
                        launchedExternalFallback = true;
                        await shell.openExternal(googleUrl);
                        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                        res.end(JSON.stringify({ ok: true }));
                        return;
                    }

                    if (reqUrl.pathname === '/nora-cloud/auth' && req.method === 'POST') {
                        const body = await this.readJsonBody(req).catch(() => ({}));
                        const action = body.action === 'signup'
                            ? 'signup'
                            : (body.action === 'quick' ? 'quick' : 'signin');

                        let result;
                        if (action === 'signup') {
                            result = this.registerCloudAccount({
                                name: body.name,
                                email: body.email,
                                password: body.password
                            });
                        } else if (action === 'quick') {
                            result = this.switchAccount(body.email);
                        } else {
                            result = this.signInCloudAccount({
                                email: body.email,
                                password: body.password
                            });
                        }

                        if (!result || !result.ok) {
                            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
                            res.end(JSON.stringify({ ok: false, error: (result && result.error) || 'Authentication failed.' }));
                            return;
                        }

                        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                        res.end(JSON.stringify({ ok: true, status: result.status }));
                        setTimeout(() => {
                            finish({ ok: true, status: result.status });
                        }, 160);
                        return;
                    }

                    if (reqUrl.pathname === '/nora-cloud/cancel' && req.method === 'POST') {
                        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                        res.end(JSON.stringify({ ok: true }));
                        finish({ ok: false, error: 'Sign-in cancelled.' });
                        return;
                    }

                    if (reqUrl.pathname === '/oauth2callback') {
                        const errorParam = reqUrl.searchParams.get('error');
                        const code = reqUrl.searchParams.get('code');
                        const state = reqUrl.searchParams.get('state');

                        if (errorParam) {
                            if (launchedExternalFallback) {
                                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                                res.end(this.renderCallbackPage(false, `Google Sign-In cancelled (${errorParam}). Return to NORA Browser.`));
                                notifyModalPage('google_cancelled');
                                return;
                            }
                            res.writeHead(302, { Location: `/auth?mode=${authMode}&notice=google_cancelled` });
                            res.end();
                            return;
                        }

                        if (!code || state !== expectedState) {
                            if (launchedExternalFallback) {
                                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
                                res.end(this.renderCallbackPage(false, 'Could not verify OAuth callback state. Return to NORA Browser to try again.'));
                                notifyModalPage('google_state_error');
                                return;
                            }
                            res.writeHead(302, { Location: `/auth?mode=${authMode}&notice=google_state_error` });
                            res.end();
                            return;
                        }

                        const address = server.address();
                        const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;

                        const exchange = await this.exchangeGoogleCode({
                            clientId: cfg.googleClientId,
                            clientSecret: cfg.googleClientSecret,
                            code,
                            codeVerifier,
                            redirectUri
                        });

                        if (!exchange.ok) {
                            const rawErr = String(exchange.data?.error_description || exchange.data?.error || '');
                            const noticeKey = /client_secret/i.test(rawErr)
                                ? 'google_secret_needed'
                                : (rawErr || `Google sign-in could not complete (HTTP ${exchange.status}).`);
                            if (launchedExternalFallback) {
                                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                                res.end(this.renderCallbackPage(false, this.resolveNoticeMessage(noticeKey)));
                                notifyModalPage(noticeKey);
                                return;
                            }
                            res.writeHead(302, { Location: `/auth?mode=${authMode}&notice=${encodeURIComponent(noticeKey)}` });
                            res.end();
                            return;
                        }

                        const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                            headers: { Authorization: `Bearer ${exchange.data.access_token}` },
                            signal: AbortSignal.timeout(10000)
                        });
                        const profile = await userRes.json().catch(() => ({}));
                        if (!userRes.ok || !profile.email) {
                            if (launchedExternalFallback) {
                                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                                res.end(this.renderCallbackPage(false, 'Could not fetch Google profile information. Return to NORA Browser.'));
                                notifyModalPage('google_profile_error');
                                return;
                            }
                            res.writeHead(302, { Location: `/auth?mode=${authMode}&notice=google_profile_error` });
                            res.end();
                            return;
                        }

                        const account = this.saveAccount({
                            sub: profile.sub || '',
                            name: profile.name || profile.given_name || profile.email,
                            givenName: profile.given_name || '',
                            email: profile.email,
                            picture: profile.picture || '',
                            provider: 'google',
                            partition: NoraAuth.getPartitionForEmail(profile.email),
                            signedInAt: new Date().toISOString()
                        });

                        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end(this.renderCallbackPage(true, `Signed in as ${account.name} (${account.email}). You can close this tab and return to NORA Browser.`));
                        setTimeout(() => {
                            finish({ ok: true, status: this.getStatus() });
                        }, 180);
                        return;
                    }

                    res.writeHead(404, { 'Content-Type': 'text/plain' });
                    res.end('Not found');
                } catch (err) {
                    const msg = err && err.message ? err.message : 'Authentication failed.';
                    try {
                        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
                        res.end(JSON.stringify({ ok: false, error: msg }));
                    } catch (_) {}
                }
            });

            this.activeServer = server;
            server.on('error', (err) => {
                finish({ ok: false, error: `Auth server error: ${err.message}` });
            });

            server.listen(0, '127.0.0.1', () => {
                try {
                    const address = server.address();
                    const authPageUrl = `http://127.0.0.1:${address.port}/auth?mode=${authMode}`;
                    const parentWin = this.getParentWindow();
                    const hasValidParent = Boolean(parentWin && !parentWin.isDestroyed());

                    const authSession = session && typeof session.fromPartition === 'function'
                        ? session.fromPartition(AUTH_PARTITION)
                        : null;
                    this.configureAuthSessionHeaders(authSession);

                    const authWin = new BrowserWindow({
                        width: 470,
                        height: 690,
                        parent: hasValidParent ? parentWin : undefined,
                        modal: hasValidParent,
                        resizable: false,
                        minimizable: false,
                        maximizable: false,
                        show: false,
                        autoHideMenuBar: true,
                        backgroundColor: '#070a13',
                        title: 'NORA Cloud Account',
                        webPreferences: {
                            nodeIntegration: false,
                            contextIsolation: true,
                            sandbox: true,
                            partition: AUTH_PARTITION
                        }
                    });

                    this.activeAuthWindow = authWin;
                    authWin.setMenuBarVisibility(false);
                    authWin.webContents.setUserAgent(DESKTOP_AUTH_USER_AGENT);
                    authWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
                    authWin.on('page-title-updated', (e) => {
                        e.preventDefault();
                        if (!authWin.isDestroyed()) authWin.setTitle('NORA Cloud Account');
                    });

                    authWin.webContents.on('did-finish-load', async () => {
                        if (authWin.isDestroyed()) return;
                        const currentUrl = authWin.webContents.getURL() || '';
                        if (!/^https:\/\/accounts\.google\.com\//i.test(currentUrl)) return;

                        if (/\/signin\/rejected|disallowed_useragent/i.test(currentUrl)) {
                            notifyModalPage('google_blocked');
                            return;
                        }
                        try {
                            const blocked = await authWin.webContents.executeJavaScript(`
                                (() => {
                                    const txt = (document.body && document.body.innerText ? document.body.innerText : '').toLowerCase();
                                    return txt.includes('browser or app may not be secure')
                                        || txt.includes('disallowed_useragent')
                                        || (txt.includes("couldn't sign you in") && txt.includes('try using a different browser'));
                                })()
                            `);
                            if (blocked) {
                                notifyModalPage('google_blocked');
                            }
                        } catch (_) {}
                    });

                    authWin.once('ready-to-show', () => {
                        if (!authWin.isDestroyed()) authWin.show();
                    });

                    authWin.on('closed', () => {
                        this.activeAuthWindow = null;
                        if (!settled) {
                            finish({ ok: false, error: 'Sign-in cancelled.' });
                        }
                    });

                    authWin.loadURL(authPageUrl, { userAgent: DESKTOP_AUTH_USER_AGENT }).catch((err) => {
                        finish({ ok: false, error: `Could not load NORA Cloud Account window: ${err.message}` });
                    });
                } catch (err) {
                    finish({ ok: false, error: `Could not open NORA Cloud Account window: ${err.message}` });
                }
            });

            this.activeTimer = setTimeout(() => {
                finish({ ok: false, error: 'Sign-in timed out. Please try again.' });
            }, 180000);
        });
    }

    signOut() {
        this.cancelPendingAuth();
        this.account = null;
        this.saveStoredAccounts(this.loadStoredAccounts(), null);
        for (const candidate of [this.accountFile, this.legacyAccountFile]) {
            try {
                if (candidate && fs.existsSync(candidate)) {
                    fs.rmSync(candidate, { force: true });
                }
            } catch (err) {
                console.warn('[NoraAuth] Failed to remove account file:', err.message);
            }
        }
        return { ok: true, status: this.getStatus() };
    }

    resolveNoticeMessage(noticeParam = '') {
        if (!noticeParam) return '';
        if (noticeParam === 'google_blocked') {
            return 'Google flagged this embedded sign-in for your account. Click "Open in System Browser (Complete Login)" below to finish login smoothly, or sign in with email.';
        }
        if (noticeParam === 'google_secret_needed') {
            return 'Google OAuth requires a Client Secret for this Google Cloud Client ID. Please sign in with Email + Password below, or add googleClientSecret to nora-auth.json.';
        }
        if (noticeParam === 'google_cancelled') {
            return 'Google sign-in was cancelled. You can try again, use System Browser fallback, or continue with email below.';
        }
        if (noticeParam === 'google_state_error' || noticeParam === 'google_profile_error') {
            return 'Could not verify Google session. Please try again or continue with email below.';
        }
        if (noticeParam === 'google_unconfigured') {
            return 'Google OAuth Client ID is not configured. Continue with email below.';
        }
        return noticeParam;
    }

    renderInAppAuthPage(defaultMode = 'signin', savedProfiles = [], noticeParam = '', waitingExternal = false) {
        const isSignup = defaultMode === 'signup';
        const isBlockedNotice = noticeParam === 'google_blocked';
        const profilesJson = JSON.stringify(savedProfiles).replace(/</g, '\\u003c');
        const initialNotice = escapeHtml(
            waitingExternal
                ? 'Complete Google sign-in in your opened browser window — NORA Cloud will log you in automatically.'
                : this.resolveNoticeMessage(noticeParam)
        );
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>NORA Cloud Account</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    background:
      radial-gradient(circle at 18% 0%, rgba(56, 189, 248, 0.2), transparent 52%),
      radial-gradient(circle at 85% 100%, rgba(14, 165, 233, 0.14), transparent 50%),
      #070a13;
    color: #f8fafc;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    padding: 20px 22px 16px;
    display: flex;
    flex-direction: column;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
  }
  .brand-logo {
    width: 42px;
    height: 42px;
    border-radius: 12px;
    background: linear-gradient(145deg, rgba(15, 23, 42, 0.95), rgba(30, 41, 59, 0.9));
    border: 1px solid rgba(56, 189, 248, 0.35);
    box-shadow: 0 0 18px rgba(56, 189, 248, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .brand-title {
    font-size: 18px;
    font-weight: 800;
    letter-spacing: -0.01em;
    color: #e0f2fe;
  }
  .brand-sub {
    font-size: 12px;
    color: #94a3b8;
    margin-top: 2px;
  }
  .google-cta-btn {
    width: 100%;
    border: 1px solid rgba(125, 211, 252, 0.45);
    border-radius: 11px;
    padding: 11px 14px;
    background: linear-gradient(135deg, #38bdf8, #0284c7);
    color: #020617;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    box-shadow: 0 8px 24px rgba(2, 132, 199, 0.34);
    transition: transform 0.12s ease, filter 0.15s ease;
  }
  .google-cta-btn:hover { filter: brightness(1.07); transform: translateY(-1px); }
  .google-cta-btn:active { transform: translateY(0); }
  .google-fallback-btn {
    width: 100%;
    margin-top: 8px;
    border: 1px solid ${isBlockedNotice ? 'rgba(56, 189, 248, 0.7)' : 'rgba(148, 163, 184, 0.26)'};
    border-radius: 9px;
    padding: 8px 12px;
    background: ${isBlockedNotice ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 23, 42, 0.75)'};
    color: ${isBlockedNotice ? '#e0f2fe' : '#cbd5e1'};
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .google-fallback-btn:hover { background: rgba(56, 189, 248, 0.22); color: #ffffff; }
  .google-icon-wrap {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .divider {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 12px 0 10px;
    color: #94a3b8;
    font-size: 11.5px;
    text-transform: lowercase;
    letter-spacing: 0.02em;
  }
  .divider::before,
  .divider::after {
    content: "";
    flex: 1;
    height: 1px;
    background: rgba(148, 163, 184, 0.22);
  }
  .tabs {
    display: flex;
    gap: 6px;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 10px;
    padding: 4px;
    margin-bottom: 10px;
  }
  .tab-btn {
    flex: 1;
    border: none;
    background: transparent;
    color: #94a3b8;
    font-size: 12.5px;
    font-weight: 600;
    padding: 7px;
    border-radius: 7px;
    cursor: pointer;
  }
  .tab-btn.active {
    background: rgba(56, 189, 248, 0.2);
    color: #7dd3fc;
  }
  .card {
    background: rgba(15, 23, 42, 0.88);
    border: 1px solid rgba(56, 189, 248, 0.2);
    border-radius: 13px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .field { display: flex; flex-direction: column; gap: 4px; }
  .field label { font-size: 11.5px; font-weight: 600; color: #cbd5e1; }
  .field input {
    width: 100%;
    padding: 9px 11px;
    border-radius: 8px;
    border: 1px solid rgba(148, 163, 184, 0.26);
    background: rgba(2, 6, 23, 0.8);
    color: #f8fafc;
    font-size: 13px;
    outline: none;
  }
  .field input:focus { border-color: #38bdf8; }
  .email-submit-btn {
    width: 100%;
    border: 1px solid rgba(56, 189, 248, 0.42);
    border-radius: 9px;
    padding: 10px 14px;
    background: rgba(56, 189, 248, 0.16);
    color: #e0f2fe;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    margin-top: 2px;
  }
  .email-submit-btn:hover { background: rgba(56, 189, 248, 0.25); }
  .email-submit-btn:disabled { opacity: 0.6; cursor: default; }
  .cancel-btn {
    width: 100%;
    border: 1px solid rgba(148, 163, 184, 0.22);
    border-radius: 9px;
    padding: 8px 14px;
    background: transparent;
    color: #94a3b8;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .cancel-btn:hover { background: rgba(255, 255, 255, 0.05); color: #e2e8f0; }
  .status {
    min-height: 16px;
    font-size: 11.5px;
    line-height: 1.4;
    color: #6ee7b7;
  }
  .status.error { color: #fca5a5; }
  .saved-box {
    margin-top: 10px;
    display: none;
    flex-direction: column;
    gap: 6px;
  }
  .saved-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #94a3b8; }
  .profile-pill {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 11px;
    border-radius: 9px;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.2);
    color: #e2e8f0;
    font-size: 12px;
    cursor: pointer;
    text-align: left;
  }
  .profile-pill:hover { border-color: #38bdf8; }
  .profile-pill small { color: #94a3b8; font-size: 11px; }
</style>
</head>
<body>
  <div class="brand">
    <div class="brand-logo">${NORA_WOLF_LOGO_SVG}</div>
    <div>
      <div class="brand-title">NORA Cloud Account</div>
      <div class="brand-sub">Sign in once to personalize your NORA Browser experience</div>
    </div>
  </div>

  <button type="button" class="google-cta-btn" id="btn-google-oauth">
    <span class="google-icon-wrap">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"/>
        <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.14 7.21 24 12 24z"/>
        <path fill="#FBBC05" d="M5.03 14.02A7.2 7.2 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.16l4-3.14z"/>
        <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.84l4 3.14C6.01 6.94 8.76 4.75 12 4.75z"/>
      </svg>
    </span>
    <span>Continue with Google (NORA Cloud)</span>
  </button>
  <button type="button" class="google-fallback-btn" id="btn-google-external">Open in System Browser (Complete Login)</button>

  <div class="divider">or continue with email</div>

  <div class="tabs">
    <button type="button" class="tab-btn ${isSignup ? '' : 'active'}" id="tab-signin">Sign In</button>
    <button type="button" class="tab-btn ${isSignup ? 'active' : ''}" id="tab-signup">Sign Up</button>
  </div>

  <form class="card" id="auth-form">
    <div class="field" id="name-field" style="display:${isSignup ? 'flex' : 'none'};">
      <label for="inp-name">Full Name</label>
      <input type="text" id="inp-name" placeholder="Your name" autocomplete="name">
    </div>
    <div class="field">
      <label for="inp-email">Email Address</label>
      <input type="email" id="inp-email" placeholder="you@example.com" autocomplete="email" required>
    </div>
    <div class="field">
      <label for="inp-pass">Password</label>
      <input type="password" id="inp-pass" placeholder="Min 6 characters" autocomplete="${isSignup ? 'new-password' : 'current-password'}" required>
    </div>
    <div class="field" id="confirm-field" style="display:${isSignup ? 'flex' : 'none'};">
      <label for="inp-confirm">Confirm Password</label>
      <input type="password" id="inp-confirm" placeholder="Repeat password" autocomplete="new-password">
    </div>
    <div class="status ${initialNotice && !waitingExternal ? 'error' : ''}" id="auth-status">${initialNotice}</div>
    <button type="submit" class="email-submit-btn" id="btn-submit">${isSignup ? 'Create NORA Account' : 'Sign In with Email'}</button>
    <button type="button" class="cancel-btn" id="btn-cancel">Cancel</button>
  </form>

  <div class="saved-box" id="saved-box">
    <div class="saved-label">Saved NORA Profiles</div>
    <div id="saved-list" style="display:flex;flex-direction:column;gap:6px;"></div>
  </div>

  <script>
    (function () {
      let mode = ${isSignup ? "'signup'" : "'signin'"};
      const savedProfiles = ${profilesJson};
      const btnGoogleOAuth = document.getElementById('btn-google-oauth');
      const btnGoogleExternal = document.getElementById('btn-google-external');
      const tabSignIn = document.getElementById('tab-signin');
      const tabSignUp = document.getElementById('tab-signup');
      const nameField = document.getElementById('name-field');
      const confirmField = document.getElementById('confirm-field');
      const inpName = document.getElementById('inp-name');
      const inpEmail = document.getElementById('inp-email');
      const inpPass = document.getElementById('inp-pass');
      const inpConfirm = document.getElementById('inp-confirm');
      const btnSubmit = document.getElementById('btn-submit');
      const btnCancel = document.getElementById('btn-cancel');
      const statusEl = document.getElementById('auth-status');
      const savedBox = document.getElementById('saved-box');
      const savedList = document.getElementById('saved-list');

      function setStatus(msg, isError) {
        statusEl.textContent = msg || '';
        statusEl.className = 'status' + (isError ? ' error' : '');
      }

      function applyMode(nextMode) {
        mode = nextMode === 'signup' ? 'signup' : 'signin';
        tabSignIn.classList.toggle('active', mode === 'signin');
        tabSignUp.classList.toggle('active', mode === 'signup');
        nameField.style.display = mode === 'signup' ? 'flex' : 'none';
        confirmField.style.display = mode === 'signup' ? 'flex' : 'none';
        btnSubmit.textContent = mode === 'signup' ? 'Create NORA Account' : 'Sign In with Email';
        setStatus('', false);
      }

      btnGoogleOAuth.addEventListener('click', () => {
        btnGoogleOAuth.disabled = true;
        setStatus('Connecting to Google inside NORA Browser...', false);
        window.location.href = '/google-oauth';
      });

      btnGoogleExternal.addEventListener('click', async () => {
        btnGoogleExternal.disabled = true;
        setStatus('Opening system browser to finish Google Sign-In...', false);
        try {
          const res = await fetch('/google-oauth-external', { method: 'POST' }).then(r => r.json());
          if (res && res.ok) {
            setStatus('Complete Google sign-in in the browser window — NORA will log you in automatically.', false);
          } else {
            setStatus((res && res.error) || 'Could not open system browser.', true);
            btnGoogleExternal.disabled = false;
          }
        } catch (err) {
          setStatus('Could not launch system browser fallback.', true);
          btnGoogleExternal.disabled = false;
        }
      });

      tabSignIn.addEventListener('click', () => applyMode('signin'));
      tabSignUp.addEventListener('click', () => applyMode('signup'));

      if (Array.isArray(savedProfiles) && savedProfiles.length > 0) {
        savedBox.style.display = 'flex';
        savedProfiles.forEach((p) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'profile-pill';
          const left = document.createElement('span');
          left.textContent = (p.name || p.email) + ' (' + p.email + ')';
          const right = document.createElement('small');
          right.textContent = p.hasPassword ? 'Enter password' : '1-click switch';
          btn.appendChild(left);
          btn.appendChild(right);
          btn.addEventListener('click', async () => {
            if (!p.hasPassword) {
              setStatus('Switching profile...', false);
              const res = await fetch('/nora-cloud/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'quick', name: p.name, email: p.email })
              }).then(r => r.json()).catch(() => ({ ok: false, error: 'Failed to switch.' }));
              if (res && res.ok) {
                setStatus('Signed in! Returning to NORA...', false);
              } else {
                setStatus((res && res.error) || 'Sign-in failed.', true);
              }
            } else {
              applyMode('signin');
              inpEmail.value = p.email || '';
              inpPass.focus();
            }
          });
          savedList.appendChild(btn);
        });
      }

      btnCancel.addEventListener('click', async () => {
        await fetch('/nora-cloud/cancel', { method: 'POST' }).catch(() => {});
      });

      document.getElementById('auth-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = inpName.value.trim();
        const email = inpEmail.value.trim();
        const password = inpPass.value;
        const confirm = inpConfirm.value;

        if (!email || !email.includes('@')) {
          setStatus('Please enter a valid email address.', true);
          inpEmail.focus();
          return;
        }
        if (!password || password.length < 6) {
          setStatus('Password must be at least 6 characters.', true);
          inpPass.focus();
          return;
        }
        if (mode === 'signup' && password !== confirm) {
          setStatus('Passwords do not match.', true);
          inpConfirm.focus();
          return;
        }

        btnSubmit.disabled = true;
        setStatus(mode === 'signup' ? 'Creating NORA Cloud account...' : 'Signing in...', false);
        try {
          const res = await fetch('/nora-cloud/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: mode, name, email, password })
          }).then(r => r.json());

          if (res && res.ok) {
            setStatus('Signed in successfully!', false);
          } else {
            setStatus((res && res.error) || 'Authentication failed.', true);
            btnSubmit.disabled = false;
          }
        } catch (err) {
          setStatus('Could not complete sign-in.', true);
          btnSubmit.disabled = false;
        }
      });
    })();
  </script>
</body>
</html>`;
    }

    renderCallbackPage(ok, message) {
        const safeMsg = escapeHtml(message);
        const accent = ok ? '#38bdf8' : '#f87171';
        const title = ok ? 'NORA Cloud Account Connected' : 'NORA Cloud Sign-In';
        return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>NORA Cloud Account</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070a13;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:420px;padding:28px 32px;border-radius:16px;background:#0f172a;border:1px solid rgba(56,189,248,0.28);text-align:center;">
    <div style="margin-bottom:12px;">${NORA_WOLF_LOGO_SVG}</div>
    <div style="font-size:18px;font-weight:700;color:${accent};margin-bottom:10px;">${title}</div>
    <div style="font-size:13.5px;line-height:1.5;color:#cbd5e1;">${safeMsg}</div>
  </div>
</body>
</html>`;
    }
}

module.exports = NoraAuth;
