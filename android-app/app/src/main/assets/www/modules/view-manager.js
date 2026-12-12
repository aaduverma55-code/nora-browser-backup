// =============================================================================
// NORA BROWSER — VIEW MANAGER
// modules/view-manager.js — WebContentsView Lifecycle & Dual-Split Management
// =============================================================================

const { WebContentsView, ipcMain } = require('electron');
const path = require('path');
const SplitScreenManager = require('./split-screen');
const OfflinePageCache = require('./offline-cache');

const newTabGestureTimes = new Map();
let newTabGestureListenerRegistered = false;

function isDecoyGooglePopup(currentPageUrl, targetUrl) {
    try {
        const targetHost = new URL(targetUrl).hostname.toLowerCase();
        const isGoogleTarget = targetHost === 'google.com' || targetHost.endsWith('.google.com');
        if (!isGoogleTarget) return false;
        if (!currentPageUrl || !currentPageUrl.startsWith('http')) return true;
        const currentHost = new URL(currentPageUrl).hostname.toLowerCase();
        return !(currentHost === 'google.com' || currentHost.endsWith('.google.com'));
    } catch (_) {
        return false;
    }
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
        }
        this.views = new Map(); // tabId -> WebContentsView
        this.tabHistories = new Map(); // tabId -> { stack: string[], index: number, isStepping: boolean }
        this._isNavigatingStep = false;
        this.activeTabId = null;
        this.activeSplitSide = 'left';
        this.bounds = { x: 0, y: 118, width: 1280, height: 682 };
        this.rightPanelWidth = 0;
        this.adBlocker = null;
        this.overlayCount = 0;
        this.overlayOpen = false;
        this.isHtmlFullScreen = false;
        this._windowEventsAttached = false;
    }

    setAdBlocker(adBlocker) {
        this.adBlocker = adBlocker;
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
        this.setupViewEvents(tab.id, view);

        if (tab.url && tab.url !== 'about:blank') {
            view.webContents.loadURL(tab.url).catch(err => {
                console.error(`NORA Failed to load URL [${tab.url}]:`, err.message);
            });
        }

        return view;
    }

    getView(tabId) {
        return this.views.get(tabId) || null;
    }

    setupViewEvents(tabId, view) {
        const wc = view.webContents;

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

        wc.on('did-navigate', (event, url) => {
            this.recordTabNavigation(tabId, url);
            if (this.adBlocker) {
                this.adBlocker.resetTabCount(wc.id);
                if (this.activeTabId === tabId) {
                    const win = this.getMainWindow();
                    if (win && !win.isDestroyed()) {
                        win.webContents.send('adblocker:stats-updated', this.adBlocker.getStats(wc.id));
                    }
                }
            }

            const isDataPage = Boolean(url && url.startsWith('data:'));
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
            if (url.startsWith('http://') || url.startsWith('https://')) {
                wc.insertCSS(this.adBlocker.getCosmeticCSS(url)).catch(() => {});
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

        wc.on('dom-ready', () => {
            injectAdBlockerForPage(wc.getURL());
            if (this.activeTabId === tabId) {
                this.updateLayout();
            }
        });

        wc.on('did-finish-load', () => {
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

        wc.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
            if (!isMainFrame || errorCode === -3) return;
            if (validatedURL && validatedURL.startsWith('data:')) return;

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
            const lastUrl = wc.getURL() || 'nora://newtab';
            setTimeout(() => {
                if (!wc.isDestroyed()) {
                    wc.loadURL(lastUrl).catch(() => {});
                }
            }, 100);
        });

        wc.on('destroyed', () => {
            this.tabHistories.delete(tabId);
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

        wc.on('will-navigate', () => {
            lastMainNavAt = Date.now();
        });

        wc.on('did-start-navigation', (event, url, isInPlace, isMainFrame) => {
            if (isMainFrame && !isInPlace) {
                lastMainNavAt = Date.now();
            }
        });

        // Handle target="_blank" & window.open: open in SAME active tab unless explicit Ctrl/Cmd/middle-click,
        // and block pop-under / hijack redirect spawns completely.
        wc.setWindowOpenHandler(({ url, disposition }) => {
            if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
                return { action: 'deny' };
            }
            if (this.adBlocker && this.adBlocker.isEnabled() && this.adBlocker.shouldBlock({ url, resourceType: 'subFrame' })) {
                this.adBlocker.recordBlocked(wc.id);
                return { action: 'deny' };
            }

            const now = Date.now();
            const gestureAt = newTabGestureTimes.get(wc.id) || 0;
            const hasExplicitNewTabGesture = (now - gestureAt) < 800;
            const isRecentNavPopunder = (now - lastMainNavAt) < 1500;
            const isBurstPopup = (now - lastWindowOpenAt) < 1500;

            if (!hasExplicitNewTabGesture) {
                if (isRecentNavPopunder || isBurstPopup || isDecoyGooglePopup(wc.getURL(), url)) {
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
                nextView = this.createView(tab);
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
        return {
            x: this.bounds.x,
            y: this.bounds.y,
            width: Math.max(200, (this.bounds.width || 0) - (this.rightPanelWidth || 0)),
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

    async captureActiveScreenContext(includeScreenshot = true) {
        const wc = this.getActiveWebContents();
        if (!wc) {
            return { ok: false, url: 'nora://newtab', title: 'NORA Tab', text: '', selection: '', metadata: '', screenshotDataUrl: '' };
        }
        const url = wc.getURL() || 'nora://newtab';
        const title = wc.getTitle() || 'NORA Tab';
        if (url.startsWith('nora://') || url.startsWith('about:')) {
            return { ok: true, url, title, text: '', selection: '', metadata: '', screenshotDataUrl: '' };
        }
        const extracted = await wc.executeJavaScript(`(() => {
            const selection = window.getSelection ? String(window.getSelection().toString() || '').trim().slice(0, 2000) : '';
            const metaParts = [];
            document.querySelectorAll('time, meta[property*="published"], meta[property*="modified"], meta[name*="date"], meta[itemprop*="date"]').forEach(el => {
                const v = el.getAttribute('datetime') || el.getAttribute('content') || el.textContent || '';
                const clean = String(v).replace(/\\s+/g, ' ').trim();
                if (clean && metaParts.length < 8 && !metaParts.includes(clean)) metaParts.push(clean);
            });
            const ytDate = document.querySelector('#info-strings yt-formatted-string, #description-inline-expander, ytd-watch-info-text');
            if (ytDate && ytDate.innerText) {
                metaParts.push(String(ytDate.innerText).replace(/\\s+/g, ' ').trim().slice(0, 300));
            }
            if (!document.body) return { text: '', selection, metadata: metaParts.join(' | ').slice(0, 600) };
            const clone = document.body.cloneNode(true);
            clone.querySelectorAll('script,style,noscript,template,svg,input[type="password"],input[type="hidden"],[hidden],[aria-hidden="true"]').forEach(el => el.remove());
            const text = String(clone.innerText || '').replace(/[ \t]{2,}/g, ' ').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 5500);
            return { text, selection, metadata: metaParts.join(' | ').slice(0, 600) };
        })()`, true).catch(() => ({ text: '', selection: '', metadata: '' }));

        let screenshotDataUrl = '';
        if (includeScreenshot) {
            try {
                const img = await wc.capturePage();
                if (img && !img.isEmpty()) {
                    const size = img.getSize();
                    const resized = (size && size.width > 1024) ? img.resize({ width: 1024 }) : img;
                    const jpegBuf = resized.toJPEG(72);
                    if (jpegBuf && jpegBuf.length > 0) {
                        screenshotDataUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
                    }
                }
            } catch (_) {}
        }

        return {
            ok: true,
            url,
            title,
            text: extracted && extracted.text ? extracted.text : '',
            selection: extracted && extracted.selection ? extracted.selection : '',
            metadata: extracted && extracted.metadata ? extracted.metadata : '',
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
