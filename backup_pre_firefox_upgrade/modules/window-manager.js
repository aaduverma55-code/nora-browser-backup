
const { BrowserWindow } = require('electron');
const path = require('path');

// ==========================================
// NORA BROWSER - WINDOW MANAGER
// ==========================================

let mainWindow = null;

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

function createMainWindow() {
    mainWindow = new BrowserWindow(WINDOW_CONFIG);

    mainWindow.loadFile(path.join(__dirname, '../index.html'));

    mainWindow.once('ready-to-show', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show();
            mainWindow.focus();
        }
    });

    // Fallback: Ensure window shows even if ready-to-show is delayed
    setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
            mainWindow.show();
            mainWindow.focus();
        }
    }, 400);

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    return mainWindow;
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
    return mainWindow;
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
