/**
 * NORA Browser - Plan D Automated Test Suite
 * Tests all Plan D Privacy, Security, Password, Download, Productivity, and Performance modules.
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');

const PrivacyManager = require('../modules/privacy-manager');
const CookieManager = require('../modules/cookie-manager');
const SecurityCenter = require('../modules/security-center');
const PasswordManager = require('../modules/password-manager');
const DownloadManager = require('../modules/downloads');
const NotesManager = require('../modules/notes-manager');
const ProductivityManager = require('../modules/productivity');
const PerformanceMonitor = require('../modules/performance-monitor');
const BackupManager = require('../modules/backup-manager');
const SettingsManager = require('../modules/settings');

const TEST_DIR = path.join(__dirname, 'temp_plan_d_test');
fs.rmSync(TEST_DIR, { recursive: true, force: true });
fs.mkdirSync(TEST_DIR, { recursive: true });

async function runTests() {
    console.log('\n======================================================');
    console.log('   NORA BROWSER — PLAN D TEST SUITE (PRIVACY & SECURITY)');
    console.log('======================================================\n');

    // -------------------------------------------------------------
    // 1. PRIVACY MANAGER
    // -------------------------------------------------------------
    console.log('1. Testing Privacy Manager...');
    const privacy = new PrivacyManager({ dataDir: TEST_DIR });
    assert.strictEqual(privacy.settings.trackingProtectionEnabled, true, 'Tracking protection should be enabled by default');
    assert.strictEqual(privacy.settings.doNotTrackEnabled, true, 'DNT should be enabled by default');

    // Mock session to test network interception
    let interceptedBeforeRequest = null;
    let interceptedBeforeSendHeaders = null;
    let interceptedHeadersReceived = null;
    const mockSession = {
        webRequest: {
            onBeforeRequest: (cb) => { interceptedBeforeRequest = cb; },
            onBeforeSendHeaders: (cb) => { interceptedBeforeSendHeaders = cb; },
            onHeadersReceived: (cb) => { interceptedHeadersReceived = cb; }
        },
        clearStorageData: async () => {},
        clearCache: async () => {}
    };
    privacy.attachToSession(mockSession);

    // Test tracker blocking
    let trackerBlocked = false;
    interceptedBeforeRequest({ url: 'https://www.google-analytics.com/analytics.js', initiator: 'https://example.com' }, (res) => {
        trackerBlocked = res.cancel;
    });
    assert.strictEqual(trackerBlocked, true, 'Known tracker URL should be cancelled');

    let legitimateAllowed = false;
    interceptedBeforeRequest({ url: 'https://cdn.example.com/app.js', initiator: 'https://example.com' }, (res) => {
        legitimateAllowed = !res.cancel;
    });
    assert.strictEqual(legitimateAllowed, true, 'Legitimate request should not be cancelled');

    // Test DNT & 3rd-party cookie headers
    interceptedBeforeSendHeaders({
        url: 'https://tracker.criteo.com/event',
        initiator: 'https://myblog.com',
        requestHeaders: { 'User-Agent': 'NORA', 'Cookie': 'uid=12345' }
    }, (res) => {
        assert.strictEqual(res.requestHeaders['DNT'], '1', 'DNT header should be injected');
        assert.strictEqual(res.requestHeaders['Sec-GPC'], '1', 'Sec-GPC header should be injected');
        assert.strictEqual(res.requestHeaders['Cookie'], undefined, 'Third-party cookie should be blocked');
    });

    // Test per-site shield
    privacy.setSiteShield('trusted-site.com', false);
    const shieldInfo = privacy.getSiteShield('trusted-site.com');
    assert.strictEqual(shieldInfo.enabled, false, 'Per-site shield should be disabled for trusted site');

    // Test clear browsing data
    const clearRes = await privacy.clearBrowsingData(mockSession, { timeRange: 'day', cache: true, cookies: true });
    assert.strictEqual(clearRes.success, true, 'Clear browsing data should succeed');
    console.log('   ✔ Privacy Manager: 100% OK');

    // -------------------------------------------------------------
    // 2. COOKIE MANAGER
    // -------------------------------------------------------------
    console.log('2. Testing Cookie Manager...');
    const storedCookies = [
        { name: 'session_id', value: 'xyz123', domain: '.example.com', path: '/', secure: true, httpOnly: true },
        { name: 'theme', value: 'dark', domain: '.example.com', path: '/', secure: false, httpOnly: false },
        { name: 'ad_token', value: 'tok99', domain: '.analytics.net', path: '/', secure: true, httpOnly: false }
    ];
    const mockCookieSession = {
        cookies: {
            get: async (filter) => {
                if (filter.domain) return storedCookies.filter(c => c.domain.includes(filter.domain));
                return storedCookies;
            },
            remove: async () => true
        },
        clearStorageData: async () => true
    };
    const cookieMgr = new CookieManager(mockCookieSession);
    const domainGroups = await cookieMgr.getCookiesByDomain();
    assert.strictEqual(domainGroups.length, 2, 'Should group cookies into 2 domains');
    assert.strictEqual(domainGroups[0].domain, 'example.com', 'First domain should be example.com');
    assert.strictEqual(domainGroups[0].count, 2, 'example.com should have 2 cookies');
    assert.strictEqual(domainGroups[0].httpOnlyCount, 1, 'example.com should have 1 httpOnly cookie');

    const removeRes = await cookieMgr.removeCookiesForDomain('example.com');
    assert.strictEqual(removeRes, 2, 'Should remove 2 cookies for domain');
    console.log('   ✔ Cookie Manager: 100% OK');

    // -------------------------------------------------------------
    // 3. SECURITY CENTER
    // -------------------------------------------------------------
    console.log('3. Testing Security Center...');
    const secCenter = new SecurityCenter({ dataDir: TEST_DIR });

    // Certificate inspection
    const certHttps = secCenter.inspectCertificate('https://github.com');
    assert.strictEqual(certHttps.secure, true, 'HTTPS URL should be classified as secure');

    const certHttp = secCenter.inspectCertificate('http://insecure-site.com');
    assert.strictEqual(certHttp.secure, false, 'Plaintext HTTP URL should be classified as insecure');

    const certNora = secCenter.inspectCertificate('nora://settings');
    assert.strictEqual(certNora.status, 'internal', 'nora:// should be classified as internal');

    // Malicious URL checks
    const badCheck = secCenter.checkUrlSafety('https://malware-test.nora/payload');
    assert.strictEqual(badCheck.safe, false, 'Malicious test domain should be blocked');

    const phishingCheck = secCenter.checkUrlSafety('https://login-verify-account-update.com');
    assert.strictEqual(phishingCheck.safe, false, 'Phishing heuristic URL should be blocked');

    const safeCheck = secCenter.checkUrlSafety('https://google.com/search');
    assert.strictEqual(safeCheck.safe, true, 'Google search URL should be safe');

    // Pop-up blocker
    secCenter.popupWhitelist.clear();
    const popupDenied = secCenter.handleWindowOpen({ url: 'https://ad-popup.com', frameName: '_blank' });
    assert.strictEqual(popupDenied.action, 'deny', 'Unauthorized popup should be denied');

    secCenter.allowPopupDomain('ad-popup.com');
    const popupAllowed = secCenter.handleWindowOpen({ url: 'https://ad-popup.com/login', frameName: '_blank' });
    assert.strictEqual(popupAllowed.action, 'allow', 'Whitelisted popup domain should be allowed');

    // Redirect detection
    for (let i = 0; i < 3; i++) secCenter.trackNavigation('tab_1', `https://hop${i}.com`);
    const burstRedirect = secCenter.trackNavigation('tab_1', 'https://hop4.com');
    assert.strictEqual(burstRedirect.safe, false, 'Rapid redirect burst should be flagged');

    // Diagnostics
    const diagnostics = secCenter.runDiagnostics();
    assert.strictEqual(diagnostics.overallStatus, 'EXCELLENT', 'Diagnostics should report EXCELLENT');
    assert.strictEqual(diagnostics.checks.length >= 6, true, 'Should run at least 6 core security checks');
    console.log('   ✔ Security Center: 100% OK');

    // -------------------------------------------------------------
    // 4. PASSWORD MANAGER
    // -------------------------------------------------------------
    console.log('4. Testing NORA Password Manager...');
    const vaultPath = path.join(TEST_DIR, 'nora-vault.enc');
    if (fs.existsSync(vaultPath)) fs.unlinkSync(vaultPath);

    const pm = new PasswordManager({ dataDir: TEST_DIR, autoLockMinutes: 0 });
    assert.strictEqual(pm.isConfigured(), false, 'Vault should not be configured initially');

    // Setup master password
    pm.setupMasterPassword('MasterKey@2026!');
    assert.strictEqual(pm.isConfigured(), true, 'Vault should be configured after master password setup');
    assert.strictEqual(pm.isUnlocked, true, 'Vault should be unlocked after setup');

    // Add credential
    const acc1 = pm.addAccount({
        url: 'https://accounts.google.com/signin',
        username: 'user@example.com',
        password: 'SuperSecretPassword123!',
        title: 'Google Account'
    });
    assert.ok(acc1.id, 'Account should have ID');
    assert.strictEqual(acc1.origin, 'https://accounts.google.com', 'Origin should be parsed correctly');

    // Lock vault
    pm.lock();
    assert.strictEqual(pm.isUnlocked, false, 'Vault should be locked');
    assert.throws(() => pm.getAccounts(), /Vault is locked/, 'Should throw when accessing locked vault');

    // Unlock with invalid password
    assert.throws(() => pm.unlock('WrongPassword!'), /Invalid master password/, 'Should reject invalid master password');

    // Unlock with valid password
    pm.unlock('MasterKey@2026!');
    assert.strictEqual(pm.isUnlocked, true, 'Vault should be unlocked');
    const accounts = pm.getAccounts();
    assert.strictEqual(accounts.length, 1, 'Should contain 1 account');
    assert.strictEqual(accounts[0].username, 'user@example.com', 'Username should match');

    // Origin-restricted autofill
    const autofillGoogle = pm.getAutofillCredentials('https://accounts.google.com/ServiceLogin');
    assert.strictEqual(autofillGoogle.length, 1, 'Autofill should match google account origin');
    assert.strictEqual(autofillGoogle[0].username, 'user@example.com');

    const autofillPhishing = pm.getAutofillCredentials('https://phishing-google.com/login');
    assert.strictEqual(autofillPhishing.length, 0, 'Autofill MUST NOT match phishing domain');

    // Password generator
    const gen = pm.generatePassword({ length: 20, uppercase: true, lowercase: true, numbers: true, symbols: true });
    assert.strictEqual(gen.password.length, 20, 'Generated password should have length 20');
    assert.strictEqual(gen.entropyBits >= 80, true, 'Generated password entropy should be >= 80 bits');

    // Export & Import with auth
    const exportedJson = pm.exportCredentials('MasterKey@2026!', 'json');
    assert.ok(exportedJson.includes('user@example.com'), 'Exported JSON should contain account');
    console.log('   ✔ NORA Password Manager: 100% OK');

    // -------------------------------------------------------------
    // 5. DOWNLOAD SECURITY
    // -------------------------------------------------------------
    console.log('5. Testing Download Security & Management...');
    const dm = new DownloadManager({ dataDir: TEST_DIR });
    const exeRisk = dm.inspectRisk('malware.exe');
    assert.strictEqual(exeRisk.isExecutable, true, '.exe file should be marked executable');
    assert.strictEqual(exeRisk.riskLevel, 'warning', '.exe should have warning risk level');

    const pdfRisk = dm.inspectRisk('document.pdf');
    assert.strictEqual(pdfRisk.isExecutable, false, '.pdf should not be marked executable');
    assert.strictEqual(pdfRisk.riskLevel, 'safe', '.pdf should be safe');

    const testFile = path.join(TEST_DIR, `dup-test-${Date.now()}.txt`);
    const dup1 = dm.resolveDuplicatePath(testFile);
    fs.writeFileSync(dup1, 'sample', 'utf8');
    const dup2 = dm.resolveDuplicatePath(testFile);
    assert.ok(dup2.includes('(1)'), 'Duplicate file should receive (1) suffix');
    console.log('   ✔ Download Security: 100% OK');

    // -------------------------------------------------------------
    // 6. NOTES & PRODUCTIVITY
    // -------------------------------------------------------------
    console.log('6. Testing Notes Manager & Productivity Workspace...');
    const notesMgr = new NotesManager({ dataDir: TEST_DIR });
    const n1 = notesMgr.create({ title: 'Engine Specs', content: 'Chromium 130 + Node 20', tags: ['dev', 'nora'] });
    assert.ok(n1.id, 'Note should have ID');
    assert.strictEqual(notesMgr.getAll('Engine').length, 1, 'Search should find note by title query');

    notesMgr.setQuickNote('Immediate thought snippet');
    assert.strictEqual(notesMgr.getQuickNote().content, 'Immediate thought snippet', 'QuickNote should persist');

    const prodMgr = new ProductivityManager({ dataDir: TEST_DIR, notesManager: notesMgr });
    const col1 = prodMgr.createCollection({ name: 'Dev Tools', urls: ['https://github.com', 'https://v8.dev'] });
    assert.strictEqual(col1.name, 'Dev Tools', 'Collection name should match');
    assert.strictEqual(col1.items.length, 2, 'Collection should contain 2 items');

    const focus = prodMgr.toggleFocusMode();
    assert.strictEqual(focus.focusModeActive, true, 'Focus mode should be active');

    const clipboardRes = prodMgr.formatClipboard('markdown', { title: 'GitHub', url: 'https://github.com' });
    assert.strictEqual(clipboardRes.copiedText, '[GitHub](https://github.com)', 'Markdown clipboard formatting should be correct');

    const dash = prodMgr.getDashboardData();
    assert.strictEqual(dash.notesCount, 1, 'Dashboard should report 1 note');
    assert.strictEqual(dash.collectionsCount, 1, 'Dashboard should report 1 collection');
    console.log('   ✔ Notes & Productivity Workspace: 100% OK');

    // -------------------------------------------------------------
    // 7. PERFORMANCE MONITOR
    // -------------------------------------------------------------
    console.log('7. Testing Performance Monitor...');
    const perfMon = new PerformanceMonitor({ dataDir: TEST_DIR });
    const metrics = await perfMon.getMetrics();
    assert.ok(metrics.timestamp, 'Metrics should contain timestamp');
    assert.ok(metrics.loadStatus, 'Metrics should have load status');

    const storage = perfMon.getStorageUsage();
    assert.ok(storage.totalDataBytes >= 0, 'Storage usage should calculate bytes');

    perfMon.recordCrash({ reason: 'Simulated renderer crash' });
    assert.strictEqual(perfMon.getCrashReports().length, 1, 'Should record crash report');
    console.log('   ✔ Performance Monitor: 100% OK');

    // -------------------------------------------------------------
    // 8. ENHANCED BACKUP & RECOVERY
    // -------------------------------------------------------------
    console.log('8. Testing Enhanced Backup & Recovery...');
    const settings = new SettingsManager(path.join(TEST_DIR, 'nora-settings.json'));
    settings.set('general.theme', 'dark');
    const backupDir = path.join(TEST_DIR, 'backups');
    const bm = new BackupManager(settings, null, null, null, backupDir, {
        notesManager: notesMgr,
        productivityManager: prodMgr,
        passwordManager: pm
    });

    const selectiveBackup = bm.createBackup('Plan D Selective Backup', ['settings', 'notes', 'collections']);
    assert.ok(selectiveBackup.checksum, 'Backup should have SHA-256 checksum');

    // Test tamper detection
    const backupFile = selectiveBackup.filePath;
    const rawBackup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
    rawBackup.payload.settings['tampered'] = true; // Tamper with payload
    const valTampered = bm.validateBackup(rawBackup);
    assert.strictEqual(valTampered.valid, false, 'Tampered backup should fail cryptographic checksum validation');

    // Test vault backup
    const vaultBackup = bm.createVaultBackup('MasterKey@2026!');
    assert.ok(vaultBackup.filename.startsWith('nora-vault-backup-'), 'Vault backup should be isolated and named properly');
    console.log('   ✔ Enhanced Backup & Recovery: 100% OK');

    console.log('\n======================================================');
    console.log('   ALL 8 PLAN D MODULES PASSED (100% OK)');
    console.log('======================================================\n');
}

runTests().catch(err => {
    console.error('Plan D Test Suite Error:', err);
    process.exit(1);
});
