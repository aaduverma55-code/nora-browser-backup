/**
 * NORA Browser — Built-in Ad & Tracker Blocker (Brave Shields-style)
 * modules/adblocker.js
 * - Network-level filtering via Electron session.webRequest.onBeforeRequest
 * - Per-tab and global blocked counters
 * - Dynamic ON/OFF toggle persisted across restarts (default: ON)
 * - Lightweight cosmetic CSS for hiding empty ad containers
 */

const { URL } = require('url');

const AD_DOMAINS = [
    'doubleclick.net',
    'doubleclick.com',
    'static.doubleclick.net',
    'googleads.g.doubleclick.net',
    'googlesyndication.com',
    'googleadservices.com',
    'pagead2.googlesyndication.com',
    'adservice.google.com',
    'adservice.google.co.in',
    'imasdk.googleapis.com',
    'ads.youtube.com',
    'taboola.com',
    'outbrain.com',
    'popads.net',
    'popcash.net',
    'propellerads.com',
    'adnxs.com',
    'amazon-adsystem.com',
    'criteo.com',
    'criteo.net',
    'pubmatic.com',
    'rubiconproject.com',
    'openx.net',
    'scorecardresearch.com',
    'moatads.com',
    'adroll.com',
    'adsrvr.org',
    'mgid.com',
    'revcontent.com',
    'yieldmo.com',
    'bidswitch.net',
    'casalemedia.com',
    'zedo.com',
    'serving-sys.com',
    'demdex.net',
    'adsterra.com',
    'effectivegatecpm.com',
    'highperformanceformat.com',
    'monetag.com',
    'exoclick.com',
    'hilltopads.net',
    'clickadu.com',
    'trafficjunky.net',
    'juicyads.com',
    'ad-maven.com',
    'galaksion.com',
    'onclicka.com',
    'acscdn.com',
    'propellerclick.com',
    'a-ads.com'
];

const AD_URL_PATTERNS = [
    /facebook\.net\/en_US\/fbevents\.js/i,
    /adservice\.google\./i,
    /\/api\/stats\/ads/i,
    /\/pagead\//i,
    /\/ptracking/i,
    /\/get_midroll_info/i,
    /\/youtubei\/v1\/player\/ad_break/i,
    /\/ads\//i,
    /\/adserver\//i,
    /banner/i,
    /popunder/i
];

const COSMETIC_CSS = `
ins.adsbygoogle,
[id^="google_ads_"],
[id^="div-gpt-ad"],
.ad-banner,
.advertisement,
.adsbox,
[data-ad-slot] {
    display: none !important;
    visibility: hidden !important;
    height: 0 !important;
    min-height: 0 !important;
    pointer-events: none !important;
}
`;

const YOUTUBE_AD_CSS = `
#player-ads,
#masthead-ad,
ytd-ad-slot-renderer,
ytd-promoted-sparkles-web-renderer,
ytd-in-feed-ad-layout-renderer,
ytd-banner-promo-renderer,
ytd-statement-renderer,
ytd-action-companion-ad-renderer,
ytd-companion-slot-renderer,
ytd-merch-shelf-renderer,
.ytp-ad-module,
.ytp-ad-overlay-container,
.ytp-ad-text-overlay,
.video-ads,
[is-sponsored],
[target-id="engagement-panel-ads"] {
    display: none !important;
    visibility: hidden !important;
    height: 0 !important;
    min-height: 0 !important;
    pointer-events: none !important;
}
`;

class AdBlocker {
    constructor(options = {}) {
        this.settingsManager = options.settingsManager || null;
        this.enabled = this.loadEnabledState();
        this.saveEnabledState();
        this.totalBlocked = 0;
        this.tabCounts = new Map(); // webContentsId -> number
        this.onBlockedCallback = typeof options.onBlocked === 'function' ? options.onBlocked : null;
    }

    loadEnabledState() {
        if (this.settingsManager && typeof this.settingsManager.get === 'function') {
            const saved = this.settingsManager.get('adblocker.enabled');
            if (typeof saved === 'boolean') return saved;
        }
        return true; // Active by default
    }

    saveEnabledState() {
        if (this.settingsManager && typeof this.settingsManager.set === 'function') {
            this.settingsManager.set('adblocker.enabled', this.enabled);
        }
    }

    isEnabled() {
        return Boolean(this.enabled);
    }

    setEnabled(state) {
        this.enabled = Boolean(state);
        this.saveEnabledState();
        return this.enabled;
    }

    toggle() {
        return this.setEnabled(!this.enabled);
    }

    getCosmeticCSS(pageUrl = '') {
        if (!pageUrl || /youtube\.com/i.test(pageUrl)) {
            return COSMETIC_CSS + '\n' + YOUTUBE_AD_CSS;
        }
        return COSMETIC_CSS;
    }

    getYouTubeAdSkipperScript() {
        return `(() => {
            if (window.__noraYtAdSkipperInstalled) return;
            window.__noraYtAdSkipperInstalled = true;
            let wasMutedBeforeAd = null;
            const skipAds = () => {
                try {
                    const skipSelectors = [
                        '.ytp-skip-ad-button',
                        '.ytp-ad-skip-button',
                        '.ytp-ad-skip-button-modern',
                        '[class*="skip-button"]'
                    ];
                    for (const sel of skipSelectors) {
                        const btn = document.querySelector(sel);
                        if (btn && btn.offsetParent !== null) {
                            btn.click();
                        }
                    }
                    const player = document.querySelector('.html5-video-player');
                    const adActive = Boolean(
                        (player && player.classList.contains('ad-showing')) ||
                        document.querySelector('.ytp-ad-player-overlay')
                    );
                    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
                    if (adActive && video) {
                        if (wasMutedBeforeAd === null) wasMutedBeforeAd = video.muted;
                        video.muted = true;
                        if (Number.isFinite(video.duration) && video.duration > 0) {
                            video.currentTime = Math.max(0, video.duration - 0.05);
                        } else {
                            video.playbackRate = 16;
                        }
                    } else if (!adActive && video && wasMutedBeforeAd !== null) {
                        video.muted = wasMutedBeforeAd;
                        video.playbackRate = 1;
                        wasMutedBeforeAd = null;
                    }
                } catch (_) {}
            };
            skipAds();
            const observer = new MutationObserver(() => skipAds());
            const startObserve = () => {
                if (document.body) {
                    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
                }
            };
            startObserve();
            setInterval(skipAds, 500);
        })();`;
    }

    /**
     * Check whether a request should be blocked by the Ad & Tracker Blocker.
     */
    shouldBlock(details) {
        if (!this.enabled || !details || !details.url) return false;

        const reqUrl = details.url;
        if (
            reqUrl.startsWith('nora:') ||
            reqUrl.startsWith('file:') ||
            reqUrl.startsWith('devtools:') ||
            reqUrl.startsWith('chrome-extension:') ||
            reqUrl.startsWith('about:') ||
            reqUrl.startsWith('data:') ||
            reqUrl.startsWith('blob:')
        ) {
            return false;
        }

        let hostname = '';
        let pathnameAndQuery = '';
        try {
            const parsed = new URL(reqUrl);
            hostname = parsed.hostname.toLowerCase();
            pathnameAndQuery = (parsed.pathname || '') + (parsed.search || '');
        } catch (e) {
            return false;
        }

        // Ignore localhost/loopback requests (e.g., local VPN backend)
        if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
            return false;
        }

        // Never block top-level mainFrame document requests so sites always load/show errors cleanly
        if (details.resourceType === 'mainFrame') {
            return false;
        }

        // 1. Domain match (exact or subdomain)
        const domainBlocked = AD_DOMAINS.some(
            domain => hostname === domain || hostname.endsWith('.' + domain)
        );
        if (domainBlocked) {
            return true;
        }

        // 2. Specific tracker script & URL pattern match
        // Allow top-level mainFrame navigations for generic keyword patterns so normal articles aren't blocked
        const isMainFrame = details.resourceType === 'mainFrame';
        for (const pattern of AD_URL_PATTERNS) {
            if (isMainFrame && pattern.source !== 'facebook\\.net\\/en_US\\/fbevents\\.js') {
                continue;
            }
            if (pattern.test(reqUrl) || pattern.test(pathnameAndQuery)) {
                return true;
            }
        }

        return false;
    }

    recordBlocked(webContentsId) {
        this.totalBlocked++;
        if (typeof webContentsId === 'number' && webContentsId >= 0) {
            const prev = this.tabCounts.get(webContentsId) || 0;
            this.tabCounts.set(webContentsId, prev + 1);
        }
    }

    resetTabCount(webContentsId) {
        if (typeof webContentsId === 'number' && webContentsId >= 0) {
            this.tabCounts.set(webContentsId, 0);
        }
    }

    removeTab(webContentsId) {
        if (typeof webContentsId === 'number') {
            this.tabCounts.delete(webContentsId);
        }
    }

    getTabCount(webContentsId) {
        if (typeof webContentsId !== 'number' || webContentsId < 0) return 0;
        return this.tabCounts.get(webContentsId) || 0;
    }

    getStats(activeWebContentsId = null) {
        return {
            enabled: this.enabled,
            totalBlocked: this.totalBlocked,
            tabBlocked: this.getTabCount(activeWebContentsId)
        };
    }

    /**
     * Attach network-level request blocking to an Electron session.
     * Composes cleanly with privacyManager if provided so neither overwrites onBeforeRequest.
     */
    attachToSession(targetSession, options = {}) {
        if (!targetSession || !targetSession.webRequest) return;

        const privacyManager = options.privacyManager || null;
        if (typeof options.onBlocked === 'function') {
            this.onBlockedCallback = options.onBlocked;
        }

        targetSession.webRequest.onBeforeRequest((details, callback) => {
            try {
                if (this.shouldBlock(details)) {
                    this.recordBlocked(details.webContentsId);
                    if (this.onBlockedCallback) {
                        this.onBlockedCallback(details, this.getStats(details.webContentsId));
                    }
                    return callback({ cancel: true });
                }

                if (privacyManager && typeof privacyManager.checkRequest === 'function') {
                    if (privacyManager.checkRequest(details)) {
                        return callback({ cancel: true });
                    }
                }
            } catch (err) {
                // Allow request safely on unexpected filter errors
            }
            callback({ cancel: false });
        });
    }
}

module.exports = AdBlocker;
