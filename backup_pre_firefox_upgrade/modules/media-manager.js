// =============================================================================
// NORA BROWSER — MEDIA CONTROLLER & AUDIO DETECTOR
// modules/media-manager.js — Plan C Media Experience & Tab Audio Controls
// =============================================================================

class MediaManager {
    constructor(tabManager = null, viewManager = null) {
        this.tabManager = tabManager;
        this.viewManager = viewManager;
        this.activeMedia = new Map(); // tabId -> { title, artist, domain, playing: boolean, audible: boolean, muted: boolean }
    }

    setManagers(tabManager, viewManager) {
        this.tabManager = tabManager;
        this.viewManager = viewManager;
    }

    // Set Audio Muted
    setTabMuted(tabId, isMuted) {
        if (this.viewManager) {
            return this.viewManager.setAudioMuted(tabId, isMuted);
        }
        if (this.tabManager) {
            return this.tabManager.setTabMuted(tabId, isMuted);
        }
        return false;
    }

    toggleTabMute(tabId) {
        if (!this.tabManager) return false;
        const tab = this.tabManager.getTab(tabId);
        if (!tab) return false;
        const nextState = !tab.muted;
        return this.setTabMuted(tabId, nextState);
    }

    // Picture-in-Picture
    async togglePictureInPicture(tabId) {
        if (!this.viewManager) return { success: false, reason: "ViewManager not initialized" };
        return await this.viewManager.togglePictureInPicture(tabId);
    }

    // Media State
    updateMediaState(tabId, state = {}) {
        const existing = this.activeMedia.get(tabId) || {};
        this.activeMedia.set(tabId, { ...existing, ...state, lastUpdated: Date.now() });
    }

    registerTab(tabId, info = {}) {
        this.updateMediaState(tabId, info);
    }

    unregisterTab(tabId) {
        this.removeMediaState(tabId);
    }

    setMuted(tabId, isMuted) {
        this.updateMediaState(tabId, { isMuted: Boolean(isMuted), muted: Boolean(isMuted) });
        this.setTabMuted(tabId, isMuted);
    }

    setPlaying(tabId, isPlaying) {
        this.updateMediaState(tabId, { playing: Boolean(isPlaying) });
    }

    setPip(tabId, isPip) {
        this.updateMediaState(tabId, { isPip: Boolean(isPip) });
    }

    getTabMedia(tabId) {
        return this.activeMedia.get(tabId) || null;
    }

    removeMediaState(tabId) {
        this.activeMedia.delete(tabId);
    }

    getAllActiveMedia() {
        return Array.from(this.activeMedia.entries()).map(([tabId, data]) => ({
            tabId,
            ...data
        }));
    }

    getAll() {
        return this.getAllActiveMedia();
    }

    getActiveMediaTabs() {
        return this.getAllActiveMedia().filter(m => m.playing || m.audible);
    }
}

module.exports = MediaManager;
