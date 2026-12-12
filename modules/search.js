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

    static unwrapSearchUrl(rawHref) {
        let href = String(rawHref || '').trim().replace(/&amp;/g, '&');
        if (!href) return '';
        if (href.startsWith('//')) href = `https:${href}`;
        if (/^\/?l\/\?/i.test(href)) {
            href = `https://duckduckgo.com/${href.replace(/^\//, '')}`;
        }
        for (let hop = 0; hop < 3; hop++) {
            let nextHref = '';
            try {
                if (/bing\.com\/ck\/a/i.test(href)) {
                    const uMatch = href.match(/[?&]u=([^&]+)/i);
                    if (uMatch && uMatch[1]) {
                        let rawU = uMatch[1];
                        if (/^a1/i.test(rawU)) {
                            let b64 = decodeURIComponent(rawU.slice(2)).replace(/-/g, '+').replace(/_/g, '/');
                            while (b64.length % 4 !== 0) b64 += '=';
                            const decoded = Buffer.from(b64, 'base64').toString('utf8');
                            if (/^https?:\/\//i.test(decoded)) nextHref = decoded;
                        } else {
                            const dec = decodeURIComponent(rawU);
                            if (/^https?:\/\//i.test(dec)) nextHref = dec;
                        }
                    }
                }
                if (!nextHref && /[?&]uddg=/i.test(href)) {
                    const uddg = href.match(/[?&]uddg=([^&]+)/i);
                    if (uddg && uddg[1]) {
                        const decoded = decodeURIComponent(uddg[1]);
                        if (/^https?:\/\//i.test(decoded)) nextHref = decoded;
                    }
                }
                if (!nextHref && /google\.[^/]+\/url/i.test(href)) {
                    const gm = href.match(/[?&](?:q|url)=([^&]+)/i);
                    if (gm && gm[1]) {
                        const decoded = decodeURIComponent(gm[1]);
                        if (/^https?:\/\//i.test(decoded)) nextHref = decoded;
                    }
                }
                if (!nextHref && /search\.yahoo\.com/i.test(href)) {
                    const ym = href.match(/\/RU=([^/]+)/i);
                    if (ym && ym[1]) {
                        const decoded = decodeURIComponent(ym[1]);
                        if (/^https?:\/\//i.test(decoded)) nextHref = decoded;
                    }
                }
            } catch (_) {}
            if (nextHref && nextHref !== href) {
                href = nextHref;
            } else {
                break;
            }
        }
        return /^https?:\/\//i.test(href) ? href : '';
    }

    static isFilteredSearchEngineUrl(rawUrl) {
        const clean = SearchManager.unwrapSearchUrl(rawUrl) || String(rawUrl || '').trim();
        if (!/^https?:\/\//i.test(clean)) return true;
        try {
            const u = new URL(clean);
            const host = u.hostname.toLowerCase().replace(/^www\./, '');
            const pathName = (u.pathname || '/').toLowerCase();
            if (host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) {
                return true;
            }
            if ((host === 'bing.com' || host.endsWith('.bing.com')) && (pathName.startsWith('/ck') || pathName.startsWith('/search') || pathName.startsWith('/aclick'))) {
                return true;
            }
            if ((host === 'google.com' || host.endsWith('.google.com')) && (pathName === '/search' || pathName === '/url')) {
                return true;
            }
            if (host === 'search.yahoo.com' || host === 'r.search.yahoo.com' || host === 'search.brave.com') {
                return true;
            }
        } catch (_) {
            return true;
        }
        return false;
    }

    static rankSearchResults(query, items = []) {
        if (!Array.isArray(items) || items.length === 0) return [];
        const cleanQuery = String(query || '').trim().toLowerCase();
        const tokens = cleanQuery.split(/[^a-z0-9\u0900-\u097f]+/i).filter(t => t.length >= 2);
        const compactBrand = cleanQuery.replace(/[^a-z0-9]/g, '');
        const isInfoQuery = /\b(who|what|why|when|where|how|history|wiki|wikipedia|meaning|definition|lyrics|biography|kya|kaun)\b/i.test(cleanQuery);

        const deduped = [];
        const seen = new Set();
        items.forEach((rawItem, idx) => {
            if (!rawItem) return;
            const unwrapped = SearchManager.unwrapSearchUrl(rawItem.url);
            if (!unwrapped || SearchManager.isFilteredSearchEngineUrl(unwrapped)) return;
            let u;
            try { u = new URL(unwrapped); } catch (_) { return; }

            const normKey = `${u.hostname.replace(/^www\./i, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
            if (seen.has(normKey)) return;
            seen.add(normKey);

            const hostNoWww = u.hostname.toLowerCase().replace(/^www\./, '');
            const hostLabels = hostNoWww.split('.');
            const pathLower = (u.pathname || '/').toLowerCase();
            const titleLower = String(rawItem.title || '').toLowerCase();
            const snippetLower = String(rawItem.snippet || '').toLowerCase();

            let score = Math.max(0, 120 - idx * 3);

            // Exact brand / website match (e.g. "spotify" -> open.spotify.com / spotify.com)
            if (compactBrand.length >= 2 && hostLabels.slice(0, -1).includes(compactBrand)) {
                score += 1000;
                if (pathLower === '/' || pathLower === '' || /^\/(?:[a-z]{2}(?:-[a-z]{2})?|home|browse|explore|webplayer)\/?$/i.test(pathLower)) {
                    score += 400;
                }
                if (hostNoWww === `${compactBrand}.com` || hostNoWww === `${compactBrand}.org` || hostNoWww === `${compactBrand}.in` || /^(www|open|play|music|app|mail|accounts)\./i.test(u.hostname)) {
                    score += 250;
                }
                if (/^(support|community|help|ads|investors|newsroom|developer|status)\./i.test(hostNoWww)) {
                    score -= 180;
                }
            }

            // General token relevance in host, title, URL, and snippet
            for (const tok of tokens) {
                if (hostLabels.slice(0, -1).some(l => l === tok || l.includes(tok))) {
                    score += 260;
                    if (pathLower === '/' || pathLower === '') score += 80;
                }
                if (titleLower.includes(tok)) score += 60;
                if (unwrapped.toLowerCase().includes(tok)) score += 35;
                if (snippetLower.includes(tok)) score += 15;
            }
            if (cleanQuery && (titleLower === cleanQuery || titleLower.startsWith(`${cleanQuery} `))) {
                score += 140;
            }
            if (!isInfoQuery && tokens.length <= 2 && hostNoWww.endsWith('wikipedia.org')) {
                score -= 90;
            }

            deduped.push({
                ...rawItem,
                url: unwrapped,
                _rankScore: score
            });
        });

        deduped.sort((a, b) => b._rankScore - a._rankScore);
        return deduped.map(({ _rankScore, ...rest }) => rest);
    }
}

module.exports = SearchManager;
