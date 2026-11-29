const { app, BrowserWindow, protocol, net, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

// ==========================================
// NORA BROWSER - REGISTER PRIVILEGED SCHEMES
// ==========================================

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

// ==========================================
// NORA BROWSER - MAIN PROCESS ENTRY
// ==========================================

const ErrorHandler = require('./modules/error-handler');
const windowManager = require('./modules/window-manager');
const TabManager = require('./modules/tabs');
const ViewManager = require('./modules/view-manager');
const SearchManager = require('./modules/search');
const NavigationManager = require('./modules/navigation');
const BookmarkManager = require('./modules/bookmarks');
const HistoryManager = require('./modules/history');
const DownloadManager = require('./modules/downloads');
const SettingsManager = require('./modules/settings');
const SessionManager = require('./modules/session-manager');
const PermissionManager = require('./modules/permissions');
const SecurityManager = require('./modules/security');
const IPCHandlers = require('./modules/ipc-handlers');
const MenuManager = require('./modules/menu');
const ThemeManager = require('./modules/theme-manager');
const ProfileManager = require('./modules/profile-manager');
const BackupManager = require('./modules/backup-manager');
const ShortcutManager = require('./modules/shortcuts');
const WorkspaceManager = require('./modules/workspaces');
const ReadingListManager = require('./modules/reading-list');
const MediaManager = require('./modules/media-manager');

// PLAN D Managers
const PrivacyManager = require('./modules/privacy-manager');
const CookieManager = require('./modules/cookie-manager');
const SecurityCenter = require('./modules/security-center');
const PasswordManager = require('./modules/password-manager');
const NotesManager = require('./modules/notes-manager');
const ProductivityManager = require('./modules/productivity');
const PerformanceMonitor = require('./modules/performance-monitor');

// PLAN E Managers
const ExtensionManager = require('./modules/extension-manager');
const PWAManager = require('./modules/pwa-manager');
const WindowsIntegration = require('./modules/windows-integration');
const UpdateManager = require('./modules/update-manager');
const PerformanceOptimizer = require('./modules/performance-optimizer');
const AIAssistant = require('./modules/ai-assistant');
const VPNManager = require('./modules/vpn-manager');

let errorHandler = null;
let settingsManager = null;
let bookmarkManager = null;
let historyManager = null;
let downloadManager = null;
let sessionManager = null;
let permissionManager = null;
let securityManager = null;
let tabManager = null;
let searchManager = null;
let viewManager = null;
let navigationManager = null;
let ipcHandlers = null;
let menuManager = null;
let themeManager = null;
let profileManager = null;
let backupManager = null;
let shortcutManager = null;
let workspaceManager = null;
let readingListManager = null;
let mediaManager = null;

// PLAN D Variables
let privacyManager = null;
let cookieManager = null;
let securityCenter = null;
let passwordManager = null;
let notesManager = null;
let productivityManager = null;
let performanceMonitor = null;

// PLAN E Variables
let extensionManager = null;
let pwaManager = null;
let windowsIntegration = null;
let updateManager = null;
let performanceOptimizer = null;
let aiAssistant = null;
let vpnManager = null;

// ==========================================
// REGISTER SECURE NORA PROTOCOL
// ==========================================

function setupNoraProtocol() {
    const handleNoraRequest = async (request) => {
        try {
            const parsed = new URL(request.url);
            let host = (parsed.hostname || parsed.host || '').toLowerCase();
            let pathname = decodeURIComponent(parsed.pathname || '');

            if (pathname.startsWith('/')) {
                pathname = pathname.slice(1);
            }

            // Map internal pages: newtab, history, bookmarks, downloads, settings, about
            const knownPages = ['newtab', 'history', 'bookmarks', 'downloads', 'settings', 'about'];

            let targetFile = null;

            if (knownPages.includes(host)) {
                if (!pathname || pathname === 'index.html') {
                    targetFile = path.join(__dirname, 'pages', `${host}.html`);
                } else if (pathname.endsWith('.css')) {
                    // Check css/ or pages/
                    const cssInCss = path.join(__dirname, 'css', pathname);
                    const cssInPages = path.join(__dirname, 'pages', pathname);
                    targetFile = fs.existsSync(cssInCss) ? cssInCss : cssInPages;
                } else if (pathname.endsWith('.js')) {
                    const jsInPages = path.join(__dirname, 'pages', pathname);
                    const jsInModules = path.join(__dirname, 'modules', pathname);
                    targetFile = fs.existsSync(jsInPages) ? jsInPages : jsInModules;
                } else {
                    targetFile = path.join(__dirname, pathname);
                }
            } else if (host === 'css') {
                targetFile = path.join(__dirname, 'css', pathname);
            } else if (host === 'assets') {
                targetFile = path.join(__dirname, 'assets', pathname);
            } else if (host === 'pages') {
                targetFile = path.join(__dirname, 'pages', pathname);
            }

            if (targetFile) {
                const normalized = path.normalize(targetFile);
                if (normalized.startsWith(__dirname) && fs.existsSync(normalized)) {
                    return await net.fetch(pathToFileURL(normalized).toString());
                }
            }

            return new Response('NORA 404: Internal page or resource not found', {
                status: 404,
                headers: { 'Content-Type': 'text/plain' }
            });

        } catch (err) {
            console.error('NORA Protocol Handler Error:', err);
            return new Response('NORA Protocol Error: ' + err.message, { status: 500 });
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
            if (privacyManager && partSess) {
                privacyManager.attachToSession(partSess);
            }
        } catch (e) {
            console.warn('Could not register nora protocol on partition:', partitionStr, e.message);
        }
    };

    global.registerNoraOnPartition('persist:profile_default');
}

async function initializeApp() {
    // 0. Safe storage allocation (guarantee non-crashing storage if host drive C: has 0 free space)
    try {
        const defaultUserData = app.getPath('userData');
        if (!fs.existsSync(defaultUserData)) {
            fs.mkdirSync(defaultUserData, { recursive: true });
        }
        const probe = path.join(defaultUserData, '.write_probe');
        fs.writeFileSync(probe, '1');
        fs.unlinkSync(probe);
    } catch (e) {
        if (e.code === 'ENOSPC' || e.code === 'EACCES') {
            const localData = path.join(__dirname, 'data');
            if (!fs.existsSync(localData)) fs.mkdirSync(localData, { recursive: true });
            app.setPath('userData', localData);
            console.warn(`[NORA Storage Guard] Host drive C: is full (${e.code}). Safely redirected userData to: ${localData}`);
        }
    }

    // 1. Error logging
    errorHandler = new ErrorHandler();
    errorHandler.setupGlobalHandlers();

    // 1b. AI Assistant initialization
    aiAssistant = new AIAssistant({ enabled: true });

    // 2. Setup internal nora:// protocol
    setupNoraProtocol();

    // 3. Settings & persistence managers
    settingsManager = new SettingsManager();
    bookmarkManager = new BookmarkManager();
    historyManager = new HistoryManager();
    downloadManager = new DownloadManager();
    downloadManager.setup();
    sessionManager = new SessionManager();

    // 3b. PLAN B Personalization Managers
    themeManager = new ThemeManager(settingsManager);
    profileManager = new ProfileManager(settingsManager, bookmarkManager, historyManager);
    backupManager = new BackupManager(settingsManager, profileManager, themeManager, bookmarkManager);
    shortcutManager = new ShortcutManager({}, settingsManager);

    // 3c. PLAN C Advanced Managers
    workspaceManager = new WorkspaceManager();
    readingListManager = new ReadingListManager();
    mediaManager = new MediaManager();

    // 3d. PLAN D Privacy, Security & Productivity Managers
    privacyManager = new PrivacyManager();
    privacyManager.attachToSession(session.defaultSession);
    cookieManager = new CookieManager(session.defaultSession);
    securityCenter = new SecurityCenter();
    passwordManager = new PasswordManager();
    notesManager = new NotesManager();
    productivityManager = new ProductivityManager({ notesManager, readingListManager });
    performanceMonitor = new PerformanceMonitor();

    // Link Plan D managers into BackupManager
    backupManager.setExtraManagers({
        notesManager,
        productivityManager,
        readingListManager,
        passwordManager
    });

    // 4. Security & permissions
    permissionManager = new PermissionManager();
    permissionManager.setup();
    securityManager = new SecurityManager();

    // 5. Tab & Search engines
    tabManager = new TabManager();
    searchManager = new SearchManager(settingsManager.getAll());

    // 5b. PLAN E Managers
    windowsIntegration = new WindowsIntegration();
    windowsIntegration.setupJumpList();

    extensionManager = new ExtensionManager({ session: session.defaultSession });
    extensionManager.restoreExtensions();

    pwaManager = new PWAManager();
    updateManager = new UpdateManager();
    vpnManager = new VPNManager({ session: session.defaultSession });

    // 6. View & Navigation managers (instantiated before window)
    viewManager = new ViewManager(
        () => windowManager.getMainWindow(),
        tabManager,
        historyManager,
        profileManager
    );

    performanceOptimizer = new PerformanceOptimizer({ tabManager, settingsManager, viewManager });

    navigationManager = new NavigationManager(viewManager, searchManager, securityCenter);

    // 7. IPC Registration (BEFORE mainWindow to prevent race condition)
    ipcHandlers = new IPCHandlers({
        windowManager,
        viewManager,
        tabs: tabManager,
        navigation: navigationManager,
        settings: settingsManager,
        session: sessionManager,
        permissions: permissionManager,
        bookmarks: bookmarkManager,
        history: historyManager,
        downloads: downloadManager,
        themeManager,
        profileManager,
        backupManager,
        shortcutManager,
        workspaceManager,
        splitScreenManager: viewManager.splitScreenManager,
        readingListManager,
        mediaManager,
        search: searchManager,
        privacyManager,
        cookieManager,
        securityCenter,
        passwordManager,
        notesManager,
        productivityManager,
        performanceMonitor,
        extensionManager,
        pwaManager,
        windowsIntegration,
        updateManager,
        performanceOptimizer,
        aiAssistant,
        vpnManager
    });
    ipcHandlers.registerAll();

    // 8. Create Main Window
    const mainWindow = windowManager.createMainWindow();
    performanceOptimizer.markWindowReady();

    // 9. Application & Context Menu
    menuManager = new MenuManager({
        newTab: () => {
            const tab = tabManager.createTab('nora://newtab');
            viewManager.createView(tab);
            viewManager.switchView(tab.id);
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('tab:created', tab);
            }
        },
        closeTab: () => {
            const active = tabManager.getActiveTab();
            if (active) {
                viewManager.closeView(active.id);
                tabManager.closeTab(active.id);
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('tab:closed', active.id);
                }
            }
        },
        reload: () => navigationManager.reload(),
        goBack: () => navigationManager.goBack(),
        goForward: () => navigationManager.goForward()
    });
    menuManager.createMenu();

    // 10. Window event listeners
    mainWindow.on('maximize', () => {
        mainWindow.webContents.send('window:state-changed', { isMaximized: true });
    });

    mainWindow.on('unmaximize', () => {
        mainWindow.webContents.send('window:state-changed', { isMaximized: false });
    });

    // 11. Once renderer is ready, open initial tab with nora://newtab
    mainWindow.webContents.once('did-finish-load', () => {
        const initialTab = tabManager.createTab('nora://newtab');
        viewManager.createView(initialTab);
        viewManager.switchView(initialTab.id);
        mainWindow.webContents.send('tab:created', initialTab);
    });

    // 12. Periodic crash recovery state recording (every 5s)
    const crashInterval = setInterval(() => {
        try {
            if (sessionManager && tabManager) {
                const tabsList = tabManager.getAllTabs();
                const activeTab = tabManager.getActiveTab();
                sessionManager.recordCrashRecovery(tabsList, activeTab ? activeTab.id : null);
            }
        } catch (e) {
            console.warn('Crash recovery record error:', e.message);
        }
    }, 5000);
    if (crashInterval && typeof crashInterval.unref === 'function') {
        crashInterval.unref();
    }
}

// App lifecycle
app.whenReady().then(initializeApp).catch(err => {
    console.error('NORA Startup Error:', err);
});

app.on('before-quit', () => {
    if (sessionManager) {
        sessionManager.markCleanShutdown();
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        initializeApp();
    }
});
