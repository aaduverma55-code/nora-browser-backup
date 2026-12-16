const { ipcMain, shell, clipboard, app } = require("electron");
const fs = require("fs");
const path = require("path");
const { synthesizeNeural, synthesizeLocalWav, cancelActiveTts } = require("./nora-tts");

class IPCHandlers {
    constructor(managers = {}) {
        this.managers = managers;
        this.registeredChannels = [];
    }

    // IPC Handler Register करना
    handle(channel, callback) {
        ipcMain.handle(channel, async (event, ...args) => {
            try {
                return await callback(event, ...args);
            } catch (error) {
                console.error(`NORA IPC Error [${channel}]:`, error);

                return {
                    success: false,
                    error: error.message || "Request failed"
                };
            }
        });

        this.registeredChannels.push(channel);
    }

    // सभी IPC Handlers Register करना
    registerAll() {
        const {
            tabs,
            viewManager,
            windowManager,
            navigation,
            settings,
            session,
            permissions,
            bookmarks,
            history,
            downloads,
            themeManager,
            backupManager,
            shortcutManager,
            workspaceManager,
            splitScreenManager,
            readingListManager,
            mediaManager,
            search,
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
        } = this.managers;

        const getCtx = (event) => {
            try {
                const { BrowserWindow } = require("electron");
                const senderWc = event && event.sender ? event.sender : null;
                const senderWin = senderWc ? BrowserWindow.fromWebContents(senderWc) : null;
                if (senderWin && global.noraWindowContexts && global.noraWindowContexts.has(senderWin.id)) {
                    const ctx = global.noraWindowContexts.get(senderWin.id);
                    return { ...ctx, windowId: senderWin.id };
                }
                if (senderWc && global.noraWindowContexts) {
                    for (const [winId, ctx] of global.noraWindowContexts.entries()) {
                        if (!ctx || !ctx.win || ctx.win.isDestroyed()) continue;
                        if (ctx.win.webContents === senderWc) {
                            return { ...ctx, windowId: winId };
                        }
                        if (ctx.viewManager && ctx.viewManager.views) {
                            for (const view of ctx.viewManager.views.values()) {
                                try {
                                    if (view && view.webContents === senderWc) {
                                        return { ...ctx, windowId: winId };
                                    }
                                } catch (_) {}
                            }
                        }
                    }
                }
            } catch (_) {}
            const mainWin = windowManager?.getMainWindow ? windowManager.getMainWindow() : null;
            return {
                win: mainWin,
                windowId: (mainWin && !mainWin.isDestroyed()) ? mainWin.id : null,
                tabs,
                viewManager,
                navigation,
                isNothingMode: false
            };
        };

        const broadcast = (channel, ...args) => {
            const win = windowManager?.getMainWindow ? windowManager.getMainWindow() : null;
            if (win && !win.isDestroyed()) {
                win.webContents.send(channel, ...args);
            }
        };

        const broadcastCtx = (ctx, channel, ...args) => {
            const w = (ctx && ctx.win) || (windowManager?.getMainWindow ? windowManager.getMainWindow() : null);
            if (w && !w.isDestroyed()) {
                w.webContents.send(channel, ...args);
            }
        };

        const broadcastAllWindows = (channel, ...args) => {
            const sentIds = new Set();
            const mainWin = windowManager?.getMainWindow ? windowManager.getMainWindow() : null;
            if (mainWin && !mainWin.isDestroyed()) {
                sentIds.add(mainWin.id);
                mainWin.webContents.send(channel, ...args);
            }
            if (global.noraWindowContexts) {
                for (const ctx of global.noraWindowContexts.values()) {
                    const w = ctx && ctx.win;
                    if (w && !w.isDestroyed() && !sentIds.has(w.id)) {
                        sentIds.add(w.id);
                        w.webContents.send(channel, ...args);
                    }
                }
            }
        };

        // Window Controls
        if (windowManager) {
            this.handle("window:minimize", (event) => {
                const { win } = getCtx(event);
                if (win && !win.isDestroyed()) win.minimize();
                else windowManager.minimizeWindow();
                return true;
            });

            this.handle("window:maximize", (event) => {
                const { win } = getCtx(event);
                if (win && !win.isDestroyed()) {
                    if (win.isMaximized()) { win.unmaximize(); return false; }
                    win.maximize();
                    return true;
                }
                return windowManager.maximizeWindow();
            });

            this.handle("window:close", (event) => {
                const { win } = getCtx(event);
                if (win && !win.isDestroyed()) win.close();
                else windowManager.closeWindow();
                return true;
            });

            this.handle("window:open-new", () => {
                if (typeof global.noraCreateBrowserWindow === 'function') {
                    return Boolean(global.noraCreateBrowserWindow({ isNothingMode: false }));
                }
                if (windowManager.createMainWindow) {
                    const newWin = windowManager.createMainWindow();
                    if (newWin && viewManager && typeof viewManager.attachWindowEvents === 'function') {
                        viewManager.attachWindowEvents(newWin);
                    }
                    return Boolean(newWin);
                }
                return false;
            });

            this.handle("window:open-nothing", (_, url = 'nora://newtab') => {
                if (typeof global.noraCreateBrowserWindow === 'function') {
                    return Boolean(global.noraCreateBrowserWindow({ isNothingMode: true, initialUrl: url }));
                }
                return false;
            });

            this.handle("window:is-maximized", (event) => {
                const { win } = getCtx(event);
                if (win && !win.isDestroyed()) return win.isMaximized();
                return windowManager.isMaximized ? windowManager.isMaximized() : false;
            });
        }

        // Overlay control
        if (viewManager) {
            this.handle('overlay:set', (event, isOpen) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                if (typeof vm.setOverlay === 'function') {
                    return vm.setOverlay(isOpen);
                }
                return false;
            });
        }
        if (viewManager) {
            this.handle("view:set-bounds", (event, bounds) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                vm.setBounds(bounds);
                return true;
            });
        }

        // Tabs
        if (tabs) {
            this.handle("tabs:get-all", (event) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).getAllTabs();
            });

            this.handle("tabs:get-active", (event) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).getActiveTab();
            });

            this.handle("tabs:create", (event, url) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const tab = tMgr.createTab(url, ctx.isNothingMode ? { isPrivate: true } : {});

                if (vm) {
                    vm.createView(tab, ctx.session ? { session: ctx.session } : {});
                    vm.switchView(tab.id);
                }

                broadcastCtx(ctx, "tab:created", tab);
                return tab;
            });

            this.handle("tabs:close", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                if (!tMgr) return false;

                const closed = tMgr.closeTab(tabId);
                if (!closed) return false; // Tab was locked or invalid

                if (vm) {
                    vm.closeView(tabId);
                }

                broadcastCtx(ctx, "tab:closed", tabId);

                const nextActive = tMgr.getActiveTab();
                if (nextActive && vm) {
                    vm.switchView(nextActive.id);
                }
                if (nextActive) {
                    broadcastCtx(ctx, "tab:switched", nextActive);
                }

                return closed;
            });

            this.handle("tabs:switch", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const switched = tMgr.switchTab(tabId);

                if (vm && switched) {
                    vm.switchView(tabId);
                }
                if (switched) {
                    const active = tMgr.getActiveTab();
                    if (active) broadcastCtx(ctx, "tab:switched", active);
                }

                return switched;
            });

            this.handle("tabs:duplicate", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const tab = tMgr.duplicateTab(tabId);

                if (vm && tab) {
                    vm.createView(tab, ctx.session ? { session: ctx.session } : {});
                    vm.switchView(tab.id);
                }

                broadcastCtx(ctx, "tab:created", tab);
                return tab;
            });

            // PLAN C: Tab Groups
            this.handle("tabs:create-group", (event, name, color) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).createGroup(name, color);
            });

            this.handle("tabs:get-groups", (event) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).getGroups();
            });

            this.handle("tabs:update-group", (event, id, updates) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).updateGroup(id, updates);
            });

            this.handle("tabs:delete-group", (event, id) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).deleteGroup(id);
            });

            this.handle("tabs:add-to-group", (event, tabId, groupId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const ok = tMgr.addTabToGroup(tabId, groupId);
                if (ok && vm) vm.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:remove-from-group", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const ok = tMgr.removeTabFromGroup(tabId);
                if (ok && vm) vm.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:toggle-group-collapse", (event, groupId) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).toggleGroupCollapse(groupId);
            });

            // PLAN C: Advanced Tab Controls
            this.handle("tabs:pin", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const ok = tMgr.pinTab(tabId);
                if (ok && vm) vm.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:unpin", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const ok = tMgr.unpinTab(tabId);
                if (ok && vm) vm.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:lock", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const ok = tMgr.lockTab(tabId);
                if (ok && vm) vm.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:unlock", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const ok = tMgr.unlockTab(tabId);
                if (ok && vm) vm.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:set-muted", (event, tabId, isMuted) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                if (vm) {
                    return vm.setAudioMuted(tabId, isMuted);
                } else if (tMgr) {
                    return tMgr.setTabMuted(tabId, isMuted);
                }
                return false;
            });

            this.handle("tabs:discard", (event, tabId) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                if (vm && typeof vm.discardView === 'function') {
                    return vm.discardView(tabId);
                }
                return tMgr.discardTab(tabId);
            });

            this.handle("tabs:undiscard", (event, tabId) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).undiscardTab(tabId);
            });

            this.handle("tabs:search", (event, query) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).searchTabs(query);
            });

            this.handle("tabs:reorder", (event, tabId, targetIndex) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).moveTab(tabId, targetIndex);
            });

            this.handle("tabs:restore-last-closed", (event) => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                const tab = tMgr.restoreLastClosedTab();
                if (tab && vm) {
                    vm.createView(tab, ctx.session ? { session: ctx.session } : {});
                    vm.switchView(tab.id);
                    broadcastCtx(ctx, "tab:created", tab);
                }
                return tab;
            });

            this.handle("tabs:get-recently-closed", (event) => {
                const ctx = getCtx(event);
                return (ctx.tabs || tabs).getClosedTabs();
            });
        }

        // Navigation
        if (navigation) {
            this.handle("navigation:back", (event) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                const nav = ctx.navigation || navigation;
                const ok = (vm && typeof vm.goBackActiveTab === 'function')
                    ? vm.goBackActiveTab()
                    : nav.back();
                return ok;
            });

            this.handle("navigation:forward", (event) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                const nav = ctx.navigation || navigation;
                const ok = (vm && typeof vm.goForwardActiveTab === 'function')
                    ? vm.goForwardActiveTab()
                    : nav.forward();
                return ok;
            });

            this.handle("navigation:reload", (event) => {
                const ctx = getCtx(event);
                return (ctx.navigation || navigation).reload();
            });

            this.handle("navigation:hard-reload", (event) => {
                const ctx = getCtx(event);
                return (ctx.navigation || navigation).hardReload();
            });

            this.handle("navigation:stop", (event) => {
                const ctx = getCtx(event);
                return (ctx.navigation || navigation).stop();
            });

            this.handle("navigation:navigate", (event, url) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                const nav = ctx.navigation || navigation;
                const senderId = event && event.sender ? event.sender.id : null;
                const senderTabId = (vm && typeof vm.getTabIdByWebContentsId === 'function' && senderId)
                    ? vm.getTabIdByWebContentsId(senderId)
                    : null;
                if (senderTabId) {
                    const targetView = vm.getView(senderTabId);
                    if (typeof vm.setSplitFocusByTabId === 'function') vm.setSplitFocusByTabId(senderTabId);
                    if (targetView && targetView.webContents && !targetView.webContents.isDestroyed()) {
                        return nav.navigate(url, targetView.webContents);
                    }
                }
                const focusedWc = (vm && typeof vm.getFocusedSplitWebContents === 'function')
                    ? vm.getFocusedSplitWebContents()
                    : null;
                return nav.navigate(url, focusedWc);
            });

            this.handle("navigation:status", (event) => {
                const ctx = getCtx(event);
                const nav = ctx.navigation || navigation;
                const vm = ctx.viewManager || viewManager;
                const status = nav.getNavigationStatus();
                if (vm && typeof vm.getTabNavFlags === 'function') {
                    const wc = vm.getActiveWebContents();
                    const flags = vm.getTabNavFlags(vm.activeTabId, wc);
                    return { ...status, ...flags };
                }
                return status;
            });
        }

        // Bookmarks
        if (bookmarks) {
            this.handle("bookmarks:get-all", () => {
                return bookmarks.getAllBookmarks();
            });

            this.handle("bookmarks:search", (_, query) => {
                return bookmarks.searchBookmarks(query);
            });

            this.handle("bookmarks:add", (_, url, title, folder) => {
                return bookmarks.addBookmark(url, title, folder);
            });

            this.handle("bookmarks:update", (_, id, updates) => {
                return bookmarks.updateBookmark(id, updates);
            });

            this.handle("bookmarks:delete", (_, id) => {
                return bookmarks.deleteBookmark(id);
            });

            this.handle("bookmarks:clear", () => {
                return bookmarks.clearBookmarks();
            });
        }

        // History
        if (history) {
            this.handle("history:get-all", () => {
                return history.getAllHistory();
            });

            this.handle("history:search", (_, query) => {
                return history.searchHistory(query);
            });

            this.handle("history:delete", (_, id) => {
                return history.deleteEntry(id);
            });

            this.handle("history:clear", () => {
                return history.clearHistory();
            });
        }

        // Downloads
        if (downloads) {
            this.handle("downloads:get-all", () => {
                return downloads.getAllDownloads();
            });

            this.handle("downloads:open-folder", () => {
                return downloads.openDownloadFolder();
            });

            this.handle("downloads:open-file", (_, id) => {
                return downloads.openDownloadedFile(id);
            });

            this.handle("downloads:clear", () => {
                return downloads.clearDownloadHistory();
            });

            this.handle("downloads:set-path", (_, newPath) => {
                return downloads.setDownloadPath(newPath);
            });
        }

        // Settings (Universal)
        if (settings) {
            this.handle("settings:get-all", () => {
                return settings.getAll();
            });

            this.handle("settings:get", (_, key) => {
                return settings.get(key);
            });

            this.handle("settings:set", (_, key, value) => {
                const res = settings.set(key, value);
                if (key === 'searchEngine' && search && typeof search.setSearchEngine === 'function') {
                    try { search.setSearchEngine(value); } catch (_) {}
                }
                broadcast("settings:changed", key, value, settings.getAll());
                return res;
            });

            this.handle("settings:reset", () => {
                const res = settings.reset();
                broadcast("settings:changed", "*", null, settings.getAll());
                return res;
            });
        }

        // Module 1: Appearance & Themes
        if (themeManager) {
            this.handle("themes:get-all", () => {
                return themeManager.getAllThemes();
            });

            this.handle("themes:get-presets", () => {
                return themeManager.getAllPresets();
            });

            this.handle("themes:get-custom", () => {
                return themeManager.getCustomThemes();
            });

            this.handle("themes:apply", (_, themeId) => {
                const theme = themeManager.applyTheme(themeId);
                broadcast("settings:changed", "appearance", null, settings.getAll());
                return theme;
            });

            this.handle("themes:save-custom", (_, themeData) => {
                const saved = themeManager.saveCustomTheme(themeData);
                broadcast("settings:changed", "appearance.customThemes", themeManager.getCustomThemes(), settings.getAll());
                return saved;
            });

            this.handle("themes:rename-custom", (_, id, newName) => {
                return themeManager.renameCustomTheme(id, newName);
            });

            this.handle("themes:delete-custom", (_, id) => {
                const deleted = themeManager.deleteCustomTheme(id);
                broadcast("settings:changed", "appearance.customThemes", themeManager.getCustomThemes(), settings.getAll());
                return deleted;
            });

            this.handle("themes:export", (_, id) => {
                return themeManager.exportTheme(id);
            });

            this.handle("themes:import", (_, themeJson) => {
                const imported = themeManager.importTheme(themeJson);
                broadcast("settings:changed", "appearance.customThemes", themeManager.getCustomThemes(), settings.getAll());
                return imported;
            });

            this.handle("themes:reset-default", () => {
                const def = themeManager.restoreDefaultTheme();
                broadcast("settings:changed", "appearance", null, settings.getAll());
                return def;
            });
        }

        // Module 2: Toolbar Designer
        this.handle("toolbar:get-layout", () => {
            return settings ? settings.get('toolbar') : null;
        });

        this.handle("toolbar:set-layout", (_, layout) => {
            if (!settings || !layout) return false;
            const res = settings.set('toolbar', layout);
            broadcast("settings:changed", "toolbar", layout, settings.getAll());
            return res;
        });

        this.handle("toolbar:reset-default", () => {
            if (!settings) return false;
            const res = settings.set('toolbar', settings.defaults.toolbar);
            broadcast("settings:changed", "toolbar", settings.defaults.toolbar, settings.getAll());
            return res;
        });

        // Module 3: Sidebar Designer
        this.handle("sidebar:get-config", () => {
            return settings ? settings.get('sidebar') : null;
        });

        this.handle("sidebar:set-config", (_, config) => {
            if (!settings || !config) return false;
            const res = settings.set('sidebar', config);
            broadcast("settings:changed", "sidebar", config, settings.getAll());
            return res;
        });

        this.handle("sidebar:reset-default", () => {
            if (!settings) return false;
            const res = settings.set('sidebar', settings.defaults.sidebar);
            broadcast("settings:changed", "sidebar", settings.defaults.sidebar, settings.getAll());
            return res;
        });

        // Module 4: Tab Customizer
        this.handle("tab-custom:get-config", () => {
            return settings ? settings.get('tabs') : null;
        });

        this.handle("tab-custom:set-config", (_, config) => {
            if (!settings || !config) return false;
            const res = settings.set('tabs', config);
            broadcast("settings:changed", "tabs", config, settings.getAll());
            return res;
        });

        this.handle("tab-custom:reset-default", () => {
            if (!settings) return false;
            const res = settings.set('tabs', settings.defaults.tabs);
            broadcast("settings:changed", "tabs", settings.defaults.tabs, settings.getAll());
            return res;
        });

        // Module 5: New Tab Customizer
        this.handle("newtab:get-full-config", () => {
            return settings ? settings.get('newtab') : null;
        });

        this.handle("newtab:set-full-config", (_, config) => {
            if (!settings || !config) return false;
            const res = settings.set('newtab', config);
            broadcast("settings:changed", "newtab", config, settings.getAll());
            return res;
        });

        this.handle("newtab:reset-config", () => {
            if (!settings) return false;
            const res = settings.set('newtab', settings.defaults.newtab);
            broadcast("settings:changed", "newtab", settings.defaults.newtab, settings.getAll());
            return res;
        });

        this.handle("newtab:get-recent-history", () => {
            return history ? history.getAllHistory().slice(0, 16) : [];
        });

        // Module 6: Keyboard Shortcut Manager
        if (shortcutManager) {
            this.handle("shortcuts:get-all", () => {
                return shortcutManager.getAllShortcutsInfo();
            });

            this.handle("shortcuts:update", (_, actionId, shortcutStr) => {
                try {
                    const res = shortcutManager.updateBinding(actionId, shortcutStr);
                    broadcast("settings:changed", "shortcuts", shortcutManager.getBindings(), settings.getAll());
                    return { success: true, bindings: res };
                } catch (err) {
                    return { success: false, reason: err.message };
                }
            });

            this.handle("shortcuts:detect-conflict", (_, actionId, shortcutStr) => {
                return shortcutManager.detectConflict(actionId, shortcutStr);
            });

            this.handle("shortcuts:validate", (_, shortcutStr) => {
                return shortcutManager.validateShortcut(shortcutStr);
            });

            this.handle("shortcuts:reset-defaults", () => {
                const res = shortcutManager.resetDefaults();
                broadcast("settings:changed", "shortcuts", res, settings.getAll());
                return res;
            });

            this.handle("shortcuts:export", () => {
                return shortcutManager.exportShortcuts();
            });

            this.handle("shortcuts:import", (_, data) => {
                const res = shortcutManager.importShortcuts(data);
                broadcast("settings:changed", "shortcuts", res, settings.getAll());
                return res;
            });

            this.handle("shortcuts:set-recording", (_, isRec) => {
                return shortcutManager.setRecording(Boolean(isRec));
            });
        }

        // Module 8: Backup & Restore
        if (backupManager) {
            this.handle("backup:create", (_, label) => {
                return backupManager.createBackup(label);
            });

            this.handle("backup:list", () => {
                return backupManager.listBackups();
            });

            this.handle("backup:restore", (_, input) => {
                const res = backupManager.restoreBackup(input);
                broadcast("settings:changed", "*", null, settings.getAll());
                return res;
            });

            this.handle("backup:export-settings", () => {
                return backupManager.exportSettingsFile();
            });
        }

        // Session
        if (session) {
            this.handle("session:load", () => {
                return session.loadSession();
            });

            this.handle("session:save", (_, tabsList, activeTabId) => {
                return session.saveSession(tabsList, activeTabId);
            });

            this.handle("session:clear", () => {
                return session.clearSession();
            });
        }

        // Permissions
        if (permissions) {
            this.handle("permissions:get-all", () => {
                return permissions.getAllPermissions();
            });

            this.handle("permissions:set", (_, permission, allowed) => {
                return permissions.setPermission(permission, allowed);
            });

            this.handle("permissions:reset", () => {
                return permissions.resetPermissions();
            });

            this.handle("permissions:get-origin", (_, urlOrOrigin, permission) => {
                if (permission) {
                    return permissions.getOriginPermission(urlOrOrigin, permission);
                }
                return permissions.getAllOriginPermissions();
            });

            this.handle("permissions:set-origin", (_, urlOrOrigin, permission, state) => {
                return permissions.setOriginPermission(urlOrOrigin, permission, state);
            });
        }

        // External Links
        this.handle("shell:open-external", async (_, url) => {
            const parsedURL = new URL(url);

            if (!["https:", "http:", "mailto:"].includes(parsedURL.protocol)) {
                throw new Error("Unsupported external URL");
            }

            await shell.openExternal(parsedURL.href);
            return true;
        });

        // New Tab Page Internal API (Backwards compatibility)
        this.handle("newtab:get-history", () => {
            return history ? history.getAllHistory().slice(0, 50) : [];
        });

        this.handle("newtab:get-bookmarks", () => {
            return bookmarks ? bookmarks.getAllBookmarks() : [];
        });

        this.handle("newtab:get-shortcuts", () => {
            return settings ? (settings.get('newTabShortcuts') || []) : [];
        });

        this.handle("newtab:save-shortcuts", (_, shortcuts) => {
            if (!settings || !Array.isArray(shortcuts)) return false;
            return settings.set('newTabShortcuts', shortcuts);
        });

        this.handle("newtab:open-url", (event, url, newTab) => {
            if (!url) return false;
            const ctx = getCtx(event);
            const tMgr = ctx.tabs || tabs;
            const vm = ctx.viewManager || viewManager;
            const nav = ctx.navigation || navigation;
            if (newTab) {
                if (tMgr) {
                    const tab = tMgr.createTab(url);
                    if (vm) {
                        vm.createView(tab);
                        vm.switchView(tab.id);
                        broadcastCtx(ctx, 'tab:created', tab);
                    }
                    return tab;
                }
            } else if (nav) {
                const senderId = event && event.sender ? event.sender.id : null;
                const senderTabId = (vm && typeof vm.getTabIdByWebContentsId === 'function' && senderId)
                    ? vm.getTabIdByWebContentsId(senderId)
                    : null;
                if (senderTabId) {
                    const targetView = vm.getView(senderTabId);
                    if (typeof vm.setSplitFocusByTabId === 'function') vm.setSplitFocusByTabId(senderTabId);
                    if (targetView && targetView.webContents && !targetView.webContents.isDestroyed()) {
                        return nav.navigate(url, targetView.webContents);
                    }
                }
                return nav.navigate(url);
            }
            return false;
        });

        this.handle("newtab:get-closed-tabs", () => {
            return tabs ? tabs.getClosedTabs() : [];
        });

        this.handle("newtab:restore-closed-tab", (_, url) => {
            if (!url || !tabs) return false;
            const tab = tabs.createTab(url);
            if (viewManager) {
                viewManager.createView(tab);
                viewManager.switchView(tab.id);
                broadcast('tab:created', tab);
            }
            return tab;
        });

        this.handle("newtab:clear-closed-tabs", () => {
            return tabs ? tabs.clearClosedTabs() : true;
        });

        this.handle("newtab:search", (event, query) => {
            if (!query) return false;
            const ctx = getCtx(event);
            const vm = ctx.viewManager || viewManager;
            const nav = ctx.navigation || navigation;
            if (!nav) return false;
            const senderId = event && event.sender ? event.sender.id : null;
            const senderTabId = (vm && typeof vm.getTabIdByWebContentsId === 'function' && senderId)
                ? vm.getTabIdByWebContentsId(senderId)
                : null;
            if (senderTabId) {
                const targetView = vm.getView(senderTabId);
                if (typeof vm.setSplitFocusByTabId === 'function') vm.setSplitFocusByTabId(senderTabId);
                if (targetView && targetView.webContents && !targetView.webContents.isDestroyed()) {
                    return nav.navigate(query, targetView.webContents);
                }
            }
            return nav.navigate(query);
        });

        // PLAN C: Split Screen Management
        if (viewManager) {
            this.handle("split:enable", (event, primaryTabId, secondaryTabId, orientation, ratio) => {
                const ctx = getCtx(event);
                return (ctx.viewManager || viewManager).enableSplitScreen(primaryTabId, secondaryTabId, orientation, ratio);
            });

            this.handle("split:disable", (event) => {
                const ctx = getCtx(event);
                return (ctx.viewManager || viewManager).disableSplitScreen();
            });

            this.handle("split:set-ratio", (event, ratio) => {
                const ctx = getCtx(event);
                return (ctx.viewManager || viewManager).setSplitRatio(ratio);
            });

            this.handle("split:set-orientation", (event, orientation) => {
                const ctx = getCtx(event);
                return (ctx.viewManager || viewManager).setSplitOrientation(orientation);
            });

            this.handle("split:swap", (event) => {
                const ctx = getCtx(event);
                return (ctx.viewManager || viewManager).swapSplitPanels();
            });

            this.handle("split:get-state", (event) => {
                const ctx = getCtx(event);
                return (ctx.viewManager || viewManager).getSplitState();
            });

            // PLAN C: Page Experience (Find, Zoom, DevTools, Print, Save, Reader, PiP)
            this.handle("view:find-in-page", (event, text, options, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.findInPage(tabId, text, options);
            });

            this.handle("view:stop-find", (event, action, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.stopFindInPage(tabId, action);
            });

            this.handle("zoom:in", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.zoomIn(tabId);
            });

            this.handle("zoom:out", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.zoomOut(tabId);
            });

            this.handle("zoom:reset", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.zoomReset(tabId);
            });

            this.handle("zoom:get", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return Math.round(vm.getZoomFactor(tabId) * 100);
            });

            this.handle("zoom:set", (event, factor, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.setZoomFactor(factor, tabId);
            });

            this.handle("view:zoom-in", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.zoomIn(tabId);
            });

            this.handle("view:zoom-out", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.zoomOut(tabId);
            });

            this.handle("view:zoom-reset", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.zoomReset(tabId);
            });

            this.handle("view:get-zoom", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return Math.round(vm.getZoomFactor(tabId) * 100);
            });

            this.handle("view:set-zoom", (event, level, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.setZoomFactor(level, tabId);
            });

            this.handle("view:open-devtools", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.openDevTools(tabId);
            });

            this.handle("view:print", (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return vm.printPage(tabId);
            });

            this.handle("view:save-page", async (event, filePath, tabId) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                if (!filePath && vm) {
                    const { triggerSavePage } = require('./page-context-menu');
                    const v = vm.getView(tabId || vm.activeTabId);
                    if (v && v.webContents && !v.webContents.isDestroyed()) {
                        await triggerSavePage(v.webContents, ctx.win || vm.getMainWindow());
                        return true;
                    }
                    return false;
                }
                return await vm.savePage(tabId, filePath);
            });

            this.handle("view:extract-reader", async (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return await vm.extractReaderContent(tabId);
            });

            this.handle("view:toggle-pip", async (event, tabId) => {
                const vm = getCtx(event).viewManager || viewManager;
                return await vm.togglePictureInPicture(tabId);
            });
        }

        // PLAN C: Workspaces System
        if (workspaceManager) {
            this.handle("workspaces:get-all", () => {
                return workspaceManager.getAll();
            });

            this.handle("workspaces:get-active", () => {
                return workspaceManager.getActiveWorkspace();
            });

            this.handle("workspaces:create", (_, data) => {
                return workspaceManager.create(data);
            });

            this.handle("workspaces:update", (_, id, updates) => {
                return workspaceManager.update(id, updates);
            });

            this.handle("workspaces:delete", (_, id) => {
                return workspaceManager.delete(id);
            });

            this.handle("workspaces:switch", (_, id) => {
                const targetWs = workspaceManager.setActiveWorkspace(id);
                if (!targetWs) return false;

                if (tabs) {
                    const wsTabs = tabs.getTabsForWorkspace(id);
                    if (wsTabs.length > 0) {
                        const targetTab = wsTabs[0];
                        tabs.switchTab(targetTab.id);
                        if (viewManager) {
                            viewManager.switchView(targetTab.id);
                        }
                    } else {
                        const newTab = tabs.createTab('nora://newtab', { workspaceId: id });
                        if (viewManager) {
                            viewManager.createView(newTab);
                            viewManager.switchView(newTab.id);
                            broadcast("tab:created", newTab);
                        }
                    }
                }

                broadcast("workspace:switched", targetWs);
                return targetWs;
            });
        }

        // PLAN C: Advanced Named Sessions & Crash Recovery
        if (session) {
            this.handle("session:save-named", (_, name, notes) => {
                const tabsList = tabs ? tabs.getAllTabs() : [];
                const activeTab = tabs ? tabs.getActiveTab() : null;
                return session.saveNamedSession(name, tabsList, activeTab ? activeTab.id : null, notes);
            });

            this.handle("session:get-named", () => {
                return session.getNamedSessions();
            });

            this.handle("session:load-named", (_, name) => {
                const loaded = session.loadNamedSession(name);
                if (!loaded || !Array.isArray(loaded.tabs) || loaded.tabs.length === 0) return null;

                if (tabs && viewManager) {
                    const currentTabs = [...tabs.getAllTabs()];
                    for (const t of currentTabs) {
                        viewManager.closeView(t.id);
                        tabs.closeTab(t.id);
                        broadcast("tab:closed", t.id);
                    }
                    let firstTab = null;
                    loaded.tabs.forEach(tabData => {
                        const newTab = tabs.createTab(tabData.url || 'nora://newtab', {
                            pinned: tabData.pinned,
                            groupId: tabData.groupId,
                            workspaceId: tabData.workspaceId
                        });
                        if (tabData.title) newTab.title = tabData.title;
                        viewManager.createView(newTab);
                        if (!firstTab) firstTab = newTab;
                        broadcast("tab:created", newTab);
                    });
                    if (firstTab) {
                        tabs.switchTab(firstTab.id);
                        viewManager.switchView(firstTab.id);
                    }
                }
                return loaded;
            });

            this.handle("session:delete-named", (_, name) => {
                return session.deleteNamedSession(name);
            });

            this.handle("session:export", (_, filePath, name) => {
                return session.exportSession(filePath, name);
            });

            this.handle("session:import", (_, filePath) => {
                return session.importSession(filePath);
            });

            this.handle("session:check-crash-recovery", () => {
                return session.checkCrashRecovery();
            });

            this.handle("session:restore-crash-recovery", () => {
                const recovery = session.restoreCrashRecovery();
                if (!recovery || !Array.isArray(recovery.tabs) || recovery.tabs.length === 0) return null;

                if (tabs && viewManager) {
                    const currentTabs = [...tabs.getAllTabs()];
                    for (const t of currentTabs) {
                        viewManager.closeView(t.id);
                        tabs.closeTab(t.id);
                        broadcast("tab:closed", t.id);
                    }
                    let firstTab = null;
                    recovery.tabs.forEach(tabData => {
                        const newTab = tabs.createTab(tabData.url || 'nora://newtab', {
                            pinned: tabData.pinned,
                            groupId: tabData.groupId,
                            workspaceId: tabData.workspaceId
                        });
                        if (tabData.title) newTab.title = tabData.title;
                        viewManager.createView(newTab);
                        if (!firstTab) firstTab = newTab;
                        broadcast("tab:created", newTab);
                    });
                    if (firstTab) {
                        tabs.switchTab(firstTab.id);
                        viewManager.switchView(firstTab.id);
                    }
                }
                return recovery;
            });
        }

        // PLAN C: Advanced Search System
        if (search) {
            this.handle("search:get-engines", () => {
                return search.getEngines();
            });

            this.handle("search:get-active", () => {
                return search.getActiveEngine();
            });

            this.handle("search:set-engine", (_, id) => {
                return search.setActiveEngine(id);
            });

            this.handle("help:get-system-info", (event) => {
                const os = require("os");
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                const wc = vm && typeof vm.getActiveWebContents === 'function' ? vm.getActiveWebContents() : null;
                return {
                    version: 'v1.0.0',
                    platform: os.platform(),
                    release: os.release(),
                    arch: os.arch(),
                    electron: process.versions.electron || '',
                    chrome: process.versions.chrome || '',
                    activeUrl: (wc && !wc.isDestroyed()) ? wc.getURL() : 'nora://help'
                };
            });

            this.handle("help:capture-screenshot", async (event) => {
                const fs = require("fs");
                const path = require("path");
                const { app } = require("electron");
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                const tMgr = ctx.tabs || tabs;
                try {
                    let targetWc = null;
                    if (tMgr && vm && typeof tMgr.getAllTabs === 'function') {
                        const otherTab = tMgr.getAllTabs().find(t => t && t.url && !t.url.startsWith('nora://help'));
                        const otherView = otherTab ? vm.getView(otherTab.id) : null;
                        if (otherView && otherView.webContents && !otherView.webContents.isDestroyed()) {
                            targetWc = otherView.webContents;
                        }
                    }
                    if (!targetWc && ctx.win && !ctx.win.isDestroyed()) {
                        targetWc = ctx.win.webContents;
                    }
                    if (!targetWc) return { ok: false };
                    const img = await targetWc.capturePage();
                    if (!img || img.isEmpty()) return { ok: false };
                    const pngBuf = img.toPNG();
                    const userDataDir = (app && typeof app.getPath === 'function') ? app.getPath('userData') : process.cwd();
                    const feedbackDir = process.env.NORA_FEEDBACK_DIR || path.resolve(userDataDir, '..', 'feedback-reports');
                    if (!fs.existsSync(feedbackDir)) fs.mkdirSync(feedbackDir, { recursive: true });
                    const filePath = path.join(feedbackDir, `screenshot-${Date.now()}.png`);
                    fs.writeFileSync(filePath, pngBuf);
                    return { ok: true, filePath, dataUrl: `data:image/png;base64,${pngBuf.toString('base64')}` };
                } catch (_) {
                    return { ok: false };
                }
            });

            this.handle("help:save-report", (_, reportText) => {
                const fs = require("fs");
                const path = require("path");
                const { app } = require("electron");
                try {
                    const userDataDir = (app && typeof app.getPath === 'function') ? app.getPath('userData') : process.cwd();
                    const feedbackDir = process.env.NORA_FEEDBACK_DIR || path.resolve(userDataDir, '..', 'feedback-reports');
                    if (!fs.existsSync(feedbackDir)) fs.mkdirSync(feedbackDir, { recursive: true });
                    const filePath = path.join(feedbackDir, `report-${Date.now()}.txt`);
                    fs.writeFileSync(filePath, String(reportText || ''), 'utf8');
                    return { ok: true, filePath };
                } catch (_) {
                    return { ok: false };
                }
            });

            this.handle("help:clear-cache", async () => {
                const { session } = require("electron");
                try {
                    await session.defaultSession.clearCache();
                    return { ok: true };
                } catch (_) {
                    return { ok: false };
                }
            });

            this.handle("help:reset-bounds", (event) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                if (vm && typeof vm.updateLayout === 'function') {
                    vm.updateLayout();
                    return { ok: true };
                }
                return { ok: false };
            });

            this.handle("help:export-diagnostic", (event) => {
                const fs = require("fs");
                const path = require("path");
                const os = require("os");
                const { app } = require("electron");
                try {
                    const ctx = getCtx(event);
                    const tMgr = ctx.tabs || tabs;
                    const userDataDir = (app && typeof app.getPath === 'function') ? app.getPath('userData') : process.cwd();
                    const feedbackDir = process.env.NORA_FEEDBACK_DIR || path.resolve(userDataDir, '..', 'feedback-reports');
                    if (!fs.existsSync(feedbackDir)) fs.mkdirSync(feedbackDir, { recursive: true });
                    const filePath = path.join(feedbackDir, `diagnostic-${Date.now()}.log`);
                    const diag = {
                        timestamp: new Date().toISOString(),
                        version: 'v1.0.0',
                        os: `${os.platform()} ${os.release()} (${os.arch()})`,
                        electron: process.versions.electron,
                        chrome: process.versions.chrome,
                        userDataDir,
                        openTabsCount: tMgr && typeof tMgr.getAllTabs === 'function' ? tMgr.getAllTabs().length : 0,
                        adBlockerEnabled: Boolean(adBlocker && adBlocker.isEnabled && adBlocker.isEnabled())
                    };
                    fs.writeFileSync(filePath, JSON.stringify(diag, null, 2), 'utf8');
                    return { ok: true, filePath };
                } catch (_) {
                    return { ok: false };
                }
            });

            this.handle("help:open-external", async (_, url) => {
                const { shell } = require("electron");
                const raw = String(url || '');
                if (/^(mailto:|https:\/\/mail\.google\.com\/|ms-settings:)/i.test(raw)) {
                    await shell.openExternal(raw);
                    return true;
                }
                return false;
            });

            this.handle("history:remove-url", (_, targetUrl) => {
                try {
                    if (!history || !targetUrl) return false;
                    if (typeof history.deleteEntryByUrl === 'function') {
                        return history.deleteEntryByUrl(targetUrl);
                    }
                    if (Array.isArray(history.history)) {
                        history.history = history.history.filter(h => h && h.url !== targetUrl);
                        if (typeof history.save === 'function') history.save();
                        return true;
                    }
                } catch (_) {}
                return false;
            });

            this.handle("search:trending-and-suggest", async (_, rawQuery = '') => {
                const fs = require("fs");
                const path = require("path");
                const { app } = require("electron");
                const q = String(rawQuery || '').trim();
                const qLower = q.toLowerCase();
                const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
                const items = [];
                const seenText = new Set();

                // 1. Matching Open Tabs (when typing)
                if (q && tabs && typeof tabs.getAllTabs === 'function') {
                    try {
                        for (const t of tabs.getAllTabs()) {
                            if (!t || !t.url || t.url.startsWith('about:')) continue;
                            const titleMatch = String(t.title || '').toLowerCase().includes(qLower);
                            const urlMatch = String(t.url || '').toLowerCase().includes(qLower);
                            if (titleMatch || urlMatch) {
                                items.push({
                                    type: 'tab',
                                    tabId: t.id,
                                    title: t.title || t.url,
                                    url: t.url,
                                    badge: 'Switch to this tab'
                                });
                            }
                            if (items.length >= 2) break;
                        }
                    } catch (_) {}
                }

                // 2. Matching History & Bookmarks
                try {
                    const histList = (history && typeof history.getHistory === 'function') ? history.getHistory() : [];
                    const bmList = (bookmarks && typeof bookmarks.getAllBookmarks === 'function') ? bookmarks.getAllBookmarks() : [];
                    const combined = [...bmList, ...histList];
                    let histCount = 0;
                    for (const h of combined) {
                        if (!h || !h.url || !/^https?:\/\//i.test(h.url)) continue;
                        if (q) {
                            const mTitle = String(h.title || '').toLowerCase().includes(qLower);
                            const mUrl = String(h.url || '').toLowerCase().includes(qLower);
                            if (!mTitle && !mUrl) continue;
                        }
                        if (seenText.has(h.url)) continue;
                        seenText.add(h.url);
                        items.push({
                            type: 'history',
                            title: h.title || h.url,
                            url: h.url
                        });
                        histCount++;
                        if (histCount >= (q ? 3 : 2)) break;
                    }
                } catch (_) {}

                // 3. Trending Searches (when empty) or Live Autocomplete (when typing)
                if (!q) {
                    let trends = [];
                    const userDataDir = (app && typeof app.getPath === 'function') ? app.getPath('userData') : '';
                    const cacheFile = userDataDir ? path.join(userDataDir, 'nora-trending-cache.json') : '';
                    let usedCache = false;
                    if (cacheFile && fs.existsSync(cacheFile)) {
                        try {
                            const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
                            if (cached && Array.isArray(cached.trends) && cached.trends.length > 0 && (Date.now() - (cached.savedAt || 0) < 30 * 60 * 1000)) {
                                trends = cached.trends;
                                usedCache = true;
                            }
                        } catch (_) {}
                    }
                    if (!usedCache) {
                        try {
                            const res = await fetch('https://trends.google.com/trending/rss?geo=IN', {
                                headers: { 'User-Agent': ua },
                                signal: AbortSignal.timeout(2500)
                            });
                            if (res.ok) {
                                const xml = await res.text();
                                const matches = [...xml.matchAll(/<item>[\s\S]*?<title>([^<]+)<\/title>/gi)];
                                trends = matches.map(m => m[1].replace(/&amp;/g, '&').trim()).filter(Boolean).slice(0, 8);
                            }
                        } catch (_) {}
                        if (trends.length === 0) {
                            try {
                                const sg = await fetch('https://suggestqueries.google.com/complete/search?client=firefox&q=trending%20', {
                                    headers: { 'User-Agent': ua },
                                    signal: AbortSignal.timeout(2000)
                                });
                                if (sg.ok) {
                                    const arr = await sg.json();
                                    if (Array.isArray(arr && arr[1])) trends = arr[1].slice(0, 8);
                                }
                            } catch (_) {}
                        }
                        if (trends.length === 0) {
                            trends = ['AI news today', 'India weather forecast', 'Tech jobs hiring', 'Cricket live score', 'Digital marketing skills', 'Stock market today'];
                        }
                        if (cacheFile) {
                            try {
                                if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
                                fs.writeFileSync(cacheFile, JSON.stringify({ savedAt: Date.now(), trends }), 'utf8');
                            } catch (_) {}
                        }
                    }
                    for (const t of trends) {
                        if (seenText.has(t.toLowerCase())) continue;
                        seenText.add(t.toLowerCase());
                        items.push({ type: 'trending', text: t });
                    }
                } else {
                    let suggestions = [];
                    try {
                        const sg = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`, {
                            headers: { 'User-Agent': ua },
                            signal: AbortSignal.timeout(2200)
                        });
                        if (sg.ok) {
                            const arr = await sg.json();
                            if (Array.isArray(arr && arr[1])) suggestions = arr[1].slice(0, 7);
                        }
                    } catch (_) {}
                    if (suggestions.length === 0) {
                        try {
                            const ddg = await fetch(`https://duckduckgo.com/ac/?q=${encodeURIComponent(q)}`, {
                                headers: { 'User-Agent': ua },
                                signal: AbortSignal.timeout(2200)
                            });
                            if (ddg.ok) {
                                const arr = await ddg.json();
                                if (Array.isArray(arr)) suggestions = arr.map(x => x && x.phrase).filter(Boolean).slice(0, 7);
                            }
                        } catch (_) {}
                    }
                    for (const s of suggestions) {
                        if (seenText.has(s.toLowerCase())) continue;
                        seenText.add(s.toLowerCase());
                        items.push({ type: 'suggest', text: s });
                    }
                }

                return { ok: true, mode: q ? 'suggest' : 'trending', items: items.slice(0, 10) };
            });

            this.handle("search:web-query", async (_, query, category = 'all', page = 1) => {
                const SearchManager = require('./search');
                const q = String(query || '').trim();
                const cat = String(category || 'all').toLowerCase();
                const pageNum = Math.max(1, Number(page) || 1);
                if (!q) return { ok: true, query: '', category: cat, page: pageNum, results: [] };

                const cachedPayload = SearchManager.getCachedQuery(cat, q, pageNum);
                if (cachedPayload) {
                    return { ...cachedPayload, cached: true };
                }

                const allowExplicit = SearchManager.hasExplicitAdultIntent(q);
                const bingAdlt = allowExplicit ? 'off' : 'strict';
                const ddgKp = allowExplicit ? '-2' : '1';

                const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
                const stripTags = (s) => String(s || '')
                    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
                    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
                    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
                    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/gi, "'").replace(/&nbsp;/g, ' ')
                    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                const cleanUrl = (raw) => {
                    const unwrapped = SearchManager.unwrapSearchUrl(raw);
                    return (unwrapped && !SearchManager.isFilteredSearchEngineUrl(unwrapped)) ? unwrapped : '';
                };
                const getHostLabel = (uStr) => {
                    try { return new URL(uStr).hostname.replace(/^www\./i, ''); } catch (_) { return ''; }
                };
                const cacheAndReturn = (payload) => {
                    if (payload && payload.ok && Array.isArray(payload.results) && payload.results.length > 0) {
                        SearchManager.setCachedQuery(cat, q, pageNum, payload);
                    }
                    return payload;
                };

                try {
                    if (cat === 'images') {
                        const fetchBingImagePage = async (firstOffset) => {
                            try {
                                const imgUrl = `https://www.bing.com/images/search?q=${encodeURIComponent(q)}&form=HDRSC2&first=${firstOffset}&count=35&adlt=${bingAdlt}`;
                                const imgRes = await SearchManager.httpFetch(imgUrl, {
                                    headers: { 'User-Agent': ua, 'Accept-Language': 'en-IN,en;q=0.9' },
                                    signal: AbortSignal.timeout(6500)
                                });
                                if (!imgRes.ok) return [];
                                const html = await imgRes.text();
                                const out = [];
                                const matches = [...html.matchAll(/m="([^"]*murl[^"]*)"/gi)];
                                for (const m of matches) {
                                    try {
                                        const decoded = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
                                        const obj = JSON.parse(decoded);
                                        if (obj && obj.murl && /^https?:\/\//i.test(obj.murl)) {
                                            if (Number(obj.w) > 0 && Number(obj.w) < 80) continue;
                                            if (/(pixel|spacer|1x1|favicon)/i.test(obj.murl)) continue;
                                            const targetUrl = cleanUrl(obj.purl || obj.murl) || obj.murl;
                                            out.push({
                                                title: stripTags(obj.t || q) || q,
                                                url: targetUrl,
                                                imageUrl: obj.murl,
                                                thumbUrl: obj.turl || obj.murl,
                                                width: Number(obj.w) || 0,
                                                height: Number(obj.h) || 0,
                                                sourceDomain: getHostLabel(targetUrl) || getHostLabel(obj.murl),
                                                snippet: ''
                                            });
                                        }
                                    } catch (_) {}
                                }
                                return out;
                            } catch (_) {
                                return [];
                            }
                        };

                        const fetchWikiCommonsImages = async () => {
                            try {
                                const wUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=20&prop=imageinfo&iiprop=url|size&iiurlwidth=640&format=json`;
                                const wr = await SearchManager.httpFetch(wUrl, {
                                    headers: { 'User-Agent': 'NORABrowser/1.0' },
                                    signal: AbortSignal.timeout(4500)
                                });
                                if (!wr.ok) return [];
                                const wd = await wr.json().catch(() => null);
                                const pages = (wd && wd.query && wd.query.pages) ? Object.values(wd.query.pages) : [];
                                const out = [];
                                for (const p of pages) {
                                    const ii = p && Array.isArray(p.imageinfo) ? p.imageinfo[0] : null;
                                    if (!ii || !ii.url || /\.(svg|pdf|ogv|webm)$/i.test(ii.url)) continue;
                                    out.push({
                                        title: String(p.title || q).replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
                                        url: ii.descriptionurl || ii.url,
                                        imageUrl: ii.url,
                                        thumbUrl: ii.thumburl || ii.url,
                                        width: Number(ii.width) || 0,
                                        height: Number(ii.height) || 0,
                                        sourceDomain: 'commons.wikimedia.org',
                                        snippet: ''
                                    });
                                }
                                return out;
                            } catch (_) {
                                return [];
                            }
                        };

                        const baseFirst = 1 + (pageNum - 1) * 70;
                        const [b1, b2, b3, wkImgs] = await Promise.all([
                            fetchBingImagePage(baseFirst),
                            fetchBingImagePage(baseFirst + 35),
                            pageNum === 1 ? fetchBingImagePage(baseFirst + 70) : Promise.resolve([]),
                            pageNum === 1 ? fetchWikiCommonsImages() : Promise.resolve([])
                        ]);

                        const results = SearchManager.filterCleanImages([...b1, ...b2, ...b3, ...wkImgs], allowExplicit).slice(0, 55);
                        if (results.length > 0) {
                            return cacheAndReturn({ ok: true, query: q, category: cat, page: pageNum, results });
                        }
                    }

                    if (cat === 'news') {
                        const qTokens = SearchManager.getQueryTokens(q);
                        const fetchBingNewsRss = async () => {
                            try {
                                const newsRes = await SearchManager.httpFetch(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=en-IN&adlt=${bingAdlt}`, {
                                    headers: { 'User-Agent': ua },
                                    signal: AbortSignal.timeout(6000)
                                });
                                if (!newsRes.ok) return [];
                                const xml = await newsRes.text();
                                const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
                                const out = [];
                                for (const it of items.slice(0, 18)) {
                                    const block = it[1];
                                    const title = stripTags((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
                                    const rawLink = stripTags((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '');
                                    const urlMatch = rawLink.match(/url=([^&]+)/);
                                    const url = cleanUrl(urlMatch && urlMatch[1] ? decodeURIComponent(urlMatch[1]) : rawLink);
                                    const snippet = stripTags((block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || '').slice(0, 220);
                                    const pubDate = stripTags((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
                                    const source = stripTags((block.match(/<News:Source>([\s\S]*?)<\/News:Source>/i) || [])[1] || '') || getHostLabel(url);
                                    if (title && url && /^https?:\/\//i.test(url)) {
                                        out.push({ title, url, snippet, pubDate, source });
                                    }
                                }
                                return out;
                            } catch (_) { return []; }
                        };

                        const fetchGoogleNewsRss = async () => {
                            try {
                                const gRes = await SearchManager.httpFetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`, {
                                    headers: { 'User-Agent': ua },
                                    signal: AbortSignal.timeout(5500)
                                });
                                if (!gRes.ok) return [];
                                const xml = await gRes.text();
                                const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
                                const out = [];
                                for (const it of items.slice(0, 15)) {
                                    const block = it[1];
                                    const rawTitle = stripTags((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
                                    const link = stripTags((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '');
                                    const pubDate = stripTags((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
                                    const srcMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
                                    const source = srcMatch ? stripTags(srcMatch[1]) : '';
                                    const title = source ? rawTitle.replace(new RegExp(`\\s*-\\s*${source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '').trim() : rawTitle;
                                    const desc = stripTags((block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || '').slice(0, 220);
                                    if (title && link && /^https?:\/\//i.test(link)) {
                                        out.push({ title, url: link, snippet: desc, pubDate, source: source || 'Google News' });
                                    }
                                }
                                return out;
                            } catch (_) { return []; }
                        };

                        const [bingNews, googleNews] = await Promise.all([fetchBingNewsRss(), fetchGoogleNewsRss()]);
                        const merged = [...bingNews, ...googleNews];
                        const seenNews = new Set();
                        const results = [];
                        for (const item of merged) {
                            const hay = `${item.title} ${item.snippet}`.toLowerCase();
                            if (qTokens.length > 0 && !qTokens.some(tok => hay.includes(tok))) continue;
                            const dedup = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48);
                            if (!dedup || seenNews.has(dedup)) continue;
                            seenNews.add(dedup);
                            results.push(item);
                        }
                        results.sort((a, b) => (Date.parse(b.pubDate || '') || 0) - (Date.parse(a.pubDate || '') || 0));
                        return cacheAndReturn({ ok: true, query: q, category: cat, page: pageNum, results: results.slice(0, 20) });
                    }

                    if (cat === 'maps') {
                        const fetchNominatim = async (mapQ) => {
                            const mapRes = await SearchManager.httpFetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(mapQ)}&limit=10&addressdetails=1`, {
                                headers: { 'User-Agent': 'NORA-Browser/1.0 (https://nora-browser.local)' },
                                signal: AbortSignal.timeout(6500)
                            });
                            if (!mapRes.ok) return [];
                            const places = await mapRes.json().catch(() => []);
                            return Array.isArray(places) ? places.map(p => ({
                                title: p.display_name || mapQ,
                                url: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=14/${p.lat}/${p.lon}`,
                                lat: p.lat,
                                lon: p.lon,
                                boundingbox: Array.isArray(p.boundingbox) ? p.boundingbox : null,
                                type: p.type || p.class || 'place',
                                snippet: `Coordinates: ${Number(p.lat).toFixed(4)}, ${Number(p.lon).toFixed(4)}`
                            })) : [];
                        };
                        let results = await fetchNominatim(q);
                        if (results.length === 0 && /\b(near|around|in)\b/i.test(q)) {
                            const simplified = q.replace(/^.*\b(?:near|around|in)\s+/i, '').trim();
                            if (simplified && simplified.toLowerCase() !== q.toLowerCase()) {
                                results = await fetchNominatim(simplified);
                            }
                        }
                        return cacheAndReturn({ ok: true, query: q, category: cat, page: pageNum, results });
                    }

                    const effectiveQ = (cat === 'shopping' || cat === 'videos')
                        ? await SearchManager.correctSearchTypo(q)
                        : q;

                    if (cat === 'shopping') {
                        const storeFilter = 'site:amazon.in OR site:flipkart.com OR site:croma.com OR site:reliancedigital.in OR site:indiamart.com OR site:tatacliq.com OR site:jiomart.com OR site:snapdeal.com OR site:amazon.com OR site:myntra.com OR site:meesho.com';
                        const offset = (pageNum - 1) * 10;
                        const [storeRes, broadRes] = await Promise.all([
                            (noraAI && typeof noraAI.fetchWebSearchSnippets === 'function')
                                ? noraAI.fetchWebSearchSnippets(`${effectiveQ} (${storeFilter})`, 6000, 15, offset)
                                : Promise.resolve(null),
                            (noraAI && typeof noraAI.fetchWebSearchSnippets === 'function')
                                ? noraAI.fetchWebSearchSnippets(`${effectiveQ} buy online price india`, 6000, 12, offset)
                                : Promise.resolve(null)
                        ]);
                        const mergedShop = [
                            ...((storeRes && storeRes.ok && Array.isArray(storeRes.results)) ? storeRes.results : []),
                            ...((broadRes && broadRes.ok && Array.isArray(broadRes.results)) ? broadRes.results : [])
                        ];
                        const rankedShop = SearchManager.filterAndRankShoppingResults(effectiveQ, mergedShop);
                        if (rankedShop.length > 0) {
                            return cacheAndReturn({ ok: true, query: q, normalizedQuery: effectiveQ, category: cat, page: pageNum, results: rankedShop });
                        }
                    }

                    if (cat === 'videos') {
                        const fetchYouTubeDirect = async () => {
                            try {
                                const ytRes = await SearchManager.httpFetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(effectiveQ)}`, {
                                    headers: { 'User-Agent': ua, 'Accept-Language': 'en-IN,en;q=0.9' },
                                    signal: AbortSignal.timeout(5500)
                                });
                                if (!ytRes.ok) return [];
                                const html = await ytRes.text();
                                const marker = 'var ytInitialData = ';
                                const startIdx = html.indexOf(marker);
                                if (startIdx === -1) return [];
                                const sub = html.slice(startIdx + marker.length);
                                const endIdx = sub.indexOf(';</script>');
                                if (endIdx === -1) return [];
                                const data = JSON.parse(sub.slice(0, endIdx));
                                const items = [];
                                const walk = (node) => {
                                    if (!node || typeof node !== 'object' || items.length >= 20) return;
                                    const vr = node.videoRenderer || node.gridVideoRenderer;
                                    if (vr && vr.videoId) {
                                        const vid = vr.videoId;
                                        const title = (vr.title && vr.title.runs ? vr.title.runs.map(r => r.text).join('') : (vr.title && vr.title.simpleText)) || '';
                                        const channel = (vr.ownerText && vr.ownerText.runs && vr.ownerText.runs[0] && vr.ownerText.runs[0].text)
                                            || (vr.longBylineText && vr.longBylineText.runs && vr.longBylineText.runs[0] && vr.longBylineText.runs[0].text)
                                            || (vr.shortBylineText && vr.shortBylineText.runs && vr.shortBylineText.runs[0] && vr.shortBylineText.runs[0].text)
                                            || 'YouTube';
                                        const duration = (vr.lengthText && vr.lengthText.simpleText) || '';
                                        const views = (vr.shortViewCountText && vr.shortViewCountText.simpleText) || (vr.viewCountText && vr.viewCountText.simpleText) || '';
                                        const snippet = [channel, duration, views].filter(Boolean).join(' • ');
                                        if (title) {
                                            items.push({
                                                title,
                                                url: `https://www.youtube.com/watch?v=${vid}`,
                                                thumbUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                                                source: channel,
                                                duration,
                                                snippet
                                            });
                                        }
                                        return;
                                    }
                                    if (Array.isArray(node)) node.forEach(walk);
                                    else Object.values(node).forEach(walk);
                                };
                                walk(data);
                                return items;
                            } catch (_) { return []; }
                        };

                        const fetchDailymotionDirect = async () => {
                            try {
                                const dmUrl = `https://api.dailymotion.com/videos?search=${encodeURIComponent(effectiveQ)}&fields=id,title,thumbnail_720_url,duration,owner.screenname,url&limit=8&page=${pageNum}`;
                                const dmRes = await SearchManager.httpFetch(dmUrl, { signal: AbortSignal.timeout(4000) });
                                if (!dmRes.ok) return [];
                                const dmData = await dmRes.json().catch(() => null);
                                const list = (dmData && Array.isArray(dmData.list)) ? dmData.list : [];
                                return list.map(v => {
                                    const secs = Number(v.duration) || 0;
                                    const mm = Math.floor(secs / 60);
                                    const ss = String(secs % 60).padStart(2, '0');
                                    const duration = secs > 0 ? `${mm}:${ss}` : '';
                                    const channel = v['owner.screenname'] || 'Dailymotion';
                                    return {
                                        title: v.title || effectiveQ,
                                        url: v.url || `https://www.dailymotion.com/video/${v.id}`,
                                        thumbUrl: v.thumbnail_720_url || `https://www.dailymotion.com/thumbnail/video/${v.id}`,
                                        source: channel,
                                        duration,
                                        snippet: [channel, duration, 'Dailymotion'].filter(Boolean).join(' • ')
                                    };
                                });
                            } catch (_) { return []; }
                        };

                        const offset = (pageNum - 1) * 12;
                        const [ytVideos, dmVideos, webVidRes] = await Promise.all([
                            pageNum === 1 ? fetchYouTubeDirect() : Promise.resolve([]),
                            fetchDailymotionDirect(),
                            (noraAI && typeof noraAI.fetchWebSearchSnippets === 'function')
                                ? noraAI.fetchWebSearchSnippets(`${effectiveQ} video youtube OR vimeo OR dailymotion`, 5500, 15, offset)
                                : Promise.resolve(null)
                        ]);
                        const combinedVideos = [
                            ...ytVideos,
                            ...dmVideos,
                            ...((webVidRes && webVidRes.ok && Array.isArray(webVidRes.results)) ? webVidRes.results : [])
                        ];
                        const rankedVideos = SearchManager.filterAndRankVideoResults(effectiveQ, combinedVideos);
                        if (rankedVideos.length > 0) {
                            return cacheAndReturn({ ok: true, query: q, normalizedQuery: effectiveQ, category: cat, page: pageNum, results: rankedVideos });
                        }
                    }

                    const fetchQuickImages = async (imgQuery, limit = 8) => {
                        try {
                            const r = await SearchManager.httpFetch(`https://www.bing.com/images/search?q=${encodeURIComponent(imgQuery)}&form=HDRSC2&adlt=${bingAdlt}`, {
                                headers: { 'User-Agent': ua, 'Accept-Language': 'en-IN,en;q=0.9' },
                                signal: AbortSignal.timeout(3200)
                            });
                            if (!r.ok) return [];
                            const html = await r.text();
                            const out = [];
                            for (const m of html.matchAll(/m="([^"]*murl[^"]*)"/gi)) {
                                if (out.length >= limit) break;
                                try {
                                    const obj = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
                                    if (obj && obj.murl) {
                                        const targetUrl = cleanUrl(obj.purl || obj.murl) || obj.murl;
                                        out.push({ title: obj.t || imgQuery, url: targetUrl, imageUrl: obj.murl, thumbUrl: obj.turl || obj.murl });
                                    }
                                } catch (_) {}
                            }
                            return out;
                        } catch (_) { return []; }
                    };

                    const fetchPageThumb = async (pageUrl) => {
                        try {
                            const yt = String(pageUrl || '').match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
                            if (yt && yt[1]) return `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`;
                            const wiki = String(pageUrl || '').match(/^https?:\/\/([a-z]{2,3})\.wikipedia\.org\/wiki\/([^#?]+)/i);
                            if (wiki) {
                                const wr = await fetch(`https://${wiki[1]}.wikipedia.org/api/rest_v1/page/summary/${wiki[2]}`, {
                                    headers: { 'User-Agent': ua },
                                    signal: AbortSignal.timeout(1800)
                                });
                                if (wr.ok) {
                                    const wd = await wr.json();
                                    if (wd && wd.thumbnail && wd.thumbnail.source) return wd.thumbnail.source;
                                }
                            }
                            const pr = await fetch(pageUrl, {
                                headers: { 'User-Agent': ua, 'Range': 'bytes=0-24576' },
                                signal: AbortSignal.timeout(1800)
                            });
                            if (!pr.ok) return '';
                            const headChunk = (await pr.text()).slice(0, 24576);
                            const og = headChunk.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)
                                || headChunk.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i);
                            if (og && og[1]) {
                                try { return new URL(og[1], pageUrl).toString(); } catch (_) { return og[1]; }
                            }
                        } catch (_) {}
                        return '';
                    };

                    const pageVariants = [
                        q,
                        `${q} overview OR official`,
                        `${q} guide OR tutorial`,
                        `${q} community OR forum`,
                        `${q} site:.in OR site:.org`,
                        `${q} review OR details`
                    ];
                    const baseQ = cat === 'videos'
                        ? `${effectiveQ} video site:youtube.com OR site:vimeo.com`
                        : (pageNum === 1 ? q : pageVariants[(pageNum - 1) % pageVariants.length]);
                    const offset = (pageNum - 1) * 12;

                    const [webRes, rawPreviewImages] = await Promise.all([
                        (noraAI && typeof noraAI.fetchWebSearchSnippets === 'function')
                            ? noraAI.fetchWebSearchSnippets(baseQ, 6500, 18, offset)
                            : Promise.resolve(null),
                        (cat === 'all' && pageNum === 1) ? fetchQuickImages(q, 8) : Promise.resolve([])
                    ]);
                    const previewImages = SearchManager.filterCleanImages(rawPreviewImages, allowExplicit);
                    if (webRes && webRes.ok && Array.isArray(webRes.results) && webRes.results.length > 0) {
                        const filtered = webRes.results
                            .map(r => ({ ...r, url: cleanUrl(r.url) }))
                            .filter(r => r.url);
                        const ordered = cat === 'videos'
                            ? SearchManager.filterAndRankVideoResults(effectiveQ, filtered)
                            : (cat === 'shopping'
                                ? SearchManager.filterAndRankShoppingResults(effectiveQ, filtered)
                                : SearchManager.rankSearchResults(q, filtered, { allowExplicit }));
                        const thumbTasks = ordered.slice(0, 6).map(r => r.thumbUrl ? Promise.resolve(r.thumbUrl) : fetchPageThumb(r.url));
                        const thumbs = await Promise.all(thumbTasks);
                        const enriched = ordered.map((r, idx) => ({
                            ...r,
                            thumbUrl: r.thumbUrl || thumbs[idx] || ''
                        }));
                        return cacheAndReturn({ ok: true, query: q, category: cat, page: pageNum, results: enriched, previewImages });
                    }

                    const liteRes = await SearchManager.httpFetch(`https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(baseQ)}&kp=${ddgKp}&s=${offset}`, {
                        headers: { 'User-Agent': ua },
                        signal: AbortSignal.timeout(6000)
                    });
                    if (liteRes.ok) {
                        const html = await liteRes.text();
                        const links = [...html.matchAll(/<a[^>]*class="result-link"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
                        const snips = [...html.matchAll(/<td[^>]*class="result-snippet"[^>]*>([\s\S]*?)<\/td>/gi)];
                        const results = [];
                        for (let i = 0; i < Math.min(links.length, 20); i++) {
                            const href = cleanUrl(links[i][1] || '');
                            if (href) {
                                let thumbUrl = '';
                                if (cat === 'videos') {
                                    const yt = href.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
                                    if (yt && yt[1]) thumbUrl = `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`;
                                }
                                results.push({
                                    title: stripTags(links[i][2]) || href,
                                    url: href,
                                    snippet: snips[i] ? stripTags(snips[i][1]).slice(0, 240) : '',
                                    thumbUrl
                                });
                            }
                        }
                        const rankedLite = cat === 'videos'
                            ? SearchManager.filterAndRankVideoResults(effectiveQ, results)
                            : (cat === 'shopping'
                                ? SearchManager.filterAndRankShoppingResults(effectiveQ, results)
                                : SearchManager.rankSearchResults(q, results, { allowExplicit }));
                        return cacheAndReturn({ ok: true, query: q, category: cat, page: pageNum, results: rankedLite, previewImages });
                    }
                } catch (_) {}
                return { ok: false, query: q, category: cat, page: pageNum, results: [] };
            });

            let cachedSearchRegion = null;
            const getSearchRegionHint = async () => {
                if (cachedSearchRegion !== null) return cachedSearchRegion;
                let regionLabel = '';
                let preferredLang = '';
                try {
                    const res = await fetch('http://ip-api.com/json/?fields=status,country,countryCode,regionName', {
                        signal: AbortSignal.timeout(2200)
                    });
                    if (res.ok) {
                        const d = await res.json();
                        if (d && d.status === 'success') {
                            const reg = String(d.regionName || '').trim();
                            const country = String(d.country || '').trim();
                            regionLabel = [reg, country].filter(Boolean).join(', ');
                            const hindiStates = /haryana|delhi|uttar pradesh|rajasthan|madhya pradesh|bihar|uttarakhand|himachal|jharkhand|chhattisgarh|chandigarh/i;
                            if (hindiStates.test(reg)) preferredLang = 'Hindi';
                            else if (/tamil nadu/i.test(reg)) preferredLang = 'Tamil';
                            else if (/west bengal/i.test(reg)) preferredLang = 'Bengali';
                            else if (/maharashtra/i.test(reg)) preferredLang = 'Marathi';
                            else if (/punjab/i.test(reg)) preferredLang = 'Punjabi';
                            else if (/gujarat/i.test(reg)) preferredLang = 'Gujarati';
                            else if (/kerala/i.test(reg)) preferredLang = 'Malayalam';
                            else if (/karnataka/i.test(reg)) preferredLang = 'Kannada';
                            else if (/telangana|andhra pradesh/i.test(reg)) preferredLang = 'Telugu';
                        }
                    }
                } catch (_) {}
                if (!regionLabel) {
                    try {
                        const loc = (app && typeof app.getLocale === 'function') ? app.getLocale() : 'en-IN';
                        if (/^hi/i.test(loc)) preferredLang = 'Hindi';
                        else if (/^ta/i.test(loc)) preferredLang = 'Tamil';
                        regionLabel = loc;
                    } catch (_) {}
                }
                cachedSearchRegion = preferredLang
                    ? `\n[SEARCH REGION CONTEXT]: Detected region/locale is ${regionLabel}. Prefer replying in ${preferredLang} (or natural ${preferredLang}/English if appropriate) unless the user explicitly wrote in or requested another language.`
                    : '';
                return cachedSearchRegion;
            };

            this.handle("search:ai-summary", async (_, query, snippets = [], history = [], mainQuery = '', options = {}) => {
                const SearchManager = require('./search');
                const q = String(query || '').trim();
                if (!q || !noraAI) return { ok: false, hideQuickAnswer: true, text: '' };
                try {
                    const isFollowUp = Array.isArray(history) && history.length > 0;
                    const activeTopic = String(mainQuery || (isFollowUp && history[0] && history[0].content) || q).trim();
                    const mode = String((options && options.mode) || (isFollowUp ? 'ai' : 'ai')).toLowerCase();

                    // Do NOT burn AI quota on simple website/brand searches outside explicit AI Mode
                    if (mode === 'quick' && !isFollowUp && !SearchManager.isInformationalQuestion(activeTopic)) {
                        return { ok: false, hideQuickAnswer: true, skippedNonInformational: true, text: '' };
                    }

                    // Re-rank passed snippets strictly by query relevance so Quick Answer never uses unrelated sources
                    let relevantSnippets = Array.isArray(snippets) ? SearchManager.rankSearchResults(activeTopic, snippets) : [];
                    if (relevantSnippets.length === 0 && !isFollowUp && typeof noraAI.fetchWebSearchSnippets === 'function') {
                        const fresh = await noraAI.fetchWebSearchSnippets(activeTopic, 4500, 8, 0).catch(() => null);
                        if (fresh && fresh.ok && Array.isArray(fresh.results)) {
                            relevantSnippets = SearchManager.rankSearchResults(activeTopic, fresh.results);
                        }
                    }

                    if (mode === 'quick' && relevantSnippets.length === 0) {
                        return { ok: false, hideQuickAnswer: true, text: '' };
                    }

                    const buildSnippetQuickSummary = (topic, list) => {
                        const top = list.slice(0, 2).filter(r => r && (r.snippet || r.title));
                        if (top.length === 0) return '';
                        const parts = top.map((r, idx) => {
                            const desc = String(r.snippet || '').trim();
                            if (desc && desc.length >= 24) return `${desc.replace(/\.$/, '')}. [${idx + 1}]`;
                            return `**${r.title || topic}** (${(() => { try { return new URL(r.url).hostname.replace(/^www\./, ''); } catch (_) { return ''; } })()}) [${idx + 1}]`;
                        });
                        return parts.join(' ');
                    };

                    const snippetLines = relevantSnippets.length > 0
                        ? relevantSnippets.slice(0, 8).map((r, i) => `[${i + 1}] ${r.title}: ${r.snippet || ''} (${r.url || ''})`).join('\n')
                        : 'No live web snippets available.';

                    if (mode === 'quick' && !isFollowUp) {
                        const quickSystemPrompt = `You are NORA Search Quick Answer inside NORA Browser.
Write a crisp, direct, accurate 2–3 sentence factual summary explaining what the user's searched topic or website ("${q}") actually is, grounded strictly in the numbered search results below.
Rules:
- Cite sources inline like [1], [2] only when supported by the snippet.
- NEVER reply with greetings like "मैं आपकी कैसे मदद कर सकती हूँ?" or ask what the user wants.
- NEVER output markdown tables, "VERIFIED / PARTIALLY VERIFIED / UNVERIFIED / UNKNOWN" status labels, disclaimers, or generic filler.
- Match the user's query language (or clear English/Hindi as appropriate).
- Never invent facts, prices, URLs, or dates not present in the sources.`;

                        const quickUserPrompt = `Search query: ${q}\n\nTop Ranked Web Results:\n${snippetLines}\n\nProvide a concise 2–3 line neutral factual summary of "${q}":`;
                        const res = await noraAI.askStream(
                            quickUserPrompt,
                            { title: 'NORA Search Quick Answer', url: `nora://search?q=${encodeURIComponent(activeTopic)}` },
                            {},
                            { history: [], skipAutoWebSearch: true, ephemeral: true, isSearchSummary: true, rawQuery: activeTopic, systemPromptOverride: quickSystemPrompt }
                        );
                        const txt = String((res && res.text) || '').trim();
                        const isGreetingOrRefusal = /(?:मैं आपकी कैसे मदद कर सकती|मैं आपकी कैसे मदद कर सकता|how can i help you|i'?m sorry,?\s*(?:but\s*)?i\s*(?:can'?t|cannot)\s*(?:help|assist)|cannot assist with|i'?m unable to)/i.test(txt);
                        if (!res || !res.ok || !txt || isGreetingOrRefusal || /\b(?:UNKNOWN|UNVERIFIED)\b.*\n\|/i.test(txt)) {
                            const fallbackTxt = buildSnippetQuickSummary(activeTopic, relevantSnippets);
                            if (fallbackTxt) {
                                return { ok: true, text: fallbackTxt, fallbackFromSnippets: true, snippetsUsed: relevantSnippets.slice(0, 6) };
                            }
                            return { ok: false, hideQuickAnswer: true, text: '' };
                        }
                        return { ok: true, text: txt, snippetsUsed: relevantSnippets.slice(0, 6) };
                    }

                    const regionHint = await getSearchRegionHint();
                    const groundedPrompt = isFollowUp
                        ? `[ACTIVE SEARCH TOPIC]: "${activeTopic}"\n[CONVERSATIONAL FOLLOW-UP]: "${q}"${regionHint}\n\nCRITICAL RULE: The user is asking a follow-up about the active search topic "${activeTopic}" and your previous answer in this conversation. Any short or Hindi/Hinglish follow-up (such as "kyu", "matlab", "mtlb", "kaise", "kya hai", "example", "use") refers directly to "${activeTopic}" and your prior answer—NEVER define the follow-up word "${q}" itself in isolation unless the user explicitly asks to define that new word. Cite ONLY verified URLs/sources below (never invent DOIs/links/page numbers):\n\n${snippetLines}`
                        : `Answer the user's query "${q}" clearly in structured markdown grounded strictly in these numbered live web sources. Cite sources inline using [1], [2], etc. ONLY when supported by the snippet below; keep your explanation direct, informative, and well-structured without robotic status tables:${regionHint}\n\n${snippetLines}`;
                    const res = await noraAI.askStream(
                        groundedPrompt,
                        { title: 'NORA AI Search', url: `nora://search?q=${encodeURIComponent(activeTopic)}&mode=ai` },
                        {},
                        { history: isFollowUp ? history : [], skipAutoWebSearch: true, ephemeral: true, isSearchSummary: true }
                    );
                    return { ok: Boolean(res && res.ok), text: (res && res.text) || '' };
                } catch (_) {
                    return { ok: false, hideQuickAnswer: true, text: '' };
                }
            });

            this.handle("search:add-custom", (_, data) => {
                return search.addCustomEngine(data);
            });

            this.handle("search:delete-custom", (_, id) => {
                return search.deleteCustomEngine(id);
            });

            this.handle("search:get-suggestions", async (_, query) => {
                return await search.getSuggestions(query);
            });

            this.handle("search:get-history", () => {
                return search.getSearchHistory();
            });

            this.handle("search:clear-history", () => {
                return search.clearSearchHistory();
            });

            this.handle("search:delete-history-item", (_, term) => {
                return search.deleteSearchHistoryItem(term);
            });
        }

        // PLAN C: Reading List
        if (readingListManager) {
            this.handle("reading-list:get-all", (_, filter) => {
                return readingListManager.getAll(filter);
            });

            this.handle("reading-list:add", (_, item) => {
                return readingListManager.add(item);
            });

            this.handle("reading-list:remove", (_, id) => {
                return readingListManager.remove(id);
            });

            this.handle("reading-list:toggle-status", (_, id) => {
                return readingListManager.toggleStatus(id);
            });

            this.handle("reading-list:search", (_, query) => {
                return readingListManager.search(query);
            });

            this.handle("reading-list:clear", () => {
                return readingListManager.clear();
            });
        }

        // PLAN C: Media Controls
        if (mediaManager) {
            this.handle("media:get-all", () => {
                return mediaManager.getAll();
            });

            this.handle("media:toggle-mute", (_, tabId) => {
                const targetId = tabId || (tabs ? tabs.getActiveTab()?.id : null);
                if (!targetId) return false;
                const tab = tabs ? tabs.getTab(targetId) : null;
                const nextMuted = tab ? !tab.muted : true;
                if (viewManager) {
                    viewManager.setAudioMuted(targetId, nextMuted);
                } else if (tabs) {
                    tabs.setTabMuted(targetId, nextMuted);
                }
                mediaManager.setMuted(targetId, nextMuted);
                return nextMuted;
            });

            this.handle("media:toggle-pip", async (_, tabId) => {
                const targetId = tabId || (tabs ? tabs.getActiveTab()?.id : null);
                if (viewManager && targetId) {
                    return await viewManager.togglePictureInPicture(targetId);
                }
                return false;
            });
        }

        // ==============================================================
        // PLAN D: PRIVACY & COOKIE ENGINE
        // ==============================================================
        if (privacyManager) {
            this.handle("privacy:get-settings", () => {
                return privacyManager.settings;
            });

            this.handle("privacy:update-settings", (_, updates) => {
                const updated = privacyManager.updateSettings(updates);
                broadcast("privacy:settings-changed", updated);
                return updated;
            });

            this.handle("privacy:get-stats", () => {
                return privacyManager.getDashboardStats();
            });

            this.handle("privacy:get-site-shield", (_, hostname) => {
                return privacyManager.getSiteShield(hostname);
            });

            this.handle("privacy:set-site-shield", (_, hostname, enabled) => {
                return privacyManager.setSiteShield(hostname, enabled);
            });

            this.handle("privacy:clear-browsing-data", async (_, options) => {
                const win = windowManager?.getMainWindow ? windowManager.getMainWindow() : null;
                const targetSess = (viewManager?.getActiveView && viewManager.getActiveView())
                    ? viewManager.getActiveView().webContents.session
                    : null;
                const result = await privacyManager.clearBrowsingData(targetSess, options);

                if (options && options.history && history) {
                    history.clearHistory();
                }
                if (options && options.downloads && downloads) {
                    downloads.clearDownloadHistory();
                }
                return result;
            });

            this.handle("privacy:create-private-tab", (event, url = 'nora://newtab') => {
                const ctx = getCtx(event);
                const tMgr = ctx.tabs || tabs;
                const vm = ctx.viewManager || viewManager;
                if (!tMgr || !vm) return null;
                const privTab = tMgr.createTab(url, { isPrivate: true, title: 'Nothing Tab' });
                const privSess = ctx.session || privacyManager.getPrivateSession(privTab.id);
                // Register nora:// protocol on this private partition if needed
                if (!ctx.session && global.registerNoraOnPartition) {
                    global.registerNoraOnPartition(`nora_private_${privTab.id}`);
                }
                if (vpnManager && typeof vpnManager.applyProxyToSession === 'function') {
                    vpnManager.applyProxyToSession(privSess).catch(() => {});
                }
                vm.createView(privTab, { session: privSess });
                vm.switchView(privTab.id);
                broadcastCtx(ctx, "tab:created", privTab);
                return privTab;
            });
        }

        if (cookieManager) {
            this.handle("cookies:get-all", async (_, filter) => {
                return await cookieManager.getCookies(filter);
            });

            this.handle("cookies:get-by-domain", async (_, query) => {
                return await cookieManager.getCookiesByDomain(query);
            });

            this.handle("cookies:remove", async (_, url, name) => {
                return await cookieManager.removeCookie(url, name);
            });

            this.handle("cookies:remove-domain", async (_, domain) => {
                return await cookieManager.removeCookiesForDomain(domain);
            });

            this.handle("cookies:clear-all", async () => {
                return await cookieManager.clearAllCookies();
            });
        }

        // ==============================================================
        // PLAN D: SECURITY CENTER
        // ==============================================================
        if (securityCenter) {
            this.handle("security:get-cert-info", (_, tabId) => {
                const targetId = tabId || (tabs ? tabs.getActiveTab()?.id : null);
                const view = (viewManager && targetId) ? viewManager.getView(targetId) : null;
                const url = view?.webContents?.getURL ? view.webContents.getURL() : '';
                return securityCenter.inspectCertificate(url);
            });

            this.handle("security:check-url", (_, url) => {
                return securityCenter.checkUrlSafety(url);
            });

            this.handle("security:get-events", (_, limit) => {
                return securityCenter.getEvents(limit);
            });

            this.handle("security:clear-events", () => {
                return securityCenter.clearEvents();
            });

            this.handle("security:run-diagnostics", () => {
                return securityCenter.runDiagnostics();
            });

            this.handle("security:allow-popup", (_, domain) => {
                return securityCenter.allowPopupDomain(domain);
            });
        }

        // ==============================================================
        // PLAN D: NORA PASSWORD MANAGER
        // ==============================================================
        if (passwordManager) {
            this.handle("passwords:get-status", () => {
                return passwordManager.getStatus();
            });

            this.handle("passwords:setup-master", (_, masterPassword) => {
                return passwordManager.setupMasterPassword(masterPassword);
            });

            this.handle("passwords:unlock", (_, masterPassword) => {
                return passwordManager.unlock(masterPassword);
            });

            this.handle("passwords:lock", () => {
                return passwordManager.lock();
            });

            this.handle("passwords:change-master", (_, oldMaster, newMaster) => {
                return passwordManager.changeMasterPassword(oldMaster, newMaster);
            });

            this.handle("passwords:get-accounts", (_, query) => {
                return passwordManager.getAccounts(query);
            });

            this.handle("passwords:get-password", (_, id) => {
                return passwordManager.getAccountPassword(id);
            });

            this.handle("passwords:add-account", (_, data) => {
                return passwordManager.addAccount(data);
            });

            this.handle("passwords:update-account", (_, id, updates) => {
                return passwordManager.updateAccount(id, updates);
            });

            this.handle("passwords:delete-account", (_, id) => {
                return passwordManager.deleteAccount(id);
            });

            this.handle("passwords:generate", (_, options) => {
                return passwordManager.generatePassword(options);
            });

            this.handle("passwords:get-autofill", (_, pageUrl) => {
                const targetUrl = pageUrl || (tabs && viewManager ? viewManager.getView(tabs.getActiveTab()?.id)?.webContents?.getURL() : '');
                return passwordManager.getAutofillCredentials(targetUrl);
            });

            this.handle("passwords:upsert-account", (_, data) => {
                return passwordManager.upsertAccount(data || {});
            });

            this.handle("vault:autofill-query", (_, pageUrl) => {
                if (!passwordManager.isUnlocked) return { ok: false, credentials: [] };
                return { ok: true, credentials: passwordManager.getCredentialsForOrigin(pageUrl) };
            });

            const { ipcMain } = require("electron");
            ipcMain.removeAllListeners("vault:login-submitted");
            ipcMain.on("vault:login-submitted", (event, data) => {
                if (!data || !data.url || !data.username || !data.password) return;
                const ctx = getCtx(event);
                broadcastCtx(ctx, "vault:prompt-save", data);
            });

            this.handle("passwords:export", (_, masterPassword, format) => {
                return passwordManager.exportCredentials(masterPassword, format);
            });

            this.handle("passwords:import", (_, masterPassword, data, format) => {
                return passwordManager.importCredentials(masterPassword, data, format);
            });
        }

        // ==============================================================
        // PLAN D: DOWNLOAD SECURITY ENHANCEMENTS
        // ==============================================================
        if (downloads) {
            this.handle("downloads:pause", (_, id) => {
                return downloads.pauseDownload ? downloads.pauseDownload(id) : false;
            });

            this.handle("downloads:resume", (_, id) => {
                return downloads.resumeDownload ? downloads.resumeDownload(id) : false;
            });

            this.handle("downloads:show-in-folder", (_, id) => {
                return downloads.showInFolder ? downloads.showInFolder(id) : false;
            });
        }

        // ==============================================================
        // PLAN D: PRODUCTIVITY WORKSPACE & NOTES
        // ==============================================================
        if (notesManager) {
            this.handle("notes:get-all", (_, query, tag) => {
                return notesManager.getAll(query, tag);
            });

            this.handle("notes:get", (_, id) => {
                return notesManager.get(id);
            });

            this.handle("notes:create", (_, data) => {
                return notesManager.create(data);
            });

            this.handle("notes:update", (_, id, updates) => {
                return notesManager.update(id, updates);
            });

            this.handle("notes:delete", (_, id) => {
                return notesManager.delete(id);
            });

            this.handle("notes:toggle-pin", (_, id) => {
                return notesManager.togglePin(id);
            });

            this.handle("notes:get-quicknote", () => {
                return notesManager.getQuickNote();
            });

            this.handle("notes:set-quicknote", (_, content) => {
                return notesManager.setQuickNote(content);
            });
        }

        if (productivityManager) {
            this.handle("collections:get-all", () => {
                return productivityManager.getCollections();
            });

            this.handle("collections:get", (_, id) => {
                return productivityManager.getCollection(id);
            });

            this.handle("collections:create", (_, data) => {
                return productivityManager.createCollection(data);
            });

            this.handle("collections:update", (_, id, updates) => {
                return productivityManager.updateCollection(id, updates);
            });

            this.handle("collections:delete", (_, id) => {
                return productivityManager.deleteCollection(id);
            });

            this.handle("collections:add-item", (_, colId, item) => {
                return productivityManager.addItemToCollection(colId, item);
            });

            this.handle("collections:remove-item", (_, colId, itemId) => {
                return productivityManager.removeItemFromCollection(colId, itemId);
            });

            this.handle("collections:open-all", (_, colId) => {
                const col = productivityManager.getCollection(colId);
                if (!col || !col.items || !tabs || !viewManager) return false;
                col.items.forEach(it => {
                    const newTab = tabs.createTab(it.url, { title: it.title });
                    viewManager.createView(newTab);
                    broadcast("tab:created", newTab);
                });
                return true;
            });

            this.handle("productivity:toggle-focus", () => {
                const res = productivityManager.toggleFocusMode();
                broadcast("productivity:focus-changed", res);
                return res;
            });

            this.handle("productivity:get-focus", () => {
                return productivityManager.getFocusModeStatus();
            });

            this.handle("productivity:capture-screenshot", async (_, options) => {
                const activeTab = tabs ? tabs.getActiveTab() : null;
                const activeView = (viewManager && activeTab) ? viewManager.getView(activeTab.id) : null;
                if (!activeView || !activeView.webContents) {
                    throw new Error('No active webpage to capture');
                }
                return await productivityManager.captureScreenshot(activeView.webContents, options);
            });

            this.handle("productivity:save-page", async (_, format) => {
                const activeTab = tabs ? tabs.getActiveTab() : null;
                const activeView = (viewManager && activeTab) ? viewManager.getView(activeTab.id) : null;
                if (!activeView || !activeView.webContents) {
                    throw new Error('No active webpage to save');
                }
                return await productivityManager.saveWebPage(activeView.webContents, null, format);
            });

            this.handle("productivity:format-clipboard", (_, format, data) => {
                return productivityManager.formatClipboard(format, data);
            });

            this.handle("productivity:get-dashboard", () => {
                return productivityManager.getDashboardData();
            });
        }

        // ==============================================================
        // PLAN D: BROWSER PERFORMANCE MONITOR
        // ==============================================================
        if (performanceMonitor) {
            this.handle("performance:get-metrics", async () => {
                return await performanceMonitor.getMetrics(viewManager);
            });

            this.handle("performance:get-storage", () => {
                return performanceMonitor.getStorageUsage();
            });

            this.handle("performance:get-logs", (_, limit) => {
                return performanceMonitor.getErrorLogs(limit);
            });

            this.handle("performance:clear-logs", () => {
                return performanceMonitor.clearErrorLogs();
            });

            this.handle("performance:get-crashes", () => {
                return performanceMonitor.getCrashReports();
            });
        }

        // ==============================================================
        // PLAN D: ENHANCED BACKUP & RECOVERY
        // ==============================================================
        if (backupManager) {
            this.handle("backup:create-selective", (_, label, components) => {
                return backupManager.createBackup(label, components);
            });

            this.handle("backup:create-vault-backup", (_, masterPassword) => {
                return backupManager.createVaultBackup(masterPassword);
            });
        }

        // ==============================================================
        // PLAN E: CHROMIUM EXTENSION ECOSYSTEM
        // ==============================================================
        if (extensionManager) {
            this.handle("extensions:get-all", () => {
                return extensionManager.getAllExtensions();
            });

            this.handle("extensions:get", (_, id) => {
                return extensionManager.getExtension(id);
            });

            this.handle("extensions:load", async (_, extPath) => {
                try {
                    let targetPath = extPath;
                    if (!targetPath) {
                        const { dialog } = require('electron');
                        const res = await dialog.showOpenDialog({
                            title: 'Select Unpacked Extension Folder',
                            properties: ['openDirectory']
                        });
                        if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
                            return { success: false, canceled: true };
                        }
                        targetPath = res.filePaths[0];
                    }
                    const result = await extensionManager.loadExtension(targetPath);
                    return { success: true, extension: result };
                } catch (err) {
                    return { success: false, error: err.message };
                }
            });

            this.handle("extensions:enable", async (_, id) => {
                return await extensionManager.enableExtension(id);
            });

            this.handle("extensions:disable", async (_, id) => {
                return await extensionManager.disableExtension(id);
            });

            this.handle("extensions:remove", async (_, id) => {
                return await extensionManager.removeExtension(id);
            });

            this.handle("extensions:get-active-actions", () => {
                return extensionManager.getActiveActions ? extensionManager.getActiveActions() : [];
            });

            this.handle("extensions:get-popup-url", (_, id) => {
                return extensionManager.getPopupUrl ? extensionManager.getPopupUrl(id) : null;
            });

            this.handle("extensions:execute-action", async (_, id) => {
                return extensionManager.executeAction ? await extensionManager.executeAction(id) : { success: false };
            });
        }

        // ==============================================================
        // PLAN E: PROGRESSIVE WEB APPS (PWA)
        // ==============================================================
        if (pwaManager) {
            this.handle("pwa:detect", async (_, tabId) => {
                const targetId = tabId || (tabs ? tabs.getActiveTab()?.id : null);
                const view = (viewManager && targetId) ? viewManager.getView(targetId) : null;
                if (!view || !view.webContents) return { isEligible: false };
                return await pwaManager.detectPwa(view.webContents);
            });

            this.handle("pwa:install", (_, details) => {
                return pwaManager.installApp(details);
            });

            this.handle("pwa:get-all", () => {
                return pwaManager.getAllApps();
            });

            this.handle("pwa:launch", (_, id) => {
                return pwaManager.launchApp(id);
            });

            this.handle("pwa:uninstall", (_, id) => {
                return pwaManager.uninstallApp(id);
            });
        }

        // ==============================================================
        // PLAN E: ADVANCED DOWNLOAD QUEUE & SCHEDULER
        // ==============================================================
        if (downloads) {
            this.handle("downloads:get-dashboard", (_, filters) => {
                return downloads.getDashboardDownloads ? downloads.getDashboardDownloads(filters) : { items: downloads.getAllDownloads() };
            });

            this.handle("downloads:schedule", (_, data) => {
                return downloads.scheduleDownload ? downloads.scheduleDownload(data) : null;
            });

            this.handle("downloads:get-scheduled", () => {
                return downloads.getScheduledDownloads ? downloads.getScheduledDownloads() : [];
            });

            this.handle("downloads:cancel-scheduled", (_, id) => {
                return downloads.cancelScheduledDownload ? downloads.cancelScheduledDownload(id) : false;
            });

            this.handle("downloads:retry", (_, id) => {
                const sess = (viewManager?.getActiveView && viewManager.getActiveView())
                    ? viewManager.getActiveView().webContents.session
                    : null;
                return downloads.retryDownload ? downloads.retryDownload(id, sess) : false;
            });
        }

        // ==============================================================
        // PLAN E: WINDOWS DESKTOP INTEGRATION
        // ==============================================================
        if (windowsIntegration) {
            this.handle("windows:get-system-info", () => {
                return windowsIntegration.getSystemInfo();
            });

            this.handle("windows:set-default-browser", () => {
                return windowsIntegration.setAsDefaultBrowser();
            });

            this.handle("windows:set-startup", (_, openAtLogin) => {
                return windowsIntegration.setStartupStatus(openAtLogin);
            });

            this.handle("windows:show-notification", (_, details) => {
                return windowsIntegration.showNotification(details);
            });
        }

        // ==============================================================
        // PLAN E: APPLICATION UPDATE SYSTEM
        // ==============================================================
        if (updateManager) {
            this.handle("updates:check", async () => {
                return await updateManager.checkForUpdates();
            });

            this.handle("updates:get-history", () => {
                return updateManager.channelConfig ? updateManager.channelConfig.history : [];
            });

            this.handle("updates:get-rollback-guide", () => {
                return updateManager.getRollbackGuide();
            });

            this.handle("updates:download", async (_, version, url) => {
                return await updateManager.downloadUpdate(version, url);
            });

            this.handle("updates:apply", async (_, packagePath) => {
                return await updateManager.applyUpdate(packagePath);
            });

            this.handle("updates:relaunch", () => {
                const { app } = require('electron');
                return updateManager.relaunchApp(app);
            });

            this.handle("updates:get-pending", () => {
                return updateManager.pendingUpdate || null;
            });

            this.handle("updates:install-github", async (event, updateInfo = null) => {
                const { app } = require('electron');
                const senderWc = event && event.sender ? event.sender : null;
                const sendProgress = (prog) => {
                    try {
                        if (senderWc && !senderWc.isDestroyed()) {
                            senderWc.send('updates:progress', prog);
                        }
                    } catch (_) {}
                };
                return await updateManager.installGitHubUpdateAndRelaunch(app, updateInfo, sendProgress);
            });
        }

        // ==============================================================
        // PLAN E: PERFORMANCE OPTIMIZER
        // ==============================================================
        if (performanceOptimizer) {
            this.handle("optimizer:get-benchmark", () => {
                return performanceOptimizer.getStartupBenchmark();
            });

            this.handle("optimizer:trim-memory", async () => {
                return await performanceOptimizer.trimMemory();
            });

            this.handle("optimizer:get-config", () => {
                return performanceOptimizer.getConfig();
            });

            this.handle("optimizer:set-config", (_, config) => {
                return performanceOptimizer.updateConfig(config);
            });
        }

        // ==============================================================
        // AI ASSISTANT HANDLERS
        // ==============================================================
        if (aiAssistant) {
            this.handle("ai:ask", async (_, question, pageContext) => {
                return await aiAssistant.ask(question, pageContext);
            });

            this.handle("ai:get-conversation", () => {
                return aiAssistant.getConversation();
            });

            this.handle("ai:clear-conversation", () => {
                return aiAssistant.clearConversation();
            });

            this.handle("ai:configure", (_, config) => {
                return aiAssistant.configure(config);
            });

            this.handle("ai:get-status", () => {
                return aiAssistant.getStatus();
            });
        }

        // ==============================================================
        // ASK NORA AI (GEMINI) & PANEL RESIZING HANDLERS
        // ==============================================================
        if (noraAI) {
            this.handle("nora-ai:ask", async (event, prompt, pageContext, requestId, userId, sessionId, tabId = null) => {
                const winCtx = getCtx(event);
                const vm = (winCtx && winCtx.viewManager) || viewManager;
                const windowId = (winCtx && winCtx.windowId != null)
                    ? winCtx.windowId
                    : ((winCtx && winCtx.win && !winCtx.win.isDestroyed()) ? winCtx.win.id : null);
                const isNothingMode = Boolean(winCtx && winCtx.isNothingMode);
                let ctx = pageContext && typeof pageContext === 'object' ? { ...pageContext } : {};
                const effectiveTabId = (tabId !== null && tabId !== undefined)
                    ? tabId
                    : ((ctx.tabId !== null && ctx.tabId !== undefined)
                        ? ctx.tabId
                        : (vm ? vm.activeTabId : null));
                if (effectiveTabId !== null && effectiveTabId !== undefined) {
                    ctx.tabId = effectiveTabId;
                }
                if (windowId !== null && windowId !== undefined) {
                    ctx.windowId = windowId;
                }
                if (isNothingMode) {
                    ctx.isPrivate = true;
                }
                const isScreenQuery = Boolean(ctx.includeScreenContext)
                    || (typeof noraAI.isScreenContextQuery === 'function' && noraAI.isScreenContextQuery(prompt));
                if (isScreenQuery) {
                    ctx.includeScreenContext = true;
                }
                try {
                    const shouldCaptureScreen = Boolean(ctx.includeScreenContext);
                    if (shouldCaptureScreen && (!ctx.text || !ctx.screenshotDataUrl) && vm && typeof vm.captureActiveScreenContext === 'function') {
                        const captured = await vm.captureActiveScreenContext({
                            includeScreenshot: true,
                            tabId: effectiveTabId
                        }).catch(() => null);
                        if (captured && typeof captured === 'object') {
                            ctx = {
                                ...captured,
                                ...ctx,
                                tabId: effectiveTabId,
                                windowId: windowId ?? ctx.windowId,
                                includeScreenContext: true,
                                url: ctx.url || captured.url,
                                title: ctx.title || captured.title,
                                text: ctx.text || captured.text,
                                selection: ctx.selection || captured.selection,
                                metadata: ctx.metadata || captured.metadata,
                                activeMedia: ctx.activeMedia || captured.activeMedia,
                                imageDescriptions: (Array.isArray(ctx.imageDescriptions) && ctx.imageDescriptions.length) ? ctx.imageDescriptions : captured.imageDescriptions,
                                headings: (Array.isArray(ctx.headings) && ctx.headings.length) ? ctx.headings : captured.headings,
                                quizOptions: (Array.isArray(ctx.quizOptions) && ctx.quizOptions.length) ? ctx.quizOptions : captured.quizOptions,
                                forms: (Array.isArray(ctx.forms) && ctx.forms.length) ? ctx.forms : captured.forms,
                                buttons: (Array.isArray(ctx.buttons) && ctx.buttons.length) ? ctx.buttons : captured.buttons,
                                diagnostics: ctx.diagnostics || captured.diagnostics,
                                problemSummary: ctx.problemSummary || captured.problemSummary,
                                screenshotDataUrl: ctx.screenshotDataUrl || captured.screenshotDataUrl
                            };
                        }
                    }
                } catch (e) {}
                let effectiveUserId = userId;
                try {
                    if (!isNothingMode && noraChatStore && typeof noraChatStore.getMemoryContext === 'function') {
                        const mem = noraChatStore.getMemoryContext(userId, sessionId, 5, prompt);
                        if (mem.resolvedUserId) effectiveUserId = mem.resolvedUserId;
                        if (sessionId && mem.activeMessages && mem.activeMessages.length > 0 && typeof noraAI.setChatHistory === 'function') {
                            noraAI.setChatHistory(effectiveUserId, mem.activeMessages, effectiveTabId, windowId);
                        }
                        if (mem.priorSummary) {
                            ctx.priorChatSummary = mem.priorSummary;
                        }
                    }
                } catch (e) {}
                try {
                    let savedSession = null;
                    const res = await noraAI.askStream(prompt, ctx, {
                        onSearchStart: (info) => broadcastCtx(winCtx, "nora-ai:search-status", {
                            requestId,
                            tabId: effectiveTabId,
                            phase: 'searching',
                            phrase: (info && info.phrase) || 'बस 1 sec',
                            query: info && info.query ? info.query : ''
                        }),
                        onChunk: (chunk) => broadcastCtx(winCtx, "nora-ai:stream-chunk", { requestId, tabId: effectiveTabId, chunk }),
                        onDone: (doneRes) => {
                            if (!isNothingMode && noraChatStore && doneRes && doneRes.text) {
                                try {
                                    savedSession = noraChatStore.appendExchange(
                                        effectiveUserId,
                                        sessionId,
                                        prompt,
                                        doneRes.text,
                                        { model: doneRes.model || null }
                                    );
                                } catch (e) {}
                            }
                            broadcastCtx(winCtx, "nora-ai:stream-done", {
                                requestId,
                                tabId: effectiveTabId,
                                ...doneRes,
                                sessionId: savedSession ? savedSession.id : sessionId,
                                sessionTitle: savedSession ? savedSession.title : undefined
                            });
                        },
                        onError: (errRes) => {
                            const rawErr = errRes && errRes.error ? String(errRes.error) : '';
                            const safeErr = /tool.?choice|called a tool|tool_use_failed|function.?call/i.test(rawErr)
                                ? 'NORA could not complete that response cleanly. Please try again.'
                                : rawErr;
                            broadcastCtx(winCtx, "nora-ai:stream-error", { requestId, tabId: effectiveTabId, ...errRes, error: safeErr || errRes?.error });
                        }
                    }, { requestId, userId: effectiveUserId, tabId: effectiveTabId, windowId });
                    return {
                        ...res,
                        error: (res && res.error && /tool.?choice|called a tool|tool_use_failed|function.?call/i.test(String(res.error)))
                            ? 'NORA could not complete that response cleanly. Please try again.'
                            : res?.error,
                        requestId,
                        tabId: effectiveTabId,
                        sessionId: savedSession ? savedSession.id : sessionId,
                        streamed: true
                    };
                } catch (err) {
                    const rawCatch = err && err.message ? err.message : String(err);
                    const safeCatch = /tool.?choice|called a tool|tool_use_failed|function.?call/i.test(rawCatch)
                        ? 'NORA could not complete that response cleanly. Please try again.'
                        : `Request error: ${rawCatch}`;
                    const errPayload = { ok: false, error: safeCatch, requestId, tabId: effectiveTabId, streamed: true };
                    broadcastCtx(winCtx, "nora-ai:stream-error", errPayload);
                    return errPayload;
                }
            });

            this.handle("nora-ai:clear", (event, userId, tabId = null) => {
                const winCtx = getCtx(event);
                const windowId = (winCtx && winCtx.windowId != null)
                    ? winCtx.windowId
                    : ((winCtx && winCtx.win && !winCtx.win.isDestroyed()) ? winCtx.win.id : null);
                return noraAI.clearChat(userId, tabId, windowId);
            });

            this.handle("nora-ai:cancel", (_, requestId) => {
                return noraAI.cancelStream(requestId);
            });

            this.handle("nora-ai:status", () => {
                return noraAI.getStatus();
            });

            this.handle("nora-ai:transcribe-audio", async (_, audioBytes, mimeType, language) => {
                if (typeof noraAI.transcribeAudio !== 'function') {
                    return { ok: false, error: 'Audio transcription is not available.' };
                }
                let buf = null;
                if (Buffer.isBuffer(audioBytes)) {
                    buf = audioBytes;
                } else if (audioBytes instanceof Uint8Array || ArrayBuffer.isView(audioBytes)) {
                    buf = Buffer.from(audioBytes.buffer, audioBytes.byteOffset, audioBytes.byteLength);
                } else if (audioBytes instanceof ArrayBuffer) {
                    buf = Buffer.from(audioBytes);
                } else if (typeof audioBytes === 'string' && audioBytes.length > 0) {
                    const cleanB64 = audioBytes.replace(/^data:[^;]+;base64,/, '');
                    buf = Buffer.from(cleanB64, 'base64');
                } else if (audioBytes && typeof audioBytes === 'object' && typeof audioBytes.base64 === 'string') {
                    buf = Buffer.from(audioBytes.base64, 'base64');
                } else if (Array.isArray(audioBytes)) {
                    buf = Buffer.from(audioBytes);
                } else if (audioBytes && typeof audioBytes === 'object') {
                    const vals = Object.values(audioBytes);
                    if (vals.length > 0 && typeof vals[0] === 'number') {
                        buf = Buffer.from(vals);
                    }
                }
                if (!buf || buf.length === 0) {
                    return { ok: false, error: 'No valid audio bytes received over IPC.' };
                }
                let sttTimer = null;
                try {
                    return await Promise.race([
                        noraAI.transcribeAudio(buf, { mimeType, language }),
                        new Promise((resolve) => {
                            sttTimer = setTimeout(() => resolve({ ok: false, error: 'STT timed out (2.5s).' }), 2500);
                        })
                    ]);
                } finally {
                    if (sttTimer) clearTimeout(sttTimer);
                }
            });

            this.handle("nora-ai:extract-file-text", async (_, payload) => {
                try {
                    const name = String(payload?.name || 'file');
                    const bytes = payload?.bytes ? Buffer.from(payload.bytes) : null;
                    if (!bytes || bytes.length === 0) return { ok: false, text: '' };
                    if (/\.pdf$/i.test(name)) {
                        const zlib = require('zlib');
                        const raw = bytes.toString('latin1');
                        const chunks = [];
                        const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
                        let m;
                        while ((m = streamRegex.exec(raw)) !== null && chunks.join('').length < 14000) {
                            let content = m[1];
                            try {
                                const buf = Buffer.from(content, 'latin1');
                                content = zlib.inflateSync(buf).toString('latin1');
                            } catch (_) {}
                            const litMatches = content.match(/\(([^()\\]{2,200})\)/g);
                            if (litMatches) {
                                chunks.push(litMatches.map(s => s.slice(1, -1)).join(' '));
                            }
                        }
                        let extracted = chunks.join('\n').replace(/[^\x20-\x7E\r\n\u0900-\u097F]+/g, ' ').replace(/\s+/g, ' ').trim();
                        if (!extracted) {
                            extracted = raw.replace(/[^\x20-\x7E\n]+/g, ' ').replace(/\s+/g, ' ').trim();
                        }
                        return { ok: true, text: extracted.slice(0, 12000) };
                    }
                    return { ok: true, text: bytes.toString('utf8').slice(0, 12000) };
                } catch (err) {
                    return { ok: false, error: err && err.message ? err.message : 'Failed to extract file text', text: '' };
                }
            });
        }

        // Clipboard & Pendrive Voice Settings
        {
            this.handle("clipboard:write-text", (_, text) => {
                clipboard.writeText(String(text || ''));
                return { ok: true };
            });

            const userDataDir = (app && typeof app.getPath === 'function')
                ? app.getPath('userData')
                : path.join(__dirname, '../pendrive-store/userData');
            const voiceFile = path.join(userDataDir, 'nora-voice-settings.json');
            const defaultVoice = { mode: 'female', haryanviGender: 'male' };

            const loadVoiceSettings = () => {
                try {
                    if (fs.existsSync(voiceFile)) {
                        const parsed = JSON.parse(fs.readFileSync(voiceFile, 'utf8'));
                        const mode = ['male', 'female', 'haryanvi'].includes(parsed.mode) ? parsed.mode : 'female';
                        const haryanviGender = ['male', 'female'].includes(parsed.haryanviGender) ? parsed.haryanviGender : 'male';
                        return { mode, haryanviGender };
                    }
                } catch (_) {}
                return { ...defaultVoice };
            };

            this.handle("nora-voice:get-settings", () => loadVoiceSettings());
            this.handle("nora-voice:save-settings", (_, patch) => {
                const cur = loadVoiceSettings();
                const next = {
                    mode: ['male', 'female', 'haryanvi'].includes(patch && patch.mode) ? patch.mode : cur.mode,
                    haryanviGender: ['male', 'female'].includes(patch && patch.haryanviGender) ? patch.haryanviGender : cur.haryanviGender
                };
                if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
                fs.writeFileSync(voiceFile, JSON.stringify(next, null, 2), 'utf8');
                return { ok: true, settings: next };
            });

            this.handle("nora:speak-neural", async (_, text, options) => {
                const isFastVoice = Boolean(options && (options.voiceCall || options.voiceTurn));
                let res = null;
                if (isFastVoice) {
                    let ttsTimer = null;
                    try {
                        res = await Promise.race([
                            synthesizeNeural(text, options || {}),
                            new Promise((resolve) => {
                                ttsTimer = setTimeout(() => resolve({ ok: false, timedOutFast: true, error: 'TTS timed out (2.5s).' }), 2500);
                            })
                        ]);
                    } finally {
                        if (ttsTimer) clearTimeout(ttsTimer);
                    }
                } else {
                    res = await synthesizeNeural(text, options || {});
                }
                if (res && res.ok && (!res.base64 || String(res.base64).trim().length < 16)) {
                    return { ok: false, error: 'TTS returned empty audio buffer.' };
                }
                if (res && res.error && /MEDIA_ELEMENT_ERROR|Empty\s+src\s+attribute/i.test(String(res.error))) {
                    return { ...res, error: '' };
                }
                return res;
            });
            this.handle("nora:tts-cancel", () => {
                return cancelActiveTts();
            });
            this.handle("nora:tts:stop", () => {
                return cancelActiveTts();
            });
            this.handle("nora:stop-audio", () => {
                return cancelActiveTts();
            });
            this.handle("nora:tts-speak-local", async (_, text, options) => {
                const res = await synthesizeLocalWav(text, options || {});
                if (res && res.ok && (!res.base64 || String(res.base64).trim().length < 16)) {
                    return { ok: false, error: 'TTS returned empty audio buffer.' };
                }
                if (res && res.error && /MEDIA_ELEMENT_ERROR|Empty\s+src\s+attribute/i.test(String(res.error))) {
                    return { ...res, error: '' };
                }
                return res;
            });
        }

        if (noraChatStore) {
            this.handle("nora-chat:get-state", () => noraChatStore.getState());
            this.handle("nora-chat:set-user", (_, payload) => {
                const res = noraChatStore.createOrSelectUser(payload || {});
                if (res.ok && noraAI && res.user) {
                    noraAI.clearChat(res.user.id);
                }
                return res;
            });
            this.handle("nora-chat:switch-user", (_, userId) => {
                const res = noraChatStore.switchUser(userId);
                if (res.ok && noraAI && res.user) {
                    noraAI.clearChat(res.user.id);
                }
                return res;
            });
            this.handle("nora-chat:list-sessions", (_, userId) => noraChatStore.listSessions(userId));
            this.handle("nora-chat:get-session", (event, userId, sessionId, tabId = null) => {
                const winCtx = getCtx(event);
                const windowId = (winCtx && winCtx.windowId != null)
                    ? winCtx.windowId
                    : ((winCtx && winCtx.win && !winCtx.win.isDestroyed()) ? winCtx.win.id : null);
                const session = noraChatStore.getSession(userId, sessionId);
                if (session && noraAI && typeof noraAI.setChatHistory === 'function') {
                    noraAI.setChatHistory(userId, session.messages, tabId, windowId);
                }
                return session;
            });
            this.handle("nora-chat:new-session", (event, userId, title, tabId = null) => {
                const winCtx = getCtx(event);
                const windowId = (winCtx && winCtx.windowId != null)
                    ? winCtx.windowId
                    : ((winCtx && winCtx.win && !winCtx.win.isDestroyed()) ? winCtx.win.id : null);
                if (noraAI) noraAI.clearChat(userId, tabId, windowId);
                if (winCtx && winCtx.isNothingMode) {
                    return { id: `nothing_${Date.now()}`, title: title || 'Nothing Chat', messages: [], ephemeral: true };
                }
                return noraChatStore.createSession(userId, title);
            });
            this.handle("nora-chat:record-exchange", (event, userId, sessionId, userText, assistantText, tabId = null) => {
                const winCtx = getCtx(event);
                const windowId = (winCtx && winCtx.windowId != null)
                    ? winCtx.windowId
                    : ((winCtx && winCtx.win && !winCtx.win.isDestroyed()) ? winCtx.win.id : null);
                if (winCtx && winCtx.isNothingMode) {
                    if (noraAI) {
                        const hist = noraAI.getUserHistory(userId, tabId, windowId);
                        if (userText) hist.push({ role: 'user', content: String(userText) });
                        if (assistantText) hist.push({ role: 'assistant', content: String(assistantText) });
                    }
                    return { ok: true, sessionId: sessionId || `nothing_${Date.now()}`, ephemeral: true };
                }
                const session = noraChatStore.appendExchange(
                    userId,
                    sessionId,
                    userText,
                    assistantText,
                    { model: 'action-router' }
                );
                if (session && noraAI && typeof noraAI.setChatHistory === 'function') {
                    noraAI.setChatHistory(userId, session.messages, tabId, windowId);
                }
                return { ok: true, sessionId: session ? session.id : sessionId };
            });
            this.handle("nora-chat:rename-session", (_, userId, sessionId, newTitle) => {
                return noraChatStore.renameSession(userId, sessionId, newTitle);
            });
            this.handle("nora-chat:toggle-pin", (_, userId, sessionId) => {
                return noraChatStore.togglePinSession(userId, sessionId);
            });
            this.handle("nora-chat:delete-session", (_, userId, sessionId) => noraChatStore.deleteSession(userId, sessionId));
            this.handle("nora-chat:verify-owner", (_, passcode) => noraChatStore.verifyOwner(passcode));
            this.handle("nora-chat:admin-overview", () => {
                const aiStatus = noraAI ? noraAI.getStatus() : null;
                return noraChatStore.getAdminOverview(aiStatus);
            });
            this.handle("nora-chat:admin-user-sessions", (_, userId) => noraChatStore.listSessions(userId));
            this.handle("nora-chat:admin-session-detail", (_, userId, sessionId) => noraChatStore.getSession(userId, sessionId));
        }

        if (viewManager) {
            this.handle("translate:get-state", async () => {
                if (typeof viewManager.getActiveTabTranslateState === 'function') {
                    return await viewManager.getActiveTabTranslateState();
                }
                return { ok: false, lang: 'original', detectedLang: '' };
            });

            this.handle("translate:restore", async () => {
                if (typeof viewManager.restoreActiveTabOriginal === 'function') {
                    return await viewManager.restoreActiveTabOriginal();
                }
                return { ok: false };
            });

            const translationCache = new Map();
            const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

            this.handle("translate:page", async (_, targetLang = 'hi') => {
                try {
                    const lang = String(targetLang || 'hi').trim();
                    if (lang === 'original') {
                        return await viewManager.restoreActiveTabOriginal();
                    }
                    const collected = await viewManager.collectActiveTabTextNodes();
                    if (!collected || !collected.ok) {
                        return { ok: false, error: (collected && collected.error) || 'Cannot translate this page.' };
                    }
                    const uniqueTexts = collected.uniqueTexts || [];
                    if (uniqueTexts.length === 0) {
                        return { ok: true, targetLang: lang, detectedLang: collected.detectedLang || '', count: 0 };
                    }

                    const translationMap = {};
                    const uncachedTexts = [];
                    for (const str of uniqueTexts) {
                        const cacheKey = `${lang}::${str}`;
                        if (translationCache.has(cacheKey)) {
                            translationMap[str] = translationCache.get(cacheKey);
                        } else {
                            uncachedTexts.push(str);
                        }
                    }

                    let detectedLang = collected.detectedLang || '';

                    // Pack uncached strings into 1 to 3 large combined batches (never fire dozens of rapid requests)
                    const maxBatches = 3;
                    const chunkLimit = Math.max(120, Math.ceil(uncachedTexts.length / maxBatches));
                    const batches = [];
                    let currentBatch = [];
                    let currentLen = 0;
                    for (const str of uncachedTexts) {
                        const addLen = str.length + 2;
                        if ((currentBatch.length >= chunkLimit || currentLen + addLen > 4200) && currentBatch.length > 0 && batches.length < maxBatches - 1) {
                            batches.push(currentBatch);
                            currentBatch = [];
                            currentLen = 0;
                        }
                        currentBatch.push(str);
                        currentLen += addLen;
                    }
                    if (currentBatch.length > 0) batches.push(currentBatch);

                    const translateWithGoogleGtx = async (joinedText) => {
                        const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                                'User-Agent': BROWSER_UA
                            },
                            body: `q=${encodeURIComponent(joinedText)}`,
                            signal: AbortSignal.timeout(8000)
                        });
                        if (!res.ok) throw new Error(`GTX ${res.status}`);
                        const data = await res.json();
                        if (!detectedLang && data && data[2]) detectedLang = data[2];
                        return Array.isArray(data && data[0]) ? data[0].map(s => (s && s[0]) || '').join('') : '';
                    };

                    const translateWithClients5 = async (joinedText) => {
                        const res = await fetch(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(lang)}`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                                'User-Agent': BROWSER_UA
                            },
                            body: `q=${encodeURIComponent(joinedText)}`,
                            signal: AbortSignal.timeout(8000)
                        });
                        if (!res.ok) throw new Error(`C5 ${res.status}`);
                        const data = await res.json();
                        if (Array.isArray(data) && typeof data[0] === 'string') return data[0];
                        if (Array.isArray(data) && Array.isArray(data[0]) && typeof data[0][0] === 'string') {
                            if (!detectedLang && data[0][1]) detectedLang = data[0][1];
                            return data[0][0];
                        }
                        if (data && Array.isArray(data.sentences)) {
                            if (!detectedLang && data.src) detectedLang = data.src;
                            return data.sentences.map(s => (s && s.trans) || '').join('');
                        }
                        throw new Error('C5 invalid response');
                    };

                    const translateWithMyMemory = async (batch) => {
                        const srcLang = detectedLang && detectedLang !== lang ? detectedLang : (lang === 'en' ? 'hi' : 'en');
                        const outLines = [];
                        let subChunk = [];
                        let subLen = 0;
                        const flushSub = async () => {
                            if (subChunk.length === 0) return;
                            const q = subChunk.join('\n');
                            const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${encodeURIComponent(srcLang)}|${encodeURIComponent(lang)}`, {
                                headers: { 'User-Agent': BROWSER_UA }
                            });
                            if (!res.ok) throw new Error(`MM ${res.status}`);
                            const data = await res.json();
                            const text = data && data.responseData && data.responseData.translatedText ? data.responseData.translatedText : '';
                            const split = text.split('\n');
                            for (let i = 0; i < subChunk.length; i++) {
                                outLines.push((split[i] || subChunk[i]).trim());
                            }
                            subChunk = [];
                            subLen = 0;
                        };
                        for (const item of batch) {
                            if ((subLen + item.length > 420 || subChunk.length >= 6) && subChunk.length > 0) {
                                await flushSub();
                            }
                            subChunk.push(item);
                            subLen += item.length + 2;
                        }
                        await flushSub();
                        return outLines.join('\n');
                    };

                    const processBatch = async (batch) => {
                        const joined = batch.join('\n');
                        let translatedJoined = '';
                        try {
                            translatedJoined = await translateWithGoogleGtx(joined);
                        } catch (_) {
                            try {
                                translatedJoined = await translateWithClients5(joined);
                            } catch (__) {
                                translatedJoined = await translateWithMyMemory(batch);
                            }
                        }
                        const lines = translatedJoined.split('\n');
                        for (let i = 0; i < batch.length; i++) {
                            const orig = batch[i];
                            const translated = (lines[i] !== undefined && lines[i].trim()) ? lines[i].trim() : orig;
                            translationMap[orig] = translated;
                            if (translationCache.size > 5000) translationCache.clear();
                            translationCache.set(`${lang}::${orig}`, translated);
                        }
                    };

                    for (let i = 0; i < batches.length; i++) {
                        await processBatch(batches[i]);
                        if (i < batches.length - 1) {
                            await new Promise(r => setTimeout(r, 120));
                        }
                    }

                    const applied = await viewManager.applyActiveTabTranslations(translationMap, lang, detectedLang);
                    return {
                        ok: Boolean(applied && applied.ok),
                        targetLang: lang,
                        detectedLang: (applied && applied.detectedLang) || detectedLang,
                        count: (applied && applied.count) || 0
                    };
                } catch (_) {
                    return { ok: false, error: 'Translation busy. Please try again in a moment.' };
                }
            });

            this.handle("view:set-right-panel", (event, width) => {
                const ctx = getCtx(event);
                const vm = (ctx && ctx.viewManager) || viewManager;
                if (vm && typeof vm.setRightPanelWidth === 'function') {
                    return vm.setRightPanelWidth(width);
                }
                return false;
            });

            this.handle("view:scroll", async (event, direction = 'down') => {
                try {
                    const ctx = getCtx(event);
                    const vm = (ctx && ctx.viewManager) || viewManager;
                    if (!vm || !vm.activeTabId) return false;
                    const activeView = vm.getView ? vm.getView(vm.activeTabId) : null;
                    if (!activeView || !activeView.webContents || activeView.webContents.isDestroyed()) return false;
                    const delta = direction === 'up' ? -520 : 520;
                    await activeView.webContents.executeJavaScript(`window.scrollBy({ top: ${delta}, behavior: 'smooth' })`, true);
                    return true;
                } catch (_) {
                    return false;
                }
            });

            this.handle("view:get-active-context", async (event, options = true) => {
                try {
                    const winCtx = getCtx(event);
                    const vm = (winCtx && winCtx.viewManager) || viewManager;
                    if (vm && typeof vm.captureActiveScreenContext === 'function') {
                        return await vm.captureActiveScreenContext(options);
                    }
                    return { ok: false, url: 'nora://newtab', title: 'NORA Tab', text: '', selection: '', metadata: '', headings: [], quizOptions: [], forms: [], buttons: [], screenshotDataUrl: '' };
                } catch (err) {
                    return { ok: false, url: 'nora://newtab', title: 'NORA Tab', text: '', selection: '', metadata: '', headings: [], quizOptions: [], forms: [], buttons: [], screenshotDataUrl: '', error: err.message };
                }
            });
        }

        // ==============================================================
        // HOME SCREEN CUSTOMIZATION & PENDRIVE WALLPAPER HANDLERS
        // ==============================================================
        {
            const fs = require("fs");
            const path = require("path");
            const { app } = require("electron");
            const userDataDir = (app && typeof app.getPath === 'function')
                ? app.getPath('userData')
                : path.join(__dirname, '../pendrive-store/userData');
            const customFile = path.join(userDataDir, 'nora-home-custom.json');
            const wallpapersDir = path.join(userDataDir, 'wallpapers');
            const defaultCustom = {
                themeId: 'cyber-cyan-neon',
                wallpaperUrl: '',
                overlayOpacity: 35,
                blurPx: 0
            };

            const loadHomeCustom = () => {
                try {
                    if (fs.existsSync(customFile)) {
                        return { ...defaultCustom, ...JSON.parse(fs.readFileSync(customFile, 'utf8')) };
                    }
                } catch (_) {}
                return { ...defaultCustom };
            };

            const saveHomeCustom = (data) => {
                if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
                fs.writeFileSync(customFile, JSON.stringify(data, null, 2), 'utf8');
                broadcast('home:customization-updated', data);
                if (viewManager && typeof viewManager.getAllViews === 'function') {
                    for (const v of viewManager.getAllViews()) {
                        if (v && v.webContents && !v.webContents.isDestroyed()) {
                            v.webContents.send('home:customization-updated', data);
                        }
                    }
                }
                return data;
            };

            this.handle('home:get-customization', () => loadHomeCustom());
            this.handle('home:save-customization', (_, patch) => {
                const next = { ...loadHomeCustom(), ...(patch && typeof patch === 'object' ? patch : {}) };
                return saveHomeCustom(next);
            });
            this.handle('home:reset-customization', () => saveHomeCustom({ ...defaultCustom }));
            this.handle('home:save-wallpaper', (_, payload) => {
                if (!payload || typeof payload.dataUrl !== 'string') {
                    return { ok: false, error: 'Invalid image payload.' };
                }
                const match = payload.dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i);
                if (!match) {
                    return { ok: false, error: 'Unsupported image format. Use PNG, JPG, WEBP, or GIF.' };
                }
                if (!fs.existsSync(wallpapersDir)) fs.mkdirSync(wallpapersDir, { recursive: true });
                const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
                const safeBase = String(payload.fileName || 'wallpaper').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 32) || 'wallpaper';
                const finalName = `${safeBase}_${Date.now()}.${ext}`;
                const targetPath = path.join(wallpapersDir, finalName);
                fs.writeFileSync(targetPath, Buffer.from(match[2], 'base64'));
                const wallpaperUrl = `nora://wallpapers/${finalName}`;
                const next = saveHomeCustom({ ...loadHomeCustom(), wallpaperUrl });
                return { ok: true, wallpaperUrl, custom: next };
            });
        }

        // ==============================================================
        // BUILT-IN AD & TRACKER BLOCKER HANDLERS
        // ==============================================================
        if (adBlocker) {
            const { ipcMain } = require("electron");
            ipcMain.removeAllListeners("adblocker:is-enabled-sync");
            ipcMain.on("adblocker:is-enabled-sync", (event) => {
                event.returnValue = Boolean(adBlocker.isEnabled());
            });

            const getActiveWcId = (ctx = null) => {
                const vm = (ctx && ctx.viewManager) || viewManager;
                if (!vm || !vm.activeTabId) return null;
                const activeView = vm.getView ? vm.getView(vm.activeTabId) : null;
                return activeView && activeView.webContents && !activeView.webContents.isDestroyed()
                    ? activeView.webContents.id
                    : null;
            };

            const broadcastStatsToAllWindows = () => {
                if (global.noraWindowContexts) {
                    for (const wCtx of global.noraWindowContexts.values()) {
                        if (wCtx && wCtx.win && !wCtx.win.isDestroyed()) {
                            wCtx.win.webContents.send("adblocker:stats-updated", adBlocker.getStats(getActiveWcId(wCtx)));
                        }
                    }
                } else {
                    broadcast("adblocker:stats-updated", adBlocker.getStats(getActiveWcId()));
                }
            };

            this.handle("adblocker:toggle", (event) => {
                adBlocker.toggle();
                broadcastStatsToAllWindows();
                return adBlocker.getStats(getActiveWcId(getCtx(event)));
            });

            this.handle("adblocker:set-enabled", (event, enabled) => {
                adBlocker.setEnabled(Boolean(enabled));
                broadcastStatsToAllWindows();
                return adBlocker.getStats(getActiveWcId(getCtx(event)));
            });

            this.handle("adblocker:get-stats", (event) => {
                return adBlocker.getStats(getActiveWcId(getCtx(event)));
            });
        }

        // ==============================================================
        // REAL VPN HANDLERS
        // ==============================================================
        if (vpnManager) {
            this.handle("vpn:get-status", () => {
                return vpnManager.getStatus();
            });

            this.handle("vpn:get-config", () => {
                return vpnManager.getConfig();
            });

            this.handle("vpn:save-config", (_, config) => {
                return vpnManager.saveConfig(config);
            });

            this.handle("vpn:connect", async () => {
                return await vpnManager.connect();
            });

            this.handle("vpn:resolve-node", async (_, serverIdOrCountry) => {
                return await vpnManager.resolveServerNode(serverIdOrCountry);
            });

            this.handle("vpn:prewarm", async (_, serverIdOrCountry) => {
                return await vpnManager.prewarm(serverIdOrCountry || 'AUTO');
            });

            this.handle("vpn:disconnect", async () => {
                return await vpnManager.disconnect();
            });

            this.handle("vpn:test-connection", async (_, host, port) => {
                return await vpnManager.testConnection(host, port);
            });

            this.handle("vpn:verify-provider", async (_, targetIp = 'myip') => {
                return await vpnManager.verifyIpWithInternetData(targetIp);
            });

            this.handle("vpn:get-client-public-key", () => {
                return vpnManager.getClientPublicKey();
            });

            this.handle("vpn:list-servers", async (_, filter) => {
                try {
                    return await vpnManager.vpnClient.listServers(filter);
                } catch (e) {
                    return { count: 0, servers: [], error: e.message };
                }
            });

            this.handle("vpn:register-peer", async (_, serverId, clientPublicKey) => {
                return await vpnManager.vpnClient.registerPeer(serverId, clientPublicKey || vpnManager.getClientPublicKey());
            });

            this.handle("vpn:admin-login", async (_, username, password) => {
                return await vpnManager.vpnClient.login(username, password);
            });

            this.handle("vpn:admin-get-servers", async () => {
                return await vpnManager.vpnClient.adminGetServers();
            });

            this.handle("vpn:admin-add-server", async (_, data) => {
                return await vpnManager.vpnClient.adminAddServer(data);
            });

            this.handle("vpn:admin-update-server", async (_, id, data) => {
                return await vpnManager.vpnClient.adminUpdateServer(id, data);
            });

            this.handle("vpn:admin-delete-server", async (_, id) => {
                return await vpnManager.vpnClient.adminDeleteServer(id);
            });

            this.handle("vpn:admin-get-stats", async () => {
                return await vpnManager.vpnClient.adminGetStats();
            });

            this.handle("vpn:admin-check-health", async (_, id) => {
                return await vpnManager.vpnClient.checkServerHealth(id);
            });
        }

        // ==============================================================
        // NORA GOOGLE OAUTH 2.0 (PKCE) ACCOUNT HANDLERS
        // ==============================================================
        if (noraAuth) {
            const syncActiveAccountSession = () => {
                try {
                    const { session } = require("electron");
                    const part = noraAuth.getActivePartition();
                    if (global.registerNoraOnPartition) {
                        global.registerNoraOnPartition(part);
                    }
                    const nextSess = session.fromPartition(part);
                    if (vpnManager && typeof vpnManager.registerSession === 'function') {
                        vpnManager.registerSession(nextSess);
                        if (vpnManager.status === 'connected' && typeof vpnManager.applyProxyToSession === 'function') {
                            vpnManager.applyProxyToSession(nextSess).catch(() => {});
                        }
                    }
                    if (viewManager && typeof viewManager.setAccountSession === 'function') {
                        viewManager.setAccountSession(nextSess);
                    }
                    if (global.noraWindowContexts) {
                        for (const wCtx of global.noraWindowContexts.values()) {
                            if (wCtx && !wCtx.isNothingMode && wCtx.viewManager && wCtx.viewManager !== viewManager && typeof wCtx.viewManager.setAccountSession === 'function') {
                                wCtx.viewManager.setAccountSession(nextSess);
                            }
                        }
                    }
                } catch (err) {
                    console.warn('[NORA Auth] Session switch sync note:', err.message);
                }
            };

            this.handle("nora-auth:status", () => {
                return noraAuth.getStatus();
            });

            this.handle("nora-auth:signin", async () => {
                const res = await noraAuth.startGoogleOAuth('signin');
                if (res && res.ok) {
                    syncActiveAccountSession();
                    broadcastAllWindows("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            this.handle("nora-auth:signup", async () => {
                const res = await noraAuth.startGoogleOAuth('signup');
                if (res && res.ok) {
                    syncActiveAccountSession();
                    broadcastAllWindows("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            this.handle("nora-auth:signout", () => {
                const res = noraAuth.signOut();
                syncActiveAccountSession();
                broadcastAllWindows("nora-auth:updated", res.status || noraAuth.getStatus());
                return res;
            });

            this.handle("nora-auth:local-signin", (_, payload) => {
                const res = noraAuth.signInLocalAccount(payload || {});
                if (res && res.ok) {
                    syncActiveAccountSession();
                    broadcastAllWindows("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            this.handle("nora-auth:switch-account", (_, email) => {
                const res = noraAuth.switchAccount(email);
                if (res && res.ok) {
                    syncActiveAccountSession();
                    broadcastAllWindows("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            this.handle("nora-auth:remove-account", (_, email) => {
                const res = noraAuth.removeAccount(email);
                if (res && res.ok) {
                    syncActiveAccountSession();
                    broadcastAllWindows("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            this.handle("nora-auth:save-client-id", (_, clientId, clientSecret) => {
                const res = noraAuth.saveClientId(clientId, clientSecret);
                if (res && res.ok) {
                    broadcastAllWindows("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            // 1-Click Web Sign-In (Chrome One-Tap style card): trigger forced account-prompt
            // + email/password autofill & form submit on the active webpage's page view.
            this.handle("nora:trigger-one-tap-signin", async (event) => {
                const ctx = getCtx(event);
                const vm = ctx.viewManager || viewManager;
                const senderId = event && event.sender ? event.sender.id : null;
                const senderTabId = (vm && typeof vm.getTabIdByWebContentsId === 'function' && senderId)
                    ? vm.getTabIdByWebContentsId(senderId) : null;
                const tabId = senderTabId != null ? senderTabId : (vm && vm.activeTabId != null ? vm.activeTabId : null);
                const view = tabId != null && vm && typeof vm.getView === 'function' ? vm.getView(tabId) : null;
                if (!view || !view.webContents || view.webContents.isDestroyed()) {
                    return { ok: false, error: 'No active page view available for one-tap sign-in' };
                }
                try {
                    const res = await view.webContents.executeJavaScript(`(async () => {
                        const w = window;
                        if (typeof w.__noraTriggerOneTap === 'function') {
                            await w.__noraTriggerOneTap();
                            return { ok: true };
                        }
                        if (typeof w.showChromeStyleAccountPrompt === 'function') {
                            await w.showChromeStyleAccountPrompt(null, true);
                            return { ok: true };
                        }
                        return { ok: false, error: 'One-tap sign-in is not available on this page' };
                    })()`);
                    return res;
                } catch (err) {
                    return { ok: false, error: err && err.message ? err.message : 'executeJavaScript failed' };
                }
            });
        }

        // Open main shell panel from internal nora:// pages (e.g. Settings / New Tab)
        this.handle("ui:open-panel", (event, payload) => {
            const ctx = getCtx(event);
            broadcastCtx(ctx, "ui:open-panel", payload);
            return { ok: true };
        });

        return this.registeredChannels;
    }

    // सभी IPC Handlers हटाना
    removeAll() {
        for (const channel of this.registeredChannels) {
            ipcMain.removeHandler(channel);
        }

        this.registeredChannels = [];
    }
}

module.exports = IPCHandlers;
