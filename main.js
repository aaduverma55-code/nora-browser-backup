const { app, BrowserWindow, protocol, net, session } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');

// ==========================================
// LOCK ALL NORA DATA/CACHE/TEMP STRICTLY TO PORTABLE ROOT
// (Must run before app.whenReady() so system dirs stay clean)
// ==========================================
let activeRoot = process.env.NORA_PENDRIVE_ROOT
    ? path.resolve(process.env.NORA_PENDRIVE_ROOT)
    : (process.env.NORA_DATA_DIR
        ? path.resolve(process.env.NORA_DATA_DIR, '..')
        : (app.isPackaged
            ? path.resolve(process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath))
            : __dirname));

const initStorageDirs = (rootDir) => {
    const store = path.join(rootDir, 'pendrive-store');
    const dirs = {
        pendriveStore: store,
        pendriveUserData: path.join(store, 'userData'),
        pendriveSessionData: path.join(store, 'sessionData'),
        pendriveTempDir: path.join(store, 'temp'),
        pendriveLogsDir: path.join(store, 'logs'),
        pendriveCrashesDir: path.join(store, 'crashDumps'),
        pendriveDownloadsDir: path.join(store, 'downloads'),
        pendriveCacheDir: path.join(store, 'cache'),
        pendriveWallpapersDir: path.join(store, 'userData', 'wallpapers'),
        pendriveOfflineCacheDir: path.join(store, 'offline-cache'),
        pendriveFeedbackDir: path.join(store, 'feedback-reports'),
        pendriveDataDir: path.join(store, 'data')
    };
    for (const dir of Object.values(dirs)) {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }
    return dirs;
};

let storageDirs = null;
try {
    storageDirs = initStorageDirs(activeRoot);
} catch (e) {
    // Fallback cleanly if packaged exe is launched from a read-only folder
    try {
        activeRoot = path.join(os.tmpdir(), 'NORA-Browser');
        storageDirs = initStorageDirs(activeRoot);
    } catch (e2) {
        console.warn('[NORA Storage Lock] Failed to lock portable paths:', e2.message);
    }
}

const pendriveRoot = activeRoot;
const pendriveStore = storageDirs ? storageDirs.pendriveStore : path.join(pendriveRoot, 'pendrive-store');
const pendriveUserData = storageDirs ? storageDirs.pendriveUserData : path.join(pendriveStore, 'userData');
const pendriveSessionData = storageDirs ? storageDirs.pendriveSessionData : path.join(pendriveStore, 'sessionData');
const pendriveTempDir = storageDirs ? storageDirs.pendriveTempDir : path.join(pendriveStore, 'temp');
const pendriveLogsDir = storageDirs ? storageDirs.pendriveLogsDir : path.join(pendriveStore, 'logs');
const pendriveCrashesDir = storageDirs ? storageDirs.pendriveCrashesDir : path.join(pendriveStore, 'crashDumps');
const pendriveDownloadsDir = storageDirs ? storageDirs.pendriveDownloadsDir : path.join(pendriveStore, 'downloads');
const pendriveCacheDir = storageDirs ? storageDirs.pendriveCacheDir : path.join(pendriveStore, 'cache');
const pendriveWallpapersDir = storageDirs ? storageDirs.pendriveWallpapersDir : path.join(pendriveUserData, 'wallpapers');
const pendriveOfflineCacheDir = storageDirs ? storageDirs.pendriveOfflineCacheDir : path.join(pendriveStore, 'offline-cache');
const pendriveFeedbackDir = storageDirs ? storageDirs.pendriveFeedbackDir : path.join(pendriveStore, 'feedback-reports');

if (storageDirs) {
    try {
        process.env.TEMP = pendriveTempDir;
        process.env.TMP = pendriveTempDir;
        process.env.NORA_TEMP_DIR = pendriveTempDir;
        process.env.NORA_OFFLINE_CACHE_DIR = pendriveOfflineCacheDir;
        process.env.NORA_FEEDBACK_DIR = pendriveFeedbackDir;
        if (app.isPackaged && !process.env.NORA_DATA_DIR) {
            process.env.NORA_DATA_DIR = storageDirs.pendriveDataDir;
        }
        app.setPath('userData', pendriveUserData);
        app.setPath('sessionData', pendriveSessionData);
        app.setPath('cache', pendriveCacheDir);
        app.setPath('temp', pendriveTempDir);
        app.setPath('logs', pendriveLogsDir);
        app.setPath('crashDumps', pendriveCrashesDir);
        app.setPath('downloads', pendriveDownloadsDir);
    } catch (e) {
        console.warn('[NORA Storage Lock] Failed to apply portable paths:', e.message);
    }
}

// Fast 8GB RAM & GPU tuning + strict pendrive disk-cache lock
try {
    app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');
    app.commandLine.appendSwitch('enable-gpu-rasterization');
    app.commandLine.appendSwitch('enable-zero-copy');
    app.commandLine.appendSwitch('ignore-gpu-blocklist');
    app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess,ParallelDownloading,BackForwardCache');
    app.commandLine.appendSwitch('disable-background-timer-throttling');
    app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
    app.commandLine.appendSwitch('disk-cache-dir', path.join(pendriveSessionData, 'Cache'));
    app.commandLine.appendSwitch('disk-cache-size', String(128 * 1024 * 1024));
    const chromeVer = (process.versions && process.versions.chrome) ? process.versions.chrome : '130.0.0.0';
    app.userAgentFallback = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`;
} catch (_) {}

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
const BackupManager = require('./modules/backup-manager');
const ShortcutManager = require('./modules/shortcuts');
const WorkspaceManager = require('./modules/workspaces');
const ReadingListManager = require('./modules/reading-list');
const MediaManager = require('./modules/media-manager');
const NoraChatStore = require('./modules/nora-chat-store');
const NoraAuth = require('./modules/nora-auth');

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
const NoraAI = require('./modules/nora-ai');
const AdBlocker = require('./modules/adblocker');
const VPNManager = require('./modules/vpn-manager');
const NoraVPNBackend = require('./vpn-backend/server');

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
let noraAI = null;
let adBlocker = null;
let vpnManager = null;
let vpnBackend = null;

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
            if (pathname.endsWith('/')) {
                pathname = pathname.slice(0, -1);
            }

            // Map internal pages: newtab, search, help, history, bookmarks, downloads, settings, about
            const knownPages = ['newtab', 'search', 'help', 'history', 'bookmarks', 'downloads', 'settings', 'about', 'vpn-admin'];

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
            } else if (host === 'wallpapers') {
                const safeName = path.basename(pathname || '');
                const wpFile = path.normalize(path.join(pendriveWallpapersDir, safeName));
                if (safeName && wpFile.startsWith(path.normalize(pendriveWallpapersDir)) && fs.existsSync(wpFile)) {
                    return await net.fetch(pathToFileURL(wpFile).toString());
                }
            }

            if (targetFile) {
                const normalized = path.normalize(targetFile);
                if (normalized.startsWith(__dirname) && fs.existsSync(normalized)) {
                    if (normalized.endsWith('.html')) {
                        const html = fs.readFileSync(normalized, 'utf8');
                        return new Response(html, {
                            status: 200,
                            headers: { 'Content-Type': 'text/html; charset=utf-8' }
                        });
                    }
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
            if (partSess && app && app.userAgentFallback && typeof partSess.setUserAgent === 'function') {
                partSess.setUserAgent(app.userAgentFallback);
            }
            if (partSess && typeof partSess.setDownloadPath === 'function') {
                try { partSess.setDownloadPath(pendriveDownloadsDir); } catch (_) {}
            }
            if (adBlocker && partSess) {
                adBlocker.attachToSession(partSess, { privacyManager });
            }
            if (privacyManager && partSess) {
                privacyManager.attachToSession(partSess, { skipBeforeRequest: Boolean(adBlocker) });
            }
            if (vpnManager && typeof vpnManager.registerSession === 'function' && partSess) {
                vpnManager.registerSession(partSess);
            }
        } catch (e) {
            console.warn('Could not register nora protocol on partition:', partitionStr, e.message);
        }
    };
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
    noraAI = new NoraAI();
    const noraChatStore = new NoraChatStore();
    const noraAuth = new NoraAuth({
        userDataDir: pendriveUserData,
        dataDir: process.env.NORA_DATA_DIR || path.join(__dirname, 'data'),
        getParentWindow: () => windowManager.getMainWindow()
    });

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
    backupManager = new BackupManager(settingsManager, null, themeManager, bookmarkManager);
    shortcutManager = new ShortcutManager({}, settingsManager);

    // 3c. PLAN C Advanced Managers
    workspaceManager = new WorkspaceManager();
    readingListManager = new ReadingListManager();
    mediaManager = new MediaManager();

    // 3d. PLAN D Privacy, Security & Productivity Managers
    // Configure Chrome-equivalent DoH, clean Chrome User-Agent, and direct proxy on startup (VPN OFF)
    try {
        app.configureHostResolver({
            enableBuiltInDns: true,
            secureDnsMode: 'automatic',
            secureDnsServers: [
                'https://cloudflare-dns.com/dns-query',
                'https://dns.google/dns-query'
            ]
        });
    } catch (e) {
        console.warn('[NORA DNS] configureHostResolver warning:', e.message);
    }

    try {
        const rawUa = session.defaultSession.getUserAgent() || '';
        const chromeMatch = rawUa.match(/Chrome\/[\d.]+/);
        const chromeToken = chromeMatch ? chromeMatch[0] : 'Chrome/130.0.0.0';
        const cleanChromeUa = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ${chromeToken} Safari/537.36`;
        app.userAgentFallback = cleanChromeUa;
        session.defaultSession.setUserAgent(cleanChromeUa);
        session.defaultSession.setProxy({ mode: 'direct' })
            .then(() => session.defaultSession.closeAllConnections())
            .catch(() => {});
    } catch (e) {
        console.warn('[NORA Net] UA/Proxy init warning:', e.message);
    }

    try {
        session.defaultSession.setDownloadPath(pendriveDownloadsDir);
    } catch (_) {}
    privacyManager = new PrivacyManager();
    adBlocker = new AdBlocker({ settingsManager, privacyManager });
    adBlocker.attachToSession(session.defaultSession, {
        privacyManager,
        onBlocked: (details) => {
            try {
                if (global.noraWindowContexts) {
                    for (const ctx of global.noraWindowContexts.values()) {
                        if (!ctx || !ctx.win || ctx.win.isDestroyed() || !ctx.viewManager) continue;
                        const vm = ctx.viewManager;
                        const activeView = vm.activeTabId ? vm.getView(vm.activeTabId) : null;
                        const activeWcId = activeView && activeView.webContents && !activeView.webContents.isDestroyed()
                            ? activeView.webContents.id
                            : null;
                        if (activeWcId && details.webContentsId === activeWcId) {
                            ctx.win.webContents.send('adblocker:stats-updated', adBlocker.getStats(activeWcId));
                            return;
                        }
                    }
                }
                const win = windowManager?.getMainWindow ? windowManager.getMainWindow() : null;
                if (win && !win.isDestroyed()) {
                    const activeView = viewManager && viewManager.activeTabId ? viewManager.getView(viewManager.activeTabId) : null;
                    const activeWcId = activeView && activeView.webContents && !activeView.webContents.isDestroyed()
                        ? activeView.webContents.id
                        : null;
                    if (activeWcId && details.webContentsId === activeWcId) {
                        win.webContents.send('adblocker:stats-updated', adBlocker.getStats(activeWcId));
                    }
                }
            } catch (_) {}
        }
    });
    privacyManager.attachToSession(session.defaultSession, { skipBeforeRequest: true });
    app.on('session-created', (sess) => {
        if (!sess || sess === session.defaultSession) return;
        try {
            const storagePath = typeof sess.getStoragePath === 'function' ? String(sess.getStoragePath() || '') : '';
            const isGoogleAuthPartition = /nora-google-auth$/i.test(storagePath);
            if (!isGoogleAuthPartition) {
                if (app && app.userAgentFallback && typeof sess.setUserAgent === 'function') {
                    sess.setUserAgent(app.userAgentFallback);
                }
                if (typeof sess.setDownloadPath === 'function') {
                    try { sess.setDownloadPath(pendriveDownloadsDir); } catch (_) {}
                }
                if (typeof global.installNoraPermissions === 'function') {
                    global.installNoraPermissions(sess);
                }
                if (adBlocker) adBlocker.attachToSession(sess, { privacyManager });
                if (privacyManager) privacyManager.attachToSession(sess, { skipBeforeRequest: Boolean(adBlocker) });
            }
            if (vpnManager && typeof vpnManager.registerSession === 'function') vpnManager.registerSession(sess);
        } catch (_) {}
    });
    cookieManager = new CookieManager(session.defaultSession);
    securityCenter = new SecurityCenter();
    passwordManager = new PasswordManager();
    notesManager = new NotesManager({ dataDir: pendriveUserData });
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
    try {
        const micPerms = new Set(['media', 'audioCapture', 'microphone', 'speaker']);
        const installMicSessionHandlers = (targetSess) => {
            if (!targetSess) return;
            if (typeof targetSess.setPermissionRequestHandler === 'function') {
                targetSess.setPermissionRequestHandler((webContents, permission, callback, details) => {
                    if (micPerms.has(permission)) {
                        callback(true);
                        return;
                    }
                    const url = webContents && !webContents.isDestroyed() && webContents.getURL ? webContents.getURL() : '';
                    const originDecision = permissionManager.getOriginPermission(url, permission);
                    if (originDecision === 'allow') { callback(true); return; }
                    if (originDecision === 'block') { callback(false); return; }
                    callback(permissionManager.getPermission(permission));
                });
            }
            if (typeof targetSess.setPermissionCheckHandler === 'function') {
                targetSess.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
                    if (micPerms.has(permission)) return true;
                    const url = (webContents && !webContents.isDestroyed() && webContents.getURL)
                        ? webContents.getURL()
                        : (requestingOrigin || '');
                    const originDecision = permissionManager.getOriginPermission(url, permission);
                    if (originDecision === 'allow') return true;
                    if (originDecision === 'block') return false;
                    return permissionManager.getPermission(permission);
                });
            }
        };
        global.installNoraPermissions = installMicSessionHandlers;
        installMicSessionHandlers(session.defaultSession);
    } catch (permErr) {
        console.warn('[NORA Mic Permission] Setup note:', permErr && permErr.message ? permErr.message : permErr);
    }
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
    if (typeof vpnManager.registerSession === 'function') {
        vpnManager.registerSession(session.defaultSession);
    }
    setTimeout(() => {
        if (vpnManager && typeof vpnManager.prewarm === 'function') {
            vpnManager.prewarm(vpnManager.config?.serverId || 'AUTO').catch(() => {});
        }
    }, 600);

    // Handle authenticated proxy logins cleanly
    app.on('login', (event, webContents, authenticationResponseDetails, authInfo, callback) => {
        if (authInfo && authInfo.isProxy && vpnManager) {
            const cfg = vpnManager.getConfig();
            if (cfg && cfg.username) {
                event.preventDefault();
                callback(cfg.username, cfg.password || '');
                return;
            }
        }
    });

    // Start local VPN Backend service
    try {
        vpnBackend = new NoraVPNBackend({ port: 4000 });
        vpnBackend.start().catch(err => {
            console.log('[NORA] VPN Backend local note:', err.message);
        });
    } catch (err) {
        console.warn('[NORA] VPN Backend init note:', err.message);
    }

    // 6. View & Navigation managers (instantiated before window, bound to active NORA account partition)
    const initialAccountPartition = noraAuth.getActivePartition();
    if (global.registerNoraOnPartition) {
        global.registerNoraOnPartition(initialAccountPartition);
    }
    const activeAccountSession = session.fromPartition(initialAccountPartition);

    viewManager = new ViewManager(
        () => windowManager.getMainWindow(),
        tabManager,
        historyManager,
        null,
        { session: activeAccountSession }
    );
    if (typeof viewManager.setAdBlocker === 'function') {
        viewManager.setAdBlocker(adBlocker);
    }
    if (typeof viewManager.setVpnManager === 'function') {
        viewManager.setVpnManager(vpnManager);
    }
    if (typeof viewManager.setShortcutManager === 'function') {
        viewManager.setShortcutManager(shortcutManager);
    }
    if (vpnManager && typeof vpnManager.setSessionCollector === 'function') {
        vpnManager.setSessionCollector(() => {
            const collected = new Set(viewManager.getAllTabSessions ? viewManager.getAllTabSessions() : []);
            if (global.noraWindowContexts) {
                for (const wCtx of global.noraWindowContexts.values()) {
                    if (wCtx && wCtx.session) collected.add(wCtx.session);
                    if (wCtx && wCtx.viewManager && typeof wCtx.viewManager.getAllTabSessions === 'function') {
                        for (const s of wCtx.viewManager.getAllTabSessions()) collected.add(s);
                    }
                }
            }
            return Array.from(collected);
        });
    }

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
        noraAI,
        noraChatStore,
        noraAuth,
        adBlocker,
        vpnManager
    });
    ipcHandlers.registerAll();

    // 8. Create Main Window & Multi-Window Context Registry
    global.noraWindowContexts = new Map();

    const mainWindow = windowManager.createMainWindow();
    if (viewManager && typeof viewManager.attachWindowEvents === 'function') {
        viewManager.attachWindowEvents(mainWindow);
    }
    try {
        const { attachUiInputContextMenu } = require('./modules/page-context-menu');
        attachUiInputContextMenu(mainWindow);
    } catch (_) {}
    global.noraWindowContexts.set(mainWindow.id, {
        win: mainWindow,
        tabs: tabManager,
        viewManager,
        navigation: navigationManager,
        isNothingMode: false
    });
    mainWindow.on('closed', () => {
        global.noraWindowContexts.delete(mainWindow.id);
    });

    global.noraCreateBrowserWindow = (opts = {}) => {
        const isNothing = Boolean(opts.isNothingMode);
        const initialUrl = opts.initialUrl || 'nora://newtab';
        const win = windowManager.createMainWindow({ isNothingMode: isNothing });
        let winSession = null;
        if (isNothing) {
            const part = `nothing-mode-${Date.now()}-${win.id}`;
            winSession = session.fromPartition(part, { cache: false });
            if (global.registerNoraOnPartition) {
                global.registerNoraOnPartition(part);
            }
            if (adBlocker) adBlocker.attachToSession(winSession, { privacyManager });
            if (privacyManager) privacyManager.attachToSession(winSession, { skipBeforeRequest: Boolean(adBlocker) });
        } else {
            const part = noraAuth.getActivePartition();
            if (global.registerNoraOnPartition) {
                global.registerNoraOnPartition(part);
            }
            winSession = session.fromPartition(part);
            if (adBlocker && winSession) adBlocker.attachToSession(winSession, { privacyManager });
        }

        const winTabs = new TabManager();
        const winViewManager = new ViewManager(
            () => win,
            winTabs,
            isNothing ? null : historyManager,
            null,
            { session: winSession, isNothingMode: isNothing }
        );
        if (adBlocker) winViewManager.setAdBlocker(adBlocker);
        if (vpnManager && typeof winViewManager.setVpnManager === 'function') winViewManager.setVpnManager(vpnManager);
        if (shortcutManager && typeof winViewManager.setShortcutManager === 'function') winViewManager.setShortcutManager(shortcutManager);
        if (vpnManager && winSession) vpnManager.registerSession(winSession);
        winViewManager.attachWindowEvents(win);
        const winNav = new NavigationManager(() => winViewManager.getActiveWebContents(), searchManager);

        global.noraWindowContexts.set(win.id, {
            win,
            tabs: winTabs,
            viewManager: winViewManager,
            navigation: winNav,
            isNothingMode: isNothing,
            session: winSession
        });

        const t = winTabs.createTab(initialUrl, {
            isPrivate: isNothing,
            title: isNothing ? 'Nothing Window' : 'New Tab'
        });
        winViewManager.createView(t, winSession ? { session: winSession } : {});
        winViewManager.switchView(t.id);

        win.webContents.once('did-finish-load', () => {
            if (!win.isDestroyed()) {
                win.webContents.send('tab:created', t);
            }
        });

        win.on('closed', () => {
            winViewManager.destroyAllViews();
            global.noraWindowContexts.delete(win.id);
            if (noraAI && typeof noraAI.clearWindowChats === 'function') {
                try { noraAI.clearWindowChats(win.id); } catch (_) {}
            }
            if (winSession) {
                winSession.clearStorageData().catch(() => {});
                winSession.clearCache().catch(() => {});
            }
        });

        return win;
    };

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
                tabManager.closeTab(active.id);
                viewManager.closeView(active.id);
                const nextActive = tabManager.getActiveTab();
                if (nextActive) viewManager.switchView(nextActive.id);
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('tab:closed', active.id);
                    if (nextActive) mainWindow.webContents.send('tab:switched', nextActive);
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

    // 11. Attach initial tab immediately on launch so WebContentsView never waits for IPC
    const initialTab = tabManager.createTab('nora://newtab');
    viewManager.createView(initialTab);
    viewManager.switchView(initialTab.id);

    mainWindow.webContents.once('did-finish-load', () => {
        if (!mainWindow.isDestroyed()) {
            mainWindow.webContents.send('tab:created', initialTab);
        }
        try {
            const { warmupPiperWorkers } = require('./modules/nora-tts');
            if (typeof warmupPiperWorkers === 'function') warmupPiperWorkers();
        } catch (_) {}

        // Non-blocking GitHub Release update check on startup
        if (updateManager && typeof updateManager.checkForUpdates === 'function') {
            const updateCheckTimer = setTimeout(() => {
                updateManager.checkForUpdates().then((res) => {
                    if (res && res.isUpdateAvailable && res.downloadUrl && mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('updates:available', res);
                    }
                }).catch(() => {});
            }, 2500);
            if (updateCheckTimer && typeof updateCheckTimer.unref === 'function') {
                updateCheckTimer.unref();
            }
        }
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
    if (vpnManager && (vpnManager.status === 'connected' || vpnManager.status === 'connecting')) {
        vpnManager.disconnect().catch(() => {});
    }
    if (sessionManager) {
        sessionManager.markCleanShutdown();
    }
    if (vpnBackend) {
        vpnBackend.stop().catch(() => {});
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
