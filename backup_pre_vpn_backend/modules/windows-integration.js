/**
 * NORA Browser - Windows Desktop Integration (Plan E)
 * Dedicated Windows 10/11 Shell Integration:
 * - Taskbar Jump Lists (New Tab, New Window, Private Window, Settings)
 * - Native Windows Desktop Notifications
 * - Default Browser Registration (`http`, `https`, `nora`) & deep link to Windows Default Apps
 * - Single Instance lock and Command-line URL launching (`process.argv`)
 * - Launch on Windows Startup management (`app.setLoginItemSettings`)
 * - Application metadata and version diagnostics
 */

const { app, shell, Notification } = require('electron');
const path = require('path');

class WindowsIntegration {
    constructor(options = {}) {
        this.appIconPath = path.join(__dirname, '../assets/nora-icon.ico');
        this.isWindows = process.platform === 'win32';
    }

    /**
     * Configure Taskbar Jump List categories
     */
    setupJumpList() {
        if (!this.isWindows || !app || typeof app.setUserTasks !== 'function') return false;

        try {
            app.setUserTasks([
                {
                    program: process.execPath,
                    arguments: '--new-tab',
                    title: 'New Tab',
                    description: 'Open a new browsing tab in NORA',
                    iconPath: this.appIconPath,
                    iconIndex: 0
                },
                {
                    program: process.execPath,
                    arguments: '--new-window',
                    title: 'New Window',
                    description: 'Open a new NORA Browser window',
                    iconPath: this.appIconPath,
                    iconIndex: 0
                },
                {
                    program: process.execPath,
                    arguments: '--private-window',
                    title: 'New Private Window',
                    description: 'Open a private browsing window with zero history tracking',
                    iconPath: this.appIconPath,
                    iconIndex: 0
                },
                {
                    program: process.execPath,
                    arguments: '--settings',
                    title: 'Settings',
                    description: 'Open NORA Browser Settings',
                    iconPath: this.appIconPath,
                    iconIndex: 0
                }
            ]);
            return true;
        } catch (err) {
            console.warn('[WindowsIntegration] Set user tasks warning:', err.message);
            return false;
        }
    }

    /**
     * Show native Windows notification
     */
    showNotification({ title = 'NORA Browser', body = '', icon = null, onClick = null }) {
        if (!Notification || !Notification.isSupported()) return false;

        try {
            const notif = new Notification({
                title,
                body,
                icon: icon || this.appIconPath,
                silent: false
            });

            if (typeof onClick === 'function') {
                notif.on('click', onClick);
            }

            notif.show();
            return true;
        } catch (err) {
            console.warn('[WindowsIntegration] Notification error:', err.message);
            return false;
        }
    }

    /**
     * Check if NORA is default browser
     */
    isDefaultBrowser() {
        if (!app || typeof app.isDefaultProtocolClient !== 'function') return false;
        try {
            return app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https');
        } catch (e) {
            return false;
        }
    }

    /**
     * Register NORA as default browser
     */
    setAsDefaultBrowser() {
        if (!app || typeof app.setAsDefaultProtocolClient !== 'function') return false;
        try {
            const httpOk = app.setAsDefaultProtocolClient('http');
            const httpsOk = app.setAsDefaultProtocolClient('https');
            const noraOk = app.setAsDefaultProtocolClient('nora');

            // On modern Windows 10/11, system settings dialog must be opened for final user association
            if (this.isWindows && shell && typeof shell.openExternal === 'function') {
                shell.openExternal('ms-settings:defaultapps');
            }

            return httpOk && httpsOk;
        } catch (err) {
            console.error('[WindowsIntegration] Default browser registration error:', err.message);
            return false;
        }
    }

    /**
     * Windows Startup (Login item) status
     */
    getStartupStatus() {
        if (!app || typeof app.getLoginItemSettings !== 'function') {
            return { openAtLogin: false };
        }
        try {
            const settings = app.getLoginItemSettings();
            return {
                openAtLogin: settings.openAtLogin,
                openAsHidden: settings.openAsHidden
            };
        } catch (e) {
            return { openAtLogin: false };
        }
    }

    setStartupStatus(openAtLogin = false) {
        if (!app || typeof app.setLoginItemSettings !== 'function') return false;
        try {
            app.setLoginItemSettings({
                openAtLogin: Boolean(openAtLogin),
                openAsHidden: false,
                path: process.execPath,
                args: ['--startup']
            });
            return true;
        } catch (err) {
            console.error('[WindowsIntegration] Set startup error:', err.message);
            return false;
        }
    }

    /**
     * Parse Command-line arguments for URL launch
     */
    parseCommandLineUrls(argv = []) {
        const urls = [];
        for (const arg of argv) {
            if (arg.startsWith('--') || arg.startsWith('-')) continue;
            if (arg.includes('electron.exe') || arg.endsWith('.js')) continue;

            if (arg.startsWith('http://') || arg.startsWith('https://') || arg.startsWith('nora://')) {
                urls.push(arg);
            }
        }
        return urls;
    }

    /**
     * Get Windows System Diagnostics
     */
    getSystemInfo() {
        return {
            platform: process.platform,
            arch: process.arch,
            osRelease: process.getSystemVersion ? process.getSystemVersion() : 'Windows 10/11',
            electronVersion: process.versions.electron || '33.2.1',
            chromeVersion: process.versions.chrome || '130.0.6723.137',
            nodeVersion: process.versions.node,
            isDefaultBrowser: this.isDefaultBrowser(),
            startupAtLogin: this.getStartupStatus().openAtLogin
        };
    }
}

module.exports = WindowsIntegration;
