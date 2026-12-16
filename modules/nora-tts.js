const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');
const { MsEdgeTTS, OUTPUT_FORMAT, ProsodyOptions } = require('msedge-tts');

const VOICE_DSP_PROFILE = {
    highpassHz: 140,
    lowpassHz: 3200,
    presenceLowHz: 1000,
    presenceHighHz: 2400,
    peakHz: 1700,
    peakGainDb: 4.5,
    fftSize: 1024,
    ambientWindowMs: 1500,
    vocalMinHz: 300,
    vocalMaxHz: 2800,
    minVocalRatio: 0.65,
    ambientMultiplier: 4.2,
    bargeInMultiplier: 5.0,
    minCloseRms: 0.035,
    onsetMs: 180,
    minClipMs: 220,
    silenceCutMs: 300,
    maxUtteranceMs: 4500,
    sarvamTimeoutMs: 1200,
    ttsTimeoutMs: 2500
};

let activeTtsEpoch = 0;
const activeTtsControllers = new Set();
const activeTtsAborters = new Set();

const activeAudioController = {
    stopAll() {
        activeTtsEpoch++;
        for (const ctrl of activeTtsControllers) {
            try { ctrl.abort(); } catch (_) {}
        }
        activeTtsControllers.clear();
        for (const abortFn of Array.from(activeTtsAborters)) {
            try { abortFn(); } catch (_) {}
        }
        activeTtsAborters.clear();
        for (const worker of Array.from(piperWorkers.values())) {
            if (worker && worker.pending) {
                try { worker.kill('TTS stopped by user.'); } catch (_) {}
            }
        }
        return { ok: true, epoch: activeTtsEpoch };
    }
};

function cancelActiveTts() {
    return activeAudioController.stopAll();
}

function createTtsFetchSignal(timeoutMs, reqEpoch) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
        try { ctrl.abort(new Error('TTS request timed out.')); } catch (_) { ctrl.abort(); }
    }, timeoutMs);
    if (reqEpoch !== activeTtsEpoch) {
        try { ctrl.abort(); } catch (_) {}
    } else {
        activeTtsControllers.add(ctrl);
    }
    return {
        signal: ctrl.signal,
        cleanup: () => {
            clearTimeout(timer);
            activeTtsControllers.delete(ctrl);
        }
    };
}

function getTtsTempDir() {
    const baseTemp = process.env.NORA_TEMP_DIR || process.env.TEMP || process.env.TMP;
    let dir = baseTemp
        ? path.join(baseTemp, 'tts-audio')
        : path.resolve(__dirname, '..', '.build-tmp', 'tts-audio');
    try {
        fs.mkdirSync(dir, { recursive: true });
    } catch (_) {
        dir = path.join(os.tmpdir(), 'nora-tts-audio');
        fs.promises.mkdir(dir, { recursive: true }).catch(() => {});
    }
    return dir;
}

function cleanupOldTtsTempFiles(dir) {
    const now = Date.now();
    fs.promises.readdir(dir).then(async (names) => {
        for (const name of names) {
            if (/^nora-(sapi|tts|pytts)-.*\.(wav|mp3)$/i.test(name)) {
                const full = path.join(dir, name);
                try {
                    const st = await fs.promises.stat(full);
                    if (now - st.mtimeMs > 120000) {
                        await fs.promises.unlink(full).catch(() => {});
                    }
                } catch (_) {}
            }
        }
    }).catch(() => {});
}

function formatHaryanviProsodyText(text) {
    return String(text || '')
        .replace(/(राम-राम भाई|कर दूँ हूँ अभी|ले यो देख|घणा बढ़िया|बढ़िया)(?![,।.!?])/g, '$1,')
        .trim();
}

function detectTtsLanguage(text, options = {}) {
    const raw = String(text || '');
    if (/[\u0900-\u097F]/.test(raw) || options.mode === 'haryanvi' ||
        /\b(kya|hai|hain|kaise|kaisa|bhai|yaar|acha|achha|theek|thik|haan|nahi|karo|batao|bata|samjhao|ke haal|ghana|mahra|tane|manna|ram ram|namaste|kripya|mujhe|aap)\b/i.test(raw)) {
        return { tl: 'hi', female: 'hi-IN-SwaraNeural', male: 'hi-IN-MadhurNeural' };
    }
    if (/[\u0980-\u09FF]/.test(raw)) return { tl: 'bn', female: 'bn-IN-TanishaaNeural', male: 'bn-IN-BashkarNeural' };
    if (/[\u0B80-\u0BFF]/.test(raw)) return { tl: 'ta', female: 'ta-IN-PallaviNeural', male: 'ta-IN-ValluvarNeural' };
    if (/[\u0C00-\u0C7F]/.test(raw)) return { tl: 'te', female: 'te-IN-ShrutiNeural', male: 'te-IN-MohanNeural' };
    if (/[\u0A80-\u0AFF]/.test(raw)) return { tl: 'gu', female: 'gu-IN-DhwaniNeural', male: 'gu-IN-NiranjanNeural' };
    if (/[\u0A00-\u0A7F]/.test(raw)) return { tl: 'pa', female: 'pa-IN-OjaswiniNeural', male: 'pa-IN-GaganNeural' };
    if (/[\u0600-\u06FF]/.test(raw)) return { tl: 'ar', female: 'ar-SA-ZariyahNeural', male: 'ar-SA-HamedNeural' };
    if (/[\u3040-\u30FF]/.test(raw)) return { tl: 'ja', female: 'ja-JP-NanamiNeural', male: 'ja-JP-KeitaNeural' };
    if (/[\uAC00-\uD7AF]/.test(raw)) return { tl: 'ko', female: 'ko-KR-SunHiNeural', male: 'ko-KR-InJoonNeural' };
    if (/[\u4E00-\u9FFF]/.test(raw)) return { tl: 'zh-CN', female: 'zh-CN-XiaoxiaoNeural', male: 'zh-CN-YunxiNeural' };
    if (/[\u0400-\u04FF]/.test(raw)) return { tl: 'ru', female: 'ru-RU-SvetlanaNeural', male: 'ru-RU-DmitryNeural' };
    return { tl: 'en-IN', female: 'en-IN-NeerjaNeural', male: 'en-IN-PrabhatNeural' };
}

function resolveVoiceProfile({ mode = 'female', haryanviGender = 'male', speedRate = 1.08 } = {}, text = '') {
    const rateMultiplier = Math.max(0.85, Math.min(1.6, Number(speedRate) || 1.08));
    const basePct = Math.round((rateMultiplier - 1) * 100);
    const langMeta = detectTtsLanguage(text, { mode });

    if (mode === 'male') {
        return {
            voice: langMeta.male,
            tl: langMeta.tl,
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
            tl: 'hi',
            pitch: isMale ? '-3Hz' : '+2Hz',
            rate: `${hPct >= 0 ? '+' : ''}${hPct}%`,
            haryanvi: true
        };
    }
    return {
        voice: langMeta.female,
        tl: langMeta.tl,
        pitch: '+0Hz',
        rate: `${basePct >= 0 ? '+' : ''}${basePct}%`,
        haryanvi: false
    };
}

function synthesizeMsEdge(text, profile, timeoutMs = 12000, reqEpoch = activeTtsEpoch) {
    return new Promise((resolve) => {
        if (reqEpoch !== activeTtsEpoch) {
            resolve({ ok: false, cancelled: true, error: 'TTS cancelled.' });
            return;
        }
        const tts = new MsEdgeTTS();
        let settled = false;
        const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            activeTtsAborters.delete(abortHandler);
            try { tts.close(); } catch (_) {}
            resolve(result);
        };
        const abortHandler = () => finish({ ok: false, cancelled: true, error: 'TTS cancelled.' });
        activeTtsAborters.add(abortHandler);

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
    const langMeta = detectTtsLanguage(text, options);
    const tl = langMeta.tl;
    const chunks = splitTextForHttpTts(text, 200);
    if (chunks.length === 0) return { ok: false, error: 'Empty text.' };

    const buffers = [];
    for (const part of chunks) {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(part)}&tl=${encodeURIComponent(tl)}&client=tw-ob`;
        const res = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(4500)
        });
        if (!res.ok) return { ok: false, error: `HTTP TTS failed: ${res.status}` };
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 0) buffers.push(buf);
    }

    const combined = Buffer.concat(buffers);
    if (combined.length === 0) return { ok: false, error: 'HTTP TTS returned empty audio.' };

    const profile = resolveVoiceProfile(options, text);
    return {
        ok: true,
        mimeType: 'audio/mpeg',
        base64: combined.toString('base64'),
        byteLength: combined.length,
        voice: `${profile.voice} (${tl})`,
        playbackRate: Math.max(1.0, Math.min(1.45, Number(options.speedRate) || 1.18))
    };
}

function synthesizeLocalWav(text, options = {}) {
    return new Promise((resolve) => {
        if (process.platform !== 'win32') {
            resolve({ ok: false, error: 'Windows SAPI only available on win32.' });
            return;
        }
        const reqEpoch = options.ttsEpoch !== undefined ? options.ttsEpoch : activeTtsEpoch;
        if (reqEpoch !== activeTtsEpoch) {
            resolve({ ok: false, cancelled: true, error: 'TTS cancelled.' });
            return;
        }
        const cleanText = String(text || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 1200);
        if (!cleanText) {
            resolve({ ok: false, error: 'Empty text for local WAV synthesis.' });
            return;
        }
        const tmpDir = getTtsTempDir();
        cleanupOldTtsTempFiles(tmpDir);
        const outWav = path.join(tmpDir, `nora-tts-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`);
        const isMale = options.mode === 'male' || (options.mode === 'haryanvi' && options.haryanviGender !== 'female');
        const lang = String(options.lang || '').toLowerCase();
        const wantHindi = lang.startsWith('hi') || /[\u0900-\u097F]/.test(cleanText) || options.mode === 'haryanvi';
        const speed = Math.max(0.85, Math.min(1.6, Number(options.speedRate) || 1.18));
        const sapiRate = Math.max(-5, Math.min(6, Math.round((speed - 1.0) * 10)));
        const psScript = [
            'Add-Type -AssemblyName System.Speech;',
            '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
            `$wantGender = '${isMale ? 'Male' : 'Female'}';`,
            `$wantHindi = $${wantHindi ? 'true' : 'false'};`,
            '$voices = $s.GetInstalledVoices() | Where-Object { $_.Enabled };',
            '$v = $null;',
            'if ($wantHindi) { $v = $voices | Where-Object { $_.VoiceInfo.Culture.Name -like "hi*" -or $_.VoiceInfo.Culture.Name -like "*-IN" } | Select-Object -First 1 };',
            'if (-not $v) { $v = $voices | Where-Object { $_.VoiceInfo.Gender -eq $wantGender } | Select-Object -First 1 };',
            'if (-not $v) { $v = $voices | Select-Object -First 1 };',
            'if ($v) { $s.SelectVoice($v.VoiceInfo.Name) };',
            `$s.Rate = ${sapiRate};`,
            `$s.SetOutputToWaveFile('${outWav.replace(/'/g, "''")}');`,
            `$s.Speak('${cleanText.replace(/'/g, "''")}');`,
            '$s.Dispose();'
        ].join(' ');

        let settled = false;
        let child = null;
        const finish = (resObj) => {
            if (settled) return;
            settled = true;
            activeTtsAborters.delete(abortHandler);
            resolve(resObj);
        };
        const abortHandler = () => {
            try { if (child) child.kill(); } catch (_) {}
            fs.promises.unlink(outWav).catch(() => {});
            finish({ ok: false, cancelled: true, error: 'TTS cancelled.' });
        };
        activeTtsAborters.add(abortHandler);

        child = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
            timeout: 12000,
            env: { ...process.env, TEMP: tmpDir, TMP: tmpDir }
        }, async (err) => {
            if (settled || reqEpoch !== activeTtsEpoch) {
                fs.promises.unlink(outWav).catch(() => {});
                finish({ ok: false, cancelled: true, error: 'TTS cancelled.' });
                return;
            }
            try {
                if (!err) {
                    const buf = await fs.promises.readFile(outWav).catch(() => null);
                    fs.promises.unlink(outWav).catch(() => {});
                    if (buf && buf.length > 512) {
                        finish({
                            ok: true,
                            mime: 'audio/wav',
                            mimeType: 'audio/wav',
                            base64: buf.toString('base64'),
                            byteLength: buf.length,
                            voice: `Windows SAPI (${isMale ? 'Male' : 'Female'})`,
                            playbackRate: 1.0
                        });
                        return;
                    }
                }
            } catch (_) {}
            fs.promises.unlink(outWav).catch(() => {});
            finish({ ok: false, error: (err && err.message) || 'Windows SAPI synthesis failed.' });
        });
    });
}

const synthesizeLocalSapiWav = synthesizeLocalWav;

const piperModelCache = new Map();
const piperWorkers = new Map();

async function resolvePiperModel(options = {}) {
    const mode = String(options.mode || 'female').toLowerCase();
    const isMale = mode === 'male' || (mode === 'haryanvi' && options.haryanviGender !== 'female');
    const modelName = isMale ? 'hi_IN-pratham-medium.onnx' : 'hi_IN-priyamvada-medium.onnx';
    const cacheKey = `${modelName}:${mode === 'haryanvi' ? 'h' : 'n'}`;
    if (piperModelCache.has(cacheKey)) return piperModelCache.get(cacheKey);

    const candidateDirs = [
        path.resolve(__dirname, '..', 'piper'),
        process.resourcesPath ? path.join(process.resourcesPath, 'piper') : '',
        process.execPath ? path.join(path.dirname(process.execPath), 'piper') : ''
    ].filter(Boolean);

    for (const piperDir of candidateDirs) {
        const piperExe = path.join(piperDir, 'piper.exe');
        const modelPath = path.join(piperDir, modelName);
        try {
            await fs.promises.access(piperExe, fs.constants.F_OK);
            await fs.promises.access(modelPath, fs.constants.F_OK);
            const info = { piperDir, piperExe, modelPath, modelName, isMale, isHaryanvi: mode === 'haryanvi' };
            piperModelCache.set(cacheKey, info);
            return info;
        } catch (_) {}
    }
    return null;
}

function sanitizeSpeechText(raw) {
    let txt = String(raw || '')
        .replace(/!\[([^\]]*)\]\([^)\s]+\)/g, '$1 ')
        .replace(/【[^】]*】/g, ' ')
        .replace(/\[\d+\]/g, ' ')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`\n]+)`/g, '$1')
        .replace(/[^\n]*(?:Electron\s+Security\s+Warning|Insecure\s+Content-Security-Policy|Content-Security-Policy)[^\n]*/gi, ' ')
        .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm, ' ')
        .replace(/^\s*\||\|\s*$/gm, ' ')
        .replace(/\s*\|\s*/g, ', ')
        .replace(/<br\s*\/?>/gi, '. ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&(nbsp|amp|lt|gt|quot|#39);/gi, ' ')
        .replace(/\bbr\b\s*\/?/gi, ' ')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1')
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/[#*_~>|`^=+\\[\]{}]+/g, ' ')
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
        .replace(/\bwelcome\s+to\s+nora\b/gi, 'वेलकम टू नोरा')
        .replace(/\bnora\s+ai\b/gi, 'नोरा ए आई')
        .replace(/\bnora['’]s\b/gi, 'नोरा का')
        .replace(/\bnora\b/gi, 'नोरा')
        .replace(/[\r\n]+/g, ' ')
        .replace(/,\s*,+/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();
    if (txt && !/[.!?।\u0964]$/.test(txt)) {
        txt += '।';
    }
    return txt;
}

function appendWavSilence(wavBuf, silenceMs = 160) {
    if (!Buffer.isBuffer(wavBuf) || wavBuf.length < 44) return wavBuf;
    if (wavBuf.toString('ascii', 0, 4) !== 'RIFF' || wavBuf.toString('ascii', 8, 12) !== 'WAVE') {
        return wavBuf;
    }
    let offset = 12;
    let sampleRate = 22050;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOffset = -1;
    let dataSize = 0;

    while (offset + 8 <= wavBuf.length) {
        const chunkId = wavBuf.toString('ascii', offset, offset + 4);
        const chunkSize = wavBuf.readUInt32LE(offset + 4);
        if (chunkId === 'fmt ' && offset + 24 <= wavBuf.length) {
            numChannels = wavBuf.readUInt16LE(offset + 10) || 1;
            sampleRate = wavBuf.readUInt32LE(offset + 12) || 22050;
            bitsPerSample = wavBuf.readUInt16LE(offset + 22) || 16;
        } else if (chunkId === 'data') {
            dataOffset = offset;
            dataSize = chunkSize;
            break;
        }
        offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (dataOffset < 0) return wavBuf;
    const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
    const padSamples = Math.max(1, Math.round((sampleRate * silenceMs) / 1000));
    const padBytes = padSamples * numChannels * bytesPerSample;
    const silence = Buffer.alloc(padBytes, 0);
    const out = Buffer.concat([wavBuf, silence]);
    out.writeUInt32LE(out.length - 8, 4);
    out.writeUInt32LE(dataSize + padBytes, dataOffset + 4);
    return out;
}

function createPiperWorker(piper, tmpDir) {
    const lengthScale = piper.isHaryanvi ? '0.89' : (piper.isMale ? '0.94' : '0.96');
    const noiseScale = piper.isHaryanvi ? '0.78' : (piper.isMale ? '0.68' : '0.72');
    const noiseW = piper.isHaryanvi ? '0.90' : (piper.isMale ? '0.82' : '0.85');
    const workerKey = `${piper.modelPath}:${piper.isHaryanvi ? 'haryanvi' : (piper.isMale ? 'male' : 'female')}`;
    const child = spawn(piper.piperExe, [
        '--model', piper.modelPath,
        '--output_dir', tmpDir,
        '--json-input',
        '--length_scale', lengthScale,
        '--noise_scale', noiseScale,
        '--noise_w', noiseW
    ], {
        cwd: piper.piperDir,
        windowsHide: true,
        env: { ...process.env, TEMP: tmpDir, TMP: tmpDir }
    });

    const worker = {
        key: workerKey,
        child,
        ready: false,
        dead: false,
        stdoutBuf: '',
        errTail: '',
        pending: null,
        queue: Promise.resolve()
    };

    const failPending = (msg) => {
        if (worker.pending) {
            const p = worker.pending;
            worker.pending = null;
            p.reject(new Error(msg));
        }
    };

    const killWorker = (msg) => {
        if (worker.dead) return;
        worker.dead = true;
        if (piperWorkers.get(worker.key) === worker) {
            piperWorkers.delete(worker.key);
        }
        try { child.kill('SIGKILL'); } catch (_) {}
        failPending(msg || 'Piper worker stopped.');
    };

    child.stdout.on('data', (chunk) => {
        worker.stdoutBuf += chunk.toString('utf8');
        let idx;
        while ((idx = worker.stdoutBuf.indexOf('\n')) >= 0) {
            const line = worker.stdoutBuf.slice(0, idx).trim();
            worker.stdoutBuf = worker.stdoutBuf.slice(idx + 1);
            if (!line) continue;
            if (worker.pending) {
                const p = worker.pending;
                worker.pending = null;
                p.resolve(line);
            }
        }
    });

    child.stderr.on('data', (chunk) => {
        const s = chunk.toString('utf8');
        if (s.includes('Initialized piper')) worker.ready = true;
        worker.errTail = (worker.errTail + s).slice(-400);
    });

    child.on('error', (err) => killWorker(err && err.message ? err.message : 'Piper spawn failed.'));
    child.on('close', (code) => killWorker(worker.errTail.trim() || `Piper exited ${code}`));

    worker.kill = killWorker;
    return worker;
}

function getOrCreatePiperWorker(piper, tmpDir) {
    const workerKey = `${piper.modelPath}:${piper.isHaryanvi ? 'haryanvi' : (piper.isMale ? 'male' : 'female')}`;
    const existing = piperWorkers.get(workerKey);
    if (existing && !existing.dead && !existing.child.killed) {
        return existing;
    }
    const created = createPiperWorker(piper, tmpDir);
    piperWorkers.set(workerKey, created);
    return created;
}

async function synthesizePiperWav(rawText, options = {}) {
    const reqEpoch = activeTtsEpoch;
    const piper = await resolvePiperModel(options);
    if (!piper) {
        return { ok: false, error: 'Piper TTS model not found.' };
    }
    if (reqEpoch !== activeTtsEpoch) {
        return { ok: false, cancelled: true, error: 'TTS cancelled.' };
    }
    const cleanText = sanitizeSpeechText(rawText).slice(0, 1500);
    if (!cleanText) {
        return { ok: false, error: 'Empty text for Piper TTS.' };
    }

    const tmpDir = getTtsTempDir();
    await fs.promises.mkdir(tmpDir, { recursive: true }).catch(() => {});
    cleanupOldTtsTempFiles(tmpDir);

    const outWav = path.join(tmpDir, `nora-tts-piper-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`);
    const worker = getOrCreatePiperWorker(piper, tmpDir);

    const runSynthesis = () => new Promise((resolve) => {
        if (worker.dead || reqEpoch !== activeTtsEpoch) {
            resolve({ ok: false, cancelled: reqEpoch !== activeTtsEpoch, error: 'Piper worker unavailable.' });
            return;
        }
        let settled = false;
        const finishPiper = (resObj) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            activeTtsAborters.delete(abortHandler);
            resolve(resObj);
        };
        const abortHandler = () => {
            try { worker.kill('Piper stopped by user.'); } catch (_) {}
            fs.promises.unlink(outWav).catch(() => {});
            finishPiper({ ok: false, cancelled: true, error: 'TTS cancelled.' });
        };
        activeTtsAborters.add(abortHandler);
        const timeoutMs = worker.ready ? 3500 : 5000;
        const timer = setTimeout(() => {
            if (settled) return;
            worker.kill('Piper synthesis timed out.');
            fs.promises.unlink(outWav).catch(() => {});
            finishPiper({ ok: false, error: 'Piper TTS timed out.' });
        }, timeoutMs);

        worker.pending = {
            resolve: async (line) => {
                if (settled || reqEpoch !== activeTtsEpoch) {
                    fs.promises.unlink(outWav).catch(() => {});
                    finishPiper({ ok: false, cancelled: true, error: 'TTS cancelled.' });
                    return;
                }
                const producedPath = line && line.toLowerCase().endsWith('.wav') ? line : outWav;
                try {
                    const buf = await fs.promises.readFile(producedPath);
                    fs.promises.unlink(producedPath).catch(() => {});
                    if (producedPath !== outWav) fs.promises.unlink(outWav).catch(() => {});
                    if (reqEpoch !== activeTtsEpoch) {
                        finishPiper({ ok: false, cancelled: true, error: 'TTS cancelled.' });
                        return;
                    }
                    if (buf && buf.length > 512) {
                        const paddedBuf = appendWavSilence(buf, 30);
                        finishPiper({
                            ok: true,
                            mime: 'audio/wav',
                            mimeType: 'audio/wav',
                            base64: paddedBuf.toString('base64'),
                            byteLength: paddedBuf.length,
                            voice: `Piper (${piper.modelName})`,
                            playbackRate: 1.0
                        });
                        return;
                    }
                    finishPiper({ ok: false, error: 'Piper produced empty WAV.' });
                } catch (err) {
                    fs.promises.unlink(outWav).catch(() => {});
                    finishPiper({ ok: false, error: err && err.message ? err.message : 'Failed reading Piper WAV.' });
                }
            },
            reject: (err) => {
                fs.promises.unlink(outWav).catch(() => {});
                finishPiper({ ok: false, error: err && err.message ? err.message : 'Piper synthesis failed.' });
            }
        };

        try {
            const payload = JSON.stringify({ text: cleanText, output_file: outWav }) + '\n';
            worker.child.stdin.write(payload, 'utf8');
        } catch (err) {
            worker.pending = null;
            worker.kill('Piper stdin write failed.');
            finishPiper({ ok: false, error: err && err.message ? err.message : 'Piper stdin failed.' });
        }
    });

    const resultPromise = worker.queue.then(runSynthesis, runSynthesis);
    worker.queue = resultPromise.catch(() => {});
    return await resultPromise;
}

let cachedSarvamKey = '';
let cachedSarvamKeyAt = 0;

function loadSarvamApiKey() {
    if (process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY.trim()) {
        return process.env.SARVAM_API_KEY.trim();
    }
    const now = Date.now();
    if (cachedSarvamKey && now - cachedSarvamKeyAt < 30000) {
        return cachedSarvamKey;
    }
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
    for (const authPath of authCandidates) {
        try {
            if (fs.existsSync(authPath)) {
                const authObj = JSON.parse(fs.readFileSync(authPath, 'utf8'));
                const sKey = authObj && typeof authObj.sarvamApiKey === 'string' ? authObj.sarvamApiKey.trim() : '';
                if (sKey && sKey !== 'PASTE_YOUR_SARVAM_API_KEY_HERE') {
                    cachedSarvamKey = sKey;
                    cachedSarvamKeyAt = now;
                    return sKey;
                }
            }
        } catch (_) {}
    }
    const envPaths = [];
    if (process.execPath) {
        envPaths.push(path.join(path.dirname(process.execPath), 'pendrive-store', '.env'));
        envPaths.push(path.join(path.dirname(process.execPath), '.env'));
    }
    envPaths.push(path.join(__dirname, '..', 'pendrive-store', '.env'));
    envPaths.push(path.join(__dirname, '..', '.env'));
    for (const envPath of envPaths) {
        try {
            if (fs.existsSync(envPath)) {
                const envTxt = fs.readFileSync(envPath, 'utf8');
                const m = envTxt.match(/^SARVAM_API_KEY\s*=\s*(.+)$/m);
                const sKey = m && m[1] ? m[1].trim().replace(/^["']|["']$/g, '') : '';
                if (sKey && sKey !== 'PASTE_YOUR_SARVAM_API_KEY_HERE') {
                    cachedSarvamKey = sKey;
                    cachedSarvamKeyAt = now;
                    return sKey;
                }
            }
        } catch (_) {}
    }
    const candidates = [];
    if (process.env.NORA_DATA_DIR) {
        candidates.push(path.join(process.env.NORA_DATA_DIR, 'nora-ai.json'));
    }
    if (process.execPath) {
        candidates.push(path.join(path.dirname(process.execPath), 'data', 'nora-ai.json'));
    }
    candidates.push(path.join(__dirname, '..', 'data', 'nora-ai.json'));
    for (const cfgPath of candidates) {
        try {
            if (fs.existsSync(cfgPath)) {
                const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
                const k = parsed && typeof parsed.sarvamApiKey === 'string' ? parsed.sarvamApiKey.trim() : '';
                if (k && k !== 'PASTE_YOUR_SARVAM_API_KEY_HERE') {
                    cachedSarvamKey = k;
                    cachedSarvamKeyAt = now;
                    return k;
                }
            }
        } catch (_) {}
    }
    return '';
}

const shortTtsAudioCache = new Map();
function getCachedShortTts(cacheKey) {
    return shortTtsAudioCache.get(cacheKey) || null;
}
function setCachedShortTts(cacheKey, resObj) {
    if (!cacheKey || !resObj || !resObj.ok || !resObj.base64) return;
    if (shortTtsAudioCache.size >= 24) {
        const oldestKey = shortTtsAudioCache.keys().next().value;
        if (oldestKey) shortTtsAudioCache.delete(oldestKey);
    }
    shortTtsAudioCache.set(cacheKey, resObj);
}

function resolveSarvamTargetLanguage(text, options = {}) {
    const langMeta = detectTtsLanguage(text, options);
    const map = {
        hi: 'hi-IN',
        'en-IN': 'en-IN',
        bn: 'bn-IN',
        ta: 'ta-IN',
        te: 'te-IN',
        gu: 'gu-IN',
        pa: 'pa-IN'
    };
    return map[langMeta.tl] || 'hi-IN';
}

async function synthesizeSarvamTts(rawText, options = {}) {
    const apiKey = loadSarvamApiKey();
    if (!apiKey) return { ok: false, error: 'Sarvam API key not configured.' };

    const mode = String(options.mode || 'female').toLowerCase();
    const isMale = mode === 'male' || (mode === 'haryanvi' && options.haryanviGender !== 'female');
    const targetLang = resolveSarvamTargetLanguage(rawText, options);
    const clean = (targetLang === 'en-IN')
        ? String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 1500)
        : sanitizeSpeechText(rawText).slice(0, 1500);
    if (!clean) return { ok: false, error: 'Empty text for Sarvam TTS.' };

    const speaker = isMale ? 'shubh' : 'ritu';
    const pace = Math.max(0.8, Math.min(1.4, Number(options.speedRate) || (options.voiceCall ? 1.1 : 1.08)));
    const cacheKey = clean.length <= 160 ? `${targetLang}::${speaker}::${pace.toFixed(2)}::${clean}` : '';
    if (cacheKey) {
        const hit = getCachedShortTts(cacheKey);
        if (hit) return hit;
    }
    const reqEpoch = options.ttsEpoch !== undefined ? options.ttsEpoch : activeTtsEpoch;
    const isFastVoice = Boolean(options.voiceCall || options.voiceTurn);
    const sarvamTimeoutMs = isFastVoice ? Math.min(Number(options.timeoutMs) || 1200, 1200) : 6500;
    const reqSignal = createTtsFetchSignal(sarvamTimeoutMs, reqEpoch);

    try {
        const res = await fetch('https://api.sarvam.ai/text-to-speech', {
            method: 'POST',
            headers: {
                'api-subscription-key': apiKey,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                text: clean,
                target_language_code: targetLang,
                model: 'bulbul:v3',
                speaker,
                pace,
                output_audio_codec: 'mp3'
            }),
            signal: reqSignal.signal
        });
        if (reqEpoch !== activeTtsEpoch) {
            return { ok: false, cancelled: true, error: 'TTS cancelled.' };
        }
        if (!res.ok) {
            const errTxt = await res.text().catch(() => '');
            return { ok: false, error: `Sarvam TTS HTTP ${res.status}: ${errTxt.slice(0, 180)}` };
        }
        const data = await res.json();
        if (reqEpoch !== activeTtsEpoch) {
            return { ok: false, cancelled: true, error: 'TTS cancelled.' };
        }
        const b64 = data && Array.isArray(data.audios) && data.audios[0] ? String(data.audios[0]) : '';
        if (!b64) {
            return { ok: false, error: 'Sarvam TTS returned empty audio.' };
        }
        const byteLength = Buffer.from(b64, 'base64').length;
        const okRes = {
            ok: true,
            mime: 'audio/mpeg',
            mimeType: 'audio/mpeg',
            base64: b64,
            byteLength,
            voice: `Sarvam (bulbul:v3/${speaker})`,
            playbackRate: 1.0
        };
        if (cacheKey) setCachedShortTts(cacheKey, okRes);
        return okRes;
    } catch (err) {
        const aborted = (err && err.name === 'AbortError') || reqEpoch !== activeTtsEpoch;
        return { ok: false, cancelled: aborted, error: aborted ? 'TTS cancelled.' : (err && err.message ? err.message : 'Sarvam TTS request failed.') };
    } finally {
        reqSignal.cleanup();
    }
}

async function synthesizeNeural(rawText, options = {}) {
    const reqEpoch = activeTtsEpoch;
    const reqOpts = { ...options, ttsEpoch: reqEpoch };
    const profile = resolveVoiceProfile(reqOpts, rawText);
    const text = profile.haryanvi ? formatHaryanviProsodyText(rawText) : String(rawText || '').trim();
    if (!text) return { ok: false, error: 'Empty text for TTS.' };

    const validateResult = (res) => Boolean(res && res.ok && typeof res.base64 === 'string' && res.base64.trim().length >= 16);

    const isFastVoice = Boolean(reqOpts.voiceCall || reqOpts.voiceTurn);
    if (isFastVoice) {
        reqOpts.timeoutMs = Math.min(Number(reqOpts.timeoutMs) || 1200, 1200);
    }

    // 1. Primary: Sarvam AI natural Indian TTS (fast Hindi / Hinglish / English voices)
    const sarvamRes = await synthesizeSarvamTts(text, reqOpts);
    if (reqEpoch !== activeTtsEpoch) return { ok: false, cancelled: true, error: 'TTS cancelled.' };
    if (validateResult(sarvamRes)) {
        return sarvamRes;
    }

    // In Voice Call / voice-turn mode, avoid multi-second slow sequential fallbacks so renderer falls back instantly to browser speechSynthesis
    if (isFastVoice) {
        return sarvamRes && !sarvamRes.ok ? sarvamRes : { ok: false, error: 'Voice TTS exceeded 1.2s budget.' };
    }

    // 2. Fallback: Local Piper ONNX TTS (offline zero-network backup)
    const piperRes = await synthesizePiperWav(text, reqOpts);
    if (reqEpoch !== activeTtsEpoch) return { ok: false, cancelled: true, error: 'TTS cancelled.' };
    if (validateResult(piperRes)) {
        return piperRes;
    }

    const edgeRes = await synthesizeMsEdge(text, profile, options.timeoutMs || 1400, reqEpoch);
    if (reqEpoch !== activeTtsEpoch) return { ok: false, cancelled: true, error: 'TTS cancelled.' };
    if (validateResult(edgeRes)) {
        return edgeRes;
    }

    try {
        const googleRes = await synthesizeGoogleNeural(text, reqOpts);
        if (reqEpoch !== activeTtsEpoch) return { ok: false, cancelled: true, error: 'TTS cancelled.' };
        if (validateResult(googleRes)) return googleRes;
    } catch (_) {}

    if (reqEpoch !== activeTtsEpoch) return { ok: false, cancelled: true, error: 'TTS cancelled.' };
    const sapiRes = await synthesizeLocalSapiWav(text, reqOpts);
    return validateResult(sapiRes)
        ? sapiRes
        : (sapiRes && sapiRes.ok ? { ok: false, error: 'TTS returned empty audio buffer.' } : sapiRes);
}

function warmupPiperWorkers() {
    resolvePiperModel({ mode: 'female' }).then((piper) => {
        if (piper) getOrCreatePiperWorker(piper, getTtsTempDir());
    }).catch(() => {});
}

function shutdownPiperWorkers() {
    for (const worker of piperWorkers.values()) {
        try { worker.kill('App shutdown'); } catch (_) {}
    }
    piperWorkers.clear();
}

process.on('exit', shutdownPiperWorkers);

module.exports = {
    activeAudioController,
    synthesizeNeural,
    cancelActiveTts,
    synthesizePiperWav,
    synthesizeLocalWav,
    synthesizeLocalSapiWav,
    resolveVoiceProfile,
    sanitizeSpeechText,
    appendWavSilence,
    warmupPiperWorkers,
    shutdownPiperWorkers,
    VOICE_DSP_PROFILE
};
