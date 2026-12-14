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
    'a-ads.com',
    'onclickalgo.com',
    'onclkds.com',
    'oclasrv.com',
    'realsrv.com',
    'tsyndicate.com',
    'exosrv.com',
    'magsrv.com',
    'trackwilltrk.com',
    'dtscout.com',
    'pushame.com',
    'pushance.com',
    'notifpush.com',
    'propush.me',
    'adspyglass.com',
    'bidgear.com',
    'revrtb.com',
    'rtbpop.com',
    'poprtb.com',
    'popunderjs.com',
    'ero-advertising.com',
    'trafficstars.com',
    'plugrush.com',
    'adnium.com',
    'adxpansion.com',
    'clkmon.com',
    'clkrev.com',
    'go2cloud.org',
    'voluumtrk.com',
    'bemobtrk.com',
    'keitaro.io',
    'redtrack.io',
    'clickdealer.com',
    'cpabuild.com',
    'ogads.com',
    'cpalead.com',
    'adworkmedia.com',
    'mobidea.com',
    'alwingulla.com',
    'whoursie.com',
    'richpush.co',
    's0.2mdn.net',
    '2mdn.net',
    'tpc.googlesyndication.com',
    'ade.googlesyndication.com',
    'fundingchoicesmessages.google.com',
    'pagead2.googleadservices.com',
    'www.googleadservices.com',
    'ad-delivery.net',
    'smartadserver.com',
    '33across.com',
    'sovrn.com',
    'adform.net',
    'tapjoy.com',
    'ironsrc.com',
    'ezoic.net',
    'ezojs.com',
    'mediavine.com',
    'adpushup.com',
    'buysellads.com',
    'nitropay.com',
    'playwire.com',
    'ads.yahoo.com',
    'ads.twitter.com',
    'ads.tiktok.com',
    'ads.reddit.com',
    'events.reddit.com',
    'ads.pinterest.com',
    'analytics.google.com',
    'media.net',
    'adcolony.com',
    'applovin.com',
    'unityads.unity3d.com',
    'vungle.com',
    'chartboost.com',
    'inmobi.com',
    'mopub.com',
    'smaato.net',
    'appnexus.com',
    'indexexchange.com',
    'sharethrough.com',
    'triplelift.com',
    'teads.tv',
    'spotxchange.com',
    'springserve.com',
    'innovid.com',
    'flashtalking.com',
    'sizmek.com',
    'nativo.com',
    'zemanta.com',
    'krxd.net',
    'bluekai.com',
    'quantserve.com',
    'doubleverify.com',
    'adsafeprotected.com',
    'hotjar.com',
    'clarity.ms',
    'mc.yandex.ru',
    'analytics.tiktok.com',
    'pixel.facebook.com',
    'connect.facebook.net',
    'bat.bing.com',
    'google-analytics.com',
    'www.google-analytics.com',
    'ssl.google-analytics.com',
    'googletagmanager.com',
    'analytics.google.com',
    'static.hotjar.com',
    'script.hotjar.com',
    'vars.hotjar.com',
    'mc.yandex.ru',
    'mc.yandex.com',
    'an.yandex.ru',
    'ads.adfox.ru',
    'sentry.io',
    'ingest.sentry.io',
    'sentry-cdn.com',
    'browser.sentry-cdn.com',
    'js.sentry-cdn.com',
    'd2wy8f7a9ursnm.cloudfront.net',
    'bugsnag.com',
    'sessions.bugsnag.com',
    'notify.bugsnag.com',
    'rollbar.com',
    'trackjs.com',
    'newrelic.com',
    'nr-data.net',
    'logrocket.com',
    'logrocket.io',
    'mixpanel.com',
    'segment.io',
    'segment.com',
    'amplitude.com',
    'fullstory.com'
];

const AD_URL_PATTERNS = [
    /facebook\.net\/en_US\/fbevents\.js/i,
    /adservice\.google\./i,
    /google-analytics\.com\/(analytics|collect|g\/collect)/i,
    /googletagmanager\.com\/(gtm|gtag)\/js/i,
    /yandex\.ru\/(?:ads|metrika)/i,
    /yastatic\.net\/partner-code/i,
    /\/api\/stats\/ads/i,
    /\/api\/stats\/atr/i,
    /\/pagead\//i,
    /\/ptracking/i,
    /\/get_midroll_info/i,
    /\/youtubei\/v1\/player\/ad_break/i,
    /googlevideo\.com\/(?:initplayback|videoplayback)\?.*[&?]oad(?:=|&|$)/i,
    /\/ads\//i,
    /\/adserver\//i,
    /\/banners?(?:[/?#._-]|$)/i,
    /(?:^|\/)(?:ad[-_]?banner|banner[-_]?ad|pr_advertising_ads_banner)(?:[/?#._-]|$)/i,
    /(?:^|[\/._-])(?:advert(?:isement)?|300x250|728x90|160x600|320x50|300x600|970x250|468x60|250x250)(?:[\/._?#&-]|$)/i,
    /popunder/i,
    /\/(pop|pu|popunder|adframe)\.js(?:$|\?)/i,
    /punder/i,
    /clickunder/i,
    /interstitial/i,
    /\/vast\./i,
    /\/vpaid/i,
    /zoneid=/i,
    /popunder=/i,
    /\/(beacon|clickping|adclick|trackclick)\b/i
];

// NOTE: Never use substring wildcard [id*="ad-container"] — it matches YouTube's #masthead-container and hides the search bar!
const COSMETIC_CSS = `
ins.adsbygoogle,
[id^="google_ads_"],
[id^="div-gpt-ad"],
[id^="ad-container"],
[id^="ad_container"],
[id$="-ad-container"],
[id$="_ad_container"],
.ad-container,
.ad_container,
.ad-banner,
.ad_banner,
[class^="ad-banner"],
[class*=" ad-banner"],
.advertisement,
.adsbox,
[data-ad-slot],
[data-ad-unit],
[data-ad-client],
[data-ad],
.sticky-ad,
.floating-ad,
.bottom-ad,
.popup-ad,
.ad-overlay,
.sponsored-card,
[aria-label="Advertisement"],
iframe[src*="doubleclick"],
iframe[src*="googlesyndication"],
iframe[src*="adsterra"],
iframe[src*="exoclick"],
iframe[src*="popads"],
iframe[src*="a-ads"],
iframe[src*="magsrv"] {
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
ytd-promoted-sparkles-text-search-renderer,
ytd-in-feed-ad-layout-renderer,
ytd-banner-promo-renderer,
ytd-statement-renderer,
ytd-action-companion-ad-renderer,
ytd-companion-slot-renderer,
ytd-merch-shelf-renderer,
ytd-display-ad-renderer,
ytd-promoted-video-renderer,
ytd-compact-promoted-video-renderer,
ytd-video-masthead-ad-v3-renderer,
ytm-ad-slot-renderer,
ytm-promoted-sparkles-web-renderer,
ytm-promoted-sparkles-text-search-renderer,
ytm-companion-ad-renderer,
ytm-promoted-video-renderer,
yt-mealbar-promo-renderer,
.ytp-ad-module,
.ytp-ad-overlay-container,
.ytp-ad-text-overlay,
.ytp-ad-player-overlay,
.ytp-ad-player-overlay-layout,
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
        this.attachedSessions = new WeakSet();
        this.privacyManager = options.privacyManager || null;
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

    isAdHostOrUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return false;
        try {
            const parsed = new URL(rawUrl);
            const hostname = parsed.hostname.toLowerCase();
            if (
                hostname === 'accounts.google.com' ||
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
                hostname.endsWith('.clients6.google.com')
            ) {
                return false;
            }
            if (AD_DOMAINS.some(d => hostname === d || hostname.endsWith('.' + d))) {
                return true;
            }
            const pq = (parsed.pathname || '') + (parsed.search || '');
            return AD_URL_PATTERNS.some(p => p.test(rawUrl) || p.test(pq));
        } catch (_) {
            return false;
        }
    }

    getPopupAndOverlayBlockerScript() {
        return `(() => {
            try {
                const h = (window.location && window.location.hostname || '').toLowerCase();
                if (
                    h === 'accounts.google.com' ||
                    h === 'gds.google.com' ||
                    h === 'myaccount.google.com' ||
                    h === 'consent.google.com' ||
                    h === 'ogs.google.com' ||
                    h === 'gstatic.com' ||
                    h.endsWith('.gstatic.com') ||
                    h === 'accounts.youtube.com'
                ) {
                    return;
                }
            } catch (_) {}
            if (window.__noraPopupGuardInstalled) return;
            window.__noraPopupGuardInstalled = true;
            try {
                let lastOpenAt = 0;
                const origWindowOpen = typeof window.open === 'function' ? window.open.bind(window) : null;
                const blockedAdRe = /(doubleclick|googlesyndication|googleadservices|adservice|popads|popcash|propeller|adsterra|exoclick|hilltopads|clickadu|trafficjunky|juicyads|ad-maven|galaksion|onclicka|monetag|acscdn|magsrv|tsyndicate|popunder|clickunder|adserver)/i;
                window.open = function(url, target, features) {
                    const now = Date.now();
                    if (!url || typeof url !== 'string') {
                        return null;
                    }
                    const trimmed = url.trim();
                    if (blockedAdRe.test(trimmed)) {
                        return null;
                    }
                    const userActive = Boolean(navigator.userActivation && navigator.userActivation.isActive);
                    if (!userActive && (now - lastOpenAt) < 1200) {
                        return null;
                    }
                    try {
                        const targetUrl = new URL(trimmed, window.location.href);
                        const sameOrigin = targetUrl.origin === window.location.origin;
                        const isAuthPopup = /^(accounts\\.google\\.com|accounts\\.youtube\\.com|github\\.com|reddit\\.com|www\\.reddit\\.com|oauth\\.reddit\\.com|login\\.microsoftonline\\.com|login\\.live\\.com|appleid\\.apple\\.com|discord\\.com)$/i.test(targetUrl.hostname)
                            || /\\/(oauth2?|authorize|signin|login|auth)\\b/i.test(targetUrl.pathname);
                        if ((sameOrigin || isAuthPopup) && /^https?:$/i.test(targetUrl.protocol)) {
                            lastOpenAt = now;
                            if (origWindowOpen) {
                                return origWindowOpen(targetUrl.href, target || '_blank', features || '');
                            }
                            window.location.assign(targetUrl.href);
                        }
                    } catch (_) {}
                    return null;
                };
                window.showModalDialog = function() { return null; };
                const hideOverlayIfHijack = (el) => {
                    if (!el || el === document.body || el === document.documentElement) return false;
                    try {
                        const cs = window.getComputedStyle(el);
                        if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
                        const z = parseInt(cs.zIndex, 10);
                        if (!Number.isFinite(z) || z < 999) return false;
                        const rect = el.getBoundingClientRect();
                        const coversScreen = rect.width >= window.innerWidth * 0.7 && rect.height >= window.innerHeight * 0.7;
                        if (!coversScreen) return false;
                        const textLen = (el.innerText || '').trim().length;
                        const hasMedia = Boolean(el.querySelector('video,input,form,button'));
                        const bg = cs.backgroundColor || '';
                        const isTransparent = parseFloat(cs.opacity || '1') < 0.1 || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
                        if ((isTransparent || textLen === 0) && !hasMedia) {
                            el.style.setProperty('display', 'none', 'important');
                            el.style.setProperty('pointer-events', 'none', 'important');
                            return true;
                        }
                    } catch (_) {}
                    return false;
                };
                ['pointerdown', 'mousedown', 'click'].forEach((evt) => {
                    window.addEventListener(evt, (e) => {
                        if (e.target && hideOverlayIfHijack(e.target)) {
                            e.preventDefault();
                            e.stopPropagation();
                        }
                        if (evt === 'click' && e.isTrusted && !e.ctrlKey && !e.metaKey && e.button === 0) {
                            const link = e.target && e.target.closest ? e.target.closest('a[target="_blank"]') : null;
                            if (link) link.removeAttribute('target');
                            const pingLink = e.target && e.target.closest ? e.target.closest('a[ping]') : null;
                            if (pingLink) pingLink.removeAttribute('ping');
                        }
                    }, true);
                });
                // Block background sendBeacon click-ping/tracker beacons
                if (typeof navigator.sendBeacon === 'function') {
                    const origBeacon = navigator.sendBeacon.bind(navigator);
                    navigator.sendBeacon = function(u, d) {
                        try {
                            if (typeof u === 'string' && /(ads|track|beacon|analytics|doubleclick|googlesyndication|popads|adsterra|exoclick)/i.test(u)) {
                                return true;
                            }
                        } catch (_) {}
                        return origBeacon(u, d);
                    };
                }
                // Mediator / Link-Shortener Ad-Funnel Cleaner
                const isMediatorPage = () => {
                    const href = window.location.href || '';
                    const txt = (document.title || '') + ' ' + ((document.body && document.body.innerText) ? document.body.innerText.slice(0, 1200) : '');
                    return /[?&](mp|mp_key)=/i.test(href) || /Mediator Page|Click on Continue Button to Verify|Please Wait.*Seconds|Generating Link/i.test(txt);
                };
                const cleanMediatorAndAdvance = () => {
                    try {
                        if (!isMediatorPage()) return;
                        document.querySelectorAll('iframe, ins, [class*="ad-"], [id*="ad-"], [class*="banner"], [id*="banner"]').forEach((el) => {
                            el.style.setProperty('display', 'none', 'important');
                        });
                        const candidates = Array.from(document.querySelectorAll('a, button, input[type="submit"], input[type="button"]'));
                        const actionBtn = candidates.find((el) => {
                            if (el.disabled || el.offsetParent === null) return false;
                            const label = ((el.innerText || el.value || '') + ' ' + (el.id || '') + ' ' + (el.className || '')).trim();
                            return /\b(continue|verify|get link|go to link|proceed|next|download now)\b/i.test(label) && !/ad|sponsor/i.test(label);
                        });
                        if (actionBtn) {
                            actionBtn.style.setProperty('outline', '2px solid #38bdf8', 'important');
                            if (!window.__noraMediatorAdvanced) {
                                window.__noraMediatorAdvanced = true;
                                setTimeout(() => {
                                    try {
                                        if (actionBtn.tagName === 'A' && actionBtn.href && /^https?:\\/\\//i.test(actionBtn.href)) {
                                            window.location.assign(actionBtn.href);
                                        } else {
                                            actionBtn.click();
                                        }
                                    } catch (_) {}
                                }, 450);
                            }
                        }
                    } catch (_) {}
                };
                if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', cleanMediatorAndAdvance);
                } else {
                    cleanMediatorAndAdvance();
                }
                setInterval(cleanMediatorAndAdvance, 1000);
            } catch (_) {}
        })();`;
    }

    getYouTubeAdSkipperScript() {
        return `(() => {
            if (window.__noraYtAdSkipperInstalled) return;
            window.__noraYtAdSkipperInstalled = true;

            const stripYtAds = (obj) => {
                if (!obj || typeof obj !== 'object') return obj;
                try {
                    if ('adPlacements' in obj) delete obj.adPlacements;
                    if ('playerAds' in obj) delete obj.playerAds;
                    if ('adSlots' in obj) delete obj.adSlots;
                    if ('adBreakHeartbeatParams' in obj) delete obj.adBreakHeartbeatParams;
                    if (obj.playerResponse && typeof obj.playerResponse === 'object') {
                        stripYtAds(obj.playerResponse);
                    }
                } catch (_) {}
                return obj;
            };

            try {
                if (window.ytInitialPlayerResponse) stripYtAds(window.ytInitialPlayerResponse);
                if (typeof window.fetch === 'function') {
                    const origFetch = window.fetch.bind(window);
                    window.fetch = async function(input, init) {
                        const url = typeof input === 'string' ? input : (input && input.url) || '';
                        if (/\\/api\\/stats\\/ads|\\/api\\/stats\\/atr|\\/pagead\\/|\\/ptracking|\\/get_midroll_info|\\/youtubei\\/v1\\/player\\/ad_break/i.test(url)) {
                            return new Response('', { status: 204 });
                        }
                        const res = await origFetch(input, init);
                        if (/\\/youtubei\\/v1\\/(player|next|reel\\/reel_item_watch)/i.test(url)) {
                            try {
                                const origJson = res.json.bind(res);
                                res.json = async () => stripYtAds(await origJson());
                            } catch (_) {}
                        }
                        return res;
                    };
                }
            } catch (_) {}

            let wasMutedBeforeAd = null;
            const skipAds = () => {
                try {
                    if (window.ytInitialPlayerResponse) stripYtAds(window.ytInitialPlayerResponse);
                    const skipSelectors = [
                        '.ytp-skip-ad-button',
                        '.ytp-ad-skip-button',
                        '.ytp-ad-skip-button-modern',
                        'button[class*="ytp-ad-skip"]',
                        '.ytm-skip-ad-button'
                    ];
                    for (const sel of skipSelectors) {
                        const btn = document.querySelector(sel);
                        if (btn && btn.offsetParent !== null) {
                            btn.click();
                        }
                    }
                    const player = document.querySelector('.html5-video-player, #movie_player');
                    const adActive = Boolean(
                        (player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'))) ||
                        document.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout')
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
            setInterval(skipAds, 350);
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

        // Never block Google Sign-In / GDS / SSO / gstatic / core YouTube player infrastructure
        if (
            hostname === 'accounts.google.com' ||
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
            hostname.endsWith('.clients6.google.com') ||
            hostname === 's.ytimg.com' ||
            hostname === 'i.ytimg.com' ||
            hostname === 'jnn-pa.googleapis.com'
        ) {
            return false;
        }

        // Explicitly allow clean googlevideo playback segments unless flagged with oad/adformat
        if ((hostname === 'googlevideo.com' || hostname.endsWith('.googlevideo.com')) && /^\/(?:videoplayback|initplayback)/i.test(pathnameAndQuery)) {
            return /[?&](?:oad|adformat)(?:=|&|$)/i.test(pathnameAndQuery);
        }

        // Never block top-level mainFrame document requests so sites always load/show errors cleanly
        if (details.resourceType === 'mainFrame') {
            return false;
        }

        // Block navigator.sendBeacon / <a ping> tracking pings when Shield is ON
        if (details.resourceType === 'ping') {
            return true;
        }

        // Block adblock-tester.com banner/gif/swf test endpoints (never mainFrame)
        if (/adblock[-_]?tester/i.test(hostname) && ['image', 'subFrame', 'xhr', 'fetch', 'script', 'object', 'other'].includes(details.resourceType || 'other')) {
            if (/\/banners?\/|pr_advertising_ads_banner|\.(?:swf|gif)(?:\?|$)/i.test(pathnameAndQuery)) {
                return true;
            }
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

        if (options.privacyManager) {
            this.privacyManager = options.privacyManager;
        }
        if (typeof options.onBlocked === 'function') {
            this.onBlockedCallback = options.onBlocked;
        }
        if (this.attachedSessions.has(targetSession)) return;
        this.attachedSessions.add(targetSession);
        targetSession.__noraAdBlockerAttached = true;

        targetSession.webRequest.onBeforeRequest((details, callback) => {
            try {
                if (this.shouldBlock(details)) {
                    this.recordBlocked(details.webContentsId);
                    if (this.onBlockedCallback) {
                        this.onBlockedCallback(details, this.getStats(details.webContentsId));
                    }
                    return callback({ cancel: true });
                }

                const pm = this.privacyManager;
                if (pm && typeof pm.checkRequest === 'function') {
                    if (pm.checkRequest(details)) {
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
