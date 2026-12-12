const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { URL } = require('url');
const { app, BrowserWindow } = require('electron');

const DEFAULT_GOOGLE_CLIENT_ID = '479150754323-erk12ci28q4q02lon7o8tu20k88hqc12.apps.googleusercontent.com';
const CHROME_DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function toBase64Url(buf) {
    return buf
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
}

class NoraAuth {
    constructor(options = {}) {
        this.userDataDir = options.userDataDir
            ? path.resolve(options.userDataDir)
            : ((app && typeof app.getPath === 'function')
                ? app.getPath('userData')
                : path.join(__dirname, '..', 'pendrive-store', 'userData'));

        this.accountFile = path.join(this.userDataDir, 'nora-account.json');
        this.configFile = this.resolveConfigPath(options.configPath);
        this.getParentWindow = typeof options.getParentWindow === 'function' ? options.getParentWindow : () => null;
        this.activeServer = null;
        this.activeTimer = null;
        this.activeAuthWindow = null;

        this.ensureTemplateConfig();
        this.account = this.loadAccount();
    }

    resolveConfigPath(customPath = null) {
        if (customPath) return path.resolve(customPath);
        if (process.env.NORA_DATA_DIR) {
            return path.join(path.resolve(process.env.NORA_DATA_DIR), 'nora-auth.json');
        }
        return path.join(__dirname, '..', 'data', 'nora-auth.json');
    }

    ensureTemplateConfig() {
        try {
            const dir = path.dirname(this.configFile);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            if (!fs.existsSync(this.configFile)) {
                fs.writeFileSync(this.configFile, JSON.stringify({ googleClientId: DEFAULT_GOOGLE_CLIENT_ID }, null, 2) + '\n', 'utf8');
            }
        } catch (err) {
            console.warn('[NoraAuth] Could not initialize nora-auth.json:', err.message);
        }
    }

    loadConfig() {
        try {
            if (fs.existsSync(this.configFile)) {
                const parsed = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
                const id = typeof parsed?.googleClientId === 'string' ? parsed.googleClientId.trim() : '';
                return {
                    googleClientId: id || DEFAULT_GOOGLE_CLIENT_ID
                };
            }
        } catch (err) {
            console.warn('[NoraAuth] Failed to read nora-auth.json:', err.message);
        }
        return { googleClientId: DEFAULT_GOOGLE_CLIENT_ID };
    }

    saveClientId(clientId) {
        const clean = String(clientId || '').trim();
        if (!clean || !clean.includes('.apps.googleusercontent.com')) {
            return {
                ok: false,
                error: 'Please enter a valid Google OAuth Client ID ending in .apps.googleusercontent.com'
            };
        }
        try {
            const dir = path.dirname(this.configFile);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(this.configFile, JSON.stringify({ googleClientId: clean }, null, 2) + '\n', 'utf8');
            return { ok: true, status: this.getStatus() };
        } catch (err) {
            return { ok: false, error: err && err.message ? err.message : 'Failed to save Client ID.' };
        }
    }

    loadAccount() {
        try {
            if (fs.existsSync(this.accountFile)) {
                const parsed = JSON.parse(fs.readFileSync(this.accountFile, 'utf8'));
                if (parsed && parsed.email) {
                    return {
                        sub: parsed.sub || '',
                        name: parsed.name || parsed.email,
                        givenName: parsed.givenName || '',
                        email: parsed.email,
                        picture: parsed.picture || '',
                        signedInAt: parsed.signedInAt || new Date().toISOString()
                    };
                }
            }
        } catch (err) {
            console.warn('[NoraAuth] Failed to load nora-account.json:', err.message);
        }
        return null;
    }

    saveAccount(account) {
        if (!fs.existsSync(this.userDataDir)) {
            fs.mkdirSync(this.userDataDir, { recursive: true });
        }
        const tmp = `${this.accountFile}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(account, null, 2), 'utf8');
        fs.renameSync(tmp, this.accountFile);
        this.account = account;
    }

    getStatus() {
        const cfg = this.loadConfig();
        const hasClientId = Boolean(cfg.googleClientId);
        return {
            signedIn: Boolean(this.account && this.account.email),
            account: this.account,
            hasClientId,
            clientIdPreview: hasClientId
                ? `${cfg.googleClientId.slice(0, 14)}...${cfg.googleClientId.slice(-26)}`
                : ''
        };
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

    async startGoogleOAuth(mode = 'signin') {
        const cfg = this.loadConfig();
        if (!cfg.googleClientId || /PASTE_/i.test(cfg.googleClientId) || !cfg.googleClientId.includes('.apps.googleusercontent.com')) {
            return {
                ok: false,
                error: 'Google Sign-In is temporarily unavailable. Please try again later.'
            };
        }

        this.cancelPendingAuth();

        const codeVerifier = toBase64Url(crypto.randomBytes(32));
        const codeChallenge = toBase64Url(crypto.createHash('sha256').update(codeVerifier).digest());
        const expectedState = crypto.randomBytes(16).toString('hex');
        const promptMode = mode === 'signup' ? 'consent select_account' : 'select_account';

        return new Promise((resolve) => {
            let settled = false;
            const finish = (payload) => {
                if (settled) return;
                settled = true;
                this.cancelPendingAuth();
                resolve(payload);
            };

            const server = http.createServer(async (req, res) => {
                try {
                    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
                    if (reqUrl.pathname !== '/oauth2callback') {
                        res.writeHead(404, { 'Content-Type': 'text/plain' });
                        res.end('Not found');
                        return;
                    }

                    const errorParam = reqUrl.searchParams.get('error');
                    const code = reqUrl.searchParams.get('code');
                    const state = reqUrl.searchParams.get('state');

                    if (errorParam) {
                        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end(this.renderCallbackPage(false, `Google Sign-In cancelled (${errorParam}). You can close this tab.`));
                        finish({ ok: false, error: `Google sign-in was cancelled (${errorParam}).` });
                        return;
                    }

                    if (!code || state !== expectedState) {
                        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end(this.renderCallbackPage(false, 'Invalid OAuth callback state. Please try again from NORA Browser.'));
                        finish({ ok: false, error: 'Invalid OAuth callback state.' });
                        return;
                    }

                    const address = server.address();
                    const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;

                    const tokenBody = new URLSearchParams({
                        client_id: cfg.googleClientId,
                        code,
                        code_verifier: codeVerifier,
                        grant_type: 'authorization_code',
                        redirect_uri: redirectUri
                    });

                    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: tokenBody.toString(),
                        signal: AbortSignal.timeout(12000)
                    });

                    const tokenData = await tokenRes.json().catch(() => ({}));
                    if (!tokenRes.ok || !tokenData.access_token) {
                        const msg = tokenData.error_description || tokenData.error || `Token exchange failed (HTTP ${tokenRes.status})`;
                        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end(this.renderCallbackPage(false, msg));
                        finish({ ok: false, error: msg });
                        return;
                    }

                    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                        headers: { Authorization: `Bearer ${tokenData.access_token}` },
                        signal: AbortSignal.timeout(10000)
                    });
                    const profile = await userRes.json().catch(() => ({}));
                    if (!userRes.ok || !profile.email) {
                        const msg = 'Could not fetch Google profile information.';
                        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end(this.renderCallbackPage(false, msg));
                        finish({ ok: false, error: msg });
                        return;
                    }

                    const account = {
                        sub: profile.sub || '',
                        name: profile.name || profile.given_name || profile.email,
                        givenName: profile.given_name || '',
                        email: profile.email,
                        picture: profile.picture || '',
                        signedInAt: new Date().toISOString()
                    };
                    this.saveAccount(account);

                    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                    res.end(this.renderCallbackPage(true, `Signed in as ${account.name} (${account.email}). You can close this tab and return to NORA Browser.`));
                    finish({ ok: true, status: this.getStatus() });
                } catch (err) {
                    const msg = err && err.message ? err.message : 'Google OAuth failed.';
                    try {
                        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end(this.renderCallbackPage(false, msg));
                    } catch (_) {}
                    finish({ ok: false, error: msg });
                }
            });

            this.activeServer = server;
            server.on('error', (err) => {
                finish({ ok: false, error: `Loopback server error: ${err.message}` });
            });

            server.listen(0, '127.0.0.1', () => {
                const address = server.address();
                const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
                const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
                authUrl.searchParams.set('client_id', cfg.googleClientId);
                authUrl.searchParams.set('redirect_uri', redirectUri);
                authUrl.searchParams.set('response_type', 'code');
                authUrl.searchParams.set('scope', 'openid email profile');
                authUrl.searchParams.set('code_challenge', codeChallenge);
                authUrl.searchParams.set('code_challenge_method', 'S256');
                authUrl.searchParams.set('state', expectedState);
                authUrl.searchParams.set('prompt', promptMode);

                const parentWin = this.getParentWindow ? this.getParentWindow() : null;
                const validParent = parentWin && !parentWin.isDestroyed() ? parentWin : null;
                const authWin = new BrowserWindow({
                    width: 480,
                    height: 660,
                    parent: validParent || undefined,
                    modal: Boolean(validParent),
                    backgroundColor: '#071426',
                    title: 'NORA — Sign in with Google',
                    autoHideMenuBar: true,
                    resizable: true,
                    minimizable: false,
                    maximizable: false,
                    webPreferences: {
                        nodeIntegration: false,
                        contextIsolation: true,
                        sandbox: true
                    }
                });
                this.activeAuthWindow = authWin;

                authWin.on('closed', () => {
                    if (this.activeAuthWindow === authWin) {
                        this.activeAuthWindow = null;
                    }
                    finish({ ok: false, cancelled: true, error: 'Google sign-in window was closed.' });
                });

                authWin.webContents.setUserAgent(CHROME_DESKTOP_UA);
                authWin.loadURL(authUrl.toString(), { userAgent: CHROME_DESKTOP_UA }).catch((err) => {
                    finish({ ok: false, error: `Could not load Google Sign-In: ${err.message}` });
                });
            });

            this.activeTimer = setTimeout(() => {
                finish({ ok: false, error: 'Google sign-in timed out. Please try again.' });
            }, 180000);
        });
    }

    signOut() {
        this.cancelPendingAuth();
        this.account = null;
        try {
            if (fs.existsSync(this.accountFile)) {
                fs.rmSync(this.accountFile, { force: true });
            }
        } catch (err) {
            console.warn('[NoraAuth] Failed to remove nora-account.json:', err.message);
        }
        return { ok: true, status: this.getStatus() };
    }

    renderCallbackPage(ok, message) {
        const safeMsg = String(message || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const accent = ok ? '#38bdf8' : '#f87171';
        const title = ok ? 'NORA Account Connected' : 'NORA Sign-In Notice';
        return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070a13;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:440px;padding:28px 32px;border-radius:16px;background:#0f172a;border:1px solid rgba(56,189,248,0.22);text-align:center;">
    <div style="font-size:18px;font-weight:700;color:${accent};margin-bottom:10px;">${title}</div>
    <div style="font-size:14px;line-height:1.5;color:#cbd5e1;">${safeMsg}</div>
  </div>
</body>
</html>`;
    }
}

module.exports = NoraAuth;
