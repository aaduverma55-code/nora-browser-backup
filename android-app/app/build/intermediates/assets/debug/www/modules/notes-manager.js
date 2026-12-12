/**
 * NORA Browser - Notes Manager (Plan D)
 * Comprehensive Browser-Integrated Notes Engine:
 * - Full notes CRUD with titles, markdown content, tags, pinned status, and colors
 * - Dedicated Quick Notes scratchpad for fast capture
 * - Full-text search across titles and note bodies
 * - Automatic atomic persistence to `data/nora-notes.json`
 */

const path = require('path');
const fs = require('fs');

class NotesManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.notesFile = path.join(this.dataDir, 'nora-notes.json');
        this.quickNoteFile = path.join(this.dataDir, 'nora-quicknote.txt');

        this.notes = [];
        this.quickNote = '';
        this.loadNotes();
    }

    loadNotes() {
        try {
            if (fs.existsSync(this.notesFile)) {
                const data = JSON.parse(fs.readFileSync(this.notesFile, 'utf8'));
                if (Array.isArray(data)) this.notes = data;
            }
        } catch (e) {
            this.notes = [];
        }

        try {
            if (fs.existsSync(this.quickNoteFile)) {
                this.quickNote = fs.readFileSync(this.quickNoteFile, 'utf8');
            }
        } catch (e) {
            this.quickNote = '';
        }
    }

    saveNotes() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmpFile = `${this.notesFile}.tmp`;
            fs.writeFileSync(tmpFile, JSON.stringify(this.notes, null, 2), 'utf8');
            fs.renameSync(tmpFile, this.notesFile);
        } catch (e) {
            console.error('[NotesManager] Save error:', e.message);
        }
    }

    saveQuickNote() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            fs.writeFileSync(this.quickNoteFile, this.quickNote || '', 'utf8');
        } catch (e) {}
    }

    getAll(searchQuery = '', tagFilter = '') {
        let list = [...this.notes];
        const q = (searchQuery || '').toLowerCase().trim();
        const tag = (tagFilter || '').toLowerCase().trim();

        if (tag) {
            list = list.filter(n => n.tags && n.tags.some(t => t.toLowerCase() === tag));
        }

        if (q) {
            list = list.filter(n =>
                (n.title && n.title.toLowerCase().includes(q)) ||
                (n.content && n.content.toLowerCase().includes(q))
            );
        }

        // Pinned notes first, then updated recently
        return list.sort((a, b) => {
            if (a.pinned && !b.pinned) return -1;
            if (!a.pinned && b.pinned) return 1;
            return new Date(b.updatedAt) - new Date(a.updatedAt);
        });
    }

    get(id) {
        return this.notes.find(n => n.id === id) || null;
    }

    create({ title = '', content = '', tags = [], color = '#38bdf8', pinned = false }) {
        const note = {
            id: 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            title: title.trim() || 'Untitled Note',
            content: content || '',
            tags: Array.isArray(tags) ? tags : [],
            color: color || '#38bdf8',
            pinned: Boolean(pinned),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        this.notes.push(note);
        this.saveNotes();
        return note;
    }

    update(id, updates = {}) {
        const idx = this.notes.findIndex(n => n.id === id);
        if (idx === -1) throw new Error('Note not found');

        const current = this.notes[idx];
        const updated = {
            ...current,
            ...updates,
            id: current.id,
            updatedAt: new Date().toISOString()
        };

        this.notes[idx] = updated;
        this.saveNotes();
        return updated;
    }

    delete(id) {
        const initialLen = this.notes.length;
        this.notes = this.notes.filter(n => n.id !== id);
        if (this.notes.length === initialLen) throw new Error('Note not found');
        this.saveNotes();
        return { success: true };
    }

    togglePin(id) {
        const note = this.get(id);
        if (!note) throw new Error('Note not found');
        return this.update(id, { pinned: !note.pinned });
    }

    // Quick Note Scratchpad
    getQuickNote() {
        return { content: this.quickNote };
    }

    setQuickNote(content) {
        this.quickNote = typeof content === 'string' ? content : '';
        this.saveQuickNote();
        return { content: this.quickNote };
    }
}

module.exports = NotesManager;
