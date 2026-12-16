const { contextBridge, ipcRenderer, webFrame } = require('electron');

const GOOGLE_FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

try {
    if (/^https?:$/i.test(window.location.protocol) && webFrame && typeof webFrame.executeJavaScript === 'function') {
        const host = (window.location.hostname || '').toLowerCase();
        const isGoogleHost = host === 'accounts.google.com' || host === 'google.com' || host.endsWith('.google.com');
        const stealthCode = `(() => {
            try {
                if (typeof Navigator !== 'undefined' && Navigator.prototype) {
                    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => undefined, configurable: true });
                }
                if (typeof navigator !== 'undefined') {
                    Object.defineProperty(navigator, 'webdriver', { get: () => undefined, configurable: true });
                }
            } catch (_) {}
            ${isGoogleHost ? `
            try {
                const ffUa = ${JSON.stringify(GOOGLE_FIREFOX_UA)};
                if (typeof Navigator !== 'undefined' && Navigator.prototype) {
                    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ffUa, configurable: true });
                    Object.defineProperty(Navigator.prototype, 'appVersion', { get: () => '5.0 (Windows)', configurable: true });
                    Object.defineProperty(Navigator.prototype, 'vendor', { get: () => '', configurable: true });
                    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined, configurable: true });
                }
            } catch (_) {}` : ''}
        })();`;
        webFrame.executeJavaScript(stealthCode, true).catch(() => {});

        // Clean Cosmetic Banner Hiding (Zero global variable stubs)
        const isProtectedAuth = host === 'accounts.google.com' ||
            host === 'consent.google.com' ||
            host === 'consent.youtube.com' ||
            host === 'gds.google.com' ||
            host === 'myaccount.google.com' ||
            host === 'accounts.youtube.com' ||
            host === 'gstatic.com' ||
            host.endsWith('.gstatic.com');
        if (!isProtectedAuth) {
            let shieldEnabled = true;
            try {
                shieldEnabled = ipcRenderer.sendSync('adblocker:is-enabled-sync') !== false;
            } catch (_) {}
            if (shieldEnabled) {
                try {
                    if (typeof webFrame.insertCSS === 'function') {
                        webFrame.insertCSS(`
                            .adsbygoogle,
                            ins.adsbygoogle,
                            [id^="div-gpt-ad"],
                            [class*="ad-banner"],
                            [class*="banner-ad"],
                            img[src*="banner" i]:not([src*="ytimg.com"]):not([src*="ggpht.com"]),
                            img[src*="advert" i]:not([src*="ytimg.com"]):not([src*="ggpht.com"]) {
                                display: none !important;
                                visibility: hidden !important;
                                height: 0 !important;
                                pointer-events: none !important;
                            }
                        `);
                    }
                } catch (_) {}
                const bannerObserverScript = `(() => {
                    if (window.__noraBannerCssObserverInstalled) return;
                    window.__noraBannerCssObserverInstalled = true;
                    const SEL = '.adsbygoogle, ins.adsbygoogle, [id^="div-gpt-ad"], [class*="ad-banner"], [class*="banner-ad"], img[src*="banner" i], img[src*="advert" i]';
                    const hideEl = (el) => {
                        try {
                            if (el.tagName === 'IMG') {
                                const s = String(el.getAttribute('src') || '');
                                if (/ytimg\\.com|ggpht\\.com/i.test(s)) return;
                            }
                            el.style.setProperty('display', 'none', 'important');
                            el.style.setProperty('visibility', 'hidden', 'important');
                            el.style.setProperty('height', '0', 'important');
                            el.style.setProperty('pointer-events', 'none', 'important');
                        } catch (_) {}
                    };
                    const sweep = (root = document) => {
                        try {
                            if (root && typeof root.querySelectorAll === 'function') {
                                root.querySelectorAll(SEL).forEach(hideEl);
                            }
                        } catch (_) {}
                    };
                    const start = () => {
                        sweep(document);
                        if (!document.body) return;
                        new MutationObserver((muts) => {
                            for (const m of muts) {
                                for (const n of m.addedNodes) {
                                    if (n && n.nodeType === 1) {
                                        if (n.matches && n.matches(SEL)) hideEl(n);
                                        sweep(n);
                                    }
                                }
                            }
                        }).observe(document.body, { childList: true, subtree: true });
                    };
                    if (document.readyState === 'loading') {
                        document.addEventListener('DOMContentLoaded', start, { once: true });
                    } else {
                        start();
                    }
                })();`;
                webFrame.executeJavaScript(bannerObserverScript, true).catch(() => {});
            }
        }
    }
} catch (_) {}

// ==========================================
// NORA BROWSER - INTERNAL VIEW PRELOAD BRIDGE
// ==========================================

if (window.location.protocol === 'nora:' || window.location.protocol === 'file:') {
    const pageAPI = {
        // Navigation & Tab launching
        openUrl: (url, newTab = false) => ipcRenderer.invoke('newtab:open-url', url, newTab),
        searchGoogle: (query) => ipcRenderer.invoke('newtab:search', query),

        // History
        getHistory: () => ipcRenderer.invoke('history:get-all'),
        searchHistory: (query) => ipcRenderer.invoke('history:search', query),
        deleteHistory: (id) => ipcRenderer.invoke('history:delete', id),
        clearHistory: () => ipcRenderer.invoke('history:clear'),

        // Bookmarks
        getBookmarks: () => ipcRenderer.invoke('bookmarks:get-all'),
        searchBookmarks: (query) => ipcRenderer.invoke('bookmarks:search', query),
        addBookmark: (url, title, folder) => ipcRenderer.invoke('bookmarks:add', url, title, folder),
        updateBookmark: (id, updates) => ipcRenderer.invoke('bookmarks:update', id, updates),
        deleteBookmark: (id) => ipcRenderer.invoke('bookmarks:delete', id),
        clearBookmarks: () => ipcRenderer.invoke('bookmarks:clear'),

        // Downloads
        getDownloads: () => ipcRenderer.invoke('downloads:get-all'),
        openDownloadFolder: () => ipcRenderer.invoke('downloads:open-folder'),
        openDownloadedFile: (id) => ipcRenderer.invoke('downloads:open-file', id),
        clearDownloads: () => ipcRenderer.invoke('downloads:clear'),
        setDownloadPath: (newPath) => ipcRenderer.invoke('downloads:set-path', newPath),

        // Settings (Universal)
        getSettings: () => ipcRenderer.invoke('settings:get-all'),
        getSetting: (key) => ipcRenderer.invoke('settings:get', key),
        setSetting: (key, val) => ipcRenderer.invoke('settings:set', key, val),
        resetSettings: () => ipcRenderer.invoke('settings:reset'),
        onSettingsChanged: (callback) => {
            ipcRenderer.on('settings:changed', (event, key, val, all) => callback(key, val, all));
        },

        // New Tab Specifics
        getShortcuts: () => ipcRenderer.invoke('newtab:get-shortcuts'),
        saveShortcuts: (shortcuts) => ipcRenderer.invoke('newtab:save-shortcuts', shortcuts),
        getClosedTabs: () => ipcRenderer.invoke('newtab:get-closed-tabs'),
        restoreClosedTab: (url) => ipcRenderer.invoke('newtab:restore-closed-tab', url),
        clearClosedTabs: () => ipcRenderer.invoke('newtab:clear-closed-tabs'),
        getHomeCustomization: () => ipcRenderer.invoke('home:get-customization'),
        saveHomeCustomization: (patch) => ipcRenderer.invoke('home:save-customization', patch),
        saveHomeWallpaper: (payload) => ipcRenderer.invoke('home:save-wallpaper', payload),
        resetHomeCustomization: () => ipcRenderer.invoke('home:reset-customization'),
        onHomeCustomizationUpdated: (callback) => {
            ipcRenderer.on('home:customization-updated', (_, data) => callback(data));
        },

        // PLAN B: Personalization Studio APIs
        // Module 1: Appearance Studio
        getAllThemes: () => ipcRenderer.invoke('themes:get-all'),
        getThemePresets: () => ipcRenderer.invoke('themes:get-presets'),
        getCustomThemes: () => ipcRenderer.invoke('themes:get-custom'),
        applyTheme: (id) => ipcRenderer.invoke('themes:apply', id),
        saveCustomTheme: (data) => ipcRenderer.invoke('themes:save-custom', data),
        renameCustomTheme: (id, name) => ipcRenderer.invoke('themes:rename-custom', id, name),
        deleteCustomTheme: (id) => ipcRenderer.invoke('themes:delete-custom', id),
        exportTheme: (id) => ipcRenderer.invoke('themes:export', id),
        importTheme: (json) => ipcRenderer.invoke('themes:import', json),
        restoreDefaultTheme: () => ipcRenderer.invoke('themes:reset-default'),

        // Module 2: Toolbar Designer
        getToolbarLayout: () => ipcRenderer.invoke('toolbar:get-layout'),
        setToolbarLayout: (layout) => ipcRenderer.invoke('toolbar:set-layout', layout),
        resetToolbarLayout: () => ipcRenderer.invoke('toolbar:reset-default'),

        // Module 3: Sidebar Designer
        getSidebarConfig: () => ipcRenderer.invoke('sidebar:get-config'),
        setSidebarConfig: (config) => ipcRenderer.invoke('sidebar:set-config', config),
        resetSidebarConfig: () => ipcRenderer.invoke('sidebar:reset-default'),

        // Module 4: Tab Customizer
        getTabsConfig: () => ipcRenderer.invoke('tab-custom:get-config'),
        setTabsConfig: (config) => ipcRenderer.invoke('tab-custom:set-config', config),
        resetTabsConfig: () => ipcRenderer.invoke('tab-custom:reset-default'),

        // Module 5: New Tab Customizer
        getNewTabConfig: () => ipcRenderer.invoke('newtab:get-full-config'),
        setNewTabConfig: (config) => ipcRenderer.invoke('newtab:set-full-config', config),
        resetNewTabConfig: () => ipcRenderer.invoke('newtab:reset-config'),
        getRecentHistory: () => ipcRenderer.invoke('newtab:get-recent-history'),

        // Module 6: Shortcuts
        getAllShortcuts: () => ipcRenderer.invoke('shortcuts:get-all'),
        updateShortcut: (id, str) => ipcRenderer.invoke('shortcuts:update', id, str),
        validateShortcut: (str) => ipcRenderer.invoke('shortcuts:validate', str),
        detectShortcutConflict: (id, str) => ipcRenderer.invoke('shortcuts:detect-conflict', id, str),
        resetShortcuts: () => ipcRenderer.invoke('shortcuts:reset-defaults'),
        exportShortcuts: () => ipcRenderer.invoke('shortcuts:export'),
        importShortcuts: (data) => ipcRenderer.invoke('shortcuts:import', data),
        setShortcutRecording: (isRecording) => ipcRenderer.invoke('shortcuts:set-recording', Boolean(isRecording)),

        // Module 8: Backups
        createBackup: (label) => ipcRenderer.invoke('backup:create', label),
        listBackups: () => ipcRenderer.invoke('backup:list'),
        restoreBackup: (input) => ipcRenderer.invoke('backup:restore', input),
        exportSettingsFile: () => ipcRenderer.invoke('backup:export-settings'),

        // PLAN C: Advanced Browsing Experience APIs
        // Tab Groups & Controls
        createTabGroup: (name, color) => ipcRenderer.invoke('tabs:create-group', name, color),
        getTabGroups: () => ipcRenderer.invoke('tabs:get-groups'),
        updateTabGroup: (id, updates) => ipcRenderer.invoke('tabs:update-group', id, updates),
        deleteTabGroup: (id) => ipcRenderer.invoke('tabs:delete-group', id),
        pinTab: (tabId) => ipcRenderer.invoke('tabs:pin', tabId),
        unpinTab: (tabId) => ipcRenderer.invoke('tabs:unpin', tabId),
        lockTab: (tabId) => ipcRenderer.invoke('tabs:lock', tabId),
        unlockTab: (tabId) => ipcRenderer.invoke('tabs:unlock', tabId),
        setTabMuted: (tabId, isMuted) => ipcRenderer.invoke('tabs:set-muted', tabId, isMuted),
        discardTab: (tabId) => ipcRenderer.invoke('tabs:discard', tabId),
        searchTabs: (query) => ipcRenderer.invoke('tabs:search', query),
        restoreLastClosedTab: () => ipcRenderer.invoke('tabs:restore-last-closed'),
        getRecentlyClosedTabs: () => ipcRenderer.invoke('tabs:get-recently-closed'),

        // Split Screen
        enableSplitScreen: (primaryId, secondaryId, orientation, ratio) => ipcRenderer.invoke('split:enable', primaryId, secondaryId, orientation, ratio),
        disableSplitScreen: () => ipcRenderer.invoke('split:disable'),
        setSplitRatio: (ratio) => ipcRenderer.invoke('split:set-ratio', ratio),
        setSplitOrientation: (orientation) => ipcRenderer.invoke('split:set-orientation', orientation),
        swapSplitPanels: () => ipcRenderer.invoke('split:swap'),
        getSplitState: () => ipcRenderer.invoke('split:get-state'),

        // Workspaces
        getAllWorkspaces: () => ipcRenderer.invoke('workspaces:get-all'),
        getActiveWorkspace: () => ipcRenderer.invoke('workspaces:get-active'),
        createWorkspace: (data) => ipcRenderer.invoke('workspaces:create', data),
        updateWorkspace: (id, updates) => ipcRenderer.invoke('workspaces:update', id, updates),
        deleteWorkspace: (id) => ipcRenderer.invoke('workspaces:delete', id),
        switchWorkspace: (id) => ipcRenderer.invoke('workspaces:switch', id),

        // Advanced Sessions & Crash Recovery
        saveNamedSession: (name, notes) => ipcRenderer.invoke('session:save-named', name, notes),
        getNamedSessions: () => ipcRenderer.invoke('session:get-named'),
        loadNamedSession: (name) => ipcRenderer.invoke('session:load-named', name),
        deleteNamedSession: (name) => ipcRenderer.invoke('session:delete-named', name),
        exportSession: (filePath, name) => ipcRenderer.invoke('session:export', filePath, name),
        importSession: (filePath) => ipcRenderer.invoke('session:import', filePath),
        checkCrashRecovery: () => ipcRenderer.invoke('session:check-crash-recovery'),
        restoreCrashRecovery: () => ipcRenderer.invoke('session:restore-crash-recovery'),

        // Advanced Search System
        getSearchEngines: () => ipcRenderer.invoke('search:get-engines'),
        getActiveSearchEngine: () => ipcRenderer.invoke('search:get-active'),
        setSearchEngine: (id) => ipcRenderer.invoke('search:set-engine', id),
        addCustomSearchEngine: (data) => ipcRenderer.invoke('search:add-custom', data),
        deleteCustomSearchEngine: (id) => ipcRenderer.invoke('search:delete-custom', id),
        getSearchSuggestions: (query) => ipcRenderer.invoke('search:get-suggestions', query),
        getSearchHistory: () => ipcRenderer.invoke('search:get-history'),
        clearSearchHistory: () => ipcRenderer.invoke('search:clear-history'),
        deleteSearchHistoryItem: (term) => ipcRenderer.invoke('search:delete-history-item', term),

        // Page Experience
        findInPage: (text, options, tabId) => ipcRenderer.invoke('view:find-in-page', text, options, tabId),
        stopFindInPage: (action, tabId) => ipcRenderer.invoke('view:stop-find', action, tabId),
        zoomIn: (tabId) => ipcRenderer.invoke('view:zoom-in', tabId),
        zoomOut: (tabId) => ipcRenderer.invoke('view:zoom-out', tabId),
        zoomReset: (tabId) => ipcRenderer.invoke('view:zoom-reset', tabId),
        getZoom: (tabId) => ipcRenderer.invoke('view:get-zoom', tabId),
        setZoom: (level, tabId) => ipcRenderer.invoke('view:set-zoom', level, tabId),
        openDevTools: (tabId) => ipcRenderer.invoke('view:open-devtools', tabId),
        printPage: (tabId) => ipcRenderer.invoke('view:print', tabId),
        savePage: (filePath, tabId) => ipcRenderer.invoke('view:save-page', filePath, tabId),
        extractReaderContent: (tabId) => ipcRenderer.invoke('view:extract-reader', tabId),
        togglePiP: (tabId) => ipcRenderer.invoke('view:toggle-pip', tabId),

        // Reading List
        getReadingList: (filter) => ipcRenderer.invoke('reading-list:get-all', filter),
        addReadingListItem: (item) => ipcRenderer.invoke('reading-list:add', item),
        removeReadingListItem: (id) => ipcRenderer.invoke('reading-list:remove', id),
        toggleReadingListStatus: (id) => ipcRenderer.invoke('reading-list:toggle-status', id),
        searchReadingList: (query) => ipcRenderer.invoke('reading-list:search', query),
        clearReadingList: () => ipcRenderer.invoke('reading-list:clear'),

        // Media Controls
        getAllMedia: () => ipcRenderer.invoke('media:get-all'),
        toggleMediaMute: (tabId) => ipcRenderer.invoke('media:toggle-mute', tabId),
        toggleMediaPiP: (tabId) => ipcRenderer.invoke('media:toggle-pip', tabId),

        // PLAN D: Privacy, Security & Productivity
        getPrivacySettings: () => ipcRenderer.invoke('privacy:get-settings'),
        updatePrivacySettings: (updates) => ipcRenderer.invoke('privacy:update-settings', updates),
        getPrivacyStats: () => ipcRenderer.invoke('privacy:get-stats'),
        getSiteShield: (host) => ipcRenderer.invoke('privacy:get-site-shield', host),
        setSiteShield: (host, enabled) => ipcRenderer.invoke('privacy:set-site-shield', host, enabled),
        clearBrowsingData: (options) => ipcRenderer.invoke('privacy:clear-browsing-data', options),
        createPrivateTab: (url) => ipcRenderer.invoke('privacy:create-private-tab', url),
        getCookies: (filter) => ipcRenderer.invoke('cookies:get-all', filter),
        getCookiesByDomain: (query) => ipcRenderer.invoke('cookies:get-by-domain', query),
        removeCookie: (url, name) => ipcRenderer.invoke('cookies:remove', url, name),
        removeCookiesForDomain: (domain) => ipcRenderer.invoke('cookies:remove-domain', domain),
        clearAllCookies: () => ipcRenderer.invoke('cookies:clear-all'),

        getCertInfo: (tabId) => ipcRenderer.invoke('security:get-cert-info', tabId),
        checkUrlSafety: (url) => ipcRenderer.invoke('security:check-url', url),
        getSecurityEvents: (limit) => ipcRenderer.invoke('security:get-events', limit),
        clearSecurityEvents: () => ipcRenderer.invoke('security:clear-events'),
        runSecurityDiagnostics: () => ipcRenderer.invoke('security:run-diagnostics'),
        allowPopupDomain: (domain) => ipcRenderer.invoke('security:allow-popup', domain),

        getPasswordStatus: () => ipcRenderer.invoke('passwords:get-status'),
        setupMasterPassword: (pass) => ipcRenderer.invoke('passwords:setup-master', pass),
        unlockPasswordVault: (pass) => ipcRenderer.invoke('passwords:unlock', pass),
        lockPasswordVault: () => ipcRenderer.invoke('passwords:lock'),
        changeMasterPassword: (oldP, newP) => ipcRenderer.invoke('passwords:change-master', oldP, newP),
        getPasswordAccounts: (query) => ipcRenderer.invoke('passwords:get-accounts', query),
        getPasswordAccount: (id) => ipcRenderer.invoke('passwords:get-password', id),
        addPasswordAccount: (data) => ipcRenderer.invoke('passwords:add-account', data),
        updatePasswordAccount: (id, updates) => ipcRenderer.invoke('passwords:update-account', id, updates),
        deletePasswordAccount: (id) => ipcRenderer.invoke('passwords:delete-account', id),
        generatePassword: (opts) => ipcRenderer.invoke('passwords:generate', opts),
        getAutofillCredentials: (url) => ipcRenderer.invoke('passwords:get-autofill', url),
        exportPasswords: (pass, fmt) => ipcRenderer.invoke('passwords:export', pass, fmt),
        importPasswords: (pass, data, fmt) => ipcRenderer.invoke('passwords:import', pass, data, fmt),

        getNotes: (query, tag) => ipcRenderer.invoke('notes:get-all', query, tag),
        getNote: (id) => ipcRenderer.invoke('notes:get', id),
        createNote: (data) => ipcRenderer.invoke('notes:create', data),
        updateNote: (id, updates) => ipcRenderer.invoke('notes:update', id, updates),
        deleteNote: (id) => ipcRenderer.invoke('notes:delete', id),
        toggleNotePin: (id) => ipcRenderer.invoke('notes:toggle-pin', id),
        getQuickNote: () => ipcRenderer.invoke('notes:get-quicknote'),
        setQuickNote: (content) => ipcRenderer.invoke('notes:set-quicknote', content),

        getCollections: () => ipcRenderer.invoke('collections:get-all'),
        getCollection: (id) => ipcRenderer.invoke('collections:get', id),
        createCollection: (data) => ipcRenderer.invoke('collections:create', data),
        updateCollection: (id, updates) => ipcRenderer.invoke('collections:update', id, updates),
        deleteCollection: (id) => ipcRenderer.invoke('collections:delete', id),
        addItemToCollection: (colId, item) => ipcRenderer.invoke('collections:add-item', colId, item),
        removeItemFromCollection: (colId, itemId) => ipcRenderer.invoke('collections:remove-item', colId, itemId),
        openCollection: (colId) => ipcRenderer.invoke('collections:open-all', colId),

        toggleFocusMode: () => ipcRenderer.invoke('productivity:toggle-focus'),
        getFocusMode: () => ipcRenderer.invoke('productivity:get-focus'),
        captureScreenshot: (options) => ipcRenderer.invoke('productivity:capture-screenshot', options),
        saveWebPage: (format) => ipcRenderer.invoke('productivity:save-page', format),
        formatClipboard: (fmt, data) => ipcRenderer.invoke('productivity:format-clipboard', fmt, data),
        getProductivityDashboard: () => ipcRenderer.invoke('productivity:get-dashboard'),

        getPerformanceMetrics: () => ipcRenderer.invoke('performance:get-metrics'),
        toggleAdBlocker: () => ipcRenderer.invoke('adblocker:toggle'),
        getAdBlockerStats: () => ipcRenderer.invoke('adblocker:get-stats'),
        openUiPanel: (panelName) => ipcRenderer.invoke('ui:open-panel', panelName),
        onAdBlockerStatsUpdated: (callback) => {
            ipcRenderer.on('adblocker:stats-updated', (_, stats) => callback(stats));
        },
        getStorageUsage: () => ipcRenderer.invoke('performance:get-storage'),
        getErrorLogs: (limit) => ipcRenderer.invoke('performance:get-logs', limit),
        clearErrorLogs: () => ipcRenderer.invoke('performance:clear-logs'),
        getCrashReports: () => ipcRenderer.invoke('performance:get-crashes'),

        createSelectiveBackup: (label, components) => ipcRenderer.invoke('backup:create-selective', label, components),
        createVaultBackup: (masterPass) => ipcRenderer.invoke('backup:create-vault-backup', masterPass),

        // PLAN E: Production & Advanced APIs
        getAllExtensions: () => ipcRenderer.invoke('extensions:get-all'),
        getExtension: (id) => ipcRenderer.invoke('extensions:get', id),
        loadExtension: (path) => ipcRenderer.invoke('extensions:load', path),
        enableExtension: (id) => ipcRenderer.invoke('extensions:enable', id),
        disableExtension: (id) => ipcRenderer.invoke('extensions:disable', id),
        removeExtension: (id) => ipcRenderer.invoke('extensions:remove', id),

        detectPwa: (tabId) => ipcRenderer.invoke('pwa:detect', tabId),
        installPwa: (details) => ipcRenderer.invoke('pwa:install', details),
        getAllPwas: () => ipcRenderer.invoke('pwa:get-all'),
        launchPwa: (id) => ipcRenderer.invoke('pwa:launch', id),
        uninstallPwa: (id) => ipcRenderer.invoke('pwa:uninstall', id),

        getDownloadDashboard: (filters) => ipcRenderer.invoke('downloads:get-dashboard', filters),
        scheduleDownload: (data) => ipcRenderer.invoke('downloads:schedule', data),
        getScheduledDownloads: () => ipcRenderer.invoke('downloads:get-scheduled'),
        cancelScheduledDownload: (id) => ipcRenderer.invoke('downloads:cancel-scheduled', id),
        retryDownload: (id) => ipcRenderer.invoke('downloads:retry', id),

        getWindowsSystemInfo: () => ipcRenderer.invoke('windows:get-system-info'),
        setDefaultBrowser: () => ipcRenderer.invoke('windows:set-default-browser'),
        setWindowsStartup: (openAtLogin) => ipcRenderer.invoke('windows:set-startup', openAtLogin),
        showWindowsNotification: (details) => ipcRenderer.invoke('windows:show-notification', details),

        checkForUpdates: () => ipcRenderer.invoke('updates:check'),
        getUpdateHistory: () => ipcRenderer.invoke('updates:get-history'),
        getRollbackGuide: () => ipcRenderer.invoke('updates:get-rollback-guide'),
        downloadUpdatePackage: (version, url) => ipcRenderer.invoke('updates:download', version, url),
        applyUpdatePackage: (pkgPath) => ipcRenderer.invoke('updates:apply', pkgPath),
        relaunchApplication: () => ipcRenderer.invoke('updates:relaunch'),

        getStartupBenchmark: () => ipcRenderer.invoke('optimizer:get-benchmark'),
        trimMemory: () => ipcRenderer.invoke('optimizer:trim-memory'),
        getPerformanceConfig: () => ipcRenderer.invoke('optimizer:get-config'),
        setPerformanceConfig: (cfg) => ipcRenderer.invoke('optimizer:set-config', cfg),

        askAI: (question, pageContext) => ipcRenderer.invoke('ai:ask', question, pageContext),
        getAIConversation: () => ipcRenderer.invoke('ai:get-conversation'),
        clearAIConversation: () => ipcRenderer.invoke('ai:clear-conversation'),
        noraSearchWeb: (query, category = 'all', page = 1) => ipcRenderer.invoke('search:web-query', query, category, page),
        noraSearchAiAnswer: (query, snippets, history, mainQuery, options) => ipcRenderer.invoke('search:ai-summary', query, snippets, history, mainQuery, options),
        speakNeural: (text, options) => ipcRenderer.invoke('nora:speak-neural', text, options),
        getOmniboxSuggestions: (query) => ipcRenderer.invoke('search:trending-and-suggest', query),
        removeHistoryUrl: (url) => ipcRenderer.invoke('history:remove-url', url),
        helpGetSystemInfo: () => ipcRenderer.invoke('help:get-system-info'),
        helpCaptureScreenshot: () => ipcRenderer.invoke('help:capture-screenshot'),
        helpSaveReport: (reportText) => ipcRenderer.invoke('help:save-report', reportText),
        helpClearCache: () => ipcRenderer.invoke('help:clear-cache'),
        helpResetBounds: () => ipcRenderer.invoke('help:reset-bounds'),
        helpExportDiagnostic: () => ipcRenderer.invoke('help:export-diagnostic'),
        helpOpenExternal: (url) => ipcRenderer.invoke('help:open-external', url)
    };

    // Expose both noraPage and noraNewTab
    contextBridge.exposeInMainWorld('noraPage', pageAPI);
    contextBridge.exposeInMainWorld('noraNewTab', pageAPI);
} else if (/^https?:$/i.test(window.location.protocol)) {
    const initWebsiteAuthHelpers = async () => {
        const currentHost = (window.location.hostname || '').toLowerCase();
        const isGoogleAuthHost = currentHost === 'accounts.google.com' ||
            currentHost === 'consent.google.com' ||
            currentHost === 'consent.youtube.com' ||
            currentHost === 'gds.google.com' ||
            currentHost === 'myaccount.google.com' ||
            currentHost === 'accounts.youtube.com';

        const findLoginFields = (root = document) => {
            const passInput = root.querySelector('input[type="password"]');
            if (!passInput) return null;
            const form = passInput.form || root;
            const userInput = form.querySelector('input[type="email"], input[type="text"][name*="user" i], input[type="text"][name*="email" i], input[type="text"][name*="login" i], input[autocomplete="username"], input[type="text"]');
            return { passInput, userInput, form };
        };

        const setNativeVal = (el, val) => {
            if (!el || val === undefined || val === null) return;
            try { el.focus(); } catch (_) {}
            try {
                const proto = el.tagName === 'TEXTAREA'
                    ? window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype
                    : window.HTMLInputElement && window.HTMLInputElement.prototype;
                const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
                if (setter) setter.call(el, val);
                else el.value = val;
            } catch (_) {
                el.value = val;
            }
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        };

        const realClick = (el) => {
            if (!el) return false;
            try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
            try { el.focus(); } catch (_) {}
            try {
                el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, view: window }));
                el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
                el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, view: window }));
                el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
            } catch (_) {}
            try { el.click(); } catch (_) {}
            return true;
        };

        const isEmailOrLoginInput = (el) => {
            if (!el || el.tagName !== 'INPUT' || el.readOnly || el.disabled) return false;
            const type = (el.getAttribute('type') || 'text').toLowerCase();
            if (['password', 'hidden', 'checkbox', 'radio', 'submit', 'button', 'file', 'search'].includes(type)) return false;
            if (type === 'email') return true;
            const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
            if (ac.includes('email') || ac === 'username') return true;
            const hint = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''} ${el.getAttribute('aria-label') || ''}`.toLowerCase();
            return /(e-?mail|identifier|login|username|account)/i.test(hint);
        };

        let emailSuggestEl = null;
        let hideSuggestTimer = null;
        let promptDismissedForPage = false;

        const removeEmailSuggestion = () => {
            if (emailSuggestEl && emailSuggestEl.parentNode) {
                emailSuggestEl.parentNode.removeChild(emailSuggestEl);
            }
            emailSuggestEl = null;
        };

        const isVisibleEl = (el) => {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            const cs = window.getComputedStyle(el);
            return r.width > 16 && r.height > 10 && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
        };

        const findBestEmailInput = () => {
            const inputs = Array.from(document.querySelectorAll('input'));
            return inputs.find(el => isVisibleEl(el) && isEmailOrLoginInput(el)) || null;
        };

        const findGoogleSignInTrigger = () => {
            const candidates = Array.from(document.querySelectorAll('a, button, [role="button"], input[type="button"], input[type="submit"]'));
            return candidates.find((el) => {
                if (!isVisibleEl(el)) return false;
                if (el.closest('#nora-floating-account-prompt')) return false;
                const txt = `${el.innerText || el.value || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('href') || ''}`.toLowerCase();
                return /(continue with google|sign in with google|sign up with google|log in with google|accounts\.google\.com)/i.test(txt);
            }) || null;
        };

        const findGenericSignInTrigger = () => {
            const candidates = Array.from(document.querySelectorAll('a, button, [role="button"]'));
            return candidates.find((el) => {
                if (!isVisibleEl(el)) return false;
                if (el.closest('#nora-floating-account-prompt')) return false;
                const txt = (el.innerText || el.getAttribute('aria-label') || '').trim();
                const href = (el.getAttribute('href') || '').toLowerCase();
                return /^(sign in|log in|login|continue|sign up)$/i.test(txt) || /\/(login|signin|ServiceLogin)\b/i.test(href);
            }) || null;
        };

        const findGoogleAccountTile = (email) => {
            const lowerEmail = String(email || '').trim().toLowerCase();
            if (!lowerEmail) return null;
            const direct = document.querySelector(`[data-identifier="${lowerEmail}" i], [data-email="${lowerEmail}" i]`);
            if (direct && isVisibleEl(direct)) return direct;

            const clickables = Array.from(document.querySelectorAll('[role="link"], [role="button"], li, div[data-authuser], a, button'));
            return clickables.find((el) => {
                if (!isVisibleEl(el) || el.closest('#nora-floating-account-prompt')) return false;
                const txt = (el.innerText || '').toLowerCase();
                if (!txt.includes(lowerEmail) || txt.length > 260) return false;
                return el.getAttribute('role') === 'link' || el.getAttribute('role') === 'button' || el.tagName === 'LI' || el.tagName === 'BUTTON' || el.tagName === 'A' || el.hasAttribute('data-authuser') || el.hasAttribute('jsaction');
            }) || null;
        };

        const findGoogleConsentActionBtn = () => {
            const buttons = Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"], input[type="button"]'));
            const preferredOrder = [
                /^(continue|allow|accept|i agree|yes, i'?m in|confirm)$/i,
                /^(next|sign in)$/i
            ];
            for (const pattern of preferredOrder) {
                const hit = buttons.find((el) => {
                    if (!isVisibleEl(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
                    if (el.closest('#nora-floating-account-prompt')) return false;
                    const label = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim();
                    if (/^(cancel|back|skip|learn more|manage|create account|forgot)/i.test(label)) return false;
                    return pattern.test(label);
                });
                if (hit) return hit;
            }
            return null;
        };

        const findFormContinueButton = (formEl) => {
            const root = formEl || document;
            const btns = Array.from(root.querySelectorAll('button[type="submit"], input[type="submit"], button, [role="button"]'));
            return btns.find((el) => {
                if (!isVisibleEl(el) || el.disabled || el.closest('#nora-floating-account-prompt')) return false;
                if (el.type === 'submit') return true;
                const txt = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim();
                return /^(sign in|log in|continue|next|submit|create account|sign up)$/i.test(txt);
            }) || null;
        };

        const isLoginOrSignupPage = () => {
            if (isGoogleAuthHost) return true;
            if (document.querySelector('input[type="password"]')) return true;
            if (findBestEmailInput()) return true;
            const urlSignal = /\/(login|signin|sign-in|signup|sign-up|register|auth|oauth|identifier)\b/i.test(window.location.href);
            return urlSignal && Boolean(findGoogleSignInTrigger() || findBestEmailInput() || findGenericSignInTrigger());
        };

        const applyNoraOneClickContinue = async (account, targetInput = null) => {
            // (b) Google Account Chooser & OAuth Consent Screen automation
            if (isGoogleAuthHost) {
                const emailInput = (targetInput && isEmailOrLoginInput(targetInput)) ? targetInput : findBestEmailInput();
                if (emailInput) {
                    setNativeVal(emailInput, account.email);
                    const nextBtn = findGoogleConsentActionBtn() || findFormContinueButton(emailInput.form);
                    if (nextBtn) realClick(nextBtn);
                    return { ok: true, msg: `Continuing with ${account.email}...` };
                }

                const tile = findGoogleAccountTile(account.email);
                if (tile) {
                    realClick(tile);
                    const followBtn = findGoogleConsentActionBtn();
                    if (followBtn) realClick(followBtn);
                    return { ok: true, msg: `Selected ${account.email}...` };
                }

                const consentBtn = findGoogleConsentActionBtn();
                if (consentBtn) {
                    const label = (consentBtn.innerText || consentBtn.value || 'Continue').trim();
                    realClick(consentBtn);
                    return { ok: true, msg: `Clicked "${label}"...` };
                }
            }

            // (a) Standard website login / signup autofill + submit
            const emailInput = (targetInput && isEmailOrLoginInput(targetInput)) ? targetInput : findBestEmailInput();
            const passInput = Array.from(document.querySelectorAll('input[type="password"]')).find(isVisibleEl) || null;
            const vaultRes = await ipcRenderer.invoke('vault:autofill-query', window.location.href).catch(() => null);
            const creds = (vaultRes && vaultRes.ok && Array.isArray(vaultRes.credentials)) ? vaultRes.credentials : [];
            const matchedCred = creds.find(c => String(c.username || '').toLowerCase() === account.email.toLowerCase()) || creds[0] || null;

            if (emailInput) {
                const chosenUser = (matchedCred && matchedCred.username) || account.email;
                setNativeVal(emailInput, chosenUser);

                if (passInput && matchedCred && matchedCred.password) {
                    setNativeVal(passInput, matchedCred.password);
                    const submitBtn = findFormContinueButton(passInput.form || emailInput.form);
                    if (submitBtn) {
                        realClick(submitBtn);
                    } else if (passInput.form && typeof passInput.form.requestSubmit === 'function') {
                        try { passInput.form.requestSubmit(); } catch (_) {}
                    }
                    return { ok: true, msg: `Signing in as ${chosenUser}...` };
                }

                if (passInput) {
                    try { passInput.focus(); } catch (_) {}
                    return { ok: true, msg: `Filled ${chosenUser} — enter password to finish` };
                }

                const nextBtn = findFormContinueButton(emailInput.form);
                if (nextBtn) {
                    realClick(nextBtn);
                    return { ok: true, msg: `Filled ${chosenUser} & continuing...` };
                }
                return { ok: true, msg: `Filled ${chosenUser}` };
            }

            if (passInput && matchedCred && matchedCred.password) {
                setNativeVal(passInput, matchedCred.password);
                const submitBtn = findFormContinueButton(passInput.form);
                if (submitBtn) realClick(submitBtn);
                return { ok: true, msg: 'Filled saved password & signing in...' };
            }

            // (c) General page without visible email input yet: click "Continue with Google" or "Sign in"
            const googleTrigger = findGoogleSignInTrigger();
            if (googleTrigger) {
                realClick(googleTrigger);
                return { ok: true, msg: 'Opening Google Sign-In...' };
            }

            const genericSignIn = findGenericSignInTrigger();
            if (genericSignIn) {
                realClick(genericSignIn);
                return { ok: true, msg: 'Opening Sign-In...' };
            }

            return { ok: false, msg: 'No login input or sign-in button found on this view' };
        };

        const showNoraNativeAccountPrompt = async (focusedInput = null, forceShow = false) => {
            if (promptDismissedForPage && !forceShow) return;
            if (emailSuggestEl && !forceShow) return;

            const status = await ipcRenderer.invoke('nora-auth:status').catch(() => null);
            const account = status && status.signedIn && status.account ? status.account : null;
            if (!account || !account.email) return;

            if (!focusedInput && !forceShow && !isLoginOrSignupPage()) return;
            if (isGoogleAuthHost && !findBestEmailInput() && !findGoogleAccountTile(account.email) && !findGoogleConsentActionBtn()) {
                return;
            }

            removeEmailSuggestion();

            if (!document.getElementById('nora-onetap-spin-style')) {
                const spinStyle = document.createElement('style');
                spinStyle.id = 'nora-onetap-spin-style';
                spinStyle.textContent = '@keyframes noraOneTapSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}';
                (document.head || document.documentElement).appendChild(spinStyle);
            }

            const displayHost = (window.location.hostname || 'this site').replace(/^www\./i, '');
            const displayName = (account.name && account.name.trim())
                ? account.name.trim()
                : (account.givenName && account.givenName.trim())
                    ? account.givenName.trim()
                    : account.email.split('@')[0];
            const firstName = (account.givenName && account.givenName.trim())
                ? account.givenName.trim()
                : displayName.split(/\s+/)[0];
            const avatarLetter = (displayName.charAt(0) || account.email.charAt(0) || 'N').toUpperCase();

            const card = document.createElement('div');
            card.id = 'nora-floating-account-prompt';
            card.style.cssText = [
                'position:fixed',
                'top:14px',
                'left:auto',
                'right:14px',
                'width:min(340px, calc(100vw - 24px))',
                'max-width:calc(100vw - 24px)',
                'box-sizing:border-box',
                'overflow:hidden',
                'z-index:2147483647',
                'padding:14px 16px 15px',
                'border-radius:14px',
                'border:1px solid rgba(56,189,248,0.35)',
                'background:linear-gradient(180deg,#0f172a 0%,#1e293b 100%)',
                'box-shadow:0 18px 42px rgba(0,0,0,0.65), 0 0 20px rgba(56,189,248,0.12)',
                'color:#f8fafc',
                'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
                'pointer-events:auto'
            ].join(';');

            const header = document.createElement('div');
            header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:11px;border-bottom:1px solid rgba(148,163,184,0.16);margin-bottom:12px;';

            const brandWrap = document.createElement('div');
            brandWrap.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:0;flex:1;';
            const wolfIconWrap = document.createElement('span');
            wolfIconWrap.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.35);flex-shrink:0;';
            wolfIconWrap.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l3.5 4.2L12 6l3.5 1.2L19 3l1 6.5L17.5 14 12 21l-5.5-7L4 9.5 5 3z"/><circle cx="9.2" cy="11.2" r="0.9" fill="#38bdf8"/><circle cx="14.8" cy="11.2" r="0.9" fill="#38bdf8"/></svg>';

            const brand = document.createElement('div');
            brand.style.cssText = 'font-size:12.5px;font-weight:600;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
            brand.textContent = `Sign in to ${displayHost} with NORA`;
            brandWrap.appendChild(wolfIconWrap);
            brandWrap.appendChild(brand);

            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.textContent = '×';
            closeBtn.title = 'Close';
            closeBtn.style.cssText = 'background:transparent;border:none;color:#94a3b8;font-size:18px;line-height:1;cursor:pointer;padding:2px 5px;border-radius:6px;flex-shrink:0;';
            closeBtn.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                promptDismissedForPage = true;
                removeEmailSuggestion();
            });
            header.appendChild(brandWrap);
            header.appendChild(closeBtn);

            const accountRow = document.createElement('div');
            accountRow.style.cssText = 'display:flex;align-items:center;gap:11px;margin-bottom:13px;';
            if (account.picture) {
                const pic = document.createElement('img');
                pic.src = account.picture;
                pic.alt = displayName;
                pic.style.cssText = 'width:38px;height:38px;border-radius:50%;object-fit:cover;border:1px solid rgba(148,163,184,0.35);flex-shrink:0;';
                accountRow.appendChild(pic);
            } else {
                const avatar = document.createElement('div');
                avatar.style.cssText = 'width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#2563eb,#0ea5e9);color:#ffffff;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;';
                avatar.textContent = avatarLetter;
                accountRow.appendChild(avatar);
            }
            const accountMeta = document.createElement('div');
            accountMeta.style.cssText = 'min-width:0;flex:1;';
            const nameEl = document.createElement('div');
            nameEl.style.cssText = 'font-size:13.5px;font-weight:600;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
            nameEl.textContent = displayName;
            const emailEl = document.createElement('div');
            emailEl.style.cssText = 'font-size:12px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
            emailEl.textContent = account.email;
            accountMeta.appendChild(nameEl);
            accountMeta.appendChild(emailEl);
            accountRow.appendChild(accountMeta);

            const actionBtn = document.createElement('button');
            actionBtn.type = 'button';
            actionBtn.textContent = `Continue as ${firstName}`;
            actionBtn.style.cssText = [
                'width:100%',
                'padding:10px 14px',
                'border-radius:999px',
                'border:none',
                'background:#1a73e8',
                'color:#ffffff',
                'font-size:13px',
                'font-weight:600',
                'cursor:pointer',
                'display:flex',
                'align-items:center',
                'justify-content:center',
                'gap:8px',
                'transition:background 0.15s ease'
            ].join(';');

            const subNote = document.createElement('div');
            subNote.style.cssText = 'margin-top:9px;font-size:11px;line-height:1.4;color:#94a3b8;text-align:left;';
            subNote.textContent = 'To continue, NORA will fill your account details or sign in on this site.';

            actionBtn.addEventListener('mousedown', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
            });
            actionBtn.addEventListener('click', async (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                actionBtn.disabled = true;
                actionBtn.style.opacity = '0.92';
                actionBtn.style.cursor = 'wait';
                actionBtn.innerHTML = '<span style="width:13px;height:13px;border:2px solid rgba(255,255,255,0.35);border-top-color:#ffffff;border-radius:50%;display:inline-block;animation:noraOneTapSpin 0.7s linear infinite;"></span><span>Verifying...</span>';
                const result = await applyNoraOneClickContinue(account, focusedInput);
                if (result && result.ok) {
                    actionBtn.style.background = '#16a34a';
                    actionBtn.style.cursor = 'default';
                    actionBtn.innerHTML = '<span>✓ Signed in</span>';
                    subNote.style.color = '#86efac';
                    subNote.textContent = result.msg || `Signed in as ${account.email}`;
                    removeEmailSuggestion();
                } else {
                    actionBtn.disabled = false;
                    actionBtn.style.opacity = '1';
                    actionBtn.style.cursor = 'pointer';
                    actionBtn.style.background = '#1a73e8';
                    actionBtn.textContent = `Continue as ${firstName}`;
                    subNote.style.color = '#fca5a5';
                    subNote.textContent = (result && result.msg) || 'Focus an email field and try again';
                }
            });

            card.appendChild(header);
            card.appendChild(accountRow);
            card.appendChild(actionBtn);
            card.appendChild(subNote);
            document.documentElement.appendChild(card);
            emailSuggestEl = card;
        };

        // Trigger prompt cleanly on login/signup pages and whenever email/login inputs receive focus
        showNoraNativeAccountPrompt(null, false);
        setTimeout(() => { showNoraNativeAccountPrompt(null, false); }, 150);
        setTimeout(() => { showNoraNativeAccountPrompt(null, false); }, 800);

        // Exposed for browser-UI / IPC trigger (1-Click Sign-In from NORA menu / toolbar)
        window.showNoraNativeAccountPrompt = showNoraNativeAccountPrompt;
        window.showChromeStyleAccountPrompt = showNoraNativeAccountPrompt;
        window.__noraTriggerOneTap = async () => {
            try { await showNoraNativeAccountPrompt(null, true); } catch (_) {}
        };
        window.__noraIsOneTapVisible = () => Boolean(document.getElementById('nora-floating-account-prompt'));

        document.addEventListener('focusin', (e) => {
            clearTimeout(hideSuggestTimer);
            const target = e.target;
            if (isEmailOrLoginInput(target)) {
                showNoraNativeAccountPrompt(target, true);
            }
        }, true);

        document.addEventListener('input', (e) => {
            if (e.target && isEmailOrLoginInput(e.target) && e.target.value && e.target.value.trim().length > 0 && !isGoogleAuthHost) {
                hideSuggestTimer = setTimeout(removeEmailSuggestion, 500);
            }
        }, true);

        try {
            const fields = findLoginFields();
            if (fields) {
                const res = await ipcRenderer.invoke('vault:autofill-query', window.location.href).catch(() => null);
                if (res && res.ok && Array.isArray(res.credentials) && res.credentials.length > 0) {
                    const cred = res.credentials[0];
                    if (fields.userInput && !fields.userInput.value) setNativeVal(fields.userInput, cred.username);
                    if (fields.passInput && !fields.passInput.value) setNativeVal(fields.passInput, cred.password);
                }
            }
        } catch (_) {}

        let lastSent = '';
        const reportSubmission = () => {
            const fields = findLoginFields();
            if (!fields || !fields.passInput || !fields.passInput.value) return;
            const username = fields.userInput ? fields.userInput.value.trim() : '';
            const password = fields.passInput.value;
            if (!username || !password) return;
            const sig = `${window.location.origin}::${username}::${password.length}`;
            if (sig === lastSent) return;
            lastSent = sig;
            ipcRenderer.send('vault:login-submitted', {
                url: window.location.href,
                title: document.title || window.location.hostname,
                username,
                password
            });
        };

        document.addEventListener('submit', reportSubmission, true);
    };

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', initWebsiteAuthHelpers);
    } else {
        initWebsiteAuthHelpers();
    }

    // Track explicit Ctrl/Cmd+Click or Middle-Click so only intentional new-tab gestures spawn tabs
    // Never mutate links or intercept clicks on Google Auth/Consent screens so Cancel & Continue always fire cleanly
    const isGoogleAuthPage = (() => {
        const h = (window.location.hostname || '').toLowerCase();
        return h === 'accounts.google.com' || h === 'consent.google.com' || h === 'consent.youtube.com' || h === 'gds.google.com' || h === 'myaccount.google.com';
    })();
    const notifyNewTabGesture = () => {
        try {
            ipcRenderer.send('view:newtab-gesture');
        } catch (_) {}
    };
    const notifyUserClickGesture = () => {
        try {
            ipcRenderer.send('view:user-click-gesture');
        } catch (_) {}
    };
    window.addEventListener('click', (e) => {
        if (!e.isTrusted) return;
        const interactive = e.target && e.target.closest ? e.target.closest('a[href], button, [role="button"], input[type="submit"]') : null;
        if (interactive && e.button === 0) {
            notifyUserClickGesture();
        }
        if (isGoogleAuthPage) return;
        const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!link) return;
        if (link.hasAttribute('ping')) link.removeAttribute('ping');
        if (e.ctrlKey || e.metaKey) {
            notifyNewTabGesture();
        } else if (e.button === 0 && link.getAttribute('target') === '_blank') {
            link.removeAttribute('target');
        }
    }, true);
    window.addEventListener('auxclick', (e) => {
        if (!isGoogleAuthPage && e.isTrusted && e.button === 1 && e.target && e.target.closest && e.target.closest('a[href]')) {
            notifyNewTabGesture();
        }
    }, true);
}
