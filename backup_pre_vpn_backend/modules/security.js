
const { session } = require("electron");

class SecurityManager {
    constructor() {
        this.blockedProtocols = [
            "javascript:",
            "file:",
            "data:",
            "vbscript:"
        ];

        this.allowedPermissions = [
            "fullscreen",
            "clipboard-read"
        ];
    }

    // URL Security Check
    isSafeURL(url) {
        try {
            const parsedURL = new URL(url);

            const allowedProtocols = [
                "https:",
                "http:",
                "nora:"
            ];

            if (!allowedProtocols.includes(parsedURL.protocol)) {
                return false;
            }

            if (this.blockedProtocols.includes(parsedURL.protocol)) {
                return false;
            }

            return true;

        } catch {
            return false;
        }
    }

    // Permission Control
    setupPermissions() {
        const browserSession = session.defaultSession;

        browserSession.setPermissionRequestHandler(
            (webContents, permission, callback) => {

                if (!webContents || webContents.isDestroyed()) {
                    callback(false);
                    return;
                }

                const allowed = this.allowedPermissions.includes(
                    permission
                );

                callback(allowed);
            }
        );

        browserSession.setPermissionCheckHandler(
            (webContents, permission) => {
                return this.allowedPermissions.includes(permission);
            }
        );
    }

    // Unwanted Popups को रोकना
    setupPopupProtection(webContents) {
        webContents.setWindowOpenHandler(({ url }) => {
            if (!this.isSafeURL(url)) {
                return { action: "deny" };
            }

            return { action: "deny" };
        });
    }

    // Navigation Security
    setupNavigationProtection(webContents) {
        webContents.on("will-navigate", (event, url) => {
            if (!this.isSafeURL(url)) {
                event.preventDefault();
            }
        });
    }

    // External URL Validation
    validateExternalURL(url) {
        try {
            const parsedURL = new URL(url);

            return [
                "https:",
                "http:"
            ].includes(parsedURL.protocol);

        } catch {
            return false;
        }
    }
}

module.exports = SecurityManager;
