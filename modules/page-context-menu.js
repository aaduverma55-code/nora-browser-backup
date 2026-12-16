const { BrowserWindow, screen, ipcMain, dialog, clipboard } = require('electron');
const path = require('path');

let ipcRegistered = false;
const activeContextPayloads = new Map(); // popupWin.webContents.id -> { wc, viewManager, tabId, params, mainWindow, popupWin }

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function svgIcon(inner) {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

const ICONS = {
    back: svgIcon('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>'),
    forward: svgIcon('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'),
    reload: svgIcon('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'),
    askNora: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3z"/></svg>',
    saveAs: svgIcon('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>'),
    print: svgIcon('<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
    reading: svgIcon('<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>'),
    viewSource: svgIcon('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>'),
    inspect: svgIcon('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9l3 3-3 3"/><line x1="13" y1="15" x2="17" y2="15"/>'),
    newTab: svgIcon('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>'),
    copy: svgIcon('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
    image: svgIcon('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>')
};

function openTabUrl(viewManager, targetUrl) {
    if (!viewManager || !viewManager.tabManager || !targetUrl) return;
    const isPrivate = Boolean(viewManager.isNothingMode);
    const newTab = viewManager.tabManager.createTab(targetUrl, isPrivate ? { isPrivate: true } : {});
    viewManager.createView(newTab);
    viewManager.switchView(newTab.id);
    const mainWindow = viewManager.getMainWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('tab:created', newTab);
    }
}

async function triggerSavePage(wc, mainWindow) {
    if (!wc || wc.isDestroyed()) return;
    const rawTitle = (wc.getTitle && wc.getTitle()) || 'page';
    const safeName = rawTitle.replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 72) || 'page';
    const result = await dialog.showSaveDialog(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
        title: 'Save Webpage As',
        defaultPath: `${safeName}.html`,
        filters: [
            { name: 'Webpage, Complete', extensions: ['html', 'htm'] },
            { name: 'Webpage, HTML Only', extensions: ['html'] }
        ]
    }).catch(() => null);
    if (result && !result.canceled && result.filePath) {
        const saveType = result.filterIndex === 1 ? 'HTMLOnly' : 'HTMLComplete';
        await wc.savePage(result.filePath, saveType).catch(() => {});
    }
}

function registerContextIpc() {
    if (ipcRegistered) return;
    ipcRegistered = true;

    ipcMain.on('nora-ctx:close', (event) => {
        const ctx = activeContextPayloads.get(event.sender.id);
        if (ctx && ctx.popupWin && !ctx.popupWin.isDestroyed()) {
            ctx.popupWin.hide();
        }
    });

    ipcMain.on('nora-ctx:exec', async (event, payload) => {
        const ctx = activeContextPayloads.get(event.sender.id);
        if (!ctx) return;
        const { wc, viewManager, tabId, params, mainWindow, popupWin } = ctx;
        if (popupWin && !popupWin.isDestroyed()) {
            popupWin.hide();
        }
        const action = payload && payload.action;
        if (!action || !wc || wc.isDestroyed()) return;

        const currentUrl = wc.getURL ? wc.getURL() : '';
        const currentTitle = wc.getTitle ? wc.getTitle() : '';

        const execEdit = (fn) => {
            setTimeout(() => {
                if (!wc || wc.isDestroyed()) return;
                try { wc.focus(); } catch (_) {}
                try { fn(); } catch (_) {}
            }, 25);
        };

        switch (action) {
            case 'open-link-new-tab':
                if (params.linkURL) openTabUrl(viewManager, params.linkURL);
                break;
            case 'copy-link':
                if (params.linkURL) clipboard.writeText(params.linkURL);
                break;
            case 'open-image-new-tab':
                if (params.srcURL) openTabUrl(viewManager, params.srcURL);
                break;
            case 'save-image':
                if (params.srcURL) {
                    try { wc.downloadURL(params.srcURL); } catch (_) {}
                }
                break;
            case 'copy-image':
                if (params.srcURL) clipboard.writeText(params.srcURL);
                break;
            case 'cut':
                execEdit(() => wc.cut());
                break;
            case 'copy':
                if (params.selectionText) {
                    clipboard.writeText(String(params.selectionText));
                } else {
                    execEdit(() => wc.copy());
                }
                break;
            case 'paste':
                execEdit(() => wc.paste());
                break;
            case 'select-all':
                execEdit(() => wc.selectAll());
                break;
            case 'back':
                if (viewManager && typeof viewManager.goBackActiveTab === 'function') {
                    viewManager.goBackActiveTab();
                } else if (wc.navigationHistory && wc.navigationHistory.canGoBack()) {
                    wc.navigationHistory.goBack();
                }
                break;
            case 'forward':
                if (viewManager && typeof viewManager.goForwardActiveTab === 'function') {
                    viewManager.goForwardActiveTab();
                } else if (wc.navigationHistory && wc.navigationHistory.canGoForward()) {
                    wc.navigationHistory.goForward();
                }
                break;
            case 'reload':
                try { wc.reload(); } catch (_) {}
                break;
            case 'ask-nora':
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('page-context-menu:action', {
                        action: 'ask-nora',
                        tabId,
                        selectionText: String(params.selectionText || '').trim(),
                        pageUrl: currentUrl,
                        pageTitle: currentTitle
                    });
                }
                break;
            case 'save-as':
                await triggerSavePage(wc, mainWindow);
                break;
            case 'print':
                try { wc.print(); } catch (_) {}
                break;
            case 'reading-mode':
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('page-context-menu:action', {
                        action: 'reading-mode',
                        tabId
                    });
                }
                break;
            case 'view-source':
                if (currentUrl && !/^view-source:/i.test(currentUrl)) {
                    openTabUrl(viewManager, `view-source:${currentUrl}`);
                }
                break;
            case 'inspect':
                try {
                    wc.inspectElement(Number(params.x) || 0, Number(params.y) || 0);
                    wc.openDevTools({ mode: 'detach' });
                } catch (_) {
                    if (viewManager && typeof viewManager.openDevTools === 'function') {
                        viewManager.openDevTools(tabId);
                    }
                }
                break;
            default:
                break;
        }
    });
}

function buildMenuItems(params, navFlags, currentUrl) {
    const items = [];
    const hasSelection = Boolean(params.selectionText && params.selectionText.trim());
    const editFlags = params.editFlags || {};
    const hasClip = Boolean(clipboard.readText && clipboard.readText());

    if (params.linkURL) {
        items.push({ action: 'open-link-new-tab', label: 'Open link in new tab', icon: ICONS.newTab });
        items.push({ action: 'copy-link', label: 'Copy link address', icon: ICONS.copy });
    }
    if (params.mediaType === 'image' && params.srcURL) {
        items.push({ action: 'open-image-new-tab', label: 'Open image in new tab', icon: ICONS.newTab });
        items.push({ action: 'save-image', label: 'Save image as...', icon: ICONS.image });
        items.push({ action: 'copy-image', label: 'Copy image address', icon: ICONS.copy });
    }
    if (items.length > 0) items.push({ type: 'separator' });

    const canCut = Boolean(params.isEditable && (hasSelection || editFlags.canCut));
    const canCopy = Boolean(hasSelection || editFlags.canCopy);
    const canPaste = Boolean(params.isEditable && (editFlags.canPaste || hasClip));
    const canSelectAll = editFlags.canSelectAll !== false;

    items.push(
        { action: 'cut', label: 'Cut', shortcut: 'Ctrl+X', icon: ICONS.copy, disabled: !canCut },
        { action: 'copy', label: 'Copy', shortcut: 'Ctrl+C', icon: ICONS.copy, disabled: !canCopy },
        { action: 'paste', label: 'Paste', shortcut: 'Ctrl+V', icon: ICONS.copy, disabled: !canPaste },
        { action: 'select-all', label: 'Select all', shortcut: 'Ctrl+A', icon: ICONS.copy, disabled: !canSelectAll },
        { type: 'separator' }
    );

    const canViewSource = Boolean(currentUrl && !/^view-source:/i.test(currentUrl));
    const canReader = Boolean(currentUrl && /^https?:\/\//i.test(currentUrl));

    items.push(
        { action: 'back', label: 'Back', shortcut: 'Alt+Left arrow', icon: ICONS.back, disabled: !navFlags.canGoBack },
        { action: 'forward', label: 'Forward', shortcut: 'Alt+Right Arrow', icon: ICONS.forward, disabled: !navFlags.canGoForward },
        { action: 'reload', label: 'Reload', shortcut: 'Ctrl+R', icon: ICONS.reload },
        { type: 'separator' },
        { action: 'ask-nora', label: 'Ask NORA', icon: ICONS.askNora, accent: true },
        { type: 'separator' },
        { action: 'save-as', label: 'Save as...', shortcut: 'Ctrl+S', icon: ICONS.saveAs },
        { action: 'print', label: 'Print...', shortcut: 'Ctrl+P', icon: ICONS.print },
        { action: 'reading-mode', label: 'Open in reading mode', shortcut: 'Alt+Shift+R', icon: ICONS.reading, disabled: !canReader },
        { type: 'separator' },
        { action: 'view-source', label: 'View page source', shortcut: 'Ctrl+U', icon: ICONS.viewSource, disabled: !canViewSource },
        { action: 'inspect', label: 'Inspect', icon: ICONS.inspect }
    );

    return items;
}

function buildPopupHtml(items) {
    const rowsHtml = items.map((item) => {
        if (item.type === 'separator') {
            return '<div class="ctx-sep"></div>';
        }
        const cls = ['ctx-item', item.disabled ? 'is-disabled' : '', item.accent ? 'is-accent' : ''].filter(Boolean).join(' ');
        return `<button type="button" class="${cls}" data-action="${escapeHtml(item.action)}" ${item.disabled ? 'disabled' : ''}>
            <span class="ctx-left">
                <span class="ctx-ico">${item.icon || ''}</span>
                <span class="ctx-label">${escapeHtml(item.label)}</span>
            </span>
            ${item.shortcut ? `<span class="ctx-kbd">${escapeHtml(item.shortcut)}</span>` : ''}
        </button>`;
    }).join('');

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
    * { box-sizing: border-box; user-select: none; margin: 0; padding: 0; }
    html, body {
        width: 100%;
        height: 100%;
        background: transparent;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .ctx-menu {
        width: calc(100% - 12px);
        margin: 4px 6px;
        padding: 6px;
        border-radius: 10px;
        background: #1f242d;
        border: 1px solid rgba(148, 163, 184, 0.24);
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.58);
        color: #e2e8f0;
        display: flex;
        flex-direction: column;
        gap: 1px;
        max-height: calc(100vh - 8px);
        overflow-y: auto;
    }
    .ctx-item {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 6px 10px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: #e2e8f0;
        font-size: 12.5px;
        line-height: 1.3;
        cursor: pointer;
        text-align: left;
    }
    .ctx-item:hover:not(:disabled) {
        background: rgba(56, 189, 248, 0.16);
        color: #ffffff;
    }
    .ctx-item.is-accent .ctx-label {
        color: #e0f2fe;
        font-weight: 500;
    }
    .ctx-item:disabled, .ctx-item.is-disabled {
        color: #64748b;
        cursor: default;
        opacity: 0.6;
    }
    .ctx-left {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
    }
    .ctx-ico {
        width: 15px;
        height: 15px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        flex-shrink: 0;
    }
    .ctx-item:hover:not(:disabled) .ctx-ico {
        color: #38bdf8;
    }
    .ctx-label {
        white-space: nowrap;
    }
    .ctx-kbd {
        font-size: 11px;
        color: #94a3b8;
        white-space: nowrap;
        flex-shrink: 0;
    }
    .ctx-sep {
        height: 1px;
        margin: 4px 8px;
        background: rgba(148, 163, 184, 0.18);
    }
</style>
</head>
<body>
    <div class="ctx-menu" id="ctx-menu">${rowsHtml}</div>
    <script>
        document.querySelectorAll('.ctx-item[data-action]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                if (btn.disabled) return;
                if (window.noraContextMenuBridge) {
                    window.noraContextMenuBridge.exec({ action: btn.dataset.action });
                }
            });
        });
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && window.noraContextMenuBridge) {
                window.noraContextMenuBridge.close();
            }
        });
        window.addEventListener('contextmenu', (e) => e.preventDefault());
    </script>
</body>
</html>`;
}

function getOrCreatePopupWindow(viewManager, mainWindow) {
    if (viewManager._ctxPopupWin && !viewManager._ctxPopupWin.isDestroyed()) {
        return viewManager._ctxPopupWin;
    }
    const popupWin = new BrowserWindow({
        parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
        frame: false,
        transparent: true,
        show: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        skipTaskbar: true,
        hasShadow: false,
        alwaysOnTop: true,
        webPreferences: {
            preload: path.join(__dirname, 'context-menu-preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });
    popupWin.on('blur', () => {
        if (!popupWin.isDestroyed() && popupWin.isVisible()) {
            popupWin.hide();
        }
    });
    popupWin.on('closed', () => {
        try {
            if (popupWin.webContents && !popupWin.webContents.isDestroyed()) {
                activeContextPayloads.delete(popupWin.webContents.id);
            }
        } catch (_) {}
        if (viewManager._ctxPopupWin === popupWin) {
            viewManager._ctxPopupWin = null;
        }
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.once('closed', () => {
            if (!popupWin.isDestroyed()) {
                try { popupWin.destroy(); } catch (_) {}
            }
        });
    }
    viewManager._ctxPopupWin = popupWin;
    return popupWin;
}

async function showPageContextMenu(wc, viewManager, tabId, params) {
    registerContextIpc();
    if (!wc || wc.isDestroyed() || !viewManager) return;
    const mainWindow = viewManager.getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) return;

    const currentUrl = wc.getURL ? wc.getURL() : '';
    const navFlags = typeof viewManager.getTabNavFlags === 'function'
        ? viewManager.getTabNavFlags(tabId, wc)
        : {
            canGoBack: Boolean(wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack()),
            canGoForward: Boolean(wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward())
        };

    const items = buildMenuItems(params || {}, navFlags, currentUrl);
    const sepCount = items.filter(i => i.type === 'separator').length;
    const rowCount = items.length - sepCount;
    const menuWidth = 336;
    const menuHeight = Math.min(580, rowCount * 32 + sepCount * 10 + 24);

    const view = viewManager.views ? viewManager.views.get(tabId) : null;
    const contentBounds = mainWindow.getContentBounds();
    const viewBounds = (view && typeof view.getBounds === 'function') ? view.getBounds() : { x: 0, y: 0 };

    const rawX = Math.round(contentBounds.x + (viewBounds.x || 0) + (Number(params.x) || 0));
    const rawY = Math.round(contentBounds.y + (viewBounds.y || 0) + (Number(params.y) || 0));

    const disp = screen.getDisplayNearestPoint({ x: rawX, y: rawY });
    const work = disp ? disp.workArea : { x: 0, y: 0, width: 1920, height: 1080 };
    const finalX = Math.max(work.x + 4, Math.min(rawX, work.x + work.width - menuWidth - 4));
    const finalY = Math.max(work.y + 4, Math.min(rawY, work.y + work.height - menuHeight - 4));

    const popupWin = getOrCreatePopupWindow(viewManager, mainWindow);
    activeContextPayloads.set(popupWin.webContents.id, {
        wc,
        viewManager,
        tabId,
        params: params || {},
        mainWindow,
        popupWin
    });

    popupWin.setBounds({ x: finalX, y: finalY, width: menuWidth, height: menuHeight });
    const html = buildPopupHtml(items);
    await popupWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(() => {});
    if (!popupWin.isDestroyed()) {
        popupWin.show();
        popupWin.focus();
    }
}

function attachPageContextMenu(wc, viewManager, tabId) {
    registerContextIpc();
    if (!wc || wc.isDestroyed()) return;
    wc.on('context-menu', (event, params) => {
        event.preventDefault();
        showPageContextMenu(wc, viewManager, tabId, params);
    });
}

function attachUiInputContextMenu(win) {
    if (!win || win.isDestroyed() || !win.webContents) return;
    const wc = win.webContents;
    wc.on('context-menu', (_, params) => {
        const hasSelection = Boolean(params && params.selectionText && params.selectionText.trim());
        if (!params || (!params.isEditable && !hasSelection)) return;
        const { Menu } = require('electron');
        const editFlags = params.editFlags || {};
        const hasClip = Boolean(clipboard.readText && clipboard.readText());
        const template = [
            { role: 'cut', enabled: Boolean(params.isEditable && (hasSelection || editFlags.canCut)) },
            { role: 'copy', enabled: Boolean(hasSelection || editFlags.canCopy) },
            { role: 'paste', enabled: Boolean(params.isEditable && (editFlags.canPaste || hasClip)) },
            { type: 'separator' },
            { role: 'selectAll', enabled: editFlags.canSelectAll !== false }
        ];
        const menu = Menu.buildFromTemplate(template);
        menu.popup({ window: win });
    });
}

module.exports = {
    attachPageContextMenu,
    attachUiInputContextMenu,
    showPageContextMenu,
    triggerSavePage
};
