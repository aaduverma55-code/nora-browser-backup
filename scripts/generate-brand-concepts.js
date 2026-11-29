/**
 * NORA Browser - Brand Concepts Generator (Phase 1: Creative Exploration)
 * Designs 3 distinct minimalist, luxury, and architectural wolf logo concepts.
 * Saves vector SVGs and renders high-res PNG comparison sheets for user selection.
 */
const fs = require('fs');
const path = require('path');

const conceptsDir = path.join(__dirname, '../brand-concepts');
fs.mkdirSync(conceptsDir, { recursive: true });

// Shared SVG Definitions (Gradients, filters)
const DEFS = `
    <defs>
        <!-- Metallic Silver Gradient -->
        <linearGradient id="silverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="35%" stop-color="#e2e8f0" />
            <stop offset="70%" stop-color="#94a3b8" />
            <stop offset="100%" stop-color="#cbd5e1" />
        </linearGradient>

        <!-- Titanium / Chrome Sheen -->
        <linearGradient id="titaniumGrad" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stop-color="#f8fafc" />
            <stop offset="45%" stop-color="#cbd5e1" />
            <stop offset="75%" stop-color="#64748b" />
            <stop offset="100%" stop-color="#94a3b8" />
        </linearGradient>

        <!-- Ice Blue Cyan Accent Gradient -->
        <linearGradient id="iceAccent" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#7dd3fc" />
            <stop offset="50%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#0284c7" />
        </linearGradient>

        <!-- Deep Obsidian Facet Gradient -->
        <linearGradient id="obsidianGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#1e293b" />
            <stop offset="100%" stop-color="#0f172a" />
        </linearGradient>

        <!-- Subtle Glow Filter for Accents -->
        <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
    </defs>
`;

/**
 * =============================================================================
 * CONCEPT A: MINIMAL GEOMETRIC WOLF ("The Sentinel Alpha")
 * Symmetrical front-facing contour lines with intelligent negative space.
 * Clean, sharp, calm, confident. No cartoon facial features or angry eyes.
 * An open crown, crisp alert ears, cheek flare, and tapered muzzle.
 * =============================================================================
 */
function getConceptASvg(isDark = true) {
    const strokeColor = isDark ? "url(#silverGrad)" : "#0f172a";
    const accentStroke = isDark ? "url(#iceAccent)" : "#0284c7";
    const bg = isDark ? "#080d1a" : "#f8fafc";
    const textMain = isDark ? "#ffffff" : "#0f172a";
    const textSub = isDark ? "#38bdf8" : "#0284c7";

    // Symbol: Symmetrical outline path (Center X=256)
    // Left ear tip: (180, 80), Crown notch: (225, 150)
    // Outer ear: (140, 200), Cheek spike: (130, 260), Cheek tuck: (170, 310)
    // Jaw/Muzzle: (210, 350), Chin tip: (256, 420)
    // Inner brow/cheek negative space lines
    const symbol = `
    <g transform="translate(0, 0)">
        <!-- Outer Symmetrical Contour: Left and Right Wings -->
        <!-- Left Outer Wing -->
        <path d="
            M 228,145 
            L 175,70 
            L 142,205 
            L 125,270 
            L 165,300 
            L 190,360 
            L 256,430
        " fill="none" stroke="${strokeColor}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Right Outer Wing (Mirrored) -->
        <path d="
            M 284,145 
            L 337,70 
            L 370,205 
            L 387,270 
            L 347,300 
            L 322,360 
            L 256,430
        " fill="none" stroke="${strokeColor}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Intelligent Negative Space Inner Contours (Cheekbone & Brow structure) -->
        <!-- Left Inner Contour -->
        <path d="
            M 195,210 
            L 165,275 
            L 218,310 
            L 242,375
        " fill="none" stroke="${strokeColor}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Right Inner Contour (Mirrored) -->
        <path d="
            M 317,210 
            L 347,275 
            L 294,310 
            L 270,375
        " fill="none" stroke="${strokeColor}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Forehead Subtle Geometric Anchor (Minimal Brow Ridge) -->
        <path d="
            M 230,195 
            L 256,215 
            L 282,195
        " fill="none" stroke="${accentStroke}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Chin Apex Dot -->
        <circle cx="256" cy="430" r="6" fill="${accentStroke}" />
    </g>
    `;

    return {
        symbolOnly: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
            ${DEFS}
            ${symbol}
        </svg>`,
        fullLockup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 280" width="100%" height="100%">
            ${DEFS}
            <rect width="100%" height="100%" fill="${bg}" rx="16" />
            <g transform="translate(30, 20) scale(0.46)">
                ${symbol}
            </g>
            <g transform="translate(290, 140)">
                <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif" font-size="76" font-weight="800" letter-spacing="8" fill="${textMain}">NORA</text>
                <text x="5" y="45" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif" font-size="18" font-weight="600" letter-spacing="14" fill="${textSub}">BROWSER</text>
            </g>
        </svg>`
    };
}

/**
 * =============================================================================
 * CONCEPT B: ABSTRACT LUXURY WOLF ("The Monogram Lupo")
 * Elegant continuous ribbon curves inspired by luxury automotive marques.
 * Incorporates an abstract 'N' monogram rhythm into the wolf's profile/muzzle.
 * Deeply refined, poised, aerodynamic, and understated.
 * =============================================================================
 */
function getConceptBSvg(isDark = true) {
    const strokeColor = isDark ? "url(#silverGrad)" : "#0f172a";
    const accentStroke = isDark ? "url(#iceAccent)" : "#0284c7";
    const bg = isDark ? "#080d1a" : "#f8fafc";
    const textMain = isDark ? "#ffffff" : "#0f172a";
    const textSub = isDark ? "#38bdf8" : "#0284c7";

    // Symbol: Precision profile/three-quarter luxury mark with sweeping curves
    // A flowing ribbon forming the sleek wolf silhouette with an embedded 'N' geometric rhythm
    const symbol = `
    <g transform="translate(0, 0)">
        <!-- Primary Outer Silhouette: Crown, Alert Ear, Sweeping Muzzle, Under-Jaw -->
        <!-- Ear & Head Curve -->
        <path d="
            M 175,230 
            C 165,150 205,80 235,50 
            C 245,40 255,50 252,68 
            L 242,125 
            C 255,105 285,65 305,55 
            C 315,50 322,58 318,72 
            L 300,145 
            C 345,175 410,230 435,260 
            C 445,272 435,285 415,288 
            C 350,295 300,320 280,365 
            C 260,410 240,445 220,460 
            C 210,467 205,458 210,445 
            C 230,390 235,320 185,290 
            C 150,270 145,245 175,230 Z
        " fill="url(#obsidianGrad)" stroke="${strokeColor}" stroke-width="7" stroke-linejoin="round" />

        <!-- Precision Luxury Negative Space Cutouts (Forming the internal 'N' flow & wolf contours) -->
        <!-- Sweeping Brow/Cheek Metallic Ribbon -->
        <path d="
            M 242,125 
            C 275,180 345,225 390,245
        " fill="none" stroke="${strokeColor}" stroke-width="8" stroke-linecap="round" />

        <!-- Abstract Muzzle/N-Stem Ribbon -->
        <path d="
            M 225,210 
            C 270,240 295,285 275,345
        " fill="none" stroke="${strokeColor}" stroke-width="7" stroke-linecap="round" />

        <!-- Accent Horizon Line (Ice Blue luxury detail) -->
        <path d="
            M 290,195 
            L 355,230
        " fill="none" stroke="${accentStroke}" stroke-width="5" stroke-linecap="round" />

        <!-- Minimal Diamond Eye Accent (Subtle luxury facet, non-cartoon) -->
        <polygon points="275,175 292,185 280,190 268,182" fill="${accentStroke}" />
    </g>
    `;

    return {
        symbolOnly: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
            ${DEFS}
            ${symbol}
        </svg>`,
        fullLockup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 280" width="100%" height="100%">
            ${DEFS}
            <rect width="100%" height="100%" fill="${bg}" rx="16" />
            <g transform="translate(30, 20) scale(0.46)">
                ${symbol}
            </g>
            <g transform="translate(290, 140)">
                <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif" font-size="76" font-weight="800" letter-spacing="8" fill="${textMain}">NORA</text>
                <text x="5" y="45" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif" font-size="18" font-weight="600" letter-spacing="14" fill="${textSub}">BROWSER</text>
            </g>
        </svg>`
    };
}

/**
 * =============================================================================
 * CONCEPT C: MODERN ARCHITECTURAL WOLF ("The Apex Prism")
 * High-tech architectural planes with clean negative-space gutters.
 * Balanced hexagonal envelope. Solid, grounded, modern, engineered.
 * Extremely legible at favicon scales (16x16, 32x32).
 * =============================================================================
 */
function getConceptCSvg(isDark = true) {
    const strokeColor = isDark ? "#38bdf8" : "#0284c7";
    const facet1 = isDark ? "#1e293b" : "#e2e8f0";
    const facet2 = isDark ? "#0f172a" : "#cbd5e1";
    const facetSilver = isDark ? "url(#silverGrad)" : "#475569";
    const bg = isDark ? "#080d1a" : "#f8fafc";
    const textMain = isDark ? "#ffffff" : "#0f172a";
    const textSub = isDark ? "#38bdf8" : "#0284c7";

    // Symbol: Precision faceted structural planes with 3px negative space gap channels
    // Hexagonal boundary: Top (256, 60), Ears (155, 110)/(357, 110), Cheeks (120, 250)/(392, 250), Chin (256, 440)
    const symbol = `
    <g transform="translate(0, 0)">
        <!-- Left Ear Facet -->
        <polygon points="248,155 170,75 145,195" fill="${facet1}" stroke="${facetSilver}" stroke-width="2" />
        
        <!-- Right Ear Facet (Mirrored) -->
        <polygon points="264,155 342,75 367,195" fill="${facet2}" stroke="${facetSilver}" stroke-width="2" />

        <!-- Left Upper Cheek Facet -->
        <polygon points="142,205 244,168 185,275 115,255" fill="${facet2}" stroke="${facetSilver}" stroke-width="2" />

        <!-- Right Upper Cheek Facet (Mirrored) -->
        <polygon points="370,205 268,168 327,275 397,255" fill="${facet1}" stroke="${facetSilver}" stroke-width="2" />

        <!-- Left Lower Jaw Facet -->
        <polygon points="180,285 246,290 250,420 160,350" fill="${facet1}" stroke="${facetSilver}" stroke-width="2" />

        <!-- Right Lower Jaw Facet (Mirrored) -->
        <polygon points="332,285 266,290 262,420 352,350" fill="${facet2}" stroke="${facetSilver}" stroke-width="2" />

        <!-- Central Nose & Compass Needle (Clean Titanium Facet) -->
        <!-- Left Nose Plane -->
        <polygon points="252,175 210,275 252,385" fill="url(#titaniumGrad)" />
        <!-- Right Nose Plane -->
        <polygon points="260,175 302,275 260,385" fill="${facet1}" />

        <!-- Clean Accent Lines (Precision architectural seams) -->
        <line x1="256" y1="175" x2="256" y2="425" stroke="${strokeColor}" stroke-width="3" stroke-linecap="round" />
        
        <!-- Ear Top Accent Dots -->
        <circle cx="170" cy="75" r="4" fill="${strokeColor}" />
        <circle cx="342" cy="75" r="4" fill="${strokeColor}" />
    </g>
    `;

    return {
        symbolOnly: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
            ${DEFS}
            ${symbol}
        </svg>`,
        fullLockup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 280" width="100%" height="100%">
            ${DEFS}
            <rect width="100%" height="100%" fill="${bg}" rx="16" />
            <g transform="translate(30, 20) scale(0.46)">
                ${symbol}
            </g>
            <g transform="translate(290, 140)">
                <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif" font-size="76" font-weight="800" letter-spacing="8" fill="${textMain}">NORA</text>
                <text x="5" y="45" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Inter', sans-serif" font-size="18" font-weight="600" letter-spacing="14" fill="${textSub}">BROWSER</text>
            </g>
        </svg>`
    };
}

// Generate the SVG files for each concept
const conceptA = getConceptASvg(true);
const conceptALight = getConceptASvg(false);
const conceptB = getConceptBSvg(true);
const conceptBLight = getConceptBSvg(false);
const conceptC = getConceptCSvg(true);
const conceptCLight = getConceptCSvg(false);

fs.writeFileSync(path.join(conceptsDir, 'concept-a-symbol.svg'), conceptA.symbolOnly, 'utf8');
fs.writeFileSync(path.join(conceptsDir, 'concept-a-lockup-dark.svg'), conceptA.fullLockup, 'utf8');
fs.writeFileSync(path.join(conceptsDir, 'concept-a-lockup-light.svg'), conceptALight.fullLockup, 'utf8');

fs.writeFileSync(path.join(conceptsDir, 'concept-b-symbol.svg'), conceptB.symbolOnly, 'utf8');
fs.writeFileSync(path.join(conceptsDir, 'concept-b-lockup-dark.svg'), conceptB.fullLockup, 'utf8');
fs.writeFileSync(path.join(conceptsDir, 'concept-b-lockup-light.svg'), conceptBLight.fullLockup, 'utf8');

fs.writeFileSync(path.join(conceptsDir, 'concept-c-symbol.svg'), conceptC.symbolOnly, 'utf8');
fs.writeFileSync(path.join(conceptsDir, 'concept-c-lockup-dark.svg'), conceptC.fullLockup, 'utf8');
fs.writeFileSync(path.join(conceptsDir, 'concept-c-lockup-light.svg'), conceptCLight.fullLockup, 'utf8');

console.log('All 3 concept SVG variations successfully generated in brand-concepts/:');
console.log(' - Concept A: Minimal Geometric');
console.log(' - Concept B: Abstract Luxury');
console.log(' - Concept C: Modern Architectural');
