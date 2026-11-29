const { app, session, shell } = require("electron");
const fs = require("fs");
const path = require("path");

const SUSPICIOUS_EXTENSIONS = [
    '.exe', '.msi', '.bat', '.cmd', '.scr', '.vbs', '.js',
    '.ps1', '.jar', '.com', '.pif', '.reg', '.iso'
];

const CATEGORY_MAP = {
    Documents: ['.pdf', '.docx', '.doc', '.txt', '.xlsx', '.pptx', '.csv', '.odt', '.rtf', '.md'],
    Images: ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.tiff'],
    Videos: ['.mp4', '.mkv', '.avi', '.mov', '.webm', '.flv', '.wmv', '.m4v'],
    Audio: ['.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a', '.wma'],
    Archives: ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz'],
    Applications: ['.exe', '.msi', '.bat', '.cmd', '.dmg', '.pkg', '.deb', '.rpm', '.appimage']
};

class DownloadManager {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.historyFile = path.join(this.dataDir, 'nora-downloads.json');
        this.scheduledFile = path.join(this.dataDir, 'nora-scheduled-downloads.json');
        this.downloadPath = (app && typeof app.getPath === 'function')
            ? app.getPath("downloads")
            : path.join(process.cwd(), "downloads");

        this.downloads = new Map();
        this.activeItems = new Map(); // id -> Electron DownloadItem
        this.scheduledDownloads = [];
        this.maxConcurrentDownloads = options.maxConcurrent || 3;
        this.queue = [];
        this.nextId = 1;

        this.setupDownloadFolder();
        this.loadHistory();
        this.loadScheduled();
        this.startScheduler();
    }

    setupDownloadFolder() {
        try {
            fs.mkdirSync(this.downloadPath, { recursive: true });
        } catch (error) {
            console.error("NORA Download Folder Error:", error);
        }
    }

    categorizeFile(filename) {
        const ext = path.extname(filename).toLowerCase();
        for (const [category, extensions] of Object.entries(CATEGORY_MAP)) {
            if (extensions.includes(ext)) return category;
        }
        return 'Other Files';
    }

    loadHistory() {
        try {
            if (fs.existsSync(this.historyFile)) {
                const data = JSON.parse(fs.readFileSync(this.historyFile, 'utf8'));
                if (Array.isArray(data)) {
                    for (const item of data) {
                        if (!item.category) item.category = this.categorizeFile(item.filename);
                        this.downloads.set(item.id, item);
                        if (item.id >= this.nextId) this.nextId = item.id + 1;
                    }
                }
            }
        } catch (e) {}
    }

    saveHistory() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const list = Array.from(this.downloads.values()).map(d => ({
                id: d.id,
                filename: d.filename,
                url: d.url,
                savePath: d.savePath,
                state: d.state,
                category: d.category || this.categorizeFile(d.filename),
                receivedBytes: d.receivedBytes,
                totalBytes: d.totalBytes,
                riskLevel: d.riskLevel,
                riskReason: d.riskReason,
                completedAt: d.completedAt || null,
                mimeType: d.mimeType || ''
            }));
            const tmpFile = `${this.historyFile}.tmp`;
            fs.writeFileSync(tmpFile, JSON.stringify(list.slice(-250), null, 2), 'utf8');
            fs.renameSync(tmpFile, this.historyFile);
        } catch (e) {}
    }

    loadScheduled() {
        try {
            if (fs.existsSync(this.scheduledFile)) {
                const data = JSON.parse(fs.readFileSync(this.scheduledFile, 'utf8'));
                if (Array.isArray(data)) this.scheduledDownloads = data;
            }
        } catch (e) {
            this.scheduledDownloads = [];
        }
    }

    saveScheduled() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmpFile = `${this.scheduledFile}.tmp`;
            fs.writeFileSync(tmpFile, JSON.stringify(this.scheduledDownloads, null, 2), 'utf8');
            fs.renameSync(tmpFile, this.scheduledFile);
        } catch (e) {}
    }

    startScheduler() {
        if (this.schedulerTimer) clearInterval(this.schedulerTimer);
        this.schedulerTimer = setInterval(() => {
            this.checkScheduledDownloads();
        }, 5000);
        if (this.schedulerTimer && typeof this.schedulerTimer.unref === 'function') {
            this.schedulerTimer.unref();
        }
    }

    stopScheduler() {
        if (this.schedulerTimer) {
            clearInterval(this.schedulerTimer);
            this.schedulerTimer = null;
        }
    }

    checkScheduledDownloads() {
        const now = Date.now();
        const due = [];
        this.scheduledDownloads = this.scheduledDownloads.filter(task => {
            const time = new Date(task.scheduledTime).getTime();
            if (time <= now && task.status === 'scheduled') {
                due.push(task);
                return false;
            }
            return true;
        });

        if (due.length > 0) {
            this.saveScheduled();
            due.forEach(task => {
                task.status = 'started';
                const sess = session ? session.defaultSession : null;
                if (sess && typeof sess.downloadURL === 'function') {
                    sess.downloadURL(task.url);
                }
            });
        }
    }

    scheduleDownload({ url, scheduledTime, customFilename = '' }) {
        if (!url) throw new Error('Download URL required');
        const task = {
            id: 'sched_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            url,
            filename: customFilename || path.basename(url) || 'download',
            scheduledTime: new Date(scheduledTime).toISOString(),
            status: 'scheduled',
            createdAt: new Date().toISOString()
        };
        this.scheduledDownloads.push(task);
        this.saveScheduled();
        return task;
    }

    getScheduledDownloads() {
        return this.scheduledDownloads;
    }

    cancelScheduledDownload(id) {
        this.scheduledDownloads = this.scheduledDownloads.filter(t => t.id !== id);
        this.saveScheduled();
        return { success: true };
    }

    setup(targetSession = null) {
        const sess = targetSession || (session ? session.defaultSession : null);
        if (sess && sess.on) {
            sess.on("will-download", (event, item) => {
                this.handleDownload(item);
            });
        }
    }

    inspectRisk(filename) {
        const ext = path.extname(filename).toLowerCase();
        if (SUSPICIOUS_EXTENSIONS.includes(ext)) {
            return {
                riskLevel: 'warning',
                riskReason: `Executable file format (${ext}) can contain scripts or code. Exercise caution when running.`,
                isExecutable: true
            };
        }
        return {
            riskLevel: 'safe',
            riskReason: '',
            isExecutable: false
        };
    }

    resolveDuplicatePath(targetPath) {
        if (!fs.existsSync(targetPath)) return targetPath;
        const dir = path.dirname(targetPath);
        const ext = path.extname(targetPath);
        const base = path.basename(targetPath, ext);

        let counter = 1;
        let newPath = path.join(dir, `${base} (${counter})${ext}`);
        while (fs.existsSync(newPath)) {
            counter++;
            newPath = path.join(dir, `${base} (${counter})${ext}`);
        }
        return newPath;
    }

    handleDownload(item) {
        const id = this.nextId++;
        const rawFilename = path.basename(item.getFilename() || 'download');
        const initialPath = path.join(this.downloadPath, rawFilename);
        const resolvedPath = this.resolveDuplicatePath(initialPath);
        const filename = path.basename(resolvedPath);

        const risk = this.inspectRisk(filename);
        const category = this.categorizeFile(filename);

        const download = {
            id,
            filename,
            url: item.getURL ? item.getURL() : '',
            savePath: resolvedPath,
            state: "progressing",
            category,
            receivedBytes: 0,
            totalBytes: item.getTotalBytes ? item.getTotalBytes() : 0,
            speed: 0,
            eta: 0,
            startTime: Date.now(),
            lastUpdate: Date.now(),
            lastBytes: 0,
            riskLevel: risk.riskLevel,
            riskReason: risk.riskReason,
            isExecutable: risk.isExecutable,
            mimeType: item.getMimeType ? item.getMimeType() : ''
        };

        this.downloads.set(id, download);
        this.activeItems.set(id, item);

        if (typeof item.setSavePath === 'function') {
            item.setSavePath(resolvedPath);
        }

        if (item.on) {
            item.on("updated", (event, state) => {
                download.state = state;
                const now = Date.now();
                const curBytes = item.getReceivedBytes();
                const timeDiff = (now - download.lastUpdate) / 1000;

                if (timeDiff >= 0.5) {
                    const bytesDiff = curBytes - download.lastBytes;
                    download.speed = Math.round(bytesDiff / timeDiff); // bytes/sec
                    if (download.speed > 0 && download.totalBytes > curBytes) {
                        download.eta = Math.round((download.totalBytes - curBytes) / download.speed);
                    }
                    download.lastBytes = curBytes;
                    download.lastUpdate = now;
                }

                download.receivedBytes = curBytes;
                download.totalBytes = item.getTotalBytes();
            });

            item.once("done", (event, state) => {
                download.state = state;
                download.receivedBytes = item.getReceivedBytes();
                download.totalBytes = item.getTotalBytes();
                download.completedAt = new Date().toISOString();
                this.activeItems.delete(id);
                this.saveHistory();
            });
        }

        return download;
    }

    getAllDownloads() {
        return Array.from(this.downloads.values()).reverse();
    }

    getDownload(id) {
        return this.downloads.get(Number(id)) || null;
    }

    getDashboardDownloads(filters = {}) {
        let list = this.getAllDownloads();
        const { status = 'all', category = 'all', query = '' } = filters;

        if (status !== 'all') {
            list = list.filter(d => d.state === status);
        }
        if (category !== 'all') {
            list = list.filter(d => (d.category || '').toLowerCase() === category.toLowerCase());
        }
        if (query) {
            const q = query.toLowerCase().trim();
            list = list.filter(d => d.filename.toLowerCase().includes(q) || d.url.toLowerCase().includes(q));
        }

        return {
            items: list,
            activeCount: list.filter(d => d.state === 'progressing').length,
            completedCount: list.filter(d => d.state === 'completed').length,
            scheduledCount: this.scheduledDownloads.length,
            categories: Object.keys(CATEGORY_MAP)
        };
    }

    retryDownload(id, targetSession = null) {
        const download = this.getDownload(id);
        if (!download || !download.url) return false;

        const sess = targetSession || (session ? session.defaultSession : null);
        if (sess && typeof sess.downloadURL === 'function') {
            sess.downloadURL(download.url);
            return true;
        }
        return false;
    }

    pauseDownload(id) {
        const item = this.activeItems.get(Number(id));
        const download = this.downloads.get(Number(id));
        if (item && typeof item.pause === 'function') {
            item.pause();
            if (download) download.state = 'paused';
            return true;
        }
        return false;
    }

    resumeDownload(id) {
        const item = this.activeItems.get(Number(id));
        const download = this.downloads.get(Number(id));
        if (item && typeof item.resume === 'function') {
            if (typeof item.canResume === 'function' && !item.canResume()) return false;
            item.resume();
            if (download) download.state = 'progressing';
            return true;
        }
        return false;
    }

    cancelDownload(id) {
        const item = this.activeItems.get(Number(id));
        const download = this.downloads.get(Number(id));
        if (item && typeof item.cancel === 'function') {
            item.cancel();
            if (download) download.state = 'cancelled';
            this.activeItems.delete(Number(id));
            this.saveHistory();
            return true;
        }
        if (download && download.state === 'progressing') {
            download.state = 'cancelled';
            this.saveHistory();
            return true;
        }
        return false;
    }

    openDownloadFolder() {
        return shell.openPath(this.downloadPath);
    }

    showInFolder(id) {
        const download = this.downloads.get(Number(id));
        if (download && fs.existsSync(download.savePath)) {
            shell.showItemInFolder(download.savePath);
            return true;
        }
        return false;
    }

    async openDownloadedFile(id) {
        const download = this.downloads.get(Number(id));
        if (!download || download.state !== "completed") return false;
        if (!fs.existsSync(download.savePath)) return false;
        return shell.openPath(download.savePath);
    }

    setDownloadPath(newPath) {
        if (typeof newPath !== "string" || !path.isAbsolute(newPath)) return false;
        try {
            fs.mkdirSync(newPath, { recursive: true });
            this.downloadPath = newPath;
            return true;
        } catch (error) {
            console.error("NORA Download Path Error:", error);
            return false;
        }
    }

    clearDownloadHistory() {
        this.downloads.clear();
        this.saveHistory();
        return true;
    }
}

module.exports = DownloadManager;
