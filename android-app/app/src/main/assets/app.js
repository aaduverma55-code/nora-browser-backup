const DEFAULT_SHORTCUTS = [
  { title: 'Google', url: 'https://www.google.com', badge: 'G' },
  { title: 'YouTube', url: 'https://m.youtube.com', badge: 'YT' },
  { title: 'GitHub', url: 'https://github.com', badge: 'GH' },
  { title: 'Wikipedia', url: 'https://en.m.wikipedia.org', badge: 'W' },
  { title: 'DuckDuckGo', url: 'https://duckduckgo.com', badge: 'D' },
  { title: 'News', url: 'https://news.google.com', badge: 'N' }
];

const ENGINES = {
  nora: 'file:///android_asset/search.html?q=',
  duckduckgo: 'https://duckduckgo.com/?q=',
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  wikipedia: 'https://en.m.wikipedia.org/wiki/Special:Search?search='
};

const STORAGE_KEYS = {
  shortcuts: 'nora_mobile_shortcuts_v1',
  notes: 'nora_mobile_notes_v1',
  engine: 'nora_mobile_engine_v1',
  aiVoice: 'nora_ai_selected_voice',
  aiAutoSpeak: 'nora_ai_autospeak',
  aiHistory: 'nora_mobile_ai_history_v1',
  aiActiveId: 'nora_mobile_ai_active_v1'
};

const AI_VOICE_PROFILES = {
  voice2: { label: '1. Male (Indian Male)', pitch: 0.90, rate: 1.18, index: 1, gender: 'male' },
  voice1: { label: '2. Female (Indian Female)', pitch: 1.08, rate: 1.20, index: 0, gender: 'female' },
  voice3: { label: '3. Haryanvi (Desi Tone)', pitch: 0.86, rate: 1.15, index: 2, gender: 'male', forceHindi: true },
  voice4: { label: '4. Warm Neural', pitch: 0.98, rate: 1.18, index: 3, gender: 'female' }
};

let cachedMobileVoices = [];
let mobileSpeechKeepAlive = null;
function refreshMobileVoices() {
  try {
    if (window.speechSynthesis && window.speechSynthesis.getVoices) {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) cachedMobileVoices = list;
    }
  } catch {}
  return cachedMobileVoices;
}
try {
  refreshMobileVoices();
  if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
    window.speechSynthesis.addEventListener('voiceschanged', refreshMobileVoices);
  }
} catch {}

function cleanSpeechText(raw) {
  return String(raw || '')
    .replace(/!\[([^\]]*)\]\([^)\s]+\)/g, '$1 ')
    .replace(/【[^】]*】/g, ' ')
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/<br\s*\/?>/gi, '. ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1')
    .replace(/data:image\/[^\s)]+/gi, ' ')
    .replace(/https?:\/\/\S+/g, ' link ')
    .replace(/\|[-:\s|]+\|/g, ' ')
    .replace(/[—–]+/g, ', ')
    .replace(/[#*_~>|`^=+\\[\]{}]+/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectMobileSpeechLang(clean) {
  if (/[\u0900-\u097F]/.test(clean)) return { lang: 'hi-IN', isHindi: true };
  if (/[\u0980-\u09FF]/.test(clean)) return { lang: 'bn-IN', isHindi: false };
  if (/[\u0B80-\u0BFF]/.test(clean)) return { lang: 'ta-IN', isHindi: false };
  if (/[\u0C00-\u0C7F]/.test(clean)) return { lang: 'te-IN', isHindi: false };
  if (/[\u0A80-\u0AFF]/.test(clean)) return { lang: 'gu-IN', isHindi: false };
  if (/[\u0A00-\u0A7F]/.test(clean)) return { lang: 'pa-IN', isHindi: false };
  if (/[\u0600-\u06FF]/.test(clean)) return { lang: 'ar-SA', isHindi: false };
  if (/[\u3040-\u30FF]/.test(clean)) return { lang: 'ja-JP', isHindi: false };
  if (/[\uAC00-\uD7AF]/.test(clean)) return { lang: 'ko-KR', isHindi: false };
  if (/[\u4E00-\u9FFF]/.test(clean)) return { lang: 'zh-CN', isHindi: false };
  if (/[\u0400-\u04FF]/.test(clean)) return { lang: 'ru-RU', isHindi: false };
  if (/\b(kya|hai|hain|kaise|kaisa|bhai|yaar|acha|achha|theek|thik|haan|nahi|karo|batao|bata|samjhao|ke haal|ghana|mahra|tane|namaste|kripya|mujhe|aap)\b/i.test(clean)) {
    return { lang: 'hi-IN', isHindi: true };
  }
  return { lang: 'en-IN', isHindi: false };
}

function splitMobileChunks(text, maxLen = 280) {
  const sentences = String(text || '').split(/(?<=[.!?\u0964\n])\s+/);
  const chunks = [];
  let cur = '';
  for (const s of sentences) {
    if (!s) continue;
    if ((cur + ' ' + s).trim().length <= maxLen) {
      cur = (cur ? cur + ' ' : '') + s;
    } else {
      if (cur) chunks.push(cur);
      if (s.length <= maxLen) {
        cur = s;
      } else {
        const words = s.split(/\s+/);
        let part = '';
        for (const w of words) {
          if ((part + ' ' + w).trim().length <= maxLen) {
            part = (part ? part + ' ' : '') + w;
          } else {
            if (part) chunks.push(part);
            part = w;
          }
        }
        cur = part;
      }
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

function setMobileTtsStatus(msg) {
  const el = document.getElementById('ai-tts-status');
  if (el) el.textContent = msg || '';
}

function stopAiSpeech() {
  if (mobileSpeechKeepAlive) {
    clearInterval(mobileSpeechKeepAlive);
    mobileSpeechKeepAlive = null;
  }
  try {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  } catch {}
  try {
    if (window.NoraAndroid && typeof window.NoraAndroid.stopSpeech === 'function') {
      window.NoraAndroid.stopSpeech();
    }
  } catch {}
  setMobileTtsStatus('Stopped');
}

function ensureMobileVoicesLoaded(timeoutMs = 350) {
  return new Promise((resolve) => {
    if (cachedMobileVoices && cachedMobileVoices.length > 0) {
      resolve(cachedMobileVoices);
      return;
    }
    if (!window.speechSynthesis || !window.speechSynthesis.getVoices) {
      resolve([]);
      return;
    }
    const existing = refreshMobileVoices();
    if (existing && existing.length > 0) {
      resolve(existing);
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try { window.speechSynthesis.removeEventListener('voiceschanged', finish); } catch {}
      resolve(refreshMobileVoices());
    };
    try { window.speechSynthesis.addEventListener('voiceschanged', finish); } catch {}
    setTimeout(finish, timeoutMs);
  });
}

async function speakAiText(rawText) {
  const clean = cleanSpeechText(rawText);
  if (!clean) return;
  stopAiSpeech();
  const key = localStorage.getItem(STORAGE_KEYS.aiVoice) || 'voice2';
  const prof = AI_VOICE_PROFILES[key] || AI_VOICE_PROFILES.voice2;
  const { lang: wholeLang, isHindi: wholeHindi } = detectMobileSpeechLang(clean);
  const wholeEffectiveLang = (wholeHindi || prof.forceHindi) ? 'hi-IN' : wholeLang;
  const effectivePitch = prof.pitch;
  const effectiveRate = prof.rate;
  setMobileTtsStatus(wholeEffectiveLang.startsWith('hi') ? 'Speaking Hindi...' : 'Speaking English...');
  if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
    try {
      const chunks = splitMobileChunks(clean, 280);
      const voices = await ensureMobileVoicesLoaded(350);
      const wholePrefix = wholeEffectiveLang.slice(0, 2).toLowerCase();
      const wholeFiltered = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(wholePrefix));
      // If Hindi/non-English has no WebView voice, prefer Android native TextToSpeech bridge if available
      if (wholeFiltered.length === 0 && wholePrefix !== 'en' && window.NoraAndroid && typeof window.NoraAndroid.speakText === 'function') {
        const status = window.NoraAndroid.speakText(clean, effectivePitch, effectiveRate, wholeEffectiveLang);
        if (status && status.startsWith('ERR:')) {
          setMobileTtsStatus(status);
        } else {
          return;
        }
      }
      const femaleRe = /female|woman|swara|heera|kalpana|lekha|priya|aditi|neerja|ananya|raveena|samantha|zira|aria|jenny|karen|veena/i;
      const maleRe = /male|man|madhav|prabhat|hemant|ravi|arjun|david|mark|alex|daniel|george|rishi/i;
      try {
        for (const chunk of chunks) {
          const { lang: chunkLang, isHindi: chunkHindi } = detectMobileSpeechLang(chunk);
          const effectiveLang = (chunkHindi || prof.forceHindi) ? 'hi-IN' : chunkLang;
          const prefix = effectiveLang.slice(0, 2).toLowerCase();
          const filtered = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(prefix));
          const pool = filtered;
          let chosen = null;
          if (pool.length > 0) {
            const genderPool = prof.gender === 'female'
              ? pool.filter((v) => femaleRe.test(v.name || ''))
              : pool.filter((v) => maleRe.test(v.name || ''));
            chosen = genderPool.length > 0
              ? genderPool[prof.index % genderPool.length]
              : pool[prof.index % pool.length];
          }
          if (!chosen) {
            const tl = prefix === 'hi' ? 'hi' : prefix;
            const okAudio = await new Promise((resAudio) => {
              let done = false;
              const finish = (ok) => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                resAudio(ok);
              };
              const timer = setTimeout(() => finish(false), 15000);
              const a = new Audio(`https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk.slice(0, 180))}&tl=${encodeURIComponent(tl)}&client=tw-ob`);
              a.playbackRate = effectiveRate;
              a.onended = () => finish(true);
              a.onabort = () => finish(false);
              a.onerror = () => finish(false);
              a.play().catch(() => finish(false));
            });
            if (okAudio) continue;
          }
          await new Promise((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              resolve();
            };
            const timer = setTimeout(finish, Math.max(6000, chunk.length * 130));
            const utter = new SpeechSynthesisUtterance(chunk);
            utter.lang = effectiveLang;
            utter.pitch = effectivePitch;
            utter.rate = effectiveRate;
            if (chosen) utter.voice = chosen;
            utter.onend = finish;
            utter.onerror = finish;
            try {
              window.speechSynthesis.speak(utter);
            } catch {
              finish();
            }
          });
        }
      } finally {
        if (mobileSpeechKeepAlive) {
          clearInterval(mobileSpeechKeepAlive);
          mobileSpeechKeepAlive = null;
        }
      }
      setMobileTtsStatus('');
      return;
    } catch {}
  }
  try {
    if (window.NoraAndroid && typeof window.NoraAndroid.speakText === 'function') {
      window.NoraAndroid.speakText(clean, effectivePitch, effectiveRate, wholeEffectiveLang);
    }
  } catch {}
}

function loadShortcuts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.shortcuts);
    if (!raw) return [...DEFAULT_SHORTCUTS];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : [...DEFAULT_SHORTCUTS];
  } catch {
    return [...DEFAULT_SHORTCUTS];
  }
}

function saveShortcuts(list) {
  localStorage.setItem(STORAGE_KEYS.shortcuts, JSON.stringify(list));
}

function normalizeTargetUrl(rawInput, engineKey) {
  const input = rawInput.trim();
  if (!input) return '';
  if (/^https?:\/\//i.test(input)) return input;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(input) && !input.includes(' ')) {
    return `https://${input}`;
  }
  const base = ENGINES[engineKey] || ENGINES.nora;
  return `${base}${encodeURIComponent(input)}`;
}

function switchTab(panelId) {
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === panelId);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === panelId);
  });
}

function renderShortcuts() {
  const grid = document.getElementById('shortcuts-grid');
  const list = document.getElementById('bookmarks-list');
  const shortcuts = loadShortcuts();

  grid.innerHTML = '';
  list.innerHTML = '';

  shortcuts.forEach((item, index) => {
    const tile = document.createElement('a');
    tile.className = 'shortcut-item';
    tile.href = item.url;
    tile.target = '_self';
    tile.innerHTML = `<span class="shortcut-badge">${item.badge || item.title[0] || 'N'}</span><span>${item.title}</span>`;
    grid.appendChild(tile);

    const row = document.createElement('div');
    row.className = 'list-item';
    const link = document.createElement('a');
    link.href = item.url;
    link.target = '_self';
    link.textContent = item.title;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'text-btn';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      const updated = loadShortcuts().filter((_, idx) => idx !== index);
      saveShortcuts(updated.length ? updated : [...DEFAULT_SHORTCUTS]);
      renderShortcuts();
    });

    row.appendChild(link);
    row.appendChild(removeBtn);
    list.appendChild(row);
  });
}

function appendAiMessage(role, text, imageUrl) {
  const box = document.getElementById('ai-messages');
  if (!box) return;
  const row = document.createElement('div');
  row.className = 'list-item';
  row.style.flexDirection = 'column';
  row.style.alignItems = 'flex-start';
  row.style.gap = '6px';

  const label = document.createElement('strong');
  label.style.fontSize = '12px';
  label.style.color = role === 'NORA AI' ? '#38bdf8' : '#f8fafc';
  label.textContent = role;

  row.appendChild(label);

  if (imageUrl) {
    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = text || 'Generated Image';
    img.style.width = '100%';
    img.style.maxHeight = '240px';
    img.style.objectFit = 'contain';
    img.style.borderRadius = '8px';
    img.style.background = '#ffffff';
    img.onerror = () => {
      img.onerror = null;
      img.src = buildMobileFaithfulSvgDataUrl(text || '');
    };
    row.appendChild(img);

    const dl = document.createElement('a');
    dl.href = imageUrl;
    dl.download = 'nora-ai-image.png';
    dl.textContent = 'Download Image';
    dl.style.fontSize = '11px';
    dl.style.color = '#38bdf8';
    row.appendChild(dl);
  }

  const body = document.createElement('span');
  body.style.fontSize = '13px';
  body.style.color = '#cbd5e1';
  body.textContent = text;

  row.appendChild(body);
  box.appendChild(row);
}

function isMobileImageGenRequest(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return false;
  const lower = text.toLowerCase();
  if (/\b(what is in|analyze|explain|summarize)\b/i.test(lower)) return false;
  return /\b(create|generate|make|draw|paint|sketch|render|design)\b[\s\S]{0,40}\b(image|picture|photo|pic|drawing|sketch|illustration|logo|wallpaper|portrait|art)\b/i.test(lower)
    || /(तस्वीर|फोटो|इमेज|चित्र).*(बनाओ|बनाएं|बनाना|दिखाओ)|(बनाओ|बनाएं).*(तस्वीर|फोटो|इमेज|चित्र)/i.test(text)
    || /\b(image|photo|pic|tasveer|chitra|logo)\s*(bnao|banao|bana\s*do|dikhao|draw\s*karo)\b/i.test(lower);
}

function buildMobileFaithfulSvgDataUrl(prompt) {
  const lower = String(prompt || '').toLowerCase();
  const colors = {
    white: '#ffffff', black: '#111827', red: '#dc2626', blue: '#2563eb',
    green: '#16a34a', yellow: '#eab308', pink: '#ec4899', purple: '#9333ea',
    orange: '#ea580c', brown: '#78350f', golden: '#d97706', grey: '#6b7280', dark: '#0f172a'
  };
  let bg = '#ffffff';
  const bgMatch = lower.match(/\b(white|black|red|blue|green|yellow|pink|purple|orange|brown|grey|dark)\s+background\b|\bon\s+(?:a\s+)?(white|black|red|blue|green|yellow|pink|purple|orange|brown|grey|dark)\b/i);
  if (bgMatch) bg = colors[(bgMatch[1] || bgMatch[2]).toLowerCase()] || '#ffffff';
  let fg = bg === '#111827' || bg === '#0f172a' ? '#f8fafc' : '#111827';
  for (const [k, v] of Object.entries(colors)) {
    if (lower.includes(k) && v !== bg) { fg = v; break; }
  }
  const eye = fg === '#ffffff' ? '#111827' : '#fbbf24';
  let shape = `<circle cx="160" cy="160" r="56" fill="none" stroke="${fg}" stroke-width="10"/><circle cx="160" cy="160" r="22" fill="${fg}"/>`;
  if (/\b(cat|kitten|बिल्ली|billi)\b/i.test(lower)) {
    shape = `<g transform="translate(160,155)"><ellipse cx="0" cy="40" rx="38" ry="48" fill="${fg}"/><path d="M30,72 Q68,64 62,28" fill="none" stroke="${fg}" stroke-width="12" stroke-linecap="round"/><polygon points="-32,-18 -22,-58 -5,-30" fill="${fg}"/><polygon points="32,-18 22,-58 5,-30" fill="${fg}"/><circle cx="0" cy="-16" r="32" fill="${fg}"/><circle cx="-11" cy="-20" r="5" fill="${eye}"/><circle cx="11" cy="-20" r="5" fill="${eye}"/><polygon points="-4,-9 4,-9 0,-5" fill="#f472b6"/></g>`;
  } else if (/\b(heart|दिल|dil)\b/i.test(lower)) {
    shape = `<path d="M160,210 C90,160 90,105 128,105 C148,105 160,123 160,133 C160,123 172,105 192,105 C230,105 230,160 160,210 Z" fill="${fg}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" fill="${bg}"/>${shape}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function safeEvalArithmetic(exprText) {
  const cleaned = String(exprText || '').replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/').trim();
  const pctMatch = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*%\s*(?:of|ka|का)\s*(-?\d+(?:\.\d+)?)$/i);
  if (pctMatch) {
    const val = (parseFloat(pctMatch[1]) / 100) * parseFloat(pctMatch[2]);
    return Number.isFinite(val) ? Number(val.toFixed(6)) : null;
  }
  const mathBody = cleaned.replace(/^(?:what\s+is|solve|calculate|compute|kitna\s+hota\s+hai|kitna\s+hai)\s+/i, '').replace(/[=?]+$/g, '').trim();
  if (!/^[0-9+\-*/().%\s^]{1,80}$/.test(mathBody) || !/[+\-*/^%]/.test(mathBody)) return null;
  const tokens = mathBody.match(/\d+(?:\.\d+)?|[+\-*/()%^]/g);
  if (!tokens || !tokens.length) return null;
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  function parseExpr() {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }
  function parseTerm() {
    let left = parsePow();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const right = parsePow();
      if ((op === '/' || op === '%') && right === 0) return NaN;
      left = op === '*' ? left * right : (op === '/' ? left / right : left % right);
    }
    return left;
  }
  function parsePow() {
    let base = parseFactor();
    if (peek() === '^') {
      next();
      const exp = parsePow();
      base = Math.pow(base, exp);
    }
    return base;
  }
  function parseFactor() {
    const t = peek();
    if (t === '+') { next(); return parseFactor(); }
    if (t === '-') { next(); return -parseFactor(); }
    if (t === '(') {
      next();
      const v = parseExpr();
      if (peek() === ')') next();
      return v;
    }
    next();
    return parseFloat(t);
  }
  const res = parseExpr();
  if (pos !== tokens.length || !Number.isFinite(res)) return null;
  return Number(res.toFixed(6));
}

function findPastChatContext(prompt, recentMessages = [], allSessions = []) {
  const qWords = String(prompt || '').toLowerCase().split(/[^a-z0-9\u0900-\u097F]+/).filter((w) => w.length >= 3);
  const pool = [];
  if (Array.isArray(recentMessages)) {
    for (let i = 0; i < recentMessages.length; i++) {
      const m = recentMessages[i];
      if (m && m.text) pool.push({ title: 'Current Chat', text: m.text, role: m.role, idx: i, arr: recentMessages });
    }
  }
  if (Array.isArray(allSessions)) {
    for (const s of allSessions) {
      if (!s || !Array.isArray(s.messages)) continue;
      for (let i = 0; i < s.messages.length; i++) {
        const m = s.messages[i];
        if (m && m.text) pool.push({ title: s.title || 'Saved Chat', text: m.text, role: m.role, idx: i, arr: s.messages });
      }
    }
  }
  let best = null;
  let bestScore = 0;
  for (const item of pool) {
    const low = item.text.toLowerCase();
    let score = 0;
    for (const w of qWords) {
      if (low.includes(w)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore > 0 ? best : null;
}

function buildLocalAiReply(prompt, recentMessages = [], allSessions = []) {
  const lower = prompt.toLowerCase();
  const hasOpenVerb = /\b(open|launch|go\s+to|kholo|open\s+karo|chalao)\b|खोलो|अपन\s*करो|ओपन\s*करो/i.test(prompt);
  if (hasOpenVerb) {
    const sites = [
      { re: /\byoutube\b|यूट्यूब|योटुब/i, name: 'YouTube', url: 'https://m.youtube.com' },
      { re: /\bgoogle\b|गूगल/i, name: 'Google', url: 'https://www.google.com' },
      { re: /\bgithub\b|गिटहब/i, name: 'GitHub', url: 'https://github.com' },
      { re: /\bwikipedia\b|विकिपीडिया/i, name: 'Wikipedia', url: 'https://en.m.wikipedia.org' }
    ];
    const hit = sites.find((s) => s.re.test(prompt));
    if (hit) {
      setTimeout(() => { window.location.href = hit.url; }, 650);
      return /[\u0900-\u097F]/.test(prompt) ? `${hit.name} खोल रही हूँ दोस्त!` : `Opening ${hit.name}!`;
    }
  }
  const prevUsers = (recentMessages || []).filter((m) => m && m.role === 'You').map((m) => m.text);
  const prevTopic = prevUsers.length > 0 ? prevUsers[prevUsers.length - 1] : '';
  const isFollowUp = prompt.trim().split(/\s+/).length <= 5 && prevTopic && prevTopic.toLowerCase() !== lower;
  const combinedTopic = isFollowUp ? `${prevTopic} ${prompt}`.trim() : prompt.trim();

  const wantsHaryanvi = /\b(haryanvi|ke haal|ghana|mahra|tane|ram ram|tau)\b/i.test(combinedTopic);
  const wantsHindi = wantsHaryanvi || /[\u0900-\u097F]/.test(combinedTopic) ||
    /\b(hindi|mujse|mujhse|baat kro|baat karo|bolo|batao|samjhao|kaise ho|kya hai|madad|chahiye|shoes|do|dikhao|men|women|pichli|purani|pehle)\b/i.test(combinedTopic.toLowerCase());

  // 1. Identity & Creator
  if (/\b(who are you|your name|kaun ho|tumhara naam)\b/i.test(lower)) {
    return wantsHindi
      ? 'मैं NORA AI हूँ — NORA Browser का built-in AI assistant, जिसे Aditya Verma ने बनाया है।'
      : 'I am NORA AI, built into NORA Browser by Aditya Verma to help with questions, math, study, and live web answers.';
  }

  // 2. Direct Math Solver
  const mathAns = safeEvalArithmetic(prompt);
  if (mathAns !== null) {
    return wantsHindi ? `इसका उत्तर **${mathAns}** है।` : `The answer is **${mathAns}**.`;
  }

  // 3. Past Chat Recall
  const asksPastChat = /\b(past chat|previous chat|earlier|last time|remember|history|pichli chat|pehle kya|purani chat|yaad hai)\b/i.test(lower);
  if (asksPastChat) {
    const match = findPastChatContext(prompt, recentMessages, allSessions);
    if (match) {
      return wantsHindi
        ? `हाँ, आपकी पिछली चैट (${match.title}) में यह बात हुई थी:\n"${match.text.slice(0, 240)}"`
        : `Yes, from your saved chat (${match.title}):\n"${match.text.slice(0, 240)}"`;
    }
    if (prevUsers.length > 0) {
      return wantsHindi
        ? `इस चैट में आपने अभी पूछा था: "${prevUsers[prevUsers.length - 1].slice(0, 180)}"`
        : `Earlier in this chat you asked: "${prevUsers[prevUsers.length - 1].slice(0, 180)}"`;
    }
  }

  // 4. Live Web Knowledge via Android Bridge when available
  if (window.NoraAndroid && typeof window.NoraAndroid.searchWeb === 'function') {
    try {
      const raw = window.NoraAndroid.searchWeb(combinedTopic);
      const hits = raw ? JSON.parse(raw) : [];
      if (Array.isArray(hits) && hits.length > 0) {
        const top = hits.slice(0, 3).map((h, i) => `${i + 1}. ${h.title}${h.snippet ? ` — ${h.snippet}` : ''}`).join('\n');
        return wantsHaryanvi
          ? `राम-राम भाई! "${combinedTopic}" खातर यो जानकारी मिली सै:\n${top}`
          : (wantsHindi
            ? `"${combinedTopic}" के बारे में मुख्य जानकारी:\n${top}`
            : `Here is what I found for "${combinedTopic}":\n${top}`);
      }
    } catch {}
  }

  if (wantsHaryanvi) {
    return `राम-राम भाई! समझ गया — "${combinedTopic}" के बारे में पूछ रये हो। लाइव ऑप्शन देखने खातर नीचे Search Web दबाओ!`;
  }
  if (wantsHindi) {
    if (lower.includes('note') || prompt.includes('नोट')) {
      return 'होम स्क्रीन या 3-डॉट्स मेनू से नोटिंग विंडो खोलकर अपने नोट्स सेव कर सकते हो।';
    }
    if (lower.includes('ad') || lower.includes('popup') || prompt.includes('विज्ञापन')) {
      return 'NORA ब्राउज़र ऐड्स और पॉप-अप अपने आप ब्लॉक करता है।';
    }
    if (isFollowUp) {
      return `समझ गया दोस्त! "${combinedTopic}" के लिए नीचे Search Web पर टैप करो — तुरंत सही विकल्प मिल जाएंगे।`;
    }
    return `हाय दोस्त! "${combinedTopic}" के बारे में लाइव और सही जानकारी देखने के लिए नीचे Search Web दबाओ।`;
  }
  if (lower.includes('note')) {
    return 'Open Noting Window from the 3-dots menu or Home to save private notes on this device.';
  }
  if (lower.includes('ad') || lower.includes('popup')) {
    return 'NORA Browser blocks ad networks and pop-ups automatically. You can toggle it in Settings.';
  }
  if (lower.includes('help') || lower.includes('feedback') || lower.includes('bug')) {
    return 'Send feedback directly to aaduverma55@gmail.com from Settings or the Help tab.';
  }
  if (isFollowUp) {
    return `Got it! Looking at "${combinedTopic}" — tap "Search Web" below for live results.`;
  }
  return `Hey! Ready to help with "${combinedTopic}" — tap "Search Web" below for live results.`;
}

function loadAiSessions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.aiHistory);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAiSessions(sessions) {
  try {
    localStorage.setItem(STORAGE_KEYS.aiHistory, JSON.stringify(sessions.slice(0, 40)));
  } catch {}
}

function getActiveAiSessionId() {
  return localStorage.getItem(STORAGE_KEYS.aiActiveId) || '';
}

function setActiveAiSessionId(id) {
  localStorage.setItem(STORAGE_KEYS.aiActiveId, id || '');
}

function renderAiMessages(messages) {
  const box = document.getElementById('ai-messages');
  if (!box) return;
  box.innerHTML = '';
  (messages || []).forEach((m) => appendAiMessage(m.role, m.text, m.imageUrl));
}

function renderAiHistoryDrawer() {
  const list = document.getElementById('ai-history-list');
  if (!list) return;
  const sessions = loadAiSessions();
  list.innerHTML = '';
  if (!sessions.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.style.fontSize = '12px';
    empty.textContent = 'No past chats yet.';
    list.appendChild(empty);
    return;
  }
  const activeId = getActiveAiSessionId();
  sessions.forEach((sess) => {
    const row = document.createElement('div');
    row.className = 'list-item';
    row.style.gap = '6px';
    if (sess.id === activeId) {
      row.style.borderColor = 'rgba(56, 189, 248, 0.5)';
    }
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'text-btn';
    openBtn.style.flex = '1';
    openBtn.style.textAlign = 'left';
    openBtn.style.overflow = 'hidden';
    openBtn.style.textOverflow = 'ellipsis';
    openBtn.style.whiteSpace = 'nowrap';
    openBtn.textContent = sess.title || 'Untitled Chat';
    openBtn.addEventListener('click', () => {
      setActiveAiSessionId(sess.id);
      renderAiMessages(sess.messages || []);
      renderAiHistoryDrawer();
      const drawer = document.getElementById('ai-history-drawer');
      if (drawer) drawer.style.display = 'none';
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-btn';
    delBtn.style.color = '#f87171';
    delBtn.textContent = '✕';
    delBtn.addEventListener('click', () => {
      const remaining = loadAiSessions().filter((s) => s.id !== sess.id);
      saveAiSessions(remaining);
      if (getActiveAiSessionId() === sess.id) {
        setActiveAiSessionId(remaining[0] ? remaining[0].id : '');
        renderAiMessages(remaining[0] ? remaining[0].messages : []);
      }
      renderAiHistoryDrawer();
    });

    row.appendChild(openBtn);
    row.appendChild(delBtn);
    list.appendChild(row);
  });
}

function updateLiveClock() {
  const clockEl = document.getElementById('live-clock');
  const dateEl = document.getElementById('live-date');
  if (!clockEl || !dateEl) return;
  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  dateEl.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

function initApp() {
  updateLiveClock();
  setInterval(updateLiveClock, 1000);
  if (window.location.hash === '#help') {
    switchTab('help-panel');
  } else if (window.location.hash === '#ai') {
    switchTab('ai-panel');
  } else if (window.location.hash === '#bookmarks') {
    switchTab('bookmarks-panel');
  }

  const engineSelect = document.getElementById('engine-select');
  const savedEngine = localStorage.getItem(STORAGE_KEYS.engine);
  if (savedEngine && ENGINES[savedEngine]) {
    engineSelect.value = savedEngine;
  } else {
    engineSelect.value = 'nora';
  }
  engineSelect.addEventListener('change', () => {
    localStorage.setItem(STORAGE_KEYS.engine, engineSelect.value);
  });

  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const url = normalizeTargetUrl(searchInput.value, engineSelect.value);
    if (url) {
      window.location.href = url;
    }
  });

  const notesEl = document.getElementById('quick-notes');
  const noteStatus = document.getElementById('note-status');
  notesEl.value = localStorage.getItem(STORAGE_KEYS.notes) || '';
  notesEl.addEventListener('input', () => {
    localStorage.setItem(STORAGE_KEYS.notes, notesEl.value);
    noteStatus.textContent = 'Saved on this device';
  });

  document.getElementById('btn-add-shortcut').addEventListener('click', () => {
    const title = window.prompt('Shortcut name:');
    if (!title || !title.trim()) return;
    const rawUrl = window.prompt('Website URL (e.g. https://example.com):');
    if (!rawUrl || !rawUrl.trim()) return;
    const url = normalizeTargetUrl(rawUrl, engineSelect.value);
    const shortcuts = loadShortcuts();
    shortcuts.push({
      title: title.trim(),
      url,
      badge: title.trim().slice(0, 2).toUpperCase()
    });
    saveShortcuts(shortcuts);
    renderShortcuts();
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('btn-ai').addEventListener('click', () => switchTab('ai-panel'));
  document.getElementById('btn-bookmarks').addEventListener('click', () => switchTab('bookmarks-panel'));
  document.getElementById('btn-help').addEventListener('click', () => switchTab('help-panel'));
  document.getElementById('btn-back-home-ai').addEventListener('click', () => switchTab('home-panel'));
  document.getElementById('btn-back-home-bm').addEventListener('click', () => switchTab('home-panel'));
  document.getElementById('btn-back-home-help').addEventListener('click', () => switchTab('home-panel'));

  const aiForm = document.getElementById('ai-form');
  const aiInput = document.getElementById('ai-input');
  const aiVoiceSel = document.getElementById('ai-voice-select');
  const chkAiAutoSpeak = document.getElementById('chk-ai-autospeak');
  const aiHistoryDrawer = document.getElementById('ai-history-drawer');
  const btnAiNewChat = document.getElementById('btn-ai-new-chat');
  const btnAiHistoryToggle = document.getElementById('btn-ai-history-toggle');
  const btnAiClearHistory = document.getElementById('btn-ai-clear-history');

  if (aiVoiceSel) {
    const savedVoice = localStorage.getItem(STORAGE_KEYS.aiVoice) || 'voice2';
    if (AI_VOICE_PROFILES[savedVoice]) aiVoiceSel.value = savedVoice;
    aiVoiceSel.addEventListener('change', () => {
      localStorage.setItem(STORAGE_KEYS.aiVoice, aiVoiceSel.value);
    });
  }
  if (chkAiAutoSpeak) {
    const savedAuto = localStorage.getItem(STORAGE_KEYS.aiAutoSpeak);
    if (savedAuto !== null) chkAiAutoSpeak.checked = savedAuto === 'true';
    chkAiAutoSpeak.addEventListener('change', () => {
      localStorage.setItem(STORAGE_KEYS.aiAutoSpeak, String(chkAiAutoSpeak.checked));
    });
  }
  if (btnAiNewChat) {
    btnAiNewChat.addEventListener('click', () => {
      stopAiSpeech();
      setActiveAiSessionId('');
      renderAiMessages([]);
      renderAiHistoryDrawer();
      if (aiHistoryDrawer) aiHistoryDrawer.style.display = 'none';
    });
  }
  if (btnAiHistoryToggle && aiHistoryDrawer) {
    btnAiHistoryToggle.addEventListener('click', () => {
      const open = aiHistoryDrawer.style.display === 'none';
      aiHistoryDrawer.style.display = open ? 'block' : 'none';
      if (open) renderAiHistoryDrawer();
    });
  }
  if (btnAiClearHistory) {
    btnAiClearHistory.addEventListener('click', () => {
      saveAiSessions([]);
      setActiveAiSessionId('');
      renderAiMessages([]);
      renderAiHistoryDrawer();
    });
  }
  // Restore active chat silently (without auto-speaking on startup)
  const existingSessions = loadAiSessions();
  const activeId = getActiveAiSessionId();
  const activeSess = existingSessions.find((s) => s.id === activeId) || existingSessions[0];
  if (activeSess) {
    setActiveAiSessionId(activeSess.id);
    renderAiMessages(activeSess.messages || []);
  }

  const btnAiTest = document.getElementById('btn-ai-voice-test');
  if (btnAiTest) {
    btnAiTest.addEventListener('click', () => {
      const key = (aiVoiceSel && aiVoiceSel.value) || 'voice2';
      const prof = AI_VOICE_PROFILES[key] || AI_VOICE_PROFILES.voice2;
      const sample = prof.forceHindi
        ? 'राम राम भाई! मैं NORA AI बोल रया हूँ।'
        : 'Hello, this is NORA AI speaking.';
      speakAiText(sample);
    });
  }
  const btnAiStop = document.getElementById('btn-ai-voice-stop');
  if (btnAiStop) {
    btnAiStop.addEventListener('click', () => stopAiSpeech());
  }
  const btnAiVoiceCall = document.getElementById('btn-ai-voice-call');
  const mobileVcOverlay = document.getElementById('mobile-vc-overlay');
  const mobileVcCanvas = document.getElementById('mobile-vc-canvas');
  const btnMobileVcAsk = document.getElementById('btn-mobile-vc-ask');
  const btnMobileVcMute = document.getElementById('btn-mobile-vc-mute');
  const btnMobileVcEnd = document.getElementById('btn-mobile-vc-end');
  let mobileVcActive = false;
  let mobileVcMuted = false;
  let mobileVcSpeaking = false;
  let mobileVcRaf = null;
  let mobileVcIdleTimer = null;
  let mobileVcIdlePrompted = false;

  const clearMobileIdle = () => {
    if (mobileVcIdleTimer) { clearTimeout(mobileVcIdleTimer); mobileVcIdleTimer = null; }
  };
  const scheduleMobileIdle = () => {
    clearMobileIdle();
    // Stay silent when user is quiet; never speak unprompted
  };

  const mobileParticles = Array.from({ length: 140 }, (_, idx) => {
    const angle = (idx / 140) * Math.PI * 2 + (idx % 5) * 0.17;
    const r = Math.sqrt(((idx * 31) % 100) / 100) * 38;
    const hx = 60 + Math.cos(angle) * r;
    const hy = 60 + Math.sin(angle) * r;
    const colors = ['#38bdf8', '#22d3ee', '#34d399', '#818cf8', '#a78bfa'];
    return {
      hx, hy, x: hx, y: hy,
      dx: Math.cos(angle) * (10 + (idx % 12)),
      dy: Math.sin(angle) * (10 + (idx % 12)),
      size: (idx % 3 === 0) ? 3 : 2,
      color: colors[idx % colors.length],
      phase: idx * 0.29
    };
  });

  const renderMobileParticles = () => {
    if (!mobileVcActive || !mobileVcCanvas) return;
    const ctx = mobileVcCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 120, 120);
      const t = performance.now() * 0.003;
      const scatter = mobileVcMuted ? 0 : (mobileVcSpeaking ? 0.55 + Math.sin(t * 2.2) * 0.25 : 0.25 + Math.sin(t) * 0.12);
      for (const p of mobileParticles) {
        const tx = p.hx + p.dx * scatter + Math.sin(t + p.phase) * (1 + scatter * 3);
        const ty = p.hy + p.dy * scatter + Math.cos(t + p.phase) * (1 + scatter * 3);
        p.x += (tx - p.x) * 0.24;
        p.y += (ty - p.y) * 0.24;
        ctx.fillStyle = mobileVcMuted ? 'rgba(148,163,184,0.45)' : p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
    mobileVcRaf = requestAnimationFrame(renderMobileParticles);
  };

  if (mobileVcOverlay) {
    let drag = null;
    mobileVcOverlay.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target && e.target.closest('button')) return;
      const r = mobileVcOverlay.getBoundingClientRect();
      drag = { sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      try { mobileVcOverlay.setPointerCapture(e.pointerId); } catch {}
    });
    mobileVcOverlay.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const w = mobileVcOverlay.offsetWidth || 124;
      const h = mobileVcOverlay.offsetHeight || 124;
      const x = Math.max(12, Math.min(vw - w - 12, e.clientX - drag.dx));
      const y = Math.max(12, Math.min(vh - h - 12, e.clientY - drag.dy));
      mobileVcOverlay.style.left = `${x}px`;
      mobileVcOverlay.style.top = `${y}px`;
      mobileVcOverlay.style.right = 'auto';
      mobileVcOverlay.style.bottom = 'auto';
    });
    const endDrag = (e) => {
      if (e) e.stopPropagation();
      const wasClick = drag && !drag.moved;
      drag = null;
      if (wasClick && mobileVcActive) runMobileVoiceTurn();
    };
    mobileVcOverlay.addEventListener('pointerup', endDrag);
    mobileVcOverlay.addEventListener('pointercancel', () => { drag = null; });
    mobileVcOverlay.addEventListener('click', (e) => e.stopPropagation());
    mobileVcOverlay.addEventListener('dblclick', (e) => { e.stopPropagation(); endMobileVoiceCall(); });
  }

  const endMobileVoiceCall = () => {
    mobileVcActive = false;
    mobileVcMuted = false;
    mobileVcSpeaking = false;
    mobileVcIdlePrompted = false;
    clearMobileIdle();
    if (mobileVcRaf) { cancelAnimationFrame(mobileVcRaf); mobileVcRaf = null; }
    stopAiSpeech();
    if (mobileVcOverlay) mobileVcOverlay.style.display = 'none';
    if (btnMobileVcMute) btnMobileVcMute.textContent = 'Mute';
  };

  const runMobileVoiceTurn = () => {
    if (!mobileVcActive || mobileVcMuted) return;
    // Barge-in: stop NORA's speech immediately when user triggers new turn
    if (mobileVcSpeaking) {
      mobileVcSpeaking = false;
      stopAiSpeech();
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'hi-IN';
        rec.onresult = async (ev) => {
          const said = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '';
          if (!said.trim()) return;
          mobileVcIdlePrompted = false;
          clearMobileIdle();
          const sessions = loadAiSessions();
          let sid = getActiveAiSessionId();
          let sess = sessions.find((s) => s.id === sid);
          const recentMsgs = sess && Array.isArray(sess.messages) ? sess.messages : [];
          const reply = buildLocalAiReply(said.trim(), recentMsgs, sessions);
          appendAiMessage('You', said.trim());
          appendAiMessage('NORA AI', reply);
          if (!sess) {
            sid = `chat_${Date.now()}`;
            sess = { id: sid, title: said.trim().slice(0, 48), updatedAt: Date.now(), messages: [] };
            sessions.unshift(sess);
            setActiveAiSessionId(sid);
          }
          sess.messages.push({ role: 'You', text: said.trim() }, { role: 'NORA AI', text: reply });
          saveAiSessions(sessions);
          mobileVcSpeaking = true;
          await speakAiText(reply);
          mobileVcSpeaking = false;
          if (mobileVcActive && !mobileVcMuted) {
            setTimeout(() => { if (mobileVcActive && !mobileVcMuted) runMobileVoiceTurn(); }, 150);
          }
        };
        rec.start();
        return;
      } catch {}
    }
    const typed = window.prompt('Speak / Type to NORA Voice Call:');
    if (typed && typed.trim()) {
      const sessions = loadAiSessions();
      const sid = getActiveAiSessionId();
      const sess = sessions.find((s) => s.id === sid);
      const reply = buildLocalAiReply(typed.trim(), sess ? sess.messages : [], sessions);
      appendAiMessage('You', typed.trim());
      appendAiMessage('NORA AI', reply);
      mobileVcSpeaking = true;
      speakAiText(reply).finally(() => { mobileVcSpeaking = false; });
    }
  };
  if (btnAiVoiceCall && mobileVcOverlay) {
    btnAiVoiceCall.addEventListener('click', () => {
      if (mobileVcActive) { endMobileVoiceCall(); return; }
      mobileVcActive = true;
      mobileVcMuted = false;
      mobileVcIdlePrompted = false;
      mobileVcOverlay.style.display = 'flex';
      if (!mobileVcRaf) mobileVcRaf = requestAnimationFrame(renderMobileParticles);
      mobileVcSpeaking = true;
      speakAiText('Welcome to NORA').finally(() => {
        mobileVcSpeaking = false;
        if (mobileVcActive && !mobileVcMuted) runMobileVoiceTurn();
      });
    });
  }
  if (btnMobileVcAsk) btnMobileVcAsk.addEventListener('click', () => runMobileVoiceTurn());
  if (btnMobileVcMute) {
    btnMobileVcMute.addEventListener('click', () => {
      mobileVcMuted = !mobileVcMuted;
      btnMobileVcMute.textContent = mobileVcMuted ? 'Unmute' : 'Mute';
      if (mobileVcMuted) {
        mobileVcSpeaking = false;
        stopAiSpeech();
      }
    });
  }
  if (btnMobileVcEnd) btnMobileVcEnd.addEventListener('click', () => endMobileVoiceCall());
  if (aiForm && aiInput) {
    aiForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const q = aiInput.value.trim();
      if (!q) return;
      const sessions = loadAiSessions();
      let sid = getActiveAiSessionId();
      let sess = sessions.find((s) => s.id === sid);
      const recentMsgs = sess && Array.isArray(sess.messages) ? sess.messages : [];
      appendAiMessage('You', q);
      let reply = '';
      let imageUrl = '';
      if (isMobileImageGenRequest(q)) {
        const cleanPrompt = q
          .replace(/^(please\s+)?(create|generate|make|draw|paint|sketch|render|design)\s+(me\s+)?(an?\s+)?(image|picture|photo|pic|drawing|sketch|illustration)\s*(of|showing|with)?\s*/i, '')
          .trim() || q;
        imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=768&height=768&nologo=true&enhance=false`;
        const isHi = /[\u0900-\u097F]/.test(q) || /\b(hindi|bnao|banao|tasveer|chitra|dikhao)\b/i.test(q);
        reply = isHi ? `आपके निर्देश के अनुसार इमेज तैयार है: ${cleanPrompt}` : `Generated image for: ${cleanPrompt}`;
      } else {
        reply = buildLocalAiReply(q, recentMsgs, sessions);
      }
      appendAiMessage('NORA AI', reply, imageUrl);

      if (!sess) {
        sid = `chat_${Date.now()}`;
        sess = { id: sid, title: q.slice(0, 48), updatedAt: Date.now(), messages: [] };
        sessions.unshift(sess);
        setActiveAiSessionId(sid);
      }
      sess.messages.push({ role: 'You', text: q }, { role: 'NORA AI', text: reply, imageUrl: imageUrl || undefined });
      sess.updatedAt = Date.now();
      saveAiSessions(sessions);
      renderAiHistoryDrawer();

      if (!chkAiAutoSpeak || chkAiAutoSpeak.checked) {
        speakAiText(reply);
      }
      aiInput.value = '';
    });
    document.getElementById('btn-ai-search').addEventListener('click', () => {
      const q = aiInput.value.trim() || searchInput.value.trim();
      if (q) {
        window.location.href = normalizeTargetUrl(q, engineSelect.value);
      }
    });
  }

  const fbForm = document.getElementById('feedback-form');
  const fbStatus = document.getElementById('fb-status');
  const buildReportBody = () => {
    const category = document.getElementById('fb-category').value;
    const details = document.getElementById('fb-details').value.trim();
    return [
      'NORA Browser की समस्या यह है:',
      `Category: ${category}`,
      `Platform: Android`,
      `User-Agent: ${navigator.userAgent}`,
      '',
      details
    ].join('\n');
  };

  fbForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const subject = `[NORA Mobile] ${document.getElementById('fb-subject').value.trim()}`;
    const body = buildReportBody();
    const mailto = `mailto:aaduverma55@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailto;
    fbStatus.textContent = 'Opening Mail app for aaduverma55@gmail.com...';
  });

  const btnSendGmail = document.getElementById('btn-send-gmail');
  if (btnSendGmail) {
    btnSendGmail.addEventListener('click', () => {
      const subject = `[NORA Mobile] ${document.getElementById('fb-subject').value.trim() || 'Feedback'}`;
      const body = buildReportBody();
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=aaduverma55@gmail.com&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      fbStatus.textContent = 'Opening Gmail compose for aaduverma55@gmail.com...';
      window.location.href = gmailUrl;
    });
  }

  document.getElementById('btn-copy-feedback').addEventListener('click', async () => {
    const subject = document.getElementById('fb-subject').value.trim() || 'Feedback';
    const text = `To: aaduverma55@gmail.com\nSubject: [NORA Mobile] ${subject}\n\n${buildReportBody()}`;
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {}
    }
    fbStatus.textContent = copied ? 'Copied full report to clipboard.' : 'Copy unavailable - use Send via Gmail.';
  });

  renderShortcuts();
}

document.addEventListener('DOMContentLoaded', initApp);
