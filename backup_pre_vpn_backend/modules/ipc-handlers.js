const { ipcMain, shell } = require("electron");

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
            profileManager,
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
                    return Boolean(windowManager.createMainWindow());
                }
                return false;
            });

            this.handle("window:is-maximized", () => {
                return windowManager.isMaximized ? windowManager.isMaximized() : false;
            });
        }

        // View Layout Bounds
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

        // Module 7: Personal Profiles
        if (profileManager) {
            this.handle("profiles:get-all", () => {
                return profileManager.getAllProfiles();
            });

            this.handle("profiles:get-active", () => {
                return profileManager.getActiveProfile();
            });

            this.handle("profiles:create", (_, name, avatar) => {
                return profileManager.createProfile(name, avatar);
            });

            this.handle("profiles:update", (_, id, updates) => {
                return profileManager.updateProfile(id, updates);
            });

            this.handle("profiles:delete", (_, id) => {
                return profileManager.deleteProfile(id);
            });

            this.handle("profiles:switch", (_, id) => {
                const target = profileManager.switchProfile(id);
                broadcast("profile:switched", target);
                // Reload active tab view under new profile
                if (navigation) navigation.reload();
                return target;
            });

            this.handle("profiles:export", (_, id) => {
                return profileManager.exportProfile(id);
            });

            this.handle("profiles:import", (_, data) => {
                return profileManager.importProfile(data);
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

            this.handle("view:zoom-in", (_, tabId) => {
                return viewManager.zoomIn(tabId);
            });

            this.handle("view:zoom-out", (_, tabId) => {
                return viewManager.zoomOut(tabId);
            });

            this.handle("view:zoom-reset", (_, tabId) => {
                return viewManager.resetZoom(tabId);
            });

            this.handle("view:get-zoom", (_, tabId) => {
                return viewManager.getZoomLevel(tabId);
            });

            this.handle("view:set-zoom", (_, level, tabId) => {
                return viewManager.setZoomLevel(tabId, level);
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
                const privTab = tabs.createTab(url, { isPrivate: true, title: 'Private Tab' });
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
        }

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
