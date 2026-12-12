const fs = require('fs');
const path = require('path');
const { app } = require('electron');

/**
 * Persistent pendrive-only storage for Ask NORA users, readable chat sessions,
 * and Creator/Owner Admin inspection. Writes strictly inside app.getPath('userData').
 */
class NoraChatStore {
    constructor(options = {}) {
        const userDataDir = options.baseDir
            ? path.resolve(options.baseDir)
            : path.join(
                (app && typeof app.getPath === 'function') ? app.getPath('userData') : path.join(__dirname, '../pendrive-store/userData'),
                'nora-chats'
            );

        this.baseDir = userDataDir;
        this.sessionsRoot = path.join(this.baseDir, 'sessions');
        this.usersFile = path.join(this.baseDir, 'users.json');

        this.ensureDir(this.baseDir);
        this.ensureDir(this.sessionsRoot);
        this.state = this.loadUsersState();
    }

    ensureDir(dirPath) {
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true });
        }
    }

    sanitizeId(raw) {
        return String(raw || 'user')
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 48) || 'user';
    }

    loadUsersState() {
        try {
            if (fs.existsSync(this.usersFile)) {
                const parsed = JSON.parse(fs.readFileSync(this.usersFile, 'utf8'));
                if (parsed && Array.isArray(parsed.users)) {
                    return {
                        activeUserId: parsed.activeUserId || null,
                        users: parsed.users
                    };
                }
            }
        } catch (err) {
            console.warn('[NoraChatStore] Failed to load users.json:', err.message);
        }
        return { activeUserId: null, users: [] };
    }

    saveUsersState() {
        this.ensureDir(this.baseDir);
        fs.writeFileSync(this.usersFile, JSON.stringify(this.state, null, 2), 'utf8');
    }

    getState() {
        const activeUser = this.state.users.find(u => u.id === this.state.activeUserId) || null;
        return {
            activeUserId: activeUser ? activeUser.id : null,
            activeUser,
            users: this.state.users,
            pendriveStorePath: this.baseDir
        };
    }

    createOrSelectUser({ userId, name, role = '', goal = '' } = {}) {
        const now = new Date().toISOString();
        if (userId) {
            const existing = this.state.users.find(u => u.id === userId);
            if (existing) {
                existing.lastActiveAt = now;
                if (name && name.trim()) existing.name = name.trim();
                if (role !== undefined && String(role).trim()) existing.role = String(role).trim();
                if (goal !== undefined && String(goal).trim()) existing.goal = String(goal).trim();
                this.state.activeUserId = existing.id;
                this.saveUsersState();
                return { ok: true, user: existing, state: this.getState() };
            }
        }

        const cleanName = String(name || '').trim();
        if (!cleanName) {
            return { ok: false, error: 'Please enter your name to continue.' };
        }

        const byName = this.state.users.find(u => u.name.toLowerCase() === cleanName.toLowerCase());
        if (byName && !userId) {
            byName.lastActiveAt = now;
            if (role && String(role).trim()) byName.role = String(role).trim();
            if (goal && String(goal).trim()) byName.goal = String(goal).trim();
            this.state.activeUserId = byName.id;
            this.saveUsersState();
            return { ok: true, user: byName, state: this.getState() };
        }

        const id = `${this.sanitizeId(cleanName)}_${Date.now().toString(36)}`;
        const newUser = {
            id,
            name: cleanName,
            role: String(role || 'Explorer').trim(),
            goal: String(goal || 'Fast answers & learning').trim(),
            createdAt: now,
            lastActiveAt: now
        };
        this.state.users.push(newUser);
        this.state.activeUserId = id;
        this.ensureDir(path.join(this.sessionsRoot, id));
        this.saveUsersState();
        return { ok: true, user: newUser, state: this.getState() };
    }

    switchUser(userId) {
        if (!userId) {
            this.state.activeUserId = null;
            this.saveUsersState();
            return { ok: true, user: null, state: this.getState() };
        }
        const existing = this.state.users.find(u => u.id === userId);
        if (!existing) {
            return { ok: false, error: 'User profile not found.' };
        }
        existing.lastActiveAt = new Date().toISOString();
        this.state.activeUserId = existing.id;
        this.saveUsersState();
        return { ok: true, user: existing, state: this.getState() };
    }

    getUserSessionsDir(userId) {
        const uid = this.sanitizeId(userId || this.state.activeUserId || 'default');
        const dir = path.join(this.sessionsRoot, uid);
        this.ensureDir(dir);
        return dir;
    }

    getSessionPaths(userId, sessionId) {
        const dir = this.getUserSessionsDir(userId);
        const sid = this.sanitizeId(sessionId);
        return {
            jsonPath: path.join(dir, `${sid}.json`),
            txtPath: path.join(dir, `${sid}.txt`),
            sid
        };
    }

    writeReadableTranscript(txtPath, session) {
        const lines = [
            `NORA AI Chat Transcript`,
            `User: ${session.userName || session.userId}`,
            `Title: ${session.title}`,
            `Created: ${session.createdAt}`,
            `Updated: ${session.updatedAt}`,
            `============================================================`,
            ''
        ];
        for (const msg of session.messages) {
            const who = msg.role === 'user' ? (session.userName || 'User') : 'NORA AI';
            lines.push(`[${msg.timestamp}] ${who}:`);
            lines.push(msg.text);
            lines.push('');
        }
        fs.writeFileSync(txtPath, lines.join('\n'), 'utf8');
    }

    createSession(userId, title = 'New Chat') {
        const uid = userId || this.state.activeUserId || 'default';
        const user = this.state.users.find(u => u.id === uid);
        const sid = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const now = new Date().toISOString();
        const session = {
            id: sid,
            userId: uid,
            userName: user ? user.name : uid,
            title: String(title || 'New Chat').slice(0, 80),
            pinned: false,
            createdAt: now,
            updatedAt: now,
            messages: []
        };
        const { jsonPath, txtPath } = this.getSessionPaths(uid, sid);
        fs.writeFileSync(jsonPath, JSON.stringify(session, null, 2), 'utf8');
        this.writeReadableTranscript(txtPath, session);
        return session;
    }

    getSession(userId, sessionId) {
        if (!sessionId) return null;
        const { jsonPath } = this.getSessionPaths(userId, sessionId);
        if (!fs.existsSync(jsonPath)) return null;
        try {
            return JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        } catch (err) {
            return null;
        }
    }

    listSessions(userId) {
        const uid = userId || this.state.activeUserId;
        if (!uid) return [];
        const dir = this.getUserSessionsDir(uid);
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
        const list = [];
        for (const file of files) {
            try {
                const s = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
                const lastMsg = s.messages && s.messages.length ? s.messages[s.messages.length - 1] : null;
                list.push({
                    id: s.id,
                    userId: s.userId,
                    title: s.title || 'Untitled Chat',
                    pinned: Boolean(s.pinned),
                    createdAt: s.createdAt,
                    updatedAt: s.updatedAt,
                    messageCount: Array.isArray(s.messages) ? s.messages.length : 0,
                    preview: lastMsg ? String(lastMsg.text || '').replace(/\s+/g, ' ').slice(0, 72) : 'Empty conversation'
                });
            } catch (_) {}
        }
        list.sort((a, b) => {
            const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
            if (pinDiff !== 0) return pinDiff;
            return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
        });
        return list;
    }

    appendExchange(userId, sessionId, userText, assistantText, meta = {}) {
        const uid = userId || this.state.activeUserId || 'default';
        let session = sessionId ? this.getSession(uid, sessionId) : null;
        if (!session) {
            session = this.createSession(uid, String(userText || 'New Chat').replace(/\s+/g, ' ').slice(0, 48));
        }

        const now = new Date().toISOString();
        if (session.messages.length === 0 && userText) {
            session.title = String(userText).replace(/\s+/g, ' ').slice(0, 52);
        }

        session.messages.push({
            role: 'user',
            text: String(userText || ''),
            timestamp: now
        });
        session.messages.push({
            role: 'assistant',
            text: String(assistantText || ''),
            timestamp: new Date().toISOString(),
            model: meta.model || null
        });
        session.updatedAt = new Date().toISOString();

        const user = this.state.users.find(u => u.id === uid);
        if (user) {
            user.lastActiveAt = session.updatedAt;
            session.userName = user.name;
            this.saveUsersState();
        }

        const { jsonPath, txtPath } = this.getSessionPaths(uid, session.id);
        fs.writeFileSync(jsonPath, JSON.stringify(session, null, 2), 'utf8');
        this.writeReadableTranscript(txtPath, session);
        return session;
    }

    getMemoryContext(userId, activeSessionId = null, maxPriorSessions = 5, queryPrompt = '') {
        let uid = (userId && userId !== 'default') ? userId : (this.state.activeUserId || 'default');
        let allSessions = this.listSessions(uid);
        if (allSessions.length === 0 && this.state.activeUserId && this.state.activeUserId !== uid) {
            uid = this.state.activeUserId;
            allSessions = this.listSessions(uid);
        }

        let activeMessages = [];
        if (activeSessionId) {
            const activeSession = this.getSession(uid, activeSessionId);
            if (activeSession && Array.isArray(activeSession.messages)) {
                activeMessages = activeSession.messages.slice(-16).map(m => ({
                    role: m.role,
                    text: String(m.text || '').slice(0, 1200)
                }));
            }
        }

        const queryWords = String(queryPrompt || '')
            .toLowerCase()
            .split(/[^a-z0-9\u0900-\u097F]+/)
            .filter(w => w.length >= 3);

        const scoredPrior = [];
        for (const sMeta of allSessions) {
            if (activeSessionId && sMeta.id === activeSessionId) continue;
            if (!sMeta.messageCount) continue;
            const full = this.getSession(uid, sMeta.id);
            if (!full || !Array.isArray(full.messages) || full.messages.length === 0) continue;

            let bestScore = 0;
            let bestTurnText = '';
            if (queryWords.length > 0) {
                for (let i = 0; i < full.messages.length; i++) {
                    const m = full.messages[i];
                    const txtLow = String(m.text || '').toLowerCase();
                    let hits = 0;
                    for (const qw of queryWords) {
                        if (txtLow.includes(qw)) hits++;
                    }
                    if (hits > bestScore) {
                        bestScore = hits;
                        const pair = m.role === 'user'
                            ? [m, full.messages[i + 1]]
                            : [full.messages[i - 1], m];
                        const u = pair[0] ? String(pair[0].text || '').replace(/\s+/g, ' ').slice(0, 140) : '';
                        const a = pair[1] ? String(pair[1].text || '').replace(/\s+/g, ' ').slice(0, 160) : '';
                        bestTurnText = `- [${sMeta.title}]: User asked "${u}" -> NORA: "${a}"`;
                    }
                }
            }

            if (!bestTurnText) {
                const lastUser = [...full.messages].reverse().find(m => m.role === 'user');
                const lastBot = [...full.messages].reverse().find(m => m.role === 'assistant');
                const uTxt = lastUser ? String(lastUser.text || '').replace(/\s+/g, ' ').slice(0, 130) : '';
                const aTxt = lastBot ? String(lastBot.text || '').replace(/\s+/g, ' ').slice(0, 150) : '';
                bestTurnText = `- [${sMeta.title}]: User asked "${uTxt}" -> NORA: "${aTxt}"`;
            }

            scoredPrior.push({
                score: bestScore,
                updatedAt: new Date(sMeta.updatedAt || 0).getTime(),
                line: bestTurnText
            });
        }

        scoredPrior.sort((a, b) => (b.score - a.score) || (b.updatedAt - a.updatedAt));
        const priorLines = scoredPrior.slice(0, maxPriorSessions).map(item => item.line);

        return {
            resolvedUserId: uid,
            activeMessages,
            priorSummary: priorLines.join('\n').slice(0, 1800)
        };
    }

    renameSession(userId, sessionId, newTitle) {
        const uid = userId || this.state.activeUserId || 'default';
        const session = this.getSession(uid, sessionId);
        if (!session) return { ok: false, error: 'Session not found.' };
        const cleanTitle = String(newTitle || '').trim().slice(0, 80);
        if (!cleanTitle) return { ok: false, error: 'Title cannot be empty.' };
        session.title = cleanTitle;
        session.updatedAt = new Date().toISOString();
        const { jsonPath, txtPath } = this.getSessionPaths(uid, session.id);
        fs.writeFileSync(jsonPath, JSON.stringify(session, null, 2), 'utf8');
        this.writeReadableTranscript(txtPath, session);
        return { ok: true, session };
    }

    togglePinSession(userId, sessionId) {
        const uid = userId || this.state.activeUserId || 'default';
        const session = this.getSession(uid, sessionId);
        if (!session) return { ok: false, error: 'Session not found.' };
        session.pinned = !Boolean(session.pinned);
        session.updatedAt = new Date().toISOString();
        const { jsonPath, txtPath } = this.getSessionPaths(uid, session.id);
        fs.writeFileSync(jsonPath, JSON.stringify(session, null, 2), 'utf8');
        this.writeReadableTranscript(txtPath, session);
        return { ok: true, pinned: session.pinned, session };
    }

    deleteSession(userId, sessionId) {
        if (!sessionId) return { ok: false };
        const { jsonPath, txtPath } = this.getSessionPaths(userId, sessionId);
        let removed = false;
        if (fs.existsSync(jsonPath)) {
            fs.rmSync(jsonPath, { force: true });
            removed = true;
        }
        if (fs.existsSync(txtPath)) {
            fs.rmSync(txtPath, { force: true });
        }
        return { ok: removed };
    }

    verifyOwner(passcode) {
        const expected = (process.env.NORA_OWNER_PASSCODE || '').trim().toLowerCase();
        const input = String(passcode || '').trim().toLowerCase();
        const allowed = ['aditya', 'aditya verma', 'aditya@nora', 'nora-owner-2026'];
        if (expected) allowed.push(expected);
        if (allowed.includes(input)) {
            return { ok: true, owner: 'Aditya Verma' };
        }
        return { ok: false, error: 'Invalid Owner passkey.' };
    }

    getAdminOverview(aiStatus = null) {
        let totalSessions = 0;
        let totalMessages = 0;
        const usersSummary = this.state.users.map(u => {
            const sessions = this.listSessions(u.id);
            const msgCount = sessions.reduce((acc, s) => acc + (s.messageCount || 0), 0);
            totalSessions += sessions.length;
            totalMessages += msgCount;
            return {
                ...u,
                sessionCount: sessions.length,
                messageCount: msgCount
            };
        });
        return {
            ok: true,
            pendriveStorePath: this.baseDir,
            totalUsers: usersSummary.length,
            totalSessions,
            totalMessages,
            users: usersSummary,
            aiStatus
        };
    }
}

module.exports = NoraChatStore;
