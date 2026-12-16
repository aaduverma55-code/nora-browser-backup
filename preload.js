const { contextBridge, ipcRenderer, webFrame } = require('electron');

try {
    if (webFrame && typeof webFrame.executeJavaScript === 'function') {
        webFrame.executeJavaScript(`(() => {
            try {
                if (typeof Navigator !== 'undefined' && Navigator.prototype) {
                    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => undefined, configurable: true });
                }
            } catch (_) {}
        })();`, true).catch(() => {});
    }
} catch (_) {}

// ==========================================
// NORA BROWSER - PRELOAD BRIDGE
// ==========================================

contextBridge.exposeInMainWorld('noraAPI', {
    // Window Controls
    minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
    maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
    closeWindow: () => ipcRenderer.invoke('window:close'),
    openNewWindow: () => ipcRenderer.invoke('window:open-new'),
    openNothingWindow: (url = 'nora://newtab') => ipcRenderer.invoke('window:open-nothing', url),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onWindowStateChanged: (callback) => {
        ipcRenderer.on('window:state-changed', (event, state) => callback(state));
    },
    onHtmlFullscreenChanged: (callback) => {
        ipcRenderer.on('html-fullscreen-changed', (event, isFs) => callback(Boolean(isFs)));
    },

    // View Layout
    setViewBounds: (bounds) => ipcRenderer.invoke('view:set-bounds', bounds),
    // Overlay control
    setOverlay: (isOpen) => ipcRenderer.invoke('overlay:set', isOpen),
    setOverlayState: (isOpen) => ipcRenderer.invoke('overlay:set', isOpen),

    // Tabs
    getAllTabs: () => ipcRenderer.invoke('tabs:get-all'),
    getActiveTab: () => ipcRenderer.invoke('tabs:get-active'),
    createTab: (url) => ipcRenderer.invoke('tabs:create', url),
    closeTab: (id) => ipcRenderer.invoke('tabs:close', id),
    switchTab: (id) => ipcRenderer.invoke('tabs:switch', id),
    duplicateTab: (id) => ipcRenderer.invoke('tabs:duplicate', id),
    onTabUpdated: (callback) => {
        ipcRenderer.on('tab:updated', (event, tab) => callback(tab));
    },
    onTabCreated: (callback) => {
        ipcRenderer.on('tab:created', (event, tab) => callback(tab));
    },
    onTabClosed: (callback) => {
        ipcRenderer.on('tab:closed', (event, id) => callback(id));
    },
    onTabSwitched: (callback) => {
        ipcRenderer.on('tab:switched', (event, tab) => callback(tab));
    },

    // Navigation
    goBack: () => ipcRenderer.invoke('navigation:back'),
    goForward: () => ipcRenderer.invoke('navigation:forward'),
    reload: () => ipcRenderer.invoke('navigation:reload'),
    hardReload: () => ipcRenderer.invoke('navigation:hard-reload'),
    stop: () => ipcRenderer.invoke('navigation:stop'),
    navigate: (url) => ipcRenderer.invoke('navigation:navigate', url),
    getNavigationStatus: () => ipcRenderer.invoke('navigation:status'),
    onNavigationStatus: (callback) => {
        ipcRenderer.on('navigation:status-changed', (event, status) => callback(status));
    },

    // Bookmarks
    getAllBookmarks: () => ipcRenderer.invoke('bookmarks:get-all'),
    searchBookmarks: (query) => ipcRenderer.invoke('bookmarks:search', query),
    addBookmark: (url, title, folder) => ipcRenderer.invoke('bookmarks:add', url, title, folder),
    updateBookmark: (id, updates) => ipcRenderer.invoke('bookmarks:update', id, updates),
    deleteBookmark: (id) => ipcRenderer.invoke('bookmarks:delete', id),
    clearBookmarks: () => ipcRenderer.invoke('bookmarks:clear'),

    // History
    getAllHistory: () => ipcRenderer.invoke('history:get-all'),
    searchHistory: (query) => ipcRenderer.invoke('history:search', query),
    deleteHistory: (id) => ipcRenderer.invoke('history:delete', id),
    clearHistory: () => ipcRenderer.invoke('history:clear'),

    // Downloads
    getAllDownloads: () => ipcRenderer.invoke('downloads:get-all'),
    openDownloadFolder: () => ipcRenderer.invoke('downloads:open-folder'),
    openDownloadedFile: (id) => ipcRenderer.invoke('downloads:open-file', id),
    clearDownloads: () => ipcRenderer.invoke('downloads:clear'),
    setDownloadPath: (newPath) => ipcRenderer.invoke('downloads:set-path', newPath),

    // Settings
    getAllSettings: () => ipcRenderer.invoke('settings:get-all'),
    getSetting: (key) => ipcRenderer.invoke('settings:get', key),
    setSetting: (key, value) => ipcRenderer.invoke('settings:set', key, value),
    resetSettings: () => ipcRenderer.invoke('settings:reset'),
    onSettingsChanged: (callback) => {
        ipcRenderer.on('settings:changed', (event, key, value, all) => callback(key, value, all));
    },
    onShortcutTriggered: (callback) => {
        ipcRenderer.on('shortcut:triggered', (_, payload) => callback(payload));
    },

    // PLAN B: Personalization Studio APIs
    // Module 1: Themes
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

    // External
    openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),

    // Status preview
    onStatusMessage: (callback) => {
        ipcRenderer.on('status:message', (event, msg) => callback(msg));
    },

    // ==========================================
    // PLAN C: ADVANCED BROWSING EXPERIENCE APIs
    // ==========================================

    // 1. Tab Groups & Advanced Tab Controls
    createTabGroup: (name, color) => ipcRenderer.invoke('tabs:create-group', name, color),
    getTabGroups: () => ipcRenderer.invoke('tabs:get-groups'),
    updateTabGroup: (id, updates) => ipcRenderer.invoke('tabs:update-group', id, updates),
    deleteTabGroup: (id) => ipcRenderer.invoke('tabs:delete-group', id),
    addTabToGroup: (tabId, groupId) => ipcRenderer.invoke('tabs:add-to-group', tabId, groupId),
    removeTabFromGroup: (tabId) => ipcRenderer.invoke('tabs:remove-from-group', tabId),
    toggleGroupCollapse: (groupId) => ipcRenderer.invoke('tabs:toggle-group-collapse', groupId),
    pinTab: (tabId) => ipcRenderer.invoke('tabs:pin', tabId),
    unpinTab: (tabId) => ipcRenderer.invoke('tabs:unpin', tabId),
    lockTab: (tabId) => ipcRenderer.invoke('tabs:lock', tabId),
    unlockTab: (tabId) => ipcRenderer.invoke('tabs:unlock', tabId),
    setTabMuted: (tabId, isMuted) => ipcRenderer.invoke('tabs:set-muted', tabId, isMuted),
    discardTab: (tabId) => ipcRenderer.invoke('tabs:discard', tabId),
    undiscardTab: (tabId) => ipcRenderer.invoke('tabs:undiscard', tabId),
    searchTabs: (query) => ipcRenderer.invoke('tabs:search', query),
    reorderTab: (tabId, targetIndex) => ipcRenderer.invoke('tabs:reorder', tabId, targetIndex),
    restoreLastClosedTab: () => ipcRenderer.invoke('tabs:restore-last-closed'),
    getRecentlyClosedTabs: () => ipcRenderer.invoke('tabs:get-recently-closed'),

    // 2. Split Screen
    enableSplitScreen: (primaryId, secondaryId, orientation, ratio) => ipcRenderer.invoke('split:enable', primaryId, secondaryId, orientation, ratio),
    disableSplitScreen: () => ipcRenderer.invoke('split:disable'),
    setSplitRatio: (ratio) => ipcRenderer.invoke('split:set-ratio', ratio),
    setSplitOrientation: (orientation) => ipcRenderer.invoke('split:set-orientation', orientation),
    swapSplitPanels: () => ipcRenderer.invoke('split:swap'),
    getSplitState: () => ipcRenderer.invoke('split:get-state'),
    onSplitChanged: (callback) => {
        ipcRenderer.on('split:changed', (event, state) => callback(state));
    },
    onSplitFocusChanged: (callback) => {
        ipcRenderer.on('split:focus-changed', (event, data) => callback(data));
    },

    // 3. Workspaces
    getAllWorkspaces: () => ipcRenderer.invoke('workspaces:get-all'),
    getActiveWorkspace: () => ipcRenderer.invoke('workspaces:get-active'),
    createWorkspace: (data) => ipcRenderer.invoke('workspaces:create', data),
    updateWorkspace: (id, updates) => ipcRenderer.invoke('workspaces:update', id, updates),
    deleteWorkspace: (id) => ipcRenderer.invoke('workspaces:delete', id),
    switchWorkspace: (id) => ipcRenderer.invoke('workspaces:switch', id),
    onWorkspaceSwitched: (callback) => {
        ipcRenderer.on('workspace:switched', (event, ws) => callback(ws));
    },

    // 4. Advanced Sessions & Crash Recovery
    saveNamedSession: (name, notes) => ipcRenderer.invoke('session:save-named', name, notes),
    getNamedSessions: () => ipcRenderer.invoke('session:get-named'),
    loadNamedSession: (name) => ipcRenderer.invoke('session:load-named', name),
    deleteNamedSession: (name) => ipcRenderer.invoke('session:delete-named', name),
    exportSession: (filePath, name) => ipcRenderer.invoke('session:export', filePath, name),
    importSession: (filePath) => ipcRenderer.invoke('session:import', filePath),
    checkCrashRecovery: () => ipcRenderer.invoke('session:check-crash-recovery'),
    restoreCrashRecovery: () => ipcRenderer.invoke('session:restore-crash-recovery'),

    // 5. Advanced Search System
    getSearchEngines: () => ipcRenderer.invoke('search:get-engines'),
    getActiveSearchEngine: () => ipcRenderer.invoke('search:get-active'),
    setSearchEngine: (id) => ipcRenderer.invoke('search:set-engine', id),
    addCustomSearchEngine: (data) => ipcRenderer.invoke('search:add-custom', data),
    deleteCustomSearchEngine: (id) => ipcRenderer.invoke('search:delete-custom', id),
    getSearchSuggestions: (query) => ipcRenderer.invoke('search:get-suggestions', query),
    getSearchHistory: () => ipcRenderer.invoke('search:get-history'),
    clearSearchHistory: () => ipcRenderer.invoke('search:clear-history'),
    deleteSearchHistoryItem: (term) => ipcRenderer.invoke('search:delete-history-item', term),

    // 6. Page Experience (Find, Zoom, DevTools, Print, Save, Reader, PiP)
    findInPage: (text, options, tabId) => ipcRenderer.invoke('view:find-in-page', text, options, tabId),
    stopFindInPage: (action, tabId) => ipcRenderer.invoke('view:stop-find', action, tabId),
    onFindResult: (callback) => {
        ipcRenderer.on('find:result', (event, res) => callback(res));
    },
    zoomIn: (tabId) => ipcRenderer.invoke('zoom:in', tabId),
    zoomOut: (tabId) => ipcRenderer.invoke('zoom:out', tabId),
    zoomReset: (tabId) => ipcRenderer.invoke('zoom:reset', tabId),
    getZoom: (tabId) => ipcRenderer.invoke('zoom:get', tabId),
    setZoom: (level, tabId) => ipcRenderer.invoke('zoom:set', level, tabId),
    openDevTools: (tabId) => ipcRenderer.invoke('view:open-devtools', tabId),
    printPage: (tabId) => ipcRenderer.invoke('view:print', tabId),
    savePage: (filePath, tabId) => ipcRenderer.invoke('view:save-page', filePath, tabId),
    extractReaderContent: (tabId) => ipcRenderer.invoke('view:extract-reader', tabId),
    togglePiP: (tabId) => ipcRenderer.invoke('view:toggle-pip', tabId),

    // 7. Reading List
    getReadingList: (filter) => ipcRenderer.invoke('reading-list:get-all', filter),
    addReadingListItem: (item) => ipcRenderer.invoke('reading-list:add', item),
    removeReadingListItem: (id) => ipcRenderer.invoke('reading-list:remove', id),
    toggleReadingListStatus: (id) => ipcRenderer.invoke('reading-list:toggle-status', id),
    searchReadingList: (query) => ipcRenderer.invoke('reading-list:search', query),
    clearReadingList: () => ipcRenderer.invoke('reading-list:clear'),

    // 8. Media Controls
    getAllMedia: () => ipcRenderer.invoke('media:get-all'),
    toggleMediaMute: (tabId) => ipcRenderer.invoke('media:toggle-mute', tabId),
    toggleMediaPiP: (tabId) => ipcRenderer.invoke('media:toggle-pip', tabId),

    // ==========================================
    // PLAN D: PRIVACY, SECURITY & PRODUCTIVITY
    // ==========================================

    // 1. Privacy Center & Cookies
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

    // 2. Security Center
    getCertInfo: (tabId) => ipcRenderer.invoke('security:get-cert-info', tabId),
    checkUrlSafety: (url) => ipcRenderer.invoke('security:check-url', url),
    getSecurityEvents: (limit) => ipcRenderer.invoke('security:get-events', limit),
    clearSecurityEvents: () => ipcRenderer.invoke('security:clear-events'),
    runSecurityDiagnostics: () => ipcRenderer.invoke('security:run-diagnostics'),
    allowPopupDomain: (domain) => ipcRenderer.invoke('security:allow-popup', domain),
    getAllPermissions: () => ipcRenderer.invoke('permissions:get-all'),
    setPermission: (perm, allowed) => ipcRenderer.invoke('permissions:set', perm, allowed),
    resetPermissions: () => ipcRenderer.invoke('permissions:reset'),
    getOriginPermission: (origin, perm) => ipcRenderer.invoke('permissions:get-origin', origin, perm),
    setOriginPermission: (origin, perm, state) => ipcRenderer.invoke('permissions:set-origin', origin, perm, state),

    // 3. Password Manager
    getPasswordStatus: () => ipcRenderer.invoke('passwords:get-status'),
    setupMasterPassword: (pass) => ipcRenderer.invoke('passwords:setup-master', pass),
    unlockPasswordVault: (pass) => ipcRenderer.invoke('passwords:unlock', pass),
    lockPasswordVault: () => ipcRenderer.invoke('passwords:lock'),
    changeMasterPassword: (oldP, newP) => ipcRenderer.invoke('passwords:change-master', oldP, newP),
    getPasswordAccounts: (query) => ipcRenderer.invoke('passwords:get-accounts', query),
    getPasswordAccount: (id) => ipcRenderer.invoke('passwords:get-password', id),
    addPasswordAccount: (data) => ipcRenderer.invoke('passwords:add-account', data),
    upsertPasswordAccount: (data) => ipcRenderer.invoke('passwords:upsert-account', data),
    onVaultPromptSave: (callback) => {
        ipcRenderer.on('vault:prompt-save', (_, data) => callback(data));
    },
    updatePasswordAccount: (id, updates) => ipcRenderer.invoke('passwords:update-account', id, updates),
    deletePasswordAccount: (id) => ipcRenderer.invoke('passwords:delete-account', id),
    generatePassword: (opts) => ipcRenderer.invoke('passwords:generate', opts),
    getAutofillCredentials: (url) => ipcRenderer.invoke('passwords:get-autofill', url),
    exportPasswords: (pass, fmt) => ipcRenderer.invoke('passwords:export', pass, fmt),
    importPasswords: (pass, data, fmt) => ipcRenderer.invoke('passwords:import', pass, data, fmt),

    // 4. Download Security Controls
    pauseDownload: (id) => ipcRenderer.invoke('downloads:pause', id),
    resumeDownload: (id) => ipcRenderer.invoke('downloads:resume', id),
    showDownloadInFolder: (id) => ipcRenderer.invoke('downloads:show-in-folder', id),

    // 5. Productivity Workspace & Notes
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

    // 6. Performance Monitor
    getPerformanceMetrics: () => ipcRenderer.invoke('performance:get-metrics'),
    getStorageUsage: () => ipcRenderer.invoke('performance:get-storage'),
    getErrorLogs: (limit) => ipcRenderer.invoke('performance:get-logs', limit),
    clearErrorLogs: () => ipcRenderer.invoke('performance:clear-logs'),
    getCrashReports: () => ipcRenderer.invoke('performance:get-crashes'),

    // 7. Enhanced Backup & Vault Recovery
    createSelectiveBackup: (label, components) => ipcRenderer.invoke('backup:create-selective', label, components),
    createVaultBackup: (masterPass) => ipcRenderer.invoke('backup:create-vault-backup', masterPass),

    // ==========================================
    // PLAN E: ADVANCED FEATURES & PRODUCTION
    // ==========================================

    // 1. Chromium Extensions
    getAllExtensions: () => ipcRenderer.invoke('extensions:get-all'),
    getExtension: (id) => ipcRenderer.invoke('extensions:get', id),
    loadExtension: (path) => ipcRenderer.invoke('extensions:load', path),
    enableExtension: (id) => ipcRenderer.invoke('extensions:enable', id),
    disableExtension: (id) => ipcRenderer.invoke('extensions:disable', id),
    removeExtension: (id) => ipcRenderer.invoke('extensions:remove', id),

    // 2. Progressive Web Apps (PWA)
    detectPwa: (tabId) => ipcRenderer.invoke('pwa:detect', tabId),
    installPwa: (details) => ipcRenderer.invoke('pwa:install', details),
    getAllPwas: () => ipcRenderer.invoke('pwa:get-all'),
    launchPwa: (id) => ipcRenderer.invoke('pwa:launch', id),
    uninstallPwa: (id) => ipcRenderer.invoke('pwa:uninstall', id),

    // 3. Advanced Downloads
    getDownloadDashboard: (filters) => ipcRenderer.invoke('downloads:get-dashboard', filters),
    scheduleDownload: (data) => ipcRenderer.invoke('downloads:schedule', data),
    getScheduledDownloads: () => ipcRenderer.invoke('downloads:get-scheduled'),
    cancelScheduledDownload: (id) => ipcRenderer.invoke('downloads:cancel-scheduled', id),
    retryDownload: (id) => ipcRenderer.invoke('downloads:retry', id),

    // 4. Windows Integration
    getWindowsSystemInfo: () => ipcRenderer.invoke('windows:get-system-info'),
    setDefaultBrowser: () => ipcRenderer.invoke('windows:set-default-browser'),
    setWindowsStartup: (openAtLogin) => ipcRenderer.invoke('windows:set-startup', openAtLogin),
    showWindowsNotification: (details) => ipcRenderer.invoke('windows:show-notification', details),

    // 5. Updates
    checkForUpdates: () => ipcRenderer.invoke('updates:check'),
    getPendingUpdate: () => ipcRenderer.invoke('updates:get-pending'),
    installGitHubUpdate: (info) => ipcRenderer.invoke('updates:install-github', info),
    getUpdateHistory: () => ipcRenderer.invoke('updates:get-history'),
    getRollbackGuide: () => ipcRenderer.invoke('updates:get-rollback-guide'),
    downloadUpdatePackage: (version, url) => ipcRenderer.invoke('updates:download', version, url),
    applyUpdatePackage: (pkgPath) => ipcRenderer.invoke('updates:apply', pkgPath),
    relaunchApplication: () => ipcRenderer.invoke('updates:relaunch'),
    onUpdateAvailable: (callback) => {
        ipcRenderer.on('updates:available', (_, data) => callback(data));
    },
    onUpdateProgress: (callback) => {
        ipcRenderer.on('updates:progress', (_, data) => callback(data));
    },

    // 6. Extensions Actions & Popups
    getActiveExtensionActions: () => ipcRenderer.invoke('extensions:get-active-actions'),
    getExtensionPopupUrl: (id) => ipcRenderer.invoke('extensions:get-popup-url', id),
    executeExtensionAction: (id) => ipcRenderer.invoke('extensions:execute-action', id),

    // 7. Performance Optimizer
    getStartupBenchmark: () => ipcRenderer.invoke('optimizer:get-benchmark'),
    trimMemory: () => ipcRenderer.invoke('optimizer:trim-memory'),
    getPerformanceConfig: () => ipcRenderer.invoke('optimizer:get-config'),
    setPerformanceConfig: (cfg) => ipcRenderer.invoke('optimizer:set-config', cfg),

    // 8. AI Assistant & Ask NORA
    askAI: (question, pageContext) => ipcRenderer.invoke('ai:ask', question, pageContext),
    getAIConversation: () => ipcRenderer.invoke('ai:get-conversation'),
    clearAIConversation: () => ipcRenderer.invoke('ai:clear-conversation'),
    configureAI: (config) => ipcRenderer.invoke('ai:configure', config),
    getAIStatus: () => ipcRenderer.invoke('ai:get-status'),
    askNora: (prompt, pageContext, requestId, userId, sessionId, tabId) => ipcRenderer.invoke('nora-ai:ask', prompt, pageContext, requestId, userId, sessionId, tabId),
    clearNoraChat: (userId, tabId) => ipcRenderer.invoke('nora-ai:clear', userId, tabId),
    cancelNoraChat: (requestId) => ipcRenderer.invoke('nora-ai:cancel', requestId),
    getNoraAIStatus: () => ipcRenderer.invoke('nora-ai:status'),
    transcribeNoraAudio: async (audioBytes, mimeType, language) => {
        let payload = audioBytes;
        if (typeof Blob !== 'undefined' && audioBytes instanceof Blob) {
            const ab = await audioBytes.arrayBuffer();
            payload = new Uint8Array(ab);
        } else if (audioBytes instanceof ArrayBuffer) {
            payload = new Uint8Array(audioBytes);
        }
        return ipcRenderer.invoke('nora-ai:transcribe-audio', payload, mimeType, language);
    },
    extractNoraFileText: (payload) => ipcRenderer.invoke('nora-ai:extract-file-text', payload),
    copyToClipboard: (text) => ipcRenderer.invoke('clipboard:write-text', text),
    getNoraVoiceSettings: () => ipcRenderer.invoke('nora-voice:get-settings'),
    saveNoraVoiceSettings: (patch) => ipcRenderer.invoke('nora-voice:save-settings', patch),
    speakNoraNeural: (text, options) => ipcRenderer.invoke('nora:speak-neural', text, options),
    triggerOneTapSignIn: () => ipcRenderer.invoke('nora:trigger-one-tap-signin'),
    cancelNoraTts: () => ipcRenderer.invoke('nora:tts-cancel'),
    stopNoraTts: () => ipcRenderer.invoke('nora:tts:stop'),
    stopNoraAudio: () => ipcRenderer.invoke('nora:stop-audio'),
    ttsSpeakLocal: (text, options) => ipcRenderer.invoke('nora:tts-speak-local', text, options),
    getNoraChatState: () => ipcRenderer.invoke('nora-chat:get-state'),
    setNoraUser: (payload) => ipcRenderer.invoke('nora-chat:set-user', payload),
    switchNoraUser: (userId) => ipcRenderer.invoke('nora-chat:switch-user', userId),
    listNoraSessions: (userId) => ipcRenderer.invoke('nora-chat:list-sessions', userId),
    getNoraSession: (userId, sessionId, tabId) => ipcRenderer.invoke('nora-chat:get-session', userId, sessionId, tabId),
    newNoraSession: (userId, title, tabId) => ipcRenderer.invoke('nora-chat:new-session', userId, title, tabId),
    recordNoraExchange: (userId, sessionId, userText, assistantText) => ipcRenderer.invoke('nora-chat:record-exchange', userId, sessionId, userText, assistantText),
    renameNoraSession: (userId, sessionId, newTitle) => ipcRenderer.invoke('nora-chat:rename-session', userId, sessionId, newTitle),
    togglePinNoraSession: (userId, sessionId) => ipcRenderer.invoke('nora-chat:toggle-pin', userId, sessionId),
    deleteNoraSession: (userId, sessionId) => ipcRenderer.invoke('nora-chat:delete-session', userId, sessionId),
    verifyNoraOwner: (passcode) => ipcRenderer.invoke('nora-chat:verify-owner', passcode),
    getNoraAdminOverview: () => ipcRenderer.invoke('nora-chat:admin-overview'),
    getNoraAdminUserSessions: (userId) => ipcRenderer.invoke('nora-chat:admin-user-sessions', userId),
    getNoraAdminSessionDetail: (userId, sessionId) => ipcRenderer.invoke('nora-chat:admin-session-detail', userId, sessionId),
    onNoraSearchStatus: (callback) => {
        ipcRenderer.on('nora-ai:search-status', (_, data) => callback(data));
    },
    onNoraStreamChunk: (callback) => {
        ipcRenderer.on('nora-ai:stream-chunk', (_, data) => callback(data));
    },
    onNoraStreamDone: (callback) => {
        ipcRenderer.on('nora-ai:stream-done', (_, data) => callback(data));
    },
    onNoraStreamError: (callback) => {
        ipcRenderer.on('nora-ai:stream-error', (_, data) => callback(data));
    },
    setRightPanelWidth: (width) => ipcRenderer.invoke('view:set-right-panel', width),
    scrollActivePage: (direction) => ipcRenderer.invoke('view:scroll', direction),
    getActiveTabContext: (options) => ipcRenderer.invoke('view:get-active-context', options),
    getHomeCustomization: () => ipcRenderer.invoke('home:get-customization'),
    saveHomeCustomization: (patch) => ipcRenderer.invoke('home:save-customization', patch),
    saveHomeWallpaper: (payload) => ipcRenderer.invoke('home:save-wallpaper', payload),
    resetHomeCustomization: () => ipcRenderer.invoke('home:reset-customization'),
    onHomeCustomizationUpdated: (callback) => {
        ipcRenderer.on('home:customization-updated', (_, data) => callback(data));
    },

    // 8b. Built-in Ad & Tracker Blocker
    toggleAdBlocker: () => ipcRenderer.invoke('adblocker:toggle'),
    setAdBlockerEnabled: (enabled) => ipcRenderer.invoke('adblocker:set-enabled', enabled),
    getAdBlockerStats: () => ipcRenderer.invoke('adblocker:get-stats'),
    onAdBlockerStatsUpdated: (callback) => {
        ipcRenderer.on('adblocker:stats-updated', (_, stats) => callback(stats));
    },

    // 9. Real VPN System
    getVpnStatus: () => ipcRenderer.invoke('vpn:get-status'),
    getVpnConfig: () => ipcRenderer.invoke('vpn:get-config'),
    saveVpnConfig: (config) => ipcRenderer.invoke('vpn:save-config', config),
    connectVpn: () => ipcRenderer.invoke('vpn:connect'),
    resolveVpnNode: (serverIdOrCountry) => ipcRenderer.invoke('vpn:resolve-node', serverIdOrCountry),
    prewarmVpn: (serverIdOrCountry) => ipcRenderer.invoke('vpn:prewarm', serverIdOrCountry),
    disconnectVpn: () => ipcRenderer.invoke('vpn:disconnect'),
    testVpnConnection: (host, port) => ipcRenderer.invoke('vpn:test-connection', host, port),
    verifyVpnProvider: (targetIp) => ipcRenderer.invoke('vpn:verify-provider', targetIp),
    getVpnClientPublicKey: () => ipcRenderer.invoke('vpn:get-client-public-key'),
    listVpnServers: (filter) => ipcRenderer.invoke('vpn:list-servers', filter),
    registerVpnPeer: (serverId, clientPublicKey) => ipcRenderer.invoke('vpn:register-peer', serverId, clientPublicKey),
    adminVpnLogin: (username, password) => ipcRenderer.invoke('vpn:admin-login', username, password),
    adminVpnGetServers: () => ipcRenderer.invoke('vpn:admin-get-servers'),
    adminVpnAddServer: (data) => ipcRenderer.invoke('vpn:admin-add-server', data),
    adminVpnUpdateServer: (id, data) => ipcRenderer.invoke('vpn:admin-update-server', id, data),
    adminVpnDeleteServer: (id) => ipcRenderer.invoke('vpn:admin-delete-server', id),

    // 10. NORA Google OAuth Account
    getNoraAuthStatus: () => ipcRenderer.invoke('nora-auth:status'),
    signInNoraWithGoogle: () => ipcRenderer.invoke('nora-auth:signin'),
    signUpNoraWithGoogle: () => ipcRenderer.invoke('nora-auth:signup'),
    signInNoraLocal: (payload) => ipcRenderer.invoke('nora-auth:local-signin', payload),
    signOutNora: () => ipcRenderer.invoke('nora-auth:signout'),
    switchNoraAccount: (email) => ipcRenderer.invoke('nora-auth:switch-account', email),
    removeNoraAccount: (email) => ipcRenderer.invoke('nora-auth:remove-account', email),
    saveNoraAuthClientId: (clientId) => ipcRenderer.invoke('nora-auth:save-client-id', clientId),
    onNoraAuthUpdated: (callback) => {
        ipcRenderer.on('nora-auth:updated', (_, status) => callback(status));
    },
    onOpenUiPanel: (callback) => {
        ipcRenderer.on('ui:open-panel', (_, panelName) => callback(panelName));
    },
    onPageContextMenuAction: (callback) => {
        ipcRenderer.on('page-context-menu:action', (_, payload) => callback(payload));
    },
    translatePage: (targetLang) => ipcRenderer.invoke('translate:page', targetLang),
    restorePageTranslation: () => ipcRenderer.invoke('translate:restore'),
    getPageTranslateState: () => ipcRenderer.invoke('translate:get-state'),
    getOmniboxSuggestions: (query) => ipcRenderer.invoke('search:trending-and-suggest', query),
    removeHistoryUrl: (url) => ipcRenderer.invoke('history:remove-url', url),
    adminVpnGetStats: () => ipcRenderer.invoke('vpn:admin-get-stats'),
    adminVpnCheckHealth: (id) => ipcRenderer.invoke('vpn:admin-check-health', id),
    helpGetSystemInfo: () => ipcRenderer.invoke('help:get-system-info'),
    helpSaveReport: (reportText) => ipcRenderer.invoke('help:save-report', reportText),
    helpClearCache: () => ipcRenderer.invoke('help:clear-cache'),
    helpOpenExternal: (url) => ipcRenderer.invoke('help:open-external', url)
});
