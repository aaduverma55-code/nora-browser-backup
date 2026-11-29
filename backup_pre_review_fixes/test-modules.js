const assert = require('assert');
const path = require('path');
const fs = require('fs');

console.log('--- NORA Browser Automated Module Tests ---');

// Test 1: Search Manager
console.log('Testing SearchManager...');
const SearchManager = require('../modules/search');
const search = new SearchManager({ searchEngine: 'google' });

assert.strictEqual(search.getSearchEngine(), 'google');
assert.strictEqual(search.processInput('https://github.com'), 'https://github.com/');
assert.strictEqual(search.processInput('github.com'), 'https://github.com');
assert.strictEqual(search.processInput('localhost:3000'), 'https://localhost:3000');
assert.ok(search.processInput('how to code').startsWith('https://www.google.com/search?q='));
console.log('✔ SearchManager: OK');

// Test 2: Tab Manager
console.log('Testing TabManager...');
const TabManager = require('../modules/tabs');
const tabs = new TabManager();

const tab1 = tabs.createTab('https://www.google.com');
assert.strictEqual(tab1.id, 1);
assert.strictEqual(tabs.getActiveTab().id, 1);

const tab2 = tabs.createTab('https://github.com');
assert.strictEqual(tab2.id, 2);
assert.strictEqual(tabs.getActiveTab().id, 2);

tabs.updateTabTitle(1, 'Google');
assert.strictEqual(tabs.getAllTabs()[0].title, 'Google');

tabs.setActiveTab(1);
assert.strictEqual(tabs.getActiveTab().id, 1);

tabs.closeTab(1);
assert.strictEqual(tabs.getAllTabs().length, 1);
assert.strictEqual(tabs.getActiveTab().id, 2);
console.log('✔ TabManager: OK');

// Test 3: Settings Manager
console.log('Testing SettingsManager...');
const SettingsManager = require('../modules/settings');
const settings = new SettingsManager();
assert.strictEqual(settings.get('searchEngine'), 'google');
assert.strictEqual(settings.get('theme'), 'dark');
assert.strictEqual(settings.get('homepage'), 'https://www.google.com');
console.log('✔ SettingsManager: OK');

// Test 4: Bookmark Manager
console.log('Testing BookmarkManager...');
const BookmarkManager = require('../modules/bookmarks');
const bookmarks = new BookmarkManager();
const bm = bookmarks.addBookmark('https://electronjs.org', 'Electron');
assert.ok(bm);
assert.strictEqual(bm.url, 'https://electronjs.org/');
const searchResult = bookmarks.searchBookmarks('Electron');
assert.ok(searchResult.length > 0);
assert.strictEqual(searchResult[0].title, 'Electron');
bookmarks.deleteBookmark(bm.id);
console.log('✔ BookmarkManager: OK');

// Test 5: History Manager
console.log('Testing HistoryManager...');
const HistoryManager = require('../modules/history');
const history = new HistoryManager();
const entry = history.addEntry('https://google.com', 'Google Search');
assert.ok(entry);
assert.strictEqual(entry.title, 'Google Search');
const histResult = history.searchHistory('Google');
assert.ok(histResult.length > 0);
history.deleteEntry(entry.id);
console.log('✔ HistoryManager: OK');

// Test 6: Session Manager
console.log('Testing SessionManager...');
const SessionManager = require('../modules/session-manager');
const session = new SessionManager();
const testTabs = [{ id: 1, url: 'https://test.com', title: 'Test' }];
const saved = session.saveSession(testTabs, 1);
assert.strictEqual(saved, true);
const loaded = session.loadSession();
assert.strictEqual(loaded.tabs.length, 1);
assert.strictEqual(loaded.activeTabId, 1);
session.clearSession();
console.log('✔ SessionManager: OK');

// Test 7: Error Handler
console.log('Testing ErrorHandler...');
const ErrorHandler = require('../modules/error-handler');
const errorHandler = new ErrorHandler();
errorHandler.log('Test error message', 'UnitTest');
const logs = errorHandler.getLogs();
assert.ok(logs.includes('Test error message'));
console.log('✔ ErrorHandler: OK');

console.log('\n===========================================');
console.log(' ALL 7 NORA MODULE TESTS PASSED (100% OK)');
console.log('===========================================');
