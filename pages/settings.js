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
        setShortcutRecording: async (flag) => (pageAPI.setShortcutRecording ? await pageAPI.setShortcutRecording(flag) : false),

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
    const chkAdBlocker = document.getElementById('chk-adblocker');
    const lblAdBlockStatus = document.getElementById('settings-adblock-status');

    function updateSettingsAdBlockerUI(stats) {
        if (!stats) return;
        const enabled = Boolean(stats.enabled);
        const totalBlocked = Number(stats.totalBlocked || 0);
        const tabBlocked = Number(stats.tabBlocked || 0);
        if (chkAdBlocker) chkAdBlocker.checked = enabled;
        if (lblAdBlockStatus) {
            lblAdBlockStatus.textContent = enabled
                ? `Active • ${totalBlocked} ads blocked (${tabBlocked} this tab)`
                : `Paused • ${totalBlocked} ads blocked so far`;
        }
    }

    if (api.getAdBlockerStats) {
        api.getAdBlockerStats().then(updateSettingsAdBlockerUI).catch(() => {});
    }
    if (api.onAdBlockerStatsUpdated) {
        api.onAdBlockerStatsUpdated(updateSettingsAdBlockerUI);
    }
    if (chkAdBlocker) {
        chkAdBlocker.addEventListener('change', async () => {
            if (!api.toggleAdBlocker) return;
            const stats = await api.toggleAdBlocker();
            updateSettingsAdBlockerUI(stats);
        });
    }

    // Browser Tools Quick Launchers
    const toolNavMap = {
        'btn-tool-bookmarks': 'nora://bookmarks',
        'btn-tool-history': 'nora://history',
        'btn-tool-downloads': 'nora://downloads'
    };
    Object.entries(toolNavMap).forEach(([id, url]) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('click', () => {
                window.location.href = url;
            });
        }
    });

    const toolPanelMap = {
        'btn-tool-notes': 'notes',
        'btn-tool-reading-list': 'reading-list',
        'btn-tool-workspaces': 'workspaces',
        'btn-tool-vault': 'password-vault'
    };
    Object.entries(toolPanelMap).forEach(([id, panel]) => {
        const el = document.getElementById(id);
        if (el && api.openUiPanel) {
            el.addEventListener('click', () => {
                api.openUiPanel(panel);
            });
        }
    });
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

    window.addEventListener('hashchange', () => {
        const hashSection = window.location.hash.replace('#', '');
        const targetBtn = Array.from(navItems).find(b => b.dataset.section === hashSection);
        if (targetBtn) switchSection(hashSection);
    });

    // =========================================================================
    // 1B. NORA CUSTOMIZE (THEME MODE + DUAL-TONE SWATCHES + LIVE PREVIEW)
    // =========================================================================
    const NORA_CUSTOMIZE_THEMES = [
        { id: 'default-midnight', name: 'Default NORA Midnight Blue', primary: '#38bdf8', secondary: '#0f172a' },
        { id: 'stealth-bw',       name: 'Stealth Black & White',      primary: '#e2e8f0', secondary: '#090d16' },
        { id: 'cyber-cyan',       name: 'Cyber Cyan',                 primary: '#06b6d4', secondary: '#083344' },
        { id: 'deep-ocean',       name: 'Deep Ocean Blue',            primary: '#2563eb', secondary: '#0b1938' },
        { id: 'emerald-teal',     name: 'Emerald Teal',               primary: '#10b981', secondary: '#062c22' },
        { id: 'forest-green',     name: 'Forest Green',               primary: '#22c55e', secondary: '#052e16' },
        { id: 'warm-amber',       name: 'Warm Amber',                 primary: '#f59e0b', secondary: '#271704' },
        { id: 'crimson-rose',     name: 'Crimson Rose',               primary: '#f43f5e', secondary: '#2d0814' },
        { id: 'royal-violet',     name: 'Royal Violet',               primary: '#8b5cf6', secondary: '#1b0d3b' },
        { id: 'slate-neon',       name: 'Slate Neon',                 primary: '#0ea5e9', secondary: '#1e293b' }
    ];

    const ncSwatchesGrid = document.getElementById('nc-swatches-grid');
    const ncModeGroup = document.getElementById('nc-mode-group');
    const btnNcReset = document.getElementById('btn-nc-reset');
    const ncMiniPreview = document.getElementById('nc-mini-preview');
    const ncPreviewHeader = document.getElementById('nc-preview-header');
    const ncPreviewTab = document.getElementById('nc-preview-tab');
    const ncPreviewTabDot = document.getElementById('nc-preview-tab-dot');
    const ncPreviewToolbar = document.getElementById('nc-preview-toolbar');
    const ncPreviewAccentPill = document.getElementById('nc-preview-accent-pill');

    function resolveNcMode(mode) {
        if (mode === 'system') {
            return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
        }
        return mode === 'light' ? 'light' : 'dark';
    }

    function updateNoraCustomizeUI(s) {
        const app = (s && s.appearance) || {};
        const mode = app.themeMode || 'dark';
        const accent = (app.accentColor || '#38bdf8').toLowerCase();
        const effectiveMode = resolveNcMode(mode);
        const matchedTheme = NORA_CUSTOMIZE_THEMES.find(t => t.primary.toLowerCase() === accent) || {
            primary: accent,
            secondary: effectiveMode === 'light' ? '#e2e8f0' : '#0f172a'
        };

        if (ncModeGroup) {
            ncModeGroup.querySelectorAll('.nc-mode-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.ncMode === mode);
            });
        }

        if (ncSwatchesGrid) {
            ncSwatchesGrid.querySelectorAll('.nc-swatch-item').forEach(item => {
                item.classList.toggle('active', (item.dataset.accent || '').toLowerCase() === accent);
            });
        }

        if (ncMiniPreview) {
            const isLight = effectiveMode === 'light';
            ncMiniPreview.style.borderColor = matchedTheme.primary;
            ncMiniPreview.style.background = isLight ? '#f8fafc' : matchedTheme.secondary;
            if (ncPreviewHeader) {
                ncPreviewHeader.style.background = isLight ? '#e2e8f0' : matchedTheme.secondary;
            }
            if (ncPreviewTab) {
                ncPreviewTab.style.background = isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.1)';
                ncPreviewTab.style.color = isLight ? '#0f172a' : '#f8fafc';
            }
            if (ncPreviewTabDot) {
                ncPreviewTabDot.style.background = matchedTheme.primary;
            }
            if (ncPreviewToolbar) {
                ncPreviewToolbar.style.background = isLight ? '#f1f5f9' : 'rgba(2, 6, 23, 0.65)';
            }
            if (ncPreviewAccentPill) {
                ncPreviewAccentPill.style.background = matchedTheme.primary;
                ncPreviewAccentPill.style.color = '#020617';
            }
        }
    }

    async function applyAndSaveNoraTheme(mode, accent) {
        const effectiveMode = resolveNcMode(mode);
        document.documentElement.setAttribute('data-theme', effectiveMode);
        document.documentElement.style.setProperty('--nora-accent', accent);
        document.documentElement.style.setProperty('--accent', accent);

        await api.setSetting('appearance.themeMode', mode);
        await api.setSetting('theme', effectiveMode);
        await api.setSetting('appearance.accentColor', accent);
        currentSettings = await api.getSettings();
        await initAppearanceStudio(currentSettings);
    }

    if (ncSwatchesGrid) {
        ncSwatchesGrid.innerHTML = '';
        NORA_CUSTOMIZE_THEMES.forEach(theme => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'nc-swatch-item';
            item.dataset.themeId = theme.id;
            item.dataset.accent = theme.primary;
            item.title = theme.name;
            item.innerHTML = `
                <span class="nc-swatch-circle" style="background: linear-gradient(135deg, ${theme.primary} 50%, ${theme.secondary} 50%);"></span>
                <span class="nc-swatch-name">${theme.name}</span>
            `;
            item.addEventListener('click', async () => {
                const currentMode = currentSettings?.appearance?.themeMode || 'dark';
                await applyAndSaveNoraTheme(currentMode, theme.primary);
                showAlert(`Applied "${theme.name}" theme`, 'success');
            });
            ncSwatchesGrid.appendChild(item);
        });
    }

    if (ncModeGroup) {
        ncModeGroup.querySelectorAll('.nc-mode-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const newMode = btn.dataset.ncMode || 'dark';
                const currentAccent = currentSettings?.appearance?.accentColor || '#38bdf8';
                await applyAndSaveNoraTheme(newMode, currentAccent);
                showAlert(`Appearance mode set to ${newMode.charAt(0).toUpperCase() + newMode.slice(1)}`, 'success');
            });
        });
    }

    if (btnNcReset) {
        btnNcReset.addEventListener('click', async () => {
            await applyAndSaveNoraTheme('dark', '#38bdf8');
            showAlert('Reset NORA Customize to Default Midnight Blue (Dark)', 'info');
        });
    }

    // =========================================================================
    // 2. MODULE 1: APPEARANCE STUDIO
    // =========================================================================
    async function initAppearanceStudio(s) {
        updateNoraCustomizeUI(s);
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
                    ${t.id === activeThemeId ? '<span class="active-badge" style="font-size:10px;padding:2px 6px;background:var(--accent);color:#020617;border-radius:4px;font-weight:700;">Active</span>' : ''}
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

    function applyLiveStudioTypographyAndUi(app = {}) {
        const root = document.documentElement;
        if (app.fontFamily) {
            const fontMap = {
                system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                inter: '"Inter", "Segoe UI", sans-serif',
                roboto: '"Roboto", "Segoe UI", sans-serif',
                mono: '"JetBrains Mono", "Consolas", monospace'
            };
            const resolvedFont = fontMap[app.fontFamily] || app.fontFamily;
            root.style.setProperty('--nora-font-family', resolvedFont);
            document.body.style.fontFamily = resolvedFont;
        }
        if (app.fontSize) {
            const sizeMap = { small: '13px', medium: '15px', large: '17px', xlarge: '19px' };
            const resolvedSize = sizeMap[app.fontSize] || '15px';
            root.style.setProperty('--nora-font-size', resolvedSize);
            root.style.fontSize = resolvedSize;
        }
        if (app.density) {
            root.setAttribute('data-density', app.density);
            const padMap = { compact: '0.82', comfortable: '1', spacious: '1.18' };
            root.style.setProperty('--nora-density-scale', padMap[app.density] || '1');
        }
        if (app.cornerRadius) {
            const radMap = { sharp: '2px', rounded: '10px', pill: '18px', soft: '14px' };
            root.style.setProperty('--nora-radius', radMap[app.cornerRadius] || '10px');
        }
        root.setAttribute('data-animations', app.animations === false ? 'off' : 'on');
    }

    if (selFontFamily) {
        selFontFamily.addEventListener('change', async () => {
            await api.setSetting('appearance.fontFamily', selFontFamily.value);
            currentSettings = await api.getSettings();
            applyLiveStudioTypographyAndUi(currentSettings.appearance || {});
            showAlert('Font family updated', 'success');
        });
    }

    if (selFontSize) {
        selFontSize.addEventListener('change', async () => {
            await api.setSetting('appearance.fontSize', selFontSize.value);
            currentSettings = await api.getSettings();
            applyLiveStudioTypographyAndUi(currentSettings.appearance || {});
            showAlert('Font size updated', 'success');
        });
    }

    if (selUiDensity) {
        selUiDensity.addEventListener('change', async () => {
            await api.setSetting('appearance.density', selUiDensity.value);
            currentSettings = await api.getSettings();
            applyLiveStudioTypographyAndUi(currentSettings.appearance || {});
            showAlert('UI density updated', 'success');
        });
    }

    if (selCornerRadius) {
        selCornerRadius.addEventListener('change', async () => {
            await api.setSetting('appearance.cornerRadius', selCornerRadius.value);
            currentSettings = await api.getSettings();
            applyLiveStudioTypographyAndUi(currentSettings.appearance || {});
            showAlert('Corner radius updated', 'success');
        });
    }

    if (chkAnimations) {
        chkAnimations.addEventListener('change', async () => {
            await api.setSetting('appearance.animations', chkAnimations.checked);
            currentSettings = await api.getSettings();
            applyLiveStudioTypographyAndUi(currentSettings.appearance || {});
            showAlert(`UI animations ${chkAnimations.checked ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    function openThemeNamePromptModal() {
        return new Promise((resolve) => {
            const overlay = document.createElement('div');
            overlay.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,0.75);display:flex;align-items:center;justify-content:center;z-index:9999;';
            const box = document.createElement('div');
            box.style.cssText = 'background:#0f172a;border:1px solid rgba(56,189,248,0.35);border-radius:14px;padding:18px;width:90%;max-width:360px;color:#f8fafc;';
            box.innerHTML = `<div style="font-weight:700;font-size:15px;margin-bottom:8px;">Save Current as Custom Theme</div>
                <input id="nora-custom-theme-name" type="text" placeholder="e.g. Midnight Cyan" style="width:100%;padding:9px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.3);background:#090d16;color:#f8fafc;margin-bottom:12px;">
                <div style="display:flex;gap:8px;justify-content:flex-end;">
                    <button id="nora-ct-cancel" class="btn btn-secondary" type="button">Cancel</button>
                    <button id="nora-ct-save" class="btn btn-primary" type="button">Save Theme</button>
                </div>`;
            overlay.appendChild(box);
            document.body.appendChild(overlay);
            const inp = box.querySelector('#nora-custom-theme-name');
            inp.focus();
            const cleanup = (val) => { overlay.remove(); resolve(val); };
            box.querySelector('#nora-ct-cancel').addEventListener('click', () => cleanup(null));
            box.querySelector('#nora-ct-save').addEventListener('click', () => cleanup(inp.value.trim() || `Custom Theme ${new Date().toLocaleTimeString()}`));
            inp.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') cleanup(inp.value.trim() || `Custom Theme ${new Date().toLocaleTimeString()}`);
                if (e.key === 'Escape') cleanup(null);
            });
        });
    }

    if (btnSaveCurrentTheme) {
        btnSaveCurrentTheme.addEventListener('click', async () => {
            const name = await openThemeNamePromptModal();
            if (!name) return;
            const app = currentSettings.appearance || {};
            const newTheme = await api.saveCustomTheme({
                name,
                type: app.themeMode === 'light' ? 'light' : 'dark',
                accentColor: app.accentColor || '#38bdf8',
                backgroundColor: app.backgroundColor || '#0a0f1d',
                description: 'Custom user-created theme'
            });
            if (newTheme) {
                await api.applyTheme(newTheme.id);
                await api.setSetting('appearance.activePreset', newTheme.id);
                currentSettings = await api.getSettings();
                await renderThemePresets();
                showAlert(`Saved custom theme "${newTheme.name}"`, 'success');
            } else {
                showAlert('Could not save custom theme.', 'error');
            }
        });
    }

    if (btnExportTheme) {
        btnExportTheme.addEventListener('click', async () => {
            const app = currentSettings.appearance || {};
            const activePreset = app.activePreset || app.activeThemeId || 'obsidian-ice';
            let themeData = await api.exportTheme(activePreset);
            if (!themeData) {
                themeData = {
                    id: activePreset,
                    name: activePreset,
                    type: app.themeMode === 'light' ? 'light' : 'dark',
                    accentColor: app.accentColor || '#38bdf8',
                    backgroundColor: app.backgroundColor || '#0a0f1d',
                    exportedAt: new Date().toISOString()
                };
            }
            downloadJsonFile(`nora-theme-${activePreset}.json`, themeData);
            showAlert(`Theme exported as nora-theme-${activePreset}.json`, 'success');
        });
    }

    if (btnImportTheme) {
        btnImportTheme.addEventListener('click', () => {
            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.accept = '.json,application/json';
            fileInput.addEventListener('change', () => {
                const file = fileInput.files && fileInput.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = async () => {
                    try {
                        const parsed = JSON.parse(String(reader.result || ''));
                        if (!parsed || typeof parsed !== 'object' || !parsed.name) {
                            showAlert('Invalid theme JSON file (missing "name").', 'error');
                            return;
                        }
                        const imported = await api.importTheme(parsed);
                        if (imported) {
                            await api.applyTheme(imported.id);
                            await api.setSetting('appearance.activePreset', imported.id);
                            currentSettings = await api.getSettings();
                            await initAppearanceStudio(currentSettings);
                            applyLiveStudioTypographyAndUi(currentSettings.appearance || {});
                            showAlert(`Imported and applied "${imported.name}"`, 'success');
                        } else {
                            showAlert('Theme import failed. Please verify format.', 'error');
                        }
                    } catch (e) {
                        showAlert('Invalid JSON file selected.', 'error');
                    }
                };
                reader.readAsText(file);
            });
            fileInput.click();
        });
    }

    if (btnRestoreTheme) {
        btnRestoreTheme.addEventListener('click', async () => {
            if (confirm('Restore the default Obsidian Ice theme?')) {
                await api.restoreDefaultTheme();
                await api.setSetting('appearance.activePreset', 'obsidian-ice');
                await api.setSetting('appearance.themeMode', 'dark');
                await api.setSetting('theme', 'dark');
                document.documentElement.setAttribute('data-theme', 'dark');
                currentSettings = await api.getSettings();
                await initAppearanceStudio(currentSettings);
                applyLiveStudioTypographyAndUi(currentSettings.appearance || {});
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
        api.setShortcutRecording(true).catch(() => {});
        inpShortcutKeys.focus();
    }

    function closeEditShortcutModal() {
        if (modalEditShortcut) modalEditShortcut.classList.remove('active');
        api.setShortcutRecording(false).catch(() => {});
    }

    if (btnCancelEditShortcut) {
        btnCancelEditShortcut.addEventListener('click', closeEditShortcutModal);
    }

    // Capture Keys Dynamically
    if (inpShortcutKeys) {
        inpShortcutKeys.addEventListener('keydown', async (e) => {
            e.preventDefault();
            e.stopPropagation();

            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;

            const parts = [];
            if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
            if (e.altKey) parts.push('Alt');
            if (e.shiftKey) parts.push('Shift');

            let key = e.key;
            if (key === ' ') key = 'Space';
            else if (key === 'ArrowLeft') key = 'Left';
            else if (key === 'ArrowRight') key = 'Right';
            else if (key === 'ArrowUp') key = 'Up';
            else if (key === 'ArrowDown') key = 'Down';
            else if (/^F\d{1,2}$/i.test(key)) key = key.toUpperCase();
            else if (key.length === 1) key = key.toUpperCase();
            parts.push(key);

            const combo = parts.join('+');
            inpShortcutKeys.value = combo;

            const conflictCheck = await api.detectShortcutConflict(editShortcutActionId.value, combo);
            if (conflictCheck && conflictCheck.hasConflict) {
                const desc = conflictCheck.conflictingDescription || conflictCheck.conflictingAction || 'another action';
                shortcutConflictWarning.textContent = `Warning: Already assigned to "${desc}" (${conflictCheck.conflictingAction || ''})`;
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
            if (!valResult || !valResult.valid) {
                showAlert(`Invalid shortcut: ${(valResult && (valResult.error || valResult.reason)) || 'Unsupported key combination'}`, 'error');
                return;
            }

            const updateRes = await api.updateShortcut(id, keys);
            if (updateRes && updateRes.success) {
                closeEditShortcutModal();
                await renderShortcutsTable(shortcutSearch ? shortcutSearch.value.trim() : '');
                showAlert(`Shortcut for "${id}" updated to ${keys}`, 'success');
            } else {
                showAlert(`Failed to update shortcut: ${(updateRes && (updateRes.reason || updateRes.error)) || 'Conflict or invalid key'}`, 'error');
            }
        });
    }

    if (btnResetShortcuts) {
        btnResetShortcuts.addEventListener('click', async () => {
            await api.resetShortcuts();
            await renderShortcutsTable(shortcutSearch ? shortcutSearch.value.trim() : '');
            showAlert('All keyboard shortcuts restored to defaults', 'success');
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

    // Helper: HTML escaping
    function escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/[&<>"']/g, m => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[m]);
    }

    // =========================================================================
    // 8. MODULE 8: BACKUP & RESTORE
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
    // 10B. ALL REMAINING SETTINGS SECTIONS (NORA AI, PASSWORDS, DEFAULT, ETC.)
    // =========================================================================
    function bindCheckboxSetting(elId, settingKey, defaultVal = true, onAfter = null) {
        const el = document.getElementById(elId);
        if (!el) return null;
        el.addEventListener('change', async () => {
            await api.setSetting(settingKey, el.checked);
            currentSettings = await api.getSettings();
            if (onAfter) onAfter(el.checked);
            showAlert('Setting saved', 'success');
        });
        return el;
    }

    function bindSelectSetting(elId, settingKey, onAfter = null) {
        const el = document.getElementById(elId);
        if (!el) return null;
        el.addEventListener('change', async () => {
            await api.setSetting(settingKey, el.value);
            currentSettings = await api.getSettings();
            if (onAfter) onAfter(el.value);
            showAlert('Setting saved', 'success');
        });
        return el;
    }

    bindCheckboxSetting('chk-ai-sidebar', 'noraAi.sidebarEnabled', true);
    bindCheckboxSetting('chk-ai-nora-engine', 'noraAi.noraEngineIntegration', true);
    bindCheckboxSetting('chk-ai-summary-shortcut', 'noraAi.summaryShortcut', true);
    bindSelectSetting('sel-ai-style', 'noraAi.responseStyle');

    bindCheckboxSetting('chk-pw-offer-save', 'passwords.offerToSave', true);
    bindCheckboxSetting('chk-pw-autofill', 'passwords.autofillForms', true);
    const btnOpenVault = document.getElementById('btn-open-vault');
    if (btnOpenVault) {
        btnOpenVault.addEventListener('click', () => {
            if (pageAPI.openPanel) pageAPI.openPanel('password-vault');
        });
    }

    bindSelectSetting('sel-tracking-level', 'privacy.trackingLevel');
    bindCheckboxSetting('chk-doh-enabled', 'privacy.dohEnabled', true);
    const btnClearBrowsingData = document.getElementById('btn-clear-browsing-data');
    if (btnClearBrowsingData) {
        btnClearBrowsingData.addEventListener('click', async () => {
            if (pageAPI.helpClearCache) await pageAPI.helpClearCache().catch(() => {});
            if (pageAPI.clearHistory) await pageAPI.clearHistory().catch(() => {});
            showAlert('Cached files and browsing history cleared.', 'success');
        });
    }

    const btnSetDefaultBrowser = document.getElementById('btn-set-default-browser');
    const lblDefaultBrowserStatus = document.getElementById('lbl-default-browser-status');
    if (btnSetDefaultBrowser) {
        btnSetDefaultBrowser.addEventListener('click', async () => {
            if (pageAPI.helpOpenExternal) {
                await pageAPI.helpOpenExternal('ms-settings:defaultapps').catch(() => {});
            }
            if (lblDefaultBrowserStatus) {
                lblDefaultBrowserStatus.textContent = 'Opened Windows Default Apps — select NORA Browser.';
            }
            showAlert('Opened Windows Default Apps settings.', 'info');
        });
    }

    bindCheckboxSetting('chk-show-home-btn', 'toolbar.showHomeButton', true);
    bindCheckboxSetting('chk-newtab-clock', 'newtab.showClock', true);
    bindSelectSetting('sel-display-lang', 'languages.preferred');
    bindCheckboxSetting('chk-auto-translate', 'languages.autoTranslatePrompt', false);
    bindSelectSetting('sel-default-zoom', 'accessibility.defaultZoom');
    bindCheckboxSetting('chk-high-contrast', 'accessibility.highContrast', false, (on) => {
        document.documentElement.setAttribute('data-high-contrast', on ? 'on' : 'off');
    });
    bindCheckboxSetting('chk-focus-outline', 'accessibility.smoothFocus', true);
    bindCheckboxSetting('chk-memory-saver', 'system.memorySaver', true);
    bindCheckboxSetting('chk-hw-accel', 'system.hardwareAcceleration', true);
    bindSelectSetting('sel-perf-mode', 'system.performanceMode');

    const btnResetSettingsInline = document.getElementById('btn-reset-settings-inline');
    if (btnResetSettingsInline) {
        btnResetSettingsInline.addEventListener('click', async () => {
            if (confirm('Reset settings to defaults? Your saved bookmarks and notes will be preserved.')) {
                await api.resetSettings();
                currentSettings = await api.getSettings();
                await fullRefreshAllModules();
                showAlert('Settings reset to defaults (bookmarks & notes preserved).', 'info');
            }
        });
    }

    function initExtendedSettingsUI(s = {}) {
        const setChk = (id, val, def = true) => {
            const el = document.getElementById(id);
            if (el) el.checked = (typeof val === 'boolean') ? val : def;
        };
        const setSel = (id, val, def) => {
            const el = document.getElementById(id);
            if (el && (val || def)) el.value = val || def;
        };
        setChk('chk-ai-sidebar', s.noraAi?.sidebarEnabled, true);
        setChk('chk-ai-nora-engine', s.noraAi?.noraEngineIntegration, true);
        setChk('chk-ai-summary-shortcut', s.noraAi?.summaryShortcut, true);
        setSel('sel-ai-style', s.noraAi?.responseStyle, 'balanced');
        setChk('chk-pw-offer-save', s.passwords?.offerToSave, true);
        setChk('chk-pw-autofill', s.passwords?.autofillForms, true);
        setSel('sel-tracking-level', s.privacy?.trackingLevel, 'standard');
        setChk('chk-doh-enabled', s.privacy?.dohEnabled, true);
        setChk('chk-show-home-btn', s.toolbar?.showHomeButton, true);
        setChk('chk-newtab-clock', s.newtab?.showClock, true);
        setSel('sel-display-lang', s.languages?.preferred, 'en-US');
        setChk('chk-auto-translate', s.languages?.autoTranslatePrompt, false);
        setSel('sel-default-zoom', s.accessibility?.defaultZoom, '100');
        setChk('chk-high-contrast', s.accessibility?.highContrast, false);
        document.documentElement.setAttribute('data-high-contrast', s.accessibility?.highContrast ? 'on' : 'off');
        setChk('chk-focus-outline', s.accessibility?.smoothFocus, true);
        setChk('chk-memory-saver', s.system?.memorySaver, true);
        setChk('chk-hw-accel', s.system?.hardwareAcceleration, true);
        setSel('sel-perf-mode', s.system?.performanceMode, 'balanced');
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
        await renderBackupsHistory();
        initPreservedPreferences(currentSettings);
        initExtendedSettingsUI(currentSettings);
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
