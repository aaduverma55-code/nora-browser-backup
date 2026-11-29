// =============================================================================
// NORA BROWSER — WORKSPACE MANAGER
// modules/workspaces.js — Plan C Workspaces Management Engine
// =============================================================================

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class WorkspaceManager {
    constructor(tabManager = null, customDataDir = null) {
        if (typeof tabManager === 'string' && !customDataDir) {
            customDataDir = tabManager;
            tabManager = null;
        }
        this.tabManager = tabManager;

        const baseDir = customDataDir || ((app && typeof app.getPath === 'function')
            ? app.getPath('userData')
            : path.join(process.cwd(), 'data'));

        this.dataDir = baseDir;
        this.filePath = path.join(baseDir, 'nora-workspaces.json');

        this.defaultWorkspace = {
            id: 'default',
            name: 'Main',
            icon: '🐺',
            color: '#38bdf8',
            isDefault: true,
            createdAt: 1700000000000
        };

        this.workspaces = [this.defaultWorkspace];
        this.activeWorkspaceId = 'default';

        this.loadWorkspaces();
    }

    loadWorkspaces() {
        try {
            if (fs.existsSync(this.filePath)) {
                const data = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
                if (Array.isArray(data.workspaces) && data.workspaces.length > 0) {
                    this.workspaces = data.workspaces;
                    this.activeWorkspaceId = data.activeWorkspaceId || 'default';
                }
            } else {
                this.saveWorkspaces();
            }
        } catch (err) {
            console.error('NORA WorkspaceManager load error:', err);
            this.workspaces = [this.defaultWorkspace];
            this.activeWorkspaceId = 'default';
        }
    }

    saveWorkspaces() {
        try {
            fs.mkdirSync(this.dataDir, { recursive: true });
            const payload = {
                version: '1.0.0',
                activeWorkspaceId: this.activeWorkspaceId,
                workspaces: this.workspaces,
                updatedAt: new Date().toISOString()
            };
            const tempFile = `${this.filePath}.tmp`;
            fs.writeFileSync(tempFile, JSON.stringify(payload, null, 2), 'utf8');
            fs.renameSync(tempFile, this.filePath);
            return true;
        } catch (err) {
            console.error('NORA WorkspaceManager save error:', err);
            return false;
        }
    }

    getAllWorkspaces() {
        return this.workspaces.map(w => ({
            ...w,
            tabCount: this.tabManager ? this.tabManager.getTabsForWorkspace(w.id).length : 0
        }));
    }

    getAll() {
        return this.getAllWorkspaces();
    }

    get(id) {
        return this.workspaces.find(w => w.id === id) || null;
    }

    getActiveWorkspace() {
        const found = this.workspaces.find(w => w.id === this.activeWorkspaceId);
        return found || this.workspaces[0] || this.defaultWorkspace;
    }

    createWorkspace(name = 'New Workspace', icon = '💼', color = '#38bdf8') {
        let n = name;
        let ic = icon;
        let col = color;
        if (typeof name === 'object' && name !== null) {
            n = name.name;
            ic = name.icon || '💼';
            col = name.color || '#38bdf8';
        }

        const id = `ws_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
        const ws = {
            id,
            name: String(n || 'New Workspace').trim(),
            icon: String(ic || '💼'),
            color: String(col || '#38bdf8'),
            isDefault: false,
            createdAt: Date.now()
        };

        this.workspaces.push(ws);
        this.saveWorkspaces();
        return ws;
    }

    create(data) {
        return this.createWorkspace(data);
    }

    updateWorkspace(id, updates = {}) {
        const ws = this.workspaces.find(w => w.id === id);
        if (!ws) return null;

        if (updates.name !== undefined) ws.name = String(updates.name).trim();
        if (updates.icon !== undefined) ws.icon = String(updates.icon);
        if (updates.color !== undefined) ws.color = String(updates.color);

        this.saveWorkspaces();
        return ws;
    }

    update(id, updates) {
        return this.updateWorkspace(id, updates);
    }

    delete(id) {
        return this.deleteWorkspace(id);
    }

    deleteWorkspace(id) {
        if (id === 'default') {
            throw new Error('The default workspace cannot be deleted.');
        }

        const index = this.workspaces.findIndex(w => w.id === id);
        if (index === -1) return false;

        // If deleting active workspace, switch to default first
        if (this.activeWorkspaceId === id) {
            this.switchWorkspace('default');
        }

        // Reassign or close tabs belonging to this workspace
        if (this.tabManager) {
            const wsTabs = this.tabManager.getTabsForWorkspace(id);
            wsTabs.forEach(t => {
                t.workspaceId = 'default';
            });
        }

        this.workspaces.splice(index, 1);
        this.saveWorkspaces();
        return true;
    }

    switchWorkspace(id) {
        const target = this.workspaces.find(w => w.id === id);
        if (!target) throw new Error('Target workspace not found');

        this.activeWorkspaceId = id;
        this.saveWorkspaces();

        // Switch active tab in tabManager to first tab of this workspace if available
        if (this.tabManager) {
            const wsTabs = this.tabManager.getTabsForWorkspace(id);
            if (wsTabs.length > 0) {
                this.tabManager.setActiveTab(wsTabs[0].id);
            } else {
                // Create a clean New Tab for this workspace
                const newTab = this.tabManager.createTab('nora://newtab', { workspaceId: id });
                this.tabManager.setActiveTab(newTab.id);
            }
        }

        return target;
    }

    setActiveWorkspace(id) {
        return this.switchWorkspace(id);
    }
}

module.exports = WorkspaceManager;
