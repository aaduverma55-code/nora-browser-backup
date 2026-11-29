// =============================================================================
// NORA BROWSER — ADVANCED SESSION MANAGER
// modules/session-manager.js — Plan C Session Management & Crash Recovery
// =============================================================================

const { app } = require("electron");
const fs = require("fs");
const path = require("path");

class SessionManager {
    constructor(customDataDir = null) {
        const baseDir = customDataDir || ((app && typeof app.getPath === 'function')
            ? app.getPath("userData")
            : path.join(process.cwd(), "data"));

        this.dataDir = baseDir;
        this.sessionPath = path.join(baseDir, "nora-session.json");
        this.namedSessionsPath = path.join(baseDir, "nora-named-sessions.json");
        this.recoveryPath = path.join(baseDir, "nora-crash-recovery.json");

        this.session = this.getEmptySession();
        this.namedSessions = [];

        this.loadNamedSessions();
    }

    getEmptySession() {
        return {
            tabs: [],
            groups: [],
            activeTabId: null,
            lastSaved: null
        };
    }

    // -------------------------------------------------------------
    // 1. ATOMIC WRITE UTILITY
    // -------------------------------------------------------------

    safeWriteJson(filePath, data) {
        try {
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            const tempFile = `${filePath}.tmp_${Date.now()}`;
            fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf8");
            fs.renameSync(tempFile, filePath);
            return true;
        } catch (err) {
            console.error(`NORA Session Safe Write Error [${filePath}]:`, err);
            return false;
        }
    }

    // -------------------------------------------------------------
    // 2. CORE SESSION SAVE & LOAD
    // -------------------------------------------------------------

    saveSession(tabs = [], activeTabId = null, groups = []) {
        try {
            const validTabs = (Array.isArray(tabs) ? tabs : [])
                .filter(t => t && t.url && typeof t.url === 'string')
                .map(t => ({
                    id: t.id,
                    url: t.url,
                    title: t.title || "New Tab",
                    pinned: Boolean(t.pinned),
                    locked: Boolean(t.locked),
                    groupId: t.groupId || null,
                    workspaceId: t.workspaceId || "default"
                }));

            const sessionData = {
                version: "2.0.0",
                tabs: validTabs,
                groups: Array.isArray(groups) ? groups : [],
                activeTabId,
                lastSaved: new Date().toISOString()
            };

            this.session = sessionData;
            this.safeWriteJson(this.sessionPath, sessionData);

            // Also keep crash recovery file updated
            this.saveCrashRecovery(sessionData);

            return true;
        } catch (error) {
            console.error("NORA Session Save Error:", error);
            return false;
        }
    }

    loadSession() {
        try {
            if (!fs.existsSync(this.sessionPath)) {
                return this.getEmptySession();
            }

            const data = JSON.parse(fs.readFileSync(this.sessionPath, "utf8"));
            if (!data || !Array.isArray(data.tabs)) {
                return this.getEmptySession();
            }

            return this.validateSessionData(data);
        } catch (error) {
            console.error("NORA Session Load Error:", error);
            return this.getEmptySession();
        }
    }

    clearSession() {
        try {
            if (fs.existsSync(this.sessionPath)) {
                fs.unlinkSync(this.sessionPath);
            }
            this.session = this.getEmptySession();
            return true;
        } catch (error) {
            console.error("NORA Session Clear Error:", error);
            return false;
        }
    }

    // -------------------------------------------------------------
    // 3. CRASH RECOVERY
    // -------------------------------------------------------------

    saveCrashRecovery(sessionData) {
        try {
            const recoveryPayload = {
                ...sessionData,
                crashFlag: true, // Marked active while browser is open
                recordedAt: new Date().toISOString()
            };
            this.safeWriteJson(this.recoveryPath, recoveryPayload);
            return true;
        } catch (e) {
            return false;
        }
    }

    recordCrashRecovery(tabs, activeTabId) {
        return this.saveCrashRecovery({ tabs, activeTabId });
    }

    restoreCrashRecovery() {
        const data = this.checkCrashRecovery();
        if (data) {
            this.clearCrashRecovery();
        }
        return data;
    }

    clearCrashRecovery() {
        try {
            if (fs.existsSync(this.recoveryPath)) {
                fs.unlinkSync(this.recoveryPath);
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    markCleanShutdown() {
        try {
            if (fs.existsSync(this.recoveryPath)) {
                fs.unlinkSync(this.recoveryPath);
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    checkCrashRecovery() {
        try {
            if (!fs.existsSync(this.recoveryPath)) return null;
            const data = JSON.parse(fs.readFileSync(this.recoveryPath, 'utf8'));
            if (data && data.crashFlag === true && Array.isArray(data.tabs) && data.tabs.length > 0) {
                return this.validateSessionData(data);
            }
            return null;
        } catch (e) {
            return null;
        }
    }

    // -------------------------------------------------------------
    // 4. MULTIPLE NAMED SESSIONS
    // -------------------------------------------------------------

    loadNamedSessions() {
        try {
            if (fs.existsSync(this.namedSessionsPath)) {
                const data = JSON.parse(fs.readFileSync(this.namedSessionsPath, 'utf8'));
                if (Array.isArray(data)) {
                    this.namedSessions = data;
                }
            }
        } catch (e) {
            this.namedSessions = [];
        }
    }

    saveNamedSession(name, tabs = [], activeTabId = null, groups = []) {
        if (!name || !String(name).trim()) {
            throw new Error("Session name is required.");
        }

        const cleanName = String(name).trim();
        const validTabs = (Array.isArray(tabs) ? tabs : [])
            .filter(t => t && t.url && typeof t.url === 'string')
            .map(t => ({
                id: t.id,
                url: t.url,
                title: t.title || "New Tab",
                pinned: Boolean(t.pinned),
                groupId: t.groupId || null,
                workspaceId: t.workspaceId || "default"
            }));

        const id = `session_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
        const sessionRecord = {
            id,
            name: cleanName,
            createdAt: new Date().toISOString(),
            tabsCount: validTabs.length,
            tabs: validTabs,
            groups: Array.isArray(groups) ? groups : [],
            activeTabId
        };

        // Remove existing session with same name if any
        this.namedSessions = this.namedSessions.filter(s => s.name.toLowerCase() !== cleanName.toLowerCase());
        this.namedSessions.unshift(sessionRecord);

        this.safeWriteJson(this.namedSessionsPath, this.namedSessions);
        return sessionRecord;
    }

    getAllNamedSessions() {
        return this.namedSessions.map(s => ({
            id: s.id,
            name: s.name,
            createdAt: s.createdAt,
            tabsCount: s.tabs ? s.tabs.length : 0,
            previewUrls: (s.tabs || []).slice(0, 4).map(t => t.url)
        }));
    }

    getNamedSessions() {
        return this.getAllNamedSessions();
    }

    getNamedSession(idOrName) {
        return this.namedSessions.find(s => s.id === idOrName || s.name === idOrName) || null;
    }

    loadNamedSession(idOrName) {
        return this.getNamedSession(idOrName);
    }

    deleteNamedSession(idOrName) {
        const initialLen = this.namedSessions.length;
        this.namedSessions = this.namedSessions.filter(s => s.id !== idOrName && s.name !== idOrName);
        if (this.namedSessions.length < initialLen) {
            this.safeWriteJson(this.namedSessionsPath, this.namedSessions);
            return true;
        }
        return false;
    }

    // -------------------------------------------------------------
    // 5. IMPORT & EXPORT SESSIONS
    // -------------------------------------------------------------

    exportSession(filePathOrId = null, sessionName = null) {
        let target = null;
        let exportPath = null;

        if (typeof filePathOrId === 'string' && (filePathOrId.endsWith('.json') || filePathOrId.includes(path.sep))) {
            exportPath = filePathOrId;
            target = sessionName ? this.getNamedSession(sessionName) : this.session;
        } else if (filePathOrId) {
            target = this.getNamedSession(filePathOrId);
        } else {
            target = this.session;
        }

        if (!target) target = this.namedSessions[0] || this.session;

        const payload = {
            schemaVersion: "2.0.0",
            app: "NORA Browser",
            type: "nora-session-export",
            exportedAt: new Date().toISOString(),
            session: target
        };

        if (exportPath) {
            fs.mkdirSync(path.dirname(exportPath), { recursive: true });
            fs.writeFileSync(exportPath, JSON.stringify(payload, null, 2), 'utf8');
            return true;
        }

        return payload;
    }

    importSession(sessionInput) {
        let sessionJson = sessionInput;
        if (typeof sessionInput === 'string' && fs.existsSync(sessionInput)) {
            sessionJson = JSON.parse(fs.readFileSync(sessionInput, 'utf8'));
        }

        const parsed = typeof sessionJson === 'string' ? JSON.parse(sessionJson) : sessionJson;
        const sessionData = parsed.type === "nora-session-export" ? parsed.session : parsed;

        const validated = this.validateSessionData(sessionData);
        if (validated.tabs.length === 0) {
            throw new Error("Imported file contains no valid tabs.");
        }

        const name = sessionData.name || `Imported Session ${new Date().toLocaleDateString()}`;
        return this.saveNamedSession(name, validated.tabs, validated.activeTabId, validated.groups);
    }

    // -------------------------------------------------------------
    // 6. DATA VALIDATION
    // -------------------------------------------------------------

    validateSessionData(data) {
        if (!data || !Array.isArray(data.tabs)) {
            return this.getEmptySession();
        }

        const validTabs = data.tabs
            .filter(tab => {
                if (!tab || typeof tab.url !== "string") return false;
                const trimmed = tab.url.trim();
                return trimmed.startsWith("http://") ||
                       trimmed.startsWith("https://") ||
                       trimmed.startsWith("nora://");
            })
            .map(tab => ({
                id: tab.id,
                url: tab.url,
                title: tab.title || "New Tab",
                pinned: Boolean(tab.pinned),
                locked: Boolean(tab.locked),
                groupId: tab.groupId || null,
                workspaceId: tab.workspaceId || "default"
            }));

        return {
            tabs: validTabs,
            groups: Array.isArray(data.groups) ? data.groups : [],
            activeTabId: validTabs.some(t => t.id === data.activeTabId)
                ? data.activeTabId
                : validTabs[0]?.id ?? null,
            lastSaved: data.lastSaved || null
        };
    }

    getSessionPath() {
        return this.sessionPath;
    }
}

module.exports = SessionManager;
