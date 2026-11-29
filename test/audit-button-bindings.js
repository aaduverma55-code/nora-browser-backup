const fs = require('fs');
const path = require('path');

const renderer = fs.readFileSync(path.join(__dirname, '../renderer.js'), 'utf8');
const preload = fs.readFileSync(path.join(__dirname, '../preload.js'), 'utf8');

// Find all properties on window.noraAPI called in renderer.js
const apiCalls = new Set();
const apiRegex = /window\.noraAPI\.([a-zA-Z0-9_]+)/g;
let m;
while ((m = apiRegex.exec(renderer)) !== null) {
    apiCalls.add(m[1]);
}

// Find all keys exposed in contextBridge.exposeInMainWorld('noraAPI', { ... })
const exposedKeys = new Set();
const keyRegex = /^\s*([a-zA-Z0-9_]+)\s*:\s*(?:\([^)]*\)|function)/gm;
while ((m = keyRegex.exec(preload)) !== null) {
    exposedKeys.add(m[1]);
}

const trulyMissingInPreload = [];
for (const api of apiCalls) {
    if (!exposedKeys.has(api) && !preload.includes(`${api}:`)) {
        trulyMissingInPreload.push(api);
    }
}

console.log('Truly Missing API methods in preload.js:', trulyMissingInPreload);
