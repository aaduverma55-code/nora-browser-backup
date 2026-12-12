
const { app } = require("electron");
const fs = require("fs");
const path = require("path");

class HistoryManager {
    constructor() {
        const userData = (app && typeof app.getPath === 'function')
            ? app.getPath("userData")
            : path.join(process.cwd(), "data");

        this.historyPath = path.join(
            userData,
            "nora-history.json"
        );

        this.history = [];
        this.maxEntries = 10000;

        this.loadHistory();
    }

    // History Load करना
    loadHistory() {
        try {
            if (fs.existsSync(this.historyPath)) {
                const data = JSON.parse(
                    fs.readFileSync(this.historyPath, "utf8")
                );

                this.history = Array.isArray(data)
                    ? data
                    : [];
            }
        } catch (error) {
            console.error("NORA History Load Error:", error);
            this.history = [];
        }
    }

    // नई Website History में जोड़ना
    addEntry(url, title = "Untitled") {
        if (typeof url !== "string" || !url.trim()) {
            return false;
        }

        try {
            const parsedURL = new URL(url);

            if (!["http:", "https:"].includes(parsedURL.protocol)) {
                return false;
            }

            const entry = {
                id: Date.now() + Math.random(),
                url: parsedURL.href,
                title: String(title).slice(0, 500),
                visitTime: new Date().toISOString()
            };

            this.history.unshift(entry);

            if (this.history.length > this.maxEntries) {
                this.history.length = this.maxEntries;
            }

            this.saveHistory();

            return entry;

        } catch (error) {
            console.error("NORA History Add Error:", error);
            return false;
        }
    }

    // सभी History प्राप्त करना
    getAllHistory() {
        return [...this.history];
    }

    // History Search करना
    searchHistory(query) {
        const searchText = String(query || "")
            .toLowerCase()
            .trim();

        if (!searchText) {
            return this.getAllHistory();
        }

        return this.history.filter(entry =>
            entry.title.toLowerCase().includes(searchText) ||
            entry.url.toLowerCase().includes(searchText)
        );
    }

    // एक History Entry Delete करना
    deleteEntry(id) {
        const previousLength = this.history.length;

        this.history = this.history.filter(
            entry => entry.id !== id
        );

        if (this.history.length === previousLength) {
            return false;
        }

        return this.saveHistory();
    }

    // पूरी History Clear करना
    clearHistory() {
        this.history = [];
        return this.saveHistory();
    }

    // History Save करना
    saveHistory() {
        try {
            fs.mkdirSync(
                path.dirname(this.historyPath),
                { recursive: true }
            );

            fs.writeFileSync(
                this.historyPath,
                JSON.stringify(this.history, null, 4),
                "utf8"
            );

            return true;

        } catch (error) {
            console.error("NORA History Save Error:", error);
            return false;
        }
    }

    // History Count
    getHistoryCount() {
        return this.history.length;
    }
}

module.exports = HistoryManager;
