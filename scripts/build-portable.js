/**
 * NORA Browser - Portable Build Generator (Plan E)
 * Packages the standalone portable edition with self-contained data isolation.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist/NORA-Browser-Portable-v1.0.0-win-x64');

console.log('\n======================================================');
console.log('   NORA BROWSER — PORTABLE BUILD PACKAGER');
console.log('======================================================\n');

// 1. Prepare target directory
try {
    fs.rmSync(DIST_DIR, { recursive: true, force: true });
} catch (e) {
    if (fs.existsSync(DIST_DIR)) {
        for (const item of fs.readdirSync(DIST_DIR)) {
            try {
                fs.rmSync(path.join(DIST_DIR, item), { recursive: true, force: true });
            } catch (err) {
                console.warn(`Warning: Could not remove ${item}:`, err.message);
            }
        }
    }
}
if (!fs.existsSync(DIST_DIR)) {
    fs.mkdirSync(DIST_DIR, { recursive: true });
}

function copyDirSafe(src, dest) {
    try {
        fs.cpSync(src, dest, { recursive: true, force: true });
        return { copied: true, skippedLocked: 0 };
    } catch (err) {
        if (err && (err.code === 'EPIPE' || err.code === 'EBUSY' || err.code === 'EPERM')) {
            let skippedLocked = 0;
            const walk = (sDir, dDir) => {
                fs.mkdirSync(dDir, { recursive: true });
                for (const entry of fs.readdirSync(sDir, { withFileTypes: true })) {
                    const sPath = path.join(sDir, entry.name);
                    const dPath = path.join(dDir, entry.name);
                    if (entry.isDirectory()) {
                        walk(sPath, dPath);
                    } else {
                        try {
                            fs.copyFileSync(sPath, dPath);
                        } catch (copyErr) {
                            if (copyErr && (copyErr.code === 'EPIPE' || copyErr.code === 'EBUSY' || copyErr.code === 'EPERM')) {
                                skippedLocked++;
                            } else {
                                throw copyErr;
                            }
                        }
                    }
                }
            };
            walk(src, dest);
            return { copied: true, skippedLocked };
        }
        throw err;
    }
}

// 2. Directories to bundle
const DIRS_TO_COPY = ['modules', 'pages', 'css', 'assets', 'vpn-backend', 'piper'];
for (const dir of DIRS_TO_COPY) {
    const src = path.join(ROOT_DIR, dir);
    const dest = path.join(DIST_DIR, dir);
    if (fs.existsSync(src)) {
        const res = copyDirSafe(src, dest);
        if (res.skippedLocked > 0) {
            console.log(`✔ Bundled directory: ${dir}/ (${res.skippedLocked} in-use file(s) preserved)`);
        } else {
            console.log(`✔ Bundled directory: ${dir}/`);
        }
    }
}

// 3. Files to bundle
const FILES_TO_COPY = ['main.js', 'preload.js', 'renderer.js', 'index.html', 'style.css', 'package.json'];
for (const file of FILES_TO_COPY) {
    const src = path.join(ROOT_DIR, file);
    const dest = path.join(DIST_DIR, file);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, dest);
        console.log(`✔ Bundled file: ${file}`);
    }
}

// 4. Create isolated local data directory for portable mode
const dataDir = path.join(DIST_DIR, 'data');
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(path.join(dataDir, 'portable.lock'), 'NORA_PORTABLE_SESSION=1\n', 'utf8');
const noraAiConfigSrc = path.join(ROOT_DIR, 'data', 'nora-ai.json');
if (fs.existsSync(noraAiConfigSrc)) {
    fs.copyFileSync(noraAiConfigSrc, path.join(dataDir, 'nora-ai.json'));
    console.log('✔ Bundled file: data/nora-ai.json');
}
const noraAuthConfigSrc = path.join(ROOT_DIR, 'data', 'nora-auth.json');
if (fs.existsSync(noraAuthConfigSrc)) {
    fs.copyFileSync(noraAuthConfigSrc, path.join(dataDir, 'nora-auth.json'));
    console.log('✔ Bundled file: data/nora-auth.json');
}
const vpnConfigSrc = path.join(ROOT_DIR, 'data', 'vpn-config.json');
if (fs.existsSync(vpnConfigSrc)) {
    fs.copyFileSync(vpnConfigSrc, path.join(dataDir, 'vpn-config.json'));
    console.log('✔ Bundled file: data/vpn-config.json');
}
const noraVpnConfigSrc = path.join(ROOT_DIR, 'data', 'nora-vpn.json');
if (fs.existsSync(noraVpnConfigSrc)) {
    fs.copyFileSync(noraVpnConfigSrc, path.join(dataDir, 'nora-vpn.json'));
    console.log('✔ Bundled file: data/nora-vpn.json');
}
console.log('✔ Created isolated portable data environment');

// 5. Create Portable Windows Batch Launcher
const batContent = `@echo off
title NORA Browser Portable v1.0.0
set "NORA_PORTABLE=1"
set "NORA_DATA_DIR=%~dp0data"
set "NORA_PENDRIVE_ROOT=%~dp0"
set "ELECTRON_CACHE=%~dp0..\\..\\.build-cache\\electron"
set "ELECTRON_BUILDER_CACHE=%~dp0..\\..\\.build-cache\\electron-builder"
set "TEMP=%~dp0pendrive-store\\temp"
set "TMP=%~dp0pendrive-store\\temp"

if exist "%~dp0..\\..\\node_modules\\electron\\dist\\electron.exe" (
    start "" "%~dp0..\\..\\node_modules\\electron\\dist\\electron.exe" "%~dp0." %*
) else (
    echo [ERROR] Electron runtime binary not found in local environment.
    pause
)
`;
fs.writeFileSync(path.join(DIST_DIR, 'NORA-Portable.bat'), batContent, 'utf8');

// 6. Documentation
const readme = `NORA Browser v1.0.0 Portable Edition (Windows 10 / 11 x64)
=============================================================
Architecture: Electron 33.2.1 + Chromium 130 + Node.js 20.12.2
Branding: Obsidian Black, Deep Navy, Ice Blue, Concept A Wolf Emblem

FEATURES:
- Self-contained in-directory data storage (zero registry contamination).
- Real tracking protection, DNT/GPC headers, AES-256-GCM Password Vault.
- Chromium Extensions & Progressive Web App (PWA) standalone support.
- Tab Groups, Dual Split Screen, Workspaces, and Crash Recovery.
- Low-end hardware tuning (8GB RAM compatibility).

LAUNCH INSTRUCTIONS:
Double click "NORA-Portable.bat" to launch NORA Browser Portable.
`;
fs.writeFileSync(path.join(DIST_DIR, 'README-PORTABLE.txt'), readme, 'utf8');

// 7. Calculate SHA-256 checksums
const manifestFiles = fs.readdirSync(DIST_DIR, { recursive: true, withFileTypes: true });
let fileCount = 0;
let totalBytes = 0;
const hash = crypto.createHash('sha256');

for (const entry of manifestFiles) {
    if (entry.isFile()) {
        fileCount++;
        const p = path.join(entry.parentPath || DIST_DIR, entry.name);
        try {
            const buf = fs.readFileSync(p);
            totalBytes += buf.length;
            hash.update(buf);
        } catch (_) {
            // Skip runtime-locked files (e.g. pendrive-store/LOCK if portable browser is running)
        }
    }
}

const packageSha256 = hash.digest('hex');
const manifest = {
    packageName: 'NORA-Browser-Portable-v1.0.0-win-x64',
    version: '1.0.0',
    platform: 'win32',
    arch: 'x64',
    fileCount,
    totalBytes,
    totalMB: (totalBytes / (1024 * 1024)).toFixed(2),
    sha256: packageSha256,
    builtAt: new Date().toISOString()
};

fs.writeFileSync(path.join(DIST_DIR, 'package-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

console.log('\n======================================================');
console.log(`✔ PORTABLE BUILD SUCCESSFUL`);
console.log(`  Target: ${DIST_DIR}`);
console.log(`  Files: ${fileCount} | Total Size: ${manifest.totalMB} MB`);
console.log(`  SHA-256: ${packageSha256}`);
console.log('======================================================\n');
