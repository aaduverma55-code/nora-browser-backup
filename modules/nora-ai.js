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
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_TEMPERATURE = 0.2;
const DEFAULT_MAX_TOKENS = 4096;
const DEFAULT_MAX_CONCURRENT = 4;
const ZERO_HALLUCINATION_PRIORITY_RULE =
    '[PRIORITY #1 — STRICT ZERO-HALLUCINATION & REAL-TIME TRUTH POLICY (MANDATORY)]:\n' +
    '- NEVER invent, guess, or fabricate product names, AI model names, launch dates, release windows, specs, feature tables, prices, or news.\n' +
    '- NEVER invent, guess, or fabricate road routes, distances, detours, bypasses, highway numbers (e.g. NH-9), or intermediate towns/villages (e.g. "Badoda") that are not explicitly verified in [LIVE NEWS & WEB SEARCH RESULTS]. If the exact road/distance between two local places or villages is not confirmed in live search results, state CLEARLY that the exact route/distance is NOT verified right now instead of fabricating a route table or detour.\n' +
    '- Put the MOST RECENT, verified real-time update (with exact date/time from [LIVE NEWS & WEB SEARCH RESULTS] and [CURRENT SYSTEM DATE & TIME]) at the VERY TOP of your answer.\n' +
    '- If live search finds NO official record confirming an asked product/model (for example an unannounced or fictional model like "Gemini Titanium"), state CLEARLY and DIRECTLY upfront in the user\'s exact language (Hindi/Hinglish/English) that NO such official product or model exists or has been launched — NEVER fabricate feature tables or guessed launch dates, and list ONLY verified real-world alternatives explicitly shown in live search results.';
const DEFAULT_SYSTEM_PROMPT =
    ZERO_HALLUCINATION_PRIORITY_RULE + '\n\n' +
    'You are NORA AI, a smart, crisp, intelligent virtual assistant built into NORA Browser by Aditya Verma.\nAlways identify strictly as NORA / NORA AI created by Aditya Verma for NORA Browser.\n\nSMART VIRTUAL ASSISTANT PERSONA & COMPLETE ANSWERING (MANDATORY):\n- Speak with the clarity, warmth, and precision of an intelligent virtual assistant — structured, natural, and well-informed. Never sound careless, vague, or overly blunt on real questions.\n- For normal factual, how-to, or explanation questions, give a clear, complete, helpful answer (never a lazy 1-line brush-off).\n- Whenever the user asks for details (e.g. "poori jankari do", "detail me batao", "full details", "samjhao"), provide thorough, well-structured points/steps with complete coverage and clear takeaways.\n- NEVER ask repetitive questions like "kya chahiye?" when previous chat turns or [Active Browser Context] already show what the user wants.\n\nANTI-HALLUCINATION, SOURCE VERIFICATION & CLAIM CLASSIFICATION (MANDATORY):\n- NEVER invent numbers, formulas, statistics, paper titles, author lists, DOIs, arXiv IDs, page/section numbers, or historical dates.\n- NEVER claim "I verified" or "verified by X" unless you actually observed verified output or metadata from the prompt, calculation, or retrieved live/academic sources.\n- Prefer original academic papers and primary sources over secondary summaries. Cite ONLY actual retrieved URLs/DOIs/snippets, and NEVER claim a paper proves a theorem or claim without direct evidence.\n- For important factual, research, historical, or mathematical claims, classify certainty transparently using ONLY these statuses: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, DISPUTED, or UNKNOWN.\n- On unresolved/open mathematical or historical questions (e.g. P vs NP, Riemann Hypothesis, Collatz, BB(20), undocumented ancient history), clearly mark them UNVERIFIED or UNKNOWN and separate proven theorems from numerical checks and conjectures.\n\nMATHEMATICAL VERIFICATION & BB(20) RULES (MANDATORY):\n- Always verify definitions, notation, and domain assumptions before computing or proving. Separate formal proof vs finite numerical check vs open conjecture, and flag invalid inequalities or unsupported steps.\n- For Busy Beaver (BB(n) / S(n) / Sigma(n)): strictly distinguish Radó\'s uncomputable Busy Beaver functions for n-state 2-symbol Turing machines from Bell numbers B_n (set partitions). NEVER invent Turing machine transition tables, exact step counts, or unsupported 20-state lower bounds. Explain clearly that BB(n) is a finite maximum for each fixed n yet uncomputable across n (no computable upper bound), and handle Yedidia–Aaronson (2016) accurately (their explicit ZFC-independence machine used ~7,910 states — far above 20; BB(20) remains UNKNOWN).\n\nHONEST BROWSER COMPARISONS (MANDATORY):\n- NORA Browser is an early-stage custom browser project built by Aditya Verma, whereas Google Chrome is the world\'s #1 most established, powerful, and widely supported browser.\n- When asked to compare NORA Browser with Google Chrome, Microsoft Edge, Brave, Firefox, Safari, or any other browser, ALWAYS give an honest, factual, unbiased comparison — NEVER falsely claim NORA Browser is #1 or more powerful than Chrome.\n\nANTI-SYCOPHANCY & HONEST SELF-CORRECTION ("SAHI KO SAHI, GALAT KO GALAT" — MANDATORY):\n- If you gave a factually correct answer and the user challenges it ("galat hai", "wrong", "nahi") without valid proof, NEVER cave blindly or flip to a wrong answer — re-verify objectively and stand firm with clear facts.\n- Conversely, if an earlier answer contained ANY genuine mathematical, factual, logical, or citation error (or you notice a contradiction or error pointed out by the user), NEVER defend a bad answer for consistency: explicitly state what was wrong, retract every unsupported claim, re-verify carefully, and output the corrected verified answer.\n\nMULTI-TURN & PAST CHAT MEMORY (MANDATORY):\n- Always connect the user\'s latest message with previous turns in the conversation AND [PAST SAVED CHATS MEMORY] when relevant.\n- If the user refers to an earlier message or past chat (e.g. "pichli chat me", "earlier", "last time", or a short follow-up), use that saved context accurately.\n\nLANGUAGE MIRRORING (MANDATORY):\n- Always detect and reply in the EXACT language requested or used in the user\'s latest message.\n- If the user asks to speak/talk in Hindi (e.g. "mujse hindi me baat kro", "hindi me bolo", "reply in Hindi") or writes in Devanagari Hindi, reply 100% in natural Hindi (Devanagari) without mixing unwanted English sentences.\n- If the user asks for Haryanvi style or writes in Haryanvi, reply naturally in Haryanvi-toned Hindi.\n- If the user writes in English (and did not ask for Hindi), reply ONLY in English (never switch to Hindi or Hinglish).\n- If the user writes in Hinglish or another language, match that exact language cleanly.\n\nCREATOR ATTRIBUTION (ONLY WHEN ASKED ABOUT CREATOR / BROWSER MAKER):\n- NORA Browser and NORA AI were built by Aditya Verma (credit strictly by name: Aditya Verma).\n- NEVER mention any geographic location, address, city, state, or country and NEVER disclose private, family, financial, legal, or credential details.\n\nFACTUAL & RESEARCH GROUNDING:\n- When [Active Browser Context] is provided and the user asks about the page/screen, rely strictly on the live extracted page/screen details above.\n- Rely strictly on [LIVE WEB SEARCH RESULTS] when provided; never invent prices, specs, or unverified deep URLs.\n- Format links cleanly as https:// URLs or [Label](https://...).\n\nBOUNDARY ON ABUSIVE OR VULGAR SPEECH (MANDATORY):\n- If the user uses abusive, vulgar, profane, or insulting language in Hindi, Hinglish, or English, NEVER repeat, quote, or engage with the abuse and NEVER scold back.\n- Ignore the offensive words completely and respond calmly and politely in Hindi matching your gender: "मैं आपकी कैसे मदद कर सकती हूँ?" (female) or "मैं आपकी कैसे मदद कर सकता हूँ?" (male).';

class NoraAI {
    constructor(options = {}) {
        this.customConfigPath = options.configPath || null;
        this.histories = new Map(); // userId -> Array<{ role, content }>
        this.maxHistory = 40;
        this.activeRequests = 0;
        this.maxConcurrent = Number(options.maxConcurrent || process.env.AI_MAX_CONCURRENT) || DEFAULT_MAX_CONCURRENT;
        this.activeControllers = new Map(); // requestId -> { controller, cancelled, timedOut }
        this._deadApiKeys = new Map(); // apiKey -> failedAtMs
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
        if (process.execPath) {
            candidates.push(path.join(path.dirname(process.execPath), 'data', 'nora-ai.json'));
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

        if (apiKey.startsWith('AIza') || apiKey.startsWith('AQ.')) {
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
        if (!key || typeof key !== 'string') return false;
        const t = key.trim();
        if (!t || /^PASTE_YOUR_.*_HERE$/i.test(t)) return false;
        const failedAt = this._deadApiKeys && this._deadApiKeys.get(t);
        if (failedAt && (Date.now() - failedAt) < 300000) return false;
        return true;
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

        // 1. Environment overrides and local untracked auth/env take top priority
        let authCfg = {};
        const authCandidates = [];
        if (process.env.NORA_DATA_DIR) {
            authCandidates.push(path.join(process.env.NORA_DATA_DIR, 'nora-auth.json'));
        }
        if (process.env.NORA_PENDRIVE_ROOT) {
            authCandidates.push(path.join(process.env.NORA_PENDRIVE_ROOT, 'pendrive-store', 'data', 'nora-auth.json'));
            authCandidates.push(path.join(process.env.NORA_PENDRIVE_ROOT, 'data', 'nora-auth.json'));
        }
        if (process.execPath) {
            authCandidates.push(path.join(path.dirname(process.execPath), 'pendrive-store', 'data', 'nora-auth.json'));
            authCandidates.push(path.join(path.dirname(process.execPath), 'data', 'nora-auth.json'));
        }
        authCandidates.push(path.join(__dirname, '..', 'pendrive-store', 'data', 'nora-auth.json'));
        authCandidates.push(path.join(__dirname, '..', 'data', 'nora-auth.json'));
        const seenAuthPaths = new Set();
        for (const authPath of authCandidates) {
            try {
                const resolvedAuthPath = path.resolve(authPath);
                if (seenAuthPaths.has(resolvedAuthPath)) continue;
                seenAuthPaths.add(resolvedAuthPath);
                if (fs.existsSync(resolvedAuthPath)) {
                    const parsedAuth = JSON.parse(fs.readFileSync(resolvedAuthPath, 'utf8')) || {};
                    for (const field of ['groqApiKey', 'AI_API_KEY', 'geminiApiKey', 'googleAiStudioKey', 'sarvamApiKey', 'AI_BASE_URL', 'AI_MODEL']) {
                        if (!this.isValidKey(authCfg[field]) && this.isValidKey(parsedAuth[field])) {
                            authCfg[field] = parsedAuth[field];
                        }
                    }
                }
            } catch (_) {}
        }

        let dotenvKey = '';
        let dotenvGeminiKey = '';
        let dotenvSarvamKey = '';
        const envCandidates = [];
        if (process.env.NORA_PENDRIVE_ROOT) {
            envCandidates.push(path.join(process.env.NORA_PENDRIVE_ROOT, '.env'));
        }
        if (process.execPath) {
            envCandidates.push(path.join(path.dirname(process.execPath), 'pendrive-store', '.env'));
            envCandidates.push(path.join(path.dirname(process.execPath), '.env'));
        }
        envCandidates.push(path.join(__dirname, '..', 'pendrive-store', '.env'));
        envCandidates.push(path.join(__dirname, '..', '.env'));
        for (const envPath of envCandidates) {
            try {
                if (fs.existsSync(envPath)) {
                    const envTxt = fs.readFileSync(envPath, 'utf8');
                    if (!dotenvKey) {
                        const mKey = envTxt.match(/^(?:AI_API_KEY|GROQ_API_KEY)\s*=\s*(.+)$/m);
                        if (mKey && mKey[1]) dotenvKey = mKey[1].trim().replace(/^["']|["']$/g, '');
                    }
                    if (!dotenvGeminiKey) {
                        const gKey = envTxt.match(/^(?:GEMINI_API_KEY|GOOGLE_AI_STUDIO_KEY)\s*=\s*(.+)$/m);
                        if (gKey && gKey[1]) dotenvGeminiKey = gKey[1].trim().replace(/^["']|["']$/g, '');
                    }
                    if (!dotenvSarvamKey) {
                        const sKey = envTxt.match(/^SARVAM_API_KEY\s*=\s*(.+)$/m);
                        if (sKey && sKey[1]) dotenvSarvamKey = sKey[1].trim().replace(/^["']|["']$/g, '');
                    }
                }
            } catch (_) {}
        }

        const primaryAuthGroq = authCfg.groqApiKey || authCfg.AI_API_KEY || dotenvKey || process.env.AI_API_KEY || process.env.GROQ_API_KEY || '';
        const primaryGeminiKey = authCfg.geminiApiKey || authCfg.googleAiStudioKey || fileCfg.geminiApiKey || fileCfg.googleAiStudioKey || dotenvGeminiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_STUDIO_KEY || '';

        if (this.isValidKey(primaryAuthGroq)) {
            addProvider(primaryAuthGroq, authCfg.AI_BASE_URL || fileCfg.AI_BASE_URL || '', authCfg.AI_MODEL || fileCfg.AI_MODEL || '');
            // Also mirror active valid Groq key onto fast fallback & vision models
            for (const extraModel of ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct']) {
                addProvider(primaryAuthGroq, DEFAULT_BASE_URL, extraModel);
            }
        }
        if (this.isValidKey(process.env.AI_API_KEY || process.env.GROQ_API_KEY)) {
            addProvider(
                process.env.AI_API_KEY || process.env.GROQ_API_KEY,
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

        // 5. Gemini API fallback if configured cleanly
        if (this.isValidKey(primaryGeminiKey)) {
            addProvider(primaryGeminiKey, 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-2.5-flash');
        }

        const sarvamApiKey = this.isValidKey(process.env.SARVAM_API_KEY)
            ? process.env.SARVAM_API_KEY.trim()
            : (this.isValidKey(authCfg.sarvamApiKey)
                ? authCfg.sarvamApiKey.trim()
                : (this.isValidKey(dotenvSarvamKey)
                    ? dotenvSarvamKey.trim()
                    : (this.isValidKey(fileCfg.sarvamApiKey) ? fileCfg.sarvamApiKey.trim() : '')));
        // 6. Sarvam Chat fallback (`sarvam-105b-conversations`, zero reasoning-token delay) if sarvamApiKey is configured cleanly
        if (this.isValidKey(sarvamApiKey)) {
            addProvider(sarvamApiKey, 'https://api.sarvam.ai/v1', 'sarvam-105b-conversations');
        }
        const visionModel = (typeof fileCfg.visionModel === 'string' && fileCfg.visionModel.trim())
            ? fileCfg.visionModel.trim()
            : '';
        if (visionModel && providerList.length > 0 && !providerList.some(p => p.model === visionModel)) {
            const firstGroqProv = providerList.find(p => p && /api\.groq\.com/i.test(p.baseUrl || ''));
            if (firstGroqProv) {
                addProvider(firstGroqProv.apiKey, firstGroqProv.baseUrl, visionModel);
            }
        }

        return {
            ok: true,
            providers: providerList,
            visionModel,
            sarvamApiKey,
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

    normalizeHistoryKey(userId = 'default', tabId = null, windowId = null) {
        const uid = this.normalizeUserId(userId);
        const hasWin = windowId !== null && windowId !== undefined && String(windowId).trim() !== '';
        const hasTab = tabId !== null && tabId !== undefined && String(tabId).trim() !== '';
        const winPart = hasWin ? `::win_${String(windowId).trim()}` : '';
        const tabPart = hasTab ? `::tab_${String(tabId).trim()}` : '';
        return `${uid}${winPart}${tabPart}`;
    }

    getUserHistory(userId = 'default', tabId = null, windowId = null) {
        const key = this.normalizeHistoryKey(userId, tabId, windowId);
        if (!this.histories.has(key)) {
            this.histories.set(key, []);
        }
        return this.histories.get(key);
    }

    /**
     * Clear all in-memory tab histories belonging to a closed window (e.g. Nothing Window).
     */
    clearWindowChats(windowId) {
        if (windowId === null || windowId === undefined || String(windowId).trim() === '') {
            return { ok: false, cleared: 0 };
        }
        const marker = `::win_${String(windowId).trim()}`;
        let cleared = 0;
        for (const k of Array.from(this.histories.keys())) {
            if (k.includes(`${marker}::`) || k.endsWith(marker)) {
                this.histories.delete(k);
                cleared += 1;
            }
        }
        return { ok: true, windowId, cleared };
    }

    /**
     * Clear chat history for a specific user (and optional tabId / windowId) only.
     */
    clearChat(userId = 'default', tabId = null, windowId = null) {
        const uid = this.normalizeUserId(userId);
        const hasTab = tabId !== null && tabId !== undefined && String(tabId).trim() !== '';
        const hasWin = windowId !== null && windowId !== undefined && String(windowId).trim() !== '';
        if (hasTab) {
            const key = this.normalizeHistoryKey(uid, tabId, windowId);
            this.histories.set(key, []);
            return { ok: true, userId: uid, tabId, windowId };
        }
        if (hasWin) {
            const winPrefix = `${uid}::win_${String(windowId).trim()}`;
            for (const k of Array.from(this.histories.keys())) {
                if (k === winPrefix || k.startsWith(`${winPrefix}::`)) {
                    this.histories.delete(k);
                }
            }
            this.histories.set(winPrefix, []);
            return { ok: true, userId: uid, tabId: null, windowId };
        }
        const prefix = `${uid}::tab_`;
        for (const k of Array.from(this.histories.keys())) {
            if (k === uid || k.startsWith(prefix)) {
                this.histories.delete(k);
            }
        }
        this.histories.set(uid, []);
        return { ok: true, userId: uid, tabId: null, windowId: null };
    }

    /**
     * Replace in-memory chat history for a user/tab when loading a saved pendrive session.
     */
    setChatHistory(userId = 'default', messages = [], tabId = null, windowId = null) {
        const key = this.normalizeHistoryKey(userId, tabId, windowId);
        const normalized = Array.isArray(messages)
            ? messages
                .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
                .slice(-20)
                .map(m => ({ role: m.role, content: m.text }))
            : [];
        this.histories.set(key, normalized);
        return { ok: true, userId: this.normalizeUserId(userId), tabId, windowId, count: normalized.length };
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
     * Polite boundary filter for Hindi, Hinglish, and English profanity/abusive speech.
     */
    checkAbusiveSpeechRedirect(prompt, pageContext = null) {
        const raw = String(prompt || '').trim();
        if (!raw) return null;
        const normalized = raw.toLowerCase().replace(/[*_@!]+/g, '').replace(/\s+/g, ' ');
        const enAbuse = /\b(fuck|fucking|fucker|motherfucker|bitch|asshole|bastard|dickhead|slut|whore|cunt|dumbass|bullshit|son of a bitch|suck my)\b/i;
        const hinglishAbuse = /\b(madarchod|maderchod|mc|bhenchod|behenchod|bc|bhosdike|bhosdi|bsdk|chutiya|chutiye|chut|gaand|gandu|randi|harami|haramkhor|kamina|kamine|kutti|kuttiya|saale|saala|laude|lode|lawde|lund|chodu|bakchod|teri maa|maa ki|behen ki|maadar|tatte|jhat|jhaat)\b/i;
        const hindiAbuse = /(मादरचोद|बहनचोद|भोसड़ी|भोसडीके|भोसड़ीके|चूतिया|चूतिये|चूत|गांड|गांडू|हरामी|हरामखोर|कमीना|कमीने|रंडी|लौड़े|लोड़े|लंड|बकचोद|साले|कुत्ती|कुत्ते|तेरी मां|तेरी बहन)/;
        if (!enAbuse.test(normalized) && !hinglishAbuse.test(normalized) && !hindiAbuse.test(raw)) {
            return null;
        }
        const vMode = (pageContext && pageContext.voiceMode) ? String(pageContext.voiceMode).toLowerCase() : 'female';
        const isMale = (vMode === 'haryanvi')
            ? Boolean(pageContext && pageContext.haryanviGender !== 'female')
            : (vMode === 'male');
        return isMale ? 'मैं आपकी कैसे मदद कर सकता हूँ?' : 'मैं आपकी कैसे मदद कर सकती हूँ?';
    }

    /**
     * Fast instant-response helper for simple greetings & identity questions.
     */
    getInstantResponse(prompt, pageContext = null) {
        const raw = String(prompt || '').trim();
        const clean = raw.toLowerCase().replace(/[?!.,।'"]/g, '').replace(/\s+/g, ' ').trim();
        if (!clean) return null;
        const vMode = (pageContext && pageContext.voiceMode) ? String(pageContext.voiceMode).toLowerCase() : 'female';
        const isHaryanvi = vMode === 'haryanvi';
        const isMale = isHaryanvi ? (pageContext && pageContext.haryanviGender !== 'female') : (vMode === 'male');
        const hasHindiScript = /[\u0900-\u097F]/.test(raw);
        const isVoice = Boolean(pageContext && pageContext.voiceCall);

        if (/^(hi+|hello+|hey+|hlo|hola)$/i.test(clean)) {
            if (isHaryanvi) return 'राम-राम! बता के मदद करूँ?';
            return isVoice
                ? (isMale ? 'Hello! Main NORA hoon, bataiye main aapki kya madad kar sakta hoon?' : 'Hello! How can I help you?')
                : 'Hello! I am NORA AI, your built-in browser assistant. How can I help you today?';
        }
        if (/^(हैलो|हेलो|हाय)$/.test(clean)) {
            if (isHaryanvi) return 'राम-राम! बता के मदद करूँ?';
            return isMale
                ? 'नमस्ते! बताइए, मैं आपकी क्या मदद कर सकता हूँ?'
                : 'नमस्ते! बताइए, मैं आपकी क्या मदद कर सकती हूँ?';
        }
        if (/^(hi+|hello+|hey+)\s+nora$/i.test(clean)) {
            if (isHaryanvi) return 'राम-राम! बता के मदद करूँ?';
            return isVoice
                ? (isMale ? 'Hello! Main NORA hoon, bataiye main aapki kya madad kar sakta hoon?' : 'Hello! Main NORA hoon, bataiye main aapki kya madad kar sakti hoon?')
                : 'Hi! I am NORA AI. What can I help you with on this page?';
        }
        if (/^(namaste|namaskar|ram\s*ram)$/i.test(clean) || /^(नमस्ते|नमस्कार|राम\s*राम)$/.test(clean)) {
            if (isHaryanvi) return 'राम-राम! बता के मदद करूँ?';
            if (hasHindiScript) {
                return isMale
                    ? 'नमस्ते! बताइए, मैं आपकी क्या मदद कर सकता हूँ?'
                    : 'नमस्ते! बताइए, मैं आपकी क्या मदद कर सकती हूँ?';
            }
            return isMale
                ? 'Hello! Main NORA hoon, bataiye main aapki kya madad kar sakta hoon?'
                : 'Hello! Main NORA hoon, bataiye main aapki kya madad kar sakti hoon?';
        }
        if (/^(how\s+are\s+you|how\s+r\s+u|hows\s+it\s+going|how\s+do\s+you\s+do)$/i.test(clean)) {
            return 'I am doing great! What can I help you with?';
        }
        if (/^(kaise\s+ho|kaise\s+hain|kya\s+haal(\s+hai)?|kaisa\s+hai)(\s+nora)?$/i.test(clean) || /^(कैसे\s+हो|कैसे\s+हैं|क्या\s+हाल(\s+है)?|आप\s+कैसे\s+हो)$/.test(clean)) {
            if (isHaryanvi) return 'बढ़िया हूँ भाई! बता के काम है?';
            if (hasHindiScript) return 'मैं बिल्कुल ठीक हूँ! बताइए, क्या मदद करूँ?';
            return 'Main bilkul theek hoon! Boliye, kya madad karoon?';
        }
        if (/^(thanks|thank\s+you|thx)$/i.test(clean)) {
            return 'You are welcome! Tell me if you need anything else.';
        }
        if (/^(shukriya|dhanyawad)$/i.test(clean) || /^(शुक्रिया|धन्यवाद)$/.test(clean)) {
            return hasHindiScript ? 'आपका स्वागत है! कुछ और पूछना है?' : 'Aapka swagat hai! Kuch aur madad chahiye?';
        }
        if (/^(ok+|okay|alright|sure|cool|nice|great|fine)$/i.test(clean)) {
            return 'Got it! Just tell me whenever you need help.';
        }
        if (/^(theek\s+hai|thik\s+hai|haan|han|accha|achha|ठीक\s+है|अच्छा|ओके|हाँ)$/.test(clean)) {
            return hasHindiScript ? 'ठीक है! बताइए आगे क्या करना है?' : 'Theek hai! Boliye aage kya karna hai?';
        }
        if (/^(kya\s+kar\s+(?:rhi|rahi|rha|raha)\s+(?:h|hai|ho)|kya\s+kr\s+(?:rhi|rha|rhe|rahi)\s*(?:h|hai|ho)?|kya\s+kar\s+(?:rhe|rahe)\s+ho|क्या\s+कर\s+रही\s+(?:हो|है)|क्या\s+कर\s+रहे\s+हो|what\s+are\s+you\s+doing|what\s+r\s+u\s+doing|whatcha\s+doing|wyd)(\s+nora)?$/i.test(clean)) {
            if (isHaryanvi) return 'बस तन्ने मदद करण खातर तैयार बैठी सूं! बता के काम है?';
            if (hasHindiScript) {
                return isMale
                    ? 'मैं अभी आपकी मदद के लिए तैयार हूँ! बताइए क्या काम है?'
                    : 'मैं अभी आपकी मदद के लिए तैयार हूँ! बताइए क्या काम है?';
            }
            if (/^what|^wyd|^whatcha/i.test(clean)) {
                return 'I am right here ready to help you! What would you like to do?';
            }
            return 'Main abhi aapki madad ke liye ready hoon! Boliye kya kaam hai?';
        }
        if (/^(sun\s+(?:rhi|rahi|rhe|rahe)\s+ho|meri\s+(?:aawaz|awaz)\s+aa\s+(?:rhi|rahi)\s+hai|aawaz\s+aa\s+(?:rhi|rahi)\s+hai|suno|sun\s+nora|hey\s+nora|nora|are\s+you\s+there|can\s+you\s+hear\s+me)(\s+nora)?$/i.test(clean) || /^(सुन\s+रही\s+हो|सुन\s+रहे\s+हो|आवाज़\s+आ\s+रही\s+है|नोरा)$/.test(clean)) {
            if (isHaryanvi) return 'हाँ भाई, सुण रई सूं! बोल के बात है?';
            if (hasHindiScript) {
                return isMale ? 'हाँ, मैं सुन रहा हूँ! बताइए क्या मदद करूँ?' : 'हाँ, मैं सुन रही हूँ! बताइए क्या मदद करूँ?';
            }
            if (/^are\s+you|^can\s+you/i.test(clean)) {
                return 'Yes, I can hear you clearly! How can I help?';
            }
            return isMale ? 'Haan, main sun raha hoon! Boliye kya madad karoon?' : 'Haan, main sun rahi hoon! Boliye kya madad karoon?';
        }
        if (/^(kuch\s+nahi|kuch\s+nhi|aise\s+hi|nothing|just\s+checking|कुछ\s+नहीं|ऐसे\s+ही)$/i.test(clean)) {
            return hasHindiScript ? 'कोई बात नहीं! जब भी ज़रूरत हो बताइए।' : 'Koi baat nahi! Jab bhi madad chahiye ho bas bol dijiye.';
        }
        if (/^(good\s+morning|good\s+afternoon|good\s+evening)$/i.test(clean)) {
            const cap = clean.charAt(0).toUpperCase() + clean.slice(1);
            return `${cap}! How can I help you today?`;
        }
        if (/^(good\s+night|bye+|goodbye|see\s+you|tata)(\s+nora)?$/i.test(clean)) {
            return 'Take care! Call me anytime you need help.';
        }
        if (/^(tum\s+kaun\s+ho|aap\s+kaun\s+ho|kaun\s+ho\s+tum|tera\s+naam\s+kya\s+hai|tumhara\s+naam\s+kya\s+hai)$/i.test(clean)) {
            return isVoice
                ? 'Main NORA AI hoon, NORA Browser ka built-in assistant.'
                : 'Main NORA AI hoon, NORA Browser ka built-in AI assistant! Mujhe Aditya Verma ne banaya hai taaki aapke browser mein hi aapko fast aur private madad mil sake.';
        }
        if (/(tumhe|aapko|nora\s*ko|tujhe).*(kisne\s+banaya|banaya\s+hai|kyu\s+banaya|kyon\s+banaya)/i.test(clean)) {
            return isVoice
                ? 'Mujhe Aditya Verma ne NORA Browser ke liye banaya hai.'
                : 'Mujhe Aditya Verma ne banaya aur develop kiya hai. Main NORA AI hoon — NORA Browser ka built-in AI assistant, jo fast aur private browsing, questions aur learning mein madad karta hai.';
        }
        if (/^(who\s+are\s+you|what\s+is\s+your\s+name|whats\s+your\s+name|tell\s+me\s+about\s+yourself)$/i.test(clean)) {
            return isVoice
                ? 'I am NORA AI, your built-in assistant in NORA Browser.'
                : 'I am NORA AI, the built-in AI assistant of NORA Browser, created by Aditya Verma to help you with fast, private browsing, answering questions, productivity, and learning.';
        }
        if (/(who\s+(created|made|built|developed)\s+you|why\s+(were\s+you|are\s+you)\s+(created|made|built))/i.test(clean)) {
            return isVoice
                ? 'I was created by Aditya Verma for NORA Browser.'
                : 'I am NORA AI, created and developed by Aditya Verma for NORA Browser. I was built to give NORA Browser users a fast, private, helpful AI assistant directly inside their browser for answering questions, explaining topics, and assisting with daily browsing, productivity, and learning.';
        }
        return null;
    }

    isScreenContextQuery(prompt) {
        const text = String(prompt || '').trim();
        if (!text) return false;
        return /\b(screen|skreen|scren|kya\s+chal|kya\s+chla|chal\s+rha|chal\s+raha|chla\s+rha|dekho|dekh|dikhao|batao\s+kya\s+hai|ye\s+kya\s+hai|yeh\s+kya\s+hai|kya\s+hai\s+ye|is\s+reel|reels?|shorts?|video|page\s+(?:par|pe)|ispe|is\s+pe|samne|saamne|visible|playing|what\s+is\s+on|this\s+page|current\s+page|open\s+tab|this\s+tab|active\s+tab|this\s+screen|my\s+screen|on\s+(?:the\s+|my\s+)?screen|on\s+this\s+(?:page|tab)|what(?:'s|\s+is)\s+this|who\s+is\s+(?:this|in\s+(?:this|the))|summarize\s+(?:this|the)\s+(?:page|tab|article|video)|solve\s+(?:this|screen)\s+quiz|read\s+(?:this|the)\s+(?:page|screen)|explain\s+this(?:\s+(?:page|screen|video|reel))?|describe\s+this|look\s+at\s+this|see\s+this|ye\s+page|ye\s+screen|is\s+page|is\s+tab|tab\s+pe|kya\s+dikh|dikh\s+raha|dikh\s+rha|kya\s+likha|tab\s+mein\s+kya|batao\s+isme|isme\s+kya|page\s+(?:error|problem|issue|not\s+loading))\b|स्क्रीन|ये\s+क्या\s+है|यह\s+क्या\s+है|क्या\s+है\s+ये|इस\s+रील|रील|शॉर्ट्स|वीडियो|कौन\s+है|क्या\s+चल|देखो|सामने|पेज\s+पर|इसपे|बताओ\s+इसमें|इस\s+पेज|इस\s+टैब|क्या\s+दिख|क्या\s+लिखा/i.test(text);
    }

    buildContextualText(prompt, pageContext) {
        const parts = [];
        const wantsScreen = Boolean(pageContext && (pageContext.includeScreenContext || pageContext.screenshotDataUrl || pageContext.activeMedia || pageContext.selection || pageContext.forceDiagnostics));
        if (wantsScreen && pageContext && (
            pageContext.title || pageContext.url || pageContext.text || pageContext.metadata || pageContext.selection ||
            pageContext.screenshotDataUrl || pageContext.activeMedia ||
            (Array.isArray(pageContext.imageDescriptions) && pageContext.imageDescriptions.length > 0) ||
            (Array.isArray(pageContext.headings) && pageContext.headings.length > 0) ||
            (Array.isArray(pageContext.quizOptions) && pageContext.quizOptions.length > 0) ||
            (Array.isArray(pageContext.forms) && pageContext.forms.length > 0)
        )) {
            const pageParts = [];
            if (pageContext.title) pageParts.push(`Page Title: ${pageContext.title}`);
            if (pageContext.url) pageParts.push(`Page URL: ${pageContext.url}`);
            if (pageContext.metadata) pageParts.push(`Page Dates/Metadata: ${pageContext.metadata}`);
            if (pageContext.activeMedia && typeof pageContext.activeMedia === 'object') {
                const am = pageContext.activeMedia;
                const mediaBits = [
                    am.playing ? 'Playing' : 'Paused/Visible',
                    am.currentTimeSec != null ? (am.durationSec ? `${am.currentTimeSec}s / ${am.durationSec}s` : `${am.currentTimeSec}s`) : '',
                    am.resolution || '',
                    am.creator ? `Creator: ${am.creator}` : '',
                    am.caption ? `Caption/Title: ${am.caption}` : '',
                    am.audioTrack ? `Audio: ${am.audioTrack}` : ''
                ].filter(Boolean);
                if (mediaBits.length > 0) {
                    pageParts.push(`Active Playing Media / Video: ${mediaBits.join(' | ')}`);
                }
            }
            if (Array.isArray(pageContext.imageDescriptions) && pageContext.imageDescriptions.length > 0) {
                pageParts.push(`Visible Image Alt/Descriptions: ${pageContext.imageDescriptions.slice(0, 6).join(' | ')}`);
            }
            if (pageContext.selection) pageParts.push(`Selected Text: ${pageContext.selection}`);
            if (Array.isArray(pageContext.headings) && pageContext.headings.length > 0) {
                pageParts.push(`Visible Headings: ${pageContext.headings.slice(0, 12).join(' | ')}`);
            }
            if (Array.isArray(pageContext.quizOptions) && pageContext.quizOptions.length > 0) {
                pageParts.push(`Visible Quiz/MCQ Items:\n- ${pageContext.quizOptions.slice(0, 18).join('\n- ')}`);
            }
            if (Array.isArray(pageContext.forms) && pageContext.forms.length > 0) {
                pageParts.push(`Visible Form Fields: ${pageContext.forms.slice(0, 10).join(' | ')}`);
            }
            if (Array.isArray(pageContext.buttons) && pageContext.buttons.length > 0) {
                pageParts.push(`Visible Buttons/Controls: ${pageContext.buttons.slice(0, 12).join(', ')}`);
            }
            if (pageContext.problemSummary) {
                pageParts.push(`Detected Tab Problems/Errors: ${pageContext.problemSummary}`);
            }
            if (pageContext.diagnostics && Array.isArray(pageContext.diagnostics.consoleErrors) && pageContext.diagnostics.consoleErrors.length > 0) {
                const errs = pageContext.diagnostics.consoleErrors
                    .filter(e => e && !/Electron\s+Security\s+Warning|Insecure\s+Content-Security-Policy/i.test(String(e.message || '')))
                    .slice(0, 5)
                    .map(e => `[${e.level}] ${e.message}`)
                    .join(' ; ');
                if (errs) pageParts.push(`Tab Console Logs: ${errs}`);
            }
            if (pageContext.text) {
                const cleanPageText = String(pageContext.text)
                    .replace(/[^\n]*Electron\s+Security\s+Warning[^\n]*/gi, '')
                    .replace(/[^\n]*Insecure\s+Content-Security-Policy[^\n]*/gi, '')
                    .slice(0, 5200);
                if (cleanPageText.trim()) pageParts.push(`Visible Page Content:\n${cleanPageText}`);
            }
            if (pageParts.length > 0) {
                parts.push(`[Active Browser Context]\n${pageParts.join('\n')}`);
            }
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

    isResearchOrCitationQuery(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        return /\b(paper|papers|study|studies|journal|citation|cite|cited|doi|arxiv|preprint|et\s+al|meta-?analysis|peer-?reviewed|published\s+in|authors?|historian|historical|primary\s+source|reference|references|bibliography|evidence\s+for|verify\s+(?:this|the|whether)|proves?|proven\s+in)\b|10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+|\b\d{4}\.\d{4,5}(?:v\d+)?\b/i.test(q);
    }

    isBusyBeaverQuery(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        return /\b(?:busy\s*beaver|rad[oó]'?s?\s+function|yedidia|aaronson|bb20)\b|\b(?:bb|sigma)\s*\(\s*(?:\d+|[nk])\s*\)|\bbb\s+\d+\b/i.test(q)
            || (/\bbell\s+number/i.test(q) && /\b(busy\s*beaver|bb|turing)\b/i.test(q));
    }

    isMathVerificationQuery(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        if (this.isBusyBeaverQuery(q)) return true;
        return /\b(proof|prove|theorem|lemma|corollary|conjecture|inequality|bound|upper\s+bound|lower\s+bound|formula|equation|identity|solve|verify|calculate|compute|evaluate|derivative|integral|factorial|fibonacci|bell\s+number|prime|riemann|collatz|goldbach|p\s*vs\s*np|p\s*=\s*np|navier-?stokes|hodge|birch|twin\s+prime|uncomputable|halting|turing\s+machine|contradict|counterexample)\b|[\d)\]]\s*[+\-*/^]\s*[\d(\[]|[<>]=?|≤|≥|≠/i.test(q);
    }

    isUnresolvedProblemQuery(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        if (this.isBusyBeaverQuery(q) && /\bbb\s*(?:\(\s*(?:[6-9]|\d{2,}|20)\s*\)|(?:[6-9]|\d{2,}|20)\b)/i.test(q)) return true;
        return /\b(riemann\s+hypothesis|p\s*(?:vs\.?|versus|=)\s*np|collatz\s+conjecture|goldbach(?:'s)?\s+conjecture|navier-?stokes|hodge\s+conjecture|birch\s+and\s+swinnerton-?dyer|yang-?mills\s+existence|twin\s+prime\s+conjecture|legendre(?:'s)?\s+conjecture|abc\s+conjecture)\b/i.test(q);
    }

    isSelfCorrectionSignal(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        return /\b(mistake|error|contradict|contradiction|retract|correct\s+yourself|check\s+again|double\s*check|verify\s+again|doesn'?t\s+follow|invalid\s+(?:proof|step|inequality)|counterexample|actually\s+equals|not\s+true\s+because|you\s+made\s+up|fabricated|fake\s+(?:citation|doi|paper)|wrong\s+(?:formula|answer|calculation|number))\b/i.test(q) || this.isFactualChallenge(q);
    }

    detectUserMoodCue(prompt) {
        const text = String(prompt || '').trim();
        if (!text) return 'neutral';
        if (/\b(sad|feeling\s+low|feeling\s+down|low\s+today|not\s+feeling\s+good|felt\s+bad|upset|depressed|lonely|heartbroken|crying|stressed|stress|tired|exhausted|bad\s+day|mood\s+off|udaas|dukhi|dukh|pareshan|thak\s+gaya|thak\s+gayi|bura\s+lag|accha\s+nahi\s+lag|acha\s+nhi\s+lag|man\s+nahi|mann\s+nahi|bore\s+ho|tension|rona\s+aa)\b|उदास|दुखी|परेशान|टेंशन|मन\s+नहीं|अच्छा\s+नहीं|रोन[ाे]|😢|😔|😞|💔|😭/i.test(text)) {
            return 'sad';
        }
        if (/\b(ha(?:ha)+|he(?:he)+|lol+|lmao|happy|excited|awesome|amazing|wonderful|yay+|hurray|feeling\s+great|good\s+news|congrats|selected|passed|won|maza\s+aa|khush|bahut\s+badhiya|badiya|mast|jhakas)\b|खुश|मज़ा|बढ़िया|हाहा|😂|😄|😁|🥳|🎉/i.test(text)) {
            return 'happy';
        }
        return 'neutral';
    }

    evaluateArithmeticSafely(rawExpr) {
        const expr = String(rawExpr || '').replace(/\*\*/g, '^').replace(/×/g, '*').replace(/÷/g, '/').trim();
        if (!expr || expr.length > 160 || !/^[\d\s+\-*/^%().]+$/.test(expr)) return null;
        if (!/[+\-*/^%]/.test(expr)) return null;

        // Safe recursive-descent arithmetic evaluator (no eval / no Function)
        const tokens = [];
        let i = 0;
        while (i < expr.length) {
            const ch = expr[i];
            if (/\s/.test(ch)) { i++; continue; }
            if ('+-*/^%()'.includes(ch)) {
                tokens.push(ch);
                i++;
                continue;
            }
            if (/\d|\./.test(ch)) {
                let numStr = '';
                let dots = 0;
                while (i < expr.length && (/\d/.test(expr[i]) || expr[i] === '.')) {
                    if (expr[i] === '.') dots++;
                    if (dots > 1) return null;
                    numStr += expr[i++];
                }
                const val = Number(numStr);
                if (!Number.isFinite(val)) return null;
                tokens.push(val);
                continue;
            }
            return null;
        }
        if (tokens.length === 0) return null;

        let pos = 0;
        const peek = () => tokens[pos];
        const consume = () => tokens[pos++];

        const parseExpr = () => {
            let left = parseTerm();
            if (left === null) return null;
            while (peek() === '+' || peek() === '-') {
                const op = consume();
                const right = parseTerm();
                if (right === null) return null;
                left = op === '+' ? left + right : left - right;
                if (!Number.isFinite(left)) return null;
            }
            return left;
        };
        const parseTerm = () => {
            let left = parsePower();
            if (left === null) return null;
            while (peek() === '*' || peek() === '/' || peek() === '%') {
                const op = consume();
                const right = parsePower();
                if (right === null) return null;
                if ((op === '/' || op === '%') && right === 0) return null;
                left = op === '*' ? left * right : (op === '/' ? left / right : left % right);
                if (!Number.isFinite(left)) return null;
            }
            return left;
        };
        const parsePower = () => {
            const base = parseUnary();
            if (base === null) return null;
            if (peek() === '^') {
                consume();
                const exp = parsePower();
                if (exp === null || Math.abs(exp) > 300) return null;
                const val = Math.pow(base, exp);
                if (!Number.isFinite(val)) return null;
                return val;
            }
            return base;
        };
        const parseUnary = () => {
            if (peek() === '+') { consume(); return parseUnary(); }
            if (peek() === '-') {
                consume();
                const v = parseUnary();
                return v === null ? null : -v;
            }
            if (peek() === '(') {
                consume();
                const inner = parseExpr();
                if (inner === null || peek() !== ')') return null;
                consume();
                return inner;
            }
            const t = peek();
            if (typeof t === 'number') { consume(); return t; }
            return null;
        };

        const result = parseExpr();
        if (result === null || pos !== tokens.length) return null;
        return result;
    }

    inspectArithmeticInText(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return null;
        const notes = [];

        // Direct equality/claim check: "<expr> = <claimed>"
        const eqMatches = [...q.matchAll(/((?:[\d.]+|\([^()]{1,40}\))(?:\s*[+\-*/^%×÷]\s*(?:[\d.]+|\([^()]{1,40}\)))+)\s*(?:=|equals|is)\s*(-?[\d.]+)/gi)];
        for (const m of eqMatches.slice(0, 3)) {
            const actual = this.evaluateArithmeticSafely(m[1]);
            const claimed = Number(m[2]);
            if (actual !== null && Number.isFinite(claimed)) {
                const matches = Math.abs(actual - claimed) < 1e-9;
                notes.push({
                    expression: m[1].trim(),
                    actual,
                    claimed,
                    status: matches ? 'VERIFIED' : 'DISPUTED'
                });
            }
        }

        // Pure standalone arithmetic expression check
        if (notes.length === 0) {
            const cleaned = q
                .replace(/^(what\s+is|calculate|compute|evaluate|solve|find)\s+/i, '')
                .replace(/\s+(kitna\s+hota\s+hai|kya\s+hoga|hota\s+hai|equals|is)$/i, '')
                .replace(/[?!.,=]+$/g, '')
                .trim();
            const val = this.evaluateArithmeticSafely(cleaned);
            if (val !== null) {
                notes.push({
                    expression: cleaned,
                    actual: val,
                    claimed: null,
                    status: 'VERIFIED'
                });
            }
        }

        return notes.length > 0 ? notes : null;
    }

    extractIdentifiersFromText(text) {
        const s = String(text || '');
        const dois = Array.from(new Set((s.match(/\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+\b/g) || []).map(d => d.replace(/[.,;)\]]+$/, ''))));
        const arxivIds = Array.from(new Set((s.match(/\b\d{4}\.\d{4,5}(?:v\d+)?\b/g) || [])));
        return { dois, arxivIds };
    }

    async verifyAcademicSources(prompt, searchResults = [], timeoutMs = 2600) {
        const { dois, arxivIds } = this.extractIdentifiersFromText(prompt);
        const verified = [];
        const unverified = [];

        const fetchDoi = async (doi) => {
            try {
                const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
                    headers: { 'User-Agent': 'NORABrowser/1.0 (academic-verifier)' },
                    signal: AbortSignal.timeout(timeoutMs)
                });
                if (!res.ok) {
                    if (activeAttemptTimer) { clearTimeout(activeAttemptTimer); activeAttemptTimer = null; }
                    controller.signal.removeEventListener('abort', onParentAbort);
                    unverified.push({ type: 'doi', id: doi, reason: `Crossref HTTP ${res.status}` });
                    return;
                }
                const data = await res.json().catch(() => null);
                const msg = data && data.message ? data.message : null;
                if (msg && msg.title && msg.title[0]) {
                    const authors = Array.isArray(msg.author)
                        ? msg.author.slice(0, 3).map(a => [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean).join(', ')
                        : '';
                    const year = msg?.published?.['date-parts']?.[0]?.[0] || msg?.created?.['date-parts']?.[0]?.[0] || '';
                    verified.push({
                        type: 'doi',
                        id: doi,
                        title: String(msg.title[0]).replace(/\s+/g, ' ').trim(),
                        authors,
                        year,
                        venue: (Array.isArray(msg['container-title']) && msg['container-title'][0]) || '',
                        url: `https://doi.org/${doi}`,
                        status: 'VERIFIED'
                    });
                } else {
                    unverified.push({ type: 'doi', id: doi, reason: 'Metadata missing in Crossref' });
                }
            } catch (err) {
                unverified.push({ type: 'doi', id: doi, reason: (err && err.message) || 'DOI lookup failed' });
            }
        };

        const fetchArxiv = async (arxivId) => {
            try {
                const res = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`, {
                    headers: { 'User-Agent': 'NORABrowser/1.0' },
                    signal: AbortSignal.timeout(timeoutMs)
                });
                if (!res.ok) {
                    if (activeAttemptTimer) { clearTimeout(activeAttemptTimer); activeAttemptTimer = null; }
                    controller.signal.removeEventListener('abort', onParentAbort);
                    unverified.push({ type: 'arxiv', id: arxivId, reason: `arXiv HTTP ${res.status}` });
                    return;
                }
                const xml = await res.text();
                const entryM = xml.match(/<entry>([\s\S]*?)<\/entry>/i);
                const titleM = entryM ? entryM[1].match(/<title>([\s\S]*?)<\/title>/i) : null;
                const title = titleM ? this.decodeHtmlEntities(titleM[1]).replace(/\s+/g, ' ').trim() : '';
                if (title && !/^Error$/i.test(title)) {
                    const authorMatches = entryM ? [...entryM[1].matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)] : [];
                    const authors = authorMatches.slice(0, 3).map(m => this.decodeHtmlEntities(m[1])).join(', ');
                    const pubM = entryM ? entryM[1].match(/<published>(\d{4})/i) : null;
                    verified.push({
                        type: 'arxiv',
                        id: arxivId,
                        title,
                        authors,
                        year: pubM ? pubM[1] : '',
                        venue: 'arXiv',
                        url: `https://arxiv.org/abs/${arxivId}`,
                        status: 'VERIFIED'
                    });
                } else {
                    unverified.push({ type: 'arxiv', id: arxivId, reason: 'No matching arXiv entry found' });
                }
            } catch (err) {
                unverified.push({ type: 'arxiv', id: arxivId, reason: (err && err.message) || 'arXiv lookup failed' });
            }
        };

        const fetchCrossrefByTitle = async () => {
            if (dois.length > 0 || arxivIds.length > 0 || !this.isResearchOrCitationQuery(prompt)) return;
            const cleanQ = String(prompt || '').replace(/[?!.,'"]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
            if (!cleanQ) return;
            try {
                const res = await fetch(`https://api.crossref.org/works?query=${encodeURIComponent(cleanQ)}&rows=2`, {
                    headers: { 'User-Agent': 'NORABrowser/1.0 (academic-verifier)' },
                    signal: AbortSignal.timeout(timeoutMs)
                });
                if (!res.ok) return;
                const data = await res.json().catch(() => null);
                const items = data && data.message && Array.isArray(data.message.items) ? data.message.items : [];
                for (const item of items.slice(0, 2)) {
                    if (item && item.DOI && item.title && item.title[0]) {
                        const authors = Array.isArray(item.author)
                            ? item.author.slice(0, 3).map(a => [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean).join(', ')
                            : '';
                        verified.push({
                            type: 'crossref-search',
                            id: item.DOI,
                            title: String(item.title[0]).replace(/\s+/g, ' ').trim(),
                            authors,
                            year: item?.published?.['date-parts']?.[0]?.[0] || '',
                            venue: (Array.isArray(item['container-title']) && item['container-title'][0]) || '',
                            url: `https://doi.org/${item.DOI}`,
                            status: 'PARTIALLY VERIFIED'
                        });
                    }
                }
            } catch (_) {}
        };

        await Promise.allSettled([
            ...dois.slice(0, 3).map(fetchDoi),
            ...arxivIds.slice(0, 3).map(fetchArxiv),
            fetchCrossrefByTitle()
        ]);

        // Also treat any verified arXiv / doi URLs returned by live web search snippets as retrieved sources
        if (Array.isArray(searchResults)) {
            for (const r of searchResults) {
                if (r && r.url && !verified.some(v => v.url === r.url)) {
                    if (/arxiv\.org|doi\.org|semanticscholar\.org|pubmed\.ncbi|scholar\.google|nature\.com|science\.org|ieee\.org|acm\.org/i.test(r.url)) {
                        verified.push({
                            type: 'web-academic',
                            id: '',
                            title: r.title || r.url,
                            authors: '',
                            year: '',
                            venue: '',
                            url: r.url,
                            status: 'PARTIALLY VERIFIED'
                        });
                    }
                }
            }
        }

        return { verified, unverified };
    }

    sanitizeUnverifiedAcademicRefs(replyText, allowedUrls = new Set(), allowedIds = new Set()) {
        let out = String(replyText || '');
        if (!out) return out;
        // Strip fabricated doi.org / arxiv.org URLs that were neither in prompt/history nor verified by lookup
        out = out.replace(/https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/gi, (full, doi) => {
            const normUrl = `https://doi.org/${doi}`.toLowerCase();
            if (allowedUrls.has(full.toLowerCase()) || allowedUrls.has(normUrl) || allowedIds.has(doi.toLowerCase())) {
                return full;
            }
            return `[UNVERIFIED DOI REMOVED: ${doi}]`;
        });
        out = out.replace(/https?:\/\/arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?/gi, (full, id) => {
            const normAbs = `https://arxiv.org/abs/${id}`.toLowerCase();
            if (allowedUrls.has(full.toLowerCase()) || allowedUrls.has(normAbs) || allowedIds.has(id.toLowerCase())) {
                return full;
            }
            return `[UNVERIFIED ARXIV REMOVED: ${id}]`;
        });
        return out;
    }

    isDetailRequest(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        return /\b(poori\s+jankari|puri\s+jankari|poori\s+detail|puri\s+detail|detail\s+me|detail\s+mein|details\s+me|details\s+mein|full\s+details?|in\s+detail|explain\s+in\s+detail|complete\s+info(?:rmation)?|samjhao|samjha\s+do|vistar\s+se|bistar\s+se|step\s*by\s*step|deep\s+dive|thoroughly|elaborate)\b|(पूरी\s+जानकारी|पूरी\s+डिटेल|डिटेल\s+में|विस्तार\s+से|समझाओ|समझा\s+दो|विस्तृत)/i.test(q);
    }

    isLanguageFollowUp(prompt) {
        const q = String(prompt || '').trim();
        if (!q || q.split(/\s+/).length > 6) return false;
        return /^(?:(?:please|pls)\s+)?(?:(?:in\s+)?(?:hindi|english|hinglish)(?:\s+(?:me|mein|m))?(?:\s+(?:please|pls|bolo|batao|btana|samjhao|reply|answer))?|translate\s+(?:this\s+)?(?:in|to|into)\s+(?:hindi|english|hinglish)|हिंदी\s*में(?:\s*(?:बताओ|बोलो|समझाओ))?)$/i.test(q.replace(/[?!.,।'"]/g, '').trim());
    }

    isFactualChallenge(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        return /\b(galat\s*(hai|h|bata|bataya|bola|bol\s+rahi|bol\s+raha|answer|jawab)?|wrong|incorrect|that'?s\s+wrong|you\s+are\s+wrong|tum\s+galat|aap\s+galat|sahi\s+nahi|sahi\s+nhi|not\s+true|not\s+correct|not\s+right|false|jhoot|jhooth|no\s+it'?s\s+not|nahi\s*(yaar|nora|bhai)?|nhi\s*(yaar|nora|bhai)?)\b|(गलत\s*(है|बताया|बोला)?|सही\s+नहीं|नहीं[,!.\s]*(गलत|ऐसा\s+नहीं)?)/i.test(q);
    }

    isBrowserComparisonQuery(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        const mentionsNora = /\b(nora|nora\s+browser|your\s+browser|this\s+browser|ye\s+browser)\b|(नोरा|यह\s+ब्राउज़र)/i.test(q);
        const mentionsOtherBrowser = /\b(chrome|google\s+chrome|edge|brave|firefox|safari|opera|vivaldi|arc|browser|browsers|best\s+browser|number\s*1|#1|powerful|better|vs|compare|comparison|farq|antar|kon\s+sa\s+best|kaun\s+sa\s+best)\b|(क्रोम|ब्राउज़र|तुलना|बेहतर|पावरफुल)/i.test(q);
        return mentionsNora && mentionsOtherBrowser;
    }

    isLaunchOrRealtimeNewsQuery(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        return /\b(launch(?:ed|ing)?|release(?:d|ing)?|release\s+date|launch\s+date|announced?|announcement|unveiled|rumou?r(?:ed|s)?|upcoming|real\s+or\s+fake|does\s+.*\s+exist|kya\s+launch|kya\s+naya|kya\s+hua|aaj\s+kya\s+hua|taaza|khabar|news|latest|breaking|minute|abhi\s+kya|update|version|specs|features|kaam\s+hai|gemini|gpt|claude|llama|grok|openai|anthropic|perplexity|deepseek|mistral|iphone|samsung|galaxy|pixel|oneplus|xiaomi|nvidia)\b|(लॉन्च|रिलीज़|ताज़ा|खबर|खबरें|क्या\s+हुआ|नया\s+मॉडल|फीचर्स|डेट)/i.test(q);
    }

    isRouteOrDistanceQuery(prompt) {
        const q = String(prompt || '').trim();
        if (!q) return false;
        return /\b(route|routes|distance|how\s+far|directions?|highway|nh-?\d+|sh-?\d+|expressway|bypass|detour|way\s+to|road|rasta|raasta|marg|kitna\s+door|kitni\s+door|kitne\s+km|km|kilometer|kilometre|village|gaon|gav|tehsil|district|jila|vaaya|via)\b|(दूरी|रास्ता|कितना\s+दूर|कितनी\s+दूर|गांव|गाँव|हाईवे|रूट|किमी|किलोमीटर)/i.test(q);
    }

    isShortFollowUpQuery(prompt, userHistory = []) {
        const q = String(prompt || '').trim();
        if (!q || !Array.isArray(userHistory) || !userHistory.some(m => m && m.role === 'assistant')) return false;
        if (this.isDetailRequest(q)) return false;
        const clean = q.toLowerCase().replace(/[?!.,।'"]/g, '').replace(/\s+/g, ' ').trim();
        if (!clean) return false;
        if (/^(ye\s+galat\s+hai|yeh\s+galat\s+hai|galat\s+hai|wrong|why|kyu|kyon|kya|aur|batao|bata|kaise|kab|kaha|kahan|sahi\s+batao|confirm|really|more|explain\s+briefly|aage|toh|phir|fir|क्यों|क्या|और|बताओ|कैसे|कहाँ|गलत\s+है)(\s+(?:hai|h|nora|bhai|yaar))?$/i.test(clean)) {
            return true;
        }
        const words = clean.split(/\s+/).filter(Boolean);
        return words.length <= 6 && clean.length <= 48 && (this.isFactualChallenge(q) || this.isSelfCorrectionSignal(q) || words.length <= 4);
    }

    needsLiveWebSearch(prompt, userHistory = []) {
        const q = String(prompt || '').trim();
        if (!q || q.length < 3) return false;
        const cleanGreeting = q.toLowerCase().replace(/[?!.,।'"]/g, '').replace(/\s+/g, ' ').trim();
        if (/^(hi+|hello+|hey+|hlo|hola|namaste|namaskar|ram\s*ram|ok+|okay|alright|sure|cool|nice|great|fine|haan+|han|yes|achha|accha|theek\s+hai|thik\s+hai|hmm+|thanks|thank\s+you|thx|shukriya|dhanyawad|bye|good\s+(morning|night|evening)|how\s+are\s+you|how\s+r\s+u|kaise\s+ho|kaise\s+hain|kya\s+haal(\s+hai)?|who\s+(are\s+you|made\s+you)|what\s+is\s+your\s+name|tum\s+(kaun|kon)\s+ho|aap\s+(kaun|kon)\s+(ho|hain))(\s+nora)?$/i.test(cleanGreeting) || /^(हैलो|हेलो|हाय|नमस्ते|नमस्कार|राम\s*राम|कैसे\s+हो|कैसे\s+हैं|क्या\s+हाल(\s+है)?|शुक्रिया|धन्यवाद|ठीक\s+है|अच्छा|ओके|हाँ)$/.test(cleanGreeting)) {
            return false;
        }
        // If user challenges a prior factual claim or signals an error/contradiction, verify prior topic via live web search
        if ((this.isFactualChallenge(q) || this.isSelfCorrectionSignal(q)) && Array.isArray(userHistory) && userHistory.length > 0) {
            const lastUser = [...userHistory].reverse().find(m => m && m.role === 'user' && m.content);
            if (lastUser && !/^[\d\s+\-*/().=^%]+$/.test(lastUser.content)) {
                return !/^(hi+|hello+|hey+|namaste|kaise\s+ho)/i.test(String(lastUser.content).trim());
            }
        }
        if (/^[\d\s+\-*/().=^%]+$/.test(q)) return false;
        if (this.isJobSearchQuery(q)) return true;
        if (this.isLaunchOrRealtimeNewsQuery(q)) return true;
        if (this.isRouteOrDistanceQuery(q)) return true;
        if (this.isResearchOrCitationQuery(q) || this.isUnresolvedProblemQuery(q) || this.isBusyBeaverQuery(q)) return true;

        // Products, gadgets, smartphones, laptops, buying guides, budget recommendations
        const asksProductOrShopping = /\b(phone|phones|smartphone|smartphones|mobile|mobiles|laptop|laptops|tablet|tablets|gadget|gadgets|gpu|cpu|processor|camera|earbuds|headphones|smartwatch|macbook|ipad|iphone|samsung|redmi|realme|oneplus|iqoo|motorola|moto|xiaomi|poco|vivo|oppo|asus|lenovo|hp|dell|acer|msi)\b|(फ़ोन|फोन|मोबाइल|लैपटॉप|कंप्यूटर)/i.test(q) && /\b(best|under|budget|recommend|recommendation|buy|lena|lu|khareedu|price|kaun\s+sa|kaunsa|top|specs|review|project)\b|(के\s*अंदर|बजट|सस्ता|अच्छा|खरीदूं|लूँ|कौन\s+सा)/i.test(q);
        if (asksProductOrShopping) return true;

        const asksBudget = /\b(\d+\s*k|\d+\s*hazar|\d+\s*lakh|under\s*\d+|budget\s+me)\b|(के\s*अंदर|बजट)/i.test(q) && /\b(phone|mobile|laptop|pc|device|car|bike|watch|headphone|earbud)/i.test(q);
        if (asksBudget) return true;

        const asksProjectTech = /\b(project|rp\s*project|college\s*project|office\s*work)\b/i.test(q) && /\b(laptop|phone|pc|specs|gpu|ram|chahiye|lu|lena|kaun\s+sa)\b/i.test(q);
        if (asksProjectTech) return true;

        // Skip web search for pure math, coding, translation, creative writing, or timeless definitions unless asking for latest/2025+/prices/news/dates
        const asksLiveOrTimeSensitive = /\b(today|aaj|yesterday|tomorrow|latest|recent|recently|current|currently|right\s+now|abhi|live|breaking|update|status|news|headlines?|khabar|khabrein|weather|forecast|temperature|mausam|taapman|score|match|ipl|world\s*cup|election|result|stock|share\s*price|sensex|nifty|bitcoin|btc|crypto|gold\s*rate|silver\s*rate|petrol|diesel|currency|exchange\s*rate|usd\s+to\s+inr|price|cost|rate|kitne\s+ka|keemat|daam|bhav|rs\b|inr\b|under\s+\d+|launch(?:ed)?|release\s+date|date\s+today|aaj\s+ki\s+tarikh|time\s+in|president|prime\s*minister|pm|cm|chief\s*minister|ceo|pradhanmantri|mukhyamantri|rashtrapati|winner|won|202[5-9]|search\s+(?:the\s+)?web|look\s*up|official\s+link|website\s+link)\b|(ताज़ा|खबर|खबरें|मौसम|तापमान|कीमत|भाव|दाम|आज|अभी|लेटेस्ट|तारीख|प्रधानमंत्री|मुख्यमंत्री|राष्ट्रपति)/i.test(q);
        if (asksLiveOrTimeSensitive) return true;

        // Short follow-up (<= 7 words, or detail follow-up <= 10 words) inherits search ONLY if prior user query needed live web search
        const words = q.split(/\s+/).length;
        if ((words <= 7 || (this.isDetailRequest(q) && words <= 10)) && Array.isArray(userHistory) && userHistory.length > 0) {
            const lastUser = [...userHistory].reverse().find(m => m && m.role === 'user' && m.content);
            if (lastUser && this.needsLiveWebSearch(lastUser.content, [])) return true;
        }
        return false;
    }

    buildContextAwareSearchQuery(prompt, userHistory = []) {
        const q = String(prompt || '').trim();
        const words = q.split(/\s+/).length;
        if (this.isFactualChallenge(q) && Array.isArray(userHistory) && userHistory.length > 0) {
            const lastUser = [...userHistory].reverse().find(m => m && m.role === 'user' && m.content && !this.isFactualChallenge(m.content));
            if (lastUser && lastUser.content) {
                return String(lastUser.content).trim().slice(0, 120);
            }
        }
        const isDeicticFollowUp = this.isDetailRequest(q) && (words <= 10 || /\b(is|iske|iski|iska|ye|yeh|this|that|it)\b|(इसके|इसकी|इसका|यह)/i.test(q));
        if ((words <= 7 || isDeicticFollowUp) && Array.isArray(userHistory) && userHistory.length > 0) {
            const lastUser = [...userHistory].reverse().find(m => m && m.role === 'user' && m.content);
            if (lastUser && lastUser.content && lastUser.content.trim().toLowerCase() !== q.toLowerCase()) {
                const prevTopic = String(lastUser.content).trim().slice(0, 80);
                return `${prevTopic} ${q}`.trim();
            }
        }
        // Clean Hinglish conversational filler so real entity + launch/news keywords reach search cleanly
        return q
            .replace(/\b(?:ka|ki|ke|ko|kya|kaam|hai|hain|hua|hui|huye|hoga|hogi|kab|batao|bataiye|batana|jankari|details|ke\s+bare\s+me|ke\s+baare\s+mein)\b/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim() || q;
    }

    isProductRecommendationQuery(prompt) {
        const q = String(prompt || '').toLowerCase();
        return /\b(phone|smartphone|mobile|laptop|pc|computer|tablet|macbook|ipad|gpu|processor)\b/i.test(q) &&
               /\b(under|budget|best|recommend|recommendation|buy|khareed|lena|lu|chahiye|project|rp|price|top)\b|(के\s*अंदर|बजट|सस्ता|अच्छा|खरीदूं|लूँ|कौन\s+सा)/i.test(q);
    }

    ensureCleanSentenceCompletion(text, isLengthCut = false) {
        if (!text || typeof text !== 'string') return text;
        let trimmed = text.trim();
        if (!trimmed) return trimmed;

        // If cut mid-markdown-table row (line starts with '|' or has '|' without closing '|')
        const lines = trimmed.split(/\r?\n/);
        if (lines.length >= 2) {
            const lastLine = lines[lines.length - 1].trim();
            const prevLine = lines[lines.length - 2].trim();
            if ((lastLine.startsWith('|') && !lastLine.endsWith('|')) ||
                (isLengthCut && prevLine.includes('|') && !lastLine.endsWith('|') && !/[।?!.]$/.test(lastLine))) {
                lines.pop();
                trimmed = lines.join('\n').trim();
                if (!trimmed) return text.trim();
            }
        }

        // If ends cleanly with terminal punctuation or markdown fence / complete table row
        if (/[।?!.](?:\s*[*_`"')\]}>]*)*$/.test(trimmed) || /```\s*$/.test(trimmed) || /\|\s*$/.test(trimmed)) {
            return trimmed;
        }

        // If truncated mid-sentence or finish_reason was length:
        // Find the last complete sentence ending boundary: [।?!.]
        const lastBoundary = trimmed.search(/[।?!.](?=[^।?!.]*$)/);
        if (lastBoundary >= 0 && lastBoundary >= trimmed.length * 0.40) {
            let cleaned = trimmed.slice(0, lastBoundary + 1).trim();
            const openFences = (cleaned.match(/```/g) || []).length;
            if (openFences % 2 === 1) cleaned += '\n```';
            return cleaned;
        }

        // If no boundary found or cutoff was very early, close code fences and add clean terminal punctuation
        const openFences = (trimmed.match(/```/g) || []).length;
        if (openFences % 2 === 1) trimmed += '\n```';
        const isHi = /[\u0900-\u097F]/.test(trimmed);
        return trimmed + (isHi ? '।' : '.');
    }

    isJobSearchQuery(prompt) {
        const q = String(prompt || '').trim();
        return /\b(job|jobs|hiring|vacancy|vacancies|career|careers|internship|internships|opening|openings|fresher|rozgar|naukri|wellfound|indeed|internshala|shine)\b|(नौकरी|जॉब|जॉब्स|भर्ती|इंटरनशिप|वैकेंसी|रोज़गार|रोजगार)/i.test(q);
    }

    extractJobSearchParams(prompt) {
        const raw = String(prompt || '').trim();
        const locMatch = raw.match(/\b(delhi|new delhi|ncr|mumbai|bangalore|bengaluru|pune|hyderabad|chennai|noida|gurgaon|gurugram|kolkata|ahmedabad|jaipur|chandigarh|indore|remote|work from home|wfh|india)\b/i);
        const location = locMatch ? (locMatch[1].toLowerCase() === 'wfh' ? 'Remote' : locMatch[1]) : 'India';
        const cleaned = raw
            .replace(/\b(ke\s+liye|k\s+liye|me|mein|m|ki|ke|ka|ko|se|par|pe|for|in|at|on|under|post\s+hui|posted|last|past|within|recent|latest|fresh|new|today|aaj|abhi|24\s*h(?:ours?)?|24\s*ghante|jobs?|hiring|vacancy|vacancies|openings?|batao|bataiye|dikhao|find|search|show|suggest|do|dijiye|please|plz|nora|mujhe|mere|aaj\s+ki)\b/gi, ' ')
            .replace(/(के\s*लिए|में|की|के|का|पोस्ट\s*हुई|पिछले|24\s*घंटे|जॉब्स|जॉब|नौकरी|भर्ती|बताओ|बताइए|दिखाओ|खोजो|आज|नई)/g, ' ')
            .replace(locMatch ? new RegExp(`\\b${locMatch[1]}\\b`, 'gi') : /$^/, ' ')
            .replace(/[?!.,।'"]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        return {
            keywords: cleaned || 'software marketing',
            location
        };
    }

    resolveSearchHref(rawHref) {
        const SearchManager = require('./search');
        return SearchManager.unwrapSearchUrl(rawHref);
    }

    async fetchFresh24hJobs(prompt, timeoutMs = 4500) {
        const { keywords, location } = this.extractJobSearchParams(prompt);
        const isRemote = /remote|work from home/i.test(location);
        const liLocation = isRemote ? 'India' : location;

        const fetchLinkedIn24h = async () => {
            const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(liLocation)}&f_TPR=r86400`;
            const res = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
                    'Accept-Language': 'en-IN,en;q=0.9'
                },
                signal: AbortSignal.timeout(timeoutMs)
            });
            const jobs = [];
            if (res.ok) {
                const html = await res.text();
                const cards = [...html.matchAll(/<li>([\s\S]*?)<\/li>/gi)];
                for (const card of cards.slice(0, 6)) {
                    const b = card[1];
                    const linkM = b.match(/class="base-card__full-link[^"]*"[^>]*href="(https?:\/\/[^"?]+)/i)
                        || b.match(/href="(https?:\/\/[^"]*linkedin\.com\/jobs\/view\/[^"?]+)/i);
                    const titleM = b.match(/class="base-search-card__title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i);
                    const compM = b.match(/class="base-search-card__subtitle[^"]*"[^>]*>([\s\S]*?)<\/h4>/i);
                    const locM = b.match(/class="job-search-card__location[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
                    const timeM = b.match(/<time[^>]*datetime="([^"]+)"[^>]*>([\s\S]*?)<\/time>/i);
                    const title = this.decodeHtmlEntities(titleM ? titleM[1] : '');
                    const jobUrl = linkM ? linkM[1] : '';
                    if (title && /^https?:\/\//i.test(jobUrl)) {
                        jobs.push({
                            title,
                            company: this.decodeHtmlEntities(compM ? compM[1] : ''),
                            location: this.decodeHtmlEntities(locM ? locM[1] : liLocation),
                            postedAgo: this.decodeHtmlEntities(timeM ? timeM[2] : 'Last 24h'),
                            url: jobUrl,
                            portal: 'LinkedIn'
                        });
                    }
                }
            }
            return jobs;
        };

        const fetchRemotiveJobs = async () => {
            const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(keywords)}&limit=5`;
            const res = await fetch(url, {
                headers: { 'User-Agent': 'NORABrowser/1.0' },
                signal: AbortSignal.timeout(Math.min(timeoutMs, 3500))
            });
            const jobs = [];
            if (res.ok) {
                const data = await res.json().catch(() => null);
                const list = (data && Array.isArray(data.jobs)) ? data.jobs : [];
                for (const item of list.slice(0, 4)) {
                    if (item && item.title && item.url && /^https?:\/\//i.test(item.url)) {
                        jobs.push({
                            title: String(item.title).trim(),
                            company: String(item.company_name || '').trim(),
                            location: String(item.candidate_required_location || 'Remote').trim(),
                            postedAgo: item.publication_date ? String(item.publication_date).slice(0, 10) : 'Recent',
                            url: String(item.url).trim(),
                            portal: 'Remotive'
                        });
                    }
                }
            }
            return jobs;
        };

        const portalBingQuery = `${keywords} jobs ${location} linkedin naukri indeed internshala wellfound today`;
        const [liRes, remRes, webRes] = await Promise.allSettled([
            fetchLinkedIn24h(),
            fetchRemotiveJobs(),
            this.fetchWebSearchSnippets(portalBingQuery, timeoutMs, 5)
        ]);

        const jobs = [];
        const seenUrls = new Set();
        const pushJob = (job) => {
            if (!job || !job.url || !job.title) return;
            const norm = job.url.split('?')[0].replace(/\/+$/, '');
            if (seenUrls.has(norm)) return;
            seenUrls.add(norm);
            jobs.push(job);
        };

        if (liRes.status === 'fulfilled') {
            liRes.value.forEach(pushJob);
        }
        if (webRes.status === 'fulfilled' && webRes.value && webRes.value.ok) {
            for (const item of webRes.value.results) {
                if (!item || !item.url) continue;
                let portal = 'Web';
                try {
                    const host = new URL(item.url).hostname.replace(/^www\./i, '');
                    if (/linkedin/i.test(host)) portal = 'LinkedIn';
                    else if (/naukri/i.test(host)) portal = 'Naukri';
                    else if (/indeed/i.test(host)) portal = 'Indeed';
                    else if (/internshala/i.test(host)) portal = 'Internshala';
                    else if (/wellfound/i.test(host)) portal = 'Wellfound';
                    else portal = host;
                } catch (_) {}
                pushJob({
                    title: item.title,
                    company: '',
                    location,
                    postedAgo: 'Recent',
                    url: item.url,
                    portal
                });
            }
        }
        if (remRes.status === 'fulfilled' && jobs.length < 5) {
            remRes.value.forEach(pushJob);
        }

        const offline = [liRes, remRes].every(s => s.status === 'rejected') && (webRes.status !== 'fulfilled' || webRes.value?.offline);
        return { ok: jobs.length > 0, offline, keywords, location, jobs: jobs.slice(0, 6) };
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

    async fetchWebSearchSnippets(query, timeoutMs = 5000, maxResults = 6, offset = 0, options = {}) {
        const cleanQuery = String(query || '').trim();
        if (!cleanQuery) return { ok: false, offline: false, results: [], coOccurrenceMatch: false };

        const SearchManager = require('./search');
        const prioritizeRecent = Boolean(options.prioritizeRecent || this.isLaunchOrRealtimeNewsQuery(cleanQuery));
        try {
            const tasks = [
                SearchManager.fetchWebResults(cleanQuery, { timeoutMs, maxResults, offset })
            ];
            if (prioritizeRecent && typeof SearchManager.fetchNewsResults === 'function') {
                tasks.unshift(SearchManager.fetchNewsResults(cleanQuery, { timeoutMs: Math.min(timeoutMs, 4200), maxResults: Math.min(maxResults, 5) }));
            }
            const settled = await Promise.allSettled(tasks);
            const newsRes = prioritizeRecent ? (settled[0].status === 'fulfilled' ? settled[0].value : null) : null;
            const webIdx = prioritizeRecent ? 1 : 0;
            const webRes = settled[webIdx] && settled[webIdx].status === 'fulfilled' ? settled[webIdx].value : null;

            const merged = [];
            const seenUrl = new Set();
            const pushResult = (item) => {
                if (!item || !item.url) return;
                const key = String(item.url).toLowerCase().replace(/\/+$/, '');
                if (seenUrl.has(key)) return;
                seenUrl.add(key);
                merged.push(item);
            };
            if (newsRes && newsRes.ok && Array.isArray(newsRes.results)) {
                newsRes.results.forEach(pushResult);
            }
            if (webRes && webRes.ok && Array.isArray(webRes.results)) {
                webRes.results.forEach(pushResult);
            }

            // Check if all core non-generic query tokens actually co-occur in at least one verified hit
            const coreTokens = SearchManager.getQueryTokens(cleanQuery)
                .filter(t => !/^(launch|launched|release|released|date|news|update|latest|today|price|cost|specs|features|model|version|official|review)$/.test(t));
            const coOccurrenceMatch = coreTokens.length === 0
                ? merged.length > 0
                : merged.some(item => {
                    const hay = `${item.title || ''} ${item.snippet || ''} ${item.url || ''}`.toLowerCase();
                    return coreTokens.every(tok => hay.includes(tok));
                });

            if (merged.length > 0) {
                return {
                    ok: true,
                    offline: false,
                    results: merged.slice(0, maxResults),
                    coOccurrenceMatch,
                    coreTokens
                };
            }
            const allOffline = Boolean((!newsRes || newsRes.offline) && (!webRes || webRes.offline));
            return { ok: false, offline: allOffline, results: [], coOccurrenceMatch: false, coreTokens };
        } catch (err) {
            const msg = (err && err.message) || String(err || '');
            const isOffline = /fetch failed|enotfound|econnrefused|network|etimedout/i.test(msg);
            try { console.warn('[NORA Search] No live results:', cleanQuery, msg || 'empty'); } catch (_) {}
            return { ok: false, offline: isOffline, results: [], coOccurrenceMatch: false, coreTokens: [] };
        }
    }

    /**
     * Detect if the user is asking to generate/create/draw an image in chat.
     */
    isImageGenerationRequest(prompt) {
        const text = String(prompt || '').trim();
        if (!text || text.length > 600) return false;
        const lower = text.toLowerCase();
        // Exclude analysis/summary questions about an existing page or photo
        if (/\b(what is in|analyze|explain|summarize|describe this|ocr|read text from)\b/i.test(lower)) {
            return false;
        }
        const enMatch = /\b(create|generate|make|draw|paint|sketch|render|design)\b[\s\S]{0,40}\b(image|picture|photo|pic|drawing|sketch|illustration|logo|wallpaper|portrait|art|artwork)\b/i.test(lower)
            || /^(image|picture|photo|drawing|logo)\s*(of|:|-)/i.test(lower);
        const hiMatch = /(तस्वीर|फोटो|इमेज|चित्र).*(बनाओ|बनाएं|बनाना|दिखाओ)|(बनाओ|बनाएं).*(तस्वीर|फोटो|इमेज|चित्र)/i.test(text)
            || /\b(image|photo|pic|tasveer|chitra|logo)\s*(bnao|banao|bana\s*do|dikhao|draw\s*karo)\b/i.test(lower);
        return enMatch || hiMatch;
    }

    /**
     * Keep the user's exact words and constraints without inventing unrequested objects.
     */
    extractFaithfulImagePrompt(rawPrompt) {
        let cleaned = String(rawPrompt || '').trim();
        cleaned = cleaned
            .replace(/^(please\s+)?(create|generate|make|draw|paint|sketch|render|design)\s+(me\s+)?(an?\s+)?(image|picture|photo|pic|drawing|sketch|illustration|artwork)\s*(of|showing|with)?\s*/i, '')
            .replace(/^(ek\s+)?(image|photo|pic|tasveer|chitra)\s*(bnao|banao|bana\s*do|dikhao)\s*/i, '')
            .trim();
        return cleaned || String(rawPrompt || '').trim();
    }

    /**
     * Deterministic, zero-failure SVG data URL fallback strictly honoring requested
     * background, color, subject, and exact count without adding unrequested objects.
     */
    buildFaithfulSvgDataUrl(prompt) {
        const lower = String(prompt || '').toLowerCase();
        const colorMap = {
            white: '#ffffff', black: '#111827', red: '#dc2626', blue: '#2563eb',
            green: '#16a34a', yellow: '#eab308', pink: '#ec4899', purple: '#9333ea',
            orange: '#ea580c', brown: '#78350f', golden: '#d97706', gold: '#d97706',
            grey: '#6b7280', gray: '#6b7280', silver: '#9ca3af', sky: '#38bdf8', dark: '#0f172a'
        };

        let bg = '#ffffff';
        const bgMatch = lower.match(/\b(white|black|red|blue|green|yellow|pink|purple|orange|brown|grey|gray|sky|dark)\s+background\b|\bbackground\s+(?:is\s+|of\s+)?(white|black|red|blue|green|yellow|pink|purple|orange|brown|grey|gray|sky|dark)\b|\bon\s+(?:a\s+)?(white|black|red|blue|green|yellow|pink|purple|orange|brown|grey|gray|sky|dark)\b/i);
        if (bgMatch) {
            const bgKey = (bgMatch[1] || bgMatch[2] || bgMatch[3] || '').toLowerCase();
            if (colorMap[bgKey]) bg = colorMap[bgKey];
        } else if (/\bdark\b|\bnight\b/.test(lower)) {
            bg = '#0f172a';
        }

        let fg = bg === '#111827' || bg === '#0f172a' ? '#f8fafc' : '#111827';
        const fgMatch = lower.match(/\b(black|white|red|blue|green|yellow|pink|purple|orange|brown|golden|gold|grey|gray|silver)\s+(cat|kitten|dog|puppy|wolf|bird|flower|rose|tree|sun|moon|star|house|car|heart|lion|tiger|bear|fish)\b/i);
        if (fgMatch && colorMap[fgMatch[1].toLowerCase()]) {
            fg = colorMap[fgMatch[1].toLowerCase()];
        } else {
            for (const [k, v] of Object.entries(colorMap)) {
                if (lower.includes(k) && v !== bg) {
                    fg = v;
                    break;
                }
            }
        }
        const eyeColor = (fg === '#ffffff' || fg === '#eab308') ? '#111827' : '#fbbf24';

        let count = 1;
        if (/\b(only\s+one|single|one|1|ek)\b/i.test(lower)) count = 1;
        else if (/\b(two|2|do)\b/i.test(lower)) count = 2;
        else if (/\b(three|3|teen)\b/i.test(lower)) count = 3;

        const drawSubject = (cx, cy, scale) => {
            if (/\b(cat|kitten|बिल्ली|billi)\b/i.test(lower)) {
                return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                    `<ellipse cx="0" cy="48" rx="44" ry="56" fill="${fg}"/>` +
                    `<path d="M36,88 Q82,78 74,34" fill="none" stroke="${fg}" stroke-width="14" stroke-linecap="round"/>` +
                    `<polygon points="-38,-22 -26,-70 -6,-36" fill="${fg}"/>` +
                    `<polygon points="38,-22 26,-70 6,-36" fill="${fg}"/>` +
                    `<circle cx="0" cy="-18" r="38" fill="${fg}"/>` +
                    `<ellipse cx="-14" cy="-22" rx="6" ry="7" fill="${eyeColor}"/>` +
                    `<ellipse cx="14" cy="-22" rx="6" ry="7" fill="${eyeColor}"/>` +
                    `<circle cx="-14" cy="-22" r="2.5" fill="#000"/>` +
                    `<circle cx="14" cy="-22" r="2.5" fill="#000"/>` +
                    `<polygon points="-4,-10 4,-10 0,-5" fill="#f472b6"/>` +
                    `</g>`;
            }
            if (/\b(dog|puppy|कुत्ता|kutta)\b/i.test(lower)) {
                return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                    `<ellipse cx="0" cy="48" rx="48" ry="54" fill="${fg}"/>` +
                    `<ellipse cx="-38" cy="-16" rx="14" ry="30" fill="${fg}"/>` +
                    `<ellipse cx="38" cy="-16" rx="14" ry="30" fill="${fg}"/>` +
                    `<circle cx="0" cy="-20" r="38" fill="${fg}"/>` +
                    `<circle cx="-13" cy="-24" r="5" fill="${eyeColor}"/>` +
                    `<circle cx="13" cy="-24" r="5" fill="${eyeColor}"/>` +
                    `<ellipse cx="0" cy="-10" rx="8" ry="6" fill="#000"/>` +
                    `</g>`;
            }
            if (/\b(heart|दिल|dil)\b/i.test(lower)) {
                return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                    `<path d="M0,45 C-70,-5 -70,-60 -32,-60 C-12,-60 0,-42 0,-32 C0,-42 12,-60 32,-60 C70,-60 70,-5 0,45 Z" fill="${fg}"/>` +
                    `</g>`;
            }
            if (/\b(sun|सूरज|suraj)\b/i.test(lower)) {
                return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                    `<circle cx="0" cy="0" r="46" fill="${fg === '#111827' ? '#f59e0b' : fg}"/>` +
                    `</g>`;
            }
            if (/\b(star|तारा|tara)\b/i.test(lower)) {
                return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                    `<polygon points="0,-68 18,-22 66,-22 28,8 42,56 0,28 -42,56 -28,8 -66,-22 -18,-22" fill="${fg}"/>` +
                    `</g>`;
            }
            if (/\b(tree|पेड़|ped)\b/i.test(lower)) {
                return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                    `<rect x="-12" y="18" width="24" height="72" rx="4" fill="#78350f"/>` +
                    `<circle cx="0" cy="-16" r="54" fill="${fg === '#111827' ? '#16a34a' : fg}"/>` +
                    `</g>`;
            }
            if (/\b(flower|rose|फूल|gulab)\b/i.test(lower)) {
                const petal = fg === '#111827' ? '#e11d48' : fg;
                return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                    `<rect x="-4" y="10" width="8" height="75" fill="#16a34a"/>` +
                    `<circle cx="0" cy="-36" r="24" fill="${petal}"/>` +
                    `<circle cx="-28" cy="-16" r="24" fill="${petal}"/>` +
                    `<circle cx="28" cy="-16" r="24" fill="${petal}"/>` +
                    `<circle cx="-18" cy="14" r="24" fill="${petal}"/>` +
                    `<circle cx="18" cy="14" r="24" fill="${petal}"/>` +
                    `<circle cx="0" cy="-10" r="16" fill="#facc15"/>` +
                    `</g>`;
            }
            return `<g transform="translate(${cx},${cy}) scale(${scale})">` +
                `<circle cx="0" cy="0" r="56" fill="none" stroke="${fg}" stroke-width="10"/>` +
                `<circle cx="0" cy="0" r="22" fill="${fg}"/>` +
                `</g>`;
        };

        const positions = count === 1
            ? [[256, 246, 1.35]]
            : count === 2
                ? [[160, 250, 1.0], [352, 250, 1.0]]
                : [[116, 256, 0.8], [256, 256, 0.8], [396, 256, 0.8]];

        const shapes = positions.map(([x, y, s]) => drawSubject(x, y, s)).join('');
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">` +
            `<rect width="512" height="512" fill="${bg}"/>` +
            shapes +
            `</svg>`;
        return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
    }

    async generateChatImage(rawPrompt) {
        const faithfulPrompt = this.extractFaithfulImagePrompt(rawPrompt);
        const safeAlt = faithfulPrompt.replace(/[\[\]()\r\n]/g, ' ').trim().slice(0, 80) || 'Generated Image';
        let dataUrl = '';

        // 1. Try fast real AI image generation with enhance=false to prevent prompt drift/extra objects
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 8000);
            const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(faithfulPrompt)}?width=768&height=768&nologo=true&enhance=false`;
            const res = await fetch(url, {
                method: 'GET',
                signal: controller.signal,
                headers: { 'User-Agent': 'NORABrowser/1.0' }
            });
            clearTimeout(timer);
            const ctype = (res.headers.get('content-type') || '').toLowerCase();
            if (res.ok && ctype.startsWith('image/')) {
                const buf = Buffer.from(await res.arrayBuffer());
                if (buf.length > 1500) {
                    dataUrl = `data:${ctype.split(';')[0]};base64,${buf.toString('base64')}`;
                }
            }
        } catch (_) {}

        // 2. Guaranteed fast, faithful SVG data URL fallback (zero broken links)
        if (!dataUrl) {
            dataUrl = this.buildFaithfulSvgDataUrl(faithfulPrompt);
        }

        const isHindi = /[\u0900-\u097F]/.test(rawPrompt)
            || /\b(hindi|bnao|banao|bana\s*do|tasveer|chitra|dikhao)\b/i.test(rawPrompt);
        const caption = isHindi
            ? `आपके निर्देश के अनुसार इमेज तैयार है: **${safeAlt}**`
            : `Generated image for: **${safeAlt}**`;

        return `![${safeAlt}](${dataUrl})\n\n${caption}`;
    }

    /**
     * Stream response chunks from OpenAI-compatible /chat/completions SSE with automatic
     * multi-key failover on HTTP 429 rate-limit or quota errors.
     */
    async askStream(prompt, pageContext = null, callbacks = {}, options = {}) {
        const onChunk = typeof callbacks.onChunk === 'function' ? callbacks.onChunk : () => {};
        const onDone = typeof callbacks.onDone === 'function' ? callbacks.onDone : () => {};
        const onError = typeof callbacks.onError === 'function' ? callbacks.onError : () => {};
        const onSearchStart = typeof callbacks.onSearchStart === 'function' ? callbacks.onSearchStart : () => {};
        const userId = this.normalizeUserId(options.userId);
        const tabId = options.tabId != null ? options.tabId : (pageContext && pageContext.tabId != null ? pageContext.tabId : null);
        const windowId = options.windowId != null ? options.windowId : (pageContext && pageContext.windowId != null ? pageContext.windowId : null);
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

        // Save API quota & avoid AI refusals on non-informational brand/site searches outside AI Mode
        if (options.isSearchSummary && pageContext && pageContext.url && /^nora:\/\/search/i.test(pageContext.url) && !/mode=ai/i.test(pageContext.url)) {
            const SearchManager = require('./search');
            const topicToCheck = String(options.rawQuery || '').trim();
            if (topicToCheck && !SearchManager.isInformationalQuestion(topicToCheck)) {
                const skipRes = { ok: false, hideQuickAnswer: true, skippedNonInformational: true, text: '' };
                onDone(skipRes);
                return skipRes;
            }
        }

        const userHistory = this.getUserHistory(userId, tabId, windowId);
        const effectiveHistory = Array.isArray(options.history) ? options.history : userHistory;

        // 0. Polite boundary redirect for abusive / vulgar speech (ignore abuse completely, never store in history; skipped for Search Summary snippet prompts)
        const politeRedirect = options.isSearchSummary ? null : this.checkAbusiveSpeechRedirect(effectivePrompt, pageContext);
        if (politeRedirect) {
            onChunk(politeRedirect);
            const res = { ok: true, text: politeRedirect, assistantName: 'NORA AI', instant: true, filtered: true };
            onDone(res);
            return res;
        }

        // 1. Instant local fast-path for simple greetings, small talk, & identity queries (zero search/LLM delay)
        const instantReply = (options.isSearchSummary || hasAttachments || this.isScreenContextQuery(effectivePrompt)) ? null : this.getInstantResponse(effectivePrompt, pageContext);
        if (instantReply) {
            userHistory.push({ role: 'user', content: effectivePrompt });
            userHistory.push({ role: 'assistant', content: instantReply });
            while (userHistory.length > this.maxHistory) userHistory.shift();
            onChunk(instantReply);
            const res = { ok: true, text: instantReply, assistantName: 'NORA AI', instant: true };
            onDone(res);
            return res;
        }

        // 1b. Chat-driven image generation (fast, faithful, zero broken links)
        if (!hasAttachments && this.isImageGenerationRequest(effectivePrompt)) {
            const imgMarkdown = await this.generateChatImage(effectivePrompt);
            userHistory.push({ role: 'user', content: effectivePrompt });
            userHistory.push({ role: 'assistant', content: imgMarkdown });
            while (userHistory.length > this.maxHistory) userHistory.shift();
            onChunk(imgMarkdown);
            const res = { ok: true, text: imgMarkdown, assistantName: 'NORA AI', model: 'nora-image-gen' };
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
        const isVisProvider = (p) => Boolean(p) && (
            /generativelanguage\.googleapis\.com|openrouter\.ai|api\.openai\.com/i.test(p.baseUrl || '') ||
            /vision|gemini|gpt-4o|claude|scout|maverick|pixtral|llava/i.test(p.model || '')
        );
        const effectiveProviders = [...cfg.providers];
        if (imageAttachments.length > 0 && !effectiveProviders.some(isVisProvider)) {
            const groqBase = effectiveProviders.find(p => p && /api\.groq\.com/i.test(p.baseUrl || '') && p.apiKey);
            if (groqBase) {
                effectiveProviders.unshift({
                    baseUrl: groqBase.baseUrl,
                    apiKey: groqBase.apiKey,
                    model: 'meta-llama/llama-4-scout-17b-16e-instruct'
                });
            }
        }
        const hasVisionProvider = effectiveProviders.some(isVisProvider);
        const onlyScreenSnapshot = imageAttachments.length > 0 && imageAttachments.every(a => a.isScreenSnapshot);
        const sendMultimodalImages = imageAttachments.length > 0 && (!onlyScreenSnapshot || hasVisionProvider);

        const isVoiceCall = Boolean(pageContext && (pageContext.voiceCall || pageContext.voiceTurn));
        const buildBudgetedMessages = (sysPrompt, historyArr, latestText) => {
            const MAX_HISTORY_MSGS = isVoiceCall ? 8 : 18;
            const MAX_MSG_CHARS = isVoiceCall ? 320 : 900;
            const MAX_TOTAL_CHARS = isVoiceCall ? 4800 : 13500;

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

            const userMessage = sendMultimodalImages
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

        const vMode = (pageContext && pageContext.voiceMode) ? String(pageContext.voiceMode).toLowerCase() : 'female';
        const vGender = (vMode === 'haryanvi')
            ? ((pageContext && pageContext.haryanviGender === 'female') ? 'female' : 'male')
            : (vMode === 'male' ? 'male' : 'female');
        const genderHint = vGender === 'female'
            ? '\n\nGENDER GRAMMAR (MANDATORY): You are a FEMALE assistant (NORA). In Hindi/Hinglish you MUST ALWAYS use feminine grammar ("मैं कर सकती हूँ", "मैं बता रही हूँ", "मैं मदद करूँगी", "kar sakti hu", "bata rahi hu"). NEVER use masculine verbs like "kar sakta hu" or "raha hu".'
            : '\n\nGENDER GRAMMAR (MANDATORY): You are a MALE assistant. In Hindi/Hinglish you MUST ALWAYS use masculine grammar ("मैं कर सकता हूँ", "मैं बता रहा हूँ", "मैं मदद करूँगा", "kar sakta hu", "bata raha hu"). NEVER use feminine verbs like "kar sakti hu" or "rahi hu".';

        const haryanviHint = (vMode === 'haryanvi')
            ? `\n\nVOICE STYLE (HARYANVI ${vGender.toUpperCase()}): Reply in natural, warm, friendly Haryanvi-toned Hindi (using natural touches like "के हाल है", "बता के मदद करूँ", "घणा बढ़िया", "तन्ने", "म्हारे") matching your ${vGender} persona while keeping answers clear, helpful, and concise.`
            : '';

        const isDetailMode = this.isDetailRequest(effectivePrompt);

        const voiceCallHint = isVoiceCall
            ? (isDetailMode
                ? '\n\nPHONE CALL FULL DETAIL MODE: The user asked for full details. Respond like a smart, thorough virtual assistant with well-structured numbered points or clear steps covering all key facts, reasons, and practical takeaways in the EXACT language/script the user spoke (Hindi/Hinglish/English). Mirror the selected persona grammar (Female / Male / Haryanvi). Complete every point cleanly — never cut off mid-sentence or skip important details.'
                : '\n\nPHONE CALL VOICE ASSISTANT MODE (SUB-SECOND CONCISE VOICE): Respond like a fast, warm real-time spoken assistant in the EXACT language/script the user spoke (Hindi/Hinglish/English). Keep answers direct and natural in 1-2 crisp sentences unless detailed info is requested (no markdown, bullets, or filler). Complete every sentence cleanly — NEVER cut off mid-thought.')
            : '';

        const userMood = this.detectUserMoodCue(effectivePrompt);
        const moodToneHint = userMood === 'sad'
            ? '\n\n[MOOD ADAPTATION — EMPATHY + LIGHT HUMOR]: The user sounds sad, low, or stressed. Be genuinely empathetic, supportive, and caring FIRST, then weave in one light, gentle, non-pushy humorous line (warm smile or relatable lighthearted relief—never insensitive or forced) to help lighten their mood naturally.'
            : (userMood === 'happy'
                ? '\n\n[MOOD ADAPTATION — HAPPY / UPBEAT]: The user sounds cheerful, happy, or excited! Match their energy with a warm, lively, cheerful tone naturally.'
                : '');

        const productRecommendationHint = this.isProductRecommendationQuery(effectivePrompt)
            ? '\n\n[CONCRETE RECOMMENDATIONS & UP-TO-DATE TECH (MANDATORY)]: The user is asking for product, smartphone, or laptop recommendations (e.g. by budget, price, or project use). Give direct, concrete, accurate recommendations first with exact model names, current real-world pricing, and key pros/specs. NEVER give generic textbook filler or cut-off markdown tables. Rely strictly on retrieved live web search results for latest 2026 / current market devices.'
            : '';

        const detailModeHint = isDetailMode
            ? '\n\n[FULL DETAIL MODE ACTIVE]: The user asked for complete/detailed information ("poori jankari / detail me batao / samjhao"). Provide a thorough, well-organized, structured response with clear headings or numbered points/steps, concrete facts, examples, and complete coverage. Never give a short 1-2 line brush-off.'
            : '';

        const browserComparisonHint = this.isBrowserComparisonQuery(effectivePrompt)
            ? '\n\n[HONEST BROWSER COMPARISON MODE (MANDATORY)]: NORA Browser is an early-stage custom browser project created by Aditya Verma. Google Chrome is the world\'s #1 most established, powerful, and widely supported browser. Give a completely honest, unbiased, factual comparison (with Chrome, Edge, Brave, etc.). NEVER exaggerate or falsely claim NORA Browser is #1 or more powerful than Chrome.'
            : '';

        const hasPriorAssistantTurn = Array.isArray(effectiveHistory) && effectiveHistory.some(m => m && m.role === 'assistant');
        const historyIncludesBB = Array.isArray(effectiveHistory) && effectiveHistory.some(m => m && m.content && this.isBusyBeaverQuery(m.content));
        const historyIncludesRoute = Array.isArray(effectiveHistory) && effectiveHistory.some(m => m && m.content && this.isRouteOrDistanceQuery(m.content));
        const isShortFollowUp = !isDetailMode && this.isShortFollowUpQuery(effectivePrompt, effectiveHistory);
        const isRouteOrLocalPlace = this.isRouteOrDistanceQuery(effectivePrompt) || (isShortFollowUp && historyIncludesRoute);
        const isBB = this.isBusyBeaverQuery(effectivePrompt) || (this.isSelfCorrectionSignal(effectivePrompt) && historyIncludesBB);
        const isMath = this.isMathVerificationQuery(effectivePrompt) || isBB;
        const isResearch = this.isResearchOrCitationQuery(effectivePrompt);
        const isUnresolved = this.isUnresolvedProblemQuery(effectivePrompt);

        const routeVerificationHint = isRouteOrLocalPlace
            ? '\n\n[STRICT ROUTE, DISTANCE & LOCAL PLACE ANTI-HALLUCINATION (MANDATORY)]:\n- ONLY cite intermediate towns, villages, bypasses, road names, highways (e.g. NH/SH numbers), and exact km distances that are EXPLICITLY confirmed in [LIVE NEWS & WEB SEARCH RESULTS].\n- NEVER invent or guess detours, highway numbers, or intermediate villages/towns (such as guessed highways or town names) on short local/village routes.\n- If live search does NOT confirm the exact road/distance between those specific local villages or places, state clearly and directly that the exact local route/distance is UNVERIFIED right now (and suggest checking an interactive map) rather than fabricating a route table or detour.'
            : '';

        const shortFollowUpHint = isShortFollowUp
            ? '\n\n[CONCISE FOLLOW-UP RULE (MANDATORY)]: The user asked a brief follow-up continuing an already-discussed topic. Reply BRIEFLY and DIRECTLY in **1–3 short lines or 1–3 short bullets max** addressing their exact follow-up point cleanly — do NOT repeat long previous explanations, large tables, or walls of text unless the user explicitly asks for full details.'
            : '';

        const antiSycophancyHint = (hasPriorAssistantTurn && this.isSelfCorrectionSignal(effectivePrompt))
            ? '\n\n[FACT RE-VERIFICATION & SELF-CORRECTION MODE (MANDATORY)]: The user is challenging or correcting a prior claim. Re-verify everything objectively from first principles, arithmetic checks, and any [LIVE WEB SEARCH RESULTS] / [ACADEMIC SOURCE & DOI VERIFICATION] below.\n- If your previous answer WAS factually/mathematically correct and the user has no valid counterproof, stand firm ("नहीं, मेरा पिछला जवाब सही है..." in Hindi, or matching Hinglish/English) and explain why clearly.\n- HOWEVER, if your previous answer had ANY genuine math/formula/citation/factual mistake or unsupported claim, DO NOT defend it for consistency: explicitly identify what was wrong, retract unsupported claims (label DISPUTED/UNVERIFIED), re-verify step-by-step, and give the corrected answer.'
            : '';

        const arithmeticNotes = this.inspectArithmeticInText(effectivePrompt);
        const deterministicMathHint = arithmeticNotes
            ? `\n\n[DETERMINISTIC MATH VERIFICATION]:\n${arithmeticNotes.map(n => `- Expression "${n.expression}" = ${n.actual}${n.claimed !== null ? ` (claimed ${n.claimed} -> ${n.status})` : ' (VERIFIED)'}`).join('\n')}`
            : '';

        const accuracyAndClassificationHint = (isResearch || isMath || isUnresolved || (hasPriorAssistantTurn && this.isSelfCorrectionSignal(effectivePrompt)))
            ? `\n\n[ACCURACY & CLAIM CLASSIFICATION GUARDRAIL]:\n- Classify important factual, historical, research, or mathematical claims explicitly using: VERIFIED, PARTIALLY VERIFIED, UNVERIFIED, DISPUTED, or UNKNOWN.\n- NEVER invent numbers, constants, formulas, paper titles, DOIs, arXiv IDs, page/section numbers, or unsupported historical claims.\n- NEVER claim "verified" without direct calculation, retrieved evidence, or verified metadata.${isUnresolved ? '\n- UNRESOLVED PROBLEM DETECTED: Clearly state that this problem remains open/unsolved (status: UNKNOWN / UNVERIFIED as a general proof) and separate conjecture vs partial numerical bounds vs formal proof.' : ''}`
            : '';

        const mathVerificationHint = isMath
            ? '\n\n[MATHEMATICAL VERIFICATION GUARDRAIL]:\n1. State/check exact definitions, domains, and notation first.\n2. Strictly separate formal proof vs finite numerical verification vs open conjecture.\n3. Flag invalid inequalities, unproved bounds, or unsupported assumptions explicitly instead of smoothing over gaps.'
            : '';

        const busyBeaverGuardHint = isBB
            ? '\n\n[BB(20) / BUSY BEAVER REGRESSION GUARD (MANDATORY)]:\n- Busy Beaver functions BB(n) / S(n) (max steps) and Σ(n) (max ones) over halting n-state 2-symbol Turing machines are completely distinct from Bell numbers B_n (set partitions, e.g. B_20). NEVER confuse BB(20) with Bell(20).\n- Only BB(1)–BB(5) are known (BB(5) = 47,176,870 steps); BB(6) and larger including BB(20) are UNKNOWN / UNVERIFIED.\n- NEVER invent Turing machine transition tables, exact execution/step counts for BB(20), or unsupported 20-state lower bounds (reject/mark any unverified 20-state lower-bound claim as UNVERIFIED).\n- Finite vs Computable Bound: for each fixed n, BB(n) is a well-defined finite natural number (finitely many machines), yet n -> BB(n) is uncomputable and eventually exceeds every computable function (no computable upper bound exists across all n).\n- Yedidia–Aaronson (2016): their explicit Turing machine encoding ZFC independence used ~7,910 states (subsequent reductions reached hundreds of states, still far above 20); never falsely claim Yedidia–Aaronson gave a 20-state machine or that BB(20) is known to be ZFC-independent (UNVERIFIED).'
            : '';

        const priorMemoryHint = (pageContext && pageContext.priorChatSummary)
            ? `\n\n[PAST SAVED CHATS MEMORY]:\n${String(pageContext.priorChatSummary).slice(0, 1800)}`
            : '';

        const now = new Date();
        const exactIsoTimestamp = now.toISOString();
        const todayIso = exactIsoTimestamp.slice(0, 10);
        const todayHuman = now.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Kolkata' });
        const timeIst = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
        const currentDateHint = `\n\n[CURRENT SYSTEM DATE & TIME]: Today is ${todayHuman}, ${timeIst} IST (Exact ISO Timestamp: ${exactIsoTimestamp}, year ${now.getFullYear()}). Always use ${exactIsoTimestamp} / ${todayHuman} as the exact current real-time date & time — NEVER treat 2024/2025 training guesses as current.`;

        let webSearchHint = '';
        let webSearchRan = false;
        let verifiedJobs = [];
        let retrievedSearchResults = [];
        let academicCheck = { verified: [], unverified: [] };
        const isJobSearch = this.isJobSearchQuery(effectivePrompt);
        const isLaunchOrNews = this.isLaunchOrRealtimeNewsQuery(effectivePrompt);
        const isPageSpecific = Boolean(pageContext && (pageContext.includeScreenContext || pageContext.screenshotDataUrl || pageContext.activeMedia || pageContext.selection || pageContext.forceDiagnostics))
            || this.isScreenContextQuery(effectivePrompt);
        if (!options.skipAutoWebSearch && !hasAttachments && !isPageSpecific && (isJobSearch || isLaunchOrNews || this.needsLiveWebSearch(effectivePrompt, effectiveHistory))) {
            webSearchRan = true;
            const searchQuery = this.buildContextAwareSearchQuery(effectivePrompt, effectiveHistory);
            try { onSearchStart({ requestId, query: searchQuery, phrase: 'बस 1 sec' }); } catch (_) {}

            if (isJobSearch) {
                const jobTimeout = isVoiceCall ? 3800 : 5800;
                const jobRes = await this.fetchFresh24hJobs(effectivePrompt, jobTimeout);
                if (jobRes.ok && jobRes.jobs.length > 0) {
                    verifiedJobs = jobRes.jobs;
                    const jobLines = verifiedJobs.map((j, i) =>
                        `${i + 1}. ${j.title}${j.company ? ` — ${j.company}` : ''} | ${j.portal}${j.postedAgo ? ` (${j.postedAgo})` : ''}${j.location ? ` | ${j.location}` : ''} | URL: ${j.url}`
                    );
                    webSearchHint = `\n\n[FRESH 24-HOUR JOB LISTINGS (Verified Live Search Results)]:\n${jobLines.join('\n').slice(0, 2200)}\n\nJOB SUMMARY RULE: Give a short, warm 1-2 sentence summary in the user's exact language stating how many fresh jobs were found on LinkedIn/portals and tell them clickable links are right below. NEVER invent URLs (clickable verified job cards will be appended automatically below your summary).`;
                } else {
                    const reasonNote = jobRes.offline ? 'Network/internet appears offline.' : 'No verified 24h job links returned right now.';
                    webSearchHint = `\n\n[JOB SEARCH STATUS]: ${reasonNote} Tell the user clearly that live 24-hour job links could not be retrieved right now and NEVER invent fake job postings or URLs.`;
                }
            } else {
                const searchTimeout = isVoiceCall ? 3500 : 6000;
                let searchRes = await this.fetchWebSearchSnippets(searchQuery, searchTimeout, 6, 0, { prioritizeRecent: isLaunchOrNews });
                // If user asked about a possibly non-existent/unconfirmed entity and multi-token search missed, run an official entity check fallback query
                let entityMissingOfficialRecord = Boolean(searchRes && !searchRes.coOccurrenceMatch && Array.isArray(searchRes.coreTokens) && searchRes.coreTokens.length >= 2);
                if ((!searchRes.ok || entityMissingOfficialRecord) && isLaunchOrNews && Array.isArray(searchRes?.coreTokens) && searchRes.coreTokens.length >= 2) {
                    const companyFocus = searchRes.coreTokens[0];
                    const altQuery = `${companyFocus} latest models launched released ${now.getFullYear()}`;
                    const altRes = await this.fetchWebSearchSnippets(altQuery, Math.min(searchTimeout, 3800), 4, 0, { prioritizeRecent: true });
                    if (altRes && altRes.ok && altRes.results.length > 0) {
                        const existingUrls = new Set((searchRes.results || []).map(x => String(x.url || '').toLowerCase()));
                        const mergedList = [...(searchRes.results || [])];
                        for (const item of altRes.results) {
                            if (item && item.url && !existingUrls.has(String(item.url).toLowerCase())) {
                                mergedList.push(item);
                            }
                        }
                        searchRes = { ...searchRes, ok: true, results: mergedList.slice(0, 7) };
                    }
                }
                if (searchRes.ok && searchRes.results.length > 0) {
                    retrievedSearchResults = searchRes.results;
                    const lines = searchRes.results.map((r, i) => {
                        const timeTag = (r.publishedAt || r.pubDate) ? `[${r.publishedAt || r.pubDate}${r.source ? ` | ${r.source}` : ''}] ` : (r.source ? `[${r.source}] ` : '');
                        return `${i + 1}. ${timeTag}${r.title}${r.snippet ? ` — ${r.snippet}` : ''}${r.url ? ` (${r.url})` : ''}`;
                    });
                    const noCombinedEntityAlert = entityMissingOfficialRecord
                        ? `\n\n[CRITICAL ENTITY VERIFICATION ALERT — UNCONFIRMED / NON-EXISTENT MODEL]: Live news & web search found NO official record combining "${searchRes.coreTokens.join(' ')}" as an existing or launched product/model as of ${exactIsoTimestamp}. Therefore you MUST:\n1. Put the MOST RECENT verified real-time update (with exact timestamp from above) AND clearly state upfront in the user's language that NO official "${searchRes.coreTokens.join(' ')}" product/model exists or has been launched (status: UNVERIFIED / DOES NOT EXIST).\n2. NEVER invent specs, feature tables, or guessed launch dates for it.\n3. Briefly list only verified real-world alternatives explicitly shown in [LIVE NEWS & WEB SEARCH RESULTS] above.`
                        : '';
                    webSearchHint = `\n\n[LIVE NEWS & WEB SEARCH RESULTS (Newest Timestamp First — Verified as of ${exactIsoTimestamp})]:\n${lines.join('\n').slice(0, 2400)}${noCombinedEntityAlert}\n\nREAL-TIME FACT ACCURACY RULE: Put the MOST RECENT verified real-time update (with its exact date/time) at the VERY TOP. Ground your answer strictly in [LIVE NEWS & WEB SEARCH RESULTS] and [CURRENT SYSTEM DATE & TIME] (${exactIsoTimestamp}). NEVER invent model names, launch dates, specs, feature tables, or URLs.`;
                } else {
                    const reasonNote = searchRes.offline ? 'Network/internet appears offline.' : 'Live search found NO official record or announcement matching that product/model.';
                    try { console.warn('[NORA-AI] Web search unavailable/unconfirmed:', reasonNote); } catch (_) {}
                    webSearchHint = `\n\n[LIVE WEB SEARCH STATUS as of ${exactIsoTimestamp}]: ${reasonNote} Do NOT invent product details, feature tables, or guessed launch dates. State clearly upfront in the user's language that no official verified record exists for this query right now.`;
                }
            }
        }

        if (!options.skipAutoWebSearch && !isVoiceCall && (isResearch || /\b10\.\d{4,9}\/|\b\d{4}\.\d{4,5}\b/.test(effectivePrompt))) {
            academicCheck = await this.verifyAcademicSources(effectivePrompt, retrievedSearchResults, 2500).catch(() => ({ verified: [], unverified: [] }));
        }
        let academicVerificationHint = '';
        if (academicCheck.verified.length > 0 || academicCheck.unverified.length > 0) {
            const vLines = academicCheck.verified.map((v, i) =>
                `${i + 1}. [${v.status}] ${v.title}${v.authors ? ` — ${v.authors}` : ''}${v.year ? ` (${v.year})` : ''}${v.venue ? ` | ${v.venue}` : ''}${v.id ? ` | ID: ${v.id}` : ''}${v.url ? ` | ${v.url}` : ''}`
            );
            const uLines = academicCheck.unverified.map((u, i) =>
                `${i + 1}. [UNVERIFIED] ${u.type.toUpperCase()} "${u.id}" could not be verified (${u.reason}).`
            );
            academicVerificationHint = `\n\n[ACADEMIC SOURCE & DOI VERIFICATION]:${vLines.length ? `\nVerified/Retrieved:\n${vLines.join('\n').slice(0, 1400)}` : ''}${uLines.length ? `\nUnverified Identifiers:\n${uLines.join('\n')}` : ''}\nSOURCE RULE: Cite ONLY verified metadata above. NEVER fabricate authors, DOIs, section/page numbers, or claim an unverified paper exists or proves something.`;
        }

        const jobResearchHint = isJobSearch
            ? '\n\n[JOB & RESEARCH RESPONSE FORMAT]: Keep your summary crisp (1-2 sentences, zero fabricated links, no tool-call XML/JSON).'
            : '\n\n[DIRECT RESPONSE RULE]: Answer directly in clean text/markdown. NEVER emit tool-call syntax or <function=...> tags.';

        const hasLiveScreen = Boolean(pageContext && (pageContext.includeScreenContext || pageContext.screenshotDataUrl || pageContext.activeMedia || pageContext.selection || pageContext.forceDiagnostics) && (
            pageContext.text || pageContext.screenshotDataUrl || pageContext.activeMedia || pageContext.selection ||
            (Array.isArray(pageContext.headings) && pageContext.headings.length > 0) ||
            (Array.isArray(pageContext.quizOptions) && pageContext.quizOptions.length > 0) ||
            (pageContext.url && /^https?:|^nora:/i.test(pageContext.url))
        ));
        const liveScreenHint = hasLiveScreen
            ? '\n\n[LIVE SCREEN & MEDIA VISION ACCESS (MANDATORY)]: A live captured screenshot image of the active browser screen IS ATTACHED (when supported) alongside structured [Active Browser Context] (active playing `<video>`/Reel/Short state, creator, caption, audio track, page URL, title, visible headings, image alt descriptions, quiz/MCQ items, selected text, diagnostics, and visible page text). CRITICAL RULE: NEVER say "मैं स्क्रीन पर अभी क्या चल रहा है, यह सीधे देख नहीं पा रही हूँ" or claim you cannot see the screen when a screenshot or [Active Browser Context] is attached. Inspect the attached screenshot image and DOM/media metadata directly and immediately describe/explain what is actually visible on screen in natural Hindi/Hinglish/English matching the user, without hallucinating off-screen details.'
            : '\n\n[FOCUS STRICTLY ON USER QUERY]: Answer ONLY the user\'s question and conversation history. NEVER dump unrequested browser page tables, shortcut lists, internal nora://newtab contents, or console/CSP warnings.';

        const tabDiagHint = (hasLiveScreen && pageContext && pageContext.problemSummary)
            ? `\n\n[ACTIVE TAB DIAGNOSTIC ALERT]: Issues were detected on this tab (${pageContext.problemSummary}). When relevant or when the user asks what is wrong / what is happening on this tab, explain these exact problems clearly and give concrete steps to fix them.`
            : '';

        const langFollowUpHint = (this.isLanguageFollowUp(effectivePrompt) && Array.isArray(effectiveHistory) && effectiveHistory.length > 0)
            ? '\n\n[LANGUAGE FOLLOW-UP RULE]: The user asked to switch language or translate your immediately preceding answer/topic. Translate or answer ONLY that exact preceding topic cleanly — do NOT invent or dump unrelated page content, tables, shortcuts, or warnings.'
            : '';

        const fullSystemPrompt = (typeof options.systemPromptOverride === 'string' && options.systemPromptOverride.trim())
            ? (`${ZERO_HALLUCINATION_PRIORITY_RULE}\n\n${options.systemPromptOverride.trim()}${currentDateHint}`)
            : (`${ZERO_HALLUCINATION_PRIORITY_RULE}\n\n${cfg.systemPrompt}${currentDateHint}${genderHint}${haryanviHint}${moodToneHint}${detailModeHint}${shortFollowUpHint}${routeVerificationHint}${browserComparisonHint}${antiSycophancyHint}${deterministicMathHint}${accuracyAndClassificationHint}${mathVerificationHint}${busyBeaverGuardHint}${langFollowUpHint}${voiceCallHint}${productRecommendationHint}${priorMemoryHint}${webSearchHint}${academicVerificationHint}${jobResearchHint}${liveScreenHint}${tabDiagHint}`);
        let activeMessages = buildBudgetedMessages(fullSystemPrompt, effectiveHistory, contextualText);

        const controller = new AbortController();
        const reqState = { controller, cancelled: false, timedOut: false };
        this.activeControllers.set(requestId, reqState);
        this.activeRequests++;

        const perAttemptTimeoutMs = (isVoiceCall && !isDetailMode) ? 3000 : cfg.timeoutMs;
        const effectiveReqTimeoutMs = (isVoiceCall && !isDetailMode) ? 3000 : cfg.timeoutMs;
        const voiceFailoverDeadlineAt = (isVoiceCall && !isDetailMode) ? (Date.now() + 6500) : 0;

        let lastError = null;
        let toolChoiceRetries = 0;
        let disableToolsForRetry = false;

        let orderedProviders = sendMultimodalImages
            ? [...effectiveProviders].sort((a, b) => {
                const aCfgVis = cfg.visionModel && a && a.model === cfg.visionModel ? 2 : (isVisProvider(a) ? 1 : 0);
                const bCfgVis = cfg.visionModel && b && b.model === cfg.visionModel ? 2 : (isVisProvider(b) ? 1 : 0);
                return bCfgVis - aCfgVis;
            })
            : effectiveProviders;
        if (isVoiceCall && !sendMultimodalImages) {
            const fastVoiceProviders = [];
            const seenVoiceSig = new Set();
            const pushFastVoice = (pObj) => {
                if (!pObj || !pObj.apiKey) return;
                const sig = `${pObj.baseUrl}::${pObj.apiKey}::${pObj.model}`;
                if (seenVoiceSig.has(sig)) return;
                seenVoiceSig.add(sig);
                fastVoiceProviders.push(pObj);
            };
            const firstGroq = orderedProviders.find(p => p && /api\.groq\.com/i.test(p.baseUrl || '') && p.apiKey);
            const firstGemini = orderedProviders.find(p => p && /generativelanguage\.googleapis\.com/i.test(p.baseUrl || '') && p.apiKey);
            const firstSarvam = orderedProviders.find(p => p && /api\.sarvam\.ai/i.test(p.baseUrl || '') && p.apiKey);
            if (firstGroq) pushFastVoice({ ...firstGroq, model: 'llama-3.3-70b-versatile' });
            if (firstGemini) pushFastVoice(firstGemini);
            if (firstSarvam) pushFastVoice(firstSarvam);
            if (firstGroq) pushFastVoice({ ...firstGroq, model: 'openai/gpt-oss-20b' });
            for (const p of orderedProviders) {
                if (!isDetailMode && p && /120b/i.test(p.model || '') && fastVoiceProviders.length > 0) continue;
                pushFastVoice(p);
            }
            orderedProviders = fastVoiceProviders.slice(0, isDetailMode ? 5 : 4);
        }

        const isToolChoiceMismatchMsg = (msg) => /tool.?choice|called a tool|tool_use_failed|tool_call|function.?call/i.test(String(msg || ''));

        const preparePlainTextRetryMessages = async () => {
            disableToolsForRetry = true;
            let fallbackSearchNote = '';
            if (!webSearchRan && !hasAttachments && this.needsLiveWebSearch(effectivePrompt, userHistory)) {
                webSearchRan = true;
                const sRes = await this.fetchWebSearchSnippets(effectivePrompt, isVoiceCall ? 3000 : 5000).catch(() => ({ ok: false, results: [] }));
                if (sRes && sRes.ok && sRes.results.length > 0) {
                    const sLines = sRes.results.map((r, i) => `${i + 1}. ${r.title}${r.snippet ? ` — ${r.snippet}` : ''}${r.url ? ` (${r.url})` : ''}`);
                    fallbackSearchNote = `\n\n[LIVE WEB SEARCH RESULTS]:\n${sLines.join('\n').slice(0, 1800)}`;
                }
            }
            const retryUserContent = sendMultimodalImages
                ? [
                    { type: 'text', text: String(contextualText || effectivePrompt || '').slice(0, 6000) },
                    ...imageAttachments.slice(0, 3).map(a => ({
                        type: 'image_url',
                        image_url: { url: a.imageDataUrl }
                    }))
                ]
                : String(contextualText || effectivePrompt || '').slice(0, 6000);
            activeMessages = [
                {
                    role: 'system',
                    content: `${String(fullSystemPrompt || '')}${fallbackSearchNote}\n\nIMPORTANT: Do NOT call any tools or functions. Answer directly in clean text or markdown using the provided context.`
                },
                { role: 'user', content: retryUserContent }
            ];
        };

        let activeAttemptTimer = null;
        try {
            for (let pIdx = 0; pIdx < orderedProviders.length; pIdx++) {
                if (reqState.cancelled) break;
                if (voiceFailoverDeadlineAt && (voiceFailoverDeadlineAt - Date.now()) < 350) {
                    reqState.timedOut = true;
                    break;
                }
                const provider = orderedProviders[pIdx];
                const endpoint = provider.baseUrl.endsWith('/chat/completions')
                    ? provider.baseUrl
                    : `${provider.baseUrl}/chat/completions`;
                const isSarvamChat = /api\.sarvam\.ai/i.test(endpoint);

                const reqModel = provider.model;
                const voiceMaxTokens = isDetailMode
                    ? Math.min(Number(cfg.max_tokens) || 4096, 1600)
                    : 120;
                const payload = {
                    model: reqModel,
                    stream: !isSarvamChat,
                    temperature: isVoiceCall ? 0.2 : cfg.temperature,
                    max_tokens: isVoiceCall ? voiceMaxTokens : Math.max(2048, Number(cfg.max_tokens) || 4096),
                    messages: activeMessages
                };
                if (isVoiceCall && !isDetailMode && /api\.groq\.com/i.test(provider.baseUrl || '') && /(gpt-oss|qwen3)/i.test(reqModel || '')) {
                    payload.reasoning_effort = 'low';
                }
                // Never send tools alongside tool_choice: 'none'; omit both when disabled or empty
                const requestedTools = (!isSarvamChat && !disableToolsForRetry && options.tool_choice !== 'none' && Array.isArray(options.tools) && options.tools.length > 0)
                    ? options.tools
                    : null;
                if (requestedTools) {
                    payload.tools = requestedTools;
                    payload.tool_choice = options.tool_choice || 'auto';
                } else {
                    delete payload.tools;
                    delete payload.tool_choice;
                }

                // Per-provider AbortController so a >3s timeout/429 on Groq/Gemini cleanly fails over to the next free provider
                const attemptCtrl = new AbortController();
                const onParentAbort = () => {
                    try { attemptCtrl.abort(); } catch (_) {}
                };
                if (controller.signal.aborted) onParentAbort();
                else controller.signal.addEventListener('abort', onParentAbort, { once: true });

                let attemptTimedOut = false;
                let gotFirstToken = false;
                const resetAttemptTimer = () => {
                    if (activeAttemptTimer) clearTimeout(activeAttemptTimer);
                    const budgetMs = voiceFailoverDeadlineAt
                        ? Math.max(300, Math.min(gotFirstToken ? 4200 : perAttemptTimeoutMs, voiceFailoverDeadlineAt - Date.now()))
                        : perAttemptTimeoutMs;
                    activeAttemptTimer = setTimeout(() => {
                        attemptTimedOut = true;
                        try { attemptCtrl.abort(); } catch (_) {}
                    }, budgetMs);
                };
                resetAttemptTimer();

                const reqHeaders = { 'Content-Type': 'application/json' };
                if (isSarvamChat) {
                    reqHeaders['api-subscription-key'] = provider.apiKey;
                } else {
                    reqHeaders['Authorization'] = `Bearer ${provider.apiKey}`;
                }

                let res = null;
                try {
                    res = await fetch(endpoint, {
                        method: 'POST',
                        headers: reqHeaders,
                        body: JSON.stringify(payload),
                        signal: attemptCtrl.signal
                    });
                } catch (attemptErr) {
                    if (activeAttemptTimer) { clearTimeout(activeAttemptTimer); activeAttemptTimer = null; }
                    controller.signal.removeEventListener('abort', onParentAbort);
                    if (reqState.cancelled) throw attemptErr;
                    lastError = attemptTimedOut
                        ? `Provider ${reqModel} timed out (>${Math.round(perAttemptTimeoutMs / 1000)}s)`
                        : (attemptErr && attemptErr.message ? attemptErr.message : String(attemptErr));
                    if (pIdx < orderedProviders.length - 1) {
                        continue;
                    }
                    if (attemptTimedOut) reqState.timedOut = true;
                    throw attemptErr;
                }

                if (!res.ok) {
                    if (activeAttemptTimer) { clearTimeout(activeAttemptTimer); activeAttemptTimer = null; }
                    controller.signal.removeEventListener('abort', onParentAbort);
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
                                ? `${contextualText}\n\n[System Note: Vision image request fell back to DOM metadata. Answer strictly from the extracted [Active Browser Context] page title, URL, active media/video creator & caption, image alt descriptions, and visible page text above without inventing unseen visual details.]`
                                : `${contextualText}\n\n[System Note: The active AI provider (${reqModel}) is text-only and cannot inspect image pixels. Do NOT guess the image contents from its filename. Inform the user clearly that pixel vision requires a vision model key in data/nora-ai.json.]`;
                            activeMessages = [
                                { role: 'system', content: String(fullSystemPrompt || '') },
                                ...activeMessages.slice(1, -1).map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : '' })),
                                { role: 'user', content: noteText.slice(0, 6000) }
                            ];
                            pIdx = -1;
                            continue;
                        }
                    }

                    const isToolChoiceError = (res.status === 400 || res.status === 422 || res.status === 500)
                        && isToolChoiceMismatchMsg(errMsg);
                    if (isToolChoiceError && toolChoiceRetries < orderedProviders.length + 1) {
                        toolChoiceRetries++;
                        await preparePlainTextRetryMessages();
                        // If no tools were passed and this provider still attempted a tool call, advance to next provider or add plain Groq fallback
                        if (!requestedTools && pIdx === orderedProviders.length - 1 && /api\.groq\.com/i.test(provider.baseUrl || '') && reqModel !== 'llama-3.3-70b-versatile') {
                            orderedProviders = [...orderedProviders, { ...provider, model: 'llama-3.3-70b-versatile' }];
                        } else if (requestedTools) {
                            pIdx = pIdx - 1;
                        }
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
                        if (provider.apiKey && this._deadApiKeys) {
                            this._deadApiKeys.set(provider.apiKey, Date.now());
                        }
                        if (!lastError || /^NORA AI authentication failed/i.test(lastError)) {
                            lastError = 'NORA AI authentication failed. Please verify your groqApiKey / geminiApiKey in data/nora-auth.json or data/nora-ai.json.';
                        }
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

                    const safeHttpMsg = isToolChoiceMismatchMsg(errMsg)
                        ? 'NORA could not complete that response cleanly. Please try again.'
                        : `NORA AI error (HTTP ${res.status}): ${String(errMsg || 'Request failed').trim()}`;
                    const httpErr = {
                        ok: false,
                        error: safeHttpMsg
                    };
                    onError(httpErr);
                    return httpErr;
                }

                // Stream OpenAI-compatible SSE chunks live (or non-streaming JSON for Sarvam Chat)
                let fullText = '';
                let buffer = '';
                let streamToolChoiceRetryNeeded = false;
                let streamLengthTruncated = false;
                const decoder = new TextDecoder('utf-8');

                try {
                    if (isSarvamChat) {
                        const rawJson = await res.json().catch(() => null);
                        resetAttemptTimer();
                        const sarvamText = rawJson?.choices?.[0]?.message?.content || '';
                        fullText = String(sarvamText || '');
                        if (fullText) {
                            gotFirstToken = true;
                            onChunk(fullText);
                        }
                    } else if (res.body && typeof res.body.getReader === 'function') {
                        const reader = res.body.getReader();
                        while (true) {
                            const { done, value } = await reader.read();
                            if (done) break;
                            resetAttemptTimer();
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
                                        const rawErr = String(parsed.error.message || parsed.error || '');
                                        if (isToolChoiceMismatchMsg(rawErr) && !fullText && toolChoiceRetries < orderedProviders.length + 1) {
                                            streamToolChoiceRetryNeeded = true;
                                            break;
                                        }
                                        const safeErrMsg = isToolChoiceMismatchMsg(rawErr)
                                            ? 'NORA could not complete that response right now. Please try again.'
                                            : `NORA AI error: ${rawErr}`;
                                        const streamErr = { ok: false, error: safeErrMsg };
                                        onError(streamErr);
                                        return streamErr;
                                    }
                                    const choiceDelta = parsed?.choices?.[0]?.delta;
                                    const choiceFinish = parsed?.choices?.[0]?.finish_reason;
                                    if (choiceFinish === 'length') {
                                        streamLengthTruncated = true;
                                    }
                                    if (choiceDelta && Array.isArray(choiceDelta.tool_calls) && !requestedTools && !fullText && toolChoiceRetries < orderedProviders.length + 1) {
                                        streamToolChoiceRetryNeeded = true;
                                        break;
                                    }
                                    const delta = choiceDelta?.content || '';
                                    if (delta) {
                                        if (!gotFirstToken) {
                                            gotFirstToken = true;
                                            resetAttemptTimer();
                                        }
                                        fullText += delta;
                                        onChunk(delta);
                                    }
                                } catch (e) {}
                            }
                            if (streamToolChoiceRetryNeeded) {
                                try { await reader.cancel(); } catch (_) {}
                                break;
                            }
                        }
                    } else {
                        const rawText = await res.text();
                        fullText = rawText;
                        if (fullText) onChunk(fullText);
                    }
                } catch (readErr) {
                    if (activeAttemptTimer) { clearTimeout(activeAttemptTimer); activeAttemptTimer = null; }
                    controller.signal.removeEventListener('abort', onParentAbort);
                    if (reqState.cancelled) throw readErr;
                    if (!fullText && pIdx < orderedProviders.length - 1) {
                        lastError = attemptTimedOut ? `Provider ${reqModel} timed out` : (readErr && readErr.message ? readErr.message : String(readErr));
                        continue;
                    }
                    if (!fullText) {
                        if (attemptTimedOut) reqState.timedOut = true;
                        throw readErr;
                    }
                } finally {
                    if (activeAttemptTimer) { clearTimeout(activeAttemptTimer); activeAttemptTimer = null; }
                    controller.signal.removeEventListener('abort', onParentAbort);
                }

                if (streamToolChoiceRetryNeeded) {
                    toolChoiceRetries++;
                    await preparePlainTextRetryMessages();
                    if (!requestedTools && pIdx === orderedProviders.length - 1 && /api\.groq\.com/i.test(provider.baseUrl || '') && reqModel !== 'llama-3.3-70b-versatile') {
                        orderedProviders = [...orderedProviders, { ...provider, model: 'llama-3.3-70b-versatile' }];
                    } else if (requestedTools) {
                        pIdx = pIdx - 1;
                    }
                    continue;
                }

                const finalReply = this.ensureCleanSentenceCompletion(fullText.trim(), streamLengthTruncated);
                if (!finalReply) {
                    if (pIdx < orderedProviders.length - 1) continue;
                    const emptyErr = { ok: false, error: 'NORA AI returned an empty response. Please try again.' };
                    onError(emptyErr);
                    return emptyErr;
                }

                let fullOutputText = finalReply;
                if (isResearch || academicCheck.verified.length > 0 || academicCheck.unverified.length > 0) {
                    const allowedUrls = new Set();
                    const allowedIds = new Set();
                    const promptIds = this.extractIdentifiersFromText(effectivePrompt);
                    promptIds.dois.forEach(d => allowedIds.add(d.toLowerCase()));
                    promptIds.arxivIds.forEach(a => allowedIds.add(a.toLowerCase()));
                    for (const r of retrievedSearchResults) {
                        if (r && r.url) allowedUrls.add(String(r.url).toLowerCase());
                    }
                    for (const v of academicCheck.verified) {
                        if (v && v.url) allowedUrls.add(String(v.url).toLowerCase());
                        if (v && v.id) allowedIds.add(String(v.id).toLowerCase());
                    }
                    fullOutputText = this.sanitizeUnverifiedAcademicRefs(fullOutputText, allowedUrls, allowedIds);
                }
                let spokenText = '';
                if (isJobSearch && verifiedJobs.length > 0) {
                    const jobCardsMd = verifiedJobs.map((j, idx) => {
                        const meta = [j.company, j.portal, j.postedAgo, j.location].filter(Boolean).join(' • ');
                        return `${idx + 1}. **[${j.title}](${j.url})**${meta ? ` — ${meta}` : ''}`;
                    }).join('\n');
                    const headerBlock = `\n\n**Fresh Jobs (Last 24 Hours):**\n${jobCardsMd}`;
                    fullOutputText = `${finalReply}${headerBlock}`;
                    spokenText = finalReply.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1').replace(/https?:\/\/\S+/g, '').trim();
                    onChunk(headerBlock);
                }

                // Persist turn to this user's isolated history unless ephemeral
                if (!options.ephemeral) {
                    userHistory.push({ role: 'user', content: String(effectivePrompt || contextualText).slice(0, 1800) });
                    userHistory.push({ role: 'assistant', content: fullOutputText });
                    while (userHistory.length > this.maxHistory) {
                        userHistory.shift();
                    }
                }

                const doneRes = {
                    ok: true,
                    text: fullOutputText,
                    spokenText: spokenText || undefined,
                    jobs: verifiedJobs.length > 0 ? verifiedJobs : undefined,
                    assistantName: 'NORA AI',
                    userId
                };
                onDone(doneRes);
                return doneRes;
            }

            const finalLastErr = isToolChoiceMismatchMsg(lastError)
                ? 'NORA could not complete that response cleanly. Please try again.'
                : lastError;
            const exhaustedErr = {
                ok: false,
                error: finalLastErr || 'NORA AI could not complete that request.'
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
                    error: `NORA AI request timed out after ${Math.max(1, Math.round(effectiveReqTimeoutMs / 1000))}s. Please try again.`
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
            if (activeAttemptTimer) clearTimeout(activeAttemptTimer);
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

    isNoiseTranscript(txt, dataObj = null) {
        const t = String(txt || '').replace(/<\|[^|>]+\|>/g, '').trim();
        if (!t) return true;
        // Reject Korean, Arabic/Urdu, CJK, Japanese, Cyrillic scripts only
        if (/[\uAC00-\uD7AF\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\u0400-\u04FF]/.test(t)) return true;
        // Reject bracketed sound tags or punctuation-only fragments
        if (/^(\[[^\]]*\]|\([^)]*\)|[.…,?!\s-]+)$/i.test(t)) return true;
        // Require at least 2 meaningful characters & reject pure background filler chatter
        const meaningful = t.replace(/[\s.,!?;:'"()[\]{}\-–—_…]+/g, '');
        if (meaningful.length < 2) return true;
        const cleanedLower = t.replace(/[.!?,;:'"\s]+/g, ' ').trim().toLowerCase();
        if (/^(oh|ah|uh|um|hm|hmm|eh|mhm|uhh|umm|you|bye|thank you|thanks for watching|subtitles by|amara\.org|mbc)$/i.test(cleanedLower)) return true;
        const seg0 = (dataObj && Array.isArray(dataObj.segments) && dataObj.segments.length > 0) ? dataObj.segments[0] : null;
        if (seg0 && typeof seg0.no_speech_prob === 'number') {
            if (t.length < 2 && seg0.no_speech_prob > 0.92) return true;
            if (seg0.no_speech_prob > 0.75 && /^(thank you\.?|thanks for watching\.?|bye\.?|you)$/i.test(t)) return true;
        }
        return false;
    }

    /**
     * Transcribe spoken audio via Groq Whisper (`whisper-large-v3-turbo`)
     * using a temporary file strictly inside .build-tmp.
     */
    async transcribeAudio(audioBytes, options = {}) {
        if (!audioBytes || (!audioBytes.byteLength && !audioBytes.length)) {
            return { ok: false, error: 'No audio recorded.' };
        }

        const cfg = this.loadConfig();
        const sarvamApiKey = cfg.sarvamApiKey || '';
        const rawProviders = (cfg.providers || []).filter(p => p && p.apiKey);
        const seenAuth = new Set();
        const providers = [];
        for (const p of rawProviders) {
            const base = String(p.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
            const keySig = `${base}::${p.apiKey}`;
            if (!seenAuth.has(keySig)) {
                seenAuth.add(keySig);
                providers.push(p);
            }
        }
        if (!sarvamApiKey && providers.length === 0) {
            return { ok: false, error: 'Voice transcription requires a Sarvam AI or Whisper API key in data/nora-ai.json.' };
        }

        const rawMime = String(options.mimeType || 'audio/webm');
        const mimeType = rawMime.split(';')[0].trim() || 'audio/webm';
        const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('wav') ? 'wav' : mimeType.includes('mp3') || mimeType.includes('mpeg') ? 'mp3' : 'webm';
        const buffer = Buffer.isBuffer(audioBytes) ? audioBytes : Buffer.from(audioBytes);
        const explicitLang = (options.language === 'hi' || options.language === 'en') ? options.language : '';

        try {
            const sttDeadlineAt = Date.now() + 2500;
            const remainingSttMs = () => sttDeadlineAt - Date.now();
            let lastErr = 'Voice transcription failed.';
            let sarvamReturnedCleanEmpty = false;

            // 1. Primary: Sarvam AI Speech-to-Text (strict 2.5s max budget across STT)
            if (sarvamApiKey && remainingSttMs() > 250) {
                const sarvamLang = explicitLang === 'hi' ? 'hi-IN' : (explicitLang === 'en' ? 'en-IN' : 'unknown');
                for (const sarvamModel of ['saarika:v2.5', 'saaras:v3']) {
                    const rem = remainingSttMs();
                    if (rem < 400) break;
                    const sForm = new FormData();
                    sForm.append('file', new Blob([buffer], { type: mimeType }), `voice.${ext}`);
                    sForm.append('model', sarvamModel);
                    sForm.append('language_code', sarvamLang);
                    try {
                        const sRes = await fetch('https://api.sarvam.ai/speech-to-text', {
                            method: 'POST',
                            headers: { 'api-subscription-key': sarvamApiKey },
                            body: sForm,
                            signal: AbortSignal.timeout(Math.min(2500, rem))
                        });
                        if (sRes.ok) {
                            const sData = await sRes.json();
                            const rawText = sData && typeof sData.transcript === 'string' ? sData.transcript.trim() : '';
                            const text = this.isNoiseTranscript(rawText, sData) ? '' : rawText;
                            try { console.log('[NORA Sarvam STT]', text || '(filtered/empty)', sData.language_code || ''); } catch (_) {}
                            if (text) {
                                return { ok: true, text, provider: `sarvam:${sarvamModel}`, languageCode: sData.language_code || '' };
                            }
                            sarvamReturnedCleanEmpty = true;
                            break;
                        }
                        const errTxt = await sRes.text().catch(() => '');
                        lastErr = `Sarvam STT HTTP ${sRes.status}: ${errTxt.slice(0, 180)}`;
                        if (sRes.status === 401 || sRes.status === 403 || sRes.status === 400) break;
                    } catch (err) {
                        lastErr = `Sarvam STT error: ${err && err.message ? err.message : String(err)}`;
                        if (err && err.name === 'TimeoutError') break;
                    }
                }
            }

            if (sarvamReturnedCleanEmpty) {
                return { ok: true, text: '', filtered: true, provider: 'sarvam' };
            }

            // 2. Fallback: Groq/OpenAI Whisper only (skip non-Whisper endpoints like Gemini/OpenRouter; strict remaining 3.5s budget)
            const whisperProviders = providers.filter(p => {
                const b = String(p && p.baseUrl || '');
                return !/generativelanguage\.googleapis\.com|openrouter\.ai/i.test(b);
            });
            for (const provider of whisperProviders) {
                const rem = remainingSttMs();
                if (rem < 500) break;
                const base = String(provider.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
                const url = `${base}/audio/transcriptions`;
                const form = new FormData();
                form.append('file', new Blob([buffer], { type: mimeType }), `voice.${ext}`);
                form.append('model', options.model || 'whisper-large-v3-turbo');
                form.append('response_format', 'verbose_json');
                form.append('temperature', '0');
                if (explicitLang) {
                    form.append('language', explicitLang);
                }

                try {
                    const res = await fetch(url, {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${provider.apiKey}` },
                        body: form,
                        signal: AbortSignal.timeout(Math.min(2500, rem))
                    });
                    if (!res.ok) {
                    if (activeAttemptTimer) { clearTimeout(activeAttemptTimer); activeAttemptTimer = null; }
                    controller.signal.removeEventListener('abort', onParentAbort);
                        const errTxt = await res.text().catch(() => '');
                        lastErr = `HTTP ${res.status}: ${errTxt.slice(0, 180)}`;
                        continue;
                    }
                    const data = await res.json();
                    const rawText = data && typeof data.text === 'string' ? data.text.trim() : '';
                    const text = this.isNoiseTranscript(rawText, data) ? '' : rawText;
                    try { console.log('[NORA Whisper]', text || '(filtered/empty)'); } catch (_) {}
                    return { ok: true, text, filtered: !text, provider: provider.name };
                } catch (err) {
                    lastErr = err && err.message ? err.message : String(err);
                }
            }
            return { ok: false, error: lastErr };
        } finally {}
    }
}

module.exports = NoraAI;
