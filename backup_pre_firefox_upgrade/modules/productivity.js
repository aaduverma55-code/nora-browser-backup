/**
 * NORA Browser - Productivity Workspace (Plan D)
 * Comprehensive Productivity Suite:
 * - Website Collections: Group URLs into named sets with one-click batch launching
 * - Screenshot Capture: Viewport & Full-page capture to disk or clipboard
 * - Web Page Save: Complete HTML & MHTML archiving with offline limit advisory
 * - Focus Mode: Distraction-free browsing coordinator
 * - Clipboard Formatting Tools: Explicit user-controlled formatted copying
 * - Productivity Dashboard: Unified productivity overview
 */

const { clipboard, nativeImage, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

class ProductivityManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.collectionsFile = path.join(this.dataDir, 'nora-collections.json');
        this.shortcutsFile = path.join(this.dataDir, 'nora-task-shortcuts.json');

        this.collections = [];
        this.taskShortcuts = [];
        this.focusModeActive = false;

        this.notesManager = options.notesManager || null;
        this.readingListManager = options.readingListManager || null;

        this.loadCollections();
        this.loadTaskShortcuts();
    }

    loadCollections() {
        try {
            if (fs.existsSync(this.collectionsFile)) {
                const data = JSON.parse(fs.readFileSync(this.collectionsFile, 'utf8'));
                if (Array.isArray(data)) this.collections = data;
            }
        } catch (e) {
            this.collections = [];
        }
    }

    saveCollections() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmpFile = `${this.collectionsFile}.tmp`;
            fs.writeFileSync(tmpFile, JSON.stringify(this.collections, null, 2), 'utf8');
            fs.renameSync(tmpFile, this.collectionsFile);
        } catch (e) {}
    }

    loadTaskShortcuts() {
        try {
            if (fs.existsSync(this.shortcutsFile)) {
                const data = JSON.parse(fs.readFileSync(this.shortcutsFile, 'utf8'));
                if (Array.isArray(data)) this.taskShortcuts = data;
            }
        } catch (e) {
            this.taskShortcuts = [
                { id: 'sc_1', title: 'Open GitHub', url: 'https://github.com', icon: '💻' },
                { id: 'sc_2', title: 'MDN Web Docs', url: 'https://developer.mozilla.org', icon: '📚' },
                { id: 'sc_3', title: 'NORA Settings', url: 'nora://settings', icon: '⚙️' }
            ];
        }
    }

    saveTaskShortcuts() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            fs.writeFileSync(this.shortcutsFile, JSON.stringify(this.taskShortcuts, null, 2), 'utf8');
        } catch (e) {}
    }

    // -------------------------------------------------------------------------
    // 1. WEBSITE COLLECTIONS
    // -------------------------------------------------------------------------

    getCollections() {
        return this.collections;
    }

    getCollection(id) {
        return this.collections.find(c => c.id === id) || null;
    }

    createCollection({ name, description = '', color = '#38bdf8', icon = '📁', urls = [] }) {
        if (!name || !name.trim()) throw new Error('Collection name is required');
        const col = {
            id: 'col_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            name: name.trim(),
            description: description.trim(),
            color: color || '#38bdf8',
            icon: icon || '📁',
            items: Array.isArray(urls) ? urls.map(u => typeof u === 'string' ? { url: u, title: u } : u) : [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        this.collections.push(col);
        this.saveCollections();
        return col;
    }

    updateCollection(id, updates = {}) {
        const idx = this.collections.findIndex(c => c.id === id);
        if (idx === -1) throw new Error('Collection not found');

        const current = this.collections[idx];
        const updated = {
            ...current,
            ...updates,
            id: current.id,
            updatedAt: new Date().toISOString()
        };
        this.collections[idx] = updated;
        this.saveCollections();
        return updated;
    }

    deleteCollection(id) {
        const initLen = this.collections.length;
        this.collections = this.collections.filter(c => c.id !== id);
        if (this.collections.length === initLen) throw new Error('Collection not found');
        this.saveCollections();
        return { success: true };
    }

    addItemToCollection(collectionId, item) {
        const col = this.getCollection(collectionId);
        if (!col) throw new Error('Collection not found');
        if (!item || !item.url) throw new Error('URL is required');

        const newItem = {
            id: 'item_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            url: item.url,
            title: item.title || item.url,
            addedAt: new Date().toISOString()
        };

        col.items.push(newItem);
        col.updatedAt = new Date().toISOString();
        this.saveCollections();
        return col;
    }

    removeItemFromCollection(collectionId, itemId) {
        const col = this.getCollection(collectionId);
        if (!col) throw new Error('Collection not found');
        col.items = col.items.filter(i => i.id !== itemId);
        col.updatedAt = new Date().toISOString();
        this.saveCollections();
        return col;
    }

    // -------------------------------------------------------------------------
    // 2. FOCUS MODE
    // -------------------------------------------------------------------------

    toggleFocusMode() {
        this.focusModeActive = !this.focusModeActive;
        return {
            focusModeActive: this.focusModeActive,
            distractionFree: this.focusModeActive,
            message: this.focusModeActive ? 'Focus Mode Enabled: Clutter Hidden' : 'Focus Mode Disabled'
        };
    }

    getFocusModeStatus() {
        return { focusModeActive: this.focusModeActive };
    }

    // -------------------------------------------------------------------------
    // 3. SCREENSHOT CAPTURE
    // -------------------------------------------------------------------------

    async captureScreenshot(webContents, options = {}) {
        if (!webContents || typeof webContents.capturePage !== 'function') {
            throw new Error('Active view WebContents unavailable for screenshot');
        }

        const {
            type = 'viewport', // 'viewport' or 'full'
            destination = 'file', // 'file' or 'clipboard'
            format = 'png'
        } = options;

        let image = null;
        if (type === 'full') {
            // For full page capture, attempt layout metrics or capture entire bounds
            const size = await webContents.executeJavaScript(`
                ({ width: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth, 1280),
                   height: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, 800) })
            `).catch(() => ({ width: 1280, height: 800 }));

            image = await webContents.capturePage({ x: 0, y: 0, width: size.width, height: size.height });
        } else {
            image = await webContents.capturePage();
        }

        if (destination === 'clipboard') {
            if (clipboard && typeof clipboard.writeImage === 'function') {
                clipboard.writeImage(image);
            }
            return {
                success: true,
                destination: 'clipboard',
                width: image ? image.getSize().width : 1280,
                height: image ? image.getSize().height : 800
            };
        }

        // Save to file
        const buffer = format === 'jpeg' ? image.toJPEG(90) : image.toPNG();
        const defaultFilename = `nora-screenshot-${Date.now()}.${format}`;
        const downloadsDir = (dialog && typeof dialog.showSaveDialogSync === 'function')
            ? path.join(process.cwd(), 'screenshots')
            : path.join(this.dataDir, 'screenshots');

        if (!fs.existsSync(downloadsDir)) fs.mkdirSync(downloadsDir, { recursive: true });
        const filePath = path.join(downloadsDir, defaultFilename);
        fs.writeFileSync(filePath, buffer);

        return {
            success: true,
            destination: 'file',
            filePath,
            filename: defaultFilename,
            width: image.getSize().width,
            height: image.getSize().height
        };
    }

    // -------------------------------------------------------------------------
    // 4. WEB PAGE SAVE
    // -------------------------------------------------------------------------

    async saveWebPage(webContents, saveDirectory = null, format = 'HTMLComplete') {
        if (!webContents || typeof webContents.savePage !== 'function') {
            throw new Error('Active view WebContents unavailable for saving');
        }

        const pageTitle = (await webContents.getTitle()) || 'saved-page';
        const cleanTitle = pageTitle.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50);
        const targetDir = saveDirectory || path.join(process.cwd(), 'saved_pages');
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

        const ext = format === 'MHTML' ? '.mhtml' : '.html';
        const targetFile = path.join(targetDir, `${cleanTitle}-${Date.now()}${ext}`);

        await webContents.savePage(targetFile, format);

        return {
            success: true,
            filePath: targetFile,
            format,
            notice: 'Webpage content and resources saved locally. Some external dynamic scripts and authentication tokens may not function offline.'
        };
    }

    // -------------------------------------------------------------------------
    // 5. CLIPBOARD FORMATTING TOOLS
    // -------------------------------------------------------------------------

    formatClipboard(format, { title, url, selectedText = '' }) {
        let textToCopy = '';
        if (format === 'url') {
            textToCopy = url || '';
        } else if (format === 'markdown') {
            textToCopy = `[${title || url}](${url})`;
        } else if (format === 'clean-text') {
            textToCopy = (selectedText || '').replace(/\r?\n\s*\r?\n/g, '\n').trim();
        } else {
            textToCopy = `${title}\n${url}`;
        }

        if (clipboard && typeof clipboard.writeText === 'function') {
            clipboard.writeText(textToCopy);
        }
        return { success: true, format, copiedText: textToCopy };
    }

    // -------------------------------------------------------------------------
    // 6. PRODUCTIVITY DASHBOARD OVERVIEW
    // -------------------------------------------------------------------------

    getDashboardData() {
        const notes = this.notesManager ? this.notesManager.getAll() : [];
        const quickNote = this.notesManager ? this.notesManager.getQuickNote() : { content: '' };
        const readingList = this.readingListManager ? this.readingListManager.getAll() : [];

        return {
            notesCount: notes.length,
            recentNotes: notes.slice(0, 5),
            quickNote: quickNote.content,
            collectionsCount: this.collections.length,
            collections: this.collections,
            taskShortcuts: this.taskShortcuts,
            readingListCount: readingList.length,
            unreadReadingCount: readingList.filter(r => !r.isRead && !r.read).length,
            recentReadingItems: readingList.slice(0, 5),
            focusModeActive: this.focusModeActive
        };
    }
}

module.exports = ProductivityManager;
