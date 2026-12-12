const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_AGE_MS = 15 * 60 * 1000; // 15-minute offline freshness window
const MAX_CACHE_BYTES = 100 * 1024 * 1024; // 100 MB cap on pendrive
const MAX_SINGLE_HTML_BYTES = 2 * 1024 * 1024; // 2 MB max per page snapshot

class OfflinePageCache {
    constructor(cacheDir) {
        this.cacheDir = cacheDir || process.env.NORA_OFFLINE_CACHE_DIR || '';
        if (this.cacheDir && !fs.existsSync(this.cacheDir)) {
            try {
                fs.mkdirSync(this.cacheDir, { recursive: true });
            } catch (_) {}
        }
    }

    isCacheableUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return false;
        return /^https?:\/\//i.test(rawUrl);
    }

    getKey(rawUrl) {
        try {
            const u = new URL(rawUrl);
            u.hash = '';
            return crypto.createHash('sha256').update(u.toString()).digest('hex').slice(0, 24);
        } catch (_) {
            return crypto.createHash('sha256').update(String(rawUrl)).digest('hex').slice(0, 24);
        }
    }

    saveSnapshot(rawUrl, title, html) {
        if (!this.cacheDir || !this.isCacheableUrl(rawUrl) || !html || typeof html !== 'string') return false;
        if (Buffer.byteLength(html, 'utf8') > MAX_SINGLE_HTML_BYTES) return false;
        try {
            const key = this.getKey(rawUrl);
            const htmlPath = path.join(this.cacheDir, `${key}.html`);
            const metaPath = path.join(this.cacheDir, `${key}.meta.json`);
            const safeUrl = rawUrl.replace(/"/g, '&quot;');
            let finalHtml = html;
            if (!/<base\s/i.test(finalHtml)) {
                finalHtml = finalHtml.replace(/<head([^>]*)>/i, `<head$1><base href="${safeUrl}">`);
            }
            fs.writeFileSync(htmlPath, finalHtml, 'utf8');
            fs.writeFileSync(metaPath, JSON.stringify({
                url: rawUrl,
                title: title || rawUrl,
                savedAt: Date.now()
            }), 'utf8');
            this.pruneIfNeeded();
            return true;
        } catch (_) {
            return false;
        }
    }

    getFreshSnapshot(rawUrl) {
        if (!this.cacheDir || !this.isCacheableUrl(rawUrl)) return null;
        try {
            const key = this.getKey(rawUrl);
            const htmlPath = path.join(this.cacheDir, `${key}.html`);
            const metaPath = path.join(this.cacheDir, `${key}.meta.json`);
            if (!fs.existsSync(htmlPath) || !fs.existsSync(metaPath)) return null;
            const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
            const ageMs = Date.now() - (meta.savedAt || 0);
            if (ageMs > MAX_AGE_MS) {
                try { fs.unlinkSync(htmlPath); } catch (_) {}
                try { fs.unlinkSync(metaPath); } catch (_) {}
                return null;
            }
            return {
                htmlPath,
                url: meta.url || rawUrl,
                title: meta.title || rawUrl,
                ageMinutes: Math.max(0, Math.round(ageMs / 60000))
            };
        } catch (_) {
            return null;
        }
    }

    pruneIfNeeded() {
        if (!this.cacheDir || !fs.existsSync(this.cacheDir)) return;
        try {
            const now = Date.now();
            const entries = [];
            let totalSize = 0;
            for (const name of fs.readdirSync(this.cacheDir)) {
                if (!name.endsWith('.meta.json')) continue;
                const metaPath = path.join(this.cacheDir, name);
                const htmlPath = metaPath.replace(/\.meta\.json$/, '.html');
                try {
                    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
                    if (now - (meta.savedAt || 0) > MAX_AGE_MS || !fs.existsSync(htmlPath)) {
                        try { fs.unlinkSync(metaPath); } catch (_) {}
                        try { fs.unlinkSync(htmlPath); } catch (_) {}
                        continue;
                    }
                    const st = fs.statSync(htmlPath);
                    totalSize += st.size;
                    entries.push({ metaPath, htmlPath, savedAt: meta.savedAt || 0, size: st.size });
                } catch (_) {}
            }
            if (totalSize > MAX_CACHE_BYTES) {
                entries.sort((a, b) => a.savedAt - b.savedAt);
                for (const item of entries) {
                    if (totalSize <= MAX_CACHE_BYTES * 0.8) break;
                    try { fs.unlinkSync(item.htmlPath); } catch (_) {}
                    try { fs.unlinkSync(item.metaPath); } catch (_) {}
                    totalSize -= item.size;
                }
            }
        } catch (_) {}
    }
}

module.exports = OfflinePageCache;
