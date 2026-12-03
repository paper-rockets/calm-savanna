// The valley, as plain functions of (x, z) in metres. Copied from the owner's Painted valley
// (E:\Z Current Projects\painted-valley\src\valley\world.js, land(), tarn, river, fields, forest) and fitted
// to the game: no imports, no state, so the chunk workers compute exactly the same ground as the main thread.
// Start of the valley = world (0, 0); it runs down HERO towards the sea. u = metres down the valley,
// v = metres to the right of its line.

export const HERO = [0.6, 0.8];
const [DX, DZ] = HERO;
export const toValley = (x, z) => [x * DX + z * DZ, -x * DZ + z * DX];
export const fromValley = (u, v) => [u * DX - v * DZ, u * DZ + v * DX];

/** Where the village's rise is, and the tarn (game version 1.5x the walk-sized original). */
export const VILLAGE = [740, -210];
export const TARN = { u: 415, v: 38, rx: 69, rz: 40 };
TARN.at = fromValley(TARN.u, TARN.v);
/** Savanna 2 waterhole rings (2026-11-21), metres from the water's edge: pale sand to sandEnd, wet mud to mudEnd, green
 *  grass full out to greenFull, fading into the gold plain by greenEnd. The ground paint (savanna2-land.js), the ground
 *  shader (valley-ground.js) and the tall grass (savanna-grass.js) all read these, so the rings line up. */
export const WATERHOLE = { sandEnd: 2.6, mudEnd: 8, greenFull: 20, greenEnd: 55,
  // colours (sRGB): bare bed (shallow / deep), pale sand rim, wet mud, green ring (by the mud / further out)
  bed: '#d2b985', bedDeep: '#bfa97c', sand: '#f1e0b0', mud: '#94754d', greenDeep: '#6a9a34', green: '#86ab3e' };
/** Metres from the tarn's water edge, negative in the water. The game's lake shore is where tarnDistance = 1
 *  (sandbox-land.js), and tarnDistance grows in step with the distance along each direction from the middle. */
export function tarnEdge(x, z) {
  const t = tarnDistance(x, z), raw = Math.hypot(x - TARN.at[0], z - TARN.at[1]);
  return t > 1e-6 ? raw - raw / t : -1e3;
}
/** The island in valley terms: an oval round the valley, coast about this far out. */
export const ISLAND = { u: 800, ru: 3300, rv: 2500, mouthU: 4000 };

function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
/** 0 to 1, mostly near 0.5. */
export function fbm(x, z, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x, z, seed + o * 17); norm += amp; amp *= 0.5;
    x = x * 2.03 + 11.7; z = z * 2.03 - 5.3;
  }
  return sum / norm;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 0 in the middle of the tarn, 1 at its shore, more outside. */
export function tarnDistance(x, z) {
  const dx = x - TARN.at[0], dz = z - TARN.at[1];
  const u = dx * DX + dz * DZ, v = -dx * DZ + dz * DX;
  const a = Math.atan2(u, v), wobble = 1 + 0.16 * Math.sin(a * 3 + 0.7) + 0.09 * Math.sin(a * 7 + 2.1);
  return Math.hypot(v / TARN.rx, u / TARN.rz) / wobble;
}

/** Where the river runs: metres to the right of the valley's line, at u metres down it. */
export function riverLine(u) {
  return 60 + 330 * Math.sin(u / 520 + 0.6) + 80 * Math.sin(u / 170 + 2) + 900 * Math.exp(-Math.max(u, -400) / 350);
}
/** How far (x, z) is from the middle of the river, metres. */
export function riverDistance(x, z) {
  const [u, v] = toValley(x, z);
  const slope = (330 / 520) * Math.cos(u / 520 + 0.6) + (80 / 170) * Math.cos(u / 170 + 2) - (u > -400 ? (900 / 350) * Math.exp(-u / 350) : 0);
  return Math.abs(v - riverLine(u)) / Math.sqrt(1 + slope * slope);
}

/** 0 to 1: the ploughed, hedged plain round the hamlet, a little way past the start. */
export function fieldsAt(x, z) {
  const [u, v] = toValley(x, z);
  const d = Math.hypot((u - 1350) / 1000, (v + 60) / 820) + (fbm(x / 600 + 4, z / 600 + 8, 2, 83) - 0.5) * 0.4;
  return (1 - smooth(0.8, 1.0, d)) * smooth(545, 640, Math.hypot(x, z));
}

export const FOREST_FRINGE = 0.18;

/** 0 to 1: forest. More on the hills, none on the fields or the river's banks (step 2 of the plan uses it). */
// lift = height of the valley's own shape there (pass it when known: saves working the land out again)
export function forestAt(x, z, lift = valleyLand(x, z)) {
  // (game: woods off the hills only where the big noise is high, the owner found the first try far too wooded)
  let f = smooth(0.56, 0.63, fbm(x / 1700 + 7.3, z / 1700 + 3.1, 4, 91) * 0.72 + fbm(x / 430 + 1.7, z / 430 + 5.9, 3, 97) * 0.28);
  f = Math.max(f, smooth(55, 120, lift) * smooth(0.48, 0.6, fbm(x / 900 + 2.2, z / 900 + 6.1, 3, 101)));
  return f * smooth(30, 170, riverDistance(x, z)) * (1 - fieldsAt(x, z)) * smooth(1.6, 3, tarnDistance(x, z));
}

/** 0 inside the island's oval, falling below 0 past its coast (a wobbly edge and a bay at the river mouth). */
export function islandShape(x, z) {
  const [u, v] = toValley(x, z);
  let f = 1 - Math.hypot((u - ISLAND.u) / ISLAND.ru, v / ISLAND.rv);
  f += (fbm(x / 900 + 21, z / 900 - 4, 3, 211) - 0.5) * 0.22 + (fbm(x / 260 + 5, z / 260 + 2, 2, 223) - 0.5) * 0.05;
  const mv = riverLine(ISLAND.mouthU);
  f -= 0.16 * Math.exp(-(((u - ISLAND.mouthU - 200) / 420) ** 2 + ((v - mv) / 380) ** 2));
  return f;
}

/** Height of the valley's own shape, metres (the game adds its flat island base of about 26 m on top). */
export function valleyLand(x, z) {
  const [u, v] = toValley(x, z);
  const r = Math.hypot(x, z);
  // rolling ground, calmer where you start so the crest is one clean line against the sky
  let h = (fbm(x / 260 + 3.1, z / 260 - 1.7, 4, 1) - 0.5) * 20 * (0.25 + 0.75 * smooth(60, 420, r));
  h += (fbm(x / 70 + 9.3, z / 70 + 4.1, 3, 5) - 0.5) * 3.0;
  // rises and hollows a stone's throw across, so the meadow is a land of its own (the game is finely made
  // everywhere, so unlike the original they do not die away on the far plain)
  let roll = (fbm(x / 120 + 1.7, z / 120 + 6.3, 2, 13) - 0.5) * 24 * smooth(14, 90, r);
  roll += (fbm(x / 48 + 8.1, z / 48 + 2.9, 2, 17) - 0.5) * 5.5 * smooth(10, 50, r);
  // down the middle of the view from the start they may dip but not rise
  if (roll > 0) roll *= 1 - 0.9 * Math.exp(-((v / 95) ** 2)) * smooth(0, 40, u) * (1 - smooth(300, 460, u));
  h += roll;
  // the hill you start on, a long shoulder
  h += 54 * Math.exp(-((u + 30) ** 2) / (2 * 185 ** 2) - (v * v) / (2 * 330 ** 2));
  // the village's rise
  h += 17 * Math.exp(-((u - VILLAGE[0]) ** 2 + (v - VILLAGE[1]) ** 2) / (2 * 95 ** 2));
  // the valley floor, a broad shallow dish round the tarn
  h -= 5 * Math.exp(-((u - 420) ** 2) / (2 * 160 ** 2) - ((v - 40) ** 2) / (2 * 220 ** 2));
  // wooded hills to either side, and behind
  const side = Math.abs(v) + 160 * (fbm(u / 520 + 5, v / 520, 2, 31) - 0.5);
  h += 120 * smooth(430, 1500, side) * (0.6 + 0.8 * fbm(x / 800 + 2, z / 800 + 9, 3, 37));
  h += 95 * smooth(260, 1200, -u);
  // (game) the far plain leans gently down to the river mouth
  h -= 8 * smooth(1800, 3900, u);
  // the river crosses the plain: the land lies down to it (only across low ground, never through the hills;
  // game: never below about 8 m above the sea, so its banks stay grass, not beach sand, until the coast)
  const river = riverDistance(x, z);
  if (river < 420) {
    const level = Math.max(-18, -9 - u * 0.0035);
    h += (level - h) * Math.exp(-(river * river) / (2 * 150 * 150)) * (1 - smooth(22, 60, h));
  }
  // level ground round the tarn (the game's lake code digs the bed itself)
  const t = tarnDistance(x, z);
  if (t < 2.2 && !Number.isNaN(TARN_FLOOR)) h += (TARN_FLOOR - h) * (1 - smooth(1.25, 2.2, t));
  return h;
}
let TARN_FLOOR = NaN;
TARN_FLOOR = valleyLand(TARN.at[0], TARN.at[1]);

/** The river as the game wants it: points {x, z, lv, hw} from up the valley side down to the sea.
 *  ground(x, z) = the game's height there. Water stays 0.6 m under the ground and only ever drops. */
export function riverPoints(ground) {
  const pts = [];
  let lv = Infinity, hw = 3.2;
  for (let u = 160; u < ISLAND.mouthU + 900; u += 24) {
    const [x, z] = fromValley(u, riverLine(u)), g = ground(x, z);
    if (g <= 0.2) {
      const [x2, z2] = fromValley(u + 48, riverLine(u + 48));
      pts.push({ x, z, lv: 0.1, hw: hw + 1.5 }, { x: x2, z: z2, lv: 0.05, hw: hw + 2.5 });
      return pts;
    }
    lv = Math.max(0.2, Math.min(lv, g - 0.6));
    pts.push({ x, z, lv, hw });
    hw = Math.min(9, hw + 0.05);
  }
  return pts;
}
