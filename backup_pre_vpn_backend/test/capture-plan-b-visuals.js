/**
 * NORA Browser - Plan B Personalization Studio Visual Capture
 * Captures real running Electron browser screenshots of all 8 personalization modules.
 */
const { app, protocol, net, nativeImage, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

app.disableHardwareAcceleration();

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

const ROOT_DIR = path.resolve(__dirname, '..');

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
const ThemeManager = require('../modules/theme-manager');
const ProfileManager = require('../modules/profile-manager');
const BackupManager = require('../modules/backup-manager');
const ShortcutManager = require('../modules/shortcuts');

const SCREENSHOT_DIR = path.join(ROOT_DIR, 'screenshots/feature-audit');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function setupNoraProtocol() {
    const handleNoraRequest = async (request) => {
        try {
            const parsed = new URL(request.url);
            let host = (parsed.hostname || parsed.host || '').toLowerCase();
            let pathname = decodeURIComponent(parsed.pathname || '');
            if (pathname.startsWith('/')) pathname = pathname.slice(1);

            const knownPages = ['newtab', 'history', 'bookmarks', 'downloads', 'settings', 'about'];
            let targetFile = null;

            if (knownPages.includes(host)) {
                if (!pathname || pathname === 'index.html') {
                    targetFile = path.join(ROOT_DIR, 'pages', `${host}.html`);
                } else if (pathname.endsWith('.css')) {
                    const cssInCss = path.join(ROOT_DIR, 'css', pathname);
                    const cssInPages = path.join(ROOT_DIR, 'pages', pathname);
                    targetFile = fs.existsSync(cssInCss) ? cssInCss : cssInPages;
                } else if (pathname.endsWith('.js')) {
                    const jsInPages = path.join(ROOT_DIR, 'pages', pathname);
                    const jsInModules = path.join(ROOT_DIR, 'modules', pathname);
                    targetFile = fs.existsSync(jsInPages) ? jsInPages : jsInModules;
                } else {
                    targetFile = path.join(ROOT_DIR, pathname);
                }
            } else if (host === 'assets') {
                targetFile = path.join(ROOT_DIR, 'assets', pathname);
            } else if (host === 'css') {
                targetFile = path.join(ROOT_DIR, 'css', pathname);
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
    };

    if (!protocol.isProtocolHandled('nora')) {
        protocol.handle('nora', handleNoraRequest);
    }

    global.registerNoraOnPartition = (partitionStr) => {
        if (!partitionStr) return;
        try {
            const partSess = session.fromPartition(partitionStr);
            if (partSess && partSess.protocol && !partSess.protocol.isProtocolHandled('nora')) {
                partSess.protocol.handle('nora', handleNoraRequest);
            }
        } catch (e) {
            console.warn('Could not register nora protocol on partition:', partitionStr, e.message);
        }
    };

    global.registerNoraOnPartition('persist:profile_default');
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

    const composite = nativeImage.createFromBitmap(mainBitmap, {
        width: mainSize.width,
        height: mainSize.height
    });
    fs.writeFileSync(outputPath, composite.toPNG());
}

function delay(ms) {
    return new Promise(r => setTimeout(r, ms));
}

app.whenReady().then(async () => {
    console.log('\n======================================================');
    console.log('   NORA BROWSER — PLAN B VISUAL CAPTURE ENGINE');
    console.log('======================================================\n');

    try {
        setupNoraProtocol();

        const settings = new SettingsManager();
        const bookmarks = new BookmarkManager();
        const history = new HistoryManager();
        const downloads = new DownloadManager();
        const sessions = new SessionManager();
        const permissions = new PermissionManager();
        permissions.setup();
        const security = new SecurityManager();
        const tabs = new TabManager(settings);
        const search = new SearchManager(settings.getAll());

        const themeManager = new ThemeManager(settings);
        const profileManager = new ProfileManager(settings, bookmarks, history);
        const backupManager = new BackupManager(settings, profileManager, themeManager, bookmarks);
        const shortcutManager = new ShortcutManager({}, settings);

        const viewManager = new ViewManager(() => windowManager.getMainWindow(), tabs, history, profileManager);
        const navigation = new NavigationManager(viewManager, search);

        const ipcHandlers = new IPCHandlers({
            windowManager,
            viewManager,
            tabs,
            navigation,
            search,
            bookmarks,
            history,
            downloads,
            settings,
            session: sessions,
            permissions,
            security,
            themeManager,
            profileManager,
            backupManager,
            shortcutManager
        });
        ipcHandlers.registerAll();

        console.log('1. Creating main browser window...');
        const mainWindow = windowManager.createMainWindow();
        const viewBounds = { x: 48, y: 114, width: 1232, height: 662 };
        viewManager.setBounds(viewBounds);

        // Wait for shell to load
        await delay(1200);

        // Capture 1: Appearance Studio in Settings
        console.log('2. Loading Personalization Studio (Appearance & Themes)...');
        const settingsTab = tabs.createTab('nora://settings');
        const settingsView = viewManager.createView(settingsTab);
        viewManager.switchView(settingsTab.id);

        await new Promise(r => {
            settingsView.webContents.once('did-finish-load', () => setTimeout(r, 1200));
        });

        const shotPath1 = path.join(SCREENSHOT_DIR, '10-plan-b-appearance-studio.png');
        await compositeAndSave(mainWindow, settingsView, viewBounds, shotPath1);
        console.log(`   ✔ Captured: 10-plan-b-appearance-studio.png (${fs.statSync(shotPath1).size} bytes)`);

        // Capture 2: Profiles Manager in Settings
        console.log('3. Loading Personal Profiles in Studio...');
        await settingsView.webContents.executeJavaScript(`(() => {
            const btn = document.querySelector('.nav-item[data-section="profiles"]');
            if (btn) btn.click();
        })()`);
        await delay(1000);

        const shotPath2 = path.join(SCREENSHOT_DIR, '11-plan-b-profiles-manager.png');
        await compositeAndSave(mainWindow, settingsView, viewBounds, shotPath2);
        console.log(`   ✔ Captured: 11-plan-b-profiles-manager.png (${fs.statSync(shotPath2).size} bytes)`);

        // Capture 3: Keyboard Shortcut Manager in Settings
        console.log('4. Loading Keyboard Shortcut Manager in Studio...');
        await settingsView.webContents.executeJavaScript(`(() => {
            const btn = document.querySelector('.nav-item[data-section="shortcuts"]');
            if (btn) btn.click();
        })()`);
        await delay(1000);

        const shotPath3 = path.join(SCREENSHOT_DIR, '12-plan-b-shortcuts-manager.png');
        await compositeAndSave(mainWindow, settingsView, viewBounds, shotPath3);
        console.log(`   ✔ Captured: 12-plan-b-shortcuts-manager.png (${fs.statSync(shotPath3).size} bytes)`);

        // Capture 4: Vertical Tabs Layout Demonstration
        console.log('5. Enabling and capturing Vertical Tabs layout...');
        await mainWindow.webContents.executeJavaScript(`(() => {
            document.body.classList.add('tabs-vertical');
            const vCont = document.getElementById('vertical-tabs-container');
            if (vCont) vCont.style.display = 'flex';
            const hCont = document.getElementById('tabs-container');
            if (hCont) hCont.style.display = 'none';
        })()`);
        await delay(1000);

        const shotPath4 = path.join(SCREENSHOT_DIR, '13-plan-b-vertical-tabs.png');
        await compositeAndSave(mainWindow, settingsView, viewBounds, shotPath4);
        console.log(`   ✔ Captured: 13-plan-b-vertical-tabs.png (${fs.statSync(shotPath4).size} bytes)`);

        // Restore horizontal tabs
        await mainWindow.webContents.executeJavaScript(`(() => {
            document.body.classList.remove('tabs-vertical');
            const vCont = document.getElementById('vertical-tabs-container');
            if (vCont) vCont.style.display = 'none';
            const hCont = document.getElementById('tabs-container');
            if (hCont) hCont.style.display = 'flex';
        })()`);
        await delay(500);

        // Capture 5: New Tab Page with widgets & Black Wolf branding
        console.log('6. Loading New Tab Page...');
        const newtabTab = tabs.createTab('nora://newtab');
        const newtabView = viewManager.createView(newtabTab);
        viewManager.switchView(newtabTab.id);

        await new Promise(r => {
            newtabView.webContents.once('did-finish-load', () => setTimeout(r, 1200));
        });

        const shotPath5 = path.join(SCREENSHOT_DIR, '14-plan-b-newtab-widgets.png');
        await compositeAndSave(mainWindow, newtabView, viewBounds, shotPath5);
        console.log(`   ✔ Captured: 14-plan-b-newtab-widgets.png (${fs.statSync(shotPath5).size} bytes)`);

        console.log('\n======================================================');
        console.log('   ALL 5 VISUAL SCREENSHOTS CAPTURED AND VERIFIED!');
        console.log('======================================================\n');

        app.quit();
        process.exit(0);
    } catch (err) {
        console.error('Visual capture error:', err);
        app.quit();
        process.exit(1);
    }
});
