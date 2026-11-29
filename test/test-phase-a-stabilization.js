const { app, BrowserWindow, protocol, net, WebContentsView } = require('electron');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

// 1. Privileged scheme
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

async function compositeAndSave(mainWindow, view, viewBounds, outputPath) {
    const viewImage = await view.webContents.capturePage();
    const mainImage = await mainWindow.capturePage();
    const mainBitmap = mainImage.toBitmap();
    const viewBitmap = viewImage.toBitmap();
    const mainSize = mainImage.getSize();
    const viewSize = viewImage.getSize();

    const scale = mainSize.width / 1280;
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
    fs.writeFileSync(outputPath, composite.toPNG());
}

app.whenReady().then(async () => {
    console.log('\n=============================================');
    console.log('   NORA BROWSER - PHASE A STABILIZATION TEST ');
    console.log('=============================================\n');

    const results = [];
    function record(name, pass, note = '') {
        results.push({ name, pass, note });
        console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name} ${note ? '(' + note + ')' : ''}`);
    }

    try {
        setupNoraProtocol();

        // 1. Settings Manager unit test
        const settings = new SettingsManager();
        settings.set('theme', 'dark');
        record('SettingsManager get/set top-level', settings.get('theme') === 'dark');

        settings.set('appearance.compactMode', true);
        record('SettingsManager get/set nested key', settings.get('appearance.compactMode') === true);
        settings.set('appearance.compactMode', false);

        // 2. Bookmarks Manager unit test
        const bookmarks = new BookmarkManager();
        const testBm = bookmarks.addBookmark('https://test-example.com', 'Test Bookmark');
        record('BookmarkManager addBookmark', Boolean(testBm && testBm.id));

        const updated = bookmarks.updateBookmark(testBm.id, { title: 'Updated Title' });
        record('BookmarkManager updateBookmark', Boolean(updated));

        const searchBm = bookmarks.searchBookmarks('Updated');
        record('BookmarkManager searchBookmarks', searchBm.length > 0);

        bookmarks.deleteBookmark(testBm.id);
        record('BookmarkManager deleteBookmark', bookmarks.searchBookmarks('Updated').length === 0);

        // 3. History Manager unit test
        const history = new HistoryManager();
        const testHist = history.addEntry('https://test-history.com', 'Test History Page');
        record('HistoryManager addEntry', Boolean(testHist && testHist.id));

        const searchHist = history.searchHistory('Test History');
        record('HistoryManager searchHistory', searchHist.length > 0);

        history.deleteEntry(testHist.id);
        record('HistoryManager deleteEntry', history.searchHistory('test-history.com').length === 0);

        // Populate sample data for UI test
        history.addEntry('https://github.com', 'GitHub: Where the world builds software');
        history.addEntry('https://wikipedia.org', 'Wikipedia: The Free Encyclopedia');
        bookmarks.addBookmark('https://github.com', 'GitHub');
        bookmarks.addBookmark('https://google.com', 'Google Search');

        // 4. Downloads Manager unit test
        const downloads = new DownloadManager();
        record('DownloadManager setup and default folder', fs.existsSync(downloads.downloadPath));

        // 5. IPC Handlers Registration
        const tabs = new TabManager();
        const search = new SearchManager(settings.getAll());
        const viewManager = new ViewManager(() => windowManager.getMainWindow(), tabs, history);
        const navigation = new NavigationManager(viewManager, search);
        const session = new SessionManager();
        const permissions = new PermissionManager();
        permissions.setup();
        const security = new SecurityManager();

        const ipcHandlers = new IPCHandlers({
            windowManager,
            viewManager,
            tabs,
            navigation,
            settings,
            session,
            permissions,
            bookmarks,
            history,
            downloads
        });

        const channels = ipcHandlers.registerAll();
        record('IPCHandlers registration', channels.length >= 25, `${channels.length} channels registered`);

        // 6. Main Window Creation
        const mainWindow = windowManager.createMainWindow();
        record('MainWindow creation', Boolean(mainWindow && !mainWindow.isDestroyed()));

        const viewBounds = { x: 48, y: 114, width: 1232, height: 662 };
        viewManager.setBounds(viewBounds);

        const outDir = path.join(__dirname, '..', 'screenshots', 'feature-audit');
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

        // Helper to load internal page and verify title/DOM
        async function testPage(url, expectedTitleFragment, screenshotName) {
            const tab = tabs.createTab(url);
            const view = viewManager.createView(tab);
            viewManager.switchView(tab.id);

            await new Promise((resolve) => {
                view.webContents.once('did-finish-load', () => setTimeout(resolve, 600));
            });

            const pageTitle = view.webContents.getTitle();
            const pass = pageTitle.toLowerCase().includes(expectedTitleFragment.toLowerCase());
            record(`Page load ${url}`, pass, `Title: "${pageTitle}"`);

            if (screenshotName) {
                await compositeAndSave(mainWindow, view, viewBounds, path.join(outDir, screenshotName));
                console.log(`Saved screenshot: ${screenshotName}`);
            }

            return view;
        }

        // Test All 5 Internal Pages in Real Engine:
        // A. New Tab
        await testPage('nora://newtab', 'New Tab', '01-stabilized-newtab.png');

        // B. History Page
        const histView = await testPage('nora://history', 'History', '02-stabilized-history.png');
        const histCardsCount = await histView.webContents.executeJavaScript(`
            document.querySelectorAll('.history-card').length;
        `);
        record('History DOM cards rendered', histCardsCount >= 2, `${histCardsCount} cards`);

        // C. Bookmarks Page
        const bmView = await testPage('nora://bookmarks', 'Bookmarks', '03-stabilized-bookmarks.png');
        const bmCardsCount = await bmView.webContents.executeJavaScript(`
            document.querySelectorAll('.bookmark-card').length;
        `);
        record('Bookmarks DOM cards rendered', bmCardsCount >= 2, `${bmCardsCount} cards`);

        // D. Downloads Page
        await testPage('nora://downloads', 'Downloads', '04-stabilized-downloads.png');

        // E. Settings Page
        const setView = await testPage('nora://settings', 'Settings', '05-stabilized-settings.png');
        const sectionsCount = await setView.webContents.executeJavaScript(`
            document.querySelectorAll('.settings-section').length;
        `);
        record('Settings DOM sections rendered', sectionsCount === 5, `${sectionsCount} sections`);

        console.log('\n=============================================');
        console.log(`TOTAL CHECKS: ${results.length}`);
        const passed = results.filter(r => r.pass).length;
        console.log(`PASSED: ${passed}/${results.length}`);
        console.log('=============================================\n');

        mainWindow.destroy();
        app.quit();
        process.exit(passed === results.length ? 0 : 1);

    } catch (e) {
        console.error('Test Phase A Error:', e);
        app.quit();
        process.exit(1);
    }
});
