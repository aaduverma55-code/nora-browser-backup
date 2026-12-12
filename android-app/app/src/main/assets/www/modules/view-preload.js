const { contextBridge, ipcRenderer } = require('electron');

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
        noraSearchAiAnswer: (query, snippets, history, mainQuery) => ipcRenderer.invoke('search:ai-summary', query, snippets, history, mainQuery),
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
    // Lightweight Password Vault Auto-Fill & Login Submission Detection
    window.addEventListener('DOMContentLoaded', async () => {
        const findLoginFields = (root = document) => {
            const passInput = root.querySelector('input[type="password"]');
            if (!passInput) return null;
            const form = passInput.form || root;
            const userInput = form.querySelector('input[type="email"], input[type="text"][name*="user" i], input[type="text"][name*="email" i], input[type="text"][name*="login" i], input[autocomplete="username"], input[type="text"]');
            return { passInput, userInput, form };
        };

        const setNativeVal = (el, val) => {
            if (!el || !val) return;
            el.value = val;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        };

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
    });

    // Track explicit Ctrl/Cmd+Click or Middle-Click so only intentional new-tab gestures spawn tabs
    const notifyNewTabGesture = () => {
        try {
            ipcRenderer.send('view:newtab-gesture');
        } catch (_) {}
    };
    window.addEventListener('click', (e) => {
        if (e.isTrusted && (e.ctrlKey || e.metaKey) && e.target && e.target.closest && e.target.closest('a[href]')) {
            notifyNewTabGesture();
        }
    }, true);
    window.addEventListener('auxclick', (e) => {
        if (e.isTrusted && e.button === 1 && e.target && e.target.closest && e.target.closest('a[href]')) {
            notifyNewTabGesture();
        }
    }, true);
}
