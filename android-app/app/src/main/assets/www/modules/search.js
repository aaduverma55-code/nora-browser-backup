// =============================================================================
// NORA BROWSER — ADVANCED SEARCH MANAGER
// modules/search.js — Plan C Multi-Engine, Custom Shortcuts & Suggestions
// =============================================================================

const { app } = require("electron");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

class SearchManager {
    constructor(settingsManager = null, customDataDir = null) {
        this.settingsManager = settingsManager;

        const baseDir = customDataDir || ((app && typeof app.getPath === 'function')
            ? app.getPath("userData")
            : path.join(process.cwd(), "data"));

        this.dataDir = baseDir;
        this.historyFilePath = path.join(baseDir, "nora-search-history.json");
        this.customEnginesFilePath = path.join(baseDir, "nora-custom-engines.json");

        // Built-in Default Search Providers
        this.defaultEngines = {
            nora: {
                name: "NORA Search",
                keyword: "@nora",
                searchUrl: "nora://search?q=",
                suggestUrl: "https://suggestqueries.google.com/complete/search?client=chrome&q="
            },
            google: {
                name: "Google",
                keyword: "@g",
                searchUrl: "https://www.google.com/search?q=",
                suggestUrl: "https://suggestqueries.google.com/complete/search?client=chrome&q="
            },
            bing: {
                name: "Bing",
                keyword: "@b",
                searchUrl: "https://www.bing.com/search?q=",
                suggestUrl: "https://api.bing.com/osjson.aspx?query="
            },
            duckduckgo: {
                name: "DuckDuckGo",
                keyword: "@ddg",
                searchUrl: "https://duckduckgo.com/?q=",
                suggestUrl: "https://duckduckgo.com/ac/?q="
            },
            brave: {
                name: "Brave Search",
                keyword: "@br",
                searchUrl: "https://search.brave.com/search?q=",
                suggestUrl: ""
            },
            ecosia: {
                name: "Ecosia",
                keyword: "@eco",
                searchUrl: "https://www.ecosia.org/search?q=",
                suggestUrl: ""
            },
            yahoo: {
                name: "Yahoo",
                keyword: "@y",
                searchUrl: "https://search.yahoo.com/search?p=",
                suggestUrl: ""
            }
        };

        this.customEngines = [];
        this.searchHistory = [];
        this.currentEngine = "nora";

        this.loadCustomEngines();
        this.loadSearchHistory();

        if (this.settingsManager) {
            let saved = null;
            if (typeof this.settingsManager.get === "function") {
                saved = this.settingsManager.get("searchEngine");
            } else if (typeof this.settingsManager === "object") {
                saved = this.settingsManager.searchEngine;
            }
            if (saved && (this.defaultEngines[saved] || this.customEngines.some(e => e.id === saved))) {
                this.currentEngine = saved;
            }
        }
    }

    // -------------------------------------------------------------
    // 1. ENGINE MANAGEMENT
    // -------------------------------------------------------------

    setSearchEngine(engineId) {
        if (!this.defaultEngines[engineId] && !this.customEngines.some(e => e.id === engineId)) {
            throw new Error(`Invalid Search Engine: ${engineId}`);
        }

        this.currentEngine = engineId;
        if (this.settingsManager) {
            if (typeof this.settingsManager.set === "function") {
                this.settingsManager.set("searchEngine", engineId);
            } else if (typeof this.settingsManager === "object") {
                this.settingsManager.searchEngine = engineId;
            }
        }
        return true;
    }

    setActiveEngine(engineId) {
        return this.setSearchEngine(engineId);
    }

    getSearchEngine() {
        return this.currentEngine;
    }

    getActiveEngine() {
        return this.getSearchEngine();
    }

    getAllSearchEngines() {
        const builtIns = Object.entries(this.defaultEngines).map(([id, data]) => ({
            id,
            name: data.name,
            keyword: data.keyword,
            searchUrl: data.searchUrl,
            isCustom: false,
            isCurrent: id === this.currentEngine
        }));

        const customs = this.customEngines.map(e => ({
            ...e,
            isCustom: true,
            isCurrent: e.id === this.currentEngine
        }));

        return [...builtIns, ...customs];
    }

    getEngines() {
        return this.getAllSearchEngines();
    }

    // -------------------------------------------------------------
    // 2. CUSTOM SEARCH ENGINES
    // -------------------------------------------------------------

    loadCustomEngines() {
        try {
            if (fs.existsSync(this.customEnginesFilePath)) {
                const data = JSON.parse(fs.readFileSync(this.customEnginesFilePath, "utf8"));
                if (Array.isArray(data)) {
                    this.customEngines = data;
                }
            }
        } catch (e) {
            this.customEngines = [];
        }
    }

    saveCustomEngines() {
        try {
            fs.mkdirSync(this.dataDir, { recursive: true });
            fs.writeFileSync(this.customEnginesFilePath, JSON.stringify(this.customEngines, null, 2), "utf8");
            return true;
        } catch (e) {
            return false;
        }
    }

    addCustomEngine(name, keyword, searchUrl) {
        if (!name || !searchUrl) {
            throw new Error("Engine name and search URL are required.");
        }

        let cleanKeyword = String(keyword || "").trim();
        if (cleanKeyword && !cleanKeyword.startsWith("@")) {
            cleanKeyword = `@${cleanKeyword}`;
        }

        const id = `custom_${Date.now()}`;
        const engine = {
            id,
            name: String(name).trim(),
            keyword: cleanKeyword || `@${name.toLowerCase().replace(/\\s+/g, '')}`,
            searchUrl: String(searchUrl).trim(),
            createdAt: Date.now()
        };

        this.customEngines.push(engine);
        this.saveCustomEngines();
        return engine;
    }

    deleteCustomEngine(id) {
        const index = this.customEngines.findIndex(e => e.id === id);
        if (index === -1) return false;

        this.customEngines.splice(index, 1);
        this.saveCustomEngines();

        if (this.currentEngine === id) {
            this.setSearchEngine("nora");
        }
        return true;
    }

    // -------------------------------------------------------------
    // 3. QUERY PROCESSING & KEYWORD ROUTING
    // -------------------------------------------------------------

    search(query, engineId = null, saveHistory = true) {
        const text = String(query || "").trim();
        if (!text) return null;

        const activeId = engineId || this.currentEngine;
        let targetEngine = this.defaultEngines[activeId] || this.customEngines.find(e => e.id === activeId);
        if (!targetEngine) targetEngine = this.defaultEngines.nora;

        let finalUrl = "";
        if (targetEngine.searchUrl.includes("%s")) {
            finalUrl = targetEngine.searchUrl.replace("%s", encodeURIComponent(text));
        } else {
            finalUrl = targetEngine.searchUrl + encodeURIComponent(text);
        }

        if (saveHistory) {
            this.addSearchHistory(text, targetEngine.name);
        }

        return finalUrl;
    }

    processInput(input, saveHistory = true) {
        const text = String(input || "").trim();
        if (!text) return null;

        // 1. Direct scheme: http://, https://, nora://, file://
        try {
            const url = new URL(text);
            if (["http:", "https:", "nora:", "file:"].includes(url.protocol)) {
                return url.href;
            }
        } catch (e) {}

        // 2. Keyword prefix search (e.g. "@g query", "@gh electron", "@ddg privacy")
        const allEngines = this.getAllSearchEngines();
        for (const eng of allEngines) {
            if (eng.keyword && text.toLowerCase().startsWith(`${eng.keyword.toLowerCase()} `)) {
                const queryAfterKeyword = text.slice(eng.keyword.length + 1).trim();
                return this.search(queryAfterKeyword, eng.id, saveHistory);
            }
        }

        // 3. Domain detection (e.g. google.com, localhost:3000, wikipedia.org/wiki/Wolf)
        const domainPattern = /^(localhost(?::\d+)?|(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?)(?:[/?#][^\s]*)?$/i;
        if (domainPattern.test(text) && !text.includes(" ")) {
            return `https://${text}`;
        }

        // 4. Default Search
        return this.search(text, this.currentEngine, saveHistory);
    }

    // -------------------------------------------------------------
    // 4. SEARCH SUGGESTIONS PROVIDER
    // -------------------------------------------------------------

    async getSuggestions(query) {
        const text = String(query || "").trim();
        if (!text || text.length < 2) return [];

        const engine = this.defaultEngines[this.currentEngine] || this.defaultEngines.google;
        if (!engine.suggestUrl) {
            // Return local matching search history
            return this.searchHistory
                .filter(h => h.query.toLowerCase().includes(text.toLowerCase()))
                .slice(0, 5)
                .map(h => h.query);
        }

        const suggestUrl = engine.suggestUrl + encodeURIComponent(text);

        return new Promise((resolve) => {
            const timer = setTimeout(() => resolve([]), 1500); // 1.5s timeout

            try {
                https.get(suggestUrl, (res) => {
                    let data = "";
                    res.on("data", chunk => { data += chunk; });
                    res.on("end", () => {
                        clearTimeout(timer);
                        try {
                            const parsed = JSON.parse(data);
                            // OpenSearch JSON standard: [query, [suggestions...]]
                            if (Array.isArray(parsed) && Array.isArray(parsed[1])) {
                                resolve(parsed[1].slice(0, 8));
                            } else {
                                resolve([]);
                            }
                        } catch (e) {
                            resolve([]);
                        }
                    });
                }).on("error", () => {
                    clearTimeout(timer);
                    resolve([]);
                });
            } catch (err) {
                clearTimeout(timer);
                resolve([]);
            }
        });
    }

    // -------------------------------------------------------------
    // 5. SEARCH HISTORY
    // -------------------------------------------------------------

    loadSearchHistory() {
        try {
            if (fs.existsSync(this.historyFilePath)) {
                const data = JSON.parse(fs.readFileSync(this.historyFilePath, "utf8"));
                if (Array.isArray(data)) {
                    this.searchHistory = data;
                }
            }
        } catch (e) {
            this.searchHistory = [];
        }
    }

    saveSearchHistory() {
        try {
            fs.mkdirSync(this.dataDir, { recursive: true });
            fs.writeFileSync(this.historyFilePath, JSON.stringify(this.searchHistory.slice(0, 500), null, 2), "utf8");
            return true;
        } catch (e) {
            return false;
        }
    }

    addSearchHistory(query, engineName = "Google") {
        const clean = String(query || "").trim();
        if (!clean) return;

        // Move duplicate to front
        this.searchHistory = this.searchHistory.filter(h => h.query.toLowerCase() !== clean.toLowerCase());
        this.searchHistory.unshift({
            id: `sh_${Date.now()}`,
            query: clean,
            engine: engineName,
            timestamp: new Date().toISOString()
        });

        this.saveSearchHistory();
    }

    getSearchHistory() {
        return [...this.searchHistory];
    }

    deleteSearchHistoryItem(idOrQuery) {
        this.searchHistory = this.searchHistory.filter(h =>
            h.id !== idOrQuery && h.query.toLowerCase() !== String(idOrQuery).toLowerCase()
        );
        this.saveSearchHistory();
        return true;
    }

    clearSearchHistory() {
        this.searchHistory = [];
        this.saveSearchHistory();
        return true;
    }

    getHomepage() {
        return "https://www.google.com";
    }
}

module.exports = SearchManager;
