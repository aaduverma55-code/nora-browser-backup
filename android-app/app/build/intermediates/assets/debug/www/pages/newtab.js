// ==========================================
// NORA BROWSER - NEW TAB PAGE CONTROLLER
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
    // DOM Elements
    const timeDisplay = document.getElementById('time-display');
    const dateDisplay = document.getElementById('date-display');
    const btnThemeToggle = document.getElementById('btn-theme-toggle');
    const themeIcon = document.getElementById('theme-icon');
    const btnBgCustomize = document.getElementById('btn-bg-customize');
    const searchForm = document.getElementById('search-form');
    const searchInput = document.getElementById('search-input');
    const btnNoraAiMode = document.getElementById('btn-nora-ai-mode');

    if (btnNoraAiMode) {
        btnNoraAiMode.addEventListener('click', async () => {
            btnNoraAiMode.classList.add('active');
            const typed = searchInput ? searchInput.value.trim() : '';
            const bridge = window.noraPage || window.noraNewTab || window.noraAPI || {};
            if (bridge.openUiPanel) {
                await bridge.openUiPanel({
                    panel: 'ai',
                    mode: 'fullscreen',
                    activate: true,
                    prompt: typed,
                    autoSend: Boolean(typed)
                });
                if (typed && searchInput) {
                    searchInput.value = '';
                }
            }
        });
    }

    const shortcutsGrid = document.getElementById('shortcuts-grid');
    const modalShortcut = document.getElementById('modal-shortcut');
    const formShortcut = document.getElementById('form-shortcut');
    const shortcutEditId = document.getElementById('shortcut-edit-id');
    const shortcutNameInput = document.getElementById('shortcut-name');
    const shortcutUrlInput = document.getElementById('shortcut-url');
    const btnCancelShortcut = document.getElementById('btn-cancel-shortcut');

    const modalBg = document.getElementById('modal-bg');
    const btnCloseBg = document.getElementById('btn-close-bg');

    const listFrequent = document.getElementById('list-frequent');
    const listRecent = document.getElementById('list-recent');
    const listBookmarks = document.getElementById('list-bookmarks');
    const listClosed = document.getElementById('list-closed');

    // Default Fallback Shortcuts
    const DEFAULT_SHORTCUTS = [
        { id: '1', title: 'ChatGPT', url: 'https://chatgpt.com' },
        { id: '2', title: 'GroqCloud', url: 'https://console.groq.com' },
        { id: '3', title: 'Google Gemini', url: 'https://gemini.google.com' },
        { id: '4', title: 'YouTube', url: 'https://www.youtube.com' },
        { id: '5', title: 'GitHub', url: 'https://github.com' },
        { id: '6', title: 'Wikipedia', url: 'https://www.wikipedia.org' }
    ];

    let currentShortcuts = [];
    let currentTheme = 'dark';
    let currentBg = 'navy';

    // Safe API wrapper (supports window.noraNewTab and window.noraPage with graceful fallback)
    const noraBridge = window.noraPage || window.noraNewTab || {};
    const api = {
        async getSettings() {
            if (noraBridge.getSettings) return await noraBridge.getSettings();
            return {
                theme: localStorage.getItem('nora_theme') || 'dark',
                newTabBackground: localStorage.getItem('nora_bg') || 'navy'
            };
        },
        async setSetting(key, val) {
            if (noraBridge.setSetting) return await noraBridge.setSetting(key, val);
            localStorage.setItem(`nora_${key}`, val);
            return true;
        },
        async getShortcuts() {
            if (noraBridge.getShortcuts) {
                const sc = await noraBridge.getShortcuts();
                if (Array.isArray(sc) && sc.length > 0) return sc;
            }
            const stored = localStorage.getItem('nora_shortcuts');
            return stored ? JSON.parse(stored) : DEFAULT_SHORTCUTS;
        },
        async saveShortcuts(shortcuts) {
            if (noraBridge.saveShortcuts) await noraBridge.saveShortcuts(shortcuts);
            localStorage.setItem('nora_shortcuts', JSON.stringify(shortcuts));
            return true;
        },
        async getHistory() {
            if (noraBridge.getHistory) return await noraBridge.getHistory();
            return [];
        },
        async getBookmarks() {
            if (noraBridge.getBookmarks) return await noraBridge.getBookmarks();
            return [];
        },
        async getClosedTabs() {
            if (noraBridge.getClosedTabs) return await noraBridge.getClosedTabs();
            return [];
        },
        async restoreClosedTab(url) {
            if (noraBridge.restoreClosedTab) return await noraBridge.restoreClosedTab(url);
            window.location.href = url;
        },
        async clearClosedTabs() {
            if (noraBridge.clearClosedTabs) return await noraBridge.clearClosedTabs();
            return true;
        },
        openUrl(url, newTab = false) {
            if (noraBridge.openUrl) {
                noraBridge.openUrl(url, newTab);
            } else {
                if (newTab) {
                    window.open(url, '_blank');
                } else {
                    window.location.href = url;
                }
            }
        },
        search(query) {
            if (noraBridge.searchGoogle) {
                noraBridge.searchGoogle(query);
            } else {
                window.location.href = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
            }
        }
    };

    // ==========================================
    // 1. CLOCK & DATE
    // ==========================================

    function updateDateTime() {
        const now = new Date();
        const timeOptions = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true };
        timeDisplay.textContent = now.toLocaleTimeString(undefined, timeOptions);

        const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        dateDisplay.textContent = now.toLocaleDateString(undefined, dateOptions);
    }
    updateDateTime();
    setInterval(updateDateTime, 1000);

    // ==========================================
    // 2. THEME, BACKGROUND & WIDGETS
    // ==========================================

    async function initAppearance() {
        const settings = await api.getSettings();
        applyPersonalizationSettings(settings);
    }

    function applyPersonalizationSettings(settings) {
        if (!settings) return;
        currentTheme = settings.theme || settings.appearance?.themeMode || 'dark';
        if (currentTheme === 'system') {
            currentTheme = (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
        }
        currentBg = settings.newtab?.background || settings.newTabBackground || 'navy';

        applyTheme(currentTheme);
        applyBackground(currentBg);

        // Apply accent color
        const accent = settings.appearance?.accentColor;
        if (accent) {
            document.documentElement.style.setProperty('--nt-accent', accent);
            document.documentElement.style.setProperty('--nora-accent', accent);
        }

        // Apply widget toggles
        const widgets = settings.newtab?.widgets || {};
        if (timeDisplay) {
            timeDisplay.style.display = widgets.clock === false ? 'none' : 'block';
        }
        if (dateDisplay) {
            dateDisplay.style.display = widgets.date === false ? 'none' : 'block';
        }

        const shortcutsSection = document.querySelector('.shortcuts-section');
        if (shortcutsSection) {
            shortcutsSection.style.display = widgets.shortcuts === false ? 'none' : 'block';
        }

        const recentNavBtn = document.querySelector('.nav-tab-btn[data-tab="recent"]');
        if (recentNavBtn) {
            recentNavBtn.style.display = widgets.recentHistory === false ? 'none' : 'inline-block';
        }
    }

    function applyTheme(theme) {
        currentTheme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        if (theme === 'light') {
            // Sun icon for light mode
            themeIcon.innerHTML = `
                <circle cx="12" cy="12" r="5"></circle>
                <line x1="12" y1="1" x2="12" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="23"></line>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                <line x1="1" y1="12" x2="3" y2="12"></line>
                <line x1="21" y1="12" x2="23" y2="12"></line>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
            `;
            btnThemeToggle.title = 'Switch to Dark Theme';
        } else {
            // Moon icon for dark mode
            themeIcon.innerHTML = `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>`;
            btnThemeToggle.title = 'Switch to Light Theme';
        }
    }

    function applyBackground(bg) {
        currentBg = bg;
        document.body.className = `bg-${bg}`;
        document.querySelectorAll('.bg-swatch-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.bg === bg);
        });
    }

    btnThemeToggle.addEventListener('click', async () => {
        const next = currentTheme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        await api.setSetting('theme', next);
    });

    btnBgCustomize.addEventListener('click', () => {
        modalBg.classList.add('visible');
    });

    btnCloseBg.addEventListener('click', () => {
        modalBg.classList.remove('visible');
    });

    document.querySelectorAll('.bg-swatch-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const bg = btn.dataset.bg;
            applyBackground(bg);
            await api.setSetting('newTabBackground', bg);
        });
    });

    // Close modals on backdrop click
    [modalShortcut, modalBg].forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.remove('visible');
        });
    });

    // ==========================================
    // 3. GOOGLE SEARCH BOX
    // ==========================================

    searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        closeNtSuggest();
        const query = searchInput.value.trim();
        if (query) {
            api.search(query);
        }
    });

    const ntDropdown = document.getElementById('nt-suggest-dropdown');
    let ntSugItems = [];
    let ntActiveIdx = -1;
    let ntDebounceTimer = null;

    function closeNtSuggest() {
        if (!ntDropdown) return;
        ntDropdown.classList.remove('visible');
        ntDropdown.innerHTML = '';
        ntSugItems = [];
        ntActiveIdx = -1;
    }

    function executeNtItem(item) {
        if (!item) return;
        closeNtSuggest();
        if (item.url) {
            window.location.href = item.url;
        } else if (item.text) {
            api.search(item.text);
        }
    }

    function renderNtSuggest(mode, items) {
        if (!ntDropdown) return;
        ntSugItems = Array.isArray(items) ? items : [];
        ntActiveIdx = -1;
        if (ntSugItems.length === 0) {
            closeNtSuggest();
            return;
        }
        const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const headerHtml = mode === 'trending'
            ? '<div class="nt-sug-header">Trending Searches</div>'
            : '<div class="nt-sug-header">Suggestions</div>';
        const rowsHtml = ntSugItems.map((it, idx) => {
            const icon = it.type === 'tab' ? '⇥' : (it.type === 'history' ? '🕒' : (it.type === 'trending' ? '📈' : '🔍'));
            const label = it.title || it.text || it.url || '';
            const sub = (it.type === 'tab' || it.type === 'history') ? (it.url || '') : '';
            return `
                <div class="nt-sug-item" data-idx="${idx}" role="option">
                    <span class="nt-sug-icon">${icon}</span>
                    <div class="nt-sug-main">
                        <span class="nt-sug-text">${esc(label)}</span>
                        ${sub ? `<span class="nt-sug-sub">${esc(sub)}</span>` : ''}
                    </div>
                    ${it.badge ? `<span class="nt-switch-badge">${esc(it.badge)}</span>` : ''}
                    ${it.type === 'history' ? `<button type="button" class="nt-sug-remove" data-remove-url="${esc(it.url)}" title="Remove">✕</button>` : ''}
                </div>
            `;
        }).join('');
        ntDropdown.innerHTML = headerHtml + rowsHtml;
        ntDropdown.classList.add('visible');

        ntDropdown.querySelectorAll('.nt-sug-item').forEach(row => {
            row.addEventListener('mousedown', async (e) => {
                e.preventDefault();
                const remBtn = e.target.closest('.nt-sug-remove');
                if (remBtn) {
                    const u = remBtn.dataset.removeUrl;
                    if (u && noraBridge.removeHistoryUrl) await noraBridge.removeHistoryUrl(u);
                    row.remove();
                    return;
                }
                executeNtItem(ntSugItems[Number(row.dataset.idx)]);
            });
        });
    }

    async function fetchAndShowNtSuggestions(queryStr) {
        if (!noraBridge.getOmniboxSuggestions) return;
        const res = await noraBridge.getOmniboxSuggestions(queryStr).catch(() => null);
        if (document.activeElement !== searchInput) return;
        if (res && res.ok) renderNtSuggest(res.mode, res.items);
    }

    if (searchInput) {
        searchInput.addEventListener('focus', () => {
            fetchAndShowNtSuggestions(searchInput.value.trim());
        });
        searchInput.addEventListener('input', () => {
            clearTimeout(ntDebounceTimer);
            const val = searchInput.value.trim();
            ntDebounceTimer = setTimeout(() => fetchAndShowNtSuggestions(val), 120);
        });
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown' && ntSugItems.length > 0) {
                e.preventDefault();
                ntActiveIdx = (ntActiveIdx + 1) % ntSugItems.length;
                ntDropdown.querySelectorAll('.nt-sug-item').forEach((el, i) => el.classList.toggle('active', i === ntActiveIdx));
                const cur = ntSugItems[ntActiveIdx];
                if (cur) searchInput.value = cur.text || cur.url || searchInput.value;
            } else if (e.key === 'ArrowUp' && ntSugItems.length > 0) {
                e.preventDefault();
                ntActiveIdx = (ntActiveIdx - 1 + ntSugItems.length) % ntSugItems.length;
                ntDropdown.querySelectorAll('.nt-sug-item').forEach((el, i) => el.classList.toggle('active', i === ntActiveIdx));
                const cur = ntSugItems[ntActiveIdx];
                if (cur) searchInput.value = cur.text || cur.url || searchInput.value;
            } else if (e.key === 'Escape') {
                closeNtSuggest();
            }
        });
        document.addEventListener('click', (e) => {
            if (!ntDropdown || !ntDropdown.classList.contains('visible')) return;
            if (ntDropdown.contains(e.target) || e.target === searchInput) return;
            closeNtSuggest();
        });
    }

    // ==========================================
    // 4. SHORTCUTS MANAGEMENT
    // ==========================================

    async function loadShortcuts() {
        currentShortcuts = await api.getShortcuts();
        renderShortcuts();
    }

    function renderShortcuts() {
        shortcutsGrid.innerHTML = '';

        currentShortcuts.forEach(sc => {
            const card = document.createElement('div');
            card.className = 'shortcut-card';
            card.dataset.id = sc.id;

            const iconCircle = document.createElement('div');
            iconCircle.className = 'shortcut-icon-circle';

            // Extract domain letter or favicon
            let initial = (sc.title || 'W').charAt(0).toUpperCase();
            try {
                const domain = new URL(sc.url).hostname;
                iconCircle.innerHTML = `<img src="https://www.google.com/s2/favicons?domain=${domain}&sz=64" alt="" onerror="this.parentElement.textContent='${initial}'">`;
            } catch {
                iconCircle.textContent = initial;
            }

            const title = document.createElement('div');
            title.className = 'shortcut-title';
            title.textContent = sc.title || sc.url;

            // Hover actions
            const actions = document.createElement('div');
            actions.className = 'shortcut-actions';

            const editBtn = document.createElement('button');
            editBtn.className = 'shortcut-action-btn';
            editBtn.title = 'Edit shortcut';
            editBtn.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
            `;
            editBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openEditShortcutModal(sc);
            });

            const delBtn = document.createElement('button');
            delBtn.className = 'shortcut-action-btn delete';
            delBtn.title = 'Remove shortcut';
            delBtn.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            `;
            delBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                await deleteShortcut(sc.id);
            });

            actions.appendChild(editBtn);
            actions.appendChild(delBtn);

            card.appendChild(actions);
            card.appendChild(iconCircle);
            card.appendChild(title);

            // Card click
            card.addEventListener('click', (e) => {
                if (e.ctrlKey || e.metaKey || e.button === 1) {
                    api.openUrl(sc.url, true);
                } else {
                    api.openUrl(sc.url, false);
                }
            });

            shortcutsGrid.appendChild(card);
        });

        // "+ Add Shortcut" card
        const addCard = document.createElement('div');
        addCard.className = 'add-shortcut-card';
        addCard.innerHTML = `
            <div class="add-shortcut-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
            </div>
            <div class="shortcut-title">Add Shortcut</div>
        `;
        addCard.addEventListener('click', () => {
            openAddShortcutModal();
        });
        shortcutsGrid.appendChild(addCard);
    }

    function openAddShortcutModal() {
        document.getElementById('modal-shortcut-title').textContent = 'Add Shortcut';
        shortcutEditId.value = '';
        shortcutNameInput.value = '';
        shortcutUrlInput.value = '';
        modalShortcut.classList.add('visible');
        shortcutNameInput.focus();
    }

    function openEditShortcutModal(sc) {
        document.getElementById('modal-shortcut-title').textContent = 'Edit Shortcut';
        shortcutEditId.value = sc.id;
        shortcutNameInput.value = sc.title;
        shortcutUrlInput.value = sc.url;
        modalShortcut.classList.add('visible');
        shortcutNameInput.focus();
    }

    btnCancelShortcut.addEventListener('click', () => {
        modalShortcut.classList.remove('visible');
    });

    formShortcut.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = shortcutEditId.value;
        const title = shortcutNameInput.value.trim();
        let url = shortcutUrlInput.value.trim();

        if (!title || !url) return;

        // Ensure scheme
        if (!/^https?:\/\//i.test(url)) {
            url = 'https://' + url;
        }

        if (id) {
            // Edit
            const item = currentShortcuts.find(s => s.id === id);
            if (item) {
                item.title = title;
                item.url = url;
            }
        } else {
            // Add
            currentShortcuts.push({
                id: Date.now().toString(),
                title,
                url
            });
        }

        await api.saveShortcuts(currentShortcuts);
        renderShortcuts();
        modalShortcut.classList.remove('visible');
    });

    async function deleteShortcut(id) {
        currentShortcuts = currentShortcuts.filter(s => s.id !== id);
        await api.saveShortcuts(currentShortcuts);
        renderShortcuts();
    }

    // ==========================================
    // 5. CONTENT TABS SWITCHING
    // ==========================================

    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;
            document.querySelectorAll('.nav-tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));

            btn.classList.add('active');
            const pane = document.getElementById(`pane-${target}`);
            if (pane) pane.classList.add('active');
        });
    });

    // ==========================================
    // 6. FREQUENTLY & RECENTLY VISITED SITES
    // ==========================================

    async function loadHistorySections() {
        const history = await api.getHistory();
        if (!Array.isArray(history) || history.length === 0) return;

        // --- Frequently Visited ---
        const domainCounts = {};
        history.forEach(item => {
            try {
                const domain = new URL(item.url).hostname;
                if (!domainCounts[domain]) {
                    domainCounts[domain] = { domain, count: 0, title: item.title, url: item.url };
                }
                domainCounts[domain].count++;
            } catch {}
        });

        const sortedDomains = Object.values(domainCounts)
            .sort((a, b) => b.count - a.count)
            .slice(0, 8);

        if (sortedDomains.length > 0) {
            listFrequent.innerHTML = '';
            sortedDomains.forEach(d => {
                const item = document.createElement('div');
                item.className = 'list-item';
                item.innerHTML = `
                    <div class="list-item-left">
                        <div class="list-item-icon">
                            <img src="https://www.google.com/s2/favicons?domain=${d.domain}&sz=32" alt="" onerror="this.parentElement.innerHTML='<svg viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'2\\'><circle cx=\\'12\\' cy=\\'12\\' r=\\'10\\'/></svg>'">
                        </div>
                        <div class="list-item-details">
                            <span class="list-item-title">${escapeHTML(d.title || d.domain)}</span>
                            <span class="list-item-sub">${escapeHTML(d.url)}</span>
                        </div>
                    </div>
                    <span class="list-item-meta">${d.count} visit${d.count > 1 ? 's' : ''}</span>
                `;
                item.addEventListener('click', () => api.openUrl(d.url));
                listFrequent.appendChild(item);
            });
        }

        // --- Recently Visited ---
        const recentItems = history.slice(0, 10);
        if (recentItems.length > 0) {
            listRecent.innerHTML = '';
            recentItems.forEach(h => {
                const item = document.createElement('div');
                item.className = 'list-item';
                const timeAgo = formatTimeAgo(h.visitTime);
                item.innerHTML = `
                    <div class="list-item-left">
                        <div class="list-item-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                        </div>
                        <div class="list-item-details">
                            <span class="list-item-title">${escapeHTML(h.title || h.url)}</span>
                            <span class="list-item-sub">${escapeHTML(h.url)}</span>
                        </div>
                    </div>
                    <span class="list-item-meta">${timeAgo}</span>
                `;
                item.addEventListener('click', () => api.openUrl(h.url));
                listRecent.appendChild(item);
            });
        }
    }

    // ==========================================
    // 7. BOOKMARKS QUICK LIST
    // ==========================================

    async function loadBookmarksSection() {
        const bookmarks = await api.getBookmarks();
        if (!Array.isArray(bookmarks) || bookmarks.length === 0) return;

        listBookmarks.innerHTML = '';
        bookmarks.slice(0, 15).forEach(bm => {
            const item = document.createElement('div');
            item.className = 'list-item';
            item.innerHTML = `
                <div class="list-item-left">
                    <div class="list-item-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                        </svg>
                    </div>
                    <div class="list-item-details">
                        <span class="list-item-title">${escapeHTML(bm.title || bm.url)}</span>
                        <span class="list-item-sub">${escapeHTML(bm.url)}</span>
                    </div>
                </div>
                <span class="list-item-meta">Bookmark</span>
            `;
            item.addEventListener('click', () => api.openUrl(bm.url));
            listBookmarks.appendChild(item);
        });
    }

    // ==========================================
    // 8. RECENTLY CLOSED TABS
    // ==========================================

    async function loadClosedTabsSection() {
        const closed = await api.getClosedTabs();
        if (!Array.isArray(closed) || closed.length === 0) {
            listClosed.innerHTML = '<div class="empty-state">No recently closed tabs.</div>';
            return;
        }

        listClosed.innerHTML = '';
        closed.forEach(tab => {
            const item = document.createElement('div');
            item.className = 'list-item';
            item.innerHTML = `
                <div class="list-item-left">
                    <div class="list-item-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M1 4v6h6"></path>
                            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
                        </svg>
                    </div>
                    <div class="list-item-details">
                        <span class="list-item-title">${escapeHTML(tab.title || tab.url)}</span>
                        <span class="list-item-sub">${escapeHTML(tab.url)}</span>
                    </div>
                </div>
                <span class="list-item-meta" style="color: var(--nt-accent);">Reopen ↵</span>
            `;
            item.addEventListener('click', async () => {
                await api.restoreClosedTab(tab.url);
                // Refresh list
                await loadClosedTabsSection();
            });
            listClosed.appendChild(item);
        });
    }

    // ==========================================
    // UTILITIES
    // ==========================================

    function formatTimeAgo(isoString) {
        if (!isoString) return '';
        const now = Date.now();
        const diff = Math.max(0, now - new Date(isoString).getTime());
        const seconds = Math.floor(diff / 1000);
        if (seconds < 60) return 'Just now';
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;
        const days = Math.floor(hours / 24);
        return `${days}d ago`;
    }

    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str || '';
        return div.innerHTML;
    }

    // ==========================================
    // BOTTOM-RIGHT HOME CUSTOMIZE (8 THEMES + MY PHOTO)
    // ==========================================
    const HOME_THEMES = [
        {
            id: 'cyber-cyan-neon',
            name: 'Cyber Cyan Neon',
            mode: 'dark',
            bgPrimary: '#070b16',
            bgSecondary: '#0f172a',
            accentPrimary: '#38bdf8',
            accentSecondary: '#6366f1',
            textPrimary: '#f8fafc',
            glassBg: 'rgba(10, 15, 28, 0.85)',
            glassBorder: 'rgba(56, 189, 248, 0.28)'
        },
        {
            id: 'midnight-wolf',
            name: 'Midnight Wolf',
            mode: 'dark',
            bgPrimary: '#060913',
            bgSecondary: '#111827',
            accentPrimary: '#60a5fa',
            accentSecondary: '#1d4ed8',
            textPrimary: '#ffffff',
            glassBg: 'rgba(9, 14, 28, 0.88)',
            glassBorder: 'rgba(96, 165, 250, 0.26)'
        },
        {
            id: 'aurora-emerald',
            name: 'Aurora Emerald',
            mode: 'dark',
            bgPrimary: '#041210',
            bgSecondary: '#0b241f',
            accentPrimary: '#10b981',
            accentSecondary: '#14b8a6',
            textPrimary: '#ecfdf5',
            glassBg: 'rgba(6, 24, 20, 0.86)',
            glassBorder: 'rgba(16, 185, 129, 0.3)'
        },
        {
            id: 'solar-amber',
            name: 'Solar Amber',
            mode: 'dark',
            bgPrimary: '#140d05',
            bgSecondary: '#241608',
            accentPrimary: '#f59e0b',
            accentSecondary: '#ea580c',
            textPrimary: '#fffbeb',
            glassBg: 'rgba(24, 15, 6, 0.86)',
            glassBorder: 'rgba(245, 158, 11, 0.3)'
        },
        {
            id: 'crimson-pulse',
            name: 'Crimson Pulse',
            mode: 'dark',
            bgPrimary: '#14060b',
            bgSecondary: '#260b15',
            accentPrimary: '#f43f5e',
            accentSecondary: '#be123c',
            textPrimary: '#fff1f2',
            glassBg: 'rgba(24, 8, 14, 0.86)',
            glassBorder: 'rgba(244, 63, 94, 0.3)'
        },
        {
            id: 'royal-violet',
            name: 'Royal Violet',
            mode: 'dark',
            bgPrimary: '#0d0718',
            bgSecondary: '#1a1030',
            accentPrimary: '#a855f7',
            accentSecondary: '#6366f1',
            textPrimary: '#faf5ff',
            glassBg: 'rgba(17, 10, 32, 0.86)',
            glassBorder: 'rgba(168, 85, 247, 0.3)'
        },
        {
            id: 'arctic-frost',
            name: 'Arctic Frost',
            mode: 'light',
            bgPrimary: '#f0f7ff',
            bgSecondary: '#ffffff',
            accentPrimary: '#0284c7',
            accentSecondary: '#2563eb',
            textPrimary: '#0f172a',
            glassBg: 'rgba(255, 255, 255, 0.86)',
            glassBorder: 'rgba(2, 132, 199, 0.25)'
        },
        {
            id: 'warm-sand-light',
            name: 'Warm Sand Light',
            mode: 'light',
            bgPrimary: '#faf6ef',
            bgSecondary: '#ffffff',
            accentPrimary: '#d97706',
            accentSecondary: '#b45309',
            textPrimary: '#1c1917',
            glassBg: 'rgba(255, 252, 245, 0.88)',
            glassBorder: 'rgba(217, 119, 6, 0.25)'
        }
    ];

    function updateSearchPlaceholder(settings) {
        if (!searchInput) return;
        const engine = (settings && settings.searchEngine) || 'nora';
        searchInput.placeholder = engine === 'nora'
            ? 'Search with NORA or enter URL...'
            : `Search ${engine.charAt(0).toUpperCase() + engine.slice(1)} or enter URL...`;
    }

    // Initialize all sections safely
    try { await initAppearance(); } catch (_) {}
    try { updateSearchPlaceholder(await api.getSettings()); } catch (_) {}
    try { await loadShortcuts(); } catch (_) {}
    try { await loadHistorySections(); } catch (_) {}
    try { await loadBookmarksSection(); } catch (_) {}
    try { await loadClosedTabsSection(); } catch (_) {}

    // Live sync with settings changes
    if (noraBridge.onSettingsChanged) {
        noraBridge.onSettingsChanged(async () => {
            const fresh = await api.getSettings();
            applyPersonalizationSettings(fresh);
            updateSearchPlaceholder(fresh);
        });
    }
});
