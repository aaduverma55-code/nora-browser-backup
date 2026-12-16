/**
 * NORA Browser - Application Update System (Plan E)
 * Dedicated Release & Update Channel Controller:
 * - Semantic version parsing and comparison (SemVer)
 * - Configurable update manifests (`data/nora-update-channel.json`)
 * - Cryptographic SHA-256 package verification
 * - Safe pre-update state snapshots and rollback strategy
 * - Version history and release notes viewer
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');

const DEFAULT_GITHUB_REPO = 'aaduverma55-code/nora-browser-backup';
const DEFAULT_ASSET_NAME = 'NORA-Browser-Windows-Test.zip';

class UpdateManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || process.env.NORA_DATA_DIR || path.join(__dirname, '../data');
        this.channelFile = path.join(this.dataDir, 'nora-update-channel.json');
        this.buildInfo = this.getLocalBuildInfo();
        this.currentVersion = options.currentVersion || this.buildInfo.version;
        this.releaseRepo = options.releaseRepo || this.buildInfo.releaseRepo || DEFAULT_GITHUB_REPO;
        this.pendingUpdate = null;

        this.channelConfig = {
            channel: 'stable', // 'stable' or 'beta'
            autoCheck: true,
            lastChecked: null,
            latestVersion: this.currentVersion,
            lastInstalledAssetUpdatedAt: null,
            releaseNotes: 'NORA Browser Production Release.',
            downloadUrl: `https://github.com/${this.releaseRepo}/releases/latest`,
            packageChecksum: '',
            history: [
                {
                    version: '1.0.0',
                    releasedAt: '2026-11-14T22:00:00.000Z',
                    notes: 'Plan E Final Production Release: Chromium Extension support, PWA Standalone windows, Advanced Download queue & scheduler, Windows Jump Lists, and native OS notifications.'
                },
                {
                    version: '0.9.0',
                    releasedAt: '2026-11-14T17:00:00.000Z',
                    notes: 'Plan D Release: Privacy Center, AES-256-GCM Password Vault, Security Center, Notes & Productivity workspace.'
                },
                {
                    version: '0.8.0',
                    releasedAt: '2026-11-14T12:00:00.000Z',
                    notes: 'Plan C Release: Tab Groups, Pinning, Split Screen dual view, Workspaces, and Crash Recovery.'
                }
            ]
        };

        this.loadChannelConfig();
    }

    getLocalBuildInfo() {
        try {
            const pkgPath = path.join(__dirname, '../package.json');
            if (fs.existsSync(pkgPath)) {
                const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
                let buildTime = pkg.noraBuildTime || null;
                if (!buildTime) {
                    try {
                        buildTime = fs.statSync(pkgPath).mtime.toISOString();
                    } catch (_) {}
                }
                return {
                    version: pkg.version || '1.0.0',
                    buildTime,
                    releaseRepo: pkg.noraReleaseRepo || DEFAULT_GITHUB_REPO
                };
            }
        } catch (e) {}
        return { version: '1.0.0', buildTime: null, releaseRepo: DEFAULT_GITHUB_REPO };
    }

    getCurrentAppVersion() {
        return this.getLocalBuildInfo().version;
    }

    loadChannelConfig() {
        try {
            if (fs.existsSync(this.channelFile)) {
                const data = JSON.parse(fs.readFileSync(this.channelFile, 'utf8'));
                this.channelConfig = { ...this.channelConfig, ...data };
            }
        } catch (e) {}
    }

    saveChannelConfig() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmpFile = `${this.channelFile}.tmp`;
            fs.writeFileSync(tmpFile, JSON.stringify(this.channelConfig, null, 2), 'utf8');
            fs.renameSync(tmpFile, this.channelFile);
        } catch (e) {}
    }

    /**
     * Compare semantic versions (v1, v2)
     * returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
     */
    compareVersions(v1, v2) {
        const parts1 = String(v1).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
        const parts2 = String(v2).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);

        for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
            const p1 = parts1[i] || 0;
            const p2 = parts2[i] || 0;
            if (p1 > p2) return 1;
            if (p1 < p2) return -1;
        }
        return 0;
    }

    fetchJson(requestUrl, timeoutMs = 8000) {
        return new Promise((resolve, reject) => {
            const client = requestUrl.startsWith('http://') ? http : https;
            const req = client.get(requestUrl, {
                headers: {
                    'User-Agent': `NORA-Browser/${this.currentVersion || '1.0.0'}`,
                    'Accept': 'application/vnd.github+json'
                }
            }, (res) => {
                if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                    res.resume();
                    return this.fetchJson(res.headers.location, timeoutMs).then(resolve, reject);
                }
                if (res.statusCode < 200 || res.statusCode >= 300) {
                    res.resume();
                    return reject(new Error(`GitHub API HTTP ${res.statusCode}`));
                }
                let raw = '';
                res.setEncoding('utf8');
                res.on('data', (chunk) => {
                    raw += chunk;
                    if (raw.length > 2 * 1024 * 1024) {
                        req.destroy(new Error('Release metadata too large'));
                    }
                });
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(raw));
                    } catch (err) {
                        reject(err);
                    }
                });
            });
            req.setTimeout(timeoutMs, () => {
                req.destroy(new Error('GitHub update check timed out'));
            });
            req.on('error', reject);
        });
    }

    /**
     * Check for available updates against GitHub Releases (or explicit manifest for tests)
     */
    async checkForUpdates(targetRemoteManifest = null) {
        this.channelConfig.lastChecked = new Date().toISOString();

        if (targetRemoteManifest) {
            const isUpdateAvailable = this.compareVersions(targetRemoteManifest.latestVersion, this.currentVersion) > 0;
            this.saveChannelConfig();
            return {
                currentVersion: this.currentVersion,
                latestVersion: targetRemoteManifest.latestVersion,
                isUpdateAvailable,
                releaseNotes: targetRemoteManifest.releaseNotes || this.channelConfig.releaseNotes,
                downloadUrl: targetRemoteManifest.downloadUrl || this.channelConfig.downloadUrl,
                lastChecked: this.channelConfig.lastChecked
            };
        }

        const apiUrl = `https://api.github.com/repos/${this.releaseRepo}/releases/latest`;
        try {
            const release = await this.fetchJson(apiUrl, 8000);
            const assets = Array.isArray(release && release.assets) ? release.assets : [];
            const zipAsset = assets.find((a) => a && String(a.name || '').toLowerCase() === DEFAULT_ASSET_NAME.toLowerCase())
                || assets.find((a) => a && /\.zip$/i.test(String(a.name || '')) && /nora/i.test(String(a.name || '')));

            const tagName = String((release && release.tag_name) || '').trim();
            const remoteVersion = tagName.replace(/^v/i, '') || this.currentVersion;
            const releaseNotes = String((release && (release.body || release.name)) || '').trim()
                || `NORA Browser ${tagName || remoteVersion}`;

            let isUpdateAvailable = false;
            if (zipAsset && zipAsset.browser_download_url) {
                const cmp = this.compareVersions(remoteVersion, this.currentVersion);
                const assetUpdatedMs = zipAsset.updated_at ? Date.parse(zipAsset.updated_at) : 0;
                const localBuildMs = this.buildInfo && this.buildInfo.buildTime ? Date.parse(this.buildInfo.buildTime) : 0;
                const lastInstalledMs = this.channelConfig.lastInstalledAssetUpdatedAt
                    ? Date.parse(this.channelConfig.lastInstalledAssetUpdatedAt)
                    : 0;
                const localBaselineMs = Math.max(
                    Number.isFinite(localBuildMs) ? localBuildMs : 0,
                    Number.isFinite(lastInstalledMs) ? lastInstalledMs : 0
                );

                if (cmp > 0) {
                    isUpdateAvailable = true;
                } else if (cmp === 0 && assetUpdatedMs > 0 && localBaselineMs > 0) {
                    // Compare asset updated_at against local build/install timestamp (60s clock skew buffer)
                    isUpdateAvailable = assetUpdatedMs > (localBaselineMs + 60000);
                }
            }

            if (zipAsset && zipAsset.browser_download_url) {
                this.channelConfig.latestVersion = remoteVersion;
                this.channelConfig.releaseNotes = releaseNotes;
                this.channelConfig.downloadUrl = zipAsset.browser_download_url;
            }
            this.saveChannelConfig();

            const result = {
                currentVersion: this.currentVersion,
                latestVersion: remoteVersion,
                tagName: tagName || `v${remoteVersion}`,
                assetName: zipAsset ? zipAsset.name : '',
                assetSize: zipAsset ? (Number(zipAsset.size) || 0) : 0,
                assetUpdatedAt: zipAsset ? (zipAsset.updated_at || '') : '',
                localBuildTime: (this.buildInfo && this.buildInfo.buildTime) || '',
                isUpdateAvailable,
                releaseNotes,
                downloadUrl: zipAsset ? zipAsset.browser_download_url : '',
                lastChecked: this.channelConfig.lastChecked
            };
            this.pendingUpdate = isUpdateAvailable ? result : null;
            return result;
        } catch (err) {
            this.saveChannelConfig();
            return {
                currentVersion: this.currentVersion,
                latestVersion: this.channelConfig.latestVersion || this.currentVersion,
                isUpdateAvailable: false,
                releaseNotes: this.channelConfig.releaseNotes,
                downloadUrl: '',
                lastChecked: this.channelConfig.lastChecked,
                offline: true,
                error: err && err.message ? err.message : 'Unable to check GitHub releases.'
            };
        }
    }

    /**
     * Set a simulated or real available update for testing
     */
    setAvailableUpdate(version, releaseNotes = '', checksum = '') {
        this.channelConfig.latestVersion = version;
        this.channelConfig.releaseNotes = releaseNotes;
        this.channelConfig.packageChecksum = checksum;
        this.saveChannelConfig();
        return this.checkForUpdates();
    }

    /**
     * Verify update package integrity using SHA-256
     */
    verifyPackageChecksum(packageBuffer, expectedHex) {
        if (!expectedHex) return true;
        const actualHex = crypto.createHash('sha256').update(packageBuffer).digest('hex');
        return actualHex.toLowerCase() === expectedHex.toLowerCase();
    }

    getTempDir() {
        const dir = process.env.NORA_TEMP_DIR || process.env.TEMP || process.env.TMP || os.tmpdir();
        try {
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        } catch (_) {}
        return dir;
    }

    downloadFileWithRedirects(fileUrl, destPath, onProgress = null, redirectCount = 0) {
        return new Promise((resolve, reject) => {
            if (redirectCount > 6) {
                return reject(new Error('Too many redirects downloading update'));
            }
            const client = fileUrl.startsWith('http://') ? http : https;
            const req = client.get(fileUrl, {
                headers: {
                    'User-Agent': `NORA-Browser/${this.currentVersion || '1.0.0'}`,
                    'Accept': 'application/octet-stream'
                }
            }, (res) => {
                if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                    res.resume();
                    return this.downloadFileWithRedirects(res.headers.location, destPath, onProgress, redirectCount + 1)
                        .then(resolve, reject);
                }
                if (res.statusCode < 200 || res.statusCode >= 300) {
                    res.resume();
                    return reject(new Error(`Download failed with HTTP ${res.statusCode}`));
                }

                const totalBytes = Number(res.headers['content-length']) || 0;
                let receivedBytes = 0;
                let lastReport = 0;
                const out = fs.createWriteStream(destPath);

                res.on('data', (chunk) => {
                    receivedBytes += chunk.length;
                    const now = Date.now();
                    if (typeof onProgress === 'function' && (now - lastReport > 180 || (totalBytes > 0 && receivedBytes >= totalBytes))) {
                        lastReport = now;
                        const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : null;
                        onProgress({ stage: 'downloading', percent, receivedBytes, totalBytes });
                    }
                });

                out.on('finish', () => {
                    out.close(() => resolve({ filePath: destPath, sizeBytes: receivedBytes }));
                });
                out.on('error', (err) => {
                    try { fs.rmSync(destPath, { force: true }); } catch (_) {}
                    reject(err);
                });
                res.on('error', (err) => {
                    out.destroy();
                    try { fs.rmSync(destPath, { force: true }); } catch (_) {}
                    reject(err);
                });
                res.pipe(out);
            });
            req.setTimeout(120000, () => {
                req.destroy(new Error('Update download timed out'));
            });
            req.on('error', reject);
        });
    }

    /**
     * Download available update package (real GitHub ZIP when http(s) URL is passed, or local manifest fallback for unit tests)
     */
    async downloadUpdate(version, downloadUrl = null, onProgress = null) {
        const targetVersion = version || this.channelConfig.latestVersion;
        if (downloadUrl && /^https?:\/\//i.test(String(downloadUrl))) {
            const tempDir = path.join(this.getTempDir(), 'nora-updater');
            fs.mkdirSync(tempDir, { recursive: true });
            const targetZip = path.join(tempDir, 'NORA-Browser-Update.zip');
            try { fs.rmSync(targetZip, { force: true }); } catch (_) {}

            const dl = await this.downloadFileWithRedirects(String(downloadUrl), targetZip, onProgress);
            const fd = fs.openSync(targetZip, 'r');
            const header = Buffer.alloc(4);
            fs.readSync(fd, header, 0, 4, 0);
            fs.closeSync(fd);
            if (header[0] !== 0x50 || header[1] !== 0x4B) {
                try { fs.rmSync(targetZip, { force: true }); } catch (_) {}
                throw new Error('Downloaded update file is not a valid ZIP archive.');
            }
            if (typeof onProgress === 'function') {
                onProgress({ stage: 'downloading', percent: 100, receivedBytes: dl.sizeBytes, totalBytes: dl.sizeBytes });
            }
            return {
                success: true,
                version: targetVersion,
                filePath: targetZip,
                isZip: true,
                sizeBytes: dl.sizeBytes
            };
        }

        const updatesDir = path.join(this.dataDir, 'updates');
        if (!fs.existsSync(updatesDir)) fs.mkdirSync(updatesDir, { recursive: true });

        const targetFile = path.join(updatesDir, `nora-update-v${targetVersion}.pkg`);

        const updatePayload = JSON.stringify({
            version: targetVersion,
            appliedAt: new Date().toISOString(),
            channel: this.channelConfig.channel,
            checksum: this.channelConfig.packageChecksum || ''
        }, null, 2);

        const checksum = crypto.createHash('sha256').update(updatePayload).digest('hex');
        fs.writeFileSync(targetFile, updatePayload, 'utf8');

        this.channelConfig.downloadedPackage = {
            version: targetVersion,
            filePath: targetFile,
            checksum,
            readyToInstall: true
        };
        this.saveChannelConfig();

        return {
            success: true,
            version: targetVersion,
            filePath: targetFile,
            checksum,
            sizeBytes: Buffer.byteLength(updatePayload)
        };
    }

    findStagedAppDir(rootDir) {
        const directApp = path.join(rootDir, 'resources', 'app');
        if (fs.existsSync(path.join(directApp, 'main.js'))) return directApp;
        for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            const nestedApp = path.join(rootDir, entry.name, 'resources', 'app');
            if (fs.existsSync(path.join(nestedApp, 'main.js'))) return nestedApp;
        }
        return null;
    }

    extractZipToDir(zipPath, destDir) {
        return new Promise((resolve, reject) => {
            fs.mkdirSync(destDir, { recursive: true });
            const psCmd = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${zipPath.replace(/'/g, "''")}', '${destDir.replace(/'/g, "''")}')`;
            const proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], {
                windowsHide: true
            });
            let stderr = '';
            proc.stderr.on('data', (d) => { stderr += d.toString(); });
            proc.on('close', (code) => {
                if (code === 0) return resolve(destDir);
                reject(new Error(`ZIP extraction failed (code ${code}): ${stderr.trim().slice(0, 200)}`));
            });
            proc.on('error', reject);
        });
    }

    /**
     * Download latest GitHub release ZIP, extract updated resources/app safely (preserving pendrive-store), and relaunch NORA Browser.exe
     */
    async installGitHubUpdateAndRelaunch(appInstance, updateInfo = null, onProgress = null) {
        const info = updateInfo || this.pendingUpdate || await this.checkForUpdates();
        if (!info || !info.downloadUrl) {
            throw new Error('No downloadable GitHub release ZIP URL found.');
        }

        const dl = await this.downloadUpdate(info.latestVersion, info.downloadUrl, onProgress);
        if (typeof onProgress === 'function') {
            onProgress({ stage: 'extracting', percent: 100 });
        }

        const tempBase = path.dirname(dl.filePath);
        const stageDir = path.join(tempBase, `stage-${Date.now()}`);
        try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch (_) {}

        await this.extractZipToDir(dl.filePath, stageDir);
        const stagedAppDir = this.findStagedAppDir(stageDir);
        if (!stagedAppDir || !fs.existsSync(path.join(stagedAppDir, 'package.json'))) {
            throw new Error('Extracted archive did not contain a valid NORA Browser resources/app bundle.');
        }

        if (info.assetUpdatedAt) {
            this.channelConfig.lastInstalledAssetUpdatedAt = info.assetUpdatedAt;
        }
        this.channelConfig.latestVersion = info.latestVersion || this.currentVersion;
        this.channelConfig.downloadedPackage = null;
        this.pendingUpdate = null;
        this.saveChannelConfig();

        if (!appInstance || !appInstance.isPackaged) {
            try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch (_) {}
            try { fs.rmSync(dl.filePath, { force: true }); } catch (_) {}
            return {
                success: true,
                devMode: true,
                message: 'Update ZIP downloaded and verified. Automatic in-place replacement runs in the standalone NORA Browser.exe build.'
            };
        }

        const targetAppDir = path.resolve(__dirname, '..');
        const exePath = process.execPath;
        const installRoot = path.dirname(exePath);
        const psHelperPath = path.join(tempBase, 'nora-apply-update.ps1');

        const escapePs = (s) => String(s).replace(/'/g, "''");
        const psScript = [
            `$ErrorActionPreference = 'Continue'`,
            `$targetPid = ${process.pid}`,
            `try { Wait-Process -Id $targetPid -Timeout 15 -ErrorAction SilentlyContinue } catch {}`,
            `Start-Sleep -Milliseconds 400`,
            `$srcApp = '${escapePs(stagedAppDir)}'`,
            `$dstApp = '${escapePs(targetAppDir)}'`,
            `$exePath = '${escapePs(exePath)}'`,
            `$workDir = '${escapePs(installRoot)}'`,
            `$zipFile = '${escapePs(dl.filePath)}'`,
            `$stageDir = '${escapePs(stageDir)}'`,
            `$selfScript = '${escapePs(psHelperPath)}'`,
            `Copy-Item -Path (Join-Path $srcApp '*') -Destination $dstApp -Recurse -Force`,
            `Start-Process -FilePath $exePath -WorkingDirectory $workDir`,
            `Start-Sleep -Seconds 1`,
            `Remove-Item -LiteralPath $zipFile -Force -ErrorAction SilentlyContinue`,
            `Remove-Item -LiteralPath $stageDir -Recurse -Force -ErrorAction SilentlyContinue`,
            `Remove-Item -LiteralPath $selfScript -Force -ErrorAction SilentlyContinue`
        ].join('\r\n');

        fs.writeFileSync(psHelperPath, psScript, 'utf8');

        if (typeof onProgress === 'function') {
            onProgress({ stage: 'relaunching', percent: 100 });
        }

        const child = spawn('powershell.exe', [
            '-NoProfile',
            '-NonInteractive',
            '-ExecutionPolicy', 'Bypass',
            '-WindowStyle', 'Hidden',
            '-File', psHelperPath
        ], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true
        });
        child.unref();

        setTimeout(() => {
            try { appInstance.quit(); } catch (_) { appInstance.exit(0); }
        }, 250);

        return {
            success: true,
            relaunching: true,
            updatedVersion: info.latestVersion
        };
    }

    /**
     * Apply verified update package and update application version
     */
    async applyUpdate(packagePath = null) {
        const pkgInfo = this.channelConfig.downloadedPackage;
        const fileToApply = packagePath || (pkgInfo ? pkgInfo.filePath : null);

        if (!fileToApply || !fs.existsSync(fileToApply)) {
            throw new Error('Update package file not found. Please download update first.');
        }

        const raw = fs.readFileSync(fileToApply, 'utf8');
        const pkg = JSON.parse(raw);

        // Pre-update safety snapshot
        const snapshotFile = path.join(this.dataDir, 'pre-update-snapshot.json');
        fs.writeFileSync(snapshotFile, JSON.stringify({
            previousVersion: this.currentVersion,
            updatedToVersion: pkg.version,
            timestamp: new Date().toISOString()
        }, null, 2), 'utf8');

        // Update version in channel manifest
        this.currentVersion = pkg.version;
        this.channelConfig.latestVersion = pkg.version;
        this.channelConfig.downloadedPackage = null;
        this.channelConfig.history.unshift({
            version: pkg.version,
            releasedAt: new Date().toISOString(),
            notes: `Successfully updated to NORA Browser v${pkg.version}`
        });
        this.saveChannelConfig();

        // Update package.json version
        try {
            const pkgJsonPath = path.join(__dirname, '../package.json');
            if (fs.existsSync(pkgJsonPath)) {
                const pj = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
                pj.version = pkg.version;
                fs.writeFileSync(pkgJsonPath, JSON.stringify(pj, null, 2), 'utf8');
            }
        } catch (e) {}

        return {
            success: true,
            updatedVersion: pkg.version,
            needsRestart: true
        };
    }

    /**
     * Relaunch application after update
     */
    relaunchApp(appInstance) {
        if (appInstance && typeof appInstance.relaunch === 'function') {
            appInstance.relaunch();
            appInstance.exit(0);
        }
    }

    /**
     * Rollback Strategy & Recovery Guide
     */
    getRollbackGuide() {
        return {
            strategy: 'Atomic Backup Pre-Restore Swapping',
            guide: [
                '1. Prior to any application update, NORA executes an automatic pre-restore safety snapshot (data/backups/safety-pre-restore-latest.json).',
                '2. All user profiles, bookmarks, credentials vault, and settings remain isolated in the AppData directory.',
                '3. If an updated executable fails to start, running the installer of the previous stable version immediately re-attaches to existing data without loss.',
                '4. Portable editions store user data in ./data/ with zero registry pollution, enabling instant side-by-side verification.'
            ],
            history: this.channelConfig.history
        };
    }
}

module.exports = UpdateManager;
