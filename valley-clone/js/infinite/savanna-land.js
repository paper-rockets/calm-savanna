// Savanna island (terrain=island-savanna, owner 2026-11-15: "a Savanna style island", "more terrain variation,
// higher mountains", "keep the existing one as is"). Same island outline, valley, river and waterhole as the green
// valley island (sandbox-land.js, unchanged), with:
//  - a mountain range round the outer sides and behind the start (peaks about 400-600 m), rising from the coast
//  - kopjes: rounded rocky domes scattered over the plains (15-55 m)
//  - dry gold grass, red earth patches, greener grass along the river, warm grey-brown rock on steep and high ground
//  - no farm fields; lone umbrella acacias and baobabs across the plains, thicker along the river
// Workers build it too (land.js makeLand, horizon-worker.js), from the seed only, so every thread gets the same land.
import { MacroWorld } from './procedural/macro-world.js';
import { IslandWorld, createSandboxLand, screeAt } from './sandbox-land.js';
import { toValley, fbm, smooth, riverDistance, tarnDistance, islandShape } from './valley-shape.js';

const linear = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => (v / 255) ** 2.2); };
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const DRY = linear('#c9a24a'), DRY_LIGHT = linear('#dfc36f'), GREENISH = linear('#9c9d48'), RED_EARTH = linear('#b06a3e');
const SAND = linear('#ecd59a'), ROCK_DARK = linear('#8f7d68'), ROCK_LIGHT = linear('#c8b494');
const SCREE = linear('#a08a6c');   // warm grey-brown loose stone
const KOPJE_CELL = 560;

function cellHash(ix, iz, k) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(k + 977, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 0 to 1: how much the mountain range is here (outer sides and behind the start, never on the river). */
export function rangeAt(x, z) {
  const [u, v] = toValley(x, z);
  const side = Math.abs(v) + 520 * (fbm(u / 1500 + 3, v / 1500 - 7, 2, 301) - 0.5);
  const behind = -u + 400 * (fbm(x / 1300 + 9, z / 1300 + 1, 2, 307) - 0.5);
  const m = Math.max(smooth(850, 1650, side), smooth(150, 950, behind));
  return m * smooth(260, 520, riverDistance(x, z));
}

// |n| with a rounded bottom (no crease), so a crest is a narrow round top, not a knife edge or needle
const roundAbs = (n, w) => (n < w ? (n * n) / (2 * w) + w / 2 : n);
/** 0..1, 1 along a crest line: ridged 2-octave noise with a rounded crest. */
const crestLine = (a, b, seed) => 1 - roundAbs(Math.abs(fbm(a, b, 2, seed) * 2 - 1), 0.14);

/** Extra height of the range, metres. Rebuilt 2026-11-15 (owner: needle peaks, fins, crumpled faces): the old
 *  recipe raised a 4-octave ridged noise to the 4th power under a strong warp (500 m over 700 m), which folded the
 *  ground and made spikes. Now: a broad massif, long main ridges running along the island (so they join into
 *  chains), shorter side ridges branching off them, drainage valleys cut down the flanks, and foothills that taper
 *  into the plains (heights scale with the range strength m, so slopes ease off towards its edge). */
function rangeHeight(x, z, m) {
  if (m <= 0.002) return 0;
  // gentle bend (at most about 0.3 m per m), so ridges curve without folding over
  const wx = x + (fbm(x / 2600 + 2, z / 2600 + 5, 2, 311) - 0.5) * 700, wz = z + (fbm(x / 2600 - 6, z / 2600 + 3, 2, 313) - 0.5) * 700;
  const [u, v] = toValley(wx, wz);
  const body = fbm(x / 2400 + 1, z / 2400 + 8, 2, 331);
  const main = crestLine(u / 3000 + 4, v / 1750 - 2, 317);                 // long chains along the island
  const spur = crestLine(u / 850 - 7, v / 1150 + 3, 337) * smooth(0.35, 0.85, main);   // side ridges on the flanks
  const drain = 1 - smooth(0.02, 0.16, Math.abs(fbm(u / 380 + 9, v / 1000 - 4, 2, 347) * 2 - 1));   // valleys down the flanks
  const flank = smooth(0.25, 0.6, main) * (1 - smooth(0.85, 0.98, main));
  const mm = m * m * (3 - 2 * m);
  return mm * (75 + 115 * body)                      // massif
    + mm * m * main * main * (120 + 100 * body)       // main crests
    + mm * spur * spur * 45                           // side ridges
    - mm * drain * flank * 38;                        // drainage valleys
}

/** Extra height of a kopje (if any) here, and its 0..1 strength for rock and boulders. */
export function kopjeAt(x, z) {
  const ix = Math.floor(x / KOPJE_CELL), iz = Math.floor(z / KOPJE_CELL);
  if (cellHash(ix, iz, 1) > 0.5) return 0;
  // rounded domes, at most about 35 degrees (owner 2026-11-15: the old 70-degree walls painted as red / blue camouflage)
  const R = 70 + 100 * cellHash(ix, iz, 2), H = Math.min(15 + 40 * cellHash(ix, iz, 3), 0.42 * R);
  const cx = (ix + R / KOPJE_CELL + cellHash(ix, iz, 4) * (1 - 2 * R / KOPJE_CELL)) * KOPJE_CELL;
  const cz = (iz + R / KOPJE_CELL + cellHash(ix, iz, 5) * (1 - 2 * R / KOPJE_CELL)) * KOPJE_CELL;
  const dx = x - cx, dz = z - cz;
  if (dx * dx + dz * dz > R * R * 1.3) return 0;
  // keep the start, the river and the waterhole clear
  if (Math.hypot(cx, cz) < 520 || riverDistance(cx, cz) < 230 || tarnDistance(cx, cz) < 4) return 0;
  const a = Math.atan2(dz, dx), wob = 1 + 0.18 * Math.sin(a * 3 + cellHash(ix, iz, 6) * 6) + 0.08 * Math.sin(a * 7 + 1);
  const t = Math.hypot(dx, dz) / (R * wob);
  if (t >= 1) return 0;
  return H * smooth(1, 0, t);
}

export class SavannaWorld extends IslandWorld {
  constructor(seed) { super(seed); this.form = { ...this.form, hills: 0.2 }; }
  terrainRelief(x, z, d) {
    // fade the mountains in from the coast by the smooth island outline (about 120-900 m inland), not by the
    // coast distance d, which still wobbles a little with the coves and would print that wobble into the peaks
    const base = super.terrainRelief(x, z, d), fade = smooth(0.04, 0.42, islandShape(x, z));
    if (fade <= 0) return base;
    return base + (rangeHeight(x, z, rangeAt(x, z)) + kopjeAt(x, z)) * fade;
  }
  // bare rock on steep faces, on the high peaks and over the kopjes
  rockAt(x, z, h, slope) {
    // grass holds on gentle and middling slopes (weathered savanna highlands); bare rock on steep faces and the
    // highest tops only (was: everything over 300 m turned rock, owner 2026-11-15: rock everywhere)
    const steep = smooth(0.9, 1.5, slope + this.nRelief.n2(x / 750 + 17, z / 750 - 8) * 0.15);
    return Math.max(steep, smooth(520, 640, h) * 0.6);
  }
  getSurface(x, z, h, slope, wet) {
    const s = MacroWorld.prototype.getSurface.call(this, x, z, h, slope, wet);
    if (h <= 0 || Number.isFinite(wet)) return s;
    const t = this.nFine.fbm(x / 180, z / 180, 2) * 0.5 + 0.5;
    const red = smooth(0.58, 0.78, this.nHills.fbm(x / 340 + 40, z / 340 - 12, 2) * 0.5 + 0.5) * 0.55;
    const green = (1 - smooth(60, 260, riverDistance(x, z))) * 0.75 + smooth(0.62, 0.85, this.nHills.fbm(x / 520 - 9, z / 520 + 4, 2) * 0.5 + 0.5) * 0.3;
    // red earth and greener patches only on gentle ground: on steep hills they showed as red / green camouflage (owner 2026-11-15)
    const flat = 1 - smooth(0.45, 0.85, slope);
    const grass = blend(blend(blend(DRY, DRY_LIGHT, t * 0.7), RED_EARTH, red * flat), GREENISH, Math.min(1, green) * flat);
    const steep = Math.max(s.rock, this.rockAt(x, z, h, slope) * 0.95), sc = screeAt(this, x, z, h, slope);
    const rock = blend(blend(ROCK_DARK, ROCK_LIGHT, t), SCREE, sc * (1 - steep));
    // kopje tops: weathered rock showing through in soft patches (the whole dome was grass once the walls went)
    const kp = smooth(10, 30, kopjeAt(x, z)) * smooth(0.4, 0.62, this.nFine.fbm(x / 22 + 5, z / 22 - 9, 2) * 0.5 + 0.5);
    const rw = Math.max(steep, sc * 0.5, kp * 0.75);   // scree at the foot of steep faces (sandbox-land.js screeAt)
    const land = blend(grass, SAND, s.sand), c = blend(land, rock, rw);
    Object.assign(s, { r: c[0], g: c[1], b: c[2], rock: rw, snow: 0, landCol: grass, groundCol: land, sandCol: SAND, rockCol: rock });
    return s;
  }
}

export function createSavannaLand(seed) {
  const land = createSandboxLand(seed, new SavannaWorld(seed), { mode: 'island-savanna', noFields: true, grass: '#c9a24a' });
  land.fieldsNear = () => false;
  // open savanna: lone trees everywhere on the grass, a thicker belt along the river, a few up the mountain sides
  const at = land.use.at;
  land.use.at = (x, z, h, slope) => {
    const q = at(x, z, h, slope);
    if (q.kind === 1 || q.kind === 2) {
      q.kind = 1;
      const river = 1 - smooth(50, 160, riverDistance(x, z));
      const rock = land.macro.rockAt(x, z, h, slope);
      // real savanna: a few lone trees, but most of them in groves (wide soft patches), by the water and at the foot of kopjes;
      // none on rock (owner 2026-11-16: even scatter looked illogical)
      const grove = smooth(0.54, 0.68, fbm(x / 330 + 5, z / 330 - 9, 2, 411));
      const koj = smooth(0.15, 1.2, kopjeAt(x, z));
      q.trees = (0.00004 + 0.0011 * grove + 0.0022 * river + 0.0007 * koj + 0.0004 * smooth(80, 200, h) * (1 - smooth(320, 420, h))) * (1 - rock);
      q.rocks = (q.rocks || 0) * 2 + (kopjeAt(x, z) > 2 ? 0.004 : 0);
    }
    return q;
  };
  // umbrella acacias mostly, some baobabs (savanna-tree-data.js kinds 11-13)
  land.use.treeKind = (r) => (r < 0.72 ? 11 : r < 0.92 ? 12 : 13);
  return land;
}
