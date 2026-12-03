// leaf-textures.js - the leaf pictures. White = leaf, black = see-through.
//   fluffy  the old round fluffy picture (comes from the ground file, passed in)
//   birch   small birch leaves (assets/alpha_leaves.png), sharp speckled edge
//   leafy   a chunky clump of big leaves with a soft edge, so the toon look can draw a dark edge line (drawn here in code)
//   spiky   jagged hanging fringe for pine and spruce layers (drawn here in code)
//   palm    the 3 leaf pictures of the owner's palm model side by side, colour + cut-out (assets/palms/palm-leaves.png,
//           made by tools/bake-palm-leaves.py)
import * as THREE from 'three';

function makeCanvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#fff';
    return [c, ctx];
}
// Halves the picture until it is "size" wide. The edge of the shapes becomes a soft ramp,
// which is what the toon edge line looks for.
function soften(source, size) {
    let current = source, s = source.width;
    while (s > size) {
        s = Math.max(size, s / 2);
        const [c, ctx] = makeCanvas(s);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(current, 0, 0, s, s);
        current = c;
    }
    return current;
}
function toTexture(image, repeat) {
    const t = image instanceof HTMLCanvasElement ? new THREE.CanvasTexture(image) : new THREE.Texture(image);
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
}
function triangle(ctx, ax, ay, bx, by, cx, cy) { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill(); }
function steadyRandom(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

// Top of the picture sits at the trunk, the needle tufts hang down towards the tips of the layer.
// Many small teeth of mixed length, so the edge reads as a soft needle fringe, not a few big blades.
function drawSpiky() {
    const S = 512, [c, ctx] = makeCanvas(S), r = steadyRandom(7);
    // Solid part, rounded at the outer corners so the card has no hard square edge.
    ctx.beginPath();
    ctx.moveTo(S * 0.10, 0); ctx.lineTo(S * 0.90, 0);
    ctx.quadraticCurveTo(S * 0.97, S * 0.30, S * 0.86, S * 0.52);
    ctx.lineTo(S * 0.14, S * 0.52);
    ctx.quadraticCurveTo(S * 0.03, S * 0.30, S * 0.10, 0);
    ctx.fill();
    for (let i = 0; i < 26; i++) {              // fine needle teeth along the lower edge
        const x = S * (0.13 + 0.74 * (i + 0.5) / 26 + (r() - 0.5) * 0.02), half = S * (0.022 + r() * 0.012);
        const mid = Math.sin(Math.PI * (i + 0.5) / 26);   // longer in the middle, shorter at the sides
        triangle(ctx, x - half, S * 0.50, x + (r() - 0.5) * S * 0.03, S * (0.60 + (0.14 + r() * 0.12) * mid), x + half, S * 0.50);
    }
    return soften(c, 256);
}

// A chunky clump of big pointed leaves for the toon look: mostly solid, so the colour steps stay
// flat and the dark edge line only runs round the outside.
function drawToonLeafy() {
    const S = 512, [c, ctx] = makeCanvas(S), r = steadyRandom(11);
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.27, 0, 6.2832); ctx.fill();
    for (let i = 0; i < 11; i++) {
        const a = (i + r() * 0.6) / 11 * 6.2832, from = S * (0.16 + r() * 0.06), tip = S * (0.40 + r() * 0.09), half = S * (0.085 + r() * 0.03);
        const cx = S / 2 + Math.cos(a) * from, cy = S / 2 + Math.sin(a) * from, tx = S / 2 + Math.cos(a) * tip, ty = S / 2 + Math.sin(a) * tip;
        const sx = -Math.sin(a) * half, sy = Math.cos(a) * half, mx = (cx + tx) / 2, my = (cy + ty) / 2;
        ctx.beginPath();
        ctx.moveTo(cx - sx, cy - sy);
        ctx.quadraticCurveTo(mx - sx * 1.2, my - sy * 1.2, tx, ty);
        ctx.quadraticCurveTo(mx + sx * 1.2, my + sy * 1.2, cx + sx, cy + sy);
        ctx.closePath(); ctx.fill();
    }
    return soften(c, 128);
}

// A spray of small separate leaves for the painted look (same idea as Painted valley's leaf picture).
// Green = where there is leaf, red = how light that one leaf is painted. Repeats, so it can be laid out by world position.
function drawSpray() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const ctx = c.getContext('2d'), r = steadyRandom(77);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
    const leaf = (x, y, angle, len) => {
        const wid = len * (0.34 + r() * 0.16);
        ctx.fillStyle = `rgb(${130 + Math.floor(r() * 125)},255,0)`;
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {   // drawn 9 times so leaves wrap round the edges
            ctx.save(); ctx.translate(x + ox, y + oy); ctx.rotate(angle);
            ctx.beginPath(); ctx.moveTo(-len / 2, 0);
            ctx.quadraticCurveTo(-len * 0.05, -wid, len / 2, 0);
            ctx.quadraticCurveTo(-len * 0.05, wid, -len / 2, 0);
            ctx.fill(); ctx.restore();
        }
    };
    for (let i = 0; i < 78; i++) leaf(r() * S, r() * S, r() * 6.2832, 26 + r() * 22);
    return c;
}

function loadImage(url) {
    return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url; });
}

// fluffyTexture is the old leaf picture from the ground file.
// modelLeaves: { species name: leaf picture file } from assets/ghibli-models/models.json.
export async function loadLeafTextures(fluffyTexture, modelLeaves = {}) {
    const [birchImage, noiseImage, palmImage] = await Promise.all([loadImage('assets/alpha_leaves.png'), loadImage('assets/noiseTexture.png'), loadImage('assets/palms/palm-leaves.png')]);
    const palm = new THREE.Texture(palmImage); palm.needsUpdate = true; palm.colorSpace = THREE.SRGBColorSpace;
    palm.minFilter = THREE.LinearMipmapLinearFilter; palm.anisotropy = 4;
    // The leaf pictures of the ghibli-trees models (only Pine C6 now). Blender's picture positions, so flipY stays on.
    const ghibli = {};
    await Promise.all(Object.entries(modelLeaves).map(async ([name, file]) => {
        const image = await loadImage('assets/ghibli-models/' + file);
        const texture = new THREE.Texture(image); texture.needsUpdate = true;
        texture.colorSpace = THREE.SRGBColorSpace;
        ghibli[name] = texture;
    }));
    return { ghibli,
        fluffy: fluffyTexture,
        birch: toTexture(birchImage),
        leafy: toTexture(drawToonLeafy()),
        spiky: toTexture(drawSpiky()),
        palm,
        noise: toTexture(noiseImage, true),
        spray: toTexture(drawSpray(), true)
    };
}

// Which leaf picture a species uses in each look (0 Fluffy, 1 Birch soft, 2 Ghibli toon).
// "leaf" comes from the species table: 'spiky' for conifers, 'palm' for the palm.
export function leafFor(textures, leaf, style) {
    if (leaf?.startsWith('gm:')) return textures.ghibli[leaf.slice(3)] || textures.leafy;
    if (leaf === 'palm') return textures.palm;
    if (leaf === 'spiky') return textures.spiky;
    if (leaf === 'birch') return textures.birch;     // the birch model's leaf cards are made for this picture
    return [textures.fluffy, textures.birch, textures.leafy][style] || textures.leafy;
}
