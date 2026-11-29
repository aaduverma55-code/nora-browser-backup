// ==========================================
// NORA BROWSER - DOWNLOADS PAGE CONTROLLER
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
    const downloadsContent = document.getElementById('downloads-content');
    const searchInput = document.getElementById('search-input');
    const btnClearSearch = document.getElementById('btn-clear-search');
    const btnOpenFolder = document.getElementById('btn-open-folder');
    const btnClearDownloads = document.getElementById('btn-clear-downloads');

    let allDownloads = [];
    let searchQuery = '';
    let currentCategory = 'all';

    document.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.sidebar-nav .nav-item').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentCategory = btn.dataset.filter || 'all';
            renderDownloads();
        });
    });

    const api = {
        async getDownloads() {
            if (window.noraPage?.getDownloads) return await window.noraPage.getDownloads();
            return [];
        },
        async openDownloadFolder() {
            if (window.noraPage?.openDownloadFolder) return await window.noraPage.openDownloadFolder();
            return false;
        },
        async openDownloadedFile(id) {
            if (window.noraPage?.openDownloadedFile) return await window.noraPage.openDownloadedFile(id);
            return false;
        },
        async clearDownloads() {
            if (window.noraPage?.clearDownloads) return await window.noraPage.clearDownloads();
            return false;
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

    async function refreshDownloads() {
        allDownloads = await api.getDownloads();
        renderDownloads();
    }

    function renderDownloads() {
        downloadsContent.innerHTML = '';

        const filtered = allDownloads.filter(d => {
            const matchesSearch = (d.filename || '').toLowerCase().includes(searchQuery.toLowerCase());
            if (!matchesSearch) return false;
            if (currentCategory === 'all') return true;
            return (d.category || '').toLowerCase() === currentCategory.toLowerCase();
        });

        if (!filtered || filtered.length === 0) {
            downloadsContent.innerHTML = `
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                        <polyline points="7 10 12 15 17 10"></polyline>
                        <line x1="12" y1="15" x2="12" y2="3"></line>
                    </svg>
                    <div class="empty-title">${searchQuery ? 'No downloads match your search' : 'No downloads yet'}</div>
                    <div class="empty-sub">Files you download will appear here.</div>
                </div>
            `;
            return;
        }

        filtered.forEach(dl => {
            const card = document.createElement('div');
            card.className = 'download-card';

            const percent = dl.totalBytes > 0
                ? Math.round((dl.receivedBytes / dl.totalBytes) * 100)
                : (dl.state === 'completed' ? 100 : 0);

            const sizeText = formatBytes(dl.receivedBytes) + (dl.totalBytes > 0 ? ` / ${formatBytes(dl.totalBytes)}` : '');

            card.innerHTML = `
                <div class="file-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                    </svg>
                </div>
                <div class="file-details">
                    <span class="file-name" title="${escapeHTML(dl.filename)}">${escapeHTML(dl.filename)}</span>
                    <div class="file-meta">
                        <span class="status-tag ${dl.state}">${dl.state}</span>
                        <span>${sizeText}</span>
                    </div>
                    ${dl.state === 'progressing' ? `
                        <div class="progress-bar-wrap">
                            <div class="progress-bar" style="width: ${percent}%"></div>
                        </div>
                    ` : ''}
                </div>
                <div class="download-actions">
                    ${dl.state === 'completed' ? `
                        <button class="btn-small open-file">Open</button>
                    ` : ''}
                    <button class="btn-small show-folder">Show in folder</button>
                </div>
            `;

            if (dl.state === 'completed') {
                card.querySelector('.open-file').addEventListener('click', () => {
                    api.openDownloadedFile(dl.id);
                });
            }

            card.querySelector('.show-folder').addEventListener('click', () => {
                api.openDownloadFolder();
            });

            downloadsContent.appendChild(card);
        });
    }

    btnOpenFolder.addEventListener('click', () => {
        api.openDownloadFolder();
    });

    btnClearDownloads.addEventListener('click', async () => {
        await api.clearDownloads();
        await refreshDownloads();
    });

    // Search
    searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value.trim();
        btnClearSearch.classList.toggle('visible', searchQuery.length > 0);
        renderDownloads();
    });

    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        btnClearSearch.classList.remove('visible');
        renderDownloads();
    });

    function formatBytes(bytes) {
        if (!bytes || bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    await refreshDownloads();
});
