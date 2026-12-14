// =============================================================================
// NORA BROWSER — VIEW MANAGER
// modules/view-manager.js — WebContentsView Lifecycle & Dual-Split Management
// =============================================================================

const { WebContentsView, ipcMain, app } = require('electron');
const path = require('path');
const SplitScreenManager = require('./split-screen');
const OfflinePageCache = require('./offline-cache');
const { attachPageContextMenu } = require('./page-context-menu');

const GOOGLE_FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

function isGoogleAuthProtectedPage(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        const host = parsed.hostname.toLowerCase();
        if (
            host === 'accounts.google.com' ||
            host === 'gds.google.com' ||
            host === 'myaccount.google.com' ||
            host === 'consent.google.com' ||
            host === 'consent.youtube.com' ||
            host === 'ogs.google.com' ||
            host === 'gstatic.com' ||
            host.endsWith('.gstatic.com') ||
            host === 'accounts.youtube.com'
        ) {
            return true;
        }
        if ((host === 'google.com' || host.endsWith('.google.com')) && /\/(v3\/signin|signin|ServiceLogin|o\/oauth2|gsi|save|skip|consent|interstitial)/i.test(parsed.pathname)) {
            return true;
        }
    } catch (_) {}
    return false;
}

function isGoogleDomainTarget(rawUrl) {
    try {
        const host = new URL(rawUrl).hostname.toLowerCase();
        return host === 'accounts.google.com' || host === 'google.com' || host.endsWith('.google.com');
    } catch (_) {
        return false;
    }
}

function isOnGoogleAuthFlow(rawUrl) {
    try {
        const host = new URL(rawUrl).hostname.toLowerCase();
        return host === 'accounts.google.com' ||
            host === 'consent.google.com' ||
            host === 'consent.youtube.com' ||
            host === 'gds.google.com' ||
            host === 'myaccount.google.com' ||
            host === 'accounts.youtube.com';
    } catch (_) {
        return false;
    }
}

const newTabGestureTimes = new Map();
const userClickGestureTimes = new Map();
let newTabGestureListenerRegistered = false;

function isDecoyGooglePopup(currentPageUrl, targetUrl) {
    try {
        const targetHost = new URL(targetUrl).hostname.toLowerCase();
        const isGoogleTarget = targetHost === 'google.com' || targetHost.endsWith('.google.com');
        if (!isGoogleTarget) return false;
        if (!currentPageUrl || !currentPageUrl.startsWith('http')) return true;
        // Legitimate Sign-In with Google / GDS / OAuth popups & redirects are NOT ad decoys
        if (
            targetHost === 'accounts.google.com' ||
            targetHost === 'gds.google.com' ||
            targetHost === 'myaccount.google.com' ||
            targetHost === 'consent.google.com' ||
            /\/o\/oauth2|\/gsi\/|\/signin/i.test(targetUrl)
        ) {
            return false;
        }
        const currentHost = new URL(currentPageUrl).hostname.toLowerCase();
        return !(
            currentHost === 'google.com' ||
            currentHost.endsWith('.google.com') ||
            currentHost === 'youtube.com' ||
            currentHost.endsWith('.youtube.com')
        );
    } catch (_) {
        return false;
    }
}

function isAuthOrSsoPopupUrl(targetUrl) {
    try {
        const parsed = new URL(targetUrl);
        const host = parsed.hostname.toLowerCase();
        const pathAndQuery = `${parsed.pathname}${parsed.search}`.toLowerCase();
        if (/^(accounts\.google\.com|gds\.google\.com|myaccount\.google\.com|consent\.google\.com|accounts\.youtube\.com|github\.com|gist\.github\.com|reddit\.com|www\.reddit\.com|oauth\.reddit\.com|accounts\.reddit\.com|login\.microsoftonline\.com|login\.live\.com|appleid\.apple\.com|discord\.com|x\.com|twitter\.com|api\.twitter\.com)$/i.test(host)) {
            return true;
        }
        if (/^(auth|oauth|oauth2|sso|login|accounts|id)\./i.test(host) || /\.(auth0\.com|okta\.com|onelogin\.com|b2clogin\.com)$/i.test(host)) {
            return true;
        }
        if (/\/(oauth2?|authorize|signin|sign-in|login|log-in|auth\/|sso)\b/i.test(pathAndQuery) || /(^|[?&])(client_id|response_type|redirect_uri)=/i.test(parsed.search)) {
            return true;
        }
    } catch (_) {}
    return false;
}

class ViewManager {
    constructor(getMainWindow, tabManager, historyManager = null, splitScreenManager = null, options = {}) {
        this.getMainWindow = getMainWindow;
        this.tabManager = tabManager;
        this.historyManager = historyManager;
        this.splitScreenManager = splitScreenManager || new SplitScreenManager();
        this.defaultSession = options.session || null;
        this.isNothingMode = Boolean(options.isNothingMode);
        this.offlineCache = new OfflinePageCache();
        if (!newTabGestureListenerRegistered && ipcMain && typeof ipcMain.on === 'function') {
            newTabGestureListenerRegistered = true;
            ipcMain.on('view:newtab-gesture', (event) => {
                if (event && event.sender && typeof event.sender.id === 'number') {
                    newTabGestureTimes.set(event.sender.id, Date.now());
                }
            });
            ipcMain.on('view:user-click-gesture', (event) => {
                if (event && event.sender && typeof event.sender.id === 'number') {
                    userClickGestureTimes.set(event.sender.id, Date.now());
                }
            });
        }
        this.views = new Map(); // tabId -> WebContentsView
        this.tabHistories = new Map(); // tabId -> { stack: string[], index: number, isStepping: boolean }
        this.tabDiagnostics = new Map(); // tabId -> { consoleErrors: [], loadError: null, crashed: false, lastUrl: '' }
        this._isNavigatingStep = false;
        this.activeTabId = null;
        this.activeSplitSide = 'left';
        this.bounds = { x: 0, y: 118, width: 1280, height: 682 };
        this.rightPanelWidth = 0;
        this.adBlocker = null;
        this.vpnManager = options.vpnManager || null;
        this.shortcutManager = options.shortcutManager || null;
        this.overlayCount = 0;
        this.overlayOpen = false;
        this.isHtmlFullScreen = false;
        this._windowEventsAttached = false;
    }

    setAdBlocker(adBlocker) {
        this.adBlocker = adBlocker;
    }

    setVpnManager(vpnManager) {
        this.vpnManager = vpnManager;
    }

    setShortcutManager(shortcutManager) {
        this.shortcutManager = shortcutManager;
    }

    getAllTabSessions() {
        const list = new Set();
        if (this.defaultSession) list.add(this.defaultSession);
        for (const view of this.views.values()) {
            try {
                if (view && view.webContents && !view.webContents.isDestroyed() && view.webContents.session) {
                    list.add(view.webContents.session);
                }
            } catch (_) {}
        }
        return Array.from(list);
    }

    // -------------------------------------------------------------
    // OVERLAY MANAGEMENT (Safe View Hide / Restore)
    // -------------------------------------------------------------

    setOverlay(isOpen) {
        const next = Boolean(isOpen);
        if (this.overlayOpen === next) return true;
        this.overlayOpen = next;
        this.overlayCount = next ? 1 : 0;
        if (next) {
            this.hideActiveView();
        } else {
            this.showActiveView();
        }
        return true;
    }

    hideActiveView() {
        const win = this.getMainWindow();
        if (this.splitScreenManager && this.splitScreenManager.isEnabled()) {
            const pView = this.views.get(this.splitScreenManager.primaryTabId);
            const sView = this.views.get(this.splitScreenManager.secondaryTabId);
            if (pView) {
                pView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
                if (win && !win.isDestroyed()) {
                    try { win.contentView.removeChildView(pView); } catch (e) {}
                }
            }
            if (sView) {
                sView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
                if (win && !win.isDestroyed()) {
                    try { win.contentView.removeChildView(sView); } catch (e) {}
                }
            }
        } else {
            const view = this.views.get(this.activeTabId);
            if (view) {
                view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
                if (win && !win.isDestroyed()) {
                    try { win.contentView.removeChildView(view); } catch (e) {}
                }
            }
        }
    }

    showActiveView() {
        const win = this.getMainWindow();
        if (!win || win.isDestroyed()) return;

        if (!this.bounds || !this.bounds.width || !this.bounds.height) {
            const cb = win.getContentBounds();
            this.bounds = { x: 0, y: 118, width: cb.width, height: Math.max(0, cb.height - 118) };
        }

        if (this.splitScreenManager && this.splitScreenManager.isEnabled()) {
            const pView = this.views.get(this.splitScreenManager.primaryTabId);
            const sView = this.views.get(this.splitScreenManager.secondaryTabId);
            if (pView) try { win.contentView.addChildView(pView); } catch (e) {}
            if (sView) try { win.contentView.addChildView(sView); } catch (e) {}
        } else {
            const view = this.views.get(this.activeTabId);
            if (view) {
                try { win.contentView.addChildView(view); } catch (e) {}
            }
        }
        this.updateLayout();
    }

    // -------------------------------------------------------------
    // 1. WEBCONTENTSVIEW LIFECYCLE
    // -------------------------------------------------------------

    createView(tab, viewOptions = {}) {
        if (!tab || !tab.id) return null;

        if (this.adBlocker) {
            this.adBlocker.setEnabled(true);
            const win = this.getMainWindow();
            if (win && !win.isDestroyed()) {
                win.webContents.send('adblocker:stats-updated', this.adBlocker.getStats(null));
            }
        }

        const targetSession = (viewOptions && viewOptions.session) || this.defaultSession || null;
        const webPrefs = {
            preload: path.join(__dirname, 'view-preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        };
        if (targetSession) {
            webPrefs.session = targetSession;
        }
        const view = new WebContentsView({ webPreferences: webPrefs });
        try {
            view.setBackgroundColor('#0b111e');
        } catch (_) {}

        this.views.set(tab.id, view);
        if (this.adBlocker && view.webContents && view.webContents.session) {
            this.adBlocker.attachToSession(view.webContents.session);
        }
        this.setupViewEvents(tab.id, view);

        const loadInitial = () => {
            if (tab.url && tab.url !== 'about:blank' && !view.webContents.isDestroyed()) {
                if (isGoogleDomainTarget(tab.url)) {
                    try { view.webContents.setUserAgent(GOOGLE_FIREFOX_UA); } catch (_) {}
                }
                view.webContents.loadURL(tab.url).catch(err => {
                    console.error(`NORA Failed to load URL [${tab.url}]:`, err.message);
                });
            }
        };

        if (this.vpnManager && view.webContents && view.webContents.session) {
            this.vpnManager.registerSession(view.webContents.session);
            if (this.vpnManager.status === 'connected' && viewOptions && viewOptions.session) {
                this.vpnManager.applyProxyToSession(view.webContents.session).then(loadInitial).catch(loadInitial);
                return view;
            }
        }

        loadInitial();

        return view;
    }

    getView(tabId) {
        return this.views.get(tabId) || null;
    }

    setupViewEvents(tabId, view) {
        const wc = view.webContents;
        attachPageContextMenu(wc, this, tabId);

        wc.on('did-start-loading', () => {
            this.tabManager.setLoading(tabId, true);
            this.notifyTabUpdated(tabId);

            if (this.activeTabId === tabId) {
                if (!this.overlayOpen) this.updateLayout();
                this.notifyNavigationStatus(wc);
            }
        });

        wc.on('did-stop-loading', () => {
            this.tabManager.setLoading(tabId, false);
            const title = wc.getTitle();
            const url = wc.getURL();
            const isDataPage = Boolean(url && url.startsWith('data:'));

            if (title && !title.startsWith('data:')) {
                this.tabManager.updateTabTitle(tabId, title);
            } else if (isDataPage) {
                this.tabManager.updateTabTitle(tabId, 'Page Load Failed');
            }
            if (url && !isDataPage) this.tabManager.updateTabURL(tabId, url);

            this.notifyTabUpdated(tabId);

            if (this.activeTabId === tabId) {
                if (!this.overlayOpen) this.updateLayout();
                this.notifyNavigationStatus(wc);
            }
        });

        wc.on('page-title-updated', (event, title) => {
            if (title && !title.startsWith('data:')) {
                this.tabManager.updateTabTitle(tabId, title);
                this.notifyTabUpdated(tabId);
            }
        });

        wc.on('page-favicon-updated', (event, favicons) => {
            if (favicons && favicons.length > 0) {
                const tab = this.tabManager.getAllTabs().find(t => t.id === tabId);
                if (tab) {
                    tab.favicon = favicons[0];
                    this.notifyTabUpdated(tabId);
                }
            }
        });

        wc.on('did-navigate', (event, url, httpResponseCode, httpStatusText) => {
            this.recordTabNavigation(tabId, url);
            const isDataPage = Boolean(url && url.startsWith('data:'));
            const prevDiag = this.tabDiagnostics.get(tabId);
            const httpErr = (typeof httpResponseCode === 'number' && httpResponseCode >= 400)
                ? { statusCode: httpResponseCode, statusText: httpStatusText || '', url: url || '' }
                : null;
            this.tabDiagnostics.set(tabId, {
                consoleErrors: isDataPage && prevDiag ? prevDiag.consoleErrors : [],
                loadError: isDataPage && prevDiag ? prevDiag.loadError : null,
                httpError: isDataPage && prevDiag ? prevDiag.httpError : httpErr,
                crashed: false,
                lastUrl: url || ''
            });
            if (this.adBlocker) {
                this.adBlocker.resetTabCount(wc.id);
                if (this.activeTabId === tabId) {
                    const win = this.getMainWindow();
                    if (win && !win.isDestroyed()) {
                        win.webContents.send('adblocker:stats-updated', this.adBlocker.getStats(wc.id));
                    }
                }
            }

            if (!isDataPage) {
                this.tabManager.updateTabURL(tabId, url);
            }
            const rawTitle = wc.getTitle();
            const title = (rawTitle && !rawTitle.startsWith('data:'))
                ? rawTitle
                : (isDataPage ? 'Page Load Failed' : url);
            this.tabManager.updateTabTitle(tabId, title);

            const curTab = this.tabManager.getTab ? this.tabManager.getTab(tabId) : null;
            if (this.historyManager && !(curTab && curTab.isPrivate) && url && !isDataPage && !url.startsWith('chrome') && !url.startsWith('about:')) {
                this.historyManager.addEntry(url, title);
            }

            this.notifyTabUpdated(tabId);

            if (this.activeTabId === tabId) {
                this.notifyNavigationStatus(wc);
            }
        });

        const injectAdBlockerForPage = (pageUrl) => {
            if (!this.adBlocker || !this.adBlocker.isEnabled()) return;
            const url = pageUrl || wc.getURL() || '';
            if (isGoogleAuthProtectedPage(url)) return;
            if (url.startsWith('http://') || url.startsWith('https://')) {
                wc.insertCSS(this.adBlocker.getCosmeticCSS(url)).catch(() => {});
                if (typeof this.adBlocker.getPopupAndOverlayBlockerScript === 'function') {
                    wc.executeJavaScript(this.adBlocker.getPopupAndOverlayBlockerScript(), true).catch(() => {});
                }
                if (/youtube\.com/i.test(url) && typeof this.adBlocker.getYouTubeAdSkipperScript === 'function') {
                    wc.executeJavaScript(this.adBlocker.getYouTubeAdSkipperScript(), true).catch(() => {});
                }
            }
        };

        wc.on('focus', () => {
            if (this.splitScreenManager && this.splitScreenManager.isEnabled()) {
                this.setSplitFocusByTabId(tabId);
            }
        });

        wc.on('before-input-event', (event, input) => {
            if (!input || input.type !== 'keyDown' || input.isAutoRepeat) return;
            if (!this.shortcutManager || typeof this.shortcutManager.matchInputToAction !== 'function') return;
            const match = this.shortcutManager.matchInputToAction(input);
            if (!match || !match.actionId) return;
            event.preventDefault();
            const mainWindow = this.getMainWindow();
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('shortcut:triggered', match);
            }
        });

        wc.on('dom-ready', () => {
            injectAdBlockerForPage(wc.getURL());
            if (this.activeTabId === tabId) {
                this.updateLayout();
            }
        });

        wc.on('did-finish-load', () => {
            injectAdBlockerForPage(wc.getURL());
            if (this.activeTabId === tabId) {
                this.updateLayout();
            }
            const pageUrl = wc.getURL() || '';
            const curTab = this.tabManager.getTab ? this.tabManager.getTab(tabId) : null;
            if (this.isNothingMode || !this.offlineCache || (curTab && curTab.isPrivate) || !this.offlineCache.isCacheableUrl(pageUrl)) return;
            setTimeout(() => {
                if (wc.isDestroyed()) return;
                const liveUrl = wc.getURL() || '';
                if (!this.offlineCache.isCacheableUrl(liveUrl)) return;
                wc.executeJavaScript('document.documentElement ? document.documentElement.outerHTML : ""', true)
                    .then((html) => {
                        if (html && html.length > 100) {
                            this.offlineCache.saveSnapshot(liveUrl, wc.getTitle() || liveUrl, html);
                        }
                    })
                    .catch(() => {});
            }, 600);
        });

        wc.on('console-message', (event, level, message, line, sourceId) => {
            if (level >= 2 && message) {
                const msgStr = String(message).replace(/\s+/g, ' ').trim().slice(0, 220);
                // Ignore subresource cancellations & noisy Electron/CSP warnings
                if (!msgStr || /ERR_BLOCKED_BY_CLIENT|ERR_BLOCKED_BY_RESPONSE|Electron\s+Security\s+Warning|Insecure\s+Content-Security-Policy/i.test(msgStr)) return;
                const diag = this.tabDiagnostics.get(tabId) || { consoleErrors: [], loadError: null, httpError: null, crashed: false, lastUrl: wc.getURL() || '' };
                if (!diag.consoleErrors.some(e => e.message === msgStr)) {
                    diag.consoleErrors.push({
                        level: level >= 3 ? 'error' : 'warn',
                        message: msgStr,
                        line: line || 0,
                        sourceId: sourceId ? String(sourceId).slice(0, 120) : ''
                    });
                    if (diag.consoleErrors.length > 10) diag.consoleErrors.shift();
                }
                this.tabDiagnostics.set(tabId, diag);
            }
        });

        wc.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
            if (!isMainFrame || errorCode === -3) return;
            if (validatedURL && validatedURL.startsWith('data:')) return;
            const diag = this.tabDiagnostics.get(tabId) || { consoleErrors: [], loadError: null, crashed: false, lastUrl: '' };
            diag.loadError = { errorCode, errorDescription: errorDescription || 'Connection failed', url: validatedURL || wc.getURL() || '' };
            this.tabDiagnostics.set(tabId, diag);

            this.tabManager.setLoading(tabId, false);
            this.notifyTabUpdated(tabId);
            if (this.activeTabId === tabId) {
                this.notifyNavigationStatus(wc);
            }

            const offlineCodes = new Set([-106, -105, -118, -102, -21]);
            if (this.offlineCache && offlineCodes.has(errorCode)) {
                const snap = this.offlineCache.getFreshSnapshot(validatedURL);
                if (snap && snap.htmlPath) {
                    wc.loadFile(snap.htmlPath).catch(() => {});
                    return;
                }
            }

            const safeUrl = String(validatedURL || wc.getURL() || '').replace(/[<>"'&]/g, (ch) => ({
                '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;'
            }[ch]));
            const safeDesc = String(errorDescription || 'Connection failed').replace(/[<>"'&]/g, (ch) => ({
                '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;'
            }[ch]));
            const retryTarget = JSON.stringify(validatedURL || wc.getURL() || 'nora://newtab');

            const errorHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Page Load Failed</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         background: #0b111e; color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .card { max-width: 520px; width: 90%; background: rgba(20, 29, 49, 0.92); border: 1px solid rgba(148,163,184,0.22);
          border-radius: 16px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
  h1 { margin: 0 0 8px; font-size: 20px; color: #f8fafc; }
  .url { word-break: break-all; font-size: 13px; color: #38bdf8; margin-bottom: 12px; }
  .err { font-size: 13px; color: #cbd5e1; background: rgba(15,23,42,0.85); padding: 10px 12px;
         border-radius: 10px; border: 1px solid rgba(148,163,184,0.16); margin-bottom: 14px; }
  .hint { font-size: 12px; color: #94a3b8; margin-bottom: 18px; line-height: 1.5; }
  .actions { display: flex; gap: 10px; }
  button { border: none; border-radius: 10px; padding: 10px 16px; font-size: 13px; font-weight: 600; cursor: pointer; }
  .retry { background: #38bdf8; color: #04121f; }
  .home { background: rgba(148,163,184,0.16); color: #f8fafc; }
</style>
</head>
<body>
  <div class="card">
    <h1>This site can&rsquo;t be reached</h1>
    <div class="url">${safeUrl}</div>
    <div class="err">${safeDesc} (Error ${errorCode})</div>
    <div class="hint">The site may be temporarily down, blocked by your network/ISP DNS, or resetting connections. Try retrying or enabling NORA VPN.</div>
    <div class="actions">
      <button class="retry" onclick='window.location.href=${retryTarget}'>Retry</button>
      <button class="home" onclick='window.location.href="nora://newtab"'>NORA Home</button>
    </div>
  </div>
</body>
</html>`;
            wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(errorHtml)).catch(() => {});
        });

        wc.on('render-process-gone', () => {
            const diag = this.tabDiagnostics.get(tabId) || { consoleErrors: [], loadError: null, crashed: false, lastUrl: '' };
            diag.crashed = true;
            this.tabDiagnostics.set(tabId, diag);
            const lastUrl = wc.getURL() || 'nora://newtab';
            setTimeout(() => {
                if (!wc.isDestroyed()) {
                    wc.loadURL(lastUrl).catch(() => {});
                }
            }, 100);
        });

        wc.on('destroyed', () => {
            this.tabHistories.delete(tabId);
            this.tabDiagnostics.delete(tabId);
            if (this.adBlocker) {
                this.adBlocker.removeTab(wc.id);
            }
        });

        wc.on('did-navigate-in-page', (event, url) => {
            this.tabManager.updateTabURL(tabId, url);
            injectAdBlockerForPage(url);
            this.notifyTabUpdated(tabId);

            if (this.activeTabId === tabId) {
                this.notifyNavigationStatus(wc);
            }
        });

        // HTML5 / YouTube Fullscreen Handling
        wc.on('enter-html-full-screen', () => {
            this.isHtmlFullScreen = true;
            const mainWindow = this.getMainWindow();
            if (mainWindow && !mainWindow.isDestroyed()) {
                if (!mainWindow.isFullScreen()) {
                    mainWindow.setFullScreen(true);
                }
                mainWindow.webContents.send('html-fullscreen-changed', true);
            }
            this.updateLayout();
            setTimeout(() => this.updateLayout(), 60);
        });

        wc.on('leave-html-full-screen', () => {
            this.isHtmlFullScreen = false;
            const mainWindow = this.getMainWindow();
            if (mainWindow && !mainWindow.isDestroyed()) {
                if (mainWindow.isFullScreen()) {
                    mainWindow.setFullScreen(false);
                }
                mainWindow.webContents.send('html-fullscreen-changed', false);
            }
            this.updateLayout();
            setTimeout(() => this.updateLayout(), 60);
        });

        // Audio activity detection
        wc.on('media-started-playing', () => {
            this.tabManager.setTabAudible(tabId, true);
            this.notifyTabUpdated(tabId);
        });

        wc.on('media-paused', () => {
            this.tabManager.setTabAudible(tabId, false);
            this.notifyTabUpdated(tabId);
        });

        // Find-in-page forwarder
        wc.on('found-in-page', (event, result) => {
            const mainWindow = this.getMainWindow();
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('find:result', {
                    tabId,
                    activeMatchOrdinal: result.activeMatchOrdinal,
                    matches: result.matches,
                    finalUpdate: result.finalUpdate
                });
            }
        });

        let lastMainNavAt = 0;
        let lastWindowOpenAt = 0;

        const syncUaForUrl = (targetUrl) => {
            try {
                if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) return;
                if (isGoogleDomainTarget(targetUrl)) {
                    if (wc.getUserAgent() !== GOOGLE_FIREFOX_UA) {
                        wc.setUserAgent(GOOGLE_FIREFOX_UA);
                    }
                } else if (app && app.userAgentFallback && wc.getUserAgent() !== app.userAgentFallback) {
                    wc.setUserAgent(app.userAgentFallback);
                }
            } catch (_) {}
        };

        wc.on('will-navigate', (event, url) => {
            const currentUrl = wc.getURL() || '';
            const inGoogleAuth = isOnGoogleAuthFlow(currentUrl) || isOnGoogleAuthFlow(url);
            if (!inGoogleAuth && this.adBlocker && this.adBlocker.isEnabled() &&
                ((typeof this.adBlocker.isAdHostOrUrl === 'function' && this.adBlocker.isAdHostOrUrl(url)) ||
                 isDecoyGooglePopup(currentUrl, url))) {
                event.preventDefault();
                this.adBlocker.recordBlocked(wc.id);
                return;
            }
            syncUaForUrl(url);
            lastMainNavAt = Date.now();
        });

        wc.on('will-redirect', (event, url) => {
            const currentUrl = wc.getURL() || '';
            const inGoogleAuth = isOnGoogleAuthFlow(currentUrl) || isOnGoogleAuthFlow(url);
            if (!inGoogleAuth && this.adBlocker && this.adBlocker.isEnabled() &&
                ((typeof this.adBlocker.isAdHostOrUrl === 'function' && this.adBlocker.isAdHostOrUrl(url)) ||
                 isDecoyGooglePopup(currentUrl, url))) {
                event.preventDefault();
                this.adBlocker.recordBlocked(wc.id);
                return;
            }
            lastMainNavAt = Date.now();
        });

        wc.on('did-start-navigation', (event, url, isInPlace, isMainFrame) => {
            if (isMainFrame && !isInPlace) {
                lastMainNavAt = Date.now();
            }
        });

        // Handle target="_blank" & window.open: allow legitimate website Sign-In / OAuth popups in NORA Browser
        // sharing the active account's persistent partition, and open same-tab auth/site links cleanly.
        wc.setWindowOpenHandler(({ url, disposition, features }) => {
            if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
                return { action: 'deny' };
            }
            const currentUrl = wc.getURL() || '';
            const fromGoogleAuth = isOnGoogleAuthFlow(currentUrl);
            if (!fromGoogleAuth && this.adBlocker && this.adBlocker.isEnabled() &&
                (this.adBlocker.shouldBlock({ url, resourceType: 'subFrame' }) ||
                 (typeof this.adBlocker.isAdHostOrUrl === 'function' && this.adBlocker.isAdHostOrUrl(url)))) {
                this.adBlocker.recordBlocked(wc.id);
                return { action: 'deny' };
            }

            if (fromGoogleAuth) {
                if (disposition === 'new-window' || /width=|height=|popup/i.test(String(features || ''))) {
                    const mainWin = this.getMainWindow();
                    return {
                        action: 'allow',
                        overrideBrowserWindowOptions: {
                            parent: (mainWin && !mainWin.isDestroyed()) ? mainWin : undefined,
                            modal: false,
                            width: 520,
                            height: 680,
                            autoHideMenuBar: true,
                            backgroundColor: '#0b111e',
                            webPreferences: {
                                session: wc.session,
                                preload: path.join(__dirname, 'view-preload.js'),
                                contextIsolation: true,
                                nodeIntegration: false,
                                sandbox: true
                            }
                        }
                    };
                }
                lastMainNavAt = Date.now();
                wc.loadURL(url).catch(() => {});
                return { action: 'deny' };
            }

            const now = Date.now();
            const gestureAt = newTabGestureTimes.get(wc.id) || 0;
            const clickAt = userClickGestureTimes.get(wc.id) || 0;
            const hasExplicitNewTabGesture = (now - gestureAt) < 800;
            const hasRecentClick = (now - clickAt) < 4000;
            const isRecentNavPopunder = (now - lastMainNavAt) < 1500;
            const isBurstPopup = (now - lastWindowOpenAt) < 1200;
            const isAuthPopup = isAuthOrSsoPopupUrl(url);

            if (isAuthPopup && (hasRecentClick || /width=|height=|popup/i.test(String(features || '')) || disposition === 'new-window')) {
                lastWindowOpenAt = now;
                const mainWin = this.getMainWindow();
                return {
                    action: 'allow',
                    overrideBrowserWindowOptions: {
                        parent: (mainWin && !mainWin.isDestroyed()) ? mainWin : undefined,
                        modal: false,
                        width: 520,
                        height: 680,
                        autoHideMenuBar: true,
                        backgroundColor: '#0b111e',
                        webPreferences: {
                            session: wc.session,
                            preload: path.join(__dirname, 'view-preload.js'),
                            contextIsolation: true,
                            nodeIntegration: false,
                            sandbox: true
                        }
                    }
                };
            }

            if (!hasExplicitNewTabGesture) {
                if (disposition === 'background-tab' || isRecentNavPopunder || isBurstPopup || !hasRecentClick || isDecoyGooglePopup(wc.getURL(), url)) {
                    if (this.adBlocker) this.adBlocker.recordBlocked(wc.id);
                    return { action: 'deny' };
                }
                let allowSameTabRedirect = false;
                try {
                    const targetHost = new URL(url).hostname.toLowerCase();
                    const curHost = wc.getURL() ? new URL(wc.getURL()).hostname.toLowerCase() : '';
                    const isSameSite = curHost && (targetHost === curHost || targetHost.endsWith('.' + curHost) || curHost.endsWith('.' + targetHost));
                    allowSameTabRedirect = isSameSite || isAuthPopup;
                } catch (_) {}
                if (!allowSameTabRedirect) {
                    if (this.adBlocker) this.adBlocker.recordBlocked(wc.id);
                    return { action: 'deny' };
                }
                lastWindowOpenAt = now;
                lastMainNavAt = now;
                wc.loadURL(url).catch(() => {});
                return { action: 'deny' };
            }

            newTabGestureTimes.delete(wc.id);
            lastWindowOpenAt = now;
            const newTab = this.tabManager.createTab(url);
            this.createView(newTab);
            if (disposition !== 'background-tab') {
                this.switchView(newTab.id);
            }

            const mainWindow = this.getMainWindow();
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('tab:created', newTab);
            }
            return { action: 'deny' };
        });

        wc.on('did-create-window', (childWin, details) => {
            if (!childWin || childWin.isDestroyed()) return;
            try {
                childWin.setMenuBarVisibility(false);
                const syncChildUa = (targetUrl) => {
                    try {
                        if (!targetUrl) return;
                        if (isGoogleDomainTarget(targetUrl)) {
                            childWin.webContents.setUserAgent(GOOGLE_FIREFOX_UA);
                        } else if (app && app.userAgentFallback) {
                            childWin.webContents.setUserAgent(app.userAgentFallback);
                        }
                    } catch (_) {}
                };
                if (details && details.url && isGoogleDomainTarget(details.url)) {
                    childWin.webContents.setUserAgent(GOOGLE_FIREFOX_UA);
                } else {
                    const cleanUa = wc.getUserAgent();
                    if (cleanUa) childWin.webContents.setUserAgent(cleanUa);
                }
                childWin.webContents.on('will-navigate', (_, navUrl) => syncChildUa(navUrl));
                childWin.webContents.setWindowOpenHandler(({ url: nestedUrl }) => {
                    if (nestedUrl && /^https?:\/\//i.test(nestedUrl)) {
                        if (this.adBlocker && this.adBlocker.isEnabled() &&
                            typeof this.adBlocker.isAdHostOrUrl === 'function' &&
                            this.adBlocker.isAdHostOrUrl(nestedUrl)) {
                            return { action: 'deny' };
                        }
                        syncChildUa(nestedUrl);
                        childWin.loadURL(nestedUrl).catch(() => {});
                    }
                    return { action: 'deny' };
                });
            } catch (_) {}
        });
    }

    // -------------------------------------------------------------
    // 2. VIEW SWITCHING & DETACHMENT
    // -------------------------------------------------------------

    switchView(tabId) {
        const mainWindow = this.getMainWindow();
        if (!mainWindow || mainWindow.isDestroyed()) return false;

        // If split screen is active and we switch, adjust
        if (this.splitScreenManager.isEnabled()) {
            this.splitScreenManager.primaryTabId = tabId;
            this.updateLayout();
            this.activeTabId = tabId;
            const view = this.views.get(tabId);
            if (view) this.notifyNavigationStatus(view.webContents);
            return true;
        }

        // Standard single-view mode
        const currentView = this.views.get(this.activeTabId);
        if (currentView) {
            try {
                mainWindow.contentView.removeChildView(currentView);
            } catch (e) {}
        }

        let nextView = this.views.get(tabId);
        if (!nextView) {
            // Tab was discarded or not yet created: recreate view on-demand (Firefox-inspired tab unloading)
            const tab = this.tabManager.getTab(tabId);
            if (tab) {
                if (tab.discarded && typeof this.tabManager.undiscardTab === 'function') {
                    this.tabManager.undiscardTab(tab.id);
                }
                nextView = this.createView(tab, this.defaultSession ? { session: this.defaultSession } : {});
            }
        }

        if (nextView) {
            mainWindow.contentView.addChildView(nextView);
            if (this.overlayOpen) {
                nextView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
                try { mainWindow.contentView.removeChildView(nextView); } catch (e) {}
            } else {
                nextView.setBounds(this.getEffectiveBounds());
            }
            this.activeTabId = tabId;

            this.notifyNavigationStatus(nextView.webContents);
            if (this.adBlocker && mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('adblocker:stats-updated', this.adBlocker.getStats(nextView.webContents.id));
            }
            return true;
        }

        return false;
    }

    // Firefox-inspired Tab Memory Reclamation (discard inactive background WebContentsView to free RAM)
    discardView(tabId) {
        if (!tabId || tabId === this.activeTabId) return false;
        const tab = this.tabManager.getTab(tabId);
        if (!tab || tab.pinned || tab.locked || tab.audible) return false;

        const view = this.views.get(tabId);
        if (!view) return false;

        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            try {
                mainWindow.contentView.removeChildView(view);
            } catch (e) {}
        }

        try {
            if (view.webContents && !view.webContents.isDestroyed()) {
                view.webContents.stop();
            }
        } catch (e) {}

        this.views.delete(tabId);
        if (typeof this.tabManager.discardTab === 'function') {
            this.tabManager.discardTab(tabId);
        }
        this.notifyTabUpdated(tabId);
        return true;
    }

    closeView(tabId) {
        const view = this.views.get(tabId);
        if (!view) return false;

        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            try {
                mainWindow.contentView.removeChildView(view);
            } catch (e) {}
        }

        this.views.delete(tabId);

        // Handle split screen closing
        if (this.splitScreenManager.isEnabled()) {
            if (this.splitScreenManager.secondaryTabId === tabId) {
                this.disableSplitScreen();
            } else if (this.splitScreenManager.primaryTabId === tabId) {
                this.disableSplitScreen();
            }
        }

        if (this.activeTabId === tabId) {
            const nextTab = this.tabManager.getActiveTab();
            if (nextTab) {
                this.switchView(nextTab.id);
            } else {
                this.activeTabId = null;
            }
        }

        return true;
    }

    setAccountSession(nextSession) {
        if (this.isNothingMode || !nextSession || this.defaultSession === nextSession) {
            return false;
        }
        this.defaultSession = nextSession;
        const mainWindow = this.getMainWindow();
        const prevActiveId = this.activeTabId;
        const allTabs = this.tabManager && typeof this.tabManager.getAllTabs === 'function'
            ? this.tabManager.getAllTabs()
            : [];

        const splitEnabled = this.splitScreenManager && this.splitScreenManager.isEnabled();
        const splitPrimaryId = splitEnabled ? this.splitScreenManager.primaryTabId : null;
        const splitSecondaryId = splitEnabled ? this.splitScreenManager.secondaryTabId : null;

        for (const tab of allTabs) {
            if (!tab || !tab.id) continue;
            const oldView = this.views.get(tab.id);
            const shouldRecreate = Boolean(oldView) || tab.id === prevActiveId || tab.id === splitPrimaryId || tab.id === splitSecondaryId;

            if (oldView) {
                try {
                    if (oldView.webContents && !oldView.webContents.isDestroyed()) {
                        const liveUrl = oldView.webContents.getURL();
                        if (liveUrl && liveUrl !== 'about:blank') {
                            tab.url = liveUrl;
                        }
                        oldView.webContents.stop();
                        if (typeof oldView.webContents.close === 'function') {
                            oldView.webContents.close();
                        }
                    }
                } catch (_) {}
                if (mainWindow && !mainWindow.isDestroyed()) {
                    try { mainWindow.contentView.removeChildView(oldView); } catch (_) {}
                }
                this.views.delete(tab.id);
            }

            if (shouldRecreate) {
                this.createView(tab, { session: nextSession });
            }
        }

        if (prevActiveId) {
            this.switchView(prevActiveId);
        }
        return true;
    }

    // -------------------------------------------------------------
    // 3. SPLIT SCREEN CONTROLLER
    // -------------------------------------------------------------

    enableSplitScreen(primaryTabId, secondaryTabId, orientation = 'horizontal', ratio = 50) {
        const mainWindow = this.getMainWindow();
        if (!mainWindow || mainWindow.isDestroyed()) return false;

        // Ensure both views exist
        let pView = this.views.get(primaryTabId);
        if (!pView) {
            const tab = this.tabManager.getTab(primaryTabId);
            if (tab) pView = this.createView(tab);
        }

        let sView = this.views.get(secondaryTabId);
        if (!sView) {
            const tab = this.tabManager.getTab(secondaryTabId);
            if (tab) sView = this.createView(tab);
        }

        if (!pView || !sView) return false;

        this.splitScreenManager.enable(primaryTabId, secondaryTabId, orientation, ratio);

        // Attach both views to contentView
        try {
            mainWindow.contentView.addChildView(pView);
        } catch (e) {}
        try {
            mainWindow.contentView.addChildView(sView);
        } catch (e) {}

        this.activeTabId = primaryTabId;
        this.updateLayout();

        mainWindow.webContents.send('split:changed', this.splitScreenManager.getState());
        return this.splitScreenManager.getState();
    }

    disableSplitScreen() {
        const mainWindow = this.getMainWindow();
        if (!this.splitScreenManager.isEnabled()) return false;

        const secId = this.splitScreenManager.secondaryTabId;
        const sView = this.views.get(secId);
        if (sView && mainWindow && !mainWindow.isDestroyed()) {
            try {
                mainWindow.contentView.removeChildView(sView);
            } catch (e) {}
        }

        this.splitScreenManager.disable();

        // Restore primary view to full bounds
        const pView = this.views.get(this.activeTabId);
        if (pView) {
            pView.setBounds(this.bounds);
        }

        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('split:changed', this.splitScreenManager.getState());
        }

        return true;
    }

    setSplitRatio(ratio) {
        if (!this.splitScreenManager.isEnabled()) return false;
        this.splitScreenManager.setRatio(ratio);
        this.updateLayout();
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('split:changed', this.splitScreenManager.getState());
        }
        return true;
    }

    setSplitOrientation(orientation) {
        if (!this.splitScreenManager.isEnabled()) return false;
        this.splitScreenManager.setOrientation(orientation);
        this.updateLayout();
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('split:changed', this.splitScreenManager.getState());
        }
        return true;
    }

    swapSplitPanels() {
        if (!this.splitScreenManager.isEnabled()) return false;
        this.splitScreenManager.swapPanels();
        this.activeTabId = this.splitScreenManager.primaryTabId;
        this.updateLayout();
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('split:changed', this.splitScreenManager.getState());
        }
        return true;
    }

    getSplitState() {
        return this.splitScreenManager.getState();
    }

    // -------------------------------------------------------------
    // 4. BOUNDS & LAYOUT
    // -------------------------------------------------------------

    attachWindowEvents(win) {
        if (!win || win.isDestroyed() || this._windowEventsAttached) return;
        this._windowEventsAttached = true;
        const syncLayout = () => {
            this.updateLayout();
            setTimeout(() => this.updateLayout(), 40);
        };
        win.on('resize', syncLayout);
        win.on('maximize', syncLayout);
        win.on('unmaximize', syncLayout);
        win.on('enter-full-screen', syncLayout);
        win.on('leave-full-screen', () => {
            if (this.isHtmlFullScreen) {
                this.isHtmlFullScreen = false;
                if (!win.isDestroyed()) {
                    win.webContents.send('html-fullscreen-changed', false);
                }
            }
            syncLayout();
        });
    }

    getEffectiveBounds() {
        if (this.isHtmlFullScreen) {
            const win = this.getMainWindow();
            if (win && !win.isDestroyed()) {
                const [winW, winH] = win.getContentSize();
                return { x: 0, y: 0, width: Math.max(200, winW), height: Math.max(200, winH) };
            }
        }
        const baseW = Math.max(0, Math.round(this.bounds.width || 0));
        const rightW = Math.max(0, Math.min(Math.round(this.rightPanelWidth || 0), Math.max(0, baseW - 120)));
        return {
            x: this.bounds.x,
            y: this.bounds.y,
            width: Math.max(120, baseW - rightW),
            height: this.bounds.height
        };
    }

    setRightPanelWidth(width) {
        this.rightPanelWidth = Math.max(0, Math.round(Number(width) || 0));
        this.updateLayout();
        return this.rightPanelWidth;
    }

    setBounds(newBounds) {
        if (!newBounds) return;
        const win = this.getMainWindow();
        const [winW, winH] = (win && !win.isDestroyed()) ? win.getContentSize() : [1280, 800];
        this.bounds = {
            x: Math.round(newBounds.x || 0),
            y: Math.round(newBounds.y || 0),
            width: Math.max(100, Math.round(newBounds.width || winW || 1280)),
            height: Math.max(100, Math.round(newBounds.height || (winH - 118) || 682))
        };
        this.updateLayout();
    }

    updateLayout() {
        if (this.overlayOpen) {
            this.hideActiveView();
            return;
        }
        const effectiveBounds = this.getEffectiveBounds();
        if (this.splitScreenManager.isEnabled()) {
            const splitBounds = this.splitScreenManager.calculateBounds(effectiveBounds);
            if (splitBounds) {
                const pView = this.views.get(this.splitScreenManager.primaryTabId);
                const sView = this.views.get(this.splitScreenManager.secondaryTabId);
                if (pView) pView.setBounds(splitBounds.primary);
                if (sView) sView.setBounds(splitBounds.secondary);
            }
        } else {
            const activeView = this.views.get(this.activeTabId);
            if (activeView) {
                activeView.setBounds(effectiveBounds);
            }
        }
    }

    // -------------------------------------------------------------
    // 5. PAGE ACTIONS: ZOOM, FIND, DEVTOOLS, PRINT, AUDIO
    // -------------------------------------------------------------

    destroyAllViews() {
        const win = this.getMainWindow();
        for (const [, view] of this.views.entries()) {
            try {
                if (win && !win.isDestroyed()) win.contentView.removeChildView(view);
            } catch (_) {}
            try {
                if (view.webContents && !view.webContents.isDestroyed()) view.webContents.close();
            } catch (_) {}
        }
        this.views.clear();
        this.tabHistories.clear();
        this.activeTabId = null;
    }

    getTabIdByWebContentsId(wcId) {
        if (!wcId) return null;
        for (const [tabId, view] of this.views.entries()) {
            if (view && view.webContents && !view.webContents.isDestroyed() && view.webContents.id === wcId) {
                return tabId;
            }
        }
        return null;
    }

    getFocusedSplitWebContents() {
        if (this.splitScreenManager && this.splitScreenManager.isEnabled()) {
            const targetId = this.activeSplitSide === 'right'
                ? this.splitScreenManager.secondaryTabId
                : this.splitScreenManager.primaryTabId;
            const v = targetId ? this.views.get(targetId) : null;
            if (v && v.webContents && !v.webContents.isDestroyed()) {
                return v.webContents;
            }
        }
        return this.getActiveWebContents();
    }

    setSplitFocusByTabId(tabId) {
        if (!this.splitScreenManager || !this.splitScreenManager.isEnabled() || !tabId) return false;
        const isRight = tabId === this.splitScreenManager.secondaryTabId;
        const isLeft = tabId === this.splitScreenManager.primaryTabId;
        if (!isRight && !isLeft) return false;
        this.activeSplitSide = isRight ? 'right' : 'left';
        this.activeTabId = tabId;
        const view = this.views.get(tabId);
        if (view && view.webContents && !view.webContents.isDestroyed()) {
            this.notifyNavigationStatus(view.webContents);
        }
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('split:focus-changed', {
                side: this.activeSplitSide,
                tabId,
                ratio: this.splitScreenManager.ratio,
                orientation: this.splitScreenManager.orientation
            });
        }
        return true;
    }

    getActiveWebContents() {
        const activeView = this.views.get(this.activeTabId);
        return activeView ? activeView.webContents : null;
    }

    // Zoom Factor (Step 0.1, Min 0.5, Max 2.0)
    getZoomFactor(tabId) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed()) {
            return view.webContents.getZoomFactor();
        }
        return 1.0;
    }

    setZoomFactor(factor, tabId) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed()) {
            const clamped = Math.min(2.0, Math.max(0.5, Math.round(factor * 10) / 10));
            view.webContents.setZoomFactor(clamped);
            return Math.round(clamped * 100);
        }
        return 100;
    }

    zoomIn(tabId) {
        const current = this.getZoomFactor(tabId);
        const next = Math.min(2.0, Math.round((current + 0.1) * 10) / 10);
        return this.setZoomFactor(next, tabId);
    }

    zoomOut(tabId) {
        const current = this.getZoomFactor(tabId);
        const next = Math.max(0.5, Math.round((current - 0.1) * 10) / 10);
        return this.setZoomFactor(next, tabId);
    }

    zoomReset(tabId) {
        return this.setZoomFactor(1.0, tabId);
    }

    // Legacy Zoom Level support
    setZoomLevel(tabId, level) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed()) {
            view.webContents.setZoomLevel(level);
            return view.webContents.getZoomLevel();
        }
        return 0;
    }

    getZoomLevel(tabId) {
        const view = this.views.get(tabId || this.activeTabId);
        return (view && !view.webContents.isDestroyed()) ? view.webContents.getZoomLevel() : 0;
    }

    resetZoom(tabId) {
        return this.zoomReset(tabId);
    }

    // Find in Page
    findInPage(tabId, text, options = {}) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed() && text) {
            return view.webContents.findInPage(text, options);
        }
        return -1;
    }

    stopFindInPage(tabId, action = 'clearSelection') {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed()) {
            view.webContents.stopFindInPage(action);
            return true;
        }
        return false;
    }

    // DevTools
    openDevTools(tabId) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed()) {
            view.webContents.openDevTools({ mode: 'detach' });
            return true;
        }
        return false;
    }

    // Print
    printPage(tabId) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed()) {
            view.webContents.print();
            return true;
        }
        return false;
    }

    // Save Page
    async savePage(tabId, fullPath) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed() && fullPath) {
            return await view.webContents.savePage(fullPath, 'HTMLComplete');
        }
        return false;
    }

    // Tab Audio Muting
    setAudioMuted(tabId, isMuted) {
        const view = this.views.get(tabId || this.activeTabId);
        if (view && !view.webContents.isDestroyed()) {
            view.webContents.setAudioMuted(Boolean(isMuted));
            this.tabManager.setTabMuted(tabId || this.activeTabId, Boolean(isMuted));
            this.notifyTabUpdated(tabId || this.activeTabId);
            return true;
        }
        return false;
    }

    // Reader View Extractor
    async extractReaderContent(tabId) {
        const view = this.views.get(tabId || this.activeTabId);
        if (!view || view.webContents.isDestroyed()) return null;

        try {
            const result = await view.webContents.executeJavaScript(`
                (() => {
                    const title = document.title || 'Untitled Article';
                    const article = document.querySelector('article') || document.querySelector('main') || document.body;
                    
                    // Clone to avoid modifying active page
                    const clone = article.cloneNode(true);
                    
                    // Remove scripts, styles, forms, iframes, nav, header, footer
                    clone.querySelectorAll('script, style, form, iframe, nav, header, footer, noscript, svg').forEach(el => el.remove());
                    
                    // Get paragraphs
                    const paragraphs = Array.from(clone.querySelectorAll('p, h1, h2, h3, h4, h5, h6, blockquote, ul, ol'))
                        .map(p => p.outerHTML)
                        .filter(html => html.length > 20);
                    
                    return {
                        title,
                        url: window.location.href,
                        byline: document.querySelector('meta[name="author"]')?.content || '',
                        contentHtml: paragraphs.join('\\n'),
                        textLength: clone.textContent.trim().length
                    };
                })()
            `);
            return result;
        } catch (err) {
            console.error('Reader view extraction error:', err.message);
            return null;
        }
    }

    // Picture-in-Picture Trigger
    async togglePictureInPicture(tabId) {
        const view = this.views.get(tabId || this.activeTabId);
        if (!view || view.webContents.isDestroyed()) return false;

        try {
            const success = await view.webContents.executeJavaScript(`
                (() => {
                    const video = document.querySelector('video');
                    if (!video) return { success: false, reason: 'No video element found on page' };
                    
                    if (document.pictureInPictureElement) {
                        document.exitPictureInPicture();
                        return { success: true, active: false };
                    } else if (document.pictureInPictureEnabled) {
                        video.requestPictureInPicture();
                        return { success: true, active: true };
                    } else {
                        return { success: false, reason: 'Picture-in-picture is disabled' };
                    }
                })()
            `);
            return success;
        } catch (err) {
            return { success: false, reason: err.message };
        }
    }

    // -------------------------------------------------------------
    // 6. RENDERER NOTIFICATION DISPATCH
    // -------------------------------------------------------------

    notifyTabUpdated(tabId) {
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            const tab = this.tabManager.getAllTabs().find(t => t.id === tabId);
            if (tab) {
                mainWindow.webContents.send('tab:updated', this.tabManager.serializeTab(tab));
            }
        }
    }

    normalizeHistoryUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        const trimmed = rawUrl.trim();
        if (!trimmed || trimmed === 'about:blank' || trimmed.startsWith('data:')) return '';
        if (/offline-cache[\\/][a-f0-9]+\.html$/i.test(trimmed)) return '';
        if (trimmed.startsWith('nora://newtab')) return 'nora://newtab';
        if (/^https?:\/\//i.test(trimmed)) {
            return trimmed.split('#')[0];
        }
        return trimmed;
    }

    recordTabNavigation(tabId, rawUrl) {
        if (!tabId) return;
        let entry = this.tabHistories.get(tabId);
        if (!entry) {
            entry = { stack: [], index: -1, isStepping: false };
            this.tabHistories.set(tabId, entry);
        }
        if (entry.isStepping) {
            entry.isStepping = false;
            return;
        }
        const norm = this.normalizeHistoryUrl(rawUrl);
        if (!norm) return;
        if (entry.index >= 0 && entry.stack[entry.index] === norm) return;
        entry.stack = entry.stack.slice(0, entry.index + 1);
        entry.stack.push(norm);
        if (entry.stack.length > 100) {
            entry.stack.shift();
        }
        entry.index = entry.stack.length - 1;
    }

    getTabNavFlags(tabId, wc) {
        const entry = tabId ? this.tabHistories.get(tabId) : null;
        const nativeBack = wc && !wc.isDestroyed()
            ? (wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack())
            : false;
        const nativeFwd = wc && !wc.isDestroyed()
            ? (wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward())
            : false;
        return {
            canGoBack: Boolean((entry && entry.index > 0) || nativeBack),
            canGoForward: Boolean((entry && entry.index < entry.stack.length - 1) || nativeFwd)
        };
    }

    goBackActiveTab() {
        if (this._isNavigatingStep) return false;
        const tabId = this.activeTabId;
        const wc = this.getActiveWebContents();
        if (!wc || !tabId) return false;
        const entry = this.tabHistories.get(tabId);
        this._isNavigatingStep = true;
        setTimeout(() => { this._isNavigatingStep = false; }, 180);

        if (entry && entry.index > 0) {
            const curUrl = entry.stack[entry.index];
            const targetUrl = entry.stack[entry.index - 1];
            entry.index -= 1;
            entry.isStepping = true;
            const bothHttp = /^https?:\/\//i.test(curUrl) && /^https?:\/\//i.test(targetUrl);
            const nativeBack = wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack();
            if (bothHttp && nativeBack) {
                if (wc.navigationHistory) wc.navigationHistory.goBack();
                else wc.goBack();
            } else {
                wc.loadURL(targetUrl).catch(() => {});
            }
            this.notifyNavigationStatus(wc);
            return true;
        }
        const nativeBack = wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack();
        if (nativeBack) {
            if (wc.navigationHistory) wc.navigationHistory.goBack();
            else wc.goBack();
            this.notifyNavigationStatus(wc);
            return true;
        }
        return false;
    }

    goForwardActiveTab() {
        if (this._isNavigatingStep) return false;
        const tabId = this.activeTabId;
        const wc = this.getActiveWebContents();
        if (!wc || !tabId) return false;
        const entry = this.tabHistories.get(tabId);
        this._isNavigatingStep = true;
        setTimeout(() => { this._isNavigatingStep = false; }, 180);

        if (entry && entry.index < entry.stack.length - 1) {
            const curUrl = entry.stack[entry.index];
            const targetUrl = entry.stack[entry.index + 1];
            entry.index += 1;
            entry.isStepping = true;
            const bothHttp = /^https?:\/\//i.test(curUrl) && /^https?:\/\//i.test(targetUrl);
            const nativeFwd = wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward();
            if (bothHttp && nativeFwd) {
                if (wc.navigationHistory) wc.navigationHistory.goForward();
                else wc.goForward();
            } else {
                wc.loadURL(targetUrl).catch(() => {});
            }
            this.notifyNavigationStatus(wc);
            return true;
        }
        const nativeFwd = wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward();
        if (nativeFwd) {
            if (wc.navigationHistory) wc.navigationHistory.goForward();
            else wc.goForward();
            this.notifyNavigationStatus(wc);
            return true;
        }
        return false;
    }

    notifyNavigationStatus(wc) {
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed() && wc && !wc.isDestroyed()) {
            const { canGoBack, canGoForward } = this.getTabNavFlags(this.activeTabId, wc);

            mainWindow.webContents.send('navigation:status-changed', {
                url: wc.getURL(),
                title: wc.getTitle(),
                canGoBack,
                canGoForward,
                isLoading: wc.isLoading()
            });
        }
    }

    // -------------------------------------------------------------
    // 7. IN-PLACE CURRENT-TAB PAGE TRANSLATION
    // -------------------------------------------------------------

    destroyAllViews() {
        const win = this.getMainWindow();
        for (const [, view] of this.views.entries()) {
            try {
                if (win && !win.isDestroyed()) win.contentView.removeChildView(view);
            } catch (_) {}
            try {
                if (view.webContents && !view.webContents.isDestroyed()) view.webContents.close();
            } catch (_) {}
        }
        this.views.clear();
        this.tabHistories.clear();
        this.activeTabId = null;
    }

    getTabIdByWebContentsId(wcId) {
        if (!wcId) return null;
        for (const [tabId, view] of this.views.entries()) {
            if (view && view.webContents && !view.webContents.isDestroyed() && view.webContents.id === wcId) {
                return tabId;
            }
        }
        return null;
    }

    getFocusedSplitWebContents() {
        if (this.splitScreenManager && this.splitScreenManager.isEnabled()) {
            const targetId = this.activeSplitSide === 'right'
                ? this.splitScreenManager.secondaryTabId
                : this.splitScreenManager.primaryTabId;
            const v = targetId ? this.views.get(targetId) : null;
            if (v && v.webContents && !v.webContents.isDestroyed()) {
                return v.webContents;
            }
        }
        return this.getActiveWebContents();
    }

    setSplitFocusByTabId(tabId) {
        if (!this.splitScreenManager || !this.splitScreenManager.isEnabled() || !tabId) return false;
        const isRight = tabId === this.splitScreenManager.secondaryTabId;
        const isLeft = tabId === this.splitScreenManager.primaryTabId;
        if (!isRight && !isLeft) return false;
        this.activeSplitSide = isRight ? 'right' : 'left';
        this.activeTabId = tabId;
        const view = this.views.get(tabId);
        if (view && view.webContents && !view.webContents.isDestroyed()) {
            this.notifyNavigationStatus(view.webContents);
        }
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('split:focus-changed', {
                side: this.activeSplitSide,
                tabId,
                ratio: this.splitScreenManager.ratio,
                orientation: this.splitScreenManager.orientation
            });
        }
        return true;
    }

    getActiveWebContents() {
        if (!this.activeTabId) return null;
        const view = this.getView(this.activeTabId);
        if (!view || !view.webContents || view.webContents.isDestroyed()) return null;
        return view.webContents;
    }

    async captureActiveScreenContext(options = true) {
        const includeScreenshot = typeof options === 'object' && options !== null
            ? options.includeScreenshot !== false
            : Boolean(options);
        const targetTabId = (typeof options === 'object' && options !== null && options.tabId != null)
            ? options.tabId
            : this.activeTabId;
        const targetView = targetTabId != null ? this.getView(targetTabId) : null;
        const wc = (targetView && targetView.webContents && !targetView.webContents.isDestroyed())
            ? targetView.webContents
            : this.getActiveWebContents();
        const diagRecord = targetTabId != null ? (this.tabDiagnostics.get(targetTabId) || null) : null;
        const mainWindow = this.getMainWindow ? this.getMainWindow() : null;

        const captureWindowFallback = async () => {
            if (!includeScreenshot) return '';
            try {
                if (mainWindow && !mainWindow.isDestroyed()) {
                    const winImg = await mainWindow.webContents.capturePage();
                    if (winImg && !winImg.isEmpty()) {
                        const sz = winImg.getSize();
                        const resized = (sz && sz.width > 960) ? winImg.resize({ width: 960 }) : winImg;
                        const buf = resized.toJPEG(76);
                        if (buf && buf.length > 0) return `data:image/jpeg;base64,${buf.toString('base64')}`;
                    }
                }
            } catch (_) {}
            try {
                const { desktopCapturer } = require('electron');
                if (desktopCapturer && typeof desktopCapturer.getSources === 'function') {
                    const sources = await desktopCapturer.getSources({
                        types: ['window', 'screen'],
                        thumbnailSize: { width: 960, height: 600 }
                    });
                    const target = sources.find(s => /NORA/i.test(s.name || '')) || sources[0];
                    if (target && target.thumbnail && !target.thumbnail.isEmpty()) {
                        const buf = target.thumbnail.toJPEG(76);
                        if (buf && buf.length > 0) return `data:image/jpeg;base64,${buf.toString('base64')}`;
                    }
                }
            } catch (_) {}
            return '';
        };

        if (!wc) {
            const fallbackShot = await captureWindowFallback();
            return {
                ok: Boolean(fallbackShot),
                tabId: targetTabId,
                url: 'nora://newtab',
                title: 'NORA Browser',
                text: 'User is currently viewing the NORA Browser workspace.',
                selection: '',
                metadata: '',
                headings: [],
                quizOptions: [],
                forms: [],
                buttons: [],
                diagnostics: {
                    tabId: targetTabId,
                    loadError: diagRecord ? diagRecord.loadError : null,
                    httpError: diagRecord ? diagRecord.httpError : null,
                    crashed: Boolean(diagRecord && diagRecord.crashed),
                    consoleErrors: diagRecord && Array.isArray(diagRecord.consoleErrors) ? diagRecord.consoleErrors : [],
                    pageAlerts: [],
                    brokenImages: 0,
                    mediaError: '',
                    hasIssues: Boolean(diagRecord && (diagRecord.loadError || diagRecord.httpError || diagRecord.crashed))
                },
                problemSummary: '',
                screenshotDataUrl: fallbackShot
            };
        }
        const url = wc.getURL() || 'nora://newtab';
        const title = wc.getTitle() || 'NORA Tab';
        if (url.startsWith('nora://') || url.startsWith('about:')) {
            const internalExtracted = await wc.executeJavaScript(`(() => {
                const selection = window.getSelection ? String(window.getSelection().toString() || '').trim().slice(0, 1500) : '';
                const headings = Array.from(document.querySelectorAll('h1, h2, h3')).slice(0, 10)
                    .map(el => String(el.innerText || '').replace(/\\s+/g, ' ').trim()).filter(Boolean);
                const text = document.body ? String(document.body.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 3000) : '';
                return { selection, headings, text };
            })()`, true).catch(() => ({ selection: '', headings: [], text: '' }));
            const fallbackShot = await captureWindowFallback();
            const consoleErrors = diagRecord && Array.isArray(diagRecord.consoleErrors) ? diagRecord.consoleErrors : [];
            const loadError = diagRecord && diagRecord.loadError ? diagRecord.loadError : null;
            const errConsole = consoleErrors.filter(c => c.level === 'error' && !/ERR_BLOCKED_BY_CLIENT|ERR_BLOCKED_BY_RESPONSE|Electron\s+Security\s+Warning|Insecure\s+Content-Security-Policy/i.test(c.message || ''));
            const intProblems = [];
            if (loadError) intProblems.push(`Page load failed: ${loadError.errorDescription} (Code ${loadError.errorCode})`);
            if (errConsole.length > 0) intProblems.push(`${errConsole.length} console error(s): ${errConsole[0].message}`);
            return {
                ok: true,
                tabId: targetTabId,
                url,
                title,
                text: internalExtracted.text || `Active NORA page: ${title} (${url})`,
                selection: internalExtracted.selection || '',
                metadata: '',
                headings: internalExtracted.headings || [],
                quizOptions: [],
                forms: [],
                buttons: [],
                diagnostics: {
                    tabId: targetTabId,
                    loadError,
                    httpError: null,
                    crashed: Boolean(diagRecord && diagRecord.crashed),
                    consoleErrors,
                    pageAlerts: [],
                    brokenImages: 0,
                    mediaError: '',
                    hasIssues: intProblems.length > 0
                },
                problemSummary: intProblems.join(' | '),
                screenshotDataUrl: fallbackShot
            };
        }
        const extracted = await wc.executeJavaScript(`(() => {
            const selection = window.getSelection ? String(window.getSelection().toString() || '').trim().slice(0, 2000) : '';
            const metaParts = [];
            document.querySelectorAll('time, meta[property*="published"], meta[property*="modified"], meta[name*="date"], meta[name="description"], meta[itemprop*="date"]').forEach(el => {
                const v = el.getAttribute('datetime') || el.getAttribute('content') || el.textContent || '';
                const clean = String(v).replace(/\\s+/g, ' ').trim();
                if (clean && metaParts.length < 10 && !metaParts.includes(clean)) metaParts.push(clean.slice(0, 180));
            });
            const ytDate = document.querySelector('#info-strings yt-formatted-string, #description-inline-expander, ytd-watch-info-text, ytd-video-owner-renderer #channel-name');
            if (ytDate && ytDate.innerText) {
                metaParts.push(String(ytDate.innerText).replace(/\\s+/g, ' ').trim().slice(0, 300));
            }
            const headings = [];
            document.querySelectorAll('h1, h2, h3').forEach(el => {
                if (headings.length >= 12) return;
                const t = String(el.innerText || '').replace(/\\s+/g, ' ').trim();
                if (t && t.length > 1) headings.push(t.slice(0, 140));
            });
            const quizOptions = [];
            document.querySelectorAll('input[type="radio"], input[type="checkbox"], [role="radio"], [role="option"], [class*="question"], [class*="quiz"]').forEach(el => {
                if (quizOptions.length >= 18) return;
                const parent = el.closest('label, li, div, fieldset') || el;
                const t = String(parent.innerText || el.getAttribute('aria-label') || el.value || '').replace(/\\s+/g, ' ').trim();
                if (t && t.length > 1 && !quizOptions.includes(t.slice(0, 180))) {
                    quizOptions.push(t.slice(0, 180));
                }
            });
            const forms = [];
            document.querySelectorAll('input:not([type="password"]):not([type="hidden"]), textarea, select').forEach(el => {
                if (forms.length >= 10) return;
                const lbl = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || el.id || el.type || 'field';
                const val = (el.tagName === 'SELECT' && el.selectedOptions && el.selectedOptions[0])
                    ? el.selectedOptions[0].text
                    : String(el.value || '').trim();
                forms.push((lbl + (val ? ': ' + val.slice(0, 80) : '')).slice(0, 120));
            });
            const buttons = [];
            document.querySelectorAll('button, [role="button"], input[type="submit"]').forEach(el => {
                if (buttons.length >= 12) return;
                const t = String(el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim();
                if (t && t.length > 1 && !buttons.includes(t.slice(0, 60))) buttons.push(t.slice(0, 60));
            });
            const pageAlerts = [];
            document.querySelectorAll('[role="alert"], .alert-danger, .error-message, .form-error, [aria-invalid="true"]').forEach(el => {
                if (pageAlerts.length >= 6) return;
                const t = String(el.innerText || el.getAttribute('aria-errormessage') || '').replace(/\\s+/g, ' ').trim();
                if (t && t.length > 2 && !pageAlerts.includes(t.slice(0, 140))) pageAlerts.push(t.slice(0, 140));
            });
            let brokenImages = 0;
            document.querySelectorAll('img').forEach(img => {
                if (img.complete && img.getAttribute('src') && img.naturalWidth === 0) brokenImages++;
            });
            let mediaError = '';
            const vid = document.querySelector('video, audio');
            if (vid && vid.error) {
                mediaError = 'Media playback error code ' + vid.error.code;
            }
            const pickText = (el, maxLen = 220) => {
                if (!el) return '';
                return String(el.innerText || el.getAttribute?.('aria-label') || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, maxLen);
            };
            let activeMedia = null;
            try {
                const vw = window.innerWidth || 1280;
                const vh = window.innerHeight || 800;
                const vids = Array.from(document.querySelectorAll('video'));
                let bestVid = null;
                let bestScore = -1;
                for (const v of vids) {
                    const r = v.getBoundingClientRect();
                    if (!r || r.width < 60 || r.height < 60) continue;
                    const visW = Math.max(0, Math.min(vw, r.right) - Math.max(0, r.left));
                    const visH = Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top));
                    const visArea = visW * visH;
                    if (visArea <= 0) continue;
                    const playingBonus = (!v.paused && !v.ended && v.readyState >= 2) ? 10 : 1;
                    const score = visArea * playingBonus;
                    if (score > bestScore) {
                        bestScore = score;
                        bestVid = v;
                    }
                }
                if (bestVid) {
                    const container = bestVid.closest('ytd-reel-video-renderer, ytd-watch-flexy, article, main, [role="main"], [role="presentation"], section') || bestVid.parentElement?.parentElement || document.body;
                    const creatorEl = container ? container.querySelector('#channel-name a, ytd-channel-name a, header a[href], [data-testid="User-Name"], a[role="link"] span') : null;
                    const captionCandidates = [];
                    const addCap = (s) => {
                        const c = String(s || '').replace(/\\s+/g, ' ').trim();
                        if (c && c.length > 2 && !captionCandidates.includes(c)) captionCandidates.push(c.slice(0, 260));
                    };
                    addCap(bestVid.getAttribute('aria-label'));
                    if (container) {
                        container.querySelectorAll('h1, h2.title, #title h1, ytd-reel-player-header-renderer h2, #description-inline-expander, [data-testid="tweetText"], span[dir="auto"]').forEach((el, idx) => {
                            if (idx < 6 && captionCandidates.length < 4) addCap(pickText(el, 240));
                        });
                    }
                    const audioEl = container ? container.querySelector('a[href*="/audio/"], ytd-reel-player-header-renderer a[href*="sound"], [aria-label*="Audio"], [aria-label*="music"]') : null;
                    activeMedia = {
                        kind: 'video',
                        playing: Boolean(!bestVid.paused && !bestVid.ended),
                        muted: Boolean(bestVid.muted),
                        currentTimeSec: Number.isFinite(bestVid.currentTime) ? Math.round(bestVid.currentTime) : null,
                        durationSec: (Number.isFinite(bestVid.duration) && bestVid.duration > 0) ? Math.round(bestVid.duration) : null,
                        resolution: (bestVid.videoWidth && bestVid.videoHeight) ? (bestVid.videoWidth + 'x' + bestVid.videoHeight) : '',
                        creator: pickText(creatorEl, 120),
                        caption: captionCandidates.join(' | ').slice(0, 520),
                        audioTrack: pickText(audioEl, 120)
                    };
                }
            } catch (_) {}
            const imageDescriptions = [];
            try {
                const vw = window.innerWidth || 1280;
                const vh = window.innerHeight || 800;
                document.querySelectorAll('img[alt]').forEach(img => {
                    if (imageDescriptions.length >= 6) return;
                    const r = img.getBoundingClientRect();
                    if (!r || r.width < 60 || r.height < 60 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return;
                    const alt = String(img.getAttribute('alt') || '').replace(/\\s+/g, ' ').trim();
                    if (alt && alt.length > 5 && !/^(icon|logo|avatar|profile picture)$/i.test(alt) && !imageDescriptions.includes(alt.slice(0, 200))) {
                        imageDescriptions.push(alt.slice(0, 200));
                    }
                });
            } catch (_) {}
            if (!document.body) return { text: '', selection, metadata: metaParts.join(' | ').slice(0, 600), headings, quizOptions, forms, buttons, pageAlerts, brokenImages, mediaError, activeMedia, imageDescriptions };
            const clone = document.body.cloneNode(true);
            clone.querySelectorAll('script,style,noscript,template,svg,input[type="password"],input[type="hidden"],[hidden],[aria-hidden="true"]').forEach(el => el.remove());
            const text = String(clone.innerText || '').replace(/[ \t]{2,}/g, ' ').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 6000);
            return { text, selection, metadata: metaParts.join(' | ').slice(0, 600), headings, quizOptions, forms, buttons, pageAlerts, brokenImages, mediaError, activeMedia, imageDescriptions };
        })()`, true).catch(() => ({ text: '', selection: '', metadata: '', headings: [], quizOptions: [], forms: [], buttons: [], pageAlerts: [], brokenImages: 0, mediaError: '', activeMedia: null, imageDescriptions: [] }));

        const consoleErrors = diagRecord && Array.isArray(diagRecord.consoleErrors) ? diagRecord.consoleErrors : [];
        const loadError = diagRecord && diagRecord.loadError ? diagRecord.loadError : null;
        const httpError = diagRecord && diagRecord.httpError ? diagRecord.httpError : null;
        const crashed = Boolean(diagRecord && diagRecord.crashed);
        const pageAlerts = extracted && Array.isArray(extracted.pageAlerts) ? extracted.pageAlerts : [];
        const brokenImages = extracted && typeof extracted.brokenImages === 'number' ? extracted.brokenImages : 0;
        const mediaError = extracted && extracted.mediaError ? extracted.mediaError : '';
        const problemParts = [];
        if (loadError) problemParts.push(`Page load failed${loadError.url ? ` (${loadError.url})` : ''}: ${loadError.errorDescription} (Code ${loadError.errorCode})`);
        if (httpError) problemParts.push(`HTTP ${httpError.statusCode}${httpError.statusText ? ` ${httpError.statusText}` : ''} error`);
        if (crashed) problemParts.push('Tab renderer crashed and recovered');
        if (url.startsWith('data:') && !loadError && /can.*be reached|Failed/i.test(extracted?.text || '')) problemParts.push('Error page displayed');
        const errConsole = consoleErrors.filter(c => c.level === 'error' && !/ERR_BLOCKED_BY_CLIENT|ERR_BLOCKED_BY_RESPONSE/i.test(c.message || ''));
        if (errConsole.length > 0) problemParts.push(`${errConsole.length} console error(s): ${errConsole[0].message}`);
        if (pageAlerts.length > 0) problemParts.push(`Page/Form alert: ${pageAlerts[0]}`);
        if (mediaError) problemParts.push(mediaError);
        if (brokenImages >= 3) problemParts.push(`${brokenImages} broken image(s) failed to load`);
        const diagnostics = {
            tabId: targetTabId,
            loadError,
            httpError,
            crashed,
            consoleErrors,
            pageAlerts,
            brokenImages,
            mediaError,
            hasIssues: problemParts.length > 0
        };
        const problemSummary = problemParts.join(' | ');

        let screenshotDataUrl = '';
        if (includeScreenshot) {
            try {
                const img = await wc.capturePage();
                if (img && !img.isEmpty()) {
                    const size = img.getSize();
                    const resized = (size && size.width > 960) ? img.resize({ width: 960 }) : img;
                    const jpegBuf = resized.toJPEG(76);
                    if (jpegBuf && jpegBuf.length > 0) {
                        screenshotDataUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
                    }
                }
            } catch (_) {}
            if (!screenshotDataUrl) {
                screenshotDataUrl = await captureWindowFallback();
            }
        }

        return {
            ok: true,
            tabId: targetTabId,
            url,
            title,
            text: extracted && extracted.text ? extracted.text : '',
            selection: extracted && extracted.selection ? extracted.selection : '',
            metadata: extracted && extracted.metadata ? extracted.metadata : '',
            headings: extracted && Array.isArray(extracted.headings) ? extracted.headings : [],
            quizOptions: extracted && Array.isArray(extracted.quizOptions) ? extracted.quizOptions : [],
            forms: extracted && Array.isArray(extracted.forms) ? extracted.forms : [],
            buttons: extracted && Array.isArray(extracted.buttons) ? extracted.buttons : [],
            activeMedia: extracted && extracted.activeMedia ? extracted.activeMedia : null,
            imageDescriptions: extracted && Array.isArray(extracted.imageDescriptions) ? extracted.imageDescriptions : [],
            diagnostics,
            problemSummary,
            screenshotDataUrl
        };
    }

    async getActiveTabTranslateState() {
        const wc = this.getActiveWebContents();
        if (!wc) return { ok: false, lang: 'original', detectedLang: '' };
        try {
            const state = await wc.executeJavaScript(`(() => {
                const st = window.__noraTranslateState;
                if (!st) return { ok: true, lang: 'original', detectedLang: '' };
                return { ok: true, lang: st.lang || 'original', detectedLang: st.detectedLang || '' };
            })()`, true);
            return state || { ok: true, lang: 'original', detectedLang: '' };
        } catch (_) {
            return { ok: false, lang: 'original', detectedLang: '' };
        }
    }

    async collectActiveTabTextNodes() {
        const wc = this.getActiveWebContents();
        if (!wc) return { ok: false, error: 'No active page to translate.' };
        try {
            return await wc.executeJavaScript(`(() => {
                if (!document.body) return { ok: false, error: 'Page body not ready.' };
                if (!window.__noraTranslateState || !Array.isArray(window.__noraTranslateState.items)) {
                    const skipTags = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'PRE']);
                    const items = [];
                    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                    let node;
                    while ((node = walker.nextNode())) {
                        const parent = node.parentElement;
                        if (!parent || skipTags.has(parent.tagName) || parent.isContentEditable) continue;
                        const raw = node.nodeValue || '';
                        const clean = raw.replace(/\\s+/g, ' ').trim();
                        if (clean.length < 2 || /^[\\d\\s.,:/\\-+()%$€£₹!?@#&*_=]+$/.test(clean)) continue;
                        const lead = (raw.match(/^\\s*/) || [''])[0];
                        const trail = (raw.match(/\\s*$/) || [''])[0];
                        items.push({ node, orig: raw, clean, lead, trail });
                    }
                    window.__noraTranslateState = { items, lang: 'original', detectedLang: '' };
                }
                const uniqueSet = new Set();
                for (const item of window.__noraTranslateState.items) {
                    if (uniqueSet.size >= 600) break;
                    uniqueSet.add(item.clean);
                }
                return {
                    ok: true,
                    uniqueTexts: Array.from(uniqueSet),
                    currentLang: window.__noraTranslateState.lang || 'original',
                    detectedLang: window.__noraTranslateState.detectedLang || ''
                };
            })()`, true);
        } catch (err) {
            return { ok: false, error: err && err.message ? err.message : 'Unable to read page text.' };
        }
    }

    async applyActiveTabTranslations(translationMap, targetLang, detectedLang = '') {
        const wc = this.getActiveWebContents();
        if (!wc) return { ok: false, error: 'No active page.' };
        try {
            const payload = JSON.stringify({ translationMap, targetLang, detectedLang });
            return await wc.executeJavaScript(`(() => {
                const { translationMap, targetLang, detectedLang } = ${payload};
                const st = window.__noraTranslateState;
                if (!st || !Array.isArray(st.items)) return { ok: false, count: 0 };
                let count = 0;
                for (const item of st.items) {
                    if (!item.node || !item.node.isConnected) continue;
                    const translated = translationMap[item.clean];
                    if (typeof translated === 'string' && translated.length > 0) {
                        item.node.nodeValue = item.lead + translated + item.trail;
                        count++;
                    }
                }
                st.lang = targetLang;
                if (detectedLang) st.detectedLang = detectedLang;
                return { ok: true, count, targetLang, detectedLang: st.detectedLang };
            })()`, true);
        } catch (err) {
            return { ok: false, error: err && err.message ? err.message : 'Failed to apply translation.' };
        }
    }

    async restoreActiveTabOriginal() {
        const wc = this.getActiveWebContents();
        if (!wc) return { ok: false };
        try {
            return await wc.executeJavaScript(`(() => {
                const st = window.__noraTranslateState;
                if (!st || !Array.isArray(st.items)) return { ok: true, count: 0, lang: 'original' };
                let count = 0;
                for (const item of st.items) {
                    if (item.node && item.node.isConnected) {
                        item.node.nodeValue = item.orig;
                        count++;
                    }
                }
                st.lang = 'original';
                return { ok: true, count, lang: 'original', detectedLang: st.detectedLang || '' };
            })()`, true);
        } catch (err) {
            return { ok: false, error: err && err.message ? err.message : 'Restore failed.' };
        }
    }
}

module.exports = ViewManager;
