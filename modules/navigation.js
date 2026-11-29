
class NavigationManager {
    constructor(target, searchManager, securityCenter = null) {
        // target can be a ViewManager or a single WebContents
        if (target && typeof target.getActiveWebContents === 'function') {
            this.viewManager = target;
            this.webContents = null;
        } else {
            this.viewManager = null;
            this.webContents = target;
        }
        this.searchManager = searchManager;
        this.securityCenter = securityCenter;
    }

    getWebContents() {
        if (this.viewManager) {
            if (typeof this.viewManager.getFocusedSplitWebContents === 'function') {
                return this.viewManager.getFocusedSplitWebContents();
            }
            return this.viewManager.getActiveWebContents();
        }
        return this.webContents;
    }

    // Website खोलना
    navigate(input, targetWc = null) {
        if (!input || !String(input).trim()) {
            return false;
        }

        const url = this.searchManager.processInput(input);

        if (!url) {
            return false;
        }

        const wc = (targetWc && !targetWc.isDestroyed()) ? targetWc : this.getWebContents();
        if (!wc || wc.isDestroyed()) {
            return false;
        }

        // Suspicious website warning (Firefox-inspired security defense)
        if (this.securityCenter && typeof this.securityCenter.checkUrlSafety === 'function') {
            const check = this.securityCenter.checkUrlSafety(url);
            if (!check.safe) {
                const warningHtml = this.securityCenter.generateWarningPageHtml ? this.securityCenter.generateWarningPageHtml(check) : null;
                if (warningHtml) {
                    return wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(warningHtml));
                }
            }
        }

        return wc.loadURL(url);
    }

    // पीछे जाना
    goBack() {
        const wc = this.getWebContents();
        if (!wc || wc.isDestroyed()) return false;
        const canBack = wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack();
        if (canBack) {
            if (wc.navigationHistory) {
                wc.navigationHistory.goBack();
            } else {
                wc.goBack();
            }
            return true;
        }

        return false;
    }

    // आगे जाना
    goForward() {
        const wc = this.getWebContents();
        if (!wc || wc.isDestroyed()) return false;
        const canFwd = wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward();
        if (canFwd) {
            if (wc.navigationHistory) {
                wc.navigationHistory.goForward();
            } else {
                wc.goForward();
            }
            return true;
        }

        return false;
    }

    // Page Reload करना
    reload() {
        const wc = this.getWebContents();
        if (wc && !wc.isDestroyed()) {
            wc.reload();
        }
    }

    // Hard Reload करना
    hardReload() {
        const wc = this.getWebContents();
        if (wc && !wc.isDestroyed()) {
            wc.reloadIgnoringCache();
        }
    }

    // Loading रोकना
    stop() {
        const wc = this.getWebContents();
        if (wc && !wc.isDestroyed()) {
            wc.stop();
        }
    }

    // Current URL प्राप्त करना
    getCurrentURL() {
        const wc = this.getWebContents();
        return (wc && !wc.isDestroyed()) ? wc.getURL() : '';
    }

    // Current Page Title
    getPageTitle() {
        const wc = this.getWebContents();
        return (wc && !wc.isDestroyed()) ? wc.getTitle() : '';
    }

    // Navigation Status
    getNavigationStatus() {
        const wc = this.getWebContents();
        if (!wc || wc.isDestroyed()) {
            return {
                url: '',
                title: '',
                canGoBack: false,
                canGoForward: false,
                isLoading: false
            };
        }

        const canGoBack = wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack();
        const canGoForward = wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward();

        return {
            url: wc.getURL(),
            title: wc.getTitle(),
            canGoBack,
            canGoForward,
            isLoading: wc.isLoading()
        };
    }
}

module.exports = NavigationManager;
