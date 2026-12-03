// The land itself: height and colour at ANY point, worked out from the world seed + position only.
// No stored map, so the world has no edge and any piece can be rebuilt on its own, any time.
import { makeNoise, makeRng, hash } from '../rng.js';
import { WorldGenerator } from './gemini-noise.js';   // Gemini's terrain, copied unchanged from its sandbox (noise.js)
import { createContinentLand } from './continent-land.js';
import { createStreamLand } from './stream-land.js';
import { createSandboxLand } from './sandbox-land.js';
import { createSavannaLand } from './savanna-land.js';
import { createSavanna2Land } from './savanna2-land.js';
import { sinkAt, wobbleSeed } from './village-plan.js';

export const SEA = 0;

export function makeLand(seed, mode = 'endless', continentData = null) {
  if (mode === 'homeland' && continentData) {
    return createContinentLand(continentData, seed);
  }
  if (mode === 'island-sandbox') return createSandboxLand(seed);
  if (mode === 'island-savanna') return createSavannaLand(seed);
  if (mode === 'island-savanna2') return createSavanna2Land(seed);   // flat painted savanna (savanna2-land.js)
  if (mode === 'endless') {
    return createStreamLand(seed);
  }
  const s = seed >>> 0;
  const gem = mode === 'gemini' ? new WorldGenerator(s) : null;
  const nCont = makeNoise(s * 7 + 1), nMask = makeNoise(s * 7 + 2), nRidge = makeNoise(s * 7 + 3),
        nHill = makeNoise(s * 7 + 4), nFine = makeNoise(s * 7 + 5), nTint = makeNoise(s * 7 + 6), nRiv = makeNoise(s * 7 + 7), nReg = makeNoise(s * 7 + 8), nLake = makeNoise(s * 7 + 9);
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function rawHeight(x, z) {
    if (gem) return gem.getElevation(x, z);
    // big shapes: continents and sea (about 4 km across), then mountain belts, hills and small bumps
    const c = nCont.fbm(x / 3800, z / 3800, 3);                 // -1..1, below 0 = sea
    const land = sm(-0.12, 0.22, c);                            // 0 at sea, 1 well inland
    const belt = sm(0.05, 0.45, nMask.fbm(x / 2300 + 40, z / 2300 - 17, 2)) * land;
    const ridge = 1 - Math.abs(nRidge.fbm(x / 850, z / 850, 4));  // sharp crests
    const hills = nHill.fbm(x / 300, z / 300, 4);
    const fine = nFine.fbm(x / 55, z / 55, 2);
    let h = c * 70 * (1 - land * 0.8) - 18 * (1 - land);        // seabed shelf and deep sea
    h += land * (14 + hills * 22 + fine * 2.2 * sm(3, 14, Math.max(0, 14 + hills * 22)));                 // rolling country
    h += belt * belt * ridge * ridge * 520;                      // mountains
    // gentle shore: flatten the slope smoothly around the water line (no step, so no sawtooth coast)
    h *= 1 - 0.55 * (1 - sm(0, 7, Math.abs(h)));
    return h;
  }


  // ---------------------------------------------------------------- rivers and lakes
  // Rivers follow the zero line of a slow noise field (so they wind and never stop); lakes sit in cells.
  // Both carve the ground and tell the water pieces where the water level is.
  const RW = 9, RB = 16;                                         // river half-width, bank width (metres)
  const low = (x, z, r) => (rawHeight(x, z) + rawHeight(x + r, z) + rawHeight(x - r, z) + rawHeight(x, z + r) + rawHeight(x, z - r)) / 5;
  function riverInfo(x, z) {
    if (gem) return null;                                        // Gemini's terrain has its own river valleys
    const X = x / 1700 + 11, Z = z / 1700 - 7;
    const f = nRiv.fbm(X, Z, 2);
    if (Math.abs(f) > 0.05) return null;
    const reg = sm(-0.18, 0.02, nReg.fbm(x / 3000, z / 3000, 2));
    if (reg <= 0) return null;
    const e = 5 / 1700, gx = (nRiv.fbm(X + e, Z, 2) - f) / 5, gz = (nRiv.fbm(X, Z + e, 2) - f) / 5;
    const dist = Math.abs(f) / Math.max(Math.hypot(gx, gz), 1e-7);
    if (dist > RW + RB) return null;
    const lo = low(x, z, 50);
    const k = reg * sm(1.5, 5, lo);
    if (k <= 0) return null;
    return { dist, k, level: Math.max(0.25, lo - 1.2) };
  }
  const lakeCells = new Map();
  function lakesIn(cx, cz) {
    const key = cx + ',' + cz;
    if (!lakeCells.has(key)) {
      const r = makeRng(hash(s, 'lake', cx, cz));
      let lk = null;
      if (r() < 0.5) {
        const x = (cx + 0.25 + r() * 0.5) * 1400, z = (cz + 0.25 + r() * 0.5) * 1400, R = 70 + r() * 110;
        const base = rawHeight(x, z);
        if (base > 14 && rawHeight(x + R * 2.4, z) > 6 && rawHeight(x - R * 2.4, z) > 6 && rawHeight(x, z + R * 2.4) > 6 && rawHeight(x, z - R * 2.4) > 6) lk = { x, z, R, level: Math.max(2, low(x, z, R * 0.7) - 0.6) };
      }
      lakeCells.set(key, lk);
    }
    return lakeCells.get(key);
  }
  function lakeNear(x, z) {
    if (gem) return null;
    const cx = Math.floor(x / 1400), cz = Math.floor(z / 1400);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const lk = lakesIn(cx + i, cz + j);
      if (!lk) continue;
      const dx = x - lk.x, dz = z - lk.z;
      if (Math.abs(dx) > lk.R * 3 || Math.abs(dz) > lk.R * 3) continue;
      const d = Math.hypot(dx, dz) / (lk.R * (1 + 0.22 * nLake.n2(x / 110, z / 110)));
      if (d < 2.8) return { lk, d };
    }
    return null;
  }
  function baseHeight(x, z) {
    let h = rawHeight(x, z);
    const lk = lakeNear(x, z);
    if (lk) {
      const { lk: L, d } = lk;
      if (d < 1) h = Math.min(h, L.level - 4 * (1 - d * d));              // the basin
      const rim = L.level + 0.8 * (1 - sm(1, 1.9, d));                     // low ground around it is lifted so water cannot spill
      h += (Math.max(h, rim) - h) * (1 - sm(1.9, 2.8, d));
    }
    const rv = riverInfo(x, z);
    if (rv && h > rv.level - 2) h += (rv.level - 2 - h) * rv.k * (1 - sm(RW * 0.6, RW + RB, rv.dist));
    return h;
  }

  // village flat spots: each one levels the ground in a disc (flat core, soft shoulder), so a village can sit there
  const stamps = [];
  function height(x, z) {
    let h = baseHeight(x, z);
    for (const p of stamps) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > p.E * 1.2 || Math.abs(dz) > p.E * 1.2) continue;
      const w = 1 - sm(p.E * 0.7, p.E * 1.15, Math.hypot(dx, dz));
      if (w > 0) h += (p.H - h) * w;
    }
    return h;
  }
  // water level at a point, or NaN when it is dry (never inside a village's flat spot)
  function waterAt(x, z) {
    for (const p of stamps) if (Math.hypot(x - p.x, z - p.z) < p.E * 1.0) return NaN;
    const lk = lakeNear(x, z);
    if (lk && lk.d < 1.03) return lk.lk.level;
    const rv = riverInfo(x, z);
    if (rv && rv.k > 0.3 && rv.dist < RW + RB - 3) return rv.level;
    return NaN;
  }
  // how much the ground-chunk surface is sunk under a village's own ground (so the two never fight)
  function cover(x, z) {
    let c = 0;
    for (const p of stamps) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) < p.E && Math.abs(dz) < p.E) c = Math.max(c, sinkAt(dx, dz, p.E, p.ws ??= wobbleSeed(p.id)));
    }
    return c;
  }
  // average ground height around a point = the level a village there will stand at
  const levelAt = (x, z, r) => { let s = 0, n = 0; for (let a = 0; a < 16; a++) for (const k of [0, 0.5, 1]) { s += baseHeight(x + Math.cos(a / 16 * 6.283) * r * k, z + Math.sin(a / 16 * 6.283) * r * k); n++; } return s / n; };

  // soft toon colours by height and steepness
  const C = {
    deep: [0.20, 0.42, 0.50], bed: [0.16, 0.50, 0.58], sand: [0.91, 0.84, 0.60], grassL: [0.58, 0.80, 0.36], grassD: [0.37, 0.62, 0.24],
    dry: [0.74, 0.72, 0.38], rock: [0.62, 0.58, 0.52], rockD: [0.45, 0.42, 0.40], snow: [0.96, 0.97, 1.0],
  };
  // the palette above is written the way colours look on screen; vertex colours must be in linear light
  for (const k in C) C[k] = C[k].map(v => Math.pow(v, 2.2));
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // returns [r, g, b, rockWeight, sandWeight]: the colour, and which grain picture belongs on this point
  // Gemini's land is gentler and lower, so its rock / snow lines sit lower and slopes may be steeper before turning to rock
  const RK = gem ? [55, 105] : [150, 300], SN = gem ? [100, 150] : [330, 400], SL = gem ? [1.0, 1.9] : [0.55, 0.95];
  function colour(x, z, h, slope, wet) {
    const tint = nTint.fbm(x / 140, z / 140, 2) * 0.5 + 0.5;
    const sand = 1 - sm(0.9, 3.2, h);
    const rockW = Math.min(1, Math.max(sm(RK[0], RK[1], h + tint * 40), sm(SL[0], SL[1], slope))) * (1 - sand);
    if (wet === undefined) wet = waterAt(x, z);
    if (wet === wet) return [C.bed[0], C.bed[1], C.bed[2], 0, 1];            // under river / lake water
    if (h < 0.9) { const c = mix(C.deep, C.sand, sm(-14, 0.4, h)); return [c[0], c[1], c[2], 0, 1]; }
    let c = mix(C.grassD, C.grassL, tint);
    c = mix(C.sand, c, sm(0.9, 3.2, h));                                      // beach strip
    c = mix(c, C.dry, sm(0.55, 0.8, nTint.fbm(x / 420 + 9, z / 420, 2) * 0.5 + 0.5) * 0.4 * sm(2, 40, h));
    c = mix(c, C.rock, sm(RK[0], RK[1], h + tint * 40));                          // high ground turns to rock
    c = mix(c, C.rockD, sm(SL[0], SL[1], slope));                               // steep = rock
    c = mix(c, C.snow, sm(SN[0], SN[1], h + (tint - 0.5) * 70) * (1 - sm(0.7, 1.1, slope)));
    return [c[0], c[1], c[2], rockW, sand];
  }
  return { height, colour, cover, stamps, levelAt, waterAt, seed: s, mode };
}
