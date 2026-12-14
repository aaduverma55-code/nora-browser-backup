/**
 * NORA Browser - Privacy Manager (Plan D)
 * Comprehensive Privacy Protection Engine:
 * - Real tracking protection via webRequest URL inspection against known tracker domains
 * - Third-party cookie blocking controls
 * - Do Not Track (DNT) & Global Privacy Control (GPC) header injection
 * - Isolated in-memory Private Browsing sessions
 * - Cookie management (search, inspect, delete, clear)
 * - Granular Clear Browsing Data engine
 * - Per-site privacy shield configuration and persistent metrics
 */

const { session } = require('electron');
const path = require('path');
const fs = require('fs');
const { URL } = require('url');

const KNOWN_TRACKERS = [
    'google-analytics.com',
    'analytics.google.com',
    'googletagmanager.com',
    'doubleclick.net',
    'adservice.google.com',
    'facebook.net',
    'connect.facebook.net',
    'pixel.facebook.com',
    'criteo.com',
    'criteo.net',
    'hotjar.com',
    'mixpanel.com',
    'scorecardresearch.com',
    'quantserve.com',
    'taboola.com',
    'outbrain.com',
    'segment.io',
    'segment.com',
    'branch.io',
    'appsflyer.com',
    'newrelic.com',
    'nr-data.net',
    'clarity.ms',
    'adnxs.com',
    'casalemedia.com',
    'pubmatic.com',
    'rubiconproject.com',
    'openx.net',
    'moatads.com',
    'adroll.com',
    'chartbeat.com',
    'yandex.ru/metrika',
    'mc.yandex.ru',
    'statcounter.com',
    // Firefox-Inspired ETP: Fingerprinters & Session Recorders
    'fullstory.com',
    'smartlook.com',
    'inspectlet.com',
    'mouseflow.com',
    'crazyegg.com',
    'heap.io',
    'heapanalytics.com',
    'amplitude.com',
    'adjust.com',
    'braze.com',
    // Cross-Site Ad Trackers & Cryptominers
    'coinhive.com',
    'crypto-loot.com',
    'authedmine.com',
    'bat.bing.com',
    'px.ads.linkedin.com',
    'static.ads-twitter.com',
    // Firefox ETP: Cross-Site Tracking Networks & Data Brokers
    'demdex.net',
    'omtrdc.net',
    'tiqcdn.com',
    'tealiumiq.com',
    'krxd.net',
    'zemanta.com',
    'yieldmo.com',
    'sharethrough.com',
    'bidswitch.net',
    'lijit.com',
    'advertising.com',
    'adsrvr.org',
    'mathtag.com',
    'eyeota.net',
    'bluekai.com',
    'agkn.com',
    'tapad.com',
    'exelator.com',
    'rlcdn.com',
    'everesttech.net',
    'crwdcntrl.net',
    'contextweb.com',
    'revcontent.com',
    'mgid.com',
    // Session Recorders & In-Browser Miners
    'sessioncam.com',
    'userreplay.net',
    'luckyorange.com',
    'hotjar.io',
    'hotjar-analytics.com',
    'coin-have.com',
    'cryptoloot.pro',
    'jsecoin.com',
    'webminepool.com'
];

const GOOGLE_AUTH_FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

function isGoogleDomainUrl(rawUrl) {
    try {
        const host = new URL(rawUrl).hostname.toLowerCase();
        return host === 'accounts.google.com' || host === 'google.com' || host.endsWith('.google.com');
    } catch (_) {
        return false;
    }
}

function isProtectedGoogleInfraHost(hostname) {
    if (!hostname) return false;
    return hostname === 'accounts.google.com' ||
        hostname === 'gds.google.com' ||
        hostname === 'myaccount.google.com' ||
        hostname === 'consent.google.com' ||
        hostname === 'ogs.google.com' ||
        hostname === 'www.google.com' ||
        hostname === 'play.google.com' ||
        hostname === 'gstatic.com' ||
        hostname.endsWith('.gstatic.com') ||
        hostname === 'apis.google.com' ||
        hostname === 'accounts.youtube.com' ||
        hostname === 'clients6.google.com' ||
        hostname.endsWith('.clients6.google.com');
}

class PrivacyManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.configFile = path.join(this.dataDir, 'nora-privacy.json');
        this.stats = {
            totalTrackersBlocked: 0,
            totalCookiesBlocked: 0,
            siteStats: {}
        };
        this.settings = {
            trackingProtectionEnabled: true,
            thirdPartyCookiesBlocked: true,
            doNotTrackEnabled: true,
            globalPrivacyControlEnabled: true,
            privateBrowsingIsolated: true,
            siteShields: {} // { 'example.com': { enabled: true/false } }
        };
        this.privateSessions = new Map(); // id -> session
        this.attachedSessions = new WeakSet();
        this.initialized = false;
        this.loadSettings();
    }

    loadSettings() {
        try {
            if (fs.existsSync(this.configFile)) {
                const raw = fs.readFileSync(this.configFile, 'utf8');
                const data = JSON.parse(raw);
                if (data.settings) this.settings = { ...this.settings, ...data.settings };
                if (data.stats) this.stats = { ...this.stats, ...data.stats };
            }
        } catch (err) {
            console.warn('[PrivacyManager] Could not load privacy config:', err.message);
        }
    }

    saveSettings() {
        try {
            if (!fs.existsSync(this.dataDir)) {
                fs.mkdirSync(this.dataDir, { recursive: true });
            }
            const tmpFile = `${this.configFile}.tmp`;
            const payload = JSON.stringify({
                settings: this.settings,
                stats: this.stats,
                updatedAt: new Date().toISOString()
            }, null, 2);
            fs.writeFileSync(tmpFile, payload, 'utf8');
            fs.renameSync(tmpFile, this.configFile);
        } catch (err) {
            console.error('[PrivacyManager] Could not save privacy config:', err.message);
        }
    }

    /**
     * Synchronous request check for composable webRequest pipelines.
     */
    checkRequest(details) {
        try {
            const reqUrl = details.url;
            if (!reqUrl || reqUrl.startsWith('devtools:') || reqUrl.startsWith('nora:') || reqUrl.startsWith('file:')) {
                return false;
            }
            if (details.resourceType === 'mainFrame') {
                return false;
            }

            const parsed = new URL(reqUrl);
            const hostname = parsed.hostname.toLowerCase();
            if (isProtectedGoogleInfraHost(hostname)) {
                return false;
            }
            const topOrigin = details.initiator || '';
            let topHost = '';
            if (topOrigin) {
                try { topHost = new URL(topOrigin).hostname.toLowerCase(); } catch (e) {}
            }

            if (topHost && this.settings.siteShields[topHost] && this.settings.siteShields[topHost].enabled === false) {
                return false;
            }

            if (this.settings.trackingProtectionEnabled) {
                const isTracker = KNOWN_TRACKERS.some(tracker => hostname === tracker || hostname.endsWith('.' + tracker));
                if (isTracker) {
                    this.stats.totalTrackersBlocked++;
                    const recordHost = topHost || hostname;
                    if (!this.stats.siteStats[recordHost]) {
                        this.stats.siteStats[recordHost] = { trackersBlocked: 0, cookiesBlocked: 0 };
                    }
                    this.stats.siteStats[recordHost].trackersBlocked++;
                    this.saveSettings();
                    return true;
                }
            }
        } catch (err) {}
        return false;
    }

    /**
     * Allow cookies on same-site families & OAuth/SSO/login providers so website sign-in works cleanly.
     */
    isAuthOrSameFamily(reqUrl, initUrl) {
        try {
            const reqHost = new URL(reqUrl).hostname.toLowerCase();
            const initHost = new URL(initUrl).hostname.toLowerCase();
            if (!reqHost || !initHost) return true;
            if (reqHost === initHost || reqHost.endsWith('.' + initHost) || initHost.endsWith('.' + reqHost)) {
                return true;
            }
            const googleFamily = /(^|\.)(google\.com|youtube\.com|youtu\.be|googleapis\.com|gstatic\.com|googleusercontent\.com|accounts\.google\.com|accounts\.youtube\.com)$/i;
            if (googleFamily.test(reqHost) && googleFamily.test(initHost)) {
                return true;
            }
            const authHostPattern = /^(accounts\.google\.com|apis\.google\.com|accounts\.youtube\.com|github\.com|api\.github\.com|reddit\.com|www\.reddit\.com|oauth\.reddit\.com|accounts\.reddit\.com|login\.microsoftonline\.com|login\.live\.com|appleid\.apple\.com|discord\.com|x\.com|twitter\.com|challenges\.cloudflare\.com)$/i;
            const authDomainSuffix = /(\.|^)(auth0\.com|okta\.com|onelogin\.com|okta-emea\.com|b2clogin\.com|recaptcha\.net|hcaptcha\.com)$/i;
            if (authHostPattern.test(reqHost) || authDomainSuffix.test(reqHost) || authHostPattern.test(initHost)) {
                return true;
            }
            if (/\/(oauth2?|auth|login|signin|sso)\b/i.test(reqUrl)) {
                return true;
            }
        } catch (_) {}
        return false;
    }

    /**
     * Attach network filters to an Electron session
     */
    attachToSession(targetSession, options = {}) {
        if (!targetSession || !targetSession.webRequest) return;
        if (this.attachedSessions.has(targetSession)) return;
        this.attachedSessions.add(targetSession);

        // 1. Request filtering: Only register onBeforeRequest if AdBlocker hasn't unified it
        if (!options.skipBeforeRequest && !targetSession.__noraAdBlockerAttached) {
            targetSession.webRequest.onBeforeRequest((details, callback) => {
                callback({ cancel: this.checkRequest(details) });
            });
        }

        // 2. Header filtering: Google Firefox UA / clean Client Hints, DNT, GPC, and Third-Party Cookie blocking (preserving SSO/OAuth)
        targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
            const requestHeaders = { ...details.requestHeaders };
            const isGoogleRequest = isGoogleDomainUrl(details.url) ||
                (details.initiator && isGoogleDomainUrl(details.initiator) && (() => {
                    try {
                        const h = new URL(details.url).hostname.toLowerCase();
                        return h === 'gstatic.com' || h.endsWith('.gstatic.com') || h === 'accounts.youtube.com';
                    } catch (_) { return false; }
                })());

            if (isGoogleRequest) {
                for (const key of Object.keys(requestHeaders)) {
                    const lower = key.toLowerCase();
                    if (lower === 'user-agent' || lower.startsWith('sec-ch-ua') || lower === 'x-requested-with') {
                        delete requestHeaders[key];
                    }
                }
                requestHeaders['User-Agent'] = GOOGLE_AUTH_FIREFOX_UA;
            } else {
                const uaKey = Object.keys(requestHeaders).find(k => k.toLowerCase() === 'user-agent');
                if (uaKey && typeof requestHeaders[uaKey] === 'string' && /Electron|NORA/i.test(requestHeaders[uaKey])) {
                    requestHeaders[uaKey] = requestHeaders[uaKey]
                        .replace(/\s*Electron\/[^\s]+/gi, '')
                        .replace(/\s*nora(?:-browser)?\/[^\s]+/gi, '')
                        .trim();
                }
                if (this.settings.doNotTrackEnabled) {
                    requestHeaders['DNT'] = '1';
                }
                if (this.settings.globalPrivacyControlEnabled) {
                    requestHeaders['Sec-GPC'] = '1';
                }
            }

            // Third-party cookie blocking (exempt Google domain & OAuth/SSO/same-ecosystem requests)
            if (this.settings.thirdPartyCookiesBlocked && details.initiator && !isGoogleDomainUrl(details.url) && !this.isAuthOrSameFamily(details.url, details.initiator)) {
                delete requestHeaders['Cookie'];
                delete requestHeaders['cookie'];
                this.stats.totalCookiesBlocked++;
            }

            callback({ cancel: false, requestHeaders });
        });

        // 3. Response headers: Strip third-party Set-Cookie if enabled (preserving Google & SSO/OAuth)
        targetSession.webRequest.onHeadersReceived((details, callback) => {
            const responseHeaders = { ...details.responseHeaders };

            if (this.settings.thirdPartyCookiesBlocked && details.initiator && !isGoogleDomainUrl(details.url) && !this.isAuthOrSameFamily(details.url, details.initiator)) {
                delete responseHeaders['Set-Cookie'];
                delete responseHeaders['set-cookie'];
            }

            callback({ cancel: false, responseHeaders });
        });
    }

    /**
     * Create or retrieve an isolated Private Browsing session
     */
    getPrivateSession(sessionId = 'default_private') {
        const partitionName = `nora_private_${sessionId}`;
        if (this.privateSessions.has(partitionName)) {
            return this.privateSessions.get(partitionName);
        }

        const privSess = session.fromPartition(partitionName, { cache: false });
        this.attachToSession(privSess);
        this.privateSessions.set(partitionName, privSess);
        return privSess;
    }

    /**
     * Clear private session completely
     */
    async clearPrivateSession(sessionId = 'default_private') {
        const partitionName = `nora_private_${sessionId}`;
        if (this.privateSessions.has(partitionName)) {
            const privSess = this.privateSessions.get(partitionName);
            await privSess.clearStorageData();
            await privSess.clearCache();
            this.privateSessions.delete(partitionName);
        }
    }

    /**
     * Per-site shield toggle
     */
    setSiteShield(hostname, enabled) {
        if (!hostname) return;
        const cleanHost = hostname.toLowerCase().replace(/^(https?:\/\/)/, '').split('/')[0];
        this.settings.siteShields[cleanHost] = {
            enabled: Boolean(enabled),
            updatedAt: new Date().toISOString()
        };
        this.saveSettings();
        return this.settings.siteShields[cleanHost];
    }

    getSiteShield(hostname) {
        if (!hostname) return { enabled: this.settings.trackingProtectionEnabled };
        const cleanHost = hostname.toLowerCase().replace(/^(https?:\/\/)/, '').split('/')[0];
        const siteConfig = this.settings.siteShields[cleanHost];
        const siteStat = this.stats.siteStats[cleanHost] || { trackersBlocked: 0, cookiesBlocked: 0 };
        return {
            hostname: cleanHost,
            enabled: siteConfig ? siteConfig.enabled : this.settings.trackingProtectionEnabled,
            trackersBlocked: siteStat.trackersBlocked || 0,
            cookiesBlocked: siteStat.cookiesBlocked || 0
        };
    }

    /**
     * Check if a URL matches known trackers
     */
    isTracker(url) {
        if (!url) return false;
        try {
            const parsed = new URL(url);
            const hostname = parsed.hostname.toLowerCase();
            return KNOWN_TRACKERS.some(tracker => hostname === tracker || hostname.endsWith('.' + tracker));
        } catch (e) {
            return false;
        }
    }

    /**
     * Privacy Dashboard statistics
     */
    getDashboardStats() {
        return {
            totalTrackersBlocked: this.stats.totalTrackersBlocked,
            totalCookiesBlocked: this.stats.totalCookiesBlocked,
            totalTrackersInDatabase: KNOWN_TRACKERS.length,
            trackingProtectionEnabled: this.settings.trackingProtectionEnabled,
            thirdPartyCookiesBlocked: this.settings.thirdPartyCookiesBlocked,
            doNotTrackEnabled: this.settings.doNotTrackEnabled,
            globalPrivacyControlEnabled: this.settings.globalPrivacyControlEnabled,
            topSitesBlocked: Object.entries(this.stats.siteStats)
                .map(([host, s]) => ({ host, ...s }))
                .sort((a, b) => (b.trackersBlocked + b.cookiesBlocked) - (a.trackersBlocked + a.cookiesBlocked))
                .slice(0, 10)
        };
    }

    getStats() {
        return this.getDashboardStats();
    }

    /**
     * Update privacy settings
     */
    updateSettings(newSettings = {}) {
        this.settings = { ...this.settings, ...newSettings };
        this.saveSettings();
        return this.settings;
    }

    /**
     * Granular Clear Browsing Data
     * @param {Object} options - { timeRange, cache, cookies, history, storage, downloads }
     * timeRange: 'hour' (1h), 'day' (24h), 'week' (7d), 'month' (4w), 'all' (all time)
     */
    async clearBrowsingData(targetSession, options = {}) {
        const {
            timeRange = 'all',
            cache = true,
            cookies = true,
            storage = true
        } = options;

        const now = Date.now();
        let since = 0;
        if (timeRange === 'hour') since = now - 3600 * 1000;
        else if (timeRange === 'day') since = now - 86400 * 1000;
        else if (timeRange === 'week') since = now - 7 * 86400 * 1000;
        else if (timeRange === 'month') since = now - 28 * 86400 * 1000;

        const storagesToClear = [];
        if (cookies) storagesToClear.push('cookies');
        if (storage) {
            storagesToClear.push('localstorage', 'indexdb', 'websql', 'serviceworkers', 'cachestorage');
        }

        if (targetSession) {
            if (storagesToClear.length > 0) {
                await targetSession.clearStorageData({
                    storages: storagesToClear,
                    quotas: ['temporary', 'syncable'],
                    origin: '*'
                });
            }
            if (cache) {
                await targetSession.clearCache();
            }
        }

        return {
            success: true,
            clearedAt: new Date().toISOString(),
            timeRange,
            clearedStorages: storagesToClear,
            cacheCleared: cache
        };
    }
}

module.exports = PrivacyManager;
