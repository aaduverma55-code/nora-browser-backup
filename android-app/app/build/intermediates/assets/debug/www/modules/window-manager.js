
const { BrowserWindow } = require('electron');
const path = require('path');

// ==========================================
// NORA BROWSER - WINDOW MANAGER
// ==========================================

let mainWindow = null;
const windows = new Set();

const iconPath = process.platform === 'win32'
    ? path.join(__dirname, '../assets/nora-icon.ico')
    : path.join(__dirname, '../assets/nora-icon.png');

const WINDOW_CONFIG = {
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    center: true,
    backgroundColor: '#0a0f1d',
    show: false,
    frame: false,
    autoHideMenuBar: true,
    title: 'NORA Browser',
    icon: iconPath,
    webPreferences: {
        preload: path.join(__dirname, '../preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
    }
};

// ==========================================
// CREATE MAIN WINDOW
// ==========================================

function createMainWindow(options = {}) {
    const win = new BrowserWindow(WINDOW_CONFIG);
    windows.add(win);
    mainWindow = win;
    win._isNothingMode = Boolean(options.isNothingMode);

    if (options.isNothingMode) {
        win.loadFile(path.join(__dirname, '../index.html'), { query: { nothing: '1' } });
    } else {
        win.loadFile(path.join(__dirname, '../index.html'));
    }

    win.once('ready-to-show', () => {
        if (!win.isDestroyed()) {
            win.show();
            win.focus();
        }
    });

    // Fallback: Ensure window shows even if ready-to-show is delayed
    setTimeout(() => {
        if (!win.isDestroyed() && !win.isVisible()) {
            win.show();
            win.focus();
        }
    }, 400);

    win.on('focus', () => {
        mainWindow = win;
    });

    win.on('closed', () => {
        windows.delete(win);
        if (mainWindow === win) {
            mainWindow = windows.size > 0 ? Array.from(windows)[windows.size - 1] : null;
        }
    });

    const emitWindowState = () => {
        if (!win.isDestroyed()) {
            win.webContents.send('window:state-changed', {
                isMaximized: win.isMaximized(),
                isFullScreen: win.isFullScreen()
            });
        }
    };

    win.on('maximize', emitWindowState);
    win.on('unmaximize', emitWindowState);
    win.on('enter-full-screen', emitWindowState);
    win.on('leave-full-screen', emitWindowState);
    win.on('resize', emitWindowState);

    return win;
}

// ==========================================
// WINDOW CONTROLS
// ==========================================

function minimizeWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.minimize();
    }
}

function maximizeWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMaximized()) {
            mainWindow.unmaximize();
            return false;
        } else {
            mainWindow.maximize();
            return true;
        }
    }
    return false;
}

function isMaximized() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        return mainWindow.isMaximized();
    }
    return false;
}

function toggleFullscreen() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
}

function closeWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.close();
    }
}

function getMainWindow() {
    const focused = BrowserWindow.getFocusedWindow();
    if (focused && windows.has(focused) && !focused.isDestroyed()) {
        return focused;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
        return mainWindow;
    }
    for (const w of windows) {
        if (!w.isDestroyed()) return w;
    }
    return null;
}

// ==========================================
// EXPORT MODULES
// ==========================================

module.exports = {
    createMainWindow,
    minimizeWindow,
    maximizeWindow,
    isMaximized,
    toggleFullscreen,
    closeWindow,
    getMainWindow
};
