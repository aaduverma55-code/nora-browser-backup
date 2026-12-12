// =============================================================================
// NORA BROWSER — READING LIST MANAGER
// modules/reading-list.js — Plan C Reading List & Offline Reading Queue
// =============================================================================

const { app } = require('electron');
const fs = require('fs');
const path = require('path');

class ReadingListManager {
    constructor(customDataDir = null) {
        const baseDir = customDataDir || ((app && typeof app.getPath === 'function')
            ? app.getPath('userData')
            : path.join(process.cwd(), 'data'));

        this.dataDir = baseDir;
        this.filePath = path.join(baseDir, 'nora-reading-list.json');
        this.items = [];

        this.loadItems();
    }

    loadItems() {
        try {
            if (fs.existsSync(this.filePath)) {
                const data = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
                if (Array.isArray(data)) {
                    this.items = data;
                }
            }
        } catch (e) {
            this.items = [];
        }
    }

    saveItems() {
        try {
            fs.mkdirSync(this.dataDir, { recursive: true });
            const tempFile = `${this.filePath}.tmp_${Date.now()}`;
            fs.writeFileSync(tempFile, JSON.stringify(this.items, null, 2), 'utf8');
            fs.renameSync(tempFile, this.filePath);
            return true;
        } catch (e) {
            console.error('NORA ReadingListManager save error:', e);
            return false;
        }
    }

    addItem(url, title = 'Untitled Article', excerpt = '') {
        let u = url;
        let t = title;
        let e = excerpt;

        if (typeof url === 'object' && url !== null) {
            u = url.url;
            t = url.title || 'Untitled Article';
            e = url.excerpt || url.notes || '';
        }

        if (!u || typeof u !== 'string') {
            throw new Error('Valid URL is required.');
        }

        const cleanUrl = u.trim();
        // Prevent duplicate - if already exists, move to top
        this.items = this.items.filter(i => i.url !== cleanUrl);

        const item = {
            id: `rl_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            url: cleanUrl,
            title: String(t || cleanUrl).trim(),
            excerpt: String(e || '').slice(0, 200).trim(),
            isRead: false,
            read: false,
            addedAt: new Date().toISOString()
        };

        this.items.unshift(item);
        this.saveItems();
        return item;
    }

    add(itemOrUrl, title, excerpt) {
        return this.addItem(itemOrUrl, title, excerpt);
    }

    removeItem(id) {
        const initial = this.items.length;
        this.items = this.items.filter(i => i.id !== id);
        if (this.items.length < initial) {
            this.saveItems();
            return true;
        }
        return false;
    }

    remove(id) {
        return this.removeItem(id);
    }

    toggleReadStatus(id) {
        const item = this.items.find(i => i.id === id);
        if (!item) return null;
        item.isRead = !item.isRead;
        item.read = item.isRead;
        this.saveItems();
        return item;
    }

    toggleStatus(id) {
        return this.toggleReadStatus(id);
    }

    markRead(id) {
        const item = this.items.find(i => i.id === id);
        if (!item) return false;
        item.isRead = true;
        item.read = true;
        this.saveItems();
        return true;
    }

    markUnread(id) {
        const item = this.items.find(i => i.id === id);
        if (!item) return false;
        item.isRead = false;
        item.read = false;
        this.saveItems();
        return true;
    }

    getAllItems(filter = null) {
        if (filter === 'read') {
            return this.items.filter(i => i.isRead || i.read);
        } else if (filter === 'unread') {
            return this.items.filter(i => !i.isRead && !i.read);
        }
        return [...this.items];
    }

    getAll(filter = null) {
        return this.getAllItems(filter);
    }

    searchItems(query = '') {
        const q = String(query || '').trim().toLowerCase();
        if (!q) return this.getAllItems();

        return this.items.filter(i =>
            i.title.toLowerCase().includes(q) ||
            i.url.toLowerCase().includes(q) ||
            (i.excerpt && i.excerpt.toLowerCase().includes(q))
        );
    }

    search(query = '') {
        return this.searchItems(query);
    }

    clear() {
        this.items = [];
        this.saveItems();
        return true;
    }
}

module.exports = ReadingListManager;
