/**
 * NORA Browser - Shortcut Manager
 * Module 6: Keyboard Shortcut Manager
 * Handles conflict detection, duplicate detection, validation, modifier keys, and real action execution.
 */
const { globalShortcut } = require("electron");

class ShortcutManager {
    constructor(actions = {}, settingsManager = null) {
        this.actions = actions;
        this.settingsManager = settingsManager;
        this.registeredShortcuts = [];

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
    }

    getBindings() {
        if (this.settingsManager) {
            const saved = this.settingsManager.get('shortcuts.bindings');
            if (saved && typeof saved === 'object') {
                return { ...this.defaultBindings, ...saved };
            }
        }
        return { ...this.defaultBindings };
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

        const normalized = shortcutStr.trim();
        const parts = normalized.split('+').map(p => p.trim());

        if (parts.length === 0 || parts.some(p => !p)) {
            return { valid: false, error: 'Invalid shortcut format (e.g. Ctrl+T)' };
        }

        const validModifiers = ['Ctrl', 'Alt', 'Shift', 'CommandOrControl', 'Meta'];
        const key = parts[parts.length - 1];

        if (parts.length === 1 && !['F11', 'F12', 'Escape'].includes(key)) {
            return { valid: false, error: 'Single-key shortcuts must be function keys (e.g. F11)' };
        }

        return { valid: true, normalized };
    }

    detectConflict(actionId, shortcutStr) {
        const bindings = this.getBindings();
        const target = shortcutStr.toLowerCase().replace(/\s+/g, '');

        for (const [otherAction, otherShortcut] of Object.entries(bindings)) {
            if (otherAction === actionId) continue;
            if (otherShortcut.toLowerCase().replace(/\s+/g, '') === target) {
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

        return bindings;
    }

    resetDefaults() {
        if (this.settingsManager) {
            this.settingsManager.set('shortcuts.bindings', { ...this.defaultBindings });
        }
        return { ...this.defaultBindings };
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
        const bindings = parsed.bindings || parsed;

        if (!bindings || typeof bindings !== 'object') {
            throw new Error('Invalid shortcuts file format');
        }

        // Validate all incoming bindings
        for (const [actionId, shortcut] of Object.entries(bindings)) {
            if (this.defaultBindings[actionId]) {
                this.validateShortcut(shortcut);
            }
        }

        if (this.settingsManager) {
            this.settingsManager.set('shortcuts.bindings', bindings);
        }

        return this.getBindings();
    }

    register(shortcut, callback) {
        if (typeof callback !== "function") return false;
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
