// ==========================================
// NORA BROWSER - BOOKMARKS PAGE CONTROLLER
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
    const bookmarksContent = document.getElementById('bookmarks-content');
    const searchInput = document.getElementById('search-input');
    const btnClearSearch = document.getElementById('btn-clear-search');
    const btnAddBookmark = document.getElementById('btn-add-bookmark');
    const btnClearBookmarks = document.getElementById('btn-clear-bookmarks');
    const btnExportBookmarks = document.getElementById('btn-export-bookmarks');

    const modalBookmark = document.getElementById('modal-bookmark');
    const modalBookmarkTitle = document.getElementById('modal-bookmark-title');
    const formBookmark = document.getElementById('form-bookmark');
    const bookmarkEditId = document.getElementById('bookmark-edit-id');
    const bookmarkTitleInput = document.getElementById('bookmark-title');
    const bookmarkUrlInput = document.getElementById('bookmark-url');
    const modalBookmarkCancel = document.getElementById('modal-bookmark-cancel');

    let allBookmarks = [];
    let searchQuery = '';

    const api = {
        async getBookmarks() {
            if (window.noraPage?.getBookmarks) return await window.noraPage.getBookmarks();
            if (window.noraNewTab?.getBookmarks) return await window.noraNewTab.getBookmarks();
            return [];
        },
        async searchBookmarks(q) {
            if (window.noraPage?.searchBookmarks) return await window.noraPage.searchBookmarks(q);
            return (await this.getBookmarks()).filter(b =>
                (b.title || '').toLowerCase().includes(q.toLowerCase()) ||
                (b.url || '').toLowerCase().includes(q.toLowerCase())
            );
        },
        async addBookmark(url, title) {
            if (window.noraPage?.addBookmark) return await window.noraPage.addBookmark(url, title);
            return false;
        },
        async updateBookmark(id, updates) {
            if (window.noraPage?.updateBookmark) return await window.noraPage.updateBookmark(id, updates);
            return false;
        },
        async deleteBookmark(id) {
            if (window.noraPage?.deleteBookmark) return await window.noraPage.deleteBookmark(id);
            return false;
        },
        async clearBookmarks() {
            if (window.noraPage?.clearBookmarks) return await window.noraPage.clearBookmarks();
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

    // Refresh Bookmarks
    async function refreshBookmarks() {
        if (searchQuery) {
            allBookmarks = await api.searchBookmarks(searchQuery);
        } else {
            allBookmarks = await api.getBookmarks();
        }
        renderBookmarks();
    }

    function renderBookmarks() {
        bookmarksContent.innerHTML = '';

        if (!allBookmarks || allBookmarks.length === 0) {
            bookmarksContent.innerHTML = `
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                    </svg>
                    <div class="empty-title">${searchQuery ? 'No bookmarks match your search' : 'No bookmarks saved yet'}</div>
                    <div class="empty-sub">Add pages using "+ Add Bookmark" or by clicking the star in the address bar.</div>
                </div>
            `;
            return;
        }

        allBookmarks.forEach(bm => {
            const card = document.createElement('div');
            card.className = 'bookmark-card';
            card.dataset.id = bm.id;

            let domain = '';
            try { domain = new URL(bm.url).hostname; } catch {}

            card.innerHTML = `
                <div class="card-icon">
                    <img src="https://www.google.com/s2/favicons?domain=${domain}&sz=32" alt="" onerror="this.parentElement.innerHTML='<svg viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'2\\'><polygon points=\\'12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2\\'/></svg>'">
                </div>
                <div class="card-details">
                    <span class="card-title">${escapeHTML(bm.title || bm.url)}</span>
                    <span class="card-url">${escapeHTML(bm.url)}</span>
                </div>
                <div class="card-actions">
                    <button class="card-btn edit" title="Edit Bookmark">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                    </button>
                    <button class="card-btn open-tab" title="Open in new tab">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                    </button>
                    <button class="card-btn delete" title="Delete Bookmark">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                </div>
            `;

            // Click card -> Open
            card.addEventListener('click', (e) => {
                if (e.target.closest('.card-btn')) return;
                api.openUrl(bm.url, e.ctrlKey || e.metaKey);
            });

            // Edit
            card.querySelector('.edit').addEventListener('click', (e) => {
                e.stopPropagation();
                openEditModal(bm);
            });

            // Open new tab
            card.querySelector('.open-tab').addEventListener('click', (e) => {
                e.stopPropagation();
                api.openUrl(bm.url, true);
            });

            // Delete
            card.querySelector('.delete').addEventListener('click', async (e) => {
                e.stopPropagation();
                await api.deleteBookmark(bm.id);
                card.remove();
                if (!bookmarksContent.querySelector('.bookmark-card')) {
                    refreshBookmarks();
                }
            });

            bookmarksContent.appendChild(card);
        });
    }

    // Add Modal
    btnAddBookmark.addEventListener('click', () => {
        modalBookmarkTitle.textContent = 'Add Bookmark';
        bookmarkEditId.value = '';
        bookmarkTitleInput.value = '';
        bookmarkUrlInput.value = '';
        modalBookmark.classList.add('visible');
        bookmarkTitleInput.focus();
    });

    // Edit Modal
    function openEditModal(bm) {
        modalBookmarkTitle.textContent = 'Edit Bookmark';
        bookmarkEditId.value = bm.id;
        bookmarkTitleInput.value = bm.title || '';
        bookmarkUrlInput.value = bm.url || '';
        modalBookmark.classList.add('visible');
        bookmarkTitleInput.focus();
    }

    modalBookmarkCancel.addEventListener('click', () => {
        modalBookmark.classList.remove('visible');
    });

    modalBookmark.addEventListener('click', (e) => {
        if (e.target === modalBookmark) modalBookmark.classList.remove('visible');
    });

    // Save Form
    formBookmark.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = bookmarkEditId.value;
        const title = bookmarkTitleInput.value.trim();
        const url = bookmarkUrlInput.value.trim();

        if (!title || !url) return;

        if (id) {
            await api.updateBookmark(id, { title, url });
        } else {
            await api.addBookmark(url, title);
        }

        modalBookmark.classList.remove('visible');
        await refreshBookmarks();
    });

    // Clear All Bookmarks
    btnClearBookmarks.addEventListener('click', async () => {
        if (confirm('Are you sure you want to delete all saved bookmarks?')) {
            await api.clearBookmarks();
            await refreshBookmarks();
        }
    });

    // Export Bookmarks
    btnExportBookmarks.addEventListener('click', () => {
        const jsonStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(allBookmarks, null, 2));
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", jsonStr);
        downloadAnchor.setAttribute("download", "nora-bookmarks.json");
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
    });

    // Search
    let searchTimeout = null;
    searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value.trim();
        btnClearSearch.classList.toggle('visible', searchQuery.length > 0);
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(refreshBookmarks, 200);
    });

    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        btnClearSearch.classList.remove('visible');
        refreshBookmarks();
    });

    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    await refreshBookmarks();
});
