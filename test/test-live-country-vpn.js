/**
 * Test: Live Country Proxy Fetcher & Real Dynamic VPN Connection
 * test/test-live-country-vpn.js
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const VPNManager = require('../modules/vpn-manager');
const NoraVPNBackend = require('../vpn-backend/server');

async function runLiveProxyTests() {
    console.log('================================================================');
    console.log('TEST: NORA VPN LIVE COUNTRY PROXY FETCHER & DYNAMIC CONNECT');
    console.log('================================================================\n');

    const testDir = path.join(__dirname, 'temp_live_vpn_test');
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch {}

    const mockSession = {
        proxyRules: null,
        bypassRules: null,
        webrtcPolicy: null,
        async setProxy(cfg) {
            this.proxyRules = cfg.proxyRules;
            this.bypassRules = cfg.proxyBypassRules;
        },
        setWebRTCIPHandlingPolicy(policy) {
            this.webrtcPolicy = policy;
        }
    };

    const vpn = new VPNManager({
        dataDir: testDir,
        session: mockSession
    });

    // 1. Test Country Code Resolver
    console.log('--- 1. Testing Country Code Resolver ---');
    assert.strictEqual(vpn.resolveCountryCode('in-bom-1'), 'IN');
    assert.strictEqual(vpn.resolveCountryCode('us-nyc-1'), 'US');
    assert.strictEqual(vpn.resolveCountryCode('uk-lon-1'), 'GB');
    assert.strictEqual(vpn.resolveCountryCode('de-fra-1'), 'DE');
    assert.strictEqual(vpn.resolveCountryCode('sg-sin-1'), 'SG');
    assert.strictEqual(vpn.resolveCountryCode('jp-tyo-1'), 'JP');
    assert.strictEqual(vpn.resolveCountryCode('ca-tor-1'), 'CA');
    assert.strictEqual(vpn.resolveCountryCode('fr-par-1'), 'FR');
    assert.strictEqual(vpn.resolveCountryCode('au-syd-1'), 'AU');
    console.log('✔ All 9 preset country codes successfully resolved to ISO standards');

    // 2. Test Live Proxy Discovery on ProxyScrape
    console.log('\n--- 2. Testing Live Country Proxy Discovery ---');
    console.log('Fetching live proxy for Germany (DE)...');
    const workingDE = await vpn.findWorkingProxy('DE');
    assert.ok(workingDE, 'Must find at least one working live proxy for DE');
    assert.ok(workingDE.host, 'Proxy must have a valid host IP');
    assert.ok(workingDE.port > 0, 'Proxy must have a valid port');
    console.log(`✔ Found working German proxy: ${workingDE.protocol}://${workingDE.host}:${workingDE.port} (${workingDE.latencyMs}ms)`);

    // 3. Test Dynamic Connect using Country Preset (Empty Host)
    console.log('\n--- 3. Testing Dynamic Country Preset Connection Flow ---');
    vpn.saveConfig({
        serverId: 'de-fra-1',
        serverHost: '', // Empty host triggers live country proxy fetcher
        protocol: 'socks5'
    });

    const connRes = await vpn.connect();
    assert.strictEqual(connRes.success, true, 'Dynamic connect must succeed with live proxy');
    assert.strictEqual(vpn.getStatus().status, 'connected');
    assert.ok(mockSession.proxyRules.startsWith('socks5://') || mockSession.proxyRules.startsWith('http://'), 'Proxy rules must be applied');
    assert.strictEqual(mockSession.webrtcPolicy, 'disable_non_proxied_udp', 'WebRTC IP leak shield must be active');
    console.log('✔ Connected dynamically to live country server!');
    console.log('  Active Proxy Rule:', mockSession.proxyRules);
    console.log('  Public IP:', connRes.publicIp);

    // 4. Test Disconnect
    console.log('\n--- 4. Testing Disconnect & Clean Direct Restoration ---');
    const disconnRes = await vpn.disconnect();
    assert.strictEqual(disconnRes.success, true);
    assert.strictEqual(vpn.getStatus().status, 'disconnected');
    assert.strictEqual(mockSession.proxyRules, 'direct://', 'Proxy must be reset to direct://');
    assert.strictEqual(mockSession.webrtcPolicy, 'default');
    console.log('✔ Disconnected cleanly; session reset to direct://');

    // 5. Test Live Proxy API in vpn-backend
    console.log('\n--- 5. Testing vpn-backend /api/live-proxies Endpoint ---');
    const backend = new NoraVPNBackend({ port: 4891 });
    await backend.start();
    const http = require('http');
    const apiData = await new Promise(resolve => {
        http.get('http://127.0.0.1:4891/api/live-proxies?country=US&protocol=socks5', res => {
            let body = '';
            res.on('data', c => body += c);
            res.on('end', () => resolve(JSON.parse(body)));
        });
    });
    await backend.stop();
    assert.ok(apiData.count > 0, 'API must return live proxies');
    assert.strictEqual(apiData.country, 'us');
    console.log(`✔ Backend API returned ${apiData.count} live US proxies`);

    // Clean up
    try { fs.rmSync(testDir, { recursive: true, force: true }); } catch {}

    console.log('\n================================================================');
    console.log('ALL LIVE COUNTRY PROXY TESTS PASSED SUCCESSFULLY (100%)');
    console.log('================================================================\n');
}

runLiveProxyTests().catch(err => {
    console.error('\n❌ Test failed:', err);
    process.exit(1);
});
