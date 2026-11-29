const { app } = require("electron");
const fs = require("fs");
const path = require("path");

class SettingsManager {
    constructor(customSettingsPath = null) {
        if (customSettingsPath) {
            this.settingsPath = customSettingsPath;
        } else {
            const userData = (app && typeof app.getPath === 'function')
                ? app.getPath("userData")
                : path.join(process.cwd(), "data");

            this.settingsPath = path.join(
                userData,
                "nora-settings.json"
            );
        }

        this.defaults = {
            theme: "dark",
            language: "en",
            searchEngine: "google",
            homepage: "nora://newtab",
            startupPage: "newtab",
            restoreSession: true,
            newTabBackground: "navy",
            newTabShortcuts: [
                { id: "1", title: "Google", url: "https://www.google.com" },
                { id: "2", title: "YouTube", url: "https://www.youtube.com" },
                { id: "3", title: "GitHub", url: "https://github.com" },
                { id: "4", title: "Wikipedia", url: "https://www.wikipedia.org" },
                { id: "5", title: "Reddit", url: "https://www.reddit.com" },
                { id: "6", title: "X", url: "https://x.com" }
            ],

            downloads: {
                askLocation: true,
                defaultPath: (app && typeof app.getPath === 'function')
                    ? app.getPath("downloads")
                    : path.join(process.cwd(), "downloads")
            },

            privacy: {
                doNotTrack: true,
                blockPopups: true,
                clearHistoryOnExit: false
            },

            // Module 1: Appearance Studio
            appearance: {
                theme: "dark",
                accentColor: "#38bdf8",
                backgroundColor: "#0a0f1d",
                backgroundImage: "",
                fontFamily: "Segoe UI",
                fontSize: "medium",
                uiDensity: "comfortable",
                cornerRadius: "rounded",
                animationsEnabled: true,
                customThemes: [],
                showBookmarksBar: true,
                showStatusBar: false,
                compactMode: false,
                activeThemeId: "obsidian-ice"
            },

            // Module 2: Custom Toolbar Designer
            toolbar: {
                items: ['back', 'forward', 'reload', 'home', 'omnibox', 'bookmark-star', 'downloads', 'profile', 'menu'],
                size: 'normal',
                omniboxPosition: 'center',
                showBookmarksBar: true
            },

            // Module 3: Sidebar Designer
            sidebar: {
                position: 'left',
                width: 48,
                expandedWidth: 200,
                visible: true,
                pinned: true,
                shortcuts: ['bookmarks', 'history', 'downloads', 'notes', 'reading-list', 'workspaces']
            },

            // Module 4: Tab Customizer
            tabs: {
                layout: 'horizontal',
                shape: 'rounded',
                size: 'medium',
                spacing: 'normal',
                activeIndicator: 'glow',
                showCloseButton: 'always',
                animations: true
            },

            // Module 5: New Tab Customizer
            newtab: {
                backgroundType: 'navy',
                customBgValue: '',
                searchEngine: 'google',
                shortcuts: [
                    { id: "1", title: "Google", url: "https://www.google.com" },
                    { id: "2", title: "YouTube", url: "https://www.youtube.com" },
                    { id: "3", title: "GitHub", url: "https://github.com" },
                    { id: "4", title: "Wikipedia", url: "https://www.wikipedia.org" },
                    { id: "5", title: "Reddit", url: "https://www.reddit.com" },
                    { id: "6", title: "X", url: "https://x.com" }
                ],
                widgets: {
                    clock: true,
                    date: true,
                    weather: false,
                    recentSites: true,
                    shortcuts: true
                },
                weatherLocation: '',
                layout: 'centered'
            },

            // Module 6: Keyboard Shortcut Manager
            shortcuts: {
                bindings: {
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
                }
            },

            // Module 7: Personal Profiles
            activeProfileId: 'default',

            // Module 8: Backup & Restore
            backups: {
                autoBackup: true,
                history: []
            }
        };

        this.settings = { ...this.defaults };
        this.load();
    }

    deepMerge(target, source) {
        if (!source || typeof source !== 'object') return target;
        const result = { ...target };
        for (const key of Object.keys(source)) {
            if (
                source[key] &&
                typeof source[key] === 'object' &&
                !Array.isArray(source[key]) &&
                key in target &&
                typeof target[key] === 'object' &&
                !Array.isArray(target[key])
            ) {
                result[key] = this.deepMerge(target[key], source[key]);
            } else {
                result[key] = source[key];
            }
        }
        return result;
    }

    // Settings Load करना
    load() {
        try {
            if (fs.existsSync(this.settingsPath)) {
                const saved = JSON.parse(
                    fs.readFileSync(this.settingsPath, "utf8")
                );

                this.settings = this.deepMerge(this.defaults, saved);

                // Keep legacy appearance.theme in sync with top-level theme
                if (this.settings.appearance && this.settings.appearance.theme) {
                    this.settings.theme = this.settings.appearance.theme;
                }
            } else {
                this.save();
            }
        } catch (error) {
            console.error("NORA Settings Load Error:", error);
            this.settings = { ...this.defaults };
        }

        return this.settings;
    }

    // सभी Settings प्राप्त करना
    getAll() {
        return structuredClone(this.settings);
    }

    // एक Setting प्राप्त करना
    get(key) {
        if (typeof key === "string" && key.includes(".")) {
            const parts = key.split(".");
            let curr = this.settings;
            for (const p of parts) {
                if (curr && typeof curr === "object" && p in curr) {
                    curr = curr[p];
                } else {
                    return undefined;
                }
            }
            return curr;
        }
        return this.settings[key];
    }

    // Setting Update करना
    set(key, value) {
        if (typeof key === "string" && key.includes(".")) {
            const parts = key.split(".");
            let curr = this.settings;
            for (let i = 0; i < parts.length - 1; i++) {
                const p = parts[i];
                if (!curr[p] || typeof curr[p] !== "object") {
                    curr[p] = {};
                }
                curr = curr[p];
            }
            curr[parts[parts.length - 1]] = value;

            // Keep top-level theme in sync
            if (key === 'appearance.theme') {
                this.settings.theme = value;
            }

            this.save();
            return true;
        }

        this.settings[key] = value;
        if (key === 'theme' && this.settings.appearance) {
            this.settings.appearance.theme = value;
        }
        this.save();

        return true;
    }

    // Settings Save करना
    save() {
        try {
            fs.mkdirSync(
                path.dirname(this.settingsPath),
                { recursive: true }
            );

            fs.writeFileSync(
                this.settingsPath,
                JSON.stringify(this.settings, null, 4),
                "utf8"
            );

            return true;
        } catch (error) {
            console.error("NORA Settings Save Error:", error);
            return false;
        }
    }

    // सभी Settings Reset करना
    reset() {
        this.settings = structuredClone(this.defaults);
        return this.save();
    }
}

module.exports = SettingsManager;
