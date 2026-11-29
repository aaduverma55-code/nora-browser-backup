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
     * Attach network filters to an Electron session
     */
    attachToSession(targetSession) {
        if (!targetSession || !targetSession.webRequest) return;

        // 1. Request filtering: Tracking protection
        targetSession.webRequest.onBeforeRequest((details, callback) => {
            try {
                const reqUrl = details.url;
                if (!reqUrl || reqUrl.startsWith('devtools:') || reqUrl.startsWith('nora:') || reqUrl.startsWith('file:')) {
                    return callback({ cancel: false });
                }

                const parsed = new URL(reqUrl);
                const hostname = parsed.hostname.toLowerCase();
                const topOrigin = details.initiator || '';
                let topHost = '';
                if (topOrigin) {
                    try { topHost = new URL(topOrigin).hostname.toLowerCase(); } catch (e) {}
                }

                // Check per-site shield
                if (topHost && this.settings.siteShields[topHost] && this.settings.siteShields[topHost].enabled === false) {
                    return callback({ cancel: false }); // User disabled shields for this site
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
                        return callback({ cancel: true });
                    }
                }
            } catch (err) {
                // If parsing fails, allow request safely
            }
            callback({ cancel: false });
        });

        // 2. Header filtering: DNT, GPC, and Third-Party Cookie blocking
        targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
            const requestHeaders = { ...details.requestHeaders };

            if (this.settings.doNotTrackEnabled) {
                requestHeaders['DNT'] = '1';
            }
            if (this.settings.globalPrivacyControlEnabled) {
                requestHeaders['Sec-GPC'] = '1';
            }

            // Third-party cookie blocking
            if (this.settings.thirdPartyCookiesBlocked && details.initiator) {
                try {
                    const reqHost = new URL(details.url).hostname.toLowerCase();
                    const initHost = new URL(details.initiator).hostname.toLowerCase();
                    if (reqHost && initHost && !reqHost.endsWith(initHost) && !initHost.endsWith(reqHost)) {
                        delete requestHeaders['Cookie'];
                        this.stats.totalCookiesBlocked++;
                    }
                } catch (e) {}
            }

            callback({ cancel: false, requestHeaders });
        });

        // 3. Response headers: Strip third-party Set-Cookie if enabled
        targetSession.webRequest.onHeadersReceived((details, callback) => {
            const responseHeaders = { ...details.responseHeaders };

            if (this.settings.thirdPartyCookiesBlocked && details.initiator) {
                try {
                    const reqHost = new URL(details.url).hostname.toLowerCase();
                    const initHost = new URL(details.initiator).hostname.toLowerCase();
                    if (reqHost && initHost && !reqHost.endsWith(initHost) && !initHost.endsWith(reqHost)) {
                        delete responseHeaders['Set-Cookie'];
                        delete responseHeaders['set-cookie'];
                    }
                } catch (e) {}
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
