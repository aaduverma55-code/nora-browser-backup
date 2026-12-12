const { session } = require("electron");
const path = require("path");
const fs = require("fs");
const { URL } = require("url");

class PermissionManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.permFile = path.join(this.dataDir, 'nora-permissions.json');

        this.allowedPermissions = new Set([
            "fullscreen",
            "media",
            "audioCapture",
            "microphone"
        ]);

        this.blockedPermissions = new Set([
            "openExternal"
        ]);

        this.permissionDecisions = new Map();
        this.originPermissions = {}; // { 'https://example.com': { 'geolocation': 'allow', 'media': 'block' } }

        this.loadPermissions();
    }

    loadPermissions() {
        try {
            if (fs.existsSync(this.permFile)) {
                const data = JSON.parse(fs.readFileSync(this.permFile, 'utf8'));
                if (data.originPermissions) this.originPermissions = data.originPermissions;
            }
        } catch (e) {
            this.originPermissions = {};
        }
    }

    savePermissions() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const payload = JSON.stringify({ originPermissions: this.originPermissions }, null, 2);
            fs.writeFileSync(this.permFile, payload, 'utf8');
        } catch (e) {}
    }

    // Permission को Allow या Block करना
    setPermission(permission, allowed) {
        if (typeof allowed !== "boolean") {
            throw new Error("Permission must be true or false");
        }

        this.permissionDecisions.set(permission, allowed);
        return true;
    }

    // Permission का Status देखना
    getPermission(permission) {
        if (this.permissionDecisions.has(permission)) {
            return this.permissionDecisions.get(permission);
        }

        if (this.blockedPermissions.has(permission)) {
            return false;
        }

        return this.allowedPermissions.has(permission);
    }

    // Per-origin permission handling
    setOriginPermission(urlOrOrigin, permission, state) {
        if (!urlOrOrigin || !permission) return false;
        let origin = urlOrOrigin;
        try {
            origin = new URL(urlOrOrigin).origin;
        } catch (e) {}

        if (!this.originPermissions[origin]) {
            this.originPermissions[origin] = {};
        }

        if (state === 'default') {
            delete this.originPermissions[origin][permission];
            if (Object.keys(this.originPermissions[origin]).length === 0) {
                delete this.originPermissions[origin];
            }
        } else {
            this.originPermissions[origin][permission] = state; // 'allow' or 'block'
        }

        this.savePermissions();
        return true;
    }

    getOriginPermission(urlOrOrigin, permission) {
        if (!urlOrOrigin) return null;
        let origin = urlOrOrigin;
        try {
            origin = new URL(urlOrOrigin).origin;
        } catch (e) {}

        if (this.originPermissions[origin] && this.originPermissions[origin][permission]) {
            return this.originPermissions[origin][permission];
        }
        return null;
    }

    getAllOriginPermissions() {
        return this.originPermissions;
    }

    // सभी Permissions की जानकारी
    getAllPermissions() {
        return {
            camera: this.getPermission("media"),
            microphone: this.getPermission("media"),
            location: this.getPermission("geolocation"),
            notifications: this.getPermission("notifications"),
            fullscreen: this.getPermission("fullscreen"),
            clipboard: this.getPermission("clipboard-read"),
            originPermissions: this.originPermissions
        };
    }

    // Electron Permission System Setup
    setup(targetSession = null) {
        const browserSession = targetSession || session.defaultSession;
        if (!browserSession || !browserSession.setPermissionRequestHandler) return;

        browserSession.setPermissionRequestHandler(
            (webContents, permission, callback) => {
                if (!webContents || webContents.isDestroyed()) {
                    callback(false);
                    return;
                }

                const url = (webContents && !webContents.isDestroyed() && webContents.getURL) ? webContents.getURL() : '';
                if (permission === 'media' || permission === 'audioCapture' || permission === 'microphone') {
                    callback(true);
                    return;
                }
                const originDecision = this.getOriginPermission(url, permission);
                if (originDecision === 'allow') {
                    callback(true);
                    return;
                } else if (originDecision === 'block') {
                    callback(false);
                    return;
                }

                const allowed = this.getPermission(permission);
                callback(allowed);
            }
        );

        browserSession.setPermissionCheckHandler(
            (webContents, permission, requestingOrigin) => {
                if (permission === 'media' || permission === 'audioCapture' || permission === 'microphone') {
                    return true;
                }
                const url = (webContents && !webContents.isDestroyed() && webContents.getURL)
                    ? webContents.getURL()
                    : (requestingOrigin || '');
                const originDecision = this.getOriginPermission(url, permission);
                if (originDecision === 'allow') return true;
                if (originDecision === 'block') return false;
                return this.getPermission(permission);
            }
        );
    }

    // सभी User Decisions Reset करना
    resetPermissions() {
        this.permissionDecisions.clear();
        this.originPermissions = {};
        this.savePermissions();
        return true;
    }
}

module.exports = PermissionManager;
