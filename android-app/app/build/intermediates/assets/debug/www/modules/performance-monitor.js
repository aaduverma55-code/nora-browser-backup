/**
 * NORA Browser - Performance Monitor (Plan D)
 * Comprehensive Real-Time Browser Performance & Diagnostics:
 * - Real RAM & CPU metrics using Electron's `app.getAppMetrics()`
 * - Process-level metrics mapped to main, GPU, utilities, and individual tabs
 * - Tab resource tracking via `webContents.getOSProcessId()`
 * - Storage usage calculation across cache, profiles, and data directories
 * - Crash and error log inspection and clearing
 * - Performance health diagnostics and memory load classification
 */

const { app } = require('electron');
const path = require('path');
const fs = require('fs');

class PerformanceMonitor {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.logFile = path.join(this.dataDir, 'logs/nora-errors.log');
        this.crashes = [];
        this.networkStats = {
            totalRequests: 0,
            bytesTransferred: 0,
            startedAt: Date.now()
        };
    }

    recordCrash(details = {}) {
        const crash = {
            id: 'crash_' + Date.now(),
            timestamp: new Date().toISOString(),
            ...details
        };
        this.crashes.push(crash);
        return crash;
    }

    recordNetworkActivity(bytes = 0) {
        this.networkStats.totalRequests++;
        this.networkStats.bytesTransferred += (bytes || 0);
    }

    /**
     * Get Real-Time System & Process Metrics
     * @param {Map<string, Object>} tabsMap - optional map of tabId to view instance
     */
    async getMetrics(viewManager = null) {
        let appMetrics = [];
        if (app && typeof app.getAppMetrics === 'function') {
            appMetrics = app.getAppMetrics();
        }

        // Process memory info for main process
        let mainMem = { workingSetSize: 0 };
        if (process && typeof process.getProcessMemoryInfo === 'function') {
            try {
                mainMem = await process.getProcessMemoryInfo();
            } catch (e) {}
        }

        let totalWorkingSetKB = 0;
        let totalCpuPercent = 0;
        const processesByType = {};

        for (const proc of appMetrics) {
            totalWorkingSetKB += (proc.memory.workingSetSize || 0);
            totalCpuPercent += (proc.cpu.percentCPUUsage || 0);

            const pType = proc.type || 'Unknown';
            if (!processesByType[pType]) {
                processesByType[pType] = { count: 0, memoryKB: 0, cpuPercent: 0 };
            }
            processesByType[pType].count++;
            processesByType[pType].memoryKB += (proc.memory.workingSetSize || 0);
            processesByType[pType].cpuPercent += (proc.cpu.percentCPUUsage || 0);
        }

        // Tab-level resource mapping
        const tabMetrics = [];
        if (viewManager && typeof viewManager.getAllViews === 'function') {
            const views = viewManager.getAllViews();
            for (const [tabId, view] of views.entries()) {
                if (view && view.webContents) {
                    let pid = null;
                    try {
                        if (typeof view.webContents.getOSProcessId === 'function') {
                            pid = view.webContents.getOSProcessId();
                        }
                    } catch (e) {}

                    const procMetric = pid ? appMetrics.find(m => m.pid === pid) : null;
                    const title = (typeof view.webContents.getTitle === 'function') ? view.webContents.getTitle() : 'Tab';
                    const url = (typeof view.webContents.getURL === 'function') ? view.webContents.getURL() : '';

                    tabMetrics.push({
                        tabId,
                        pid: pid || 'N/A',
                        title: title || 'New Tab',
                        url,
                        memoryMB: procMetric ? (procMetric.memory.workingSetSize / 1024).toFixed(1) : 'Shared/Idle',
                        cpuPercent: procMetric ? procMetric.cpu.percentCPUUsage.toFixed(1) : '0.0',
                        note: procMetric ? 'Measured from OS process' : 'Shared renderer process'
                    });
                }
            }
        }

        const totalMemoryMB = (totalWorkingSetKB / 1024).toFixed(1);
        const cpuUsage = totalCpuPercent.toFixed(1);

        let loadStatus = 'Normal';
        if (totalWorkingSetKB > 1024 * 1024 * 2) loadStatus = 'High'; // > 2 GB
        else if (totalWorkingSetKB > 1024 * 1024) loadStatus = 'Elevated'; // > 1 GB

        return {
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(process.uptime()),
            totalMemoryMB,
            cpuUsagePercent: cpuUsage,
            loadStatus,
            processCount: appMetrics.length || 1,
            processesByType,
            tabs: tabMetrics,
            networkStats: {
                totalRequests: this.networkStats.totalRequests,
                dataTransferredKB: (this.networkStats.bytesTransferred / 1024).toFixed(1),
                activeDurationSeconds: Math.floor((Date.now() - this.networkStats.startedAt) / 1000)
            }
        };
    }

    /**
     * Calculate disk storage usage of browser data directory
     */
    getStorageUsage() {
        const calculateDirSize = (dirPath) => {
            let total = 0;
            if (!fs.existsSync(dirPath)) return total;
            try {
                const entries = fs.readdirSync(dirPath, { withFileTypes: true });
                for (const entry of entries) {
                    const full = path.join(dirPath, entry.name);
                    if (entry.isDirectory()) {
                        total += calculateDirSize(full);
                    } else if (entry.isFile()) {
                        total += fs.statSync(full).size;
                    }
                }
            } catch (e) {}
            return total;
        };

        const dataBytes = calculateDirSize(this.dataDir);
        const logsBytes = calculateDirSize(path.join(this.dataDir, 'logs'));

        return {
            totalDataBytes: dataBytes,
            totalDataMB: (dataBytes / (1024 * 1024)).toFixed(2),
            logsBytes,
            dataDir: this.dataDir
        };
    }

    /**
     * Inspect error logs
     */
    getErrorLogs(limit = 100) {
        if (!fs.existsSync(this.logFile)) return [];
        try {
            const raw = fs.readFileSync(this.logFile, 'utf8');
            const lines = raw.trim().split('\n').filter(Boolean);
            return lines.slice(-limit).map(line => {
                try {
                    return JSON.parse(line);
                } catch (e) {
                    return { message: line, timestamp: new Date().toISOString() };
                }
            }).reverse();
        } catch (e) {
            return [];
        }
    }

    clearErrorLogs() {
        if (fs.existsSync(this.logFile)) {
            try {
                fs.writeFileSync(this.logFile, '', 'utf8');
                return true;
            } catch (e) {
                return false;
            }
        }
        return true;
    }

    getCrashReports() {
        return this.crashes;
    }
}

module.exports = PerformanceMonitor;
