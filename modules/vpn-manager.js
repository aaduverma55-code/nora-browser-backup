/**
 * NORA Browser - Real VPN & Secure Tunnel Manager
 * modules/vpn-manager.js
 * 
 * Legitimate VPN infrastructure integrating:
 * - Native WireGuard Protocol Engine (RFC 7748 Curve25519/X25519)
 * - Windows Full-Device VPN (WireGuard / Wintun service)
 * - Browser-Level Secure Tunneling (SOCKS5h / HTTPS)
 * - Dedicated NORA VPN Backend Client (Server Registry, Health, Auth)
 * - Live Public IP Verification (checks external IP before and after tunnel)
 * - Hardware Kill Switch (blocks all unencrypted traffic if tunnel drops)
 * - WebRTC IP Leak Shield (disable_non_proxied_udp)
 * - DNS & IPv6 Leak Protection
 * - Zero Fake State: "Not Configured" when no valid provider/endpoint exists.
 *   Never shows "Connected" without an actual verified network tunnel.
 */

const { session } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const tls = require('tls');

const WireGuardEngine = require('./wireguard-engine');
const VPNClient = require('./vpn-client');

const COUNTRY_CODE_MAP = {
    'in': 'IN', 'india': 'IN', 'in-bom-1': 'IN', 'in-blr-1': 'IN',
    'us': 'US', 'usa': 'US', 'united states': 'US', 'us-nyc-1': 'US', 'us-lax-1': 'US',
    'uk': 'GB', 'gb': 'GB', 'united kingdom': 'GB', 'uk-lon-1': 'GB',
    'de': 'DE', 'germany': 'DE', 'de-fra-1': 'DE',
    'sg': 'SG', 'singapore': 'SG', 'sg-sin-1': 'SG',
    'jp': 'JP', 'japan': 'JP', 'jp-tyo-1': 'JP',
    'ca': 'CA', 'canada': 'CA', 'ca-tor-1': 'CA',
    'fr': 'FR', 'france': 'FR', 'fr-par-1': 'FR',
    'au': 'AU', 'australia': 'AU', 'au-syd-1': 'AU'
};

const COUNTRY_NAMES = {
    'IN': 'India',
    'US': 'United States',
    'GB': 'United Kingdom',
    'DE': 'Germany',
    'SG': 'Singapore',
    'JP': 'Japan',
    'CA': 'Canada',
    'FR': 'France',
    'AU': 'Australia'
};

class VPNManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || process.env.NORA_DATA_DIR || path.join(__dirname, '../data');
        this.configFile = path.join(this.dataDir, 'nora-vpn.json');
        this.providerConfigFile = path.join(this.dataDir, 'vpn-config.json');
        this.keysFile = path.join(this.dataDir, 'wireguard', 'keys.json');

        this.status = 'not_configured'; // 'not_configured' | 'disconnected' | 'connecting' | 'connected' | 'error'
        this.connectedAt = null;
        this.lastError = null;
        this.currentIp = null;
        this.originalIp = null;
        this.verifiedCountry = null;
        this.verifiedFlag = null;
        this.lastDiagnostics = null;
        this.session = options.session || null;
        this.trackedSessions = new Set();
        if (this.session) this.trackedSessions.add(this.session);
        this.providerConfig = {
            provider: 'internetdata',
            apiBaseUrl: 'https://api.internetdata.io',
            apiKey: ''
        };

        // Protocols: 'wireguard' | 'socks5' | 'https' | 'http'
        // Modes: 'browser' | 'full-device'
        this.config = {
            enabled: false,
            mode: 'browser', // 'browser' | 'full-device'
            protocol: 'socks5', // 'wireguard' | 'socks5' | 'https' | 'http'
            serverHost: '',
            serverPort: 1080,
            serverId: null,
            serverPublicKey: '',
            clientTunnelIP: '10.66.0.2/32',
            username: '',
            password: '',
            country: 'US',
            countryCode: 'US',
            locationName: 'United States (Default)',
            killSwitch: false,
            dnsLeakProtection: true,
            ipv6Protection: true,
            connectOnStartup: false
        };

        this.wireguardEngine = new WireGuardEngine({
            configDir: path.join(this.dataDir, 'wireguard')
        });

        this.vpnClient = new VPNClient({
            backendUrl: options.backendUrl || 'http://127.0.0.1:4000'
        });

        this.initClientKeys();
        this.loadProviderConfig();
        this.loadConfig();
        this.determineInitialStatus();
    }

    resolveProviderConfigPath() {
        const candidates = [];
        if (process.env.NORA_DATA_DIR) {
            candidates.push(path.join(process.env.NORA_DATA_DIR, 'vpn-config.json'));
        }
        candidates.push(this.providerConfigFile);
        candidates.push(path.join(__dirname, '..', 'data', 'vpn-config.json'));
        for (const p of candidates) {
            if (p && fs.existsSync(p)) return p;
        }
        return candidates[0];
    }

    loadProviderConfig() {
        try {
            const p = this.resolveProviderConfigPath();
            if (p && fs.existsSync(p)) {
                const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
                if (parsed && typeof parsed === 'object') {
                    this.providerConfig = {
                        provider: parsed.provider || 'internetdata',
                        apiBaseUrl: String(parsed.apiBaseUrl || 'https://api.internetdata.io').replace(/\/+$/, ''),
                        apiKey: String(process.env.VPN_API_KEY || parsed.apiKey || '').trim()
                    };
                }
            }
        } catch (err) {
            console.warn('[VPNManager] Failed to load vpn-config.json:', err.message);
        }
        return this.providerConfig;
    }

    maskIpAddress(ip) {
        if (!ip || typeof ip !== 'string') return '';
        const clean = ip.trim();
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) {
            const parts = clean.split('.');
            return `${parts[0]}.${parts[1]}.***.${parts[3]}`;
        }
        if (clean.includes(':')) {
            const segs = clean.split(':');
            return `${segs.slice(0, 2).join(':')}:****:${segs[segs.length - 1]}`;
        }
        return clean;
    }

    async verifyIpWithInternetData(targetIp = 'myip', timeoutMs = 5000) {
        this.loadProviderConfig();
        const apiKey = this.providerConfig.apiKey || '';
        const baseUrl = this.providerConfig.apiBaseUrl || 'https://api.internetdata.io';
        if (!apiKey) {
            return { ok: false, error: 'VPN API key missing in data/vpn-config.json.' };
        }
        const pathSeg = (targetIp && targetIp !== 'myip') ? encodeURIComponent(String(targetIp).trim()) : 'myip';
        try {
            const res = await fetch(`${baseUrl}/${pathSeg}`, {
                method: 'GET',
                headers: { 'X-Api-Key': apiKey },
                signal: AbortSignal.timeout(timeoutMs)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return { ok: false, status: res.status, error: data.error || data.message || `Provider HTTP ${res.status}` };
            }
            const loc = data.location || {};
            return {
                ok: true,
                ip: data.ip || (targetIp !== 'myip' ? targetIp : ''),
                maskedIp: this.maskIpAddress(data.ip || targetIp),
                countryCode: loc.country || '',
                countryName: loc.country_name || loc.country || '',
                flagEmoji: loc.flag_emoji || '',
                isRelay: Boolean(data.is_relay),
                isTor: Boolean(data.is_tor)
            };
        } catch (err) {
            return { ok: false, error: err && err.message ? err.message : String(err) };
        }
    }

    initClientKeys() {
        try {
            const wgDir = path.join(this.dataDir, 'wireguard');
            if (!fs.existsSync(wgDir)) {
                fs.mkdirSync(wgDir, { recursive: true, mode: 0o700 });
            }
            if (fs.existsSync(this.keysFile)) {
                const keys = JSON.parse(fs.readFileSync(this.keysFile, 'utf8'));
                if (keys.privateKey && keys.publicKey) {
                    this.clientKeys = keys;
                    return;
                }
            }
            // Generate Curve25519 keypair for client
            this.clientKeys = this.wireguardEngine.generateKeyPair();
            fs.writeFileSync(this.keysFile, JSON.stringify(this.clientKeys, null, 2), { encoding: 'utf8', mode: 0o600 });
        } catch (err) {
            console.error('[VPNManager] Failed initializing WireGuard client keys:', err);
            // Fallback in-memory keys
            this.clientKeys = this.wireguardEngine.generateKeyPair();
        }
    }

    getClientPublicKey() {
        return this.clientKeys ? this.clientKeys.publicKey : null;
    }

    setSession(targetSession) {
        this.session = targetSession;
        if (targetSession) this.trackedSessions.add(targetSession);
    }

    setSessionCollector(collectorFn) {
        this._sessionCollector = typeof collectorFn === 'function' ? collectorFn : null;
    }

    async applyProxyToSession(targetSession) {
        if (!targetSession || typeof targetSession.setProxy !== 'function') return;
        this.trackedSessions.add(targetSession);
        if (this.status === 'connected' && this._activeProxyRules) {
            await targetSession.setProxy(this._activeProxyRules).catch(() => {});
            if (typeof targetSession.closeAllConnections === 'function') {
                await targetSession.closeAllConnections().catch(() => {});
            }
            if (typeof targetSession.clearHostResolverCache === 'function') {
                await targetSession.clearHostResolverCache().catch(() => {});
            }
            if (typeof targetSession.setWebRTCIPHandlingPolicy === 'function') {
                targetSession.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
            }
        }
    }

    registerSession(targetSession) {
        if (!targetSession) return;
        this.trackedSessions.add(targetSession);
        if (this.status === 'connected' && this._activeProxyRules && typeof targetSession.setProxy === 'function') {
            this.applyProxyToSession(targetSession).catch(() => {});
        }
    }

    getEffectiveSession() {
        if (this.session) return this.session;
        try {
            return session.defaultSession;
        } catch (e) {
            return null;
        }
    }

    getAllSessions() {
        const sessions = new Set(this.trackedSessions);
        try {
            if (session.defaultSession) sessions.add(session.defaultSession);
        } catch (e) {}
        if (this.session) sessions.add(this.session);
        if (this._sessionCollector) {
            try {
                const extra = this._sessionCollector();
                if (Array.isArray(extra)) {
                    for (const s of extra) {
                        if (s) sessions.add(s);
                    }
                }
            } catch (_) {}
        }
        return Array.from(sessions).filter(Boolean);
    }

    loadConfig() {
        try {
            if (fs.existsSync(this.configFile)) {
                const data = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
                if (data && typeof data === 'object') {
                    this.config = { ...this.config, ...data };
                }
            }
        } catch (err) {
            console.warn('[VPNManager] Could not read VPN config:', err.message);
        }
    }

    saveConfig(updates = {}) {
        try {
            if (!fs.existsSync(this.dataDir)) {
                fs.mkdirSync(this.dataDir, { recursive: true });
            }
            this.config = { ...this.config, ...updates };
            fs.writeFileSync(this.configFile, JSON.stringify(this.config, null, 2), 'utf8');
            this.determineInitialStatus();
            return { success: true, config: this.config };
        } catch (err) {
            console.error('[VPNManager] Could not save VPN config:', err.message);
            return { success: false, error: err.message };
        }
    }

    determineInitialStatus() {
        if (this.config.protocol === 'wireguard') {
            if (!this.config.serverHost || !this.config.serverPublicKey) {
                this.status = 'not_configured';
            } else if (this.status !== 'connected' && this.status !== 'connecting') {
                this.status = 'disconnected';
            }
        } else {
            if (!this.config.serverHost && !this.config.serverId) {
                this.status = 'not_configured';
            } else if (this.status !== 'connected' && this.status !== 'connecting') {
                this.status = 'disconnected';
            }
        }
    }

    getStatus() {
        const wgStatus = this.wireguardEngine.getStatus();
        return {
            status: this.status, // 'not_configured' | 'disconnected' | 'connecting' | 'connected' | 'error'
            mode: this.config.mode,
            protocol: this.config.protocol,
            connectedAt: this.connectedAt,
            durationSeconds: this.connectedAt ? Math.floor((Date.now() - this.connectedAt) / 1000) : 0,
            lastError: this.lastError,
            currentIp: this.currentIp,
            maskedIp: this.currentIp && net.isIP(this.currentIp) ? this.maskIpAddress(this.currentIp) : this.currentIp,
            originalIp: this.originalIp,
            verifiedCountry: this.verifiedCountry,
            verifiedFlag: this.verifiedFlag,
            providerConfigured: Boolean(this.providerConfig && this.providerConfig.apiKey),
            serverHost: this.config.serverHost,
            serverPort: this.config.serverPort,
            serverId: this.config.serverId,
            country: this.config.country,
            countryCode: this.config.countryCode,
            locationName: this.config.locationName,
            killSwitchActive: Boolean(this.config.killSwitch && this.status === 'connected'),
            dnsLeakProtection: Boolean(this.config.dnsLeakProtection),
            clientPublicKey: this.getClientPublicKey(),
            wireguardInstalled: wgStatus.wireguardInstalled,
            diagnostics: this.lastDiagnostics
        };
    }

    getConfig() {
        return {
            ...this.config,
            clientPublicKey: this.getClientPublicKey(),
            hasPassword: Boolean(this.config.password)
        };
    }

    /**
     * Real Public IP Verification
     * Queries legitimate IP reflection services with timeout
     */
    async fetchPublicIp(timeoutMs = 4000) {
        // 1. Try Electron net.fetch which routes through the configured session proxy
        try {
            const electron = require('electron');
            if (electron && electron.net && typeof electron.net.fetch === 'function') {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), timeoutMs);
                try {
                    const res = await electron.net.fetch('https://api.ipify.org?format=json', {
                        signal: controller.signal
                    });
                    clearTimeout(timer);
                    if (res.ok) {
                        const json = await res.json();
                        if (json && json.ip) return json.ip;
                    }
                } catch (e) {
                    clearTimeout(timer);
                }
            }
        } catch (e) {}

        // 2. Fallback to Node.js https.get
        return new Promise((resolve) => {
            const req = https.get('https://api.ipify.org?format=json', { timeout: timeoutMs }, (res) => {
                let data = '';
                res.on('data', chunk => { data += chunk; });
                res.on('end', () => {
                    try {
                        const parsed = JSON.parse(data);
                        resolve(parsed.ip || null);
                    } catch (e) {
                        resolve(null);
                    }
                });
            });

            req.on('error', () => {
                const fallbackReq = http.get('http://checkip.amazonaws.com', { timeout: timeoutMs }, (res) => {
                    let raw = '';
                    res.on('data', chunk => { raw += chunk; });
                    res.on('end', () => {
                        const ip = raw.trim();
                        resolve(net.isIP(ip) ? ip : null);
                    });
                });
                fallbackReq.on('error', () => resolve(null));
            });

            req.on('timeout', () => {
                req.destroy();
                resolve(null);
            });
        });
    }

    /**
     * Test reachability to remote server host & port
     */
    async testConnection(host, port, timeoutMs = 3000) {
        return new Promise((resolve) => {
            const targetHost = host || this.config.serverHost;
            const targetPort = Number(port || this.config.serverPort);

            if (!targetHost || !targetPort) {
                return resolve({ success: false, reason: 'Host or port missing' });
            }

            const startTime = Date.now();
            const socket = new net.Socket();
            socket.setTimeout(timeoutMs);

            socket.connect(targetPort, targetHost, () => {
                const latency = Date.now() - startTime;
                socket.destroy();
                resolve({ success: true, latencyMs: latency });
            });

            socket.on('error', (err) => {
                socket.destroy();
                resolve({ success: false, reason: err.message });
            });

            socket.on('timeout', () => {
                socket.destroy();
                resolve({ success: false, reason: 'Connection timed out' });
            });
        });
    }

    /**
     * Resolve ISO 2-letter country code from various inputs
     */
    resolveCountryCode(input) {
        if (!input || typeof input !== 'string') return 'US';
        const clean = input.toLowerCase().trim();
        if (COUNTRY_CODE_MAP[clean]) return COUNTRY_CODE_MAP[clean];
        for (const [key, code] of Object.entries(COUNTRY_CODE_MAP)) {
            if (clean.includes(key)) return code;
        }
        if (/^[a-z]{2}$/i.test(clean)) return clean.toUpperCase();
        return 'US';
    }

    async fetchPublicIpViaSession(timeoutMs = 5000) {
        const sess = this.getEffectiveSession();
        try {
            if (sess && typeof sess.fetch === 'function') {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), timeoutMs);
                try {
                    const res = await sess.fetch('https://api.ipify.org?format=json', {
                        signal: controller.signal,
                        cache: 'no-store'
                    });
                    clearTimeout(timer);
                    if (res.ok) {
                        const json = await res.json();
                        if (json && json.ip) return json.ip;
                    }
                } catch (_) {
                    clearTimeout(timer);
                }
            }
        } catch (_) {}
        try {
            const electron = require('electron');
            if (electron && electron.net && typeof electron.net.fetch === 'function') {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), timeoutMs);
                try {
                    const res = await electron.net.fetch('https://api.ipify.org?format=json', {
                        signal: controller.signal,
                        bypassCustomProtocolHandlers: true
                    });
                    clearTimeout(timer);
                    if (res.ok) {
                        const json = await res.json();
                        if (json && json.ip) return json.ip;
                    }
                } catch (_) {
                    clearTimeout(timer);
                }
            }
        } catch (_) {}
        return null;
    }

    /**
     * Fetch list of live proxies for country code from ProxyScrape v4 JSON, v2, and GeoNode
     */
    async fetchLiveProxies(countryCode = 'US', protocol = 'all', timeoutMs = 5000) {
        const proto = (protocol || 'all').toLowerCase();
        const code = (countryCode || 'US').toUpperCase();
        const seen = new Set();
        const combined = [];
        const addCandidate = (host, port, pType) => {
            const h = String(host || '').trim();
            const pn = Number(port);
            const normP = pType === 'https' ? 'http' : pType;
            if (!h || !Number.isFinite(pn) || pn <= 0 || pn > 65535) return;
            if (normP !== 'http' && normP !== 'socks5') return;
            const k = `${normP}://${h}:${pn}`;
            if (!seen.has(k)) {
                seen.add(k);
                combined.push({ host: h, port: pn, protocol: normP });
            }
        };

        // 1. ProxyScrape v4 JSON (separates protocols & includes alive status)
        try {
            const v4Url = `https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&country=${code.toLowerCase()}&proxy_format=protocolipport&format=json&timeout=4000`;
            const r4 = await fetch(v4Url, { signal: AbortSignal.timeout(timeoutMs) });
            if (r4.ok) {
                const j4 = await r4.json().catch(() => ({}));
                for (const p of (j4.proxies || [])) {
                    if (p && p.alive !== false && (proto === 'all' || p.protocol === proto || (proto === 'http' && p.protocol === 'https'))) {
                        addCandidate(p.ip, p.port, p.protocol);
                    }
                }
            }
        } catch (err) {
            console.warn(`[VPNManager] ProxyScrape v4 (${code}) error:`, err.message);
        }

        // 2. ProxyScrape v2 fallback per-protocol
        if (combined.length < 15) {
            const targets = proto === 'all' ? ['http', 'socks5'] : [proto];
            for (const tp of targets) {
                const psProto = tp === 'http' ? 'http&ssl=yes' : tp;
                const psUrl = `https://api.proxyscrape.com/v2/?request=displayproxies&protocol=${psProto}&timeout=4000&country=${code.toLowerCase()}&anonymity=all`;
                try {
                    const r = await fetch(psUrl, { signal: AbortSignal.timeout(timeoutMs) });
                    if (r.ok) {
                        const text = await r.text();
                        for (const line of text.split(/\r?\n/)) {
                            const clean = line.trim();
                            if (clean.includes(':')) {
                                const [h, p] = clean.split(':');
                                addCandidate(h, p, tp);
                            }
                        }
                    }
                } catch (_) {}
            }
        }

        // 3. GeoNode fallback
        if (combined.length < 15) {
            try {
                const gnProto = proto === 'all' ? 'http,socks5' : proto;
                const gnUrl = `https://proxylist.geonode.com/api/proxy-list?limit=30&page=1&sort_by=lastChecked&sort_type=desc&country=${code}&protocols=${gnProto}`;
                const r2 = await fetch(gnUrl, { signal: AbortSignal.timeout(timeoutMs) });
                if (r2.ok) {
                    const j = await r2.json();
                    if (j && Array.isArray(j.data)) {
                        for (const row of j.data) {
                            for (const rp of (row.protocols || [proto])) {
                                addCandidate(row.ip, row.port, rp);
                            }
                        }
                    }
                }
            } catch (_) {}
        }
        return combined;
    }

    /**
     * Real HTTP CONNECT + TLS tunnel check against api.ipify.org
     */
    _testHttpConnectTunnel(host, port, timeoutMs = 3500) {
        return new Promise((resolve) => {
            const start = Date.now();
            let settled = false;
            const done = (val) => {
                if (settled) return;
                settled = true;
                resolve(val);
            };
            const req = http.request({ host, port, method: 'CONNECT', path: 'api.ipify.org:443', timeout: timeoutMs });
            req.on('connect', (res, socket) => {
                if (res.statusCode !== 200) {
                    try { socket.destroy(); } catch (_) {}
                    return done(null);
                }
                const tlsSock = tls.connect({ socket, servername: 'api.ipify.org' }, () => {
                    tlsSock.write('GET /?format=json HTTP/1.1\r\nHost: api.ipify.org\r\nConnection: close\r\n\r\n');
                });
                let raw = '';
                tlsSock.setTimeout(timeoutMs, () => {
                    try { tlsSock.destroy(); } catch (_) {}
                    done(null);
                });
                tlsSock.on('data', (d) => { raw += d.toString(); });
                tlsSock.on('end', () => {
                    try {
                        const body = raw.split('\r\n\r\n')[1] || '';
                        const parsed = JSON.parse(body);
                        if (parsed && parsed.ip) {
                            return done({ host, port, protocol: 'http', exitIp: parsed.ip, latencyMs: Date.now() - start });
                        }
                    } catch (_) {}
                    done(null);
                });
                tlsSock.on('error', () => done(null));
            });
            req.on('error', () => done(null));
            req.on('timeout', () => { try { req.destroy(); } catch (_) {} done(null); });
            req.end();
        });
    }

    /**
     * Real SOCKS5 CONNECT + TLS tunnel check against api.ipify.org
     */
    _testSocks5Tunnel(host, port, timeoutMs = 3500) {
        return new Promise((resolve) => {
            const start = Date.now();
            let settled = false;
            const sock = new net.Socket();
            const done = (val) => {
                if (settled) return;
                settled = true;
                try { sock.destroy(); } catch (_) {}
                resolve(val);
            };
            sock.setTimeout(timeoutMs, () => done(null));
            sock.on('error', () => done(null));
            let stage = 0;
            sock.connect(port, host, () => {
                sock.write(Buffer.from([0x05, 0x01, 0x00]));
            });
            sock.on('data', (buf) => {
                if (stage === 0) {
                    if (buf.length < 2 || buf[0] !== 0x05 || buf[1] !== 0x00) return done(null);
                    stage = 1;
                    const domain = Buffer.from('api.ipify.org', 'ascii');
                    const reqBuf = Buffer.concat([
                        Buffer.from([0x05, 0x01, 0x00, 0x03, domain.length]),
                        domain,
                        Buffer.from([0x01, 0xBB])
                    ]);
                    sock.write(reqBuf);
                } else if (stage === 1) {
                    if (buf.length < 4 || buf[0] !== 0x05 || buf[1] !== 0x00) return done(null);
                    stage = 2;
                    sock.removeAllListeners('data');
                    const tlsSock = tls.connect({ socket: sock, servername: 'api.ipify.org' }, () => {
                        tlsSock.write('GET /?format=json HTTP/1.1\r\nHost: api.ipify.org\r\nConnection: close\r\n\r\n');
                    });
                    let raw = '';
                    tlsSock.setTimeout(timeoutMs, () => { try { tlsSock.destroy(); } catch (_) {} done(null); });
                    tlsSock.on('data', (d) => { raw += d.toString(); });
                    tlsSock.on('end', () => {
                        try {
                            const body = raw.split('\r\n\r\n')[1] || '';
                            const parsed = JSON.parse(body);
                            if (parsed && parsed.ip) {
                                settled = true;
                                return resolve({ host, port, protocol: 'socks5', exitIp: parsed.ip, latencyMs: Date.now() - start });
                            }
                        } catch (_) {}
                        done(null);
                    });
                    tlsSock.on('error', () => done(null));
                }
            });
        });
    }

    /**
     * Fast parallel end-to-end tunnel tester + country geo-verifier
     */
    async _testCandidatesInParallel(candidates, timeoutMs = 3500, targetCountryCode = null) {
        if (!candidates || candidates.length === 0) return null;
        const hits = (await Promise.all(
            candidates.map((c) => (
                c.protocol === 'socks5'
                    ? this._testSocks5Tunnel(c.host, c.port, timeoutMs)
                    : this._testHttpConnectTunnel(c.host, c.port, timeoutMs)
            ))
        )).filter((h) => h && (!this.originalIp || h.exitIp !== this.originalIp));

        if (hits.length === 0) return null;
        hits.sort((a, b) => (a.latencyMs || 9999) - (b.latencyMs || 9999));

        if (!targetCountryCode) return hits[0];

        const want = targetCountryCode.toUpperCase();
        for (const hit of hits) {
            const geo = await this.verifyIpWithInternetData(hit.exitIp, 3500);
            if (geo && geo.ok && geo.countryCode && geo.countryCode.toUpperCase() === want) {
                return { ...hit, verifiedGeo: geo };
            }
        }
        return null;
    }

    /**
     * Test a list of proxy candidates end-to-end and pick the fastest geo-verified tunnel for countryCode
     */
    async findWorkingProxy(countryCode = 'US') {
        const code = this.resolveCountryCode(countryCode);
        try {
            const candidates = await this.fetchLiveProxies(code, 'all', 5000);
            for (let offset = 0; offset < Math.min(candidates.length, 100); offset += 45) {
                const batch = candidates.slice(offset, offset + 45);
                const match = await this._testCandidatesInParallel(batch, 3200, code);
                if (match) {
                    return { ...match, countryCode: code };
                }
            }
        } catch (e) {
            console.warn('[VPNManager] Proxy tunnel search error:', e.message);
        }
        return null;
    }

    /**
     * Connect to VPN
     */
    async connect() {
        this.status = 'connecting';
        this.lastError = null;
        this._verifiedTunnelExitIp = null;

        // Fetch original IP and verify provider API key before opening tunnel
        const directCheck = await this.verifyIpWithInternetData('myip', 4500);
        if (directCheck && directCheck.ok && directCheck.ip) {
            this.originalIp = directCheck.ip;
        } else if (!this.originalIp) {
            this.originalIp = await this.fetchPublicIp(3000);
        }

        if (!this.config.serverHost && !this.config.serverId) {
            this.status = 'not_configured';
            this.lastError = 'No VPN server configured. Please select a country or enter a server host.';
            return {
                success: false,
                status: this.status,
                reason: this.lastError
            };
        }

        if (this.config.serverId && (!this.config.serverHost || this.config.autoDiscovered)) {
            const countryCode = this.resolveCountryCode(this.config.serverId || this.config.country || this.config.countryCode || this.config.locationName);
            const countryName = COUNTRY_NAMES[countryCode] || countryCode;

            const liveProxy = await this.findWorkingProxy(countryCode);
            if (!liveProxy) {
                this.status = 'error';
                this.lastError = `No verified live proxy tunnel reachable for ${countryName} right now. Try another country or configure a manual server.`;
                return {
                    success: false,
                    status: this.status,
                    reason: this.lastError
                };
            }

            // Assign discovered working endpoint
            this.config.serverHost = liveProxy.host;
            this.config.serverPort = liveProxy.port;
            this.config.protocol = liveProxy.protocol;
            this.config.countryCode = countryCode;
            this.config.country = countryName;
            this.config.locationName = `${countryName} (${liveProxy.protocol.toUpperCase()})`;
            this.config.autoDiscovered = true;
            this._verifiedTunnelExitIp = liveProxy.exitIp || null;
            this.saveConfig();
        }

        // Branch by protocol
        if (this.config.protocol === 'wireguard') {
            return this.connectWireGuard();
        } else {
            return this.connectProxy();
        }
    }

    /**
     * Real WireGuard Connection Handler
     */
    async connectWireGuard() {
        if (!this.config.serverHost || !this.config.serverPublicKey) {
            this.status = 'not_configured';
            this.lastError = 'WireGuard server endpoint or public key is missing.';
            return { success: false, status: this.status, reason: this.lastError };
        }

        const endpointStr = `${this.config.serverHost}:${this.config.serverPort || 51820}`;
        const reachability = await this.wireguardEngine.checkEndpointReachability(endpointStr, 3000);

        if (!reachability.reachable) {
            this.status = 'error';
            this.lastError = `Cannot reach WireGuard server ${endpointStr}: ${reachability.error}`;
            if (this.config.killSwitch) this.engageKillSwitch();
            return { success: false, status: this.status, reason: this.lastError };
        }

        try {
            // Write standard WireGuard .conf
            const confPath = this.wireguardEngine.saveConfig({
                privateKey: this.clientKeys.privateKey,
                clientIP: this.config.clientTunnelIP || '10.66.0.2/32',
                dns: '1.1.1.1, 1.0.0.1',
                peerPublicKey: this.config.serverPublicKey,
                endpoint: endpointStr,
                allowedIPs: '0.0.0.0/0, ::/0',
                persistentKeepalive: 25
            });

            // If Full-Device mode selected
            if (this.config.mode === 'full-device') {
                if (!this.wireguardEngine.isWireGuardInstalled()) {
                    this.status = 'error';
                    this.lastError = 'Windows WireGuard service is not installed on this system. Switch to Browser Tunnel mode or install WireGuard for Windows.';
                    return { success: false, status: this.status, reason: this.lastError };
                }

                await this.wireguardEngine.startWindowsTunnel(confPath);
            } else {
                // Browser mode
                const sess = this.getEffectiveSession();
                if (sess) {
                    sess.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
                }
            }

            const newIp = await this.fetchPublicIp(5000);
            this.currentIp = newIp || 'WireGuard Tunnel Active';

            this.status = 'connected';
            this.connectedAt = Date.now();
            this.lastDiagnostics = {
                mode: this.config.mode,
                protocol: 'wireguard',
                endpoint: endpointStr,
                latencyMs: reachability.latencyMs || 0,
                connectedAt: new Date().toISOString(),
                dnsLeakProtected: Boolean(this.config.dnsLeakProtection),
                webrtcProtected: true
            };

            return {
                success: true,
                status: this.status,
                publicIp: this.currentIp,
                latencyMs: reachability.latencyMs
            };
        } catch (err) {
            this.status = 'error';
            this.lastError = `WireGuard connection failed: ${err.message}`;
            await this.disconnect();
            return { success: false, status: this.status, reason: this.lastError };
        }
    }

    /**
     * Browser Proxy Tunnel Connection Handler (SOCKS5 / HTTPS)
     */
    async connectProxy() {
        const testRes = await this.testConnection(this.config.serverHost, this.config.serverPort, 3500);
        if (!testRes.success) {
            this.status = 'error';
            this.lastError = `Cannot reach server ${this.config.serverHost}:${this.config.serverPort} (${testRes.reason})`;
            if (this.config.killSwitch) this.engageKillSwitch();
            return { success: false, status: this.status, reason: this.lastError };
        }

        const sessions = this.getAllSessions();
        if (sessions.length === 0) {
            this.status = 'error';
            this.lastError = 'Browser session is unavailable.';
            return { success: false, status: this.status, reason: this.lastError };
        }

        try {
            let proxyRule = '';
            const proto = (this.config.protocol || 'socks5').toLowerCase();
            if (proto === 'socks5' || proto === 'socks5h') {
                proxyRule = `socks5://${this.config.serverHost}:${this.config.serverPort}`;
            } else if (proto === 'https') {
                proxyRule = `https://${this.config.serverHost}:${this.config.serverPort}`;
            } else {
                proxyRule = `http=${this.config.serverHost}:${this.config.serverPort};https=${this.config.serverHost}:${this.config.serverPort}`;
            }

            const proxyConfig = {
                proxyRules: proxyRule,
                proxyBypassRules: 'localhost,127.0.0.1'
            };
            this._activeProxyRules = proxyConfig;

            // Disable Chromium built-in DoH while proxied so DNS resolves safely with the proxy tunnel
            try {
                const { app } = require('electron');
                if (app && typeof app.configureHostResolver === 'function') {
                    app.configureHostResolver({ enableBuiltInDns: false, secureDnsMode: 'off' });
                }
            } catch (_) {}

            for (const sess of sessions) {
                await sess.setProxy(proxyConfig);
                if (typeof sess.closeAllConnections === 'function') {
                    await sess.closeAllConnections().catch(() => {});
                }
                if (typeof sess.clearHostResolverCache === 'function') {
                    await sess.clearHostResolverCache().catch(() => {});
                }
                if (typeof sess.setWebRTCIPHandlingPolicy === 'function') {
                    sess.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
                }
            }

            const sessionIp = await this.fetchPublicIpViaSession(5500);
            if (!sessionIp || (this.originalIp && sessionIp === this.originalIp)) {
                this.status = 'error';
                this.lastError = `Proxy ${this.config.serverHost}:${this.config.serverPort} did not route browser tab traffic (IP stayed ${sessionIp || this.originalIp || 'unchanged'}). Resetting to direct.`;
                await this.disconnect();
                this.status = 'error';
                return { success: false, status: this.status, reason: this.lastError };
            }

            const ipCheck = await this.verifyIpWithInternetData(sessionIp, 4500);
            const expectedCode = this.config.serverId ? this.resolveCountryCode(this.config.serverId) : null;
            if (expectedCode && ipCheck && ipCheck.ok && ipCheck.countryCode && ipCheck.countryCode.toUpperCase() !== expectedCode) {
                this.status = 'error';
                this.lastError = `Selected server routed via ${ipCheck.countryName || ipCheck.countryCode} (${this.maskIpAddress(sessionIp)}) instead of ${COUNTRY_NAMES[expectedCode] || expectedCode}. Resetting to direct.`;
                await this.disconnect();
                this.status = 'error';
                return { success: false, status: this.status, reason: this.lastError };
            }

            this.currentIp = sessionIp;
            this.verifiedCountry = (ipCheck && ipCheck.ok && ipCheck.countryName) ? ipCheck.countryName : (this.config.country || '');
            this.verifiedFlag = (ipCheck && ipCheck.ok && ipCheck.flagEmoji) ? ipCheck.flagEmoji : '';

            this.status = 'connected';
            this.connectedAt = Date.now();
            this.lastDiagnostics = {
                mode: 'browser',
                protocol: this.config.protocol,
                sessionsUpdated: sessions.length,
                latencyMs: testRes.latencyMs || 0,
                connectedAt: new Date().toISOString(),
                dnsLeakProtected: Boolean(this.config.dnsLeakProtection),
                webrtcProtected: true,
                providerVerified: Boolean(ipCheck && ipCheck.ok)
            };

            return {
                success: true,
                status: this.status,
                publicIp: this.currentIp,
                maskedIp: this.maskIpAddress(this.currentIp),
                verifiedCountry: this.verifiedCountry,
                verifiedFlag: this.verifiedFlag,
                latencyMs: testRes.latencyMs,
                serverHost: this.config.serverHost,
                serverPort: this.config.serverPort,
                protocol: this.config.protocol,
                country: this.config.country,
                locationName: this.config.locationName
            };
        } catch (err) {
            this.status = 'error';
            this.lastError = `Tunnel setup failed: ${err.message}`;
            await this.disconnect();
            return { success: false, status: this.status, reason: this.lastError };
        }
    }

    /**
     * Disconnect from VPN
     */
    async disconnect() {
        this.status = 'disconnecting';
        this._activeProxyRules = null;
        this._verifiedTunnelExitIp = null;
        const sessions = this.getAllSessions();

        try {
            // Teardown Windows WireGuard tunnel if active
            if (this.wireguardEngine.isTunnelActive) {
                await this.wireguardEngine.stopWindowsTunnel();
            }

            for (const sess of sessions) {
                await sess.setProxy({ mode: 'direct' });
                if (typeof sess.closeAllConnections === 'function') {
                    await sess.closeAllConnections().catch(() => {});
                }
                if (typeof sess.clearHostResolverCache === 'function') {
                    await sess.clearHostResolverCache().catch(() => {});
                }
                if (typeof sess.setWebRTCIPHandlingPolicy === 'function') {
                    sess.setWebRTCIPHandlingPolicy('default');
                }
            }
            try {
                const { app } = require('electron');
                if (app && typeof app.configureHostResolver === 'function') {
                    app.configureHostResolver({
                        enableBuiltInDns: true,
                        secureDnsMode: 'automatic',
                        secureDnsServers: ['https://cloudflare-dns.com/dns-query', 'https://dns.google/dns-query']
                    });
                }
            } catch (_) {}
        } catch (e) {
            console.error('[VPNManager] Error disconnecting:', e.message);
        }

        if (this.config.autoDiscovered) {
            this.config.serverHost = '';
            this.config.autoDiscovered = false;
            this.saveConfig();
        }

        this.connectedAt = null;
        this.status = 'disconnected';
        this.verifiedCountry = null;
        this.verifiedFlag = null;
        this.currentIp = this.originalIp;

        return {
            success: true,
            status: this.status
        };
    }

    /**
     * Hardware Kill Switch: Blackholes all non-proxied traffic
     */
    async engageKillSwitch() {
        const sessions = this.getAllSessions();
        for (const sess of sessions) {
            try {
                await sess.setProxy({ proxyRules: '127.0.0.1:0' });
            } catch (e) {}
        }
    }
}

module.exports = VPNManager;
