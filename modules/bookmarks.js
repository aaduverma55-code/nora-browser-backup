
const { app } = require("electron");
const fs = require("fs");
const path = require("path");

class BookmarkManager {
    constructor() {
        const userData = (app && typeof app.getPath === 'function')
            ? app.getPath("userData")
            : path.join(process.cwd(), "data");

        const pendriveStoreDir = path.resolve(userData, "..");
        const targetFile = path.join(pendriveStoreDir, "bookmarks.json");
        const legacyFile = path.join(userData, "nora-bookmarks.json");

        this.bookmarkPath = targetFile;
        this.bookmarks = [];

        // Migrate legacy nora-bookmarks.json if present
        if (!fs.existsSync(targetFile) && fs.existsSync(legacyFile)) {
            try {
                fs.mkdirSync(path.dirname(targetFile), { recursive: true });
                fs.copyFileSync(legacyFile, targetFile);
            } catch (_) {}
        }

        this.loadBookmarks();

        if (!fs.existsSync(this.bookmarkPath) || this.bookmarks.length === 0) {
            this.bookmarks = [
                { id: 1, title: "Google", url: "https://www.google.com", dateAdded: new Date().toISOString() },
                { id: 2, title: "GitHub", url: "https://github.com", dateAdded: new Date().toISOString() },
                { id: 3, title: "Wikipedia", url: "https://www.wikipedia.org", dateAdded: new Date().toISOString() },
                { id: 4, title: "YouTube", url: "https://www.youtube.com", dateAdded: new Date().toISOString() }
            ];
            this.saveBookmarks();
        }
    }

    // Bookmarks Load करना
    loadBookmarks() {
        try {
            if (fs.existsSync(this.bookmarkPath)) {
                const data = JSON.parse(
                    fs.readFileSync(this.bookmarkPath, "utf8")
                );

                this.bookmarks = Array.isArray(data)
                    ? data
                    : [];
            }
        } catch (error) {
            console.error("NORA Bookmark Load Error:", error);
            this.bookmarks = [];
        }
    }

    // नया Bookmark जोड़ना
    addBookmark(url, title = "Untitled") {
        if (typeof url !== "string" || !url.trim()) {
            return false;
        }

        try {
            const parsedURL = new URL(url);

            if (!["http:", "https:", "nora:"].includes(parsedURL.protocol)) {
                return false;
            }

            const existing = this.bookmarks.find(
                bookmark => bookmark.url === parsedURL.href
            );

            if (existing) {
                if (title && String(title).trim()) {
                    existing.title = String(title).slice(0, 500);
                    this.saveBookmarks();
                }
                return { ...existing, isDuplicate: true };
            }

            const bookmark = {
                id: Date.now() + Math.random(),
                url: parsedURL.href,
                title: String(title).slice(0, 500),
                dateAdded: new Date().toISOString()
            };

            this.bookmarks.push(bookmark);

            return this.saveBookmarks()
                ? bookmark
                : false;

        } catch (error) {
            console.error("NORA Bookmark Add Error:", error);
            return false;
        }
    }

    // सभी Bookmarks प्राप्त करना
    getAllBookmarks() {
        return [...this.bookmarks];
    }

    // Bookmark Search करना
    searchBookmarks(query) {
        const text = String(query || "")
            .toLowerCase()
            .trim();

        if (!text) {
            return this.getAllBookmarks();
        }

        return this.bookmarks.filter(bookmark =>
            bookmark.title.toLowerCase().includes(text) ||
            bookmark.url.toLowerCase().includes(text)
        );
    }

    // Bookmark Delete करना
    deleteBookmark(id) {
        const previousLength = this.bookmarks.length;

        this.bookmarks = this.bookmarks.filter(
            bookmark => bookmark.id !== id
        );

        if (previousLength === this.bookmarks.length) {
            return false;
        }

        return this.saveBookmarks();
    }

    // Bookmark Update करना
    updateBookmark(id, updates = {}) {
        const bookmark = this.bookmarks.find(
            item => item.id === id
        );

        if (!bookmark) {
            return false;
        }

        if (typeof updates.title === "string") {
            bookmark.title = updates.title.slice(0, 500);
        }

        return this.saveBookmarks();
    }

    // Bookmarks Save करना
    saveBookmarks() {
        try {
            fs.mkdirSync(
                path.dirname(this.bookmarkPath),
                { recursive: true }
            );

            fs.writeFileSync(
                this.bookmarkPath,
                JSON.stringify(this.bookmarks, null, 4),
                "utf8"
            );

            return true;

        } catch (error) {
            console.error("NORA Bookmark Save Error:", error);
            return false;
        }
    }

    // सभी Bookmarks Delete करना
    clearBookmarks() {
        this.bookmarks = [];
        return this.saveBookmarks();
    }

    // Total Bookmarks
    getBookmarkCount() {
        return this.bookmarks.length;
    }
}

module.exports = BookmarkManager;
