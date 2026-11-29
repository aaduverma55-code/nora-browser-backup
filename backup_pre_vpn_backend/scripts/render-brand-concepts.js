/**
 * NORA Browser - Render Brand Concepts Presentation Sheets
 * Uses Electron offscreen to generate high-resolution comparison cards and matrix
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

const conceptsDir = path.join(__dirname, '../brand-concepts');

function buildConceptCardHtml(conceptKey, title, subtitle, desc, attributes) {
    const symbolSvg = fs.readFileSync(path.join(conceptsDir, `concept-${conceptKey}-symbol.svg`), 'utf8');
    const lockupDarkSvg = fs.readFileSync(path.join(conceptsDir, `concept-${conceptKey}-lockup-dark.svg`), 'utf8');
    const lockupLightSvg = fs.readFileSync(path.join(conceptsDir, `concept-${conceptKey}-lockup-light.svg`), 'utf8');

    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            background: #070b16;
            color: #f1f5f9;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif;
            padding: 40px;
            width: 1000px;
            height: 680px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }
        .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            padding-bottom: 16px;
        }
        .concept-title {
            font-size: 28px;
            font-weight: 800;
            letter-spacing: -0.5px;
            color: #ffffff;
        }
        .concept-subtitle {
            font-size: 13px;
            font-weight: 600;
            letter-spacing: 3px;
            text-transform: uppercase;
            color: #38bdf8;
            margin-top: 4px;
        }
        .concept-badge {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 1.5px;
            text-transform: uppercase;
            background: rgba(56, 189, 248, 0.12);
            color: #38bdf8;
            border: 1px solid rgba(56, 189, 248, 0.3);
            padding: 6px 14px;
            border-radius: 20px;
        }
        .main-grid {
            display: grid;
            grid-template-columns: 320px 1fr;
            gap: 24px;
            flex: 1;
            margin: 24px 0;
        }
        .symbol-card {
            background: radial-gradient(circle at 50% 30%, #111a2e 0%, #080d1a 100%);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 16px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 24px;
            position: relative;
        }
        .symbol-inner {
            width: 200px;
            height: 200px;
        }
        .right-column {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }
        .lockup-box {
            background: #0d1527;
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 12px;
            padding: 16px 20px;
            display: flex;
            align-items: center;
            height: 120px;
        }
        .lockup-box.light {
            background: #f8fafc;
            border-color: #cbd5e1;
        }
        .lockup-box svg {
            width: 100%;
            height: 100%;
        }
        .scale-strip {
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.06);
            border-radius: 10px;
            padding: 12px 20px;
            display: flex;
            align-items: center;
            justify-content: space-around;
        }
        .scale-item {
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 6px;
        }
        .scale-label {
            font-size: 10px;
            color: #64748b;
            font-weight: 600;
        }
        .footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            padding-top: 14px;
            font-size: 12px;
            color: #94a3b8;
        }
        .attr-tags {
            display: flex;
            gap: 8px;
        }
        .attr-tag {
            background: rgba(255, 255, 255, 0.05);
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 11px;
            color: #cbd5e1;
        }
    </style>
</head>
<body>
    <div class="header">
        <div>
            <div class="concept-title">${title}</div>
            <div class="concept-subtitle">${subtitle}</div>
        </div>
        <div class="concept-badge">NORA Brand Exploration</div>
    </div>

    <div class="main-grid">
        <div class="symbol-card">
            <div class="symbol-inner">${symbolSvg}</div>
            <div style="font-size: 11px; color: #64748b; margin-top: 12px; letter-spacing: 1px;">PRIMARY EMBLEM</div>
        </div>

        <div class="right-column">
            <!-- Dark Lockup -->
            <div class="lockup-box">
                ${lockupDarkSvg}
            </div>

            <!-- Light Lockup -->
            <div class="lockup-box light">
                ${lockupLightSvg}
            </div>

            <!-- Scale & Legibility Test -->
            <div class="scale-strip">
                <div class="scale-item">
                    <div style="width: 16px; height: 16px;">${symbolSvg}</div>
                    <span class="scale-label">16px Favicon</span>
                </div>
                <div class="scale-item">
                    <div style="width: 24px; height: 24px;">${symbolSvg}</div>
                    <span class="scale-label">24px Header</span>
                </div>
                <div class="scale-item">
                    <div style="width: 32px; height: 32px;">${symbolSvg}</div>
                    <span class="scale-label">32px Tab/Bar</span>
                </div>
                <div class="scale-item">
                    <div style="width: 48px; height: 48px;">${symbolSvg}</div>
                    <span class="scale-label">48px Desktop</span>
                </div>
                <div class="scale-item">
                    <div style="width: 64px; height: 64px;">${symbolSvg}</div>
                    <span class="scale-label">64px Hero</span>
                </div>
            </div>
        </div>
    </div>

    <div class="footer">
        <div><strong>Design Philosophy:</strong> ${desc}</div>
        <div class="attr-tags">
            ${attributes.map(a => `<span class="attr-tag">${a}</span>`).join('')}
        </div>
    </div>
</body>
</html>`;
}

function buildMatrixHtml() {
    const symA = fs.readFileSync(path.join(conceptsDir, 'concept-a-symbol.svg'), 'utf8');
    const symB = fs.readFileSync(path.join(conceptsDir, 'concept-b-symbol.svg'), 'utf8');
    const symC = fs.readFileSync(path.join(conceptsDir, 'concept-c-symbol.svg'), 'utf8');

    const lockA = fs.readFileSync(path.join(conceptsDir, 'concept-a-lockup-dark.svg'), 'utf8');
    const lockB = fs.readFileSync(path.join(conceptsDir, 'concept-b-lockup-dark.svg'), 'utf8');
    const lockC = fs.readFileSync(path.join(conceptsDir, 'concept-c-lockup-dark.svg'), 'utf8');

    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            background: #050811;
            color: #f1f5f9;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif;
            padding: 36px 40px;
            width: 1200px;
            height: 820px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }
        .header {
            text-align: center;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            padding-bottom: 20px;
        }
        .title {
            font-size: 30px;
            font-weight: 800;
            letter-spacing: -0.5px;
            color: #ffffff;
        }
        .subtitle {
            font-size: 13px;
            font-weight: 600;
            letter-spacing: 4px;
            text-transform: uppercase;
            color: #38bdf8;
            margin-top: 6px;
        }
        .grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 24px;
            margin: 24px 0;
            flex: 1;
        }
        .concept-col {
            background: #0a0f1d;
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 16px;
            padding: 24px;
            display: flex;
            flex-direction: column;
            gap: 16px;
            position: relative;
            transition: all 0.2s ease;
        }
        .col-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid rgba(255, 255, 255, 0.06);
            padding-bottom: 12px;
        }
        .concept-tag {
            font-size: 12px;
            font-weight: 800;
            letter-spacing: 1.5px;
            text-transform: uppercase;
            color: #38bdf8;
        }
        .concept-name {
            font-size: 16px;
            font-weight: 700;
            color: #ffffff;
        }
        .symbol-box {
            background: radial-gradient(circle at 50% 30%, #131b2e 0%, #070b14 100%);
            border: 1px solid rgba(255, 255, 255, 0.06);
            border-radius: 12px;
            height: 180px;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 16px;
        }
        .symbol-box svg {
            width: 140px;
            height: 140px;
        }
        .lockup-mini {
            background: rgba(255, 255, 255, 0.02);
            border: 1px solid rgba(255, 255, 255, 0.05);
            border-radius: 10px;
            padding: 10px;
            height: 60px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .lockup-mini svg {
            width: 100%;
            height: 100%;
        }
        .specs {
            display: flex;
            flex-direction: column;
            gap: 8px;
            font-size: 12px;
            color: #94a3b8;
            flex: 1;
        }
        .spec-item {
            display: flex;
            justify-content: space-between;
            border-bottom: 1px dashed rgba(255, 255, 255, 0.05);
            padding-bottom: 4px;
        }
        .spec-label {
            color: #64748b;
        }
        .scale-preview {
            display: flex;
            align-items: center;
            justify-content: space-around;
            background: rgba(0, 0, 0, 0.3);
            border-radius: 8px;
            padding: 8px;
        }
        .scale-preview small {
            font-size: 9px;
            color: #64748b;
        }
        .footer {
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            padding-top: 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 12px;
            color: #64748b;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="title">NORA BROWSER — BRAND IDENTITY CONCEPTS</div>
        <div class="subtitle">Minimalist • Luxury • Architectural Wolf Emblems</div>
    </div>

    <div class="grid">
        <!-- CONCEPT A -->
        <div class="concept-col">
            <div class="col-header">
                <span class="concept-tag">Concept A</span>
                <span class="concept-name">Minimal Geometric</span>
            </div>
            <div class="symbol-box">
                ${symA}
            </div>
            <div class="lockup-mini">
                ${lockA}
            </div>
            <div class="scale-preview">
                <div style="text-align:center;"><div style="width:16px;height:16px;margin:auto;">${symA}</div><small>16px</small></div>
                <div style="text-align:center;"><div style="width:24px;height:24px;margin:auto;">${symA}</div><small>24px</small></div>
                <div style="text-align:center;"><div style="width:32px;height:32px;margin:auto;">${symA}</div><small>32px</small></div>
            </div>
            <div class="specs">
                <div class="spec-item"><span class="spec-label">Style:</span><span>Intelligent Negative Space</span></div>
                <div class="spec-item"><span class="spec-label">Geometry:</span><span>Symmetrical Razor Contour</span></div>
                <div class="spec-item"><span class="spec-label">Vibe:</span><span>Quiet, Calm, Vigilant Alpha</span></div>
                <div class="spec-item"><span class="spec-label">Favicon Legibility:</span><span style="color:#38bdf8;">Exceptional (Clean Lines)</span></div>
            </div>
        </div>

        <!-- CONCEPT B -->
        <div class="concept-col">
            <div class="col-header">
                <span class="concept-tag">Concept B</span>
                <span class="concept-name">Abstract Luxury</span>
            </div>
            <div class="symbol-box">
                ${symB}
            </div>
            <div class="lockup-mini">
                ${lockB}
            </div>
            <div class="scale-preview">
                <div style="text-align:center;"><div style="width:16px;height:16px;margin:auto;">${symB}</div><small>16px</small></div>
                <div style="text-align:center;"><div style="width:24px;height:24px;margin:auto;">${symB}</div><small>24px</small></div>
                <div style="text-align:center;"><div style="width:32px;height:32px;margin:auto;">${symB}</div><small>32px</small></div>
            </div>
            <div class="specs">
                <div class="spec-item"><span class="spec-label">Style:</span><span>Monogram Lupo Ribbon</span></div>
                <div class="spec-item"><span class="spec-label">Geometry:</span><span>Continuous Aerodynamic Curves</span></div>
                <div class="spec-item"><span class="spec-label">Vibe:</span><span>Haute Tech / Automotive Luxury</span></div>
                <div class="spec-item"><span class="spec-label">Favicon Legibility:</span><span style="color:#38bdf8;">High (Bold Silhouette)</span></div>
            </div>
        </div>

        <!-- CONCEPT C -->
        <div class="concept-col">
            <div class="col-header">
                <span class="concept-tag">Concept C</span>
                <span class="concept-name">Modern Architectural</span>
            </div>
            <div class="symbol-box">
                ${symC}
            </div>
            <div class="lockup-mini">
                ${lockC}
            </div>
            <div class="scale-preview">
                <div style="text-align:center;"><div style="width:16px;height:16px;margin:auto;">${symC}</div><small>16px</small></div>
                <div style="text-align:center;"><div style="width:24px;height:24px;margin:auto;">${symC}</div><small>24px</small></div>
                <div style="text-align:center;"><div style="width:32px;height:32px;margin:auto;">${symC}</div><small>32px</small></div>
            </div>
            <div class="specs">
                <div class="spec-item"><span class="spec-label">Style:</span><span>Modular Apex Prism</span></div>
                <div class="spec-item"><span class="spec-label">Geometry:</span><span>Engineered Facets & Channels</span></div>
                <div class="spec-item"><span class="spec-label">Vibe:</span><span>Structured, Solid, High-Precision</span></div>
                <div class="spec-item"><span class="spec-label">Favicon Legibility:</span><span style="color:#38bdf8;">Exceptional (Solid Mass)</span></div>
            </div>
        </div>
    </div>

    <div class="footer">
        <div>Palette: Obsidian Black (#0a0f1d) • Deep Navy (#0f172a) • Metallic Silver (#e2e8f0) • Ice Blue (#38bdf8)</div>
        <div>Please select Concept A, B, or C for final production asset generation & browser integration.</div>
    </div>
</body>
</html>`;
}

app.whenReady().then(async () => {
    try {
        console.log('Rendering presentation sheets...');

        // Concept A
        const htmlA = buildConceptCardHtml(
            'a',
            'Concept A: Minimal Geometric',
            'The Sentinel Alpha — Precision Negative Space',
            'Pure symmetrical geometric contours with an open crown. Intelligent negative space allows the eye to complete the wolf structure with zero cartoon elements.',
            ['Negative Space', 'Symmetrical', 'Minimalist', 'Calm & Intelligent']
        );
        fs.writeFileSync(path.join(conceptsDir, 'concept-a-card.html'), htmlA, 'utf8');

        // Concept B
        const htmlB = buildConceptCardHtml(
            'b',
            'Concept B: Abstract Luxury',
            'The Monogram Lupo — Aerodynamic Ribbon Curve',
            'Continuous flowing curves inspired by luxury automotive marques. Embeds an abstract "N" rhythm with sleek aerodynamic poise.',
            ['Luxury Ribbon', 'Automotive Chic', 'Aerodynamic', 'Understated']
        );
        fs.writeFileSync(path.join(conceptsDir, 'concept-b-card.html'), htmlB, 'utf8');

        // Concept C
        const htmlC = buildConceptCardHtml(
            'c',
            'Concept C: Modern Architectural',
            'The Apex Prism — Engineered Structural Planes',
            'Constructivist geometric facets separated by negative space channels. Grounded, engineered, and rock-solid at micro favicon resolutions.',
            ['Architectural', 'Engineered', 'Prismatic', 'Ultra-Legible']
        );
        fs.writeFileSync(path.join(conceptsDir, 'concept-c-card.html'), htmlC, 'utf8');

        // Comparison Matrix
        const matrixHtml = buildMatrixHtml();
        fs.writeFileSync(path.join(conceptsDir, 'concepts-matrix.html'), matrixHtml, 'utf8');

        // Render Cards to PNG
        const win = new BrowserWindow({
            width: 1000,
            height: 680,
            show: false,
            frame: false,
            webPreferences: { offscreen: true }
        });

        // 1. Concept A PNG
        await win.loadFile(path.join(conceptsDir, 'concept-a-card.html'));
        await new Promise(r => setTimeout(r, 600));
        let shot = await win.webContents.capturePage();
        fs.writeFileSync(path.join(conceptsDir, 'concept-a-preview.png'), shot.toPNG());
        console.log('Saved concept-a-preview.png');

        // 2. Concept B PNG
        await win.loadFile(path.join(conceptsDir, 'concept-b-card.html'));
        await new Promise(r => setTimeout(r, 600));
        shot = await win.webContents.capturePage();
        fs.writeFileSync(path.join(conceptsDir, 'concept-b-preview.png'), shot.toPNG());
        console.log('Saved concept-b-preview.png');

        // 3. Concept C PNG
        await win.loadFile(path.join(conceptsDir, 'concept-c-card.html'));
        await new Promise(r => setTimeout(r, 600));
        shot = await win.webContents.capturePage();
        fs.writeFileSync(path.join(conceptsDir, 'concept-c-preview.png'), shot.toPNG());
        console.log('Saved concept-c-preview.png');

        // 4. Matrix PNG (1200x820)
        win.setSize(1200, 820);
        await win.loadFile(path.join(conceptsDir, 'concepts-matrix.html'));
        await new Promise(r => setTimeout(r, 800));
        shot = await win.webContents.capturePage();
        fs.writeFileSync(path.join(conceptsDir, 'concepts-comparison-matrix.png'), shot.toPNG());
        console.log('Saved concepts-comparison-matrix.png');

        win.destroy();
        console.log('All concept presentation cards and matrix rendered successfully!');
        app.quit();
    } catch (err) {
        console.error('Failed to render concept sheets:', err);
        app.exit(1);
    }
});
