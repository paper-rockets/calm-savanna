// Savanna 2: a copy of savanna-land.js (made 2026-11-15, owner: "clone it") reshaped to match the painted picture:
// a wide, almost flat gold plain with only low, long hills far out near the coast, a few lone acacias, no kopjes.
// Used only with ?terrain=island-savanna2 (land.js and horizon-worker.js pick it). Everything inside still reports
// mode 'island-savanna2' (workers rebuild the land from this name; 'island-savanna' made trees follow the hilly savanna and float).
// savanna-land.js itself is left alone (another chat edits it).
import { MacroWorld } from './procedural/macro-world.js';
import { IslandWorld, createSandboxLand, screeAt } from './sandbox-land.js';
import { toValley, fromValley, fbm, smooth, riverDistance, riverLine, tarnDistance, tarnEdge, TARN, WATERHOLE, islandShape, ISLAND } from './valley-shape.js';

const linear = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => (v / 255) ** 2.2); };
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Target reference: reference/savanna-painted/ref-6.png
// Vibrant sunlit golden grass plain
const GOLD = linear('#dfa735'), GOLD_LIGHT = linear('#f6c94a'), GOLD_DEEP = linear('#c48922');
const GREEN_AREA = linear('#6f9a34');   // 2026-11-22: the green areas (greenAt below); clearly greener than red, valley-ground.js tells them by that
const GREENISH = linear('#8a9b3a'), RED_EARTH = linear('#b26738');
const SAND = linear('#ecd59a'), ROCK_DARK = linear('#8f7d68'), ROCK_LIGHT = linear('#c8b494');
const SCREE = linear('#a08a6c');

// Waterhole (2026-11-21, owner: it read as a grey-brown mud stain): sandy bed, pale sand rim, a slightly darker wet-mud
// ring, then green grass fading into the gold plain. Ring widths and colours: WATERHOLE in valley-shape.js, shared with
// the ground shader (valley-ground.js vgTarnBank / vgTarnGreen), which paints the same rings close up.
const WH_BED = linear(WATERHOLE.bed), WH_BED_DEEP = linear(WATERHOLE.bedDeep);   // bare lake bed (seen when the water is off)
const WH_SAND = linear(WATERHOLE.sand), WH_MUD = linear(WATERHOLE.mud);
const WH_GREEN = linear(WATERHOLE.green), WH_GREEN_DEEP = linear(WATERHOLE.greenDeep);
/** Metres across one wobble of the green ring's outer edge (savanna-grass.js uses the same, so the green blades match). */
export const WATERHOLE_WOBBLE = 70;
/** Paints the waterhole rings over colour c (linear rgb) at (x, z); returns c itself when out of reach. */
function waterholeColor(M, c, x, z) {
  const e = tarnEdge(x, z);
  if (e > WATERHOLE.greenEnd + 14) return c;
  // ragged ring edges. 2026-11-21 (owner: straight seams and blocks on the green ring): broader wobble (was 9 m and
  // 40 m). The ground points are 4-16 m apart there, so finer wobble was sampled differently on each ground ring and
  // showed as blocky patches; the close-up ragged edge comes from the ground shader (valley-ground.js vgTarnBank).
  const n1 = M.nDetail.fbm(x / 24 + 17, z / 24 - 5, 2), n2 = M.nFine.fbm(x / WATERHOLE_WOBBLE - 3, z / WATERHOLE_WOBBLE + 8, 2);
  const green = blend(WH_GREEN_DEEP, WH_GREEN, smooth(WATERHOLE.mudEnd, WATERHOLE.greenFull + 10, e));
  let col = blend(c, green, 1 - smooth(WATERHOLE.greenFull, WATERHOLE.greenEnd, e + n2 * 14));
  col = blend(col, WH_MUD, 1 - smooth(WATERHOLE.mudEnd - 2, WATERHOLE.mudEnd + 2, e + n1 * 3));
  col = blend(col, WH_SAND, 1 - smooth(WATERHOLE.sandEnd - 0.6, WATERHOLE.sandEnd + 0.6, e + n1 * 1.5));
  return blend(col, blend(WH_BED, WH_BED_DEEP, smooth(0, 25, -e)), 1 - smooth(-1.2, -0.1, e));
}

// Horizon bush line: rounded dark olive-green clumps along the horizon
const BUSH_DARK = linear('#2a401c');     // deep shadow foliage
const BUSH_MID = linear('#3a5327');      // rich dark olive green body
const BUSH_LIGHT = linear('#4d6b33');    // sunlit crown of rounded clumps

// Far mountains: low long lavender-blue mountains fading toward the sky colour
const MNT_LAVENDER = linear('#6b7da2');  // soft lavender-blue painted mountain
const MNT_LIGHT = linear('#8698bd');     // sunlit lavender slopes
const MNT_DEEP = linear('#546486');      // shadow-facing mountain body
const MNT_CREST = linear('#9bb0d6');     // distant crest fading into haze
const MOUNTAIN_TONE_SIZE = 900;          // metres across the mountains' light / dark tone patches (getSurface)

const KOPJE_CELL = 560;
const FLATTEN = 0.86;   // Savanna 2: take out valley island hills so the plain is flat out to the far range
export const SAVANNA2_START_ANGLE = 5 * Math.PI / 4;
const START_X = Math.cos(SAVANNA2_START_ANGLE), START_Z = Math.sin(SAVANNA2_START_ANGLE);

function cellHash(ix, iz, k) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(k + 977, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 0 to 1: how much the mountain range is here (outer sides of the island, clear of the river). */
export function rangeAt2(x, z) {
  const [u, v] = toValley(x, z);
  if (Math.abs(v) <= 1240) return 0;
  const side = Math.abs(v) + 520 * (fbm(u / 1500 + 3, v / 1500 - 7, 2, 301) - 0.5);
  return smooth(1500, 2400, side) * smooth(260, 520, riverDistance(x, z));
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
  return 0.5 * (mm * (75 + 115 * body)                      // massif
    + mm * m * main * main * (120 + 100 * body)       // main crests
    + mm * spur * spur * 45                           // side ridges
    - mm * drain * flank * 38);                       // drainage valleys (Savanna 2: low long hills tuned for ref-6)
}

// 2026-11-17 (owner: "it's supposed to be real 3d mountains", "make island larger if needed"): the painted ridge sheets
// (savanna-ridges.js) are off; the far mountains of the start view are now real ground. The island is stretched on the
// start side (up the valley, u below the island centre) so there is room for ranges 2.5-4.5 km out; the river-mouth
// side is unchanged, so the river and coast there stay where they were.
const STRETCH_U = 1.8, STRETCH_V = 0.6;
/** Savanna 2's island outline: the shared oval, stretched on the start side. Same units as islandShape. */
export function landShape2(x, z) {
  const [u, v] = toValley(x, z);
  if (u >= ISLAND.u) return islandShape(x, z);
  const k = smooth(ISLAND.u, -1500, u);
  const u2 = ISLAND.u + (u - ISLAND.u) / (1 + (STRETCH_U - 1) * smooth(ISLAND.u, 0, u));
  const [x2, z2] = fromValley(u2, v / (1 + STRETCH_V * k));
  return islandShape(x2, z2);
}

/** The same stretched island oval without its coastline wobble (smooth everywhere; used to space the mountain rows). */
function ovalShape2(x, z) {
  let [u, v] = toValley(x, z);
  if (u < ISLAND.u) {
    const k = smooth(ISLAND.u, -1500, u);
    v /= 1 + STRETCH_V * k;
    u = ISLAND.u + (u - ISLAND.u) / (1 + (STRETCH_U - 1) * smooth(ISLAND.u, 0, u));
  }
  return 1 - Math.hypot((u - ISLAND.u) / ISLAND.ru, v / ISLAND.rv);
}

// the one broad soft peak, a little left of the start view's centre (ref-6), about 3.9 km out
const PEAK_A = SAVANNA2_START_ANGLE - 0.13, PEAK_D = 3900;
const PEAK_X = Math.cos(PEAK_A) * PEAK_D, PEAK_Z = Math.sin(PEAK_A) * PEAK_D;

// True distance to the river's own path (u 160 m to past the mouth). valley-shape riverDistance divides by the river
// line's slope, which goes wrong where the line bends hard near its head (u about -400): it reported "near the river"
// along a straight line across the whole island, and the ranges dropped into a 70 m gash there (owner circled it).
const RIVER_PATH = [];
for (let u = 160; u <= ISLAND.mouthU + 900; u += 60) RIVER_PATH.push(fromValley(u, riverLine(u)));
// worked out once per 100 m grid corner (on first use) and blended between corners: the full path test per ground
// point made the start view drop to ~11 FPS
const RP_CELL = 100, RP_N = 240, RP_HALF = RP_N / 2, RP_GRID = new Float32Array((RP_N + 1) * (RP_N + 1)).fill(-1);
function riverPathCorner(i, j) {
  const k = j * (RP_N + 1) + i;
  let v = RP_GRID[k];
  if (v < 0) v = RP_GRID[k] = riverPathExact((i - RP_HALF) * RP_CELL, (j - RP_HALF) * RP_CELL);
  return v;
}
function riverPathDistance(x, z) {
  const gx = x / RP_CELL + RP_HALF, gz = z / RP_CELL + RP_HALF;
  if (gx < 0 || gz < 0 || gx >= RP_N || gz >= RP_N) return riverPathExact(x, z);
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const a = riverPathCorner(i, j), b = riverPathCorner(i + 1, j), c = riverPathCorner(i, j + 1), d = riverPathCorner(i + 1, j + 1);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}
function riverPathExact(x, z) {
  let best = Infinity;
  for (let i = 1; i < RIVER_PATH.length; i++) {
    const [ax, az] = RIVER_PATH[i - 1], [bx, bz] = RIVER_PATH[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const ex = x - ax - dx * t, ez = z - az - dz * t, d2 = ex * ex + ez * ez;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** 0 to 1: a ring of ranges just inside the coast ALL ROUND the island (so they hold when the camera turns), clear of
 *  the river. In the start direction it lies about 2.6-4.4 km out, on the sides about 1.8-2.9 km. */
export function farRangeAt2(x, z) {
  // quick exit on the inner island (most ground points): the coastline wobble moves f by at most ~0.14 from the smooth
  // oval and the noise below by 0.04, so past an oval value of 0.64 there can be no range (saves the full outline + noise)
  if (ovalShape2(x, z) > 0.64) return 0;
  const f = landShape2(x, z) + (fbm(x / 1700 + 5, z / 1700 - 2, 2, 401) - 0.5) * 0.08;
  if (f < 0 || f > 0.44) return 0;
  // the ranges taper down over ~1 km toward the river gap (a 300 m fade made steep walls at the range ends)
  return smooth(0.0, 0.12, f) * (1 - smooth(0.32, 0.44, f)) * smooth(250, 1300, riverPathDistance(x, z));
}

/** Height of the ranges, metres: rows of long crests running along the coast (one behind another, the inner rows
 *  lower so the outer ones show over them), crest heights rising and falling along each row, plus one broad peak in
 *  the start view. Rounded crests, gentle shapes (no needles). */
export function farRangeHeight(x, z, m) {
  if (m <= 0.002) return 0;
  // 2026-11-17 owner: "no sharp edges, or straight line". The far ground is drawn with 128-256 m between points, so every
  // shape here is kept much wider than that: rows about 1 km apart with round tops (no creased side ridges), crest heights
  // that rise and fall over 3-4 km, and no small noise. Narrower shapes came out as pointed tents with straight sides.
  const f = landShape2(x, z);
  // rows spaced by METRES from the coast (f / its slope), not by the outline number f: where the island narrows, f
  // changes fast and f-spaced rows squeezed into a 70 m deep, 100 m wide gash (owner circled it from the air)
  // measured on the SMOOTH oval (no coastline wobble), else the wobble crumples the rows into many creases
  const o = ovalShape2(x, z), e = 200, gx = (ovalShape2(x + e, z) - o) / e, gz = (ovalShape2(x, z + e) - o) / e;
  const inland = Math.max(0, o) / Math.max(Math.hypot(gx, gz), 1e-5);
  const across = inland / 1100 + (fbm(x / 3200 + 3, z / 3200 - 6, 2, 451) - 0.5) * 0.9;
  const c = 0.5 + 0.5 * Math.cos(across * 2 * Math.PI);
  const row = c * c * (3 - 2 * c);                       // flat-ish round top, soft foot
  const amp = fbm(x / 3800 - 2, z / 3800 + 7, 2, 457);
  const body = fbm(x / 3400 + 3, z / 3400 - 2, 2, 421);
  const mm = m * m * (3 - 2 * m);
  const outer = 0.75 + 0.6 * smooth(0.4, 0.12, f);
  const pd = Math.hypot(x - PEAK_X, z - PEAK_Z);
  const peak = 130 * Math.exp(-(pd * pd) / (1400 * 1400)) * (0.85 + 0.3 * body);
  return mm * (outer * (25 + 25 * body + row * (40 + 110 * amp)) + peak);
}

// 2026-11-17 owner ("we don't need grass everywhere": tall grass in patches AND bare earth patches): open ground in
// patches ~80-150 m across, where the tall 3D grass does not grow (savanna-grass.js asks this) and the ground is painted
// short dry grass, with bare red-brown earth in the middle of some. The spot you start on and the near part of the
// opening view keep their full grass (the target picture).
const SHORT_GRASS = linear('#c99d48'), BARE_EARTH = linear('#a9693c');
/** {open, bare} 0..1 at (x, z): open = no tall grass here, bare = bare earth (inside open patches only). */
export function openGroundAt2(x, z) {
  const dist = Math.hypot(x, z);
  let off = Math.atan2(z, x) - SAVANNA2_START_ANGLE; off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  const keep = Math.max(1 - smooth(120, 220, dist), (1 - smooth(0.55, 0.85, off)) * (1 - smooth(450, 800, dist)));
  let open = smooth(0.53, 0.64, fbm(x / 130 + 5, z / 130 - 9, 2, 471)) * (1 - keep);
  let bare = smooth(0.48, 0.62, fbm(x / 70 - 3, z / 70 + 11, 2, 479)) * smooth(0.35, 0.8, open);
  // settlement yards (2026-11-22, map plan: "bare earth round it"): no tall grass and bare earth inside each yard, with
  // a wobbly soft edge so it is not a drawn circle
  for (const [sx, sz, r] of SETTLEMENT_YARDS) {
    const d = Math.hypot(x - sx, z - sz);
    if (d > r + 16) continue;
    const edge = r + (fbm(x / 9 + 2, z / 9 - 4, 2, 487) - 0.5) * 10;
    const yard = 1 - smooth(edge - 6, edge + 4, d);
    open = Math.max(open, yard); bare = Math.max(bare, yard);
  }
  return { open, bare };
}
// [x, z, yard size in metres] of each settlement in savanna-settlements.js (keep the two lists the same)
// 2026-11-22 (owner: no hamlets, single huts and houses here and there): 14 lone spots
// PARKED 2026-11-22 (owner: hide the houses for now): the yards, yard shade trees and keep-clear rules are off while
// SETTLEMENT_YARDS is empty. To bring them back, set SETTLEMENT_YARDS = SETTLEMENT_YARDS_PARKED and open with &settlements=1.
const SETTLEMENT_YARDS = [];
const SETTLEMENT_YARDS_PARKED = [[-165, 445, 13], [965, 915, 16], [1370, 1210, 20], [340, -645, 13], [730, -345, 12], [1110, -500, 12], [1480, -100, 16], [-1760, 455, 13], [-1080, -75, 16], [-955, 860, 13], [-490, 1355, 12], [2165, 2785, 13], [350, -1560, 11], [2045, 890, 11]];

/** Extra height of a kopje (if any) here, and its 0..1 strength for rock and boulders. */
export function kopjeAt2(x, z) {
  const ix = Math.floor(x / KOPJE_CELL), iz = Math.floor(z / KOPJE_CELL);
  if (cellHash(ix, iz, 1) > 0.3) return 0;   // Savanna 2: a few low rock mounds (reference picture), not many
  const R = 55 + 55 * cellHash(ix, iz, 2), H = 8 + 14 * cellHash(ix, iz, 3);
  const cx = (ix + R / KOPJE_CELL + cellHash(ix, iz, 4) * (1 - 2 * R / KOPJE_CELL)) * KOPJE_CELL;
  const cz = (iz + R / KOPJE_CELL + cellHash(ix, iz, 5) * (1 - 2 * R / KOPJE_CELL)) * KOPJE_CELL;
  const dx = x - cx, dz = z - cz;
  if (dx * dx + dz * dz > R * R * 1.3) return 0;
  // keep the start, the river and the waterhole clear
  if (Math.hypot(cx, cz) < 300 || riverDistance(cx, cz) < 230 || tarnDistance(cx, cz) < 4) return 0;
  const a = Math.atan2(dz, dx), wob = 1 + 0.18 * Math.sin(a * 3 + cellHash(ix, iz, 6) * 6) + 0.08 * Math.sin(a * 7 + 1);
  const t = Math.hypot(dx, dz) / (R * wob);
  if (t >= 1) return 0;
  return H * (smooth(1, 0.5, t) * 0.85 + 0.15 * (1 - t * t));
}

export class Savanna2World extends IslandWorld {
  constructor(seed) { super(seed); this.form = { ...this.form, hills: 0.04 }; }   // Savanna 2: almost no rolling relief
  landField(x, z) { return .04 + landShape2(x, z) * .34; }   // bigger island on the start side (2026-11-17)
  // 2026-11-17 (owner circled jagged blotches on the sea): the sea floor lay only 4-10 m under the water for km round
  // the island, so from far away / high up the floor and the water flickered through each other in triangle-shaped
  // patches (the old 3.6 km haze hid it). Past the shore the floor now drops away fast; the coastline itself (h = 0) is unchanged.
  getBroadElevation(x, z) { const h = super.getBroadElevation(x, z); return h < 0 ? h * 4 - 12 * smooth(0, -3, h) : h; }
  terrainRelief(x, z, d) {
    // fade the mountains in from the coast by the smooth island outline (about 120-900 m inland), not by the
    // coast distance d, which still wobbles a little with the coves and would print that wobble into the peaks
    const base = super.terrainRelief(x, z, d), coast = landShape2(x, z), fade = smooth(0.04, 0.42, coast);
    const dist = Math.hypot(x, z);
    // gentle grass swells away from the start area so the near ground is level
    const swell = (fbm(x / 340 + 21, z / 340 - 5, 2, 353) - 0.5) * 4 * smooth(100, 250, dist);
    const flatBase = base * (1 - FLATTEN);
    // the old side ranges are OFF (2026-11-17): the ring of ranges (farRangeHeight) replaces them, and their creased
    // crests and narrow drainage valleys cut a notch and dark crease lines into the new ranges (owner: no sharp edges)
    const sideRange = 0 * rangeHeight(x, z, rangeAt2(x, z)) * fade;
    // plan step 2 (2026-11-17, ref-6): in the start direction the plain runs flat out to the painted far ranges
    // (savanna-ridges.js), so the gold hills between the bush line and the ranges are pressed down there
    let off = Math.atan2(z, x) - SAVANNA2_START_ANGLE;
    off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
    const keep = 1 - 0.9 * (1 - smooth(0.75, 1.15, off)) * smooth(250, 600, dist) * (1 - smooth(3400, 4400, dist));
    // only the hills are pressed down; the island's base height stays, so no ground drops to the water
    return flatBase + (sideRange + (kopjeAt2(x, z) + swell) * fade) * keep + farRangeHeight(x, z, farRangeAt2(x, z));
  }
  // bare rock on steep faces, on the high peaks and over the kopjes
  // Green areas, 0..1 (owner 2026-11-22: 'can we add more green areas'): a wide green belt along the river and green
  // hollows a few hundred metres across on the plain; none close to the start (the opening view stays a gold field).
  // The ground paint and the tall grass blades (savanna-grass.js) both ask this, so blades and ground turn green together.
  greenAt(x, z) {
    const river = 1 - smooth(90, 320, riverDistance(x, z));
    const hollow = smooth(0.56, 0.70, this.nHills.fbm(x / 520 - 9, z / 520 + 4, 2) * 0.5 + 0.5) * smooth(350, 650, Math.hypot(x, z));
    return Math.min(1, river * 0.9 + hollow * 0.9);
  }
  rockAt(x, z, h, slope) {
    // grass holds on gentle and middling slopes; bare rock on steep faces only
    const steep = smooth(0.9, 1.5, slope + this.nRelief.n2(x / 750 + 17, z / 750 - 8) * 0.15);
    return steep;
  }
  getSurface(x, z, h, slope, wet) {
    const s = MacroWorld.prototype.getSurface.call(this, x, z, h, slope, wet);
    if (h <= 0 || Number.isFinite(wet)) return s;
    const dist = Math.hypot(x, z);
    const m = farRangeAt2(x, z);   // old side ranges are off (terrainRelief)
    const t = this.nFine.fbm(x / 180, z / 180, 2) * 0.5 + 0.5;
    const red = smooth(0.58, 0.78, this.nHills.fbm(x / 340 + 40, z / 340 - 12, 2) * 0.5 + 0.5) * 0.55;
    const green = this.greenAt(x, z);   // was a faint river belt (0.75 within 60 .. 260 m) and faint patches (0.3)
    const flat = 1 - smooth(0.45, 0.85, slope);

    // 1. Sunlit golden grass plain
    const goldGrad = blend(GOLD, GOLD_LIGHT, t * 0.8);
    let grassBase = blend(blend(goldGrad, RED_EARTH, red * flat), GREEN_AREA, Math.min(1, green) * flat);
    // open patches: short dry grass, bare earth in the middle of some (openGroundAt2; no tall grass there)
    const og = openGroundAt2(x, z);
    grassBase = blend(blend(grassBase, SHORT_GRASS, og.open * 0.75), BARE_EARTH, og.bare * 0.95 * flat);

    // 2. Horizon bush line in rounded clumps (ref-6: dark green clumps along the horizon)
    // (2026-11-17) clumps about 250 m across: the old 8-36 m blotches broke into a checkered square on the 32 m ground
    // ring (owner circled it from the air); out at 800-2000 m only big clumps read anyway
    const n1 = this.nFine.fbm(x / 260, z / 260, 2);
    const n2 = this.nDetail.n2(x / 130 + 7, z / 130 - 11);
    const n3 = 0;
    const clumpShape = smooth(0.46, 0.68, n1 * 0.65 + n2 * 0.35 + n3 + 0.5);

    // Dense belt along the horizon / mountain base (850m - 1650m), plus scattered shrubs on the plain
    const beltDist = smooth(800, 1100, dist) * (1 - smooth(1550, 2000, dist));
    const beltFoot = smooth(0.01, 0.15, m) * (1 - smooth(0.4, 0.7, m));
    const horizonBelt = Math.max(beltDist * (1 - smooth(0.3, 0.6, m)), beltFoot);
    // (2026-11-17) the scattered shrub paint on the plain is off: its 8-18 m blotches only showed on the fine ground rings
    // near the camera, so from above they made a checkered square with straight edges round the start (owner circled it)
    // sparser, softer clumps (the big-clump belt read as heavy dark blobs from above)
    const clumpStrength = smooth(0.35, 0.95, clumpShape) * horizonBelt * 0.7;
    const bushColor = blend(blend(BUSH_DARK, BUSH_MID, t), BUSH_LIGHT, smooth(0.5, 0.85, t));

    // Blend bushes into the plain
    const plainWithBushes = blend(grassBase, bushColor, clumpStrength);

    // 3. Far mountains: lavender-blue painted rock fading toward sky color
    const mtnWeight = smooth(0.04, 0.40, m);
    // 2026-11-21 (owner: straight streaks down the mountain faces): the mountains' ground points are 64-128 m apart,
    // so the 180 m tone noise t was sampled almost at random per point and each triangle showed as its own straight-
    // edged streak. Mountains take a broad tone (patches ~1 km) that the coarse points can follow.
    const tm = m > 0 ? this.nHills.fbm(x / MOUNTAIN_TONE_SIZE + 3, z / MOUNTAIN_TONE_SIZE - 5, 2) * 0.5 + 0.5 : t;
    const mntBody = blend(MNT_DEEP, MNT_LAVENDER, tm * 0.65 + 0.2);
    const mntSun = blend(mntBody, MNT_LIGHT, smooth(0.45, 0.85, tm));
    const mntPaint = blend(mntSun, MNT_CREST, smooth(35, 60, h) * 0.85);

    // Standard rock & scree, tinted lavender-slate on the mountain range
    const steep = Math.max(s.rock, this.rockAt(x, z, h, slope) * 0.95), sc = screeAt(this, x, z, h, slope);
    const plainRock = blend(blend(ROCK_DARK, ROCK_LIGHT, t), SCREE, sc * (1 - steep));
    const mntScree = blend(MNT_DEEP, MNT_LAVENDER, 0.4);
    const rockColor = blend(plainRock, mntScree, mtnWeight);
    const rw = Math.max(steep, sc * 0.5);

    // Combine terrain layers: plain & bushes -> sandy beaches -> rock -> lavender far mountain
    const landBase = blend(plainWithBushes, SAND, s.sand);
    const landWithRock = blend(landBase, rockColor, rw);
    // 4. The waterhole: sandy bed and rim, wet mud, then a green ring into the plain (waterholeColor above)
    const finalColor = waterholeColor(this, blend(landWithRock, mntPaint, mtnWeight * (1 - clumpStrength * 0.6)), x, z);

    Object.assign(s, {
      r: finalColor[0], g: finalColor[1], b: finalColor[2],
      rock: rw, snow: 0,
      landCol: grassBase, groundCol: waterholeColor(this, landBase, x, z), sandCol: SAND, rockCol: rockColor
    });
    return s;
  }
}

// where the small tree groups stand: one spot in about a third of 260 m patches, groups ~25 m across
// 2026-11-22 (owner, giraffe target picture reference/savanna-painted/ref-7-giraffes.jpg: 'must match'): the home acacia
// stands nearer and a little less to the right, so it is about a third of the frame tall as in the picture (was 0.36, 78)
const HERO_ANGLE = 0.31, HERO_DIST = 70;   // 62 still a little big next to the picture;   // 46 was too near: the crown ran off the top and the right of the frame
const gh = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
function groveAt(x, z) {
  const C = 480, ci = Math.floor(x / C), cj = Math.floor(z / C);
  let g = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = ci + di, j = cj + dj;
    if (gh(i, j, 1) > 0.3) continue;
    const px = (i + 0.2 + 0.6 * gh(i, j, 2)) * C, pz = (j + 0.2 + 0.6 * gh(i, j, 3)) * C;
    g = Math.max(g, 1 - smooth(6, 18, Math.hypot(x - px, z - pz)));
  }
  return g;
}

// Rock outcrops and the kopje (2026-11-21, owner: no loose pebbles, a few real rock groups instead). Fixed rock entries
// (tree kind 10, painted stones: about 2 m across and 1.1 m tall at scale 1) for fixedTrees, worked out once per land
// from its height field only (no Math.random), so every worker gets the same list. The painted stone shader keeps its
// own light / shade paint and only takes the chroma of the instance tint, so the tints below are strongly warm.
const ROCK_TINTS = [[1, .72, .45], [1, .78, .52], [.94, .7, .44], [1, .68, .4], [.9, .72, .5]];
const OUTCROP_AVOID = SETTLEMENT_YARDS;   // future settlements, keep 150 m + group size clear
const KOPJE_AIM = [1300, -700];
// one rock: W metres across; wide = flatness (width / height scale); dy = extra lift (negative sinks it deeper)
function rockAt2(id, x, z, W, wide, dy) {
  const s = W / (2 * wide), c = id % ROCK_TINTS.length;
  return { x, z, kind: 10, look: id & 1, scale: s, width: wide, rot: gh(id, 3, 60) * 6.2832, dy,
    tint: ROCK_TINTS[c].map((v, k) => v * (0.94 + 0.12 * gh(id, 4 + k, 61))) };
}
function sav2Rocks(land) {
  const out = [], H = (x, z) => land.height(x, z);
  const slopeAt = (x, z, r) => { const h = H(x, z); let m = 0; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [r * .7, r * .7], [-r * .7, -r * .7]]) m = Math.max(m, Math.abs(H(x + a, z + b) - h) / r); return m; };
  const wet = (x, z, r) => land.nearWater(x, z, 8) || [[r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => land.nearWater(x + a, z + b, 4));
  // --- the kopje: the firmest, flattest ground within 150 m of its aim spot; a piled dome of 13 rocks, ~5 m high, ~28 m across
  let best = null, bestScore = Infinity;
  for (let dz = -150; dz <= 150; dz += 30) for (let dx = -150; dx <= 150; dx += 30) {
    const x = KOPJE_AIM[0] + dx, z = KOPJE_AIM[1] + dz;
    if (H(x, z) < 4 || wet(x, z, 16)) continue;
    const score = Math.max(slopeAt(x, z, 8), slopeAt(x, z, 15)) * 500 + Math.hypot(dx, dz) * 0.5;
    if (score < bestScore) { bestScore = score; best = [x, z]; }
  }
  const kx = best ? best[0] : KOPJE_AIM[0], kz = best ? best[1] : KOPJE_AIM[1];
  let id = 100;
  // W metres across, ratio = full height / width (tall boulders 0.65-0.85), top = how high its crown stands above the ground
  const at = (r, a, W, ratio, top) => out.push(rockAt2(id++, kx + Math.cos(a) * r, kz + Math.sin(a) * r, W, 0.55 / ratio, top + 0.3 - 0.85 * W / (1.1 / ratio)));
  // 16 tall boulders in tiers, one rounded hill: heart 4.0 m, foot ring 3.2-3.6 m, second tier 4.8-5.2 m, crown 5.8 m
  at(0.8, 1.0, 9, 0.65, 4.0);                                                       // the heart, the biggest (9 m across)
  for (let i = 0; i < 5; i++) at(8.5 + 1.5 * gh(i, 1, 80), i * 1.2566 + 0.4 + 0.3 * gh(i, 2, 80), 6.2 + 1.3 * gh(i, 3, 80), 0.62 + 0.06 * gh(i, 4, 80), 3.2 + 0.4 * gh(i, 5, 80));   // foot ring, leaning on the heart
  for (let i = 0; i < 4; i++) at(3.8 + 1.2 * gh(i, 1, 81), i * 1.5708 + 0.9 + 0.3 * gh(i, 2, 81), 5.5 + 1.0 * gh(i, 3, 81), 0.72 + 0.06 * gh(i, 4, 81), 4.8 + 0.4 * gh(i, 5, 81));   // second tier, sitting on the heart and ring
  at(1.2, 3.8, 5.5, 0.85, 5.8);                                                     // the crown
  for (let i = 0; i < 3; i++) at(6.3 + 0.8 * gh(i, 1, 82), i * 2.0944 + 1.3, 3.6 + 0.6 * gh(i, 3, 82), 0.8, 3.0);   // side stones between the ring rocks
  at(12.5, 0.2, 2.8, 0.7, 0.9); at(11.8, 3.9, 2.4, 0.7, 0.8);                      // half-sunk rubble at the foot
  // --- ordinary outcrops: 4 to 9 rocks of different sizes, 8 to 20 m across
  const cands = { foot: [], rise: [], river: [] }, C = 300, P = 6000;
  for (let j = -P / C; j < P / C; j++) for (let i = -P / C; i < P / C; i++) {
    const x = (i + 0.15 + 0.7 * gh(i, j, 90)) * C, z = (j + 0.15 + 0.7 * gh(i, j, 91)) * C;
    if (landShape2(x, z) < 0.06) continue;
    if (Math.hypot(x, z) < 330 || Math.hypot(x - 219, z - 355) < 230 || Math.hypot(x - kx, z - kz) < 350) continue;
    if (OUTCROP_AVOID.some(([a, b]) => Math.hypot(x - a, z - b) < 70)) continue;
    const h = H(x, z);
    if (h < 6 || wet(x, z, 12) || slopeAt(x, z, 8) > 0.22) continue;
    const key = gh(i, j, 92), m = farRangeAt2(x, z), rd = riverDistance(x, z);
    if (m > 0.05 && m < 0.35) cands.foot.push([key, x, z]);
    else if (m < 0.05 && rd > 35 && rd < 130) cands.river.push([key, x, z]);
    else {
      let ring = 0; for (let k = 0; k < 8; k++) ring += H(x + Math.cos(k * 0.7854) * 90, z + Math.sin(k * 0.7854) * 90);
      if (h - ring / 8 > 1.2 && m < 0.05) cands.rise.push([key, x, z]);
    }
  }
  const picked = [];
  for (const [kind, quota] of [['foot', 5], ['rise', 4], ['river', 3]]) {
    let got = 0;
    for (const [, x, z] of cands[kind].sort((a, b) => a[0] - b[0])) {
      if (got >= quota) break;
      if (picked.some(([a, b]) => Math.hypot(x - a, z - b) < 600)) continue;
      picked.push([x, z]); got++;
    }
  }
  picked.forEach(([cx, cz], g) => {
    const n = 4 + Math.floor(gh(g, 1, 70) * 6), R = 4 + 6 * gh(g, 2, 70), A = gh(g, 3, 70) * 6.2832;
    for (let k = 0; k < n; k++) {
      const u = gh(g, 10 + k, 71), v = gh(g, 30 + k, 71);
      const W = k === 0 ? 3.6 + 2.4 * u : k === 1 ? 2.8 + 1.8 * u : 0.9 + 1.7 * u * u;
      const r = k === 0 ? R * 0.15 * v : k === 1 ? R * (0.35 + 0.2 * v) : R * (0.35 + 0.65 * v), a = A + k * 2.4 + v * 1.2;
      // boulders, not slabs: big stones are 0.65-0.8 as tall as wide, small ones 0.55-0.75; each stands 0.8 of its height
      // above the grass, or half of it when half sunk
      const ratio = (k < 2 ? 0.65 + 0.15 * gh(g, 50 + k, 71) : 0.55 + 0.2 * gh(g, 50 + k, 71)), wide = 0.55 / ratio, s = W / (2 * wide), top = W * ratio * (k > 1 && u < 0.45 ? 0.5 : 0.8);
      out.push(rockAt2(200 + g * 10 + k, cx + Math.cos(a) * r, cz + Math.sin(a) * r, W, wide, top + 0.3 - 0.85 * s));
    }
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Tree and bush placement for the whole map (2026-11-22, owner: "finish all of the placement"; SAVANNA-MAP-PLAN.md).
// Fixed entries skip all the game's own water / slope checks, so every spot is checked here (ok()). Worked out once per
// land from the height field and the hash gh() only, so every worker gets the same list.
// Compass assumption: the start view looks north-west and runs towards negative x and negative z, so NORTH = negative z,
// EAST = positive x, SOUTH = positive z, WEST = negative x. Angles below are atan2(dz, dx): -90 = north, 0 = east, 90 = south.
const PL = {
  startClear: 140, siteClear: 26, minH: 4, maxSlope: 0.25,      // metres: no new tree near the start; clear round building sites; min ground height; max rise per metre over 10 m
  treeGap: 12, bushGap: 3, rockGap: 6.5, bushRockGap: 4, tarnGap: 10,   // metres: tree to tree, bush to trunk, tree / bush to a rock centre, past the green ring
  riseClear: 80,                                                   // no tree or bush within this of the baobab rise (except its own bushes)
  maxAcacias: 130, maxBushes: 220,                                 // budget for everything this function adds
};
const PL_SITES = SETTLEMENT_YARDS;   // planned building sites; the lodge 250 m west of the waterhole is added in the function
function sav2Placement(land, base, rocks) {
  const out = [], T = [], B = [], BAO = [], H = (x, z) => land.height(x, z);
  let nA = 0, nB = 0, fam = 0;
  for (const e of base) (e.kind === 5 ? B : T).push([e.x, e.z]);
  const sites = PL_SITES.concat([[TARN.at[0] - 250, TARN.at[1]]]);
  const slopeAt = (x, z, r) => { const h = H(x, z); let m = 0; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) m = Math.max(m, Math.abs(H(x + a, z + b) - h) / r); return m; };
  const wet = (x, z) => land.nearWater(x, z, 8) || [[10, 0], [-10, 0], [0, 10], [0, -10]].some(([a, b]) => land.nearWater(x + a, z + b, 4));
  // river bank: how wide the water is (measured once, sideways from three points on the river path), then distance to the bank
  let halfW = 0;
  for (const i of [20, 40, 60]) {
    const [px, pz] = RIVER_PATH[i], [qx, qz] = RIVER_PATH[i + 1], L = Math.hypot(qx - px, qz - pz) || 1, nx = -(qz - pz) / L, nz = (qx - px) / L;
    let w = 0; for (let d = 2; d <= 60; d += 2) { if (!land.nearWater(px + nx * d, pz + nz * d, 1)) { w = d; break; } }
    halfW = Math.max(halfW, w);
  }
  if (!(halfW > 0)) halfW = 15;
  const bankAt = (x, z) => riverPathExact(x, z) - halfW;
  // is this spot fine for a tree (o.bush false) or a bush (o.bush true)? o.bank = min metres from the bank, o.rise = bush of the baobab rise
  const ok = (x, z, o = {}) => {
    if (landShape2(x, z) < 0.06 || Math.hypot(x, z) < PL.startClear) return false;
    if (sites.some(([a, b]) => Math.hypot(x - a, z - b) < PL.siteClear)) return false;
    if (Math.hypot(x - 1742, z - 2145) < 75) return false;   // 2026-11-22, owner: River pool hippos view: nothing fixed within 75 m of the pool
    if (tarnEdge(x, z) < WATERHOLE.greenEnd + PL.tarnGap) return false;
    if (!o.rise && BAO.some(([a, b]) => Math.hypot(x - a, z - b) < PL.riseClear)) return false;
    if (rocks.some((r) => Math.hypot(x - r.x, z - r.z) < (o.bush ? PL.bushRockGap : PL.rockGap))) return false;
    if (T.some(([a, b]) => Math.hypot(x - a, z - b) < (o.bush ? PL.bushGap : PL.treeGap))) return false;
    if (!o.bush && B.some(([a, b]) => Math.hypot(x - a, z - b) < PL.bushGap)) return false;
    if (bankAt(x, z) < (o.bank ?? 10)) return false;
    if (!(H(x, z) > PL.minH) || slopeAt(x, z, 10) > PL.maxSlope || wet(x, z)) return false;
    return true;
  };
  const addTree = (x, z, kind, look, scale, rot) => {
    if (nA >= PL.maxAcacias) return false;
    if (kind === 11) nA++;
    T.push([x, z]); out.push({ x, z, kind, look, scale, rot }); return true;
  };
  const addBush = (x, z, k, scale) => {
    if (nB >= PL.maxBushes) return false;
    nB++; B.push([x, z]);
    out.push({ x, z, kind: 5, look: k & 1, scale: scale ?? 1.15 + .6 * gh(k, 340, 9), width: 1.15 + .25 * gh(k, 341, 9), rot: gh(k, 342, 9) * 6.28, tint: [0.72, 0.76, 0.66] });
    return true;
  };
  // One family at a checked spot: one big acacia (scale 1.2 to 1.35), 1 to 2 small ones 12 to 22 m off (0.7 to 0.9),
  // 3 to 5 bushes 3.5 to 10 m from the big one. Returns false (and adds nothing) when the big tree's spot is not fine.
  const family = (x, z, o = {}) => {
    if (nA >= PL.maxAcacias || !ok(x, z, o)) return false;
    const g = fam++ + 500;
    addTree(x, z, 11, g & 1, 1.2 + .15 * gh(g, 301, 9), gh(g, 302, 9) * 6.28);
    const ns = o.small ?? (gh(g, 303, 9) > .45 ? 2 : 1);
    for (let s = 0; s < ns; s++) for (let t = 0; t < 4; t++) {
      const a = gh(g, 304 + s * 5 + t, 9) * 6.28, d = 12 + 10 * gh(g, 320 + s * 5 + t, 9), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      if (!ok(sx, sz, o)) continue;
      addTree(sx, sz, 11, (g + s + 1) & 1, .7 + .2 * gh(g, 350 + s, 9), gh(g, 360 + s, 9) * 6.28); break;
    }
    const nb = o.bushes ?? 3 + Math.floor(gh(g, 370, 9) * 3);
    for (let b = 0, got = 0; b < nb * 3 && got < nb; b++) {
      const a = gh(g * 7 + b, 371, 9) * 6.28, d = 3.5 + 6.5 * gh(g * 7 + b, 372, 9), bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
      if (ok(bx, bz, { bush: true, bank: o.bank })) { addBush(bx, bz, g * 7 + b); got++; }
    }
    return true;
  };

  // --- Rule 4: baobab rise. Exactly three baobabs on the highest ground within 120 m of RISE, 25 to 45 m apart, clear grass
  // round them (nothing else within PL.riseClear), 3 or 4 bushes lower down. Done first so the other rules keep away.
  // Tune: RISE.at, RISE.radius, RISE.scales, RISE.bushes.
  const RISE = { at: [-1500, -300], radius: 120, step: 12, scales: [1.25, 1.1, 1.0], bushes: 4 };
  {
    const cand = [];
    for (let dz = -RISE.radius; dz <= RISE.radius; dz += RISE.step) for (let dx = -RISE.radius; dx <= RISE.radius; dx += RISE.step) {
      if (Math.hypot(dx, dz) > RISE.radius) continue;
      const x = RISE.at[0] + dx, z = RISE.at[1] + dz;
      if (ok(x, z, { bank: 30 })) cand.push([x, z, H(x, z)]);
    }
    cand.sort((a, b) => b[2] - a[2]);
    const pick = [];
    for (const c of cand) {
      if (pick.length >= 3) break;
      if (pick.every((p) => { const d = Math.hypot(c[0] - p[0], c[1] - p[1]); return d >= 25 && d <= 45; })) pick.push(c);
    }
    pick.forEach(([x, z], i) => addTree(x, z, i === 1 ? 13 : 12, i === 2 ? 1 : i & 1, RISE.scales[i], gh(i, 380, 9) * 6.28));
    if (pick.length) {
      const cx = pick.reduce((s, p) => s + p[0], 0) / pick.length, cz = pick.reduce((s, p) => s + p[1], 0) / pick.length, top = Math.min(...pick.map((p) => p[2]));
      pick.forEach(([x, z]) => BAO.push([x, z]));
      for (let k = 0, got = 0; k < 60 && got < RISE.bushes; k++) {
        const a = gh(k, 381, 9) * 6.28, d = 45 + 65 * gh(k, 382, 9), bx = cx + Math.cos(a) * d, bz = cz + Math.sin(a) * d;
        if (H(bx, bz) < top - 0.5 && ok(bx, bz, { bush: true, rise: true })) { addBush(bx, bz, 900 + k); got++; }
      }
    }
  }

  // --- Rule 5: kopje. One acacia just outside the rubble of the rock pile, and 2 or 3 bushes at the foot of each rock
  // outcrop group. The kopje centre is the middle of the first 16 rocks sav2Rocks returns; outcrop groups follow in order,
  // sized with the same formula sav2Rocks uses (4 + floor(gh(g, 1, 70) * 6) rocks). Tune: KOP.treeDist, KOP.bushDist.
  const KOP = { rocks: 16, treeDist: [17, 21, 25], bushDist: [9, 14], bushes: [2, 3] };
  if (rocks.length >= KOP.rocks) {
    const kx = rocks.slice(0, KOP.rocks).reduce((s, r) => s + r.x, 0) / KOP.rocks, kz = rocks.slice(0, KOP.rocks).reduce((s, r) => s + r.z, 0) / KOP.rocks;
    done: for (const d of KOP.treeDist) for (let k = 0; k < 12; k++) {
      const a = k * 0.5236 + 0.4, x = kx + Math.cos(a) * d, z = kz + Math.sin(a) * d;
      if (ok(x, z)) { addTree(x, z, 11, 0, 1.2, gh(k, 383, 9) * 6.28); break done; }
    }
    for (let idx = KOP.rocks, g = 0; idx < rocks.length; g++) {
      const n = 4 + Math.floor(gh(g, 1, 70) * 6), c = rocks[idx];
      idx += n;
      const want = KOP.bushes[0] + Math.floor(gh(g, 384, 9) * (KOP.bushes[1] - KOP.bushes[0] + 1));
      for (let k = 0, got = 0; k < 24 && got < want; k++) {
        const a = gh(g * 31 + k, 385, 9) * 6.28, d = KOP.bushDist[0] + (KOP.bushDist[1] - KOP.bushDist[0]) * gh(g * 31 + k, 386, 9), bx = c.x + Math.cos(a) * d, bz = c.z + Math.sin(a) * d;
        if (ok(bx, bz, { bush: true })) { addBush(bx, bz, 1000 + g * 31 + k); got++; }
      }
    }
  }

  // --- Rule 1: waterhole crescent. 5 small families (about 8 to 12 trees) on the NORTH and EAST side only, 20 to 70 m
  // past the green ring. South and west stay open for the herds. Tune: WH.from / WH.to (degrees), WH.count, WH.off.
  const WH = { from: -110, to: 25, count: 5, off: [20, 70] };
  for (let g = 0; g < WH.count; g++) {
    for (let t = 0; t < 5; t++) {
      const deg = WH.from + (WH.to - WH.from) * (g + .5) / WH.count + (gh(g, 390, 9) - .5) * 10 + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 5;
      const ang = deg * Math.PI / 180, want = WATERHOLE.greenEnd + WH.off[0] + (WH.off[1] - WH.off[0]) * gh(g, 391 + t, 9);
      let r = 40; while (r < 320 && tarnEdge(TARN.at[0] + Math.cos(ang) * r, TARN.at[1] + Math.sin(ang) * r) < want) r += 4;
      if (family(TARN.at[0] + Math.cos(ang) * r, TARN.at[1] + Math.sin(ang) * r, { small: 1, bushes: 3 })) break;
    }
  }

  // --- Rule 3: river bend grove near GROVE.at. The thickest trees on the map: 16 acacias in a loose clump about 160 m
  // across, a 25 m clearing in the middle for giraffes, bushes round its edge. Tune: GROVE.* numbers.
  const GROVE = { at: [500, 1060], trees: 16, radius: 80, clearing: 12.5, bushes: 8, tries: 700 };
  {
    let placed = 0;
    for (let k = 0; k < GROVE.tries && placed < GROVE.trees; k++) {
      const a = gh(k, 400, 9) * 6.28, d = GROVE.clearing + 2 + (GROVE.radius - GROVE.clearing - 2) * Math.sqrt(gh(k, 401, 9));
      const x = GROVE.at[0] + Math.cos(a) * d, z = GROVE.at[1] + Math.sin(a) * d;
      if (ok(x, z, { bank: 12 }) && addTree(x, z, 11, placed & 1, placed === 0 ? 1.3 : .75 + .25 * gh(k, 402, 9), gh(k, 403, 9) * 6.28)) placed++;
    }
    for (let k = 0, got = 0; k < 80 && got < GROVE.bushes; k++) {
      const a = gh(k, 404, 9) * 6.28, d = GROVE.radius + 5 + 20 * gh(k, 405, 9), bx = GROVE.at[0] + Math.cos(a) * d, bz = GROVE.at[1] + Math.sin(a) * d;
      if (ok(bx, bz, { bush: true, bank: 12 })) { addBush(bx, bz, 1200 + k); got++; }
    }
  }

  // --- Rule 2: river belt. Walk down the river path; a broken line of families 20 to 60 m from the banks (the bank is the
  // water's edge, halfW out from the path), thick on the outside of bends, thin inside. Each 350 to 420 m of belt is
  // followed by a 150 to 300 m gap, so animals and the camera reach the water. Capped at BELT.maxFamilies.
  // Tune: BELT.* numbers.
  const BELT = { maxFamilies: 45, slot: 110, belt: [350, 70], gap: [150, 150], first: 200, bank: [20, 40], outer: 0.85, inner: 0.35, skipGrove: 220 };
  {
    const seg = []; let total = 0;   // [start arc length, x, z, tangent x, tangent z] per path point
    for (let i = 0; i < RIVER_PATH.length - 1; i++) {
      const [ax, az] = RIVER_PATH[i], [bx, bz] = RIVER_PATH[i + 1], L = Math.hypot(bx - ax, bz - az) || 1;
      seg.push([total, ax, az, (bx - ax) / L, (bz - az) / L, L]); total += L;
    }
    const win = []; for (let p = BELT.first, w = 0; p < total; w++) { const b = BELT.belt[0] + BELT.belt[1] * gh(w, 410, 9); win.push([p, p + b]); p += b + BELT.gap[0] + BELT.gap[1] * gh(w, 411, 9); }
    let used = 0;
    for (let s = BELT.first, k = 0; s < total && used < BELT.maxFamilies; s += BELT.slot, k++) {
      if (!win.some(([a, b]) => s >= a && s <= b)) continue;
      const i = Math.max(0, seg.findIndex((q) => s < q[0] + q[5])), q = seg[i], f = s - q[0];
      const px = q[1] + q[3] * f, pz = q[2] + q[4] * f, nx = -q[4], nz = q[3];
      if (Math.hypot(px - GROVE.at[0], pz - GROVE.at[1]) < BELT.skipGrove) continue;
      const q0 = seg[Math.max(0, i - 3)], q1 = seg[Math.min(seg.length - 1, i + 3)];
      const turn = q0[3] * q1[4] - q0[4] * q1[3], outside = turn > 0 ? -1 : 1;   // turning towards +normal means the outside is on the -normal side
      for (const side of [-1, 1]) {
        if (used >= BELT.maxFamilies) break;
        if (gh(k, side + 12, 412) > (side === outside ? BELT.outer : BELT.inner)) continue;
        const d = halfW + BELT.bank[0] + BELT.bank[1] * gh(k, side + 12, 413), al = (gh(k, side + 12, 414) - .5) * 50;
        if (family(px + nx * side * d + q[3] * al, pz + nz * side * d + q[4] * al, { bank: BELT.bank[0] })) used++;
      }
    }
  }
  return out;
}

export function createSavanna2Land(seed) {
  const land = createSandboxLand(seed, new Savanna2World(seed), { mode: 'island-savanna2', noFields: true, grass: '#c9a24a' });
  land.fieldsNear = () => false;
  // Waterhole (2026-11-21): the sharp near ground picture round the pond (near-atlas-data.js) is painted from
  // land.surface, which gave the bed the game's dark teal lake-bed colour and the shore a grey-brown mud band
  // (stream-land.js LAKE_MUD / LAKE_WET), while our ground (our-ground-paint.js) uses the plain colour rule. Round the
  // pond the colour now comes from that same rule (waterhole rings included), so the near picture, the ground and the
  // far view agree. Only the colour changes; the other fields (sand, rock, ...) stay as before.
  const surface = land.surface;
  land.surface = (x, z, h, slope, wet) => {
    const s = surface(x, z, h, slope, wet);
    if (tarnEdge(x, z) < WATERHOLE.greenEnd + 14) {
      const q = land.macro.getSurface(x, z, h ?? land.height(x, z), slope ?? 0.1, NaN);
      s.r = q.r; s.g = q.g; s.b = q.b;
    }
    return s;
  };
  // No roads on Savanna painted (2026-11-17, owner circled the thin straight lines from the air: "no straight line"):
  // the region generator's village roads showed as thin strips across the open plain and over the mountains.
  // The workers build their land with this same function, so the ground pieces get no road strips either.
  Object.assign(land.roads, { lines: [], linesNear: () => [], near: () => null, piecesIn: () => { land.roads.lines = []; return new Map(); } });
  // open savanna: lone trees everywhere on the grass, a thicker belt along the river, a few up the mountain sides
  const at = land.use.at;
  land.use.at = (x, z, h, slope) => {
    const q = at(x, z, h, slope);
    if (q.kind === 1 || q.kind === 2) {
      q.kind = 1;
      const river = 1 - smooth(50, 160, riverDistance(x, z));
      const rock = land.macro.rockAt(x, z, h, slope);
      // owner 2026-11-16 "there's too many trees" + target picture (one lone acacia in open grass): very few lone trees,
      // small groups of 2-3 in about one of three 480 m patches (thinned again the same day: still "too many trees"), a thin river belt; the start view is kept open except
      // for the one big acacia placed in it (fixedTrees below)
      const grove = groveAt(x, z);
      // 2026-11-17 owner: "it's supposed to be a FULL savanna now that we worked out the rest": acacias and baobabs
      // scattered everywhere (about one per 1.5 ha, in loose drifts), the groves, a river belt, trees up the lower
      // mountain slopes, and lots of 3D bush clumps in patches. Only the near part of the opening view stays open
      // (the picture: open grass, hero acacia, bush line), so the start still matches the target.
      const dist = Math.hypot(x, z);
      let off = Math.atan2(z, x) - SAVANNA2_START_ANGLE; off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      const open = 1 - (1 - smooth(0.55, 0.85, off)) * (1 - smooth(450, 900, dist));   // 0 in the start view's near field
      const near = smooth(140, 260, dist);                                             // keep the spot you stand on clear
      const drift = smooth(0.35, 0.7, fbm(x / 700 + 13, z / 700 - 4, 2, 461));         // loose drifts of trees
      // owner, same day: "DON'T ADD TOO MANY TREES. ADD SOME BUSHES, HERE AND THERE": tree drifts cut to a third
      // 2026-11-22 (owner: "finish all of the placement", rule 6): foothill woodland. The foothill term was 0.00003 over
      // ground 80 to 200 m (fading out 320 to 420); now 0.00012 over ground 50 to 90 m up, fading out 180 to 300 m, so a
      // band of trees frames the long views. Tune: the 0.00012, and the two smooth() ranges. The plain (low ground) is unchanged.
      const trees = (0.00001 + 0.00004 * drift + 0.0045 * grove + 0.00006 * river + 0.00012 * smooth(50, 90, h) * (1 - smooth(180, 300, h))) * (1 - rock);
      const bushPatch = smooth(0.5, 0.75, fbm(x / 160 - 7, z / 160 + 3, 2, 467));      // bush clumps here and there, in loose patches
      // (about 60 per km2: more made the start take ~16 s longer to load)
      const bushes = (0.00001 + 0.00018 * bushPatch) * (1 - rock) * (1 - smooth(260, 380, h));
      let yardClear = 1;   // 2026-11-22: no random tree or bush inside a house yard
      for (const [sx, sz, r] of SETTLEMENT_YARDS) yardClear = Math.min(yardClear, smooth(r + 2, r + 12, Math.hypot(x - sx, z - sz)));
      q.trees = (trees + bushes) * open * near * yardClear;
      q.bush = bushes / Math.max(1e-9, trees + bushes);
      // 2026-11-21 (owner: pale pebbles sprinkled all over the plain read as litter): the loose scatter is cut to a
      // twentieth (was doubled); real rock outcrops and the kopje are placed instead (sav2Rocks below, fixedTrees)
      q.rocks = (q.rocks || 0) * 0.05 + (kopjeAt2(x, z) > 2 ? 0.001 : 0);
    }
    return q;
  };
  // The opening view has one umbrella acacia to the right, with a loose row of bushes behind it.
  let hero = null, allFixed = null;
  land.use.fixedTrees = () => {
    if (!hero) {
      const a = SAVANNA2_START_ANGLE + HERO_ANGLE;
      hero = [{ x: Math.cos(a) * HERO_DIST, z: Math.sin(a) * HERO_DIST, kind: 11, look: 0, scale: 1.05, rot: 0.6 }];
      // Seven separate thickets of bushes (uneven sizes, grass gaps, each a few metres nearer or further) across the far side.
      // 2026-11-22 (owner circled the far bush line: "fix the bush, connect it"): the seven thickets had grass gaps of 23 to
      // 37 m between them, so the far line was broken into dashes. Now the seven pieces touch (no gaps, same total span) and
      // hold about 40 percent more bushes, so it is one unbroken hedge. Was cW [16, 12, 16, 13, 16, 11, 16],
      // cG [16, 10, 16, 13, 16, 12], cN [10, 8, 11, 8, 10, 7, 11].
      const cW = [26, 25, 27, 26, 27, 25, 27], cG = [0, 0, 0, 0, 0, 0];
      const cD = [8, 10, 7, 9, 6, 10, 8], cShift = [-5, 3, -7, 6, -3, 7, -4], cN = [13, 12, 14, 12, 14, 11, 14];
      const HEDGE = 2.3;
      let cStart = -92, bi = 0;
      for (let c = 0; c < 7; c++) {
        const mid = cStart + cW[c] / 2;
        for (let j = 0; j < cN[c]; j++, bi++) {
          const side = (cStart + cW[c] * ((j + .15 + .7 * gh(bi, 7, 5)) / cN[c])) * HEDGE;
          const dOff = (gh(bi, 9, 5) - .5) * cD[c];
          const curve = 3.4 * Math.sin(mid / 24) + 1.8 * Math.sin(mid / 8 + .6);
          // 2026-11-22 ('must match' the giraffe target: 'bushes diff'): the seven thickets stood 104 m off and read as big
          // bush mounds across the middle of the view; the picture has one thin low dark hedge far off under the hills.
          // Same bushes, 2.3 times further and 2.3 times wider apart (HEDGE), each a little wider so the line closes up.
          const depth = (104 + curve + Math.abs(mid) * .075 + cShift[c] + dOff) * HEDGE;
          const edge = Math.min(1, Math.hypot((side / HEDGE - mid) / (cW[c] / 2), dOff / (cD[c] / 2)));
          hero.push({ x: START_X * depth - START_Z * side, z: START_Z * depth + START_X * side,
            kind: 5, look: bi & 1, scale: 1.42 + .80 * (.4 * gh(bi, 3, 5) + .6 * (1 - edge)), width: 1.9 + .4 * gh(bi, 4, 7),   /* owner 2026-11-22 "improve bush shapes": was scale 1.03 + .58, width 1.73 + .39 = wide flat mats; same ground cover, about 40 percent taller */
            rot: gh(bi, 4, 5) * 6.28, tint: [0.78, 0.82, 0.72] });
        }
        cStart += cW[c] + (cG[c] || 0);
      }
      // Thicket at the acacia's foot, running off to its right (owner 2026-11-17 circled it in ref-6: "add some bushes
      // there"). Same bush clumps, a little taller; at or just behind the trunk (depth ~73 m, side ~27 m) so it still shows.
      const heroDepth = HERO_DIST * Math.cos(HERO_ANGLE), heroSide = HERO_DIST * Math.sin(HERO_ANGLE);
      // 2026-11-22 (owner circled the right side: "connect it", "right side fix the view"): this thicket stopped 26 m right
      // of the trunk on one tall pointed bush, with bare bright ground between it and the far hedge. It now carries on to the
      // right and back, all the way to the far hedge (44 bushes; the first 18 are where they were), so the acacia's bushes and
      // the hedge are one connected line and the right edge of the view is closed by bushes. The far ones are not shrunk
      // (distance does that); the old taper only made the last near bush a point.
      for (let i = 0; i < 44; i++) {
        const near = i < 18, t = near ? i / 17 : 1 + (i - 17) / 26;   // t 0..1 = the old thicket, 1..2 = the new run back to the hedge
        const run = Math.max(0, t - 1);
        const side = heroSide + 2.5 + Math.min(t, 1) * 26 + run * 95 + (gh(i, 11, 5) - .5) * (1.6 + 6 * run);
        const depth = heroDepth + 9 + Math.min(t, 1) * 6 + run * 150 + (gh(i, 12, 5) - .5) * (3 + 8 * run) + (i % 3 === 0 ? 2.5 : 0);
        hero.push({ x: START_X * depth - START_Z * side, z: START_Z * depth + START_X * side,
          kind: 5, look: i & 1, scale: (2.0 + 0.9 * gh(i, 13, 5)) * (1 - .25 * Math.min(t, 1)), width: 1.25 + .3 * gh(i, 14, 7) + .5 * Math.min(1, run * 3),
          rot: gh(i, 15, 5) * 6.28, tint: [0.6, 0.64, 0.56] });
      }
      // Tree families on the plain behind the opening view (owner 2026-11-22: from the air the plain "feels empty"; the
      // random trees are kept out of this cone until 450 m). SAVANNA-MAP-PLAN.md "families, not singles": one big acacia,
      // one or two smaller ones 12 to 22 m off, a few bushes at their feet. [depth, side] in metres along and across the
      // opening view. Acacias only (a baobab costs 8 to 10 thousand triangles). Skipped where the ground is wet or steep.
      // 2026-11-22 ('must match' the giraffe target: 'extra trees'): the picture has ONE acacia and open field, so the ten
      // families are out of the opening view. They were [[175, 150], [200, -135], [255, 55], [310, -40], [335, 185],
      // [390, -200], [435, 95], [485, -85], [545, 215], [600, 10]].
      const FAMILIES = [];
      FAMILIES.forEach(([depth, side], g) => {
        const fx = START_X * depth - START_Z * side, fz = START_Z * depth + START_X * side;
        const hgt = land.height(fx, fz);
        if (!(hgt > 3) || land.nearWater?.(fx, fz, 10) || Math.abs(land.height(fx + 10, fz) - hgt) > 2.5 || Math.abs(land.height(fx, fz + 10) - hgt) > 2.5) return;
        hero.push({ x: fx, z: fz, kind: 11, look: g & 1, scale: 1.12 + .22 * gh(g, 21, 5), rot: gh(g, 22, 5) * 6.28 });
        const small = 1 + (gh(g, 23, 5) > .45 ? 1 : 0);
        for (let s = 0; s < small; s++) {
          const a2 = gh(g, 24 + s, 5) * 6.28, d2 = 12 + 10 * gh(g, 26 + s, 5);
          hero.push({ x: fx + Math.cos(a2) * d2, z: fz + Math.sin(a2) * d2, kind: 11, look: (g + s + 1) & 1, scale: .7 + .2 * gh(g, 28 + s, 5), rot: gh(g, 30 + s, 5) * 6.28 });
        }
        const nb = 3 + Math.floor(gh(g, 32, 5) * 3);
        for (let b = 0; b < nb; b++) {
          const a3 = gh(g * 7 + b, 33, 5) * 6.28, d3 = 3.5 + 6.5 * gh(g * 7 + b, 34, 5);
          hero.push({ x: fx + Math.cos(a3) * d3, z: fz + Math.sin(a3) * d3, kind: 5, look: b & 1, scale: 1.15 + .6 * gh(g * 7 + b, 35, 5),
            width: 1.15 + .22 * gh(g * 7 + b, 36, 7), rot: gh(g * 7 + b, 37, 5) * 6.28, tint: [0.72, 0.76, 0.66] });
        }
      });
      // One shade acacia at the edge of each house yard (2026-11-22, map plan: "each with one or two shade trees").
      SETTLEMENT_YARDS.forEach(([sx, sz, r], i) => {
        const a4 = gh(i, 41, 5) * 6.28, tx = sx + Math.cos(a4) * (r + 3), tz = sz + Math.sin(a4) * (r + 3);
        if (!(land.height(tx, tz) > 3) || land.nearWater?.(tx, tz, 10)) return;
        hero.push({ x: tx, z: tz, kind: 11, look: i & 1, scale: 1.0 + .2 * gh(i, 42, 5), rot: gh(i, 43, 5) * 6.28 });
      });
    }
    if (!allFixed) { const rocks = sav2Rocks(land); allFixed = hero.concat(sav2Placement(land, hero, rocks), rocks); }
    return allFixed;
  };
  // umbrella acacias mostly, a few baobabs (savanna-tree-data.js kinds 11-13)
  // 2026-11-22 (owner: "finish all of the placement", rule 7): was 72 / 20 / 8 percent; baobabs are rare and cost
  // 8 to 10 thousand triangles each. Tune the two cut-offs: below 0.90 acacia, below 0.97 kind 12, the rest kind 13.
  land.use.treeKind = (r) => (r < 0.90 ? 11 : r < 0.97 ? 12 : 13);
  return land;
}
