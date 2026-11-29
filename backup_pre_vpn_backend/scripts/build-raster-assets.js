/**
 * NORA Browser - Raster Asset & Windows ICO Builder
 * Uses Electron offscreen rendering to produce crisp PNGs and a multi-resolution .ico
 */
const { app, BrowserWindow, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

/**
 * Builds a multi-resolution Windows .ico buffer from an array of PNG buffers and their sizes
 * @param {Array<{ size: number, pngBuffer: Buffer }>} images 
 * @returns {Buffer}
 */
function createIcoBuffer(images) {
    const numImages = images.length;
    const headerSize = 6;
    const directoryEntrySize = 16;
    const directorySize = directoryEntrySize * numImages;
    let currentOffset = headerSize + directorySize;

    // ICONDIR header
    const header = Buffer.alloc(headerSize);
    header.writeUInt16LE(0, 0); // Reserved
    header.writeUInt16LE(1, 2); // 1 = ICO type
    header.writeUInt16LE(numImages, 4); // Count of images

    const entryBuffers = [];
    const imageBuffers = [];

    for (const img of images) {
        const sizeByte = img.size >= 256 ? 0 : img.size;
        const entry = Buffer.alloc(directoryEntrySize);
        entry.writeUInt8(sizeByte, 0); // Width
        entry.writeUInt8(sizeByte, 1); // Height
        entry.writeUInt8(0, 2); // Color palette
        entry.writeUInt8(0, 3); // Reserved
        entry.writeUInt16LE(1, 4); // Color planes
        entry.writeUInt16LE(32, 6); // Bits per pixel
        entry.writeUInt32LE(img.pngBuffer.length, 8); // Size of image data
        entry.writeUInt32LE(currentOffset, 12); // Offset of image data

        currentOffset += img.pngBuffer.length;
        entryBuffers.push(entry);
        imageBuffers.push(img.pngBuffer);
    }

    return Buffer.concat([header, ...entryBuffers, ...imageBuffers]);
}

app.whenReady().then(async () => {
    try {
        const assetsDir = path.join(__dirname, '../assets');
        const iconsDir = path.join(assetsDir, 'icons');
        const svgPath = path.join(assetsDir, 'nora-app-icon.svg');
        const emblemSvgPath = path.join(assetsDir, 'nora-wolf.svg');

        // Create hidden offscreen window
        const win = new BrowserWindow({
            width: 512,
            height: 512,
            show: false,
            frame: false,
            transparent: true,
            webPreferences: {
                offscreen: true
            }
        });

        // Load the app icon SVG
        const svgContent = fs.readFileSync(svgPath, 'utf8');
        const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgContent);
        await win.loadURL(dataUrl);

        // Allow renderer to finish paint
        await new Promise(r => setTimeout(r, 800));

        // Capture full 512x512 image
        const captured = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
        const icon512Png = captured.toPNG();
        fs.writeFileSync(path.join(assetsDir, 'nora-icon.png'), icon512Png);
        console.log('Saved assets/nora-icon.png (512x512)');

        // Generate resized frames for icon & favicons
        const sizes = [256, 128, 64, 48, 32, 16];
        const icoFrames = [];

        for (const s of sizes) {
            const resized = captured.resize({ width: s, height: s, quality: 'best' });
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
        console.log(`Saved assets/nora-icon.ico (Multi-size: ${sizes.join(', ')} px, ${icoBuffer.length} bytes)`);

        // Also render standalone wolf emblem directly to a transparent PNG for flexible use
        const emblemSvg = fs.readFileSync(emblemSvgPath, 'utf8');
        const emblemDataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(emblemSvg);
        await win.loadURL(emblemDataUrl);
        await new Promise(r => setTimeout(r, 600));
        const emblemCaptured = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
        fs.writeFileSync(path.join(assetsDir, 'nora-wolf.png'), emblemCaptured.toPNG());
        console.log('Saved assets/nora-wolf.png (512x512)');

        win.destroy();
        console.log('All raster and ICO assets built successfully!');
        app.quit();
    } catch (err) {
        console.error('Error generating raster assets:', err);
        app.exit(1);
    }
});
