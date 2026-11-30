// ==========================================
// NORA BROWSER - RENDERER CONTROLLER
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
    // Check if running in Electron environment with noraAPI
    if (!window.noraAPI) {
        console.warn('noraAPI is not available. Please run within Electron.');
        return;
    }

    const isNothingWindow = new URLSearchParams(window.location.search).get('nothing') === '1';
    if (isNothingWindow) {
        document.body.classList.add('nothing-window');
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
    const btnToolbarZoomIn = document.getElementById('btn-toolbar-zoom-in');
    const btnToolbarZoomOut = document.getElementById('btn-toolbar-zoom-out');
    const toolbarZoomBadge = document.getElementById('toolbar-zoom-badge');

    let currentActiveTabId = null;
    let contextMenuTargetTabId = null;
    let isCurrentPageLoading = false;
    let currentSettings = null;
    let currentWorkspaces = [];
    let currentActiveWorkspace = null;
    let currentTabGroups = [];
    let currentSplitState = { enabled: false };

    // ==========================================
    // CENTRALIZED OVERLAY CONTROL
    // ==========================================
    const openOverlays = new Set();
    let lastOverlayState = null;

    function setOverlay(isOpen) {
        const next = Boolean(isOpen);
        if (lastOverlayState === next) return;
        lastOverlayState = next;
        if (window.noraAPI) {
            if (typeof window.noraAPI.setOverlay === 'function') {
                window.noraAPI.setOverlay(next);
            } else if (typeof window.noraAPI.setOverlayState === 'function') {
                window.noraAPI.setOverlayState(next);
            }
        }
    }

    function syncOverlayState() {
        const anyVisible = document.querySelectorAll(
            '.modal-overlay.visible, .modal.visible, .app-dropdown-menu.visible, .workspaces-menu.visible, .split-menu.visible, .media-center-popup.visible, .security-popup.visible, .privacy-shield-menu.visible, .nora-auth-popover.visible, .tab-context-menu.visible, .extension-popup-dropdown.active, #ai-assistant-panel.fullscreen-mode.active'
        );
        const isOpen = anyVisible.length > 0 || openOverlays.size > 0;
        setOverlay(isOpen);
    }

    // Observe DOM for any modal/panel visibility change
    const overlayObserver = new MutationObserver(() => {
        syncOverlayState();
    });
    overlayObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'style'],
        subtree: true
    });

    // Global backdrop click for all modals
    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('visible');
                openOverlays.delete(modal.id);
                syncOverlayState();
            }
        });
    });

    // Global Escape key to dismiss any open modal/panel
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll(
                '.modal-overlay.visible, .app-dropdown-menu.visible, .workspaces-menu.visible, .split-menu.visible, .media-center-popup.visible, .security-popup.visible, .privacy-shield-menu.visible, .nora-auth-popover.visible, .reading-list-panel.visible, .quick-notes-panel.visible, .tab-context-menu.visible, .extension-popup-dropdown.active'
            ).forEach(el => {
                el.classList.remove('visible');
                el.classList.remove('active');
            });
            openOverlays.clear();
            const aiMoreDrop = document.getElementById('ai-more-dropdown');
            if (aiMoreDrop) aiMoreDrop.style.display = 'none';
            if (typeof window.__noraEndLiveVoiceCall === 'function') {
                window.__noraEndLiveVoiceCall();
            }
            setOverlay(false);
            reportViewBounds();
        }
    });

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
        setTimeout(reportViewBounds, 50);
    });

    if (window.noraAPI.onHtmlFullscreenChanged) {
        window.noraAPI.onHtmlFullscreenChanged((isFs) => {
            document.body.classList.toggle('html-fullscreen', Boolean(isFs));
            reportViewBounds();
            setTimeout(reportViewBounds, 60);
        });
    }

    // ==========================================
    // 2. VIEW CONTAINER BOUNDS REPORTING
    // ==========================================

    function syncAiFullscreenBounds() {
        const panel = document.getElementById('ai-assistant-panel');
        if (!panel || !panel.classList.contains('fullscreen-mode') || !webViewContainer) return;
        const rect = webViewContainer.getBoundingClientRect();
        panel.style.top = `${Math.max(0, Math.round(rect.top))}px`;
        panel.style.height = `${Math.max(200, Math.round(rect.height))}px`;
        panel.style.bottom = 'auto';
        panel.style.left = '0px';
        panel.style.width = '100%';
    }

    function reportViewBounds() {
        if (!webViewContainer) return;
        syncAiFullscreenBounds();
        const rect = webViewContainer.getBoundingClientRect();
        let topOffset = 0;
        const trBar = document.getElementById('translate-popup-bar');
        if (trBar && trBar.classList.contains('visible')) {
            const trRect = trBar.getBoundingClientRect();
            topOffset = Math.max(54, Math.round(trRect.bottom - rect.top + 6));
        }
        const omniDd = document.getElementById('omnibox-dropdown');
        if (omniDd && omniDd.classList.contains('visible')) {
            const ddRect = omniDd.getBoundingClientRect();
            if (ddRect.height > 0) {
                topOffset = Math.max(topOffset, Math.round(ddRect.bottom - rect.top + 6));
            }
        }
        window.noraAPI.setViewBounds({
            x: Math.round(rect.left),
            y: Math.round(rect.top) + topOffset,
            width: Math.max(100, Math.round(rect.width)),
            height: Math.max(100, Math.round(rect.height) - topOffset)
        });
    }

    const resizeObserver = new ResizeObserver(() => {
        reportViewBounds();
    });
    resizeObserver.observe(webViewContainer);
    window.addEventListener('resize', reportViewBounds);

    // Initial bounds report
    requestAnimationFrame(() => reportViewBounds());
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
        titleEl.textContent = tab.title || 'New Tab';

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
            (tab.discarded ? ' discarded' : '') +
            (tab.isPrivate ? ' nothing-tab' : '');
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

        if (tab.isPrivate) {
            const nothingBadge = document.createElement('span');
            nothingBadge.className = 'tab-nothing-badge';
            nothingBadge.title = 'Nothing Tab (Zero history & ephemeral session)';
            nothingBadge.textContent = 'Nothing';
            tabEl.appendChild(nothingBadge);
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
        if (window.noraAPI && window.noraAPI.getZoom) {
            window.noraAPI.getZoom(currentActiveTabId).then(pct => {
                updateZoomUI(pct);
            }).catch(() => {});
        }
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
        if (aiAssistantPanel && aiAssistantPanel.classList.contains('fullscreen-mode') && typeof setAiPanelOpen === 'function') {
            await setAiPanelOpen(false);
        }
        const newTab = await window.noraAPI.createTab('nora://newtab');
        if (newTab) {
            currentActiveTabId = newTab.id;
            if (!document.querySelector(`.tab[data-tab-id="${newTab.id}"]`)) {
                tabsListEl.appendChild(createTabElement(newTab));
            }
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

    // Failsafe: never stay stuck on "Loading NORA Web Engine..." at startup or on any new tab
    setTimeout(() => {
        if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
        reportViewBounds();
    }, 700);
    window.noraAPI.getAllTabs().then((tabs) => {
        if (Array.isArray(tabs) && tabs.length > 0 && webViewPlaceholder) {
            webViewPlaceholder.style.display = 'none';
            reportViewBounds();
        }
    }).catch(() => {});

    window.noraAPI.onTabUpdated((tab) => {
        if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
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

    let isNavigatingBack = false;
    let isNavigatingForward = false;

    btnBack.addEventListener('click', async () => {
        if (isNavigatingBack) return;
        isNavigatingBack = true;
        try {
            if (aiAssistantPanel && aiAssistantPanel.classList.contains('fullscreen-mode') && typeof setAiPanelOpen === 'function') {
                await setAiPanelOpen(false);
            }
            await window.noraAPI.goBack();
            if (window.noraAPI.getNavigationStatus) {
                const st = await window.noraAPI.getNavigationStatus().catch(() => null);
                if (st) {
                    btnBack.disabled = !st.canGoBack;
                    btnForward.disabled = !st.canGoForward;
                }
            }
        } finally {
            setTimeout(() => { isNavigatingBack = false; }, 180);
        }
    });
    btnForward.addEventListener('click', async () => {
        if (isNavigatingForward) return;
        isNavigatingForward = true;
        try {
            if (aiAssistantPanel && aiAssistantPanel.classList.contains('fullscreen-mode') && typeof setAiPanelOpen === 'function') {
                await setAiPanelOpen(false);
            }
            await window.noraAPI.goForward();
            if (window.noraAPI.getNavigationStatus) {
                const st = await window.noraAPI.getNavigationStatus().catch(() => null);
                if (st) {
                    btnBack.disabled = !st.canGoBack;
                    btnForward.disabled = !st.canGoForward;
                }
            }
        } finally {
            setTimeout(() => { isNavigatingForward = false; }, 180);
        }
    });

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

    const btnGoogleTranslate = document.getElementById('btn-google-translate');
    const translatePopupBar = document.getElementById('translate-popup-bar');
    const btnTranslateOriginal = document.getElementById('btn-translate-original');
    const btnTranslateTarget = document.getElementById('btn-translate-target');
    const btnTranslateMore = document.getElementById('btn-translate-more');
    const btnTranslateClose = document.getElementById('btn-translate-close');
    const translateLangMenu = document.getElementById('translate-lang-menu');
    const translateStatusText = document.getElementById('translate-status-text');

    let currentTranslateLang = 'hi';
    let currentTranslateLabel = 'Hindi';

    function positionTranslatePopup() {
        if (!translatePopupBar || !btnGoogleTranslate) return;
        const rect = btnGoogleTranslate.getBoundingClientRect();
        const rightPx = Math.max(12, Math.round(window.innerWidth - rect.right));
        translatePopupBar.style.top = `${Math.round(rect.bottom + 8)}px`;
        translatePopupBar.style.right = `${rightPx}px`;
    }

    function updateTranslatePopupTabs(activeLang, detectedLang = '') {
        if (btnTranslateOriginal) {
            btnTranslateOriginal.textContent = detectedLang
                ? `Detected (${detectedLang.toUpperCase()})`
                : 'Detected language';
            btnTranslateOriginal.classList.toggle('active', activeLang === 'original');
        }
        if (btnTranslateTarget) {
            btnTranslateTarget.textContent = currentTranslateLabel;
            btnTranslateTarget.dataset.lang = currentTranslateLang;
            btnTranslateTarget.classList.toggle('active', activeLang !== 'original');
        }
    }

    async function runInPlaceTranslate(lang, label) {
        if (!window.noraAPI || !window.noraAPI.translatePage) return;
        if (lang && lang !== 'original') {
            currentTranslateLang = lang;
            if (label) currentTranslateLabel = label;
        }
        if (translateStatusText) {
            translateStatusText.textContent = lang === 'original' ? 'Restoring...' : `Translating to ${currentTranslateLabel}...`;
        }
        const res = lang === 'original'
            ? await window.noraAPI.restorePageTranslation()
            : await window.noraAPI.translatePage(lang);
        if (res && res.ok) {
            updateTranslatePopupTabs(lang, res.detectedLang || '');
            if (translateStatusText) {
                translateStatusText.textContent = lang === 'original'
                    ? 'Original'
                    : 'Translated';
            }
        } else if (translateStatusText) {
            translateStatusText.textContent = 'Ready';
        }
    }

    async function openGoogleTranslate() {
        if (!translatePopupBar) return;
        const willOpen = !translatePopupBar.classList.contains('visible');
        if (willOpen) {
            positionTranslatePopup();
            if (translateLangMenu) translateLangMenu.style.display = 'none';
            translatePopupBar.classList.add('visible');
            reportViewBounds();
            if (window.noraAPI && window.noraAPI.getPageTranslateState) {
                const st = await window.noraAPI.getPageTranslateState().catch(() => null);
                const activeLang = (st && st.lang) || 'original';
                updateTranslatePopupTabs(activeLang, (st && st.detectedLang) || '');
                if (translateStatusText) {
                    translateStatusText.textContent = activeLang === 'original' ? 'Ready' : `Active: ${activeLang.toUpperCase()}`;
                }
            }
        } else {
            translatePopupBar.classList.remove('visible');
            if (translateLangMenu) translateLangMenu.style.display = 'none';
            reportViewBounds();
        }
    }

    if (btnGoogleTranslate) {
        btnGoogleTranslate.addEventListener('click', (e) => {
            e.stopPropagation();
            openGoogleTranslate();
        });
    }
    if (btnTranslateOriginal) {
        btnTranslateOriginal.addEventListener('click', () => runInPlaceTranslate('original'));
    }
    if (btnTranslateTarget) {
        btnTranslateTarget.addEventListener('click', () => runInPlaceTranslate(currentTranslateLang, currentTranslateLabel));
    }
    if (btnTranslateMore && translateLangMenu) {
        btnTranslateMore.addEventListener('click', (e) => {
            e.stopPropagation();
            translateLangMenu.style.display = translateLangMenu.style.display === 'none' ? 'flex' : 'none';
            reportViewBounds();
        });
        translateLangMenu.querySelectorAll('.translate-lang-opt').forEach(opt => {
            opt.addEventListener('click', async () => {
                const lang = opt.dataset.lang || 'hi';
                const label = opt.dataset.label || opt.textContent.trim();
                translateLangMenu.style.display = 'none';
                reportViewBounds();
                await runInPlaceTranslate(lang, label);
            });
        });
    }
    if (btnTranslateClose && translatePopupBar) {
        btnTranslateClose.addEventListener('click', () => {
            translatePopupBar.classList.remove('visible');
            if (translateLangMenu) translateLangMenu.style.display = 'none';
            reportViewBounds();
        });
    }
    document.addEventListener('click', (e) => {
        if (!translatePopupBar || !translatePopupBar.classList.contains('visible')) return;
        if (translatePopupBar.contains(e.target) || (btnGoogleTranslate && btnGoogleTranslate.contains(e.target))) return;
        translatePopupBar.classList.remove('visible');
        if (translateLangMenu) translateLangMenu.style.display = 'none';
        reportViewBounds();
    });

    // Omnibox Navigation + Trending & Live Autocomplete Dropdown
    const omniboxDropdown = document.getElementById('omnibox-dropdown');
    let omniItems = [];
    let omniActiveIdx = -1;
    let omniDebounceTimer = null;

    function closeOmniboxDropdown() {
        if (!omniboxDropdown) return;
        omniboxDropdown.classList.remove('visible');
        omniboxDropdown.innerHTML = '';
        omniItems = [];
        omniActiveIdx = -1;
        reportViewBounds();
    }

    function executeOmniboxItem(item) {
        if (!item) return;
        closeOmniboxDropdown();
        if (item.type === 'tab' && item.tabId && window.noraAPI.switchTab) {
            window.noraAPI.switchTab(item.tabId);
            omniboxInput.blur();
            return;
        }
        const target = item.url || item.text;
        if (target) {
            window.noraAPI.navigate(target);
            omniboxInput.blur();
        }
    }

    function renderOmniboxDropdown(mode, items) {
        if (!omniboxDropdown) return;
        omniItems = Array.isArray(items) ? items : [];
        omniActiveIdx = -1;
        if (omniItems.length === 0) {
            closeOmniboxDropdown();
            return;
        }
        const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const headerHtml = mode === 'trending'
            ? '<div class="omnibox-sug-header">Trending Searches</div>'
            : '<div class="omnibox-sug-header">Suggestions</div>';
        const rowsHtml = omniItems.map((it, idx) => {
            const icon = it.type === 'tab' ? '⇥' : (it.type === 'history' ? '🕒' : (it.type === 'trending' ? '📈' : '🔍'));
            const label = it.title || it.text || it.url || '';
            const sub = (it.type === 'tab' || it.type === 'history') ? (it.url || '') : '';
            return `
                <div class="omnibox-sug-item" data-idx="${idx}" role="option">
                    <span class="omnibox-sug-icon">${icon}</span>
                    <div class="omnibox-sug-main">
                        <span class="omnibox-sug-text">${esc(label)}</span>
                        ${sub ? `<span class="omnibox-sug-sub">${esc(sub)}</span>` : ''}
                    </div>
                    ${it.badge ? `<span class="omnibox-switch-badge">${esc(it.badge)}</span>` : ''}
                    ${it.type === 'history' ? `<button type="button" class="omnibox-sug-remove" data-remove-url="${esc(it.url)}" title="Remove">✕</button>` : ''}
                </div>
            `;
        }).join('');
        omniboxDropdown.innerHTML = headerHtml + rowsHtml;
        omniboxDropdown.classList.add('visible');
        reportViewBounds();

        omniboxDropdown.querySelectorAll('.omnibox-sug-item').forEach(row => {
            row.addEventListener('mousedown', async (e) => {
                e.preventDefault();
                const remBtn = e.target.closest('.omnibox-sug-remove');
                if (remBtn) {
                    const u = remBtn.dataset.removeUrl;
                    if (u && window.noraAPI.removeHistoryUrl) await window.noraAPI.removeHistoryUrl(u);
                    row.remove();
                    return;
                }
                executeOmniboxItem(omniItems[Number(row.dataset.idx)]);
            });
        });
    }

    async function fetchAndShowOmniboxSuggestions(queryStr) {
        if (!window.noraAPI || !window.noraAPI.getOmniboxSuggestions) return;
        const res = await window.noraAPI.getOmniboxSuggestions(queryStr).catch(() => null);
        if (document.activeElement !== omniboxInput) return;
        if (res && res.ok) renderOmniboxDropdown(res.mode, res.items);
    }

    omniboxInput.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' && omniItems.length > 0) {
            e.preventDefault();
            omniActiveIdx = (omniActiveIdx + 1) % omniItems.length;
            omniboxDropdown.querySelectorAll('.omnibox-sug-item').forEach((el, i) => el.classList.toggle('active', i === omniActiveIdx));
            const cur = omniItems[omniActiveIdx];
            if (cur) omniboxInput.value = cur.text || cur.url || omniboxInput.value;
            return;
        }
        if (e.key === 'ArrowUp' && omniItems.length > 0) {
            e.preventDefault();
            omniActiveIdx = (omniActiveIdx - 1 + omniItems.length) % omniItems.length;
            omniboxDropdown.querySelectorAll('.omnibox-sug-item').forEach((el, i) => el.classList.toggle('active', i === omniActiveIdx));
            const cur = omniItems[omniActiveIdx];
            if (cur) omniboxInput.value = cur.text || cur.url || omniboxInput.value;
            return;
        }
        if (e.key === 'Escape') {
            closeOmniboxDropdown();
            return;
        }
        if (e.key === 'Enter') {
            if (omniActiveIdx >= 0 && omniItems[omniActiveIdx]) {
                e.preventDefault();
                executeOmniboxItem(omniItems[omniActiveIdx]);
                return;
            }
            closeOmniboxDropdown();
            const input = omniboxInput.value.trim();
            if (input) {
                window.noraAPI.navigate(input);
                omniboxInput.blur();
            }
        }
    });

    omniboxInput.addEventListener('focus', () => {
        omniboxInput.select();
        const val = omniboxInput.value.trim();
        const isUrl = /^(https?:\/\/|nora:\/\/)/i.test(val);
        fetchAndShowOmniboxSuggestions(isUrl ? '' : val);
    });

    omniboxInput.addEventListener('input', () => {
        clearTimeout(omniDebounceTimer);
        const val = omniboxInput.value.trim();
        omniDebounceTimer = setTimeout(() => fetchAndShowOmniboxSuggestions(val), 120);
    });

    omniboxInput.addEventListener('blur', () => {
        setTimeout(closeOmniboxDropdown, 140);
    });

    document.addEventListener('click', (e) => {
        if (!omniboxDropdown || !omniboxDropdown.classList.contains('visible')) return;
        if (omniboxDropdown.contains(e.target) || e.target === omniboxInput) return;
        closeOmniboxDropdown();
    });

    // Navigation Status Listener
    window.noraAPI.onNavigationStatus((status) => {
        if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
        btnBack.disabled = !status.canGoBack;
        btnForward.disabled = !status.canGoForward;
        isCurrentPageLoading = Boolean(status.isLoading);
        if (status.url) {
            updateBookmarkStar(status.url);
        }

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
            bookmarksBar.innerHTML = '';
            if (Array.isArray(bookmarks) && bookmarks.length > 0) {
                bookmarks.slice(0, 12).forEach(bm => {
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
        let url = omniboxInput.value.trim();
        let pageTitle = statusText.textContent || '';
        try {
            const tabs = await window.noraAPI.getAllTabs();
            const active = Array.isArray(tabs) ? (tabs.find(t => t.id === currentActiveTabId) || tabs.find(t => t.active)) : null;
            if (active && active.url) url = active.url;
            if (active && active.title) pageTitle = active.title;
        } catch (_) {}
        if (!url) return;

        const bookmarks = await window.noraAPI.getAllBookmarks();
        const existing = Array.isArray(bookmarks) && bookmarks.find(b => b.url === url);

        if (existing) {
            await window.noraAPI.deleteBookmark(existing.id);
            btnBookmark.classList.remove('active');
            btnBookmark.title = 'Bookmark this tab (Ctrl+D)';
            statusText.textContent = 'Bookmark removed';
        } else {
            await window.noraAPI.addBookmark(url, pageTitle || url);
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
                    newTabBtn.click();
                } else if (action === 'new-window') {
                    if (window.noraAPI.openNewWindow) {
                        await window.noraAPI.openNewWindow();
                    }
                } else if (action === 'new-nothing-window') {
                    if (window.noraAPI.openNothingWindow) {
                        await window.noraAPI.openNothingWindow();
                    }
                } else if (action === 'split-screen') {
                    await toggleSplitScreen();
                } else if (action === 'reading-list') {
                    const rlPanel = document.getElementById('reading-list-panel');
                    if (rlPanel) rlPanel.classList.toggle('visible');
                    reportViewBounds();
                } else if (action === 'notes') {
                    const qnPanel = document.getElementById('quick-notes-panel');
                    if (qnPanel) {
                        qnPanel.classList.toggle('visible');
                        if (qnPanel.classList.contains('visible') && typeof loadNotesPanel === 'function') {
                            loadNotesPanel();
                        }
                        reportViewBounds();
                    }
                } else if (action === 'workspaces') {
                    const wsMenu = document.getElementById('workspaces-menu');
                    if (wsMenu) wsMenu.classList.toggle('visible');
                } else if (action === 'password-vault') {
                    const btnPwd = document.getElementById('btn-passwords');
                    if (btnPwd) btnPwd.click();
                } else if (action === 'google-translate') {
                    await openGoogleTranslate();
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
                } else if (action === 'help-feedback') {
                    window.noraAPI.navigate('nora://help');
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
    // 8. SIDEBAR (REMOVED FOR MAX VIEWPORT) & PANEL OPENER
    // ==========================================
    if (btnSidebarCollapse && sidebar) {
        btnSidebarCollapse.addEventListener('click', () => {
            sidebar.classList.toggle('expanded');
            setTimeout(reportViewBounds, 220);
        });
    }

    if (window.noraAPI && window.noraAPI.onOpenUiPanel) {
        window.noraAPI.onOpenUiPanel((payload) => {
            const panelName = typeof payload === 'string' ? payload : (payload && payload.panel);
            if (panelName === 'ai') {
                const promptText = payload && typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
                const requestedMode = payload && payload.mode === 'fullscreen' ? 'fullscreen' : 'side';
                if (typeof setAiPanelOpen === 'function') {
                    const isOpen = aiAssistantPanel && aiAssistantPanel.classList.contains('active');
                    const shouldOpen = Boolean(payload && payload.activate) || !isOpen || Boolean(promptText);
                    setAiPanelOpen(shouldOpen, requestedMode);
                }
                if (promptText && typeof sendAIPrompt === 'function' && payload && payload.autoSend !== false) {
                    setTimeout(() => {
                        sendAIPrompt(promptText);
                    }, 80);
                } else if (aiPromptInput) {
                    if (promptText) {
                        aiPromptInput.value = promptText;
                        autoResizeAiInput();
                    }
                    setTimeout(() => aiPromptInput.focus(), 60);
                }
            } else if (panelName === 'notes') {
                const qnPanel = document.getElementById('quick-notes-panel');
                if (qnPanel) {
                    qnPanel.classList.add('visible');
                    if (typeof loadNotesPanel === 'function') loadNotesPanel();
                    reportViewBounds();
                }
            } else if (panelName === 'reading-list') {
                const rlPanel = document.getElementById('reading-list-panel');
                if (rlPanel) {
                    rlPanel.classList.add('visible');
                    reportViewBounds();
                }
            } else if (panelName === 'workspaces') {
                const wsMenu = document.getElementById('workspaces-menu');
                if (wsMenu) wsMenu.classList.add('visible');
            } else if (panelName === 'password-vault') {
                const btnPwd = document.getElementById('btn-passwords');
                if (btnPwd) btnPwd.click();
            }
        });
    }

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
        } else if (e.key === 'F1') {
            e.preventDefault();
            window.noraAPI.navigate('nora://help');
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
            e.preventDefault();
            openFindBar();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
            e.preventDefault();
            if (window.noraAPI.openNothingWindow) window.noraAPI.openNothingWindow();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
            e.preventDefault();
            openTabSearch();
        } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
            e.preventDefault();
            await toggleSplitScreen();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'r') {
            e.preventDefault();
            if (btnReadingList) btnReadingList.click();
        } else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
            e.preventDefault();
            handleZoomIn();
        } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
            e.preventDefault();
            handleZoomOut();
        } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
            e.preventDefault();
            handleZoomReset();
        }
    });

    // ==========================================
    // 10. PLAN B: PERSONALIZATION ENGINE
    // ==========================================

    function applyAllPersonalizations(settings) {
        if (!settings) return;
        currentSettings = settings;

        // A. Appearance (Module 1 + NORA Customize)
        const app = settings.appearance || {};
        const resolvedMode = app.themeMode === 'system'
            ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
            : (app.theme || app.themeMode || 'dark');
        const isLight = resolvedMode === 'light';
        document.body.classList.toggle('theme-light', isLight);

        if (app.accentColor) {
            document.documentElement.style.setProperty('--accent', app.accentColor);
            document.documentElement.style.setProperty('--nora-accent', app.accentColor);
            document.documentElement.style.setProperty('--nora-accent-light', app.accentColor);
        }
        if (app.backgroundColor && !isLight) {
            document.documentElement.style.setProperty('--bg-primary', app.backgroundColor);
            document.documentElement.style.setProperty('--nora-navy-dark', app.backgroundColor);
            document.documentElement.style.setProperty('--nora-navy-darkest', app.backgroundColor);
        }
        if (app.secondaryBgColor && !isLight) {
            document.documentElement.style.setProperty('--bg-secondary', app.secondaryBgColor);
            document.documentElement.style.setProperty('--nora-blue-deep', app.secondaryBgColor);
        }
        if (app.borderGlow) {
            document.documentElement.style.setProperty('--border-glow', app.borderGlow);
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
                    'menu': btnMainMenu
                };
                tb.items.forEach((itemId, idx) => {
                    const el = itemMap[itemId];
                    if (el) el.style.order = idx;
                });
            }
        }

        if (btnHome) {
            btnHome.style.display = 'flex';
            btnHome.style.visibility = 'visible';
            if (btnReload && btnReload.style.order !== '') {
                btnHome.style.order = String(Number(btnReload.style.order || 0) + 1);
            }
        }
        // Ensure Ask NORA button is never hidden by custom toolbar settings and stays next to menu
        const toolsCluster = document.getElementById('toolbar-tools-cluster');
        if (toolsCluster) toolsCluster.style.order = '96';
        const navDivider = document.querySelector('.nav-toolbar > .toolbar-divider');
        if (navDivider) navDivider.style.order = '97';
        const askNoraBtn = document.getElementById('btn-ai-assistant');
        if (askNoraBtn) {
            askNoraBtn.style.display = 'flex';
            askNoraBtn.style.visibility = 'visible';
            askNoraBtn.style.opacity = '1';
            askNoraBtn.style.order = '98';
        }
        if (btnMainMenu) {
            btnMainMenu.style.order = '99';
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

    // ==========================================
    // 11. PLAN C: WORKSPACES, SPLIT SCREEN, FIND, READING LIST & MEDIA
    // ==========================================

    // A. Workspaces Manager
    async function loadWorkspaces() {
        if (!window.noraAPI.getAllWorkspaces) return;
        try {
            currentWorkspaces = await window.noraAPI.getAllWorkspaces();
            currentActiveWorkspace = await window.noraAPI.getActiveWorkspace();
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
                await loadTabs();
            });
            workspacesList.appendChild(item);
        });
    }

    if (workspacesMenu) {
        document.addEventListener('click', (e) => {
            if (!workspacesMenu.contains(e.target) && !e.target.closest('.sidebar-item[data-action="workspaces"]')) {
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
            const primaryId = currentActiveTabId;
            const allTabs = await window.noraAPI.getAllTabs();
            const other = allTabs.find(t => t.id !== primaryId) || (await window.noraAPI.createTab('nora://newtab'));
            if (primaryId && other && other.id !== primaryId) {
                await window.noraAPI.enableSplitScreen(primaryId, other.id, 'horizontal', 50);
            }
        });
    }

    if (btnSplitVertical) {
        btnSplitVertical.addEventListener('click', async () => {
            splitMenu.classList.remove('visible');
            const primaryId = currentActiveTabId;
            const allTabs = await window.noraAPI.getAllTabs();
            const other = allTabs.find(t => t.id !== primaryId) || (await window.noraAPI.createTab('nora://newtab'));
            if (primaryId && other && other.id !== primaryId) {
                await window.noraAPI.enableSplitScreen(primaryId, other.id, 'vertical', 50);
            }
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

    async function toggleSplitScreen() {
        if (!window.noraAPI.enableSplitScreen || !window.noraAPI.disableSplitScreen) return;
        if (currentSplitState && currentSplitState.enabled) {
            await window.noraAPI.disableSplitScreen();
            return;
        }
        const primaryId = currentActiveTabId;
        const allTabs = await window.noraAPI.getAllTabs().catch(() => []);
        let secondary = Array.isArray(allTabs) ? allTabs.find(t => t.id !== primaryId) : null;
        if (!secondary) {
            secondary = await window.noraAPI.createTab('nora://newtab');
            if (primaryId && window.noraAPI.switchTab) {
                await window.noraAPI.switchTab(primaryId);
                currentActiveTabId = primaryId;
                updateActiveTabUI();
            }
        }
        if (primaryId && secondary && secondary.id !== primaryId) {
            await window.noraAPI.enableSplitScreen(primaryId, secondary.id, 'horizontal', 50);
        }
    }

    const splitActiveControls = document.getElementById('split-active-controls');
    const splitFocusBar = document.getElementById('split-focus-bar');
    const btnSplitBarSwap = document.getElementById('btn-split-bar-swap');
    const btnSplitBarExit = document.getElementById('btn-split-bar-exit');
    let activeSplitSide = 'left';

    function updateSplitFocusIndicator(state, side = activeSplitSide) {
        if (!splitFocusBar || !webViewContainer) return;
        if (!state || !state.enabled) {
            splitFocusBar.classList.remove('visible');
            return;
        }
        const rect = webViewContainer.getBoundingClientRect();
        const ratio = Number(state.ratio || 50);
        const isRight = side === 'right';
        const leftPx = isRight ? Math.round(rect.left + (rect.width * ratio / 100)) : Math.round(rect.left);
        const widthPx = isRight ? Math.round(rect.width * (100 - ratio) / 100) : Math.round(rect.width * ratio / 100);
        splitFocusBar.style.top = `${Math.max(0, Math.round(rect.top) - 3)}px`;
        splitFocusBar.style.left = `${leftPx}px`;
        splitFocusBar.style.width = `${Math.max(40, widthPx)}px`;
        splitFocusBar.classList.add('visible');
    }

    if (btnSplitBarSwap) {
        btnSplitBarSwap.addEventListener('click', () => window.noraAPI.swapSplitPanels());
    }
    if (btnSplitBarExit) {
        btnSplitBarExit.addEventListener('click', () => window.noraAPI.disableSplitScreen());
    }

    if (window.noraAPI.onSplitChanged) {
        window.noraAPI.onSplitChanged((state) => {
            currentSplitState = state;
            if (splitDivider) {
                splitDivider.className = `split-divider ${state.orientation || 'horizontal'}` + (state.enabled ? ' visible' : '');
            }
            if (splitActiveControls) {
                splitActiveControls.style.display = state && state.enabled ? 'inline-flex' : 'none';
            }
            updateSplitFocusIndicator(state, activeSplitSide);
            reportViewBounds();
        });
    }
    if (window.noraAPI.onSplitFocusChanged) {
        window.noraAPI.onSplitFocusChanged((data) => {
            if (!data) return;
            activeSplitSide = data.side === 'right' ? 'right' : 'left';
            if (data.tabId) {
                currentActiveTabId = data.tabId;
                updateActiveTabUI();
            }
            updateSplitFocusIndicator(currentSplitState || { enabled: true, ratio: data.ratio || 50 }, activeSplitSide);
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
    function updateZoomUI(pct) {
        const val = typeof pct === 'number' ? Math.round(pct) : (parseInt(pct, 10) || 100);
        const text = `${val}%`;
        if (zoomBadge) zoomBadge.textContent = text;
        if (toolbarZoomBadge) toolbarZoomBadge.textContent = text;
    }

    async function handleZoomIn() {
        if (window.noraAPI && window.noraAPI.zoomIn) {
            const pct = await window.noraAPI.zoomIn();
            updateZoomUI(pct);
        }
    }

    async function handleZoomOut() {
        if (window.noraAPI && window.noraAPI.zoomOut) {
            const pct = await window.noraAPI.zoomOut();
            updateZoomUI(pct);
        }
    }

    async function handleZoomReset() {
        if (window.noraAPI && window.noraAPI.zoomReset) {
            const pct = await window.noraAPI.zoomReset();
            updateZoomUI(pct);
        }
    }

    if (btnZoomIn) btnZoomIn.addEventListener('click', handleZoomIn);
    if (btnToolbarZoomIn) btnToolbarZoomIn.addEventListener('click', handleZoomIn);

    if (btnZoomOut) btnZoomOut.addEventListener('click', handleZoomOut);
    if (btnToolbarZoomOut) btnToolbarZoomOut.addEventListener('click', handleZoomOut);

    if (zoomBadge) zoomBadge.addEventListener('click', handleZoomReset);
    if (toolbarZoomBadge) toolbarZoomBadge.addEventListener('click', handleZoomReset);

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
        setOverlay(true);
        if (tabSearchInput) {
            tabSearchInput.value = '';
            tabSearchInput.focus();
        }
        await renderTabSearchResults('');
    }

    function closeTabSearch() {
        if (!tabSearchModal) return;
        tabSearchModal.classList.remove('visible');
        setOverlay(false);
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
            setOverlay(true);
        });
        const closeClearModal = () => {
            clearDataModal.classList.remove('visible');
            setOverlay(false);
        };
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
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <div class="note-card-title">${escapeHtml(n.title || 'Untitled')}</div>
                            <button type="button" class="icon-btn-small note-card-del" title="Delete note" style="flex-shrink:0;">×</button>
                        </div>
                        <div class="note-card-preview">${escapeHtml(n.content || '')}</div>
                    `;
                    const delBtn = card.querySelector('.note-card-del');
                    if (delBtn) {
                        delBtn.addEventListener('click', async (e) => {
                            e.stopPropagation();
                            if (window.noraAPI.deleteNote) {
                                await window.noraAPI.deleteNote(n.id);
                                await loadNotesPanel();
                            }
                        });
                    }
                    card.addEventListener('click', async () => {
                        if (quickScratchpad) {
                            quickScratchpad.value = n.content || '';
                            if (window.noraAPI.setQuickNote) await window.noraAPI.setQuickNote(n.content);
                            if (scratchpadStatus) scratchpadStatus.textContent = 'Loaded';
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
            btnCloseNotes.addEventListener('click', (e) => {
                e.stopPropagation();
                quickNotesPanel.classList.remove('visible');
                const notesSidebarBtn = document.querySelector('.sidebar-item[data-action="notes"]');
                if (notesSidebarBtn) notesSidebarBtn.classList.remove('active');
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
                }, 300);
            });
        }
        if (btnNewNote) {
            btnNewNote.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (window.noraAPI.createNote) {
                    const content = quickScratchpad ? quickScratchpad.value : '';
                    await window.noraAPI.createNote({
                        title: 'Quick Note ' + new Date().toLocaleTimeString(),
                        content
                    });
                    if (quickScratchpad) quickScratchpad.value = '';
                    if (window.noraAPI.setQuickNote) {
                        await window.noraAPI.setQuickNote('');
                    }
                    await loadNotesPanel();
                    if (quickScratchpad) quickScratchpad.focus();
                    if (scratchpadStatus) {
                        scratchpadStatus.textContent = 'Saved to list';
                        setTimeout(() => {
                            if (scratchpadStatus && scratchpadStatus.textContent === 'Saved to list') {
                                scratchpadStatus.textContent = 'Ready for new note';
                            }
                        }, 1500);
                    }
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

    const vaultForm = document.getElementById('vault-inline-form');
    const vaultFormUrl = document.getElementById('vault-form-url');
    const vaultFormUser = document.getElementById('vault-form-user');
    const vaultFormPass = document.getElementById('vault-form-pass');
    const btnVaultFormGen = document.getElementById('btn-vault-form-gen');
    const btnVaultFormCancel = document.getElementById('btn-vault-form-cancel');
    const btnVaultFormSave = document.getElementById('btn-vault-form-save');
    const vaultToast = document.getElementById('vault-toast');
    const vaultSaveBanner = document.getElementById('vault-save-banner');
    const vaultSaveText = document.getElementById('vault-save-text');
    const btnVaultBannerSave = document.getElementById('btn-vault-banner-save');
    const btnVaultBannerDismiss = document.getElementById('btn-vault-banner-dismiss');
    let editingVaultAccountId = null;
    let pendingSaveCred = null;

    function showVaultToast(msg) {
        if (!vaultToast) return;
        vaultToast.textContent = msg;
        vaultToast.style.display = 'block';
        clearTimeout(showVaultToast._t);
        showVaultToast._t = setTimeout(() => { vaultToast.style.display = 'none'; }, 2400);
    }

    function openVaultInlineForm(acc = null) {
        if (!vaultForm) return;
        editingVaultAccountId = acc ? acc.id : null;
        if (vaultFormUrl) {
            vaultFormUrl.value = acc ? (acc.url || acc.origin || '') : '';
            vaultFormUrl.disabled = Boolean(acc);
        }
        if (vaultFormUser) vaultFormUser.value = acc ? (acc.username || '') : '';
        if (vaultFormPass) vaultFormPass.value = '';
        if (btnVaultFormSave) btnVaultFormSave.textContent = acc ? 'Update Credential' : 'Save Credential';
        vaultForm.style.display = 'flex';
        if (acc && vaultFormUser) vaultFormUser.focus();
        else if (vaultFormUrl) vaultFormUrl.focus();
    }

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
                    <span class="vault-acc-title">${escapeHtml(a.title || a.origin)}</span>
                    <span class="vault-acc-user">${escapeHtml(a.username)}</span>
                    <span class="vault-pass-preview">••••••••</span>
                </div>
                <div class="vault-acc-btns">
                    <button class="reading-item-btn btn-toggle-pass" title="Show/Hide Password">👁</button>
                    <button class="reading-item-btn btn-copy-user">User</button>
                    <button class="reading-item-btn btn-copy-pass">Pass</button>
                    <button class="reading-item-btn btn-edit-acc">Edit</button>
                    <button class="reading-item-btn btn-del-acc">×</button>
                </div>
            `;
            const passPreview = item.querySelector('.vault-pass-preview');
            let revealed = false;
            item.querySelector('.btn-toggle-pass').addEventListener('click', async () => {
                revealed = !revealed;
                if (revealed) {
                    const passObj = await window.noraAPI.getPasswordAccount(a.id);
                    passPreview.textContent = (passObj && passObj.password) ? passObj.password : '••••••••';
                } else {
                    passPreview.textContent = '••••••••';
                }
            });
            item.querySelector('.btn-copy-user').addEventListener('click', () => {
                navigator.clipboard.writeText(a.username);
                showVaultToast('Username copied to clipboard');
            });
            item.querySelector('.btn-copy-pass').addEventListener('click', async () => {
                const passObj = await window.noraAPI.getPasswordAccount(a.id);
                if (passObj && passObj.password) {
                    navigator.clipboard.writeText(passObj.password);
                    showVaultToast('Password copied to clipboard');
                }
            });
            item.querySelector('.btn-edit-acc').addEventListener('click', () => {
                openVaultInlineForm(a);
            });
            item.querySelector('.btn-del-acc').addEventListener('click', async () => {
                await window.noraAPI.deletePasswordAccount(a.id);
                showVaultToast('Account deleted');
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
            setOverlay(true);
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
            btnCloseVault.addEventListener('click', () => {
                passwordModal.classList.remove('visible');
                setOverlay(false);
            });
        }

        if (btnVaultUnlock) {
            const handleUnlock = async () => {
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
            };
            btnVaultUnlock.addEventListener('click', handleUnlock);
            if (vaultMasterInput) {
                vaultMasterInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') handleUnlock();
                });
            }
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
                    showVaultToast(`Generated & copied (${gen.entropyBits} bits): ${gen.password}`);
                }
            });
        }

        if (btnVaultAddAccount) {
            btnVaultAddAccount.addEventListener('click', () => {
                openVaultInlineForm(null);
            });
        }

        if (btnVaultFormCancel && vaultForm) {
            btnVaultFormCancel.addEventListener('click', () => {
                vaultForm.style.display = 'none';
                editingVaultAccountId = null;
            });
        }

        if (btnVaultFormGen && vaultFormPass && window.noraAPI.generatePassword) {
            btnVaultFormGen.addEventListener('click', async () => {
                const gen = await window.noraAPI.generatePassword({ length: 18 });
                if (gen && gen.password) vaultFormPass.value = gen.password;
            });
        }

        if (btnVaultFormSave) {
            btnVaultFormSave.addEventListener('click', async () => {
                const urlVal = vaultFormUrl ? vaultFormUrl.value.trim() : '';
                const userVal = vaultFormUser ? vaultFormUser.value.trim() : '';
                const passVal = vaultFormPass ? vaultFormPass.value : '';
                if (!userVal || (!editingVaultAccountId && (!urlVal || !passVal))) {
                    showVaultToast('Please fill URL, username, and password');
                    return;
                }
                try {
                    if (editingVaultAccountId) {
                        const updates = { username: userVal };
                        if (passVal) updates.password = passVal;
                        await window.noraAPI.updatePasswordAccount(editingVaultAccountId, updates);
                        showVaultToast('Account updated');
                    } else {
                        const normalizedUrl = /^https?:\/\//i.test(urlVal) ? urlVal : `https://${urlVal}`;
                        await window.noraAPI.addPasswordAccount({ url: normalizedUrl, username: userVal, password: passVal });
                        showVaultToast('Account saved to pendrive vault');
                    }
                    if (vaultForm) vaultForm.style.display = 'none';
                    editingVaultAccountId = null;
                    await loadVaultAccounts();
                } catch (err) {
                    showVaultToast(err.message || 'Could not save account');
                }
            });
        }

        if (window.noraAPI.onVaultPromptSave && vaultSaveBanner) {
            window.noraAPI.onVaultPromptSave((data) => {
                pendingSaveCred = data;
                let host = '';
                try { host = new URL(data.url).hostname; } catch (_) { host = data.url; }
                if (vaultSaveText) vaultSaveText.textContent = `Save password for ${host} (${data.username})?`;
                vaultSaveBanner.style.display = 'flex';
                reportViewBounds();
            });
        }

        if (btnVaultBannerDismiss && vaultSaveBanner) {
            btnVaultBannerDismiss.addEventListener('click', () => {
                vaultSaveBanner.style.display = 'none';
                pendingSaveCred = null;
                reportViewBounds();
            });
        }

        if (btnVaultBannerSave && vaultSaveBanner) {
            btnVaultBannerSave.addEventListener('click', async () => {
                const cred = pendingSaveCred;
                vaultSaveBanner.style.display = 'none';
                pendingSaveCred = null;
                reportViewBounds();
                if (!cred) return;
                const status = await window.noraAPI.getPasswordStatus().catch(() => ({ unlocked: false }));
                if (!status.unlocked) {
                    if (btnPasswords) btnPasswords.click();
                    return;
                }
                if (window.noraAPI.upsertPasswordAccount) {
                    await window.noraAPI.upsertPasswordAccount(cred).catch(() => {});
                }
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
            setOverlay(true);
            await loadPerformanceData();
        });
        if (btnClosePerf) btnClosePerf.addEventListener('click', () => {
            perfModal.classList.remove('visible');
            setOverlay(false);
        });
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
            setOverlay(true);
            await renderExtensionsList();
        });
        if (btnCloseExtensions) btnCloseExtensions.addEventListener('click', () => {
            extensionsModal.classList.remove('visible');
            setOverlay(false);
        });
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
                setOverlay(true);
                await renderPwaList();
            });
        }
    }

    if (pwaManageModal && btnClosePwaModal) {
        btnClosePwaModal.addEventListener('click', () => {
            pwaManageModal.classList.remove('visible');
            setOverlay(false);
        });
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
    // 19. ASK NORA AI ASSISTANT DRAWER PANEL
    // ==========================================
    const btnAiAssistant = document.getElementById('btn-ai-assistant');
    const aiAssistantPanel = document.getElementById('ai-assistant-panel');
    const btnCloseAi = document.getElementById('btn-close-ai');
    const btnAiMoreMenu = document.getElementById('btn-ai-more-menu');
    const aiMoreDropdown = document.getElementById('ai-more-dropdown');
    const btnClearAi = document.getElementById('btn-clear-ai');
    const btnAiVoiceToggle = document.getElementById('btn-ai-voice-toggle');
    const btnAiVoiceSpeed = document.getElementById('btn-ai-voice-speed');
    const aiHaryanviSub = document.getElementById('ai-haryanvi-sub');
    const btnHaryanviMale = document.getElementById('btn-haryanvi-male');
    const btnHaryanviFemale = document.getElementById('btn-haryanvi-female');
    const btnAiHistory = document.getElementById('btn-ai-history');
    const btnAiAdmin = document.getElementById('btn-ai-admin');
    const btnAiMic = document.getElementById('btn-ai-mic');
    const aiVoiceStatus = document.getElementById('ai-voice-status');
    const aiVoiceStatusText = document.getElementById('ai-voice-status-text');
    const btnAiVoiceCancel = document.getElementById('btn-ai-voice-cancel');
    const btnAiUserPill = document.getElementById('btn-ai-user-pill');
    const aiUserAvatar = document.getElementById('ai-user-avatar');
    const aiActiveUserLabel = document.getElementById('ai-active-user-label');

    const aiHistoryDrawer = document.getElementById('ai-history-drawer');
    const btnCloseHistory = document.getElementById('btn-close-history');
    const aiHistoryList = document.getElementById('ai-history-list');

    const aiAdminDrawer = document.getElementById('ai-admin-drawer');
    const btnCloseAdmin = document.getElementById('btn-close-admin');
    const aiAdminAuth = document.getElementById('ai-admin-auth');
    const aiAdminPasskey = document.getElementById('ai-admin-passkey');
    const aiAdminError = document.getElementById('ai-admin-error');
    const btnAiAdminUnlock = document.getElementById('btn-ai-admin-unlock');
    const aiAdminContent = document.getElementById('ai-admin-content');
    const aiAdminStats = document.getElementById('ai-admin-stats');
    const aiAdminUsersList = document.getElementById('ai-admin-users-list');
    const aiAdminInspectorDetail = document.getElementById('ai-admin-inspector-detail');

    const aiChatMessages = document.getElementById('ai-chat-messages');
    const aiPromptInput = document.getElementById('ai-prompt-input');
    const btnAiAttach = document.getElementById('btn-ai-attach');
    const aiFileInput = document.getElementById('ai-file-input');
    const aiAttachmentStrip = document.getElementById('ai-attachment-strip');
    const btnAiSend = document.getElementById('btn-ai-send');
    const btnNoraVoiceMode = document.getElementById('btn-nora-voice-mode');
    const btnAiSolveQuiz = document.getElementById('btn-ai-solve-quiz');
    const btnAiSummarize = document.getElementById('btn-ai-summarize');
    const btnAiAskSelection = document.getElementById('btn-ai-ask-selection');

    let currentNoraUser = null;
    let currentNoraSessionId = null;
    let noraStateInitialized = false;
    let adminUnlocked = false;
    let autoVoiceEnabled = false;
    let liveVoiceCallActive = false;
    let voiceCallPhase = 'IDLE';
    let voiceSessionSeq = 0;
    let voiceCallRearmTimer = null;
    let consecutiveMicErrors = 0;
    let voiceSpeedRate = 1.0;
    const pendingAiAttachments = [];
    let voiceSettings = { mode: 'female', haryanviGender: 'male' };
    let activeListenBtn = null;
    let activeVoiceSession = null;
    const activeNoraStreams = new Map();
    const neuralAudioQueue = [];
    let activeQueueEpoch = -1;
    let activeNeuralAudio = null;
    let activeNeuralBlobUrl = null;
    let neuralQueueEpoch = 0;

    function updateVoiceModeUI() {
        if (aiMoreDropdown) {
            aiMoreDropdown.querySelectorAll('.ai-voice-opt').forEach((btn) => {
                btn.classList.toggle('active', btn.dataset.voiceMode === voiceSettings.mode);
            });
        }
        if (aiHaryanviSub) {
            aiHaryanviSub.style.display = voiceSettings.mode === 'haryanvi' ? 'grid' : 'none';
        }
        if (btnHaryanviMale) btnHaryanviMale.classList.toggle('active', voiceSettings.haryanviGender === 'male');
        if (btnHaryanviFemale) btnHaryanviFemale.classList.toggle('active', voiceSettings.haryanviGender === 'female');
    }

    async function setVoiceSettings(patch) {
        voiceSettings = { ...voiceSettings, ...(patch || {}) };
        updateVoiceModeUI();
        if (window.noraAPI && window.noraAPI.saveNoraVoiceSettings) {
            await window.noraAPI.saveNoraVoiceSettings(voiceSettings).catch(() => {});
        }
    }

    function cleanTextForSpeech(raw) {
        let txt = String(raw || '');
        txt = txt.replace(/```[\s\S]*?```/g, ' code snippet provided. ');
        txt = txt.replace(/`([^`\n]+)`/g, '$1');
        txt = txt.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1');
        txt = txt.replace(/https?:\/\/\S+/g, ' link provided ');
        txt = txt.replace(/[#*_~>|]+/g, ' ');
        return txt.replace(/\s+/g, ' ').trim();
    }

    function stopNoraSpeech() {
        neuralQueueEpoch++;
        activeQueueEpoch = -1;
        neuralAudioQueue.length = 0;
        if (activeNeuralAudio) {
            try { activeNeuralAudio.pause(); } catch (_) {}
            activeNeuralAudio = null;
        }
        if (activeNeuralBlobUrl) {
            try { URL.revokeObjectURL(activeNeuralBlobUrl); } catch (_) {}
            activeNeuralBlobUrl = null;
        }
        try {
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
        } catch (_) {}
        if (activeListenBtn) {
            activeListenBtn.classList.remove('speaking');
            activeListenBtn.innerHTML = SPEAKER_ICON_SVG;
            activeListenBtn = null;
        }
    }

    function speakFallbackWebSpeech(clean, btnEl, epoch) {
        return new Promise((resolve) => {
            if (!window.speechSynthesis || epoch !== neuralQueueEpoch) {
                resolve(false);
                return;
            }
            const hasHindi = /[\u0900-\u097F]/.test(clean);
            const utter = new SpeechSynthesisUtterance(clean);
            utter.lang = (voiceSettings.mode === 'haryanvi' || hasHindi) ? 'hi-IN' : 'en-IN';
            const effectiveGender = voiceSettings.mode === 'haryanvi'
                ? voiceSettings.haryanviGender
                : (voiceSettings.mode === 'male' ? 'male' : 'female');
            utter.pitch = voiceSettings.mode === 'haryanvi'
                ? (effectiveGender === 'male' ? 0.86 : 1.06)
                : (effectiveGender === 'male' ? 0.90 : 1.08);
            utter.rate = voiceSettings.mode === 'haryanvi'
                ? Math.max(0.85, voiceSpeedRate * 0.96)
                : voiceSpeedRate;
            if (btnEl) {
                activeListenBtn = btnEl;
                btnEl.classList.add('speaking');
                btnEl.innerHTML = STOP_SPEAK_ICON_SVG;
            }
            let done = false;
            const finish = (ok) => {
                if (done) return;
                done = true;
                resolve(ok);
            };
            utter.onend = () => finish(true);
            utter.onerror = () => finish(false);
            try {
                window.speechSynthesis.speak(utter);
            } catch (_) {
                finish(false);
            }
        });
    }

    function playBase64Audio(base64, mimeType, playbackRate, epoch) {
        return new Promise((resolve) => {
            if (epoch !== neuralQueueEpoch) {
                resolve(false);
                return;
            }
            try {
                const binStr = atob(base64);
                const bytes = new Uint8Array(binStr.length);
                for (let i = 0; i < binStr.length; i++) {
                    bytes[i] = binStr.charCodeAt(i);
                }
                const blob = new Blob([bytes], { type: mimeType || 'audio/mpeg' });
                const url = URL.createObjectURL(blob);
                const audio = new Audio(url);
                audio.playbackRate = playbackRate || 1.0;
                activeNeuralAudio = audio;
                activeNeuralBlobUrl = url;

                const cleanup = (ok) => {
                    if (activeNeuralAudio === audio) activeNeuralAudio = null;
                    if (activeNeuralBlobUrl === url) {
                        try { URL.revokeObjectURL(url); } catch (_) {}
                        activeNeuralBlobUrl = null;
                    } else {
                        try { URL.revokeObjectURL(url); } catch (_) {}
                    }
                    resolve(ok);
                };

                audio.onended = () => cleanup(true);
                audio.onerror = () => cleanup(false);
                audio.play().catch(() => cleanup(false));
            } catch (_) {
                resolve(false);
            }
        });
    }

    async function processNeuralAudioQueue() {
        const myEpoch = neuralQueueEpoch;
        if (activeQueueEpoch === myEpoch) return;
        activeQueueEpoch = myEpoch;

        while (neuralAudioQueue.length > 0 && myEpoch === neuralQueueEpoch) {
            const item = neuralAudioQueue.shift();
            if (!item || !item.clean) continue;

            if (liveVoiceCallActive) {
                setVoiceCallStatusUI('speaking', 'Speaking...');
            }

            if (item.btnEl) {
                activeListenBtn = item.btnEl;
                item.btnEl.classList.add('speaking');
                item.btnEl.innerHTML = STOP_SPEAK_ICON_SVG;
            }

            let played = false;
            if (window.noraAPI && window.noraAPI.speakNoraNeural) {
                try {
                    const res = await window.noraAPI.speakNoraNeural(item.clean, {
                        mode: voiceSettings.mode,
                        haryanviGender: voiceSettings.haryanviGender,
                        speedRate: voiceSpeedRate
                    });
                    if (myEpoch !== neuralQueueEpoch) break;
                    if (res && res.ok && res.base64) {
                        played = await playBase64Audio(res.base64, res.mimeType, res.playbackRate || 1.0, myEpoch);
                    }
                } catch (_) {}
            }

            if (!played && myEpoch === neuralQueueEpoch) {
                await speakFallbackWebSpeech(item.clean, item.btnEl, myEpoch);
            }
        }

        if (myEpoch === neuralQueueEpoch) {
            activeQueueEpoch = -1;
            if (activeListenBtn && (!window.speechSynthesis || !window.speechSynthesis.speaking)) {
                activeListenBtn.classList.remove('speaking');
                activeListenBtn.innerHTML = SPEAKER_ICON_SVG;
                activeListenBtn = null;
            }
            if (liveVoiceCallActive && !activeVoiceSession && activeNoraStreams.size === 0) {
                clearTimeout(voiceCallRearmTimer);
                voiceCallRearmTimer = setTimeout(() => {
                    if (liveVoiceCallActive && voiceCallPhase === 'SPEAKING' && !activeVoiceSession && activeNoraStreams.size === 0) {
                        startVoiceListening();
                    }
                }, 180);
            }
        }
    }

    function queueSpeechChunk(raw, btnEl = null) {
        const clean = cleanTextForSpeech(raw);
        if (!clean) return;
        neuralAudioQueue.push({ clean, btnEl });
        processNeuralAudioQueue();
    }

    function flushStreamingSpeech(entry, isFinal = false) {
        if (!autoVoiceEnabled || !entry) return;
        const pending = entry.text.slice(entry.spokenOffset || 0);
        if (!pending) return;

        const listenBtn = entry.el ? entry.el.querySelector('.ai-listen-btn') : null;
        if (isFinal) {
            entry.spokenOffset = entry.text.length;
            queueSpeechChunk(pending, listenBtn);
            return;
        }

        const match = pending.match(/^([\s\S]*?[।.?!\n])(?:\s+|$)/);
        if (match && match[1]) {
            let cutLen = match[1].length;
            const rest = pending.slice(cutLen);
            const lastBoundary = rest.match(/^([\s\S]*?[।.?!\n])(?:\s+|$)/);
            if (lastBoundary && lastBoundary[1]) {
                cutLen += lastBoundary[1].length;
            }
            const toSpeak = pending.slice(0, cutLen);
            entry.spokenOffset = (entry.spokenOffset || 0) + cutLen;
            queueSpeechChunk(toSpeak, listenBtn);
        }
    }

    function speakNoraText(raw, btnEl = null) {
        const wasSame = btnEl && activeListenBtn === btnEl && btnEl.classList.contains('speaking');
        stopNoraSpeech();
        if (wasSame) return;
        queueSpeechChunk(raw, btnEl);
    }

    const SEND_ICON_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
    const STOP_ICON_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"></rect></svg>';
    const SPEAKER_ICON_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>';
    const STOP_SPEAK_ICON_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"></rect></svg>';
    const PIN_ICON_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path></svg>';
    const RENAME_ICON_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';

    function formatAiTime(iso) {
        try {
            const d = iso ? new Date(iso) : new Date();
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch (_) {
            return '';
        }
    }

    function sanitizeSafeHttpUrl(rawUrl) {
        try {
            const parsed = new URL(String(rawUrl || '').trim());
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                return parsed.href;
            }
        } catch (_) {}
        return null;
    }

    function formatNoraMarkdown(raw) {
        const placeholders = [];
        const hold = (html) => {
            const token = `\u0000NORA_TOK_${placeholders.length}\u0000`;
            placeholders.push(html);
            return token;
        };

        let text = String(raw || '');

        // Protect fenced code blocks and inline code first
        text = text.replace(/```([\s\S]*?)```/g, (_, code) =>
            hold(`<pre>${escapeHtml(code.trim())}</pre>`)
        );
        text = text.replace(/`([^`\n]+)`/g, (_, code) =>
            hold(`<code>${escapeHtml(code)}</code>`)
        );

        // Convert Markdown links [Label](url) safely
        text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (full, label, url) => {
            const safeUrl = sanitizeSafeHttpUrl(url);
            if (!safeUrl) return escapeHtml(full);
            const safeAttr = escapeHtml(safeUrl);
            return hold(`<a class="ai-chat-link" href="${safeAttr}" data-url="${safeAttr}" title="Open ${safeAttr} in NORA Browser">${escapeHtml(label)}</a>`);
        });

        // Escape remaining prose, then convert raw http(s) URLs safely
        text = escapeHtml(text);
        text = text.replace(/(https?:\/\/[^\s<>"'`]+)/g, (match) => {
            let urlPart = match;
            let trailing = '';
            while (/[.,;:!?)]$/.test(urlPart)) {
                trailing = urlPart.slice(-1) + trailing;
                urlPart = urlPart.slice(0, -1);
            }
            const safeUrl = sanitizeSafeHttpUrl(urlPart);
            if (!safeUrl) return match;
            const safeAttr = escapeHtml(safeUrl);
            return `<a class="ai-chat-link" href="${safeAttr}" data-url="${safeAttr}" title="Open ${safeAttr} in NORA Browser">${escapeHtml(urlPart)}</a>${trailing}`;
        });

        text = text
            .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');

        return text.replace(/\u0000NORA_TOK_(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] || '');
    }

    function updateSendButtonState() {
        if (!btnAiSend) return;
        const streaming = activeNoraStreams.size > 0;
        btnAiSend.classList.toggle('is-streaming', streaming);
        btnAiSend.title = streaming ? 'Stop Streaming' : 'Send (Enter)';
        btnAiSend.innerHTML = streaming ? STOP_ICON_SVG : SEND_ICON_SVG;
    }

    function autoResizeAiInput() {
        if (!aiPromptInput) return;
        aiPromptInput.style.height = 'auto';
        aiPromptInput.style.height = `${Math.min(aiPromptInput.scrollHeight, 110)}px`;
    }

    const LINE_COPY_ICON_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';

    async function copyTextToClipboard(plain) {
        const txt = String(plain || '');
        if (!txt) return false;
        try {
            if (window.noraAPI && window.noraAPI.copyToClipboard) {
                await window.noraAPI.copyToClipboard(txt);
                return true;
            }
        } catch (_) {}
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(txt);
                return true;
            } catch (_) {}
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = txt;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return Boolean(ok);
        } catch (_) {}
        return false;
    }

    function renderAssistantBodyWithLineCopy(bodyEl, rawText) {
        if (!bodyEl) return;
        const text = String(rawText || '');
        if (!text.trim()) {
            bodyEl.innerHTML = '';
            return;
        }
        // Keep fenced code blocks intact; split normal prose lines for per-line copy
        const segments = text.split(/(```[\s\S]*?```)/g);
        const parts = [];
        for (const seg of segments) {
            if (!seg) continue;
            if (seg.startsWith('```') && seg.endsWith('```')) {
                const codeInner = seg.slice(3, -3).trim();
                parts.push(
                    `<div class="ai-line-row" data-copy-line="${escapeHtml(codeInner)}">` +
                    `<div class="ai-line-text">${formatNoraMarkdown(seg)}</div>` +
                    `<button type="button" class="ai-line-copy-btn" title="Copy block">${LINE_COPY_ICON_SVG}</button>` +
                    `</div>`
                );
                continue;
            }
            const lines = seg.split(/\r?\n/);
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                const cleanCopy = trimmed
                    .replace(/^[-*•]\s+/, '')
                    .replace(/^\d+\.\s+/, '')
                    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
                    .replace(/`([^`\n]+)`/g, '$1');
                parts.push(
                    `<div class="ai-line-row" data-copy-line="${escapeHtml(cleanCopy)}">` +
                    `<span class="ai-line-text">${formatNoraMarkdown(trimmed)}</span>` +
                    `<button type="button" class="ai-line-copy-btn" title="Copy this line">${LINE_COPY_ICON_SVG}</button>` +
                    `</div>`
                );
            }
        }
        bodyEl.innerHTML = parts.length ? parts.join('') : formatNoraMarkdown(text);
    }

    function createAIMessageElement(role, text, timestamp) {
        const msg = document.createElement('div');
        msg.className = `ai-message ${role}`;

        const header = document.createElement('div');
        header.className = 'ai-msg-header';
        const whoLabel = role === 'user' ? (currentNoraUser ? currentNoraUser.name : 'You') : 'NORA AI';
        const timeSpan = document.createElement('span');
        timeSpan.textContent = `${whoLabel} • ${formatAiTime(timestamp)}`;
        header.appendChild(timeSpan);

        if (role === 'assistant') {
            const actionsWrap = document.createElement('div');
            actionsWrap.className = 'ai-msg-actions';

            const listenBtn = document.createElement('button');
            listenBtn.type = 'button';
            listenBtn.className = 'ai-listen-btn';
            listenBtn.title = 'Listen / Stop';
            listenBtn.innerHTML = SPEAKER_ICON_SVG;
            listenBtn.addEventListener('click', () => {
                const bodyEl = msg.querySelector('.ai-msg-body');
                const plain = msg.dataset.rawText || (bodyEl ? bodyEl.innerText : '');
                speakNoraText(plain, listenBtn);
            });

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'ai-copy-btn';
            copyBtn.textContent = 'Copy';
            copyBtn.addEventListener('click', async () => {
                const bodyEl = msg.querySelector('.ai-msg-body');
                const plain = msg.dataset.rawText || (bodyEl ? bodyEl.innerText : '');
                const copied = await copyTextToClipboard(plain);
                if (copied) {
                    copyBtn.textContent = 'Copied ✓';
                    copyBtn.classList.add('copied');
                    setTimeout(() => {
                        copyBtn.textContent = 'Copy';
                        copyBtn.classList.remove('copied');
                    }, 1500);
                }
            });

            actionsWrap.appendChild(listenBtn);
            actionsWrap.appendChild(copyBtn);
            header.appendChild(actionsWrap);
        }

        const body = document.createElement('div');
        body.className = 'ai-msg-body';
        if (role === 'assistant') {
            renderAssistantBodyWithLineCopy(body, text);
        } else {
            body.innerHTML = formatNoraMarkdown(text);
        }
        msg.dataset.rawText = String(text || '');

        msg.appendChild(header);
        msg.appendChild(body);
        return msg;
    }

    function appendAIMessage(role, text, timestamp) {
        if (!aiChatMessages) return null;
        const msg = createAIMessageElement(role, text, timestamp);
        aiChatMessages.appendChild(msg);
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
        return msg;
    }

    function renderWelcomeGreeting() {
        if (!aiChatMessages) return;
        aiChatMessages.innerHTML = `
            <div class="ai-welcome-banner" id="ai-welcome-banner">
                <div class="ai-welcome-crest">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#38bdf8" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>
                    </svg>
                </div>
                <div class="ai-welcome-text">
                    <h3>Welcome to NORA</h3>
                    <p>Ask anything — Maths, Reasoning, Coding, or general help.</p>
                </div>
            </div>
        `;
    }

    function updateUserPillUI(state) {
        currentNoraUser = state && state.activeUser ? state.activeUser : null;
        if (aiActiveUserLabel) {
            aiActiveUserLabel.textContent = currentNoraUser ? currentNoraUser.name : 'NORA User';
        }
        if (aiUserAvatar) {
            aiUserAvatar.textContent = currentNoraUser && currentNoraUser.name
                ? currentNoraUser.name.trim().charAt(0).toUpperCase()
                : 'N';
        }
    }

    async function loadSessionMessages(sessionId) {
        if (!currentNoraUser || !window.noraAPI.getNoraSession) return;
        const session = await window.noraAPI.getNoraSession(currentNoraUser.id, sessionId);
        if (!session) return;
        currentNoraSessionId = session.id;
        if (aiChatMessages) {
            aiChatMessages.innerHTML = '';
            if (Array.isArray(session.messages) && session.messages.length > 0) {
                session.messages.forEach((m) => appendAIMessage(m.role, m.text, m.timestamp));
            } else {
                renderWelcomeGreeting();
            }
        }
    }

    async function applyNoraState(state) {
        updateUserPillUI(state);
        if (!currentNoraUser) {
            currentNoraSessionId = null;
            renderWelcomeGreeting();
            return;
        }

        if (window.noraAPI.listNoraSessions) {
            const sessions = await window.noraAPI.listNoraSessions(currentNoraUser.id);
            if (Array.isArray(sessions) && sessions.length > 0) {
                await loadSessionMessages(sessions[0].id);
            } else {
                currentNoraSessionId = null;
                renderWelcomeGreeting();
            }
        } else {
            renderWelcomeGreeting();
        }
    }

    async function initNoraPanelState() {
        if (noraStateInitialized) return;
        noraStateInitialized = true;
        if (window.noraAPI.getNoraVoiceSettings) {
            const vs = await window.noraAPI.getNoraVoiceSettings().catch(() => null);
            if (vs && vs.mode) voiceSettings = vs;
        }
        updateVoiceModeUI();
        if (window.noraAPI.getNoraChatState) {
            let state = await window.noraAPI.getNoraChatState();
            if ((!state || !state.activeUser) && window.noraAPI.setNoraUser) {
                const created = await window.noraAPI.setNoraUser({ name: 'NORA User' });
                if (created && created.ok && created.state) {
                    state = created.state;
                }
            }
            await applyNoraState(state);
        } else {
            renderWelcomeGreeting();
        }
    }

    async function refreshHistoryDrawer() {
        if (!aiHistoryList) return;
        aiHistoryList.innerHTML = '';
        if (!currentNoraUser || !window.noraAPI.listNoraSessions) {
            aiHistoryList.innerHTML = '<div class="ai-admin-note">Select a user profile first to view saved chats.</div>';
            return;
        }
        const sessions = await window.noraAPI.listNoraSessions(currentNoraUser.id);
        if (!sessions || sessions.length === 0) {
            aiHistoryList.innerHTML = '<div class="ai-admin-note">No saved chats yet. Start a conversation!</div>';
            return;
        }
        sessions.forEach((s) => {
            const item = document.createElement('div');
            item.className = `ai-history-item${s.id === currentNoraSessionId ? ' active' : ''}${s.pinned ? ' pinned' : ''}`;

            const top = document.createElement('div');
            top.className = 'ai-history-item-top';

            const title = document.createElement('div');
            title.className = 'ai-history-item-title';
            title.textContent = s.title || 'Untitled Chat';

            const actions = document.createElement('div');
            actions.className = 'ai-history-actions';

            const pinBtn = document.createElement('button');
            pinBtn.type = 'button';
            pinBtn.className = `ai-history-action-btn${s.pinned ? ' pinned' : ''}`;
            pinBtn.title = s.pinned ? 'Unpin chat' : 'Pin chat';
            pinBtn.innerHTML = PIN_ICON_SVG;
            pinBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (window.noraAPI.togglePinNoraSession) {
                    await window.noraAPI.togglePinNoraSession(currentNoraUser.id, s.id);
                    refreshHistoryDrawer();
                }
            });

            const renameBtn = document.createElement('button');
            renameBtn.type = 'button';
            renameBtn.className = 'ai-history-action-btn';
            renameBtn.title = 'Rename chat';
            renameBtn.innerHTML = RENAME_ICON_SVG;
            renameBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const input = document.createElement('input');
                input.type = 'text';
                input.className = 'ai-history-rename-input';
                input.value = s.title || 'Untitled Chat';
                let saved = false;
                const commit = async () => {
                    if (saved) return;
                    saved = true;
                    const nextTitle = input.value.trim();
                    if (nextTitle && nextTitle !== s.title && window.noraAPI.renameNoraSession) {
                        await window.noraAPI.renameNoraSession(currentNoraUser.id, s.id, nextTitle);
                    }
                    refreshHistoryDrawer();
                };
                input.addEventListener('click', (ev) => ev.stopPropagation());
                input.addEventListener('keydown', (ev) => {
                    if (ev.key === 'Enter') {
                        ev.preventDefault();
                        commit();
                    } else if (ev.key === 'Escape') {
                        saved = true;
                        refreshHistoryDrawer();
                    }
                });
                input.addEventListener('blur', commit);
                top.replaceChild(input, title);
                input.focus();
                input.select();
            });

            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'ai-history-del-btn';
            del.title = 'Delete chat';
            del.textContent = '✕';
            del.addEventListener('click', async (e) => {
                e.stopPropagation();
                await window.noraAPI.deleteNoraSession(currentNoraUser.id, s.id);
                if (currentNoraSessionId === s.id) {
                    currentNoraSessionId = null;
                    renderWelcomeGreeting();
                }
                refreshHistoryDrawer();
            });

            actions.appendChild(pinBtn);
            actions.appendChild(renameBtn);
            actions.appendChild(del);

            top.appendChild(title);
            top.appendChild(actions);

            const meta = document.createElement('div');
            meta.className = 'ai-history-item-meta';
            meta.textContent = `${s.messageCount || 0} msgs • ${formatAiTime(s.updatedAt)}`;

            const preview = document.createElement('div');
            preview.className = 'ai-history-item-preview';
            preview.textContent = s.preview || '';

            item.appendChild(top);
            item.appendChild(meta);
            item.appendChild(preview);

            item.addEventListener('click', async () => {
                await loadSessionMessages(s.id);
                if (aiHistoryDrawer) aiHistoryDrawer.style.display = 'none';
                if (btnAiHistory) btnAiHistory.classList.remove('active');
            });

            aiHistoryList.appendChild(item);
        });
    }

    async function loadAdminOverview() {
        if (!window.noraAPI.getNoraAdminOverview || !aiAdminStats || !aiAdminUsersList) return;
        const overview = await window.noraAPI.getNoraAdminOverview();
        if (!overview || !overview.ok) return;

        const modelLabel = overview.aiStatus && overview.aiStatus.model ? overview.aiStatus.model : 'Cloud AI';
        aiAdminStats.innerHTML = `
            <div class="ai-admin-stat-box"><div class="ai-admin-stat-val">${overview.totalUsers}</div><div class="ai-admin-stat-lbl">Users</div></div>
            <div class="ai-admin-stat-box"><div class="ai-admin-stat-val">${overview.totalSessions}</div><div class="ai-admin-stat-lbl">Chats</div></div>
            <div class="ai-admin-stat-box"><div class="ai-admin-stat-val">${overview.totalMessages}</div><div class="ai-admin-stat-lbl">Messages</div></div>
            <div class="ai-admin-path-pill"><strong>Model:</strong> ${escapeHtml(modelLabel)}<br><strong>Pendrive Store:</strong> ${escapeHtml(overview.pendriveStorePath || '')}</div>
        `;

        aiAdminUsersList.innerHTML = '';
        if (aiAdminInspectorDetail) aiAdminInspectorDetail.innerHTML = '';
        (overview.users || []).forEach((u) => {
            const card = document.createElement('div');
            card.className = 'ai-history-item';
            card.innerHTML = `
                <div class="ai-history-item-top">
                    <div class="ai-history-item-title">${escapeHtml(u.name)} ${u.role ? `(${escapeHtml(u.role)})` : ''}</div>
                    <div class="ai-history-item-meta">${u.sessionCount} chats • ${u.messageCount} msgs</div>
                </div>
                <div class="ai-history-item-preview">Last active: ${escapeHtml(u.lastActiveAt || '')}</div>
            `;
            card.addEventListener('click', async () => {
                if (!aiAdminInspectorDetail || !window.noraAPI.getNoraAdminUserSessions) return;
                const sessions = await window.noraAPI.getNoraAdminUserSessions(u.id);
                aiAdminInspectorDetail.innerHTML = `<div class="ai-admin-section-title">${escapeHtml(u.name)}'s Saved Chats</div>`;
                if (!sessions || sessions.length === 0) {
                    aiAdminInspectorDetail.innerHTML += '<div class="ai-admin-note">No saved sessions for this user.</div>';
                    return;
                }
                sessions.forEach((s) => {
                    const sBtn = document.createElement('div');
                    sBtn.className = 'ai-history-item';
                    sBtn.innerHTML = `<div class="ai-history-item-title">${escapeHtml(s.title)}</div><div class="ai-history-item-meta">${s.messageCount} msgs</div>`;
                    sBtn.addEventListener('click', async () => {
                        const detail = await window.noraAPI.getNoraAdminSessionDetail(u.id, s.id);
                        if (!detail) return;
                        const box = document.createElement('div');
                        box.className = 'ai-admin-transcript-box';
                        (detail.messages || []).forEach((m) => {
                            const row = document.createElement('div');
                            row.innerHTML = `<strong>${m.role === 'user' ? escapeHtml(u.name) : 'NORA AI'}:</strong> ${escapeHtml(m.text)}`;
                            box.appendChild(row);
                        });
                        aiAdminInspectorDetail.innerHTML = `<div class="ai-admin-section-title">${escapeHtml(detail.title)}</div>`;
                        aiAdminInspectorDetail.appendChild(box);
                    });
                    aiAdminInspectorDetail.appendChild(sBtn);
                });
            });
            aiAdminUsersList.appendChild(card);
        });
    }

    let aiLayoutMode = 'side';
    const btnAiToggleLayout = document.getElementById('btn-ai-toggle-layout');

    function updateAiLayoutToggleBtn(isFullscreen) {
        if (!btnAiToggleLayout) return;
        btnAiToggleLayout.title = isFullscreen ? 'Dock to Side Panel' : 'Expand to Full Screen';
        btnAiToggleLayout.classList.toggle('active', isFullscreen);
        btnAiToggleLayout.innerHTML = isFullscreen
            ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>'
            : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>';
    }

    async function setAiPanelOpen(isOpen, mode = aiLayoutMode) {
        if (!aiAssistantPanel) return;
        const next = Boolean(isOpen);
        if (next && (mode === 'side' || mode === 'fullscreen')) {
            aiLayoutMode = mode;
        }
        const isFullscreen = next && aiLayoutMode === 'fullscreen';
        aiAssistantPanel.classList.toggle('active', next);
        aiAssistantPanel.classList.toggle('fullscreen-mode', isFullscreen);
        updateAiLayoutToggleBtn(isFullscreen);
        if (btnAiAssistant) {
            btnAiAssistant.classList.toggle('active', next);
        }
        if (isFullscreen) {
            openOverlays.add('ai-assistant-panel');
            syncAiFullscreenBounds();
        } else {
            openOverlays.delete('ai-assistant-panel');
            aiAssistantPanel.style.top = '';
            aiAssistantPanel.style.height = '';
            aiAssistantPanel.style.bottom = '';
            aiAssistantPanel.style.left = '';
            aiAssistantPanel.style.width = '';
        }
        if (window.noraAPI.setRightPanelWidth) {
            await window.noraAPI.setRightPanelWidth(next && !isFullscreen ? 380 : 0);
        }
        syncOverlayState();
        if (!isFullscreen) {
            reportViewBounds();
        }
        if (next) {
            await initNoraPanelState();
            if (aiPromptInput) {
                setTimeout(() => aiPromptInput.focus(), 40);
            }
        }
    }

    function scheduleStreamFlush(requestId) {
        const entry = activeNoraStreams.get(requestId);
        if (!entry || entry.rafPending) return;
        entry.rafPending = true;
        requestAnimationFrame(() => {
            entry.rafPending = false;
            if (!entry.el) return;
            const bodyEl = entry.el.querySelector('.ai-msg-body');
            if (bodyEl) {
                bodyEl.innerHTML = formatNoraMarkdown(entry.text);
                entry.el.dataset.rawText = entry.text;
            }
            if (aiChatMessages) {
                aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
            }
        });
    }

    if (window.noraAPI.onNoraStreamChunk) {
        window.noraAPI.onNoraStreamChunk((data) => {
            if (!data || !data.requestId) return;
            const entry = activeNoraStreams.get(data.requestId);
            if (!entry) return;
            entry.text += data.chunk || '';
            scheduleStreamFlush(data.requestId);
            if (autoVoiceEnabled) {
                flushStreamingSpeech(entry, false);
            }
        });
    }

    if (window.noraAPI.onNoraStreamDone) {
        window.noraAPI.onNoraStreamDone((data) => {
            if (!data || !data.requestId) return;
            const entry = activeNoraStreams.get(data.requestId);
            if (!entry) return;
            const finalText = data.text || entry.text || 'No response generated.';
            entry.text = finalText;
            if (data.sessionId) currentNoraSessionId = data.sessionId;
            entry.el.classList.remove('streaming');
            const bodyEl = entry.el.querySelector('.ai-msg-body');
            if (bodyEl) {
                bodyEl.innerHTML = formatNoraMarkdown(finalText);
                entry.el.dataset.rawText = finalText;
            }
            if (aiChatMessages) {
                aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
            }
            if (autoVoiceEnabled) {
                flushStreamingSpeech(entry, true);
            }
            activeNoraStreams.delete(data.requestId);
            updateSendButtonState();
        });
    }

    if (window.noraAPI.onNoraStreamError) {
        window.noraAPI.onNoraStreamError((data) => {
            if (!data || !data.requestId) return;
            const entry = activeNoraStreams.get(data.requestId);
            if (!entry) return;
            entry.el.classList.remove('streaming');
            const errText = data.error || 'NORA could not respond.';
            const bodyEl = entry.el.querySelector('.ai-msg-body');
            if (bodyEl) {
                bodyEl.innerHTML = formatNoraMarkdown(errText);
                entry.el.dataset.rawText = errText;
            }
            if (aiChatMessages) {
                aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
            }
            activeNoraStreams.delete(data.requestId);
            updateSendButtonState();
            if (autoVoiceEnabled) {
                const listenBtn = entry.el ? entry.el.querySelector('.ai-listen-btn') : null;
                speakNoraText(errText, listenBtn);
            }
        });
    }

    async function openNothingTab(url = 'nora://newtab') {
        if (window.noraAPI && window.noraAPI.openNothingWindow) {
            return await window.noraAPI.openNothingWindow(url);
        }
        if (!window.noraAPI || !window.noraAPI.createPrivateTab) return false;
        const privTab = await window.noraAPI.createPrivateTab(url);
        if (privTab) {
            currentActiveTabId = privTab.id;
            const exists = document.querySelector(`.tab[data-tab-id="${privTab.id}"]`);
            if (!exists && tabsListEl) {
                tabsListEl.appendChild(createTabElement(privTab));
            }
            updateActiveTabUI();
            reportViewBounds();
            if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
            return true;
        }
        return false;
    }

    async function openUrlInNoraTab(rawUrl) {
        const isInternal = /^nora:\/\/(newtab|history|bookmarks|downloads|settings|about|vpn-admin)(\?.*)?$/i.test(String(rawUrl || '').trim());
        const safeUrl = isInternal ? String(rawUrl).trim() : sanitizeSafeHttpUrl(rawUrl);
        if (!safeUrl || !window.noraAPI || !window.noraAPI.createTab) return false;
        const newTab = await window.noraAPI.createTab(safeUrl);
        if (newTab) {
            currentActiveTabId = newTab.id;
            const exists = document.querySelector(`.tab[data-tab-id="${newTab.id}"]`);
            if (!exists && tabsListEl) {
                tabsListEl.appendChild(createTabElement(newTab));
            }
            updateActiveTabUI();
            reportViewBounds();
            if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
            return true;
        }
        return false;
    }

    function resolveNavigationUrl(target) {
        const clean = String(target || '').trim().replace(/[।.!?]+$/, '');
        if (!clean) return null;
        const known = {
            youtube: 'https://www.youtube.com',
            google: 'https://www.google.com',
            github: 'https://github.com',
            wikipedia: 'https://www.wikipedia.org',
            gmail: 'https://mail.google.com',
            chatgpt: 'https://chatgpt.com',
            reddit: 'https://www.reddit.com',
            x: 'https://x.com',
            twitter: 'https://x.com',
            poki: 'https://poki.com',
            gaming: 'https://poki.com',
            'gaming website': 'https://poki.com',
            'game website': 'https://poki.com',
            games: 'https://poki.com',
            crazygames: 'https://www.crazygames.com',
            'crazy games': 'https://www.crazygames.com'
        };
        const lower = clean.toLowerCase();
        if (known[lower]) return known[lower];
        if (/^https?:\/\//i.test(clean)) return sanitizeSafeHttpUrl(clean);
        if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(clean)) return `https://${clean}`;
        return `https://www.google.com/search?q=${encodeURIComponent(clean)}`;
    }

    async function tryHandleBrowserCommand(rawText) {
        const rawTrimmed = String(rawText || '').trim();
        if (!rawTrimmed) return false;
        if (rawTrimmed.endsWith('?')) return false;

        const text = rawTrimmed.replace(/[।.!]+$/, '');
        if (!text) return false;

        // Do not hijack explanatory / how-to questions
        const isQuestionLike =
            /\b(what|why|how|when|where|who|which|explain|define|difference|meaning|tutorial|guide|kya\s+hai|kaise|kyu|kyon|tarika|batao|samjhao)\b/i.test(text) ||
            /^open\s+(source|ai|ended|market|heart|book|mind)\b/i.test(text);
        if (isQuestionLike) return false;

        const isHaryanvi = voiceSettings.mode === 'haryanvi';
        const confirmAction = (msg, spokenMsg = null) => {
            appendAIMessage('assistant', msg);
            if (window.noraAPI && window.noraAPI.recordNoraExchange) {
                const uid = currentNoraUser ? currentNoraUser.id : 'default';
                window.noraAPI.recordNoraExchange(uid, currentNoraSessionId, rawTrimmed, msg)
                    .then((res) => {
                        if (res && res.sessionId) currentNoraSessionId = res.sessionId;
                    })
                    .catch(() => {});
            }
            if (autoVoiceEnabled) speakNoraText(spokenMsg || msg);
            return true;
        };

        // 1. Nothing Tab / New Tab / Close Tab / Reload / Back / Forward / Scroll
        if (/^(?:(?:new|open)\s+)?(?:nothing\s+tabs?|incognito(?:\s+tab)?|nothing\s+tab\s+kholo)$/i.test(text)) {
            if (await openNothingTab('nora://newtab')) {
                return confirmAction(isHaryanvi ? 'राम-राम भाई, Nothing Tab खोल दिया।' : 'Opening Nothing Tab.');
            }
        }

        if (/^(?:new\s+tab|naya\s+tab(?:\s+kholo|\s+open\s+karo)?|open\s+(?:a\s+)?new\s+tab)$/i.test(text)) {
            if (await openUrlInNoraTab('nora://newtab')) {
                return confirmAction(isHaryanvi ? 'राम-राम भाई, नया टैब खोल दिया।' : 'New tab opened — what do you want to check out?');
            }
        }

        if (/^(?:close(?:\s+this)?\s+tab|ye\s+tab\s+band\s+karo|tab\s+band\s+karo)$/i.test(text)) {
            if (window.noraAPI && window.noraAPI.closeTab && currentActiveTabId) {
                await window.noraAPI.closeTab(currentActiveTabId);
                return confirmAction(isHaryanvi ? 'बढ़िया, यो टैब बंद कर दिया भाई।' : 'Closed the active tab.');
            }
        }

        if (/^(?:(?:reload|refresh)(?:\s+(?:this\s+)?page|\s+tab)?|(?:page\s+)?(?:reload|refresh)\s+karo)$/i.test(text)) {
            if (window.noraAPI && window.noraAPI.reload) {
                await window.noraAPI.reload();
                return confirmAction(isHaryanvi ? 'कर दूँ हूँ अभी, पेज रीलोड हो रिया सै।' : 'Reloading the current page.');
            }
        }

        if (/^(?:back|go\s+back|peeche\s+jao|piche\s+jao)$/i.test(text)) {
            if (window.noraAPI && window.noraAPI.goBack) {
                await window.noraAPI.goBack();
                return confirmAction(isHaryanvi ? 'ले यो देख, पीछे आ गए भाई।' : 'Went back.');
            }
        }

        if (/^(?:forward|go\s+forward|aage\s+jao)$/i.test(text)) {
            if (window.noraAPI && window.noraAPI.goForward) {
                await window.noraAPI.goForward();
                return confirmAction(isHaryanvi ? 'ले आगे बढ़ गए भाई।' : 'Went forward.');
            }
        }

        if (/^(?:scroll\s+down|neeche\s+scroll\s+karo|niche\s+scroll\s+karo)$/i.test(text)) {
            if (window.noraAPI && window.noraAPI.scrollActivePage) {
                await window.noraAPI.scrollActivePage('down');
                return confirmAction(isHaryanvi ? 'नीचे स्क्रॉल कर दिया भाई।' : 'Scrolled down.');
            }
        }

        if (/^(?:scroll\s+up|upar\s+scroll\s+karo|oopar\s+scroll\s+karo)$/i.test(text)) {
            if (window.noraAPI && window.noraAPI.scrollActivePage) {
                await window.noraAPI.scrollActivePage('up');
                return confirmAction(isHaryanvi ? 'ऊपर स्क्रॉल कर दिया भाई।' : 'Scrolled up.');
            }
        }

        // 2. Open Settings / Theme Switcher
        if (/^(?:open\s+customize|customize\s+open\s+karo|theme\s+badlo|change\s+theme)$/i.test(text)) {
            if (await openUrlInNoraTab('nora://settings')) {
                return confirmAction(isHaryanvi ? 'ले यो देख, सेटिंग्स खोल दी।' : 'Opened Browser Settings.');
            }
        }

        // 3. Solve Screen Quiz / Summarize Page / Quick Notes / VPN / Ad Blocker
        if (/^(?:solve\s+screen\s+quiz|screen\s+pe\s+jo\s+question\s+hai|solve\s+quiz\s+on\s+screen)$/i.test(text)) {
            const ctx = window.noraAPI && window.noraAPI.getActiveTabContext
                ? await window.noraAPI.getActiveTabContext().catch(() => null)
                : null;
            await sendAIPrompt(
                'Identify every question or quiz item visible on this screen and provide the exact correct option/answer with a brief step-by-step explanation.',
                { includeScreenContext: true, pageContext: ctx, skipCommands: true, skipUserAppend: true }
            );
            return true;
        }

        if (/^(?:summarize\s+(?:this\s+)?page|is\s+page\s+ka\s+summary\s+do|page\s+summarize\s+karo)$/i.test(text)) {
            const ctx = window.noraAPI && window.noraAPI.getActiveTabContext
                ? await window.noraAPI.getActiveTabContext().catch(() => null)
                : null;
            await sendAIPrompt(
                'Summarize the currently open webpage in crisp bullet points.',
                { includeScreenContext: true, pageContext: ctx, skipCommands: true, skipUserAppend: true }
            );
            return true;
        }

        const saveNoteMatch = text.match(/^(?:save\s+note|note\s+this|quick\s+note\s+mein\s+save\s+karo)[:\s]+(.+)$/i);
        if (saveNoteMatch && saveNoteMatch[1]) {
            const noteText = saveNoteMatch[1].trim();
            if (window.noraAPI && window.noraAPI.createNote) {
                await window.noraAPI.createNote({
                    title: 'NORA Note ' + new Date().toLocaleTimeString(),
                    content: noteText
                }).catch(() => {});
                return confirmAction(isHaryanvi ? 'बढ़िया, Quick Notes में सेव कर दिया भाई।' : `Saved to Quick Notes: "${noteText.slice(0, 80)}"`);
            }
        }

        if (/^(?:toggle\s+ad\s*blocker|ad\s*blocker\s+(?:on|off)|ad\s*block\s+(?:on|off))$/i.test(text)) {
            if (window.noraAPI && window.noraAPI.toggleAdBlocker) {
                const stats = await window.noraAPI.toggleAdBlocker().catch(() => null);
                const stateLabel = stats && stats.enabled ? 'ON' : 'OFF';
                return confirmAction(isHaryanvi ? `Ad Blocker ${stateLabel} कर दिया भाई।` : `Ad Blocker is now ${stateLabel}.`);
            }
        }

        if (/^(?:open\s+vpn|vpn\s+kholo|vpn\s+open\s+karo)$/i.test(text)) {
            const vpnBtn = document.getElementById('btn-vpn');
            if (vpnBtn) {
                vpnBtn.click();
                return confirmAction(isHaryanvi ? 'ले VPN पैनल खोल दिया भाई।' : 'Opened NORA VPN panel.');
            }
        }

        // 4. YouTube / Google Search Commands
        const ytSearch = text.match(/^(?:youtube\s+(?:pe|par)\s+(.+?)\s+search\s+karo|search\s+(.+?)\s+on\s+youtube)$/i);
        if (ytSearch) {
            const q = (ytSearch[1] || ytSearch[2] || '').trim();
            if (q) {
                const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
                if (await openUrlInNoraTab(url)) {
                    return confirmAction(
                        isHaryanvi ? `कर दूँ हूँ अभी, YouTube पे **[${q}](${url})** सर्च हो रिया सै — ${url}` : `Searching YouTube for **[${q}](${url})** — ${url}`,
                        isHaryanvi ? `YouTube पे ${q} सर्च कर दिया भाई।` : `Searching YouTube for ${q}.`
                    );
                }
            }
        }

        const ggSearch = text.match(/^(?:google\s+(?:pe|par)\s+(.+?)\s+search\s+karo|search\s+(.+?)\s+on\s+google)$/i);
        if (ggSearch) {
            const q = (ggSearch[1] || ggSearch[2] || '').trim();
            if (q) {
                const url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
                if (await openUrlInNoraTab(url)) {
                    return confirmAction(
                        isHaryanvi ? `ले यो देख, Google पे **[${q}](${url})** खोज दिया — ${url}` : `Searching Google for **[${q}](${url})** — ${url}`,
                        isHaryanvi ? `Google पे ${q} खोज दिया भाई।` : `Searching Google for ${q}.`
                    );
                }
            }
        }

        // 5. Open Site Commands (English + Hindi/Hinglish)
        let navTarget = null;
        const mEn = text.match(/^(?:open|launch|go\s+to)\s+(.+?)(?:\s+in\s+(?:a\s+)?new\s+tab)?$/i);
        const mHi1 = text.match(/^new\s+tab\s+mein\s+(.+?)\s+(?:kholo|open\s+karo|open)$/i);
        const mHi2 = text.match(/^(.+?)\s+(?:open\s+karo|kholo)$/i);

        if (mHi1 && mHi1[1]) navTarget = mHi1[1];
        else if (mHi2 && mHi2[1] && text.split(/\s+/).length <= 6) navTarget = mHi2[1];
        else if (mEn && mEn[1] && text.split(/\s+/).length <= 7) navTarget = mEn[1];

        if (navTarget) {
            const url = resolveNavigationUrl(navTarget);
            if (url && await openUrlInNoraTab(url)) {
                return confirmAction(
                    isHaryanvi ? `राम-राम भाई, **[${navTarget}](${url})** खोल दूँ हूँ अभी — ${url}` : `Opening **[${navTarget}](${url})** — ${url}`,
                    isHaryanvi ? `${navTarget} खोल दिया भाई।` : `Opening ${navTarget} in a new tab.`
                );
            }
        }
        return false;
    }

    function renderAttachmentStrip() {
        if (!aiAttachmentStrip) return;
        aiAttachmentStrip.innerHTML = '';
        if (pendingAiAttachments.length === 0) {
            aiAttachmentStrip.style.display = 'none';
            return;
        }
        aiAttachmentStrip.style.display = 'flex';
        pendingAiAttachments.forEach((att, idx) => {
            const chip = document.createElement('div');
            chip.className = 'ai-attach-chip';
            if (att.imageDataUrl) {
                const img = document.createElement('img');
                img.className = 'ai-attach-thumb';
                img.src = att.imageDataUrl;
                img.alt = att.fileName || 'Photo';
                chip.appendChild(img);
            }
            const nameSpan = document.createElement('span');
            nameSpan.className = 'ai-attach-name';
            nameSpan.textContent = att.fileName || 'Attachment';
            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.className = 'ai-attach-remove';
            rmBtn.title = 'Remove';
            rmBtn.textContent = '×';
            rmBtn.addEventListener('click', () => {
                pendingAiAttachments.splice(idx, 1);
                renderAttachmentStrip();
            });
            chip.appendChild(nameSpan);
            chip.appendChild(rmBtn);
            aiAttachmentStrip.appendChild(chip);
        });
    }

    function compressImageFile(file) {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
                const rawUrl = typeof reader.result === 'string' ? reader.result : '';
                if (!rawUrl) { resolve(null); return; }
                const img = new Image();
                img.onload = () => {
                    const origW = img.width;
                    const origH = img.height;
                    const maxDim = 1280;
                    let w = origW;
                    let h = origH;
                    if (w <= maxDim && h <= maxDim && rawUrl.length < 900000) {
                        resolve({ imageDataUrl: rawUrl, width: origW, height: origH });
                        return;
                    }
                    if (w > h && w > maxDim) { h = Math.round((h * maxDim) / w); w = maxDim; }
                    else if (h > maxDim) { w = Math.round((w * maxDim) / h); h = maxDim; }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx2d = canvas.getContext('2d');
                    if (!ctx2d) {
                        const m = rawUrl.match(/^data:([^;]+);base64,(.*)$/);
                        resolve({
                            imageDataUrl: rawUrl,
                            mimeType: m ? m[1] : (file.type || 'image/jpeg'),
                            base64Data: m ? m[2] : '',
                            width: origW,
                            height: origH
                        });
                        return;
                    }
                    ctx2d.drawImage(img, 0, 0, w, h);
                    const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
                    const base64Part = compressedUrl.split(',')[1] || '';
                    resolve({
                        imageDataUrl: compressedUrl,
                        mimeType: 'image/jpeg',
                        base64Data: base64Part,
                        width: origW,
                        height: origH
                    });
                };
                img.onerror = () => {
                    const m = rawUrl.match(/^data:([^;]+);base64,(.*)$/);
                    resolve({
                        imageDataUrl: rawUrl,
                        mimeType: m ? m[1] : (file.type || 'image/jpeg'),
                        base64Data: m ? m[2] : '',
                        width: 0,
                        height: 0
                    });
                };
                img.src = rawUrl;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
        });
    }

    async function handleAttachFiles(fileList) {
        if (!fileList || fileList.length === 0) return;
        for (const file of Array.from(fileList)) {
            if (pendingAiAttachments.length >= 4) break;
            const name = file.name || 'file';
            const isImage = /^image\/(png|jpe?g|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(name);
            if (isImage) {
                const imgRes = await compressImageFile(file);
                if (imgRes && imgRes.imageDataUrl) {
                    const m = imgRes.imageDataUrl.match(/^data:([^;]+);base64,(.*)$/);
                    pendingAiAttachments.push({
                        fileName: name,
                        imageDataUrl: imgRes.imageDataUrl,
                        mimeType: imgRes.mimeType || (m ? m[1] : 'image/jpeg'),
                        base64Data: imgRes.base64Data || (m ? m[2] : ''),
                        width: imgRes.width,
                        height: imgRes.height
                    });
                }
            } else {
                const isPdf = /\.pdf$/i.test(name) || file.type === 'application/pdf';
                if (isPdf && window.noraAPI && window.noraAPI.extractNoraFileText) {
                    const buf = await file.arrayBuffer();
                    const res = await window.noraAPI.extractNoraFileText({ name, bytes: new Uint8Array(buf) }).catch(() => null);
                    const txt = res && res.text ? res.text : '';
                    if (txt) pendingAiAttachments.push({ fileName: name, fileText: txt });
                } else {
                    const txt = await file.text().catch(() => '');
                    if (txt) pendingAiAttachments.push({ fileName: name, fileText: txt.slice(0, 12000) });
                }
            }
        }
        renderAttachmentStrip();
    }

    async function sendAIPrompt(customText, options = {}) {
        if (activeNoraStreams.size > 0 && !customText) {
            if (window.noraAPI.cancelNoraChat) {
                for (const reqId of activeNoraStreams.keys()) {
                    await window.noraAPI.cancelNoraChat(reqId).catch(() => {});
                }
            }
            activeNoraStreams.clear();
            updateSendButtonState();
            return;
        }

        const rawInputText = customText || (aiPromptInput ? aiPromptInput.value.trim() : '');
        const attachmentsCopy = !customText && pendingAiAttachments.length > 0 ? [...pendingAiAttachments] : [];
        if (!rawInputText && attachmentsCopy.length === 0) return;
        const text = rawInputText || 'Analyze the attached photo or file.';

        stopNoraSpeech();
        if (!options.skipUserAppend) {
            const attachLabel = attachmentsCopy.length > 0
                ? `\n[Attached: ${attachmentsCopy.map(a => a.fileName).join(', ')}]`
                : '';
            appendAIMessage('user', (options.displayText || rawInputText || 'Attached file') + attachLabel);
        }
        if (aiPromptInput && !customText) {
            aiPromptInput.value = '';
            autoResizeAiInput();
        }
        if (!customText && pendingAiAttachments.length > 0) {
            pendingAiAttachments.length = 0;
            renderAttachmentStrip();
        }

        if (!options.skipCommands && attachmentsCopy.length === 0 && await tryHandleBrowserCommand(text)) {
            return;
        }

        if (!window.noraAPI.askNora && !window.noraAPI.askAI) {
            appendAIMessage('assistant', 'Ask NORA service is not available in this environment.');
            return;
        }

        const replyEl = createAIMessageElement('assistant', '', new Date().toISOString());
        replyEl.classList.add('streaming');
        const bodyEl = replyEl.querySelector('.ai-msg-body');
        if (bodyEl) {
            bodyEl.innerHTML = '<div class="ai-thinking-wave" aria-label="NORA is thinking"><span></span><span></span><span></span></div>';
        }
        aiChatMessages.appendChild(replyEl);
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;

        if (liveVoiceCallActive) {
            setVoiceCallStatusUI('thinking', 'Thinking...');
        }

        const requestId = `nora_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        activeNoraStreams.set(requestId, { el: replyEl, text: '', spokenOffset: 0, rafPending: false });
        updateSendButtonState();

        try {
            let context = options.pageContext || null;
            const wantsScreen = Boolean(options.includeScreenContext)
                || /\b(screen|this\s+page|current\s+page|open\s+tab|this\s+tab|is\s+page|is\s+tab|ye\s+page|ye\s+screen|quiz|mcq|solve\s+this|summarize\s+this)\b|स्क्रीन|इस\s+पेज|इस\s+टैब/i.test(text);

            if (!context && wantsScreen && window.noraAPI.getActiveTabContext) {
                context = await window.noraAPI.getActiveTabContext().catch(() => null);
            }
            if (!context) {
                context = {};
            }
            context = {
                ...context,
                voiceMode: voiceSettings.mode,
                haryanviGender: voiceSettings.haryanviGender,
                voiceCall: Boolean(liveVoiceCallActive),
                attachments: attachmentsCopy
            };

            const uid = currentNoraUser ? currentNoraUser.id : 'default';
            const response = window.noraAPI.askNora
                ? await window.noraAPI.askNora(text, context, requestId, uid, currentNoraSessionId)
                : await window.noraAPI.askAI(text, context);

            if (response && response.sessionId) {
                currentNoraSessionId = response.sessionId;
            }

            if (activeNoraStreams.has(requestId)) {
                activeNoraStreams.delete(requestId);
                updateSendButtonState();
                replyEl.classList.remove('streaming');
                const finalMsg = (response && response.ok === false)
                    ? (response.error || 'NORA could not respond.')
                    : (response?.text || response?.error || 'No response generated.');
                if (bodyEl) {
                    renderAssistantBodyWithLineCopy(bodyEl, finalMsg);
                    replyEl.dataset.rawText = finalMsg;
                }
                if (aiChatMessages) aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
                if (autoVoiceEnabled && response && response.ok !== false) {
                    const listenBtn = replyEl.querySelector('.ai-listen-btn');
                    speakNoraText(finalMsg, listenBtn);
                } else if (liveVoiceCallActive && (!response || response.ok === false)) {
                    endLiveVoiceCall();
                }
            }
        } catch (err) {
            activeNoraStreams.delete(requestId);
            updateSendButtonState();
            replyEl.classList.remove('streaming');
            if (liveVoiceCallActive) endLiveVoiceCall();
            const errMsg = err && err.message ? `Request error: ${err.message}` : 'Request error: Unknown failure';
            if (bodyEl) {
                bodyEl.innerHTML = formatNoraMarkdown(errMsg);
                replyEl.dataset.rawText = errMsg;
            }
        }
    }

    if (aiChatMessages) {
        aiChatMessages.addEventListener('click', async (e) => {
            const lineBtn = e.target.closest('.ai-line-copy-btn');
            if (!lineBtn) return;
            e.stopPropagation();
            const row = lineBtn.closest('.ai-line-row');
            const lineTxt = row ? (row.dataset.copyLine || row.querySelector('.ai-line-text')?.innerText || '') : '';
            if (await copyTextToClipboard(lineTxt)) {
                lineBtn.classList.add('copied');
                lineBtn.textContent = '✓';
                setTimeout(() => {
                    lineBtn.classList.remove('copied');
                    lineBtn.innerHTML = LINE_COPY_ICON_SVG;
                }, 1400);
            }
        });
    }

    if (btnAiAssistant && aiAssistantPanel) {
        btnAiAssistant.addEventListener('click', () => {
            const isActive = aiAssistantPanel.classList.contains('active');
            if (isActive && aiLayoutMode === 'fullscreen') {
                setAiPanelOpen(true, 'side');
            } else {
                setAiPanelOpen(!isActive, 'side');
            }
        });

        if (btnAiToggleLayout) {
            btnAiToggleLayout.addEventListener('click', () => {
                const nextMode = aiLayoutMode === 'fullscreen' ? 'side' : 'fullscreen';
                setAiPanelOpen(true, nextMode);
            });
        }

        if (btnCloseAi) {
            btnCloseAi.addEventListener('click', () => {
                setAiPanelOpen(false);
            });
        }

        if (btnAiUserPill && aiHistoryDrawer) {
            btnAiUserPill.addEventListener('click', () => {
                if (aiAdminDrawer) aiAdminDrawer.style.display = 'none';
                if (btnAiAdmin) btnAiAdmin.classList.remove('active');
                aiHistoryDrawer.style.display = 'flex';
                if (btnAiHistory) btnAiHistory.classList.add('active');
                refreshHistoryDrawer();
            });
        }

        if (btnAiHistory && aiHistoryDrawer) {
            btnAiHistory.addEventListener('click', async () => {
                const opening = aiHistoryDrawer.style.display === 'none';
                if (aiAdminDrawer) aiAdminDrawer.style.display = 'none';
                if (btnAiAdmin) btnAiAdmin.classList.remove('active');
                aiHistoryDrawer.style.display = opening ? 'flex' : 'none';
                btnAiHistory.classList.toggle('active', opening);
                if (opening) await refreshHistoryDrawer();
            });
        }

        if (btnCloseHistory && aiHistoryDrawer) {
            btnCloseHistory.addEventListener('click', () => {
                aiHistoryDrawer.style.display = 'none';
                if (btnAiHistory) btnAiHistory.classList.remove('active');
            });
        }

        if (btnAiAdmin && aiAdminDrawer) {
            btnAiAdmin.addEventListener('click', async () => {
                const opening = aiAdminDrawer.style.display === 'none';
                if (aiHistoryDrawer) aiHistoryDrawer.style.display = 'none';
                if (btnAiHistory) btnAiHistory.classList.remove('active');
                aiAdminDrawer.style.display = opening ? 'flex' : 'none';
                btnAiAdmin.classList.toggle('active', opening);
                if (opening && adminUnlocked) await loadAdminOverview();
            });
        }

        if (btnCloseAdmin && aiAdminDrawer) {
            btnCloseAdmin.addEventListener('click', () => {
                aiAdminDrawer.style.display = 'none';
                if (btnAiAdmin) btnAiAdmin.classList.remove('active');
            });
        }

        if (btnAiAdminUnlock) {
            btnAiAdminUnlock.addEventListener('click', async () => {
                const pass = aiAdminPasskey ? aiAdminPasskey.value : '';
                if (!window.noraAPI.verifyNoraOwner) return;
                const res = await window.noraAPI.verifyNoraOwner(pass);
                if (res && res.ok) {
                    adminUnlocked = true;
                    if (aiAdminError) aiAdminError.textContent = '';
                    if (aiAdminAuth) aiAdminAuth.style.display = 'none';
                    if (aiAdminContent) aiAdminContent.style.display = 'flex';
                    await loadAdminOverview();
                } else if (aiAdminError) {
                    aiAdminError.textContent = (res && res.error) || 'Invalid Owner passkey.';
                }
            });
        }

        if (btnClearAi) {
            btnClearAi.addEventListener('click', async () => {
                stopNoraSpeech();
                if (window.noraAPI.cancelNoraChat) {
                    for (const reqId of activeNoraStreams.keys()) {
                        await window.noraAPI.cancelNoraChat(reqId).catch(() => {});
                    }
                }
                activeNoraStreams.clear();
                updateSendButtonState();
                const uid = currentNoraUser ? currentNoraUser.id : 'default';
                if (window.noraAPI.newNoraSession && currentNoraUser) {
                    const session = await window.noraAPI.newNoraSession(uid, 'New Chat');
                    currentNoraSessionId = session ? session.id : null;
                } else if (window.noraAPI.clearNoraChat) {
                    await window.noraAPI.clearNoraChat(uid);
                    currentNoraSessionId = null;
                }
                if (aiHistoryDrawer) aiHistoryDrawer.style.display = 'none';
                if (aiMoreDropdown) aiMoreDropdown.style.display = 'none';
                if (btnAiHistory) btnAiHistory.classList.remove('active');
                renderWelcomeGreeting();
            });
        }

        function setVoiceCallStatusUI(phase, label) {
            voiceCallPhase = String(phase || 'idle').toUpperCase();
            if (btnAiMic) btnAiMic.classList.toggle('is-listening', phase === 'listening');
            if (aiVoiceStatus) {
                aiVoiceStatus.style.display = phase === 'idle' ? 'none' : 'flex';
                aiVoiceStatus.classList.toggle('is-thinking', phase === 'thinking');
                aiVoiceStatus.classList.toggle('is-speaking', phase === 'speaking');
            }
            if (aiVoiceStatusText && label) aiVoiceStatusText.textContent = label;
        }

        function setVoiceListeningUI(listening, label = 'Listening...') {
            if (listening) {
                setVoiceCallStatusUI('listening', label);
            } else if (!liveVoiceCallActive) {
                setVoiceCallStatusUI('idle', '');
            }
        }

        function endLiveVoiceCall() {
            liveVoiceCallActive = false;
            voiceCallPhase = 'IDLE';
            voiceSessionSeq++;
            consecutiveMicErrors = 0;
            clearTimeout(voiceCallRearmTimer);
            voiceCallRearmTimer = null;
            stopNoraSpeech();
            stopVoiceInput(true);
            setVoiceCallStatusUI('idle', '');
            syncAutoVoiceUI();
        }
        window.__noraEndLiveVoiceCall = endLiveVoiceCall;

        function syncAutoVoiceUI() {
            if (btnAiVoiceToggle) {
                btnAiVoiceToggle.classList.toggle('active', autoVoiceEnabled);
                btnAiVoiceToggle.textContent = autoVoiceEnabled ? 'On' : 'Off';
            }
            if (btnNoraVoiceMode) {
                btnNoraVoiceMode.classList.toggle('active', liveVoiceCallActive || autoVoiceEnabled);
                btnNoraVoiceMode.title = liveVoiceCallActive
                    ? 'End Voice Call (Esc)'
                    : (autoVoiceEnabled ? 'Voice Mode: ON (Click to Start Call)' : 'Start Live Voice Call');
            }
        }

        if (btnAiVoiceToggle) {
            btnAiVoiceToggle.addEventListener('click', () => {
                autoVoiceEnabled = !autoVoiceEnabled;
                if (!autoVoiceEnabled) {
                    liveVoiceCallActive = false;
                    stopNoraSpeech();
                }
                syncAutoVoiceUI();
            });
        }

        if (btnNoraVoiceMode) {
            btnNoraVoiceMode.addEventListener('click', () => {
                if (liveVoiceCallActive) {
                    endLiveVoiceCall();
                    return;
                }
                liveVoiceCallActive = true;
                autoVoiceEnabled = true;
                consecutiveMicErrors = 0;
                syncAutoVoiceUI();
                stopNoraSpeech();
                if (!activeVoiceSession) {
                    startVoiceListening();
                }
            });
        }

        if (btnAiVoiceSpeed) {
            const speeds = [1.0, 1.2, 1.4];
            btnAiVoiceSpeed.addEventListener('click', () => {
                const idx = speeds.indexOf(voiceSpeedRate);
                voiceSpeedRate = speeds[(idx + 1) % speeds.length];
                btnAiVoiceSpeed.textContent = `${voiceSpeedRate.toFixed(1)}x`;
            });
        }

        if (btnAiMoreMenu && aiMoreDropdown) {
            btnAiMoreMenu.addEventListener('click', (e) => {
                e.stopPropagation();
                aiMoreDropdown.style.display = aiMoreDropdown.style.display === 'none' ? 'flex' : 'none';
            });
            aiMoreDropdown.querySelectorAll('.ai-voice-opt').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    await setVoiceSettings({ mode: btn.dataset.voiceMode });
                });
            });
            if (btnHaryanviMale) {
                btnHaryanviMale.addEventListener('click', async () => {
                    await setVoiceSettings({ mode: 'haryanvi', haryanviGender: 'male' });
                });
            }
            if (btnHaryanviFemale) {
                btnHaryanviFemale.addEventListener('click', async () => {
                    await setVoiceSettings({ mode: 'haryanvi', haryanviGender: 'female' });
                });
            }
            document.addEventListener('click', (e) => {
                if (aiMoreDropdown.style.display !== 'none' && !aiMoreDropdown.contains(e.target) && e.target !== btnAiMoreMenu) {
                    aiMoreDropdown.style.display = 'none';
                }
            });
        }

        function stopVoiceInput(cancelled = false) {
            if (!activeVoiceSession) {
                setVoiceListeningUI(false);
                return;
            }
            activeVoiceSession.cancelled = cancelled;
            if (activeVoiceSession.silenceTimer) {
                clearTimeout(activeVoiceSession.silenceTimer);
                activeVoiceSession.silenceTimer = null;
            }
            if (activeVoiceSession.vadInterval) {
                clearInterval(activeVoiceSession.vadInterval);
                activeVoiceSession.vadInterval = null;
            }
            if (activeVoiceSession.type === 'webspeech' && activeVoiceSession.recognition) {
                try { activeVoiceSession.recognition.stop(); } catch (_) {}
            } else if (activeVoiceSession.type === 'recorder' && activeVoiceSession.recorder) {
                try {
                    if (activeVoiceSession.recorder.state !== 'inactive') {
                        activeVoiceSession.recorder.stop();
                    }
                } catch (_) {}
            }
            if (cancelled) {
                if (activeVoiceSession.audioCtx) {
                    try { activeVoiceSession.audioCtx.close(); } catch (_) {}
                }
                if (activeVoiceSession.stream) {
                    activeVoiceSession.stream.getTracks().forEach(t => t.stop());
                }
                activeVoiceSession = null;
                setVoiceListeningUI(false);
            }
        }

        async function startWhisperFallbackRecording() {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                setVoiceListeningUI(false);
                appendAIMessage('assistant', 'Microphone access is unavailable in this environment.');
                return;
            }
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
                const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
                const chunks = [];
                const session = { type: 'recorder', recorder, stream, cancelled: false, vadInterval: null, audioCtx: null };
                activeVoiceSession = session;
                setVoiceListeningUI(true, 'Listening... (auto-sends on pause)');

                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) {
                        const audioCtx = new AudioCtx();
                        const source = audioCtx.createMediaStreamSource(stream);
                        const analyser = audioCtx.createAnalyser();
                        analyser.fftSize = 512;
                        source.connect(analyser);
                        session.audioCtx = audioCtx;
                        const dataArr = new Uint8Array(analyser.fftSize);
                        let heardSpeech = false;
                        let silentSince = null;
                        session.vadInterval = setInterval(() => {
                            if (activeVoiceSession !== session || session.cancelled) return;
                            analyser.getByteTimeDomainData(dataArr);
                            let sumSq = 0;
                            for (let i = 0; i < dataArr.length; i++) {
                                const v = (dataArr[i] - 128) / 128;
                                sumSq += v * v;
                            }
                            const rms = Math.sqrt(sumSq / dataArr.length);
                            if (rms > 0.015) {
                                heardSpeech = true;
                                silentSince = null;
                            } else if (heardSpeech) {
                                if (!silentSince) silentSince = Date.now();
                                else if (Date.now() - silentSince >= 1200) {
                                    stopVoiceInput(false);
                                }
                            }
                        }, 120);
                    }
                } catch (_) {}

                recorder.ondataavailable = (ev) => {
                    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
                };
                recorder.onstop = async () => {
                    if (session.vadInterval) clearInterval(session.vadInterval);
                    if (session.audioCtx) {
                        try { session.audioCtx.close(); } catch (_) {}
                    }
                    stream.getTracks().forEach(t => t.stop());
                    activeVoiceSession = null;
                    if (session.cancelled) {
                        setVoiceListeningUI(false);
                        return;
                    }
                    setVoiceListeningUI(true, 'Transcribing...');
                    try {
                        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
                        const arrBuf = await blob.arrayBuffer();
                        const res = window.noraAPI.transcribeNoraAudio
                            ? await window.noraAPI.transcribeNoraAudio(new Uint8Array(arrBuf), blob.type)
                            : { ok: false, error: 'Transcription IPC not available.' };
                        setVoiceListeningUI(false);
                        if (res && res.ok && res.text) {
                            if (aiPromptInput) {
                                aiPromptInput.value = res.text;
                                autoResizeAiInput();
                            }
                            sendAIPrompt(res.text);
                        } else if (res && res.error) {
                            appendAIMessage('assistant', `Voice error: ${res.error}`);
                        }
                    } catch (err) {
                        setVoiceListeningUI(false);
                        appendAIMessage('assistant', `Voice error: ${err.message || err}`);
                    }
                };
                recorder.start();
            } catch (err) {
                activeVoiceSession = null;
                setVoiceListeningUI(false);
                appendAIMessage('assistant', `Microphone error: ${err.message || err}`);
            }
        }

        if (btnAiVoiceCancel) {
            btnAiVoiceCancel.addEventListener('click', () => {
                if (liveVoiceCallActive) {
                    endLiveVoiceCall();
                } else {
                    stopVoiceInput(true);
                }
            });
        }

        function startVoiceListening() {
            if (activeVoiceSession) {
                stopVoiceInput(false);
                return;
            }
            const mySeq = ++voiceSessionSeq;
            clearTimeout(voiceCallRearmTimer);
            voiceCallRearmTimer = null;
            stopNoraSpeech();
            const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SpeechRec) {
                startWhisperFallbackRecording();
                return;
            }

            const rec = new SpeechRec();
            rec.lang = 'en-IN';
            rec.continuous = true;
            rec.interimResults = true;
            rec.maxAlternatives = 1;

            const session = { seq: mySeq, type: 'webspeech', recognition: rec, cancelled: false, finalText: '', silenceTimer: null };
            activeVoiceSession = session;
            setVoiceListeningUI(true, 'Listening...');

            rec.onresult = (event) => {
                if (mySeq !== voiceSessionSeq || session.cancelled) return;
                let combined = '';
                let latestIsFinal = false;
                for (let i = 0; i < event.results.length; i++) {
                    combined += event.results[i][0].transcript + ' ';
                    if (i === event.results.length - 1) {
                        latestIsFinal = Boolean(event.results[i].isFinal);
                    }
                }
                session.finalText = combined.replace(/\s+/g, ' ').trim();
                if (session.finalText) consecutiveMicErrors = 0;
                if (aiPromptInput) {
                    aiPromptInput.value = session.finalText;
                    autoResizeAiInput();
                }
                if (session.silenceTimer) clearTimeout(session.silenceTimer);
                if (session.finalText) {
                    const pauseMs = latestIsFinal ? (liveVoiceCallActive ? 700 : 750) : 1350;
                    session.silenceTimer = setTimeout(() => {
                        if (mySeq === voiceSessionSeq && activeVoiceSession === session && !session.cancelled) {
                            stopVoiceInput(false);
                        }
                    }, pauseMs);
                }
            };

            rec.onerror = (event) => {
                if (session.silenceTimer) clearTimeout(session.silenceTimer);
                if (mySeq !== voiceSessionSeq || session.cancelled) return;
                const errCode = event && event.error ? event.error : '';
                if (errCode === 'not-allowed' || errCode === 'audio-capture') {
                    activeVoiceSession = null;
                    if (liveVoiceCallActive) endLiveVoiceCall();
                    else setVoiceListeningUI(false);
                    appendAIMessage('assistant', 'Microphone permission is blocked. Please allow mic access to use voice call.');
                    return;
                }
                if (errCode === 'no-speech' || errCode === 'aborted') {
                    activeVoiceSession = null;
                    if (liveVoiceCallActive && !session.cancelled) {
                        setVoiceCallStatusUI('listening', 'Listening...');
                        clearTimeout(voiceCallRearmTimer);
                        voiceCallRearmTimer = setTimeout(() => {
                            if (mySeq === voiceSessionSeq && liveVoiceCallActive && !activeVoiceSession && activeNoraStreams.size === 0) {
                                startVoiceListening();
                            }
                        }, 200);
                    } else {
                        setVoiceListeningUI(false);
                    }
                    return;
                }
                if (errCode === 'network' || errCode === 'service-not-allowed') {
                    activeVoiceSession = null;
                    startWhisperFallbackRecording();
                    return;
                }
                activeVoiceSession = null;
                consecutiveMicErrors++;
                if (liveVoiceCallActive) {
                    if (consecutiveMicErrors >= 2) {
                        endLiveVoiceCall();
                    } else {
                        setVoiceCallStatusUI('listening', 'Listening...');
                        clearTimeout(voiceCallRearmTimer);
                        voiceCallRearmTimer = setTimeout(() => {
                            if (mySeq === voiceSessionSeq && liveVoiceCallActive && !activeVoiceSession) startVoiceListening();
                        }, 300);
                    }
                } else {
                    setVoiceListeningUI(false);
                }
            };

            rec.onend = () => {
                if (session.silenceTimer) clearTimeout(session.silenceTimer);
                if (mySeq !== voiceSessionSeq || activeVoiceSession !== session) return;
                activeVoiceSession = null;
                if (!session.cancelled && session.finalText) {
                    consecutiveMicErrors = 0;
                    setVoiceListeningUI(false);
                    sendAIPrompt(session.finalText);
                } else if (liveVoiceCallActive && !session.cancelled && consecutiveMicErrors < 2) {
                    setVoiceCallStatusUI('listening', 'Listening...');
                    clearTimeout(voiceCallRearmTimer);
                    voiceCallRearmTimer = setTimeout(() => {
                        if (mySeq === voiceSessionSeq && liveVoiceCallActive && !activeVoiceSession && activeNoraStreams.size === 0) {
                            startVoiceListening();
                        }
                    }, 200);
                } else {
                    setVoiceListeningUI(false);
                }
            };

            try {
                rec.start();
            } catch (_) {
                activeVoiceSession = null;
                startWhisperFallbackRecording();
            }
        }

        if (btnAiMic) {
            btnAiMic.addEventListener('click', () => {
                startVoiceListening();
            });
        }

        if (btnAiSend) {
            btnAiSend.addEventListener('click', () => sendAIPrompt());
        }

        if (btnAiAttach && aiFileInput) {
            btnAiAttach.addEventListener('click', () => aiFileInput.click());
            aiFileInput.addEventListener('change', async () => {
                if (aiFileInput.files && aiFileInput.files.length > 0) {
                    await handleAttachFiles(aiFileInput.files);
                    aiFileInput.value = '';
                }
            });
        }

        if (aiAssistantPanel) {
            aiAssistantPanel.addEventListener('dragover', (e) => {
                e.preventDefault();
            });
            aiAssistantPanel.addEventListener('drop', async (e) => {
                if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    e.preventDefault();
                    await handleAttachFiles(e.dataTransfer.files);
                }
            });
        }

        if (aiPromptInput) {
            aiPromptInput.addEventListener('input', autoResizeAiInput);
            aiPromptInput.addEventListener('paste', async (e) => {
                const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
                const imgFiles = items
                    .filter(it => it.kind === 'file' && /^image\//i.test(it.type))
                    .map(it => it.getAsFile())
                    .filter(Boolean);
                if (imgFiles.length > 0) {
                    e.preventDefault();
                    await handleAttachFiles(imgFiles);
                }
            });
            aiPromptInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendAIPrompt();
                }
            });
        }

        if (btnAiSolveQuiz) {
            btnAiSolveQuiz.addEventListener('click', async () => {
                const ctx = window.noraAPI.getActiveTabContext
                    ? await window.noraAPI.getActiveTabContext().catch(() => null)
                    : null;
                sendAIPrompt(
                    'Identify every question or quiz item visible on this screen and provide the exact correct option/answer with a brief step-by-step explanation.',
                    { includeScreenContext: true, pageContext: ctx, displayText: 'Solve Screen Quiz', skipCommands: true }
                );
            });
        }

        if (btnAiSummarize) {
            btnAiSummarize.addEventListener('click', async () => {
                const ctx = window.noraAPI.getActiveTabContext
                    ? await window.noraAPI.getActiveTabContext().catch(() => null)
                    : null;
                sendAIPrompt(
                    'Summarize the currently open webpage in crisp bullet points.',
                    { includeScreenContext: true, pageContext: ctx, displayText: 'Summarize Page', skipCommands: true }
                );
            });
        }

        if (btnAiAskSelection) {
            btnAiAskSelection.addEventListener('click', async () => {
                const ctx = window.noraAPI.getActiveTabContext
                    ? await window.noraAPI.getActiveTabContext().catch(() => null)
                    : null;
                const sel = ctx && ctx.selection ? ctx.selection.trim() : '';
                if (!sel) {
                    appendAIMessage('assistant', 'Highlight/select any text on the webpage first, then click **Ask Selected Text**.');
                    return;
                }
                sendAIPrompt(
                    `Explain, solve, or translate this selected text clearly:\n\n"${sel}"`,
                    { includeScreenContext: true, pageContext: ctx, displayText: `Ask Selected Text: "${sel.slice(0, 80)}${sel.length > 80 ? '...' : ''}"`, skipCommands: true }
                );
            });
        }

        if (aiChatMessages) {
            aiChatMessages.addEventListener('click', async (e) => {
                const link = e.target.closest('a.ai-chat-link');
                if (!link) return;
                e.preventDefault();
                await openUrlInNoraTab(link.getAttribute('data-url') || link.getAttribute('href'));
            });
        }
    }

    // Sync Home Screen Theme Custom Properties into Main Shell UI
    const SHELL_HOME_THEMES = {
        'cyber-cyan-neon': { bgPrimary: '#070b16', bgSecondary: '#0f172a', accentPrimary: '#38bdf8', accentSecondary: '#6366f1', textPrimary: '#f8fafc', glassBg: 'rgba(10, 15, 28, 0.85)', glassBorder: 'rgba(56, 189, 248, 0.25)' },
        'midnight-wolf': { bgPrimary: '#060913', bgSecondary: '#111827', accentPrimary: '#60a5fa', accentSecondary: '#1d4ed8', textPrimary: '#ffffff', glassBg: 'rgba(9, 14, 28, 0.88)', glassBorder: 'rgba(96, 165, 250, 0.26)' },
        'aurora-emerald': { bgPrimary: '#041210', bgSecondary: '#0b241f', accentPrimary: '#10b981', accentSecondary: '#14b8a6', textPrimary: '#ecfdf5', glassBg: 'rgba(6, 24, 20, 0.86)', glassBorder: 'rgba(16, 185, 129, 0.3)' },
        'solar-amber': { bgPrimary: '#140d05', bgSecondary: '#241608', accentPrimary: '#f59e0b', accentSecondary: '#ea580c', textPrimary: '#fffbeb', glassBg: 'rgba(24, 15, 6, 0.86)', glassBorder: 'rgba(245, 158, 11, 0.3)' },
        'crimson-pulse': { bgPrimary: '#14060b', bgSecondary: '#260b15', accentPrimary: '#f43f5e', accentSecondary: '#be123c', textPrimary: '#fff1f2', glassBg: 'rgba(24, 8, 14, 0.86)', glassBorder: 'rgba(244, 63, 94, 0.3)' },
        'royal-violet': { bgPrimary: '#0d0718', bgSecondary: '#1a1030', accentPrimary: '#a855f7', accentSecondary: '#6366f1', textPrimary: '#faf5ff', glassBg: 'rgba(17, 10, 32, 0.86)', glassBorder: 'rgba(168, 85, 247, 0.3)' },
        'arctic-frost': { bgPrimary: '#f0f7ff', bgSecondary: '#ffffff', accentPrimary: '#0284c7', accentSecondary: '#2563eb', textPrimary: '#0f172a', glassBg: 'rgba(255, 255, 255, 0.86)', glassBorder: 'rgba(2, 132, 199, 0.25)' },
        'warm-sand-light': { bgPrimary: '#faf6ef', bgSecondary: '#ffffff', accentPrimary: '#d97706', accentSecondary: '#b45309', textPrimary: '#1c1917', glassBg: 'rgba(255, 252, 245, 0.88)', glassBorder: 'rgba(217, 119, 6, 0.25)' }
    };

    function applyShellHomeCustomization(cfg) {
        if (!cfg || !cfg.themeId) return;
        const t = SHELL_HOME_THEMES[cfg.themeId];
        if (!t) return;
        const root = document.documentElement;
        root.style.setProperty('--bg-primary', t.bgPrimary);
        root.style.setProperty('--bg-secondary', t.bgSecondary);
        root.style.setProperty('--accent-primary', t.accentPrimary);
        root.style.setProperty('--accent-secondary', t.accentSecondary);
        root.style.setProperty('--text-primary', t.textPrimary);
        root.style.setProperty('--glass-bg', t.glassBg);
        root.style.setProperty('--glass-border', t.glassBorder);
        root.style.setProperty('--nora-accent', t.accentPrimary);
        root.style.setProperty('--nora-accent-light', t.accentPrimary);
    }

    if (window.noraAPI && window.noraAPI.getHomeCustomization) {
        window.noraAPI.getHomeCustomization().then(applyShellHomeCustomization).catch(() => {});
    }
    if (window.noraAPI && window.noraAPI.onHomeCustomizationUpdated) {
        window.noraAPI.onHomeCustomizationUpdated(applyShellHomeCustomization);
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

    const vpnCfgServerPreset = document.getElementById('vpn-cfg-server-preset');
    const vpnCfgMode = document.getElementById('vpn-cfg-mode');
    const vpnCfgProtocol = document.getElementById('vpn-cfg-protocol');
    const vpnRowWireguardPubkey = document.getElementById('vpn-row-wireguard-pubkey');
    const vpnCfgServerPubkey = document.getElementById('vpn-cfg-server-pubkey');
    const vpnMyPubkey = document.getElementById('vpn-my-pubkey');
    const btnCopyMyPubkey = document.getElementById('btn-copy-my-pubkey');
    const btnVpnAdmin = document.getElementById('btn-vpn-admin');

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
            if (vpnCfgMode) vpnCfgMode.value = cfg.mode || 'browser';
            if (vpnCfgProtocol) {
                vpnCfgProtocol.value = cfg.protocol || 'socks5';
                if (vpnRowWireguardPubkey) {
                    vpnRowWireguardPubkey.style.display = cfg.protocol === 'wireguard' ? 'flex' : 'none';
                }
            }
            if (vpnCfgServerPreset && cfg.serverId) {
                vpnCfgServerPreset.value = cfg.serverId;
            }
            if (vpnCfgServerPubkey) vpnCfgServerPubkey.value = cfg.serverPublicKey || '';
            if (vpnCfgHost) vpnCfgHost.value = cfg.serverHost || '';
            if (vpnCfgPort) vpnCfgPort.value = cfg.serverPort || (cfg.protocol === 'wireguard' ? 51820 : 1080);
            if (vpnCfgUser) vpnCfgUser.value = cfg.username || '';
            if (vpnCfgPass) vpnCfgPass.value = cfg.password || '';
            if (vpnCfgLocation) vpnCfgLocation.value = cfg.locationName || '';
            if (vpnCfgKillswitch) vpnCfgKillswitch.checked = Boolean(cfg.killSwitch);
            if (vpnCfgDnsleak) vpnCfgDnsleak.checked = cfg.dnsLeakProtection !== false;
            if (vpnCfgWebrtc) vpnCfgWebrtc.checked = cfg.ipv6Protection !== false;

            // Load client WireGuard public key
            if (vpnMyPubkey && window.noraAPI.getVpnClientPublicKey) {
                const pubKey = await window.noraAPI.getVpnClientPublicKey();
                vpnMyPubkey.textContent = pubKey || 'Curve25519 Ready';
            }
        } catch (e) {}
    }

    if (vpnCfgProtocol) {
        vpnCfgProtocol.addEventListener('change', () => {
            if (vpnRowWireguardPubkey) {
                vpnRowWireguardPubkey.style.display = vpnCfgProtocol.value === 'wireguard' ? 'flex' : 'none';
            }
            if (vpnCfgProtocol.value === 'wireguard') {
                if (!vpnCfgPort.value || vpnCfgPort.value === '1080') vpnCfgPort.value = '51820';
            }
        });
    }

    if (vpnCfgServerPreset) {
        vpnCfgServerPreset.addEventListener('change', async () => {
            const serverId = vpnCfgServerPreset.value;
            if (!serverId) return;
            const optText = vpnCfgServerPreset.options[vpnCfgServerPreset.selectedIndex]?.text || '';
            const locationClean = optText.replace(/^[^\w\s]+/, '').trim();
            if (vpnCfgLocation) vpnCfgLocation.value = locationClean;
            // Clear manual host and server pubkey so auto-discovery finds a live node for this country
            if (vpnCfgHost) vpnCfgHost.value = '';
            if (vpnCfgServerPubkey) vpnCfgServerPubkey.value = '';
            
            // Check if backend has a configured endpoint
            try {
                if (window.noraAPI.listVpnServers) {
                    const res = await window.noraAPI.listVpnServers();
                    const s = (res.servers || []).find(node => node.id === serverId);
                    if (s && s.endpoint && s.status !== 'awaiting_configuration') {
                        if (vpnCfgHost) vpnCfgHost.value = s.endpoint;
                        if (vpnCfgPort) vpnCfgPort.value = s.port || 1080;
                        if (vpnCfgServerPubkey) vpnCfgServerPubkey.value = s.publicKey || '';
                    }
                }
            } catch (err) {
                console.warn('Preset server lookup failed:', err);
            }

            // Save immediately so VPN status reflects ready
            const updates = getVpnFormUpdates();
            await window.noraAPI.saveVpnConfig(updates);
            await updateVpnStatusUI();
        });
    }

    if (btnCopyMyPubkey && vpnMyPubkey) {
        btnCopyMyPubkey.addEventListener('click', () => {
            const keyText = vpnMyPubkey.textContent;
            if (keyText && keyText !== 'Curve25519 Ready') {
                navigator.clipboard.writeText(keyText).then(() => {
                    btnCopyMyPubkey.textContent = 'Copied!';
                    setTimeout(() => { btnCopyMyPubkey.textContent = 'Copy'; }, 2000);
                });
            }
        });
    }

    if (btnVpnAdmin) {
        btnVpnAdmin.addEventListener('click', () => {
            if (window.noraAPI && window.noraAPI.createTab) {
                window.noraAPI.createTab('nora://vpn-admin');
            }
            if (vpnModal) {
                vpnModal.classList.remove('visible');
            }
            setOverlay(false);
        });
    }

    if (btnVpn && vpnModal) {
        btnVpn.addEventListener('click', async () => {
            const isOpening = !vpnModal.classList.contains('visible');
            vpnModal.classList.toggle('visible');
            setOverlay(isOpening);
            if (isOpening) {
                hideVpnAlert();
                await loadVpnConfigIntoForm();
                await updateVpnStatusUI();
            }
        });

        if (btnCloseVpn) {
            btnCloseVpn.addEventListener('click', () => {
                vpnModal.classList.remove('visible');
                setOverlay(false);
            });
        }

        vpnModal.addEventListener('click', (e) => {
            if (e.target === vpnModal) {
                vpnModal.classList.remove('visible');
                setOverlay(false);
            }
        });
    }

    function getVpnFormUpdates() {
        return {
            mode: vpnCfgMode ? vpnCfgMode.value : 'browser',
            protocol: vpnCfgProtocol ? vpnCfgProtocol.value : 'socks5',
            serverId: vpnCfgServerPreset ? vpnCfgServerPreset.value : null,
            serverHost: vpnCfgHost ? vpnCfgHost.value.trim() : '',
            serverPort: vpnCfgPort ? Number(vpnCfgPort.value) || 1080 : 1080,
            serverPublicKey: vpnCfgServerPubkey ? vpnCfgServerPubkey.value.trim() : '',
            username: vpnCfgUser ? vpnCfgUser.value.trim() : '',
            password: vpnCfgPass ? vpnCfgPass.value : '',
            locationName: vpnCfgLocation ? vpnCfgLocation.value.trim() : '',
            killSwitch: vpnCfgKillswitch ? vpnCfgKillswitch.checked : false,
            dnsLeakProtection: vpnCfgDnsleak ? vpnCfgDnsleak.checked : true,
            ipv6Protection: vpnCfgWebrtc ? vpnCfgWebrtc.checked : true
        };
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
                // Save current form inputs before connecting
                const updates = getVpnFormUpdates();
                await window.noraAPI.saveVpnConfig(updates);

                // Determine display country name for UI state
                let targetCountryName = 'selected country';
                if (vpnCfgServerPreset && vpnCfgServerPreset.selectedIndex > 0) {
                    const fullText = vpnCfgServerPreset.options[vpnCfgServerPreset.selectedIndex].text;
                    const countryMatch = fullText.replace(/^[^\w\s]+/, '').trim().split('—')[0].trim();
                    if (countryMatch) targetCountryName = countryMatch;
                } else if (vpnCfgLocation && vpnCfgLocation.value) {
                    targetCountryName = vpnCfgLocation.value.split(',')[0].trim();
                }

                if (!updates.serverHost) {
                    showVpnAlert(`Finding server in ${targetCountryName}...`, 'info');
                } else {
                    showVpnAlert(`Connecting to ${updates.serverHost}...`, 'info');
                }

                if (btnVpnToggle) {
                    btnVpnToggle.textContent = 'Connecting...';
                    btnVpnToggle.disabled = true;
                }

                const res = await window.noraAPI.connectVpn();
                if (btnVpnToggle) {
                    btnVpnToggle.disabled = false;
                }

                if (!res.success) {
                    showVpnAlert(res.reason || `No live server available for ${targetCountryName} right now, try another country.`, 'error');
                } else {
                    showVpnAlert(`Connected! Verified IP: ${res.publicIp || 'Protected'}`, 'success');
                    // Update form values with the live proxy that connected
                    if (res.serverHost && vpnCfgHost) vpnCfgHost.value = res.serverHost;
                    if (res.serverPort && vpnCfgPort) vpnCfgPort.value = res.serverPort;
                    if (res.protocol && vpnCfgProtocol) vpnCfgProtocol.value = res.protocol;
                    if (res.locationName && vpnCfgLocation) vpnCfgLocation.value = res.locationName;
                }
            }
            await updateVpnStatusUI();
        });
    }

    if (btnVpnSave) {
        btnVpnSave.addEventListener('click', async () => {
            hideVpnAlert();
            const updates = getVpnFormUpdates();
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

    // ==============================================================
    // 21. NORA GOOGLE OAUTH ACCOUNT POPOVER
    // ==============================================================
    const btnNoraAuth = document.getElementById('btn-nora-auth');
    const noraAuthPopover = document.getElementById('nora-auth-popover');
    const noraAuthAvatarWrap = document.getElementById('nora-auth-avatar-wrap');
    const noraAuthBtnLabel = document.getElementById('nora-auth-btn-label');
    const noraAuthSignedOut = document.getElementById('nora-auth-signed-out');
    const noraAuthSignedIn = document.getElementById('nora-auth-signed-in');
    const btnNoraGoogleSignIn = document.getElementById('btn-nora-google-signin');
    const btnNoraGoogleSignUp = document.getElementById('btn-nora-google-signup');
    const noraAuthFeedback = document.getElementById('nora-auth-feedback');
    const noraAuthUserPic = document.getElementById('nora-auth-user-pic');
    const noraAuthUserName = document.getElementById('nora-auth-user-name');
    const noraAuthUserEmail = document.getElementById('nora-auth-user-email');
    const btnNoraSignOut = document.getElementById('btn-nora-signout');

    const DEFAULT_AUTH_USER_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';

    function renderNoraAuthUI(status) {
        const signedIn = Boolean(status && status.signedIn && status.account);
        const account = signedIn ? status.account : null;

        if (noraAuthSignedOut) noraAuthSignedOut.style.display = signedIn ? 'none' : 'block';
        if (noraAuthSignedIn) noraAuthSignedIn.style.display = signedIn ? 'block' : 'none';

        if (signedIn && account) {
            const firstName = account.givenName || String(account.name || 'User').split(/\s+/)[0];
            if (noraAuthBtnLabel) {
                noraAuthBtnLabel.innerHTML = `${escapeHtml(firstName)} <span class="nora-auth-pill-badge">NORA</span>`;
            }
            if (noraAuthAvatarWrap) {
                if (account.picture) {
                    noraAuthAvatarWrap.innerHTML = `<img src="${escapeHtml(account.picture)}" alt="" class="nora-auth-mini-pic">`;
                } else {
                    noraAuthAvatarWrap.innerHTML = DEFAULT_AUTH_USER_SVG;
                }
            }
            if (noraAuthUserPic) {
                noraAuthUserPic.src = account.picture || '';
                noraAuthUserPic.style.display = account.picture ? 'block' : 'none';
            }
            if (noraAuthUserName) noraAuthUserName.textContent = account.name || account.email;
            if (noraAuthUserEmail) noraAuthUserEmail.textContent = account.email || '';
            if (btnNoraAuth) btnNoraAuth.title = `NORA Account: ${account.email}`;
        } else {
            if (noraAuthBtnLabel) noraAuthBtnLabel.textContent = 'NORA';
            if (noraAuthAvatarWrap) noraAuthAvatarWrap.innerHTML = DEFAULT_AUTH_USER_SVG;
            if (btnNoraAuth) btnNoraAuth.title = 'NORA Account (Sign In / Sign Up)';
        }
    }

    async function runNoraGoogleAuth(mode) {
        if (!window.noraAPI) return;
        const fn = mode === 'signup' ? window.noraAPI.signUpNoraWithGoogle : window.noraAPI.signInNoraWithGoogle;
        if (typeof fn !== 'function') return;

        if (noraAuthFeedback) {
            noraAuthFeedback.textContent = 'Opening Google Sign-In in your browser...';
            noraAuthFeedback.classList.remove('is-error');
        }
        if (btnNoraGoogleSignIn) btnNoraGoogleSignIn.disabled = true;
        if (btnNoraGoogleSignUp) btnNoraGoogleSignUp.disabled = true;

        try {
            const res = await fn();
            if (res && res.ok) {
                if (noraAuthFeedback) noraAuthFeedback.textContent = '';
                renderNoraAuthUI(res.status);
            } else {
                if (noraAuthFeedback) {
                    noraAuthFeedback.textContent = (res && res.error) || 'Could not complete Google Sign-In. Please check your internet connection and try again.';
                    noraAuthFeedback.classList.add('is-error');
                }
            }
        } catch (err) {
            if (noraAuthFeedback) {
                noraAuthFeedback.textContent = 'Could not connect to Google Sign-In. Please check your internet connection and try again.';
                noraAuthFeedback.classList.add('is-error');
            }
        } finally {
            if (btnNoraGoogleSignIn) btnNoraGoogleSignIn.disabled = false;
            if (btnNoraGoogleSignUp) btnNoraGoogleSignUp.disabled = false;
        }
    }

    if (btnNoraAuth && noraAuthPopover) {
        btnNoraAuth.addEventListener('click', async (e) => {
            e.stopPropagation();
            const willOpen = !noraAuthPopover.classList.contains('visible');
            noraAuthPopover.classList.toggle('visible', willOpen);
            if (willOpen && window.noraAPI.getNoraAuthStatus) {
                const status = await window.noraAPI.getNoraAuthStatus().catch(() => null);
                if (status) renderNoraAuthUI(status);
            }
            reportViewBounds();
        });

        document.addEventListener('click', (e) => {
            if (noraAuthPopover.classList.contains('visible') && !noraAuthPopover.contains(e.target) && !btnNoraAuth.contains(e.target)) {
                noraAuthPopover.classList.remove('visible');
                reportViewBounds();
            }
        });
    }

    if (btnNoraGoogleSignIn) {
        btnNoraGoogleSignIn.addEventListener('click', () => runNoraGoogleAuth('signin'));
    }
    if (btnNoraGoogleSignUp) {
        btnNoraGoogleSignUp.addEventListener('click', () => runNoraGoogleAuth('signup'));
    }
    if (btnNoraSignOut) {
        btnNoraSignOut.addEventListener('click', async () => {
            if (!window.noraAPI.signOutNora) return;
            const res = await window.noraAPI.signOutNora();
            if (res && res.status) renderNoraAuthUI(res.status);
        });
    }
    if (window.noraAPI.onNoraAuthUpdated) {
        window.noraAPI.onNoraAuthUpdated((status) => renderNoraAuthUI(status));
    }
    if (window.noraAPI.getNoraAuthStatus) {
        window.noraAPI.getNoraAuthStatus().then((status) => {
            if (status) renderNoraAuthUI(status);
        }).catch(() => {});
    }

    await renderExtensionToolbarActions();
    await loadWorkspaces();
    await loadTabs();
});
