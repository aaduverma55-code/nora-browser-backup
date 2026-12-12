/**
 * NORA Browser - Cookie Manager (Plan D)
 * Comprehensive Cookie Inspection & Management:
 * - Query & search cookies across default and profile sessions
 * - Group cookies by domain with detailed security attributes (Secure, HttpOnly, SameSite, Expiration)
 * - Individual cookie inspection and deletion
 * - Domain-level cookie clearing
 * - Bulk cookie clearing
 */

const { session } = require('electron');

class CookieManager {
    constructor(targetSession = null) {
        this.session = targetSession || session.defaultSession;
    }

    setSession(newSession) {
        if (newSession) {
            this.session = newSession;
        }
    }

    /**
     * Get all cookies or filter by domain/name
     */
    async getCookies(filter = {}) {
        if (!this.session || !this.session.cookies) return [];
        try {
            const query = {};
            if (filter.domain) query.domain = filter.domain;
            if (filter.name) query.name = filter.name;
            if (filter.url) query.url = filter.url;

            const cookies = await this.session.cookies.get(query);
            return cookies.map(c => this.formatCookie(c));
        } catch (err) {
            console.error('[CookieManager] Error getting cookies:', err.message);
            return [];
        }
    }

    /**
     * Group cookies by domain with summary stats
     */
    async getCookiesByDomain(searchQuery = '') {
        const cookies = await this.getCookies();
        const grouped = {};

        const q = (searchQuery || '').toLowerCase().trim();

        for (const c of cookies) {
            const domain = c.domain.replace(/^\./, '').toLowerCase();
            if (q && !domain.includes(q) && !c.name.toLowerCase().includes(q)) {
                continue;
            }

            if (!grouped[domain]) {
                grouped[domain] = {
                    domain,
                    count: 0,
                    secureCount: 0,
                    httpOnlyCount: 0,
                    cookies: []
                };
            }

            grouped[domain].count++;
            if (c.secure) grouped[domain].secureCount++;
            if (c.httpOnly) grouped[domain].httpOnlyCount++;
            grouped[domain].cookies.push(c);
        }

        return Object.values(grouped).sort((a, b) => b.count - a.count);
    }

    /**
     * Delete an individual cookie by URL and Name
     */
    async removeCookie(url, name) {
        if (!this.session || !this.session.cookies) return false;
        try {
            await this.session.cookies.remove(url, name);
            return true;
        } catch (err) {
            console.error('[CookieManager] Error removing cookie:', err.message);
            return false;
        }
    }

    /**
     * Delete all cookies for a specific domain
     */
    async removeCookiesForDomain(domain) {
        if (!this.session || !this.session.cookies || !domain) return 0;
        try {
            const cleanDomain = domain.replace(/^\./, '').toLowerCase();
            const cookies = await this.session.cookies.get({});
            let removedCount = 0;

            for (const c of cookies) {
                const cDomain = c.domain.replace(/^\./, '').toLowerCase();
                if (cDomain === cleanDomain || cDomain.endsWith('.' + cleanDomain)) {
                    const protocol = c.secure ? 'https://' : 'http://';
                    const host = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
                    const url = `${protocol}${host}${c.path || '/'}`;
                    await this.session.cookies.remove(url, c.name);
                    removedCount++;
                }
            }
            return removedCount;
        } catch (err) {
            console.error('[CookieManager] Error removing domain cookies:', err.message);
            return 0;
        }
    }

    /**
     * Clear all cookies in the active session
     */
    async clearAllCookies() {
        if (!this.session) return false;
        try {
            await this.session.clearStorageData({ storages: ['cookies'] });
            return true;
        } catch (err) {
            console.error('[CookieManager] Error clearing all cookies:', err.message);
            return false;
        }
    }

    formatCookie(c) {
        const protocol = c.secure ? 'https://' : 'http://';
        const host = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
        const originUrl = `${protocol}${host}${c.path || '/'}`;

        return {
            name: c.name,
            value: c.value,
            domain: c.domain,
            path: c.path || '/',
            secure: Boolean(c.secure),
            httpOnly: Boolean(c.httpOnly),
            session: Boolean(c.session),
            sameSite: c.sameSite || 'unspecified',
            expirationDate: c.expirationDate ? new Date(c.expirationDate * 1000).toISOString() : 'Session',
            url: originUrl
        };
    }
}

module.exports = CookieManager;
