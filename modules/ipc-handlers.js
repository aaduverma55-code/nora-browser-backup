const { ipcMain, shell, clipboard, app } = require("electron");
const fs = require("fs");
const path = require("path");
const { synthesizeNeural } = require("./nora-tts");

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

        const broadcast = (channel, ...args) => {
            const win = windowManager?.getMainWindow ? windowManager.getMainWindow() : null;
            if (win && !win.isDestroyed()) {
                win.webContents.send(channel, ...args);
            }
        };

        // Window Controls
        if (windowManager) {
            this.handle("window:minimize", () => {
                windowManager.minimizeWindow();
                return true;
            });

            this.handle("window:maximize", () => {
                return windowManager.maximizeWindow();
            });

            this.handle("window:close", () => {
                windowManager.closeWindow();
                return true;
            });

            this.handle("window:open-new", () => {
                if (windowManager.createMainWindow) {
                    const newWin = windowManager.createMainWindow();
                    if (newWin && viewManager && typeof viewManager.attachWindowEvents === 'function') {
                        viewManager.attachWindowEvents(newWin);
                    }
                    return Boolean(newWin);
                }
                return false;
            });

            this.handle("window:is-maximized", () => {
                return windowManager.isMaximized ? windowManager.isMaximized() : false;
            });
        }

        // Overlay control
        if (viewManager) {
            this.handle('overlay:set', (_, isOpen) => {
                if (typeof viewManager.setOverlay === 'function') {
                    return viewManager.setOverlay(isOpen);
                }
                return false;
            });
        }
        if (viewManager) {
            this.handle("view:set-bounds", (_, bounds) => {
                viewManager.setBounds(bounds);
                return true;
            });
        }

        // Tabs
        if (tabs) {
            this.handle("tabs:get-all", () => {
                return tabs.getAllTabs();
            });

            this.handle("tabs:get-active", () => {
                return tabs.getActiveTab();
            });

            this.handle("tabs:create", (_, url) => {
                const tab = tabs.createTab(url);

                if (viewManager) {
                    viewManager.createView(tab);
                    viewManager.switchView(tab.id);
                }

                broadcast("tab:created", tab);
                return tab;
            });

            this.handle("tabs:close", (_, tabId) => {
                if (!tabs) return false;

                const closed = tabs.closeTab(tabId);
                if (!closed) return false; // Tab was locked or invalid

                if (viewManager) {
                    viewManager.closeView(tabId);
                }

                broadcast("tab:closed", tabId);

                const nextActive = tabs.getActiveTab();
                if (nextActive && viewManager) {
                    viewManager.switchView(nextActive.id);
                }

                return closed;
            });

            this.handle("tabs:switch", (_, tabId) => {
                const switched = tabs.switchTab(tabId);

                if (viewManager && switched) {
                    viewManager.switchView(tabId);
                }

                return switched;
            });

            this.handle("tabs:duplicate", (_, tabId) => {
                const tab = tabs.duplicateTab(tabId);

                if (viewManager && tab) {
                    viewManager.createView(tab);
                    viewManager.switchView(tab.id);
                }

                broadcast("tab:created", tab);
                return tab;
            });

            // PLAN C: Tab Groups
            this.handle("tabs:create-group", (_, name, color) => {
                return tabs.createGroup(name, color);
            });

            this.handle("tabs:get-groups", () => {
                return tabs.getGroups();
            });

            this.handle("tabs:update-group", (_, id, updates) => {
                return tabs.updateGroup(id, updates);
            });

            this.handle("tabs:delete-group", (_, id) => {
                return tabs.deleteGroup(id);
            });

            this.handle("tabs:add-to-group", (_, tabId, groupId) => {
                const ok = tabs.addTabToGroup(tabId, groupId);
                if (ok && viewManager) viewManager.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:remove-from-group", (_, tabId) => {
                const ok = tabs.removeTabFromGroup(tabId);
                if (ok && viewManager) viewManager.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:toggle-group-collapse", (_, groupId) => {
                return tabs.toggleGroupCollapse(groupId);
            });

            // PLAN C: Advanced Tab Controls
            this.handle("tabs:pin", (_, tabId) => {
                const ok = tabs.pinTab(tabId);
                if (ok && viewManager) viewManager.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:unpin", (_, tabId) => {
                const ok = tabs.unpinTab(tabId);
                if (ok && viewManager) viewManager.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:lock", (_, tabId) => {
                const ok = tabs.lockTab(tabId);
                if (ok && viewManager) viewManager.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:unlock", (_, tabId) => {
                const ok = tabs.unlockTab(tabId);
                if (ok && viewManager) viewManager.notifyTabUpdated(tabId);
                return ok;
            });

            this.handle("tabs:set-muted", (_, tabId, isMuted) => {
                if (viewManager) {
                    return viewManager.setAudioMuted(tabId, isMuted);
                } else if (tabs) {
                    return tabs.setTabMuted(tabId, isMuted);
                }
                return false;
            });

            this.handle("tabs:discard", (_, tabId) => {
                if (viewManager && typeof viewManager.discardView === 'function') {
                    return viewManager.discardView(tabId);
                }
                return tabs.discardTab(tabId);
            });

            this.handle("tabs:undiscard", (_, tabId) => {
                return tabs.undiscardTab(tabId);
            });

            this.handle("tabs:search", (_, query) => {
                return tabs.searchTabs(query);
            });

            this.handle("tabs:reorder", (_, tabId, targetIndex) => {
                return tabs.moveTab(tabId, targetIndex);
            });

            this.handle("tabs:restore-last-closed", () => {
                const tab = tabs.restoreLastClosedTab();
                if (tab && viewManager) {
                    viewManager.createView(tab);
                    viewManager.switchView(tab.id);
                    broadcast("tab:created", tab);
                }
                return tab;
            });

            this.handle("tabs:get-recently-closed", () => {
                return tabs.getClosedTabs();
            });
        }

        // Navigation
        if (navigation) {
            this.handle("navigation:back", () => {
                return navigation.back();
            });

            this.handle("navigation:forward", () => {
                return navigation.forward();
            });

            this.handle("navigation:reload", () => {
                return navigation.reload();
            });

            this.handle("navigation:stop", () => {
                return navigation.stop();
            });

            this.handle("navigation:navigate", (_, url) => {
                return navigation.navigate(url);
            });

            this.handle("navigation:status", () => {
                return navigation.getNavigationStatus();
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

            if (!["https:", "http:"].includes(parsedURL.protocol)) {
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

        this.handle("newtab:open-url", (_, url, newTab) => {
            if (!url) return false;
            if (newTab) {
                if (tabs) {
                    const tab = tabs.createTab(url);
                    if (viewManager) {
                        viewManager.createView(tab);
                        viewManager.switchView(tab.id);
                        broadcast('tab:created', tab);
                    }
                    return tab;
                }
            } else {
                if (navigation) {
                    return navigation.navigate(url);
                }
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

        this.handle("newtab:search", (_, query) => {
            if (!query || !navigation) return false;
            return navigation.navigate(query);
        });

        // PLAN C: Split Screen Management
        if (viewManager) {
            this.handle("split:enable", (_, primaryTabId, secondaryTabId, orientation, ratio) => {
                return viewManager.enableSplitScreen(primaryTabId, secondaryTabId, orientation, ratio);
            });

            this.handle("split:disable", () => {
                return viewManager.disableSplitScreen();
            });

            this.handle("split:set-ratio", (_, ratio) => {
                return viewManager.setSplitRatio(ratio);
            });

            this.handle("split:set-orientation", (_, orientation) => {
                return viewManager.setSplitOrientation(orientation);
            });

            this.handle("split:swap", () => {
                return viewManager.swapSplitPanels();
            });

            this.handle("split:get-state", () => {
                return viewManager.getSplitState();
            });

            // PLAN C: Page Experience (Find, Zoom, DevTools, Print, Save, Reader, PiP)
            this.handle("view:find-in-page", (_, text, options, tabId) => {
                return viewManager.findInPage(tabId, text, options);
            });

            this.handle("view:stop-find", (_, action, tabId) => {
                return viewManager.stopFindInPage(tabId, action);
            });

            this.handle("zoom:in", (_, tabId) => {
                return viewManager.zoomIn(tabId);
            });

            this.handle("zoom:out", (_, tabId) => {
                return viewManager.zoomOut(tabId);
            });

            this.handle("zoom:reset", (_, tabId) => {
                return viewManager.zoomReset(tabId);
            });

            this.handle("zoom:get", (_, tabId) => {
                return Math.round(viewManager.getZoomFactor(tabId) * 100);
            });

            this.handle("zoom:set", (_, factor, tabId) => {
                return viewManager.setZoomFactor(factor, tabId);
            });

            this.handle("view:zoom-in", (_, tabId) => {
                return viewManager.zoomIn(tabId);
            });

            this.handle("view:zoom-out", (_, tabId) => {
                return viewManager.zoomOut(tabId);
            });

            this.handle("view:zoom-reset", (_, tabId) => {
                return viewManager.zoomReset(tabId);
            });

            this.handle("view:get-zoom", (_, tabId) => {
                return Math.round(viewManager.getZoomFactor(tabId) * 100);
            });

            this.handle("view:set-zoom", (_, level, tabId) => {
                return viewManager.setZoomFactor(level, tabId);
            });

            this.handle("view:open-devtools", (_, tabId) => {
                return viewManager.openDevTools(tabId);
            });

            this.handle("view:print", (_, tabId) => {
                return viewManager.printPage(tabId);
            });

            this.handle("view:save-page", async (_, filePath, tabId) => {
                return await viewManager.savePage(tabId, filePath);
            });

            this.handle("view:extract-reader", async (_, tabId) => {
                return await viewManager.extractReaderContent(tabId);
            });

            this.handle("view:toggle-pip", async (_, tabId) => {
                return await viewManager.togglePictureInPicture(tabId);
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

            this.handle("privacy:create-private-tab", (_, url = 'nora://newtab') => {
                if (!tabs || !viewManager) return null;
                const privTab = tabs.createTab(url, { isPrivate: true, title: 'Nothing Tab' });
                const privSess = privacyManager.getPrivateSession(privTab.id);
                // Register nora:// protocol on this private partition if needed
                if (global.registerNoraOnPartition) {
                    global.registerNoraOnPartition(`nora_private_${privTab.id}`);
                }
                viewManager.createView(privTab, { session: privSess });
                viewManager.switchView(privTab.id);
                broadcast("tab:created", privTab);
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
            this.handle("nora-ai:ask", async (_, prompt, pageContext, requestId, userId, sessionId) => {
                const ctx = pageContext && typeof pageContext === 'object' ? { ...pageContext } : {};
                try {
                    if (!ctx.text && viewManager && viewManager.activeTabId) {
                        const activeView = viewManager.getView ? viewManager.getView(viewManager.activeTabId) : null;
                        if (activeView && activeView.webContents && !activeView.webContents.isDestroyed()) {
                            if (!ctx.url) ctx.url = activeView.webContents.getURL();
                            if (!ctx.title) ctx.title = activeView.webContents.getTitle();
                            if (ctx.url && !ctx.url.startsWith('nora://') && !ctx.url.startsWith('about:')) {
                                const pageText = await activeView.webContents.executeJavaScript(
                                    'document.body ? document.body.innerText.slice(0, 6000) : ""',
                                    true
                                ).catch(() => '');
                                if (pageText) ctx.text = pageText;
                            }
                        }
                    }
                } catch (e) {}
                try {
                    if (noraChatStore && typeof noraChatStore.getMemoryContext === 'function') {
                        const mem = noraChatStore.getMemoryContext(userId, sessionId, 3);
                        if (mem.activeMessages && mem.activeMessages.length > 0 && typeof noraAI.setChatHistory === 'function') {
                            noraAI.setChatHistory(userId, mem.activeMessages);
                        }
                        if (mem.priorSummary) {
                            ctx.priorChatSummary = mem.priorSummary;
                        }
                    }
                } catch (e) {}
                try {
                    let savedSession = null;
                    const res = await noraAI.askStream(prompt, ctx, {
                        onChunk: (chunk) => broadcast("nora-ai:stream-chunk", { requestId, chunk }),
                        onDone: (doneRes) => {
                            if (noraChatStore && doneRes && doneRes.text) {
                                try {
                                    savedSession = noraChatStore.appendExchange(
                                        userId,
                                        sessionId,
                                        prompt,
                                        doneRes.text,
                                        { model: doneRes.model || null }
                                    );
                                } catch (e) {}
                            }
                            broadcast("nora-ai:stream-done", {
                                requestId,
                                ...doneRes,
                                sessionId: savedSession ? savedSession.id : sessionId,
                                sessionTitle: savedSession ? savedSession.title : undefined
                            });
                        },
                        onError: (errRes) => broadcast("nora-ai:stream-error", { requestId, ...errRes })
                    }, { requestId, userId });
                    return {
                        ...res,
                        requestId,
                        sessionId: savedSession ? savedSession.id : sessionId,
                        streamed: true
                    };
                } catch (err) {
                    const errPayload = { ok: false, error: `Request error: ${err && err.message ? err.message : String(err)}`, requestId, streamed: true };
                    broadcast("nora-ai:stream-error", errPayload);
                    return errPayload;
                }
            });

            this.handle("nora-ai:clear", (_, userId) => {
                return noraAI.clearChat(userId);
            });

            this.handle("nora-ai:cancel", (_, requestId) => {
                return noraAI.cancelStream(requestId);
            });

            this.handle("nora-ai:status", () => {
                return noraAI.getStatus();
            });

            this.handle("nora-ai:transcribe-audio", async (_, audioBytes, mimeType) => {
                if (typeof noraAI.transcribeAudio !== 'function') {
                    return { ok: false, error: 'Audio transcription is not available.' };
                }
                return await noraAI.transcribeAudio(audioBytes, { mimeType });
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
                return await synthesizeNeural(text, options || {});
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
            this.handle("nora-chat:get-session", (_, userId, sessionId) => {
                const session = noraChatStore.getSession(userId, sessionId);
                if (session && noraAI && typeof noraAI.setChatHistory === 'function') {
                    noraAI.setChatHistory(userId, session.messages);
                }
                return session;
            });
            this.handle("nora-chat:new-session", (_, userId, title) => {
                if (noraAI) noraAI.clearChat(userId);
                return noraChatStore.createSession(userId, title);
            });
            this.handle("nora-chat:record-exchange", (_, userId, sessionId, userText, assistantText) => {
                const session = noraChatStore.appendExchange(
                    userId,
                    sessionId,
                    userText,
                    assistantText,
                    { model: 'action-router' }
                );
                if (session && noraAI && typeof noraAI.setChatHistory === 'function') {
                    noraAI.setChatHistory(userId, session.messages);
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
            this.handle("view:set-right-panel", (_, width) => {
                if (typeof viewManager.setRightPanelWidth === 'function') {
                    return viewManager.setRightPanelWidth(width);
                }
                return false;
            });

            this.handle("view:scroll", async (_, direction = 'down') => {
                try {
                    if (!viewManager.activeTabId) return false;
                    const activeView = viewManager.getView ? viewManager.getView(viewManager.activeTabId) : null;
                    if (!activeView || !activeView.webContents || activeView.webContents.isDestroyed()) return false;
                    const delta = direction === 'up' ? -520 : 520;
                    await activeView.webContents.executeJavaScript(`window.scrollBy({ top: ${delta}, behavior: 'smooth' })`, true);
                    return true;
                } catch (_) {
                    return false;
                }
            });

            this.handle("view:get-active-context", async () => {
                try {
                    if (!viewManager.activeTabId) return { ok: false, url: 'nora://newtab', title: 'NORA Tab', text: '', selection: '' };
                    const activeView = viewManager.getView ? viewManager.getView(viewManager.activeTabId) : null;
                    if (!activeView || !activeView.webContents || activeView.webContents.isDestroyed()) {
                        return { ok: false, url: 'nora://newtab', title: 'NORA Tab', text: '', selection: '' };
                    }
                    const url = activeView.webContents.getURL() || 'nora://newtab';
                    const title = activeView.webContents.getTitle() || 'NORA Tab';
                    if (url.startsWith('nora://') || url.startsWith('about:')) {
                        return { ok: true, url, title, text: '', selection: '' };
                    }
                    const extracted = await activeView.webContents.executeJavaScript(`(() => {
                        const selection = window.getSelection ? String(window.getSelection().toString() || '').trim().slice(0, 2000) : '';
                        if (!document.body) return { text: '', selection };
                        const clone = document.body.cloneNode(true);
                        clone.querySelectorAll('script,style,noscript,template,svg,input[type="password"],input[type="hidden"],[hidden],[aria-hidden="true"]').forEach(el => el.remove());
                        const text = String(clone.innerText || '').replace(/[ \t]{2,}/g, ' ').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 6000);
                        return { text, selection };
                    })()`, true).catch(() => ({ text: '', selection: '' }));
                    return {
                        ok: true,
                        url,
                        title,
                        text: extracted && extracted.text ? extracted.text : '',
                        selection: extracted && extracted.selection ? extracted.selection : ''
                    };
                } catch (err) {
                    return { ok: false, url: 'nora://newtab', title: 'NORA Tab', text: '', selection: '', error: err.message };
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
            const getActiveWcId = () => {
                if (!viewManager || !viewManager.activeTabId) return null;
                const activeView = viewManager.getView ? viewManager.getView(viewManager.activeTabId) : null;
                return activeView && activeView.webContents && !activeView.webContents.isDestroyed()
                    ? activeView.webContents.id
                    : null;
            };

            this.handle("adblocker:toggle", () => {
                adBlocker.toggle();
                const stats = adBlocker.getStats(getActiveWcId());
                broadcast("adblocker:stats-updated", stats);
                return stats;
            });

            this.handle("adblocker:get-stats", () => {
                return adBlocker.getStats(getActiveWcId());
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

            this.handle("vpn:disconnect", async () => {
                return await vpnManager.disconnect();
            });

            this.handle("vpn:test-connection", async (_, host, port) => {
                return await vpnManager.testConnection(host, port);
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
            this.handle("nora-auth:status", () => {
                return noraAuth.getStatus();
            });

            this.handle("nora-auth:signin", async () => {
                const res = await noraAuth.startGoogleOAuth('signin');
                if (res && res.ok) {
                    broadcast("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            this.handle("nora-auth:signup", async () => {
                const res = await noraAuth.startGoogleOAuth('signup');
                if (res && res.ok) {
                    broadcast("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });

            this.handle("nora-auth:signout", () => {
                const res = noraAuth.signOut();
                broadcast("nora-auth:updated", res.status || noraAuth.getStatus());
                return res;
            });

            this.handle("nora-auth:save-client-id", (_, clientId) => {
                const res = noraAuth.saveClientId(clientId);
                if (res && res.ok) {
                    broadcast("nora-auth:updated", res.status || noraAuth.getStatus());
                }
                return res;
            });
        }

        // Open main shell panel from internal nora:// pages (e.g. Settings / New Tab)
        this.handle("ui:open-panel", (_, payload) => {
            broadcast("ui:open-panel", payload);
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
