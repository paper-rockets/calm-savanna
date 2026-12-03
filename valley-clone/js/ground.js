// Paints the ground like a picture seen from above: grass, meadows, fields, roads, squares, shore.
// Also paints a "splat" picture saying where the cobbles / dirt / sand grain should show.
import { finishSteps } from './build-steps.js';
import { paintCozyRoads } from './cozy-roads.js';
import { toWorld, smooth, clamp, resample } from './geom.js';
import { coastSd, pondRadius } from './terrain.js';
import { makeRng, hash } from './rng.js';

const SURF = {
  dirt: ['#c9a676', 'g'], gravel: ['#cfc2a4', 'g'], cobble: ['#bdb2a2', 'r'], paving: ['#ead9bb', 'r'],
  brick: ['#bf735a', 'r'], sand: ['#e6d3a4', 'g'], grass: [null, null],
};
const WINTER_SURF = { dirt: '#cfc6bd', gravel: '#d6d0c8', sand: '#dcd3c4' };
const CROP = {
  wheat: '#e2bf5c', barley: '#d9cf82', plowed: '#9a6e4a', greens: '#6fae45', pasture: '#9fd26a', hay: '#dccf86',
  sunflower: '#c9b23a', orchard: '#8cc45a', lavender: '#8a7a9a', vineyard: '#a88a5a', olives: '#b8a878', tulips: '#7fbf4f', rice: '#8fb86a', dates: '#d8c48a',
};

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mixRgb(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

export function paintGround(L, terrain, SEAS, S = 2048) {
  return finishSteps(paintGroundSteps(L, terrain, SEAS, S));
}
export function* paintGroundSteps(L, terrain, SEAS, S = 2048, surfacePixels) {
  const E = L.E, k = S / (2 * E);
  const X = x => (x + E) * k, Z = z => (z + E) * k, M = m => m * k;
  const winter = SEAS.snow;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const sp = document.createElement('canvas'); sp.width = sp.height = S;
  const s = sp.getContext('2d');
  s.fillStyle = '#000'; s.fillRect(0, 0, S, S);
  s.globalCompositeOperation = 'lighter';

  // ---- 1. low-res base: grass tones, wet low ground, beaches, sea floor
  const lo = surfacePixels ? Math.round(Math.sqrt(surfacePixels.length / 4)) : L.surfaceFn ? 96 : L.island ? 720 : 320;   // endless villages: 384 (world-terrain.js villageSurfacePixels)
  const lc = document.createElement('canvas'); lc.width = lc.height = lo;
  const lctx = lc.getContext('2d');
  const img = lctx.createImageData(lo, lo);
  if (surfacePixels) img.data.set(surfacePixels);
  else {
  const G1 = hexToRgb(SEAS.grass), G2 = hexToRgb(SEAS.grass2), GD = hexToRgb(SEAS.grassDark);
  const SAND = hexToRgb(winter ? '#e8e4dc' : '#ecd9a8'), SEAFLOOR = hexToRgb('#3e8fa6'), DEEP = hexToRgb('#2a6f8e'), MUD = hexToRgb(winter ? '#d8dde2' : '#8fa860');
  const nz = L.noise;
  const riverD = new Float32Array(lo * lo).fill(1e9);
  const rivers = L.rivers || (L.river ? [L.river] : []);
  const riverHw = new Float32Array(lo * lo);
  for (const rv of rivers) {
    const cell = (2 * E) / lo;
    for (const [px, pz] of rv.path.pts) {
      const ci = Math.floor((px + E) / cell), cj = Math.floor((pz + E) / cell), rr = Math.ceil((rv.hw + 8) / cell);
      for (let j = cj - rr; j <= cj + rr; j++) for (let i = ci - rr; i <= ci + rr; i++) {
        if (i < 0 || j < 0 || i >= lo || j >= lo) continue;
        const x = -E + (i + 0.5) * cell, z = -E + (j + 0.5) * cell;
        const d = Math.hypot(x - px, z - pz);
        if (d < riverD[j * lo + i]) { riverD[j * lo + i] = d; riverHw[j * lo + i] = rv.hw; }
      }
    }
  }
  for (let j = 0; j < lo; j++) {
    for (let i = 0; i < lo; i++) {
    const x = -E + (i + 0.5) * (2 * E / lo), z = -E + (j + 0.5) * (2 * E / lo);
    const h = terrain.sample(x, z);
    const n1 = nz.fbm(x / 45, z / 45, 3), n2 = nz.fbm(x / 13 + 40, z / 13, 2);
    let c = mixRgb(G1, G2, clamp(0.5 + n1 * 1.2, 0, 1));
    c = mixRgb(c, GD, clamp(-n2 * 1.1, 0, 0.45));
    if (!winter) c = mixRgb(c, [c[0] * 1.08, c[1] * 1.02, c[2] * 0.8], clamp((h - 8) / 14, 0, 0.5));
    if (L.coast || L.island) {
      const sd = L.coast ? coastSd(L.coast, nz, x, z) : (h < 0.2 ? 0 : -9);
      if (h < 1.1) c = mixRgb(c, SAND, smooth(1.1, 0.5, h));
      if (h < 0) c = mixRgb(SAND, SEAFLOOR, smooth(0, -1.5, h));
      if (h < -1.5) c = mixRgb(SEAFLOOR, DEEP, smooth(-1.5, -5, h));
      if (sd > -2 && h < 0.2 && h > -0.4) c = mixRgb(c, [255, 255, 255], 0.35);
    }
    for (const p of L.ponds) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > p.r * 1.35 + 3) continue;
      const dn = d / pondRadius(p, Math.atan2(z - p.z, x - p.x));
      if (dn < 1) c = mixRgb(SAND, SEAFLOOR, smooth(0.95, 0.55, dn));
      else if (dn < 1.12) c = mixRgb(c, SAND, smooth(1.12, 1.0, dn) * 0.8);
    }
    const rd = riverD[j * lo + i], rhw = riverHw[j * lo + i];
    if (rd < rhw + 7) {
      if (rd < rhw) c = mixRgb(MUD, SEAFLOOR, 0.6);
      else c = mixRgb(c, MUD, smooth(rhw + 7, rhw, rd) * 0.6);
    }
    if(L.surfaceFn){
      const cell=2*E/lo;
      const gx=(terrain.sample(x+cell,z)-terrain.sample(x-cell,z))/(2*cell),gz=(terrain.sample(x,z+cell)-terrain.sample(x,z-cell))/(2*cell);
      const surface=L.surfaceFn(x,z,h,Math.hypot(gx,gz));
      c=[surface.r,surface.g,surface.b].map(v=>255*(v<=.0031308?v*12.92:1.055*Math.pow(Math.max(0,v),1/2.4)-.055));
    }
    const o = (j * lo + i) * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
    yield;
  }
  }
  lctx.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(lc, 0, 0, S, S);
  const rng = mulberry(L.seed ^ 0x51a7);

  // ---- 2. soft blotches for a painterly feel
  const areaK = Math.min(10, (E * E) / (220 * 220));
  for (let i = 0; i < (L.surfaceFn?0:1400 * areaK); i++) {
    const x = rng() * S, y = rng() * S, r = M(2.5 + rng() * 11);
    const c = rng() < 0.5 ? SEAS.grass2 : SEAS.grassDark;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, hexA(c, 0.22)); gr.addColorStop(1, hexA(c, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // ---- 3. meadow flowers
  const fl = L.surfaceFn?0:SEAS.meadowFlowers;
  if (fl > 0) {
    const cols = SEAS.flowerCols || ['#ffffff', '#ffd23f', '#f7a1c4', '#e63946', '#b8a0ff', '#ffffff'];
    for (let p = 0; p < 90 * fl * areaK; p++) {
      const cx = rng() * 2 * E - E, cz = rng() * 2 * E - E;
      if (Math.hypot(cx, cz) < L.R * 0.5) continue;
      const pr = 4 + rng() * 14, col = cols[Math.floor(rng() * cols.length)];
      g.fillStyle = col;
      const n = Math.round(pr * pr * 0.9);
      for (let i = 0; i < n; i++) {
        const a = rng() * 6.283, d = Math.sqrt(rng()) * pr;
        g.fillRect(X(cx + Math.cos(a) * d), Z(cz + Math.sin(a) * d), Math.max(1.2, M(0.22)), Math.max(1.2, M(0.22)));
      }
    }
  }

  // helpers to draw rotated rects in world units
  const rectPath = (ctx, o, grow = 0) => {
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toWorld(o, a * (o.hw + grow), b * (o.hd + grow)));
    ctx.beginPath(); ctx.moveTo(X(c[0][0]), Z(c[0][1]));
    for (let i = 1; i < 4; i++) ctx.lineTo(X(c[i][0]), Z(c[i][1]));
    ctx.closePath();
  };
  const inRect = (o, fn) => { g.save(); g.translate(X(o.x), Z(o.z)); g.rotate(-o.rot); fn(); g.restore(); };

  // ---- 4. fields
  for (const f of L.fields) {
    yield;
    const base = winter ? '#f2f5f8' : (f.crop === 'tulips' && SEAS.label === 'Autumn' ? '#9a6e4a' : f.crop === 'rice' && SEAS.label === 'Spring' ? '#a9c9c6' : f.crop === 'rice' && SEAS.label === 'Autumn' ? '#c9a54a' : CROP[f.crop] || '#9fd26a');
    const fieldPath=ctx=>{if(!f.pts){rectPath(ctx,f.o);return;}ctx.beginPath();f.pts.forEach(([x,z],i)=>i?ctx.lineTo(X(x),Z(z)):ctx.moveTo(X(x),Z(z)));ctx.closePath();};
    fieldPath(g); g.fillStyle = winter ? '#e2e8ee' : shadeHex(base, 0.8); g.fill();
    fieldPath(g); g.fillStyle = shadeHex(base,f.tint||1); g.fill();
    g.save();fieldPath(g);g.clip();
    // rows
    inRect(f.o, () => {
      const hw = M(f.o.hw), hd = M(f.o.hd), step = M(f.crop === 'pasture' ? 0 : f.crop === 'plowed' ? 0.9 : 1.3);
      if (step > 0) {
        g.strokeStyle = winter ? 'rgba(180,190,200,0.5)' : hexA(shadeHex(base, 0.78), 0.55);
        g.lineWidth = Math.max(1, step * 0.4);
        g.beginPath();
        for (let y = -hd + step; y < hd; y += step) { g.moveTo(-hw, y); g.lineTo(hw, y); }
        g.stroke();
      }
      if (f.crop === 'pasture' && !winter) {
        for (let i = 0; i < 60; i++) { g.fillStyle = hexA(rng() < 0.5 ? SEAS.grass2 : SEAS.grassDark, 0.35); const r = M(1 + rng() * 3); g.beginPath(); g.arc((rng() - 0.5) * 2 * hw, (rng() - 0.5) * 2 * hd, r, 0, 6.3); g.fill(); }
      }
    });
    g.restore();
    if (['plowed', 'greens', 'vineyard', 'lavender', 'olives', 'sunflower', 'tulips', 'rice'].includes(f.crop) && !winter) { fieldPath(s); s.fillStyle = 'rgb(0,0,120)'; s.fill(); }
  }
  // ---- 5. yards, gardens, churchyards
  for (const y of L.yards) { rectPath(g, y.o, 0.5); g.fillStyle = winter ? '#dcd6cc' : '#c7a878'; g.fill(); rectPath(s, y.o); s.fillStyle = 'rgb(0,150,0)'; s.fill(); }
  for (const gd of L.gardens) {
    yield;
    rectPath(g, gd.o); g.fillStyle = winter ? '#eef3f6' : shadeHex(SEAS.grass2, 1.05); g.fill();
    if (!winter && (gd.kind === 'veg' || gd.kind === 'flowers')) {
      const gardenRng = makeRng(hash(L.seed,'garden-paint',gd.owner));
      const bedColours = gd.kind === 'veg' ? ['#6e9956','#87ab67','#a3b978'] : ['#e3aca1','#dac184','#c0abd1','#f2e6c9'];
      inRect(gd.o, () => {
        const hw = M(gd.o.hw - 0.6), hd = M(gd.o.hd - 0.6);
        let bed = 0;
        for (let y = -hd; y < hd; y += M(1.1)) {
          const bedColour = bedColours[(bed++ + Math.floor(gardenRng()*2)) % bedColours.length];
          g.fillStyle = '#aa8b67'; g.fillRect(-hw, y, hw * 2, M(0.7));
          for (let x = -hw; x < hw; x += M(0.35)) {
            g.fillStyle = bedColour;
            g.beginPath(); g.arc(x+(gardenRng()-0.5)*M(0.12), y + M(0.35), M(0.18+gardenRng()*0.04), 0, 6.3); g.fill();
          }
        }
      });
      rectPath(s, gd.o); s.fillStyle = 'rgb(0,0,70)'; s.fill();
    }
  }
  for (const c of L.churchyards) { rectPath(g, c.o); g.fillStyle = winter ? '#f0f4f7' : shadeHex(SEAS.grass, 1.12); g.fill(); }

  // ---- 6. squares
  for (const p of L.plazas) {
    yield;
    const surf = p.surface === 'grass' ? null : p.surface;
    if (!surf) {
      g.fillStyle = winter ? '#f6f9fb' : shadeHex(SEAS.grass2, 1.08);
      g.beginPath(); g.arc(X(p.x), Z(p.z), M(p.r), 0, 6.3); g.fill();
      continue;
    }
    const col = winter && WINTER_SURF[surf] ? WINTER_SURF[surf] : (SURF[surf] || SURF.cobble)[0];
    const shape = ctx => { ctx.beginPath(); if (p.kind === 'market') { ctx.save(); ctx.translate(X(p.x), Z(p.z)); ctx.rotate(p.rot); const r = M(p.r * 0.92); ctx.rect(-r, -r, r * 2, r * 2); ctx.restore(); } else ctx.arc(X(p.x), Z(p.z), M(p.r), 0, 6.3); };
    shape(g); g.fillStyle = shadeHex(col, 0.85); g.fill();
    g.save(); g.translate(X(p.x), Z(p.z)); g.scale(0.94, 0.94); g.translate(-X(p.x), -Z(p.z)); shape(g); g.fillStyle = col; g.fill(); g.restore();
    shape(s); s.fillStyle = 'rgb(255,0,0)'; s.fill();
  }

  // ---- 7/8. Ground-attached roads and door walks
  yield* paintCozyRoads(L,g,s,SEAS,X,Z,M);
  // ---- 9. soft contact shadows under buildings and trees (painted ambient occlusion)
  // drawn sharp on a scratch layer (overlaps still darken), then blurred ONCE: a blur filter on every fill blurred
  // on the graphics card per building
  if (L.buildings.length) {
    const sh = groundScratch(S), sc = sh.getContext('2d');
    sc.save(); sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, S, S);
    sc.fillStyle = 'rgba(40,50,30,0.28)';
    for (const b of L.buildings) { rectPath(sc, b.o, 0.9); sc.fill(); }
    sc.restore();
    g.save();
    g.filter = `blur(${Math.max(1, M(0.9)).toFixed(1)}px)`;
    g.drawImage(sh, 0, 0, S, S, 0, 0, S, S);
    g.restore();
  }
  for (const t of L.trees) {
    yield;
    const r = M(2.2 * t.s);
    const gr = g.createRadialGradient(X(t.x), Z(t.z), 0, X(t.x), Z(t.z), r);
    gr.addColorStop(0, winter ? 'rgba(150,165,180,0.35)' : 'rgba(40,60,25,0.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(X(t.x) - r, Z(t.z) - r, r * 2, r * 2);
  }
  // cherry blossom: pink petals scattered under the trees
  if (SEAS.petals) {
    for (const t of L.trees) {
      if (rng() < 0.5) continue;
      const r = 2.6 * t.s;
      for (let i = 0; i < 26; i++) {
        const a = rng() * 6.283, d = Math.sqrt(rng()) * r;
        g.fillStyle = rng() < 0.6 ? '#f7b7cf' : '#fde4ee';
        g.fillRect(X(t.x + Math.cos(a) * d), Z(t.z + Math.sin(a) * d), Math.max(1.2, M(0.25)), Math.max(1.2, M(0.25)));
      }
    }
  }
  yield;
  return { canvas: cv, splat: sp };
}

let scratch = null;
function groundScratch(S) { if (!scratch || scratch.width < S) { scratch = document.createElement('canvas'); scratch.width = scratch.height = S; } return scratch; }
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hexA(h, a) { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})`; }
function shadeHex(h, f) { const [r, g, b] = hexToRgb(h); const c = v => Math.max(0, Math.min(255, Math.round(v * f))); return `#${[c(r), c(g), c(b)].map(v => v.toString(16).padStart(2, '0')).join('')}`; }
