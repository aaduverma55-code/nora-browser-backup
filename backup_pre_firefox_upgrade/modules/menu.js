
const { Menu, BrowserWindow, app } = require("electron");

class MenuManager {
    constructor(actions = {}) {
        this.actions = actions;
        this.menu = null;
    }

    // Browser Menu बनाना
    createMenu() {
        const template = [
            {
                label: "File",
                submenu: [
                    {
                        label: "New Tab",
                        accelerator: "Ctrl+T",
                        click: () => this.actions.newTab?.()
                    },
                    {
                        label: "New Window",
                        accelerator: "Ctrl+N",
                        click: () => this.actions.newWindow?.()
                    },
                    { type: "separator" },
                    {
                        label: "Close Tab",
                        accelerator: "Ctrl+W",
                        click: () => this.actions.closeTab?.()
                    },
                    {
                        label: "Exit",
                        click: () => app.quit()
                    }
                ]
            },
            {
                label: "Edit",
                submenu: [
                    { role: "undo" },
                    { role: "redo" },
                    { type: "separator" },
                    { role: "cut" },
                    { role: "copy" },
                    { role: "paste" },
                    { role: "selectAll" }
                ]
            },
            {
                label: "View",
                submenu: [
                    {
                        label: "Reload",
                        accelerator: "Ctrl+R",
                        click: () => this.actions.reload?.()
                    },
                    {
                        label: "Zoom In",
                        accelerator: "Ctrl++",
                        click: () => this.actions.zoomIn?.()
                    },
                    {
                        label: "Zoom Out",
                        accelerator: "Ctrl+-",
                        click: () => this.actions.zoomOut?.()
                    },
                    {
                        label: "Reset Zoom",
                        accelerator: "Ctrl+0",
                        click: () => this.actions.resetZoom?.()
                    },
                    { type: "separator" },
                    { role: "togglefullscreen" },
                    { role: "toggleDevTools" }
                ]
            },
            {
                label: "History",
                submenu: [
                    {
                        label: "View History",
                        click: () => this.actions.history?.()
                    },
                    {
                        label: "Back",
                        accelerator: "Alt+Left",
                        click: () => this.actions.goBack?.()
                    },
                    {
                        label: "Forward",
                        accelerator: "Alt+Right",
                        click: () => this.actions.goForward?.()
                    }
                ]
            },
            {
                label: "Bookmarks",
                submenu: [
                    {
                        label: "View Bookmarks",
                        click: () => this.actions.bookmarks?.()
                    },
                    {
                        label: "Add Bookmark",
                        accelerator: "Ctrl+D",
                        click: () => this.actions.addBookmark?.()
                    }
                ]
            },
            {
                label: "Tools",
                submenu: [
                    {
                        label: "Downloads",
                        accelerator: "Ctrl+J",
                        click: () => this.actions.downloads?.()
                    },
                    {
                        label: "Settings",
                        click: () => this.actions.settings?.()
                    }
                ]
            },
            {
                label: "Help",
                submenu: [
                    {
                        label: "About NORA Browser",
                        click: () => this.actions.about?.()
                    }
                ]
            }
        ];

        this.menu = Menu.buildFromTemplate(template);
        Menu.setApplicationMenu(this.menu);

        return this.menu;
    }

    // Custom Context Menu
    createContextMenu() {
        const contextMenu = Menu.buildFromTemplate([
            { role: "cut" },
            { role: "copy" },
            { role: "paste" },
            { type: "separator" },
            { role: "selectAll" },
            { type: "separator" },
            {
                label: "Inspect Element",
                click: () => this.actions.inspect?.()
            }
        ]);

        return contextMenu;
    }

    // Context Menu दिखाना
    showContextMenu() {
        this.createContextMenu().popup({
            window: BrowserWindow.getFocusedWindow()
        });
    }
}

module.exports = MenuManager;
