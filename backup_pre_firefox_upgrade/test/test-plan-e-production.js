/**
 * NORA Browser - Plan E Automated Test Suite
 * Tests Chromium Extensions, PWAs, Advanced Downloads, Windows Integration,
 * Application Updates, and Performance Optimization.
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');

const ExtensionManager = require('../modules/extension-manager');
const PWAManager = require('../modules/pwa-manager');
const DownloadManager = require('../modules/downloads');
const WindowsIntegration = require('../modules/windows-integration');
const UpdateManager = require('../modules/update-manager');
const PerformanceOptimizer = require('../modules/performance-optimizer');
const TabManager = require('../modules/tabs');

const TEST_DIR = path.join(__dirname, 'temp_plan_e_test');
fs.rmSync(TEST_DIR, { recursive: true, force: true });
fs.mkdirSync(TEST_DIR, { recursive: true });

async function runTests() {
    console.log('\n======================================================');
    console.log('   NORA BROWSER — PLAN E TEST SUITE (PRODUCTION RELEASE)');
    console.log('======================================================\n');

    // -------------------------------------------------------------
    // 1. CHROMIUM EXTENSIONS ECOSYSTEM
    // -------------------------------------------------------------
    console.log('1. Testing Chromium Extensions Ecosystem...');
    const extDir = path.join(TEST_DIR, 'sample_extension');
    fs.mkdirSync(extDir, { recursive: true });
    fs.writeFileSync(path.join(extDir, 'manifest.json'), JSON.stringify({
        name: 'NORA Dark Reader',
        version: '1.2.0',
        manifest_version: 3,
        description: 'Inverts colors on web pages for comfortable reading',
        permissions: ['storage', 'activeTab', 'scripting'],
        host_permissions: ['<all_urls>'],
        icons: { '48': 'icon48.png' },
        action: { default_title: 'NORA Dark Reader' }
    }, null, 2), 'utf8');

    const extMgr = new ExtensionManager({ dataDir: TEST_DIR });
    const parsed = extMgr.parseManifest(extDir);
    assert.strictEqual(parsed.name, 'NORA Dark Reader', 'Manifest name should match');
    assert.strictEqual(parsed.version, '1.2.0', 'Manifest version should match');
    assert.strictEqual(parsed.manifestVersion, 3, 'Manifest version should be 3');
    assert.ok(parsed.permissions.includes('storage'), 'Should include storage permission');

    const loaded = await extMgr.loadExtension(extDir);
    assert.ok(loaded.id, 'Extension should have ID');
    assert.strictEqual(loaded.enabled, true, 'Extension should be enabled by default');

    await extMgr.disableExtension(loaded.id);
    assert.strictEqual(extMgr.getExtension(loaded.id).enabled, false, 'Extension should be disabled');

    await extMgr.enableExtension(loaded.id);
    assert.strictEqual(extMgr.getExtension(loaded.id).enabled, true, 'Extension should be enabled');

    await extMgr.removeExtension(loaded.id);
    assert.strictEqual(extMgr.getAllExtensions().length, 0, 'Extension should be removed');
    console.log('   ✔ Chromium Extensions Ecosystem: 100% OK');

    // -------------------------------------------------------------
    // 2. PROGRESSIVE WEB APPS (PWA)
    // -------------------------------------------------------------
    console.log('2. Testing Progressive Web Apps (PWA) & Site Apps...');
    const pwaMgr = new PWAManager({ dataDir: TEST_DIR });
    const installed = pwaMgr.installApp({
        name: 'GitHub Web App',
        url: 'https://github.com',
        iconUrl: 'https://github.githubassets.com/favicons/favicon.png',
        themeColor: '#0d1117',
        isPwa: true
    });
    assert.ok(installed.id, 'Installed app should have ID');
    assert.strictEqual(installed.name, 'GitHub Web App', 'App name should match');
    assert.strictEqual(pwaMgr.getAllApps().length, 1, 'Should contain 1 installed app');

    pwaMgr.uninstallApp(installed.id);
    assert.strictEqual(pwaMgr.getAllApps().length, 0, 'App should be uninstalled');
    console.log('   ✔ Progressive Web Apps (PWA): 100% OK');

    // -------------------------------------------------------------
    // 3. ADVANCED DOWNLOAD QUEUE & SCHEDULER
    // -------------------------------------------------------------
    console.log('3. Testing Advanced Download Queue & Scheduling...');
    const dm = new DownloadManager({ dataDir: TEST_DIR });

    // Category detection
    assert.strictEqual(dm.categorizeFile('whitepaper.pdf'), 'Documents');
    assert.strictEqual(dm.categorizeFile('wolf-emblem.png'), 'Images');
    assert.strictEqual(dm.categorizeFile('presentation.mp4'), 'Videos');
    assert.strictEqual(dm.categorizeFile('podcast.mp3'), 'Audio');
    assert.strictEqual(dm.categorizeFile('archive.tar.gz'), 'Archives');
    assert.strictEqual(dm.categorizeFile('setup.exe'), 'Applications');

    // Download scheduling
    const futureTime = new Date(Date.now() + 60000).toISOString();
    const task = dm.scheduleDownload({
        url: 'https://example.com/large-archive.zip',
        scheduledTime: futureTime,
        customFilename: 'scheduled-file.zip'
    });
    assert.ok(task.id, 'Scheduled task should have ID');
    assert.strictEqual(dm.getScheduledDownloads().length, 1, 'Should have 1 scheduled download');

    // Dashboard query
    const dash = dm.getDashboardDownloads({ category: 'all' });
    assert.strictEqual(dash.scheduledCount, 1, 'Dashboard should report scheduled count');

    dm.cancelScheduledDownload(task.id);
    assert.strictEqual(dm.getScheduledDownloads().length, 0, 'Scheduled download should be cancelled');
    console.log('   ✔ Advanced Download Queue & Scheduling: 100% OK');

    // -------------------------------------------------------------
    // 4. WINDOWS INTEGRATION
    // -------------------------------------------------------------
    console.log('4. Testing Windows Desktop Integration...');
    const winInteg = new WindowsIntegration();
    const sysInfo = winInteg.getSystemInfo();
    assert.ok(sysInfo.electronVersion, 'System info should have electron version');
    assert.ok(sysInfo.chromeVersion, 'System info should have chrome version');

    // Command-line URL parsing
    const parsedUrls = winInteg.parseCommandLineUrls([
        'C:\\Users\\NORA\\electron.exe',
        '--some-flag',
        'https://github.com/nora-browser',
        'nora://settings'
    ]);
    assert.strictEqual(parsedUrls.length, 2, 'Should parse 2 URLs from command line');
    assert.strictEqual(parsedUrls[0], 'https://github.com/nora-browser');
    assert.strictEqual(parsedUrls[1], 'nora://settings');
    console.log('   ✔ Windows Desktop Integration: 100% OK');

    // -------------------------------------------------------------
    // 5. APPLICATION UPDATE SYSTEM
    // -------------------------------------------------------------
    console.log('5. Testing Application Update System...');
    const updateMgr = new UpdateManager({ dataDir: TEST_DIR, currentVersion: '1.0.0' });

    // SemVer comparison
    assert.strictEqual(updateMgr.compareVersions('1.1.0', '1.0.0'), 1, '1.1.0 should be greater than 1.0.0');
    assert.strictEqual(updateMgr.compareVersions('1.0.0', '1.0.0'), 0, '1.0.0 should be equal to 1.0.0');
    assert.strictEqual(updateMgr.compareVersions('0.9.5', '1.0.0'), -1, '0.9.5 should be less than 1.0.0');

    // Update availability
    const checkNoUpdate = await updateMgr.checkForUpdates({ latestVersion: '1.0.0' });
    assert.strictEqual(checkNoUpdate.isUpdateAvailable, false, 'No update should be reported for 1.0.0');

    const checkNewUpdate = await updateMgr.checkForUpdates({ latestVersion: '1.2.0', releaseNotes: 'New feature release' });
    assert.strictEqual(checkNewUpdate.isUpdateAvailable, true, 'Update should be reported for 1.2.0');

    // Checksum verification
    const testBuffer = Buffer.from('NORA_UPDATE_PAYLOAD_TEST');
    const validHex = require('crypto').createHash('sha256').update(testBuffer).digest('hex');
    assert.strictEqual(updateMgr.verifyPackageChecksum(testBuffer, validHex), true, 'Checksum verification should pass');
    assert.strictEqual(updateMgr.verifyPackageChecksum(testBuffer, 'bad_checksum_hash'), false, 'Checksum verification should fail on mismatch');

    // Rollback guide
    const rollback = updateMgr.getRollbackGuide();
    assert.ok(rollback.strategy, 'Rollback guide should have strategy');
    console.log('   ✔ Application Update System: 100% OK');

    // -------------------------------------------------------------
    // 6. PERFORMANCE OPTIMIZER
    // -------------------------------------------------------------
    console.log('6. Testing Performance Optimizer & Startup Benchmarking...');
    const tabs = new TabManager();
    const t1 = tabs.createTab('https://active.com'); // Active
    const t2 = tabs.createTab('https://pinned.com', { pinned: true }); // Pinned
    const t3 = tabs.createTab('https://locked.com');
    tabs.lockTab(t3.id); // Locked
    const t4 = tabs.createTab('https://idle.com'); // Idle
    t4.createdAt = new Date(Date.now() - 40 * 60 * 1000).toISOString(); // 40 mins ago
    t4.lastAccessed = new Date(Date.now() - 40 * 60 * 1000).toISOString();

    const perfOpt = new PerformanceOptimizer({ dataDir: TEST_DIR, tabManager: tabs });
    perfOpt.markWindowReady();
    const startupMs = perfOpt.markViewReady();
    assert.ok(startupMs >= 0, 'Startup benchmark should measure ms');

    // Test tab discarding for memory saving
    tabs.switchTab(t1.id);
    const discardedCount = perfOpt.evaluateTabsForMemorySaver();
    assert.strictEqual(discardedCount, 1, 'Only idle tab (t4) should be discarded');
    assert.strictEqual(tabs.getTab(t4.id).discarded, true, 'Idle tab should be marked discarded');
    assert.strictEqual(tabs.getTab(t1.id).discarded, false, 'Active tab must not be discarded');
    assert.strictEqual(tabs.getTab(t2.id).discarded, false, 'Pinned tab must not be discarded');
    assert.strictEqual(tabs.getTab(t3.id).discarded, false, 'Locked tab must not be discarded');

    console.log('   ✔ Performance Optimizer & Startup Benchmarking: 100% OK');

    console.log('\n======================================================');
    console.log('   ALL 6 PLAN E PRODUCTION MODULES PASSED (100% OK)');
    console.log('======================================================\n');
}

runTests().catch(err => {
    console.error('Plan E Test Suite Error:', err);
    process.exit(1);
});
