document.addEventListener('DOMContentLoaded', async () => {
    const bridge = window.noraPage || window.noraNewTab || {};
    const tabBtns = document.querySelectorAll('.hf-tab-btn');
    const panels = document.querySelectorAll('.hf-panel');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;
            tabBtns.forEach(b => b.classList.toggle('active', b === btn));
            panels.forEach(p => p.classList.toggle('active', p.id === `panel-${target}`));
        });
    });

    const categoryEl = document.getElementById('hf-category');
    const testerEl = document.getElementById('hf-tester');
    const descEl = document.getElementById('hf-desc');
    const chkSysInfo = document.getElementById('chk-hf-sysinfo');
    const btnScreenshot = document.getElementById('btn-hf-screenshot');
    const thumbWrap = document.getElementById('hf-thumb-wrap');
    const thumbImg = document.getElementById('hf-thumb-img');
    const thumbPath = document.getElementById('hf-thumb-path');
    const btnGmail = document.getElementById('btn-hf-gmail');
    const btnMailto = document.getElementById('btn-hf-mailto');
    const btnCopy = document.getElementById('btn-hf-copy');
    const statusEl = document.getElementById('hf-status');
    const fixStatusEl = document.getElementById('hf-fix-status');

    let capturedScreenshotPath = '';

    if (btnScreenshot) {
        btnScreenshot.addEventListener('click', async () => {
            if (!bridge.helpCaptureScreenshot) return;
            statusEl.textContent = 'Capturing screen...';
            const res = await bridge.helpCaptureScreenshot().catch(() => null);
            if (res && res.ok) {
                capturedScreenshotPath = res.filePath || '';
                if (thumbImg && res.dataUrl) thumbImg.src = res.dataUrl;
                if (thumbPath) thumbPath.textContent = capturedScreenshotPath;
                if (thumbWrap) thumbWrap.style.display = 'flex';
                statusEl.textContent = 'Screenshot attached and saved to pendrive-store\\feedback-reports.';
            } else {
                statusEl.textContent = 'Could not capture screenshot.';
            }
        });
    }

    async function buildFormattedReport() {
        const category = categoryEl ? categoryEl.value : 'Bug / Glitch';
        const tester = testerEl ? testerEl.value.trim() : '';
        const desc = descEl ? descEl.value.trim() : '';
        const lines = [
            `NORA Browser की समस्या यह है:`,
            `=============================`,
            `Category: ${category}`,
            tester ? `Tester / Contact: ${tester}` : null,
            `Description:\n${desc || '(No description provided)'}`
        ].filter(Boolean);

        if (capturedScreenshotPath) {
            lines.push(`Screenshot Saved At: ${capturedScreenshotPath}`);
        }

        if (chkSysInfo && chkSysInfo.checked && bridge.helpGetSystemInfo) {
            const info = await bridge.helpGetSystemInfo().catch(() => null);
            if (info) {
                lines.push(
                    `\nSystem & Browser Info:`,
                    `- Version: ${info.version || 'v1.0.0'}`,
                    `- OS: ${info.platform || ''} ${info.release || ''} (${info.arch || ''})`,
                    `- Electron / Chromium: ${info.electron || ''} / ${info.chrome || ''}`,
                    `- Active URL: ${info.activeUrl || 'nora://help'}`
                );
            }
        }
        return { category, body: lines.join('\n') };
    }

    if (btnGmail) {
        btnGmail.addEventListener('click', async () => {
            const { category, body } = await buildFormattedReport();
            if (bridge.helpSaveReport) await bridge.helpSaveReport(body).catch(() => {});
            const subject = `[NORA Browser Feedback] ${category}`;
            const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=aaduverma55@gmail.com&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            if (bridge.openUrl) {
                await bridge.openUrl(gmailUrl, true).catch(() => {});
            } else if (bridge.helpOpenExternal) {
                await bridge.helpOpenExternal(gmailUrl).catch(() => {});
            } else {
                window.open(gmailUrl, '_blank');
            }
            if (statusEl) statusEl.textContent = 'Opened Gmail compose for aaduverma55@gmail.com.';
        });
    }

    if (btnMailto) {
        btnMailto.addEventListener('click', async () => {
            const { category, body } = await buildFormattedReport();
            if (bridge.helpSaveReport) await bridge.helpSaveReport(body).catch(() => {});
            const subject = `[NORA Browser Feedback] ${category}`;
            const mailtoUrl = `mailto:aaduverma55@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            if (bridge.helpOpenExternal) {
                await bridge.helpOpenExternal(mailtoUrl).catch(() => {});
            } else {
                window.location.href = mailtoUrl;
            }
            if (statusEl) statusEl.textContent = 'Opened default mail app with pre-filled report for aaduverma55@gmail.com.';
        });
    }

    if (btnCopy) {
        btnCopy.addEventListener('click', async () => {
            const { body } = await buildFormattedReport();
            let copied = false;
            try {
                await navigator.clipboard.writeText(body);
                copied = true;
            } catch (_) {
                try {
                    const ta = document.createElement('textarea');
                    ta.value = body;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    copied = document.execCommand('copy');
                    document.body.removeChild(ta);
                } catch (_) {}
            }
            if (copied) {
                if (bridge.helpSaveReport) await bridge.helpSaveReport(body).catch(() => {});
                if (statusEl) statusEl.textContent = 'Copied full report to clipboard and saved to pendrive!';
            } else {
                if (statusEl) statusEl.textContent = 'Could not copy report.';
            }
        });
    }

    const btnFixCache = document.getElementById('btn-fix-cache');
    const btnFixBounds = document.getElementById('btn-fix-bounds');
    const btnFixDiag = document.getElementById('btn-fix-diag');

    if (btnFixCache) {
        btnFixCache.addEventListener('click', async () => {
            if (bridge.helpClearCache) await bridge.helpClearCache();
            fixStatusEl.textContent = 'Browser HTTP cache cleared on pendrive.';
        });
    }
    if (btnFixBounds) {
        btnFixBounds.addEventListener('click', async () => {
            if (bridge.helpResetBounds) await bridge.helpResetBounds();
            fixStatusEl.textContent = 'View bounds reset cleanly.';
        });
    }
    if (btnFixDiag) {
        btnFixDiag.addEventListener('click', async () => {
            if (!bridge.helpExportDiagnostic) return;
            const res = await bridge.helpExportDiagnostic().catch(() => null);
            fixStatusEl.textContent = (res && res.ok)
                ? `Diagnostic log saved to: ${res.filePath}`
                : 'Failed to export diagnostic log.';
        });
    }
});
