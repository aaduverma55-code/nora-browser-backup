// ==========================================
// NORA BROWSER - RENDERER CONTROLLER
// ==========================================

let voiceCallMuted = false;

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
    const tabMetaMap = new Map();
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

    function syncVaultSaveBannerPosition(rect, aiRightInset = 0) {
        const banner = document.getElementById('vault-save-banner');
        if (!banner || banner.style.display === 'none') return;
        const winW = Math.max(320, window.innerWidth || 1280);
        const safeLeft = Math.max(12, Math.round(rect.left) + 12);
        const rawRightBound = Math.min(winW, Math.round(rect.right)) - aiRightInset - 12;
        const effectiveRightEdge = Math.max(safeLeft + 200, rawRightBound);
        const rightOffset = Math.max(12, Math.round(winW - effectiveRightEdge));
        const maxBannerWidth = Math.max(200, Math.min(440, effectiveRightEdge - safeLeft));
        let safeTop = Math.max(78, Math.round(rect.top) + 6);
        const trBar = document.getElementById('translate-popup-bar');
        if (trBar && trBar.classList.contains('visible')) {
            const trRect = trBar.getBoundingClientRect();
            if (trRect.height > 0) {
                safeTop = Math.max(safeTop, Math.round(trRect.bottom) + 6);
            }
        }
        banner.style.top = `${safeTop}px`;
        banner.style.left = 'auto';
        banner.style.right = `${rightOffset}px`;
        banner.style.maxWidth = `${maxBannerWidth}px`;
    }

    let lastReportedRightPanelWidth = -1;

    function reportViewBounds() {
        if (!webViewContainer) return;
        syncAiFullscreenBounds();
        const rect = webViewContainer.getBoundingClientRect();
        const aiPanel = document.getElementById('ai-assistant-panel');
        const aiSideOpen = Boolean(aiPanel && aiPanel.classList.contains('active') && !aiPanel.classList.contains('fullscreen-mode'));
        let desiredRightW = 0;
        if (aiSideOpen && aiPanel) {
            const safeTop = Math.max(0, Math.round(rect.top));
            const winH = Math.max(240, window.innerHeight || Math.round(rect.bottom) || 800);
            const safeBottom = Math.max(0, Math.round(winH - rect.bottom));
            aiPanel.style.top = `${safeTop}px`;
            aiPanel.style.bottom = `${safeBottom}px`;
            aiPanel.style.height = 'auto';
            desiredRightW = Math.max(200, Math.min(380, Math.round(aiPanel.getBoundingClientRect().width) || 380));
        }
        if (window.noraAPI && window.noraAPI.setRightPanelWidth && desiredRightW !== lastReportedRightPanelWidth) {
            lastReportedRightPanelWidth = desiredRightW;
            window.noraAPI.setRightPanelWidth(desiredRightW).catch(() => {});
        }
        syncVaultSaveBannerPosition(rect, desiredRightW);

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
        const vsBanner = document.getElementById('vault-save-banner');
        if (vsBanner && vsBanner.style.display !== 'none') {
            const vsRect = vsBanner.getBoundingClientRect();
            if (vsRect.height > 0) {
                topOffset = Math.max(topOffset, Math.round(vsRect.bottom - rect.top + 6));
            }
        }
        const updBanner = document.getElementById('nora-update-banner');
        if (updBanner && updBanner.style.display !== 'none') {
            const safeTop = Math.max(48, Math.round(rect.top) + 8);
            const rightOff = desiredRightW > 0 ? desiredRightW + 16 : 16;
            updBanner.style.top = `${safeTop}px`;
            updBanner.style.right = `${rightOff}px`;
            const updRect = updBanner.getBoundingClientRect();
            if (updRect.height > 0) {
                topOffset = Math.max(topOffset, Math.round(updRect.bottom - rect.top + 6));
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
            tabMetaMap.clear();
            (tabs || []).forEach(t => { if (t && t.id != null) tabMetaMap.set(t.id, { ...t }); });
            renderTabs(tabs || []);
            if (currentActiveTabId != null && typeof window.__noraActivateForTab === 'function') {
                const activeMeta = tabMetaMap.get(currentActiveTabId) || active || null;
                window.__noraActivateForTab(currentActiveTabId, activeMeta);
            }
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

        // 3. Render Tab Groups with color chips and collapse state (only when Tab Groups toggle is ON)
        if (!tabGroupsEnabled) {
            currentTabGroups.forEach(group => {
                const gTabs = groupsMap.get(group.id) || [];
                gTabs.forEach(t => tabsListEl.appendChild(createTabElement(t)));
            });
            return;
        }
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
                if (typeof window.__noraActivateForTab === 'function') {
                    window.__noraActivateForTab(tab.id, tabMetaMap.get(tab.id) || tab);
                }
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
                reportViewBounds();
                if (typeof window.__noraActivateForTab === 'function') {
                    window.__noraActivateForTab(tab.id, tabMetaMap.get(tab.id) || tab);
                }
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
        if (typeof window.__noraOnTabClosed === 'function') {
            window.__noraOnTabClosed(id, currentActiveTabId, active || null);
        }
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
            if (typeof window.__noraActivateForTab === 'function') {
                window.__noraActivateForTab(newTab.id, newTab);
            }
        }
    });

    // Events from Main Process
    window.noraAPI.onTabCreated((tab) => {
        if (tab && tab.id != null) tabMetaMap.set(tab.id, { ...tab });
        currentActiveTabId = tab.id;
        const exists = document.querySelector(`.tab[data-tab-id="${tab.id}"]`);
        if (!exists) {
            tabsListEl.appendChild(createTabElement(tab));
        }
        updateActiveTabUI();
        reportViewBounds();
        if (webViewPlaceholder) webViewPlaceholder.style.display = 'none';
        if (typeof window.__noraActivateForTab === 'function') {
            window.__noraActivateForTab(tab.id, tabMetaMap.get(tab.id) || tab);
        }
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
        if (tab && tab.id != null) {
            const prev = tabMetaMap.get(tab.id) || {};
            tabMetaMap.set(tab.id, { ...prev, ...tab });
        }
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
        if (typeof window.__noraOnTabUpdated === 'function') {
            window.__noraOnTabUpdated(tab);
        }
    });

    window.noraAPI.onTabClosed(async (closedId) => {
        tabMetaMap.delete(closedId);
        const el = document.querySelector(`.tab[data-tab-id="${closedId}"]`);
        if (el) el.remove();
        let nextActive = null;
        if (currentActiveTabId === closedId && window.noraAPI && window.noraAPI.getActiveTab) {
            nextActive = await window.noraAPI.getActiveTab().catch(() => null);
            currentActiveTabId = nextActive ? nextActive.id : null;
            updateActiveTabUI();
        } else if (currentActiveTabId != null) {
            nextActive = tabMetaMap.get(currentActiveTabId) || null;
        }
        if (typeof window.__noraOnTabClosed === 'function') {
            window.__noraOnTabClosed(closedId, currentActiveTabId, nextActive);
        }
    });

    if (window.noraAPI.onTabSwitched) {
        window.noraAPI.onTabSwitched((tab) => {
            if (!tab || tab.id == null) return;
            tabMetaMap.set(tab.id, { ...(tabMetaMap.get(tab.id) || {}), ...tab });
            if (currentActiveTabId !== tab.id) {
                currentActiveTabId = tab.id;
                updateActiveTabUI();
            }
            reportViewBounds();
            if (typeof window.__noraActivateForTab === 'function') {
                window.__noraActivateForTab(tab.id, tabMetaMap.get(tab.id));
            }
        });
    }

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
                openTabGroupsMenu(contextMenuTargetTabId);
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

    let tabGroupsEnabled = localStorage.getItem('nora_tab_groups_enabled_v1') !== 'false';
    const tabGroupsMenu = document.getElementById('tab-groups-menu');
    const inpTabGroupName = document.getElementById('inp-tab-group-name');
    const btnCreateTabGroup = document.getElementById('btn-create-tab-group');
    const btnCloseTabGroups = document.getElementById('btn-close-tab-groups');
    const btnTabGroupsToggle = document.getElementById('btn-tab-groups-toggle');
    const btnMenuTabGroupsToggle = document.getElementById('btn-menu-tab-groups-toggle');
    const tabGroupsListEl = document.getElementById('tab-groups-list');
    let selectedTabGroupColor = '#38bdf8';
    let tabGroupTargetTabId = null;

    function syncTabGroupsToggleUI() {
        const applyBtn = (btn) => {
            if (!btn) return;
            btn.textContent = tabGroupsEnabled ? 'On' : 'Off';
            btn.style.background = tabGroupsEnabled ? 'rgba(56,189,248,0.2)' : 'rgba(148,163,184,0.14)';
            btn.style.color = tabGroupsEnabled ? '#38bdf8' : '#94a3b8';
            btn.style.borderColor = tabGroupsEnabled ? 'rgba(56,189,248,0.45)' : 'rgba(148,163,184,0.28)';
        };
        applyBtn(btnTabGroupsToggle);
        applyBtn(btnMenuTabGroupsToggle);
        if (inpTabGroupName) inpTabGroupName.disabled = !tabGroupsEnabled;
        if (btnCreateTabGroup) {
            btnCreateTabGroup.disabled = !tabGroupsEnabled;
            btnCreateTabGroup.style.opacity = tabGroupsEnabled ? '1' : '0.45';
        }
        document.querySelectorAll('#tab-context-menu [data-action="add-group"], #tab-context-menu [data-action="remove-group"]').forEach((el) => {
            el.style.display = tabGroupsEnabled ? '' : 'none';
        });
    }

    async function toggleTabGroupsEnabled(e) {
        if (e) e.stopPropagation();
        tabGroupsEnabled = !tabGroupsEnabled;
        try { localStorage.setItem('nora_tab_groups_enabled_v1', String(tabGroupsEnabled)); } catch (_) {}
        syncTabGroupsToggleUI();
        if (!tabGroupsEnabled && tabGroupsMenu) tabGroupsMenu.classList.remove('visible');
        await loadTabs();
    }
    if (btnTabGroupsToggle) btnTabGroupsToggle.addEventListener('click', toggleTabGroupsEnabled);
    if (btnMenuTabGroupsToggle) btnMenuTabGroupsToggle.addEventListener('click', toggleTabGroupsEnabled);
    syncTabGroupsToggleUI();

    if (tabGroupsMenu) {
        tabGroupsMenu.querySelectorAll('.tg-color-dot').forEach((dot) => {
            dot.addEventListener('click', () => {
                selectedTabGroupColor = dot.dataset.color || '#38bdf8';
                tabGroupsMenu.querySelectorAll('.tg-color-dot').forEach((d) => {
                    d.style.borderColor = d === dot ? '#ffffff' : 'transparent';
                });
            });
        });
    }

    async function renderTabGroupsList() {
        if (!tabGroupsListEl) return;
        const groups = window.noraAPI && window.noraAPI.getTabGroups ? await window.noraAPI.getTabGroups().catch(() => []) : [];
        currentTabGroups = groups || [];
        tabGroupsListEl.innerHTML = '';
        if (currentTabGroups.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'padding:8px 10px;font-size:12px;color:#94a3b8;';
            empty.textContent = 'No tab groups yet. Enter a name above.';
            tabGroupsListEl.appendChild(empty);
            return;
        }
        currentTabGroups.forEach((g) => {
            const row = document.createElement('div');
            row.className = 'workspace-item';
            row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;';
            const left = document.createElement('span');
            left.style.cssText = 'display:inline-flex;align-items:center;gap:6px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;';
            left.innerHTML = `<span style="width:10px;height:10px;border-radius:50%;background:${escapeHtml(g.color || '#38bdf8')};flex-shrink:0;"></span><span>${escapeHtml(g.name)}</span>`;
            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.textContent = 'Add Tab';
            addBtn.style.cssText = 'background:rgba(56,189,248,0.18);color:#38bdf8;border:1px solid rgba(56,189,248,0.35);border-radius:6px;padding:3px 7px;font-size:11px;cursor:pointer;';
            addBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const tid = tabGroupTargetTabId || currentActiveTabId;
                if (tid && window.noraAPI && window.noraAPI.addTabToGroup) {
                    await window.noraAPI.addTabToGroup(tid, g.id);
                    await loadTabs();
                    tabGroupsMenu.classList.remove('visible');
                }
            });
            row.appendChild(left);
            row.appendChild(addBtn);
            tabGroupsListEl.appendChild(row);
        });
    }

    async function openTabGroupsMenu(targetTabId = null) {
        if (!tabGroupsMenu) return;
        syncTabGroupsToggleUI();
        if (!tabGroupsEnabled) return;
        tabGroupTargetTabId = targetTabId || currentActiveTabId;
        await renderTabGroupsList();
        tabGroupsMenu.classList.add('visible');
        if (inpTabGroupName) inpTabGroupName.focus();
    }

    if (btnCloseTabGroups && tabGroupsMenu) {
        btnCloseTabGroups.addEventListener('click', () => tabGroupsMenu.classList.remove('visible'));
    }
    if (btnCreateTabGroup && inpTabGroupName) {
        btnCreateTabGroup.addEventListener('click', async () => {
            const name = inpTabGroupName.value.trim() || 'Research';
            if (!window.noraAPI || !window.noraAPI.createTabGroup) return;
            const group = await window.noraAPI.createTabGroup(name, selectedTabGroupColor);
            const tid = tabGroupTargetTabId || currentActiveTabId;
            if (group && tid && window.noraAPI.addTabToGroup) {
                await window.noraAPI.addTabToGroup(tid, group.id);
            }
            inpTabGroupName.value = '';
            await loadTabs();
            await renderTabGroupsList();
            if (tabGroupsMenu) tabGroupsMenu.classList.remove('visible');
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'p') {
            e.preventDefault();
            if (tabGroupsMenu && tabGroupsMenu.classList.contains('visible')) {
                tabGroupsMenu.classList.remove('visible');
            } else {
                openTabGroupsMenu(currentActiveTabId);
            }
        }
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
        if (!translatePopupBar) return;
        const anchor = (btnGoogleTranslate && btnGoogleTranslate.getBoundingClientRect().width > 0)
            ? btnGoogleTranslate
            : btnMainMenu;
        if (anchor) {
            const rect = anchor.getBoundingClientRect();
            const rightPx = Math.max(12, Math.round(window.innerWidth - rect.right));
            translatePopupBar.style.top = `${Math.round(rect.bottom + 8)}px`;
            translatePopupBar.style.right = `${rightPx}px`;
        } else {
            translatePopupBar.style.top = '78px';
            translatePopupBar.style.right = '16px';
        }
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

    async function openGoogleTranslate(forceOpen = false) {
        if (!translatePopupBar) return;
        const isOpen = translatePopupBar.classList.contains('visible');
        const willOpen = forceOpen ? true : !isOpen;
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
            window.noraAPI.switchTab(item.tabId).then(() => {
                currentActiveTabId = item.tabId;
                updateActiveTabUI();
                if (typeof window.__noraActivateForTab === 'function') {
                    window.__noraActivateForTab(item.tabId, tabMetaMap.get(item.tabId) || null);
                }
            }).catch(() => {});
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
            item.addEventListener('click', async (e) => {
                e.stopPropagation();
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
                    if (rlPanel) {
                        rlPanel.classList.toggle('visible');
                        if (rlPanel.classList.contains('visible') && typeof loadReadingList === 'function') {
                            loadReadingList();
                        }
                    }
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
                    await openWorkspacesModal();
                } else if (action === 'tab-groups') {
                    await openTabGroupsMenu(currentActiveTabId);
                } else if (action === 'password-vault') {
                    await openPasswordVault();
                } else if (action === 'google-translate') {
                    await openGoogleTranslate(true);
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
                    openHelpFeedbackModal('help');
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
                openWorkspacesModal();
            } else if (panelName === 'password-vault') {
                openPasswordVault();
            } else if (panelName === 'help' || panelName === 'help-feedback') {
                openHelpFeedbackModal('help');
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
                openWorkspacesModal();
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
        if (k === ' ') k = 'Space';
        else if (k === 'ArrowLeft') k = 'Left';
        else if (k === 'ArrowRight') k = 'Right';
        else if (k === 'ArrowUp') k = 'Up';
        else if (k === 'ArrowDown') k = 'Down';
        else if (/^F\d{1,2}$/i.test(k)) k = k.toUpperCase();
        else if (k.length === 1) k = k.toUpperCase();
        parts.push(k);
        return parts.join('+');
    }

    async function executeShortcutAction(actionId) {
        if (!actionId) return false;
        if (actionId === 'new-tab') {
            if (newTabBtn) newTabBtn.click();
            return true;
        } else if (actionId === 'close-tab') {
            if (currentActiveTabId) await closeTab(currentActiveTabId);
            return true;
        } else if (actionId === 'reopen-tab') {
            if (window.noraAPI && window.noraAPI.restoreLastClosedTab) {
                await window.noraAPI.restoreLastClosedTab();
                await loadTabs();
            }
            return true;
        } else if (actionId === 'history') {
            window.noraAPI.navigate('nora://history');
            return true;
        } else if (actionId === 'downloads') {
            window.noraAPI.navigate('nora://downloads');
            return true;
        } else if (actionId === 'bookmarks') {
            window.noraAPI.navigate('nora://bookmarks');
            return true;
        } else if (actionId === 'settings') {
            window.noraAPI.navigate('nora://settings');
            return true;
        } else if (actionId === 'bookmark-page') {
            if (btnBookmark) btnBookmark.click();
            return true;
        } else if (actionId === 'reload') {
            if (btnReload) btnReload.click();
            return true;
        } else if (actionId === 'hard-reload') {
            if (window.noraAPI && window.noraAPI.hardReload) {
                window.noraAPI.hardReload();
            } else if (btnReload) {
                btnReload.click();
            }
            return true;
        } else if (actionId === 'focus-omnibox') {
            if (omniboxInput) {
                omniboxInput.focus();
                omniboxInput.select();
            }
            return true;
        } else if (actionId === 'back') {
            if (btnBack) btnBack.click();
            return true;
        } else if (actionId === 'forward') {
            if (btnForward) btnForward.click();
            return true;
        } else if (actionId === 'home') {
            window.noraAPI.navigate('nora://newtab');
            return true;
        } else if (actionId === 'fullscreen') {
            window.noraAPI.maximizeWindow();
            return true;
        } else if (actionId === 'help-feedback') {
            openHelpFeedbackModal('help');
            return true;
        } else if (actionId === 'find') {
            openFindBar();
            return true;
        } else if (actionId === 'new-nothing-window') {
            if (window.noraAPI.openNothingWindow) window.noraAPI.openNothingWindow();
            return true;
        } else if (actionId === 'search-tabs') {
            openTabSearch();
            return true;
        } else if (actionId === 'split-screen') {
            await toggleSplitScreen();
            return true;
        } else if (actionId === 'zoom-in') {
            handleZoomIn();
            return true;
        } else if (actionId === 'zoom-out') {
            handleZoomOut();
            return true;
        } else if (actionId === 'save-page') {
            if (window.noraAPI.savePage) window.noraAPI.savePage(null);
            return true;
        } else if (actionId === 'print-page') {
            if (window.noraAPI.printPage) window.noraAPI.printPage();
            return true;
        } else if (actionId === 'view-source') {
            const activeMeta = tabMetaMap.get(currentActiveTabId);
            const curUrl = (activeMeta && activeMeta.url) || (omniboxInput ? omniboxInput.value.trim() : '');
            if (curUrl && !/^view-source:/i.test(curUrl) && window.noraAPI.createTab) {
                const nt = await window.noraAPI.createTab(`view-source:${curUrl}`);
                if (nt && !document.querySelector(`.tab[data-tab-id="${nt.id}"]`)) {
                    tabsListEl.appendChild(createTabElement(nt));
                }
            }
            return true;
        } else if (actionId === 'reading-mode') {
            toggleReaderMode();
            return true;
        } else if (actionId === 'zoom-reset') {
            handleZoomReset();
            return true;
        }
        return false;
    }

    if (window.noraAPI && window.noraAPI.onPageContextMenuAction) {
        window.noraAPI.onPageContextMenuAction(async (payload) => {
            if (!payload || !payload.action) return;
            if (payload.action === 'reading-mode') {
                await toggleReaderMode();
            } else if (payload.action === 'ask-nora') {
                if (typeof setAiPanelOpen === 'function') {
                    await setAiPanelOpen(true, 'side');
                }
                const sel = String(payload.selectionText || '').trim();
                if (sel && typeof sendAIPrompt === 'function') {
                    sendAIPrompt(`Explain this selection from the current page: "${sel.slice(0, 500)}"`, { includeScreenContext: true });
                } else if (aiPromptInput) {
                    setTimeout(() => aiPromptInput.focus(), 60);
                }
            }
        });
    }

    if (window.noraAPI && window.noraAPI.onShortcutTriggered) {
        window.noraAPI.onShortcutTriggered((payload) => {
            if (payload && payload.actionId) {
                executeShortcutAction(payload.actionId);
            }
        });
    }

    document.addEventListener('keydown', async (e) => {
        const keyCombo = getKeyString(e);
        if (!keyCombo) return;
        const bindings = currentSettings?.shortcuts?.bindings || {};
        const norm = (s) => String(s || '').trim().toLowerCase();
        const comboLower = keyCombo.toLowerCase();

        const effectiveBindings = {
            'new-tab': bindings['new-tab'] || 'Ctrl+T',
            'close-tab': bindings['close-tab'] || 'Ctrl+W',
            'reopen-tab': bindings['reopen-tab'] || 'Ctrl+Shift+T',
            'history': bindings['history'] || 'Ctrl+H',
            'downloads': bindings['downloads'] || 'Ctrl+J',
            'bookmarks': bindings['bookmarks'] || 'Ctrl+Shift+O',
            'settings': bindings['settings'] || 'Ctrl+,',
            'bookmark-page': bindings['bookmark-page'] || 'Ctrl+D',
            'reload': bindings['reload'] || 'Ctrl+R',
            'hard-reload': bindings['hard-reload'] || 'Ctrl+Shift+R',
            'focus-omnibox': bindings['focus-omnibox'] || 'Ctrl+L',
            'back': bindings['back'] || 'Alt+Left',
            'forward': bindings['forward'] || 'Alt+Right',
            'home': bindings['home'] || 'Alt+Home',
            'fullscreen': bindings['fullscreen'] || 'F11'
        };

        for (const [actionId, assigned] of Object.entries(effectiveBindings)) {
            if (norm(assigned) === comboLower) {
                e.preventDefault();
                await executeShortcutAction(actionId);
                return;
            }
        }

        if (e.key === 'F1') {
            e.preventDefault();
            openHelpFeedbackModal('help');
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
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'r' && norm(effectiveBindings['hard-reload']) !== 'ctrl+shift+r') {
            e.preventDefault();
            if (btnReadingList) btnReadingList.click();
        } else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
            e.preventDefault();
            handleZoomIn();
        } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
            e.preventDefault();
            handleZoomOut();
        } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
            e.preventDefault();
            await executeShortcutAction('save-page');
        } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'p') {
            e.preventDefault();
            await executeShortcutAction('print-page');
        } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'u') {
            e.preventDefault();
            await executeShortcutAction('view-source');
        } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'r') {
            e.preventDefault();
            toggleReaderMode();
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
    const wsCreateInput = document.getElementById('ws-create-input');
    const btnCloseWorkspaces = document.getElementById('btn-close-workspaces');
    const wsStatusMsg = document.getElementById('ws-status-msg');
    let editingWorkspaceId = null;

    function setWsStatus(msg, isError = false) {
        if (!wsStatusMsg) return;
        wsStatusMsg.style.color = isError ? '#f87171' : '#6ee7b7';
        wsStatusMsg.textContent = msg || '';
        clearTimeout(setWsStatus._t);
        if (msg) {
            setWsStatus._t = setTimeout(() => {
                if (wsStatusMsg) wsStatusMsg.textContent = '';
            }, 2600);
        }
    }

    async function loadWorkspaces() {
        if (!window.noraAPI.getAllWorkspaces) return;
        try {
            currentWorkspaces = await window.noraAPI.getAllWorkspaces();
            currentActiveWorkspace = await window.noraAPI.getActiveWorkspace();
            renderWorkspacesList();
        } catch (e) {
            console.error('Workspaces load error:', e);
            setWsStatus('Could not load workspaces', true);
        }
    }

    async function openWorkspacesModal() {
        if (!workspacesMenu) return;
        editingWorkspaceId = null;
        workspacesMenu.classList.add('visible');
        setOverlay(true);
        await loadWorkspaces();
        if (wsCreateInput) {
            wsCreateInput.value = '';
            setTimeout(() => wsCreateInput.focus(), 40);
        }
    }

    function closeWorkspacesModal() {
        if (!workspacesMenu) return;
        editingWorkspaceId = null;
        workspacesMenu.classList.remove('visible');
        setOverlay(false);
    }

    function renderWorkspacesList() {
        if (!workspacesList) return;
        workspacesList.innerHTML = '';
        const wsSvg = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>`;

        if (!Array.isArray(currentWorkspaces) || currentWorkspaces.length === 0) {
            workspacesList.innerHTML = '<div style="font-size:12px;color:var(--nora-text-muted);text-align:center;padding:16px 0;">No workspaces yet</div>';
            return;
        }

        currentWorkspaces.forEach(ws => {
            const isActive = ws.id === currentActiveWorkspace?.id;
            const isDefault = Boolean(ws.isDefault || ws.id === 'default');
            const item = document.createElement('div');
            item.className = 'workspace-menu-item' + (isActive ? ' active' : '');

            if (editingWorkspaceId === ws.id) {
                const leftWrap = document.createElement('div');
                leftWrap.className = 'ws-item-left';
                const inp = document.createElement('input');
                inp.type = 'text';
                inp.className = 'ws-rename-input';
                inp.value = ws.name || '';

                const saveRename = async () => {
                    const nextName = inp.value.trim();
                    if (!nextName) {
                        setWsStatus('Workspace name cannot be empty', true);
                        inp.focus();
                        return;
                    }
                    try {
                        await window.noraAPI.updateWorkspace(ws.id, { name: nextName });
                        editingWorkspaceId = null;
                        setWsStatus(`Renamed to "${nextName}"`);
                        await loadWorkspaces();
                    } catch (err) {
                        setWsStatus(err.message || 'Rename failed', true);
                    }
                };

                inp.addEventListener('click', (ev) => ev.stopPropagation());
                inp.addEventListener('keydown', (ev) => {
                    if (ev.key === 'Enter') saveRename();
                    if (ev.key === 'Escape') {
                        ev.stopPropagation();
                        editingWorkspaceId = null;
                        renderWorkspacesList();
                    }
                });
                leftWrap.appendChild(inp);

                const actions = document.createElement('div');
                actions.className = 'ws-item-actions';
                const btnSave = document.createElement('button');
                btnSave.type = 'button';
                btnSave.className = 'reading-item-btn';
                btnSave.textContent = 'Save';
                btnSave.addEventListener('click', (ev) => { ev.stopPropagation(); saveRename(); });

                const btnCancel = document.createElement('button');
                btnCancel.type = 'button';
                btnCancel.className = 'reading-item-btn';
                btnCancel.textContent = 'Cancel';
                btnCancel.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    editingWorkspaceId = null;
                    renderWorkspacesList();
                });

                actions.appendChild(btnSave);
                actions.appendChild(btnCancel);
                item.appendChild(leftWrap);
                item.appendChild(actions);
                workspacesList.appendChild(item);
                setTimeout(() => { inp.focus(); inp.select(); }, 10);
                return;
            }

            const tabLabel = `${Number(ws.tabCount || 0)} tab${Number(ws.tabCount || 0) === 1 ? '' : 's'}`;
            item.innerHTML = `
                <div class="ws-item-left">
                    <span style="display:inline-flex;align-items:center;flex-shrink:0;">${wsSvg}</span>
                    <span class="ws-item-name">${escapeHtml(ws.name)}</span>
                    <span class="ws-item-badge">${escapeHtml(tabLabel)}</span>
                    ${isActive ? '<span class="ws-item-badge">Active</span>' : ''}
                </div>
                <div class="ws-item-actions">
                    <button type="button" class="reading-item-btn btn-ws-switch">${isActive ? 'Open' : 'Switch'}</button>
                    <button type="button" class="reading-item-btn btn-ws-rename" title="Rename Workspace">Rename</button>
                    ${isDefault ? '' : '<button type="button" class="reading-item-btn btn-ws-delete" title="Delete Workspace">×</button>'}
                </div>
            `;

            const doSwitch = async () => {
                closeWorkspacesModal();
                await window.noraAPI.switchWorkspace(ws.id);
                currentActiveWorkspace = ws;
                await loadTabs();
            };

            item.addEventListener('click', doSwitch);
            item.querySelector('.btn-ws-switch').addEventListener('click', (ev) => {
                ev.stopPropagation();
                doSwitch();
            });
            item.querySelector('.btn-ws-rename').addEventListener('click', (ev) => {
                ev.stopPropagation();
                editingWorkspaceId = ws.id;
                renderWorkspacesList();
            });
            const delBtn = item.querySelector('.btn-ws-delete');
            if (delBtn) {
                delBtn.addEventListener('click', async (ev) => {
                    ev.stopPropagation();
                    try {
                        await window.noraAPI.deleteWorkspace(ws.id);
                        setWsStatus(`Deleted workspace "${ws.name}"`);
                        await loadWorkspaces();
                        await loadTabs();
                    } catch (err) {
                        setWsStatus(err.message || 'Could not delete workspace', true);
                    }
                });
            }

            workspacesList.appendChild(item);
        });
    }

    if (btnCloseWorkspaces) {
        btnCloseWorkspaces.addEventListener('click', closeWorkspacesModal);
    }

    async function handleCreateWorkspace() {
        const name = wsCreateInput ? wsCreateInput.value.trim() : '';
        if (!name) {
            setWsStatus('Enter a workspace name first', true);
            if (wsCreateInput) wsCreateInput.focus();
            return;
        }
        try {
            const icons = ['🐺', '💼', '🚀', '🔬', '🎨', '📚'];
            const icon = icons[Math.floor(Math.random() * icons.length)];
            await window.noraAPI.createWorkspace({ name, icon });
            if (wsCreateInput) wsCreateInput.value = '';
            setWsStatus(`Workspace "${name}" created`);
            await loadWorkspaces();
        } catch (err) {
            setWsStatus(err.message || 'Could not create workspace', true);
        }
    }

    if (btnCreateWorkspace) {
        btnCreateWorkspace.addEventListener('click', (e) => {
            e.stopPropagation();
            handleCreateWorkspace();
        });
    }
    if (wsCreateInput) {
        wsCreateInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleCreateWorkspace();
        });
    }

    if (window.noraAPI.onWorkspaceSwitched) {
        window.noraAPI.onWorkspaceSwitched(async (ws) => {
            currentActiveWorkspace = ws;
            await loadTabs();
            if (workspacesMenu && workspacesMenu.classList.contains('visible')) {
                await loadWorkspaces();
            }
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
                if (typeof window.__noraActivateForTab === 'function') {
                    window.__noraActivateForTab(data.tabId, null);
                }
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
                if (typeof window.__noraActivateForTab === 'function') {
                    window.__noraActivateForTab(t.id, t);
                }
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

    // 2. Privacy Shield & Ad Blocker Dropdown
    const btnPrivacyShield = document.getElementById('btn-privacy-shield');
    const privacyShieldMenu = document.getElementById('privacy-shield-menu');
    const shieldToggle = document.getElementById('shield-toggle');
    const shieldSiteHost = document.getElementById('shield-site-host');
    const shieldStatTrackers = document.getElementById('shield-stat-trackers');
    const shieldStatCookies = document.getElementById('shield-stat-cookies');

    function updateShieldUiFromStats(stats) {
        if (!stats) return;
        const enabled = stats.enabled !== false;
        const tabBlocked = Number(stats.tabBlocked || 0);
        const totalBlocked = Number(stats.totalBlocked || 0);
        if (btnPrivacyShield) {
            btnPrivacyShield.style.color = enabled ? '#38bdf8' : '#64748b';
            btnPrivacyShield.title = enabled
                ? `NORA Ad & Privacy Shield: ON (${tabBlocked} blocked on this tab • ${totalBlocked} total)`
                : 'NORA Ad & Privacy Shield: OFF (Click to enable)';
        }
        if (shieldToggle) shieldToggle.checked = enabled;
        if (shieldStatTrackers) shieldStatTrackers.textContent = String(tabBlocked || totalBlocked || 0);
    }

    if (window.noraAPI && window.noraAPI.onAdBlockerStatsUpdated) {
        window.noraAPI.onAdBlockerStatsUpdated((stats) => updateShieldUiFromStats(stats));
    }
    if (window.noraAPI && window.noraAPI.getAdBlockerStats) {
        window.noraAPI.getAdBlockerStats().then(updateShieldUiFromStats).catch(() => {});
    }

    if (btnPrivacyShield && privacyShieldMenu) {
        btnPrivacyShield.addEventListener('click', async (e) => {
            e.stopPropagation();
            privacyShieldMenu.classList.toggle('visible');
            if (privacyShieldMenu.classList.contains('visible')) {
                const omniVal = omniboxInput ? omniboxInput.value : '';
                let host = 'Current Website';
                try { host = new URL(omniVal).hostname; } catch (e) { host = omniVal || 'Current Site'; }
                if (shieldSiteHost) shieldSiteHost.textContent = host;

                const adStats = window.noraAPI.getAdBlockerStats ? await window.noraAPI.getAdBlockerStats().catch(() => null) : null;
                const shieldInfo = window.noraAPI.getSiteShield ? await window.noraAPI.getSiteShield(host).catch(() => null) : null;
                const enabled = adStats ? adStats.enabled !== false : (shieldInfo ? shieldInfo.enabled !== false : true);
                const blockedCount = (adStats ? Number(adStats.tabBlocked || 0) : 0) + (shieldInfo ? Number(shieldInfo.trackersBlocked || 0) : 0);
                if (shieldToggle) shieldToggle.checked = enabled;
                if (shieldStatTrackers) shieldStatTrackers.textContent = String(blockedCount);
                if (shieldStatCookies && shieldInfo) shieldStatCookies.textContent = String(shieldInfo.cookiesBlocked || 0);
            }
        });

        if (shieldToggle) {
            shieldToggle.addEventListener('change', async () => {
                const host = shieldSiteHost ? shieldSiteHost.textContent : '';
                const nextEnabled = Boolean(shieldToggle.checked);
                if (window.noraAPI.setAdBlockerEnabled) {
                    const st = await window.noraAPI.setAdBlockerEnabled(nextEnabled).catch(() => null);
                    if (st) updateShieldUiFromStats(st);
                } else if (window.noraAPI.toggleAdBlocker) {
                    const st = await window.noraAPI.toggleAdBlocker().catch(() => null);
                    if (st) updateShieldUiFromStats(st);
                }
                if (window.noraAPI.setSiteShield) {
                    await window.noraAPI.setSiteShield(host, nextEnabled).catch(() => {});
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

    const vaultLockDesc = document.getElementById('vault-lock-desc');
    const btnVaultToggleMaster = document.getElementById('btn-vault-toggle-master');
    const btnVaultToggleFormPass = document.getElementById('btn-vault-toggle-form-pass');
    const vaultTransferBox = document.getElementById('vault-transfer-box');
    const vaultTransferTitle = document.getElementById('vault-transfer-title');
    const vaultTransferPass = document.getElementById('vault-transfer-pass');
    const vaultTransferFileRow = document.getElementById('vault-transfer-file-row');
    const vaultImportFile = document.getElementById('vault-import-file');
    const btnVaultPickImportFile = document.getElementById('btn-vault-pick-import-file');
    const vaultImportFileName = document.getElementById('vault-import-file-name');
    const btnVaultTransferCancel = document.getElementById('btn-vault-transfer-cancel');
    const btnVaultTransferConfirm = document.getElementById('btn-vault-transfer-confirm');
    let vaultTransferMode = null;
    let vaultImportJsonCache = '';

    async function copyTextSafe(text) {
        const val = String(text || '');
        if (!val) return false;
        try {
            await navigator.clipboard.writeText(val);
            return true;
        } catch (_) {
            try {
                const ta = document.createElement('textarea');
                ta.value = val;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                const ok = document.execCommand('copy');
                document.body.removeChild(ta);
                return ok;
            } catch (_) {
                return false;
            }
        }
    }

    function showVaultToast(msg) {
        if (!vaultToast) return;
        vaultToast.textContent = msg;
        vaultToast.style.display = 'block';
        clearTimeout(showVaultToast._t);
        showVaultToast._t = setTimeout(() => { vaultToast.style.display = 'none'; }, 2400);
    }

    function openVaultInlineForm(acc = null) {
        if (!vaultForm) return;
        if (vaultTransferBox) vaultTransferBox.style.display = 'none';
        editingVaultAccountId = acc ? acc.id : null;
        if (vaultFormUrl) {
            vaultFormUrl.value = acc ? (acc.url || acc.origin || '') : '';
            vaultFormUrl.disabled = Boolean(acc);
        }
        if (vaultFormUser) vaultFormUser.value = acc ? (acc.username || '') : '';
        if (vaultFormPass) {
            vaultFormPass.value = '';
            vaultFormPass.type = 'password';
        }
        if (btnVaultFormSave) btnVaultFormSave.textContent = acc ? 'Update Credential' : 'Save Credential';
        vaultForm.style.display = 'flex';
        if (acc && vaultFormUser) vaultFormUser.focus();
        else if (vaultFormUrl) vaultFormUrl.focus();
    }

    function renderVaultAccountsList(accs) {
        if (!vaultAccountsList) return;
        vaultAccountsList.innerHTML = '';
        if (!Array.isArray(accs) || accs.length === 0) {
            vaultAccountsList.innerHTML = '<div style="font-size:12px;color:var(--nora-text-muted);text-align:center;padding:20px 0;">No saved credentials yet. Click "+ Add Account" to save a login.</div>';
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
                    <button type="button" class="reading-item-btn btn-toggle-pass" title="Show/Hide Password">👁</button>
                    <button type="button" class="reading-item-btn btn-copy-user">User</button>
                    <button type="button" class="reading-item-btn btn-copy-pass">Pass</button>
                    <button type="button" class="reading-item-btn btn-edit-acc">Edit</button>
                    <button type="button" class="reading-item-btn btn-del-acc">×</button>
                </div>
            `;
            const passPreview = item.querySelector('.vault-pass-preview');
            let revealed = false;
            item.querySelector('.btn-toggle-pass').addEventListener('click', async () => {
                revealed = !revealed;
                if (revealed) {
                    try {
                        const passObj = await window.noraAPI.getPasswordAccount(a.id);
                        passPreview.textContent = (passObj && passObj.password) ? passObj.password : '••••••••';
                    } catch (err) {
                        revealed = false;
                        showVaultToast(err.message || 'Could not reveal password');
                    }
                } else {
                    passPreview.textContent = '••••••••';
                }
            });
            item.querySelector('.btn-copy-user').addEventListener('click', async () => {
                await copyTextSafe(a.username);
                showVaultToast('Username copied to clipboard');
            });
            item.querySelector('.btn-copy-pass').addEventListener('click', async () => {
                try {
                    const passObj = await window.noraAPI.getPasswordAccount(a.id);
                    if (passObj && passObj.password) {
                        await copyTextSafe(passObj.password);
                        showVaultToast('Password copied to clipboard');
                    }
                } catch (err) {
                    showVaultToast(err.message || 'Could not copy password');
                }
            });
            item.querySelector('.btn-edit-acc').addEventListener('click', () => {
                openVaultInlineForm(a);
            });
            item.querySelector('.btn-del-acc').addEventListener('click', async () => {
                try {
                    await window.noraAPI.deletePasswordAccount(a.id);
                    showVaultToast('Account deleted');
                    await loadVaultAccounts();
                } catch (err) {
                    showVaultToast(err.message || 'Could not delete account');
                }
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

    async function openPasswordVault() {
        if (!passwordModal) return;
        passwordModal.classList.add('visible');
        setOverlay(true);
        const status = window.noraAPI.getPasswordStatus
            ? await window.noraAPI.getPasswordStatus().catch(() => ({ unlocked: false, configured: false }))
            : { unlocked: false, configured: false };
        if (status.unlocked) {
            if (vaultLockView) vaultLockView.style.display = 'none';
            if (vaultAccountsView) vaultAccountsView.style.display = 'block';
            await loadVaultAccounts();
        } else {
            if (vaultLockView) vaultLockView.style.display = 'block';
            if (vaultAccountsView) vaultAccountsView.style.display = 'none';
            if (vaultLockDesc) {
                vaultLockDesc.textContent = status.configured
                    ? 'Enter your Master Password to decrypt and access your credentials.'
                    : 'First-time setup: Create a Master Password (min 6 chars) to encrypt credentials inside E:\\nora brower\\data\\.';
            }
            if (btnVaultUnlock) {
                btnVaultUnlock.textContent = status.configured ? 'Unlock Vault' : 'Create & Unlock';
            }
            if (vaultMasterInput) {
                vaultMasterInput.value = '';
                vaultMasterInput.type = 'password';
                setTimeout(() => vaultMasterInput.focus(), 40);
            }
            if (vaultErrorMsg) vaultErrorMsg.textContent = '';
        }
    }

    if (btnPasswords) {
        btnPasswords.addEventListener('click', openPasswordVault);
    }

    if (passwordModal) {
        if (btnCloseVault) {
            btnCloseVault.addEventListener('click', () => {
                passwordModal.classList.remove('visible');
                setOverlay(false);
            });
        }

        if (btnVaultToggleMaster && vaultMasterInput) {
            btnVaultToggleMaster.addEventListener('click', () => {
                vaultMasterInput.type = vaultMasterInput.type === 'password' ? 'text' : 'password';
            });
        }

        if (btnVaultToggleFormPass && vaultFormPass) {
            btnVaultToggleFormPass.addEventListener('click', () => {
                vaultFormPass.type = vaultFormPass.type === 'password' ? 'text' : 'password';
            });
        }

        if (btnVaultUnlock) {
            const handleUnlock = async () => {
                const pass = vaultMasterInput ? vaultMasterInput.value : '';
                if (!pass) {
                    if (vaultErrorMsg) vaultErrorMsg.textContent = 'Please enter a Master Password';
                    return;
                }
                try {
                    const status = await window.noraAPI.getPasswordStatus();
                    if (!status.configured) {
                        await window.noraAPI.setupMasterPassword(pass);
                    } else {
                        await window.noraAPI.unlockPasswordVault(pass);
                    }
                    if (vaultErrorMsg) vaultErrorMsg.textContent = '';
                    if (vaultLockView) vaultLockView.style.display = 'none';
                    if (vaultAccountsView) vaultAccountsView.style.display = 'block';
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
                if (vaultAccountsView) vaultAccountsView.style.display = 'none';
                if (vaultLockView) vaultLockView.style.display = 'block';
                if (vaultMasterInput) {
                    vaultMasterInput.value = '';
                    vaultMasterInput.focus();
                }
                if (vaultLockDesc) vaultLockDesc.textContent = 'Enter your Master Password to decrypt and access your credentials.';
                if (btnVaultUnlock) btnVaultUnlock.textContent = 'Unlock Vault';
            });
        }

        if (btnVaultGenerate) {
            btnVaultGenerate.addEventListener('click', async () => {
                if (window.noraAPI.generatePassword) {
                    const gen = await window.noraAPI.generatePassword({ length: 18 });
                    await copyTextSafe(gen.password);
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
                if (gen && gen.password) {
                    vaultFormPass.value = gen.password;
                    vaultFormPass.type = 'text';
                }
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
                        showVaultToast('Account saved securely in data/');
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
                requestAnimationFrame(() => reportViewBounds());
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
                    await openPasswordVault();
                    return;
                }
                if (window.noraAPI.upsertPasswordAccount) {
                    await window.noraAPI.upsertPasswordAccount(cred).catch(() => {});
                }
            });
        }

        const openTransferBox = (mode) => {
            if (!vaultTransferBox) return;
            if (vaultForm) vaultForm.style.display = 'none';
            vaultTransferMode = mode;
            vaultImportJsonCache = '';
            if (vaultTransferPass) vaultTransferPass.value = '';
            if (vaultImportFile) vaultImportFile.value = '';
            if (vaultImportFileName) vaultImportFileName.textContent = 'No file selected';
            if (vaultTransferTitle) {
                vaultTransferTitle.textContent = mode === 'export'
                    ? 'Authorize JSON Export'
                    : 'Import Passwords from JSON';
            }
            if (vaultTransferFileRow) {
                vaultTransferFileRow.style.display = mode === 'import' ? 'flex' : 'none';
            }
            vaultTransferBox.style.display = 'flex';
            if (vaultTransferPass) vaultTransferPass.focus();
        };

        if (btnVaultExport) {
            btnVaultExport.addEventListener('click', () => openTransferBox('export'));
        }
        if (btnVaultImport) {
            btnVaultImport.addEventListener('click', () => openTransferBox('import'));
        }
        if (btnVaultPickImportFile && vaultImportFile) {
            btnVaultPickImportFile.addEventListener('click', () => vaultImportFile.click());
            vaultImportFile.addEventListener('change', async () => {
                const f = vaultImportFile.files && vaultImportFile.files[0];
                if (!f) return;
                vaultImportJsonCache = await f.text();
                if (vaultImportFileName) vaultImportFileName.textContent = f.name;
            });
        }
        if (btnVaultTransferCancel && vaultTransferBox) {
            btnVaultTransferCancel.addEventListener('click', () => {
                vaultTransferBox.style.display = 'none';
                vaultTransferMode = null;
            });
        }
        if (btnVaultTransferConfirm) {
            btnVaultTransferConfirm.addEventListener('click', async () => {
                const pass = vaultTransferPass ? vaultTransferPass.value : '';
                if (!pass) {
                    showVaultToast('Enter your Master Password first');
                    return;
                }
                if (vaultTransferMode === 'export') {
                    try {
                        const data = await window.noraAPI.exportPasswords(pass, 'json');
                        const blob = new Blob([data], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `nora-passwords-export-${Date.now()}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        if (vaultTransferBox) vaultTransferBox.style.display = 'none';
                        showVaultToast('Password vault exported!');
                    } catch (e) {
                        showVaultToast('Export failed: ' + e.message);
                    }
                } else if (vaultTransferMode === 'import') {
                    if (!vaultImportJsonCache) {
                        showVaultToast('Choose a JSON file first');
                        return;
                    }
                    try {
                        const res = await window.noraAPI.importPasswords(pass, vaultImportJsonCache, 'json');
                        if (vaultTransferBox) vaultTransferBox.style.display = 'none';
                        showVaultToast(`Imported ${res.imported || 0} account(s)`);
                        await loadVaultAccounts();
                    } catch (e) {
                        showVaultToast('Import failed: ' + e.message);
                    }
                }
            });
        }
    }

    // 5b. Help & Feedback Modal
    const helpFeedbackModal = document.getElementById('help-feedback-modal');
    const btnCloseHelpModal = document.getElementById('btn-close-help-modal');
    const btnHelpTabGuide = document.getElementById('btn-help-tab-guide');
    const btnHelpTabFeedback = document.getElementById('btn-help-tab-feedback');
    const helpPanelGuide = document.getElementById('help-panel-guide');
    const helpPanelFeedback = document.getElementById('help-panel-feedback');
    const btnHelpGotoFeedback = document.getElementById('btn-help-goto-feedback');
    const btnHelpClearCache = document.getElementById('btn-help-clear-cache');
    const btnHelpOpenPage = document.getElementById('btn-help-open-page');
    const helpGuideStatus = document.getElementById('help-guide-status');
    const modalHfCategory = document.getElementById('modal-hf-category');
    const modalHfContact = document.getElementById('modal-hf-contact');
    const modalHfMessage = document.getElementById('modal-hf-message');
    const linkHelpMailto = document.getElementById('link-help-mailto');
    const btnModalHfMailto = document.getElementById('btn-modal-hf-mailto');
    const btnModalHfGmail = document.getElementById('btn-modal-hf-gmail');
    const btnModalHfSave = document.getElementById('btn-modal-hf-save');
    const modalHfStatus = document.getElementById('modal-hf-status');

    function switchHelpModalTab(tabName = 'help') {
        const showFeedback = tabName === 'feedback';
        if (btnHelpTabGuide) btnHelpTabGuide.classList.toggle('active', !showFeedback);
        if (btnHelpTabFeedback) btnHelpTabFeedback.classList.toggle('active', showFeedback);
        if (helpPanelGuide) helpPanelGuide.style.display = showFeedback ? 'none' : 'block';
        if (helpPanelFeedback) helpPanelFeedback.style.display = showFeedback ? 'block' : 'none';
    }

    function openHelpFeedbackModal(defaultTab = 'help') {
        if (!helpFeedbackModal) return;
        switchHelpModalTab(defaultTab);
        helpFeedbackModal.classList.add('visible');
        setOverlay(true);
        if (defaultTab === 'feedback' && modalHfMessage) {
            setTimeout(() => modalHfMessage.focus(), 40);
        }
    }

    function closeHelpFeedbackModal() {
        if (!helpFeedbackModal) return;
        helpFeedbackModal.classList.remove('visible');
        setOverlay(false);
    }

    async function buildFeedbackReportText() {
        const category = modalHfCategory ? modalHfCategory.value : 'Bug / Glitch';
        const contact = modalHfContact ? modalHfContact.value.trim() : '';
        const msg = modalHfMessage ? modalHfMessage.value.trim() : '';
        const lines = [
            'NORA Browser Feedback',
            '=====================',
            `Category: ${category}`,
            contact ? `Contact: ${contact}` : null,
            `Details:\n${msg || '(No details entered)'}`
        ].filter(Boolean);
        if (window.noraAPI && window.noraAPI.helpGetSystemInfo) {
            const info = await window.noraAPI.helpGetSystemInfo().catch(() => null);
            if (info) {
                lines.push(
                    `\nSystem Info: ${info.version || 'v1.0.0'} | ${info.platform || ''} ${info.release || ''} (${info.arch || ''})`,
                    `Active URL: ${info.activeUrl || ''}`
                );
            }
        }
        return { category, body: lines.join('\n') };
    }

    if (helpFeedbackModal) {
        if (btnCloseHelpModal) btnCloseHelpModal.addEventListener('click', closeHelpFeedbackModal);
        if (btnHelpTabGuide) btnHelpTabGuide.addEventListener('click', () => switchHelpModalTab('help'));
        if (btnHelpTabFeedback) btnHelpTabFeedback.addEventListener('click', () => switchHelpModalTab('feedback'));
        if (btnHelpGotoFeedback) btnHelpGotoFeedback.addEventListener('click', () => switchHelpModalTab('feedback'));

        if (btnHelpClearCache) {
            btnHelpClearCache.addEventListener('click', async () => {
                if (window.noraAPI && window.noraAPI.helpClearCache) {
                    await window.noraAPI.helpClearCache().catch(() => {});
                }
                if (helpGuideStatus) helpGuideStatus.textContent = 'Browser HTTP cache cleared.';
            });
        }

        if (btnHelpOpenPage) {
            btnHelpOpenPage.addEventListener('click', () => {
                closeHelpFeedbackModal();
                window.noraAPI.navigate('nora://help');
            });
        }

        if (linkHelpMailto) {
            linkHelpMailto.addEventListener('click', async (e) => {
                e.preventDefault();
                const mailUrl = 'mailto:aaduverma55@gmail.com?subject=' + encodeURIComponent('[NORA Browser Feedback]');
                if (window.noraAPI && window.noraAPI.helpOpenExternal) {
                    await window.noraAPI.helpOpenExternal(mailUrl).catch(() => {});
                } else if (window.noraAPI && window.noraAPI.openExternal) {
                    await window.noraAPI.openExternal(mailUrl).catch(() => {});
                }
                if (modalHfStatus) modalHfStatus.textContent = 'Opened mail client for aaduverma55@gmail.com.';
            });
        }

        if (btnModalHfMailto) {
            btnModalHfMailto.addEventListener('click', async () => {
                const { category, body } = await buildFeedbackReportText();
                if (window.noraAPI && window.noraAPI.helpSaveReport) {
                    await window.noraAPI.helpSaveReport(body).catch(() => {});
                }
                const mailUrl = `mailto:aaduverma55@gmail.com?subject=${encodeURIComponent(`[NORA Browser Feedback] ${category}`)}&body=${encodeURIComponent(body)}`;
                if (window.noraAPI && window.noraAPI.helpOpenExternal) {
                    await window.noraAPI.helpOpenExternal(mailUrl).catch(() => {});
                } else if (window.noraAPI && window.noraAPI.openExternal) {
                    await window.noraAPI.openExternal(mailUrl).catch(() => {});
                }
                if (modalHfStatus) modalHfStatus.textContent = 'Opened mail app & saved feedback report for aaduverma55@gmail.com.';
            });
        }

        if (btnModalHfGmail) {
            btnModalHfGmail.addEventListener('click', async () => {
                const { category, body } = await buildFeedbackReportText();
                if (window.noraAPI && window.noraAPI.helpSaveReport) {
                    await window.noraAPI.helpSaveReport(body).catch(() => {});
                }
                const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=aaduverma55@gmail.com&su=${encodeURIComponent(`[NORA Browser Feedback] ${category}`)}&body=${encodeURIComponent(body)}`;
                if (window.noraAPI && window.noraAPI.createTab) {
                    closeHelpFeedbackModal();
                    await window.noraAPI.createTab(gmailUrl);
                } else if (window.noraAPI && window.noraAPI.helpOpenExternal) {
                    await window.noraAPI.helpOpenExternal(gmailUrl).catch(() => {});
                }
                if (modalHfStatus) modalHfStatus.textContent = 'Opened Gmail compose for aaduverma55@gmail.com.';
            });
        }

        if (btnModalHfSave) {
            btnModalHfSave.addEventListener('click', async () => {
                const { body } = await buildFeedbackReportText();
                let savedRes = null;
                if (window.noraAPI && window.noraAPI.helpSaveReport) {
                    savedRes = await window.noraAPI.helpSaveReport(body).catch(() => null);
                }
                const copied = await copyTextSafe(body);
                if (modalHfStatus) {
                    if (savedRes && savedRes.ok) {
                        modalHfStatus.textContent = copied
                            ? `Saved report & copied to clipboard (${savedRes.filePath}).`
                            : `Saved report (${savedRes.filePath}).`;
                    } else {
                        modalHfStatus.textContent = copied
                            ? 'Feedback copied to clipboard!'
                            : 'Could not save feedback.';
                    }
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
    const aiHaryanviSub = document.getElementById('ai-haryanvi-sub');
    const btnHaryanviMale = document.getElementById('btn-haryanvi-male');
    const btnHaryanviFemale = document.getElementById('btn-haryanvi-female');
    const btnAiHistory = document.getElementById('btn-ai-history');
    const btnAiAdmin = document.getElementById('btn-ai-admin');
    const btnAiMic = document.getElementById('btn-ai-mic');
    const aiVoiceStatus = document.getElementById('ai-voice-status');
    const aiVoiceStatusText = document.getElementById('ai-voice-status-text');
    const aiTtsStatus = document.getElementById('ai-tts-status');
    const aiVoiceCallOverlay = document.getElementById('ai-voice-call-overlay');
    const vcCanvas = document.getElementById('vc-particle-canvas');
    const vcLivePill = document.getElementById('vc-live-pill');
    const vcDebugLine = document.getElementById('vc-debug-line');
    const aiVoiceDebugLine = document.getElementById('ai-voice-debug-line');
    const vcMicMeterBar = document.getElementById('vc-mic-meter-bar');
    const aiVoiceLevelBar = document.getElementById('ai-voice-level-bar');
    const btnVcSendNow = document.getElementById('btn-vc-send-now');
    const btnVcMute = document.getElementById('btn-vc-mute');
    const btnVcEnd = document.getElementById('btn-vc-end');
    const btnAiVoiceSend = document.getElementById('btn-ai-voice-send');
    let vcSpeakLevel = 0;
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
    let autoVoiceEnabled = true;
    try {
        const savedAutoSpeak = localStorage.getItem('nora_ai_autospeak_v1');
        if (savedAutoSpeak === 'false') autoVoiceEnabled = false;
    } catch (_) {}
    let liveVoiceCallActive = false;
    let setVoiceCallStatusUI = () => {};
    let setVoiceDebugStep = () => {};
    let setVcLivePill = () => {};
    let startVoiceListening = () => {};
    let voiceCallPhase = 'IDLE';
    let voiceSessionSeq = 0;
    let voiceCallRearmTimer = null;
    let consecutiveMicErrors = 0;
    const FIXED_VOICE_SPEED_RATE = 1.08;
    const spokenRequestIds = new Set();
    let cachedSpeechVoices = [];
    let speechKeepAliveTimer = null;
    function refreshCachedSpeechVoices() {
        try {
            if (window.speechSynthesis && window.speechSynthesis.getVoices) {
                const list = window.speechSynthesis.getVoices();
                if (list && list.length > 0) cachedSpeechVoices = list;
            }
        } catch (_) {}
        return cachedSpeechVoices;
    }
    try {
        refreshCachedSpeechVoices();
        if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
            window.speechSynthesis.addEventListener('voiceschanged', refreshCachedSpeechVoices);
        }
    } catch (_) {}
    const pendingAiAttachments = [];
    let voiceSettings = { mode: 'female', haryanviGender: 'male' };
    try {
        const savedVs = JSON.parse(localStorage.getItem('nora_ai_voice_settings') || 'null');
        if (savedVs && savedVs.mode) voiceSettings = { ...voiceSettings, ...savedVs };
    } catch (_) {}
    const NORA_WEB_VOICE_PROFILES = {
        voice1: { label: 'Voice 1', pitch: 1.20, rate: 1.02, index: 0, mode: 'female' },
        voice2: { label: 'Voice 2', pitch: 0.82, rate: 0.96, index: 1, mode: 'male' },
        voice3: { label: 'Voice 3', pitch: 0.78, rate: 0.92, index: 2, mode: 'haryanvi' },
        voice4: { label: 'Voice 4', pitch: 1.12, rate: 1.04, index: 3, mode: 'female' }
    };
    let selectedWebVoice = localStorage.getItem('nora_ai_selected_voice') || 'voice1';
    if (!NORA_WEB_VOICE_PROFILES[selectedWebVoice]) selectedWebVoice = 'voice1';

    function updateWebVoiceUI() {
        document.querySelectorAll('.nora-web-voice-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.webVoice === selectedWebVoice);
        });
    }
    updateWebVoiceUI();
    document.querySelectorAll('.nora-web-voice-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const v = btn.dataset.webVoice;
            if (!NORA_WEB_VOICE_PROFILES[v]) return;
            selectedWebVoice = v;
            localStorage.setItem('nora_ai_selected_voice', v);
            const prof = NORA_WEB_VOICE_PROFILES[v];
            if (prof && prof.mode) {
                setVoiceSettings({ mode: prof.mode });
            }
            updateWebVoiceUI();
        });
    });
    const btnNoraVoiceTest = document.getElementById('btn-nora-voice-test');
    if (btnNoraVoiceTest) {
        btnNoraVoiceTest.addEventListener('click', () => {
            stopNoraSpeech();
            const prof = NORA_WEB_VOICE_PROFILES[selectedWebVoice] || NORA_WEB_VOICE_PROFILES.voice1;
            const lastAssistant = aiChatMessages
                ? Array.from(aiChatMessages.querySelectorAll('.ai-msg-assistant .ai-msg-body')).pop()
                : null;
            const textToSpeak = (lastAssistant && lastAssistant.innerText && lastAssistant.innerText.trim())
                ? cleanTextForSpeech(lastAssistant.innerText)
                : `Hello, this is NORA AI speaking with ${prof.label}.`;
            speakFallbackWebSpeech(textToSpeak, null, neuralQueueEpoch);
        });
    }
    const btnNoraVoiceStop = document.getElementById('btn-nora-voice-stop');
    if (btnNoraVoiceStop) {
        btnNoraVoiceStop.addEventListener('click', () => stopNoraSpeech());
    }
    let activeListenBtn = null;
    let activeVoiceSession = null;
    const activeNoraStreams = new Map();
    const neuralAudioQueue = [];
    let activeQueueEpoch = -1;
    let isSpeaking = false;
    let isProcessing = false;
    let activeNeuralAudio = null;
    let currentPlayingAudio = null;
    let activeAudioAbort = null;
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
        try { localStorage.setItem('nora_ai_voice_settings', JSON.stringify(voiceSettings)); } catch (_) {}
        const modeToWebKey = { female: 'voice1', male: 'voice2', haryanvi: 'voice3' };
        if (patch && patch.mode && modeToWebKey[patch.mode]) {
            selectedWebVoice = modeToWebKey[patch.mode];
            try { localStorage.setItem('nora_web_voice_v1', selectedWebVoice); } catch (_) {}
            if (typeof syncWebVoiceUI === 'function') syncWebVoiceUI();
        }
        updateVoiceModeUI();
        if (window.noraAPI && window.noraAPI.saveNoraVoiceSettings) {
            await window.noraAPI.saveNoraVoiceSettings(voiceSettings).catch(() => {});
        }
    }

    function cleanTextForSpeech(raw) {
        let txt = String(raw || '');
        txt = txt.replace(/!\[([^\]]*)\]\([^)\s]+\)/g, '$1 ');
        txt = txt.replace(/【[^】]*】/g, ' ');
        txt = txt.replace(/\[\d+\]/g, ' ');
        txt = txt.replace(/```[\s\S]*?```/g, ' code snippet provided. ');
        txt = txt.replace(/`([^`\n]+)`/g, '$1');
        txt = txt.replace(/[^\n]*(?:Electron\s+Security\s+Warning|Insecure\s+Content-Security-Policy|Content-Security-Policy)[^\n]*/gi, ' ');
        txt = txt.replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm, ' ');
        txt = txt.replace(/^\s*\||\|\s*$/gm, ' ');
        txt = txt.replace(/\s*\|\s*/g, ', ');
        txt = txt.replace(/<br\s*\/?>/gi, '. ');
        txt = txt.replace(/<[^>]+>/g, ' ');
        txt = txt.replace(/&(nbsp|amp|lt|gt|quot|#39);/gi, ' ');
        txt = txt.replace(/\bbr\b\s*\/?/gi, ' ');
        txt = txt.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1');
        txt = txt.replace(/data:image\/[^\s)]+/gi, ' ');
        txt = txt.replace(/https?:\/\/\S+/g, ' link provided ');
        txt = txt.replace(/[—–]+/g, ', ');
        txt = txt.replace(/[#*_~>|`^=+\\[\]{}]+/g, ' ');
        txt = txt.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ');
        txt = txt.replace(/\s*([.!?\u0964])\s*/g, '$1 ');
        return txt.replace(/,\s*,+/g, ', ').replace(/\s+/g, ' ').trim();
    }

    function detectSpeechLang(clean) {
        if (/[\u0900-\u097F]/.test(clean)) return { lang: 'hi-IN', isHaryanviOrHindi: true };
        if (/[\u0980-\u09FF]/.test(clean)) return { lang: 'bn-IN', isHaryanviOrHindi: false };
        if (/[\u0B80-\u0BFF]/.test(clean)) return { lang: 'ta-IN', isHaryanviOrHindi: false };
        if (/[\u0C00-\u0C7F]/.test(clean)) return { lang: 'te-IN', isHaryanviOrHindi: false };
        if (/[\u0A80-\u0AFF]/.test(clean)) return { lang: 'gu-IN', isHaryanviOrHindi: false };
        if (/[\u0A00-\u0A7F]/.test(clean)) return { lang: 'pa-IN', isHaryanviOrHindi: false };
        if (/[\u0600-\u06FF]/.test(clean)) return { lang: 'ar-SA', isHaryanviOrHindi: false };
        if (/[\u3040-\u30FF]/.test(clean)) return { lang: 'ja-JP', isHaryanviOrHindi: false };
        if (/[\uAC00-\uD7AF]/.test(clean)) return { lang: 'ko-KR', isHaryanviOrHindi: false };
        if (/[\u4E00-\u9FFF]/.test(clean)) return { lang: 'zh-CN', isHaryanviOrHindi: false };
        if (/[\u0400-\u04FF]/.test(clean)) return { lang: 'ru-RU', isHaryanviOrHindi: false };
        if (voiceSettings.mode === 'haryanvi' ||
            /\b(kya|hai|hain|kaise|kaisa|bhai|yaar|acha|achha|theek|thik|haan|nahi|karo|batao|bata|samjhao|ke haal|ghana|mahra|tane|manna|chhora|chhori|ram ram|namaste|kripya|dhanyawad|mujhe|aap)\b/i.test(clean)) {
            return { lang: 'hi-IN', isHaryanviOrHindi: true };
        }
        return { lang: 'en-IN', isHaryanviOrHindi: false };
    }

    function splitSpeechChunks(text, maxLen = 280) {
        const clean = String(text || '').trim();
        if (!clean) return [];
        const sentences = clean.split(/(?<=[.!?\u0964\n])\s+/);
        const chunks = [];
        let current = '';
        for (const s of sentences) {
            if (!s) continue;
            if ((current + ' ' + s).trim().length <= maxLen) {
                current = (current ? current + ' ' : '') + s;
            } else {
                if (current) chunks.push(current);
                if (s.length <= maxLen) {
                    current = s;
                } else {
                    const words = s.split(/\s+/);
                    let part = '';
                    for (const w of words) {
                        if ((part + ' ' + w).trim().length <= maxLen) {
                            part = (part ? part + ' ' : '') + w;
                        } else {
                            if (part) chunks.push(part);
                            part = w;
                        }
                    }
                    current = part;
                }
            }
        }
        if (current) chunks.push(current);
        return chunks;
    }

    function clearSpeechKeepAlive() {
        if (speechKeepAliveTimer) {
            clearInterval(speechKeepAliveTimer);
            speechKeepAliveTimer = null;
        }
    }

    function isSuppressedAudioErrorMsg(msg) {
        return /MEDIA_ELEMENT_ERROR|Empty\s+src\s+attribute|TTS\s+cancelled/i.test(String(msg || ''));
    }

    function detachAndResetAudioElement(audio) {
        if (!audio) return;
        try {
            audio.onended = null;
            audio.onabort = null;
            audio.onerror = null;
            audio.onloadedmetadata = null;
            audio.oncanplay = null;
            if (typeof audio.pause === 'function') audio.pause();
            if ('currentTime' in audio) audio.currentTime = 0;
            if (typeof audio.removeAttribute === 'function') audio.removeAttribute('src');
            else if ('src' in audio) audio.src = '';
            if (typeof audio.load === 'function') audio.load();
        } catch (_) {}
    }

    let ttsStatusHideTimer = null;
    function setDesktopTtsStatus(label, autoHideMs = 0) {
        clearTimeout(ttsStatusHideTimer);
        const safeLabel = isSuppressedAudioErrorMsg(label) ? '' : label;
        if (aiTtsStatus) {
            if (!safeLabel) {
                aiTtsStatus.style.display = 'none';
                aiTtsStatus.textContent = '';
            } else {
                aiTtsStatus.textContent = safeLabel;
                aiTtsStatus.style.display = 'block';
            }
        }
        if (!liveVoiceCallActive && aiVoiceStatus && aiVoiceStatusText) {
            if (!safeLabel) {
                aiVoiceStatus.style.display = 'none';
            } else {
                aiVoiceStatusText.textContent = safeLabel;
                aiVoiceStatus.style.display = 'flex';
            }
        }
        if (autoHideMs > 0 && safeLabel) {
            ttsStatusHideTimer = setTimeout(() => {
                if (aiTtsStatus) {
                    aiTtsStatus.style.display = 'none';
                    aiTtsStatus.textContent = '';
                }
                if (!liveVoiceCallActive && aiVoiceStatus) aiVoiceStatus.style.display = 'none';
            }, autoHideMs);
        }
    }

    function resetListenBtnToIdle(btn) {
        if (!btn) return;
        btn.classList.remove('speaking');
        btn.innerHTML = `${SPEAKER_ICON_SVG}<span>Listen</span>`;
        btn.title = 'Listen';
    }

    function setListenBtnToSpeaking(btn) {
        if (!btn) return;
        btn.classList.add('speaking');
        btn.innerHTML = `${STOP_SPEAK_ICON_SVG}<span>Stop</span>`;
        btn.title = 'Stop audio';
    }

    const activeAudioController = {
        currentAudio: null,
        audioSources: new Set(),
        blobUrls: new Set(),
        registerAudio(audio, blobUrl = null, setCurrent = false) {
            if (audio) this.audioSources.add(audio);
            if (blobUrl) this.blobUrls.add(blobUrl);
            if (setCurrent && audio) {
                this.currentAudio = audio;
                currentPlayingAudio = audio;
                activeNeuralAudio = audio;
            }
        },
        registerSource(srcNode) {
            if (srcNode) this.audioSources.add(srcNode);
        },
        unregisterAudio(audio, blobUrl = null) {
            if (audio) this.audioSources.delete(audio);
            if (this.currentAudio === audio) this.currentAudio = null;
            if (blobUrl) {
                this.blobUrls.delete(blobUrl);
                try { URL.revokeObjectURL(blobUrl); } catch (_) {}
            }
        },
        stopAll(muteActiveStreams = false) {
            neuralQueueEpoch++;
            activeQueueEpoch = -1;
            isSpeaking = false;
            if (muteActiveStreams) {
                for (const streamEntry of activeNoraStreams.values()) {
                    streamEntry.speechMuted = true;
                }
            }
            while (neuralAudioQueue.length > 0) {
                const qItem = neuralAudioQueue.shift();
                if (qItem && qItem._preloaded && qItem._preloaded.blobUrl) {
                    this.blobUrls.add(qItem._preloaded.blobUrl);
                }
                if (qItem && qItem._preloaded && qItem._preloaded.audio) {
                    this.audioSources.add(qItem._preloaded.audio);
                }
            }
            if (this.currentAudio) this.audioSources.add(this.currentAudio);
            if (currentPlayingAudio) this.audioSources.add(currentPlayingAudio);
            if (activeNeuralAudio) this.audioSources.add(activeNeuralAudio);
            for (const src of Array.from(this.audioSources)) {
                try {
                    if (src && typeof src.pause === 'function') {
                        detachAndResetAudioElement(src);
                    } else {
                        if (typeof src.stop === 'function') src.stop();
                        if (typeof src.disconnect === 'function') src.disconnect();
                    }
                } catch (_) {}
            }
            this.audioSources.clear();
            this.currentAudio = null;
            currentPlayingAudio = null;
            activeNeuralAudio = null;
            if (activeNeuralBlobUrl) {
                this.blobUrls.add(activeNeuralBlobUrl);
                activeNeuralBlobUrl = null;
            }
            for (const u of Array.from(this.blobUrls)) {
                try { URL.revokeObjectURL(u); } catch (_) {}
            }
            this.blobUrls.clear();
            clearSpeechKeepAlive();
            setDesktopTtsStatus('');
            if (activeAudioAbort) {
                const abortFn = activeAudioAbort;
                activeAudioAbort = null;
                try { abortFn(); } catch (_) {}
            }
            if (window.noraAPI) {
                if (typeof window.noraAPI.stopNoraAudio === 'function') {
                    window.noraAPI.stopNoraAudio().catch(() => {});
                } else if (typeof window.noraAPI.cancelNoraTts === 'function') {
                    window.noraAPI.cancelNoraTts().catch(() => {});
                }
            }
            try {
                if (window.speechSynthesis) {
                    window.speechSynthesis.cancel();
                }
            } catch (_) {}
            if (activeListenBtn) {
                resetListenBtnToIdle(activeListenBtn);
                activeListenBtn = null;
            }
            document.querySelectorAll('.ai-listen-btn.speaking').forEach((btn) => resetListenBtnToIdle(btn));
        }
    };

    function stopNoraSpeech(muteActiveStreams = false) {
        activeAudioController.stopAll(muteActiveStreams);
    }

    function ensureSpeechVoicesLoaded(timeoutMs = 350) {
        return new Promise((resolve) => {
            if (cachedSpeechVoices && cachedSpeechVoices.length > 0) {
                resolve(cachedSpeechVoices);
                return;
            }
            if (!window.speechSynthesis || !window.speechSynthesis.getVoices) {
                resolve([]);
                return;
            }
            const existing = refreshCachedSpeechVoices();
            if (existing && existing.length > 0) {
                resolve(existing);
                return;
            }
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                try { window.speechSynthesis.removeEventListener('voiceschanged', onVoices); } catch (_) {}
                resolve(refreshCachedSpeechVoices());
            };
            const onVoices = () => finish();
            try { window.speechSynthesis.addEventListener('voiceschanged', onVoices); } catch (_) {}
            setTimeout(finish, timeoutMs);
        });
    }

    function pickBestSpeechVoice(allVoices, targetLang, wantFemale, fallbackIndex) {
        if (!allVoices || allVoices.length === 0) return null;
        const prefix = String(targetLang || 'en-IN').slice(0, 2).toLowerCase();
        const femaleRe = /female|swara|heera|kalpana|zira|aria|jenny|neerja|priya|aditi|raveena|susan|hazel|samantha|lekha|veena/i;
        const maleRe = /male|madhur|hemant|prabhat|david|mark|george|ravi|daniel|rishi/i;
        const naturalRe = /natural|neural|google|online/i;
        const pool = allVoices.filter((v) => (v.lang || '').toLowerCase().startsWith(prefix));
        // Fall back to English voices only when locale pool is unavailable during fallback speech
        if (pool.length === 0) return null;
        const naturalGenderMatches = pool.filter((v) => naturalRe.test(v.name) && (wantFemale ? femaleRe.test(v.name) : maleRe.test(v.name)));
        if (naturalGenderMatches.length > 0) return naturalGenderMatches[0];
        const genderMatches = pool.filter((v) => wantFemale ? femaleRe.test(v.name) : maleRe.test(v.name));
        if (genderMatches.length > 0) return genderMatches[0];
        const naturalAny = pool.filter((v) => naturalRe.test(v.name));
        if (naturalAny.length > 0) return naturalAny[0];
        return wantFemale && pool.length > 1 ? pool[1] : pool[0];
    }

    async function speakFallbackWebSpeech(clean, btnEl, epoch, fastVoice = false) {
        if (!window.speechSynthesis || epoch !== neuralQueueEpoch) {
            return false;
        }
        const chunks = splitSpeechChunks(clean, 280);
        if (chunks.length === 0) return false;

        const mode = voiceSettings.mode || 'female';
        const isHaryanviMode = mode === 'haryanvi';
        const wantFemale = isHaryanviMode
            ? (voiceSettings.haryanviGender === 'female')
            : (mode === 'female');

        const prof = NORA_WEB_VOICE_PROFILES[selectedWebVoice] || NORA_WEB_VOICE_PROFILES.voice1;
        const allVoices = await ensureSpeechVoicesLoaded(fastVoice ? 50 : 160);

        const effectivePitch = isHaryanviMode
            ? (wantFemale ? 1.06 : 0.86)
            : (wantFemale ? 1.08 : 0.90);
        const baseRate = FIXED_VOICE_SPEED_RATE;
        const effectiveRate = isHaryanviMode
            ? Math.max(1.10, baseRate * 0.97)
            : Math.max(1.12, Math.min(1.45, baseRate * (wantFemale ? 1.02 : 1.0)));

        if (btnEl) {
            activeListenBtn = btnEl;
            setListenBtnToSpeaking(btnEl);
        }
        try {
            if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        } catch (_) {}

        clearSpeechKeepAlive();

        try {
            for (const chunk of chunks) {
                if (epoch !== neuralQueueEpoch) return false;
                const { lang: chunkLang } = detectSpeechLang(chunk);
                const targetLang = isHaryanviMode ? 'hi-IN' : chunkLang;
                const isHi = targetLang.startsWith('hi');
                const chosenVoice = pickBestSpeechVoice(allVoices, targetLang, wantFemale, prof.index);
                if (!liveVoiceCallActive && !fastVoice && window.noraAPI && window.noraAPI.ttsSpeakLocal) {
                    try {
                        const localRes = await window.noraAPI.ttsSpeakLocal(chunk, {
                            lang: targetLang,
                            mode: voiceSettings.mode,
                            haryanviGender: voiceSettings.haryanviGender,
                            speedRate: FIXED_VOICE_SPEED_RATE
                        });
                        if (epoch !== neuralQueueEpoch) return false;
                        if (localRes && localRes.ok && localRes.base64) {
                            const wavLabel = isHi ? 'Speaking Hindi (WAV)...' : 'Playing WAV...';
                            if (btnEl) btnEl.title = wavLabel;
                            setDesktopTtsStatus(wavLabel);
                            const playedWav = await playBase64Audio(localRes.base64, localRes.mime || localRes.mimeType || 'audio/wav', 1.0, epoch);
                            if (playedWav) continue;
                        } else if (localRes && localRes.error) {
                            setDesktopTtsStatus(`TTS Error: ${localRes.error}`, 3500);
                        }
                    } catch (err) {
                        setDesktopTtsStatus(`TTS Error: ${err && err.message ? err.message : 'Local WAV failed'}`, 3500);
                    }
                }
                const voiceLabel = isHi ? 'Hindi Voice' : 'English Voice';
                if (btnEl) btnEl.title = voiceLabel;
                if (liveVoiceCallActive) setVoiceCallStatusUI('speaking', voiceLabel);
                const fallbackVoice = chosenVoice || (allVoices && allVoices.length > 0 ? allVoices[prof.index % allVoices.length] : null);
                const ok = await new Promise((resolve) => {
                    const utter = new SpeechSynthesisUtterance(chunk);
                    utter.lang = targetLang;
                    if (fallbackVoice) utter.voice = fallbackVoice;
                    utter.pitch = effectivePitch;
                    utter.rate = effectiveRate;

                    let done = false;
                    const timer = setTimeout(() => finish(true), Math.min(8000, Math.max(2500, chunk.length * 90)));
                    const finish = (res) => {
                        if (done) return;
                        done = true;
                        clearTimeout(timer);
                        resolve(res);
                    };
                    utter.onend = () => finish(true);
                    utter.onerror = () => finish(false);
                    try {
                        window.speechSynthesis.speak(utter);
                    } catch (_) {
                        finish(false);
                    }
                });
                if (!ok) break;
            }
        } finally {
            clearSpeechKeepAlive();
        }
        return true;
    }

    function preloadBase64AudioBuffer(base64, mimeType, playbackRate = 1.0) {
        try {
            if (!base64 || typeof base64 !== 'string' || base64.trim().length < 16) return null;
            const mime = mimeType || 'audio/wav';
            const binStr = atob(base64);
            if (!binStr || binStr.length < 32) return null;
            const bytes = new Uint8Array(binStr.length);
            for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
            const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
            if (!blobUrl) return null;
            const audio = new Audio(blobUrl);
            audio.preload = 'auto';
            audio.playbackRate = playbackRate || 1.0;
            activeAudioController.registerAudio(audio, blobUrl, false);
            try { audio.load(); } catch (_) {}
            return { audio, blobUrl };
        } catch (_) {
            return null;
        }
    }

    function playBase64Audio(base64, mimeType, playbackRate, epoch, preloaded = null) {
        return new Promise((resolve) => {
            if (epoch !== neuralQueueEpoch) {
                if (preloaded) {
                    activeAudioController.unregisterAudio(preloaded.audio, preloaded.blobUrl);
                }
                resolve(false);
                return;
            }
            try {
                const prepared = (preloaded && preloaded.audio && preloaded.blobUrl)
                    ? preloaded
                    : preloadBase64AudioBuffer(base64, mimeType, playbackRate);
                if (!prepared || !prepared.audio || !prepared.blobUrl) {
                    resolve(false);
                    return;
                }
                const { audio, blobUrl } = prepared;
                audio.playbackRate = playbackRate || 1.0;
                activeAudioController.registerAudio(audio, blobUrl, true);
                activeNeuralBlobUrl = blobUrl;
                let settled = false;
                let vcPulseTimer = null;
                let watchdogTimer = null;
                let endedPollTimer = null;

                const cleanup = (ok) => {
                    if (settled) return;
                    settled = true;
                    isSpeaking = false;
                    if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
                    if (endedPollTimer) { clearInterval(endedPollTimer); endedPollTimer = null; }
                    if (vcPulseTimer) { clearInterval(vcPulseTimer); vcPulseTimer = null; }
                    vcSpeakLevel = 0;
                    if (activeAudioAbort === abortHandler) activeAudioAbort = null;
                    if (currentPlayingAudio === audio) {
                        currentPlayingAudio = null;
                    }
                    if (activeNeuralAudio === audio) {
                        activeNeuralAudio = null;
                    }
                    if (activeNeuralBlobUrl === blobUrl) {
                        activeNeuralBlobUrl = null;
                    }
                    detachAndResetAudioElement(audio);
                    activeAudioController.unregisterAudio(audio, blobUrl);
                    resolve(ok);
                };

                const abortHandler = () => cleanup(false);
                activeAudioAbort = abortHandler;

                watchdogTimer = setTimeout(() => cleanup(false), 10000);
                audio.onloadedmetadata = () => {
                    if (settled) return;
                    if (isFinite(audio.duration) && audio.duration > 0) {
                        const rate = Math.max(0.5, audio.playbackRate || 1.0);
                        const ms = Math.max(2000, Math.min(35000, Math.ceil((audio.duration / rate) * 1000) + 900));
                        clearTimeout(watchdogTimer);
                        watchdogTimer = setTimeout(() => cleanup(false), ms);
                    }
                };

                endedPollTimer = setInterval(() => {
                    if (settled) return;
                    if (audio.ended || (isFinite(audio.duration) && audio.duration > 0 && audio.currentTime >= audio.duration - 0.015)) {
                        cleanup(true);
                    }
                }, 40);

                if (liveVoiceCallActive) {
                    vcPulseTimer = setInterval(() => {
                        if (!liveVoiceCallActive || activeNeuralAudio !== audio) return;
                        vcSpeakLevel = 0.4 + Math.random() * 0.55;
                    }, 80);
                }

                audio.onended = () => cleanup(true);
                audio.onabort = () => cleanup(false);
                audio.onerror = () => {
                    const msg = (audio.error && audio.error.message) || 'Audio decode/playback error';
                    const hasValidSrc = Boolean(audio.getAttribute('src') || audio.currentSrc);
                    if (!settled && hasValidSrc && !isSuppressedAudioErrorMsg(msg)) {
                        setDesktopTtsStatus(`TTS Error: ${msg}`, 3500);
                    }
                    cleanup(false);
                };
                if (!audio.getAttribute('src') && !audio.src && !audio.currentSrc) {
                    cleanup(false);
                    return;
                }
                audio.play().then(() => {
                    if (!settled && liveVoiceCallActive) {
                        vcSpeakStartedAt = Date.now();
                    }
                }).catch((err) => {
                    const errMsg = err && err.message ? err.message : 'play failed';
                    if (!settled && !isSuppressedAudioErrorMsg(errMsg)) {
                        setDesktopTtsStatus(`TTS Play Blocked: ${errMsg}`, 3500);
                    }
                    cleanup(false);
                });
            } catch (_) {
                resolve(false);
            }
        });
    }

    function startItemTtsSynthesis(item, myEpoch) {
        if (!item || !item.clean || !window.noraAPI || !window.noraAPI.speakNoraNeural) return null;
        if (item._synthPromise) return item._synthPromise;
        const isFastVoice = Boolean(liveVoiceCallActive || item.voiceTurn);
        item._synthPromise = window.noraAPI.speakNoraNeural(item.clean, {
            mode: voiceSettings.mode,
            haryanviGender: voiceSettings.haryanviGender,
            speedRate: FIXED_VOICE_SPEED_RATE,
            voiceCall: Boolean(liveVoiceCallActive),
            voiceTurn: isFastVoice,
            timeoutMs: isFastVoice ? 1200 : 6500
        }).then((res) => {
            if (myEpoch !== neuralQueueEpoch) return null;
            if (res && res.ok && res.base64) {
                const preloaded = preloadBase64AudioBuffer(res.base64, res.mimeType, res.playbackRate || 1.0);
                if (myEpoch !== neuralQueueEpoch) {
                    if (preloaded && preloaded.blobUrl) {
                        try { URL.revokeObjectURL(preloaded.blobUrl); } catch (_) {}
                    }
                    return null;
                }
                item._preloaded = preloaded;
            }
            return res;
        }).catch((err) => ({ ok: false, error: (err && err.message) || 'IPC TTS failed' }));
        return item._synthPromise;
    }

    async function processNeuralAudioQueue() {
        const myEpoch = neuralQueueEpoch;
        if (activeQueueEpoch === myEpoch) return;
        activeQueueEpoch = myEpoch;

        try {
            isSpeaking = true;
            while (neuralAudioQueue.length > 0 && myEpoch === neuralQueueEpoch) {
                const item = neuralAudioQueue.shift();
                if (!item || !item.clean) continue;

                // Prefetch the very next queued sentence in parallel while current sentence prepares/plays
                if (neuralAudioQueue.length > 0 && !neuralAudioQueue[0]._synthPromise) {
                    startItemTtsSynthesis(neuralAudioQueue[0], myEpoch);
                }

                if (liveVoiceCallActive) {
                    setVoiceCallStatusUI('speaking', 'Speaking...');
                }

                if (item.btnEl) {
                    activeListenBtn = item.btnEl;
                    setListenBtnToSpeaking(item.btnEl);
                }

                let played = false;
                let lastTtsError = '';
                const isFastVoice = Boolean(liveVoiceCallActive || item.voiceTurn);

                if (window.noraAPI && window.noraAPI.speakNoraNeural) {
                    try {
                        const synthPromise = item._synthPromise || startItemTtsSynthesis(item, myEpoch);
                        const res = isFastVoice
                            ? await Promise.race([
                                synthPromise,
                                new Promise((resolve) => setTimeout(() => resolve({ ok: false, timedOutFast: true }), 1200))
                            ])
                            : await synthPromise;
                        if (myEpoch !== neuralQueueEpoch) {
                            if (item._preloaded && item._preloaded.blobUrl) {
                                try { URL.revokeObjectURL(item._preloaded.blobUrl); } catch (_) {}
                                item._preloaded = null;
                            }
                            break;
                        }
                        if (res && res.ok && res.base64) {
                            const isHiItem = /[\u0900-\u097F]/.test(item.clean) || voiceSettings.mode === 'haryanvi';
                            const audioStatus = isHiItem ? 'Speaking Hindi...' : 'Playing Audio...';
                            if (liveVoiceCallActive) {
                                setVoiceCallStatusUI('speaking', 'Speaking...');
                            } else setDesktopTtsStatus(audioStatus);
                            const preloaded = item._preloaded || null;
                            item._preloaded = null;
                            played = await playBase64Audio(res.base64, res.mimeType, res.playbackRate || 1.0, myEpoch, preloaded);
                        } else if (res && res.error && !res.cancelled && !isSuppressedAudioErrorMsg(res.error)) {
                            lastTtsError = res.error;
                            if (liveVoiceCallActive) setVoiceDebugStep(`TTS Error: ${res.error}`, true);
                        }
                    } catch (err) {
                        const em = (err && err.message) || 'IPC TTS failed';
                        if (!isSuppressedAudioErrorMsg(em)) lastTtsError = em;
                    }
                }

                if (!played && myEpoch === neuralQueueEpoch) {
                    const wsOk = await speakFallbackWebSpeech(item.clean, item.btnEl, myEpoch, isFastVoice);
                    if (!wsOk && lastTtsError && !isSuppressedAudioErrorMsg(lastTtsError)) {
                        setDesktopTtsStatus(`TTS Error: ${lastTtsError}`, 3500);
                        if (liveVoiceCallActive) setVcLivePill(`TTS: ${String(lastTtsError).slice(0, 20)}`, true);
                    }
                }
            }
        } finally {
            if (activeQueueEpoch === myEpoch) {
                activeQueueEpoch = -1;
            }
            if (myEpoch === neuralQueueEpoch) {
                isSpeaking = false;
                isProcessing = false;
                setDesktopTtsStatus('');
                if (activeListenBtn && (!window.speechSynthesis || !window.speechSynthesis.speaking)) {
                    resetListenBtnToIdle(activeListenBtn);
                    activeListenBtn = null;
                }
                document.querySelectorAll('.ai-listen-btn.speaking').forEach((btn) => resetListenBtnToIdle(btn));
                if (liveVoiceCallActive && !voiceCallMuted && !activeVoiceSession && activeNoraStreams.size === 0) {
                    isSpeaking = false;
                    isProcessing = false;
                    setVoiceCallStatusUI('listening', 'Listening...');
                    clearTimeout(voiceCallRearmTimer);
                    if (typeof window.__noraResumeVoiceListening === 'function') {
                        window.__noraResumeVoiceListening();
                    } else {
                        startVoiceListening();
                    }
                } else if (liveVoiceCallActive && voiceCallMuted && activeNoraStreams.size === 0) {
                    isSpeaking = false;
                    isProcessing = false;
                    setVoiceCallStatusUI('muted', 'Muted');
                } else if (liveVoiceCallActive && !voiceCallMuted && activeNoraStreams.size > 0) {
                    setVoiceCallStatusUI('thinking', 'Thinking...');
                }
            }
        }
    }

    const reflexAudioCache = new Map();
    function getReflexCacheKey(cleanText) {
        return `${voiceSettings.mode || 'female'}:${voiceSettings.haryanviGender || 'male'}:${cleanText}`;
    }
    function warmReflexCache(rawText) {
        const clean = cleanTextForSpeech(rawText);
        if (!clean || !window.noraAPI || !window.noraAPI.speakNoraNeural) return;
        const key = getReflexCacheKey(clean);
        if (reflexAudioCache.has(key)) return;
        reflexAudioCache.set(key, { pending: true });
        window.noraAPI.speakNoraNeural(clean, {
            mode: voiceSettings.mode,
            haryanviGender: voiceSettings.haryanviGender,
            speedRate: FIXED_VOICE_SPEED_RATE,
            voiceCall: true,
            voiceTurn: true,
            timeoutMs: 1200
        }).then((res) => {
            if (res && res.ok && res.base64) {
                if (reflexAudioCache.size > 20) {
                    const first = reflexAudioCache.keys().next().value;
                    if (first) reflexAudioCache.delete(first);
                }
                reflexAudioCache.set(key, { ok: true, base64: res.base64, mimeType: res.mimeType || res.mime || 'audio/mpeg', playbackRate: res.playbackRate || 1.0 });
            } else {
                reflexAudioCache.delete(key);
            }
        }).catch(() => { reflexAudioCache.delete(key); });
    }
    async function speakInstantReflexReply(rawText, btnEl = null) {
        const clean = cleanTextForSpeech(rawText);
        if (!clean) return false;
        stopNoraSpeech(true);
        const myEpoch = neuralQueueEpoch;
        const cached = reflexAudioCache.get(getReflexCacheKey(clean));
        isSpeaking = true;
        if (liveVoiceCallActive) setVoiceCallStatusUI('speaking', 'Speaking...');
        if (btnEl) {
            activeListenBtn = btnEl;
            setListenBtnToSpeaking(btnEl);
        }
        let played = false;
        try {
            if (cached && cached.ok && cached.base64) {
                played = await playBase64Audio(cached.base64, cached.mimeType, cached.playbackRate || 1.0, myEpoch, null);
            }
            if (!played && myEpoch === neuralQueueEpoch) {
                // Speak immediately in <50ms via WebSpeech without waiting on network Sarvam roundtrip; warm cache for future calls
                warmReflexCache(clean);
                await speakFallbackWebSpeech(clean, btnEl, myEpoch, true);
            }
        } finally {
            if (myEpoch === neuralQueueEpoch) {
                isSpeaking = false;
                isProcessing = false;
                setDesktopTtsStatus('');
                if (btnEl) resetListenBtnToIdle(btnEl);
                document.querySelectorAll('.ai-listen-btn.speaking').forEach((btn) => resetListenBtnToIdle(btn));
                if (liveVoiceCallActive && !voiceCallMuted && !activeVoiceSession && activeNoraStreams.size === 0) {
                    setVoiceCallStatusUI('listening', 'Listening...');
                    clearTimeout(voiceCallRearmTimer);
                    if (typeof window.__noraResumeVoiceListening === 'function') {
                        window.__noraResumeVoiceListening();
                    }
                } else if (liveVoiceCallActive && voiceCallMuted && activeNoraStreams.size === 0) {
                    setVoiceCallStatusUI('muted', 'Muted');
                }
            }
        }
        return true;
    }

    function queueSpeechChunk(raw, btnEl = null, voiceTurn = false) {
        const clean = cleanTextForSpeech(raw);
        if (!clean) return false;
        const myEpoch = neuralQueueEpoch;
        const fastFlag = Boolean(voiceTurn || liveVoiceCallActive);
        if (clean.length > 560) {
            const chunks = splitSpeechChunks(clean, 500);
            for (const c of chunks) {
                if (!c) continue;
                const item = { clean: c, btnEl, voiceTurn: fastFlag };
                neuralAudioQueue.push(item);
                if (neuralAudioQueue.length <= 2) {
                    startItemTtsSynthesis(item, myEpoch);
                }
            }
        } else {
            const item = { clean, btnEl, voiceTurn: fastFlag };
            neuralAudioQueue.push(item);
            if (neuralAudioQueue.length <= 2) {
                startItemTtsSynthesis(item, myEpoch);
            }
        }
        processNeuralAudioQueue();
        return true;
    }

    function flushStreamingSpeech(entry, isFinal = false) {
        if ((!autoVoiceEnabled && !liveVoiceCallActive && !(entry && entry.voiceTurn)) || !entry || entry.speechMuted) return false;
        const rawPending = entry.text.slice(entry.spokenOffset || 0);
        if (!rawPending) return false;

        const listenBtn = entry.el ? entry.el.querySelector('.ai-listen-btn') : null;
        if (isFinal) {
            let speechBody = (entry.spokenText && !entry.streamSpoken) ? entry.spokenText : rawPending;
            speechBody = speechBody.replace(/\*\*Fresh Jobs \(Last 24 Hours\):\*\*[\s\S]*$/i, '').trim();
            entry.spokenOffset = entry.text.length;
            entry.streamSpoken = true;
            return speechBody ? queueSpeechChunk(speechBody, listenBtn, Boolean(entry.voiceTurn)) : false;
        }

        // Do not stream-speak raw job card markdown URLs appended at the end
        const jobBannerIdx = rawPending.search(/\*\*Fresh Jobs \(Last 24 Hours\):\*\*/i);
        const boundedPending = jobBannerIdx >= 0 ? rawPending.slice(0, jobBannerIdx) : rawPending;
        if (!boundedPending) return false;

        // Streaming sentence + clause-1 TTS: fire TTS on first ~6-12 word clause OR complete sentence immediately
        const baseOffset = entry.spokenOffset || 0;
        let queuedAny = false;
        let safety = 0;
        while (safety++ < 4) {
            const cur = boundedPending.slice((entry.spokenOffset || 0) - baseOffset);
            if (!cur || cur.length < 5) break;
            let match = cur.match(/^([\s\S]{4,}?(?:[।?!\n]|(?<!\b\d)(?<!\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e))\.))(?:\s+|$)/);
            if (!match && (entry.voiceTurn || liveVoiceCallActive) && !entry.streamSpoken) {
                const clauseMatch = cur.match(/^([\s\S]{24,}?[,;:—–])(?:\s+|$)/);
                if (clauseMatch && clauseMatch[1] && clauseMatch[1].trim().split(/\s+/).length >= 6) {
                    match = clauseMatch;
                }
            }
            if (!match || !match[1]) break;
            const candidate = match[1];
            // Avoid splitting inside open markdown links or code blocks
            const openBrackets = (candidate.match(/\[/g) || []).length - (candidate.match(/\]/g) || []).length;
            const fences = (candidate.match(/```/g) || []).length;
            if (openBrackets > 0 || fences % 2 === 1) break;
            const cutLen = match[0].length;
            entry.spokenOffset = (entry.spokenOffset || 0) + cutLen;
            entry.streamSpoken = true;
            if (queueSpeechChunk(candidate, listenBtn, Boolean(entry.voiceTurn))) queuedAny = true;
        }
        return queuedAny;
    }

    function speakNoraText(raw, btnEl = null, voiceTurn = false) {
        const wasSame = btnEl && (btnEl.classList.contains('speaking') || (activeListenBtn === btnEl && (isSpeaking || currentPlayingAudio || activeNeuralAudio)));
        stopNoraSpeech(true);
        if (wasSame) return false;
        return queueSpeechChunk(raw, btnEl, voiceTurn);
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

        // Render Markdown images ![alt](url) as real visible <img> with Download + Open actions
        text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (full, alt, url) => {
            const rawUrl = String(url || '').trim();
            const isDataImg = /^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(rawUrl);
            const safeUrl = isDataImg ? rawUrl : sanitizeSafeHttpUrl(rawUrl);
            if (!safeUrl) return '';
            const safeAttr = escapeHtml(safeUrl);
            const safeAlt = escapeHtml((alt || 'Generated Image').trim());
            return hold(
                `<div class="ai-generated-image-card" style="margin:6px 0;padding:8px;border-radius:12px;background:rgba(15,23,42,0.55);border:1px solid rgba(148,163,184,0.22);">` +
                `<img src="${safeAttr}" alt="${safeAlt}" class="ai-generated-img" style="width:100%;max-height:360px;object-fit:contain;border-radius:8px;display:block;background:#ffffff;" />` +
                `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;margin-top:6px;flex-wrap:wrap;">` +
                `<span style="font-size:11px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:65%;">${safeAlt}</span>` +
                `<div style="display:flex;gap:6px;">` +
                `<a href="${safeAttr}" download="nora-ai-image.png" style="font-size:11px;color:#38bdf8;text-decoration:none;padding:3px 8px;border-radius:6px;border:1px solid rgba(56,189,248,0.35);">Download</a>` +
                `</div></div></div>`
            );
        });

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
        // Keep fenced code blocks and markdown images intact; split normal prose lines for per-line copy
        const segments = text.split(/(```[\s\S]*?```|!\[[^\]]*\]\([^)\s]+\))/g);
        const parts = [];
        for (const seg of segments) {
            if (!seg) continue;
            if (/^!\[[^\]]*\]\([^)\s]+\)$/.test(seg)) {
                parts.push(`<div class="ai-image-wrap">${formatNoraMarkdown(seg)}</div>`);
                continue;
            }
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
            listenBtn.title = 'Listen';
            listenBtn.innerHTML = `${SPEAKER_ICON_SVG}<span>Listen</span>`;
            listenBtn.addEventListener('click', () => {
                if (listenBtn.classList.contains('speaking') || (activeListenBtn === listenBtn && (isSpeaking || activeAudioController.currentAudio || currentPlayingAudio || activeNeuralAudio || neuralAudioQueue.length > 0))) {
                    stopNoraSpeech(true);
                    return;
                }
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

    const tabNoraStates = new Map(); // tabId -> { tabId, sessionId, messages: [], lastDiagKey: '', title: '', url: '' }
    const aiTabContextPill = document.getElementById('ai-tab-context-pill');
    const aiTabDiagnosisBanner = document.getElementById('ai-tab-diagnosis-banner');

    function getTabNoraState(tabId) {
        const key = (tabId !== null && tabId !== undefined) ? tabId : 'default';
        if (!tabNoraStates.has(key)) {
            tabNoraStates.set(key, {
                tabId: key,
                sessionId: null,
                messages: [],
                lastDiagKey: '',
                title: 'New Tab',
                url: ''
            });
        }
        return tabNoraStates.get(key);
    }

    function updateTabNoraPill(tabId, tabMeta = null) {
        const st = getTabNoraState(tabId);
        if (tabMeta && tabMeta.title) st.title = tabMeta.title;
        if (tabMeta && tabMeta.url) st.url = tabMeta.url;
        if (!aiTabContextPill) return;
        const shortTitle = String(st.title || 'New Tab').replace(/\s+/g, ' ').trim().slice(0, 22);
        const label = (tabId !== null && tabId !== undefined && tabId !== 'default')
            ? `Tab #${tabId} • ${shortTitle}`
            : `NORA • ${shortTitle}`;
        aiTabContextPill.textContent = label;
        aiTabContextPill.title = st.url ? `${st.title} (${st.url})` : label;
    }

    function renderTabDiagnosisBanner(tabId, ctx) {
        if (!aiTabDiagnosisBanner || tabId !== currentActiveTabId) return;
        const hasIssues = Boolean(ctx && (ctx.problemSummary || (ctx.diagnostics && ctx.diagnostics.hasIssues)));
        if (!ctx || (!hasIssues && (!ctx.url || ctx.url.startsWith('nora://') || ctx.url.startsWith('about:')))) {
            aiTabDiagnosisBanner.style.display = 'none';
            aiTabDiagnosisBanner.innerHTML = '';
            return;
        }
        const st = getTabNoraState(tabId);
        if (ctx.title) st.title = ctx.title;
        if (ctx.url) st.url = ctx.url;
        updateTabNoraPill(tabId, st);

        if (hasIssues) {
            const summary = ctx.problemSummary || 'Page issue detected on this tab.';
            const failedUrl = ctx.diagnostics && ctx.diagnostics.loadError && ctx.diagnostics.loadError.url;
            const targetLabel = failedUrl || ctx.title || ctx.url || `Tab #${tabId}`;
            aiTabDiagnosisBanner.style.display = 'flex';
            aiTabDiagnosisBanner.style.background = 'rgba(239, 68, 68, 0.14)';
            aiTabDiagnosisBanner.style.borderColor = 'rgba(248, 113, 113, 0.45)';
            aiTabDiagnosisBanner.style.color = '#fecaca';
            aiTabDiagnosisBanner.innerHTML = '';
            const span = document.createElement('span');
            span.style.flex = '1';
            span.textContent = `Tab #${tabId} Issue: ${summary.slice(0, 115)}`;
            const fixBtn = document.createElement('button');
            fixBtn.type = 'button';
            fixBtn.textContent = 'Explain Fix';
            fixBtn.style.cssText = 'flex-shrink:0;padding:3px 8px;border-radius:6px;border:1px solid rgba(248,113,113,0.5);background:rgba(239,68,68,0.22);color:#fff;font-size:11px;cursor:pointer;';
            fixBtn.addEventListener('click', () => {
                sendAIPrompt('What is the exact problem on this tab right now and how do I fix it?', {
                    includeScreenContext: true,
                    pageContext: ctx,
                    displayText: 'Diagnose & Fix Tab Issue',
                    skipCommands: true
                });
            });
            aiTabDiagnosisBanner.appendChild(span);
            aiTabDiagnosisBanner.appendChild(fixBtn);

            const diagKey = `${targetLabel}::${summary}`;
            if (st.lastDiagKey !== diagKey) {
                st.lastDiagKey = diagKey;
                appendAIMessage(
                    'assistant',
                    `Is tab (**${targetLabel}**) mein ye problem detect hui hai:\n- ${summary}\n\nPoochho ya **Explain Fix** dabao — main step-by-step fix bata dungi.`,
                    new Date().toISOString(),
                    tabId
                );
            }
        } else {
            let host = '';
            try { host = new URL(ctx.url).hostname; } catch (_) {}
            aiTabDiagnosisBanner.style.display = 'flex';
            aiTabDiagnosisBanner.style.background = 'rgba(15, 23, 42, 0.65)';
            aiTabDiagnosisBanner.style.borderColor = 'rgba(56, 189, 248, 0.28)';
            aiTabDiagnosisBanner.style.color = '#94a3b8';
            aiTabDiagnosisBanner.textContent = `Tab #${tabId} Active • ${host || ctx.title || 'Ready'}`;
        }
    }

    async function inspectAndReportTabProblems(tabId) {
        if (tabId === null || tabId === undefined || !window.noraAPI || !window.noraAPI.getActiveTabContext) return;
        try {
            const ctx = await window.noraAPI.getActiveTabContext({ includeScreenshot: false, tabId }).catch(() => null);
            if (ctx && tabId === currentActiveTabId) {
                renderTabDiagnosisBanner(tabId, ctx);
            }
        } catch (_) {}
    }

    function appendAIMessage(role, text, timestamp, targetTabId = currentActiveTabId, options = {}) {
        const st = getTabNoraState(targetTabId);
        if (!options.skipStore) {
            st.messages.push({ role, text: String(text || ''), timestamp: timestamp || new Date().toISOString() });
            if (st.messages.length > 60) st.messages.shift();
        }
        if (!aiChatMessages || (targetTabId !== currentActiveTabId && targetTabId !== undefined)) return null;
        const msg = createAIMessageElement(role, text, timestamp);
        aiChatMessages.appendChild(msg);
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
        return msg;
    }

    function renderWelcomeGreeting(tabId = currentActiveTabId) {
        if (!aiChatMessages) return;
        const st = getTabNoraState(tabId);
        const tabSubtitle = (tabId !== null && tabId !== undefined && tabId !== 'default')
            ? `Tab #${tabId} (${st.title || 'New Tab'}) — Independent NORA for this tab.`
            : 'Ask anything — Maths, Reasoning, Coding, or general help.';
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
                    <p>${escapeHtml(tabSubtitle)}</p>
                </div>
            </div>
        `;
    }

    function activateNoraForTab(tabId, tabMeta = null) {
        if (tabId === null || tabId === undefined) return;
        const freshMeta = tabMeta || tabMetaMap.get(tabId) || null;
        const st = getTabNoraState(tabId);
        if (freshMeta) {
            if (freshMeta.title) st.title = freshMeta.title;
            if (freshMeta.url) st.url = freshMeta.url;
        }
        currentNoraSessionId = st.sessionId || null;
        updateTabNoraPill(tabId, freshMeta);
        if (aiChatMessages) {
            aiChatMessages.innerHTML = '';
            if (st.messages.length > 0) {
                st.messages.forEach((m) => appendAIMessage(m.role, m.text, m.timestamp, tabId, { skipStore: true }));
            } else {
                renderWelcomeGreeting(tabId);
            }
            for (const entry of activeNoraStreams.values()) {
                if (entry && entry.tabId === tabId && entry.el) {
                    aiChatMessages.appendChild(entry.el);
                }
            }
            aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
        }
        if (aiAssistantPanel && aiAssistantPanel.classList.contains('active')) {
            inspectAndReportTabProblems(tabId);
        } else if (aiTabDiagnosisBanner) {
            aiTabDiagnosisBanner.style.display = 'none';
        }
    }
    window.__noraActivateForTab = activateNoraForTab;
    window.__noraOnTabUpdated = (tab) => {
        if (!tab || tab.id == null) return;
        const st = getTabNoraState(tab.id);
        if (tab.title) st.title = tab.title;
        if (tab.url) st.url = tab.url;
        if (tab.id === currentActiveTabId) {
            updateTabNoraPill(tab.id, tab);
            if (!tab.isLoading && aiAssistantPanel && aiAssistantPanel.classList.contains('active')) {
                inspectAndReportTabProblems(tab.id);
            }
        }
    };
    window.__noraOnTabClosed = (closedId, nextActiveId = null, nextMeta = null) => {
        if (closedId != null) {
            tabNoraStates.delete(closedId);
            const uid = currentNoraUser ? currentNoraUser.id : 'default';
            if (window.noraAPI && window.noraAPI.clearNoraChat) {
                window.noraAPI.clearNoraChat(uid, closedId).catch(() => {});
            }
        }
        if (nextActiveId != null) {
            activateNoraForTab(nextActiveId, nextMeta);
        }
    };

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
        const tabId = currentActiveTabId;
        const session = await window.noraAPI.getNoraSession(currentNoraUser.id, sessionId, tabId);
        if (!session) return;
        const st = getTabNoraState(tabId);
        st.sessionId = session.id;
        st.messages = [];
        currentNoraSessionId = session.id;
        if (aiChatMessages) {
            aiChatMessages.innerHTML = '';
            if (Array.isArray(session.messages) && session.messages.length > 0) {
                session.messages.forEach((m) => appendAIMessage(m.role, m.text, m.timestamp, tabId));
            } else {
                renderWelcomeGreeting(tabId);
            }
        }
    }

    async function applyNoraState(state) {
        updateUserPillUI(state);
        activateNoraForTab(currentActiveTabId);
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
            const sidePanelW = next && !isFullscreen
                ? Math.max(200, Math.min(380, Math.round(aiAssistantPanel.getBoundingClientRect().width) || 380))
                : 0;
            lastReportedRightPanelWidth = sidePanelW;
            await window.noraAPI.setRightPanelWidth(sidePanelW);
        }
        syncOverlayState();
        if (!isFullscreen) {
            reportViewBounds();
        }
        if (next) {
            const wasInit = noraStateInitialized;
            await initNoraPanelState();
            if (wasInit) {
                activateNoraForTab(currentActiveTabId);
            }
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
            if (aiChatMessages && entry.tabId === currentActiveTabId) {
                aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
            }
        });
    }

    if (window.noraAPI.onNoraSearchStatus) {
        window.noraAPI.onNoraSearchStatus((data) => {
            if (!data || !data.requestId) return;
            const entry = activeNoraStreams.get(data.requestId);
            if (!entry) return;
            const phrase = data.phrase || 'बस 1 sec';
            if (entry.el && !entry.text) {
                const bodyEl = entry.el.querySelector('.ai-msg-body');
                if (bodyEl) {
                    bodyEl.textContent = `${phrase}...`;
                }
            }
            if (liveVoiceCallActive) {
                setVoiceCallStatusUI('thinking', phrase);
                setVcLivePill(phrase);
            } else {
                setDesktopTtsStatus(phrase, 2500);
            }
            if (liveVoiceCallActive || autoVoiceEnabled) {
                queueSpeechChunk(phrase);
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
            if (autoVoiceEnabled || liveVoiceCallActive) {
                flushStreamingSpeech(entry, false);
            }
        });
    }

    if (window.noraAPI.onNoraStreamDone) {
        window.noraAPI.onNoraStreamDone((data) => {
            if (!data || !data.requestId) return;
            const entry = activeNoraStreams.get(data.requestId);
            if (!entry) return;
            const entryTabId = entry.tabId !== undefined ? entry.tabId : data.tabId;
            const tabState = getTabNoraState(entryTabId);
            const finalText = data.text || entry.text || 'No response generated.';
            entry.text = finalText;
            if (data.spokenText) {
                entry.spokenText = data.spokenText;
            }
            if (data.sessionId) {
                tabState.sessionId = data.sessionId;
                if (entryTabId === currentActiveTabId) currentNoraSessionId = data.sessionId;
            }
            tabState.messages.push({ role: 'assistant', text: finalText, timestamp: new Date().toISOString() });
            if (tabState.messages.length > 60) tabState.messages.shift();
            if (entry.el) {
                entry.el.classList.remove('streaming');
                const bodyEl = entry.el.querySelector('.ai-msg-body');
                if (bodyEl) {
                    bodyEl.innerHTML = formatNoraMarkdown(finalText);
                    entry.el.dataset.rawText = finalText;
                }
                if (aiChatMessages && entryTabId === currentActiveTabId) {
                    aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
                }
            }
            activeNoraStreams.delete(data.requestId);
            updateSendButtonState();
            const alreadySpoken = spokenRequestIds.has(data.requestId);
            if (!alreadySpoken) spokenRequestIds.add(data.requestId);
            const spokenQueued = (!alreadySpoken && (autoVoiceEnabled || liveVoiceCallActive) && !entry.speechMuted) ? flushStreamingSpeech(entry, true) : false;
            if (!spokenQueued && liveVoiceCallActive && !voiceCallMuted && !isSpeaking && !activeVoiceSession && activeNoraStreams.size === 0) {
                isProcessing = false;
                setVoiceCallStatusUI('listening', 'Listening...');
                clearTimeout(voiceCallRearmTimer);
                if (liveVoiceCallActive && !voiceCallMuted && !activeVoiceSession && activeNoraStreams.size === 0) {
                    if (typeof window.__noraResumeVoiceListening === 'function') {
                        window.__noraResumeVoiceListening();
                    } else {
                        startVoiceListening();
                    }
                }
            }
        });
    }

    function sanitizeAiUiError(msg) {
        const raw = String(msg || 'NORA could not respond.');
        return /tool.?choice|called a tool|tool_use_failed|function.?call/i.test(raw)
            ? 'NORA could not complete that response cleanly. Please try again.'
            : raw;
    }

    if (window.noraAPI.onNoraStreamError) {
        window.noraAPI.onNoraStreamError((data) => {
            if (!data || !data.requestId) return;
            const entry = activeNoraStreams.get(data.requestId);
            if (!entry) return;
            const entryTabId = entry.tabId !== undefined ? entry.tabId : data.tabId;
            const tabState = getTabNoraState(entryTabId);
            const errText = sanitizeAiUiError(data.error);
            if (liveVoiceCallActive) setVoiceDebugStep(errText, true);
            tabState.messages.push({ role: 'assistant', text: errText, timestamp: new Date().toISOString() });
            if (entry.el) {
                entry.el.classList.remove('streaming');
                const bodyEl = entry.el.querySelector('.ai-msg-body');
                if (bodyEl) {
                    bodyEl.innerHTML = formatNoraMarkdown(errText);
                    entry.el.dataset.rawText = errText;
                }
                if (aiChatMessages && entryTabId === currentActiveTabId) {
                    aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
                }
            }
            activeNoraStreams.delete(data.requestId);
            updateSendButtonState();
            let errSpoken = false;
            if (autoVoiceEnabled) {
                const listenBtn = entry.el ? entry.el.querySelector('.ai-listen-btn') : null;
                errSpoken = speakNoraText(errText, listenBtn);
            }
            if (liveVoiceCallActive && !voiceCallMuted && !isSpeaking && !activeVoiceSession && !errSpoken) {
                setVoiceCallStatusUI('listening', 'Listening...');
                clearTimeout(voiceCallRearmTimer);
                if (activeNoraStreams.size === 0) {
                    if (typeof window.__noraResumeVoiceListening === 'function') {
                        window.__noraResumeVoiceListening();
                    } else {
                        startVoiceListening();
                    }
                }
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
            activateNoraForTab(privTab.id, privTab);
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
            activateNoraForTab(privTab.id, privTab);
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

    async function openOrNavigateSearchUrl(url) {
        if (!url) return false;
        try {
            const activeTab = (window.noraAPI && window.noraAPI.getActiveTab)
                ? await window.noraAPI.getActiveTab().catch(() => null)
                : null;
            if (activeTab && (!activeTab.url || /^nora:\/\/newtab/i.test(activeTab.url) || activeTab.url === 'about:blank') && window.noraAPI && window.noraAPI.navigate) {
                await window.noraAPI.navigate(url);
                return true;
            }
        } catch (_) {}
        return await openUrlInNoraTab(url);
    }

    function buildSiteSearchUrl(siteRaw, query) {
        const site = String(siteRaw || '').toLowerCase().replace(/\s*website\s*/gi, ' ').trim();
        const q = String(query || '').trim();
        if (!q) return null;
        const enc = encodeURIComponent(q);
        if (/^(?:youtube|yt|यूट्यूब|योटुब)$/i.test(site)) return { label: 'YouTube', url: `https://www.youtube.com/results?search_query=${enc}` };
        if (/^(?:google|गूगल|गुगल)$/i.test(site)) return { label: 'Google', url: `https://www.google.com/search?q=${enc}` };
        if (/^(?:amazon|अमेज़न)$/i.test(site)) return { label: 'Amazon', url: `https://www.amazon.in/s?k=${enc}` };
        if (/^(?:flipkart|फ्लिपकार्ट)$/i.test(site)) return { label: 'Flipkart', url: `https://www.flipkart.com/search?q=${enc}` };
        if (/^(?:github|गिटहब)$/i.test(site)) return { label: 'GitHub', url: `https://github.com/search?q=${enc}` };
        if (/^(?:wikipedia|wiki|विकिपीडिया)$/i.test(site)) return { label: 'Wikipedia', url: `https://en.wikipedia.org/w/index.php?search=${enc}` };
        if (/^(?:reddit)$/i.test(site)) return { label: 'Reddit', url: `https://www.reddit.com/search/?q=${enc}` };
        if (/^(?:linkedin|लिंक्डइन)$/i.test(site)) return { label: 'LinkedIn', url: `https://www.linkedin.com/jobs/search/?keywords=${enc}` };
        if (/^(?:naukri|नौकरी)$/i.test(site)) return { label: 'Naukri', url: `https://www.naukri.com/jobs-in-india?k=${enc}` };
        if (/^(?:indeed)$/i.test(site)) return { label: 'Indeed', url: `https://in.indeed.com/jobs?q=${enc}` };
        if (/^(?:internshala)$/i.test(site)) return { label: 'Internshala', url: `https://internshala.com/internships/keywords-${enc}/` };
        if (/^(?:bing)$/i.test(site)) return { label: 'Bing', url: `https://www.bing.com/search?q=${enc}` };
        if (/^(?:duckduckgo|ddg)$/i.test(site)) return { label: 'DuckDuckGo', url: `https://duckduckgo.com/?q=${enc}` };
        if (/^(?:x|twitter)$/i.test(site)) return { label: 'X', url: `https://x.com/search?q=${enc}` };
        if (/^(?:web|internet|browser|नेट|वेब|इंटरनेट)$/i.test(site)) return { label: 'Google', url: `https://www.google.com/search?q=${enc}` };
        if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(site)) {
            return { label: site, url: `https://www.google.com/search?q=${encodeURIComponent(`site:${site} ${q}`)}` };
        }
        return { label: siteRaw.trim() || 'Web', url: `https://www.google.com/search?q=${encodeURIComponent(`${siteRaw.trim()} ${q}`)}` };
    }

    async function tryHandleBrowserCommand(rawText) {
        const rawTrimmed = String(rawText || '').trim();
        if (!rawTrimmed) return false;
        if (rawTrimmed.endsWith('?')) return false;

        const text = rawTrimmed.replace(/[।.!]+$/, '');
        if (!text) return false;

        const isHaryanvi = voiceSettings.mode === 'haryanvi';
        const cmdTabId = currentActiveTabId;
        const confirmAction = (msg, spokenMsg = null) => {
            if (!liveVoiceCallActive) appendAIMessage('assistant', msg, new Date().toISOString(), cmdTabId);
            if (window.noraAPI && window.noraAPI.recordNoraExchange) {
                const uid = currentNoraUser ? currentNoraUser.id : 'default';
                const cmdSt = getTabNoraState(cmdTabId);
                window.noraAPI.recordNoraExchange(uid, cmdSt.sessionId || currentNoraSessionId, rawTrimmed, msg)
                    .then((res) => {
                        if (res && res.sessionId) {
                            cmdSt.sessionId = res.sessionId;
                            if (cmdTabId === currentActiveTabId) currentNoraSessionId = res.sessionId;
                        }
                    })
                    .catch(() => {});
            }
            if (autoVoiceEnabled) speakNoraText(spokenMsg || msg);
            return true;
        };

        // 0. Direct Website / Web Search Commands (run before isQuestionLike so queries containing "tutorial/guide" still navigate cleanly)
        const isJobReq = /\b(jobs?|hiring|vacancy|vacancies|post\s+hui|24h)\b/i.test(text) && !/\b(linkedin|naukri|indeed|internshala)\s+(?:website\s+)?(?:pe|par)\b/i.test(text);
        if (!isJobReq) {
            const activeSiteSearch = text.match(/^(?:(?:is|this|current|active)\s+(?:website|site|page)\s+(?:pe|par|mein|me)\s+(.+?)\s+(?:search|khojo|dhundo)(?:\s+karo|\s+do)?|search\s+(.+?)\s+on\s+(?:this|current|active)\s+(?:website|site|page))$/i);
            if (activeSiteSearch) {
                const q = (activeSiteSearch[1] || activeSiteSearch[2] || '').trim();
                if (q) {
                    const activeTab = (window.noraAPI && window.noraAPI.getActiveTab) ? await window.noraAPI.getActiveTab().catch(() => null) : null;
                    let activeHost = '';
                    try { activeHost = activeTab && activeTab.url ? new URL(activeTab.url).hostname.replace(/^www\./i, '') : ''; } catch (_) {}
                    let target = null;
                    if (activeHost && !/^nora/i.test(activeHost)) {
                        const baseSite = activeHost.split('.')[0];
                        target = buildSiteSearchUrl(baseSite, q);
                        if (!target || target.url.includes(`google.com/search?q=${encodeURIComponent(baseSite)}`)) {
                            target = { label: activeHost, url: `https://www.google.com/search?q=${encodeURIComponent(`site:${activeHost} ${q}`)}` };
                        }
                    } else {
                        target = buildSiteSearchUrl('google', q);
                    }
                    if (target && await openOrNavigateSearchUrl(target.url)) {
                        return confirmAction(
                            `${target.label} पर **[${q}](${target.url})** सर्च कर दिया है — ${target.url}`,
                            isHaryanvi ? `${target.label} पे ${q} सर्च कर दिया भाई।` : `${target.label} पर ${q} सर्च कर दिया है।`
                        );
                    }
                }
            }

            const siteSearchHi = text.match(/^(.+?)\s+(?:website|site)?\s*(?:pe|par|mein|me|पर|पे|में)\s+(.+?)\s+(?:search|khojo|dhundo|सर्च|खोजो|ढूंढो)(?:\s+karo|\s+krdo|\s+kar\s+do|\s+do|\s+करो|\s+कर\s*दो)?$/i);
            const siteSearchEn = text.match(/^search\s+(?:for\s+)?(.+?)\s+(?:on|in)\s+(.+?)(?:\s+website)?$/i);
            if (siteSearchHi || siteSearchEn) {
                const siteName = (siteSearchHi ? siteSearchHi[1] : siteSearchEn[2] || '').trim();
                const q = (siteSearchHi ? siteSearchHi[2] : siteSearchEn[1] || '').trim();
                if (siteName && q) {
                    const built = buildSiteSearchUrl(siteName, q);
                    if (built && await openOrNavigateSearchUrl(built.url)) {
                        return confirmAction(
                            `${built.label} पर **[${q}](${built.url})** सर्च कर दिया है — ${built.url}`,
                            isHaryanvi ? `${built.label} पे ${q} सर्च कर दिया भाई।` : `${built.label} पर ${q} सर्च कर दिया है।`
                        );
                    }
                }
            }

            const webOnlySearch = text.match(/^(?:(?:google|web|internet)\s+(?:pe|par|पर)\s+)?(.+?)\s+(?:search\s+karo|search\s+krdo|search\s+kar\s+do|सर्च\s+करो|सर्च\s+कर\s*दो)$|^search\s+(?:for\s+)?(.+?)(?:\s+on\s+(?:web|the\s+web|google))?$/i);
            if (webOnlySearch) {
                const q = (webOnlySearch[1] || webOnlySearch[2] || '').replace(/^(?:web|internet|google)\s+(?:pe|par|पर)\s+/i, '').trim();
                if (q && !/^(what|who|why|when|where|how|kya|kaun|kab|kaha)\b/i.test(q)) {
                    const url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
                    if (await openOrNavigateSearchUrl(url)) {
                        return confirmAction(
                            `Web पर **[${q}](${url})** सर्च कर दिया है — ${url}`,
                            isHaryanvi ? `ले भाई, ${q} सर्च कर दिया।` : `${q} वेब पर सर्च कर दिया है।`
                        );
                    }
                }
            }
        }

        // Do not hijack explanatory / how-to / detail questions
        const isQuestionLike =
            /\b(what|why|how|when|where|who|which|explain|define|difference|meaning|tutorial|guide|kya\s+hai|kaise|kyu|kyon|tarika|batao|samjhao|poori\s+jankari|puri\s+jankari|detail\s+me|detail\s+mein|full\s+details?|in\s+detail|vistar\s+se)\b|(पूरी\s+जानकारी|डिटेल\s+में|विस्तार\s+से|समझाओ)/i.test(text) ||
            /^open\s+(source|ai|ended|market|heart|book|mind)\b/i.test(text);
        if (isQuestionLike) return false;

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

        // 5. Open Site Commands (English + Hindi/Hinglish + ASR typo tolerant)
        const siteAliases = [
            { re: /\b(?:youtube|yt)\b|यूट्यूब|योटुब|यूटूब|यौतुबे/i, name: 'YouTube', url: 'https://www.youtube.com' },
            { re: /\bgoogle\b|गूगल|गुगल/i, name: 'Google', url: 'https://www.google.com' },
            { re: /\bgithub\b|गिटहब/i, name: 'GitHub', url: 'https://github.com' },
            { re: /\b(?:instagram|insta)\b|इंस्टाग्राम|इंस्टा/i, name: 'Instagram', url: 'https://www.instagram.com' },
            { re: /\bfacebook\b|फेसबुक/i, name: 'Facebook', url: 'https://www.facebook.com' },
            { re: /\bwhatsapp\b|व्हाट्सएप/i, name: 'WhatsApp', url: 'https://web.whatsapp.com' },
            { re: /\bwikipedia\b|विकिपीडिया/i, name: 'Wikipedia', url: 'https://en.wikipedia.org' },
            { re: /\bgmail\b|जीमेल/i, name: 'Gmail', url: 'https://mail.google.com' },
            { re: /\bchatgpt\b|चैटजीपीटी/i, name: 'ChatGPT', url: 'https://chatgpt.com' },
            { re: /\bamazon\b|अमेज़न/i, name: 'Amazon', url: 'https://www.amazon.in' },
            { re: /\bflipkart\b|फ्लिपकार्ट/i, name: 'Flipkart', url: 'https://www.flipkart.com' }
        ];
        const hasOpenVerb = /\b(open|launch|go\s+to|kholo|open\s+karo|chalu|chalao|lagao)\b|खोलो|अपन\s*करो|ओपन\s*करो|चलाओ|लगाओ/i.test(text);
        if (hasOpenVerb) {
            const matchedSite = siteAliases.find((s) => s.re.test(text));
            if (matchedSite && await openUrlInNoraTab(matchedSite.url)) {
                const isHi = /[\u0900-\u097F]/.test(text) || /\b(kholo|karo|mujhe|chalao)\b/i.test(text);
                return confirmAction(
                    isHi ? `${matchedSite.name} खोल दिया दोस्त — ${matchedSite.url}` : `Opening **${matchedSite.name}** — ${matchedSite.url}`,
                    isHi ? `${matchedSite.name} खोल दिया है।` : `Opening ${matchedSite.name}.`
                );
            }
        }

        let navTarget = null;
        const mEn = text.match(/^(?:open|launch|go\s+to)\s+(.+?)(?:\s+in\s+(?:a\s+)?new\s+tab)?$/i);
        const mHi1 = text.match(/^new\s+tab\s+mein\s+(.+?)\s+(?:kholo|open\s+karo|open)$/i);
        const mHi2 = text.match(/^(.+?)\s+(?:open\s+karo|kholo|खोलो|ओपन\s*करो|अपन\s*करो)$/i);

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

    function isLiveScreenQuestion(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return false;
        return /\b(screen|skreen|scren|kya\s+chal|kya\s+chla|chal\s+rha|chal\s+raha|chla\s+rha|dekho|dekh|dikhao|batao\s+kya\s+hai|ye\s+kya\s+hai|yeh\s+kya\s+hai|kya\s+hai\s+ye|is\s+reel|reels?|shorts?|video|page\s+(?:par|pe)|ispe|is\s+pe|samne|saamne|visible|playing|what\s+is\s+on|this\s+page|current\s+page|open\s+tab|this\s+tab|active\s+tab|this\s+screen|my\s+screen|on\s+(?:the\s+|my\s+)?screen|on\s+this\s+(?:page|tab)|what(?:'s|\s+is)\s+this|who\s+is\s+(?:this|in\s+(?:this|the))|summarize\s+(?:this|the)\s+(?:page|tab|article|video)|solve\s+(?:this|screen)\s+quiz|read\s+(?:this|the)\s+(?:page|screen)|explain\s+this(?:\s+(?:page|screen|video|reel))?|describe\s+this|look\s+at\s+this|see\s+this|ye\s+page|ye\s+screen|is\s+page|is\s+tab|tab\s+pe|kya\s+dikh|dikh\s+raha|dikh\s+rha|kya\s+likha|tab\s+mein\s+kya|batao\s+isme|isme\s+kya|page\s+(?:error|problem|issue|not\s+loading))\b|स्क्रीन|ये\s+क्या\s+है|यह\s+क्या\s+है|क्या\s+है\s+ये|इस\s+रील|रील|शॉर्ट्स|वीडियो|कौन\s+है|क्या\s+चल|देखो|सामने|पेज\s+पर|इसपे|बताओ\s+इसमें|इस\s+पेज|इस\s+टैब|क्या\s+दिख|क्या\s+लिखा/i.test(text);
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

        if (currentActiveTabId == null && window.noraAPI && window.noraAPI.getActiveTab) {
            const fallbackTab = await window.noraAPI.getActiveTab().catch(() => null);
            if (fallbackTab && fallbackTab.id != null) {
                currentActiveTabId = fallbackTab.id;
                tabMetaMap.set(fallbackTab.id, { ...(tabMetaMap.get(fallbackTab.id) || {}), ...fallbackTab });
            }
        }
        const targetTabId = currentActiveTabId;
        const targetTabState = getTabNoraState(targetTabId);

        stopNoraSpeech();
        if (!options.skipUserAppend) {
            const attachLabel = attachmentsCopy.length > 0
                ? `\n[Attached: ${attachmentsCopy.map(a => a.fileName).join(', ')}]`
                : '';
            appendAIMessage('user', (options.displayText || rawInputText || 'Attached file') + attachLabel, new Date().toISOString(), targetTabId);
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
            appendAIMessage('assistant', 'Ask NORA service is not available in this environment.', new Date().toISOString(), targetTabId);
            return;
        }

        const replyEl = createAIMessageElement('assistant', '', new Date().toISOString());
        const bodyEl = replyEl ? replyEl.querySelector('.ai-msg-body') : null;
        if (replyEl) {
            replyEl.classList.add('streaming');
            if (bodyEl) {
                bodyEl.innerHTML = '<div class="ai-thinking-wave" aria-label="NORA is thinking"><span></span><span></span><span></span></div>';
            }
            if (targetTabId === currentActiveTabId && aiChatMessages) {
                aiChatMessages.appendChild(replyEl);
                aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
            }
        }

        if (liveVoiceCallActive) {
            setVoiceCallStatusUI('thinking', 'Thinking...');
        }

        const isVoiceTurn = Boolean(liveVoiceCallActive || options.voiceTurn);
        const requestId = `nora_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        activeNoraStreams.set(requestId, { el: replyEl, text: '', spokenOffset: 0, rafPending: false, tabId: targetTabId, voiceTurn: isVoiceTurn });
        updateSendButtonState();

        try {
            if (!noraStateInitialized) {
                await initNoraPanelState().catch(() => {});
            }
            let context = options.pageContext || null;
            const wantsScreen = Boolean(options.includeScreenContext) || isLiveScreenQuestion(text);

            if ((!context || (wantsScreen && !context.screenshotDataUrl)) && window.noraAPI.getActiveTabContext && wantsScreen) {
                const captured = await window.noraAPI.getActiveTabContext({ includeScreenshot: true, tabId: targetTabId }).catch(() => null);
                if (captured) context = captured;
            }
            if (!context) {
                context = {};
            }
            if (context && targetTabId === currentActiveTabId) {
                renderTabDiagnosisBanner(targetTabId, context);
            }
            context = {
                ...context,
                tabId: targetTabId,
                voiceMode: voiceSettings.mode,
                haryanviGender: voiceSettings.haryanviGender,
                voiceCall: Boolean(liveVoiceCallActive),
                voiceTurn: isVoiceTurn,
                includeScreenContext: Boolean(wantsScreen || context.screenshotDataUrl || context.activeMedia),
                attachments: attachmentsCopy
            };

            const uid = currentNoraUser ? currentNoraUser.id : 'default';
            const response = window.noraAPI.askNora
                ? await window.noraAPI.askNora(text, context, requestId, uid, targetTabState.sessionId, targetTabId)
                : await window.noraAPI.askAI(text, context);

            if (response && response.sessionId) {
                targetTabState.sessionId = response.sessionId;
                if (targetTabId === currentActiveTabId) currentNoraSessionId = response.sessionId;
            }

            if (activeNoraStreams.has(requestId)) {
                const streamEntry = activeNoraStreams.get(requestId);
                activeNoraStreams.delete(requestId);
                updateSendButtonState();
                if (replyEl) replyEl.classList.remove('streaming');
                const finalMsg = (response && response.ok === false)
                    ? sanitizeAiUiError(response.error || 'NORA could not respond.')
                    : (response?.text || sanitizeAiUiError(response?.error) || 'No response generated.');
                targetTabState.messages.push({ role: 'assistant', text: finalMsg, timestamp: new Date().toISOString() });
                if (targetTabState.messages.length > 60) targetTabState.messages.shift();
                if (bodyEl && replyEl) {
                    renderAssistantBodyWithLineCopy(bodyEl, finalMsg);
                    replyEl.dataset.rawText = finalMsg;
                }
                if (aiChatMessages && targetTabId === currentActiveTabId) aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
                let spoke = false;
                const alreadySpoken = spokenRequestIds.has(requestId);
                if (!alreadySpoken) spokenRequestIds.add(requestId);
                if (!alreadySpoken && (autoVoiceEnabled || isVoiceTurn) && response && response.ok !== false && !(streamEntry && streamEntry.speechMuted)) {
                    const listenBtn = replyEl ? replyEl.querySelector('.ai-listen-btn') : null;
                    if (streamEntry && streamEntry.streamSpoken) {
                        spoke = flushStreamingSpeech(streamEntry, true);
                    } else {
                        spoke = speakNoraText((response && response.spokenText) ? response.spokenText : finalMsg, listenBtn, isVoiceTurn);
                    }
                }
                if (!spoke && liveVoiceCallActive && !voiceCallMuted && !isSpeaking && !activeVoiceSession) {
                    setVoiceCallStatusUI('listening', 'Listening...');
                    clearTimeout(voiceCallRearmTimer);
                    if (activeNoraStreams.size === 0) {
                        if (typeof window.__noraResumeVoiceListening === 'function') {
                            window.__noraResumeVoiceListening();
                        } else {
                            startVoiceListening();
                        }
                    }
                }
            } else if (liveVoiceCallActive && !voiceCallMuted && !isSpeaking && neuralAudioQueue.length === 0 && !activeVoiceSession && activeNoraStreams.size === 0 && voiceCallPhase === 'THINKING') {
                setVoiceCallStatusUI('listening', 'Listening...');
                startVoiceListening();
            }
        } catch (err) {
            activeNoraStreams.delete(requestId);
            updateSendButtonState();
            if (replyEl) replyEl.classList.remove('streaming');
            const errMsg = sanitizeAiUiError(err && err.message ? `Request error: ${err.message}` : 'Request error: Unknown failure');
            if (bodyEl && replyEl) {
                bodyEl.innerHTML = formatNoraMarkdown(errMsg);
                replyEl.dataset.rawText = errMsg;
            }
            if (liveVoiceCallActive && !voiceCallMuted) {
                setVoiceCallStatusUI('listening', 'Listening...');
                clearTimeout(voiceCallRearmTimer);
                voiceCallRearmTimer = setTimeout(() => {
                    if (liveVoiceCallActive && !voiceCallMuted && !activeVoiceSession && activeNoraStreams.size === 0) {
                        startVoiceListening();
                    }
                }, 400);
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

        const btnClearAllHistory = document.getElementById('btn-clear-all-history');
        if (btnClearAllHistory) {
            btnClearAllHistory.addEventListener('click', async () => {
                if (!currentNoraUser || !window.noraAPI || !window.noraAPI.listNoraSessions || !window.noraAPI.deleteNoraSession) return;
                const sessions = await window.noraAPI.listNoraSessions(currentNoraUser.id).catch(() => []);
                if (Array.isArray(sessions)) {
                    for (const s of sessions) {
                        if (s && s.id) await window.noraAPI.deleteNoraSession(currentNoraUser.id, s.id).catch(() => {});
                    }
                }
                currentNoraSessionId = null;
                renderWelcomeGreeting();
                await refreshHistoryDrawer();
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
                const tabId = currentActiveTabId;
                const tabState = getTabNoraState(tabId);
                if (window.noraAPI.cancelNoraChat) {
                    for (const [reqId, entry] of activeNoraStreams.entries()) {
                        if (!entry || entry.tabId === tabId) {
                            await window.noraAPI.cancelNoraChat(reqId).catch(() => {});
                            activeNoraStreams.delete(reqId);
                        }
                    }
                }
                updateSendButtonState();
                const uid = currentNoraUser ? currentNoraUser.id : 'default';
                tabState.messages = [];
                tabState.lastDiagKey = '';
                if (window.noraAPI.newNoraSession && currentNoraUser) {
                    const session = await window.noraAPI.newNoraSession(uid, `Tab ${tabId || ''} Chat`.trim(), tabId);
                    tabState.sessionId = session ? session.id : null;
                    currentNoraSessionId = tabState.sessionId;
                } else if (window.noraAPI.clearNoraChat) {
                    await window.noraAPI.clearNoraChat(uid, tabId);
                    tabState.sessionId = null;
                    currentNoraSessionId = null;
                }
                if (aiHistoryDrawer) aiHistoryDrawer.style.display = 'none';
                if (aiMoreDropdown) aiMoreDropdown.style.display = 'none';
                if (btnAiHistory) btnAiHistory.classList.remove('active');
                renderWelcomeGreeting(tabId);
            });
        }

        let vcMicStream = null;
        let vcAudioCtx = null;
        let vcHighpassFilter = null;
        let vcHighpassFilter2 = null;
        let vcBandpassFilter = null;
        let vcLowpassFilter = null;
        let vcPeakFilter = null;
        let vcCompressor = null;
        let vcGainNode = null;
        let vcDestNode = null;
        let vcAnalyser = null;
        let vcRafId = null;
        let vcBargeInHits = 0;
        let vcSpeakStartedAt = 0;
        let vcIdlePromptTimer = null;
        let vcIdlePrompted = false;
        let vcSpeechRec = null;
        let vcSpeechRecBroken = false;
        let vcParallelTranscript = '';
        let vcParallelIsFinal = false;
        let vcNearFieldGateOpen = false;
        let vcNearFieldSpeechAt = 0;

        function clearVcIdlePromptTimer() {
            if (vcIdlePromptTimer) {
                clearTimeout(vcIdlePromptTimer);
                vcIdlePromptTimer = null;
            }
        }

        function scheduleVcIdlePrompt() {
            clearVcIdlePromptTimer();
            // Stay silent when user is quiet; never speak unprompted
        }

        function getInstantVoiceGreetingReply(rawText) {
            const raw = String(rawText || '').trim();
            const clean = raw.toLowerCase().replace(/[?!.,।'"]/g, '').replace(/\s+/g, ' ').trim();
            if (!clean) return null;
            const hasHindiScript = /[\u0900-\u097F]/.test(raw);
            const vMode = String(voiceSettings.mode || 'female').toLowerCase();
            const isHaryanvi = vMode === 'haryanvi';
            const isMale = isHaryanvi ? (voiceSettings.haryanviGender !== 'female') : (vMode === 'male');
            if (/^(hi+|hello+|hey+|hlo)$/i.test(clean)) {
                if (isHaryanvi) return 'राम-राम! बता के मदद करूँ?';
                return 'Hello! How can I help you?';
            }
            if (/^(hello+|hi+|hey+)\s+nora$/i.test(clean) || /^(namaste|namaskar|kaise\s+ho|kya\s+haal(\s+hai)?)$/.test(clean) || /^(नमस्ते|नमस्कार|हैलो|हेलो|हाय|कैसे\s+हो)$/.test(clean)) {
                if (isHaryanvi) return 'राम-राम! मैं नोरा हूँ, बता के मदद करूँ?';
                return isMale
                    ? 'Hello! Main NORA hoon, bataiye main aapki kya madad kar sakta hoon?'
                    : 'Hello! Main NORA hoon, bataiye main aapki kya madad kar sakti hoon?';
            }
            if (/^(kya\s+kar\s+(?:rhi|rahi|rha|raha)\s+(?:h|hai|ho)|kya\s+kr\s+(?:rhi|rha|rhe|rahi)\s*(?:h|hai|ho)?|kya\s+kar\s+(?:rhe|rahe)\s+ho|क्या\s+कर\s+रही\s+(?:हो|है)|क्या\s+कर\s+रहे\s+हो|what\s+are\s+you\s+doing|what\s+r\s+u\s+doing|whatcha\s+doing|wyd)(\s+nora)?$/i.test(clean)) {
                if (isHaryanvi) return 'बस तन्ने मदद करण खातर तैयार बैठी सूं! बता के काम है?';
                if (hasHindiScript) return 'मैं अभी आपकी मदद के लिए तैयार हूँ! बताइए क्या काम है?';
                if (/^what|^wyd|^whatcha/i.test(clean)) return 'I am right here ready to help you! What would you like to do?';
                return 'Main abhi aapki madad ke liye ready hoon! Boliye kya kaam hai?';
            }
            if (/^(sun\s+(?:rhi|rahi|rhe|rahe)\s+ho|meri\s+(?:aawaz|awaz)\s+aa\s+(?:rhi|rahi)\s+hai|aawaz\s+aa\s+(?:rhi|rahi)\s+hai|suno|sun\s+nora|hey\s+nora|are\s+you\s+there|can\s+you\s+hear\s+me)(\s+nora)?$/i.test(clean) || /^(सुन\s+रही\s+हो|सुन\s+रहे\s+हो|आवाज़\s+आ\s+रही\s+है)$/.test(clean)) {
                if (isHaryanvi) return 'हाँ भाई, सुण रई सूं! बोल के बात है?';
                if (hasHindiScript) return isMale ? 'हाँ, मैं सुन रहा हूँ! बताइए क्या मदद करूँ?' : 'हाँ, मैं सुन रही हूँ! बताइए क्या मदद करूँ?';
                if (/^are\s+you|^can\s+you/i.test(clean)) return 'Yes, I can hear you clearly! How can I help?';
                return isMale ? 'Haan, main sun raha hoon! Boliye kya madad karoon?' : 'Haan, main sun rahi hoon! Boliye kya madad karoon?';
            }
            if (/^(kuch\s+nahi|kuch\s+nhi|aise\s+hi|nothing|just\s+checking|कुछ\s+नहीं|ऐसे\s+ही)$/i.test(clean)) {
                return hasHindiScript ? 'कोई बात नहीं! जब भी ज़रूरत हो बताइए।' : 'Koi baat nahi! Jab bhi madad chahiye ho bas bol dijiye.';
            }
            return null;
        }

        function isGarbledWhisperNoise(rawText) {
            const t = String(rawText || '').replace(/<\|[^|>]+\|>/g, '').trim();
            if (!t) return true;
            // Reject Hangul (Korean), Arabic/Urdu, CJK, Japanese, Cyrillic scripts
            if (/[\uAC00-\uD7AF\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\u0400-\u04FF]/.test(t)) return true;
            // Require at least 2 meaningful non-punctuation characters
            const meaningful = t.replace(/[\s.,!?;:'"()[\]{}\-–—_…]+/g, '');
            if (meaningful.length < 2) return true;
            const cleaned = t.replace(/[.!?,;:'"\s]+/g, ' ').trim().toLowerCase();
            if (!cleaned) return true;
            // Reject repeated single-syllable echoes like "hai hai hai"
            if (/\b([a-z]{1,4})(?:\s+\1){2,}\b/i.test(cleaned)) return true;
            // Reject pure background filler noise or subtitle hallucinations
            if (/^(oh|ah|uh|um|hm|hmm|eh|mhm|uhh|umm|you|bye|e aí|e ai|entendi|obrigado|terima kasih|merci|thank you|thanks for watching|subtitles by|amara\.org|mbc)$/i.test(cleaned)) {
                return true;
            }
            if (/[öøåäüãõñçčšžðþæœ]/i.test(t)) return true;
            return false;
        }

        // Pixel/particle circle state (blue-green/cyan-violet dots that scatter & re-assemble)
        const VC_PARTICLE_COLORS = ['#38bdf8', '#22d3ee', '#34d399', '#818cf8', '#a78bfa'];
        const vcParticles = Array.from({ length: 200 }, (_, idx) => {
            const angle = (idx / 200) * Math.PI * 2 + (idx % 7) * 0.13;
            const r = Math.sqrt(((idx * 37) % 100) / 100) * 44;
            const hx = 68 + Math.cos(angle) * r;
            const hy = 68 + Math.sin(angle) * r;
            return {
                hx, hy, x: hx, y: hy,
                dx: Math.cos(angle) * (12 + (idx % 15)),
                dy: Math.sin(angle) * (12 + (idx % 15)),
                size: (idx % 3 === 0) ? 3 : 2,
                color: VC_PARTICLE_COLORS[idx % VC_PARTICLE_COLORS.length],
                phase: idx * 0.31
            };
        });

        function renderVcParticles(level) {
            if (!vcCanvas || !liveVoiceCallActive) return;
            const ctx = vcCanvas.getContext('2d');
            if (!ctx) return;
            ctx.clearRect(0, 0, vcCanvas.width, vcCanvas.height);
            const t = performance.now() * 0.003;
            const scatter = voiceCallMuted ? 0 : Math.min(1, level);
            for (const p of vcParticles) {
                const wave = Math.sin(t + p.phase) * (1.2 + scatter * 4);
                const tx = p.hx + p.dx * scatter + wave * 0.6;
                const ty = p.hy + p.dy * scatter + Math.cos(t + p.phase) * (1.2 + scatter * 4) * 0.6;
                p.x += (tx - p.x) * 0.22;
                p.y += (ty - p.y) * 0.22;
                ctx.fillStyle = voiceCallMuted ? 'rgba(148,163,184,0.45)' : p.color;
                ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
            }
        }

        function clampVcOverlayPosition() {
            if (!aiVoiceCallOverlay || aiVoiceCallOverlay.style.display === 'none') return;
            const vw = document.documentElement.clientWidth || window.innerWidth;
            const vh = document.documentElement.clientHeight || window.innerHeight;
            const w = aiVoiceCallOverlay.offsetWidth || 140;
            const h = aiVoiceCallOverlay.offsetHeight || 140;
            const pad = 12;
            const rect = aiVoiceCallOverlay.getBoundingClientRect();
            const left = Math.max(pad, Math.min(vw - w - pad, rect.left));
            const top = Math.max(pad, Math.min(vh - h - pad, rect.top));
            aiVoiceCallOverlay.style.left = `${left}px`;
            aiVoiceCallOverlay.style.top = `${top}px`;
            aiVoiceCallOverlay.style.right = 'auto';
            aiVoiceCallOverlay.style.bottom = 'auto';
        }

        // Make particle circle draggable to any corner/spot strictly inside viewport bounds
        if (aiVoiceCallOverlay) {
            let dragState = null;
            aiVoiceCallOverlay.addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                if (e.target && e.target.closest('button')) return;
                const rect = aiVoiceCallOverlay.getBoundingClientRect();
                dragState = {
                    startX: e.clientX,
                    startY: e.clientY,
                    dx: e.clientX - rect.left,
                    dy: e.clientY - rect.top,
                    moved: false
                };
                try { aiVoiceCallOverlay.setPointerCapture(e.pointerId); } catch (_) {}
            });
            aiVoiceCallOverlay.addEventListener('pointermove', (e) => {
                if (!dragState) return;
                if (!dragState.moved && Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) < 6) {
                    return;
                }
                dragState.moved = true;
                const vw = document.documentElement.clientWidth || window.innerWidth;
                const vh = document.documentElement.clientHeight || window.innerHeight;
                const w = aiVoiceCallOverlay.offsetWidth || 140;
                const h = aiVoiceCallOverlay.offsetHeight || 140;
                const pad = 12;
                const x = Math.max(pad, Math.min(vw - w - pad, e.clientX - dragState.dx));
                const y = Math.max(pad, Math.min(vh - h - pad, e.clientY - dragState.dy));
                aiVoiceCallOverlay.style.left = `${x}px`;
                aiVoiceCallOverlay.style.top = `${y}px`;
                aiVoiceCallOverlay.style.right = 'auto';
                aiVoiceCallOverlay.style.bottom = 'auto';
            });
            const endDrag = (e) => {
                if (e) e.stopPropagation();
                const wasClick = dragState && !dragState.moved;
                dragState = null;
                if (wasClick && liveVoiceCallActive && !voiceCallMuted && !activeVoiceSession && activeNoraStreams.size === 0) {
                    if (voiceCallPhase === 'SPEAKING') {
                        stopNoraSpeech();
                        setVoiceCallStatusUI('listening', 'Listening...');
                    }
                    startVoiceListening();
                }
            };
            aiVoiceCallOverlay.addEventListener('pointerup', endDrag);
            aiVoiceCallOverlay.addEventListener('pointercancel', () => { dragState = null; });
            aiVoiceCallOverlay.addEventListener('click', (e) => e.stopPropagation());
            aiVoiceCallOverlay.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                if (liveVoiceCallActive) endLiveVoiceCall();
            });
            window.addEventListener('resize', clampVcOverlayPosition);
        }

        function stopVcParallelSpeechRec() {
            if (vcSpeechRec) {
                const sr = vcSpeechRec;
                vcSpeechRec = null;
                try { sr.onresult = null; sr.onerror = null; sr.onend = null; sr.abort(); } catch (_) {
                    try { sr.stop(); } catch (__) {}
                }
            }
        }

        function startVcParallelSpeechRec() {
            if (vcSpeechRec || vcSpeechRecBroken || !liveVoiceCallActive || voiceCallMuted || vcMicBlocked || voiceCallPhase === 'SPEAKING' || isSpeaking || isProcessing) return;
            const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SpeechRec) return;
            try {
                const sr = new SpeechRec();
                sr.lang = 'hi-IN';
                sr.continuous = true;
                sr.interimResults = true;
                sr.maxAlternatives = 1;
                vcSpeechRec = sr;
                sr.onresult = (event) => {
                    if (vcSpeechRec !== sr || !liveVoiceCallActive || voiceCallMuted || isSpeaking || voiceCallPhase === 'SPEAKING') return;
                    const gateRecent = !vcAnalyser || vcNearFieldGateOpen || (Date.now() - vcNearFieldSpeechAt <= 1600);
                    if (!gateRecent) return;
                    let combined = '';
                    let latestFinal = false;
                    for (let i = 0; i < event.results.length; i++) {
                        const alt = event.results[i][0];
                        if (alt && typeof alt.confidence === 'number' && alt.confidence > 0 && alt.confidence < 0.35) continue;
                        combined += (alt ? alt.transcript : '') + ' ';
                        if (i === event.results.length - 1) latestFinal = Boolean(event.results[i].isFinal);
                    }
                    const cand = combined.replace(/\s+/g, ' ').trim();
                    if (cand && !isGarbledWhisperNoise(cand)) {
                        vcParallelTranscript = cand;
                        vcParallelIsFinal = latestFinal;
                    }
                };
                sr.onerror = (ev) => {
                    const code = ev && ev.error ? ev.error : '';
                    if (code === 'network' || code === 'service-not-allowed' || code === 'not-allowed') {
                        vcSpeechRecBroken = true;
                    }
                    if (vcSpeechRec === sr) vcSpeechRec = null;
                };
                sr.onend = () => {
                    if (vcSpeechRec === sr) {
                        vcSpeechRec = null;
                        if (liveVoiceCallActive && !voiceCallMuted && !vcSpeechRecBroken && voiceCallPhase === 'LISTENING' && !isSpeaking && !isProcessing) {
                            setTimeout(startVcParallelSpeechRec, 60);
                        }
                    }
                };
                sr.start();
            } catch (_) {
                vcSpeechRec = null;
            }
        }

        function stopVoiceCallMicMeter() {
            stopVcParallelSpeechRec();
            if (vcRafId) {
                cancelAnimationFrame(vcRafId);
                vcRafId = null;
            }
            if (vcVadInterval) {
                clearInterval(vcVadInterval);
                vcVadInterval = null;
            }
            if (vcMicStream) {
                try { vcMicStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
                vcMicStream = null;
            }
            if (vcAudioCtx) {
                try { vcAudioCtx.close(); } catch (_) {}
                vcAudioCtx = null;
            }
            vcHighpassFilter = null;
            vcHighpassFilter2 = null;
            vcBandpassFilter = null;
            vcLowpassFilter = null;
            vcPeakFilter = null;
            vcCompressor = null;
            vcGainNode = null;
            vcDestNode = null;
            vcAnalyser = null;
            vcSilentGain = null;
            vcBargeInHits = 0;
            vcSpeakLevel = 0;
            vcParallelTranscript = '';
            vcParallelIsFinal = false;
            vcNearFieldGateOpen = false;
        }

        let vcVadInterval = null;
        let vcSilentGain = null;
        let vcMicBlocked = false;
        let vcMicInitInProgress = false;
        let vcRecorder = null;
        let vcRecordingCancelled = false;
        let vcRecorderFailCount = 0;

        function hasLiveMicStream() {
            return Boolean(vcMicStream && vcMicStream.active && vcMicStream.getAudioTracks().some(t => t.readyState === 'live'));
        }

        function resumeListeningAfterSpeech(fromBargeIn = false) {
            if (!liveVoiceCallActive || voiceCallMuted || activeVoiceSession) return;
            isSpeaking = false;
            isProcessing = false;
            vcParallelTranscript = '';
            vcParallelIsFinal = false;
            vcNearFieldGateOpen = false;
            if (vcRecorder && vcRecorder.state === 'inactive') {
                vcRecorder = null;
            }
            if (vcMicBlocked) {
                setVoiceCallStatusUI('muted', 'Mic Blocked');
                return;
            }
            if (!hasLiveMicStream()) {
                setVoiceCallStatusUI('listening', 'Listening...');
                if (!vcMicInitInProgress) startVoiceCallMicMeter();
                return;
            }
            setVoiceCallStatusUI('listening', 'Listening...');
            startVcUtteranceRecorder(fromBargeIn);
            startVcParallelSpeechRec();
        }
        window.__noraResumeVoiceListening = resumeListeningAfterSpeech;

        function interruptNoraForBargeIn() {
            vcBargeInHits = 0;
            clearTimeout(voiceCallRearmTimer);
            voiceCallRearmTimer = null;
            if (activeNoraStreams.size > 0 && window.noraAPI && window.noraAPI.cancelNoraChat) {
                for (const reqId of activeNoraStreams.keys()) {
                    window.noraAPI.cancelNoraChat(reqId).catch(() => {});
                }
                activeNoraStreams.clear();
                updateSendButtonState();
            }
            stopNoraSpeech();
            if (vcRecorder) {
                if (vcRecorder.state !== 'inactive') stopActiveVcRecorder(true);
                vcRecorder = null;
            }
            isSpeaking = false;
            isProcessing = false;
            setVoiceDebugStep('');
            resumeListeningAfterSpeech(true);
            setVcLivePill('Listening...');
        }

        setVoiceDebugStep = function setVoiceDebugStepImpl(msg, isError = false) {
            const rawTxt = isError ? String(msg || '').trim() : '';
            const txt = isSuppressedAudioErrorMsg(rawTxt) ? '' : rawTxt;
            if (vcDebugLine) {
                vcDebugLine.textContent = txt;
                vcDebugLine.style.display = txt ? 'block' : 'none';
                vcDebugLine.style.color = '#fca5a5';
            }
            if (aiVoiceDebugLine) {
                if (!txt) {
                    aiVoiceDebugLine.style.display = 'none';
                    aiVoiceDebugLine.textContent = '';
                } else {
                    aiVoiceDebugLine.style.display = 'block';
                    aiVoiceDebugLine.textContent = txt;
                    aiVoiceDebugLine.style.color = '#fca5a5';
                }
            }
        }

        setVcLivePill = function setVcLivePillImpl(text, isError = false) {
            const suppressed = Boolean(isError && isSuppressedAudioErrorMsg(text));
            const cleanText = suppressed ? '' : (text || '');
            if (vcLivePill) {
                vcLivePill.textContent = cleanText;
                vcLivePill.title = cleanText;
                vcLivePill.classList.toggle('is-error', Boolean(isError && !suppressed));
            }
            if (isError && cleanText) {
                setDesktopTtsStatus(cleanText, 4500);
            }
        }

        function updateMicLevelMeters(rms) {
            const pct = voiceCallMuted ? 0 : Math.min(100, Math.max(2, Math.round((rms || 0) * 1100)));
            if (vcMicMeterBar) vcMicMeterBar.style.width = `${pct}%`;
            if (aiVoiceLevelBar) aiVoiceLevelBar.style.width = `${pct}%`;
        }

        function stopActiveVcRecorder(cancel = false) {
            vcRecordingCancelled = cancel;
            const rec = vcRecorder;
            if (!rec) return;
            rec._stopping = true;
            try {
                if (rec.state !== 'inactive') {
                    rec.stop();
                } else if (vcRecorder === rec) {
                    vcRecorder = null;
                }
            } catch (_) {
                if (vcRecorder === rec) vcRecorder = null;
            }
        }

        function startVcUtteranceRecorder(fromBargeIn = false) {
            if (vcRecorder && vcRecorder.state === 'inactive') {
                vcRecorder = null;
            }
            const hasFilteredStream = Boolean(vcDestNode && vcDestNode.stream && vcAudioCtx && vcAudioCtx.state === 'running' && vcDestNode.stream.getAudioTracks().some(t => t.readyState === 'live'));
            const recStream = hasFilteredStream ? vcDestNode.stream : (hasLiveMicStream() ? vcMicStream : (vcDestNode && vcDestNode.stream));
            if (!liveVoiceCallActive || voiceCallMuted || vcMicBlocked || !recStream || vcRecorder || voiceCallPhase === 'SPEAKING' || isSpeaking || isProcessing || vcRecorderFailCount >= 3) return;
            try {
                const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                    ? 'audio/webm;codecs=opus'
                    : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
                let rec = null;
                try {
                    const recOpts = mimeType ? { mimeType, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 };
                    rec = new MediaRecorder(recStream, recOpts);
                } catch (_) {
                    rec = new MediaRecorder(recStream);
                }
                const chunks = [];
                vcRecordingCancelled = false;
                vcRecorder = rec;
                const startedAt = Date.now();
                rec._startedAt = startedAt;
                rec._stopping = false;
                rec._forceSend = false;
                rec._maxRms = 0;
                rec._maxVocalRms = 0;
                rec._speechDetected = Boolean(fromBargeIn);
                rec._speechStartMs = fromBargeIn ? startedAt : 0;
                rec._lastLoudMs = startedAt;

                rec.ondataavailable = (ev) => {
                    if (ev.data && ev.data.size > 0) {
                        chunks.push(ev.data);
                    }
                };
                rec.onerror = (ev) => {
                    if (vcRecorder === rec) vcRecorder = null;
                    const errName = (ev && ev.error && (ev.error.message || ev.error.name)) || 'Recorder error';
                    setVcLivePill(`Mic error: ${errName}`, true);
                    if (liveVoiceCallActive && !voiceCallMuted && !isSpeaking && !isProcessing) {
                        resumeListeningAfterSpeech();
                    }
                };
                rec.onstop = async () => {
                    const wasCancelled = vcRecordingCancelled;
                    const wasForced = Boolean(rec._forceSend || rec._manualHold);
                    const fastDualText = String(rec._fastDualText || '').trim();
                    const speechDurMs = rec._speechDetected && rec._speechStartMs ? (Date.now() - rec._speechStartMs) : 0;
                    const hadSpeech = Boolean(rec._speechDetected) && speechDurMs >= 180 && (rec._maxVocalRms || rec._maxRms || 0) >= 0.020;
                    const analyserFallback = (!vcAnalyser || !vcAudioCtx || vcAudioCtx.state !== 'running');
                    if (vcRecorder === rec) vcRecorder = null;
                    if (fastDualText && !wasCancelled && liveVoiceCallActive && (!voiceCallMuted || wasForced)) {
                        vcIdlePrompted = false;
                        vcRecorderFailCount = 0;
                        const fastGreeting = getInstantVoiceGreetingReply(fastDualText);
                        if (fastGreeting) {
                            appendAIMessage('user', fastDualText);
                            appendAIMessage('assistant', fastGreeting);
                            speakInstantReflexReply(fastGreeting);
                            return;
                        }
                        await sendAIPrompt(fastDualText, { voiceTurn: true });
                        return;
                    }
                    if (wasCancelled || !liveVoiceCallActive || (voiceCallMuted && !wasForced)) return;
                    const blob = chunks.length > 0 ? new Blob(chunks, { type: rec.mimeType || 'audio/webm;codecs=opus' }) : null;
                    if ((!wasForced && !hadSpeech && !(analyserFallback && blob && blob.size >= 1400)) || !blob || blob.size < 250) {
                        if (wasForced && !voiceCallMuted) {
                            const msg = 'No audio captured. Check Windows mic input.';
                            setVcLivePill(msg, true);
                            setDesktopTtsStatus(msg, 4500);
                        }
                        if (!voiceCallMuted && voiceCallPhase === 'LISTENING' && !isSpeaking && !isProcessing) resumeListeningAfterSpeech();
                        return;
                    }
                    isProcessing = true;
                    try {
                        setVoiceDebugStep('');
                        setVoiceCallStatusUI('thinking', 'Thinking...');
                        const arrBuf = await blob.arrayBuffer();
                        const uint8 = new Uint8Array(arrBuf);
                        const res = (window.noraAPI && window.noraAPI.transcribeNoraAudio)
                            ? await window.noraAPI.transcribeNoraAudio(uint8, blob.type || 'audio/webm;codecs=opus', 'auto')
                            : { ok: false, error: 'transcribeNoraAudio IPC missing' };
                        if (!liveVoiceCallActive || (voiceCallMuted && !wasForced)) return;
                        if (res && res.ok && res.text && !isGarbledWhisperNoise(res.text)) {
                            vcIdlePrompted = false;
                            vcRecorderFailCount = 0;
                            const fastGreeting = getInstantVoiceGreetingReply(res.text);
                            if (fastGreeting) {
                                appendAIMessage('user', res.text);
                                appendAIMessage('assistant', fastGreeting);
                                speakInstantReflexReply(fastGreeting);
                                return;
                            }
                            await sendAIPrompt(res.text, { voiceTurn: true });
                        } else if (res && res.error && !/empty transcript|filtered|no clear speech|timed out/i.test(String(res.error))) {
                            const errMsg = `Voice error: ${res.error}`;
                            setVoiceDebugStep(errMsg, true);
                            setVcLivePill(errMsg, true);
                            setDesktopTtsStatus(errMsg, 4500);
                            appendAIMessage('assistant', errMsg);
                        }
                    } catch (err) {
                        const errMsg = `Voice error: ${(err && err.message) || err}`;
                        setVoiceDebugStep(errMsg, true);
                        setVcLivePill(errMsg, true);
                        setDesktopTtsStatus(errMsg, 5500);
                        appendAIMessage('assistant', errMsg);
                        await new Promise(r => setTimeout(r, 900));
                    } finally {
                        isProcessing = false;
                        if (liveVoiceCallActive && !voiceCallMuted && !isSpeaking && neuralAudioQueue.length === 0 && activeNoraStreams.size === 0 && voiceCallPhase !== 'SPEAKING') {
                            resumeListeningAfterSpeech();
                        } else if (liveVoiceCallActive && voiceCallMuted && !isSpeaking && neuralAudioQueue.length === 0 && activeNoraStreams.size === 0 && voiceCallPhase !== 'SPEAKING') {
                            setVoiceCallStatusUI('muted', 'Muted');
                        }
                    }
                };
                rec.start(50);
                vcRecorderFailCount = 0;
            } catch (err) {
                vcRecorder = null;
                vcRecorderFailCount++;
                const recErr = `Recorder error: ${(err && err.message) || err}`;
                setVcLivePill(recErr, true);
                setDesktopTtsStatus(recErr, 5000);
            }
        }

        async function startVoiceCallMicMeter() {
            if (vcMicInitInProgress) return;
            vcMicInitInProgress = true;
            stopVoiceCallMicMeter();
            if (!liveVoiceCallActive) {
                vcMicInitInProgress = false;
                return;
            }
            vcMicBlocked = false;
            vcRecorderFailCount = 0;
            setVcLivePill(voiceCallPhase === 'SPEAKING' ? 'नोरा ब्राउज़र में आपका स्वागत है' : 'Mic Ready');
            if (!voiceCallMuted && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                try {
                    const Ctx = window.AudioContext || window.webkitAudioContext;
                    if (Ctx && !vcAudioCtx) {
                        try {
                            vcAudioCtx = new Ctx({ sampleRate: 16000, latencyHint: 'interactive' });
                        } catch (_) {
                            vcAudioCtx = new Ctx();
                        }
                        if (vcAudioCtx.state === 'suspended') {
                            vcAudioCtx.resume().catch(() => {});
                        }
                    }
                    try {
                        vcMicStream = await navigator.mediaDevices.getUserMedia({
                            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1, sampleRate: 16000, sampleSize: 16 }
                        });
                    } catch (_) {
                        try {
                            vcMicStream = await navigator.mediaDevices.getUserMedia({
                                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 }
                            });
                        } catch (__) {
                            vcMicStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                        }
                    }
                    if (!liveVoiceCallActive || voiceCallMuted) {
                        stopVoiceCallMicMeter();
                        vcMicInitInProgress = false;
                        return;
                    }
                    const micTrack = vcMicStream && vcMicStream.getAudioTracks ? vcMicStream.getAudioTracks()[0] : null;
                    if (micTrack && micTrack.muted) {
                        const mWarn = 'Mic muted in Windows';
                        setVoiceDebugStep(mWarn, true);
                        setVcLivePill(mWarn, true);
                        setDesktopTtsStatus(mWarn, 5000);
                    } else {
                        setVoiceDebugStep('');
                    }
                    if (Ctx) {
                        if (!vcAudioCtx) vcAudioCtx = new Ctx();
                        if (vcAudioCtx.state === 'suspended') {
                            await vcAudioCtx.resume().catch(() => {});
                        }
                        const src = vcAudioCtx.createMediaStreamSource(vcMicStream);
                        // Steep cascaded 140Hz high-pass strips fan hum, AC, traffic & room rumble
                        vcHighpassFilter = vcAudioCtx.createBiquadFilter();
                        vcHighpassFilter.type = 'highpass';
                        vcHighpassFilter.frequency.value = 140;
                        vcHighpassFilter.Q.value = 1.0;
                        vcHighpassFilter2 = vcAudioCtx.createBiquadFilter();
                        vcHighpassFilter2.type = 'highpass';
                        vcHighpassFilter2.frequency.value = 140;
                        vcHighpassFilter2.Q.value = 1.0;
                        // 3200Hz low-pass strips high-frequency hiss above human speech range
                        vcLowpassFilter = vcAudioCtx.createBiquadFilter();
                        vcLowpassFilter.type = 'lowpass';
                        vcLowpassFilter.frequency.value = 3200;
                        vcLowpassFilter.Q.value = 0.85;
                        // 1000Hz–2400Hz presence band boost (centered 1700Hz) highlights close-mic vocal clarity
                        vcPeakFilter = vcAudioCtx.createBiquadFilter();
                        vcPeakFilter.type = 'peaking';
                        vcPeakFilter.frequency.value = 1700;
                        vcPeakFilter.Q.value = 0.7;
                        vcPeakFilter.gain.value = 4.5;
                        vcGainNode = vcAudioCtx.createGain();
                        vcGainNode.gain.value = 1.0;
                        vcAnalyser = vcAudioCtx.createAnalyser();
                        vcAnalyser.fftSize = 1024;
                        vcDestNode = vcAudioCtx.createMediaStreamDestination();
                        vcSilentGain = vcAudioCtx.createGain();
                        vcSilentGain.gain.value = 0;
                        src.connect(vcHighpassFilter);
                        vcHighpassFilter.connect(vcHighpassFilter2);
                        vcHighpassFilter2.connect(vcLowpassFilter);
                        vcLowpassFilter.connect(vcPeakFilter);
                        vcPeakFilter.connect(vcGainNode);
                        vcGainNode.connect(vcAnalyser);
                        vcGainNode.connect(vcDestNode);
                        vcAnalyser.connect(vcSilentGain);
                        vcSilentGain.connect(vcAudioCtx.destination);
                    }
                } catch (err) {
                    vcMicBlocked = true;
                    const errTxt = `Mic error: ${(err && err.message) || err || 'permission denied'}`;
                    setVoiceDebugStep(errTxt, true);
                    setVcLivePill(errTxt, true);
                    setDesktopTtsStatus(errTxt, 6000);
                    appendAIMessage('assistant', errTxt);
                }
            } else if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                vcMicBlocked = true;
                setVoiceDebugStep('Mic unavailable', true);
                setVcLivePill('Mic unavailable', true);
            }
            vcMicInitInProgress = false;
            const timeData = vcAnalyser ? new Uint8Array(vcAnalyser.fftSize) : null;
            const freqData = vcAnalyser ? new Uint8Array(vcAnalyser.frequencyBinCount) : null;
            const MIN_CLOSE_RMS = 0.035;
            const ONSET_CONSECUTIVE_FRAMES = 7; // ~180ms continuous close-mic vocal lock at 25ms steps
            const AMBIENT_WINDOW_SAMPLES = 60; // 1.5s rolling window (60 x 25ms)
            const ambientSamples = [];
            let speechOnsetFrames = 0;
            let speechOnsetStartMs = 0;
            let ambientRMS = 0.005;
            let lastMicLevel = 0;
            const runVadStep = () => {
                if (!liveVoiceCallActive) return;
                if (vcAudioCtx && vcAudioCtx.state === 'suspended') {
                    vcAudioCtx.resume().catch(() => {});
                }
                let rms = 0;
                let peak = 0;
                let vocalRatio = 0;
                if (vcAnalyser && timeData && !voiceCallMuted) {
                    vcAnalyser.getByteTimeDomainData(timeData);
                    let sumSq = 0;
                    for (let i = 0; i < timeData.length; i++) {
                        const v = Math.abs((timeData[i] - 128) / 128);
                        if (v > peak) peak = v;
                        sumSq += v * v;
                    }
                    rms = Math.sqrt(sumSq / timeData.length);
                    if (freqData && vcAudioCtx) {
                        vcAnalyser.getByteFrequencyData(freqData);
                        const sr = vcAudioCtx.sampleRate || 16000;
                        const lowBin = Math.max(1, Math.floor((300 * vcAnalyser.fftSize) / sr));
                        const highBin = Math.min(freqData.length - 1, Math.ceil((2800 * vcAnalyser.fftSize) / sr));
                        let totalEnergy = 0;
                        let vocalBandEnergy = 0;
                        for (let b = 0; b < freqData.length; b++) {
                            const mag = freqData[b] / 255;
                            const e = mag * mag;
                            totalEnergy += e;
                            if (b >= lowBin && b <= highBin) vocalBandEnergy += e;
                        }
                        vocalRatio = totalEnergy > 1e-6 ? (vocalBandEnergy / totalEnergy) : 0;
                    } else {
                        vocalRatio = 1;
                    }
                }
                lastMicLevel = Math.min(1, rms * 14);
                updateMicLevelMeters(rms);

                // Mute recognition/mic gate during NORA TTS playback; allow barge-in only on close-mic energy spike > 5.0x ambientRMS
                const isNoraActiveOutput = (voiceCallPhase === 'SPEAKING' || isSpeaking || Boolean(activeNeuralAudio) || (window.speechSynthesis && window.speechSynthesis.speaking));
                if (isNoraActiveOutput && vcSpeechRec) {
                    stopVcParallelSpeechRec();
                }
                const bargeThresh = Math.max(0.045, ambientRMS * 5.0);
                if (isNoraActiveOutput && !voiceCallMuted && !vcMicBlocked && hasLiveMicStream() && (Date.now() - vcSpeakStartedAt >= 180) && vocalRatio >= 0.65 && rms > bargeThresh) {
                    vcBargeInHits++;
                    if (vcBargeInHits >= 4) {
                        speechOnsetFrames = 0;
                        speechOnsetStartMs = 0;
                        interruptNoraForBargeIn();
                        return;
                    }
                } else {
                    vcBargeInHits = 0;
                }

                // Near-Field Voice Gate: rms >= max(0.035, ambientRMS * 4.2) AND vocalRatio (300-2800Hz) >= 0.65 sustained >= 180ms; 280ms silence cutoff
                if (voiceCallPhase === 'LISTENING' && !voiceCallMuted && !vcMicBlocked && hasLiveMicStream() && !isSpeaking && !isProcessing) {
                    if (!vcSpeechRec && !vcSpeechRecBroken) {
                        startVcParallelSpeechRec();
                    }
                    if (!vcRecorder || vcRecorder.state === 'inactive') {
                        vcRecorder = null;
                        startVcUtteranceRecorder();
                    } else if (!vcRecorder._stopping) {
                        vcRecorder._maxRms = Math.max(vcRecorder._maxRms || 0, rms);
                        vcRecorder._maxVocalRms = Math.max(vcRecorder._maxVocalRms || 0, rms * Math.sqrt(vocalRatio));
                        const speechThresh = Math.max(MIN_CLOSE_RMS, ambientRMS * 4.2);
                        const holdThresh = Math.max(0.020, ambientRMS * 2.6);
                        const isNearFieldHuman = vocalRatio >= 0.65 && rms >= speechThresh;
                        if (!vcRecorder._speechDetected) {
                            if (isNearFieldHuman) {
                                if (speechOnsetFrames === 0) speechOnsetStartMs = Date.now();
                                speechOnsetFrames++;
                                if (speechOnsetFrames >= ONSET_CONSECUTIVE_FRAMES && (Date.now() - speechOnsetStartMs) >= 180) {
                                    speechOnsetFrames = 0;
                                    speechOnsetStartMs = 0;
                                    vcNearFieldGateOpen = true;
                                    vcNearFieldSpeechAt = Date.now();
                                    vcRecorder._speechDetected = true;
                                    vcRecorder._speechStartMs = Date.now();
                                    vcRecorder._lastLoudMs = Date.now();
                                }
                            } else {
                                speechOnsetFrames = 0;
                                speechOnsetStartMs = 0;
                                ambientSamples.push(rms);
                                if (ambientSamples.length > AMBIENT_WINDOW_SAMPLES) ambientSamples.shift();
                                let sumAmb = 0;
                                for (let k = 0; k < ambientSamples.length; k++) sumAmb += ambientSamples[k];
                                ambientRMS = ambientSamples.length > 0 ? (sumAmb / ambientSamples.length) : 0.005;
                                // Refresh rolling pre-roll buffer every 4.5s if pure silence
                                if (Date.now() - vcRecorder._startedAt >= 4500) {
                                    stopActiveVcRecorder(false);
                                }
                            }
                        } else {
                            if (rms >= holdThresh && vocalRatio >= 0.58) {
                                vcRecorder._lastLoudMs = Date.now();
                                vcNearFieldSpeechAt = Date.now();
                            }
                            const silenceElapsed = Date.now() - vcRecorder._lastLoudMs;
                            const speechElapsed = Date.now() - vcRecorder._speechStartMs;
                            if (!vcRecorder._manualHold && ((silenceElapsed >= 300 && speechElapsed >= 180) || speechElapsed >= 4500)) {
                                if (vcParallelTranscript && !isGarbledWhisperNoise(vcParallelTranscript)) {
                                    vcRecorder._fastDualText = vcParallelTranscript;
                                    vcParallelTranscript = '';
                                    vcParallelIsFinal = false;
                                    stopVcParallelSpeechRec();
                                    stopActiveVcRecorder(false);
                                } else {
                                    stopActiveVcRecorder(false);
                                }
                            }
                        }
                    }
                } else {
                    speechOnsetFrames = 0;
                    speechOnsetStartMs = 0;
                }
            };
            vcVadInterval = setInterval(runVadStep, 25);
            const tick = () => {
                if (!liveVoiceCallActive) return;
                const speechPulse = (voiceCallPhase === 'SPEAKING')
                    ? (vcSpeakLevel > 0 ? vcSpeakLevel : ((window.speechSynthesis && window.speechSynthesis.speaking) ? (0.35 + Math.random() * 0.45) : 0.2))
                    : 0;
                const activeLevel = Math.max(lastMicLevel, speechPulse, voiceCallPhase === 'THINKING' ? 0.22 : 0);
                renderVcParticles(activeLevel);
                vcRafId = requestAnimationFrame(tick);
            };
            vcRafId = requestAnimationFrame(tick);
            if (liveVoiceCallActive && !voiceCallMuted && !vcMicBlocked && !isSpeaking && !isProcessing && voiceCallPhase === 'LISTENING') {
                startVcUtteranceRecorder();
                startVcParallelSpeechRec();
            }
        }

        setVoiceCallStatusUI = function setVoiceCallStatusUIImpl(phase, label) {
            voiceCallPhase = String(phase || 'idle').toUpperCase();
            if (voiceCallPhase === 'SPEAKING') {
                vcSpeakStartedAt = Date.now();
                stopVcParallelSpeechRec();
                stopActiveVcRecorder(true);
            }
            if (btnAiMic) btnAiMic.classList.toggle('is-listening', phase === 'listening');
            if (aiVoiceStatus) {
                if (!liveVoiceCallActive && phase !== 'idle') {
                    aiVoiceStatus.style.display = 'flex';
                    aiVoiceStatus.classList.toggle('is-thinking', phase === 'thinking');
                    aiVoiceStatus.classList.toggle('is-speaking', phase === 'speaking');
                    if (aiVoiceStatusText && label) aiVoiceStatusText.textContent = label;
                } else {
                    aiVoiceStatus.style.display = 'none';
                }
            }
            if (aiVoiceCallOverlay) {
                const show = liveVoiceCallActive && phase !== 'idle';
                aiVoiceCallOverlay.style.display = show ? 'flex' : 'none';
                aiVoiceCallOverlay.classList.toggle('is-thinking', phase === 'thinking');
                aiVoiceCallOverlay.classList.toggle('is-speaking', phase === 'speaking');
                aiVoiceCallOverlay.classList.toggle('is-muted', voiceCallMuted || phase === 'muted');
                if (label) {
                    aiVoiceCallOverlay.title = `${label} — Drag to move • Double-click to end`;
                    setVcLivePill(label, false);
                }
                if (show) clampVcOverlayPosition();
            }
            clearVcIdlePromptTimer();
        }

        function setVoiceListeningUI(listening, label = 'Listening...') {
            if (listening) {
                setVoiceCallStatusUI(voiceCallMuted ? 'muted' : 'listening', voiceCallMuted ? 'Muted' : label);
            } else if (!liveVoiceCallActive) {
                setVoiceCallStatusUI('idle', '');
            }
        }

        function endLiveVoiceCall() {
            liveVoiceCallActive = false;
            voiceCallMuted = false;
            isSpeaking = false;
            isProcessing = false;
            vcMicBlocked = false;
            vcRecorderFailCount = 0;
            voiceCallPhase = 'IDLE';
            voiceSessionSeq++;
            consecutiveMicErrors = 0;
            clearTimeout(voiceCallRearmTimer);
            voiceCallRearmTimer = null;
            clearVcIdlePromptTimer();
            vcIdlePrompted = false;
            stopActiveVcRecorder(true);
            stopVoiceCallMicMeter();
            stopNoraSpeech(true);
            stopVoiceInput(true);
            setVcLivePill('Mic Ready');
            setVoiceDebugStep('');
            if (btnVcMute) {
                btnVcMute.classList.remove('is-muted');
                btnVcMute.textContent = 'Mute';
            }
            setVoiceCallStatusUI('idle', '');
            syncAutoVoiceUI();
            if (window.noraAgoraAudioCall && typeof window.noraAgoraAudioCall.leave === 'function') {
                try { window.noraAgoraAudioCall.leave(); } catch (_) {}
            }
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
                try { localStorage.setItem('nora_ai_autospeak_v1', String(autoVoiceEnabled)); } catch (_) {}
                if (!autoVoiceEnabled) {
                    if (liveVoiceCallActive) endLiveVoiceCall();
                    else stopNoraSpeech(true);
                } else {
                    stopNoraSpeech(true);
                }
                syncAutoVoiceUI();
            });
        }
        syncAutoVoiceUI();

        if (btnNoraVoiceMode) {
            btnNoraVoiceMode.addEventListener('click', () => {
                if (liveVoiceCallActive) {
                    endLiveVoiceCall();
                    return;
                }
                liveVoiceCallActive = true;
                voiceCallMuted = false;
                autoVoiceEnabled = true;
                isSpeaking = false;
                isProcessing = false;
                vcMicBlocked = false;
                vcRecorderFailCount = 0;
                consecutiveMicErrors = 0;
                if (btnVcMute) {
                    btnVcMute.classList.remove('is-muted');
                    btnVcMute.textContent = 'Mute';
                }
                syncAutoVoiceUI();
                stopNoraSpeech(true);
                stopVoiceInput(true);
                const greetHindi = 'नोरा ब्राउज़र में आपका स्वागत है';
                setVoiceCallStatusUI('speaking', greetHindi);
                startVoiceCallMicMeter();
                // Welcome the user in Hindi right away while mic arms; listening starts cleanly after greeting ends
                const welcomeQueued = speakNoraText(greetHindi);
                if (!welcomeQueued) {
                    setVoiceCallStatusUI('listening', 'Listening...');
                    startVoiceListening();
                } else {
                    // Safety fallback only if greeting TTS stalls completely
                    clearTimeout(voiceCallRearmTimer);
                    voiceCallRearmTimer = setTimeout(() => {
                        if (liveVoiceCallActive && !voiceCallMuted && !activeNeuralAudio && activeNoraStreams.size === 0 && !vcRecorder) {
                            isSpeaking = false;
                            isProcessing = false;
                            resumeListeningAfterSpeech();
                        }
                    }, 6500);
                }
                // Optional audio-only Agora RTC hook (Communication profile, zero video) if configured
                try {
                    const agoraAppId = localStorage.getItem('nora_agora_app_id');
                    const agoraChannel = localStorage.getItem('nora_agora_channel');
                    if (agoraAppId && agoraChannel && window.noraAgoraAudioCall && typeof window.noraAgoraAudioCall.joinAudioOnly === 'function') {
                        window.noraAgoraAudioCall.joinAudioOnly({ appId: agoraAppId, channel: agoraChannel, token: localStorage.getItem('nora_agora_token') || null });
                    }
                } catch (_) {}
            });
        }

        if (btnVcSendNow) {
            let talkDownAt = 0;
            btnVcSendNow.addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                if (!liveVoiceCallActive || voiceCallMuted) return;
                talkDownAt = Date.now();
                if (isSpeaking) {
                    stopNoraSpeech();
                    isSpeaking = false;
                    isProcessing = false;
                    resumeListeningAfterSpeech();
                }
                if (vcRecorder && vcRecorder.state === 'recording') {
                    vcRecorder._manualHold = true;
                    vcRecorder._forceSend = true;
                    vcRecorder._speechDetected = true;
                }
            });
            btnVcSendNow.addEventListener('pointerup', (e) => {
                e.stopPropagation();
                if (!liveVoiceCallActive || voiceCallMuted) return;
                const heldMs = talkDownAt ? (Date.now() - talkDownAt) : 0;
                talkDownAt = 0;
                if (heldMs >= 320 && vcRecorder && vcRecorder.state !== 'inactive') {
                    vcRecorder._manualHold = false;
                    vcRecorder._forceSend = true;
                    vcRecorder._speechDetected = true;
                    stopActiveVcRecorder(false);
                }
            });
            btnVcSendNow.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!liveVoiceCallActive || voiceCallMuted) return;
                if (isSpeaking) {
                    stopNoraSpeech();
                    isSpeaking = false;
                    isProcessing = false;
                    resumeListeningAfterSpeech();
                    return;
                }
                if (vcRecorder && vcRecorder.state !== 'inactive') {
                    vcRecorder._manualHold = false;
                    vcRecorder._forceSend = true;
                    vcRecorder._speechDetected = true;
                    stopActiveVcRecorder(false);
                } else {
                    isSpeaking = false;
                    isProcessing = false;
                    resumeListeningAfterSpeech();
                }
            });
        }

        if (btnVcMute) {
            btnVcMute.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!liveVoiceCallActive) return;
                voiceCallMuted = !voiceCallMuted;
                btnVcMute.classList.toggle('is-muted', voiceCallMuted);
                btnVcMute.textContent = voiceCallMuted ? 'Unmute' : 'Mute';
                if (voiceCallMuted) {
                    const hasVcSpeech = Boolean(vcRecorder && vcRecorder.state !== 'inactive' && (vcRecorder._speechDetected || (vcRecorder._maxRms || 0) >= 0.0028));
                    if (hasVcSpeech) {
                        vcRecorder._manualHold = false;
                        vcRecorder._forceSend = true;
                        vcRecorder._speechDetected = true;
                        stopActiveVcRecorder(false);
                        if (vcVadInterval) {
                            clearInterval(vcVadInterval);
                            vcVadInterval = null;
                        }
                        setVoiceCallStatusUI('thinking', 'Thinking...');
                        setTimeout(() => {
                            if (voiceCallMuted) stopVoiceCallMicMeter();
                        }, 80);
                    } else {
                        stopActiveVcRecorder(true);
                        stopVoiceCallMicMeter();
                        setVoiceCallStatusUI('muted', 'Muted');
                    }
                    if (activeVoiceSession) {
                        const hasSessionSpeech = Boolean(
                            (activeVoiceSession.type === 'webspeech' && activeVoiceSession.finalText && activeVoiceSession.finalText.trim()) ||
                            (activeVoiceSession.type === 'recorder' && activeVoiceSession.hasRealSpeech)
                        );
                        stopVoiceInput(!hasSessionSpeech);
                    }
                } else {
                    stopNoraSpeech(true);
                    setVoiceCallStatusUI('listening', 'Listening...');
                    startVoiceCallMicMeter();
                }
            });
        }

        if (btnVcEnd) {
            btnVcEnd.addEventListener('click', (e) => {
                e.stopPropagation();
                endLiveVoiceCall();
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
                let stream = null;
                try {
                    stream = await navigator.mediaDevices.getUserMedia({
                        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1, sampleRate: 16000, sampleSize: 16 }
                    });
                } catch (_) {
                    stream = await navigator.mediaDevices.getUserMedia({
                        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 }
                    });
                }
                const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                    ? 'audio/webm;codecs=opus'
                    : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
                let recorder = null;
                try {
                    recorder = mimeType
                        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 16000 })
                        : new MediaRecorder(stream, { audioBitsPerSecond: 16000 });
                } catch (_) {
                    recorder = new MediaRecorder(stream);
                }
                const chunks = [];
                const session = { type: 'recorder', recorder, stream, cancelled: false, vadInterval: null, audioCtx: null };
                activeVoiceSession = session;
                setVoiceListeningUI(true, 'Listening... (auto-sends on pause)');

                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) {
                        let audioCtx = null;
                        try { audioCtx = new AudioCtx({ sampleRate: 16000, latencyHint: 'interactive' }); }
                        catch (_) { audioCtx = new AudioCtx(); }
                        const source = audioCtx.createMediaStreamSource(stream);
                        const hp1 = audioCtx.createBiquadFilter();
                        hp1.type = 'highpass';
                        hp1.frequency.value = 140;
                        hp1.Q.value = 1.0;
                        const hp2 = audioCtx.createBiquadFilter();
                        hp2.type = 'highpass';
                        hp2.frequency.value = 140;
                        hp2.Q.value = 1.0;
                        const lp = audioCtx.createBiquadFilter();
                        lp.type = 'lowpass';
                        lp.frequency.value = 3200;
                        lp.Q.value = 0.85;
                        const peak = audioCtx.createBiquadFilter();
                        peak.type = 'peaking';
                        peak.frequency.value = 1700;
                        peak.Q.value = 0.7;
                        peak.gain.value = 4.5;
                        const analyser = audioCtx.createAnalyser();
                        analyser.fftSize = 1024;
                        source.connect(hp1);
                        hp1.connect(hp2);
                        hp2.connect(lp);
                        lp.connect(peak);
                        peak.connect(analyser);
                        session.audioCtx = audioCtx;
                        const dataArr = new Uint8Array(analyser.fftSize);
                        const freqArr = new Uint8Array(analyser.frequencyBinCount);
                        const MIN_CLOSE_FB = 0.035;
                        const fbAmbientSamples = [];
                        let fbAmbient = 0.005;
                        let heardSpeech = false;
                        let speechStartAt = 0;
                        let onsetStartAt = 0;
                        let speechFrames = 0;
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
                            analyser.getByteFrequencyData(freqArr);
                            const sr = audioCtx.sampleRate || 16000;
                            const lowB = Math.max(1, Math.floor((300 * analyser.fftSize) / sr));
                            const highB = Math.min(freqArr.length - 1, Math.ceil((2800 * analyser.fftSize) / sr));
                            let totE = 0;
                            let vocE = 0;
                            for (let b = 0; b < freqArr.length; b++) {
                                const m = freqArr[b] / 255;
                                const e = m * m;
                                totE += e;
                                if (b >= lowB && b <= highB) vocE += e;
                            }
                            const vRatio = totE > 1e-6 ? (vocE / totE) : 0;
                            updateMicLevelMeters(rms);
                            const thr = Math.max(MIN_CLOSE_FB, fbAmbient * 4.2);
                            const holdThrFb = Math.max(0.020, fbAmbient * 2.6);
                            if ((!heardSpeech && vRatio >= 0.65 && rms >= thr) || (heardSpeech && vRatio >= 0.58 && rms >= holdThrFb)) {
                                if (speechFrames === 0) onsetStartAt = Date.now();
                                speechFrames++;
                                if (speechFrames >= 7 && (Date.now() - onsetStartAt) >= 180) {
                                    if (!heardSpeech) speechStartAt = Date.now();
                                    heardSpeech = true;
                                    vcIdlePrompted = false;
                                    clearVcIdlePromptTimer();
                                }
                                silentSince = null;
                            } else if (heardSpeech) {
                                if (!silentSince) silentSince = Date.now();
                                else if ((Date.now() - silentSince >= 300 && (Date.now() - speechStartAt) >= 180) || (Date.now() - speechStartAt) >= 4500) {
                                    session.hasRealSpeech = true;
                                    stopVoiceInput(false);
                                }
                            } else {
                                speechFrames = 0;
                                onsetStartAt = 0;
                                fbAmbientSamples.push(rms);
                                if (fbAmbientSamples.length > 60) fbAmbientSamples.shift();
                                let sumF = 0;
                                for (let k = 0; k < fbAmbientSamples.length; k++) sumF += fbAmbientSamples[k];
                                fbAmbient = fbAmbientSamples.length > 0 ? (sumF / fbAmbientSamples.length) : 0.005;
                            }
                        }, 25);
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
                    if (session.cancelled || !session.hasRealSpeech) {
                        setVoiceListeningUI(false);
                        if (!session.cancelled && liveVoiceCallActive && !voiceCallMuted) {
                            setVoiceCallStatusUI('listening', 'Listening...');
                            clearTimeout(voiceCallRearmTimer);
                            voiceCallRearmTimer = setTimeout(() => {
                                if (liveVoiceCallActive && !voiceCallMuted && !activeVoiceSession) startVoiceListening();
                            }, 150);
                        }
                        return;
                    }
                    setVoiceListeningUI(true, 'Transcribing...');
                    try {
                        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm;codecs=opus' });
                        if (blob.size < 450) {
                            setVoiceListeningUI(false);
                            setDesktopTtsStatus('Recording too short — speak closer to mic.', 3500);
                            if (liveVoiceCallActive && !voiceCallMuted) {
                                setVoiceCallStatusUI('listening', 'Listening...');
                                clearTimeout(voiceCallRearmTimer);
                                if (!activeVoiceSession) startVoiceListening();
                            }
                            return;
                        }
                        const arrBuf = await blob.arrayBuffer();
                        const res = window.noraAPI.transcribeNoraAudio
                            ? await window.noraAPI.transcribeNoraAudio(new Uint8Array(arrBuf), blob.type || 'audio/webm;codecs=opus', 'auto')
                            : { ok: false, error: 'Transcription IPC not available.' };
                        setVoiceListeningUI(false);
                        if (res && res.ok && res.text && !isGarbledWhisperNoise(res.text)) {
                            vcIdlePrompted = false;
                            if (!liveVoiceCallActive && aiPromptInput) {
                                aiPromptInput.value = res.text;
                                autoResizeAiInput();
                            }
                            const fastGreeting = getInstantVoiceGreetingReply(res.text);
                            if (fastGreeting) {
                                if (!liveVoiceCallActive && aiPromptInput) {
                                    aiPromptInput.value = '';
                                    autoResizeAiInput();
                                }
                                appendAIMessage('user', res.text);
                                appendAIMessage('assistant', fastGreeting);
                                speakInstantReflexReply(fastGreeting);
                                return;
                            }
                            sendAIPrompt(res.text, { voiceCallOnly: liveVoiceCallActive, voiceTurn: true });
                        } else {
                            const nonFatalEmpty = !res || (res.ok && res.filtered) || /empty transcript|filtered|no clear speech/i.test(String(res.error || ''));
                            if (!nonFatalEmpty && res && res.error) {
                                const errTxt = `STT Error: ${res.error}`;
                                setDesktopTtsStatus(errTxt, 4500);
                                if (!liveVoiceCallActive) appendAIMessage('assistant', errTxt);
                            }
                            if (liveVoiceCallActive) {
                                setVoiceCallStatusUI('listening', 'Listening...');
                                clearTimeout(voiceCallRearmTimer);
                                voiceCallRearmTimer = setTimeout(() => {
                                    if (liveVoiceCallActive && !activeVoiceSession) startVoiceListening();
                                }, 120);
                            }
                        }
                    } catch (err) {
                        setVoiceListeningUI(false);
                        if (liveVoiceCallActive) {
                            setVoiceCallStatusUI('listening', 'Listening...');
                            clearTimeout(voiceCallRearmTimer);
                            voiceCallRearmTimer = setTimeout(() => {
                                if (liveVoiceCallActive && !activeVoiceSession) startVoiceListening();
                            }, 200);
                        } else {
                            appendAIMessage('assistant', `Voice error: ${err.message || err}`);
                        }
                    }
                };
                recorder.start();
            } catch (err) {
                activeVoiceSession = null;
                setVoiceListeningUI(false);
                appendAIMessage('assistant', `Microphone error: ${err.message || err}`);
            }
        }

        if (btnAiVoiceSend) {
            btnAiVoiceSend.addEventListener('click', () => {
                if (activeVoiceSession && activeVoiceSession.type === 'recorder') {
                    activeVoiceSession.hasRealSpeech = true;
                    stopVoiceInput(false);
                } else if (liveVoiceCallActive && vcRecorder && vcRecorder.state !== 'inactive') {
                    vcRecorder._forceSend = true;
                    vcRecorder._speechDetected = true;
                    stopActiveVcRecorder(false);
                } else if (activeVoiceSession) {
                    stopVoiceInput(false);
                }
            });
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

        startVoiceListening = function startVoiceListeningImpl() {
            if (liveVoiceCallActive) {
                resumeListeningAfterSpeech();
                return;
            }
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
            rec.lang = liveVoiceCallActive
                ? 'hi-IN'
                : ((voiceSettings.mode === 'haryanvi' || /[\u0900-\u097F]/.test(aiPromptInput ? aiPromptInput.value : '')) ? 'hi-IN' : 'en-IN');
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
                    const alt = event.results[i][0];
                    if (alt && typeof alt.confidence === 'number' && alt.confidence > 0 && alt.confidence < 0.35) {
                        continue;
                    }
                    combined += (alt ? alt.transcript : '') + ' ';
                    if (i === event.results.length - 1) {
                        latestIsFinal = Boolean(event.results[i].isFinal);
                    }
                }
                const candidate = combined.replace(/\s+/g, ' ').trim();
                session.finalText = isGarbledWhisperNoise(candidate) ? '' : candidate;
                if (session.finalText) {
                    consecutiveMicErrors = 0;
                    vcIdlePrompted = false;
                    clearVcIdlePromptTimer();
                }
                if (!liveVoiceCallActive && aiPromptInput) {
                    aiPromptInput.value = session.finalText;
                    autoResizeAiInput();
                }
                if (session.silenceTimer) clearTimeout(session.silenceTimer);
                if (session.finalText) {
                    const pauseMs = latestIsFinal ? 300 : (liveVoiceCallActive ? 300 : 480);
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
                    if (liveVoiceCallActive) {
                        voiceCallMuted = true;
                        if (btnVcMute) { btnVcMute.classList.add('is-muted'); btnVcMute.textContent = 'Unmute'; }
                        setVoiceCallStatusUI('muted', 'Mic Blocked');
                    } else setVoiceListeningUI(false);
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
                    if (consecutiveMicErrors >= 3) {
                        voiceCallMuted = true;
                        if (btnVcMute) { btnVcMute.classList.add('is-muted'); btnVcMute.textContent = 'Unmute'; }
                        setVoiceCallStatusUI('muted', 'Muted');
                    } else {
                        setVoiceCallStatusUI('listening', 'Listening...');
                        clearTimeout(voiceCallRearmTimer);
                        voiceCallRearmTimer = setTimeout(() => {
                            if (mySeq === voiceSessionSeq && liveVoiceCallActive && !voiceCallMuted && !activeVoiceSession) startVoiceListening();
                        }, 250);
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
                    const fastGreeting = getInstantVoiceGreetingReply(session.finalText);
                    if (fastGreeting) {
                        if (!liveVoiceCallActive && aiPromptInput) {
                            aiPromptInput.value = '';
                            autoResizeAiInput();
                        }
                        appendAIMessage('user', session.finalText);
                        appendAIMessage('assistant', fastGreeting);
                        speakInstantReflexReply(fastGreeting);
                        return;
                    }
                    sendAIPrompt(session.finalText, { voiceCallOnly: liveVoiceCallActive, voiceTurn: true });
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

        if (aiChatMessages) {
            aiChatMessages.addEventListener('click', (e) => {
                const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
                if (!link) return;
                const rawHref = link.getAttribute('href') || '';
                if (!/^https?:\/\//i.test(rawHref)) return;
                e.preventDefault();
                let targetUrl = rawHref;
                try {
                    const uddg = targetUrl.match(/[?&]uddg=([^&]+)/i);
                    if (uddg && uddg[1]) {
                        const dec = decodeURIComponent(uddg[1]);
                        if (/^https?:\/\//i.test(dec)) targetUrl = dec;
                    } else if (/bing\.com\/ck\/a/i.test(targetUrl)) {
                        const um = targetUrl.match(/[?&]u=a1([^&]+)/i);
                        if (um && um[1]) {
                            let b64 = decodeURIComponent(um[1]).replace(/-/g, '+').replace(/_/g, '/');
                            while (b64.length % 4 !== 0) b64 += '=';
                            const dec = atob(b64);
                            if (/^https?:\/\//i.test(dec)) targetUrl = dec;
                        }
                    }
                } catch (_) {}
                if (/^https?:\/\/(?:www\.)?duckduckgo\.com\//i.test(targetUrl)) return;
                openUrlInNoraTab(targetUrl);
            });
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
                    ? await window.noraAPI.getActiveTabContext({ includeScreenshot: true, tabId: currentActiveTabId }).catch(() => null)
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
                    ? await window.noraAPI.getActiveTabContext({ includeScreenshot: true, tabId: currentActiveTabId }).catch(() => null)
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
                    ? await window.noraAPI.getActiveTabContext({ includeScreenshot: true, tabId: currentActiveTabId }).catch(() => null)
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
                if (status.status === 'connected') {
                    vpnValIp.textContent = status.maskedIp || status.currentIp || 'Protected';
                } else {
                    vpnValIp.textContent = status.maskedIp || status.currentIp || 'Not Connected';
                }
            }
            if (vpnValProto) {
                vpnValProto.textContent = status.protocol ? status.protocol.toUpperCase() + ' (Remote DNS)' : 'SOCKS5h';
            }
            if (vpnValLocation) {
                const countryDisplay = status.verifiedCountry
                    ? `${status.verifiedFlag ? status.verifiedFlag + ' ' : ''}${status.verifiedCountry}`
                    : (status.locationName || (status.serverHost ? `${status.serverHost}:${status.serverPort}` : 'Not Configured'));
                vpnValLocation.textContent = countryDisplay;
            }
            if (status.status === 'error' && status.lastError && vpnAlertBox && vpnAlertBox.style.display === 'none') {
                showVpnAlert(status.lastError, 'error');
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

    let vpnResolveSeq = 0;
    let vpnIsAutoDiscovered = false;

    async function loadVpnConfigIntoForm() {
        if (!window.noraAPI.getVpnConfig) return;
        try {
            const cfg = await window.noraAPI.getVpnConfig();
            vpnIsAutoDiscovered = Boolean(cfg.autoDiscovered);
            if (vpnCfgMode) vpnCfgMode.value = cfg.mode || 'browser';
            if (vpnCfgProtocol) {
                vpnCfgProtocol.value = cfg.protocol || 'socks5';
                if (vpnRowWireguardPubkey) {
                    vpnRowWireguardPubkey.style.display = cfg.protocol === 'wireguard' ? 'flex' : 'none';
                }
            }
            if (vpnCfgServerPreset) {
                if (cfg.serverId) {
                    vpnCfgServerPreset.value = cfg.serverId;
                } else if (!cfg.serverHost) {
                    vpnCfgServerPreset.value = 'auto-global';
                    vpnIsAutoDiscovered = true;
                } else {
                    vpnCfgServerPreset.value = '';
                }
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

    if (vpnCfgHost) {
        vpnCfgHost.addEventListener('input', () => {
            vpnIsAutoDiscovered = false;
            vpnResolveSeq++;
            if (vpnCfgServerPreset && vpnCfgHost.value.trim()) {
                vpnCfgServerPreset.value = '';
            }
        });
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
            const reqSeq = ++vpnResolveSeq;
            const serverId = vpnCfgServerPreset.value;
            if (!serverId) {
                vpnIsAutoDiscovered = false;
                hideVpnAlert();
                const updates = getVpnFormUpdates();
                await window.noraAPI.saveVpnConfig(updates);
                await updateVpnStatusUI();
                return;
            }

            const optText = vpnCfgServerPreset.options[vpnCfgServerPreset.selectedIndex]?.text || '';
            const locationClean = optText.replace(/^[^\w\s]+/, '').trim();
            if (vpnCfgLocation) vpnCfgLocation.value = locationClean;
            if (vpnCfgHost) {
                vpnCfgHost.value = '';
                vpnCfgHost.placeholder = 'Resolving live tunnel node...';
            }
            if (vpnCfgServerPubkey) vpnCfgServerPubkey.value = '';
            vpnIsAutoDiscovered = true;

            // 1. Check if backend has a configured static endpoint
            let staticConfigured = false;
            try {
                if (window.noraAPI.listVpnServers) {
                    const res = await window.noraAPI.listVpnServers();
                    const s = (res.servers || []).find(node => node.id === serverId);
                    if (s && s.endpoint && s.status !== 'awaiting_configuration') {
                        staticConfigured = true;
                        vpnIsAutoDiscovered = false;
                        if (vpnCfgHost) vpnCfgHost.value = s.endpoint;
                        if (vpnCfgPort) vpnCfgPort.value = s.port || 1080;
                        if (vpnCfgServerPubkey) vpnCfgServerPubkey.value = s.publicKey || '';
                    }
                }
            } catch (err) {
                console.warn('Preset server lookup failed:', err);
            }

            // Save preset selection right away so clicking Connect works immediately even before resolve finishes
            await window.noraAPI.saveVpnConfig(getVpnFormUpdates());
            await updateVpnStatusUI();

            // 2. Auto-resolve a live working free node for the selected country
            if (!staticConfigured && window.noraAPI.resolveVpnNode) {
                const countryLabel = locationClean.split('—')[0].trim() || locationClean;
                showVpnAlert(`Resolving live proxy node for ${countryLabel}...`, 'info');
                try {
                    const resolved = await window.noraAPI.resolveVpnNode(serverId);
                    if (reqSeq !== vpnResolveSeq || vpnCfgServerPreset.value !== serverId) return;
                    if (resolved && resolved.success && resolved.host) {
                        vpnIsAutoDiscovered = true;
                        if (vpnCfgHost) {
                            vpnCfgHost.value = resolved.host;
                            vpnCfgHost.placeholder = 'e.g. 127.0.0.1 or socks.mullvad.net';
                        }
                        if (vpnCfgPort) vpnCfgPort.value = resolved.port || 1080;
                        if (vpnCfgProtocol && resolved.protocol) vpnCfgProtocol.value = resolved.protocol;
                        if (vpnCfgLocation && resolved.locationName) vpnCfgLocation.value = resolved.locationName;
                        await window.noraAPI.saveVpnConfig(getVpnFormUpdates());
                        await updateVpnStatusUI();
                        showVpnAlert(`Live ${countryLabel} node ready: ${resolved.host}:${resolved.port} (${String(resolved.protocol || 'socks5').toUpperCase()})`, 'success');
                    } else {
                        if (vpnCfgHost) vpnCfgHost.placeholder = 'e.g. 127.0.0.1 or socks.mullvad.net';
                        showVpnAlert((resolved && resolved.reason) || `Click Connect to probe additional nodes for ${countryLabel}.`, 'info');
                    }
                } catch (_) {
                    if (vpnCfgHost) vpnCfgHost.placeholder = 'e.g. 127.0.0.1 or socks.mullvad.net';
                }
            }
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

                // Background pre-warm so clicking Connect uses an already-verified node near-instantly
                const activePreset = (vpnCfgServerPreset && vpnCfgServerPreset.value) ? vpnCfgServerPreset.value : (!vpnCfgHost?.value?.trim() ? 'auto-global' : '');
                if (activePreset && window.noraAPI.prewarmVpn) {
                    const reqSeq = ++vpnResolveSeq;
                    window.noraAPI.prewarmVpn(activePreset).then(async (warmRes) => {
                        if (reqSeq !== vpnResolveSeq) return;
                        if (warmRes && warmRes.success && warmRes.topNode && (!vpnCfgHost?.value?.trim() || vpnIsAutoDiscovered)) {
                            const n = warmRes.topNode;
                            vpnIsAutoDiscovered = true;
                            if (vpnCfgHost) vpnCfgHost.value = n.host || '';
                            if (vpnCfgPort) vpnCfgPort.value = n.port || 1080;
                            if (vpnCfgProtocol && n.protocol) vpnCfgProtocol.value = n.protocol;
                            if (vpnCfgLocation && (n.country || n.locationName)) {
                                vpnCfgLocation.value = n.locationName || `${n.country} (${String(n.protocol || 'socks5').toUpperCase()})`;
                            }
                            await window.noraAPI.saveVpnConfig(getVpnFormUpdates());
                            await updateVpnStatusUI();
                        }
                    }).catch(() => {});
                }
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
        const hostVal = vpnCfgHost ? vpnCfgHost.value.trim() : '';
        const presetVal = vpnCfgServerPreset ? vpnCfgServerPreset.value : '';
        return {
            mode: vpnCfgMode ? vpnCfgMode.value : 'browser',
            protocol: vpnCfgProtocol ? vpnCfgProtocol.value : 'socks5',
            serverId: presetVal || null,
            serverHost: hostVal,
            serverPort: vpnCfgPort ? Number(vpnCfgPort.value) || 1080 : 1080,
            serverPublicKey: vpnCfgServerPubkey ? vpnCfgServerPubkey.value.trim() : '',
            username: vpnCfgUser ? vpnCfgUser.value.trim() : '',
            password: vpnCfgPass ? vpnCfgPass.value : '',
            locationName: vpnCfgLocation ? vpnCfgLocation.value.trim() : '',
            autoDiscovered: Boolean(presetVal) && (!hostVal || vpnIsAutoDiscovered),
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
                    const countryLabel = res.verifiedCountry ? `${res.verifiedFlag ? res.verifiedFlag + ' ' : ''}${res.verifiedCountry}` : (res.locationName || res.country || 'VPN');
                    showVpnAlert(`Connected (${countryLabel})! Live Masked IP: ${res.maskedIp || res.publicIp || 'Protected'}`, 'success');
                    // Update form values with the verified live proxy that connected
                    if (vpnCfgServerPreset && vpnCfgServerPreset.value) vpnIsAutoDiscovered = true;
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
    const noraAuthLocalName = document.getElementById('nora-auth-local-name');
    const noraAuthLocalEmail = document.getElementById('nora-auth-local-email');
    const btnNoraLocalSignIn = document.getElementById('btn-nora-local-signin');
    const noraAuthFeedback = document.getElementById('nora-auth-feedback');
    const noraAuthUserPic = document.getElementById('nora-auth-user-pic');
    const noraAuthUserInitial = document.getElementById('nora-auth-user-initial');
    const noraAuthUserName = document.getElementById('nora-auth-user-name');
    const noraAuthUserEmail = document.getElementById('nora-auth-user-email');
    const noraAuthAccountsWrap = document.getElementById('nora-auth-accounts-wrap');
    const noraAuthAccountsList = document.getElementById('nora-auth-accounts-list');
    const noraAuthSignedOutAccountsWrap = document.getElementById('nora-auth-signedout-accounts-wrap');
    const noraAuthSignedOutAccountsList = document.getElementById('nora-auth-signedout-accounts-list');
    const btnNoraAddAccount = document.getElementById('btn-nora-add-account');
    const btnNoraSignOut = document.getElementById('btn-nora-signout');

    const DEFAULT_AUTH_USER_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';

    function renderSavedAccountsList(containerEl, accounts = []) {
        if (!containerEl) return;
        containerEl.innerHTML = '';
        accounts.forEach((acc) => {
            const row = document.createElement('div');
            row.className = 'nora-auth-account-row' + (acc.active ? ' active' : '');
            const initial = String(acc.name || acc.email || 'N').trim().charAt(0).toUpperCase() || 'N';
            const avatarHtml = acc.picture
                ? `<img src="${escapeHtml(acc.picture)}" alt="" class="nora-auth-account-avatar">`
                : `<span class="nora-auth-account-avatar">${escapeHtml(initial)}</span>`;

            row.innerHTML = `
                <div class="nora-auth-account-left">
                    ${avatarHtml}
                    <div class="nora-auth-account-meta">
                        <div class="nora-auth-account-name">${escapeHtml(acc.name || acc.email)}</div>
                        <div class="nora-auth-account-email">${escapeHtml(acc.email)}</div>
                    </div>
                </div>
                ${acc.active ? '<span class="nora-auth-account-tag">Active</span>' : ''}
                <button type="button" class="nora-auth-account-remove" title="Remove account">×</button>
            `;

            row.addEventListener('click', async (ev) => {
                ev.stopPropagation();
                if (!window.noraAPI || !window.noraAPI.switchNoraAccount) return;
                const res = await window.noraAPI.switchNoraAccount(acc.email).catch(() => null);
                if (res && res.ok && res.status) {
                    renderNoraAuthUI(res.status);
                    if (typeof loadTabs === 'function') await loadTabs();
                }
            });

            const removeBtn = row.querySelector('.nora-auth-account-remove');
            if (removeBtn) {
                removeBtn.addEventListener('click', async (ev) => {
                    ev.stopPropagation();
                    if (!window.noraAPI || !window.noraAPI.removeNoraAccount) return;
                    const res = await window.noraAPI.removeNoraAccount(acc.email).catch(() => null);
                    if (res && res.ok && res.status) {
                        renderNoraAuthUI(res.status);
                        if (typeof loadTabs === 'function') await loadTabs();
                    }
                });
            }

            containerEl.appendChild(row);
        });
    }

    function renderNoraAuthUI(status) {
        const signedIn = Boolean(status && status.signedIn && status.account);
        const account = signedIn ? status.account : null;
        const accounts = Array.isArray(status && status.accounts) ? status.accounts : [];

        if (noraAuthSignedOut) noraAuthSignedOut.style.display = signedIn ? 'none' : 'block';
        if (noraAuthSignedIn) noraAuthSignedIn.style.display = signedIn ? 'block' : 'none';

        if (signedIn && account) {
            const firstName = account.givenName || String(account.name || 'User').split(/\s+/)[0];
            const initial = String(account.name || account.email || 'N').trim().charAt(0).toUpperCase() || 'N';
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
            if (noraAuthUserInitial) {
                noraAuthUserInitial.textContent = initial;
                noraAuthUserInitial.style.display = account.picture ? 'none' : 'flex';
            }
            if (noraAuthUserName) noraAuthUserName.textContent = account.name || account.email;
            if (noraAuthUserEmail) noraAuthUserEmail.textContent = account.email || '';
            if (btnNoraAuth) btnNoraAuth.title = `NORA Account: ${account.email}`;

            if (noraAuthAccountsWrap) {
                noraAuthAccountsWrap.style.display = accounts.length > 0 ? 'block' : 'none';
            }
            renderSavedAccountsList(noraAuthAccountsList, accounts);
        } else {
            if (noraAuthBtnLabel) noraAuthBtnLabel.textContent = 'NORA';
            if (noraAuthAvatarWrap) noraAuthAvatarWrap.innerHTML = DEFAULT_AUTH_USER_SVG;
            if (btnNoraAuth) btnNoraAuth.title = 'NORA Account (Sign In / Sign Up)';
            if (noraAuthSignedOutAccountsWrap) {
                noraAuthSignedOutAccountsWrap.style.display = accounts.length > 0 ? 'block' : 'none';
            }
            renderSavedAccountsList(noraAuthSignedOutAccountsList, accounts);
        }
    }

    async function runNoraGoogleAuth(mode) {
        if (!window.noraAPI) return;
        const fn = mode === 'signup' ? window.noraAPI.signUpNoraWithGoogle : window.noraAPI.signInNoraWithGoogle;
        if (typeof fn !== 'function') return;

        if (noraAuthFeedback) {
            noraAuthFeedback.textContent = 'Opening NORA Cloud Account...';
            noraAuthFeedback.classList.remove('is-error');
        }
        if (btnNoraGoogleSignIn) btnNoraGoogleSignIn.disabled = true;
        if (btnNoraGoogleSignUp) btnNoraGoogleSignUp.disabled = true;
        if (btnNoraAddAccount) btnNoraAddAccount.disabled = true;

        try {
            const res = await fn();
            if (res && res.ok) {
                if (noraAuthFeedback) noraAuthFeedback.textContent = '';
                renderNoraAuthUI(res.status);
            } else {
                if (noraAuthFeedback) {
                    noraAuthFeedback.textContent = (res && res.error) || 'Could not complete NORA Cloud Sign-In. Please try again.';
                    noraAuthFeedback.classList.add('is-error');
                }
            }
        } catch (err) {
            if (noraAuthFeedback) {
                noraAuthFeedback.textContent = 'Could not open NORA Cloud Sign-In. Please try again.';
                noraAuthFeedback.classList.add('is-error');
            }
        } finally {
            if (btnNoraGoogleSignIn) btnNoraGoogleSignIn.disabled = false;
            if (btnNoraGoogleSignUp) btnNoraGoogleSignUp.disabled = false;
            if (btnNoraAddAccount) btnNoraAddAccount.disabled = false;
        }
    }

    if (btnNoraAuth && noraAuthPopover) {
        if (btnNoraLocalSignIn) {
            const submitLocalSignIn = async () => {
                if (!window.noraAPI || !window.noraAPI.signInNoraLocal) return;
                const email = noraAuthLocalEmail ? noraAuthLocalEmail.value.trim() : '';
                const name = noraAuthLocalName ? noraAuthLocalName.value.trim() : '';
                const res = await window.noraAPI.signInNoraLocal({ name, email }).catch(() => null);
                if (res && res.ok) {
                    if (noraAuthFeedback) {
                        noraAuthFeedback.textContent = '';
                        noraAuthFeedback.classList.remove('is-error');
                    }
                    if (noraAuthLocalEmail) noraAuthLocalEmail.value = '';
                    if (noraAuthLocalName) noraAuthLocalName.value = '';
                    renderNoraAuthUI(res.status);
                } else if (noraAuthFeedback) {
                    noraAuthFeedback.textContent = (res && res.error) || 'Please enter a valid email address.';
                    noraAuthFeedback.classList.add('is-error');
                }
            };
            btnNoraLocalSignIn.addEventListener('click', submitLocalSignIn);
            if (noraAuthLocalEmail) {
                noraAuthLocalEmail.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') submitLocalSignIn();
                });
            }
        }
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
    if (btnNoraAddAccount) {
        btnNoraAddAccount.addEventListener('click', () => runNoraGoogleAuth('signup'));
    }
    if (btnNoraSignOut) {
        btnNoraSignOut.addEventListener('click', async () => {
            if (!window.noraAPI.signOutNora) return;
            const res = await window.noraAPI.signOutNora();
            if (res && res.status) renderNoraAuthUI(res.status);
        });
    }
    if (window.noraAPI.onNoraAuthUpdated) {
        window.noraAPI.onNoraAuthUpdated((status) => {
            renderNoraAuthUI(status);
            if (typeof loadTabs === 'function') loadTabs();
        });
    }
    if (window.noraAPI.getNoraAuthStatus) {
        window.noraAPI.getNoraAuthStatus().then((status) => {
            if (status) renderNoraAuthUI(status);
        }).catch(() => {});
    }

    await renderExtensionToolbarActions();
    await loadWorkspaces();
    await loadTabs();

    // ==========================================
    // NORA AUTOMATIC GITHUB UPDATE BANNER
    // ==========================================
    let activeUpdateInfo = null;
    let updateInstallInProgress = false;

    function ensureUpdateBannerElement() {
        let banner = document.getElementById('nora-update-banner');
        if (banner) return banner;

        banner = document.createElement('div');
        banner.id = 'nora-update-banner';
        banner.setAttribute('role', 'status');
        banner.style.cssText = [
            'display: none',
            'position: fixed',
            'top: 82px',
            'right: 16px',
            'z-index: 9860',
            'min-width: 300px',
            'max-width: min(460px, calc(100vw - 32px))',
            'background: rgba(10, 15, 29, 0.98)',
            'border: 1px solid rgba(56, 189, 248, 0.45)',
            'border-radius: 12px',
            'box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(56, 189, 248, 0.12)',
            'padding: 10px 12px',
            'color: #e2e8f0',
            'font-family: inherit',
            'font-size: 13px',
            'align-items: center',
            'gap: 10px',
            'box-sizing: border-box',
            '-webkit-app-region: no-drag'
        ].join(';');

        banner.innerHTML = `
            <div style="width:28px;height:28px;border-radius:8px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.35);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#38bdf8;">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="7 10 12 15 17 10"></polyline>
                    <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
            </div>
            <div style="flex:1;min-width:0;">
                <div id="nora-update-title" style="font-weight:600;font-size:12.5px;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">New NORA Browser update available</div>
                <div id="nora-update-sub" style="font-size:11.5px;color:#94a3b8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Ready to install</div>
                <div id="nora-update-bar-wrap" style="display:none;margin-top:5px;height:4px;border-radius:999px;background:rgba(148,163,184,0.2);overflow:hidden;">
                    <div id="nora-update-bar-fill" style="height:100%;width:0%;background:linear-gradient(90deg,#0284c7,#38bdf8);transition:width 180ms ease;"></div>
                </div>
            </div>
            <button id="btn-nora-update-now" type="button" style="background:linear-gradient(135deg,#0284c7,#38bdf8);color:#04101d;border:none;border-radius:8px;padding:6px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;">Update Now</button>
            <button id="btn-nora-update-dismiss" type="button" title="Dismiss" style="background:transparent;border:none;color:#94a3b8;cursor:pointer;padding:4px 6px;border-radius:6px;font-size:14px;line-height:1;flex-shrink:0;">&#10005;</button>
        `;

        document.body.appendChild(banner);

        const btnDismiss = document.getElementById('btn-nora-update-dismiss');
        if (btnDismiss) {
            btnDismiss.addEventListener('click', () => {
                if (updateInstallInProgress) return;
                banner.style.display = 'none';
                reportViewBounds();
            });
        }

        const btnNow = document.getElementById('btn-nora-update-now');
        if (btnNow) {
            btnNow.addEventListener('click', async () => {
                if (updateInstallInProgress || !window.noraAPI || !window.noraAPI.installGitHubUpdate) return;
                updateInstallInProgress = true;
                btnNow.disabled = true;
                btnNow.textContent = 'Updating...';
                btnNow.style.opacity = '0.75';
                if (btnDismiss) btnDismiss.style.display = 'none';

                const subEl = document.getElementById('nora-update-sub');
                const barWrap = document.getElementById('nora-update-bar-wrap');
                const barFill = document.getElementById('nora-update-bar-fill');
                if (barWrap) barWrap.style.display = 'block';
                if (barFill) barFill.style.width = '8%';
                if (subEl) subEl.textContent = 'Starting update download...';

                try {
                    const res = await window.noraAPI.installGitHubUpdate(activeUpdateInfo);
                    if (res && res.success === false) {
                        throw new Error(res.error || 'Update failed.');
                    }
                    if (res && res.devMode) {
                        if (subEl) subEl.textContent = res.message || 'ZIP verified (auto-replace runs in packaged EXE).';
                        if (barFill) barFill.style.width = '100%';
                        btnNow.textContent = 'Verified';
                        updateInstallInProgress = false;
                        if (btnDismiss) btnDismiss.style.display = 'inline-block';
                    } else if (subEl) {
                        subEl.textContent = 'Restarting NORA Browser...';
                    }
                } catch (err) {
                    updateInstallInProgress = false;
                    btnNow.disabled = false;
                    btnNow.textContent = 'Retry';
                    btnNow.style.opacity = '1';
                    if (btnDismiss) btnDismiss.style.display = 'inline-block';
                    if (subEl) subEl.textContent = err && err.message ? err.message : 'Update failed. Please try again.';
                }
            });
        }

        return banner;
    }

    function showUpdateAvailableBanner(info) {
        if (!info || !info.isUpdateAvailable) return;
        activeUpdateInfo = info;
        const banner = ensureUpdateBannerElement();
        const titleEl = document.getElementById('nora-update-title');
        const subEl = document.getElementById('nora-update-sub');
        const sizeMB = info.assetSize ? ` (${(info.assetSize / (1024 * 1024)).toFixed(1)} MB)` : '';
        if (titleEl) {
            titleEl.textContent = 'New NORA Browser update available — Update Now';
        }
        if (subEl) {
            const verLabel = info.tagName || (info.latestVersion ? `v${info.latestVersion}` : 'Latest');
            subEl.textContent = `${verLabel}${sizeMB} • Preserves all user data`;
        }
        banner.style.display = 'flex';
        reportViewBounds();
    }

    if (window.noraAPI) {
        if (typeof window.noraAPI.onUpdateAvailable === 'function') {
            window.noraAPI.onUpdateAvailable((info) => {
                showUpdateAvailableBanner(info);
            });
        }
        if (typeof window.noraAPI.onUpdateProgress === 'function') {
            window.noraAPI.onUpdateProgress((prog) => {
                if (!prog) return;
                const subEl = document.getElementById('nora-update-sub');
                const barWrap = document.getElementById('nora-update-bar-wrap');
                const barFill = document.getElementById('nora-update-bar-fill');
                if (barWrap) barWrap.style.display = 'block';
                if (prog.stage === 'downloading') {
                    const pct = typeof prog.percent === 'number' ? prog.percent : 25;
                    if (barFill) barFill.style.width = `${pct}%`;
                    if (subEl) subEl.textContent = `Downloading update... ${pct}%`;
                } else if (prog.stage === 'extracting') {
                    if (barFill) barFill.style.width = '92%';
                    if (subEl) subEl.textContent = 'Extracting updated files...';
                } else if (prog.stage === 'relaunching') {
                    if (barFill) barFill.style.width = '100%';
                    if (subEl) subEl.textContent = 'Restarting NORA Browser...';
                }
            });
        }
        if (typeof window.noraAPI.getPendingUpdate === 'function') {
            window.noraAPI.getPendingUpdate().then((info) => {
                if (info && info.isUpdateAvailable) showUpdateAvailableBanner(info);
            }).catch(() => {});
        }
    }
});
