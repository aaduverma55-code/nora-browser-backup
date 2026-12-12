
const fs = require("fs");
const path = require("path");
const { app } = require("electron");

class ErrorHandler {
    constructor() {
        const userData = (app && typeof app.getPath === 'function')
            ? app.getPath("userData")
            : path.join(process.cwd(), "data");

        this.logDirectory = path.join(
            userData,
            "logs"
        );

        this.logFile = path.join(
            this.logDirectory,
            "nora-errors.log"
        );

        this.maxLogSize = 5 * 1024 * 1024;

        this.setupLogDirectory();
    }

    // Log Folder बनाना
    setupLogDirectory() {
        try {
            fs.mkdirSync(this.logDirectory, {
                recursive: true
            });
        } catch (error) {
            console.error("NORA Log Folder Error:", error);
        }
    }

    // Error Log करना
    log(error, source = "Application") {
        try {
            const message = error instanceof Error
                ? error.stack || error.message
                : String(error);

            const logEntry = [
                `[${new Date().toISOString()}]`,
                `[${source}]`,
                message,
                "----------------------------------------"
            ].join("\n") + "\n";

            this.rotateLogIfNeeded();

            fs.appendFileSync(
                this.logFile,
                logEntry,
                "utf8"
            );

            console.error(`[NORA ${source}]:`, message);

        } catch (logError) {
            console.error("NORA Logging Failed:", logError);
        }
    }

    // Log File Size Control
    rotateLogIfNeeded() {
        try {
            if (!fs.existsSync(this.logFile)) {
                return;
            }

            const stats = fs.statSync(this.logFile);

            if (stats.size >= this.maxLogSize) {
                const backupFile = this.logFile + ".old";

                if (fs.existsSync(backupFile)) {
                    fs.unlinkSync(backupFile);
                }

                fs.renameSync(this.logFile, backupFile);
            }
        } catch (error) {
            console.error("NORA Log Rotation Error:", error);
        }
    }

    // Error Handler Setup
    setupGlobalHandlers() {
        process.on("uncaughtException", (error) => {
            this.log(error, "Uncaught Exception");
        });

        process.on("unhandledRejection", (reason) => {
            this.log(reason, "Unhandled Rejection");
        });
    }

    // Renderer Process Error
    handleRendererError(event, details) {
        this.log(
            JSON.stringify(details, null, 2),
            "Renderer Error"
        );
    }

    // Error Log पढ़ना
    getLogs() {
        try {
            if (!fs.existsSync(this.logFile)) {
                return "";
            }

            return fs.readFileSync(this.logFile, "utf8");
        } catch (error) {
            this.log(error, "Read Logs");
            return "";
        }
    }

    // Error Logs Clear करना
    clearLogs() {
        try {
            if (fs.existsSync(this.logFile)) {
                fs.unlinkSync(this.logFile);
            }

            return true;
        } catch (error) {
            this.log(error, "Clear Logs");
            return false;
        }
    }
}

module.exports = ErrorHandler;
