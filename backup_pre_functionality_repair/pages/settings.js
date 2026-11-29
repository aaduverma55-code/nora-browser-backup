// =============================================================================
// NORA BROWSER — PERSONALIZATION & CUSTOMIZATION STUDIO CONTROLLER
// pages/settings.js — Plan B Complete Implementation
// =============================================================================

document.addEventListener('DOMContentLoaded', async () => {
    // --- Unified API Bridge ---
    const pageAPI = window.noraPage || window.noraNewTab || {};

    const api = {
        // Universal Settings
        getSettings: async () => (pageAPI.getSettings ? await pageAPI.getSettings() : {}),
        setSetting: async (key, val) => (pageAPI.setSetting ? await pageAPI.setSetting(key, val) : false),
        resetSettings: async () => (pageAPI.resetSettings ? await pageAPI.resetSettings() : false),

        // Appearance & Themes
        getAllThemes: async () => (pageAPI.getAllThemes ? await pageAPI.getAllThemes() : { presets: [], custom: [] }),
        applyTheme: async (id) => (pageAPI.applyTheme ? await pageAPI.applyTheme(id) : null),
        saveCustomTheme: async (data) => (pageAPI.saveCustomTheme ? await pageAPI.saveCustomTheme(data) : null),
        deleteCustomTheme: async (id) => (pageAPI.deleteCustomTheme ? await pageAPI.deleteCustomTheme(id) : false),
        exportTheme: async (id) => (pageAPI.exportTheme ? await pageAPI.exportTheme(id) : null),
        importTheme: async (json) => (pageAPI.importTheme ? await pageAPI.importTheme(json) : null),
        restoreDefaultTheme: async () => (pageAPI.restoreDefaultTheme ? await pageAPI.restoreDefaultTheme() : null),

        // Toolbar
        getToolbarLayout: async () => (pageAPI.getToolbarLayout ? await pageAPI.getToolbarLayout() : { items: [] }),
        setToolbarLayout: async (layout) => (pageAPI.setToolbarLayout ? await pageAPI.setToolbarLayout(layout) : false),
        resetToolbarLayout: async () => (pageAPI.resetToolbarLayout ? await pageAPI.resetToolbarLayout() : null),

        // Sidebar
        getSidebarConfig: async () => (pageAPI.getSidebarConfig ? await pageAPI.getSidebarConfig() : { shortcuts: [] }),
        setSidebarConfig: async (config) => (pageAPI.setSidebarConfig ? await pageAPI.setSidebarConfig(config) : false),
        resetSidebarConfig: async () => (pageAPI.resetSidebarConfig ? await pageAPI.resetSidebarConfig() : null),

        // Tabs
        getTabsConfig: async () => (pageAPI.getTabsConfig ? await pageAPI.getTabsConfig() : {}),
        setTabsConfig: async (config) => (pageAPI.setTabsConfig ? await pageAPI.setTabsConfig(config) : false),
        resetTabsConfig: async () => (pageAPI.resetTabsConfig ? await pageAPI.resetTabsConfig() : null),

        // New Tab
        getNewTabConfig: async () => (pageAPI.getNewTabConfig ? await pageAPI.getNewTabConfig() : {}),
        setNewTabConfig: async (config) => (pageAPI.setNewTabConfig ? await pageAPI.setNewTabConfig(config) : false),
        resetNewTabConfig: async () => (pageAPI.resetNewTabConfig ? await pageAPI.resetNewTabConfig() : null),

        // Shortcuts
        getAllShortcuts: async () => (pageAPI.getAllShortcuts ? await pageAPI.getAllShortcuts() : { shortcuts: [] }),
        updateShortcut: async (id, str) => (pageAPI.updateShortcut ? await pageAPI.updateShortcut(id, str) : { success: false }),
        validateShortcut: async (str) => (pageAPI.validateShortcut ? await pageAPI.validateShortcut(str) : { valid: false }),
        detectShortcutConflict: async (id, str) => (pageAPI.detectShortcutConflict ? await pageAPI.detectShortcutConflict(id, str) : { hasConflict: false }),
        resetShortcuts: async () => (pageAPI.resetShortcuts ? await pageAPI.resetShortcuts() : null),
        exportShortcuts: async () => (pageAPI.exportShortcuts ? await pageAPI.exportShortcuts() : null),
        importShortcuts: async (data) => (pageAPI.importShortcuts ? await pageAPI.importShortcuts(data) : null),

        // Profiles
        getAllProfiles: async () => (pageAPI.getAllProfiles ? await pageAPI.getAllProfiles() : { profiles: [] }),
        getActiveProfile: async () => (pageAPI.getActiveProfile ? await pageAPI.getActiveProfile() : null),
        createProfile: async (name, avatar) => (pageAPI.createProfile ? await pageAPI.createProfile(name, avatar) : null),
        deleteProfile: async (id) => (pageAPI.deleteProfile ? await pageAPI.deleteProfile(id) : false),
        switchProfile: async (id) => (pageAPI.switchProfile ? await pageAPI.switchProfile(id) : null),
        exportProfile: async (id) => (pageAPI.exportProfile ? await pageAPI.exportProfile(id) : null),

        // Backups
        createBackup: async (label) => (pageAPI.createBackup ? await pageAPI.createBackup(label) : null),
        listBackups: async () => (pageAPI.listBackups ? await pageAPI.listBackups() : []),
        restoreBackup: async (input) => (pageAPI.restoreBackup ? await pageAPI.restoreBackup(input) : null),
        exportSettingsFile: async () => (pageAPI.exportSettingsFile ? await pageAPI.exportSettingsFile() : null),

        // Downloads
        openDownloadFolder: async () => (pageAPI.openDownloadFolder ? await pageAPI.openDownloadFolder() : false)
    };

    // --- State Cache ---
    let currentSettings = await api.getSettings();

    // --- UI Elements ---
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.settings-section');
    const globalAlert = document.getElementById('global-alert');

    // Appearance Elements
    const themeChoiceBtns = document.querySelectorAll('.theme-choice-btn');
    const accentSwatches = document.getElementById('accent-swatches');
    const customAccentPicker = document.getElementById('custom-accent-picker');
    const selFontFamily = document.getElementById('sel-font-family');
    const selFontSize = document.getElementById('sel-font-size');
    const selUiDensity = document.getElementById('sel-ui-density');
    const selCornerRadius = document.getElementById('sel-corner-radius');
    const chkAnimations = document.getElementById('chk-animations');
    const themePresetsGrid = document.getElementById('theme-presets-grid');
    const btnSaveCurrentTheme = document.getElementById('btn-save-current-theme');
    const btnExportTheme = document.getElementById('btn-export-theme');
    const btnImportTheme = document.getElementById('btn-import-theme');
    const btnRestoreTheme = document.getElementById('btn-restore-theme');

    // Toolbar Elements
    const selToolbarSize = document.getElementById('sel-toolbar-size');
    const chkTbBookmarksBar = document.getElementById('chk-tb-bookmarks-bar');
    const btnResetToolbar = document.getElementById('btn-reset-toolbar');
    const toolbarItemsList = document.getElementById('toolbar-items-list');

    // Sidebar Elements
    const selSidebarPos = document.getElementById('sel-sidebar-pos');
    const numSidebarWidth = document.getElementById('num-sidebar-width');
    const chkSidebarPin = document.getElementById('chk-sidebar-pin');
    const btnResetSidebar = document.getElementById('btn-reset-sidebar');
    const sidebarShortcutsList = document.getElementById('sidebar-shortcuts-list');

    // Tab Elements
    const selTabLayout = document.getElementById('sel-tab-layout');
    const selTabShape = document.getElementById('sel-tab-shape');
    const selTabSize = document.getElementById('sel-tab-size');
    const selTabIndicator = document.getElementById('sel-tab-indicator');
    const selTabClose = document.getElementById('sel-tab-close');
    const chkTabAnimations = document.getElementById('chk-tab-animations');
    const btnResetTabs = document.getElementById('btn-reset-tabs');

    // New Tab Elements
    const selNtBg = document.getElementById('sel-nt-bg');
    const chkNtClock = document.getElementById('chk-nt-clock');
    const chkNtDate = document.getElementById('chk-nt-date');
    const chkNtShortcuts = document.getElementById('chk-nt-shortcuts');
    const chkNtRecent = document.getElementById('chk-nt-recent');
    const chkNtWeather = document.getElementById('chk-nt-weather');
    const btnResetNewTab = document.getElementById('btn-reset-newtab');

    // Shortcuts Elements
    const shortcutSearch = document.getElementById('shortcut-search');
    const shortcutsTableBody = document.getElementById('shortcuts-table-body');
    const btnExportShortcuts = document.getElementById('btn-export-shortcuts');
    const btnResetShortcuts = document.getElementById('btn-reset-shortcuts');
    const modalEditShortcut = document.getElementById('modal-edit-shortcut');
    const editShortcutActionId = document.getElementById('edit-shortcut-action-id');
    const editShortcutActionDesc = document.getElementById('edit-shortcut-action-desc');
    const inpShortcutKeys = document.getElementById('inp-shortcut-keys');
    const shortcutConflictWarning = document.getElementById('shortcut-conflict-warning');
    const btnCancelEditShortcut = document.getElementById('btn-cancel-edit-shortcut');
    const btnSaveEditShortcut = document.getElementById('btn-save-edit-shortcut');

    // Profiles Elements
    const btnAddProfile = document.getElementById('btn-add-profile');
    const profilesGrid = document.getElementById('profiles-grid');
    const modalCreateProfile = document.getElementById('modal-create-profile');
    const inpProfileName = document.getElementById('inp-profile-name');
    const avatarChoices = document.getElementById('avatar-choices');
    const btnCancelCreateProfile = document.getElementById('btn-cancel-create-profile');
    const btnSaveNewProfile = document.getElementById('btn-save-new-profile');
    let selectedAvatar = 'wolf';

    // Backup Elements
    const backupLabelInput = document.getElementById('backup-label-input');
    const btnCreateBackup = document.getElementById('btn-create-backup');
    const btnExportSettingsFile = document.getElementById('btn-export-settings-file');
    const fileImportBackup = document.getElementById('file-import-backup');
    const btnTriggerImportFile = document.getElementById('btn-trigger-import-file');
    const backupsHistoryList = document.getElementById('backups-history-list');

    // Preserved Preferences
    const selSearchEngine = document.getElementById('sel-search-engine');
    const selStartupPage = document.getElementById('sel-startup-page');
    const inpHomepage = document.getElementById('inp-homepage');
    const lblDownloadPath = document.getElementById('lbl-download-path');
    const btnOpenDownloadDir = document.getElementById('btn-open-download-dir');
    const chkAskDownload = document.getElementById('chk-ask-download');
    const chkDoNotTrack = document.getElementById('chk-do-not-track');
    const chkBlockPopups = document.getElementById('chk-block-popups');
    const chkClearOnExit = document.getElementById('chk-clear-on-exit') || document.getElementById('chk-clear-exit');
    const btnResetSettings = document.getElementById('btn-reset-settings');

    // --- Helper: Status Banner ---
    function showAlert(message, type = 'info') {
        if (!globalAlert) return;
        globalAlert.className = `alert-box alert-${type}`;
        globalAlert.innerHTML = `<span>${message}</span>`;
        globalAlert.style.display = 'block';
        setTimeout(() => {
            if (globalAlert) globalAlert.style.display = 'none';
        }, 4000);
    }

    // --- Helper: File Downloader ---
    function downloadJsonFile(filename, data) {
        const jsonStr = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // =========================================================================
    // 1. SECTION NAVIGATION
    // =========================================================================
    function switchSection(sectionId) {
        navItems.forEach(b => b.classList.toggle('active', b.dataset.section === sectionId));
        sections.forEach(s => s.classList.toggle('active', s.id === `sec-${sectionId}`));
        window.location.hash = sectionId;
    }

    navItems.forEach(btn => {
        btn.addEventListener('click', () => switchSection(btn.dataset.section));
    });

    if (window.location.hash) {
        const hashSection = window.location.hash.replace('#', '');
        const targetBtn = Array.from(navItems).find(b => b.dataset.section === hashSection);
        if (targetBtn) switchSection(hashSection);
    }

    // =========================================================================
    // 2. MODULE 1: APPEARANCE STUDIO
    // =========================================================================
    async function initAppearanceStudio(s) {
        const app = s.appearance || {};
        const themeMode = app.themeMode || s.theme || 'dark';

        // Theme mode
        document.documentElement.setAttribute('data-theme', themeMode === 'light' ? 'light' : 'dark');
        themeChoiceBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.theme === themeMode);
        });

        // Accent color
        const accent = app.accentColor || '#38bdf8';
        document.documentElement.style.setProperty('--nora-accent', accent);
        if (customAccentPicker) customAccentPicker.value = accent;
        if (accentSwatches) {
            accentSwatches.querySelectorAll('.color-swatch-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.color.toLowerCase() === accent.toLowerCase());
            });
        }

        // Font family & size
        if (selFontFamily && app.fontFamily) selFontFamily.value = app.fontFamily;
        if (selFontSize && app.fontSize) selFontSize.value = app.fontSize;

        // UI density & corner radius
        if (selUiDensity && app.density) selUiDensity.value = app.density;
        if (selCornerRadius && app.cornerRadius) selCornerRadius.value = app.cornerRadius;

        // Animations
        if (chkAnimations) chkAnimations.checked = app.animations !== false;

        // Render Presets
        await renderThemePresets();
    }

    async function renderThemePresets() {
        if (!themePresetsGrid) return;
        themePresetsGrid.innerHTML = '<div style="color:var(--text-secondary);padding:10px;">Loading themes...</div>';

        const themeData = await api.getAllThemes();
        const allThemes = [...(themeData.presets || []), ...(themeData.custom || [])];
        const activeThemeId = currentSettings.appearance?.activePreset || 'obsidian-ice';

        themePresetsGrid.innerHTML = '';
        allThemes.forEach(t => {
            const card = document.createElement('div');
            card.className = `preset-card ${t.id === activeThemeId ? 'active' : ''}`;
            const colors = t.colors || {};

            card.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;">
                    <div>
                        <div class="preset-name">${t.name}</div>
                        <div class="preset-desc">${t.description || (t.isCustom ? 'Custom Theme' : '')}</div>
                    </div>
                    ${t.id === activeThemeId ? '<span class="profile-badge active">Active</span>' : ''}
                </div>
                <div class="preset-palette">
                    <span class="preset-dot" style="background:${colors.background || '#090d16'};" title="Background"></span>
                    <span class="preset-dot" style="background:${colors.surface || '#0f172a'};" title="Surface"></span>
                    <span class="preset-dot" style="background:${colors.accent || '#38bdf8'};" title="Accent"></span>
                    <span class="preset-dot" style="background:${colors.text || '#f8fafc'};" title="Text"></span>
                </div>
                <div style="display:flex;gap:6px;margin-top:10px;">
                    <button class="btn btn-secondary btn-apply-preset" style="flex:1;padding:4px 8px;font-size:0.8rem;">Apply</button>
                    ${t.isCustom ? '<button class="btn btn-danger btn-del-preset" style="padding:4px 8px;font-size:0.8rem;">Delete</button>' : ''}
                </div>
            `;

            card.querySelector('.btn-apply-preset').addEventListener('click', async () => {
                const applied = await api.applyTheme(t.id);
                if (applied) {
                    currentSettings = await api.getSettings();
                    await initAppearanceStudio(currentSettings);
                    showAlert(`Applied theme "${t.name}"`, 'success');
                }
            });

            const delBtn = card.querySelector('.btn-del-preset');
            if (delBtn) {
                delBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (confirm(`Delete custom theme "${t.name}"?`)) {
                        await api.deleteCustomTheme(t.id);
                        await renderThemePresets();
                        showAlert(`Deleted theme "${t.name}"`, 'info');
                    }
                });
            }

            themePresetsGrid.appendChild(card);
        });
    }

    // Appearance Event Listeners
    themeChoiceBtns.forEach(btn => {
        btn.addEventListener('click', async () => {
            const mode = btn.dataset.theme;
            themeChoiceBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.documentElement.setAttribute('data-theme', mode === 'light' ? 'light' : 'dark');
            await api.setSetting('appearance.themeMode', mode);
            await api.setSetting('theme', mode === 'light' ? 'light' : 'dark');
            currentSettings = await api.getSettings();
        });
    });

    if (accentSwatches) {
        accentSwatches.querySelectorAll('.color-swatch-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const color = btn.dataset.color;
                accentSwatches.querySelectorAll('.color-swatch-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                if (customAccentPicker) customAccentPicker.value = color;
                document.documentElement.style.setProperty('--nora-accent', color);
                await api.setSetting('appearance.accentColor', color);
                currentSettings = await api.getSettings();
                showAlert(`Accent color set to ${color}`, 'success');
            });
        });
    }

    if (customAccentPicker) {
        customAccentPicker.addEventListener('input', async (e) => {
            const color = e.target.value;
            document.documentElement.style.setProperty('--nora-accent', color);
            if (accentSwatches) {
                accentSwatches.querySelectorAll('.color-swatch-btn').forEach(b => b.classList.remove('active'));
            }
            await api.setSetting('appearance.accentColor', color);
            currentSettings = await api.getSettings();
        });
    }

    if (selFontFamily) {
        selFontFamily.addEventListener('change', async () => {
            await api.setSetting('appearance.fontFamily', selFontFamily.value);
            showAlert('Font family updated', 'success');
        });
    }

    if (selFontSize) {
        selFontSize.addEventListener('change', async () => {
            await api.setSetting('appearance.fontSize', selFontSize.value);
            showAlert('Font size updated', 'success');
        });
    }

    if (selUiDensity) {
        selUiDensity.addEventListener('change', async () => {
            await api.setSetting('appearance.density', selUiDensity.value);
            showAlert('UI density updated', 'success');
        });
    }

    if (selCornerRadius) {
        selCornerRadius.addEventListener('change', async () => {
            await api.setSetting('appearance.cornerRadius', selCornerRadius.value);
            showAlert('Corner radius updated', 'success');
        });
    }

    if (chkAnimations) {
        chkAnimations.addEventListener('change', async () => {
            await api.setSetting('appearance.animations', chkAnimations.checked);
            showAlert(`UI animations ${chkAnimations.checked ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    if (btnSaveCurrentTheme) {
        btnSaveCurrentTheme.addEventListener('click', async () => {
            const name = prompt('Enter a name for this custom theme:');
            if (!name || !name.trim()) return;
            const newTheme = await api.saveCustomTheme({
                name: name.trim(),
                description: 'Custom user-created theme'
            });
            if (newTheme) {
                currentSettings = await api.getSettings();
                await renderThemePresets();
                showAlert(`Saved custom theme "${newTheme.name}"`, 'success');
            }
        });
    }

    if (btnExportTheme) {
        btnExportTheme.addEventListener('click', async () => {
            const activePreset = currentSettings.appearance?.activePreset || 'obsidian-ice';
            const themeData = await api.exportTheme(activePreset);
            if (themeData) {
                downloadJsonFile(`nora-theme-${activePreset}.json`, themeData);
                showAlert(`Theme exported as nora-theme-${activePreset}.json`, 'success');
            }
        });
    }

    if (btnImportTheme) {
        btnImportTheme.addEventListener('click', async () => {
            const jsonStr = prompt('Paste theme JSON content:');
            if (!jsonStr) return;
            try {
                const parsed = JSON.parse(jsonStr);
                const imported = await api.importTheme(parsed);
                if (imported) {
                    await renderThemePresets();
                    showAlert(`Successfully imported theme "${imported.name}"`, 'success');
                } else {
                    showAlert('Theme import failed. Please verify format.', 'error');
                }
            } catch (e) {
                showAlert('Invalid JSON string.', 'error');
            }
        });
    }

    if (btnRestoreTheme) {
        btnRestoreTheme.addEventListener('click', async () => {
            if (confirm('Restore the default Obsidian Ice theme?')) {
                await api.restoreDefaultTheme();
                currentSettings = await api.getSettings();
                await initAppearanceStudio(currentSettings);
                showAlert('Restored default theme', 'success');
            }
        });
    }

    // =========================================================================
    // 3. MODULE 2: CUSTOM TOOLBAR DESIGNER
    // =========================================================================
    async function initToolbarDesigner(s) {
        const tb = s.toolbar || {};
        if (selToolbarSize) selToolbarSize.value = tb.size || 'normal';
        if (chkTbBookmarksBar) chkTbBookmarksBar.checked = tb.showBookmarksBar !== false;

        await renderToolbarDesignerItems();
    }

    async function renderToolbarDesignerItems() {
        if (!toolbarItemsList) return;
        toolbarItemsList.innerHTML = '<div style="color:var(--text-secondary);padding:10px;">Loading toolbar layout...</div>';

        const layout = await api.getToolbarLayout();
        const items = layout.items || [];

        toolbarItemsList.innerHTML = '';
        items.forEach((item, index) => {
            const row = document.createElement('div');
            row.className = 'toolbar-designer-item';

            row.innerHTML = `
                <div style="display:flex;align-items:center;gap:10px;">
                    <input type="checkbox" class="chk-item-visible" ${item.visible !== false ? 'checked' : ''} ${item.id === 'omnibox' ? 'disabled' : ''} title="Toggle visibility">
                    <span style="font-weight:600;font-size:0.9rem;">${item.label || item.id}</span>
                    <span style="font-size:0.75rem;color:var(--text-secondary);font-family:monospace;">(${item.id})</span>
                </div>
                <div class="item-actions">
                    <button class="btn-order btn-move-up" ${index === 0 ? 'disabled' : ''} title="Move Up">▲</button>
                    <button class="btn-order btn-move-down" ${index === items.length - 1 ? 'disabled' : ''} title="Move Down">▼</button>
                </div>
            `;

            // Toggle visibility
            const chk = row.querySelector('.chk-item-visible');
            chk.addEventListener('change', async () => {
                items[index].visible = chk.checked;
                await api.setToolbarLayout({ items });
                showAlert(`Updated ${item.label} visibility`, 'info');
            });

            // Move Up
            const btnUp = row.querySelector('.btn-move-up');
            btnUp.addEventListener('click', async () => {
                if (index > 0) {
                    const temp = items[index];
                    items[index] = items[index - 1];
                    items[index - 1] = temp;
                    await api.setToolbarLayout({ items });
                    await renderToolbarDesignerItems();
                }
            });

            // Move Down
            const btnDown = row.querySelector('.btn-move-down');
            btnDown.addEventListener('click', async () => {
                if (index < items.length - 1) {
                    const temp = items[index];
                    items[index] = items[index + 1];
                    items[index + 1] = temp;
                    await api.setToolbarLayout({ items });
                    await renderToolbarDesignerItems();
                }
            });

            toolbarItemsList.appendChild(row);
        });
    }

    if (selToolbarSize) {
        selToolbarSize.addEventListener('change', async () => {
            await api.setSetting('toolbar.size', selToolbarSize.value);
            showAlert('Toolbar height updated', 'success');
        });
    }

    if (chkTbBookmarksBar) {
        chkTbBookmarksBar.addEventListener('change', async () => {
            await api.setSetting('toolbar.showBookmarksBar', chkTbBookmarksBar.checked);
            await api.setSetting('appearance.showBookmarksBar', chkTbBookmarksBar.checked);
            showAlert(`Bookmarks bar ${chkTbBookmarksBar.checked ? 'shown' : 'hidden'}`, 'info');
        });
    }

    if (btnResetToolbar) {
        btnResetToolbar.addEventListener('click', async () => {
            if (confirm('Reset toolbar button arrangement to default layout?')) {
                await api.resetToolbarLayout();
                await renderToolbarDesignerItems();
                showAlert('Toolbar restored to default arrangement', 'success');
            }
        });
    }

    // =========================================================================
    // 4. MODULE 3: SIDEBAR DESIGNER
    // =========================================================================
    async function initSidebarDesigner(s) {
        const sb = s.sidebar || {};
        if (selSidebarPos) selSidebarPos.value = sb.position || 'left';
        if (numSidebarWidth) numSidebarWidth.value = sb.collapsedWidth || 48;
        if (chkSidebarPin) chkSidebarPin.checked = Boolean(sb.pinned);

        await renderSidebarShortcuts();
    }

    async function renderSidebarShortcuts() {
        if (!sidebarShortcutsList) return;
        const config = await api.getSidebarConfig();
        const shortcuts = config.shortcuts || [];

        sidebarShortcutsList.innerHTML = '';
        shortcuts.forEach((sc, index) => {
            const row = document.createElement('div');
            row.className = 'toolbar-designer-item';

            row.innerHTML = `
                <div style="display:flex;align-items:center;gap:10px;">
                    <input type="checkbox" class="chk-sc-visible" ${sc.visible !== false ? 'checked' : ''}>
                    <span style="font-weight:600;font-size:0.9rem;">${sc.label || sc.id}</span>
                </div>
                <span style="font-size:0.75rem;color:var(--text-secondary);font-family:monospace;">${sc.id}</span>
            `;

            row.querySelector('.chk-sc-visible').addEventListener('change', async (e) => {
                shortcuts[index].visible = e.target.checked;
                await api.setSidebarConfig({ shortcuts });
                showAlert(`Updated ${sc.label} sidebar panel`, 'info');
            });

            sidebarShortcutsList.appendChild(row);
        });
    }

    if (selSidebarPos) {
        selSidebarPos.addEventListener('change', async () => {
            await api.setSetting('sidebar.position', selSidebarPos.value);
            showAlert(`Sidebar position set to ${selSidebarPos.value}`, 'success');
        });
    }

    if (numSidebarWidth) {
        numSidebarWidth.addEventListener('change', async () => {
            const val = parseInt(numSidebarWidth.value, 10);
            if (!isNaN(val) && val >= 36 && val <= 80) {
                await api.setSetting('sidebar.collapsedWidth', val);
                showAlert(`Sidebar width set to ${val}px`, 'success');
            }
        });
    }

    if (chkSidebarPin) {
        chkSidebarPin.addEventListener('change', async () => {
            await api.setSetting('sidebar.pinned', chkSidebarPin.checked);
            showAlert(`Sidebar permanent pin ${chkSidebarPin.checked ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    if (btnResetSidebar) {
        btnResetSidebar.addEventListener('click', async () => {
            if (confirm('Reset sidebar configuration to defaults?')) {
                await api.resetSidebarConfig();
                currentSettings = await api.getSettings();
                await initSidebarDesigner(currentSettings);
                showAlert('Sidebar restored to default settings', 'success');
            }
        });
    }

    // =========================================================================
    // 5. MODULE 4: TAB CUSTOMIZER
    // =========================================================================
    async function initTabCustomizer(s) {
        const t = s.tabs || {};
        if (selTabLayout) selTabLayout.value = t.layout || 'horizontal';
        if (selTabShape) selTabShape.value = t.shape || 'rounded';
        if (selTabSize) selTabSize.value = t.size || 'medium';
        if (selTabIndicator) selTabIndicator.value = t.indicator || 'top-line';
        if (selTabClose) selTabClose.value = t.closeButton || 'always';
        if (chkTabAnimations) chkTabAnimations.checked = t.animations !== false;
    }

    if (selTabLayout) {
        selTabLayout.addEventListener('change', async () => {
            await api.setSetting('tabs.layout', selTabLayout.value);
            showAlert(`Tab layout switched to ${selTabLayout.value}`, 'success');
        });
    }

    if (selTabShape) {
        selTabShape.addEventListener('change', async () => {
            await api.setSetting('tabs.shape', selTabShape.value);
            showAlert(`Tab shape set to ${selTabShape.value}`, 'success');
        });
    }

    if (selTabSize) {
        selTabSize.addEventListener('change', async () => {
            await api.setSetting('tabs.size', selTabSize.value);
            showAlert(`Tab width set to ${selTabSize.value}`, 'success');
        });
    }

    if (selTabIndicator) {
        selTabIndicator.addEventListener('change', async () => {
            await api.setSetting('tabs.indicator', selTabIndicator.value);
            showAlert(`Active tab indicator set to ${selTabIndicator.value}`, 'success');
        });
    }

    if (selTabClose) {
        selTabClose.addEventListener('change', async () => {
            await api.setSetting('tabs.closeButton', selTabClose.value);
            showAlert(`Close button visibility set to ${selTabClose.value}`, 'success');
        });
    }

    if (chkTabAnimations) {
        chkTabAnimations.addEventListener('change', async () => {
            await api.setSetting('tabs.animations', chkTabAnimations.checked);
            showAlert(`Tab switching animations ${chkTabAnimations.checked ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    if (btnResetTabs) {
        btnResetTabs.addEventListener('click', async () => {
            if (confirm('Restore default tab customizer settings?')) {
                await api.resetTabsConfig();
                currentSettings = await api.getSettings();
                await initTabCustomizer(currentSettings);
                showAlert('Tab settings restored to defaults', 'success');
            }
        });
    }

    // =========================================================================
    // 6. MODULE 5: NEW TAB STUDIO
    // =========================================================================
    async function initNewTabStudio(s) {
        const nt = s.newtab || {};
        const w = nt.widgets || {};

        if (selNtBg) selNtBg.value = nt.background || 'navy';
        if (chkNtClock) chkNtClock.checked = w.clock !== false;
        if (chkNtDate) chkNtDate.checked = w.date !== false;
        if (chkNtShortcuts) chkNtShortcuts.checked = w.shortcuts !== false;
        if (chkNtRecent) chkNtRecent.checked = w.recentHistory !== false;
        if (chkNtWeather) chkNtWeather.checked = Boolean(w.weather);
    }

    if (selNtBg) {
        selNtBg.addEventListener('change', async () => {
            await api.setSetting('newtab.background', selNtBg.value);
            showAlert(`New tab background set to ${selNtBg.value}`, 'success');
        });
    }

    const widgetToggles = [
        { el: chkNtClock, key: 'newtab.widgets.clock', label: 'Clock widget' },
        { el: chkNtDate, key: 'newtab.widgets.date', label: 'Date widget' },
        { el: chkNtShortcuts, key: 'newtab.widgets.shortcuts', label: 'Shortcuts grid' },
        { el: chkNtRecent, key: 'newtab.widgets.recentHistory', label: 'Recent history widget' },
        { el: chkNtWeather, key: 'newtab.widgets.weather', label: 'Weather widget' }
    ];

    widgetToggles.forEach(({ el, key, label }) => {
        if (el) {
            el.addEventListener('change', async () => {
                await api.setSetting(key, el.checked);
                showAlert(`${label} ${el.checked ? 'enabled' : 'disabled'}`, 'info');
            });
        }
    });

    if (btnResetNewTab) {
        btnResetNewTab.addEventListener('click', async () => {
            if (confirm('Restore default New Tab widgets and layout?')) {
                await api.resetNewTabConfig();
                currentSettings = await api.getSettings();
                await initNewTabStudio(currentSettings);
                showAlert('New Tab page restored to defaults', 'success');
            }
        });
    }

    // =========================================================================
    // 7. MODULE 6: KEYBOARD SHORTCUT MANAGER
    // =========================================================================
    let allShortcutsList = [];

    async function renderShortcutsTable(filterText = '') {
        if (!shortcutsTableBody) return;
        shortcutsTableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-secondary);">Loading shortcuts...</td></tr>';

        const data = await api.getAllShortcuts();
        const rawList = Array.isArray(data) ? data : (data.shortcuts || []);
        allShortcutsList = rawList.map(item => ({
            id: item.actionId || item.id,
            description: item.description || item.id,
            keys: item.shortcut || item.keys || '',
            defaultKeys: item.defaultShortcut || item.defaultKeys || ''
        }));

        const filtered = allShortcutsList.filter(item => {
            const query = filterText.toLowerCase();
            return item.description.toLowerCase().includes(query) ||
                   item.keys.toLowerCase().includes(query) ||
                   item.id.toLowerCase().includes(query);
        });

        shortcutsTableBody.innerHTML = '';
        if (filtered.length === 0) {
            shortcutsTableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-secondary);">No shortcuts match your search.</td></tr>';
            return;
        }

        filtered.forEach(sc => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <div style="font-weight:600;">${sc.description}</div>
                    <div style="font-size:0.75rem;color:var(--text-secondary);font-family:monospace;">${sc.id}</div>
                </td>
                <td>
                    <kbd class="shortcut-badge">${sc.keys || 'None'}</kbd>
                </td>
                <td style="color:var(--text-secondary);font-family:monospace;font-size:0.85rem;">
                    ${sc.defaultKeys}
                </td>
                <td style="text-align:right;">
                    <button class="btn btn-secondary btn-edit-shortcut" style="padding:4px 10px;font-size:0.8rem;">Edit</button>
                </td>
            `;

            tr.querySelector('.btn-edit-shortcut').addEventListener('click', () => {
                openEditShortcutModal(sc);
            });

            shortcutsTableBody.appendChild(tr);
        });
    }

    if (shortcutSearch) {
        shortcutSearch.addEventListener('input', (e) => {
            renderShortcutsTable(e.target.value.trim());
        });
    }

    function openEditShortcutModal(sc) {
        if (!modalEditShortcut) return;
        editShortcutActionId.value = sc.id;
        editShortcutActionDesc.textContent = `${sc.description} (${sc.id})`;
        inpShortcutKeys.value = sc.keys;
        shortcutConflictWarning.style.display = 'none';
        modalEditShortcut.classList.add('active');
        inpShortcutKeys.focus();
    }

    function closeEditShortcutModal() {
        if (modalEditShortcut) modalEditShortcut.classList.remove('active');
    }

    if (btnCancelEditShortcut) {
        btnCancelEditShortcut.addEventListener('click', closeEditShortcutModal);
    }

    // Capture Keys Dynamically
    if (inpShortcutKeys) {
        inpShortcutKeys.addEventListener('keydown', async (e) => {
            // Prevent default browser shortcut action inside this field
            e.preventDefault();

            // Ignore standalone modifier presses
            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;

            const parts = [];
            if (e.ctrlKey) parts.push('Ctrl');
            if (e.altKey) parts.push('Alt');
            if (e.shiftKey) parts.push('Shift');
            if (e.metaKey) parts.push('Meta');

            let key = e.key;
            if (key === ' ') key = 'Space';
            if (key.length === 1) key = key.toUpperCase();
            parts.push(key);

            const combo = parts.join('+');
            inpShortcutKeys.value = combo;

            // Check conflict
            const conflictCheck = await api.detectShortcutConflict(editShortcutActionId.value, combo);
            if (conflictCheck.hasConflict) {
                shortcutConflictWarning.textContent = `Warning: Already assigned to "${conflictCheck.conflictingAction.description}" (${conflictCheck.conflictingAction.id})`;
                shortcutConflictWarning.style.display = 'block';
            } else {
                shortcutConflictWarning.style.display = 'none';
            }
        });
    }

    if (btnSaveEditShortcut) {
        btnSaveEditShortcut.addEventListener('click', async () => {
            const id = editShortcutActionId.value;
            const keys = inpShortcutKeys.value.trim();

            if (!keys) {
                showAlert('Shortcut combination cannot be empty.', 'error');
                return;
            }

            const valResult = await api.validateShortcut(keys);
            if (!valResult.valid) {
                showAlert(`Invalid shortcut: ${valResult.reason}`, 'error');
                return;
            }

            const updateRes = await api.updateShortcut(id, keys);
            if (updateRes.success) {
                closeEditShortcutModal();
                await renderShortcutsTable(shortcutSearch ? shortcutSearch.value.trim() : '');
                showAlert(`Shortcut for "${id}" updated to ${keys}`, 'success');
            } else {
                showAlert(`Failed to update shortcut: ${updateRes.reason}`, 'error');
            }
        });
    }

    if (btnResetShortcuts) {
        btnResetShortcuts.addEventListener('click', async () => {
            if (confirm('Reset all keyboard shortcuts to their factory defaults?')) {
                await api.resetShortcuts();
                await renderShortcutsTable();
                showAlert('All keyboard shortcuts restored to defaults', 'success');
            }
        });
    }

    if (btnExportShortcuts) {
        btnExportShortcuts.addEventListener('click', async () => {
            const data = await api.exportShortcuts();
            if (data) {
                downloadJsonFile('nora-shortcuts.json', data);
                showAlert('Shortcuts exported as nora-shortcuts.json', 'success');
            }
        });
    }

    // =========================================================================
    // 8. MODULE 7: PERSONAL PROFILES
    // =========================================================================
    async function renderProfilesGrid() {
        if (!profilesGrid) return;
        profilesGrid.innerHTML = '<div style="color:var(--text-secondary);padding:10px;">Loading profiles...</div>';

        const data = await api.getAllProfiles();
        const activeProf = await api.getActiveProfile();
        const activeId = activeProf ? activeProf.id : 'default';
        const profiles = data.profiles || [];

        profilesGrid.innerHTML = '';
        profiles.forEach(p => {
            const card = document.createElement('div');
            card.className = `profile-card ${p.id === activeId ? 'active' : ''}`;

            const avatarEmoji = {
                'wolf': '🐺',
                'lion': '🦁',
                'hawk': '🦅',
                'cyber': '⚡'
            }[p.avatar] || '🐺';

            card.innerHTML = `
                <div class="profile-avatar">${avatarEmoji}</div>
                <div class="profile-info">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <span class="profile-name">${p.name}</span>
                        ${p.id === activeId ? '<span class="profile-badge active">ACTIVE</span>' : ''}
                        ${p.isDefault ? '<span class="profile-badge default">DEFAULT</span>' : ''}
                    </div>
                    <div class="profile-partition">Partition: persist:profile_${p.id}</div>
                    <div style="font-size:0.75rem;color:var(--text-secondary);margin-top:2px;">
                        Bookmarks file: nora-bookmarks-${p.id}.json
                    </div>
                </div>
                <div class="profile-actions">
                    ${p.id !== activeId ? '<button class="btn btn-primary btn-switch-prof" style="padding:6px 12px;font-size:0.8rem;">Switch</button>' : ''}
                    ${!p.isDefault ? '<button class="btn btn-danger btn-del-prof" style="padding:6px 10px;font-size:0.8rem;">Delete</button>' : ''}
                </div>
            `;

            const btnSwitch = card.querySelector('.btn-switch-prof');
            if (btnSwitch) {
                btnSwitch.addEventListener('click', async () => {
                    if (confirm(`Switch active browsing partition to "${p.name}"?`)) {
                        const switched = await api.switchProfile(p.id);
                        if (switched) {
                            await renderProfilesGrid();
                            showAlert(`Switched to profile "${p.name}". Web tabs are now isolated to this partition.`, 'success');
                        }
                    }
                });
            }

            const btnDel = card.querySelector('.btn-del-prof');
            if (btnDel) {
                btnDel.addEventListener('click', async () => {
                    if (confirm(`Are you sure you want to permanently delete profile "${p.name}" and its isolated data?`)) {
                        const deleted = await api.deleteProfile(p.id);
                        if (deleted) {
                            await renderProfilesGrid();
                            showAlert(`Profile "${p.name}" deleted.`, 'info');
                        } else {
                            showAlert('Could not delete profile.', 'error');
                        }
                    }
                });
            }

            profilesGrid.appendChild(card);
        });
    }

    if (btnAddProfile) {
        btnAddProfile.addEventListener('click', () => {
            if (!modalCreateProfile) return;
            inpProfileName.value = '';
            selectedAvatar = 'wolf';
            if (avatarChoices) {
                avatarChoices.querySelectorAll('button').forEach(b => {
                    b.classList.toggle('active', b.dataset.avatar === 'wolf');
                });
            }
            modalCreateProfile.classList.add('active');
            inpProfileName.focus();
        });
    }

    if (avatarChoices) {
        avatarChoices.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                avatarChoices.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedAvatar = btn.dataset.avatar || 'wolf';
            });
        });
    }

    if (btnCancelCreateProfile) {
        btnCancelCreateProfile.addEventListener('click', () => {
            if (modalCreateProfile) modalCreateProfile.classList.remove('active');
        });
    }

    if (btnSaveNewProfile) {
        btnSaveNewProfile.addEventListener('click', async () => {
            const name = inpProfileName.value.trim();
            if (!name) {
                showAlert('Please provide a profile name.', 'error');
                return;
            }

            const newProf = await api.createProfile(name, selectedAvatar);
            if (newProf) {
                if (modalCreateProfile) modalCreateProfile.classList.remove('active');
                await renderProfilesGrid();
                showAlert(`Created new isolated profile "${newProf.name}"`, 'success');
            } else {
                showAlert('Failed to create profile.', 'error');
            }
        });
    }

    // =========================================================================
    // 9. MODULE 8: BACKUP & RESTORE
    // =========================================================================
    async function renderBackupsHistory() {
        if (!backupsHistoryList) return;
        backupsHistoryList.innerHTML = '<div style="color:var(--text-secondary);padding:10px;">Loading backups...</div>';

        const backups = await api.listBackups();
        backupsHistoryList.innerHTML = '';

        if (!backups || backups.length === 0) {
            backupsHistoryList.innerHTML = '<div style="color:var(--text-secondary);padding:10px;">No snapshots created yet. Click "Backup Now" to create your first snapshot.</div>';
            return;
        }

        backups.forEach(b => {
            const row = document.createElement('div');
            row.className = 'backup-history-item';

            const kb = Math.round((b.size || 0) / 1024);
            const dateStr = b.timestamp ? new Date(b.timestamp).toLocaleString() : b.filename;

            row.innerHTML = `
                <div>
                    <div class="backup-name">${b.label || b.filename}</div>
                    <div class="backup-meta">
                        ${dateStr} • ${kb} KB • Checksum: <span class="backup-checksum">${(b.checksum || '').substring(0, 10)}...</span>
                    </div>
                </div>
                <div style="display:flex;gap:8px;">
                    <button class="btn btn-secondary btn-restore-snapshot" style="padding:5px 12px;font-size:0.8rem;">Restore</button>
                </div>
            `;

            row.querySelector('.btn-restore-snapshot').addEventListener('click', async () => {
                if (confirm(`Restore configuration from "${b.label || b.filename}"? An automatic safety pre-restore snapshot will be saved first.`)) {
                    const restored = await api.restoreBackup(b.filename);
                    if (restored) {
                        currentSettings = await api.getSettings();
                        await fullRefreshAllModules();
                        showAlert(`Configuration restored from ${b.filename}. Safety snapshot created.`, 'success');
                    } else {
                        showAlert('Failed to restore backup snapshot.', 'error');
                    }
                }
            });

            backupsHistoryList.appendChild(row);
        });
    }

    if (btnCreateBackup) {
        btnCreateBackup.addEventListener('click', async () => {
            const label = backupLabelInput ? backupLabelInput.value.trim() : '';
            const backup = await api.createBackup(label);
            if (backup) {
                if (backupLabelInput) backupLabelInput.value = '';
                await renderBackupsHistory();
                showAlert(`Snapshot created successfully: ${backup.filename}`, 'success');
            } else {
                showAlert('Failed to create snapshot.', 'error');
            }
        });
    }

    if (btnExportSettingsFile) {
        btnExportSettingsFile.addEventListener('click', async () => {
            const data = await api.exportSettingsFile();
            if (data) {
                downloadJsonFile('nora-settings-backup.json', data);
                showAlert('Exported full configuration as nora-settings-backup.json', 'success');
            }
        });
    }

    if (btnTriggerImportFile && fileImportBackup) {
        btnTriggerImportFile.addEventListener('click', () => {
            fileImportBackup.click();
        });

        fileImportBackup.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const parsed = JSON.parse(event.target.result);
                    if (confirm(`Import backup "${file.name}"? A safety pre-restore snapshot will be created automatically.`)) {
                        const restored = await api.restoreBackup(parsed);
                        if (restored) {
                            currentSettings = await api.getSettings();
                            await fullRefreshAllModules();
                            showAlert(`Configuration imported safely from ${file.name}!`, 'success');
                        } else {
                            showAlert('Backup file validation failed. Restore aborted.', 'error');
                        }
                    }
                } catch (err) {
                    showAlert('File is not a valid JSON document.', 'error');
                }
                fileImportBackup.value = '';
            };
            reader.readAsText(file);
        });
    }

    // =========================================================================
    // 10. PRESERVED BROWSER PREFERENCES
    // =========================================================================
    function initPreservedPreferences(s) {
        if (selSearchEngine && s.searchEngine) selSearchEngine.value = s.searchEngine;
        if (selStartupPage && s.startupPage) selStartupPage.value = s.startupPage;
        if (inpHomepage && s.homepage) inpHomepage.value = s.homepage;

        if (lblDownloadPath && s.downloads) {
            lblDownloadPath.textContent = s.downloads.path || 'Default Downloads folder';
        }
        if (chkAskDownload && s.downloads) {
            chkAskDownload.checked = Boolean(s.downloads.askLocation);
        }

        if (chkDoNotTrack && s.privacy) {
            chkDoNotTrack.checked = Boolean(s.privacy.doNotTrack);
        }
        if (chkBlockPopups && s.privacy) {
            chkBlockPopups.checked = Boolean(s.privacy.blockPopups);
        }
        if (chkClearOnExit && s.privacy) {
            chkClearOnExit.checked = Boolean(s.privacy.clearHistoryOnExit);
        }
    }

    if (selSearchEngine) {
        selSearchEngine.addEventListener('change', async () => {
            await api.setSetting('searchEngine', selSearchEngine.value);
            showAlert(`Default search engine set to ${selSearchEngine.value}`, 'success');
        });
    }

    if (selStartupPage) {
        selStartupPage.addEventListener('change', async () => {
            await api.setSetting('startupPage', selStartupPage.value);
            showAlert('Startup behavior updated', 'success');
        });
    }

    if (inpHomepage) {
        inpHomepage.addEventListener('change', async () => {
            await api.setSetting('homepage', inpHomepage.value.trim());
            showAlert('Homepage destination updated', 'success');
        });
    }

    if (btnOpenDownloadDir) {
        btnOpenDownloadDir.addEventListener('click', async () => {
            await api.openDownloadFolder();
        });
    }

    if (chkAskDownload) {
        chkAskDownload.addEventListener('change', async () => {
            await api.setSetting('downloads.askLocation', chkAskDownload.checked);
        });
    }

    if (chkDoNotTrack) {
        chkDoNotTrack.addEventListener('change', async () => {
            await api.setSetting('privacy.doNotTrack', chkDoNotTrack.checked);
        });
    }

    if (chkBlockPopups) {
        chkBlockPopups.addEventListener('change', async () => {
            await api.setSetting('privacy.blockPopups', chkBlockPopups.checked);
        });
    }

    if (chkClearOnExit) {
        chkClearOnExit.addEventListener('change', async () => {
            await api.setSetting('privacy.clearHistoryOnExit', chkClearOnExit.checked);
        });
    }

    if (btnResetSettings) {
        btnResetSettings.addEventListener('click', async () => {
            if (confirm('CRITICAL: Reset all browser settings, themes, shortcuts, and custom layouts to factory default values?')) {
                await api.resetSettings();
                currentSettings = await api.getSettings();
                await fullRefreshAllModules();
                showAlert('All browser settings have been reset to default values.', 'info');
            }
        });
    }

    // =========================================================================
    // 11. INITIALIZATION & LIVE SYNC
    // =========================================================================
    async function fullRefreshAllModules() {
        await initAppearanceStudio(currentSettings);
        await initToolbarDesigner(currentSettings);
        await initSidebarDesigner(currentSettings);
        await initTabCustomizer(currentSettings);
        await initNewTabStudio(currentSettings);
        await renderShortcutsTable();
        await renderProfilesGrid();
        await renderBackupsHistory();
        initPreservedPreferences(currentSettings);
    }

    await fullRefreshAllModules();

    // Listen for live external updates
    if (pageAPI.onSettingsChanged) {
        pageAPI.onSettingsChanged(async () => {
            currentSettings = await api.getSettings();
            await fullRefreshAllModules();
        });
    }
});
