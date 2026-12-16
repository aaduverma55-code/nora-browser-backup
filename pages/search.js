document.addEventListener('DOMContentLoaded', async () => {
    const form = document.getElementById('ns-search-form');
    const input = document.getElementById('ns-search-input');
    const tabsBar = document.getElementById('ns-tabs-bar');
    const aiCard = document.getElementById('ns-ai-card');
    const aiBody = document.getElementById('ns-ai-body');
    const aiModeSection = document.getElementById('ns-ai-mode-section');
    const sourcesStrip = document.getElementById('ns-sources-strip');
    const aiModeBody = document.getElementById('ns-ai-mode-body');
    const followUpList = document.getElementById('ns-followup-list');
    const followUpForm = document.getElementById('ns-followup-form');
    const followUpInput = document.getElementById('ns-followup-input');
    const resultsList = document.getElementById('ns-results-list');
    const resultsTitle = document.getElementById('ns-results-title');
    const previewStrip = document.getElementById('ns-preview-strip');
    const moreWrap = document.getElementById('ns-more-wrap');
    const btnMoreResults = document.getElementById('btn-ns-more-results');
    const btnCopyQuick = document.getElementById('btn-ns-copy-quick');
    const btnCopyAi = document.getElementById('btn-ns-copy-ai');
    const btnSpeakQuick = document.getElementById('btn-ns-speak-quick');
    const btnSpeakAi = document.getElementById('btn-ns-speak-ai');

    const params = new URLSearchParams(window.location.search);
    const query = (params.get('q') || '').trim();
    const initialMode = (params.get('mode') || params.get('tab') || 'all').toLowerCase();
    let activeTab = ['all', 'ai', 'images', 'maps', 'shopping', 'videos', 'news'].includes(initialMode) ? initialMode : 'all';

    if (input) input.value = query;
    if (query) document.title = `${query} - NORA Search`;

    const bridge = window.noraPage || window.noraNewTab || {};
    const tabCache = {};
    let aiSummaryRaw = '';
    let aiHistory = [];

    const escapeHtml = (str) => String(str || '')
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/gi, "'")
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const formatSimpleText = (str) => {
        const sources = tabCache.all || [];
        const inlineFmt = (line) => escapeHtml(line)
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
            .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
            .replace(/\[(\d+)\]/g, (_, n) => {
                const src = sources[Number(n) - 1];
                return src && src.url
                    ? `<a class="ns-cite-badge" href="${escapeHtml(src.url)}" title="${escapeHtml(src.title || src.url)}">[${n}]</a>`
                    : `<span class="ns-cite-badge">[${n}]</span>`;
            })
            .replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, '$1<a href="$2">$2</a>');

        const lines = String(str || '').split(/\r?\n/);
        const out = [];
        let inList = false;
        let tableRows = [];
        const flushTable = () => {
            if (tableRows.length === 0) return;
            const parseCells = (r) => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
            const isSep = (r) => /^\|?[\s:-]+\|[\s|:-]*$/.test(r);
            let html = '<table>';
            const hasHeader = tableRows.length >= 2 && isSep(tableRows[1]);
            if (hasHeader) {
                html += '<thead><tr>' + parseCells(tableRows[0]).map(c => `<th>${inlineFmt(c)}</th>`).join('') + '</tr></thead><tbody>';
                for (let i = 2; i < tableRows.length; i++) {
                    if (isSep(tableRows[i])) continue;
                    html += '<tr>' + parseCells(tableRows[i]).map(c => `<td>${inlineFmt(c)}</td>`).join('') + '</tr>';
                }
                html += '</tbody>';
            } else {
                html += '<tbody>';
                for (const r of tableRows) {
                    if (isSep(r)) continue;
                    html += '<tr>' + parseCells(r).map(c => `<td>${inlineFmt(c)}</td>`).join('') + '</tr>';
                }
                html += '</tbody>';
            }
            html += '</table>';
            out.push(html);
            tableRows = [];
        };

        for (const rawLine of lines) {
            const trimmed = rawLine.trim();
            if (/^\|.+\|$/.test(trimmed) || (trimmed.includes('|') && /^\|?[\s:-]+\|/.test(trimmed))) {
                if (inList) { out.push('</ul>'); inList = false; }
                tableRows.push(trimmed);
                continue;
            }
            flushTable();
            if (!trimmed) {
                if (inList) { out.push('</ul>'); inList = false; }
                continue;
            }
            const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
            if (hMatch) {
                if (inList) { out.push('</ul>'); inList = false; }
                const lvl = Math.min(4, Math.max(2, hMatch[1].length));
                out.push(`<h${lvl}>${inlineFmt(hMatch[2])}</h${lvl}>`);
                continue;
            }
            const liMatch = trimmed.match(/^[-*•]\s+(.+)$/) || trimmed.match(/^\d+\.\s+(.+)$/);
            if (liMatch) {
                if (!inList) { out.push('<ul>'); inList = true; }
                out.push(`<li>${inlineFmt(liMatch[1])}</li>`);
                continue;
            }
            if (inList) { out.push('</ul>'); inList = false; }
            out.push(`<p>${inlineFmt(trimmed)}</p>`);
        }
        flushTable();
        if (inList) out.push('</ul>');
        return out.join('');
    };

    const getDomain = (url) => {
        try { return new URL(url).hostname; } catch (_) { return url || ''; }
    };

    const unwrapAndCleanUrl = (rawHref) => {
        let href = String(rawHref || '').trim().replace(/&amp;/g, '&');
        if (!href) return '';
        if (href.startsWith('//')) href = `https:${href}`;
        if (/^\/?l\/\?/i.test(href)) href = `https://duckduckgo.com/${href.replace(/^\//, '')}`;
        for (let hop = 0; hop < 3; hop++) {
            let nextHref = '';
            try {
                if (/bing\.com\/ck\/a/i.test(href)) {
                    const uMatch = href.match(/[?&]u=([^&]+)/i);
                    if (uMatch && uMatch[1]) {
                        const rawU = uMatch[1];
                        if (/^a1/i.test(rawU)) {
                            let b64 = decodeURIComponent(rawU.slice(2)).replace(/-/g, '+').replace(/_/g, '/');
                            while (b64.length % 4 !== 0) b64 += '=';
                            const decoded = atob(b64);
                            if (/^https?:\/\//i.test(decoded)) nextHref = decoded;
                        } else {
                            const dec = decodeURIComponent(rawU);
                            if (/^https?:\/\//i.test(dec)) nextHref = dec;
                        }
                    }
                }
                if (!nextHref && /[?&]uddg=/i.test(href)) {
                    const uddg = href.match(/[?&]uddg=([^&]+)/i);
                    if (uddg && uddg[1]) {
                        const dec = decodeURIComponent(uddg[1]);
                        if (/^https?:\/\//i.test(dec)) nextHref = dec;
                    }
                }
                if (!nextHref && /google\.[^/]+\/url/i.test(href)) {
                    const gm = href.match(/[?&](?:q|url)=([^&]+)/i);
                    if (gm && gm[1]) {
                        const dec = decodeURIComponent(gm[1]);
                        if (/^https?:\/\//i.test(dec)) nextHref = dec;
                    }
                }
            } catch (_) {}
            if (nextHref && nextHref !== href) {
                href = nextHref;
            } else {
                break;
            }
        }
        if (!/^https?:\/\//i.test(href)) return '';
        try {
            const u = new URL(href);
            const host = u.hostname.toLowerCase().replace(/^www\./, '');
            const p = (u.pathname || '/').toLowerCase();
            if (host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) return '';
            if ((host === 'bing.com' || host.endsWith('.bing.com')) && (p.startsWith('/ck') || p.startsWith('/search'))) return '';
            if ((host === 'google.com' || host.endsWith('.google.com')) && (p === '/search' || p === '/url')) return '';
        } catch (_) {
            return '';
        }
        return href;
    };

    const formatSiteAndBreadcrumb = (url) => {
        try {
            const u = new URL(url);
            const host = u.hostname.replace(/^www\./i, '');
            const segs = u.pathname.split('/').filter(Boolean).slice(0, 3);
            const siteName = host.split('.')[0].replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            const breadcrumb = segs.length > 0 ? `${host} › ${segs.join(' › ')}` : host;
            return { host, siteName, breadcrumb, initial: (siteName.charAt(0) || 'W').toUpperCase() };
        } catch (_) {
            return { host: '', siteName: 'Web', breadcrumb: url || '', initial: 'W' };
        }
    };

    let activeAudio = null;
    let activeSpeakBtn = null;
    const stopSpeaking = () => {
        if (activeAudio) {
            try {
                activeAudio.onended = null;
                activeAudio.onerror = null;
                activeAudio.pause();
                activeAudio.currentTime = 0;
                activeAudio.removeAttribute('src');
            } catch (_) {}
            activeAudio = null;
        }
        if (window.speechSynthesis) {
            try { window.speechSynthesis.cancel(); } catch (_) {}
        }
        if (activeSpeakBtn) {
            activeSpeakBtn.classList.remove('speaking');
            activeSpeakBtn.textContent = '🔊 Listen';
            activeSpeakBtn = null;
        }
    };

    const wireSpeakBtn = (btn, getText) => {
        if (!btn) return;
        btn.addEventListener('click', async () => {
            if (activeSpeakBtn === btn) {
                stopSpeaking();
                return;
            }
            const raw = String(getText() || '')
                .replace(/【[^】]*】/g, ' ')
                .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1')
                .replace(/https?:\/\/\S+/g, ' ')
                .replace(/[#*_`|\[\]—–]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (!raw) return;
            stopSpeaking();
            activeSpeakBtn = btn;
            btn.classList.add('speaking');
            btn.textContent = '⏹ Stop';

            const isHindi = /[\u0900-\u097F]/.test(raw);
            if (bridge.speakNeural) {
                try {
                    const res = await bridge.speakNeural(raw.slice(0, 1200), { speedRate: 1.18 });
                    const b64 = res && (res.audioBase64 || res.base64);
                    if (res && res.ok && typeof b64 === 'string' && b64.trim().length >= 16 && activeSpeakBtn === btn) {
                        const audio = new Audio(`data:${res.mimeType || 'audio/mpeg'};base64,${b64}`);
                        audio.playbackRate = res.playbackRate || 1.18;
                        activeAudio = audio;
                        audio.onended = () => stopSpeaking();
                        audio.onerror = () => stopSpeaking();
                        if (audio.src) {
                            await audio.play();
                            return;
                        }
                    }
                } catch (_) {}
            }
            if (window.speechSynthesis && activeSpeakBtn === btn) {
                const utter = new SpeechSynthesisUtterance(raw.slice(0, 1200));
                utter.lang = isHindi ? 'hi-IN' : 'en-IN';
                utter.rate = 1.18;
                utter.onend = () => stopSpeaking();
                utter.onerror = () => stopSpeaking();
                window.speechSynthesis.speak(utter);
            } else {
                stopSpeaking();
            }
        });
    };
    wireSpeakBtn(btnSpeakQuick, () => aiSummaryRaw);
    wireSpeakBtn(btnSpeakAi, () => aiSummaryRaw);

    const wireCopyBtn = (btn, getText) => {
        if (!btn) return;
        btn.addEventListener('click', async () => {
            const txt = getText();
            if (!txt) return;
            try {
                await navigator.clipboard.writeText(txt);
                btn.textContent = 'Copied ✓';
                setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
            } catch (_) {}
        });
    };
    wireCopyBtn(btnCopyQuick, () => aiSummaryRaw);
    wireCopyBtn(btnCopyAi, () => aiSummaryRaw);

    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const q = input ? input.value.trim() : '';
            if (!q) return;
            const modeParam = activeTab === 'ai' ? '&mode=ai' : (activeTab !== 'all' ? `&tab=${activeTab}` : '');
            window.location.href = `nora://search?q=${encodeURIComponent(q)}${modeParam}`;
        });
    }

    let previewImagesCache = [];
    const tabPages = {};
    const tabSeenUrls = {};
    let isLoadingMore = false;

    async function fetchCategory(cat, pageNum = 1) {
        if (pageNum === 1 && tabCache[cat]) return tabCache[cat];
        if (!bridge.noraSearchWeb) return [];
        const res = await bridge.noraSearchWeb(query, cat, pageNum).catch(() => null);
        const list = (res && Array.isArray(res.results)) ? res.results : [];
        if (cat === 'all' && pageNum === 1 && res && Array.isArray(res.previewImages)) {
            previewImagesCache = res.previewImages
                .map(p => ({ ...p, url: unwrapAndCleanUrl(p.url) || p.imageUrl || '' }))
                .filter(p => Boolean(p.url));
        }
        if (!tabSeenUrls[cat]) tabSeenUrls[cat] = new Set();
        const fresh = [];
        for (const item of list) {
            const cleanTarget = cat === 'maps' ? String(item.url || '') : unwrapAndCleanUrl(item.url);
            const dedupKey = cat === 'images'
                ? String(item.imageUrl || item.thumbUrl || cleanTarget || '').split('?')[0].toLowerCase()
                : String(cleanTarget || '').replace(/\/+$/, '');
            if (!dedupKey || tabSeenUrls[cat].has(dedupKey)) continue;
            tabSeenUrls[cat].add(dedupKey);
            fresh.push({ ...item, url: cleanTarget || item.imageUrl || '' });
        }
        if (pageNum === 1) {
            tabCache[cat] = fresh;
            tabPages[cat] = 1;
        } else {
            tabCache[cat] = [...(tabCache[cat] || []), ...fresh];
            tabPages[cat] = pageNum;
        }
        return fresh;
    }

    function renderPreviewStrip(show) {
        if (!previewStrip) return;
        if (!show || !previewImagesCache || previewImagesCache.length === 0) {
            previewStrip.style.display = 'none';
            previewStrip.innerHTML = '';
            return;
        }
        previewStrip.style.display = 'grid';
        previewStrip.innerHTML = previewImagesCache.slice(0, 6).map(img => `
            <a class="ns-preview-tile" href="${escapeHtml(img.url)}" title="${escapeHtml(img.title || '')}">
                <img src="${escapeHtml(img.thumbUrl || img.imageUrl)}" alt="${escapeHtml(img.title || '')}" loading="lazy" onerror="this.closest('.ns-preview-tile').remove()">
            </a>
        `).join('');
    }

    function renderSources(items) {
        if (!sourcesStrip) return;
        if (!items || items.length === 0) {
            sourcesStrip.innerHTML = '<div class="ns-empty">No live web sources returned.</div>';
            return;
        }
        sourcesStrip.innerHTML = items.slice(0, 6).map((item, idx) => {
            const domain = getDomain(item.url);
            return `
                <a class="ns-source-card" href="${escapeHtml(item.url)}" title="${escapeHtml(item.url)}">
                    <div class="ns-source-meta">
                        <img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32" alt="" onerror="this.style.display='none'">
                        <span>[${idx + 1}] ${escapeHtml(domain)}</span>
                    </div>
                    <div class="ns-source-title">${escapeHtml(item.title || item.url)}</div>
                </a>
            `;
        }).join('');
    }

    function buildResultCardsHtml(items, cat) {
        return items.map(item => {
            const meta = formatSiteAndBreadcrumb(item.url);
            const subLabel = item.source ? `${item.source}${item.pubDate ? ` • ${item.pubDate.slice(0, 16)}` : ''}` : meta.breadcrumb;
            if (cat === 'videos') {
                const videoPlaySvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
                const thumbInner = item.thumbUrl
                    ? `<img class="ns-video-thumb" src="${escapeHtml(item.thumbUrl)}" alt="" loading="lazy" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';"><div class="ns-video-fallback-icon" style="display:none;"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="4" width="20" height="16" rx="3"/><polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/></svg></div><span class="ns-video-play-badge">${videoPlaySvg}</span>`
                    : `<div class="ns-video-fallback-icon"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="4" width="20" height="16" rx="3"/><polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/></svg></div>`;
                return `
                    <article class="ns-result-card ns-video-card">
                        <a class="ns-video-thumb-wrap" href="${escapeHtml(item.url)}">
                            ${thumbInner}
                            ${item.duration ? `<span class="ns-video-duration">${escapeHtml(item.duration)}</span>` : ''}
                        </a>
                        <div class="ns-card-main">
                            <div class="ns-result-domain">${escapeHtml(subLabel)}</div>
                            <a class="ns-result-link" href="${escapeHtml(item.url)}">${escapeHtml(item.title || item.url)}</a>
                            ${item.snippet ? `<div class="ns-result-snippet">${escapeHtml(item.snippet)}</div>` : ''}
                        </div>
                    </article>
                `;
            }
            const favUrl = meta.host ? `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(meta.host)}` : '';
            const officialBadge = (cat === 'all' && item.isOfficialMatch)
                ? '<span class="ns-official-badge">★ Official / Top Match</span>'
                : '';
            return `
                <article class="ns-result-card ns-rich-card${(cat === 'all' && item.isOfficialMatch) ? ' ns-official-card' : ''}">
                    <div class="ns-card-main">
                        <div class="ns-card-header">
                            <div class="ns-favicon-wrap">
                                ${favUrl ? `<img src="${escapeHtml(favUrl)}" alt="" onerror="this.parentElement.textContent='${escapeHtml(meta.initial)}'">` : escapeHtml(meta.initial)}
                            </div>
                            <div class="ns-site-meta">
                                <span class="ns-site-name">${escapeHtml(meta.siteName)}${officialBadge}</span>
                                <span class="ns-breadcrumb">${escapeHtml(subLabel)}</span>
                            </div>
                        </div>
                        <a class="ns-result-link" href="${escapeHtml(item.url)}">${escapeHtml(item.title || item.url)}</a>
                        ${item.snippet ? `<div class="ns-result-snippet">${escapeHtml(item.snippet)}</div>` : ''}
                    </div>
                    ${item.thumbUrl ? `<img class="ns-card-thumb" src="${escapeHtml(item.thumbUrl)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
                </article>
            `;
        }).join('');
    }

    // Image Lightbox State & Controls
    const lightbox = document.getElementById('ns-image-lightbox');
    const lbImg = document.getElementById('ns-lb-img');
    const lbTitle = document.getElementById('ns-lb-title');
    const lbMeta = document.getElementById('ns-lb-meta');
    const lbOpenImg = document.getElementById('btn-ns-lb-open-img');
    const lbVisitSite = document.getElementById('btn-ns-lb-visit-site');
    const lbClose = document.getElementById('btn-ns-lb-close');
    const lbPrev = document.getElementById('btn-ns-lb-prev');
    const lbNext = document.getElementById('btn-ns-lb-next');
    let lbIndex = 0;

    function openImageLightbox(idx) {
        const imgs = tabCache.images || [];
        if (!lightbox || imgs.length === 0) return;
        lbIndex = ((idx % imgs.length) + imgs.length) % imgs.length;
        const it = imgs[lbIndex];
        if (lbImg) {
            lbImg.src = it.imageUrl || it.thumbUrl || '';
            lbImg.onerror = () => {
                if (it.thumbUrl && lbImg.src !== it.thumbUrl) lbImg.src = it.thumbUrl;
            };
        }
        if (lbTitle) lbTitle.textContent = it.title || query || 'Image Preview';
        if (lbMeta) {
            const dim = (it.width && it.height) ? `${it.width} × ${it.height} • ` : '';
            const dom = it.sourceDomain || getDomain(it.url);
            lbMeta.textContent = `${dim}${dom}`;
        }
        if (lbOpenImg) lbOpenImg.href = it.imageUrl || it.thumbUrl || '#';
        if (lbVisitSite) lbVisitSite.href = it.url || it.imageUrl || '#';
        lightbox.classList.add('open');
    }

    function closeImageLightbox() {
        if (lightbox) lightbox.classList.remove('open');
        if (lbImg) lbImg.removeAttribute('src');
    }

    if (lbClose) lbClose.addEventListener('click', closeImageLightbox);
    if (lbPrev) lbPrev.addEventListener('click', () => openImageLightbox(lbIndex - 1));
    if (lbNext) lbNext.addEventListener('click', () => openImageLightbox(lbIndex + 1));
    if (lightbox) {
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) closeImageLightbox();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (!lightbox || !lightbox.classList.contains('open')) return;
        if (e.key === 'Escape') closeImageLightbox();
        else if (e.key === 'ArrowLeft') openImageLightbox(lbIndex - 1);
        else if (e.key === 'ArrowRight') openImageLightbox(lbIndex + 1);
    });

    function buildImageCardsHtml(items, startOffset = 0) {
        return items.map((item, idx) => {
            const realIdx = startOffset + idx;
            const dom = item.sourceDomain || getDomain(item.url);
            const resTag = (item.width && item.height) ? `<span class="ns-image-res">${item.width}×${item.height}</span>` : '';
            return `
                <a class="ns-image-card" href="${escapeHtml(item.imageUrl || item.url)}" data-img-idx="${realIdx}" title="${escapeHtml(item.title || '')}">
                    <div class="ns-image-thumb-box">
                        <img src="${escapeHtml(item.thumbUrl || item.imageUrl)}" alt="${escapeHtml(item.title || '')}" loading="lazy" onerror="this.closest('.ns-image-card').style.display='none'">
                        ${resTag}
                    </div>
                    <div class="ns-image-meta">
                        <div class="ns-image-caption">${escapeHtml(item.title || dom)}</div>
                        <div class="ns-image-domain">${escapeHtml(dom)}</div>
                    </div>
                </a>
            `;
        }).join('');
    }

    function renderWebList(items, cat, append = false) {
        if (!resultsList) return;
        if (!append && (!items || items.length === 0)) {
            resultsList.className = 'ns-results-list';
            resultsList.innerHTML = '<div class="ns-empty">No results found for this category. Try another tab or refine your search.</div>';
            if (moreWrap) moreWrap.style.display = 'none';
            return;
        }
        if (cat === 'images') {
            resultsList.className = 'ns-images-grid';
            const totalBefore = append ? Math.max(0, (tabCache.images || []).length - items.length) : 0;
            const html = buildImageCardsHtml(items, totalBefore);
            if (append) {
                resultsList.insertAdjacentHTML('beforeend', html);
            } else {
                resultsList.innerHTML = html;
            }
            resultsList.querySelectorAll('.ns-image-card[data-img-idx]').forEach(card => {
                if (card.dataset.lbBound) return;
                card.dataset.lbBound = '1';
                card.addEventListener('click', (e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                    e.preventDefault();
                    openImageLightbox(Number(card.dataset.imgIdx) || 0);
                });
            });
            if (moreWrap) moreWrap.style.display = 'block';
            return;
        }
        if (cat === 'maps') {
            resultsList.className = 'ns-results-list';
            const first = items[0];
            const makeOsmEmbed = (p) => {
                const lat = Number(p.lat);
                const lon = Number(p.lon);
                const d = 0.04;
                const bbox = p.boundingbox && p.boundingbox.length === 4
                    ? `${p.boundingbox[2]},${p.boundingbox[0]},${p.boundingbox[3]},${p.boundingbox[1]}`
                    : `${lon - d},${lat - d},${lon + d},${lat + d}`;
                return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat}%2C${lon}`;
            };
            resultsList.innerHTML = `
                <iframe class="ns-map-frame" id="ns-map-frame" src="${escapeHtml(makeOsmEmbed(first))}" title="NORA Maps"></iframe>
                ${items.map((p, idx) => `
                    <article class="ns-result-card ns-rich-card">
                        <div class="ns-card-main">
                            <div class="ns-result-domain">${escapeHtml(p.type || 'location')} • ${escapeHtml(p.snippet || '')}</div>
                            <a class="ns-result-link ns-map-place-link" href="${escapeHtml(p.url)}" data-idx="${idx}">${escapeHtml(p.title)}</a>
                        </div>
                        <a class="ns-btn-outline" href="${escapeHtml(p.url)}" style="flex-shrink:0;align-self:center;">Open Map</a>
                    </article>
                `).join('')}
            `;
            const mapFrame = document.getElementById('ns-map-frame');
            resultsList.querySelectorAll('.ns-map-place-link').forEach(link => {
                link.addEventListener('click', (e) => {
                    const p = items[Number(link.dataset.idx)];
                    if (p && mapFrame) {
                        e.preventDefault();
                        mapFrame.src = makeOsmEmbed(p);
                    }
                });
            });
            if (moreWrap) moreWrap.style.display = 'none';
            return;
        }
        if (cat === 'shopping') {
            resultsList.className = 'ns-results-list';
            resultsList.innerHTML = items.map(item => {
                const meta = formatSiteAndBreadcrumb(item.url);
                const storeLabel = item.storeName || meta.host || getDomain(item.url);
                const favUrl = meta.host ? `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(meta.host)}` : '';
                return `
                    <article class="ns-result-card ns-rich-card">
                        <div class="ns-card-main">
                            <div class="ns-card-header">
                                <div class="ns-favicon-wrap">
                                    ${favUrl ? `<img src="${escapeHtml(favUrl)}" alt="" onerror="this.parentElement.textContent='${escapeHtml(meta.initial)}'">` : escapeHtml(meta.initial)}
                                </div>
                                <div class="ns-site-meta">
                                    <span class="ns-site-name">${escapeHtml(meta.siteName)}</span>
                                    <span class="ns-breadcrumb">${escapeHtml(storeLabel)}</span>
                                </div>
                            </div>
                            <a class="ns-result-link" href="${escapeHtml(item.url)}">${escapeHtml(item.title || item.url)}</a>
                            ${item.snippet ? `<div class="ns-result-snippet">${escapeHtml(item.snippet)}</div>` : ''}
                            ${item.price ? `<span class="ns-shopping-price">${escapeHtml(item.price)}</span>` : ''}
                        </div>
                        ${item.thumbUrl ? `<img class="ns-card-thumb" src="${escapeHtml(item.thumbUrl)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
                    </article>
                `;
            }).join('');
            if (moreWrap) moreWrap.style.display = 'none';
            return;
        }
        resultsList.className = 'ns-results-list';
        const html = buildResultCardsHtml(items, cat);
        if (append) {
            resultsList.insertAdjacentHTML('beforeend', html);
        } else {
            resultsList.innerHTML = html;
        }
        if (moreWrap && (cat === 'all' || cat === 'videos' || cat === 'images')) {
            moreWrap.style.display = 'block';
        } else if (moreWrap) {
            moreWrap.style.display = 'none';
        }
    }

    async function loadMoreResults() {
        if (isLoadingMore || (activeTab !== 'all' && activeTab !== 'videos' && activeTab !== 'images') || !query) return;
        isLoadingMore = true;
        if (btnMoreResults) btnMoreResults.textContent = 'Loading more...';
        try {
            const nextPage = (tabPages[activeTab] || 1) + 1;
            const fresh = await fetchCategory(activeTab, nextPage);
            if (fresh.length > 0) {
                renderWebList(fresh, activeTab, true);
                if (resultsTitle) {
                    const total = (tabCache[activeTab] || []).length;
                    const label = activeTab === 'all' ? 'Web Results' : `${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Results`;
                    resultsTitle.textContent = `${label} (${total})`;
                }
            } else if (btnMoreResults) {
                btnMoreResults.textContent = 'No More Results';
                return;
            }
        } finally {
            isLoadingMore = false;
            if (btnMoreResults && btnMoreResults.textContent === 'Loading more...') btnMoreResults.textContent = 'More Results';
        }
    }

    if (btnMoreResults) {
        btnMoreResults.addEventListener('click', loadMoreResults);
    }
    window.addEventListener('scroll', () => {
        if (isLoadingMore || (activeTab !== 'all' && activeTab !== 'videos' && activeTab !== 'images')) return;
        if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 260) {
            loadMoreResults();
        }
    });

    async function ensureAiAnswer(snippets, isAiMode = false) {
        const mode = isAiMode ? 'ai' : 'quick';
        if (aiSummaryRaw) {
            if (aiBody) aiBody.innerHTML = formatSimpleText(aiSummaryRaw);
            if (aiModeBody) aiModeBody.innerHTML = formatSimpleText(aiSummaryRaw);
            if (aiCard && !isAiMode) aiCard.style.display = 'block';
            return;
        }
        if (!isAiMode && (!Array.isArray(snippets) || snippets.length === 0)) {
            if (aiCard) aiCard.style.display = 'none';
            return;
        }
        try {
            if (bridge.noraSearchAiAnswer) {
                const aiRes = await bridge.noraSearchAiAnswer(query, snippets, [], query, { mode });
                if (!isAiMode && (!aiRes || !aiRes.ok || aiRes.hideQuickAnswer || !String(aiRes.text || '').trim())) {
                    if (aiCard) aiCard.style.display = 'none';
                    return;
                }
                aiSummaryRaw = (aiRes && aiRes.ok && aiRes.text)
                    ? aiRes.text
                    : (snippets.length > 0 ? `Top web matches found for "${query}".` : 'No answer available.');
            } else {
                if (!isAiMode) {
                    if (aiCard) aiCard.style.display = 'none';
                    return;
                }
                aiSummaryRaw = `Found ${snippets.length} web results for "${query}".`;
            }
        } catch (_) {
            if (!isAiMode) {
                if (aiCard) aiCard.style.display = 'none';
                return;
            }
            aiSummaryRaw = 'Could not generate AI summary right now.';
        }
        if (aiBody) aiBody.innerHTML = formatSimpleText(aiSummaryRaw);
        if (aiModeBody) aiModeBody.innerHTML = formatSimpleText(aiSummaryRaw);
        if (aiCard && !isAiMode) aiCard.style.display = 'block';
        aiHistory = [
            { role: 'user', content: query },
            { role: 'assistant', content: aiSummaryRaw }
        ];
    }

    async function switchCategory(tab) {
        activeTab = tab;
        if (tabsBar) {
            tabsBar.querySelectorAll('.ns-tab-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tab === tab);
            });
        }
        if (!query) return;

        const isAi = tab === 'ai';
        const isAll = tab === 'all';
        const isRawUrl = /^https?:\/\//i.test(query);
        if (aiModeSection) aiModeSection.style.display = isAi ? 'block' : 'none';
        if (aiCard) aiCard.style.display = (isAll && !isRawUrl) ? 'block' : 'none';
        if (resultsTitle) {
            resultsTitle.style.display = isAi ? 'none' : 'block';
            resultsTitle.textContent = tab === 'all' ? 'Web Results' : `${tab.charAt(0).toUpperCase() + tab.slice(1)} Results`;
        }
        if (resultsList) {
            resultsList.style.display = isAi ? 'none' : (tab === 'images' ? 'grid' : 'flex');
            if (!isAi) resultsList.innerHTML = '<div class="ns-empty">Loading results...</div>';
        }

        const catKey = isAi ? 'all' : tab;
        const items = await fetchCategory(catKey);
        if (!isAi && resultsTitle && items.length > 0) {
            const label = isAll ? 'Web Results' : `${tab.charAt(0).toUpperCase() + tab.slice(1)} Results`;
            resultsTitle.textContent = `${label} (${(tabCache[tab] || items).length})`;
        }
        if (isAi) {
            if (moreWrap) moreWrap.style.display = 'none';
            renderPreviewStrip(false);
            renderSources(items);
            await ensureAiAnswer(items, true);
        } else {
            renderPreviewStrip(isAll);
            renderWebList(items, tab);
            if (isAll && !isRawUrl) await ensureAiAnswer(items, false);
        }
    }

    if (tabsBar) {
        tabsBar.querySelectorAll('.ns-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => switchCategory(btn.dataset.tab || 'all'));
        });
    }

    if (followUpForm && followUpInput && followUpList) {
        followUpForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const q = followUpInput.value.trim();
            if (!q || !bridge.noraSearchAiAnswer) return;
            followUpInput.value = '';
            const card = document.createElement('div');
            card.className = 'ns-followup-item';
            card.innerHTML = `<div class="ns-followup-q">${escapeHtml(q)}</div><div class="ns-ai-body">Thinking...</div>`;
            followUpList.appendChild(card);
            const bodyEl = card.querySelector('.ns-ai-body');
            const snippets = tabCache.all || [];
            const res = await bridge.noraSearchAiAnswer(q, snippets, aiHistory, query).catch(() => null);
            const ans = (res && res.ok && res.text) ? res.text : 'Could not answer follow-up right now.';
            if (bodyEl) bodyEl.innerHTML = formatSimpleText(ans);
            aiHistory.push({ role: 'user', content: q }, { role: 'assistant', content: ans });
        });
    }

    document.addEventListener('click', (e) => {
        const anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!anchor || anchor.classList.contains('ns-map-place-link')) return;
        const rawHref = anchor.getAttribute('href') || '';
        if (!rawHref || /^nora:\/\//i.test(rawHref)) return;
        const cleanHref = unwrapAndCleanUrl(rawHref);
        e.preventDefault();
        if (!cleanHref) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
            window.open(cleanHref, '_blank', 'noopener');
        } else {
            window.location.assign(cleanHref);
        }
    });

    if (!query) {
        if (aiBody) aiBody.textContent = 'Type a query above to search the web with NORA AI + live web results.';
        if (resultsList) resultsList.innerHTML = '';
        return;
    }

    await switchCategory(activeTab);
});
