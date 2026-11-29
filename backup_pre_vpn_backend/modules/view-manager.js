// =============================================================================
// NORA BROWSER — VIEW MANAGER
// modules/view-manager.js — WebContentsView Lifecycle & Dual-Split Management
// =============================================================================

const { WebContentsView } = require('electron');
const path = require('path');
const SplitScreenManager = require('./split-screen');

class ViewManager {
    constructor(getMainWindow, tabManager, historyManager = null, profileManager = null, splitScreenManager = null) {
        this.getMainWindow = getMainWindow;
        this.tabManager = tabManager;
        this.historyManager = historyManager;
        this.profileManager = profileManager;
        this.splitScreenManager = splitScreenManager || new SplitScreenManager();
        this.views = new Map(); // tabId -> WebContentsView
        this.activeTabId = null;
        this.bounds = { x: 0, y: 118, width: 1280, height: 682 };
    }

    // -------------------------------------------------------------
    // 1. WEBCONTENTSVIEW LIFECYCLE
    // -------------------------------------------------------------

    createView(tab) {
        if (!tab || !tab.id) return null;

        const partition = this.profileManager
            ? this.profileManager.getPartition()
            : 'persist:profile_default';

        if (typeof global.registerNoraOnPartition === 'function') {
            global.registerNoraOnPartition(partition);
        }

        const view = new WebContentsView({
            webPreferences: {
                preload: path.join(__dirname, 'view-preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                partition: partition
            }
        });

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
                this.notifyNavigationStatus(wc);
            }
        });

        wc.on('did-stop-loading', () => {
            this.tabManager.setLoading(tabId, false);
            const title = wc.getTitle();
            const url = wc.getURL();

            if (title) this.tabManager.updateTabTitle(tabId, title);
            if (url) this.tabManager.updateTabURL(tabId, url);

            this.notifyTabUpdated(tabId);

            if (this.activeTabId === tabId) {
                this.notifyNavigationStatus(wc);
            }
        });

        wc.on('page-title-updated', (event, title) => {
            if (title) {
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
            this.tabManager.updateTabURL(tabId, url);
            const title = wc.getTitle() || url;
            this.tabManager.updateTabTitle(tabId, title);

            if (this.historyManager && url && !url.startsWith('chrome') && !url.startsWith('about:')) {
                this.historyManager.addEntry(url, title);
            }

            this.notifyTabUpdated(tabId);

            if (this.activeTabId === tabId) {
                this.notifyNavigationStatus(wc);
            }
        });

        wc.on('did-navigate-in-page', (event, url) => {
            this.tabManager.updateTabURL(tabId, url);
            this.notifyTabUpdated(tabId);

            if (this.activeTabId === tabId) {
                this.notifyNavigationStatus(wc);
            }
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

        // Handle target="_blank"
        wc.setWindowOpenHandler(({ url }) => {
            if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
                const newTab = this.tabManager.createTab(url);
                this.createView(newTab);
                this.switchView(newTab.id);

                const mainWindow = this.getMainWindow();
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('tab:created', newTab);
                }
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
            nextView.setBounds(this.bounds);
            this.activeTabId = tabId;

            this.notifyNavigationStatus(nextView.webContents);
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

    setBounds(newBounds) {
        if (!newBounds) return;
        this.bounds = {
            x: Math.round(newBounds.x || 0),
            y: Math.round(newBounds.y || 0),
            width: Math.max(0, Math.round(newBounds.width || 0)),
            height: Math.max(0, Math.round(newBounds.height || 0))
        };
        this.updateLayout();
    }

    updateLayout() {
        if (this.splitScreenManager.isEnabled()) {
            const splitBounds = this.splitScreenManager.calculateBounds(this.bounds);
            if (splitBounds) {
                const pView = this.views.get(this.splitScreenManager.primaryTabId);
                const sView = this.views.get(this.splitScreenManager.secondaryTabId);
                if (pView) pView.setBounds(splitBounds.primary);
                if (sView) sView.setBounds(splitBounds.secondary);
            }
        } else {
            const activeView = this.views.get(this.activeTabId);
            if (activeView) {
                activeView.setBounds(this.bounds);
            }
        }
    }

    // -------------------------------------------------------------
    // 5. PAGE ACTIONS: ZOOM, FIND, DEVTOOLS, PRINT, AUDIO
    // -------------------------------------------------------------

    getActiveWebContents() {
        const activeView = this.views.get(this.activeTabId);
        return activeView ? activeView.webContents : null;
    }

    // Zoom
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

    zoomIn(tabId) {
        const current = this.getZoomLevel(tabId);
        return this.setZoomLevel(tabId, current + 0.5);
    }

    zoomOut(tabId) {
        const current = this.getZoomLevel(tabId);
        return this.setZoomLevel(tabId, current - 0.5);
    }

    resetZoom(tabId) {
        return this.setZoomLevel(tabId, 0);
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

    notifyNavigationStatus(wc) {
        const mainWindow = this.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed() && wc && !wc.isDestroyed()) {
            const canGoBack = wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack();
            const canGoForward = wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward();

            mainWindow.webContents.send('navigation:status-changed', {
                url: wc.getURL(),
                title: wc.getTitle(),
                canGoBack,
                canGoForward,
                isLoading: wc.isLoading()
            });
        }
    }
}

module.exports = ViewManager;
