// =============================================================================
// NORA BROWSER — ADVANCED TAB MANAGER
// modules/tabs.js — Plan C Advanced Tab Management Engine
// =============================================================================

class TabManager {
    constructor() {
        this.tabs = [];
        this.activeTabId = null;
        this.nextTabId = 1;
        this.closedTabs = []; // Stack of closed tabs
        this.groups = new Map(); // groupId -> { id, name, color, collapsed, createdAt }
        this.nextGroupId = 1;
    }

    // -------------------------------------------------------------
    // 1. CORE TAB CREATION & RETRIEVAL
    // -------------------------------------------------------------

    createTab(url = "nora://newtab", options = {}) {
        const tab = {
            id: this.nextTabId++,
            url: String(url || "nora://newtab"),
            title: url === "nora://newtab" ? "New Tab" : "Loading...",
            favicon: null,
            isLoading: false,
            canGoBack: false,
            canGoForward: false,
            pinned: Boolean(options.pinned),
            locked: Boolean(options.locked),
            muted: Boolean(options.muted),
            audible: false,
            discarded: false,
            groupId: options.groupId || null,
            workspaceId: options.workspaceId || "default",
            createdAt: Date.now(),
            lastAccessedAt: Date.now()
        };

        // If pinned, insert after existing pinned tabs
        if (tab.pinned) {
            const lastPinnedIndex = this.tabs.findLastIndex(t => t.pinned);
            if (lastPinnedIndex >= 0) {
                this.tabs.splice(lastPinnedIndex + 1, 0, tab);
            } else {
                this.tabs.unshift(tab);
            }
        } else {
            this.tabs.push(tab);
        }

        // If part of a group, associate
        if (tab.groupId && this.groups.has(tab.groupId)) {
            // tab already has groupId assigned
        }

        this.activeTabId = tab.id;
        return tab;
    }

    getAllTabs() {
        return [...this.tabs];
    }

    getTabsForWorkspace(workspaceId = "default") {
        return this.tabs.filter(t => (t.workspaceId || "default") === workspaceId);
    }

    getTab(id) {
        return this.tabs.find(t => t.id === id) || null;
    }

    getActiveTab() {
        return this.tabs.find(t => t.id === this.activeTabId) || null;
    }

    setActiveTab(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;

        this.activeTabId = id;
        tab.lastAccessedAt = Date.now();
        if (tab.discarded) {
            tab.discarded = false; // Mark awakened
        }
        return true;
    }

    switchTab(id) {
        return this.setActiveTab(id);
    }

    // -------------------------------------------------------------
    // 2. TAB CLOSURE & RESTORATION
    // -------------------------------------------------------------

    closeTab(id) {
        const index = this.tabs.findIndex(t => t.id === id);
        if (index === -1) return false;

        const closingTab = this.tabs[index];

        // LOCKED TAB PROTECTION: Cannot be closed if locked
        if (closingTab.locked) {
            return false;
        }

        // Track in Recently Closed stack (if not internal blank)
        if (closingTab.url && closingTab.url !== 'about:blank') {
            const group = closingTab.groupId ? this.groups.get(closingTab.groupId) : null;
            this.closedTabs.unshift({
                url: closingTab.url,
                title: closingTab.title || closingTab.url,
                favicon: closingTab.favicon,
                pinned: closingTab.pinned,
                groupId: closingTab.groupId,
                groupName: group ? group.name : null,
                groupColor: group ? group.color : null,
                workspaceId: closingTab.workspaceId || "default",
                closedAt: new Date().toISOString()
            });

            if (this.closedTabs.length > 50) {
                this.closedTabs.length = 50;
            }
        }

        this.tabs.splice(index, 1);

        // Switch to adjacent tab in same workspace if closing active tab
        if (this.activeTabId === id) {
            const workspaceTabs = this.getTabsForWorkspace(closingTab.workspaceId);
            if (workspaceTabs.length > 0) {
                const nextTab = workspaceTabs[Math.min(index, workspaceTabs.length - 1)];
                this.activeTabId = nextTab ? nextTab.id : null;
            } else {
                this.activeTabId = this.tabs.length > 0 ? this.tabs[0].id : null;
            }
        }

        return true;
    }

    getClosedTabs() {
        return [...this.closedTabs];
    }

    clearClosedTabs() {
        this.closedTabs = [];
        return true;
    }

    restoreLastClosedTab() {
        if (this.closedTabs.length === 0) return null;
        const lastClosed = this.closedTabs.shift();

        // Restore group if it existed and is still around
        let targetGroupId = null;
        if (lastClosed.groupId && this.groups.has(lastClosed.groupId)) {
            targetGroupId = lastClosed.groupId;
        }

        const newTab = this.createTab(lastClosed.url, {
            pinned: lastClosed.pinned,
            groupId: targetGroupId,
            workspaceId: lastClosed.workspaceId || "default"
        });
        if (lastClosed.title) newTab.title = lastClosed.title;
        if (lastClosed.favicon) newTab.favicon = lastClosed.favicon;

        return newTab;
    }

    // -------------------------------------------------------------
    // 3. TAB GROUPS
    // -------------------------------------------------------------

    createGroup(name = "Group", color = "#38bdf8", tabIds = []) {
        const id = `group_${Date.now()}_${this.nextGroupId++}`;
        const group = {
            id,
            name: String(name || "New Group").trim(),
            color: String(color || "#38bdf8"),
            collapsed: false,
            createdAt: Date.now()
        };

        this.groups.set(id, group);

        // Assign tabs
        if (Array.isArray(tabIds)) {
            tabIds.forEach(tId => this.addTabToGroup(tId, id));
        }

        return group;
    }

    getGroups() {
        return Array.from(this.groups.values()).map(g => ({
            ...g,
            tabs: this.tabs.filter(t => t.groupId === g.id).map(t => t.id)
        }));
    }

    getGroup(id) {
        const g = this.groups.get(id);
        if (!g) return null;
        return {
            ...g,
            tabs: this.tabs.filter(t => t.groupId === id).map(t => t.id)
        };
    }

    updateGroup(id, updates = {}) {
        const group = this.groups.get(id);
        if (!group) return null;

        if (updates.name !== undefined) group.name = String(updates.name).trim();
        if (updates.color !== undefined) group.color = String(updates.color);
        if (updates.collapsed !== undefined) group.collapsed = Boolean(updates.collapsed);

        return this.getGroup(id);
    }

    deleteGroup(id, closeTabs = false) {
        if (!this.groups.has(id)) return false;

        const groupTabs = this.tabs.filter(t => t.groupId === id);
        if (closeTabs) {
            groupTabs.forEach(t => this.closeTab(t.id));
        } else {
            groupTabs.forEach(t => { t.groupId = null; });
        }

        this.groups.delete(id);
        return true;
    }

    addTabToGroup(tabId, groupId) {
        const tab = this.tabs.find(t => t.id === tabId);
        if (!tab || !this.groups.has(groupId)) return false;

        tab.groupId = groupId;
        return true;
    }

    removeTabFromGroup(tabId) {
        const tab = this.tabs.find(t => t.id === tabId);
        if (!tab) return false;

        tab.groupId = null;
        return true;
    }

    toggleGroupCollapse(groupId) {
        const group = this.groups.get(groupId);
        if (!group) return null;

        group.collapsed = !group.collapsed;
        return group.collapsed;
    }

    // -------------------------------------------------------------
    // 4. PINNING & LOCKING
    // -------------------------------------------------------------

    pinTab(id) {
        const index = this.tabs.findIndex(t => t.id === id);
        if (index === -1) return false;

        const tab = this.tabs[index];
        tab.pinned = true;

        // Move to the pinned section (front of array)
        this.tabs.splice(index, 1);
        const lastPinned = this.tabs.findLastIndex(t => t.pinned);
        if (lastPinned >= 0) {
            this.tabs.splice(lastPinned + 1, 0, tab);
        } else {
            this.tabs.unshift(tab);
        }

        return true;
    }

    unpinTab(id) {
        const index = this.tabs.findIndex(t => t.id === id);
        if (index === -1) return false;

        const tab = this.tabs[index];
        tab.pinned = false;

        // Move to start of unpinned tabs
        this.tabs.splice(index, 1);
        const lastPinned = this.tabs.findLastIndex(t => t.pinned);
        this.tabs.splice(lastPinned + 1, 0, tab);

        return true;
    }

    togglePin(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        return tab.pinned ? this.unpinTab(id) : this.pinTab(id);
    }

    lockTab(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.locked = true;
        return true;
    }

    unlockTab(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.locked = false;
        return true;
    }

    toggleLock(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.locked = !tab.locked;
        return tab.locked;
    }

    // -------------------------------------------------------------
    // 5. AUDIO & MUTING
    // -------------------------------------------------------------

    setTabMuted(id, muted) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.muted = Boolean(muted);
        return true;
    }

    setTabAudible(id, audible) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.audible = Boolean(audible);
        return true;
    }

    // -------------------------------------------------------------
    // 6. DISCARD & MEMORY MANAGEMENT
    // -------------------------------------------------------------

    discardTab(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab || tab.id === this.activeTabId || tab.pinned) {
            return false; // Never discard active or pinned tabs
        }

        tab.discarded = true;
        return true;
    }

    undiscardTab(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.discarded = false;
        tab.lastAccessedAt = Date.now();
        return true;
    }

    // Get auto-discard candidates (inactive > 15 mins, not active, not pinned, not audible)
    getDiscardCandidates(thresholdMs = 15 * 60 * 1000) {
        const now = Date.now();
        return this.tabs.filter(t =>
            !t.discarded &&
            t.id !== this.activeTabId &&
            !t.pinned &&
            !t.audible &&
            (now - (t.lastAccessedAt || t.createdAt)) > thresholdMs
        );
    }

    // -------------------------------------------------------------
    // 7. DUPLICATE & SEARCH TABS
    // -------------------------------------------------------------

    duplicateTab(id) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return null;

        return this.createTab(tab.url, {
            pinned: false,
            groupId: tab.groupId,
            workspaceId: tab.workspaceId
        });
    }

    searchTabs(query = "", workspaceId = null) {
        const q = String(query || "").trim().toLowerCase();
        let targetTabs = workspaceId ? this.getTabsForWorkspace(workspaceId) : this.tabs;

        if (!q) return targetTabs.map(t => this.serializeTab(t));

        return targetTabs
            .filter(t =>
                (t.title && t.title.toLowerCase().includes(q)) ||
                (t.url && t.url.toLowerCase().includes(q))
            )
            .map(t => this.serializeTab(t));
    }

    // -------------------------------------------------------------
    // 8. REORDERING & DRAG-AND-DROP
    // -------------------------------------------------------------

    reorderTabs(orderedIds) {
        if (!Array.isArray(orderedIds)) return false;

        const newTabsList = [];
        const remaining = [...this.tabs];

        // Place ordered IDs
        orderedIds.forEach(id => {
            const idx = remaining.findIndex(t => t.id === id);
            if (idx !== -1) {
                newTabsList.push(remaining.splice(idx, 1)[0]);
            }
        });

        // Append any tabs not mentioned
        newTabsList.push(...remaining);

        // Enforce pinned tabs rule: pinned tabs always appear before unpinned tabs
        const pinned = newTabsList.filter(t => t.pinned);
        const unpinned = newTabsList.filter(t => !t.pinned);

        this.tabs = [...pinned, ...unpinned];
        return true;
    }

    moveTab(tabId, targetIndex) {
        const currentIndex = this.tabs.findIndex(t => t.id === tabId);
        if (currentIndex === -1 || targetIndex < 0 || targetIndex >= this.tabs.length) {
            return false;
        }

        const tab = this.tabs[currentIndex];
        this.tabs.splice(currentIndex, 1);
        this.tabs.splice(targetIndex, 0, tab);

        // Re-enforce pinned rules
        const pinned = this.tabs.filter(t => t.pinned);
        const unpinned = this.tabs.filter(t => !t.pinned);
        this.tabs = [...pinned, ...unpinned];

        return true;
    }

    // -------------------------------------------------------------
    // 9. UPDATES & METADATA
    // -------------------------------------------------------------

    updateTabURL(id, url) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.url = url;
        tab.lastAccessedAt = Date.now();
        return true;
    }

    updateTabTitle(id, title) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.title = title;
        return true;
    }

    setLoading(id, isLoading) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.isLoading = Boolean(isLoading);
        return true;
    }

    setNavigationHistory(id, canGoBack, canGoForward) {
        const tab = this.tabs.find(t => t.id === id);
        if (!tab) return false;
        tab.canGoBack = Boolean(canGoBack);
        tab.canGoForward = Boolean(canGoForward);
        return true;
    }

    serializeTab(tab) {
        return {
            id: tab.id,
            url: tab.url,
            title: tab.title,
            favicon: tab.favicon,
            isLoading: tab.isLoading,
            canGoBack: tab.canGoBack,
            canGoForward: tab.canGoForward,
            pinned: tab.pinned,
            locked: tab.locked,
            muted: tab.muted,
            audible: tab.audible,
            discarded: tab.discarded,
            groupId: tab.groupId,
            workspaceId: tab.workspaceId
        };
    }

    // -------------------------------------------------------------
    // 10. SERIALIZATION FOR SESSION RESTORE
    // -------------------------------------------------------------

    getSerializableState() {
        return {
            activeTabId: this.activeTabId,
            tabs: this.tabs.map(t => this.serializeTab(t)),
            groups: this.getGroups()
        };
    }

    loadFromSerializableState(state) {
        if (!state || !Array.isArray(state.tabs)) return false;

        this.tabs = [];
        this.groups.clear();

        if (Array.isArray(state.groups)) {
            state.groups.forEach(g => {
                this.groups.set(g.id, {
                    id: g.id,
                    name: g.name,
                    color: g.color,
                    collapsed: Boolean(g.collapsed),
                    createdAt: g.createdAt || Date.now()
                });
            });
        }

        state.tabs.forEach(st => {
            const tab = this.createTab(st.url, {
                pinned: st.pinned,
                locked: st.locked,
                muted: st.muted,
                groupId: st.groupId,
                workspaceId: st.workspaceId || "default"
            });
            if (st.title) tab.title = st.title;
            if (st.favicon) tab.favicon = st.favicon;
            if (st.id) tab.id = st.id;
        });

        if (state.activeTabId && this.tabs.some(t => t.id === state.activeTabId)) {
            this.activeTabId = state.activeTabId;
        } else if (this.tabs.length > 0) {
            this.activeTabId = this.tabs[0].id;
        }

        return true;
    }
}

module.exports = TabManager;
