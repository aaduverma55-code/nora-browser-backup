/**
 * NORA Browser - Premium Black Wolf Asset Generator
 * Generates all official SVG variations and raster icons
 */
const fs = require('fs');
const path = require('path');

// Ensure directories exist
const assetsDir = path.join(__dirname, '../assets');
const iconsDir = path.join(assetsDir, 'icons');
const imagesDir = path.join(assetsDir, 'images');

fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(iconsDir, { recursive: true });
fs.mkdirSync(imagesDir, { recursive: true });

/**
 * Geometric Wolf Head Polygon Mesh
 * Symmetry around X = 256. Center = 256, 256. ViewBox = 0 0 512 512.
 */
function getWolfPaths(isMono = false, isLight = false) {
    // Symmetrical helper: takes [x, y], returns mirrored string
    const mir = (x, y) => `${512 - x},${y}`;
    const p = (x, y) => `${x},${y}`;

    // Color Palette
    const c = isMono ? {
        earOutL: '#1e293b', earOutR: '#0f172a',
        earInnL: '#334155', earInnR: '#1e293b',
        earHighlightL: '#ffffff', earHighlightR: '#cbd5e1',
        crownL: '#475569', crownR: '#334155',
        foreheadL: '#334155', foreheadR: '#1e293b',
        browL: '#64748b', browR: '#475569',
        templeL: '#1e293b', templeR: '#0f172a',
        cheekUpL: '#334155', cheekUpR: '#1e293b',
        cheekMidL: '#1e293b', cheekMidR: '#0f172a',
        cheekLowL: '#0f172a', cheekLowR: '#020617',
        snoutTopL: '#64748b', snoutTopR: '#475569',
        snoutMidL: '#475569', snoutMidR: '#334155',
        snoutLowL: '#334155', snoutLowR: '#1e293b',
        nose: '#020617', noseHigh: '#94a3b8',
        chinL: '#1e293b', chinR: '#0f172a',
        eyeL: '#ffffff', eyeR: '#ffffff',
        eyeGlow: 'none',
        accentL: '#94a3b8', accentR: '#64748b',
        stroke: '#ffffff', strokeSoft: '#94a3b8',
        crest: '#ffffff'
    } : (isLight ? {
        earOutL: '#1e293b', earOutR: '#0f172a',
        earInnL: '#0b1120', earInnR: '#020617',
        earHighlightL: '#38bdf8', earHighlightR: '#0ea5e9',
        crownL: '#334155', crownR: '#1e293b',
        foreheadL: '#1e293b', foreheadR: '#0f172a',
        browL: '#475569', browR: '#334155',
        templeL: '#0f172a', templeR: '#020617',
        cheekUpL: '#1e293b', cheekUpR: '#0f172a',
        cheekMidL: '#0f172a', cheekMidR: '#020617',
        cheekLowL: '#090d16', cheekLowR: '#020408',
        snoutTopL: '#475569', snoutTopR: '#334155',
        snoutMidL: '#334155', snoutMidR: '#1e293b',
        snoutLowL: '#1e293b', snoutLowR: '#0f172a',
        nose: '#020617', noseHigh: '#38bdf8',
        chinL: '#0f172a', chinR: '#020617',
        eyeL: '#38bdf8', eyeR: '#38bdf8',
        eyeGlow: '#00f0ff',
        accentL: '#38bdf8', accentR: '#0ea5e9',
        stroke: '#0f172a', strokeSoft: '#334155',
        crest: '#0284c7'
    } : {
        // Default Dark / Premium Obsidian Theme
        earOutL: '#182032', earOutR: '#0f1523',
        earInnL: '#0a0e1a', earInnR: '#05070d',
        earHighlightL: '#38bdf8', earHighlightR: '#0284c7',
        crownL: '#25334d', crownR: '#182235',
        foreheadL: '#1e2a40', foreheadR: '#131b2c',
        browL: '#3d4f70', browR: '#27344c',
        templeL: '#141d2e', templeR: '#0b111c',
        cheekUpL: '#1a2438', cheekUpR: '#101724',
        cheekMidL: '#121a29', cheekMidR: '#0a0f19',
        cheekLowL: '#0c121d', cheekLowR: '#06090f',
        snoutTopL: '#32425f', snoutTopR: '#212d42',
        snoutMidL: '#24324a', snoutMidR: '#172133',
        snoutLowL: '#172235', snoutLowR: '#0f1726',
        nose: '#05070d', noseHigh: '#38bdf8',
        chinL: '#101827', chinR: '#080d16',
        eyeL: '#38bdf8', eyeR: '#38bdf8',
        eyeGlow: '#38bdf8',
        accentL: '#0ea5e9', accentR: '#0284c7',
        stroke: '#38bdf8', strokeSoft: '#64748b',
        crest: '#f8fafc'
    });

    return `
    <defs>
        <linearGradient id="silverSheen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9" />
            <stop offset="50%" stop-color="#94a3b8" stop-opacity="0.6" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.8" />
        </linearGradient>
        <linearGradient id="iceGlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#67e8f9" />
            <stop offset="50%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#0284c7" />
        </linearGradient>
        <radialGradient id="eyeAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.8" />
            <stop offset="60%" stop-color="#0284c7" stop-opacity="0.3" />
            <stop offset="100%" stop-color="#0284c7" stop-opacity="0" />
        </radialGradient>
        <filter id="cyanGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
        <filter id="strongGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur1" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur2" />
            <feMerge>
                <feMergeNode in="blur1" />
                <feMergeNode in="blur2" />
                <feMergeNode in="SourceGraphic" />
            </feMerge>
        </filter>
    </defs>

    <!-- Background Silhouette / Aura Backing -->
    <polygon points="
        256,70 195,115 135,28 95,115 78,175 58,235 40,285 88,298 68,355 125,365 110,418 175,435 210,415 256,478
        302,415 337,435 402,418 387,365 444,355 424,298 472,285 454,235 434,175 417,115 377,28 317,115
    " fill="#030712" stroke="#1e293b" stroke-width="2" stroke-linejoin="round" />

    <!-- Outer Ears -->
    <!-- Left Outer Ear -->
    <polygon points="135,28 95,115 195,115" fill="${c.earOutL}" />
    <polygon points="135,28 95,115 78,175 145,160" fill="${c.earInnL}" />
    <!-- Right Outer Ear -->
    <polygon points="377,28 417,115 317,115" fill="${c.earOutR}" />
    <polygon points="377,28 417,115 434,175 367,160" fill="${c.earInnR}" />

    <!-- Ear Inner Facets & Silver Highlights -->
    <polygon points="135,28 145,100 185,118" fill="${c.earHighlightL}" opacity="0.9" />
    <polygon points="377,28 367,100 327,118" fill="${c.earHighlightR}" opacity="0.8" />
    <polygon points="145,100 195,115 185,118" fill="#0a0f1d" />
    <polygon points="367,100 317,115 327,118" fill="#050811" />

    <!-- Crown & Forehead -->
    <!-- Center Forehead Diamond -->
    <polygon points="256,70 195,115 256,165" fill="${c.crownL}" />
    <polygon points="256,70 317,115 256,165" fill="${c.crownR}" />
    
    <!-- Forehead Mid / Brow Peak -->
    <polygon points="195,115 256,165 215,195 155,165" fill="${c.foreheadL}" />
    <polygon points="317,115 256,165 297,195 357,165" fill="${c.foreheadR}" />

    <polygon points="256,165 215,195 256,225" fill="${c.browL}" />
    <polygon points="256,165 297,195 256,225" fill="${c.browR}" />

    <!-- Temples & Upper Cheeks -->
    <!-- Left Temple -->
    <polygon points="155,165 78,175 125,225 185,210" fill="${c.templeL}" />
    <polygon points="185,210 155,165 215,195" fill="${c.cheekUpL}" />
    <!-- Right Temple -->
    <polygon points="357,165 434,175 387,225 327,210" fill="${c.templeR}" />
    <polygon points="327,210 357,165 297,195" fill="${c.cheekUpR}" />

    <!-- Cheeks Outer Spikes (Aggressive Wolf Silhouette) -->
    <!-- Left Cheek Upper Spike -->
    <polygon points="78,175 58,235 125,225" fill="${c.cheekUpL}" />
    <polygon points="58,235 40,285 110,270 125,225" fill="${c.cheekMidL}" />
    <!-- Right Cheek Upper Spike -->
    <polygon points="434,175 454,235 387,225" fill="${c.cheekUpR}" />
    <polygon points="454,235 472,285 402,270 387,225" fill="${c.cheekMidR}" />

    <!-- Left Cheek Mid Spike -->
    <polygon points="40,285 88,298 110,270" fill="#080c14" />
    <polygon points="88,298 68,355 140,335 110,270" fill="${c.cheekLowL}" />
    <!-- Right Cheek Mid Spike -->
    <polygon points="472,285 424,298 402,270" fill="#04060a" />
    <polygon points="424,298 444,355 372,335 402,270" fill="${c.cheekLowR}" />

    <!-- Left Cheek Lower Spike & Jaw -->
    <polygon points="68,355 125,365 140,335" fill="#0a0f19" />
    <polygon points="125,365 110,418 175,395 140,335" fill="${c.cheekLowL}" />
    <polygon points="110,418 175,435 195,400 175,395" fill="${c.chinL}" />
    <!-- Right Cheek Lower Spike & Jaw -->
    <polygon points="444,355 387,365 372,335" fill="#05080e" />
    <polygon points="387,365 402,418 337,395 372,335" fill="${c.cheekLowR}" />
    <polygon points="402,418 337,435 317,400 337,395" fill="${c.chinR}" />

    <!-- Snout Bridge & Facial Center -->
    <polygon points="256,225 215,195 185,210 220,245" fill="${c.snoutTopL}" />
    <polygon points="256,225 297,195 327,210 292,245" fill="${c.snoutTopR}" />
    <polygon points="256,225 220,245 256,295" fill="${c.snoutMidL}" />
    <polygon points="256,225 292,245 256,295" fill="${c.snoutMidR}" />

    <!-- Snout Mid to Muzzle -->
    <polygon points="256,295 220,245 170,280 215,315" fill="${c.snoutMidL}" />
    <polygon points="256,295 292,245 342,280 297,315" fill="${c.snoutMidR}" />
    
    <polygon points="256,295 215,315 256,365" fill="${c.snoutLowL}" />
    <polygon points="256,295 297,315 256,365" fill="${c.snoutLowR}" />

    <!-- Sub-Eye Facets -->
    <polygon points="185,210 125,225 110,270 170,280" fill="${c.templeL}" />
    <polygon points="327,210 387,225 402,270 342,280" fill="${c.templeR}" />

    <polygon points="170,280 215,315 175,395 140,335" fill="${c.cheekMidL}" />
    <polygon points="342,280 297,315 337,395 372,335" fill="${c.cheekMidR}" />

    <!-- Muzzle / Nose Region -->
    <polygon points="256,365 215,315 218,375" fill="${c.snoutLowL}" />
    <polygon points="256,365 297,315 294,375" fill="${c.snoutLowR}" />

    <!-- Nose Pad (Geometric Diamond) -->
    <polygon points="256,375 232,398 256,418 280,398" fill="${c.nose}" stroke="${c.noseHigh}" stroke-width="1.5" />
    <polygon points="256,375 232,398 256,392" fill="${c.noseHigh}" opacity="0.6" />

    <!-- Philtrum & Chin -->
    <polygon points="256,418 232,398 218,418 256,448" fill="${c.chinL}" />
    <polygon points="256,418 280,398 294,418 256,448" fill="${c.chinR}" />
    
    <polygon points="256,448 218,418 195,400 210,415 256,478" fill="${c.chinL}" />
    <polygon points="256,448 294,418 317,400 302,415 256,478" fill="${c.chinR}" />

    <!-- ==================== THE SIGNATURE ICE-BLUE EYES ==================== -->
    <!-- Eye Socket Backing & Glow -->
    <g filter="url(#cyanGlow)">
        <!-- Left Eye Ambient Aura -->
        <ellipse cx="198" cy="228" rx="22" ry="12" fill="url(#eyeAura)" transform="rotate(-15 198 228)" />
        <!-- Right Eye Ambient Aura -->
        <ellipse cx="314" cy="228" rx="22" ry="12" fill="url(#eyeAura)" transform="rotate(15 314 228)" />
    </g>

    <!-- Left Eye Sharp Slit -->
    <g filter="url(#strongGlow)">
        <!-- Left Piercing Eye Shape -->
        <polygon points="176,230 200,218 222,230 204,236 182,234" fill="url(#iceGlowGrad)" stroke="#ffffff" stroke-width="0.75" />
        <!-- Left Pupil Slit -->
        <polygon points="196,220 202,220 200,234 195,233" fill="#030712" />
        <!-- Left Eye Glisten / Highlight -->
        <polygon points="186,228 198,222 195,226" fill="#ffffff" opacity="0.95" />
    </g>

    <!-- Right Eye Sharp Slit -->
    <g filter="url(#strongGlow)">
        <!-- Right Piercing Eye Shape -->
        <polygon points="336,230 312,218 290,230 308,236 330,234" fill="url(#iceGlowGrad)" stroke="#ffffff" stroke-width="0.75" />
        <!-- Right Pupil Slit -->
        <polygon points="316,220 310,220 312,234 317,233" fill="#030712" />
        <!-- Right Eye Glisten / Highlight -->
        <polygon points="326,228 314,222 317,226" fill="#ffffff" opacity="0.95" />
    </g>

    <!-- ==================== SILVER HIGHLIGHT ACCENTS ==================== -->
    <!-- Crisp Brow Edge Lines -->
    <polyline points="155,165 215,195 256,225 297,195 357,165" fill="none" stroke="url(#silverSheen)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />

    <!-- Center Facial Crest Line (From Crown to Nose) -->
    <line x1="256" y1="70" x2="256" y2="375" stroke="${c.crest}" stroke-width="1.8" stroke-linecap="round" opacity="0.85" />

    <!-- Nose Bridge Accent -->
    <line x1="256" y1="225" x2="256" y2="295" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round" />

    <!-- Ear Tips Silver Highlights -->
    <polyline points="95,115 135,28 155,75" fill="none" stroke="url(#silverSheen)" stroke-width="2" stroke-linejoin="round" />
    <polyline points="417,115 377,28 357,75" fill="none" stroke="url(#silverSheen)" stroke-width="2" stroke-linejoin="round" />

    <!-- Cheek Spikes Edge Highlights -->
    <polyline points="78,175 58,235 40,285" fill="none" stroke="${c.strokeSoft}" stroke-width="1.5" />
    <polyline points="434,175 454,235 472,285" fill="none" stroke="${c.strokeSoft}" stroke-width="1.5" />
    
    <polyline points="40,285 88,298 68,355 125,365 110,418 175,435 256,478" fill="none" stroke="url(#silverSheen)" stroke-width="1.5" stroke-linejoin="round" />
    <polyline points="472,285 424,298 444,355 387,365 402,418 337,435 256,478" fill="none" stroke="url(#silverSheen)" stroke-width="1.5" stroke-linejoin="round" />
    `;
}

/**
 * 1. Standalone Wolf Emblem (assets/nora-wolf.svg)
 */
function createWolfEmblemSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <title>NORA - Black Wolf Emblem</title>
    ${getWolfPaths(false, false)}
</svg>`;
}

/**
 * 2. Monochrome Wolf Emblem (assets/nora-wolf-mono.svg)
 */
function createWolfMonoSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <title>NORA - Black Wolf Monochrome Emblem</title>
    ${getWolfPaths(true, false)}
</svg>`;
}

/**
 * 3. Main Horizontal Logo (assets/nora-logo.svg)
 * Wolf emblem on left (scaled down), "NORA" bold typography, "BROWSER" subtitle
 */
function createHorizontalLogo(mode = 'dark') {
    const isLight = mode === 'light';
    const textColor = isLight ? '#0f172a' : '#f8fafc';
    const subColor = isLight ? '#0284c7' : '#38bdf8';
    const bgRect = isLight 
        ? `<rect width="100%" height="100%" fill="none" />`
        : `<rect width="100%" height="100%" fill="none" />`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 180" width="100%" height="100%">
    <title>NORA Browser Logo</title>
    <defs>
        <linearGradient id="noraTextGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${textColor}" />
            <stop offset="100%" stop-color="${isLight ? '#334155' : '#94a3b8'}" />
        </linearGradient>
        <linearGradient id="noraCyanGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#0284c7" />
        </linearGradient>
    </defs>
    ${bgRect}

    <!-- Wolf Head Emblem (scaled & centered at left) -->
    <g transform="translate(15, 10) scale(0.3125)">
        ${getWolfPaths(false, isLight)}
    </g>

    <!-- Typography: NORA -->
    <g transform="translate(195, 105)">
        <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Montserrat', 'Helvetica Neue', sans-serif" 
              font-size="82" 
              font-weight="900" 
              letter-spacing="6" 
              fill="url(#noraTextGrad)">NORA</text>
        
        <!-- Accent dot / slash behind A -->
        <circle cx="282" cy="-62" r="6" fill="url(#noraCyanGrad)" />
    </g>

    <!-- Subtitle: BROWSER -->
    <g transform="translate(200, 142)">
        <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Montserrat', 'Helvetica Neue', sans-serif" 
              font-size="20" 
              font-weight="700" 
              letter-spacing="14" 
              fill="${subColor}">BROWSER</text>
    </g>

    <!-- Subtle divider line -->
    <line x1="200" y1="118" x2="490" y2="118" stroke="${isLight ? '#cbd5e1' : '#1e293b'}" stroke-width="1.5" stroke-dasharray="6 4" />
</svg>`;
}

/**
 * 4. App Icon Composition (Square with rounded dark tech container for Windows application icon)
 */
function createAppIconSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
    <defs>
        <radialGradient id="appBgGrad" cx="50%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#141c2e" />
            <stop offset="60%" stop-color="#080c14" />
            <stop offset="100%" stop-color="#020408" />
        </radialGradient>
        <linearGradient id="appBorderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.6" />
            <stop offset="40%" stop-color="#1e293b" stop-opacity="0.3" />
            <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.5" />
        </linearGradient>
    </defs>

    <!-- App Icon Rounded Container -->
    <rect x="16" y="16" width="480" height="480" rx="96" ry="96" fill="url(#appBgGrad)" stroke="url(#appBorderGrad)" stroke-width="4" />
    
    <!-- Wolf Emblem Placed Inside Container -->
    <g transform="translate(26, 26) scale(0.9)">
        ${getWolfPaths(false, false)}
    </g>
</svg>`;
}

// Write out the core SVG files
fs.writeFileSync(path.join(assetsDir, 'nora-wolf.svg'), createWolfEmblemSvg(), 'utf8');
fs.writeFileSync(path.join(assetsDir, 'nora-wolf-mono.svg'), createWolfMonoSvg(), 'utf8');
fs.writeFileSync(path.join(assetsDir, 'nora-logo.svg'), createHorizontalLogo('dark'), 'utf8');
fs.writeFileSync(path.join(assetsDir, 'nora-logo-dark.svg'), createHorizontalLogo('dark'), 'utf8');
fs.writeFileSync(path.join(assetsDir, 'nora-logo-light.svg'), createHorizontalLogo('light'), 'utf8');
fs.writeFileSync(path.join(assetsDir, 'nora-app-icon.svg'), createAppIconSvg(), 'utf8');

console.log('All 6 SVG variations generated successfully in assets/ directory:');
console.log(' - assets/nora-wolf.svg');
console.log(' - assets/nora-wolf-mono.svg');
console.log(' - assets/nora-logo.svg');
console.log(' - assets/nora-logo-dark.svg');
console.log(' - assets/nora-logo-light.svg');
console.log(' - assets/nora-app-icon.svg');
