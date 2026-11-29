// =============================================================================
// NORA BROWSER — PLAN C ADVANCED BROWSING EXPERIENCE TEST SUITE
// test/test-plan-c-advanced.js
// =============================================================================

const assert = require('assert');
const path = require('path');
const fs = require('fs');

console.log('======================================================');
console.log('   NORA BROWSER — PLAN C ADVANCED TEST SUITE');
console.log('======================================================\n');

const testDir = path.join(__dirname, 'temp_plan_c_test_data');
if (fs.existsSync(testDir)) {
    fs.rmSync(testDir, { recursive: true, force: true });
}
fs.mkdirSync(testDir, { recursive: true });

async function runPlanCTests() {
    // -------------------------------------------------------------------------
    // 1. TAB GROUPS
    // -------------------------------------------------------------------------
    console.log('1. Testing Tab Groups...');
    const TabManager = require('../modules/tabs');
    const tabs = new TabManager();

    const t1 = tabs.createTab('https://github.com/google');
    const t2 = tabs.createTab('https://developer.mozilla.org');
    const t3 = tabs.createTab('https://en.wikipedia.org');

    // Create Group
    const group1 = tabs.createGroup('Research', '#38bdf8', [t1.id, t2.id]);
    assert.ok(group1 && group1.id, 'Group creation failed');
    assert.strictEqual(group1.name, 'Research');
    assert.strictEqual(group1.color, '#38bdf8');
    assert.strictEqual(group1.collapsed, false);

    // Verify Tab Association
    const allGroups = tabs.getGroups();
    assert.strictEqual(allGroups.length, 1);
    assert.strictEqual(tabs.getTab(t1.id).groupId, group1.id);
    assert.strictEqual(tabs.getTab(t2.id).groupId, group1.id);
    assert.strictEqual(tabs.getTab(t3.id).groupId, null);

    // Update Group
    const updatedGroup = tabs.updateGroup(group1.id, { name: 'Deep Research', color: '#10b981' });
    assert.strictEqual(updatedGroup.name, 'Deep Research');
    assert.strictEqual(updatedGroup.color, '#10b981');

    // Toggle Collapse
    const collapsed = tabs.toggleGroupCollapse(group1.id);
    assert.strictEqual(collapsed, true);
    assert.strictEqual(tabs.getGroup(group1.id).collapsed, true);
    tabs.toggleGroupCollapse(group1.id); // restore

    // Add Tab to Group
    tabs.addTabToGroup(t3.id, group1.id);
    assert.strictEqual(tabs.getTab(t3.id).groupId, group1.id);

    // Remove Tab from Group
    tabs.removeTabFromGroup(t3.id);
    assert.strictEqual(tabs.getTab(t3.id).groupId, null);

    // Delete Group (Tabs must not be deleted, only unassigned)
    const delRes = tabs.deleteGroup(group1.id);
    assert.strictEqual(delRes, true);
    assert.strictEqual(tabs.getGroups().length, 0);
    assert.strictEqual(tabs.getTab(t1.id).groupId, null);
    assert.strictEqual(tabs.getTab(t2.id).groupId, null);
    console.log('   ✔ Tab Groups: 100% OK');

    // -------------------------------------------------------------------------
    // 2. TAB CONTROLS (PIN, LOCK, MUTE, DISCARD, DUPLICATE, SEARCH, RECENTLY CLOSED)
    // -------------------------------------------------------------------------
    console.log('2. Testing Advanced Tab Controls...');

    // Pinning
    assert.strictEqual(tabs.getTab(t2.id).pinned, false);
    tabs.pinTab(t2.id);
    assert.strictEqual(tabs.getTab(t2.id).pinned, true);
    // Pinned tab should be moved to the front
    const allTabsAfterPin = tabs.getAllTabs();
    assert.strictEqual(allTabsAfterPin[0].id, t2.id);
    tabs.unpinTab(t2.id);
    assert.strictEqual(tabs.getTab(t2.id).pinned, false);

    // Lock Protection
    tabs.lockTab(t1.id);
    assert.strictEqual(tabs.getTab(t1.id).locked, true);
    // Attempt to close locked tab must fail
    const closeLockedRes = tabs.closeTab(t1.id);
    assert.strictEqual(closeLockedRes, false);
    assert.ok(tabs.getTab(t1.id), 'Locked tab was incorrectly closed');
    // Unlock and close
    tabs.unlockTab(t1.id);
    assert.strictEqual(tabs.getTab(t1.id).locked, false);

    // Audio & Muting
    tabs.setTabMuted(t2.id, true);
    assert.strictEqual(tabs.getTab(t2.id).muted, true);
    tabs.setTabAudible(t2.id, true);
    assert.strictEqual(tabs.getTab(t2.id).audible, true);

    // Discarding & Memory Management (Cannot discard active tab, so switch to t1 first)
    tabs.switchTab(t1.id);
    const discardRes = tabs.discardTab(t3.id);
    assert.strictEqual(discardRes, true);
    assert.strictEqual(tabs.getTab(t3.id).discarded, true);
    tabs.switchTab(t3.id); // Switching to discarded tab wakes it
    assert.strictEqual(tabs.getTab(t3.id).discarded, false);

    // Duplicate Tab
    const dup = tabs.duplicateTab(t2.id);
    assert.ok(dup && dup.id !== t2.id);
    assert.strictEqual(dup.url, tabs.getTab(t2.id).url);

    // Search Tabs
    const searchMatch = tabs.searchTabs('mozilla');
    assert.ok(searchMatch.length > 0);
    assert.strictEqual(searchMatch[0].id, t2.id);

    // Tab Reordering
    const originalTabs = tabs.getAllTabs().map(t => t.id);
    tabs.moveTab(dup.id, 0);
    const newTabsOrder = tabs.getAllTabs().map(t => t.id);
    assert.strictEqual(newTabsOrder[0], dup.id);

    // Recently Closed Stack
    const tClose = tabs.createTab('https://news.ycombinator.com', { title: 'Hacker News' });
    const closeId = tClose.id;
    tabs.closeTab(closeId);
    const closedList = tabs.getClosedTabs();
    assert.ok(closedList.length > 0);
    assert.strictEqual(closedList[0].url, 'https://news.ycombinator.com');
    // Restore Last Closed
    const restored = tabs.restoreLastClosedTab();
    assert.ok(restored);
    assert.strictEqual(restored.url, 'https://news.ycombinator.com');
    assert.strictEqual(tabs.getClosedTabs().length, 0);

    console.log('   ✔ Advanced Tab Controls: 100% OK');

    // -------------------------------------------------------------------------
    // 3. SPLIT SCREEN CONTROLLER
    // -------------------------------------------------------------------------
    console.log('3. Testing Split Screen Controller...');
    const SplitScreenManager = require('../modules/split-screen');
    const split = new SplitScreenManager();

    assert.strictEqual(split.isEnabled(), false);
    split.enable(101, 102, 'horizontal', 50);
    assert.strictEqual(split.isEnabled(), true);
    assert.strictEqual(split.getPrimaryTabId(), 101);
    assert.strictEqual(split.getSecondaryTabId(), 102);
    assert.strictEqual(split.getOrientation(), 'horizontal');
    assert.strictEqual(split.getRatio(), 50);

    // Calculate Bounds (Side-by-Side Horizontal with divider)
    const container = { x: 0, y: 118, width: 1200, height: 700 };
    const bounds50 = split.calculateBounds(container);
    assert.strictEqual(bounds50.primary.x, 0);
    assert.strictEqual(bounds50.primary.width + bounds50.secondary.width + 4, 1200);
    assert.strictEqual(bounds50.secondary.x, bounds50.primary.width + 4);
    assert.strictEqual(bounds50.primary.height, 700);

    // Ratio Resizing (30% - 70%)
    split.setRatio(30);
    assert.strictEqual(split.getRatio(), 30);
    const bounds30 = split.calculateBounds(container);
    assert.strictEqual(bounds30.primary.width + bounds30.secondary.width + 4, 1200);
    assert.ok(bounds30.primary.width < bounds30.secondary.width);

    // Orientation Vertical (Top - Bottom)
    split.setOrientation('vertical');
    split.setRatio(50);
    const boundsVert = split.calculateBounds(container);
    assert.strictEqual(boundsVert.primary.y, 118);
    assert.strictEqual(boundsVert.primary.height + boundsVert.secondary.height + 4, 700);
    assert.strictEqual(boundsVert.secondary.y, 118 + boundsVert.primary.height + 4);

    // Panel Swapping
    split.swapPanels();
    assert.strictEqual(split.getPrimaryTabId(), 102);
    assert.strictEqual(split.getSecondaryTabId(), 101);

    // Disable
    split.disable();
    assert.strictEqual(split.isEnabled(), false);
    console.log('   ✔ Split Screen Controller: 100% OK');

    // -------------------------------------------------------------------------
    // 4. WORKSPACES SYSTEM
    // -------------------------------------------------------------------------
    console.log('4. Testing Workspaces System...');
    const WorkspaceManager = require('../modules/workspaces');
    const wsManager = new WorkspaceManager(testDir);

    const initialWs = wsManager.getAll();
    assert.ok(initialWs.length >= 1, 'Default workspace must exist');
    assert.strictEqual(initialWs[0].id, 'default');

    // Create New Workspace
    const wsDev = wsManager.create({ name: 'Developer', icon: 'code', color: '#38bdf8' });
    assert.ok(wsDev && wsDev.id);
    assert.strictEqual(wsDev.name, 'Developer');
    assert.strictEqual(wsDev.icon, 'code');

    // Update Workspace
    const updatedWs = wsManager.update(wsDev.id, { name: 'Engineering', color: '#10b981' });
    assert.strictEqual(updatedWs.name, 'Engineering');
    assert.strictEqual(updatedWs.color, '#10b981');

    // Active Switching
    wsManager.setActiveWorkspace(wsDev.id);
    assert.strictEqual(wsManager.getActiveWorkspace().id, wsDev.id);

    // Default workspace protection
    assert.throws(() => {
        wsManager.delete('default');
    }, /default workspace cannot be deleted/i);

    // Delete created workspace
    const delWsRes = wsManager.delete(wsDev.id);
    assert.strictEqual(delWsRes, true);
    assert.strictEqual(wsManager.getActiveWorkspace().id, 'default');
    console.log('   ✔ Workspaces System: 100% OK');

    // -------------------------------------------------------------------------
    // 5. ADVANCED SESSION MANAGER & CRASH RECOVERY
    // -------------------------------------------------------------------------
    console.log('5. Testing Advanced Session Manager & Crash Recovery...');
    const SessionManager = require('../modules/session-manager');
    const sessManager = new SessionManager(testDir);

    const sampleTabs = [
        { id: 1, url: 'https://github.com', title: 'GitHub', pinned: true, workspaceId: 'default' },
        { id: 2, url: 'https://news.ycombinator.com', title: 'Hacker News', pinned: false, workspaceId: 'default' }
    ];

    // Named Session Save
    const namedRes = sessManager.saveNamedSession('Sprint Planning', sampleTabs, 1, 'Tabs for the weekly sprint');
    assert.ok(namedRes && namedRes.name === 'Sprint Planning');

    const namedSessions = sessManager.getNamedSessions();
    assert.strictEqual(namedSessions.length, 1);
    assert.strictEqual(namedSessions[0].name, 'Sprint Planning');

    const loadedSprint = sessManager.loadNamedSession('Sprint Planning');
    assert.ok(loadedSprint);
    assert.strictEqual(loadedSprint.tabs.length, 2);

    // Crash Recovery Auto-Recording
    sessManager.recordCrashRecovery(sampleTabs, 2);
    // Simulate unclean crash
    const recoveryFound = sessManager.checkCrashRecovery();
    assert.ok(recoveryFound, 'Crash recovery should detect unsaved session');
    assert.strictEqual(recoveryFound.tabs.length, 2);

    // Restore recovery
    const restoredSession = sessManager.restoreCrashRecovery();
    assert.ok(restoredSession);
    assert.strictEqual(restoredSession.tabs.length, 2);

    // Mark Clean Shutdown
    sessManager.markCleanShutdown();
    assert.strictEqual(sessManager.checkCrashRecovery(), null);

    // Session Export & Import
    const exportPath = path.join(testDir, 'exported_session.json');
    const expRes = sessManager.exportSession(exportPath, 'Sprint Planning');
    assert.strictEqual(expRes, true);
    assert.ok(fs.existsSync(exportPath));

    const impRes = sessManager.importSession(exportPath);
    assert.ok(impRes && impRes.name === 'Sprint Planning');

    // Clean up
    sessManager.deleteNamedSession('Sprint Planning');
    assert.strictEqual(sessManager.getNamedSessions().length, 0);
    console.log('   ✔ Advanced Session Manager & Crash Recovery: 100% OK');

    // -------------------------------------------------------------------------
    // 6. ADVANCED SEARCH SYSTEM
    // -------------------------------------------------------------------------
    console.log('6. Testing Advanced Search System...');
    const SearchManager = require('../modules/search');
    const searchMgr = new SearchManager({}, testDir);

    // Built-in Engines
    const engines = searchMgr.getEngines();
    assert.ok(engines.length >= 6);
    assert.strictEqual(searchMgr.getActiveEngine(), 'google');

    // Custom Engine
    const customGH = searchMgr.addCustomEngine('GitHub Code', '@gh', 'https://github.com/search?q=%s');
    assert.ok(customGH && customGH.id);
    assert.strictEqual(customGH.keyword, '@gh');

    // Keyword Routing
    const ghUrl = searchMgr.processInput('@gh electron');
    assert.strictEqual(ghUrl, 'https://github.com/search?q=electron');

    const ddgUrl = searchMgr.processInput('@ddg privacy');
    assert.ok(ddgUrl.startsWith('https://duckduckgo.com/?q=privacy'));

    const googleUrl = searchMgr.processInput('hello world');
    assert.ok(googleUrl.startsWith('https://www.google.com/search?q=hello%20world'));

    // Search History
    const historyList = searchMgr.getSearchHistory();
    assert.ok(historyList.length >= 2);
    searchMgr.deleteSearchHistoryItem('hello world');
    const afterDelHistory = searchMgr.getSearchHistory();
    assert.strictEqual(afterDelHistory.some(h => h.query === 'hello world'), false);

    searchMgr.deleteCustomEngine(customGH.id);
    console.log('   ✔ Advanced Search System: 100% OK');

    // -------------------------------------------------------------------------
    // 7. READING LIST
    // -------------------------------------------------------------------------
    console.log('7. Testing Reading List...');
    const ReadingListManager = require('../modules/reading-list');
    const rlManager = new ReadingListManager(testDir);

    // Add item
    const article1 = rlManager.add({
        url: 'https://blog.chromium.org/2026/nora-performance',
        title: 'Chromium Architecture & Performance',
        notes: 'Important read for web view optimization',
        tags: ['electron', 'chromium']
    });
    assert.ok(article1 && article1.id);
    assert.strictEqual(article1.read, false);

    // List items
    const allArticles = rlManager.getAll();
    assert.strictEqual(allArticles.length, 1);

    // Toggle Read Status
    const toggled = rlManager.toggleStatus(article1.id);
    assert.strictEqual(toggled.read, true);

    const unreadArticles = rlManager.getAll('unread');
    assert.strictEqual(unreadArticles.length, 0);

    const readArticles = rlManager.getAll('read');
    assert.strictEqual(readArticles.length, 1);

    // Search
    const rlSearch = rlManager.search('Chromium');
    assert.strictEqual(rlSearch.length, 1);

    // Remove
    rlManager.remove(article1.id);
    assert.strictEqual(rlManager.getAll().length, 0);
    console.log('   ✔ Reading List: 100% OK');

    // -------------------------------------------------------------------------
    // 8. MEDIA MANAGER
    // -------------------------------------------------------------------------
    console.log('8. Testing Media Manager...');
    const MediaManager = require('../modules/media-manager');
    const mm = new MediaManager();

    mm.registerTab(201, { title: 'YouTube - Lo-Fi Beats', playing: true });
    assert.strictEqual(mm.getActiveMediaTabs().length, 1);

    mm.setMuted(201, true);
    assert.strictEqual(mm.getTabMedia(201).isMuted, true);

    mm.setPlaying(201, false);
    assert.strictEqual(mm.getActiveMediaTabs().length, 0);

    mm.unregisterTab(201);
    assert.strictEqual(mm.getAll().length, 0);
    console.log('   ✔ Media Manager: 100% OK');

    // Clean up temp test directory
    try {
        fs.rmSync(testDir, { recursive: true, force: true });
    } catch (e) {}

    console.log('\n======================================================');
    console.log('   ALL 8 PLAN C ADVANCED MODULES PASSED (100% OK)');
    console.log('======================================================');
}

runPlanCTests().catch(err => {
    console.error('Plan C Test Failure:', err);
    process.exit(1);
});
