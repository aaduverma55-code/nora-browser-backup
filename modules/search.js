// =============================================================================
// NORA BROWSER — ADVANCED SEARCH MANAGER
// modules/search.js — Plan C Multi-Engine, Custom Shortcuts & Suggestions
// =============================================================================

const { app } = require("electron");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");
const { execFile } = require("child_process");

class SearchManager {
    constructor(settingsManager = null, customDataDir = null) {
        this.settingsManager = settingsManager;

        const baseDir = customDataDir || ((app && typeof app.getPath === 'function')
            ? app.getPath("userData")
            : path.join(process.cwd(), "data"));

        this.dataDir = baseDir;
        this.historyFilePath = path.join(baseDir, "nora-search-history.json");
        this.customEnginesFilePath = path.join(baseDir, "nora-custom-engines.json");

        // Built-in Default Search Providers (SafeSearch active by default unless user explicitly searches an adult keyword)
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
                searchUrl: "https://www.google.com/search?safe=active&q=",
                suggestUrl: "https://suggestqueries.google.com/complete/search?client=chrome&q="
            },
            bing: {
                name: "Bing",
                keyword: "@b",
                searchUrl: "https://www.bing.com/search?adlt=strict&q=",
                suggestUrl: "https://api.bing.com/osjson.aspx?query="
            },
            duckduckgo: {
                name: "DuckDuckGo",
                keyword: "@ddg",
                searchUrl: "https://duckduckgo.com/?kp=1&q=",
                suggestUrl: "https://duckduckgo.com/ac/?q="
            },
            brave: {
                name: "Brave Search",
                keyword: "@br",
                searchUrl: "https://search.brave.com/search?safesearch=strict&q=",
                suggestUrl: ""
            },
            ecosia: {
                name: "Ecosia",
                keyword: "@eco",
                searchUrl: "https://www.ecosia.org/search?safesearch=strict&q=",
                suggestUrl: ""
            },
            yahoo: {
                name: "Yahoo",
                keyword: "@y",
                searchUrl: "https://search.yahoo.com/search?vm=r&p=",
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
        if (SearchManager.hasExplicitAdultIntent(text)) {
            finalUrl = finalUrl
                .replace(/safe=active/i, 'safe=off')
                .replace(/adlt=strict/i, 'adlt=off')
                .replace(/kp=1/i, 'kp=-2')
                .replace(/safesearch=strict/i, 'safesearch=off');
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

    static getQueryCacheKey(category, query, page = 1) {
        const cat = String(category || 'all').toLowerCase().trim();
        const qNorm = String(query || '').toLowerCase().replace(/\s+/g, ' ').trim();
        const pg = Math.max(1, Number(page) || 1);
        return `${cat}::${qNorm}::${pg}`;
    }

    static getCachedQuery(category, query, page = 1) {
        if (!SearchManager._queryCache) SearchManager._queryCache = new Map();
        const key = SearchManager.getQueryCacheKey(category, query, page);
        const entry = SearchManager._queryCache.get(key);
        if (!entry) return null;
        if (Date.now() - entry.ts > 90000) {
            SearchManager._queryCache.delete(key);
            return null;
        }
        return entry.data;
    }

    static setCachedQuery(category, query, page = 1, data = null) {
        if (!data || !Array.isArray(data.results) || data.results.length === 0) return;
        if (!SearchManager._queryCache) SearchManager._queryCache = new Map();
        const key = SearchManager.getQueryCacheKey(category, query, page);
        if (SearchManager._queryCache.size >= 60) {
            const oldestKey = SearchManager._queryCache.keys().next().value;
            if (oldestKey) SearchManager._queryCache.delete(oldestKey);
        }
        SearchManager._queryCache.set(key, { ts: Date.now(), data });
    }

    static isElectronNetReady() {
        try {
            const electronMod = require('electron');
            return Boolean(electronMod && electronMod.net && typeof electronMod.net.fetch === 'function'
                && (!electronMod.app || typeof electronMod.app.isReady !== 'function' || electronMod.app.isReady()));
        } catch (_) {
            return false;
        }
    }

    static httpFetch(url, options = {}) {
        if (SearchManager.isElectronNetReady()) {
            return require('electron').net.fetch(url, options);
        }
        return fetch(url, options);
    }

    static curlFetchText(targetUrl, timeoutMs = 4500, postFormBody = '') {
        return new Promise((resolve) => {
            const sec = Math.max(2, Math.ceil(timeoutMs / 1000));
            const args = [
                '-sL',
                '--max-time', String(sec),
                '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
                '-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                '-H', 'Accept-Language: en-IN,en;q=0.9'
            ];
            if (postFormBody) {
                args.push(
                    '-X', 'POST',
                    '-H', 'Origin: https://html.duckduckgo.com',
                    '-H', 'Referer: https://html.duckduckgo.com/',
                    '-H', 'Content-Type: application/x-www-form-urlencoded',
                    '-d', postFormBody
                );
            }
            args.push(targetUrl);
            execFile('curl.exe', args, { maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
                resolve(err ? '' : String(stdout || ''));
            });
        });
    }

    static decodeHtmlEntities(str) {
        return String(str || '')
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
            .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
            .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
            .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/gi, "'").replace(/&nbsp;/g, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    static isLoginTrapUrl(rawUrl, cleanQuery = '') {
        const lowerQ = String(cleanQuery || '').toLowerCase();
        if (/\b(login|signin|sign-in|instagram|facebook|account|signup|sign-up)\b/.test(lowerQ)) return false;
        const uLower = String(rawUrl || '').toLowerCase();
        return /\/accounts\/login|\/login(?:\.php|\/?\?|$)|accounts\.google\.com\/(?:v3\/signin|servicelogin)|instagram\.com\/accounts\/login|facebook\.com\/login/i.test(uLower);
    }

    static async fetchGoogleViaElectronWindow(targetQuery, timeoutMs = 4200) {
        try {
            const electronMod = require('electron');
            const BW = electronMod && electronMod.BrowserWindow;
            const electronApp = electronMod && electronMod.app;
            if (!BW || !electronApp || typeof electronApp.isReady !== 'function' || !electronApp.isReady()) {
                return [];
            }
            const win = new BW({
                show: false,
                width: 1280,
                height: 800,
                webPreferences: {
                    partition: 'persist:nora',
                    nodeIntegration: false,
                    contextIsolation: true,
                    sandbox: true,
                    images: false
                }
            });
            try {
                const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(targetQuery)}&hl=en&gl=in&num=15`;
                const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
                await Promise.race([
                    win.loadURL(searchUrl, { userAgent: ua }),
                    new Promise((resolve) => setTimeout(resolve, Math.min(timeoutMs, 3800)))
                ]);
                const currentUrl = String(win.webContents.getURL() || '');
                if (/\/sorry\/|consent\.google/i.test(currentUrl)) return [];
                const extractJs = `(() => {
                    const out = [];
                    const links = document.querySelectorAll('#search a');
                    for (const a of links) {
                        const h3 = a.querySelector('h3');
                        if (!h3) continue;
                        const href = a.href || '';
                        if (!/^https?:\\/\\//i.test(href)) continue;
                        const title = (h3.innerText || h3.textContent || '').trim();
                        const box = a.closest('div.g, div[data-sokoban-container], div.MjjYud') || (a.parentElement && a.parentElement.parentElement);
                        let snippet = '';
                        if (box) {
                            const sn = box.querySelector('[data-sncf], .VwiC3b, [style*="-webkit-line-clamp"]');
                            if (sn) snippet = (sn.innerText || sn.textContent || '').trim();
                        }
                        if (title) out.push({ title, url: href, snippet: snippet.slice(0, 280) });
                    }
                    return out;
                })()`;
                let extracted = await win.webContents.executeJavaScript(extractJs, true).catch(() => []);
                if ((!Array.isArray(extracted) || extracted.length === 0) && !win.isDestroyed()) {
                    await new Promise((r) => setTimeout(r, 250));
                    extracted = await win.webContents.executeJavaScript(extractJs, true).catch(() => []);
                }
                return Array.isArray(extracted) ? extracted : [];
            } finally {
                if (!win.isDestroyed()) win.destroy();
            }
        } catch (_) {
            return [];
        }
    }

    static async fetchWebResults(query, options = {}) {
        const cleanQuery = String(query || '').trim();
        if (!cleanQuery) return { ok: false, offline: false, query: '', results: [] };
        const timeoutMs = Number(options.timeoutMs) || 5500;
        const maxResults = Number(options.maxResults) || 12;
        const offset = Math.max(0, Number(options.offset) || 0);
        const allowExplicit = SearchManager.hasExplicitAdultIntent(cleanQuery);
        // Use moderate filtering by default (strict adult blocking happens in rankSearchResults);
        // Bing adlt=strict often censors/poisons non-adult queries like "hdhub" into unrelated pages.
        const bingAdlt = allowExplicit ? 'off' : 'moderate';
        const ddgKp = allowExplicit ? '-2' : '1';
        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
        const headers = {
            'User-Agent': ua,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8'
        };
        const usHeaders = {
            'User-Agent': ua,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9'
        };

        const parseGoogleHtml = (html, qRef) => {
            const list = [];
            if (!html || /enablejs|\/sorry\/|captcha/i.test(html) || !/<h3/i.test(html)) return list;
            const matches = [...html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>[\s\S]{0,400}?<h3[^>]*>([\s\S]*?)<\/h3>/gi)];
            for (const m of matches.slice(0, maxResults + 12)) {
                const resolvedUrl = SearchManager.unwrapSearchUrl(m[1]);
                if (!resolvedUrl || SearchManager.isFilteredSearchEngineUrl(resolvedUrl) || SearchManager.isLoginTrapUrl(resolvedUrl, qRef)) continue;
                const title = SearchManager.decodeHtmlEntities(m[2]);
                if (title) list.push({ title, url: resolvedUrl, snippet: '' });
            }
            return list;
        };

        const parseYahooHtml = (html, qRef) => {
            const list = [];
            if (!html) return list;
            const blocks = [...html.matchAll(/<div[^>]+class="[^"]*\balgo\b[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/li>/gi)];
            for (const m of blocks.slice(0, maxResults + 12)) {
                const chunk = m[1];
                const a = chunk.match(/<h3[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
                    || chunk.match(/<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
                if (!a) continue;
                const resolvedUrl = SearchManager.unwrapSearchUrl(a[1]);
                if (!resolvedUrl || SearchManager.isFilteredSearchEngineUrl(resolvedUrl) || SearchManager.isLoginTrapUrl(resolvedUrl, qRef)) continue;
                const title = SearchManager.decodeHtmlEntities(a[2]);
                const sn = chunk.match(/class="[^"]*compText[^"]*"[^>]*>([\s\S]*?)<\/(?:div|p)>/i);
                const snippet = SearchManager.decodeHtmlEntities(sn ? sn[1] : '').slice(0, 280);
                if (title) list.push({ title, url: resolvedUrl, snippet });
            }
            return list;
        };

        const parseDdgHtml = (html, qRef) => {
            const list = [];
            if (!html || /anomaly|captcha|challenge/i.test(html)) return list;
            const blocks = [...html.matchAll(/<div[^>]+class="[^"]*result__body[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi)];
            if (blocks.length > 0) {
                for (const b of blocks.slice(0, maxResults + 12)) {
                    const chunk = b[1];
                    const a = chunk.match(/<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
                    if (!a) continue;
                    const resolvedUrl = SearchManager.unwrapSearchUrl(a[1]);
                    if (!resolvedUrl || SearchManager.isFilteredSearchEngineUrl(resolvedUrl) || SearchManager.isLoginTrapUrl(resolvedUrl, qRef)) continue;
                    const title = SearchManager.decodeHtmlEntities(a[2]);
                    const sn = chunk.match(/<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/i)
                        || chunk.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\//i);
                    const snippet = SearchManager.decodeHtmlEntities(sn ? sn[1] : '').slice(0, 280);
                    if (title) list.push({ title, url: resolvedUrl, snippet });
                }
            } else {
                const anchors = [...html.matchAll(/<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
                for (const a of anchors.slice(0, maxResults + 10)) {
                    const resolvedUrl = SearchManager.unwrapSearchUrl(a[1]);
                    if (!resolvedUrl || SearchManager.isFilteredSearchEngineUrl(resolvedUrl) || SearchManager.isLoginTrapUrl(resolvedUrl, qRef)) continue;
                    const title = SearchManager.decodeHtmlEntities(a[2]);
                    if (title) list.push({ title, url: resolvedUrl, snippet: '' });
                }
            }
            return list;
        };

        const parseBingHtml = (html, qRef) => {
            const list = [];
            if (!html) return list;
            const algos = [...html.matchAll(/<li class="b_algo"[^>]*>([\s\S]*?)<\/li>/gi)];
            for (const m of algos.slice(0, maxResults + 12)) {
                const block = m[1];
                const h2a = block.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
                    || block.match(/<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
                if (!h2a) continue;
                const resolvedUrl = SearchManager.unwrapSearchUrl(h2a[1]);
                if (!resolvedUrl || /\.(?:css|js)(?:$|\?)/i.test(resolvedUrl) || SearchManager.isFilteredSearchEngineUrl(resolvedUrl) || SearchManager.isLoginTrapUrl(resolvedUrl, qRef)) continue;
                const title = SearchManager.decodeHtmlEntities(h2a[2]);
                const pMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)
                    || block.match(/class="b_caption"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
                const snippet = SearchManager.decodeHtmlEntities(pMatch ? pMatch[1] : '').slice(0, 280);
                if (title) list.push({ title, url: resolvedUrl, snippet });
            }
            return list;
        };

        const parseBingRss = (xml, qRef) => {
            const list = [];
            if (!xml) return list;
            const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
            for (const m of items.slice(0, maxResults + 8)) {
                const b = m[1];
                const getTag = (tag) => {
                    const tm = b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
                    return tm ? SearchManager.decodeHtmlEntities(tm[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : '';
                };
                const title = getTag('title');
                const link = SearchManager.unwrapSearchUrl(getTag('link'));
                const pubDateRaw = getTag('pubDate');
                const pubMs = pubDateRaw ? Date.parse(pubDateRaw) : NaN;
                const snippet = getTag('description').slice(0, 280);
                if ((title || snippet) && link && !SearchManager.isFilteredSearchEngineUrl(link) && !SearchManager.isLoginTrapUrl(link, qRef)) {
                    list.push({
                        title: title || link,
                        url: link,
                        snippet,
                        publishedAt: Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : '',
                        pubDate: pubDateRaw || '',
                        pubDateMs: Number.isFinite(pubMs) ? pubMs : 0
                    });
                }
            }
            return list;
        };

        const fetchGoogleReliable = async (targetQuery) => {
            let parsed = [];
            if (offset === 0) {
                parsed = await SearchManager.fetchGoogleViaElectronWindow(targetQuery, Math.min(timeoutMs, 4200));
            }
            if (parsed.length === 0) {
                try {
                    const startParam = offset > 0 ? `&start=${offset}` : '';
                    const gUrl = `https://www.google.com/search?q=${encodeURIComponent(targetQuery)}&hl=en&gl=in&num=15${startParam}`;
                    const res = await SearchManager.httpFetch(gUrl, { headers, signal: AbortSignal.timeout(Math.min(timeoutMs, 3000)) });
                    if (res && res.ok) parsed = parseGoogleHtml(await res.text(), targetQuery);
                } catch (_) {}
            }
            return SearchManager.rankSearchResults(targetQuery, parsed, { allowExplicit });
        };

        const fetchYahooReliable = async (targetQuery) => {
            let parsed = [];
            try {
                const bParam = offset > 0 ? `&b=${offset + 1}` : '';
                const yUrl = `https://search.yahoo.com/search?p=${encodeURIComponent(targetQuery)}&vm=r${bParam}`;
                const res = await SearchManager.httpFetch(yUrl, { headers, signal: AbortSignal.timeout(Math.min(timeoutMs, 2800)) });
                if (res && res.ok) parsed = parseYahooHtml(await res.text(), targetQuery);
            } catch (_) {}
            return SearchManager.rankSearchResults(targetQuery, parsed, { allowExplicit });
        };

        const fetchDdgReliable = async (targetQuery) => {
            const ddgPostUrl = 'https://html.duckduckgo.com/html/';
            const ddgBody = `q=${encodeURIComponent(targetQuery)}&kp=${ddgKp}${offset > 0 ? `&s=${offset}` : ''}`;
            const ddgGetUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(targetQuery)}&kp=${ddgKp}${offset > 0 ? `&s=${offset}` : ''}`;
            let parsed = [];
            let hitChallenge = false;
            try {
                const res = await SearchManager.httpFetch(ddgPostUrl, {
                    method: 'POST',
                    headers: {
                        ...headers,
                        'Origin': 'https://html.duckduckgo.com',
                        'Referer': 'https://html.duckduckgo.com/',
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    body: ddgBody,
                    signal: AbortSignal.timeout(Math.min(timeoutMs, 3200))
                });
                if (res) {
                    const txt = await res.text().catch(() => '');
                    if (/anomaly|captcha|challenge/i.test(txt)) hitChallenge = true;
                    else if (res.ok) parsed = parseDdgHtml(txt, targetQuery);
                }
            } catch (_) {}
            if (parsed.length === 0 && !hitChallenge) {
                const postHtml = await SearchManager.curlFetchText(ddgPostUrl, Math.min(timeoutMs, 3500), ddgBody);
                if (/anomaly|captcha|challenge/i.test(postHtml)) hitChallenge = true;
                else parsed = parseDdgHtml(postHtml, targetQuery);
            }
            if (parsed.length === 0 && !hitChallenge) {
                const getHtml = await SearchManager.curlFetchText(ddgGetUrl, Math.min(timeoutMs, 3200));
                parsed = parseDdgHtml(getHtml, targetQuery);
            }
            return SearchManager.rankSearchResults(targetQuery, parsed, { allowExplicit });
        };

        const fetchBingUrlRanked = async (targetUrl, reqHeaders, qRef, isRss = false) => {
            let text = '';
            try {
                const res = await SearchManager.httpFetch(targetUrl, {
                    headers: reqHeaders,
                    signal: AbortSignal.timeout(Math.min(timeoutMs, 4200))
                });
                if (res && res.ok) text = await res.text();
            } catch (_) {}
            if (!text) {
                text = await SearchManager.curlFetchText(targetUrl, Math.min(timeoutMs, 4000));
            }
            const rawList = isRss ? parseBingRss(text, qRef) : parseBingHtml(text, qRef);
            return SearchManager.rankSearchResults(qRef, rawList, { allowExplicit });
        };

        const fetchBingReliable = async (targetQuery) => {
            const firstParam = offset > 0 ? `&first=${offset + 1}` : '';
            const primaryUrl = `https://www.bing.com/search?q=${encodeURIComponent(targetQuery)}${firstParam}&count=20&adlt=${bingAdlt}`;
            const usUrl = `https://www.bing.com/search?q=${encodeURIComponent(targetQuery)}${firstParam}&count=20&mkt=en-US&setlang=en&adlt=${bingAdlt}`;
            const rssUsUrl = `https://www.bing.com/search?q=${encodeURIComponent(targetQuery)}&format=rss&mkt=en-US&adlt=${bingAdlt}`;

            let ranked = await fetchBingUrlRanked(primaryUrl, headers, targetQuery, false);
            if (ranked.length < 3) {
                const [usRanked, rssRanked] = await Promise.all([
                    fetchBingUrlRanked(usUrl, usHeaders, targetQuery, false),
                    fetchBingUrlRanked(rssUsUrl, usHeaders, targetQuery, true)
                ]);
                const combined = [...ranked, ...usRanked, ...rssRanked];
                ranked = SearchManager.rankSearchResults(targetQuery, combined, { allowExplicit });
            }
            return ranked;
        };

        const fetchInstantAndWiki = async (targetQuery) => {
            const items = [];
            try {
                const iaUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(targetQuery)}&format=json&no_html=1&skip_disambig=1&kp=${ddgKp}`;
                const iaRes = await SearchManager.httpFetch(iaUrl, { signal: AbortSignal.timeout(Math.min(timeoutMs, 2400)) });
                if (iaRes && iaRes.ok) {
                    const data = await iaRes.json().catch(() => null);
                    const absUrl = SearchManager.unwrapSearchUrl(data && data.AbstractURL);
                    if (data && data.AbstractText && absUrl && !SearchManager.isFilteredSearchEngineUrl(absUrl)) {
                        items.push({ title: data.Heading || targetQuery, url: absUrl, snippet: String(data.AbstractText).slice(0, 280) });
                    }
                }
            } catch (_) {}
            try {
                const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(targetQuery)}&format=json&srlimit=3`;
                const wRes = await SearchManager.httpFetch(wikiUrl, { headers: { 'User-Agent': 'NORABrowser/1.0' }, signal: AbortSignal.timeout(Math.min(timeoutMs, 2400)) });
                if (wRes && wRes.ok) {
                    const wd = await wRes.json().catch(() => null);
                    const hits = (wd && wd.query && Array.isArray(wd.query.search)) ? wd.query.search : [];
                    for (const h of hits) {
                        if (h && h.title) {
                            items.push({
                                title: h.title,
                                url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(h.title).replace(/\s+/g, '_'))}`,
                                snippet: SearchManager.decodeHtmlEntities(h.snippet || '').slice(0, 240)
                            });
                        }
                    }
                }
            } catch (_) {}
            return SearchManager.rankSearchResults(targetQuery, items, { allowExplicit });
        };

        const fetchBingImagePagesFallback = async (targetQuery) => {
            const imgUrl = `https://www.bing.com/images/search?q=${encodeURIComponent(targetQuery)}&form=HDRSC2&adlt=${bingAdlt}`;
            let html = '';
            try {
                const res = await SearchManager.httpFetch(imgUrl, { headers, signal: AbortSignal.timeout(Math.min(timeoutMs, 4200)) });
                if (res && res.ok) html = await res.text();
            } catch (_) {}
            if (!html) {
                html = await SearchManager.curlFetchText(imgUrl, Math.min(timeoutMs, 4200));
            }
            if (!html) return [];
            const items = [];
            for (const m of html.matchAll(/m="([^"]*murl[^"]*)"/gi)) {
                try {
                    const o = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
                    const resolvedUrl = SearchManager.unwrapSearchUrl(o && o.purl);
                    if (!resolvedUrl || SearchManager.isFilteredSearchEngineUrl(resolvedUrl) || SearchManager.isLoginTrapUrl(resolvedUrl, targetQuery)) continue;
                    const title = SearchManager.decodeHtmlEntities((o && o.t) || targetQuery);
                    const snippet = SearchManager.decodeHtmlEntities((o && (o.desc || o.t)) || '').slice(0, 260);
                    items.push({ title, url: resolvedUrl, snippet, thumbUrl: o.turl || o.murl || '' });
                } catch (_) {}
            }
            return SearchManager.rankSearchResults(targetQuery, items, { allowExplicit });
        };

        const runSearchPass = async (targetQuery) => {
            const [gSettled, ySettled, bSettled, dSettled, rSettled] = await Promise.allSettled([
                fetchGoogleReliable(targetQuery),
                fetchYahooReliable(targetQuery),
                fetchBingReliable(targetQuery),
                fetchDdgReliable(targetQuery),
                fetchInstantAndWiki(targetQuery)
            ]);
            const passMerged = [];
            for (const s of [gSettled, ySettled, bSettled, dSettled, rSettled]) {
                if (s.status === 'fulfilled' && s.value.length > 0) passMerged.push(...s.value);
            }
            return SearchManager.rankSearchResults(targetQuery, passMerged, { allowExplicit });
        };

        let effectiveQuery = cleanQuery;
        const [initialRanked, corrected] = await Promise.all([
            runSearchPass(cleanQuery),
            SearchManager.correctSearchTypo(cleanQuery)
        ]);
        let ranked = initialRanked;

        // If Google Suggest detected a close typo (e.g. "moviee sites" -> "movie sites"),
        // fetch & rank using the corrected query whenever the typo lacked >= 3 exact-token hits.
        if (corrected && corrected.toLowerCase() !== cleanQuery.toLowerCase()) {
            const rawCleanTokens = SearchManager.getQueryTokens(cleanQuery);
            const exactHits = ranked.filter(item => {
                const hay = `${item.title || ''} ${item.url || ''} ${item.snippet || ''}`.toLowerCase();
                return rawCleanTokens.every(t => hay.includes(t));
            }).length;
            if (exactHits < 3 || ranked.length < 4) {
                const correctedRanked = await runSearchPass(corrected);
                if (correctedRanked.length > 0) {
                    ranked = correctedRanked;
                    effectiveQuery = corrected;
                }
            }
        }

        if (ranked.length < 2) {
            try {
                const imgWebHits = await fetchBingImagePagesFallback(effectiveQuery);
                if (imgWebHits.length > 0) {
                    ranked = SearchManager.rankSearchResults(effectiveQuery, [...ranked, ...imgWebHits], { allowExplicit });
                }
            } catch (_) {}
        }

        return {
            ok: ranked.length > 0,
            offline: false,
            query: cleanQuery,
            effectiveQuery,
            correctedQuery: effectiveQuery !== cleanQuery ? effectiveQuery : '',
            results: ranked.slice(0, maxResults)
        };
    }

    async fetchWebResults(query, options = {}) {
        return SearchManager.fetchWebResults(query, options);
    }

    static async fetchNewsResults(query, options = {}) {
        const cleanQuery = String(query || '').trim();
        if (!cleanQuery) return { ok: false, offline: false, query: '', results: [] };
        const timeoutMs = Number(options.timeoutMs) || 4500;
        const maxResults = Number(options.maxResults) || 8;
        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
        const rssHeaders = { 'User-Agent': ua, 'Accept': 'application/rss+xml,application/xml,text/xml,*/*' };

        const parseNewsRss = (xml, defaultSource = 'News') => {
            const out = [];
            if (!xml) return out;
            const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
            for (const m of items.slice(0, maxResults + 10)) {
                const b = m[1];
                const getTag = (tag) => {
                    const tm = b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
                    return tm ? SearchManager.decodeHtmlEntities(tm[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : '';
                };
                const title = getTag('title');
                const link = SearchManager.unwrapSearchUrl(getTag('link'));
                const pubDateRaw = getTag('pubDate');
                const source = getTag('source') || defaultSource;
                const snippet = getTag('description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 280);
                const pubMs = pubDateRaw ? Date.parse(pubDateRaw) : NaN;
                if (title && link && !SearchManager.isFilteredSearchEngineUrl(link)) {
                    out.push({
                        title,
                        url: link,
                        snippet: snippet || title,
                        source,
                        pubDate: pubDateRaw || '',
                        publishedAt: Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : '',
                        pubDateMs: Number.isFinite(pubMs) ? pubMs : 0,
                        isNews: true
                    });
                }
            }
            return out;
        };

        const gNewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=en-IN&gl=IN&ceid=IN:en`;
        const bNewsUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(cleanQuery)}&format=rss&mkt=en-IN`;
        const bEnUsNewsUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(cleanQuery)}&format=rss&mkt=en-US`;

        const settled = await Promise.allSettled([
            SearchManager.httpFetch(gNewsUrl, { headers: rssHeaders, signal: AbortSignal.timeout(Math.min(timeoutMs, 3500)) }).then(r => (r && r.ok) ? r.text() : ''),
            SearchManager.httpFetch(bNewsUrl, { headers: rssHeaders, signal: AbortSignal.timeout(Math.min(timeoutMs, 3500)) }).then(r => (r && r.ok) ? r.text() : ''),
            SearchManager.httpFetch(bEnUsNewsUrl, { headers: rssHeaders, signal: AbortSignal.timeout(Math.min(timeoutMs, 3500)) }).then(r => (r && r.ok) ? r.text() : '')
        ]);

        const combined = [
            ...(settled[0].status === 'fulfilled' ? parseNewsRss(settled[0].value, 'Google News') : []),
            ...(settled[1].status === 'fulfilled' ? parseNewsRss(settled[1].value, 'Bing News') : []),
            ...(settled[2].status === 'fulfilled' ? parseNewsRss(settled[2].value, 'Bing News US') : [])
        ];

        const tokens = SearchManager.getQueryTokens(cleanQuery);
        const seen = new Set();
        const filtered = [];
        for (const item of combined) {
            const hay = `${item.title || ''} ${item.snippet || ''} ${item.url || ''}`.toLowerCase();
            if (tokens.length > 0 && !tokens.some(t => hay.includes(t))) continue;
            const normKey = `${(item.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60)}`;
            if (!normKey || seen.has(normKey)) continue;
            seen.add(normKey);
            filtered.push(item);
        }

        // Prioritize most recent timestamp first
        filtered.sort((a, b) => (b.pubDateMs || 0) - (a.pubDateMs || 0));
        return {
            ok: filtered.length > 0,
            offline: settled.every(s => s.status === 'rejected'),
            query: cleanQuery,
            results: filtered.slice(0, maxResults)
        };
    }

    async fetchNewsResults(query, options = {}) {
        return SearchManager.fetchNewsResults(query, options);
    }

    static hasExplicitAdultIntent(query) {
        const raw = String(query || '').trim().toLowerCase();
        if (!raw) return false;
        if (/\.(xxx|porn|sex|adult|sexy)(?:$|[/:?#])/i.test(raw)) return true;
        return /\b(porn|porno|pornography|xxx|xvideos|xnxx|pornhub|xhamster|redtube|youporn|sexvid|hentai|nsfw|nude|nudes|erotic|escort|camgirl|milf|bdsm|chudai|desisex|sexy\s*video|blue\s*film|hot\s*sex|18\+|adult\s+video|adult\s+site)\b/i.test(raw);
    }

    static isUnwantedExplicitResult(item, allowExplicit = false) {
        if (allowExplicit || !item) return false;
        const urlStr = String(item.url || item.imageUrl || '').toLowerCase();
        let host = '';
        try {
            if (/^https?:\/\//i.test(urlStr)) host = new URL(urlStr).hostname.toLowerCase();
        } catch (_) {}
        if (/\.(xxx|porn|sex|adult|sexy|cam)(?:$|[/:?#])/i.test(host || urlStr)) return true;
        if (/(?:^|[.-])(porn|porno|xxx|xvideos|xnxx|pornhub|xhamster|xhaccess|redtube|youporn|tube8|spankbang|brazzers|chaturbate|stripchat|livejasmin|bongacams|onlyfans|fansly|eporner|txxx|tnaflix|beeg|motherless|ixxx|sexvid|hentai|nsfw|escort|camgirl|desisex|indiansex)(?:$|[.-])/i.test(host)) {
            return true;
        }
        const titleStr = String(item.title || '').toLowerCase();
        if (/\b(porn|porno|pornography|xxx|xvideos|xnxx|pornhub|xhamster|hentai|nsfw|sex\s*videos?)\b/i.test(titleStr)) {
            return true;
        }
        return false;
    }

    static isInformationalQuestion(query) {
        const clean = String(query || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!clean) return false;
        if (/[?？]/.test(clean)) return true;
        if (/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#].*)?$/i.test(clean) && !clean.includes(' ')) return false;
        if (/\b(who|what|why|when|where|how|which|explain|define|meaning|difference|versus|vs|tutorial|guide|history|overview|summarize|summary|benefits|pros|cons|compare|comparison|price|review|reviews|best|top|kaise|kya|kaun|kyu|kyon|kab|kahan|kitna|batao|samjhao|matlab)\b/i.test(clean)) {
            return true;
        }
        const words = clean.split(/\s+/).filter(Boolean);
        return words.length >= 3;
    }

    static filterCleanImages(items = [], allowExplicit = false) {
        if (!Array.isArray(items)) return [];
        const seen = new Set();
        const out = [];
        for (const item of items) {
            if (!item || !item.imageUrl) continue;
            if (SearchManager.isUnwantedExplicitResult(item, allowExplicit)) continue;
            const key = String(item.imageUrl || '').split('?')[0].toLowerCase();
            if (!key || seen.has(key)) continue;
            seen.add(key);
            out.push(item);
        }
        return out;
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
            if ((host === 'bing.com' || host.endsWith('.bing.com')) && (pathName.startsWith('/ck') || pathName.startsWith('/search') || pathName.startsWith('/aclick') || pathName.startsWith('/images/search'))) {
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

    static getQueryTokens(query) {
        const stopWords = new Set([
            'the', 'and', 'for', 'of', 'in', 'on', 'to', 'a', 'an', 'is', 'are', 'was', 'were',
            'be', 'with', 'by', 'from', 'as', 'at', 'or', 'what', 'who', 'why', 'when', 'where',
            'how', 'which', 'kya', 'kaun', 'kaise', 'hai', 'me', 'mein', 'ka', 'ki', 'ke', 'ko',
            'kaam', 'hua', 'hui', 'huye', 'hoga', 'hogi', 'kab', 'batao', 'bataiye', 'batana',
            'jankari', 'bare', 'baare', 'rha', 'rhi', 'raha', 'rahi', 'ho', 'hun', 'hu', 'kuch',
            'site', 'sites', 'website', 'websites', 'link', 'links', 'app', 'apps', 'page', 'pages',
            'online', 'free', 'best', 'top', 'new', 'com', 'org', 'net'
        ]);
        const allAlphaNum = String(query || '').trim().toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/i).filter(Boolean);
        const rawTokens = allAlphaNum.filter(t => t.length >= 2);
        const meaningful = rawTokens.filter(t => !stopWords.has(t));
        if (meaningful.length > 0) return meaningful;
        if (rawTokens.length > 0) return rawTokens;
        return allAlphaNum;
    }

    static rankSearchResults(query, items = [], options = {}) {
        if (!Array.isArray(items) || items.length === 0) return [];
        const cleanQuery = String(query || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const allowExplicit = Boolean(options.allowExplicit || SearchManager.hasExplicitAdultIntent(cleanQuery));
        const tokens = SearchManager.getQueryTokens(cleanQuery);
        const stems = tokens.map(t => (t.length >= 5 ? t.slice(0, t.length - 1) : t));
        const compactBrand = cleanQuery.replace(/[^a-z0-9]/g, '');
        const meaningfulCompact = tokens.join('').replace(/[^a-z0-9]/g, '');
        const isInfoQuery = /\b(who|what|why|when|where|how|history|wiki|wikipedia|meaning|definition|lyrics|biography|tutorial|guide|docs|kya|kaun|kaise)\b/i.test(cleanQuery);
        const mentionsGoogleWorkspace = /\b(google|docs|sheets|drive|slides|forms|spreadsheet|workspace)\b/i.test(cleanQuery);

        const mentionsBrowserPromo = /\b(chrome|edge|firefox|safari|google|microsoft|browser)\b/i.test(cleanQuery);

        const deduped = [];
        const seen = new Set();
        items.forEach((rawItem, idx) => {
            if (!rawItem) return;
            const unwrapped = SearchManager.unwrapSearchUrl(rawItem.url);
            if (!unwrapped || SearchManager.isFilteredSearchEngineUrl(unwrapped)) return;
            if (SearchManager.isLoginTrapUrl(unwrapped, cleanQuery)) return;
            if (SearchManager.isUnwantedExplicitResult({ ...rawItem, url: unwrapped }, allowExplicit)) return;
            let u;
            try { u = new URL(unwrapped); } catch (_) { return; }

            const hostNoWww = u.hostname.toLowerCase().replace(/^www\./, '');
            const pathLower = (u.pathname || '/').toLowerCase();

            // Block stray unrelated Chrome/Edge promo banners & Google Docs/Sheets unless queried
            if (!mentionsBrowserPromo) {
                if ((hostNoWww.endsWith('google.com') && pathLower.startsWith('/chrome'))
                    || (hostNoWww === 'microsoft.com' && pathLower.includes('/edge'))) {
                    return;
                }
            }
            if (!mentionsGoogleWorkspace) {
                if ((hostNoWww === 'docs.google.com' || hostNoWww === 'sheets.google.com' || hostNoWww === 'drive.google.com' || hostNoWww === 'workspace.google.com')
                    && /\/spreadsheets|\/document|\/presentation|\/forms|\/products\/sheets/i.test(pathLower)) {
                    return;
                }
            }

            const normKey = `${hostNoWww}${pathLower.replace(/\/+$/, '')}${u.search}`.toLowerCase();
            if (seen.has(normKey)) return;
            seen.add(normKey);

            const hostLabels = hostNoWww.split('.');
            const domainCore = hostLabels.slice(0, -1).join('');
            const primaryHostLabel = hostLabels[0] || '';
            const titleLower = String(rawItem.title || '').toLowerCase();
            const titleCompact = titleLower.replace(/[^a-z0-9]/g, '');
            const snippetLower = String(rawItem.snippet || '').toLowerCase();
            const urlLower = unwrapped.toLowerCase();

            // Strict keyword overlap scoring (filter out zero-overlap noise)
            let tokenHits = 0;
            let titleHits = 0;
            let hostHits = 0;
            for (let i = 0; i < tokens.length; i++) {
                const tok = tokens[i];
                const stem = stems[i];
                const inHost = hostLabels.slice(0, -1).some(l => l === tok || l.startsWith(tok) || (tok.length >= 4 && l.includes(tok)));
                const inTitle = titleLower.includes(tok) || (stem.length >= 4 && titleLower.includes(stem));
                const inUrl = urlLower.includes(tok);
                const inSnippet = snippetLower.includes(tok) || (stem.length >= 4 && snippetLower.includes(stem));
                if (inHost) hostHits++;
                if (inTitle) titleHits++;
                if (inHost || inTitle || inUrl || inSnippet) tokenHits++;
            }

            const exactHostLabel = Boolean(
                (compactBrand.length >= 2 && (hostLabels.slice(0, -1).includes(compactBrand) || domainCore === compactBrand))
                || (meaningfulCompact.length >= 3 && (hostLabels.slice(0, -1).includes(meaningfulCompact) || domainCore === meaningfulCompact))
            );
            const prefixHostBrand = Boolean(
                !exactHostLabel && (
                    (compactBrand.length >= 3 && (
                        primaryHostLabel.startsWith(compactBrand)
                        || hostLabels.slice(0, -1).some(l => l.startsWith(compactBrand) || (compactBrand.length >= 4 && l.includes(compactBrand)))
                    ))
                    || (tokens.length === 1 && tokens[0].length >= 3 && (primaryHostLabel.startsWith(tokens[0]) || primaryHostLabel.includes(tokens[0])))
                )
            );
            const exactHostBrand = exactHostLabel || prefixHostBrand;

            if (tokens.length > 0 && tokenHits === 0 && !exactHostBrand) {
                return; // Zero keyword overlap -> reject noise
            }

            let score = Math.max(0, 140 - idx * 3);
            let isOfficialMatch = false;

            // Exact brand / domain prefix match (e.g. "hdhub" -> hdhub4u.*, "cblu" -> cblu.ac.in, "gamingfly" -> gamingfly.vercel.app)
            if (exactHostBrand) {
                score += exactHostLabel ? 1400 : 1050;
                isOfficialMatch = true;
                if (pathLower === '/' || pathLower === '' || /^\/(?:[a-z]{2}(?:-[a-z]{2})?|home|browse|explore|webplayer|docs|reference|index(?:\.html?)?)\/?$/i.test(pathLower)) {
                    score += 450;
                }
                if (/\.(com|org|in|ac\.in|edu|gov|dev|io|app|vercel\.app|netlify\.app|github\.io|tv|net|co)$/i.test(hostNoWww)
                    || /^(www|open|play|music|app|mail|accounts|docs)\./i.test(u.hostname)) {
                    score += 260;
                }
                if (/\.(ac\.in|edu\.in|gov\.in|edu|gov)$/i.test(hostNoWww)) {
                    score += 240;
                }
                if (/^(support|community|help|ads|investors|newsroom|status)\./i.test(hostNoWww)) {
                    score -= 220;
                    isOfficialMatch = false;
                }
            }

            // Strong multi-keyword overlap bonus
            if (tokens.length >= 2) {
                if (tokenHits >= tokens.length) {
                    score += 360;
                } else if (!exactHostBrand) {
                    score -= 220;
                }
            }

            // SEO token + phrase density scoring
            score += hostHits * 280;
            score += titleHits * 95;
            score += tokenHits * 45;
            if (cleanQuery.length >= 3) {
                if (titleLower.includes(cleanQuery)) score += 220;
                if (compactBrand.length >= 4 && titleCompact.includes(compactBrand)) score += 160;
                if (snippetLower.includes(cleanQuery)) score += 95;
            }
            if (cleanQuery && (titleLower === cleanQuery || titleLower.startsWith(`${cleanQuery} `) || titleLower.startsWith(`${cleanQuery}:`) || titleLower.startsWith(`${cleanQuery} -`))) {
                score += 180;
            }
            if (hostHits > 0 && (pathLower === '/' || pathLower === '')) {
                score += 140;
                if (tokens.length <= 2 && !/^(support|community|forum|help)\./i.test(hostNoWww)) {
                    isOfficialMatch = true;
                }
            }
            if (/\b(developer\.mozilla\.org|react\.dev|docs\.python\.org|nodejs\.org|github\.com)\b/i.test(hostNoWww) && /\b(js|react|hook|python|node|api|code|git|css|html|dev)\b/i.test(cleanQuery)) {
                score += 110;
            }
            if (isInfoQuery && hostNoWww.endsWith('wikipedia.org')) {
                score += 95;
            } else if (!isInfoQuery && tokens.length <= 2 && hostNoWww.endsWith('wikipedia.org') && exactHostBrand) {
                score -= 100;
            }

            // Clean redundant engine-prefixed noise if exact query missing and snippet empty
            if (!titleLower && !snippetLower) return;
            if (/\b(youtube\.com|dailymotion\.com|vimeo\.com)\b/.test(hostNoWww) && /\/(results|search)\b/.test(pathLower)) return;

            deduped.push({
                ...rawItem,
                url: unwrapped,
                isOfficialMatch,
                matchBadge: isOfficialMatch ? 'Official / Top Match' : '',
                _tokenHits: tokenHits,
                _exactBrand: exactHostBrand,
                _rankScore: score
            });
        });

        let finalList = deduped;
        if (tokens.length >= 2) {
            const minStrict = tokens.length === 2 ? 2 : Math.ceil(tokens.length * 0.65);
            const strictMatches = deduped.filter(x => x._exactBrand || x._tokenHits >= minStrict);
            if (strictMatches.length > 0) {
                finalList = strictMatches;
            }
        }

        finalList.sort((a, b) => b._rankScore - a._rankScore);
        // Ensure only the highest-ranked top official domain keeps the Official / Top Match badge when applicable
        let flaggedOfficial = false;
        return finalList.map(({ _rankScore, _tokenHits, _exactBrand, ...rest }) => {
            if (rest.isOfficialMatch) {
                if (flaggedOfficial) {
                    return { ...rest, isOfficialMatch: false, matchBadge: '' };
                }
                flaggedOfficial = true;
            }
            return rest;
        });
    }

    static getQueryStems(query) {
        const stopWords = new Set(['the', 'and', 'for', 'buy', 'online', 'price', 'best', 'shop', 'video', 'videos', 'watch', 'india', 'near', 'with', 'from', 'in', 'on', 'to', 'of', 'a', 'an']);
        const rawTokens = String(query || '').toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/i).filter(t => t.length >= 2);
        const tokens = rawTokens.filter(t => !stopWords.has(t));
        const active = tokens.length > 0 ? tokens : rawTokens;
        return active.map((tok) => {
            const stem = tok.length >= 5 ? tok.slice(0, tok.length - 1) : tok;
            return { tok, stem };
        });
    }

    static textMatchesStems(haystack, stems) {
        if (!stems || stems.length === 0) return true;
        const text = String(haystack || '').toLowerCase();
        if (!text) return false;
        let hits = 0;
        for (const { tok, stem } of stems) {
            if (text.includes(tok) || (stem.length >= 4 && text.includes(stem))) {
                hits++;
            }
        }
        return stems.length === 1 ? hits >= 1 : hits >= Math.min(2, stems.length);
    }

    static levenshtein(a, b) {
        const s = String(a || '');
        const t = String(b || '');
        if (s === t) return 0;
        if (!s.length) return t.length;
        if (!t.length) return s.length;
        const prev = Array.from({ length: t.length + 1 }, (_, j) => j);
        for (let i = 1; i <= s.length; i++) {
            const curr = [i];
            for (let j = 1; j <= t.length; j++) {
                const cost = s[i - 1] === t[j - 1] ? 0 : 1;
                curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
            }
            for (let j = 0; j <= t.length; j++) prev[j] = curr[j];
        }
        return prev[t.length];
    }

    static async correctSearchTypo(query) {
        const clean = String(query || '').trim();
        if (!clean || clean.length < 3 || clean.split(/\s+/).length > 4) return clean;
        const endpoints = [
            `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(clean)}`,
            `https://duckduckgo.com/ac/?q=${encodeURIComponent(clean)}&type=list`
        ];
        const qLower = clean.toLowerCase().replace(/\s+/g, ' ');
        const qWords = qLower.split(' ');
        for (const ep of endpoints) {
            try {
                const res = await SearchManager.httpFetch(ep, {
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
                    signal: AbortSignal.timeout(1300)
                });
                if (!res || !res.ok) continue;
                const parsed = await res.json().catch(() => null);
                const suggestions = Array.isArray(parsed) && Array.isArray(parsed[1]) ? parsed[1] : [];
                if (suggestions.length === 0) continue;
                const normSugs = suggestions.map(s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean);
                if (normSugs.some(s => s === qLower || s.startsWith(`${qLower} `))) return clean;
                for (const cand of normSugs.slice(0, 4)) {
                    const candWords = cand.split(' ');
                    if (candWords.length < qWords.length) continue;
                    const sliceWords = candWords.slice(0, qWords.length);
                    let totalDist = 0;
                    let valid = true;
                    for (let i = 0; i < qWords.length; i++) {
                        const qw = qWords[i];
                        const cw = sliceWords[i];
                        if (qw === cw) continue;
                        if (qw.length < 3 || cw.length < 3 || qw[0] !== cw[0] || Math.abs(qw.length - cw.length) > 2) {
                            valid = false;
                            break;
                        }
                        const d = SearchManager.levenshtein(qw, cw);
                        if (d > 2) {
                            valid = false;
                            break;
                        }
                        totalDist += d;
                    }
                    if (valid && totalDist > 0 && totalDist <= Math.max(2, Math.floor(qLower.length * 0.25))) {
                        return sliceWords.join(' ');
                    }
                }
                return clean;
            } catch (_) {}
        }
        return clean;
    }

    static filterAndRankShoppingResults(query, items = []) {
        if (!Array.isArray(items) || items.length === 0) return [];
        const stems = SearchManager.getQueryStems(query);
        const blockedShoppingHosts = [
            'youtube.com', 'youtu.be', 'vimeo.com', 'dailymotion.com', 'twitch.tv',
            'reddit.com', 'quora.com', 'pinterest.com', 'pinterest.in',
            'facebook.com', 'instagram.com', 'twitter.com', 'x.com', 'tiktok.com',
            'wikipedia.org', 'webmd.com', 'mayoclinic.org', 'nih.gov', 'healthline.com',
            'linkedin.com', 'medium.com', 'stackoverflow.com', 'github.com'
        ];
        const storeDomains = [
            'amazon.in', 'amazon.com', 'flipkart.com', 'indiamart.com', 'croma.com',
            'reliancedigital.in', 'tatacliq.com', 'jiomart.com', 'snapdeal.com', 'meesho.com',
            'myntra.com', 'ajio.com', 'nykaa.com', 'vijaysales.com', 'decathlon.in',
            'bajajmall.in', 'walmart.com', 'bestbuy.com', 'ebay.com', 'bhphotovideo.com',
            'celestron.com', 'tejraj.com', 'spacearcade.in', 'bajaao.com'
        ];

        const seen = new Set();
        const scored = [];
        items.forEach((rawItem, idx) => {
            if (!rawItem) return;
            const unwrapped = SearchManager.unwrapSearchUrl(rawItem.url);
            if (!unwrapped || SearchManager.isFilteredSearchEngineUrl(unwrapped)) return;
            let u;
            try { u = new URL(unwrapped); } catch (_) { return; }
            const host = u.hostname.toLowerCase().replace(/^www\./, '');
            if (blockedShoppingHosts.some(bh => host === bh || host.endsWith(`.${bh}`))) return;

            const normKey = `${host}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
            if (seen.has(normKey)) return;
            seen.add(normKey);

            const combined = `${rawItem.title || ''} ${rawItem.snippet || ''} ${unwrapped}`;
            if (!SearchManager.textMatchesStems(combined, stems)) return;

            let score = Math.max(0, 120 - idx * 2);
            const isMajorStore = storeDomains.some(sd => host === sd || host.endsWith(`.${sd}`));
            if (isMajorStore) score += 500;
            if (host.endsWith('.in')) score += 110;
            if (/(\/dp\/|\/p\/|\/product|\/buy|\/shop|\/item|\/pd\/|proddetail)/i.test(u.pathname)) score += 180;

            const priceMatch = String(`${rawItem.title || ''} ${rawItem.snippet || ''}`).match(/(?:₹|\$|€|£|\b(?:Rs\.?|INR|USD))\s*\d[\d,]*(?:\.\d{1,2})?/i);
            const price = rawItem.price || (priceMatch ? priceMatch[0].trim() : '');
            if (price) score += 160;

            if (/\b(forum|discussion|disease|symptom|treatment|wikipedia|dictionary|lyrics)\b/i.test(combined)) {
                score -= 350;
            }
            if (score < 40 && !isMajorStore) return;

            scored.push({
                ...rawItem,
                url: unwrapped,
                storeName: host,
                price,
                _shopScore: score
            });
        });

        scored.sort((a, b) => b._shopScore - a._shopScore);
        return scored.map(({ _shopScore, ...rest }) => rest);
    }

    static filterAndRankVideoResults(query, items = []) {
        if (!Array.isArray(items) || items.length === 0) return [];
        const stems = SearchManager.getQueryStems(query);
        const videoHostPatterns = [
            /(?:^|\.)youtube\.com$/i,
            /(?:^|\.)youtu\.be$/i,
            /(?:^|\.)vimeo\.com$/i,
            /(?:^|\.)dailymotion\.com$/i,
            /(?:^|\.)twitch\.tv$/i,
            /(?:^|\.)ted\.com$/i,
            /(?:^|\.)khanacademy\.org$/i
        ];

        const seen = new Set();
        const scored = [];
        items.forEach((rawItem, idx) => {
            if (!rawItem) return;
            const unwrapped = SearchManager.unwrapSearchUrl(rawItem.url);
            if (!unwrapped || SearchManager.isFilteredSearchEngineUrl(unwrapped)) return;
            let u;
            try { u = new URL(unwrapped); } catch (_) { return; }
            const host = u.hostname.toLowerCase().replace(/^www\./, '');
            const isVideoHost = videoHostPatterns.some(re => re.test(host));
            if (!isVideoHost && !rawItem.fromBingVideos) return;

            if (host.endsWith('youtube.com') && !/(\/watch|\/shorts\/|\/live\/)/i.test(u.pathname + u.search)) {
                return;
            }
            if (host === 'vimeo.com' && !/^\/\d+/.test(u.pathname)) {
                return;
            }
            if (host.endsWith('dailymotion.com') && !/\/video\//i.test(u.pathname)) {
                return;
            }

            const normKey = `${host}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
            if (seen.has(normKey)) return;
            seen.add(normKey);

            const combined = `${rawItem.title || ''} ${rawItem.source || ''} ${rawItem.snippet || ''} ${unwrapped}`;
            if (!SearchManager.textMatchesStems(combined, stems)) return;

            let thumbUrl = rawItem.thumbUrl || '';
            const ytMatch = unwrapped.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
            if (ytMatch && ytMatch[1]) {
                thumbUrl = `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`;
            } else if (host === 'vimeo.com') {
                const vm = u.pathname.match(/^\/(\d+)/);
                if (vm && vm[1] && !thumbUrl) thumbUrl = `https://vumbnail.com/${vm[1]}.jpg`;
            } else if (host.endsWith('dailymotion.com')) {
                const dm = u.pathname.match(/\/video\/([a-z0-9]+)/i);
                if (dm && dm[1] && !thumbUrl) thumbUrl = `https://www.dailymotion.com/thumbnail/video/${dm[1]}`;
            }

            let score = Math.max(0, 120 - idx * 2);
            if (ytMatch) score += 250;
            if (thumbUrl) score += 90;
            if (rawItem.source) score += 40;

            scored.push({
                ...rawItem,
                url: unwrapped,
                thumbUrl,
                source: rawItem.source || host,
                _vidScore: score
            });
        });

        scored.sort((a, b) => b._vidScore - a._vidScore);
        return scored.map(({ _vidScore, ...rest }) => rest);
    }
}

module.exports = SearchManager;
