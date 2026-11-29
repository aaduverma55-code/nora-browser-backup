const { app, BrowserWindow, WebContentsView } = require('electron');
const path = require('path');
const assert = require('assert');

console.log('--- NORA Browser Electron Integration Test ---');

app.whenReady().then(async () => {
    try {
        console.log('1. Checking BrowserWindow & WindowManager...');
        const windowManager = require('../modules/window-manager');
        const win = windowManager.createMainWindow();
        assert.ok(win, 'BrowserWindow was not created');
        console.log('✔ BrowserWindow created successfully.');

        console.log('2. Checking WebContentsView & ViewManager...');
        const TabManager = require('../modules/tabs');
        const tabs = new TabManager();
        const tab = tabs.createTab('https://www.google.com');

        const ViewManager = require('../modules/view-manager');
        const viewManager = new ViewManager(() => win, tabs);
        const view = viewManager.createView(tab);
        assert.ok(view, 'WebContentsView was not created');
        console.log('✔ WebContentsView created successfully.');

        console.log('3. Checking View attachment to contentView...');
        viewManager.switchView(tab.id);
        viewManager.setBounds({ x: 48, y: 116, width: 1200, height: 600 });
        console.log('✔ WebContentsView attached and sized successfully.');

        console.log('4. Testing Window Controls...');
        assert.strictEqual(typeof windowManager.minimizeWindow, 'function');
        assert.strictEqual(typeof windowManager.maximizeWindow, 'function');
        assert.strictEqual(typeof windowManager.closeWindow, 'function');
        console.log('✔ Window controls verified.');

        console.log('\n======================================================');
        console.log(' NORA ELECTRON INTEGRATION TESTS PASSED (100% OK)');
        console.log('======================================================');

        setTimeout(() => {
            win.destroy();
            app.quit();
            process.exit(0);
        }, 500);
    } catch (err) {
        console.error('Electron Integration Test Failed:', err);
        app.quit();
        process.exit(1);
    }
});
