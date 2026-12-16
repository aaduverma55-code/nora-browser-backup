/**
 * NORA Browser - Standalone Windows Package Builder
 * Bundles the real Electron runtime (NORA Browser.exe) alongside resources/app
 * with zero hardcoded drive paths and zero personal secrets/profiles.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const ELECTRON_DIST = path.join(ROOT_DIR, 'node_modules', 'electron', 'dist');
const DIST_DIR = path.join(ROOT_DIR, 'dist', 'NORA-Browser-Standalone-win-x64');
const APP_DIR = path.join(DIST_DIR, 'resources', 'app');

const EXCLUDED_DATA_FILES = new Set([
    'nora-auth.json',
    'nora-vault.enc',
    'nora-history.json',
    'nora-search-history.json',
    'nora-crash-recovery.json',
    'nora-notes.json',
    'nora-bookmarks.json',
    'nora-settings.json',
    'nora-extensions.json',
    'nora-quicknote.txt',
    'vpn-auth.json',
    'nora-vpn.json'
]);

function copyDirClean(src, dest, skipRelPaths = new Set(), relBase = '') {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (skipRelPaths.has(rel)) continue;
        const sPath = path.join(src, entry.name);
        const dPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDirClean(sPath, dPath, skipRelPaths, rel);
        } else {
            fs.copyFileSync(sPath, dPath);
        }
    }
}

function collectProdDeps(pkgJsonPath) {
    const rootPkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    const topDeps = Object.keys(rootPkg.dependencies || {});
    const collected = new Map(); // pkgName -> sourceDir

    const resolvePkg = (pkgName, searchFromDir) => {
        if (collected.has(pkgName)) return;
        const candidates = [
            path.join(searchFromDir, 'node_modules', pkgName),
            path.join(ROOT_DIR, 'node_modules', pkgName)
        ];
        let foundDir = null;
        for (const c of candidates) {
            if (fs.existsSync(path.join(c, 'package.json'))) {
                foundDir = c;
                break;
            }
        }
        if (!foundDir) {
            throw new Error(`Missing production dependency "${pkgName}" from ${searchFromDir}`);
        }
        collected.set(pkgName, foundDir);
        const depPkg = JSON.parse(fs.readFileSync(path.join(foundDir, 'package.json'), 'utf8'));
        for (const subDep of Object.keys(depPkg.dependencies || {})) {
            resolvePkg(subDep, foundDir);
        }
    };

    for (const dep of topDeps) {
        resolvePkg(dep, ROOT_DIR);
    }
    return collected;
}

function sanitizeJsonConfig() {
    const appDataDir = path.join(APP_DIR, 'data');
    fs.mkdirSync(appDataDir, { recursive: true });
    fs.writeFileSync(path.join(appDataDir, 'standalone.lock'), 'NORA_STANDALONE=1\n', 'utf8');

    const aiSrc = path.join(ROOT_DIR, 'data', 'nora-ai.json');
    if (fs.existsSync(aiSrc)) {
        const aiCfg = JSON.parse(fs.readFileSync(aiSrc, 'utf8'));
        if (typeof aiCfg.AI_API_KEY === 'string') {
            aiCfg.AI_API_KEY = 'PASTE_YOUR_API_KEY_HERE';
        }
        if (Array.isArray(aiCfg.providers)) {
            aiCfg.providers = aiCfg.providers.map((p) => ({
                ...p,
                apiKey: 'PASTE_YOUR_API_KEY_HERE'
            }));
        }
        aiCfg.apiKeys = [];
        if (typeof aiCfg.sarvamApiKey === 'string') {
            aiCfg.sarvamApiKey = 'PASTE_YOUR_SARVAM_API_KEY_HERE';
        }
        fs.writeFileSync(path.join(appDataDir, 'nora-ai.json'), JSON.stringify(aiCfg, null, 2), 'utf8');
    }

    const vpnSrc = path.join(ROOT_DIR, 'data', 'vpn-config.json');
    if (fs.existsSync(vpnSrc)) {
        const vpnCfg = JSON.parse(fs.readFileSync(vpnSrc, 'utf8'));
        vpnCfg.apiKey = '';
        fs.writeFileSync(path.join(appDataDir, 'vpn-config.json'), JSON.stringify(vpnCfg, null, 2), 'utf8');
    }
}

function build() {
    if (!fs.existsSync(path.join(ELECTRON_DIST, 'electron.exe'))) {
        throw new Error(`Electron dist runtime not found at ${ELECTRON_DIST}`);
    }

    console.log('1. Cleaning output directory:', DIST_DIR);
    fs.rmSync(DIST_DIR, { recursive: true, force: true });
    fs.mkdirSync(DIST_DIR, { recursive: true });

    console.log('2. Copying Electron Windows x64 runtime...');
    copyDirClean(ELECTRON_DIST, DIST_DIR);

    const oldExe = path.join(DIST_DIR, 'electron.exe');
    const newExe = path.join(DIST_DIR, 'NORA Browser.exe');
    fs.renameSync(oldExe, newExe);

    const defaultAsar = path.join(DIST_DIR, 'resources', 'default_app.asar');
    if (fs.existsSync(defaultAsar)) {
        fs.rmSync(defaultAsar, { force: true });
    }

    console.log('3. Copying NORA Browser application bundle into resources/app...');
    fs.mkdirSync(APP_DIR, { recursive: true });

    const dirsToCopy = [
        { name: 'modules', skip: new Set() },
        { name: 'pages', skip: new Set() },
        { name: 'css', skip: new Set() },
        { name: 'assets', skip: new Set() },
        { name: 'piper', skip: new Set() },
        { name: 'vpn-backend', skip: new Set(['data/db.json']) }
    ];

    for (const item of dirsToCopy) {
        const src = path.join(ROOT_DIR, item.name);
        if (fs.existsSync(src)) {
            copyDirClean(src, path.join(APP_DIR, item.name), item.skip);
            console.log(`   + ${item.name}/`);
        }
    }

    const filesToCopy = ['main.js', 'preload.js', 'renderer.js', 'index.html', 'style.css'];
    for (const file of filesToCopy) {
        const src = path.join(ROOT_DIR, file);
        if (fs.existsSync(src)) {
            fs.copyFileSync(src, path.join(APP_DIR, file));
            console.log(`   + ${file}`);
        }
    }

    const pkgSrc = path.join(ROOT_DIR, 'package.json');
    if (fs.existsSync(pkgSrc)) {
        const pkgJson = JSON.parse(fs.readFileSync(pkgSrc, 'utf8'));
        pkgJson.noraBuildTime = new Date().toISOString();
        pkgJson.noraReleaseRepo = 'aaduverma55-code/nora-browser-backup';
        fs.writeFileSync(path.join(APP_DIR, 'package.json'), JSON.stringify(pkgJson, null, 2), 'utf8');
        console.log('   + package.json (with noraBuildTime)');
    }

    console.log('4. Bundling production node_modules dependencies...');
    const prodDeps = collectProdDeps(path.join(ROOT_DIR, 'package.json'));
    const appNodeModules = path.join(APP_DIR, 'node_modules');
    fs.mkdirSync(appNodeModules, { recursive: true });
    for (const [pkgName, pkgSrc] of prodDeps.entries()) {
        copyDirClean(pkgSrc, path.join(appNodeModules, pkgName), new Set(['.bin']));
    }
    console.log(`   + ${prodDeps.size} production packages copied`);

    console.log('5. Writing sanitized default data/ (excluding secrets & personal profiles)...');
    sanitizeJsonConfig();

    // Double-check no excluded files or .env slipped into resources/app
    for (const forbidden of [...EXCLUDED_DATA_FILES, '.env']) {
        const checkData = path.join(APP_DIR, 'data', forbidden);
        const checkRoot = path.join(APP_DIR, forbidden);
        if (fs.existsSync(checkData)) fs.rmSync(checkData, { force: true });
        if (fs.existsSync(checkRoot)) fs.rmSync(checkRoot, { force: true });
    }

    const readme = `NORA Browser v1.0.0 — Standalone Windows (x64)
=================================================
How to run:
1. Extract the entire folder anywhere on your Windows 10/11 (64-bit) PC.
2. Double-click "NORA Browser.exe".

Notes:
- All browser profiles, history, cache, and temp data are stored cleanly inside the "pendrive-store" folder next to NORA Browser.exe.
- To enable AI chat/voice API keys, open Settings or add your local "data/nora-auth.json" inside "pendrive-store/data/".
`;
    fs.writeFileSync(path.join(DIST_DIR, 'README.txt'), readme, 'utf8');

    console.log(`\nStandalone package built successfully at:\n  ${DIST_DIR}\n`);
}

build();
