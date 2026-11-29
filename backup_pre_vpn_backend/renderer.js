// ==========================================
// NORA BROWSER - RENDERER CONTROLLER
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
    // Check if running in Electron environment with noraAPI
    if (!window.noraAPI) {
        console.warn('noraAPI is not available. Please run within Electron.');
        return;
    }

    // DOM Elements
    const tabsListEl = document.getElementById('tabs-list');
    const newTabBtn = document.getElementById('new-tab-btn');
    const btnMinimize = document.getElementById('btn-minimize');
    const btnMaximize = document.getElementById('btn-maximize');
    const btnClose = document.getElementById('btn-close');
    const iconMaximize = document.getElementById('icon-maximize');

    const btnBack = document.getElementById('btn-back');
    const btnForward = document.getElementById('btn-forward');
    const btnReload = document.getElementById('btn-reload');
    const iconReload = document.getElementById('icon-reload');
    const btnHome = document.getElementById('btn-home');
    const omniboxInput = document.getElementById('omnibox-input');
    const btnBookmark = document.getElementById('btn-bookmark');
    const securityIndicator = document.getElementById('security-indicator');
    const securityBadge = document.getElementById('security-badge');

    const bookmarksBar = document.getElementById('bookmarks-bar');
    const btnBookmarksOverflow = document.getElementById('btn-bookmarks-overflow');
    const btnDownloads = document.getElementById('btn-downloads');
    const btnProfile = document.getElementById('btn-profile');
    const btnMainMenu = document.getElementById('btn-main-menu');
    const mainAppMenu = document.getElementById('main-app-menu');

    const sidebar = document.getElementById('sidebar');
    const btnSidebarCollapse = document.getElementById('btn-sidebar-collapse');
    const webViewContainer = document.getElementById('web-view-container');
    const webViewPlaceholder = document.getElementById('web-view-placeholder');
    const browserBody = document.querySelector('.browser-body');
    const navToolbar = document.querySelector('.nav-toolbar');
    const verticalTabsListEl = document.getElementById('vertical-tabs-list');
    const verticalNewTabBtn = document.getElementById('vertical-new-tab-btn');

    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const tabContextMenu = document.getElementById('tab-context-menu');

    // PLAN C: DOM Elements
    const btnWorkspaceSelector = document.getElementById('btn-workspace-selector');
    const workspaceActiveIcon = document.getElementById('workspace-active-icon');
    const workspaceActiveName = document.getElementById('workspace-active-name');
    const workspacesMenu = document.getElementById('workspaces-menu');
    const workspacesList = document.getElementById('workspaces-list');
    const btnCreateWorkspace = document.getElementById('btn-create-workspace');

    const btnTabSearch = document.getElementById('btn-tab-search');
    const tabSearchModal = document.getElementById('tab-search-modal');
    const tabSearchInput = document.getElementById('tab-search-input');
    const tabSearchResults = document.getElementById('tab-search-results');

    const btnSplitScreen = document.getElementById('btn-split-screen');
    const splitMenu = document.getElementById('split-menu');
    const splitDivider = document.getElementById('split-divider');
    const btnSplitHorizontal = document.getElementById('btn-split-horizontal');
    const btnSplitVertical = document.getElementById('btn-split-vertical');
    const btnSplitRatio30 = document.getElementById('btn-split-ratio-30');
    const btnSplitRatio70 = document.getElementById('btn-split-ratio-70');
    const btnSplitSwap = document.getElementById('btn-split-swap');
    const btnSplitClose = document.getElementById('btn-split-close');

    const btnReadingList = document.getElementById('btn-reading-list');
    const readingListPanel = document.getElementById('reading-list-panel');
    const btnReadingListClose = document.getElementById('btn-reading-list-close');
    const readingListSearch = document.getElementById('reading-list-search');
    const btnAddCurrentPage = document.getElementById('btn-add-current-page');
    const readingListItems = document.getElementById('reading-list-items');

    const btnMedia = document.getElementById('btn-media');
    const mediaCenterPopup = document.getElementById('media-center-popup');
    const mediaPopupBody = document.getElementById('media-popup-body');

    const findBar = document.getElementById('find-bar');
    const findInput = document.getElementById('find-input');
    const findCount = document.getElementById('find-count');
    const findBtnPrev = document.getElementById('find-btn-prev');
    const findBtnNext = document.getElementById('find-btn-next');
    const findBtnClose = document.getElementById('find-btn-close');

    const btnZoomIn = document.getElementById('btn-zoom-in');
    const btnZoomOut = document.getElementById('btn-zoom-out');
    const zoomBadge = document.getElementById('zoom-badge');

    let currentActiveTabId = null;
    let contextMenuTargetTabId = null;
    let isCurrentPageLoading = false;
    let currentSettings = null;
    let currentWorkspaces = [];
    let currentActiveWorkspace = null;
    let currentTabGroups = [];
    let currentSplitState = { enabled: false };

    // ==========================================
    // 1. WINDOW CONTROLS
    // ==========================================

    btnMinimize.addEventListener('click', () => window.noraAPI.minimizeWindow());

    btnMaximize.addEventListener('click', async () => {
        const isMax = await window.noraAPI.maximizeWindow();
        updateMaximizeIcon(isMax);
    });

    btnClose.addEventListener('click', () => window.noraAPI.closeWindow());

    function updateMaximizeIcon(isMaximized) {
        if (isMaximized) {
            // Restore icon (two overlapping squares)
            iconMaximize.innerHTML = `
                <polyline points="4 14 10 14 10 20"></polyline>
                <polyline points="20 10 14 10 14 4"></polyline>
                <line x1="14" y1="10" x2="21" y2="3"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
            `;
        } else {
            // Maximize icon (single square)
            iconMaximize.innerHTML = `<rect x="4" y="4" width="16" height="16" rx="2"></rect>`;
        }
    }

    window.noraAPI.onWindowStateChanged((state) => {
        updateMaximizeIcon(state.isMaximized);
        reportViewBounds();
    });

    // ==========================================
    // 2. VIEW CONTAINER BOUNDS REPORTING
    // ==========================================

    function reportViewBounds() {
        if (!webViewContainer) return;
        const rect = webViewContainer.getBoundingClientRect();
        let width = Math.round(rect.width);
        const aiPanel = document.getElementById('ai-assistant-panel');
        if (aiPanel && aiPanel.classList.contains('active')) {
            const aiWidth = aiPanel.offsetWidth || 380;
            width = Math.max(200, width - aiWidth);
        }
        window.noraAPI.setViewBounds({
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            width: width,
            height: Math.round(rect.height)
        });
    }

    const resizeObserver = new ResizeObserver(() => {
        reportViewBounds();
    });
    resizeObserver.observe(webViewContainer);
    window.addEventListener('resize', reportViewBounds);

    // Initial bounds report
    setTimeout(reportViewBounds, 100);

    // ==========================================
    // 3. TAB MANAGEMENT
    // ==========================================

    async function loadTabs() {
        try {
            const [tabs, active, groups] = await Promise.all([
                window.noraAPI.getAllTabs(),
                window.noraAPI.getActiveTab(),
                window.noraAPI.getTabGroups ? window.noraAPI.getTabGroups() : []
            ]);
            currentActiveTabId = active ? active.id : null;
            currentTabGroups = groups || [];
            renderTabs(tabs || []);
        } catch (e) {
            console.error('Failed to load tabs:', e);
        }
    }

    function renderTabs(tabs) {
        tabsListEl.innerHTML = '';
        if (verticalTabsListEl) verticalTabsListEl.innerHTML = '';

        const wsId = currentActiveWorkspace ? currentActiveWorkspace.id : 'default';
        const filteredTabs = (tabs || []).filter(t => (t.workspaceId || 'default') === wsId);

        // Separate pinned and unpinned tabs
        const pinnedTabs = filteredTabs.filter(t => t.pinned);
        const unpinnedTabs = filteredTabs.filter(t => !t.pinned);

        // 1. Render Pinned tabs first (compact, icon-only)
        pinnedTabs.forEach(tab => {
            tabsListEl.appendChild(createTabElement(tab));
            if (verticalTabsListEl) verticalTabsListEl.appendChild(createVerticalTabElement(tab));
        });

        // 2. Group unpinned tabs by groupId
        const groupsMap = new Map();
        const ungroupedTabs = [];

        unpinnedTabs.forEach(tab => {
            if (tab.groupId && currentTabGroups.some(g => g.id === tab.groupId)) {
                if (!groupsMap.has(tab.groupId)) groupsMap.set(tab.groupId, []);
                groupsMap.get(tab.groupId).push(tab);
            } else {
                ungroupedTabs.push(tab);
            }
        });

        // 3. Render Tab Groups with color chips and collapse state
        currentTabGroups.forEach(group => {
            const gTabs = groupsMap.get(group.id) || [];
            if (gTabs.length > 0) {
                const chip = document.createElement('div');
                chip.className = 'tab-group-chip' + (group.collapsed ? ' collapsed' : '');
                chip.style.backgroundColor = group.color || '#38bdf8';
                chip.innerHTML = `
                    <span>${group.name}</span>
                    <svg class="tab-group-collapse-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
                `;
                chip.title = `${group.name} (${gTabs.length} tabs) - Click to collapse/expand`;
                chip.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    await window.noraAPI.toggleGroupCollapse(group.id);
                    await loadTabs();
                });
                chip.addEventListener('contextmenu', async (e) => {
                    e.preventDefault();
                    const newName = prompt('Rename Tab Group:', group.name);
                    if (newName && newName.trim()) {
                        await window.noraAPI.updateTabGroup(group.id, { name: newName.trim() });
                        await loadTabs();
                    }
                });
                tabsListEl.appendChild(chip);

                if (!group.collapsed) {
                    gTabs.forEach(t => tabsListEl.appendChild(createTabElement(t)));
                }

                if (verticalTabsListEl && !group.collapsed) {
                    gTabs.forEach(t => verticalTabsListEl.appendChild(createVerticalTabElement(t)));
                }
            }
        });

        // 4. Render ungrouped tabs
        ungroupedTabs.forEach(tab => {
            tabsListEl.appendChild(createTabElement(tab));
            if (verticalTabsListEl) verticalTabsListEl.appendChild(createVerticalTabElement(tab));
        });
    }

    function createVerticalTabElement(tab) {
        const vEl = document.createElement('div');
        vEl.className = 'vertical-tab-item' +
            (tab.id === currentActiveTabId ? ' active' : '') +
            (tab.isLoading ? ' loading' : '') +
            (tab.discarded ? ' discarded' : '');
        vEl.dataset.tabId = tab.id;

        const faviconEl = document.createElement('span');
        faviconEl.className = 'tab-favicon';
        if (tab.favicon) {
            faviconEl.innerHTML = `<img src="${tab.favicon}" alt="" onerror="this.parentElement.innerHTML='<svg viewBox=\\'0 0 24 24\\' width=\\'14\\' height=\\'14\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'2\\'><circle cx=\\'12\\' cy=\\'12\\' r=\\'10\\'/></svg>'">`;
        } else {
            faviconEl.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle></svg>`;
        }

        const titleEl = document.createElement('span');
        titleEl.className = 'tab-title';
        titleEl.textContent = (tab.pinned ? '📌 ' : '') + (tab.title || 'New Tab');

        const closeBtn = document.createElement('button');
        closeBtn.className = 'tab-close-btn';
        closeBtn.title = 'Close tab (Ctrl+W)';
        closeBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
        `;
        closeBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await closeTab(tab.id);
        });

        vEl.appendChild(faviconEl);
        vEl.appendChild(titleEl);
        if (!tab.pinned) vEl.appendChild(closeBtn);

        vEl.addEventListener('click', async () => {
            if (currentActiveTabId !== tab.id) {
                await window.noraAPI.switchTab(tab.id);
                currentActiveTabId = tab.id;
                updateActiveTabUI();
            }
        });

        vEl.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            contextMenuTargetTabId = tab.id;
            tabContextMenu.style.left = `${e.clientX}px`;
            tabContextMenu.style.top = `${e.clientY}px`;
            tabContextMenu.classList.add('visible');
        });

        return vEl;
    }

    function createTabElement(tab) {
        const tabEl = document.createElement('div');
        tabEl.className = 'tab' +
            (tab.id === currentActiveTabId ? ' active' : '') +
            (tab.isLoading ? ' loading' : '') +
            (tab.pinned ? ' pinned' : '') +
            (tab.discarded ? ' discarded' : '');
        tabEl.dataset.tabId = tab.id;

        const faviconEl = document.createElement('span');
        faviconEl.className = 'tab-favicon';
        if (tab.favicon) {
            faviconEl.innerHTML = `<img src="${tab.favicon}" alt="" onerror="this.parentElement.innerHTML='<svg viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'2\\'><circle cx=\\'12\\' cy=\\'12\\' r=\\'10\\'/></svg>'">`;
        } else {
            faviconEl.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="2" y1="12" x2="22" y2="12"></line>
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                </svg>
            `;
        }

        const spinnerEl = document.createElement('span');
        spinnerEl.className = 'tab-spinner';

        const titleEl = document.createElement('span');
        titleEl.className = 'tab-title';
        titleEl.textContent = tab.title || 'New Tab';

        // Badges: Audio activity & Mute, Tab Lock
        tabEl.appendChild(faviconEl);
        tabEl.appendChild(spinnerEl);
        if (!tab.pinned) {
            tabEl.appendChild(titleEl);
        }

        // Lock icon
        if (tab.locked) {
            const lockBadge = document.createElement('span');
            lockBadge.className = 'tab-lock-badge';
            lockBadge.title = 'Tab is locked (Protected against closing)';
            lockBadge.innerHTML = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`;
            tabEl.appendChild(lockBadge);
        }

        // Audio & Mute icon
        if (tab.audible || tab.muted) {
            const audioBadge = document.createElement('span');
            audioBadge.className = 'tab-audio-badge ' + (tab.muted ? 'muted' : 'audible');
            audioBadge.title = tab.muted ? 'Tab is muted (Click to unmute)' : 'Tab is playing audio (Click to mute)';
            audioBadge.innerHTML = tab.muted
                ? `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="1" y1="1" x2="23" y2="23"></line><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path></svg>`
                : `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
            audioBadge.addEventListener('click', async (e) => {
                e.stopPropagation();
                await window.noraAPI.setTabMuted(tab.id, !tab.muted);
                await loadTabs();
            });
            tabEl.appendChild(audioBadge);
        }

        // Close button (only on unpinned tabs)
        if (!tab.pinned) {
            const closeBtn = document.createElement('button');
            closeBtn.className = 'tab-close-btn';
            closeBtn.title = 'Close tab (Ctrl+W)';
            closeBtn.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            `;
            closeBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                await closeTab(tab.id);
            });
            tabEl.appendChild(closeBtn);
        }

        // Tab selection
        tabEl.addEventListener('click', async () => {
            if (currentActiveTabId !== tab.id) {
                await window.noraAPI.switchTab(tab.id);
                currentActiveTabId = tab.id;
                updateActiveTabUI();
            }
        });

        // Tab context menu
        tabEl.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            contextMenuTargetTabId = tab.id;
            tabContextMenu.style.left = `${e.clientX}px`;
            tabContextMenu.style.top = `${e.clientY}px`;
            tabContextMenu.classList.add('visible');
        });

        return tabEl;
    }

    function updateActiveTabUI() {
        document.querySelectorAll('.tab, .vertical-tab-item').forEach(el => {
            const tabId = parseInt(el.dataset.tabId, 10);
            if (tabId === currentActiveTabId) {
                el.classList.add('active');
                if (el.classList.contains('tab')) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            } else {
                el.classList.remove('active');
            }
        });
    }

    async function closeTab(id) {
        await window.noraAPI.closeTab(id);
        const existingTabEl = document.querySelector(`.tab[data-tab-id="${id}"]`);
        if (existingTabEl) {
            existingTabEl.remove();
        }
        const active = await window.noraAPI.getActiveTab();
        currentActiveTabId = active ? active.id : null;
        updateActiveTabUI();
    }

    newTabBtn.addEventListener('click', async () => {
        const newTab = await window.noraAPI.createTab('nora://newtab');
        if (newTab) {
            currentActiveTabId = newTab.id;
            tabsListEl.appendChild(createTabElement(newTab));
            updateActiveTabUI();
            reportViewBounds();
            if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
        }
    });

    // Events from Main Process
    window.noraAPI.onTabCreated((tab) => {
        currentActiveTabId = tab.id;
        const exists = document.querySelector(`.tab[data-tab-id="${tab.id}"]`);
        if (!exists) {
            tabsListEl.appendChild(createTabElement(tab));
        }
        updateActiveTabUI();
        reportViewBounds();
        if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
    });

    window.noraAPI.onTabUpdated((tab) => {
        const tabEl = document.querySelector(`.tab[data-tab-id="${tab.id}"]`);
        if (tabEl) {
            const titleEl = tabEl.querySelector('.tab-title');
            if (titleEl && tab.title) titleEl.textContent = tab.title;

            if (tab.isLoading) {
                tabEl.classList.add('loading');
            } else {
                tabEl.classList.remove('loading');
            }

            if (tab.favicon) {
                const faviconEl = tabEl.querySelector('.tab-favicon');
                if (faviconEl) {
                    faviconEl.innerHTML = `<img src="${tab.favicon}" alt="" onerror="this.parentElement.innerHTML='<svg viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'2\\'><circle cx=\\'12\\' cy=\\'12\\' r=\\'10\\'/></svg>'">`;
                }
            }
        }
    });

    window.noraAPI.onTabClosed((closedId) => {
        const el = document.querySelector(`.tab[data-tab-id="${closedId}"]`);
        if (el) el.remove();
    });

    // ==========================================
    // 4. TAB CONTEXT MENU
    // ==========================================

    document.addEventListener('click', (e) => {
        if (!tabContextMenu.contains(e.target)) {
            tabContextMenu.classList.remove('visible');
        }
    });

    tabContextMenu.querySelectorAll('.menu-item').forEach(item => {
        item.addEventListener('click', async () => {
            const action = item.dataset.action;
            tabContextMenu.classList.remove('visible');

            if (!contextMenuTargetTabId) return;

            if (action === 'close') {
                await closeTab(contextMenuTargetTabId);
            } else if (action === 'reload') {
                await window.noraAPI.reload();
            } else if (action === 'duplicate') {
                await window.noraAPI.duplicateTab(contextMenuTargetTabId);
                await loadTabs();
            } else if (action === 'pin') {
                const tabs = await window.noraAPI.getAllTabs();
                const target = tabs.find(t => t.id === contextMenuTargetTabId);
                if (target) {
                    if (target.pinned) await window.noraAPI.unpinTab(target.id);
                    else await window.noraAPI.pinTab(target.id);
                    await loadTabs();
                }
            } else if (action === 'lock') {
                const tabs = await window.noraAPI.getAllTabs();
                const target = tabs.find(t => t.id === contextMenuTargetTabId);
                if (target) {
                    if (target.locked) await window.noraAPI.unlockTab(target.id);
                    else await window.noraAPI.lockTab(target.id);
                    await loadTabs();
                }
            } else if (action === 'mute') {
                const tabs = await window.noraAPI.getAllTabs();
                const target = tabs.find(t => t.id === contextMenuTargetTabId);
                if (target) {
                    await window.noraAPI.setTabMuted(target.id, !target.muted);
                    await loadTabs();
                }
            } else if (action === 'pip') {
                if (window.noraAPI.togglePiP) {
                    await window.noraAPI.togglePiP(contextMenuTargetTabId);
                }
            } else if (action === 'add-group') {
                const name = prompt('Enter Group Name:', 'Research');
                if (name && name.trim()) {
                    const colors = ['#38bdf8', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
                    const randomColor = colors[Math.floor(Math.random() * colors.length)];
                    const group = await window.noraAPI.createTabGroup(name.trim(), randomColor);
                    if (group) {
                        await window.noraAPI.addTabToGroup(contextMenuTargetTabId, group.id);
                        await loadTabs();
                    }
                }
            } else if (action === 'remove-group') {
                await window.noraAPI.removeTabFromGroup(contextMenuTargetTabId);
                await loadTabs();
            } else if (action === 'split-this') {
                if (contextMenuTargetTabId !== currentActiveTabId) {
                    await window.noraAPI.enableSplitScreen(currentActiveTabId, contextMenuTargetTabId, 'horizontal', 50);
                }
            } else if (action === 'discard') {
                await window.noraAPI.discardTab(contextMenuTargetTabId);
                await loadTabs();
            } else if (action === 'close-others') {
                const tabs = await window.noraAPI.getAllTabs();
                for (const t of tabs) {
                    if (t.id !== contextMenuTargetTabId) {
                        await closeTab(t.id);
                    }
                }
            }
        });
    });

    // ==========================================
    // 5. NAVIGATION TOOLBAR
    // ==========================================

    btnBack.addEventListener('click', () => window.noraAPI.goBack());
    btnForward.addEventListener('click', () => window.noraAPI.goForward());

    btnReload.addEventListener('click', () => {
        if (isCurrentPageLoading) {
            window.noraAPI.stop();
        } else {
            window.noraAPI.reload();
        }
    });

    btnHome.addEventListener('click', () => {
        window.noraAPI.navigate('nora://newtab');
    });

    // Omnibox Navigation
    omniboxInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const input = omniboxInput.value.trim();
            if (input) {
                window.noraAPI.navigate(input);
                omniboxInput.blur();
            }
        }
    });

    omniboxInput.addEventListener('focus', () => {
        omniboxInput.select();
    });

    // Navigation Status Listener
    window.noraAPI.onNavigationStatus((status) => {
        btnBack.disabled = !status.canGoBack;
        btnForward.disabled = !status.canGoForward;
        isCurrentPageLoading = Boolean(status.isLoading);

        // Update reload icon
        if (isCurrentPageLoading) {
            iconReload.innerHTML = `
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            `;
            btnReload.title = 'Stop Loading (Esc)';
            statusDot.className = 'status-indicator-dot loading';
            statusText.textContent = 'Loading...';
        } else {
            iconReload.innerHTML = `
                <path d="M23 4v6h-6"></path>
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            `;
            btnReload.title = 'Reload (Ctrl+R)';
            statusDot.className = 'status-indicator-dot';
            statusText.textContent = status.title || 'Ready';
        }

        // Update address bar text if not actively focused
        if (document.activeElement !== omniboxInput && status.url) {
            omniboxInput.value = status.url;
        }

        // Update security lock indicator
        if (status.url && status.url.startsWith('https://')) {
            securityIndicator.style.color = '#10b981';
            securityIndicator.title = 'Secure connection (HTTPS)';
            securityBadge.textContent = 'HTTPS';
        } else {
            securityIndicator.style.color = '#94a3b8';
            securityIndicator.title = 'Connection is not private (HTTP)';
            securityBadge.textContent = 'HTTP';
        }

        // Plan E: PWA Install Indicator
        const btnPwa = document.getElementById('btn-pwa-install');
        if (btnPwa) {
            if (status.url && (status.url.startsWith('http://') || status.url.startsWith('https://'))) {
                btnPwa.style.display = 'inline-flex';
            } else {
                btnPwa.style.display = 'none';
            }
        }

        // Firefox Upgrade: Reader View Indicator
        const btnReader = document.getElementById('btn-reader-mode');
        if (btnReader) {
            if (status.url && (status.url.startsWith('http://') || status.url.startsWith('https://'))) {
                btnReader.style.display = 'inline-flex';
            } else {
                btnReader.style.display = 'none';
            }
        }
    });

    // ==========================================
    // 6. BOOKMARKS BAR & ACTIONS
    // ==========================================

    async function loadBookmarksBar() {
        if (!bookmarksBar || !window.noraAPI.getAllBookmarks) return;
        try {
            const bookmarks = await window.noraAPI.getAllBookmarks();
            if (Array.isArray(bookmarks) && bookmarks.length > 0) {
                bookmarksBar.innerHTML = '';
                bookmarks.slice(0, 10).forEach(bm => {
                    const pill = document.createElement('button');
                    pill.className = 'bookmark-pill';
                    pill.dataset.url = bm.url;
                    pill.title = bm.title || bm.url;
                    pill.innerHTML = `
                        <span class="bookmark-icon">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="10"></circle></svg>
                        </span>
                        <span>${escapeHtml(bm.title || bm.url)}</span>
                    `;
                    pill.addEventListener('click', () => {
                        window.noraAPI.navigate(bm.url);
                    });
                    bookmarksBar.appendChild(pill);
                });
            }
        } catch (e) {
            console.warn('Bookmarks bar load error:', e);
        }
    }
    loadBookmarksBar();

    document.querySelectorAll('.bookmark-pill').forEach(btn => {
        btn.addEventListener('click', () => {
            const url = btn.dataset.url;
            if (url) window.noraAPI.navigate(url);
        });
    });

    if (btnBookmarksOverflow) {
        btnBookmarksOverflow.addEventListener('click', () => {
            window.noraAPI.navigate('nora://bookmarks');
        });
    }

    async function updateBookmarkStar(currentUrl) {
        if (!currentUrl) {
            btnBookmark.classList.remove('active');
            return;
        }
        try {
            const bookmarks = await window.noraAPI.getAllBookmarks();
            const isBookmarked = Array.isArray(bookmarks) && bookmarks.some(b => b.url === currentUrl);
            btnBookmark.classList.toggle('active', isBookmarked);
            btnBookmark.title = isBookmarked ? 'Remove Bookmark' : 'Bookmark this tab (Ctrl+D)';
        } catch {}
    }

    btnBookmark.addEventListener('click', async () => {
        const url = omniboxInput.value.trim();
        if (!url) return;

        const bookmarks = await window.noraAPI.getAllBookmarks();
        const existing = Array.isArray(bookmarks) && bookmarks.find(b => b.url === url);

        if (existing) {
            await window.noraAPI.deleteBookmark(existing.id);
            btnBookmark.classList.remove('active');
            btnBookmark.title = 'Bookmark this tab (Ctrl+D)';
            statusText.textContent = 'Bookmark removed';
        } else {
            await window.noraAPI.addBookmark(url, statusText.textContent || url);
            btnBookmark.classList.add('active');
            btnBookmark.title = 'Remove Bookmark';
            statusText.textContent = 'Bookmark saved';
        }
        await loadBookmarksBar();
    });

    // ==========================================
    // 7. TOOLBAR BUTTONS & DROPDOWN MENU
    // ==========================================

    if (btnDownloads) {
        btnDownloads.addEventListener('click', () => {
            window.noraAPI.navigate('nora://downloads');
        });
    }

    if (btnMainMenu && mainAppMenu) {
        btnMainMenu.addEventListener('click', (e) => {
            e.stopPropagation();
            mainAppMenu.classList.toggle('visible');
        });

        mainAppMenu.querySelectorAll('.menu-item').forEach(item => {
            item.addEventListener('click', async () => {
                const action = item.dataset.action;
                mainAppMenu.classList.remove('visible');

                if (action === 'new-tab') {
                    const newTab = await window.noraAPI.createTab('nora://newtab');
                    if (newTab) {
                        currentActiveTabId = newTab.id;
                        tabsListEl.appendChild(createTabElement(newTab));
                        updateActiveTabUI();
                        reportViewBounds();
                    }
                } else if (action === 'new-window') {
                    if (window.noraAPI.openNewWindow) {
                        await window.noraAPI.openNewWindow();
                    }
                } else if (action === 'split-screen') {
                    const splitMenu = document.getElementById('split-menu');
                    if (splitMenu) splitMenu.classList.toggle('visible');
                } else if (action === 'reading-list') {
                    const rlPanel = document.getElementById('reading-list-panel');
                    if (rlPanel) rlPanel.classList.toggle('visible');
                    reportViewBounds();
                } else if (action === 'search-tabs') {
                    if (typeof openTabSearch === 'function') openTabSearch();
                } else if (action === 'history') {
                    window.noraAPI.navigate('nora://history');
                } else if (action === 'downloads') {
                    window.noraAPI.navigate('nora://downloads');
                } else if (action === 'bookmarks') {
                    window.noraAPI.navigate('nora://bookmarks');
                } else if (action === 'settings') {
                    window.noraAPI.navigate('nora://settings');
                }
            });
        });

        document.addEventListener('click', (e) => {
            if (!mainAppMenu.contains(e.target) && e.target !== btnMainMenu) {
                mainAppMenu.classList.remove('visible');
            }
        });
    }

    // ==========================================
    // 8. LEFT SIDEBAR
    // ==========================================

    btnSidebarCollapse.addEventListener('click', () => {
        sidebar.classList.toggle('expanded');
        // Report bounds after transition finishes
        setTimeout(reportViewBounds, 220);
    });

    document.querySelectorAll('.sidebar-item').forEach(item => {
        item.addEventListener('click', () => {
            const action = item.dataset.action;
            document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
            item.classList.add('active');

            if (action === 'bookmarks') {
                window.noraAPI.navigate('nora://bookmarks');
            } else if (action === 'history') {
                window.noraAPI.navigate('nora://history');
            } else if (action === 'downloads') {
                window.noraAPI.navigate('nora://downloads');
            } else if (action === 'notes') {
                const qnPanel = document.getElementById('quick-notes-panel');
                if (qnPanel) {
                    qnPanel.classList.toggle('visible');
                    if (qnPanel.classList.contains('visible') && typeof loadNotesPanel === 'function') {
                        loadNotesPanel();
                    }
                    reportViewBounds();
                }
            } else if (action === 'reading-list') {
                const rlPanel = document.getElementById('reading-list-panel');
                if (rlPanel) {
                    rlPanel.classList.toggle('visible');
                    reportViewBounds();
                }
            } else if (action === 'workspaces') {
                const wsMenu = document.getElementById('workspaces-menu');
                if (wsMenu) wsMenu.classList.toggle('visible');
            } else {
                statusText.textContent = `Sidebar: ${action.charAt(0).toUpperCase() + action.slice(1)}`;
            }
        });
    });

    // ==========================================
    // 9. GLOBAL KEYBOARD SHORTCUTS
    // ==========================================

    function getKeyString(e) {
        const parts = [];
        if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
        if (e.altKey) parts.push('Alt');
        if (e.shiftKey) parts.push('Shift');
        let k = e.key;
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(k)) return null;
        if (k.length === 1) k = k.toUpperCase();
        parts.push(k);
        return parts.join('+');
    }

    document.addEventListener('keydown', async (e) => {
        const keyCombo = getKeyString(e);
        const bindings = currentSettings?.shortcuts?.bindings || {};

        if (keyCombo === bindings['new-tab'] || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't')) {
            e.preventDefault();
            newTabBtn.click();
        } else if (keyCombo === bindings['close-tab'] || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w')) {
            e.preventDefault();
            if (currentActiveTabId) await closeTab(currentActiveTabId);
        } else if (keyCombo === bindings['history'] || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h')) {
            e.preventDefault();
            window.noraAPI.navigate('nora://history');
        } else if (keyCombo === bindings['downloads'] || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j')) {
            e.preventDefault();
            window.noraAPI.navigate('nora://downloads');
        } else if (keyCombo === bindings['bookmarks'] || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o')) {
            e.preventDefault();
            window.noraAPI.navigate('nora://bookmarks');
        } else if (keyCombo === bindings['settings'] || ((e.ctrlKey || e.metaKey) && e.key === ',')) {
            e.preventDefault();
            window.noraAPI.navigate('nora://settings');
        } else if (keyCombo === bindings['bookmark-page'] || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd')) {
            e.preventDefault();
            btnBookmark.click();
        } else if (keyCombo === bindings['reload'] || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) {
            e.preventDefault();
            btnReload.click();
        } else if (keyCombo === bindings['focus-omnibox'] || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l')) {
            e.preventDefault();
            omniboxInput.focus();
            omniboxInput.select();
        } else if (keyCombo === bindings['back'] || (e.altKey && e.key === 'ArrowLeft')) {
            e.preventDefault();
            btnBack.click();
        } else if (keyCombo === bindings['forward'] || (e.altKey && e.key === 'ArrowRight')) {
            e.preventDefault();
            btnForward.click();
        } else if (keyCombo === bindings['fullscreen'] || e.key === 'F11') {
            e.preventDefault();
            window.noraAPI.maximizeWindow();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
            e.preventDefault();
            openFindBar();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
            e.preventDefault();
            openTabSearch();
        } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
            e.preventDefault();
            if (btnSplitScreen) btnSplitScreen.click();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'r') {
            e.preventDefault();
            if (btnReadingList) btnReadingList.click();
        } else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
            e.preventDefault();
            if (btnZoomIn) btnZoomIn.click();
        } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
            e.preventDefault();
            if (btnZoomOut) btnZoomOut.click();
        } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
            e.preventDefault();
            if (zoomBadge) zoomBadge.click();
        }
    });

    // ==========================================
    // 10. PLAN B: PERSONALIZATION ENGINE
    // ==========================================

    function applyAllPersonalizations(settings) {
        if (!settings) return;
        currentSettings = settings;

        // A. Appearance (Module 1)
        const app = settings.appearance || {};
        const isLight = app.theme === 'light';
        document.body.classList.toggle('theme-light', isLight);

        if (app.accentColor) {
            document.documentElement.style.setProperty('--nora-accent', app.accentColor);
            document.documentElement.style.setProperty('--nora-accent-light', app.accentColor);
        }
        if (app.backgroundColor) {
            document.documentElement.style.setProperty('--nora-navy-dark', app.backgroundColor);
        }
        if (app.fontFamily) {
            document.documentElement.style.setProperty('--nora-font-family', app.fontFamily);
        }
        if (app.fontSize) {
            const sizeMap = { small: '12.5px', medium: '14px', large: '16px' };
            document.documentElement.style.setProperty('--nora-font-size', sizeMap[app.fontSize] || '14px');
        }

        // Density
        document.body.classList.remove('density-compact', 'density-comfortable', 'density-spacious');
        document.body.classList.add(`density-${app.uiDensity || 'comfortable'}`);

        // Corner Radius
        document.body.classList.toggle('corners-square', app.cornerRadius === 'square');

        // Animations
        document.body.classList.toggle('no-animations', app.animationsEnabled === false);

        // B. Custom Toolbar Designer (Module 2)
        const tb = settings.toolbar || {};
        if (bookmarksBar) {
            bookmarksBar.classList.toggle('hidden', tb.showBookmarksBar === false);
        }
        if (navToolbar) {
            navToolbar.classList.remove('toolbar-compact', 'toolbar-large');
            if (tb.size === 'compact') navToolbar.classList.add('toolbar-compact');
            else if (tb.size === 'large') navToolbar.classList.add('toolbar-large');

            if (Array.isArray(tb.items) && tb.items.length > 0) {
                const itemMap = {
                    'back': btnBack,
                    'forward': btnForward,
                    'reload': btnReload,
                    'home': btnHome,
                    'omnibox': document.getElementById('omnibox-container'),
                    'bookmark-star': btnBookmark,
                    'downloads': btnDownloads,
                    'profile': btnProfile,
                    'menu': btnMainMenu
                };
                tb.items.forEach((itemId, idx) => {
                    const el = itemMap[itemId];
                    if (el) el.style.order = idx;
                });
            }
        }

        // C. Sidebar Designer (Module 3)
        const sb = settings.sidebar || {};
        if (browserBody) {
            browserBody.classList.toggle('sidebar-right', sb.position === 'right');
            browserBody.classList.toggle('sidebar-hidden', sb.position === 'hidden' || sb.visible === false);
        }
        if (sidebar && sb.width) {
            sidebar.style.width = `${sb.width}px`;
        }

        // D. Tab Customizer (Module 4)
        const tc = settings.tabs || {};
        document.body.classList.toggle('tabs-vertical', tc.layout === 'vertical');

        document.body.classList.remove('tabs-shape-rounded', 'tabs-shape-square', 'tabs-shape-modern');
        document.body.classList.add(`tabs-shape-${tc.shape || 'rounded'}`);

        document.body.classList.remove('tabs-size-compact', 'tabs-size-medium', 'tabs-size-wide');
        document.body.classList.add(`tabs-size-${tc.size || 'medium'}`);

        document.body.classList.remove('indicator-glow', 'indicator-top-line', 'indicator-pill', 'indicator-subtle');
        document.body.classList.add(`indicator-${tc.activeIndicator || 'top-line'}`);

        document.body.classList.remove('tabs-close-always', 'tabs-close-hover', 'tabs-close-never');
        document.body.classList.add(`tabs-close-${tc.showCloseButton || 'always'}`);

        setTimeout(reportViewBounds, 120);
    }

    if (verticalNewTabBtn) {
        verticalNewTabBtn.addEventListener('click', () => newTabBtn.click());
    }

    // Update bookmark star on navigation
    const originalOnNav = window.noraAPI.onNavigationStatus;
    window.noraAPI.onNavigationStatus((status) => {
        if (status.url) updateBookmarkStar(status.url);
    });

    // Initial load
    try {
        currentSettings = await window.noraAPI.getAllSettings();
        applyAllPersonalizations(currentSettings);
    } catch (e) {
        console.error('Settings load error:', e);
    }

    // Listen for live setting changes
    if (window.noraAPI.onSettingsChanged) {
        window.noraAPI.onSettingsChanged((key, val, allSettings) => {
            applyAllPersonalizations(allSettings);
            loadTabs();
        });
    }

    if (window.noraAPI.onProfileSwitched) {
        window.noraAPI.onProfileSwitched((profile) => {
            statusText.textContent = `Profile: ${profile.name}`;
            loadTabs();
        });
    }

    // ==========================================
    // 11. PLAN C: WORKSPACES, SPLIT SCREEN, FIND, READING LIST & MEDIA
    // ==========================================

    // A. Workspaces Manager
    async function loadWorkspaces() {
        if (!window.noraAPI.getAllWorkspaces) return;
        try {
            currentWorkspaces = await window.noraAPI.getAllWorkspaces();
            currentActiveWorkspace = await window.noraAPI.getActiveWorkspace();
            const wsSvg = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>`;
            if (currentActiveWorkspace) {
                if (workspaceActiveIcon) workspaceActiveIcon.innerHTML = wsSvg;
                if (workspaceActiveName) workspaceActiveName.textContent = currentActiveWorkspace.name || 'Main';
            }
            renderWorkspacesList();
        } catch (e) {
            console.error('Workspaces load error:', e);
        }
    }

    function renderWorkspacesList() {
        if (!workspacesList) return;
        workspacesList.innerHTML = '';
        const wsSvg = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>`;
        currentWorkspaces.forEach(ws => {
            const item = document.createElement('div');
            item.className = 'workspace-menu-item' + (ws.id === currentActiveWorkspace?.id ? ' active' : '');
            item.innerHTML = `<span style="display:inline-flex;align-items:center;">${wsSvg}</span> <span style="margin-left:8px;">${escapeHtml(ws.name)}</span>`;
            item.addEventListener('click', async () => {
                workspacesMenu.classList.remove('visible');
                await window.noraAPI.switchWorkspace(ws.id);
                currentActiveWorkspace = ws;
                if (workspaceActiveIcon) workspaceActiveIcon.innerHTML = wsSvg;
                if (workspaceActiveName) workspaceActiveName.textContent = ws.name;
                await loadTabs();
            });
            workspacesList.appendChild(item);
        });
    }

    if (btnWorkspaceSelector && workspacesMenu) {
        btnWorkspaceSelector.addEventListener('click', (e) => {
            e.stopPropagation();
            workspacesMenu.classList.toggle('visible');
        });
        document.addEventListener('click', (e) => {
            if (!workspacesMenu.contains(e.target) && e.target !== btnWorkspaceSelector) {
                workspacesMenu.classList.remove('visible');
            }
        });
    }

    if (btnCreateWorkspace) {
        btnCreateWorkspace.addEventListener('click', async (e) => {
            e.stopPropagation();
            const name = prompt('New Workspace Name:');
            if (name && name.trim()) {
                const icons = ['🐺', '💼', '🚀', '🔬', '🎨', '📚'];
                const icon = icons[Math.floor(Math.random() * icons.length)];
                await window.noraAPI.createWorkspace({ name: name.trim(), icon });
                await loadWorkspaces();
            }
        });
    }

    if (window.noraAPI.onWorkspaceSwitched) {
        window.noraAPI.onWorkspaceSwitched(async (ws) => {
            currentActiveWorkspace = ws;
            if (workspaceActiveIcon) workspaceActiveIcon.textContent = ws.icon || '💼';
            if (workspaceActiveName) workspaceActiveName.textContent = ws.name;
            await loadTabs();
        });
    }

    // B. Split Screen Dual View Controller
    if (btnSplitScreen && splitMenu) {
        btnSplitScreen.addEventListener('click', (e) => {
            e.stopPropagation();
            splitMenu.classList.toggle('visible');
        });
        document.addEventListener('click', (e) => {
            if (!splitMenu.contains(e.target) && e.target !== btnSplitScreen) {
                splitMenu.classList.remove('visible');
            }
        });
    }

    if (btnSplitHorizontal) {
        btnSplitHorizontal.addEventListener('click', async () => {
            splitMenu.classList.remove('visible');
            const allTabs = await window.noraAPI.getAllTabs();
            const other = allTabs.find(t => t.id !== currentActiveTabId) || (await window.noraAPI.createTab('nora://newtab'));
            await window.noraAPI.enableSplitScreen(currentActiveTabId, other.id, 'horizontal', 50);
        });
    }

    if (btnSplitVertical) {
        btnSplitVertical.addEventListener('click', async () => {
            splitMenu.classList.remove('visible');
            const allTabs = await window.noraAPI.getAllTabs();
            const other = allTabs.find(t => t.id !== currentActiveTabId) || (await window.noraAPI.createTab('nora://newtab'));
            await window.noraAPI.enableSplitScreen(currentActiveTabId, other.id, 'vertical', 50);
        });
    }

    if (btnSplitRatio30) {
        btnSplitRatio30.addEventListener('click', async () => {
            splitMenu.classList.remove('visible');
            await window.noraAPI.setSplitRatio(30);
        });
    }

    if (btnSplitRatio70) {
        btnSplitRatio70.addEventListener('click', async () => {
            splitMenu.classList.remove('visible');
            await window.noraAPI.setSplitRatio(70);
        });
    }

    if (btnSplitSwap) {
        btnSplitSwap.addEventListener('click', async () => {
            splitMenu.classList.remove('visible');
            await window.noraAPI.swapSplitPanels();
        });
    }

    if (btnSplitClose) {
        btnSplitClose.addEventListener('click', async () => {
            splitMenu.classList.remove('visible');
            await window.noraAPI.disableSplitScreen();
        });
    }

    if (window.noraAPI.onSplitChanged) {
        window.noraAPI.onSplitChanged((state) => {
            currentSplitState = state;
            if (splitDivider) {
                splitDivider.className = `split-divider ${state.orientation || 'horizontal'}` + (state.enabled ? ' visible' : '');
            }
            reportViewBounds();
        });
    }

    // C. In-Page Find Bar Controller (Ctrl+F)
    function openFindBar() {
        if (!findBar) return;
        findBar.classList.add('visible');
        if (findInput) {
            findInput.focus();
            findInput.select();
        }
    }

    function closeFindBar() {
        if (!findBar) return;
        findBar.classList.remove('visible');
        if (window.noraAPI.stopFindInPage) {
            window.noraAPI.stopFindInPage('clearSelection');
        }
    }

    if (findInput) {
        findInput.addEventListener('input', () => {
            const val = findInput.value.trim();
            if (val && window.noraAPI.findInPage) {
                window.noraAPI.findInPage(val, { forward: true, findNext: false });
            } else if (window.noraAPI.stopFindInPage) {
                window.noraAPI.stopFindInPage('clearSelection');
                if (findCount) findCount.textContent = '0 of 0';
            }
        });
        findInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const val = findInput.value.trim();
                if (val && window.noraAPI.findInPage) {
                    window.noraAPI.findInPage(val, { forward: !e.shiftKey, findNext: true });
                }
            } else if (e.key === 'Escape') {
                closeFindBar();
            }
        });
    }

    if (findBtnNext) {
        findBtnNext.addEventListener('click', () => {
            const val = findInput.value.trim();
            if (val && window.noraAPI.findInPage) {
                window.noraAPI.findInPage(val, { forward: true, findNext: true });
            }
        });
    }

    if (findBtnPrev) {
        findBtnPrev.addEventListener('click', () => {
            const val = findInput.value.trim();
            if (val && window.noraAPI.findInPage) {
                window.noraAPI.findInPage(val, { forward: false, findNext: true });
            }
        });
    }

    if (findBtnClose) {
        findBtnClose.addEventListener('click', closeFindBar);
    }

    if (window.noraAPI.onFindResult) {
        window.noraAPI.onFindResult((res) => {
            if (findCount) {
                findCount.textContent = `${res.activeMatchOrdinal || 0} of ${res.matches || 0}`;
            }
        });
    }

    // D. Page Zoom Controls
    function updateZoomUI(level) {
        const pct = Math.round(Math.pow(1.2, level) * 100);
        if (zoomBadge) zoomBadge.textContent = `${pct}%`;
    }

    if (btnZoomIn) {
        btnZoomIn.addEventListener('click', async () => {
            if (window.noraAPI.zoomIn) {
                const lvl = await window.noraAPI.zoomIn();
                updateZoomUI(lvl);
            }
        });
    }

    if (btnZoomOut) {
        btnZoomOut.addEventListener('click', async () => {
            if (window.noraAPI.zoomOut) {
                const lvl = await window.noraAPI.zoomOut();
                updateZoomUI(lvl);
            }
        });
    }

    if (zoomBadge) {
        zoomBadge.addEventListener('click', async () => {
            if (window.noraAPI.zoomReset) {
                const lvl = await window.noraAPI.zoomReset();
                updateZoomUI(lvl);
            }
        });
    }

    // E. Reading List Slide-Out Panel
    let readingListFilter = 'all';

    async function loadReadingList() {
        if (!window.noraAPI.getReadingList || !readingListItems) return;
        try {
            const items = await window.noraAPI.getReadingList(readingListFilter);
            readingListItems.innerHTML = '';
            if (!Array.isArray(items) || items.length === 0) {
                readingListItems.innerHTML = '<div class="media-empty">No saved articles</div>';
                return;
            }
            items.forEach(item => {
                const el = document.createElement('div');
                el.className = 'reading-item' + (item.read || item.isRead ? ' read' : '');
                el.innerHTML = `
                    <div class="reading-item-title">${item.title || 'Untitled'}</div>
                    <div class="reading-item-url">${item.url}</div>
                    <div class="reading-item-actions">
                        <button class="reading-item-btn btn-toggle-read">${item.read || item.isRead ? 'Mark Unread' : 'Mark Read'}</button>
                        <button class="reading-item-btn btn-delete-item">Delete</button>
                    </div>
                `;
                el.addEventListener('click', (e) => {
                    if (!e.target.classList.contains('reading-item-btn')) {
                        window.noraAPI.navigate(item.url);
                        readingListPanel.classList.remove('visible');
                    }
                });
                el.querySelector('.btn-toggle-read').addEventListener('click', async (e) => {
                    e.stopPropagation();
                    await window.noraAPI.toggleReadingListStatus(item.id);
                    await loadReadingList();
                });
                el.querySelector('.btn-delete-item').addEventListener('click', async (e) => {
                    e.stopPropagation();
                    await window.noraAPI.removeReadingListItem(item.id);
                    await loadReadingList();
                });
                readingListItems.appendChild(el);
            });
        } catch (e) {
            console.error('Reading list load error:', e);
        }
    }

    if (btnReadingList && readingListPanel) {
        btnReadingList.addEventListener('click', () => {
            readingListPanel.classList.toggle('visible');
            if (readingListPanel.classList.contains('visible')) {
                loadReadingList();
            }
        });
    }

    if (btnReadingListClose) {
        btnReadingListClose.addEventListener('click', () => {
            readingListPanel.classList.remove('visible');
        });
    }

    if (btnAddCurrentPage) {
        btnAddCurrentPage.addEventListener('click', async () => {
            const activeTab = await window.noraAPI.getActiveTab();
            if (activeTab && activeTab.url) {
                await window.noraAPI.addReadingListItem({
                    url: activeTab.url,
                    title: activeTab.title || activeTab.url
                });
                await loadReadingList();
            }
        });
    }

    document.querySelectorAll('.filter-tab-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            document.querySelectorAll('.filter-tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            readingListFilter = btn.dataset.filter;
            await loadReadingList();
        });
    });

    // F. Tab Search Modal (Ctrl+Shift+A)
    async function openTabSearch() {
        if (!tabSearchModal) return;
        tabSearchModal.classList.add('visible');
        if (tabSearchInput) {
            tabSearchInput.value = '';
            tabSearchInput.focus();
        }
        await renderTabSearchResults('');
    }

    function closeTabSearch() {
        if (!tabSearchModal) return;
        tabSearchModal.classList.remove('visible');
    }

    async function renderTabSearchResults(query) {
        if (!tabSearchResults) return;
        const allTabs = await window.noraAPI.getAllTabs();
        const q = String(query || '').toLowerCase().trim();
        const matches = (allTabs || []).filter(t =>
            !q ||
            (t.title && t.title.toLowerCase().includes(q)) ||
            (t.url && t.url.toLowerCase().includes(q))
        );

        tabSearchResults.innerHTML = '';
        if (matches.length === 0) {
            tabSearchResults.innerHTML = '<div class="media-empty">No matching tabs</div>';
            return;
        }

        matches.forEach(t => {
            const item = document.createElement('div');
            item.className = 'tab-search-item' + (t.id === currentActiveTabId ? ' selected' : '');
            item.innerHTML = `
                <div class="tab-search-item-info">
                    <div class="tab-search-item-title">${t.title || 'New Tab'}</div>
                    <div class="tab-search-item-url">${t.url}</div>
                </div>
            `;
            item.addEventListener('click', async () => {
                closeTabSearch();
                await window.noraAPI.switchTab(t.id);
                currentActiveTabId = t.id;
                updateActiveTabUI();
            });
            tabSearchResults.appendChild(item);
        });
    }

    if (btnTabSearch) {
        btnTabSearch.addEventListener('click', openTabSearch);
    }

    if (tabSearchInput) {
        tabSearchInput.addEventListener('input', () => {
            renderTabSearchResults(tabSearchInput.value);
        });
        tabSearchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeTabSearch();
        });
    }

    if (tabSearchModal) {
        tabSearchModal.addEventListener('click', (e) => {
            if (e.target === tabSearchModal) closeTabSearch();
        });
    }

    // G. Media Center Popover
    if (btnMedia && mediaCenterPopup) {
        btnMedia.addEventListener('click', async (e) => {
            e.stopPropagation();
            mediaCenterPopup.classList.toggle('visible');
            if (mediaCenterPopup.classList.contains('visible') && window.noraAPI.getAllMedia) {
                const mediaTabs = await window.noraAPI.getAllMedia();
                mediaPopupBody.innerHTML = '';
                if (!Array.isArray(mediaTabs) || mediaTabs.length === 0) {
                    mediaPopupBody.innerHTML = '<div class="media-empty">No active audio or media</div>';
                } else {
                    mediaTabs.forEach(m => {
                        const item = document.createElement('div');
                        item.className = 'media-item';
                        item.innerHTML = `
                            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${m.title || 'Audio Stream'}</span>
                            <button class="reading-item-btn btn-media-mute">${m.isMuted ? 'Unmute' : 'Mute'}</button>
                            <button class="reading-item-btn btn-media-pip">PiP</button>
                        `;
                        item.querySelector('.btn-media-mute').addEventListener('click', async () => {
                            await window.noraAPI.toggleMediaMute(m.tabId);
                        });
                        item.querySelector('.btn-media-pip').addEventListener('click', async () => {
                            await window.noraAPI.toggleMediaPiP(m.tabId);
                        });
                        mediaPopupBody.appendChild(item);
                    });
                }
            }
        });
        document.addEventListener('click', (e) => {
            if (!mediaCenterPopup.contains(e.target) && e.target !== btnMedia) {
                mediaCenterPopup.classList.remove('visible');
            }
        });
    }

    // ==============================================================
    // PLAN D: PRIVACY, SECURITY & PRODUCTIVITY UI WIRING
    // ==============================================================

    // 1. SSL Certificate Popup & Site Permissions
    const secIndicator = document.getElementById('security-indicator');
    const sslPopup = document.getElementById('ssl-cert-popup');

    async function updateSslPermissionsUI() {
        const omniVal = omniboxInput ? omniboxInput.value.trim() : '';
        let origin = '';
        try {
            const u = new URL(omniVal);
            if (u.protocol === 'http:' || u.protocol === 'https:') {
                origin = u.origin;
            }
        } catch (e) {}

        const permBtns = document.querySelectorAll('.sec-perm-list .btn-perm-toggle');
        for (const btn of permBtns) {
            const perm = btn.dataset.perm;
            let state = 'default';
            if (origin && window.noraAPI.getOriginPermission) {
                const val = await window.noraAPI.getOriginPermission(origin, perm);
                if (val === 'allow' || val === 'block') state = val;
            }
            btn.dataset.state = state;
            btn.classList.remove('perm-allow', 'perm-block');
            if (state === 'allow') {
                btn.textContent = 'Allowed';
                btn.classList.add('perm-allow');
            } else if (state === 'block') {
                btn.textContent = 'Blocked';
                btn.classList.add('perm-block');
            } else {
                btn.textContent = 'Default';
            }
        }
    }

    if (secIndicator && sslPopup) {
        secIndicator.addEventListener('click', async (e) => {
            e.stopPropagation();
            sslPopup.classList.toggle('visible');
            if (sslPopup.classList.contains('visible')) {
                if (window.noraAPI.getCertInfo) {
                    const cert = await window.noraAPI.getCertInfo();
                    document.getElementById('ssl-title-main').textContent = cert.text || 'Secure Connection';
                    document.getElementById('ssl-title-sub').textContent = cert.protocol || 'TLS 1.3';
                    document.getElementById('ssl-val-subject').textContent = cert.subject || 'N/A';
                    document.getElementById('ssl-val-issuer').textContent = cert.issuer || 'N/A';
                    document.getElementById('ssl-val-dates').textContent = cert.validTo || 'Valid';
                    document.getElementById('ssl-val-proto').textContent = cert.protocol || 'Encrypted';
                }
                await updateSslPermissionsUI();
            }
        });

        document.querySelectorAll('.sec-perm-list .btn-perm-toggle').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const omniVal = omniboxInput ? omniboxInput.value.trim() : '';
                let origin = '';
                try {
                    const u = new URL(omniVal);
                    if (u.protocol === 'http:' || u.protocol === 'https:') {
                        origin = u.origin;
                    }
                } catch (err) {}
                if (!origin) return;

                const perm = btn.dataset.perm;
                const currentState = btn.dataset.state || 'default';
                const nextState = currentState === 'default' ? 'allow' : (currentState === 'allow' ? 'block' : 'default');
                if (window.noraAPI.setOriginPermission) {
                    await window.noraAPI.setOriginPermission(origin, perm, nextState);
                }
                await updateSslPermissionsUI();
            });
        });

        document.addEventListener('click', (e) => {
            if (!sslPopup.contains(e.target) && e.target !== secIndicator) {
                sslPopup.classList.remove('visible');
            }
        });
    }

    // Reader Mode Clean Overlay Controller
    const btnReaderMode = document.getElementById('btn-reader-mode');
    const readerModeOverlay = document.getElementById('reader-mode-overlay');
    const btnReaderFontDec = document.getElementById('btn-reader-font-dec');
    const btnReaderFontInc = document.getElementById('btn-reader-font-inc');
    const btnReaderTheme = document.getElementById('btn-reader-theme');
    const btnCloseReader = document.getElementById('btn-close-reader');
    const readerTitle = document.getElementById('reader-title');
    const readerByline = document.getElementById('reader-byline');
    const readerContent = document.getElementById('reader-content');
    const readerArticleBody = document.getElementById('reader-article-body');

    let readerFontSize = 18;
    const readerThemes = ['', 'reader-sepia', 'reader-light'];
    let currentReaderThemeIdx = 0;

    async function toggleReaderMode() {
        if (!readerModeOverlay) return;
        if (readerModeOverlay.classList.contains('visible')) {
            readerModeOverlay.classList.remove('visible');
            return;
        }

        if (window.noraAPI.extractReaderContent) {
            readerTitle.textContent = 'Extracting reader content...';
            readerByline.textContent = '';
            readerContent.innerHTML = '<div style="color: #64748b; padding: 20px 0;">Reading article text and cleaning distraction...</div>';
            readerModeOverlay.classList.add('visible');

            try {
                const article = await window.noraAPI.extractReaderContent();
                if (article && (article.contentHtml || article.textLength > 0)) {
                    readerTitle.textContent = article.title || 'Untitled Article';
                    let domain = '';
                    try { if (article.url) domain = new URL(article.url).hostname; } catch (e) {}
                    readerByline.textContent = [article.byline, domain].filter(Boolean).join(' • ');
                    readerContent.innerHTML = article.contentHtml || `<p>${article.title || 'Page content'}</p>`;
                } else {
                    readerTitle.textContent = document.title || 'Reader View';
                    readerByline.textContent = 'No structured article found';
                    readerContent.innerHTML = '<p>Unable to extract clean article text from this page. Reader View works best on blogs, news articles, and documentation pages.</p>';
                }
            } catch (err) {
                readerTitle.textContent = 'Reader View Error';
                readerContent.innerHTML = `<p>Error loading reader content: ${err.message || 'Unknown error'}</p>`;
            }
        }
    }

    if (btnReaderMode) {
        btnReaderMode.addEventListener('click', toggleReaderMode);
    }
    if (btnCloseReader && readerModeOverlay) {
        btnCloseReader.addEventListener('click', () => {
            readerModeOverlay.classList.remove('visible');
        });
    }
    if (btnReaderFontInc && readerArticleBody) {
        btnReaderFontInc.addEventListener('click', () => {
            readerFontSize = Math.min(32, readerFontSize + 2);
            readerArticleBody.style.fontSize = `${readerFontSize}px`;
        });
    }
    if (btnReaderFontDec && readerArticleBody) {
        btnReaderFontDec.addEventListener('click', () => {
            readerFontSize = Math.max(12, readerFontSize - 2);
            readerArticleBody.style.fontSize = `${readerFontSize}px`;
        });
    }
    if (btnReaderTheme && readerModeOverlay) {
        btnReaderTheme.addEventListener('click', () => {
            currentReaderThemeIdx = (currentReaderThemeIdx + 1) % readerThemes.length;
            readerModeOverlay.classList.remove('reader-sepia', 'reader-light');
            if (readerThemes[currentReaderThemeIdx]) {
                readerModeOverlay.classList.add(readerThemes[currentReaderThemeIdx]);
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && readerModeOverlay && readerModeOverlay.classList.contains('visible')) {
            readerModeOverlay.classList.remove('visible');
        }
        if (e.ctrlKey && e.altKey && (e.key === 'r' || e.key === 'R')) {
            e.preventDefault();
            toggleReaderMode();
        }
    });

    // 2. Privacy Shield Dropdown
    const btnPrivacyShield = document.getElementById('btn-privacy-shield');
    const privacyShieldMenu = document.getElementById('privacy-shield-menu');
    const shieldToggle = document.getElementById('shield-toggle');
    const shieldSiteHost = document.getElementById('shield-site-host');
    const shieldStatTrackers = document.getElementById('shield-stat-trackers');
    const shieldStatCookies = document.getElementById('shield-stat-cookies');

    if (btnPrivacyShield && privacyShieldMenu) {
        btnPrivacyShield.addEventListener('click', async (e) => {
            e.stopPropagation();
            privacyShieldMenu.classList.toggle('visible');
            if (privacyShieldMenu.classList.contains('visible') && window.noraAPI.getSiteShield) {
                const omniVal = omniboxInput ? omniboxInput.value : '';
                let host = 'Current Website';
                try { host = new URL(omniVal).hostname; } catch (e) { host = omniVal || 'Current Site'; }
                shieldSiteHost.textContent = host;

                const shieldInfo = await window.noraAPI.getSiteShield(host);
                if (shieldToggle) shieldToggle.checked = shieldInfo.enabled !== false;
                if (shieldStatTrackers) shieldStatTrackers.textContent = shieldInfo.trackersBlocked || '0';
                if (shieldStatCookies) shieldStatCookies.textContent = shieldInfo.cookiesBlocked || '0';
            }
        });

        if (shieldToggle) {
            shieldToggle.addEventListener('change', async () => {
                const host = shieldSiteHost.textContent;
                if (window.noraAPI.setSiteShield) {
                    await window.noraAPI.setSiteShield(host, shieldToggle.checked);
                }
            });
        }

        document.addEventListener('click', (e) => {
            if (!privacyShieldMenu.contains(e.target) && e.target !== btnPrivacyShield) {
                privacyShieldMenu.classList.remove('visible');
            }
        });
    }

    // 3. Clear Browsing Data Dialog
    const btnOpenClearData = document.getElementById('btn-open-clear-data');
    const clearDataModal = document.getElementById('clear-data-modal');
    const btnCloseClearData = document.getElementById('btn-close-clear-data');
    const btnCancelClearData = document.getElementById('btn-cancel-clear-data');
    const btnConfirmClearData = document.getElementById('btn-confirm-clear-data');

    if (btnOpenClearData && clearDataModal) {
        btnOpenClearData.addEventListener('click', () => {
            if (privacyShieldMenu) privacyShieldMenu.classList.remove('visible');
            clearDataModal.classList.add('visible');
        });
        const closeClearModal = () => clearDataModal.classList.remove('visible');
        if (btnCloseClearData) btnCloseClearData.addEventListener('click', closeClearModal);
        if (btnCancelClearData) btnCancelClearData.addEventListener('click', closeClearModal);

        if (btnConfirmClearData) {
            btnConfirmClearData.addEventListener('click', async () => {
                const timeRange = document.getElementById('clear-timerange').value;
                const cache = document.getElementById('check-cache').checked;
                const cookies = document.getElementById('check-cookies').checked;
                const hist = document.getElementById('check-history').checked;
                const down = document.getElementById('check-downloads').checked;

                if (window.noraAPI.clearBrowsingData) {
                    await window.noraAPI.clearBrowsingData({
                        timeRange,
                        cache,
                        cookies,
                        history: hist,
                        downloads: down
                    });
                }
                closeClearModal();
            });
        }
    }

    // 4. Quick Notes Slide-Out Panel
    const btnQuickNotes = document.getElementById('btn-quick-notes');
    const quickNotesPanel = document.getElementById('quick-notes-panel');
    const btnCloseNotes = document.getElementById('btn-close-notes');
    const quickScratchpad = document.getElementById('quick-scratchpad');
    const scratchpadStatus = document.getElementById('scratchpad-status');
    const notesListContainer = document.getElementById('notes-list');
    const btnNewNote = document.getElementById('btn-new-note');

    async function loadNotesPanel() {
        if (!window.noraAPI.getQuickNote) return;
        const qn = await window.noraAPI.getQuickNote();
        if (quickScratchpad && qn) quickScratchpad.value = qn.content || '';

        if (window.noraAPI.getNotes && notesListContainer) {
            const allNotes = await window.noraAPI.getNotes();
            notesListContainer.innerHTML = '';
            if (!Array.isArray(allNotes) || allNotes.length === 0) {
                notesListContainer.innerHTML = '<div style="font-size:12px;color:var(--nora-text-muted);text-align:center;padding:12px 0;">No saved notes yet</div>';
            } else {
                allNotes.forEach(n => {
                    const card = document.createElement('div');
                    card.className = 'note-card';
                    card.innerHTML = `
                        <div class="note-card-title">${n.title || 'Untitled'}</div>
                        <div class="note-card-preview">${n.content || ''}</div>
                    `;
                    card.addEventListener('click', async () => {
                        if (quickScratchpad) {
                            quickScratchpad.value = n.content || '';
                            if (window.noraAPI.setQuickNote) await window.noraAPI.setQuickNote(n.content);
                        }
                    });
                    notesListContainer.appendChild(card);
                });
            }
        }
    }

    if (btnQuickNotes && quickNotesPanel) {
        btnQuickNotes.addEventListener('click', async () => {
            quickNotesPanel.classList.toggle('visible');
            if (quickNotesPanel.classList.contains('visible')) {
                await loadNotesPanel();
            }
            reportViewBounds();
        });
        if (btnCloseNotes) {
            btnCloseNotes.addEventListener('click', () => {
                quickNotesPanel.classList.remove('visible');
                reportViewBounds();
            });
        }
        if (quickScratchpad) {
            let noteTimer = null;
            quickScratchpad.addEventListener('input', () => {
                if (scratchpadStatus) scratchpadStatus.textContent = 'Saving...';
                clearTimeout(noteTimer);
                noteTimer = setTimeout(async () => {
                    if (window.noraAPI.setQuickNote) {
                        await window.noraAPI.setQuickNote(quickScratchpad.value);
                        if (scratchpadStatus) scratchpadStatus.textContent = 'Saved';
                    }
                }, 400);
            });
        }
        if (btnNewNote) {
            btnNewNote.addEventListener('click', async () => {
                if (window.noraAPI.createNote) {
                    const newNote = await window.noraAPI.createNote({
                        title: 'Quick Note ' + new Date().toLocaleTimeString(),
                        content: quickScratchpad ? quickScratchpad.value : ''
                    });
                    await loadNotesPanel();
                }
            });
        }
    }

    // 5. Password Vault Modal
    const btnPasswords = document.getElementById('btn-passwords');
    const passwordModal = document.getElementById('password-vault-modal');
    const btnCloseVault = document.getElementById('btn-close-vault');
    const vaultLockView = document.getElementById('vault-lock-view');
    const vaultAccountsView = document.getElementById('vault-accounts-view');
    const vaultMasterInput = document.getElementById('vault-master-input');
    const btnVaultUnlock = document.getElementById('btn-vault-unlock');
    const vaultErrorMsg = document.getElementById('vault-error-msg');
    const vaultAccountsList = document.getElementById('vault-accounts-list');
    const btnVaultLockNow = document.getElementById('btn-vault-lock-now');
    const btnVaultGenerate = document.getElementById('btn-vault-generate-pass');
    const btnVaultAddAccount = document.getElementById('btn-vault-add-account');

    const vaultSearchInput = document.getElementById('vault-search-input');
    const btnVaultExport = document.getElementById('btn-vault-export-pass');
    const btnVaultImport = document.getElementById('btn-vault-import-pass');
    let allVaultAccounts = [];

    function renderVaultAccountsList(accs) {
        vaultAccountsList.innerHTML = '';
        if (!Array.isArray(accs) || accs.length === 0) {
            vaultAccountsList.innerHTML = '<div style="font-size:12px;color:var(--nora-text-muted);text-align:center;padding:20px 0;">No accounts found</div>';
            return;
        }
        accs.forEach(a => {
            const item = document.createElement('div');
            item.className = 'vault-acc-card';
            item.innerHTML = `
                <div class="vault-acc-info">
                    <span class="vault-acc-title">${a.title || a.origin}</span>
                    <span class="vault-acc-user">${a.username}</span>
                </div>
                <div class="vault-acc-btns">
                    <button class="reading-item-btn btn-copy-user">User</button>
                    <button class="reading-item-btn btn-copy-pass">Pass</button>
                    <button class="reading-item-btn btn-edit-acc">Edit</button>
                    <button class="reading-item-btn btn-del-acc">×</button>
                </div>
            `;
            item.querySelector('.btn-copy-user').addEventListener('click', () => {
                navigator.clipboard.writeText(a.username);
            });
            item.querySelector('.btn-copy-pass').addEventListener('click', async () => {
                const passObj = await window.noraAPI.getPasswordAccount(a.id);
                if (passObj && passObj.password) {
                    navigator.clipboard.writeText(passObj.password);
                }
            });
            item.querySelector('.btn-edit-acc').addEventListener('click', async () => {
                const newUsername = prompt('Edit Username / Email:', a.username);
                if (newUsername !== null) {
                    const newPassword = prompt('Edit Password (leave blank to keep current):');
                    const updates = { username: newUsername };
                    if (newPassword) updates.password = newPassword;
                    await window.noraAPI.updatePasswordAccount(a.id, updates);
                    await loadVaultAccounts();
                }
            });
            item.querySelector('.btn-del-acc').addEventListener('click', async () => {
                await window.noraAPI.deletePasswordAccount(a.id);
                await loadVaultAccounts();
            });
            vaultAccountsList.appendChild(item);
        });
    }

    async function loadVaultAccounts() {
        if (!window.noraAPI.getPasswordAccounts) return;
        try {
            allVaultAccounts = await window.noraAPI.getPasswordAccounts();
            const query = (vaultSearchInput ? vaultSearchInput.value : '').toLowerCase().trim();
            const filtered = query
                ? allVaultAccounts.filter(a =>
                    (a.title && a.title.toLowerCase().includes(query)) ||
                    (a.origin && a.origin.toLowerCase().includes(query)) ||
                    (a.username && a.username.toLowerCase().includes(query))
                  )
                : allVaultAccounts;
            renderVaultAccountsList(filtered);
        } catch (e) {
            console.warn('Load vault accounts error:', e.message);
        }
    }

    if (vaultSearchInput) {
        vaultSearchInput.addEventListener('input', () => {
            const query = vaultSearchInput.value.toLowerCase().trim();
            const filtered = query
                ? allVaultAccounts.filter(a =>
                    (a.title && a.title.toLowerCase().includes(query)) ||
                    (a.origin && a.origin.toLowerCase().includes(query)) ||
                    (a.username && a.username.toLowerCase().includes(query))
                  )
                : allVaultAccounts;
            renderVaultAccountsList(filtered);
        });
    }

    if (btnPasswords && passwordModal) {
        btnPasswords.addEventListener('click', async () => {
            passwordModal.classList.add('visible');
            const status = window.noraAPI.getPasswordStatus ? await window.noraAPI.getPasswordStatus() : { unlocked: false };
            if (status.unlocked) {
                vaultLockView.style.display = 'none';
                vaultAccountsView.style.display = 'block';
                await loadVaultAccounts();
            } else {
                vaultLockView.style.display = 'block';
                vaultAccountsView.style.display = 'none';
                if (vaultMasterInput) vaultMasterInput.value = '';
                if (vaultErrorMsg) vaultErrorMsg.textContent = '';
            }
        });

        if (btnCloseVault) {
            btnCloseVault.addEventListener('click', () => passwordModal.classList.remove('visible'));
        }

        if (btnVaultUnlock) {
            btnVaultUnlock.addEventListener('click', async () => {
                const pass = vaultMasterInput.value;
                if (!pass) return;
                try {
                    const status = await window.noraAPI.getPasswordStatus();
                    if (!status.configured) {
                        await window.noraAPI.setupMasterPassword(pass);
                    } else {
                        await window.noraAPI.unlockPasswordVault(pass);
                    }
                    vaultLockView.style.display = 'none';
                    vaultAccountsView.style.display = 'block';
                    await loadVaultAccounts();
                } catch (err) {
                    if (vaultErrorMsg) vaultErrorMsg.textContent = err.message || 'Invalid Master Password';
                }
            });
        }

        if (btnVaultLockNow) {
            btnVaultLockNow.addEventListener('click', async () => {
                if (window.noraAPI.lockPasswordVault) await window.noraAPI.lockPasswordVault();
                vaultAccountsView.style.display = 'none';
                vaultLockView.style.display = 'block';
            });
        }

        if (btnVaultGenerate) {
            btnVaultGenerate.addEventListener('click', async () => {
                if (window.noraAPI.generatePassword) {
                    const gen = await window.noraAPI.generatePassword({ length: 18 });
                    navigator.clipboard.writeText(gen.password);
                    alert(`Generated Secure Password (${gen.entropyBits} bits entropy):\n\n${gen.password}\n\nCopied to clipboard!`);
                }
            });
        }

        if (btnVaultAddAccount) {
            btnVaultAddAccount.addEventListener('click', async () => {
                const url = prompt('Website URL (e.g. https://github.com):');
                if (!url) return;
                const username = prompt('Username or Email:');
                if (!username) return;
                const password = prompt('Password:');
                if (!password) return;

                await window.noraAPI.addPasswordAccount({ url, username, password });
                await loadVaultAccounts();
            });
        }

        if (btnVaultExport) {
            btnVaultExport.addEventListener('click', async () => {
                const pass = prompt('Enter Master Password to authorize export:');
                if (!pass) return;
                try {
                    const data = await window.noraAPI.exportPasswords(pass, 'json');
                    const blob = new Blob([data], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `nora-passwords-export-${Date.now()}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    alert('Password vault successfully exported!');
                } catch (e) {
                    alert('Export failed: ' + e.message);
                }
            });
        }

        if (btnVaultImport) {
            btnVaultImport.addEventListener('click', async () => {
                const pass = prompt('Enter Master Password to authorize import:');
                if (!pass) return;
                const jsonStr = prompt('Paste exported JSON data:');
                if (!jsonStr) return;
                try {
                    const res = await window.noraAPI.importPasswords(jsonStr, pass);
                    alert(`Import finished! Imported: ${res.imported}, Skipped: ${res.skipped}`);
                    await loadVaultAccounts();
                } catch (e) {
                    alert('Import failed: ' + e.message);
                }
            });
        }
    }

    // 6. Browser Performance Monitor Modal
    const btnPerformance = document.getElementById('btn-performance');
    const perfModal = document.getElementById('performance-modal');
    const btnClosePerf = document.getElementById('btn-close-perf');
    const btnRefreshPerf = document.getElementById('btn-refresh-perf');
    const btnClearLogs = document.getElementById('btn-clear-logs');

    async function loadPerformanceData() {
        if (!window.noraAPI.getPerformanceMetrics) return;
        const metrics = await window.noraAPI.getPerformanceMetrics();
        const storage = window.noraAPI.getStorageUsage ? await window.noraAPI.getStorageUsage() : { totalDataMB: '0' };
        const logs = window.noraAPI.getErrorLogs ? await window.noraAPI.getErrorLogs(20) : [];

        document.getElementById('perf-val-ram').textContent = (metrics.totalMemoryMB || '0') + ' MB';
        document.getElementById('perf-val-cpu').textContent = (metrics.cpuUsagePercent || '0') + ' %';
        document.getElementById('perf-val-processes').textContent = metrics.processCount || '1';
        document.getElementById('perf-val-storage').textContent = (storage.totalDataMB || '0') + ' MB';

        const rowsContainer = document.getElementById('perf-tabs-rows');
        rowsContainer.innerHTML = '';
        if (metrics.tabs && metrics.tabs.length > 0) {
            metrics.tabs.forEach(t => {
                const row = document.createElement('div');
                row.className = 'perf-table-row';
                row.innerHTML = `
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${t.title || 'Tab'}</span>
                    <span>${t.memoryMB} MB</span>
                    <span>${t.cpuPercent} %</span>
                `;
                rowsContainer.appendChild(row);
            });
        } else {
            rowsContainer.innerHTML = '<div class="perf-table-row"><span style="grid-column:1/-1;text-align:center;color:var(--nora-text-muted);">No active tabs</span></div>';
        }

        const logsContainer = document.getElementById('perf-logs-container');
        if (!logs || logs.length === 0) {
            logsContainer.textContent = 'No recorded errors. System running cleanly.';
        } else {
            logsContainer.textContent = logs.map(l => `[${l.timestamp}] ${l.message || JSON.stringify(l)}`).join('\n');
        }
    }

    if (btnPerformance && perfModal) {
        btnPerformance.addEventListener('click', async () => {
            perfModal.classList.add('visible');
            await loadPerformanceData();
        });
        if (btnClosePerf) btnClosePerf.addEventListener('click', () => perfModal.classList.remove('visible'));
        if (btnRefreshPerf) btnRefreshPerf.addEventListener('click', loadPerformanceData);
        if (btnClearLogs) {
            btnClearLogs.addEventListener('click', async () => {
                if (window.noraAPI.clearErrorLogs) await window.noraAPI.clearErrorLogs();
                await loadPerformanceData();
            });
        }
    }

    // 7. Focus Mode & Distraction-Free Toggle
    const btnFocusMode = document.getElementById('btn-focus-mode');
    const btnExitFocus = document.getElementById('btn-exit-focus');

    function toggleFocusUI() {
        document.body.classList.toggle('focus-mode-active');
        if (window.noraAPI.toggleFocusMode) window.noraAPI.toggleFocusMode();
        reportViewBounds();
    }

    if (btnFocusMode) btnFocusMode.addEventListener('click', toggleFocusUI);
    if (btnExitFocus) btnExitFocus.addEventListener('click', toggleFocusUI);

    // 8. Screenshot Capture
    const btnScreenshot = document.getElementById('btn-screenshot');
    if (btnScreenshot) {
        btnScreenshot.addEventListener('click', async () => {
            try {
                if (window.noraAPI.captureScreenshot) {
                    const res = await window.noraAPI.captureScreenshot({ type: 'viewport', destination: 'file' });
                    alert(`Screenshot captured successfully!\nSaved to: ${res.filePath}`);
                }
            } catch (err) {
                alert('Screenshot error: ' + err.message);
            }
        });
    }

    // ==============================================================
    // PLAN E: ADVANCED EXTENSIONS & PWA UI WIRING
    // ==============================================================
    function escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/[&<>"']/g, m => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[m]));
    }

    const btnExtensions = document.getElementById('btn-extensions');
    const extensionsModal = document.getElementById('extensions-modal');
    const btnCloseExtensions = document.getElementById('btn-close-extensions');
    const btnLoadUnpacked = document.getElementById('btn-load-unpacked-ext');
    const btnRefreshExtensions = document.getElementById('btn-refresh-extensions');
    const extensionsList = document.getElementById('extensions-list');

    const pwaManageModal = document.getElementById('pwa-manage-modal');
    const btnManagePwas = document.getElementById('btn-manage-pwas');
    const btnClosePwaModal = document.getElementById('btn-close-pwa-modal');
    const pwaList = document.getElementById('pwa-list');
    const btnPwaInstall = document.getElementById('btn-pwa-install');

    async function renderExtensionsList() {
        if (!extensionsList || !window.noraAPI.getAllExtensions) return;
        extensionsList.innerHTML = '<div style="text-align:center;color:var(--nora-text-muted);padding:20px;">Loading extensions...</div>';
        try {
            const exts = await window.noraAPI.getAllExtensions();
            extensionsList.innerHTML = '';
            if (!exts || exts.length === 0) {
                extensionsList.innerHTML = `
                    <div class="ext-empty-state">
                        <div style="margin-bottom:12px;color:var(--nora-accent);display:flex;justify-content:center;">
                            <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11H19V7a2 2 0 0 0-2-2h-4V3.5a2.5 2.5 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.8h1.5a2.5 2.5 0 0 1 0 5H2V20a2 2 0 0 0 2 2h3.8v-1.5a2.5 2.5 0 0 1 5 0V22H17a2 2 0 0 0 2-2v-4h1.5a2.5 2.5 0 0 0 0-5z"></path></svg>
                        </div>
                        <div style="font-weight:600;margin-bottom:4px;">No Extensions Installed</div>
                        <div>Click "Load Unpacked Extension" above to load a Chrome extension directory.</div>
                    </div>
                `;
                return;
            }

            exts.forEach(ext => {
                const card = document.createElement('div');
                card.className = 'ext-card';
                const perms = (ext.permissions || []).slice(0, 3).map(p => `<span class="ext-tag">${escapeHtml(p)}</span>`).join('');
                card.innerHTML = `
                    <div class="ext-info-left">
                        <div class="ext-icon-box">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11H19V7a2 2 0 0 0-2-2h-4V3.5a2.5 2.5 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.8h1.5a2.5 2.5 0 0 1 0 5H2V20a2 2 0 0 0 2 2h3.8v-1.5a2.5 2.5 0 0 1 5 0V22H17a2 2 0 0 0 2-2v-4h1.5a2.5 2.5 0 0 0 0-5z"></path></svg>
                        </div>
                        <div class="ext-meta">
                            <div class="ext-name-row">
                                <span class="ext-name">${escapeHtml(ext.name || 'Unnamed Extension')}</span>
                                <span class="ext-ver">v${escapeHtml(ext.version || '1.0.0')}</span>
                            </div>
                            <div class="ext-desc">${escapeHtml(ext.description || 'Chromium Extension')}</div>
                            <div class="ext-tags">
                                <span class="ext-tag">MV${ext.manifestVersion || 3}</span>
                                ${perms}
                            </div>
                        </div>
                    </div>
                    <div class="ext-actions-right">
                        <label class="switch" title="Toggle extension state">
                            <input type="checkbox" class="ext-toggle" data-id="${ext.id}" ${ext.enabled ? 'checked' : ''}>
                            <span class="slider round"></span>
                        </label>
                        <button class="icon-btn-small btn-remove-ext" data-id="${ext.id}" title="Remove extension">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        </button>
                    </div>
                `;

                const toggle = card.querySelector('.ext-toggle');
                toggle.addEventListener('change', async (e) => {
                    const id = e.target.dataset.id;
                    if (e.target.checked) {
                        await window.noraAPI.enableExtension(id);
                    } else {
                        await window.noraAPI.disableExtension(id);
                    }
                });

                const btnRemove = card.querySelector('.btn-remove-ext');
                btnRemove.addEventListener('click', async () => {
                    const id = btnRemove.dataset.id;
                    if (confirm('Are you sure you want to remove this extension?')) {
                        await window.noraAPI.removeExtension(id);
                        await renderExtensionsList();
                    }
                });

                extensionsList.appendChild(card);
            });
        } catch (err) {
            extensionsList.innerHTML = `<div class="ext-empty-state" style="color:#ef4444;">Error loading extensions: ${escapeHtml(err.message)}</div>`;
        }
    }

    async function renderPwaList() {
        if (!pwaList || !window.noraAPI.getAllPwas) return;
        pwaList.innerHTML = '<div style="text-align:center;color:var(--nora-text-muted);padding:20px;">Loading web apps...</div>';
        try {
            const apps = await window.noraAPI.getAllPwas();
            pwaList.innerHTML = '';
            if (!apps || apps.length === 0) {
                pwaList.innerHTML = `
                    <div class="pwa-empty-state">
                        <div style="margin-bottom:12px;color:var(--nora-accent);display:flex;justify-content:center;">
                            <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                        </div>
                        <div style="font-weight:600;margin-bottom:4px;">No Web Apps Installed</div>
                        <div>Browse to any web page and click the install icon in the address bar.</div>
                    </div>
                `;
                return;
            }

            apps.forEach(app => {
                const card = document.createElement('div');
                card.className = 'pwa-card';
                card.innerHTML = `
                    <div class="pwa-info">
                        <div class="pwa-icon-box">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                        </div>
                        <div class="pwa-meta">
                            <div class="pwa-meta-name">${escapeHtml(app.name || 'Web App')}</div>
                            <div class="pwa-meta-url">${escapeHtml(app.url || '')}</div>
                        </div>
                    </div>
                    <div class="pwa-actions">
                        <button class="btn-primary btn-launch-pwa" data-id="${app.id}" style="padding:4px 10px;font-size:11px;">Launch</button>
                        <button class="btn-danger-outline btn-uninstall-pwa" data-id="${app.id}" style="padding:4px 10px;font-size:11px;">Uninstall</button>
                    </div>
                `;

                card.querySelector('.btn-launch-pwa').addEventListener('click', async () => {
                    await window.noraAPI.launchPwa(app.id);
                });

                card.querySelector('.btn-uninstall-pwa').addEventListener('click', async () => {
                    if (confirm(`Uninstall ${app.name}?`)) {
                        await window.noraAPI.uninstallPwa(app.id);
                        await renderPwaList();
                    }
                });

                pwaList.appendChild(card);
            });
        } catch (err) {
            pwaList.innerHTML = `<div class="pwa-empty-state" style="color:#ef4444;">Error loading web apps: ${escapeHtml(err.message)}</div>`;
        }
    }

    if (btnExtensions && extensionsModal) {
        btnExtensions.addEventListener('click', async () => {
            extensionsModal.classList.add('visible');
            await renderExtensionsList();
        });
        if (btnCloseExtensions) btnCloseExtensions.addEventListener('click', () => extensionsModal.classList.remove('visible'));
        if (btnRefreshExtensions) btnRefreshExtensions.addEventListener('click', renderExtensionsList);
        if (btnLoadUnpacked) {
            btnLoadUnpacked.addEventListener('click', async () => {
                const res = await window.noraAPI.loadExtension();
                if (res && res.success) {
                    await renderExtensionsList();
                } else if (res && res.error) {
                    alert('Failed to load extension: ' + res.error);
                }
            });
        }
        if (btnManagePwas) {
            btnManagePwas.addEventListener('click', async () => {
                extensionsModal.classList.remove('visible');
                pwaManageModal.classList.add('visible');
                await renderPwaList();
            });
        }
    }

    if (pwaManageModal && btnClosePwaModal) {
        btnClosePwaModal.addEventListener('click', () => pwaManageModal.classList.remove('visible'));
    }

    if (btnPwaInstall) {
        btnPwaInstall.addEventListener('click', async () => {
            const tabs = await window.noraAPI.getAllTabs();
            const currentTab = tabs.find(t => t.active) || tabs[0];
            const detect = await window.noraAPI.detectPwa(currentTab ? currentTab.id : null);
            const appName = prompt('Install site as standalone desktop app?', detect?.manifest?.name || currentTab?.title || 'Web Application');
            if (appName) {
                await window.noraAPI.installPwa({
                    name: appName,
                    url: currentTab?.url || 'https://www.google.com',
                    icon: detect?.manifest?.icons?.[0]?.src || null,
                    themeColor: detect?.manifest?.theme_color || '#0a0c10'
                });
                alert(`App "${appName}" installed successfully!\nLaunch anytime from the Extensions & Apps menu.`);
            }
        });
    }

    // ==========================================
    // 17. PROFILE SWITCHER DROPDOWN
    // ==========================================
    const profileDropdown = document.getElementById('profile-dropdown-menu');
    const profileBadgeAvatar = document.getElementById('profile-dropdown-avatar');
    const profileDropdownName = document.getElementById('profile-dropdown-name');
    const profileListItems = document.getElementById('profile-list-items') || document.getElementById('profile-menu-list');
    const btnProfileAdd = document.getElementById('btn-profile-add') || document.getElementById('btn-create-profile-quick');
    const btnProfileManage = document.getElementById('btn-profile-manage') || document.getElementById('btn-manage-profiles-link');
    const profileActiveName = document.getElementById('profile-active-name');
    const btnProfilePill = document.getElementById('btn-profile-pill');

    async function updateProfileDropdownUI() {
        if (!window.noraAPI.getAllProfiles) return;
        try {
            const profiles = await window.noraAPI.getAllProfiles();
            const activeProfile = window.noraAPI.getActiveProfile ? await window.noraAPI.getActiveProfile() : null;
            const currentId = activeProfile ? activeProfile.id : 'default';
            const currentName = activeProfile ? activeProfile.name : 'Default Profile';

            if (profileDropdownName) profileDropdownName.textContent = currentName;
            if (profileBadgeAvatar) profileBadgeAvatar.textContent = currentName.charAt(0).toUpperCase();
            if (profileActiveName) profileActiveName.textContent = currentName;

            if (profileListItems && Array.isArray(profiles)) {
                profileListItems.innerHTML = '';
                profiles.forEach(p => {
                    const row = document.createElement('div');
                    row.className = 'profile-item-row' + (p.id === currentId ? ' active' : '');
                    row.innerHTML = `
                        <span>${escapeHtml(p.name || p.id)}</span>
                        ${p.id === currentId ? '<span style="font-size:11px;color:#38bdf8;">Active</span>' : ''}
                    `;
                    row.addEventListener('click', async () => {
                        if (p.id !== currentId && window.noraAPI.switchProfile) {
                            await window.noraAPI.switchProfile(p.id);
                            if (profileDropdown) profileDropdown.classList.remove('active');
                            await updateProfileDropdownUI();
                        }
                    });
                    profileListItems.appendChild(row);
                });
            }
        } catch (e) {
            console.warn('Profile dropdown update error:', e.message);
        }
    }
    updateProfileDropdownUI();

    if (btnProfilePill && profileDropdown) {
        btnProfilePill.addEventListener('click', async (e) => {
            e.stopPropagation();
            profileDropdown.classList.toggle('active');
            if (profileDropdown.classList.contains('active')) {
                await updateProfileDropdownUI();
            }
        });
    }

    if (btnProfile && profileDropdown) {
        btnProfile.addEventListener('click', async (e) => {
            e.stopPropagation();
            profileDropdown.classList.toggle('active');
            if (profileDropdown.classList.contains('active')) {
                await updateProfileDropdownUI();
            }
        });

        document.addEventListener('click', (e) => {
            if (!profileDropdown.contains(e.target) && e.target !== btnProfile) {
                profileDropdown.classList.remove('active');
            }
        });

        if (btnProfileAdd) {
            btnProfileAdd.addEventListener('click', async () => {
                const name = prompt('Enter new profile name:');
                if (name && window.noraAPI.createProfile) {
                    await window.noraAPI.createProfile(name);
                    await updateProfileDropdownUI();
                }
            });
        }

        if (btnProfileManage) {
            btnProfileManage.addEventListener('click', () => {
                profileDropdown.classList.remove('active');
                window.noraAPI.navigate('nora://settings');
            });
        }
    }

    // ==========================================
    // 18. EXTENSIONS TOOLBAR ACTIONS & POPUPS
    // ==========================================
    const extCluster = document.getElementById('toolbar-extensions-cluster');
    const extPopupDropdown = document.getElementById('extension-popup-dropdown');
    const extPopupTitle = document.getElementById('ext-popup-title');
    const extPopupIframe = document.getElementById('ext-popup-iframe');
    const btnCloseExtPopup = document.getElementById('btn-close-ext-popup');

    async function renderExtensionToolbarActions() {
        if (!extCluster || !window.noraAPI.getActiveExtensionActions) return;
        try {
            const actions = await window.noraAPI.getActiveExtensionActions();
            extCluster.innerHTML = '';
            if (Array.isArray(actions) && actions.length > 0) {
                actions.forEach(action => {
                    const btn = document.createElement('button');
                    btn.className = 'ext-toolbar-btn';
                    btn.title = action.title || action.name || 'Extension Action';
                    if (action.icon) {
                        const img = document.createElement('img');
                        img.src = action.icon;
                        img.alt = action.name;
                        btn.appendChild(img);
                    } else {
                        btn.textContent = (action.name || 'E').charAt(0).toUpperCase();
                    }

                    btn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        if (!extPopupDropdown) return;
                        if (extPopupDropdown.classList.contains('active') && extPopupDropdown.dataset.extId === action.id) {
                            extPopupDropdown.classList.remove('active');
                            return;
                        }

                        const popupUrl = await window.noraAPI.getExtensionPopupUrl(action.id);
                        if (popupUrl) {
                            extPopupDropdown.dataset.extId = action.id;
                            if (extPopupTitle) extPopupTitle.textContent = action.title || action.name;
                            if (extPopupIframe) extPopupIframe.src = popupUrl;
                            extPopupDropdown.classList.add('active');
                        } else {
                            if (window.noraAPI.executeExtensionAction) {
                                await window.noraAPI.executeExtensionAction(action.id);
                            }
                        }
                    });

                    extCluster.appendChild(btn);
                });
            }
        } catch (e) {
            console.warn('Extension toolbar actions error:', e.message);
        }
    }

    if (btnCloseExtPopup && extPopupDropdown) {
        btnCloseExtPopup.addEventListener('click', () => {
            extPopupDropdown.classList.remove('active');
        });
        document.addEventListener('click', (e) => {
            if (!extPopupDropdown.contains(e.target) && (!extCluster || !extCluster.contains(e.target))) {
                extPopupDropdown.classList.remove('active');
            }
        });
    }

    // ==========================================
    // 19. AI ASSISTANT DRAWER PANEL
    // ==========================================
    const btnAiAssistant = document.getElementById('btn-ai-assistant');
    const aiAssistantPanel = document.getElementById('ai-assistant-panel');
    const btnCloseAi = document.getElementById('btn-close-ai');
    const btnClearAi = document.getElementById('btn-clear-ai');
    const aiChatMessages = document.getElementById('ai-chat-messages');
    const aiPromptInput = document.getElementById('ai-prompt-input');
    const btnAiSend = document.getElementById('btn-ai-send');
    const btnAiSummarize = document.getElementById('btn-ai-summarize');
    const btnAiShortcuts = document.getElementById('btn-ai-shortcuts');
    const btnAiPrivacy = document.getElementById('btn-ai-privacy');

    function appendAIMessage(role, text) {
        if (!aiChatMessages) return;
        const msg = document.createElement('div');
        msg.className = `ai-message ${role}`;
        msg.innerHTML = escapeHtml(text).replace(/\n/g, '<br>');
        aiChatMessages.appendChild(msg);
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
    }

    async function sendAIPrompt(customText) {
        const text = customText || (aiPromptInput ? aiPromptInput.value.trim() : '');
        if (!text) return;

        appendAIMessage('user', text);
        if (aiPromptInput && !customText) aiPromptInput.value = '';

        if (!window.noraAPI.askAI) {
            appendAIMessage('assistant', 'AI Assistant service is not available in this environment.');
            return;
        }

        const thinkingMsg = document.createElement('div');
        thinkingMsg.className = 'ai-message assistant';
        thinkingMsg.textContent = 'Thinking...';
        aiChatMessages.appendChild(thinkingMsg);
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;

        try {
            const tabs = await window.noraAPI.getAllTabs();
            const activeTab = tabs.find(t => t.active) || tabs[0] || {};
            const context = {
                title: activeTab.title || 'NORA Tab',
                url: activeTab.url || 'nora://newtab'
            };

            const response = await window.noraAPI.askAI(text, context);
            if (thinkingMsg.parentNode) aiChatMessages.removeChild(thinkingMsg);
            appendAIMessage('assistant', response.text || response.error || 'No response generated.');
        } catch (err) {
            if (thinkingMsg.parentNode) aiChatMessages.removeChild(thinkingMsg);
            appendAIMessage('assistant', 'Error: ' + err.message);
        }
    }

    if (btnAiAssistant && aiAssistantPanel) {
        btnAiAssistant.addEventListener('click', () => {
            aiAssistantPanel.classList.toggle('active');
            reportViewBounds();
            if (aiAssistantPanel.classList.contains('active') && aiPromptInput) {
                aiPromptInput.focus();
            }
        });

        if (btnCloseAi) {
            btnCloseAi.addEventListener('click', () => {
                aiAssistantPanel.classList.remove('active');
                reportViewBounds();
            });
        }

        if (btnClearAi) {
            btnClearAi.addEventListener('click', async () => {
                if (window.noraAPI.clearAIConversation) {
                    await window.noraAPI.clearAIConversation();
                }
                if (aiChatMessages) {
                    aiChatMessages.innerHTML = `
                        <div class="ai-message assistant">
                            Conversation cleared. How can I assist you with your browsing today?
                        </div>
                    `;
                }
            });
        }

        if (btnAiSend) {
            btnAiSend.addEventListener('click', () => sendAIPrompt());
        }

        if (aiPromptInput) {
            aiPromptInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendAIPrompt();
                }
            });
        }

        if (btnAiSummarize) {
            btnAiSummarize.addEventListener('click', () => {
                sendAIPrompt('Summarize the current page and highlight key takeaways.');
            });
        }

        if (btnAiShortcuts) {
            btnAiShortcuts.addEventListener('click', () => {
                sendAIPrompt('What are the essential keyboard shortcuts for NORA Browser?');
            });
        }

        if (btnAiPrivacy) {
            btnAiPrivacy.addEventListener('click', () => {
                sendAIPrompt('Check my security status and active privacy protections.');
            });
        }
    }

    // ==============================================================
    // REAL VPN CONTROLLER & DASHBOARD WIRING
    // ==============================================================
    const btnVpn = document.getElementById('btn-vpn');
    const vpnModal = document.getElementById('vpn-dashboard-modal');
    const btnCloseVpn = document.getElementById('btn-close-vpn');
    const btnVpnToggle = document.getElementById('btn-vpn-toggle');
    const btnVpnSave = document.getElementById('btn-vpn-save');
    const btnVpnTest = document.getElementById('btn-vpn-test');

    const vpnStatusDot = document.getElementById('vpn-status-dot');
    const vpnBadgeChip = document.getElementById('vpn-badge-chip');
    const vpnDuration = document.getElementById('vpn-duration');
    const vpnValIp = document.getElementById('vpn-val-ip');
    const vpnValProto = document.getElementById('vpn-val-proto');
    const vpnValLocation = document.getElementById('vpn-val-location');
    const vpnValKillswitch = document.getElementById('vpn-val-killswitch');
    const vpnAlertBox = document.getElementById('vpn-alert-box');

    const vpnCfgProtocol = document.getElementById('vpn-cfg-protocol');
    const vpnCfgHost = document.getElementById('vpn-cfg-host');
    const vpnCfgPort = document.getElementById('vpn-cfg-port');
    const vpnCfgUser = document.getElementById('vpn-cfg-user');
    const vpnCfgPass = document.getElementById('vpn-cfg-pass');
    const vpnCfgLocation = document.getElementById('vpn-cfg-location');
    const vpnCfgKillswitch = document.getElementById('vpn-cfg-killswitch');
    const vpnCfgDnsleak = document.getElementById('vpn-cfg-dnsleak');
    const vpnCfgWebrtc = document.getElementById('vpn-cfg-webrtc');

    let vpnTimerInterval = null;

    function formatVpnDuration(totalSeconds) {
        if (!totalSeconds || totalSeconds < 0) return '--:--';
        const mins = Math.floor(totalSeconds / 60);
        const secs = totalSeconds % 60;
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    function showVpnAlert(msg, type = 'info') {
        if (!vpnAlertBox) return;
        vpnAlertBox.className = `vpn-alert-box ${type}`;
        vpnAlertBox.textContent = msg;
        vpnAlertBox.style.display = 'block';
    }

    function hideVpnAlert() {
        if (!vpnAlertBox) return;
        vpnAlertBox.style.display = 'none';
    }

    async function updateVpnStatusUI() {
        if (!window.noraAPI.getVpnStatus) return;
        try {
            const status = await window.noraAPI.getVpnStatus();
            
            // 1. Update toolbar button status
            if (vpnStatusDot) {
                vpnStatusDot.className = `vpn-status-dot ${status.status || 'not-configured'}`;
            }
            if (btnVpn) {
                const label = status.status === 'connected' ? 'Connected' :
                             status.status === 'connecting' ? 'Connecting...' :
                             status.status === 'error' ? 'Error' :
                             status.status === 'disconnected' ? 'Disconnected' : 'Not Configured';
                btnVpn.title = `NORA VPN (${label})`;
            }

            // 2. Update modal UI if open
            if (vpnBadgeChip) {
                vpnBadgeChip.className = `vpn-badge-chip ${status.status || 'not-configured'}`;
                vpnBadgeChip.textContent = status.status === 'connected' ? 'Connected' :
                                          status.status === 'connecting' ? 'Connecting...' :
                                          status.status === 'error' ? 'Connection Error' :
                                          status.status === 'disconnected' ? 'Disconnected' : 'Not Configured';
            }

            if (btnVpnToggle) {
                if (status.status === 'connected') {
                    btnVpnToggle.textContent = 'Disconnect';
                    btnVpnToggle.className = 'btn-secondary vpn-connect-btn';
                    btnVpnToggle.disabled = false;
                } else if (status.status === 'connecting') {
                    btnVpnToggle.textContent = 'Connecting...';
                    btnVpnToggle.className = 'btn-primary vpn-connect-btn';
                    btnVpnToggle.disabled = true;
                } else {
                    btnVpnToggle.textContent = 'Connect';
                    btnVpnToggle.className = 'btn-primary vpn-connect-btn';
                    btnVpnToggle.disabled = false;
                }
            }

            if (vpnValIp) {
                vpnValIp.textContent = status.currentIp || 'Not Connected';
            }
            if (vpnValProto) {
                vpnValProto.textContent = status.protocol ? status.protocol.toUpperCase() + ' (Remote DNS)' : 'SOCKS5h';
            }
            if (vpnValLocation) {
                vpnValLocation.textContent = status.locationName || (status.serverHost ? `${status.serverHost}:${status.serverPort}` : 'Not Configured');
            }
            if (vpnValKillswitch) {
                vpnValKillswitch.textContent = status.killSwitchActive ? 'Active (Armored)' : (status.config?.killSwitch ? 'Arming on Connect' : 'Disabled');
            }

            // Duration timer
            if (status.status === 'connected') {
                if (!vpnTimerInterval) {
                    vpnTimerInterval = setInterval(async () => {
                        const s = await window.noraAPI.getVpnStatus();
                        if (vpnDuration && s.status === 'connected') {
                            vpnDuration.textContent = `Duration: ${formatVpnDuration(s.durationSeconds)}`;
                        }
                    }, 1000);
                }
                if (vpnDuration) {
                    vpnDuration.textContent = `Duration: ${formatVpnDuration(status.durationSeconds)}`;
                }
            } else {
                if (vpnTimerInterval) {
                    clearInterval(vpnTimerInterval);
                    vpnTimerInterval = null;
                }
                if (vpnDuration) {
                    vpnDuration.textContent = 'Duration: --:--';
                }
            }
        } catch (err) {
            console.error('VPN status update failed:', err);
        }
    }

    async function loadVpnConfigIntoForm() {
        if (!window.noraAPI.getVpnConfig) return;
        try {
            const cfg = await window.noraAPI.getVpnConfig();
            if (vpnCfgProtocol) vpnCfgProtocol.value = cfg.protocol || 'socks5';
            if (vpnCfgHost) vpnCfgHost.value = cfg.serverHost || '';
            if (vpnCfgPort) vpnCfgPort.value = cfg.serverPort || 1080;
            if (vpnCfgUser) vpnCfgUser.value = cfg.username || '';
            if (vpnCfgPass) vpnCfgPass.value = cfg.password || '';
            if (vpnCfgLocation) vpnCfgLocation.value = cfg.locationName || '';
            if (vpnCfgKillswitch) vpnCfgKillswitch.checked = Boolean(cfg.killSwitch);
            if (vpnCfgDnsleak) vpnCfgDnsleak.checked = cfg.dnsLeakProtection !== false;
            if (vpnCfgWebrtc) vpnCfgWebrtc.checked = cfg.ipv6Protection !== false;
        } catch (e) {}
    }

    if (btnVpn && vpnModal) {
        btnVpn.addEventListener('click', async () => {
            vpnModal.classList.toggle('visible');
            if (vpnModal.classList.contains('visible')) {
                hideVpnAlert();
                await loadVpnConfigIntoForm();
                await updateVpnStatusUI();
            }
        });

        if (btnCloseVpn) {
            btnCloseVpn.addEventListener('click', () => {
                vpnModal.classList.remove('visible');
            });
        }

        vpnModal.addEventListener('click', (e) => {
            if (e.target === vpnModal) {
                vpnModal.classList.remove('visible');
            }
        });
    }

    if (btnVpnToggle) {
        btnVpnToggle.addEventListener('click', async () => {
            hideVpnAlert();
            const status = await window.noraAPI.getVpnStatus();
            if (status.status === 'connected' || status.status === 'connecting') {
                showVpnAlert('Disconnecting from VPN tunnel...', 'info');
                await window.noraAPI.disconnectVpn();
                hideVpnAlert();
            } else {
                showVpnAlert('Establishing encrypted tunnel...', 'info');
                btnVpnToggle.disabled = true;
                const res = await window.noraAPI.connectVpn();
                btnVpnToggle.disabled = false;
                if (!res.success) {
                    showVpnAlert(`VPN Connection Failed: ${res.reason || 'Server unreachable'}`, 'error');
                } else {
                    showVpnAlert(`Connected! Verified IP: ${res.publicIp || 'Protected'}`, 'success');
                }
            }
            await updateVpnStatusUI();
        });
    }

    if (btnVpnSave) {
        btnVpnSave.addEventListener('click', async () => {
            hideVpnAlert();
            const updates = {
                protocol: vpnCfgProtocol ? vpnCfgProtocol.value : 'socks5',
                serverHost: vpnCfgHost ? vpnCfgHost.value.trim() : '',
                serverPort: vpnCfgPort ? Number(vpnCfgPort.value) || 1080 : 1080,
                username: vpnCfgUser ? vpnCfgUser.value.trim() : '',
                password: vpnCfgPass ? vpnCfgPass.value : '',
                locationName: vpnCfgLocation ? vpnCfgLocation.value.trim() : '',
                killSwitch: vpnCfgKillswitch ? vpnCfgKillswitch.checked : false,
                dnsLeakProtection: vpnCfgDnsleak ? vpnCfgDnsleak.checked : true,
                ipv6Protection: vpnCfgWebrtc ? vpnCfgWebrtc.checked : true
            };

            const res = await window.noraAPI.saveVpnConfig(updates);
            if (res.success) {
                showVpnAlert('VPN configuration saved successfully.', 'success');
                await updateVpnStatusUI();
            } else {
                showVpnAlert(`Failed to save: ${res.error}`, 'error');
            }
        });
    }

    if (btnVpnTest) {
        btnVpnTest.addEventListener('click', async () => {
            const host = vpnCfgHost ? vpnCfgHost.value.trim() : '';
            const port = vpnCfgPort ? Number(vpnCfgPort.value) || 1080 : 1080;
            if (!host) {
                showVpnAlert('Please enter a server host to test.', 'error');
                return;
            }

            showVpnAlert(`Testing connection to ${host}:${port}...`, 'info');
            btnVpnTest.disabled = true;
            const res = await window.noraAPI.testVpnConnection(host, port);
            btnVpnTest.disabled = false;

            if (res.success) {
                showVpnAlert(`Success! Handshake verified (${res.latencyMs}ms roundtrip).`, 'success');
            } else {
                showVpnAlert(`Test failed: ${res.reason || 'Unreachable'}`, 'error');
            }
        });
    }

    // Initial VPN status load
    if (window.noraAPI.getVpnStatus) {
        updateVpnStatusUI();
    }

    await renderExtensionToolbarActions();
    await updateProfileDropdownUI();
    await loadWorkspaces();
    await loadTabs();
});
