/**
 * NORA Browser - Concept A Production Asset Builder
 * Generates final production SVGs, PNGs (16px to 512px), and multi-resolution Windows .ico
 */
const { app, BrowserWindow, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

const assetsDir = path.join(__dirname, '../assets');
const iconsDir = path.join(assetsDir, 'icons');
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(iconsDir, { recursive: true });

/**
 * Concept A: Precision Vector Paths Generator
 * Center = X:256, Y:256, ViewBox = 0 0 512 512
 */
function getConceptAPaths(theme = 'dark') {
    const isMono = theme === 'mono';
    const isLight = theme === 'light';

    const strokeColor = isMono ? "#ffffff" : (isLight ? "#0f172a" : "url(#silverGrad)");
    const accentStroke = isMono ? "#ffffff" : (isLight ? "#0284c7" : "url(#iceAccent)");
    const secondaryStroke = isMono ? "#94a3b8" : (isLight ? "#334155" : "url(#silverGrad)");

    return `
    <defs>
        <linearGradient id="silverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="30%" stop-color="#f1f5f9" />
            <stop offset="65%" stop-color="#cbd5e1" />
            <stop offset="100%" stop-color="#94a3b8" />
        </linearGradient>

        <linearGradient id="iceAccent" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#7dd3fc" />
            <stop offset="50%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#0284c7" />
        </linearGradient>

        <filter id="subtleCyanGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
    </defs>

    <g id="nora-wolf-concept-a">
        <!-- Left Ear & Outer Face Silhouette Contour -->
        <path d="
            M 230,140 
            L 174,65 
            L 142,205 
            L 122,272 
            L 165,302 
            L 192,362 
            L 256,432
        " fill="none" stroke="${strokeColor}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Right Ear & Outer Face Silhouette Contour (Mirrored) -->
        <path d="
            M 282,140 
            L 338,65 
            L 370,205 
            L 390,272 
            L 347,302 
            L 320,362 
            L 256,432
        " fill="none" stroke="${strokeColor}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Inner Cheek & Brow Facial Contours (Intelligent Negative Space) -->
        <!-- Left Inner Structure -->
        <path d="
            M 196,208 
            L 164,275 
            L 218,312 
            L 242,376
        " fill="none" stroke="${secondaryStroke}" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Right Inner Structure (Mirrored) -->
        <path d="
            M 316,208 
            L 348,275 
            L 294,312 
            L 270,376
        " fill="none" stroke="${secondaryStroke}" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Forehead Geometric Anchor (Minimal Brow Bridge) -->
        <path d="
            M 228,194 
            L 256,215 
            L 284,194
        " fill="none" stroke="${accentStroke}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Chin Apex Focal Point -->
        <circle cx="256" cy="432" r="6.5" fill="${accentStroke}" />
    </g>
    `;
}

/**
 * 1. Standalone Emblem SVG (assets/nora-wolf.svg)
 */
function createWolfSvg(theme = 'dark') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <title>NORA Browser Emblem</title>
    ${getConceptAPaths(theme)}
</svg>`;
}

/**
 * 2. Horizontal Logo Lockup SVG (assets/nora-logo-dark.svg / light.svg)
 */
function createHorizontalLogo(theme = 'dark') {
    const isLight = theme === 'light';
    const textMain = isLight ? "#0f172a" : "#ffffff";
    const textSub = isLight ? "#0284c7" : "#38bdf8";
    const lineStroke = isLight ? "#cbd5e1" : "rgba(255, 255, 255, 0.12)";

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 180" width="100%" height="100%">
    <title>NORA Browser Logo</title>
    <defs>
        <linearGradient id="textGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${textMain}" />
            <stop offset="100%" stop-color="${isLight ? '#334155' : '#cbd5e1'}" />
        </linearGradient>
    </defs>

    <!-- Wolf Symbol on Left (Scaled & Centered) -->
    <g transform="translate(15, 8) scale(0.32)">
        ${getConceptAPaths(theme)}
    </g>

    <!-- Typography: NORA -->
    <g transform="translate(195, 105)">
        <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', 'Helvetica Neue', sans-serif" 
              font-size="82" 
              font-weight="800" 
              letter-spacing="8" 
              fill="url(#textGrad)">NORA</text>
        
        <!-- Clean cyan apex dot accent above 'A' -->
        <circle cx="282" cy="-62" r="5" fill="${textSub}" />
    </g>

    <!-- Subtitle: BROWSER -->
    <g transform="translate(200, 142)">
        <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', 'Helvetica Neue', sans-serif" 
              font-size="19" 
              font-weight="600" 
              letter-spacing="14" 
              fill="${textSub}">BROWSER</text>
    </g>

    <!-- Subtle Architectural Divider -->
    <line x1="200" y1="118" x2="495" y2="118" stroke="${lineStroke}" stroke-width="1.5" stroke-dasharray="5 4" />
</svg>`;
}

/**
 * 3. Windows App Icon Container SVG (assets/nora-app-icon.svg)
 */
function createAppIconSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <defs>
        <radialGradient id="appBgGrad" cx="50%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#141d30" />
            <stop offset="60%" stop-color="#080c16" />
            <stop offset="100%" stop-color="#020409" />
        </radialGradient>
        <linearGradient id="appBorderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.7" />
            <stop offset="50%" stop-color="#94a3b8" stop-opacity="0.3" />
            <stop offset="100%" stop-color="#0284c7" stop-opacity="0.6" />
        </linearGradient>
    </defs>

    <!-- Rounded Desktop Tile Background -->
    <rect x="20" y="20" width="472" height="472" rx="100" ry="100" fill="url(#appBgGrad)" stroke="url(#appBorderGrad)" stroke-width="4.5" />

    <!-- Centered Emblem -->
    <g transform="translate(41, 41) scale(0.84)">
        ${getConceptAPaths('dark')}
    </g>
</svg>`;
}

/**
 * Builds a multi-resolution Windows .ico buffer from an array of PNG buffers and their sizes
 */
function createIcoBuffer(images) {
    const numImages = images.length;
    const headerSize = 6;
    const directoryEntrySize = 16;
    const directorySize = directoryEntrySize * numImages;
    let currentOffset = headerSize + directorySize;

    const header = Buffer.alloc(headerSize);
    header.writeUInt16LE(0, 0); // Reserved
    header.writeUInt16LE(1, 2); // 1 = ICO type
    header.writeUInt16LE(numImages, 4); // Count of images

    const entryBuffers = [];
    const imageBuffers = [];

    for (const img of images) {
        const sizeByte = img.size >= 256 ? 0 : img.size;
        const entry = Buffer.alloc(directoryEntrySize);
        entry.writeUInt8(sizeByte, 0);
        entry.writeUInt8(sizeByte, 1);
        entry.writeUInt8(0, 2);
        entry.writeUInt8(0, 3);
        entry.writeUInt16LE(1, 4);
        entry.writeUInt16LE(32, 6);
        entry.writeUInt32LE(img.pngBuffer.length, 8);
        entry.writeUInt32LE(currentOffset, 12);

        currentOffset += img.pngBuffer.length;
        entryBuffers.push(entry);
        imageBuffers.push(img.pngBuffer);
    }

    return Buffer.concat([header, ...entryBuffers, ...imageBuffers]);
}

app.whenReady().then(async () => {
    try {
        console.log('Writing Concept A vector SVGs to assets/...');

        fs.writeFileSync(path.join(assetsDir, 'nora-wolf.svg'), createWolfSvg('dark'), 'utf8');
        fs.writeFileSync(path.join(assetsDir, 'nora-wolf-mono.svg'), createWolfSvg('mono'), 'utf8');
        fs.writeFileSync(path.join(assetsDir, 'nora-logo.svg'), createHorizontalLogo('dark'), 'utf8');
        fs.writeFileSync(path.join(assetsDir, 'nora-logo-dark.svg'), createHorizontalLogo('dark'), 'utf8');
        fs.writeFileSync(path.join(assetsDir, 'nora-logo-light.svg'), createHorizontalLogo('light'), 'utf8');
        fs.writeFileSync(path.join(assetsDir, 'nora-app-icon.svg'), createAppIconSvg(), 'utf8');

        console.log('Rendering raster PNGs and multi-resolution Windows .ico...');
        const win = new BrowserWindow({
            width: 512,
            height: 512,
            show: false,
            frame: false,
            transparent: true,
            webPreferences: { offscreen: true }
        });

        // 1. Render App Icon (512x512)
        const appIconSvg = fs.readFileSync(path.join(assetsDir, 'nora-app-icon.svg'), 'utf8');
        await win.loadURL('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIconSvg));
        await new Promise(r => setTimeout(r, 600));

        const capturedApp = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
        fs.writeFileSync(path.join(assetsDir, 'nora-icon.png'), capturedApp.toPNG());
        console.log('Saved assets/nora-icon.png (512x512)');

        // Generate resized frames for icon & favicons
        const sizes = [256, 128, 64, 48, 32, 16];
        const icoFrames = [];

        for (const s of sizes) {
            const resized = capturedApp.resize({ width: s, height: s, quality: 'best' });
            const pngBuf = resized.toPNG();

            if (s === 256) fs.writeFileSync(path.join(iconsDir, 'nora-icon-256.png'), pngBuf);
            if (s === 128) fs.writeFileSync(path.join(iconsDir, 'nora-icon-128.png'), pngBuf);
            if (s === 64) fs.writeFileSync(path.join(iconsDir, 'nora-icon-64.png'), pngBuf);
            if (s === 48) fs.writeFileSync(path.join(iconsDir, 'nora-icon-48.png'), pngBuf);
            if (s === 32) fs.writeFileSync(path.join(iconsDir, 'favicon-32.png'), pngBuf);
            if (s === 16) fs.writeFileSync(path.join(iconsDir, 'favicon-16.png'), pngBuf);

            icoFrames.push({ size: s, pngBuffer: pngBuf });
            console.log(`Saved frame ${s}x${s}`);
        }

        // Assemble .ico file
        const icoBuffer = createIcoBuffer(icoFrames);
        fs.writeFileSync(path.join(assetsDir, 'nora-icon.ico'), icoBuffer);
        console.log(`Saved assets/nora-icon.ico (${icoBuffer.length} bytes, frames: ${sizes.join(', ')} px)`);

        // 2. Render Transparent Standalone Emblem PNG (512x512)
        const wolfSvg = fs.readFileSync(path.join(assetsDir, 'nora-wolf.svg'), 'utf8');
        await win.loadURL('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(wolfSvg));
        await new Promise(r => setTimeout(r, 600));
        const capturedWolf = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
        fs.writeFileSync(path.join(assetsDir, 'nora-wolf.png'), capturedWolf.toPNG());
        console.log('Saved assets/nora-wolf.png (512x512)');

        win.destroy();
        console.log('All Concept A production assets generated successfully!');
        app.quit();
    } catch (err) {
        console.error('Error in Concept A asset generation:', err);
        app.exit(1);
    }
});
