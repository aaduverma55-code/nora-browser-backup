// ==========================================
// NORA BROWSER - HISTORY PAGE CONTROLLER
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
    const historyContent = document.getElementById('history-content');
    const searchInput = document.getElementById('search-input');
    const btnClearSearch = document.getElementById('btn-clear-search');
    const btnClearAll = document.getElementById('btn-clear-all');
    const btnDeleteSelected = document.getElementById('btn-delete-selected');
    const selectedCountEl = document.getElementById('selected-count');
    const navItems = document.querySelectorAll('.nav-item');

    const modalClearConfirm = document.getElementById('modal-clear-confirm');
    const modalCancel = document.getElementById('modal-cancel');
    const modalConfirm = document.getElementById('modal-confirm');

    let allHistory = [];
    let currentFilter = 'all';
    let searchQuery = '';
    const selectedIds = new Set();

    // API Safe Wrapper
    const api = {
        async getHistory() {
            if (window.noraPage?.getHistory) return await window.noraPage.getHistory();
            if (window.noraNewTab?.getHistory) return await window.noraNewTab.getHistory();
            return [];
        },
        async searchHistory(q) {
            if (window.noraPage?.searchHistory) return await window.noraPage.searchHistory(q);
            return (await this.getHistory()).filter(h =>
                (h.title || '').toLowerCase().includes(q.toLowerCase()) ||
                (h.url || '').toLowerCase().includes(q.toLowerCase())
            );
        },
        async deleteHistory(id) {
            if (window.noraPage?.deleteHistory) return await window.noraPage.deleteHistory(id);
            return false;
        },
        async clearHistory() {
            if (window.noraPage?.clearHistory) return await window.noraPage.clearHistory();
            return false;
        },
        openUrl(url, newTab = false) {
            if (window.noraPage?.openUrl) return window.noraPage.openUrl(url, newTab);
            if (window.noraNewTab?.openUrl) return window.noraNewTab.openUrl(url, newTab);
            window.location.href = url;
        },
        async getTheme() {
            if (window.noraPage?.getSettings) {
                const s = await window.noraPage.getSettings();
                return s.theme || 'dark';
            }
            return 'dark';
        }
    };

    // Initialize Theme
    const theme = await api.getTheme();
    document.documentElement.setAttribute('data-theme', theme);

    // Load History
    async function refreshHistory() {
        if (searchQuery) {
            allHistory = await api.searchHistory(searchQuery);
        } else {
            allHistory = await api.getHistory();
        }
        selectedIds.clear();
        updateSelectedUI();
        renderHistory();
    }

    function renderHistory() {
        historyContent.innerHTML = '';

        if (!allHistory || allHistory.length === 0) {
            historyContent.innerHTML = `
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    <div class="empty-title">${searchQuery ? 'No matching history records' : 'No browsing history yet'}</div>
                    <div class="empty-sub">${searchQuery ? 'Try searching for something else' : 'Websites you visit will appear here'}</div>
                </div>
            `;
            return;
        }

        // Filter items
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startOfYesterday = startOfToday - 86400000;

        const filtered = allHistory.filter(item => {
            const time = new Date(item.visitTime || item.dateAdded || 0).getTime();
            if (currentFilter === 'today') return time >= startOfToday;
            if (currentFilter === 'yesterday') return time >= startOfYesterday && time < startOfToday;
            if (currentFilter === 'older') return time < startOfYesterday;
            return true;
        });

        if (filtered.length === 0) {
            historyContent.innerHTML = `
                <div class="empty-state">
                    <div class="empty-title">No history for this time period</div>
                </div>
            `;
            return;
        }

        // Group by Date
        const groups = {};
        filtered.forEach(item => {
            const dateStr = formatDateHeading(new Date(item.visitTime || item.dateAdded || Date.now()));
            if (!groups[dateStr]) groups[dateStr] = [];
            groups[dateStr].push(item);
        });

        Object.keys(groups).forEach(dateHeading => {
            const groupEl = document.createElement('div');
            groupEl.className = 'date-group';

            const headingEl = document.createElement('div');
            headingEl.className = 'date-header';
            headingEl.textContent = dateHeading;
            groupEl.appendChild(headingEl);

            groups[dateHeading].forEach(item => {
                const card = createHistoryCard(item);
                groupEl.appendChild(card);
            });

            historyContent.appendChild(groupEl);
        });
    }

    function createHistoryCard(item) {
        const card = document.createElement('div');
        card.className = 'history-card';
        card.dataset.id = item.id;

        const timeStr = formatItemTime(new Date(item.visitTime || item.dateAdded || Date.now()));

        let domain = '';
        try { domain = new URL(item.url).hostname; } catch {}

        card.innerHTML = `
            <input type="checkbox" class="card-checkbox" ${selectedIds.has(item.id) ? 'checked' : ''}>
            <span class="card-time">${timeStr}</span>
            <div class="card-icon">
                <img src="https://www.google.com/s2/favicons?domain=${domain}&sz=32" alt="" onerror="this.parentElement.innerHTML='<svg viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'2\\'><circle cx=\\'12\\' cy=\\'12\\' r=\\'10\\'/></svg>'">
            </div>
            <div class="card-details">
                <span class="card-title">${escapeHTML(item.title || item.url)}</span>
                <span class="card-url">${escapeHTML(item.url)}</span>
            </div>
            <div class="card-actions">
                <button class="card-btn open-tab" title="Open in new tab">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                </button>
                <button class="card-btn delete" title="Delete from history">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
            </div>
        `;

        // Checkbox
        const checkbox = card.querySelector('.card-checkbox');
        checkbox.addEventListener('click', (e) => {
            e.stopPropagation();
            if (checkbox.checked) {
                selectedIds.add(item.id);
            } else {
                selectedIds.delete(item.id);
            }
            updateSelectedUI();
        });

        // Click Card -> Open URL
        card.addEventListener('click', (e) => {
            if (e.target.closest('.card-btn') || e.target.closest('.card-checkbox')) return;
            api.openUrl(item.url, e.ctrlKey || e.metaKey);
        });

        // Open in new tab button
        card.querySelector('.open-tab').addEventListener('click', (e) => {
            e.stopPropagation();
            api.openUrl(item.url, true);
        });

        // Delete button
        card.querySelector('.delete').addEventListener('click', async (e) => {
            e.stopPropagation();
            await api.deleteHistory(item.id);
            selectedIds.delete(item.id);
            updateSelectedUI();
            card.remove();
            // If empty, refresh
            if (!historyContent.querySelector('.history-card')) {
                refreshHistory();
            }
        });

        return card;
    }

    function updateSelectedUI() {
        const count = selectedIds.size;
        selectedCountEl.textContent = count;
        btnDeleteSelected.disabled = count === 0;
    }

    // Delete Selected
    btnDeleteSelected.addEventListener('click', async () => {
        if (selectedIds.size === 0) return;
        for (const id of selectedIds) {
            await api.deleteHistory(id);
        }
        await refreshHistory();
    });

    // Clear All Modal
    btnClearAll.addEventListener('click', () => {
        modalClearConfirm.classList.add('visible');
    });

    modalCancel.addEventListener('click', () => {
        modalClearConfirm.classList.remove('visible');
    });

    modalClearConfirm.addEventListener('click', (e) => {
        if (e.target === modalClearConfirm) modalClearConfirm.classList.remove('visible');
    });

    modalConfirm.addEventListener('click', async () => {
        await api.clearHistory();
        modalClearConfirm.classList.remove('visible');
        await refreshHistory();
    });

    // Search Input
    let searchTimeout = null;
    searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value.trim();
        btnClearSearch.classList.toggle('visible', searchQuery.length > 0);
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(refreshHistory, 200);
    });

    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        btnClearSearch.classList.remove('visible');
        refreshHistory();
    });

    // Sidebar Filters
    navItems.forEach(btn => {
        btn.addEventListener('click', () => {
            navItems.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            renderHistory();
        });
    });

    // Helpers
    function formatDateHeading(date) {
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        if (date.toDateString() === today.toDateString()) return 'Today';
        if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

        return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    }

    function formatItemTime(date) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    await refreshHistory();
});
