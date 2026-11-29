const { MsEdgeTTS, OUTPUT_FORMAT, ProsodyOptions } = require('msedge-tts');

function formatHaryanviProsodyText(text) {
    return String(text || '')
        .replace(/(राम-राम भाई|कर दूँ हूँ अभी|ले यो देख|घणा बढ़िया|बढ़िया)(?![,।.!?])/g, '$1,')
        .trim();
}

function resolveVoiceProfile({ mode = 'female', haryanviGender = 'male', speedRate = 1.0 } = {}) {
    const rateMultiplier = Math.max(0.75, Math.min(1.6, Number(speedRate) || 1.0));
    const basePct = Math.round((rateMultiplier - 1) * 100);

    if (mode === 'male') {
        return {
            voice: 'hi-IN-MadhurNeural',
            pitch: '+0Hz',
            rate: `${basePct >= 0 ? '+' : ''}${basePct}%`,
            haryanvi: false
        };
    }
    if (mode === 'haryanvi') {
        const isMale = haryanviGender === 'male';
        const hPct = basePct - 3;
        return {
            voice: isMale ? 'hi-IN-MadhurNeural' : 'hi-IN-SwaraNeural',
            pitch: isMale ? '-4Hz' : '+2Hz',
            rate: `${hPct >= 0 ? '+' : ''}${hPct}%`,
            haryanvi: true
        };
    }
    return {
        voice: 'hi-IN-SwaraNeural',
        pitch: '+0Hz',
        rate: `${basePct >= 0 ? '+' : ''}${basePct}%`,
        haryanvi: false
    };
}

function synthesizeMsEdge(text, profile, timeoutMs = 12000) {
    return new Promise((resolve) => {
        const tts = new MsEdgeTTS();
        let settled = false;
        const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { tts.close(); } catch (_) {}
            resolve(result);
        };

        const timer = setTimeout(() => {
            finish({ ok: false, error: 'msedge-tts timed out.' });
        }, timeoutMs);

        (async () => {
            try {
                await tts.setMetadata(profile.voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
                const prosody = new ProsodyOptions();
                prosody.pitch = profile.pitch;
                prosody.rate = profile.rate;

                const { audioStream } = tts.toStream(text, prosody);
                const chunks = [];
                audioStream.on('data', (c) => chunks.push(c));
                audioStream.on('end', () => {
                    const buf = Buffer.concat(chunks);
                    finish(buf.length > 0
                        ? {
                            ok: true,
                            mimeType: 'audio/mpeg',
                            base64: buf.toString('base64'),
                            byteLength: buf.length,
                            voice: profile.voice,
                            playbackRate: 1.0
                        }
                        : { ok: false, error: 'msedge-tts returned empty audio.' });
                });
                audioStream.on('error', (err) => {
                    finish({ ok: false, error: err && err.message ? err.message : 'msedge-tts stream error' });
                });
            } catch (err) {
                finish({ ok: false, error: err && err.message ? err.message : 'msedge-tts failed' });
            }
        })();
    });
}

function splitTextForHttpTts(text, maxLen = 180) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean ? [clean] : [];
    const parts = [];
    let rest = clean;
    while (rest.length > maxLen) {
        let cut = rest.lastIndexOf('।', maxLen);
        if (cut < 40) cut = rest.lastIndexOf('.', maxLen);
        if (cut < 40) cut = rest.lastIndexOf(',', maxLen);
        if (cut < 40) cut = rest.lastIndexOf(' ', maxLen);
        if (cut < 20) cut = maxLen;
        parts.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1).trim();
    }
    if (rest) parts.push(rest);
    return parts;
}

async function synthesizeGoogleNeural(text, options = {}) {
    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    const tl = (options.mode === 'haryanvi' || hasDevanagari) ? 'hi' : 'en-IN';
    const chunks = splitTextForHttpTts(text, 180);
    if (chunks.length === 0) return { ok: false, error: 'Empty text.' };

    const buffers = [];
    for (const part of chunks) {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(part)}&tl=${encodeURIComponent(tl)}&client=tw-ob`;
        const res = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(4000)
        });
        if (!res.ok) return { ok: false, error: `HTTP TTS failed: ${res.status}` };
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 0) buffers.push(buf);
    }

    const combined = Buffer.concat(buffers);
    if (combined.length === 0) return { ok: false, error: 'HTTP TTS returned empty audio.' };

    const profile = resolveVoiceProfile(options);
    return {
        ok: true,
        mimeType: 'audio/mpeg',
        base64: combined.toString('base64'),
        byteLength: combined.length,
        voice: `${profile.voice} (${tl})`,
        playbackRate: Math.max(0.8, Math.min(1.5, Number(options.speedRate) || 1.0))
    };
}

async function synthesizeNeural(rawText, options = {}) {
    const profile = resolveVoiceProfile(options);
    const text = profile.haryanvi ? formatHaryanviProsodyText(rawText) : String(rawText || '').trim();
    if (!text) return { ok: false, error: 'Empty text for TTS.' };

    const edgeRes = await synthesizeMsEdge(text, profile, options.timeoutMs || 4500);
    if (edgeRes && edgeRes.ok) {
        return edgeRes;
    }

    try {
        return await synthesizeGoogleNeural(text, options);
    } catch (err) {
        return { ok: false, error: err && err.message ? err.message : (edgeRes && edgeRes.error) || 'Neural TTS failed' };
    }
}

module.exports = {
    synthesizeNeural,
    resolveVoiceProfile
};
