/**
 * NORA Browser - Theme Manager
 * Module 1: Appearance Studio Backend
 * Handles built-in theme presets, custom themes, color palettes, and CSS variable generation.
 */
const fs = require('fs');
const path = require('path');

class ThemeManager {
    constructor(settingsManager) {
        this.settingsManager = settingsManager;

        // Built-in Curated Theme Presets
        this.presets = [
            {
                id: 'obsidian-ice',
                name: 'Obsidian & Ice Blue (Default)',
                type: 'dark',
                accentColor: '#38bdf8',
                backgroundColor: '#0a0f1d',
                surfaceColor: '#111827',
                textColor: '#ffffff',
                textSecondary: '#94a3b8',
                borderColor: 'rgba(255, 255, 255, 0.08)'
            },
            {
                id: 'midnight-neon',
                name: 'Midnight Neon',
                type: 'dark',
                accentColor: '#00f0ff',
                backgroundColor: '#030712',
                surfaceColor: '#0a0f1d',
                textColor: '#f8fafc',
                textSecondary: '#64748b',
                borderColor: 'rgba(0, 240, 255, 0.15)'
            },
            {
                id: 'cyber-purple',
                name: 'Cyber Violet',
                type: 'dark',
                accentColor: '#a855f7',
                backgroundColor: '#0b0914',
                surfaceColor: '#151124',
                textColor: '#ffffff',
                textSecondary: '#a1a1aa',
                borderColor: 'rgba(168, 85, 247, 0.15)'
            },
            {
                id: 'emerald-matrix',
                name: 'Emerald Matrix',
                type: 'dark',
                accentColor: '#10b981',
                backgroundColor: '#040d0a',
                surfaceColor: '#091a14',
                textColor: '#ffffff',
                textSecondary: '#6ee7b7',
                borderColor: 'rgba(16, 185, 129, 0.15)'
            },
            {
                id: 'solar-light',
                name: 'Solar Pure Light',
                type: 'light',
                accentColor: '#2563eb',
                backgroundColor: '#f8fafc',
                surfaceColor: '#ffffff',
                textColor: '#0f172a',
                textSecondary: '#475569',
                borderColor: 'rgba(0, 0, 0, 0.08)'
            },
            {
                id: 'nordic-frost',
                name: 'Nordic Frost',
                type: 'dark',
                accentColor: '#67e8f9',
                backgroundColor: '#0f172a',
                surfaceColor: '#1e293b',
                textColor: '#f1f5f9',
                textSecondary: '#94a3b8',
                borderColor: 'rgba(255, 255, 255, 0.1)'
            }
        ];
    }

    getAllPresets() {
        return structuredClone(this.presets);
    }

    getCustomThemes() {
        return this.settingsManager.get('appearance.customThemes') || [];
    }

    getAllThemes() {
        return [
            ...this.getAllPresets(),
            ...this.getCustomThemes()
        ];
    }

    getThemeById(id) {
        return this.getAllThemes().find(t => t.id === id) || this.presets[0];
    }

    applyTheme(themeId) {
        const theme = this.getThemeById(themeId);
        if (!theme) return false;

        this.settingsManager.set('appearance.theme', theme.type);
        this.settingsManager.set('appearance.accentColor', theme.accentColor);
        this.settingsManager.set('appearance.backgroundColor', theme.backgroundColor);
        this.settingsManager.set('appearance.activeThemeId', theme.id);

        return theme;
    }

    saveCustomTheme(themeData) {
        if (!themeData || !themeData.name) {
            throw new Error('Theme name is required');
        }

        const customThemes = this.getCustomThemes();
        const id = themeData.id || `custom-${Date.now()}`;

        const newTheme = {
            id,
            name: String(themeData.name).trim(),
            type: themeData.type === 'light' ? 'light' : 'dark',
            accentColor: themeData.accentColor || '#38bdf8',
            backgroundColor: themeData.backgroundColor || '#0a0f1d',
            surfaceColor: themeData.surfaceColor || (themeData.type === 'light' ? '#ffffff' : '#111827'),
            textColor: themeData.textColor || (themeData.type === 'light' ? '#0f172a' : '#ffffff'),
            textSecondary: themeData.textSecondary || (themeData.type === 'light' ? '#475569' : '#94a3b8'),
            borderColor: themeData.borderColor || 'rgba(255, 255, 255, 0.08)',
            createdAt: themeData.createdAt || Date.now(),
            isCustom: true
        };

        const existingIdx = customThemes.findIndex(t => t.id === id);
        if (existingIdx >= 0) {
            customThemes[existingIdx] = newTheme;
        } else {
            customThemes.push(newTheme);
        }

        this.settingsManager.set('appearance.customThemes', customThemes);
        return newTheme;
    }

    renameCustomTheme(id, newName) {
        if (!newName || !String(newName).trim()) {
            throw new Error('Valid theme name required');
        }

        const customThemes = this.getCustomThemes();
        const theme = customThemes.find(t => t.id === id);
        if (!theme) throw new Error('Custom theme not found');

        theme.name = String(newName).trim();
        this.settingsManager.set('appearance.customThemes', customThemes);
        return theme;
    }

    deleteCustomTheme(id) {
        const customThemes = this.getCustomThemes();
        const filtered = customThemes.filter(t => t.id !== id);

        if (filtered.length === customThemes.length) {
            return false;
        }

        this.settingsManager.set('appearance.customThemes', filtered);

        // If active theme was deleted, reset to default
        if (this.settingsManager.get('appearance.activeThemeId') === id) {
            this.applyTheme('obsidian-ice');
        }

        return true;
    }

    exportTheme(id) {
        const theme = this.getThemeById(id);
        if (!theme) throw new Error('Theme not found');

        return {
            schemaVersion: '1.0',
            type: 'nora-theme',
            exportedAt: new Date().toISOString(),
            theme
        };
    }

    importTheme(themeJson) {
        let parsed = typeof themeJson === 'string' ? JSON.parse(themeJson) : themeJson;
        if (parsed.type === 'nora-theme' && parsed.theme) {
            parsed = parsed.theme;
        }

        if (!parsed.name || !parsed.accentColor) {
            throw new Error('Invalid theme file format');
        }

        parsed.id = `imported-${Date.now()}`;
        return this.saveCustomTheme(parsed);
    }

    restoreDefaultTheme() {
        return this.applyTheme('obsidian-ice');
    }
}

module.exports = ThemeManager;
