// palettes.js - the colours of every species, for every look. Data and small colour maths only.
//
// fluffy: the soft anime look (lit, shadow and highlight colour, where the highlight starts and ends,
//         how dark the leaf shadows are).
// rim:    colour of the light edge around the crown in the "Birch soft" look.
// bark:   trunk colour for the Fluffy and Birch soft looks.
// toon:   the five flat colours of the "Ghibli toon" look: lit, mid, shadow, edge line, trunk.
// autumn: where on the colour wheel (0..1) the leaves go in the Autumn preset (missing = stays green).
const F = (litColor, shadowColor, highlightColor, highlightStart = 0.5, highlightEnd = 1.8, leafShadowDarkness = 0.2) => ({ litColor, shadowColor, highlightColor, highlightStart, highlightEnd, leafShadowDarkness });
const BROWN = '#4a2a14';

export const PALETTE = {
    'Oak':          { fluffy: F('#3cc21e', '#0e3a1c', '#9ae63a', 0.45, 1.7, 0.4), rim: '#d8ff8a', bark: '#6b4a30', toon: ['#a8d46a', '#6fae4e', '#3d7445', '#24482f', '#4a2a18'], autumn: 0.08 },
    'Valley Oak':   { fluffy: F('#3cc21e', '#0e3a1c', '#9ae63a', 0.45, 1.7, 0.4), rim: '#d8ff8a', bark: '#6b4a30', toon: ['#a8d46a', '#6fae4e', '#3d7445', '#24482f', '#4a2a18'], autumn: 0.08 },
    'Cypress':      { fluffy: F('#598c1f', '#0e220a', '#9ecf38', 0.5, 1.7, 0.22), rim: '#d0f08a', bark: BROWN, toon: ['#a5c57a', '#6f9a55', '#3f6a42', '#25422c', '#4a2a18'] },
    'Autumn Maple': { fluffy: F('#ff6600', '#6a1a06', '#ffd000', 0.35, 1.7, 0.4), rim: '#ffe08a', bark: '#6b4a30', toon: ['#ffb347', '#ee7a2a', '#b3441f', '#6a2413', '#432018'] },
    // Bush and Shrub calmer (owner, 2026-11-11: bushes were a "complete diff contrast" next to the pines): no near-black
    // shadow, no acid highlight, sun shadow lighter; greens close to the pines'. Old: Bush F('#18cc34', '#021a08', '#7fff00').
    'Bush':         { fluffy: F('#4fae38', '#24502a', '#94c852', 0.5, 1.8, 0.45), rim: '#d8ff8a', bark: BROWN, toon: ['#9fd66a', '#62ab4c', '#357040', '#1f472c', '#4a2a18'], autumn: 0.10 },
    'Birch':        { fluffy: F('#5cc22e', '#082416', '#b8ee5a', 0.45, 1.7, 0.28), rim: '#f2ffb0', bark: '#e6e2d6', toon: ['#c9e08a', '#93bf62', '#5a8a4c', '#2f5233', '#f1efe6'], autumn: 0.14 },
    'Silver Birch/Aspen': { fluffy: F('#78c838', '#0a2614', '#c8f070', 0.45, 1.7, 0.30), rim: '#fbffc0', bark: '#ecebe2', toon: ['#dbe89a', '#a9c96a', '#6d9550', '#3a5a34', '#ecebe2'], autumn: 0.15 },
    'Poplar':       { fluffy: F('#55c22a', '#04200e', '#b4f04a'), rim: '#e0ff90', bark: '#5a4a38', toon: ['#b4d67a', '#7cae56', '#477a44', '#264a2e', '#5a4a38'], autumn: 0.15 },
    'Beech/Elm':    { fluffy: F('#36c41c', '#0c3420', '#92ec34', 0.45, 1.7, 0.4), rim: '#d8ff8a', bark: '#77695a', toon: ['#9ccc62', '#63a34a', '#346c40', '#1e442c', '#54463a'], autumn: 0.09 },
    'Palm':         { fluffy: F('#6fd62a', '#06280e', '#d8ff60', 0.45, 1.7, 0.3), rim: '#f0ff90', bark: '#8c7354', toon: ['#b8dc6e', '#7fb650', '#447e48', '#23482f', '#8a6e50'] },
    'Shrub':        { fluffy: F('#58b23c', '#28562c', '#9ccc56', 0.5, 1.8, 0.45), rim: '#d8ff8a', bark: BROWN, toon: ['#a6cf6c', '#6ca552', '#3b6e42', '#21462c', '#4a2a18'], autumn: 0.06 },
    'Sapling':      { fluffy: F('#4cd226', '#0e3a1c', '#b4f24e', 0.45, 1.7, 0.4), rim: '#e8ff9a', bark: '#6b4a30', toon: ['#b9e07a', '#84bd58', '#4b8448', '#284e30', '#5a3a22'], autumn: 0.12 }
};

// The ghibli-trees models: colours as stored in each model (models.json), put in by setModelColours.
// Spruce 6: every look stays inside the toon pine's own greens (measured on screen: lower needles about
// #6e986e, upper about #a0c47f): no near-black shadow, no cream-white highlight (owner, 2026-11-11).
// The Fluffy look (strong light + film-style tone mapping) bleaches pale greens to grey-mint, so the Fluffy
// colours are deeper and warmer than the leaf; checked by eye from above (2026-11-11).
const MODEL_LOOKS = {
    // Shadow green deeper (was #43783a, almost the lit green) and sun shadow stronger (was 0.78), still no near-black
    // (owner, 2026-11-11: pine forest "colors dont stand out, all blended").
    'Spruce 6': (leaf, bark) => ({ fluffy: F('#6cb636', '#2c5a2e', '#9ccc52', 0.55, 1.8, 0.6), rim: '#b8dc9a', bark,
        toon: ['#b0d48e', leaf, '#6e986e', '#4c7350', bark], game: leaf })
};
export function setModelColours(models) {
    for (const m of models) PALETTE[m.name] = (MODEL_LOOKS[m.name] || MODEL_LOOKS['Spruce 6'])(m.leaf, m.bark);
}

// ---- colour maths (hex text <-> hue, richness, lightness) --------------------
function toHsl(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    if (d === 0) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
}
function toHex(h, s, l) {
    h = ((h % 1) + 1) % 1; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    const f = (k0) => { const k = (k0 + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return '#' + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join('');
}
const change = (hex, fn) => { const [h, s, l] = toHsl(hex); return toHex(...fn(h, s, l)); };

// ---- preset colour sets for the Ghibli toon look ------------------------------
// Each one takes the five summer colours of a species and gives back five new ones.
export const TOON_PRESETS = {
    'Summer': (set) => set.slice(),
    'Autumn': (set, name) => {
        const hue = PALETTE[name].autumn;
        if (hue === undefined) return set.map((c, i) => i < 4 ? change(c, (h, s, l) => [h, s * 0.85, l * 0.95]) : c);     // conifers stay green, a bit duller
        const shift = [0.035, 0.0, -0.03, -0.04];
        return set.map((c, i) => i < 4 ? change(c, (h, s, l) => [hue + shift[i], Math.min(1, s * 1.5 + 0.15), l]) : c);
    },
    'Pale Ghibli': (set) => set.map((c) => change(c, (h, s, l) => [h, s * 0.72, l + (1 - l) * 0.28])),
    'Dark Forest': (set) => set.map((c, i) => change(c, (h, s, l) => [i < 4 ? h + 0.04 : h, s * 0.9, l * 0.7]))
};
export const TOON_PRESET_NAMES = Object.keys(TOON_PRESETS);
export const TOON_COLOR_LABELS = ['Toon lit', 'Toon mid', 'Toon shadow', 'Toon edge line', 'Toon trunk'];
export const toonSet = (name, preset) => TOON_PRESETS[preset](PALETTE[name].toon, name);
