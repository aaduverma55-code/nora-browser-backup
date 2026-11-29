const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('Testing Firefox Upgrades Integration...');

// 1. Verify index.html contains all new UI components
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
assert(html.includes('id="btn-reader-mode"'), 'Missing #btn-reader-mode in index.html');
assert(html.includes('id="reader-mode-overlay"'), 'Missing #reader-mode-overlay in index.html');
assert(html.includes('data-action="pip"'), 'Missing pip action in tab context menu');
assert(html.includes('id="ssl-site-perms"'), 'Missing #ssl-site-perms in ssl cert popup');
assert(html.includes('btn-perm-camera'), 'Missing camera perm toggle');
console.log('✔ index.html verification passed');

// 2. Verify style.css contains styling for reader mode and site perms
const css = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8');
assert(css.includes('.reader-mode-overlay'), 'Missing .reader-mode-overlay in style.css');
assert(css.includes('.sec-perm-list'), 'Missing .sec-perm-list in style.css');
assert(css.includes('.btn-perm-toggle'), 'Missing .btn-perm-toggle in style.css');
console.log('✔ style.css verification passed');

// 3. Verify preload.js exposes necessary APIs
const preload = fs.readFileSync(path.join(__dirname, '../preload.js'), 'utf8');
assert(preload.includes('extractReaderContent:'), 'Missing extractReaderContent in preload.js');
assert(preload.includes('togglePiP:'), 'Missing togglePiP in preload.js');
assert(preload.includes('getOriginPermission:'), 'Missing getOriginPermission in preload.js');
assert(preload.includes('setOriginPermission:'), 'Missing setOriginPermission in preload.js');
console.log('✔ preload.js verification passed');

// 4. Verify duplicate bookmark prevention in BookmarkManager
const BookmarkManager = require('../modules/bookmarks');
const bm = new BookmarkManager();
const bm1 = bm.addBookmark('https://developer.mozilla.org', 'MDN Docs');
assert(bm1, 'First bookmark should be added');
const bm2 = bm.addBookmark('https://developer.mozilla.org', 'MDN Web Docs Updated');
assert(bm2 && bm2.isDuplicate === true, 'Duplicate bookmark should be detected with isDuplicate flag');
assert.strictEqual(bm2.title, 'MDN Web Docs Updated', 'Duplicate bookmark title should be updated');
console.log('✔ Duplicate bookmark prevention passed');

// 5. Verify Enhanced Tracking Protection (ETP) additions
const PrivacyManager = require('../modules/privacy-manager');
const pm = new PrivacyManager();
const stats = pm.getStats();
console.log('ETP Trackers loaded:', stats.totalTrackersInDatabase);
assert(stats.totalTrackersInDatabase > 75, 'ETP tracker database should have expanded list');
assert(pm.isTracker('https://fullstory.com/rec/page'), 'FullStory should be blocked as session recorder');
assert(pm.isTracker('https://coinhive.com/lib/miner.js'), 'Coinhive should be blocked as cryptominer');
assert(pm.isTracker('https://demdex.net/event'), 'Demdex should be blocked as cross-site tracker');
assert(pm.isTracker('https://px.ads.linkedin.com/collect'), 'LinkedIn tracker should be blocked');
console.log('✔ Enhanced Tracking Protection passed');

// 6. Verify Suspicious / Phishing warning page generation
const SecurityCenter = require('../modules/security-center');
const sec = new SecurityCenter();
const warningHtml = sec.generateWarningPageHtml({
    domain: 'phishing-login-bank.fake',
    reason: 'Detected deceptive domain imitating a legitimate financial service.',
    severity: 'critical'
});
assert(warningHtml.includes('Deceptive Website Warning') || warningHtml.includes('Security Warning'), 'Warning HTML must contain title');
assert(warningHtml.includes('phishing-login-bank.fake'), 'Warning HTML must cite domain');
assert(warningHtml.includes('Go Back to Safety'), 'Warning HTML must contain safe back button');
console.log('✔ Suspicious / Phishing warning page passed');

// 7. Verify Tab Discarding & Memory Reclamation in ViewManager
const ViewManager = require('../modules/view-manager');
assert(typeof ViewManager.prototype.discardView === 'function', 'ViewManager must have discardView');
assert(typeof ViewManager.prototype.extractReaderContent === 'function', 'ViewManager must have extractReaderContent');
assert(typeof ViewManager.prototype.togglePictureInPicture === 'function', 'ViewManager must have togglePictureInPicture');
console.log('✔ ViewManager Firefox methods passed');

console.log('\n====================================');
console.log('ALL FIREFOX UPGRADES VERIFIED (7/7)');
console.log('====================================');
