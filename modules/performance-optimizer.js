/**
 * NORA Browser - Performance Optimizer (Plan E)
 * Hardware-Tuned Performance & Low-End PC Optimization:
 * - Cold startup time measurement & benchmarking (milliseconds to interactive)
 * - Memory Saver Mode (automatic idle background tab discarding)
 * - Low-end hardware profile tuning (8 GB RAM / older Intel processors)
 * - Memory leak prevention & host cache trimming
 * - Resource consumption metrics and background throttle controls
 */

const { session } = require('electron');
const path = require('path');
const fs = require('fs');

class PerformanceOptimizer {
    constructor(options = {}) {
        this.dataDir = options.dataDir || path.join(__dirname, '../data');
        this.configFile = path.join(this.dataDir, 'nora-performance-config.json');

        this.startTime = Date.now();
        this.startupMetrics = {
            processStart: this.startTime,
            windowReady: null,
            viewReady: null,
            totalStartupMs: 0
        };

        this.tabManager = options.tabManager || null;
        this.settingsManager = options.settingsManager || null;
        this.viewManager = options.viewManager || null;

        this.config = {
            memorySaverEnabled: true,
            tabDiscardTimeoutMinutes: 30, // Discard background tabs inactive for 30 min
            lowSpecMode: false, // Aggressive memory reduction for 8GB or lower RAM
            hardwareAcceleration: true,
            maxCachedBytes: 100 * 1024 * 1024 // 100 MB cache limit
        };

        this.loadConfig();
        this.startMemorySaverMonitor();
    }

    loadConfig() {
        try {
            if (fs.existsSync(this.configFile)) {
                const data = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
                this.config = { ...this.config, ...data };
            }
        } catch (e) {}
    }

    saveConfig() {
        try {
            if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });
            const tmpFile = `${this.configFile}.tmp`;
            fs.writeFileSync(tmpFile, JSON.stringify(this.config, null, 2), 'utf8');
            fs.renameSync(tmpFile, this.configFile);
        } catch (e) {}
    }

    /**
     * Mark startup milestones
     */
    markWindowReady() {
        this.startupMetrics.windowReady = Date.now();
    }

    markViewReady() {
        this.startupMetrics.viewReady = Date.now();
        this.startupMetrics.totalStartupMs = this.startupMetrics.viewReady - this.startupMetrics.processStart;
        return this.startupMetrics.totalStartupMs;
    }

    getStartupBenchmark() {
        return {
            totalStartupMs: this.startupMetrics.totalStartupMs || (Date.now() - this.startTime),
            processUptimeSeconds: process.uptime().toFixed(2),
            timestamp: new Date().toISOString(),
            status: (this.startupMetrics.totalStartupMs || 0) < 1500 ? 'FAST' : 'NORMAL'
        };
    }

    /**
     * Periodic background tab evaluation for memory reclamation
     */
    startMemorySaverMonitor() {
        if (this.memorySaverTimer) clearInterval(this.memorySaverTimer);
        this.memorySaverTimer = setInterval(() => {
            this.evaluateTabsForMemorySaver();
        }, 60000); // Check every minute
        if (this.memorySaverTimer && typeof this.memorySaverTimer.unref === 'function') {
            this.memorySaverTimer.unref();
        }
    }

    stopMemorySaverMonitor() {
        if (this.memorySaverTimer) {
            clearInterval(this.memorySaverTimer);
            this.memorySaverTimer = null;
        }
    }

    evaluateTabsForMemorySaver() {
        if (!this.config.memorySaverEnabled || !this.tabManager) return 0;

        const now = Date.now();
        const timeoutMs = (this.config.tabDiscardTimeoutMinutes || 30) * 60 * 1000;
        let discardedCount = 0;

        const allTabs = this.tabManager.getAllTabs ? this.tabManager.getAllTabs() : [];
        const activeTab = this.tabManager.getActiveTab ? this.tabManager.getActiveTab() : null;

        for (const tab of allTabs) {
            // Never discard active, pinned, or locked tabs
            if (activeTab && tab.id === activeTab.id) continue;
            if (tab.pinned || tab.locked || tab.discarded) continue;

            const lastAccessed = tab.lastAccessed || tab.createdAt ? new Date(tab.lastAccessed || tab.createdAt).getTime() : now;
            if (now - lastAccessed >= timeoutMs) {
                if (this.viewManager && typeof this.viewManager.discardView === 'function') {
                    const ok = this.viewManager.discardView(tab.id);
                    if (ok) discardedCount++;
                } else if (typeof this.tabManager.discardTab === 'function') {
                    const ok = this.tabManager.discardTab(tab.id);
                    if (ok) discardedCount++;
                }
            }
        }

        return discardedCount;
    }

    /**
     * Memory trim & Cache optimization
     */
    async trimMemory() {
        const sess = session ? session.defaultSession : null;
        if (sess) {
            try {
                if (typeof sess.clearHostResolverCache === 'function') {
                    await sess.clearHostResolverCache();
                }
            } catch (e) {}
        }

        if (global.gc && typeof global.gc === 'function') {
            try { global.gc(); } catch (e) {}
        }

        return {
            success: true,
            timestamp: new Date().toISOString()
        };
    }

    updateConfig(newConfig = {}) {
        this.config = { ...this.config, ...newConfig };
        this.saveConfig();
        return this.config;
    }

    getConfig() {
        return this.config;
    }
}

module.exports = PerformanceOptimizer;
