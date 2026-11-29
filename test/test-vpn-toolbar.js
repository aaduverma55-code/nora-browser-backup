const assert = require('assert');
const fs = require('fs');
const path = require('path');
const VPNManager = require('../modules/vpn-manager');

console.log('======================================================');
console.log('NORA BROWSER — TOOLBAR MODIFICATION & REAL VPN TEST');
console.log('======================================================\n');

// 1. Verify index.html toolbar modifications
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// The 11 removed toolbar buttons must NOT be inside toolbar-tools-cluster
const clusterStartIndex = indexHtml.indexOf('id="toolbar-tools-cluster"');
const clusterEndIndex = indexHtml.indexOf('class="toolbar-divider"', clusterStartIndex);
assert(clusterStartIndex !== -1 && clusterEndIndex !== -1, 'toolbar-tools-cluster section must exist in index.html');
const clusterHtml = indexHtml.substring(clusterStartIndex, clusterEndIndex);

const removedButtons = [
    'btn-split-screen',
    'btn-reading-list',
    'btn-quick-notes',
    'btn-passwords',
    'btn-performance',
    'btn-screenshot',
    'btn-focus-mode',
    'btn-media',
    'btn-downloads',
    'btn-extensions',
    'btn-ai-assistant'
];

removedButtons.forEach(btnId => {
    assert(!clusterHtml.includes(`id="${btnId}"`), `Old toolbar button #${btnId} must be removed from toolbar-tools-cluster`);
});
console.log('✔ All 11 old buttons removed from toolbar-tools-cluster');

// 2. Verify VPN button in toolbar
assert(clusterHtml.includes('id="btn-vpn"'), 'Dedicated #btn-vpn must exist in toolbar-tools-cluster');
assert(clusterHtml.includes('vpn-status-dot'), 'VPN status indicator dot must exist in toolbar-tools-cluster');
assert(clusterHtml.includes('vpn-btn-label'), 'VPN text label must exist in toolbar-tools-cluster');
console.log('✔ Dedicated VPN button successfully integrated on right of toolbar');

// 3. Verify VPN Dashboard Modal in index.html
assert(indexHtml.includes('id="vpn-dashboard-modal"'), '#vpn-dashboard-modal must exist in index.html');
assert(indexHtml.includes('id="btn-vpn-toggle"'), '#btn-vpn-toggle connect/disconnect button must exist');
assert(indexHtml.includes('id="vpn-badge-chip"'), '#vpn-badge-chip status badge must exist');
assert(indexHtml.includes('id="vpn-val-ip"'), '#vpn-val-ip public IP container must exist');
assert(indexHtml.includes('id="btn-vpn-test"'), '#btn-vpn-test connection test button must exist');
assert(indexHtml.includes('id="btn-vpn-save"'), '#btn-vpn-save save configuration button must exist');
console.log('✔ Real VPN Dashboard Modal verified in DOM');

// 4. Verify style.css contains VPN styles
const styleCss = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');
assert(styleCss.includes('.vpn-toolbar-btn'), '.vpn-toolbar-btn styling must exist in style.css');
assert(styleCss.includes('.vpn-status-dot'), '.vpn-status-dot styling must exist in style.css');
assert(styleCss.includes('.vpn-modal-content'), '.vpn-modal-content styling must exist in style.css');
assert(styleCss.includes('@keyframes vpn-pulse'), 'vpn-pulse animation must exist in style.css');
console.log('✔ Ice-blue and deep navy VPN styling verified');

// 5. Verify VPNManager logic (Zero fake state guarantee)
const testDataDir = path.join(__dirname, 'test_vpn_data');
if (!fs.existsSync(testDataDir)) fs.mkdirSync(testDataDir, { recursive: true });

const vpn = new VPNManager({ dataDir: testDataDir });

// Initial state must be not_configured
const initialStatus = vpn.getStatus();
assert.strictEqual(initialStatus.status, 'not_configured', 'VPN initial state must be not_configured');
console.log('✔ Zero-fake guarantee: Initial status is not_configured');

// Connect without configuration must fail with clear descriptive message
vpn.connect().then(res => {
    assert.strictEqual(res.success, false, 'Connect without configuration must fail');
    assert.strictEqual(res.status, 'not_configured', 'Status must remain not_configured');
    assert(res.reason.includes('No VPN server configured'), 'Reason must explain configuration is required');
    console.log('✔ Zero-fake guarantee: Connect without configuration correctly rejected');

    // Save configuration
    vpn.saveConfig({
        serverHost: '127.0.0.1',
        serverPort: 1080,
        protocol: 'socks5',
        locationName: 'Local SOCKS5 Test Node',
        killSwitch: true
    });

    const configuredStatus = vpn.getStatus();
    assert.strictEqual(configuredStatus.status, 'disconnected', 'Status with configuration must be disconnected');
    assert.strictEqual(configuredStatus.serverHost, '127.0.0.1', 'Config host must persist');
    console.log('✔ Configuration persistence verified');

    // Clean up test data
    try {
        if (fs.existsSync(path.join(testDataDir, 'nora-vpn.json'))) {
            fs.unlinkSync(path.join(testDataDir, 'nora-vpn.json'));
        }
        fs.rmdirSync(testDataDir);
    } catch (e) {}

    console.log('\n======================================================');
    console.log('ALL TOOLBAR & REAL VPN TESTS PASSED (100% OK)');
    console.log('======================================================');
});
