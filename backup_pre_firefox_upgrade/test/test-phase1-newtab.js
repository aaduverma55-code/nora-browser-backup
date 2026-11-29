const { app, BrowserWindow, protocol, net, WebContentsView } = require('electron');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

console.log('--- Testing Phase 1: New Tab Page & nora:// Protocol ---');

// Register privileged scheme
protocol.registerSchemesAsPrivileged([
    {
        scheme: 'nora',
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
            corsEnabled: true
        }
    }
]);

const windowManager = require('../modules/window-manager');
const TabManager = require('../modules/tabs');
const ViewManager = require('../modules/view-manager');
const SearchManager = require('../modules/search');
const NavigationManager = require('../modules/navigation');
const BookmarkManager = require('../modules/bookmarks');
const HistoryManager = require('../modules/history');
const DownloadManager = require('../modules/downloads');
const SettingsManager = require('../modules/settings');
const SessionManager = require('../modules/session-manager');
const PermissionManager = require('../modules/permissions');
const SecurityManager = require('../modules/security');
const IPCHandlers = require('../modules/ipc-handlers');
const MenuManager = require('../modules/menu');

const { pathToFileURL } = require('url');

function setupNoraProtocol() {
    protocol.handle('nora', async (request) => {
        try {
            const parsed = new URL(request.url);
            let host = (parsed.hostname || parsed.host || '').toLowerCase();
            let pathname = decodeURIComponent(parsed.pathname || '');

            if (pathname.startsWith('/')) pathname = pathname.slice(1);

            const knownPages = ['newtab', 'history', 'bookmarks', 'downloads', 'settings', 'about'];
            let targetFile = null;

            if (knownPages.includes(host)) {
                if (!pathname || pathname === 'index.html') {
                    targetFile = path.join(__dirname, '..', 'pages', `${host}.html`);
                } else if (pathname.endsWith('.css')) {
                    const cssInCss = path.join(__dirname, '..', 'css', pathname);
                    const cssInPages = path.join(__dirname, '..', 'pages', pathname);
                    targetFile = fs.existsSync(cssInCss) ? cssInCss : cssInPages;
                } else if (pathname.endsWith('.js')) {
                    const jsInPages = path.join(__dirname, '..', 'pages', pathname);
                    const jsInModules = path.join(__dirname, '..', 'modules', pathname);
                    targetFile = fs.existsSync(jsInPages) ? jsInPages : jsInModules;
                } else {
                    targetFile = path.join(__dirname, '..', pathname);
                }
            } else if (host === 'css') {
                targetFile = path.join(__dirname, '..', 'css', pathname);
            } else if (host === 'assets') {
                targetFile = path.join(__dirname, '..', 'assets', pathname);
            }

            if (targetFile) {
                const normalized = path.normalize(targetFile);
                if (fs.existsSync(normalized)) {
                    return await net.fetch(pathToFileURL(normalized).toString());
                }
            }

            return new Response('NORA 404', { status: 404 });
        } catch (err) {
            return new Response('Error: ' + err.message, { status: 500 });
        }
    });
}

app.whenReady().then(async () => {
    try {
        console.log('1. Setting up protocol and managers...');
        setupNoraProtocol();

        const settingsManager = new SettingsManager();
        const bookmarkManager = new BookmarkManager();
        const historyManager = new HistoryManager();
        const downloadManager = new DownloadManager();
        const sessionManager = new SessionManager();
        const permissionManager = new PermissionManager();
        permissionManager.setup();
        const securityManager = new SecurityManager();
        const tabManager = new TabManager();
        const searchManager = new SearchManager(settingsManager.getAll());

        // Add some test history & bookmark entries for display verification
        historyManager.addEntry('https://github.com', 'GitHub: Let\'s build from here');
        historyManager.addEntry('https://github.com', 'GitHub: Let\'s build from here');
        historyManager.addEntry('https://wikipedia.org', 'Wikipedia: The Free Encyclopedia');
        historyManager.addEntry('https://electronjs.org', 'Electron | Build cross-platform desktop apps');

        bookmarkManager.addBookmark('https://news.ycombinator.com', 'Hacker News');
        bookmarkManager.addBookmark('https://developer.mozilla.org', 'MDN Web Docs');

        const viewManager = new ViewManager(
            () => windowManager.getMainWindow(),
            tabManager,
            historyManager
        );

        const navigationManager = new NavigationManager(viewManager, searchManager);

        const ipcHandlers = new IPCHandlers({
            windowManager,
            viewManager,
            tabs: tabManager,
            navigation: navigationManager,
            settings: settingsManager,
            session: sessionManager,
            permissions: permissionManager,
            bookmarks: bookmarkManager,
            history: historyManager,
            downloads: downloadManager
        });
        ipcHandlers.registerAll();

        console.log('2. Creating MainWindow...');
        const mainWindow = windowManager.createMainWindow();
        assert.ok(mainWindow, 'MainWindow creation failed');

        console.log('3. Creating New Tab with nora://newtab...');
        const newTab = tabManager.createTab('nora://newtab');
        assert.strictEqual(newTab.url, 'nora://newtab', 'Tab URL should be nora://newtab');

        const view = viewManager.createView(newTab);
        assert.ok(view, 'WebContentsView creation failed');
        viewManager.switchView(newTab.id);

        // Position view properly below browser chrome
        viewManager.setBounds({ x: 48, y: 114, width: 1232, height: 662 });

        console.log('4. Waiting for nora://newtab to load in WebContentsView...');
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Timeout loading nora://newtab')), 8000);
            view.webContents.once('did-finish-load', () => {
                clearTimeout(timeout);
                console.log('✔ nora://newtab loaded successfully!');
                resolve();
            });
        });

        // Verify DOM elements inside New Tab page
        console.log('5. Verifying New Tab DOM elements...');
        const domCheck = await view.webContents.executeJavaScript(`
            ({
                hasClock: Boolean(document.getElementById('time-display')),
                hasSearch: Boolean(document.getElementById('search-form')),
                hasShortcuts: document.querySelectorAll('.shortcut-card').length,
                hasNavTabs: document.querySelectorAll('.nav-tab-btn').length,
                hasPanes: document.querySelectorAll('.tab-pane').length,
                theme: document.documentElement.getAttribute('data-theme'),
                bgClass: document.body.className
            })
        `);

        console.log('DOM elements check result:', domCheck);
        assert.ok(domCheck.hasClock, 'Clock widget missing');
        assert.ok(domCheck.hasSearch, 'Search box missing');
        assert.ok(domCheck.hasShortcuts >= 6, 'Shortcuts not loaded');
        assert.strictEqual(domCheck.hasNavTabs, 4, '4 content tabs should exist');
        assert.strictEqual(domCheck.theme, 'dark', 'Default theme should be dark');
        console.log('✔ All New Tab DOM elements and default widgets verified!');

        // Test theme toggle inside New Tab
        console.log('6. Testing Theme Toggle (Dark -> Light -> Dark)...');
        const toggledTheme = await view.webContents.executeJavaScript(`
            (async () => {
                const btn = document.getElementById('btn-theme-toggle');
                btn.click();
                await new Promise(r => setTimeout(r, 100));
                return document.documentElement.getAttribute('data-theme');
            })()
        `);
        assert.strictEqual(toggledTheme, 'light', 'Theme should switch to light');
        console.log('✔ Light theme toggle verified.');

        // Revert to dark for screenshot
        await view.webContents.executeJavaScript(`
            (async () => {
                document.getElementById('btn-theme-toggle').click();
                await new Promise(r => setTimeout(r, 100));
            })()
        `);

        // Test Background switch
        console.log('7. Testing Background Customization...');
        const bgResult = await view.webContents.executeJavaScript(`
            (async () => {
                const auroraBtn = document.querySelector('.bg-swatch-btn[data-bg="aurora"]');
                if (auroraBtn) auroraBtn.click();
                await new Promise(r => setTimeout(r, 100));
                return document.body.className;
            })()
        `);
        assert.ok(bgResult.includes('bg-aurora'), 'Background should change to aurora');
        console.log('✔ Background customization verified.');

        // Revert to navy
        await view.webContents.executeJavaScript(`
            document.querySelector('.bg-swatch-btn[data-bg="navy"]').click();
        `);

        // Test adding a custom shortcut
        console.log('8. Testing Custom Shortcut Creation...');
        await view.webContents.executeJavaScript(`
            (async () => {
                const shortcuts = await window.noraNewTab.getShortcuts();
                shortcuts.push({ id: 'test-99', title: 'Antigravity', url: 'https://antigravity.google' });
                await window.noraNewTab.saveShortcuts(shortcuts);
            })()
        `);

        // Reload page cleanly and wait for DOM render
        await new Promise((resolve) => {
            view.webContents.once('did-finish-load', () => setTimeout(resolve, 800));
            view.webContents.reload();
        });

        const shortcutCount = await view.webContents.executeJavaScript(`
            document.querySelectorAll('.shortcut-card').length
        `);
        console.log('Shortcuts count rendered:', shortcutCount);
        assert.ok(shortcutCount >= 7, 'Shortcut cards should be at least 7');
        console.log('✔ Custom shortcut created and persisted. Cards count:', shortcutCount);

        // Wait a moment for layout to settle before capturing screenshot
        await new Promise(r => setTimeout(r, 800));

        // 9. VISUAL VERIFICATION: Capture real screenshot of running application
        console.log('9. Capturing real visual screenshot of the application...');
        const image = await mainWindow.capturePage();
        const screenshotPath = path.join(__dirname, '..', 'screenshots', 'feature-audit', '01-newtab.png');
        fs.writeFileSync(screenshotPath, image.toPNG());

        console.log(`✔ Screenshot captured and saved to: ${screenshotPath}`);
        console.log(`  File size: ${fs.statSync(screenshotPath).size} bytes`);

        console.log('\n======================================================');
        console.log(' PHASE 1 (NEW TAB PAGE) FULLY TESTED & VERIFIED! ');
        console.log('======================================================');

        setTimeout(() => {
            mainWindow.destroy();
            app.quit();
            process.exit(0);
        }, 500);

    } catch (err) {
        console.error('Phase 1 Test Failed:', err);
        app.quit();
        process.exit(1);
    }
});
