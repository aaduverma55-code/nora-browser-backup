const { app, BrowserWindow, protocol, net, WebContentsView } = require('electron');
const path = require('path');
const fs = require('fs');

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

        // Add history and bookmarks
        historyManager.addEntry('https://github.com', 'GitHub: Where the world builds software');
        historyManager.addEntry('https://github.com', 'GitHub: Where the world builds software');
        historyManager.addEntry('https://wikipedia.org', 'Wikipedia, the free encyclopedia');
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

        const mainWindow = windowManager.createMainWindow();

        const newTab = tabManager.createTab('nora://newtab');
        const view = viewManager.createView(newTab);
        viewManager.switchView(newTab.id);

        const viewBounds = { x: 48, y: 114, width: 1232, height: 662 };
        viewManager.setBounds(viewBounds);

        await new Promise((resolve) => {
            view.webContents.once('did-finish-load', () => setTimeout(resolve, 800));
        });

        // 1. Capture WebContentsView directly
        const viewImage = await view.webContents.capturePage();
        const viewImagePath = path.join(__dirname, '..', 'screenshots', 'feature-audit', '01-newtab-view.png');
        fs.writeFileSync(viewImagePath, viewImage.toPNG());
        console.log(`Saved view image to: ${viewImagePath} (size: ${fs.statSync(viewImagePath).size} bytes)`);

        // 2. Capture Main Window
        const mainImage = await mainWindow.capturePage();
        const mainImagePath = path.join(__dirname, '..', 'screenshots', 'feature-audit', '01-newtab-shell.png');
        fs.writeFileSync(mainImagePath, mainImage.toPNG());

        // 3. Composite both into full desktop view
        // In Electron, nativeImage has crop, resize, toBitmap
        // Let's composite using native bitmap or Jimp/Canvas if available, or write a clean pixel blit
        const mainBitmap = mainImage.toBitmap();
        const viewBitmap = viewImage.toBitmap();
        const mainSize = mainImage.getSize();
        const viewSize = viewImage.getSize();

        console.log('Main size:', mainSize, 'View size:', viewSize);

        // Blit viewBitmap into mainBitmap at (x=48, y=114) scaled by pixel ratio
        const scale = mainSize.width / 1280; // DPI scale factor
        const startX = Math.round(viewBounds.x * scale);
        const startY = Math.round(viewBounds.y * scale);
        const copyW = Math.min(viewSize.width, mainSize.width - startX);
        const copyH = Math.min(viewSize.height, mainSize.height - startY);

        for (let row = 0; row < copyH; row++) {
            const srcOffset = row * viewSize.width * 4;
            const destOffset = ((startY + row) * mainSize.width + startX) * 4;
            viewBitmap.copy(mainBitmap, destOffset, srcOffset, srcOffset + copyW * 4);
        }

        const composite = require('electron').nativeImage.createFromBitmap(mainBitmap, {
            width: mainSize.width,
            height: mainSize.height
        });

        const fullPath = path.join(__dirname, '..', 'screenshots', 'feature-audit', '01-newtab.png');
        fs.writeFileSync(fullPath, composite.toPNG());
        console.log(`Saved full composite to: ${fullPath} (size: ${fs.statSync(fullPath).size} bytes)`);

        mainWindow.destroy();
        app.quit();
        process.exit(0);
    } catch (e) {
        console.error('Error:', e);
        app.quit();
        process.exit(1);
    }
});
