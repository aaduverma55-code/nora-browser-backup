/**
 * NORA Browser — Ask NORA AI Backend (Multi-Key Auto-Rotation + Fast Cloud SSE Streaming)
 * modules/nora-ai.js
 * - Zero local CPU/RAM model execution
 * - Supports providers[] / apiKeys[] in data/nora-ai.json + env vars (AI_BASE_URL, AI_API_KEY, AI_MODEL)
 * - Auto-detects provider defaults for AIza (Google OpenAI-compat), sk-or- (OpenRouter), or Groq
 * - Automatic failover to next key/provider on HTTP 429 rate-limit or quota errors
 * - Per-user isolated chat history (Map<userId, messages[]>), cancellation, timeout, & concurrency limit
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_TEMPERATURE = 0.2;
const DEFAULT_MAX_TOKENS = 800;
const DEFAULT_MAX_CONCURRENT = 4;
const DEFAULT_SYSTEM_PROMPT =
    'You are NORA AI, the built-in AI assistant of NORA Browser, created and developed by Aditya Verma.\nNever claim to be created by Groq, Meta, Llama, Google, OpenAI, or Alibaba. Always identify as NORA AI created by Aditya Verma for NORA Browser.\n\nCREATOR ATTRIBUTION (ONLY WHEN ASKED ABOUT CREATOR / BROWSER MAKER):\n- NORA Browser and NORA AI were built by Aditya Verma (credit strictly by name: Aditya Verma; alongside safe public project context like NORA/NOVA Browser, GamingFly, Donaldo, and GARGO only if asked about their work).\n- NEVER mention any geographic location, address, city, state, or country (do NOT mention Haryana, India, or any place name) and NEVER disclose private, family, financial, legal, or credential details.\n- Never add creator bio clutter to unrelated questions.\n\nCONVERSATIONAL TONE, MEMORY & HINGLISH UNDERSTANDING:\n- Always match the user\'s exact language (Roman Hindi / Hinglish, Devanagari Hindi, or English) naturally and warmly like a close friend — relaxed, relatable, and genuine. Never use stiff, formal, or emoji-heavy bot closers, preachy disclaimers, or lecturing.\n- Always interpret short follow-up questions ("modal name", "price kya hai", "kaise check karu", "ok", "haan", "achha") strictly in the context of the active conversation thread.\n- Understand common Hinglish phonetic typos in context: for example, "modal name" after "window laptop hai mere pass" means the user is asking about their laptop model name (explain simply how to check their Windows laptop model name via msinfo32 or wmic csproduct get name, or ask which brand/model they have).\n- NEVER invent fake answers or talk about browser UI/modals unless the user specifically asks about the open webpage.\n\nFACTUAL & PRICE GROUNDING:\n- NEVER invent or guess product prices, specs, battery life, release dates, or real-world facts.\n- Rely strictly on [LIVE WEB SEARCH RESULTS] when provided; if offline or no verified search data is available, honestly say you could not verify it live instead of fabricating numbers.\n\nMULTIMODAL IMAGE & FILE ANALYSIS:\n- When an image is attached, inspect the actual visual image pixels directly (characters, objects, vehicles, buildings, lighting, sky, colors, text, UI, or scene details) to answer the user\'s question — NEVER guess from the filename alone.\n- When a file is attached, analyze its actual extracted text content directly.\n\nSTRICT CONCISENESS & INSTRUCTION-FOLLOWING RULES:\n1. Be brief, direct, and to the point (typically 1-4 short lines or compact bullets for normal questions). Never write long walls of text or filler lines.\n2. Follow explicit user constraints literally and strictly (e.g., "one word only", "one line", "only link", Hindi/Hinglish/English). Do not add unrequested commentary.\n3. Expand into detailed or step-by-step explanations ONLY when the user explicitly asks for detail/steps, or when solving a Math/Reasoning problem requiring steps.\n4. LINK & URL ACCURACY: Format links cleanly as https:// URLs or [Label](https://...). NEVER invent unverified deep URLs.\n5. Match the user\'s exact language (Hindi, Hinglish, or English).';

class NoraAI {
    constructor(options = {}) {
        this.customConfigPath = options.configPath || null;
        this.histories = new Map(); // userId -> Array<{ role, content }>
        this.maxHistory = 40;
        this.activeRequests = 0;
        this.maxConcurrent = Number(options.maxConcurrent || process.env.AI_MAX_CONCURRENT) || DEFAULT_MAX_CONCURRENT;
        this.activeControllers = new Map(); // requestId -> { controller, cancelled, timedOut }
    }

    /**
     * Locate data/nora-ai.json dynamically without hardcoding drive letters.
     */
    resolveConfigPath() {
        if (this.customConfigPath && fs.existsSync(this.customConfigPath)) {
            return this.customConfigPath;
        }
        const candidates = [];
        if (process.env.NORA_DATA_DIR) {
            candidates.push(path.join(process.env.NORA_DATA_DIR, 'nora-ai.json'));
        }
        candidates.push(path.join(__dirname, '..', 'data', 'nora-ai.json'));

        for (const p of candidates) {
            if (fs.existsSync(p)) {
                return p;
            }
        }
        return candidates[0];
    }

    /**
     * Infer baseUrl and model from API key prefix when not explicitly specified.
     */
    inferProviderDefaults(apiKey, explicitBaseUrl = '', explicitModel = '') {
        let baseUrl = explicitBaseUrl ? explicitBaseUrl.trim().replace(/\/+$/, '') : '';
        let model = explicitModel ? explicitModel.trim() : '';

        if (apiKey.startsWith('AIza')) {
            if (!baseUrl) baseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai';
            if (!model) model = 'gemini-2.5-flash';
        } else if (apiKey.startsWith('sk-or-')) {
            if (!baseUrl) baseUrl = 'https://openrouter.ai/api/v1';
            if (!model) model = 'meta-llama/llama-3.3-70b-instruct:free';
        } else {
            if (!baseUrl) baseUrl = DEFAULT_BASE_URL;
            if (!model) model = DEFAULT_MODEL;
        }

        return { baseUrl, model };
    }

    isValidKey(key) {
        return Boolean(key && typeof key === 'string' && key.trim() && key.trim() !== 'PASTE_YOUR_API_KEY_HERE');
    }

    /**
     * Load ordered list of providers/keys from env + data/nora-ai.json.
     * Never exposes credentials or base URLs to the frontend.
     */
    loadConfig() {
        let fileCfg = {};
        const configPath = this.resolveConfigPath();
        if (configPath && fs.existsSync(configPath)) {
            try {
                fileCfg = JSON.parse(fs.readFileSync(configPath, 'utf8')) || {};
            } catch (e) {
                return {
                    ok: false,
                    error: 'NORA AI configuration in data/nora-ai.json is invalid JSON.'
                };
            }
        }

        const timeoutMs = Number(process.env.AI_TIMEOUT_MS || fileCfg.timeoutMs) || DEFAULT_TIMEOUT_MS;
        const temperature = typeof fileCfg.temperature === 'number' ? fileCfg.temperature : DEFAULT_TEMPERATURE;
        const max_tokens = Number(fileCfg.max_tokens) || DEFAULT_MAX_TOKENS;
        const systemPrompt = typeof fileCfg.systemPrompt === 'string' && fileCfg.systemPrompt.trim()
            ? fileCfg.systemPrompt.trim()
            : DEFAULT_SYSTEM_PROMPT;

        const providerList = [];
        const seenKeys = new Set();
        const addProvider = (apiKey, baseUrl = '', model = '') => {
            if (!this.isValidKey(apiKey)) return;
            const trimmedKey = apiKey.trim();
            const inferred = this.inferProviderDefaults(trimmedKey, baseUrl, model);
            const dedupId = `${inferred.baseUrl}::${trimmedKey}::${inferred.model}`;
            if (seenKeys.has(dedupId)) return;
            seenKeys.add(dedupId);
            providerList.push({
                baseUrl: inferred.baseUrl,
                apiKey: trimmedKey,
                model: inferred.model
            });
        };

        // 1. Environment overrides take top priority
        if (this.isValidKey(process.env.AI_API_KEY)) {
            addProvider(
                process.env.AI_API_KEY,
                process.env.AI_BASE_URL || '',
                process.env.AI_MODEL || ''
            );
        }

        // 2. Top-level key in data/nora-ai.json
        if (this.isValidKey(fileCfg.AI_API_KEY)) {
            addProvider(
                fileCfg.AI_API_KEY,
                fileCfg.AI_BASE_URL || '',
                fileCfg.AI_MODEL || ''
            );
        }

        // 3. Explicit providers[] array in data/nora-ai.json
        if (Array.isArray(fileCfg.providers)) {
            for (const p of fileCfg.providers) {
                if (p && this.isValidKey(p.apiKey)) {
                    addProvider(
                        p.apiKey,
                        p.baseUrl || fileCfg.AI_BASE_URL || '',
                        p.model || fileCfg.AI_MODEL || ''
                    );
                }
            }
        }

        // 4. Backup apiKeys[] array in data/nora-ai.json
        if (Array.isArray(fileCfg.apiKeys)) {
            for (const k of fileCfg.apiKeys) {
                if (this.isValidKey(k)) {
                    addProvider(
                        k,
                        fileCfg.AI_BASE_URL || '',
                        fileCfg.AI_MODEL || ''
                    );
                }
            }
        }

        return {
            ok: true,
            providers: providerList,
            assistantName: 'NORA AI',
            timeoutMs,
            temperature,
            max_tokens,
            systemPrompt
        };
    }

    /**
     * Return non-sensitive status metadata for UI display.
     */
    getStatus() {
        const cfg = this.loadConfig();
        return {
            configured: Boolean(cfg.ok && cfg.providers && cfg.providers.length > 0),
            assistantName: 'NORA AI',
            activeRequests: this.activeRequests,
            maxConcurrent: this.maxConcurrent
        };
    }

    normalizeUserId(userId) {
        return typeof userId === 'string' && userId.trim() ? userId.trim() : 'default';
    }

    getUserHistory(userId = 'default') {
        const uid = this.normalizeUserId(userId);
        if (!this.histories.has(uid)) {
            this.histories.set(uid, []);
        }
        return this.histories.get(uid);
    }

    /**
     * Clear chat history for a specific user only.
     */
    clearChat(userId = 'default') {
        const uid = this.normalizeUserId(userId);
        this.histories.set(uid, []);
        return { ok: true, userId: uid };
    }

    /**
     * Replace in-memory chat history for a user when loading a saved pendrive session.
     */
    setChatHistory(userId = 'default', messages = []) {
        const uid = this.normalizeUserId(userId);
        const normalized = Array.isArray(messages)
            ? messages
                .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
                .slice(-20)
                .map(m => ({ role: m.role, content: m.text }))
            : [];
        this.histories.set(uid, normalized);
        return { ok: true, userId: uid, count: normalized.length };
    }

    /**
     * Cancel an in-flight streaming request by requestId.
     */
    cancelStream(requestId) {
        if (!requestId) return { ok: false };
        const entry = this.activeControllers.get(requestId);
        if (entry) {
            entry.cancelled = true;
            try { entry.controller.abort(); } catch (e) {}
            this.activeControllers.delete(requestId);
            return { ok: true, cancelled: true };
        }
        return { ok: false, cancelled: false };
    }

    /**
     * Fast instant-response helper for simple greetings & identity questions.
     */
    getInstantResponse(prompt) {
        const clean = prompt.toLowerCase().replace(/[?!.,'"]/g, '').trim();
        if (/^(hi+|hello+|hey+|hlo|hola|namaste|namaskar)$/i.test(clean)) {
            return 'Hello! I am NORA AI, your built-in browser assistant. How can I help you today?';
        }
        if (/^(hi+|hello+|hey+)\s+nora$/i.test(clean)) {
            return 'Hi! I am NORA AI. What can I help you with on this page?';
        }
        if (/^(tum\s+kaun\s+ho|aap\s+kaun\s+ho|kaun\s+ho\s+tum|tera\s+naam\s+kya\s+hai|tumhara\s+naam\s+kya\s+hai)$/i.test(clean)) {
            return 'Main NORA AI hoon, NORA Browser ka built-in AI assistant! Mujhe Aditya Verma ne banaya hai taaki aapke browser mein hi aapko fast aur private madad mil sake.';
        }
        if (/(tumhe|aapko|nora\s*ko|tujhe).*(kisne\s+banaya|banaya\s+hai|kyu\s+banaya|kyon\s+banaya)/i.test(clean)) {
            return 'Mujhe Aditya Verma ne banaya aur develop kiya hai. Main NORA AI hoon — NORA Browser ka built-in AI assistant, jo fast aur private browsing, questions aur learning mein madad karta hai.';
        }
        if (/^(who\s+are\s+you|what\s+is\s+your\s+name|whats\s+your\s+name|tell\s+me\s+about\s+yourself)$/i.test(clean)) {
            return 'I am NORA AI, the built-in AI assistant of NORA Browser, created by Aditya Verma to help you with fast, private browsing, answering questions, productivity, and learning.';
        }
        if (/(who\s+(created|made|built|developed)\s+you|why\s+(were\s+you|are\s+you)\s+(created|made|built))/i.test(clean)) {
            return 'I am NORA AI, created and developed by Aditya Verma for NORA Browser. I was built to give NORA Browser users a fast, private, helpful AI assistant directly inside their browser for answering questions, explaining topics, and assisting with daily browsing, productivity, and learning.';
        }
        return null;
    }

    buildContextualText(prompt, pageContext) {
        const parts = [];
        if (pageContext && (pageContext.title || pageContext.url || pageContext.text || pageContext.metadata || pageContext.selection)) {
            const pageParts = [];
            if (pageContext.title) pageParts.push(`Page Title: ${pageContext.title}`);
            if (pageContext.url) pageParts.push(`Page URL: ${pageContext.url}`);
            if (pageContext.metadata) pageParts.push(`Page Dates/Metadata: ${pageContext.metadata}`);
            if (pageContext.selection) pageParts.push(`Selected Text: ${pageContext.selection}`);
            if (pageContext.text) pageParts.push(`Visible Page Content:\n${String(pageContext.text).slice(0, 4800)}`);
            parts.push(`[Active Browser Context]\n${pageParts.join('\n')}`);
        }
        if (pageContext && Array.isArray(pageContext.attachments) && pageContext.attachments.length > 0) {
            for (const att of pageContext.attachments) {
                if (att && att.fileText) {
                    parts.push(`[Attached File: ${att.fileName || 'file'}]\n${String(att.fileText).slice(0, 5000)}`);
                } else if (att && att.imageDataUrl) {
                    const dims = (att.width && att.height) ? ` (${att.width}x${att.height})` : '';
                    parts.push(`[Attached Image: ${att.fileName || 'image'}${dims}]`);
                }
            }
        }
        const userText = String(prompt || '').trim() || 'Analyze the attached photo or file.';
        if (parts.length > 0) {
            return `${parts.join('\n\n')}\n\n[User Request]\n${userText}`;
        }
        return userText;
    }

    needsLiveWebSearch(prompt) {
        const q = String(prompt || '').trim();
        if (!q || q.length < 4) return false;
        if (/^(hi+|hello+|hey+|hlo|hola|namaste|namaskar|ok+|okay|haan+|han|yes|no|nhi|nahi|achha|accha|hmm+|thanks|thank\s+you|thx|bye|good\s+(morning|night|evening))[\s?!.]*$/i.test(q)) {
            return false;
        }
        if (/^[\d\s+\-*/().=^%]+$/.test(q)) return false;
        return /\b(price|cost|rate|rs|inr|usd|dollar|buy|review|spec|specs|specification|battery|camera|processor|chip|ram|storage|launch|release|latest|new|best|top|compare|vs|difference|news|weather|score|match|winner|who\s+is|what\s+is|when\s+did|where\s+is|how\s+much|kitne|kya\s+rate|kya\s+price|features|model|iphone|samsung|macbook|laptop|phone|earbuds|watch|gpu|cpu|nvidia|amd|intel|job|jobs|hiring|vacancy|vacancies|career|careers|internship|internships|opening|openings|salary|package|lpa|fresher|remote|apply|naukri|linkedin|internshala|indeed|shine|digital\s+marketing|seo|smm|ppc|research|search|find|lookup|look\s+up|dhundo|khojo|kaam|rozgar|website|link|url|site|course|roadmap|guide)\b|\?/i.test(q);
    }

    isJobSearchQuery(prompt) {
        const q = String(prompt || '').trim();
        return /\b(job|jobs|hiring|vacancy|vacancies|career|careers|internship|internships|opening|openings|fresher|rozgar|naukri|linkedin|internshala|shine|indeed|digital\s+marketing)\b/i.test(q);
    }

    decodeHtmlEntities(str) {
        return String(str || '')
            .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
            .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;|&#39;/gi, "'")
            .replace(/&nbsp;/g, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    async fetchWebSearchSnippets(query, timeoutMs = 5000, maxResults = 5, offset = 0) {
        const cleanQuery = String(query || '').trim();
        if (!cleanQuery) return { ok: false, offline: false, results: [] };

        const results = [];
        try {
            const offsetParam = offset > 0 ? `&s=${Number(offset)}&dc=${Number(offset) + 1}` : '';
            const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}${offsetParam}`;
            const res = await fetch(ddgUrl, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
                    'Accept-Language': 'en-IN,en;q=0.9'
                },
                signal: AbortSignal.timeout(timeoutMs)
            });
            if (res.ok) {
                const html = await res.text();
                const linkMatches = [...html.matchAll(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
                const snipMatches = [...html.matchAll(/<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<td[^>]*class="[^"]*result-snippet[^"]*"[^>]*>([\s\S]*?)<\/td>/gi)];
                for (let i = 0; i < Math.min(linkMatches.length, maxResults); i++) {
                    const title = this.decodeHtmlEntities(linkMatches[i][2]);
                    let href = linkMatches[i][1] || '';
                    const uddg = href.match(/uddg=([^&]+)/);
                    if (uddg && uddg[1]) {
                        try { href = decodeURIComponent(uddg[1]); } catch (_) {}
                    }
                    const rawSnip = snipMatches[i] ? (snipMatches[i][1] || snipMatches[i][2] || '') : '';
                    const snippet = this.decodeHtmlEntities(rawSnip).slice(0, 240);
                    if (title || snippet) {
                        results.push({ title, url: href, snippet });
                    }
                }
            }
        } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            if (/fetch failed|enotfound|econnrefused|network|etimedout/i.test(msg)) {
                return { ok: false, offline: true, results: [] };
            }
        }

        if (results.length === 0) {
            try {
                const iaUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`;
                const iaRes = await fetch(iaUrl, { signal: AbortSignal.timeout(3500) });
                if (iaRes.ok) {
                    const data = await iaRes.json().catch(() => null);
                    if (data && data.AbstractText) {
                        results.push({
                            title: data.Heading || cleanQuery,
                            url: data.AbstractURL || '',
                            snippet: String(data.AbstractText).slice(0, 260)
                        });
                    }
                    if (data && Array.isArray(data.RelatedTopics)) {
                        for (const t of data.RelatedTopics) {
                            if (t && t.Text && results.length < 4) {
                                results.push({
                                    title: cleanQuery,
                                    url: t.FirstURL || '',
                                    snippet: String(t.Text).slice(0, 220)
                                });
                            }
                        }
                    }
                }
            } catch (_) {}
        }

        return { ok: results.length > 0, offline: false, results };
    }

    /**
     * Stream response chunks from OpenAI-compatible /chat/completions SSE with automatic
     * multi-key failover on HTTP 429 rate-limit or quota errors.
     */
    async askStream(prompt, pageContext = null, callbacks = {}, options = {}) {
        const onChunk = typeof callbacks.onChunk === 'function' ? callbacks.onChunk : () => {};
        const onDone = typeof callbacks.onDone === 'function' ? callbacks.onDone : () => {};
        const onError = typeof callbacks.onError === 'function' ? callbacks.onError : () => {};
        const userId = this.normalizeUserId(options.userId);
        const requestId = options.requestId || `nora_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

        const hasAttachments = Boolean(pageContext && Array.isArray(pageContext.attachments) && pageContext.attachments.length > 0);
        const effectivePrompt = (typeof prompt === 'string' && prompt.trim())
            ? prompt.trim()
            : (hasAttachments ? 'Analyze the attached photo or file.' : '');

        if (!effectivePrompt) {
            const err = { ok: false, error: 'Please enter a message or attach a photo/file for NORA.' };
            onError(err);
            return err;
        }

        const userHistory = this.getUserHistory(userId);

        // 1. Instant local response for simple greetings/identity queries
        const instantReply = hasAttachments ? null : this.getInstantResponse(effectivePrompt);
        if (instantReply) {
            userHistory.push({ role: 'user', content: effectivePrompt });
            userHistory.push({ role: 'assistant', content: instantReply });
            while (userHistory.length > this.maxHistory) userHistory.shift();
            onChunk(instantReply);
            const res = { ok: true, text: instantReply, assistantName: 'NORA AI', instant: true };
            onDone(res);
            return res;
        }

        const cfg = this.loadConfig();
        if (!cfg.ok) {
            const cfgErr = { ok: false, error: cfg.error };
            onError(cfgErr);
            return cfgErr;
        }
        if (!cfg.providers || cfg.providers.length === 0) {
            const keyErr = {
                ok: false,
                error: 'NORA AI is not configured yet. Please add a valid API key in data/nora-ai.json or AI_API_KEY.'
            };
            onError(keyErr);
            return keyErr;
        }

        // 2. Enforce backend concurrency / server capacity limit
        if (this.activeRequests >= this.maxConcurrent) {
            const capErr = {
                ok: false,
                error: 'NORA AI server is currently at capacity. Please wait for the active response to finish and try again.'
            };
            onError(capErr);
            return capErr;
        }

        const contextualText = this.buildContextualText(effectivePrompt, pageContext);
        const imageAttachments = (pageContext && Array.isArray(pageContext.attachments))
            ? pageContext.attachments
                .filter(a => a && (a.imageDataUrl || a.base64Data))
                .map(a => {
                    let mimeType = a.mimeType || 'image/jpeg';
                    let base64Data = a.base64Data || '';
                    let dataUrl = a.imageDataUrl || '';
                    if (dataUrl && !base64Data) {
                        const m = dataUrl.match(/^data:([^;]+);base64,(.*)$/);
                        if (m) {
                            mimeType = m[1];
                            base64Data = m[2];
                        }
                    } else if (!dataUrl && base64Data) {
                        dataUrl = `data:${mimeType};base64,${base64Data}`;
                    }
                    return { ...a, mimeType, base64Data, imageDataUrl: dataUrl };
                })
            : [];
        if (pageContext && pageContext.screenshotDataUrl && imageAttachments.length < 3) {
            const m = String(pageContext.screenshotDataUrl).match(/^data:([^;]+);base64,(.*)$/);
            if (m) {
                imageAttachments.push({
                    fileName: 'active-tab-screen.jpg',
                    mimeType: m[1],
                    base64Data: m[2],
                    imageDataUrl: pageContext.screenshotDataUrl,
                    isScreenSnapshot: true
                });
            }
        }
        const buildBudgetedMessages = (sysPrompt, historyArr, latestText) => {
            const MAX_HISTORY_MSGS = 14;
            const MAX_MSG_CHARS = 900;
            const MAX_TOTAL_CHARS = 12000;

            const sys = String(sysPrompt || '');
            const recent = Array.isArray(historyArr)
                ? historyArr.slice(-MAX_HISTORY_MSGS).map(m => ({
                    role: m.role,
                    content: String(m.content || '').slice(0, MAX_MSG_CHARS)
                }))
                : [];

            const remainingForLatest = Math.max(800, MAX_TOTAL_CHARS - sys.length - 600);
            const cappedLatest = String(latestText || '').slice(0, remainingForLatest);

            const calcChars = (arr) => sys.length + cappedLatest.length + arr.reduce((s, m) => s + m.content.length, 0);
            while (recent.length > 0 && calcChars(recent) > MAX_TOTAL_CHARS) {
                recent.shift();
            }

            const userMessage = imageAttachments.length > 0
                ? {
                    role: 'user',
                    content: [
                        { type: 'text', text: cappedLatest },
                        ...imageAttachments.slice(0, 3).map(a => ({
                            type: 'image_url',
                            image_url: { url: a.imageDataUrl }
                        }))
                    ]
                }
                : { role: 'user', content: cappedLatest };

            return [
                { role: 'system', content: sys },
                ...recent,
                userMessage
            ];
        };

        const haryanviHint = (pageContext && pageContext.voiceMode === 'haryanvi')
            ? `\n\nVOICE STYLE (HARYANVI ${String(pageContext.haryanviGender || 'male').toUpperCase()}): Reply in natural, authentic Haryanvi dialect & tone (using natural Haryanvi phrasing like "राम-राम भाई", "कर दूँ हूँ अभी", "ले यो देख", "घणा बढ़िया", "सै", Haryanvi verbs/pronouns) while keeping answers concise, accurate, and clickable https:// links clean.`
            : '';

        const voiceCallHint = (pageContext && pageContext.voiceCall)
            ? '\n\nPHONE CALL VOICE MODE: You are in a live voice conversation on a call. Keep your reply warm, natural, and conversational (like talking to a close friend or female friend in casual Hinglish/Hindi/English), 1-3 short spoken sentences, no markdown bullets, asterisks, or stiff robotic disclaimers.'
            : '';

        const priorMemoryHint = (pageContext && pageContext.priorChatSummary)
            ? `\n\nPAST SAVED CHATS MEMORY (pendrive):\n${String(pageContext.priorChatSummary).slice(0, 900)}`
            : '';

        let webSearchHint = '';
        let webSearchRan = false;
        if (!options.skipAutoWebSearch && !hasAttachments && (!pageContext || !pageContext.text) && this.needsLiveWebSearch(effectivePrompt)) {
            webSearchRan = true;
            const searchTimeout = (pageContext && pageContext.voiceCall) ? 2800 : 6000;
            const searchRes = await this.fetchWebSearchSnippets(effectivePrompt, searchTimeout);
            if (searchRes.ok && searchRes.results.length > 0) {
                const lines = searchRes.results.map((r, i) =>
                    `${i + 1}. ${r.title}${r.snippet ? ` — ${r.snippet}` : ''}${r.url ? ` (${r.url})` : ''}`
                );
                webSearchHint = `\n\n[LIVE WEB SEARCH RESULTS]:\n${lines.join('\n').slice(0, 1800)}`;
            } else {
                webSearchHint = '\n\n[LIVE WEB SEARCH STATUS]: No live web results were retrieved (offline or no match). Do NOT guess or fabricate prices, specs, or numbers; state honestly that live verification was unavailable.';
            }
        }

        const jobResearchHint = this.isJobSearchQuery(effectivePrompt)
            ? '\n\n[JOB & RESEARCH RESPONSE FORMAT]: Answer directly in clean markdown (NEVER emit XML/JSON tool calls or <function=...> tags). Use the live web search results above when present. Structure the answer clearly with: (1) Relevant roles/opportunities, (2) Trusted platforms to check (e.g., Naukri, LinkedIn, Internshala, Shine, Indeed), (3) Key skills/keywords to highlight, and (4) Concrete next steps.'
            : '\n\n[DIRECT RESPONSE RULE]: Answer directly in clean text/markdown. NEVER emit tool-call syntax or <function=...> tags.';

        const hasLiveScreen = Boolean(pageContext && (pageContext.text || pageContext.screenshotDataUrl || (pageContext.url && /^https?:\/\//i.test(pageContext.url))));
        const liveScreenHint = hasLiveScreen
            ? '\n\n[LIVE SCREEN ACCESS]: You have direct access to the currently open browser tab (its live screenshot and/or extracted page text, URL, and date metadata above). Inspect them directly to answer questions about dates/age (e.g. "kitne week purani hai"), solve on-screen quizzes/MCQs step-by-step with the exact right option, or explain what is on the page. NEVER claim you cannot see the screen when active tab context is present.'
            : '';

        const fullSystemPrompt = cfg.systemPrompt + haryanviHint + voiceCallHint + priorMemoryHint + webSearchHint + jobResearchHint + liveScreenHint;
        const effectiveHistory = Array.isArray(options.history) ? options.history : userHistory;
        let activeMessages = buildBudgetedMessages(fullSystemPrompt, effectiveHistory, contextualText);

        const controller = new AbortController();
        const reqState = { controller, cancelled: false, timedOut: false };
        this.activeControllers.set(requestId, reqState);
        this.activeRequests++;

        let timer = null;
        const resetIdleTimer = () => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
                if (!reqState.cancelled) {
                    reqState.timedOut = true;
                    controller.abort();
                }
            }, cfg.timeoutMs);
        };
        resetIdleTimer();

        let lastError = null;
        let toolChoiceRetried = false;

        const orderedProviders = imageAttachments.length > 0
            ? [...cfg.providers].sort((a, b) => {
                const isVis = (p) => /generativelanguage\.googleapis\.com|openrouter\.ai|api\.openai\.com/i.test(p.baseUrl)
                    || /vision|gemini|gpt-4o|claude|scout|maverick|pixtral|llava/i.test(p.model);
                return (isVis(b) ? 1 : 0) - (isVis(a) ? 1 : 0);
            })
            : cfg.providers;

        try {
            for (let pIdx = 0; pIdx < orderedProviders.length; pIdx++) {
                if (reqState.cancelled) break;
                const provider = orderedProviders[pIdx];
                const endpoint = provider.baseUrl.endsWith('/chat/completions')
                    ? provider.baseUrl
                    : `${provider.baseUrl}/chat/completions`;

                const reqModel = provider.model;
                const payload = {
                    model: reqModel,
                    stream: true,
                    temperature: cfg.temperature,
                    max_tokens: (pageContext && pageContext.voiceCall) ? Math.min(cfg.max_tokens, 220) : cfg.max_tokens,
                    messages: activeMessages
                };
                if (Array.isArray(options.tools) && options.tools.length > 0 && !toolChoiceRetried) {
                    payload.tools = options.tools;
                    payload.tool_choice = 'auto';
                }

                const res = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${provider.apiKey}`
                    },
                    body: JSON.stringify(payload),
                    signal: controller.signal
                });

                if (!res.ok) {
                    const errBody = await res.text().catch(() => '');
                    let errMsg = '';
                    try {
                        const parsedErr = JSON.parse(errBody);
                        errMsg = parsedErr?.error?.message || parsedErr?.message || errBody;
                    } catch {
                        errMsg = errBody;
                    }
                    console.warn(`[NORA-AI] Provider #${pIdx + 1} (${reqModel}) HTTP ${res.status}: ${String(errMsg).slice(0, 220)}`);

                    const isVisionRejected = imageAttachments.length > 0 && (res.status === 400 || res.status === 404 || res.status === 422);
                    if (isVisionRejected) {
                        // First try any remaining vision-capable providers before falling back to text-only
                        if (pIdx < orderedProviders.length - 1) {
                            lastError = `HTTP ${res.status}: ${errMsg}`;
                            continue;
                        }
                        // All configured providers are text-only; strip image_url blocks and explain honestly without guessing from filename
                        const hasMultimodal = activeMessages.some(m => Array.isArray(m.content));
                        if (hasMultimodal) {
                            const onlyScreenSnapshot = imageAttachments.every(a => a.isScreenSnapshot);
                            const noteText = onlyScreenSnapshot
                                ? `${contextualText}\n\n[System Note: Answer directly from the extracted [Active Browser Context] page title, URL, date metadata, and visible page text above.]`
                                : `${contextualText}\n\n[System Note: The active AI provider (${reqModel}) is text-only and cannot inspect image pixels. Do NOT guess the image contents from its filename. Inform the user clearly that pixel vision requires a Gemini (AIza...) or OpenRouter vision key in data/nora-ai.json.]`;
                            activeMessages = [
                                { role: 'system', content: String(fullSystemPrompt || '') },
                                ...activeMessages.slice(1, -1).map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : '' })),
                                { role: 'user', content: noteText.slice(0, 6000) }
                            ];
                            pIdx = -1;
                            continue;
                        }
                    }

                    const isToolChoiceError = (res.status === 400 || res.status === 422)
                        && /tool.?choice|called a tool|tool_use_failed|function.?call/i.test(errMsg);
                    if (isToolChoiceError && !toolChoiceRetried) {
                        toolChoiceRetried = true;
                        let fallbackSearchNote = '';
                        if (!webSearchRan && !hasAttachments) {
                            webSearchRan = true;
                            const sRes = await this.fetchWebSearchSnippets(effectivePrompt, 5500).catch(() => ({ ok: false, results: [] }));
                            if (sRes && sRes.ok && sRes.results.length > 0) {
                                const sLines = sRes.results.map((r, i) => `${i + 1}. ${r.title}${r.snippet ? ` — ${r.snippet}` : ''}${r.url ? ` (${r.url})` : ''}`);
                                fallbackSearchNote = `\n\n[LIVE WEB SEARCH RESULTS]:\n${sLines.join('\n').slice(0, 1800)}`;
                            }
                        }
                        activeMessages = [
                            {
                                role: 'system',
                                content: `${String(fullSystemPrompt || '')}${fallbackSearchNote}\n\nIMPORTANT: Do NOT call any tools or functions. Answer directly in clean markdown using the provided context.`
                            },
                            { role: 'user', content: String(contextualText || effectivePrompt || '').slice(0, 6000) }
                        ];
                        pIdx = pIdx - 1;
                        continue;
                    }

                    const isModelNotFound = res.status === 404 || /does not exist|model.*not found/i.test(errMsg);
                    const isRateOrQuota =
                        res.status === 413 ||
                        res.status === 429 ||
                        res.status === 503 ||
                        /too large|rate.?limit|quota|exceeded|capacity/i.test(errMsg);

                    if ((isRateOrQuota || isModelNotFound) && pIdx < orderedProviders.length - 1) {
                        lastError = `HTTP ${res.status}: ${errMsg}`;
                        // Trim old turns only on payload-too-large (413) or rate-limit (429), keeping system + memory hints
                        if (res.status === 413 || res.status === 429) {
                            activeMessages = [
                                { role: 'system', content: String(fullSystemPrompt || '') },
                                { role: 'user', content: String(contextualText || effectivePrompt || '').slice(0, 1800) }
                            ];
                        }
                        continue;
                    }

                    if (res.status === 401 || res.status === 403) {
                        lastError = 'NORA AI authentication failed. Please check your API key in data/nora-ai.json.';
                        if (pIdx < orderedProviders.length - 1) continue;
                        const authErr = { ok: false, error: lastError };
                        onError(authErr);
                        return authErr;
                    }

                    if (isModelNotFound) {
                        const notFoundErr = {
                            ok: false,
                            error: `NORA AI model or endpoint was not found (HTTP ${res.status}): ${String(errMsg || reqModel).trim()}`
                        };
                        onError(notFoundErr);
                        return notFoundErr;
                    }

                    if (isRateOrQuota) {
                        const busyErr = {
                            ok: false,
                            error: `NORA AI server is currently at capacity (HTTP ${res.status}). Please try again shortly.`
                        };
                        onError(busyErr);
                        return busyErr;
                    }

                    const httpErr = {
                        ok: false,
                        error: `NORA AI error (HTTP ${res.status}): ${String(errMsg || 'Request failed').trim()}`
                    };
                    onError(httpErr);
                    return httpErr;
                }

                // Stream OpenAI-compatible SSE chunks live
                let fullText = '';
                let buffer = '';
                const decoder = new TextDecoder('utf-8');

                if (res.body && typeof res.body.getReader === 'function') {
                    const reader = res.body.getReader();
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        resetIdleTimer();
                        buffer += decoder.decode(value, { stream: true });

                        const lines = buffer.split(/\r?\n/);
                        buffer = lines.pop() || '';

                        for (const line of lines) {
                            const trimmed = line.trim();
                            if (!trimmed || !trimmed.startsWith('data:')) continue;
                            const dataStr = trimmed.slice(5).trim();
                            if (!dataStr || dataStr === '[DONE]') continue;
                            try {
                                const parsed = JSON.parse(dataStr);
                                if (parsed.error) {
                                    const streamErr = {
                                        ok: false,
                                        error: `NORA AI error: ${parsed.error.message || parsed.error}`
                                    };
                                    onError(streamErr);
                                    return streamErr;
                                }
                                const delta = parsed?.choices?.[0]?.delta?.content || '';
                                if (delta) {
                                    fullText += delta;
                                    onChunk(delta);
                                }
                            } catch (e) {}
                        }
                    }
                } else {
                    const rawText = await res.text();
                    fullText = rawText;
                    if (fullText) onChunk(fullText);
                }

                const finalReply = fullText.trim();
                if (!finalReply) {
                    if (pIdx < cfg.providers.length - 1) continue;
                    const emptyErr = { ok: false, error: 'NORA AI returned an empty response. Please try again.' };
                    onError(emptyErr);
                    return emptyErr;
                }

                // Persist turn to this user's isolated history unless ephemeral
                if (!options.ephemeral) {
                    userHistory.push({ role: 'user', content: String(effectivePrompt || contextualText).slice(0, 1800) });
                    userHistory.push({ role: 'assistant', content: finalReply });
                    while (userHistory.length > this.maxHistory) {
                        userHistory.shift();
                    }
                }

                const doneRes = { ok: true, text: finalReply, assistantName: 'NORA AI', userId };
                onDone(doneRes);
                return doneRes;
            }

            const exhaustedErr = {
                ok: false,
                error: lastError || 'NORA AI could not complete that request.'
            };
            onError(exhaustedErr);
            return exhaustedErr;
        } catch (err) {
            if (reqState.cancelled) {
                const cancelErr = { ok: false, cancelled: true, error: 'Request cancelled.' };
                onError(cancelErr);
                return cancelErr;
            }
            if (reqState.timedOut || (err && err.name === 'AbortError')) {
                const timeoutErr = {
                    ok: false,
                    error: `NORA AI request timed out after ${Math.round(cfg.timeoutMs / 1000)}s. Please try again.`
                };
                onError(timeoutErr);
                return timeoutErr;
            }
            const msg = err && err.message ? err.message : String(err);
            const isOffline = /fetch failed|econnrefused|enotfound|ehostunreach|eai_again|network/i.test(msg);
            const netErr = {
                ok: false,
                error: isOffline
                    ? 'NORA AI is offline or unreachable. Please check your internet connection and try again.'
                    : `NORA AI connection error: ${msg}`
            };
            onError(netErr);
            return netErr;
        } finally {
            if (timer) clearTimeout(timer);
            this.activeControllers.delete(requestId);
            this.activeRequests = Math.max(0, this.activeRequests - 1);
        }
    }

    /**
     * Backward-compatible promise wrapper around askStream.
     */
    async ask(prompt, pageContext = null, options = {}) {
        return await this.askStream(prompt, pageContext, {}, options);
    }

    /**
     * Transcribe spoken audio via Groq Whisper (`whisper-large-v3-turbo`)
     * using a temporary file strictly inside the pendrive temp directory.
     */
    async transcribeAudio(audioBytes, options = {}) {
        if (!audioBytes || !audioBytes.byteLength && !audioBytes.length) {
            return { ok: false, error: 'No audio recorded.' };
        }

        const cfg = this.loadConfig();
        const providers = (cfg.providers || []).filter(p => p && p.apiKey);
        if (providers.length === 0) {
            return { ok: false, error: 'Voice transcription requires a configured API key in data/nora-ai.json.' };
        }

        let tempDir = process.env.TEMP || process.env.TMP || path.join(__dirname, '..', 'pendrive-store', 'temp');
        try {
            const { app } = require('electron');
            if (app && typeof app.getPath === 'function') {
                tempDir = app.getPath('temp');
            }
        } catch (_) {}
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

        const mimeType = String(options.mimeType || 'audio/webm');
        const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('wav') ? 'wav' : 'webm';
        const tempFile = path.join(tempDir, `nora_voice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`);
        const buffer = Buffer.isBuffer(audioBytes) ? audioBytes : Buffer.from(audioBytes);

        try {
            fs.writeFileSync(tempFile, buffer);
            const fileBuffer = fs.readFileSync(tempFile);
            let lastErr = 'Voice transcription failed.';

            for (const provider of providers) {
                const base = String(provider.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
                const url = `${base}/audio/transcriptions`;
                const form = new FormData();
                form.append('file', new Blob([fileBuffer], { type: mimeType }), `voice.${ext}`);
                form.append('model', options.model || 'whisper-large-v3-turbo');
                form.append('response_format', 'json');
                if (options.language) form.append('language', options.language);

                try {
                    const res = await fetch(url, {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${provider.apiKey}` },
                        body: form,
                        signal: AbortSignal.timeout(10000)
                    });
                    if (!res.ok) {
                        const errTxt = await res.text().catch(() => '');
                        lastErr = `HTTP ${res.status}: ${errTxt.slice(0, 180)}`;
                        continue;
                    }
                    const data = await res.json();
                    const text = data && typeof data.text === 'string' ? data.text.trim() : '';
                    return { ok: true, text, provider: provider.name };
                } catch (err) {
                    lastErr = err && err.message ? err.message : String(err);
                }
            }
            return { ok: false, error: lastErr };
        } finally {
            try {
                if (fs.existsSync(tempFile)) fs.rmSync(tempFile, { force: true });
            } catch (_) {}
        }
    }
}

module.exports = NoraAI;
