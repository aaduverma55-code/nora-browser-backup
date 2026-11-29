/**
 * NORA Browser - Visual Verification of Premium Black Wolf Brand Identity
 * Uses the proven windowManager and IPCHandlers architecture to render real views and capture composites.
 */
const { app, protocol, net, nativeImage } = require('electron');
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

const SCREENSHOT_DIR = path.join(__dirname, '../screenshots/feature-audit');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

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

    const composite = nativeImage.createFromBitmap(mainBitmap, {
        width: mainSize.width,
        height: mainSize.height
    });
    fs.writeFileSync(outputPath, composite.toPNG());
}

app.whenReady().then(async () => {
    console.log('\n======================================================');
    console.log('   NORA BROWSER - BLACK WOLF BRAND IDENTITY AUDIT    ');
    console.log('======================================================\n');

    try {
        setupNoraProtocol();

        const settings = new SettingsManager();
        const bookmarks = new BookmarkManager();
        const history = new HistoryManager();
        const downloads = new DownloadManager();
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
        ipcHandlers.registerAll();

        // 1. Create Browser Window
        const mainWindow = windowManager.createMainWindow();
        const viewBounds = { x: 48, y: 114, width: 1232, height: 662 };
        viewManager.setBounds(viewBounds);

        // Wait for main shell window to load
        await new Promise(r => setTimeout(r, 1200));

        // 2. Load nora://newtab
        console.log('Capturing 06-wolf-brand-shell.png (Main Shell + New Tab Hero)...');
        const newtabTab = tabs.createTab('nora://newtab');
        const newtabView = viewManager.createView(newtabTab);
        viewManager.switchView(newtabTab.id);

        await new Promise(r => {
            newtabView.webContents.once('did-finish-load', () => setTimeout(r, 800));
        });

        const shellPath = path.join(SCREENSHOT_DIR, '06-wolf-brand-shell.png');
        await compositeAndSave(mainWindow, newtabView, viewBounds, shellPath);
        console.log(`[PASS] Saved ${shellPath}`);

        // 3. Load nora://about
        console.log('Capturing 07-wolf-brand-about.png (About Page + Wolf Emblem)...');
        const aboutTab = tabs.createTab('nora://about');
        const aboutView = viewManager.createView(aboutTab);
        viewManager.switchView(aboutTab.id);

        await new Promise(r => {
            aboutView.webContents.once('did-finish-load', () => setTimeout(r, 800));
        });

        const aboutPath = path.join(SCREENSHOT_DIR, '07-wolf-brand-about.png');
        await compositeAndSave(mainWindow, aboutView, viewBounds, aboutPath);
        console.log(`[PASS] Saved ${aboutPath}`);

        // 4. Load nora://settings
        console.log('Capturing 08-wolf-brand-settings.png (Settings Page + Wolf Emblem)...');
        const settingsTab = tabs.createTab('nora://settings');
        const settingsView = viewManager.createView(settingsTab);
        viewManager.switchView(settingsTab.id);

        await new Promise(r => {
            settingsView.webContents.once('did-finish-load', () => setTimeout(r, 800));
        });

        const settingsPath = path.join(SCREENSHOT_DIR, '08-wolf-brand-settings.png');
        await compositeAndSave(mainWindow, settingsView, viewBounds, settingsPath);
        console.log(`[PASS] Saved ${settingsPath}`);

        // 5. Capture Brand Variations Showcase
        console.log('Capturing 09-wolf-logo-showcase.png (7 Logo Variations Showcase)...');
        const showcaseHtml = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>NORA Browser - Brand Showcase</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            background: #060911;
            color: #f8fafc;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            padding: 32px;
            display: flex;
            flex-direction: column;
            gap: 24px;
        }
        .header {
            text-align: center;
            border-bottom: 1px solid rgba(56, 189, 248, 0.2);
            padding-bottom: 16px;
        }
        .header h1 {
            font-size: 26px;
            letter-spacing: 2px;
            color: #ffffff;
            margin-bottom: 4px;
        }
        .header p {
            color: #38bdf8;
            font-size: 13px;
            letter-spacing: 3px;
            text-transform: uppercase;
            font-weight: 600;
        }
        .grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 16px;
        }
        .card {
            background: #0d1527;
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 12px;
            padding: 16px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 10px;
            text-align: center;
            min-height: 200px;
        }
        .card.light {
            background: #f8fafc;
            color: #0f172a;
            border-color: #cbd5e1;
        }
        .card-title {
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 1px;
            text-transform: uppercase;
            color: #94a3b8;
        }
        .card.light .card-title {
            color: #475569;
        }
        .badge-img {
            max-width: 100%;
            height: auto;
            object-fit: contain;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>NORA BROWSER</h1>
        <p>Premium Black Wolf Brand Identity & Assets</p>
    </div>
    <div class="grid">
        <div class="card">
            <span class="card-title">1. Standalone Wolf Emblem</span>
            <img src="../assets/nora-wolf.svg" width="140" height="140" class="badge-img">
        </div>
        <div class="card">
            <span class="card-title">2. Main Horizontal (Dark)</span>
            <img src="../assets/nora-logo-dark.svg" width="260" height="68" class="badge-img">
        </div>
        <div class="card light">
            <span class="card-title">3. Main Horizontal (Light)</span>
            <img src="../assets/nora-logo-light.svg" width="260" height="68" class="badge-img">
        </div>
        <div class="card">
            <span class="card-title">4. Windows App Icon (512px)</span>
            <img src="../assets/nora-app-icon.svg" width="140" height="140" class="badge-img">
        </div>
        <div class="card">
            <span class="card-title">5. Monochrome Emblem</span>
            <img src="../assets/nora-wolf-mono.svg" width="140" height="140" class="badge-img">
        </div>
        <div class="card">
            <span class="card-title">6. Favicons (16, 32, 48, 64)</span>
            <div style="display:flex; align-items:center; justify-content:center; gap:16px; margin-top:12px;">
                <div style="text-align:center;"><img src="../assets/icons/favicon-16.png"><br><small style="color:#64748b">16px</small></div>
                <div style="text-align:center;"><img src="../assets/icons/favicon-32.png"><br><small style="color:#64748b">32px</small></div>
                <div style="text-align:center;"><img src="../assets/icons/nora-icon-48.png"><br><small style="color:#64748b">48px</small></div>
                <div style="text-align:center;"><img src="../assets/icons/nora-icon-64.png" width="40"><br><small style="color:#64748b">64px</small></div>
            </div>
        </div>
    </div>
</body>
</html>`;

        const showcaseFile = path.join(__dirname, '../screenshots/brand-showcase.html');
        fs.writeFileSync(showcaseFile, showcaseHtml, 'utf8');

        const showcaseTab = tabs.createTab(pathToFileURL(showcaseFile).toString());
        const showcaseView = viewManager.createView(showcaseTab);
        viewManager.switchView(showcaseTab.id);

        await new Promise(r => {
            showcaseView.webContents.once('did-finish-load', () => setTimeout(r, 800));
        });

        const showcaseImg = await showcaseView.webContents.capturePage();
        const showcasePath = path.join(SCREENSHOT_DIR, '09-wolf-logo-showcase.png');
        fs.writeFileSync(showcasePath, showcaseImg.toPNG());
        console.log(`[PASS] Saved ${showcasePath}`);

        console.log('\n======================================================');
        console.log('   ALL 4 BRAND AUDIT SCREENSHOTS CAPTURED (100% OK)   ');
        console.log('======================================================\n');

        mainWindow.destroy();
        app.quit();
    } catch (err) {
        console.error('Audit failed:', err);
        app.exit(1);
    }
});
