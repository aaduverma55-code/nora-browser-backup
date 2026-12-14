/**
 * NORA Browser - Shortcut Manager
 * Module 6: Keyboard Shortcut Manager
 * Handles conflict detection, duplicate detection, validation, modifier keys, and real action execution.
 */
const { globalShortcut } = require('electron');
const fs = require('fs');
const path = require('path');

function normalizeKeyToken(rawKey) {
    if (!rawKey) return '';
    let key = String(rawKey).trim();
    if (!key) return '';
    const lower = key.toLowerCase();
    if (lower === ' ') return 'Space';
    if (lower === 'arrowleft' || lower === 'left') return 'Left';
    if (lower === 'arrowright' || lower === 'right') return 'Right';
    if (lower === 'arrowup' || lower === 'up') return 'Up';
    if (lower === 'arrowdown' || lower === 'down') return 'Down';
    if (lower === 'escape' || lower === 'esc') return 'Escape';
    if (/^f\d{1,2}$/i.test(key)) return key.toUpperCase();
    if (key.length === 1) return key.toUpperCase();
    return key.charAt(0).toUpperCase() + key.slice(1);
}

class ShortcutManager {
    constructor(actions = {}, settingsManager = null, options = {}) {
        this.actions = actions;
        this.settingsManager = settingsManager;
        this.dataDir = options.dataDir
            ? path.resolve(options.dataDir)
            : (process.env.NORA_DATA_DIR
                ? path.resolve(process.env.NORA_DATA_DIR)
                : path.join(__dirname, '..', 'data'));
        this.shortcutsFile = path.join(this.dataDir, 'nora-shortcuts.json');
        this.registeredShortcuts = [];
        this.isRecording = false;

        this.defaultBindings = {
            'new-tab': 'Ctrl+T',
            'close-tab': 'Ctrl+W',
            'reopen-tab': 'Ctrl+Shift+T',
            'history': 'Ctrl+H',
            'downloads': 'Ctrl+J',
            'bookmarks': 'Ctrl+Shift+O',
            'settings': 'Ctrl+,',
            'bookmark-page': 'Ctrl+D',
            'reload': 'Ctrl+R',
            'hard-reload': 'Ctrl+Shift+R',
            'focus-omnibox': 'Ctrl+L',
            'back': 'Alt+Left',
            'forward': 'Alt+Right',
            'home': 'Alt+Home',
            'fullscreen': 'F11'
        };

        this.actionDescriptions = {
            'new-tab': 'Open a new tab',
            'close-tab': 'Close the active tab',
            'reopen-tab': 'Reopen last closed tab',
            'history': 'Open Browsing History',
            'downloads': 'Open Downloads Manager',
            'bookmarks': 'Open Bookmarks Manager',
            'settings': 'Open Browser Settings',
            'bookmark-page': 'Bookmark active tab',
            'reload': 'Reload current page',
            'hard-reload': 'Hard reload bypassing cache',
            'focus-omnibox': 'Focus address bar',
            'back': 'Navigate back',
            'forward': 'Navigate forward',
            'home': 'Go to Homepage',
            'fullscreen': 'Toggle Fullscreen'
        };

        this.loadSavedFromDisk();
    }

    setRecording(flag) {
        this.isRecording = Boolean(flag);
        return this.isRecording;
    }

    loadSavedFromDisk() {
        try {
            if (fs.existsSync(this.shortcutsFile)) {
                const parsed = JSON.parse(fs.readFileSync(this.shortcutsFile, 'utf8'));
                const bindings = parsed && typeof parsed.bindings === 'object' ? parsed.bindings : parsed;
                if (bindings && typeof bindings === 'object' && this.settingsManager) {
                    const merged = { ...this.defaultBindings, ...bindings };
                    this.settingsManager.set('shortcuts.bindings', merged);
                }
            }
        } catch (err) {
            console.warn('[ShortcutManager] Failed to load nora-shortcuts.json:', err.message);
        }
    }

    saveToDisk(bindings) {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmp = `${this.shortcutsFile}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify({
                version: '1.0',
                bindings: { ...this.defaultBindings, ...(bindings || {}) },
                updatedAt: new Date().toISOString()
            }, null, 2) + '\n', 'utf8');
            fs.renameSync(tmp, this.shortcutsFile);
        } catch (err) {
            console.warn('[ShortcutManager] Failed to save nora-shortcuts.json:', err.message);
        }
    }

    normalizeCombo(shortcutStr) {
        if (!shortcutStr || typeof shortcutStr !== 'string') return '';
        const parts = shortcutStr.trim().split('+').map(p => p.trim()).filter(Boolean);
        if (parts.length === 0) return '';
        const mods = [];
        let hasCtrl = false;
        let hasAlt = false;
        let hasShift = false;
        let hasMeta = false;
        let mainKey = '';
        for (const p of parts) {
            const low = p.toLowerCase();
            if (low === 'ctrl' || low === 'control' || low === 'commandorcontrol') hasCtrl = true;
            else if (low === 'alt') hasAlt = true;
            else if (low === 'shift') hasShift = true;
            else if (low === 'meta' || low === 'cmd' || low === 'super') hasMeta = true;
            else mainKey = normalizeKeyToken(p);
        }
        if (hasCtrl) mods.push('Ctrl');
        if (hasAlt) mods.push('Alt');
        if (hasShift) mods.push('Shift');
        if (hasMeta) mods.push('Meta');
        if (!mainKey) return '';
        mods.push(mainKey);
        return mods.join('+');
    }

    inputToCombo(input) {
        if (!input || !input.key) return '';
        const rawKey = String(input.key);
        if (['Control', 'Alt', 'Shift', 'Meta', 'OS', 'Super'].includes(rawKey)) {
            return '';
        }
        const parts = [];
        if (input.control || input.meta) parts.push('Ctrl');
        if (input.alt) parts.push('Alt');
        if (input.shift) parts.push('Shift');
        const normalizedKey = normalizeKeyToken(rawKey);
        if (!normalizedKey) return '';
        parts.push(normalizedKey);
        return parts.join('+');
    }

    getBindings() {
        let base = { ...this.defaultBindings };
        if (fs.existsSync(this.shortcutsFile)) {
            try {
                const parsed = JSON.parse(fs.readFileSync(this.shortcutsFile, 'utf8'));
                const diskBindings = parsed && typeof parsed.bindings === 'object' ? parsed.bindings : null;
                if (diskBindings) base = { ...base, ...diskBindings };
            } catch (_) {}
        }
        if (this.settingsManager) {
            const saved = this.settingsManager.get('shortcuts.bindings');
            if (saved && typeof saved === 'object') {
                base = { ...base, ...saved };
            }
        }
        return base;
    }

    matchInputToAction(input) {
        if (this.isRecording) return null;
        const combo = this.inputToCombo(input);
        if (!combo) return null;
        const targetNorm = combo.toLowerCase();
        const bindings = this.getBindings();

        for (const [actionId, assigned] of Object.entries(bindings)) {
            const normAssigned = this.normalizeCombo(assigned).toLowerCase();
            if (normAssigned && normAssigned === targetNorm) {
                return { actionId, combo };
            }
        }

        const builtinMap = {
            'f1': 'help-feedback',
            'ctrl+f': 'find',
            'ctrl+s': 'save-page',
            'ctrl+p': 'print-page',
            'ctrl+u': 'view-source',
            'alt+shift+r': 'reading-mode',
            'ctrl+shift+n': 'new-nothing-window',
            'ctrl+shift+a': 'search-tabs',
            'ctrl+\\': 'split-screen',
            'ctrl+=': 'zoom-in',
            'ctrl++': 'zoom-in',
            'ctrl+-': 'zoom-out',
            'ctrl+0': 'zoom-reset'
        };
        if (builtinMap[targetNorm]) {
            return { actionId: builtinMap[targetNorm], combo };
        }
        return null;
    }

    getAllShortcutsInfo() {
        const bindings = this.getBindings();
        return Object.keys(this.defaultBindings).map(actionId => ({
            actionId,
            description: this.actionDescriptions[actionId] || actionId,
            shortcut: bindings[actionId] || this.defaultBindings[actionId],
            defaultShortcut: this.defaultBindings[actionId]
        }));
    }

    validateShortcut(shortcutStr) {
        if (!shortcutStr || typeof shortcutStr !== 'string') {
            return { valid: false, error: 'Shortcut must be a non-empty string' };
        }

        const normalized = this.normalizeCombo(shortcutStr);
        if (!normalized) {
            return { valid: false, error: 'Invalid shortcut format (e.g. Ctrl+T)' };
        }

        const parts = normalized.split('+');
        const key = parts[parts.length - 1];

        if (parts.length === 1 && !/^F\d{1,2}$/.test(key) && key !== 'Escape') {
            return { valid: false, error: 'Single-key shortcuts must be function keys (e.g. F11)' };
        }

        return { valid: true, normalized };
    }

    detectConflict(actionId, shortcutStr) {
        const bindings = this.getBindings();
        const target = this.normalizeCombo(shortcutStr).toLowerCase();
        if (!target) return { hasConflict: false };

        for (const [otherAction, otherShortcut] of Object.entries(bindings)) {
            if (otherAction === actionId) continue;
            if (this.normalizeCombo(otherShortcut).toLowerCase() === target) {
                return {
                    hasConflict: true,
                    conflictingAction: otherAction,
                    conflictingDescription: this.actionDescriptions[otherAction] || otherAction
                };
            }
        }

        return { hasConflict: false };
    }

    updateBinding(actionId, shortcutStr) {
        if (!this.defaultBindings[actionId]) {
            throw new Error(`Unknown action: ${actionId}`);
        }

        const validation = this.validateShortcut(shortcutStr);
        if (!validation.valid) {
            throw new Error(validation.error);
        }

        const conflict = this.detectConflict(actionId, validation.normalized);
        if (conflict.hasConflict) {
            throw new Error(`Conflict: "${validation.normalized}" is already assigned to ${conflict.conflictingDescription}`);
        }

        const bindings = this.getBindings();
        bindings[actionId] = validation.normalized;

        if (this.settingsManager) {
            this.settingsManager.set('shortcuts.bindings', bindings);
        }
        this.saveToDisk(bindings);

        return bindings;
    }

    resetDefaults() {
        const defaults = { ...this.defaultBindings };
        if (this.settingsManager) {
            this.settingsManager.set('shortcuts.bindings', defaults);
        }
        this.saveToDisk(defaults);
        return defaults;
    }

    exportShortcuts() {
        return {
            schemaVersion: '1.0',
            app: 'NORA Browser',
            type: 'nora-shortcuts',
            bindings: this.getBindings()
        };
    }

    importShortcuts(data) {
        const parsed = typeof data === 'string' ? JSON.parse(data) : data;
        const rawBindings = parsed.bindings || parsed;

        if (!rawBindings || typeof rawBindings !== 'object') {
            throw new Error('Invalid shortcuts file format');
        }

        const merged = { ...this.defaultBindings };
        for (const [actionId, shortcut] of Object.entries(rawBindings)) {
            if (this.defaultBindings[actionId]) {
                const v = this.validateShortcut(shortcut);
                if (!v.valid) throw new Error(v.error);
                merged[actionId] = v.normalized;
            }
        }

        if (this.settingsManager) {
            this.settingsManager.set('shortcuts.bindings', merged);
        }
        this.saveToDisk(merged);

        return this.getBindings();
    }

    register(shortcut, callback) {
        if (typeof callback !== 'function') return false;
        try {
            const success = globalShortcut.register(shortcut, callback);
            if (success) this.registeredShortcuts.push(shortcut);
            return success;
        } catch (e) {
            return false;
        }
    }

    registerDefaults() {
        const bindings = this.getBindings();

        const map = {
            [bindings['new-tab'] || 'CommandOrControl+T']: () => this.actions.newTab?.(),
            [bindings['close-tab'] || 'CommandOrControl+W']: () => this.actions.closeTab?.(),
            [bindings['reopen-tab'] || 'CommandOrControl+Shift+T']: () => this.actions.reopenTab?.(),
            [bindings['focus-omnibox'] || 'CommandOrControl+L']: () => this.actions.focusAddressBar?.(),
            [bindings['reload'] || 'CommandOrControl+R']: () => this.actions.reload?.(),
            [bindings['hard-reload'] || 'CommandOrControl+Shift+R']: () => this.actions.hardReload?.(),
            [bindings['back'] || 'Alt+Left']: () => this.actions.goBack?.(),
            [bindings['forward'] || 'Alt+Right']: () => this.actions.goForward?.(),
            [bindings['bookmark-page'] || 'CommandOrControl+D']: () => this.actions.bookmark?.(),
            [bindings['history'] || 'CommandOrControl+H']: () => this.actions.history?.(),
            [bindings['downloads'] || 'CommandOrControl+J']: () => this.actions.downloads?.(),
            [bindings['fullscreen'] || 'F11']: () => this.actions.toggleFullscreen?.()
        };

        for (const [shortcut, callback] of Object.entries(map)) {
            this.register(shortcut, callback);
        }
    }

    unregisterAll() {
        for (const shortcut of this.registeredShortcuts) {
            globalShortcut.unregister(shortcut);
        }
        this.registeredShortcuts = [];
    }
}

module.exports = ShortcutManager;
