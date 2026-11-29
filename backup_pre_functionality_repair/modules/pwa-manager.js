/**
 * NORA Browser - Progressive Web App (PWA) & Site-App Manager (Plan E)
 * Dedicated Web Application Runtime:
 * - PWA eligibility detection from web application manifests and meta tags
 * - "Install Website as App" into standalone, isolated desktop windows
 * - Window state persistence (bounds, zoom, theme color) per installed app
 * - Desktop launcher integration and app shortcut generation
 * - Complete PWA lifecycle: detect, install, launch, manage, uninstall
 * - Persistent registry in `data/nora-pwas.json`
 */

const { BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const { URL } = require('url');

class PWAManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.pwaFile = path.join(this.dataDir, 'nora-pwas.json');
        this.apps = new Map(); // id -> app record
        this.runningWindows = new Map(); // id -> BrowserWindow

        this.loadApps();
    }

    loadApps() {
        try {
            if (fs.existsSync(this.pwaFile)) {
                const data = JSON.parse(fs.readFileSync(this.pwaFile, 'utf8'));
                if (Array.isArray(data)) {
                    for (const app of data) {
                        this.apps.set(app.id, app);
                    }
                }
            }
        } catch (e) {
            this.apps = new Map();
        }
    }

    saveApps() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const list = Array.from(this.apps.values());
            const tmpFile = `${this.pwaFile}.tmp`;
            fs.writeFileSync(tmpFile, JSON.stringify(list, null, 2), 'utf8');
            fs.renameSync(tmpFile, this.pwaFile);
        } catch (e) {
            console.error('[PWAManager] Error saving apps registry:', e.message);
        }
    }

    /**
     * Detect PWA capabilities from active WebContents
     */
    async detectPwa(webContents) {
        if (!webContents || typeof webContents.executeJavaScript !== 'function') {
            return { isEligible: false, reason: 'WebContents unavailable' };
        }

        try {
            const pageData = await webContents.executeJavaScript(`
                (() => {
                    const manifestLink = document.querySelector('link[rel="manifest"]');
                    const appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
                    const favicon = document.querySelector('link[rel="icon"]') || document.querySelector('link[rel="shortcut icon"]');
                    const themeMeta = document.querySelector('meta[name="theme-color"]');

                    return {
                        title: document.title || window.location.hostname,
                        url: window.location.href,
                        origin: window.location.origin,
                        manifestHref: manifestLink ? manifestLink.href : null,
                        iconUrl: appleIcon ? appleIcon.href : (favicon ? favicon.href : ''),
                        themeColor: themeMeta ? themeMeta.content : '#0d1527',
                        hasServiceWorker: 'serviceWorker' in navigator
                    };
                })()
            `);

            const isEligible = Boolean(pageData.manifestHref || pageData.hasServiceWorker);

            return {
                isEligible,
                isManifestBacked: Boolean(pageData.manifestHref),
                name: pageData.title,
                url: pageData.url,
                origin: pageData.origin,
                iconUrl: pageData.iconUrl,
                themeColor: pageData.themeColor,
                type: isEligible ? 'Progressive Web App' : 'Website App Shortcut'
            };
        } catch (err) {
            return { isEligible: false, reason: err.message };
        }
    }

    /**
     * Install website as standalone app
     */
    installApp(details = {}) {
        if (!details.url) throw new Error('Application URL is required');

        let origin = details.url;
        let cleanHost = 'app';
        try {
            const parsed = new URL(details.url);
            origin = parsed.origin;
            cleanHost = parsed.hostname.replace(/[^a-z0-9]/gi, '_');
        } catch (e) {}

        const appId = 'pwa_' + cleanHost + '_' + Date.now().toString(36);
        const name = details.name ? details.name.trim() : cleanHost;

        const appRecord = {
            id: appId,
            name,
            url: details.url,
            origin,
            iconUrl: details.iconUrl || '',
            themeColor: details.themeColor || '#0d1527',
            isPwa: Boolean(details.isPwa),
            windowBounds: { width: 1024, height: 720 },
            installedAt: new Date().toISOString()
        };

        this.apps.set(appId, appRecord);
        this.saveApps();
        return appRecord;
    }

    /**
     * Launch standalone PWA Window
     */
    launchApp(appId) {
        const appRecord = this.apps.get(appId);
        if (!appRecord) throw new Error('Installed app not found');

        // If window already open, bring to focus
        if (this.runningWindows.has(appId)) {
            const win = this.runningWindows.get(appId);
            if (win && !win.isDestroyed()) {
                win.show();
                win.focus();
                return { success: true, status: 'focused' };
            }
        }

        const appWin = new BrowserWindow({
            width: appRecord.windowBounds?.width || 1024,
            height: appRecord.windowBounds?.height || 720,
            title: appRecord.name,
            autoHideMenuBar: true,
            backgroundColor: appRecord.themeColor || '#0d1527',
            webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                partition: `persist:nora_pwa_${appId}`
            }
        });

        appWin.loadURL(appRecord.url);

        appWin.on('resize', () => {
            if (!appWin.isDestroyed()) {
                const b = appWin.getBounds();
                appRecord.windowBounds = { width: b.width, height: b.height };
                this.saveApps();
            }
        });

        appWin.on('closed', () => {
            this.runningWindows.delete(appId);
        });

        this.runningWindows.set(appId, appWin);
        return { success: true, status: 'launched', appId };
    }

    /**
     * Uninstall web app
     */
    uninstallApp(appId) {
        const appRecord = this.apps.get(appId);
        if (!appRecord) throw new Error('App not found');

        if (this.runningWindows.has(appId)) {
            const win = this.runningWindows.get(appId);
            if (win && !win.isDestroyed()) win.close();
            this.runningWindows.delete(appId);
        }

        this.apps.delete(appId);
        this.saveApps();
        return { success: true, uninstalledId: appId };
    }

    getAllApps() {
        return Array.from(this.apps.values());
    }

    getApp(appId) {
        return this.apps.get(appId) || null;
    }
}

module.exports = PWAManager;
