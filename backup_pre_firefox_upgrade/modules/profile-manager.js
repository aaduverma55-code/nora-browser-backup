/**
 * NORA Browser - Personal Profile Manager
 * Module 7: Personal Profiles
 * Provides genuine multi-profile data isolation, separate partitions, bookmarks, history, and cookies.
 */
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class ProfileManager {
    constructor(settingsManager, bookmarkManager, historyManager, customDataDir = null) {
        this.settingsManager = settingsManager;
        this.bookmarkManager = bookmarkManager;
        this.historyManager = historyManager;

        const baseDir = customDataDir || ((app && typeof app.getPath === 'function')
            ? app.getPath('userData')
            : path.join(process.cwd(), 'data'));

        this.dataDir = baseDir;
        this.profilesFilePath = path.join(baseDir, 'nora-profiles.json');

        this.defaultProfile = {
            id: 'default',
            name: 'Default Profile',
            avatar: 'wolf',
            isDefault: true,
            createdAt: 1700000000000,
            partition: 'persist:profile_default'
        };

        this.profiles = [this.defaultProfile];
        this.activeProfileId = 'default';

        this.loadProfiles();
    }

    loadProfiles() {
        try {
            if (fs.existsSync(this.profilesFilePath)) {
                const data = JSON.parse(fs.readFileSync(this.profilesFilePath, 'utf8'));
                if (Array.isArray(data) && data.length > 0) {
                    this.profiles = data;
                }
            } else {
                this.saveProfiles();
            }

            // Restore active profile from settings
            const savedActive = this.settingsManager.get('activeProfileId');
            if (savedActive && this.profiles.some(p => p.id === savedActive)) {
                this.activeProfileId = savedActive;
            } else {
                this.activeProfileId = 'default';
            }

            this.applyProfileIsolation(this.activeProfileId);
        } catch (e) {
            console.error('NORA ProfileManager load error:', e);
            this.profiles = [this.defaultProfile];
            this.activeProfileId = 'default';
        }
    }

    saveProfiles() {
        try {
            fs.mkdirSync(this.dataDir, { recursive: true });
            fs.writeFileSync(
                this.profilesFilePath,
                JSON.stringify(this.profiles, null, 4),
                'utf8'
            );
            return true;
        } catch (e) {
            console.error('NORA ProfileManager save error:', e);
            return false;
        }
    }

    getAllProfiles() {
        return structuredClone(this.profiles);
    }

    getActiveProfile() {
        return this.profiles.find(p => p.id === this.activeProfileId) || this.profiles[0];
    }

    getPartition(profileId = this.activeProfileId) {
        return `persist:profile_${profileId}`;
    }

    createProfile(name, avatar = 'wolf') {
        if (!name || !String(name).trim()) {
            throw new Error('Profile name is required');
        }

        const cleanName = String(name).trim();
        const id = 'prof_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4);

        const newProfile = {
            id,
            name: cleanName,
            avatar: avatar || 'wolf',
            isDefault: false,
            createdAt: Date.now(),
            partition: this.getPartition(id)
        };

        this.profiles.push(newProfile);
        this.saveProfiles();

        return newProfile;
    }

    updateProfile(id, updates = {}) {
        const prof = this.profiles.find(p => p.id === id);
        if (!prof) throw new Error('Profile not found');

        if (updates.name && String(updates.name).trim()) {
            prof.name = String(updates.name).trim();
        }
        if (updates.avatar) {
            prof.avatar = updates.avatar;
        }

        this.saveProfiles();
        return prof;
    }

    deleteProfile(id) {
        if (id === 'default') {
            throw new Error('The default profile cannot be deleted.');
        }

        const idx = this.profiles.findIndex(p => p.id === id);
        if (idx === -1) {
            throw new Error('Profile not found');
        }

        // If deleting active profile, switch to default first
        if (this.activeProfileId === id) {
            this.switchProfile('default');
        }

        this.profiles.splice(idx, 1);
        this.saveProfiles();

        // Safely remove partitioned storage files if they exist
        try {
            const bPath = this.getProfileBookmarkPath(id);
            if (fs.existsSync(bPath)) fs.unlinkSync(bPath);
            const hPath = this.getProfileHistoryPath(id);
            if (fs.existsSync(hPath)) fs.unlinkSync(hPath);
        } catch (err) {
            console.warn('Profile data file cleanup notice:', err.message);
        }

        return true;
    }

    getProfileBookmarkPath(id) {
        if (id === 'default') return path.join(this.dataDir, 'nora-bookmarks.json');
        return path.join(this.dataDir, `nora-bookmarks-${id}.json`);
    }

    getProfileHistoryPath(id) {
        if (id === 'default') return path.join(this.dataDir, 'nora-history.json');
        return path.join(this.dataDir, `nora-history-${id}.json`);
    }

    applyProfileIsolation(profileId) {
        this.activeProfileId = profileId;
        this.settingsManager.set('activeProfileId', profileId);

        // Switch BookmarkManager file target
        if (this.bookmarkManager) {
            this.bookmarkManager.bookmarkPath = this.getProfileBookmarkPath(profileId);
            if (typeof this.bookmarkManager.loadBookmarks === 'function') {
                this.bookmarkManager.loadBookmarks();
            }
        }

        // Switch HistoryManager file target
        if (this.historyManager) {
            this.historyManager.historyPath = this.getProfileHistoryPath(profileId);
            if (typeof this.historyManager.loadHistory === 'function') {
                this.historyManager.loadHistory();
            }
        }
    }

    switchProfile(id) {
        const target = this.profiles.find(p => p.id === id);
        if (!target) throw new Error('Target profile not found');

        this.applyProfileIsolation(id);
        return target;
    }

    exportProfile(id) {
        const prof = this.profiles.find(p => p.id === id);
        if (!prof) throw new Error('Profile not found');

        let bookmarks = [];
        let history = [];

        try {
            const bPath = this.getProfileBookmarkPath(id);
            if (fs.existsSync(bPath)) bookmarks = JSON.parse(fs.readFileSync(bPath, 'utf8'));
            const hPath = this.getProfileHistoryPath(id);
            if (fs.existsSync(hPath)) history = JSON.parse(fs.readFileSync(hPath, 'utf8'));
        } catch (e) {
            // Ignore partial read error
        }

        return {
            schemaVersion: '1.0',
            type: 'nora-profile-export',
            exportedAt: new Date().toISOString(),
            profile: prof,
            bookmarks,
            history
        };
    }

    importProfile(importData) {
        let parsed = typeof importData === 'string' ? JSON.parse(importData) : importData;
        if (parsed.type === 'nora-profile-export' && parsed.profile) {
            const profData = parsed.profile;
            const newProf = this.createProfile(profData.name + ' (Imported)', profData.avatar);

            if (Array.isArray(parsed.bookmarks)) {
                fs.writeFileSync(
                    this.getProfileBookmarkPath(newProf.id),
                    JSON.stringify(parsed.bookmarks, null, 4),
                    'utf8'
                );
            }

            if (Array.isArray(parsed.history)) {
                fs.writeFileSync(
                    this.getProfileHistoryPath(newProf.id),
                    JSON.stringify(parsed.history, null, 4),
                    'utf8'
                );
            }

            return newProf;
        }

        throw new Error('Invalid profile import file');
    }
}

module.exports = ProfileManager;
