// =============================================================================
// NORA BROWSER — PLAN B PERSONALIZATION & CUSTOMIZATION STUDIO TEST SUITE
// test/test-plan-b-personalization.js
// =============================================================================

const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

// Managers
const SettingsManager = require('../modules/settings');
const ThemeManager = require('../modules/theme-manager');
const ProfileManager = require('../modules/profile-manager');
const BackupManager = require('../modules/backup-manager');
const ShortcutManager = require('../modules/shortcuts');

async function runPlanBTestSuite() {
    console.log('\n======================================================');
    console.log('   NORA BROWSER — PLAN B PERSONALIZATION TEST SUITE');
    console.log('======================================================\n');

    const testDir = path.join(__dirname, 'temp_personalization_test');
    if (fs.existsSync(testDir)) {
        fs.rmSync(testDir, { recursive: true, force: true });
    }
    fs.mkdirSync(testDir, { recursive: true });

    const testSettingsPath = path.join(testDir, 'nora-settings.json');
    const settings = new SettingsManager(testSettingsPath);

    // -------------------------------------------------------------
    // MODULE 1: APPEARANCE STUDIO & THEME MANAGER
    // -------------------------------------------------------------
    console.log('1. Testing Appearance Studio & ThemeManager...');
    const themeManager = new ThemeManager(settings);

    const presets = themeManager.getAllPresets();
    assert.strictEqual(presets.length, 6, 'Must include 6 curated presets');
    assert.ok(presets.find(p => p.id === 'obsidian-ice'), 'Obsidian Ice preset must exist');
    assert.ok(presets.find(p => p.id === 'solar-light'), 'Solar Light preset must exist');

    // Save custom theme
    const customTheme = themeManager.saveCustomTheme({
        name: 'Cyber Gold',
        description: 'Test custom theme',
        accentColor: '#eab308',
        backgroundColor: '#0a0a05',
        surfaceColor: '#18180e',
        textColor: '#fef08a'
    });
    assert.ok(customTheme.id, 'Custom theme must have an ID');
    assert.strictEqual(customTheme.isCustom, true, 'Theme must be marked custom');

    // Apply custom theme
    const applied = themeManager.applyTheme(customTheme.id);
    assert.strictEqual(applied.id, customTheme.id, 'Applied theme ID must match');
    assert.strictEqual(settings.get('appearance.activeThemeId'), customTheme.id);
    assert.strictEqual(settings.get('appearance.accentColor'), '#eab308');

    // Delete custom theme
    const deleted = themeManager.deleteCustomTheme(customTheme.id);
    assert.strictEqual(deleted, true, 'Custom theme must be deleted successfully');

    // Restore default theme
    const restored = themeManager.restoreDefaultTheme();
    assert.strictEqual(restored.id, 'obsidian-ice', 'Default theme must be obsidian-ice');
    console.log('   ✔ Appearance Studio & ThemeManager: 100% OK');

    // -------------------------------------------------------------
    // MODULE 2: CUSTOM TOOLBAR DESIGNER
    // -------------------------------------------------------------
    console.log('2. Testing Custom Toolbar Designer...');
    const defaultToolbar = settings.get('toolbar');
    assert.ok(Array.isArray(defaultToolbar.items), 'Toolbar items must be an array');
    assert.strictEqual(defaultToolbar.items.length, 9, 'Must have 9 default toolbar items');

    // Reorder items
    const reorderedItems = [...defaultToolbar.items];
    const first = reorderedItems.shift();
    reorderedItems.push(first);
    settings.set('toolbar.items', reorderedItems);
    assert.strictEqual(settings.get('toolbar.items')[8], first, 'Item must be reordered');

    // Toggle Bookmarks bar
    settings.set('toolbar.showBookmarksBar', false);
    assert.strictEqual(settings.get('toolbar.showBookmarksBar'), false);
    settings.set('toolbar.showBookmarksBar', true);

    // Toolbar height
    settings.set('toolbar.size', 'large');
    assert.strictEqual(settings.get('toolbar.size'), 'large');
    console.log('   ✔ Custom Toolbar Designer: 100% OK');

    // -------------------------------------------------------------
    // MODULE 3: SIDEBAR DESIGNER
    // -------------------------------------------------------------
    console.log('3. Testing Sidebar Designer...');
    assert.strictEqual(settings.get('sidebar.position'), 'left', 'Default position is left');

    // Change position
    settings.set('sidebar.position', 'right');
    assert.strictEqual(settings.get('sidebar.position'), 'right');
    settings.set('sidebar.position', 'hidden');
    assert.strictEqual(settings.get('sidebar.position'), 'hidden');

    // Collapsed width & pin
    settings.set('sidebar.width', 56);
    assert.strictEqual(settings.get('sidebar.width'), 56);
    settings.set('sidebar.pinned', true);
    assert.strictEqual(settings.get('sidebar.pinned'), true);
    console.log('   ✔ Sidebar Designer: 100% OK');

    // -------------------------------------------------------------
    // MODULE 4: TAB CUSTOMIZER
    // -------------------------------------------------------------
    console.log('4. Testing Tab Customizer...');
    assert.strictEqual(settings.get('tabs.layout'), 'horizontal', 'Default layout is horizontal');

    // Switch to vertical
    settings.set('tabs.layout', 'vertical');
    assert.strictEqual(settings.get('tabs.layout'), 'vertical');

    // Shapes, indicators, close button
    settings.set('tabs.shape', 'modern');
    assert.strictEqual(settings.get('tabs.shape'), 'modern');
    settings.set('tabs.activeIndicator', 'glow');
    assert.strictEqual(settings.get('tabs.activeIndicator'), 'glow');
    settings.set('tabs.showCloseButton', 'hover');
    assert.strictEqual(settings.get('tabs.showCloseButton'), 'hover');
    console.log('   ✔ Tab Customizer: 100% OK');

    // -------------------------------------------------------------
    // MODULE 5: NEW TAB STUDIO
    // -------------------------------------------------------------
    console.log('5. Testing New Tab Customizer...');
    assert.strictEqual(settings.get('newtab.backgroundType'), 'navy');
    assert.strictEqual(settings.get('newtab.widgets.clock'), true);

    settings.set('newtab.backgroundType', 'obsidian');
    assert.strictEqual(settings.get('newtab.backgroundType'), 'obsidian');

    settings.set('newtab.widgets.weather', true);
    assert.strictEqual(settings.get('newtab.widgets.weather'), true);
    console.log('   ✔ New Tab Customizer: 100% OK');

    // -------------------------------------------------------------
    // MODULE 6: KEYBOARD SHORTCUT MANAGER
    // -------------------------------------------------------------
    console.log('6. Testing Keyboard Shortcut Manager...');
    const shortcutManager = new ShortcutManager({}, settings);

    const allShortcuts = shortcutManager.getAllShortcutsInfo();
    assert.ok(allShortcuts.length >= 10, 'Must have at least 10 default shortcuts');

    // Validation
    const valGood = shortcutManager.validateShortcut('Ctrl+Shift+N');
    assert.strictEqual(valGood.valid, true, 'Ctrl+Shift+N must be valid');
    const valBad = shortcutManager.validateShortcut('Ctrl+');
    assert.strictEqual(valBad.valid, false, 'Incomplete combo must be invalid');

    // Conflict detection
    const conflict = shortcutManager.detectConflict('close-tab', 'Ctrl+T');
    assert.strictEqual(conflict.hasConflict, true, 'Ctrl+T must conflict with new-tab');
    assert.strictEqual(conflict.conflictingAction, 'new-tab');

    // Update shortcut
    const updated = shortcutManager.updateBinding('new-tab', 'Ctrl+Alt+T');
    assert.ok(updated, 'Update binding must return bindings');
    assert.strictEqual(shortcutManager.getBindings()['new-tab'], 'Ctrl+Alt+T');

    // Reset defaults
    shortcutManager.resetDefaults();
    assert.strictEqual(shortcutManager.getBindings()['new-tab'], 'Ctrl+T');
    console.log('   ✔ Keyboard Shortcut Manager: 100% OK');

    // -------------------------------------------------------------
    // MODULE 7: PERSONAL PROFILES & DATA ISOLATION
    // -------------------------------------------------------------
    console.log('7. Testing Personal Profiles & Partition Isolation...');
    const profileManager = new ProfileManager(settings, null, null, testDir);

    const initialProfiles = profileManager.getAllProfiles();
    assert.strictEqual(initialProfiles.length, 1, 'Initial profile count must be 1 (Default)');
    assert.strictEqual(initialProfiles[0].id, 'default');
    assert.strictEqual(initialProfiles[0].isDefault, true);

    // Protection of default profile
    let defaultDeletionThrew = false;
    try {
        profileManager.deleteProfile('default');
    } catch (err) {
        defaultDeletionThrew = true;
    }
    assert.strictEqual(defaultDeletionThrew, true, 'Default profile must throw when deletion attempted');

    // Create new isolated profile
    const workProfile = profileManager.createProfile('Work Studio', 'lion');
    assert.ok(workProfile.id, 'Work profile must have an ID');
    assert.strictEqual(workProfile.name, 'Work Studio');
    assert.strictEqual(workProfile.avatar, 'lion');

    // Verify Partition String & Isolated Data Paths
    const workPartition = profileManager.getPartition(workProfile.id);
    assert.strictEqual(workPartition, `persist:profile_${workProfile.id}`, 'Must use Chromium persist session partition');

    const workBookmarksPath = profileManager.getProfileBookmarkPath(workProfile.id);
    assert.ok(workBookmarksPath.includes(`nora-bookmarks-${workProfile.id}.json`), 'Must use dedicated bookmarks file');

    // Switch active profile
    const switched = profileManager.switchProfile(workProfile.id);
    assert.strictEqual(switched.id, workProfile.id);
    assert.strictEqual(profileManager.getActiveProfile().id, workProfile.id);

    // Switch back and delete work profile
    profileManager.switchProfile('default');
    const delWorkRes = profileManager.deleteProfile(workProfile.id);
    assert.strictEqual(delWorkRes, true, 'Non-default profile must be deletable');
    console.log('   ✔ Personal Profiles & Partition Isolation: 100% OK');

    // -------------------------------------------------------------
    // MODULE 8: BACKUP & RESTORE WITH SAFETY SNAPSHOT
    // -------------------------------------------------------------
    console.log('8. Testing Backup & Restore Manager...');
    const backupManager = new BackupManager(settings, profileManager, themeManager, null, path.join(testDir, 'backups'));

    // Create Snapshot
    const backup1 = backupManager.createBackup('Test Baseline Backup');
    assert.ok(backup1.filename.endsWith('.json'), 'Backup filename must end with .json');
    assert.strictEqual(backup1.label, 'Test Baseline Backup');
    assert.ok(backup1.checksum && backup1.checksum.length === 64, 'SHA-256 checksum must be 64 hex characters');

    // Verify Backup in List
    const backupList = backupManager.listBackups();
    assert.ok(backupList.length >= 1);
    assert.strictEqual(backupList[0].filename, backup1.filename);

    // Modify a setting, then restore
    settings.set('appearance.accentColor', '#ff0077');
    assert.strictEqual(settings.get('appearance.accentColor'), '#ff0077');

    const restoreRes = backupManager.restoreBackup(backup1.filename);
    assert.strictEqual(restoreRes.success, true, 'Restore must succeed');

    // Verify safety pre-restore snapshot was generated
    const safetySnapshotPath = path.join(backupManager.backupDir, 'safety-pre-restore-latest.json');
    assert.ok(fs.existsSync(safetySnapshotPath), 'Safety pre-restore snapshot MUST be automatically written');

    // Verify settings were restored
    assert.strictEqual(settings.get('appearance.accentColor'), '#38bdf8', 'Accent color must be restored to baseline');
    console.log('   ✔ Backup & Restore with Safety Snapshot: 100% OK');

    console.log('\n======================================================');
    console.log('   ALL 8 PLAN B PERSONALIZATION MODULES PASSED (100% OK)');
    console.log('======================================================\n');
}

// Run test with Electron app
app.whenReady().then(async () => {
    try {
        await runPlanBTestSuite();
        app.quit();
        process.exit(0);
    } catch (err) {
        console.error('TEST SUITE FAILED:', err);
        app.quit();
        process.exit(1);
    }
});
