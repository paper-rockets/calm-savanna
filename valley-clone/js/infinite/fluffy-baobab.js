// Baobabs for Savanna painted (owner 2026-11-16: "do the same with the baobab ... take the real baobabs, decimate so
// that they're lighter and not the same type of foliage"). Like the umbrella acacia (fluffy-acacia.js): the wood is
// the owner's real baobab models, slimmed offline by tools/slim-baobab.mjs into assets/savanna/baobab-model/*.json
// (4 lighter copies each), and the leaves are fluffy leaf cards made here, but baobab-style: small round clumps where
// the model's leaves grew (no umbrella), sparse, fresh green. Four models = four tree types, two per game slot:
//   kind 12 (baobab) = Baobab A + B, kind 13 (slender baobab slot) = Baobab C + D.
// Each registers a "built" tree with js/fluffy/treegen.js (unchanged). App levels: 0 near, 1 between, 2 middle, 3 far.
import { setTreeBuilder } from '../fluffy/treegen.js';
import { SPECIES } from '../fluffy/species.js';
import { PALETTE } from '../fluffy/palettes.js';
import { writer, addLeaves, rngOf } from './fluffy-acacia.js';

export const BAOBABS = { 'Baobab A': 'baobab-a', 'Baobab B': 'baobab-b', 'Baobab C': 'baobab-c', 'Baobab D': 'baobab-d' };
export const BAOBAB_TUNE = {
  height: { 'baobab-a': 11, 'baobab-b': 10.5, 'baobab-c': 12, 'baobab-d': 10 },   // metres, before the game's per-tree size
  cards: [900, 620, 380, 220],   // far copies keep a full crown (owner: no cheap far trees on a ground-level island)    // leaf cards per level (baobabs are sparse: the branches should show)
  cardSize: 0.8,
  clump: 0.08,                   // leaf clump size, share of the height
};
const models = {};

// read the slimmed files (once)
export async function loadBaobabModels() {
  await Promise.all(Object.values(BAOBABS).map(async id => {
    if (models[id]) return;
    const r = await fetch('assets/savanna/baobab-model/' + id + '.json');
    if (!r.ok) throw Error(id + ' ' + r.status);
    const d = await r.json();
    d.pos = Float32Array.from(d.pos); d.nor = Float32Array.from(d.nor); d.uv = Float32Array.from(d.uv);
    rootFlare(d);
    models[id] = d;
  }));
}

// Root flare (owner 2026-11-16 circled the slender baobab's foot: the trunk ended in a rounded tip, "it looks weird"):
// below FOOT of the height the trunk spreads out as it meets the ground (up to +45 % wider at the bottom, a little
// uneven, like roots), and the bottom is pushed down into the ground so no rounded tip can show.
// Heights here are shares of the tree's height (the slimmed files are 1 tall, foot at 0,0,0).
const FOOT = 0.09;
function rootFlare(d) {
  const P = d.pos, BINS = 32, ref = new Float32Array(BINS);
  // the trunk's own outline just above the foot, per direction (keeps fat, uneven trunks their shape)
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] > FOOT && P[i + 1] < FOOT * 1.35) {
    const a = Math.atan2(P[i + 2], P[i]), k = ((Math.floor((a + Math.PI) / (2 * Math.PI) * BINS) % BINS) + BINS) % BINS;
    ref[k] = Math.max(ref[k], Math.hypot(P[i], P[i + 2]));
  }
  for (let k = 0; k < BINS; k++) if (!ref[k]) ref[k] = Math.max(ref[(k + 1) % BINS], ref[(k + BINS - 1) % BINS]);
  const refAt = (a) => { const x = ((a + Math.PI) / (2 * Math.PI) * BINS + BINS) % BINS, k = Math.floor(x), u = x - k; return ref[k % BINS] * (1 - u) + ref[(k + 1) % BINS] * u; };
  for (let i = 0; i < P.length; i += 3) {
    const y = P[i + 1];
    if (y >= FOOT) continue;
    const t = 1 - y / FOOT, a = Math.atan2(P[i + 2], P[i]), r0 = Math.hypot(P[i], P[i + 2]);
    // never narrower than the trunk above (no rounded tip), then widening toward the ground like roots
    const r = Math.max(r0, refAt(a)) * (1 + t * t * (0.4 + 0.12 * Math.sin(a * 5 + 1.3)));
    P[i] = Math.cos(a) * r; P[i + 2] = Math.sin(a) * r;
    P[i + 1] = y - t * t * 0.03;   // the very bottom sinks a little into the ground
  }
}

// leaf clumps: the model's leaf points gathered into cells, each cell one round clump (blob) for the leaf cards
const plans = new Map();
function planOf(id, seed) {
  const key = id + ':' + JSON.stringify(BAOBAB_TUNE);
  if (plans.has(key)) return plans.get(key);
  const m = models[id], H = BAOBAB_TUNE.height[id], cell = BAOBAB_TUNE.clump, r = rngOf(seed + 3);
  const cells = new Map();
  for (let i = 0; i < m.leaves.length; i += 3) {
    const x = m.leaves[i], y = m.leaves[i + 1], z = m.leaves[i + 2], k = Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
    const e = cells.get(k) || { s: [0, 0, 0], n: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
    e.s[0] += x; e.s[1] += y; e.s[2] += z; e.n++;
    e.lo = [Math.min(e.lo[0], x), Math.min(e.lo[1], y), Math.min(e.lo[2], z)]; e.hi = [Math.max(e.hi[0], x), Math.max(e.hi[1], y), Math.max(e.hi[2], z)];
    cells.set(k, e);
  }
  const blobs = [];
  let centre = [0, 0, 0], w = 0, yLo = 1e9, yHi = -1e9;
  for (const e of cells.values()) {
    if (e.n < 6) continue;
    const c = [e.s[0] / e.n * H, e.s[1] / e.n * H, e.s[2] / e.n * H];
    const rx = Math.max(0.4, Math.min(1.1, Math.max(e.hi[0] - e.lo[0], e.hi[2] - e.lo[2]) * H * 0.45)), ry = Math.max(0.35, Math.min(0.9, (e.hi[1] - e.lo[1]) * H * 0.45));
    blobs.push({ c, r: [rx, ry, rx], lump: 0.15 + r() * 0.12, lobes: [0, 1, 2].map(() => ({ d: [r() - 0.5, r() - 0.5, r() - 0.5].map((v, _, a) => v / (Math.hypot(...a) || 1)), f: 1.5 + r() * 2, p: r() * 6.283 })) });
    const k = rx * ry; centre = [centre[0] + c[0] * k, centre[1] + c[1] * k, centre[2] + c[2] * k]; w += k;
    yLo = Math.min(yLo, c[1] - ry); yHi = Math.max(yHi, c[1] + ry);
  }
  // every clump sits ON a branch of the copy drawn at a distance (that copy has fewer twigs, and clumps left where the
  // model's leaves hung floated off it: owner 2026-11-16 "some canopies are disconnected"): moved toward the nearest
  // wood point until that point is inside the clump
  const L1 = m.levels[1], wp = [];
  for (let t = 0; t < L1.length; t += 6) { const i = L1[t]; if (m.pos[i * 3 + 1] > 0.35) wp.push([m.pos[i * 3] * H, m.pos[i * 3 + 1] * H, m.pos[i * 3 + 2] * H]); }
  for (const b of blobs) {
    let best = null, bd = 1e9;
    for (const q of wp) { const d = (q[0] - b.c[0]) ** 2 + (q[1] - b.c[1]) ** 2 + (q[2] - b.c[2]) ** 2; if (d < bd) { bd = d; best = q; } }
    const d = Math.sqrt(bd), keep = b.r[1] * 0.6;
    if (best && d > keep) { const k = (d - keep) / d; b.c = [b.c[0] + (best[0] - b.c[0]) * k, b.c[1] + (best[1] - b.c[1]) * k, b.c[2] + (best[2] - b.c[2]) * k]; }
  }
  centre = [0, 0, 0]; w = 0; yLo = 1e9; yHi = -1e9;
  for (const b of blobs) { const k = b.r[0] * b.r[1]; centre = [centre[0] + b.c[0] * k, centre[1] + b.c[1] * k, centre[2] + b.c[2] * k]; w += k; yLo = Math.min(yLo, b.c[1] - b.r[1]); yHi = Math.max(yHi, b.c[1] + b.r[1]); }
  const plan = { blobs, centre: centre.map(v => v / w), yLo, yHi, seed, H };
  plans.set(key, plan);
  return plan;
}

function build(id, seed, lod, between) {
  const level = lod === 0 ? (between ? 1 : 0) : lod + 1, m = models[id], H = BAOBAB_TUNE.height[id], w = writer();
  const ids = m.levels[Math.min(level, m.levels.length - 1)], map = new Map();
  // smooth shading: every corner gets the average of the faces round it (corners at the same spot are joined), so the
  // slimmed trunks look round, not faceted (owner: "way too blocky"); the model's own normal only decides which way is out
  const key = (i) => Math.round(m.pos[i * 3] * 4000) + ',' + Math.round(m.pos[i * 3 + 1] * 4000) + ',' + Math.round(m.pos[i * 3 + 2] * 4000);
  const acc = new Map();
  for (let t = 0; t < ids.length; t += 3) {
    const [a, b2, c] = [ids[t], ids[t + 1], ids[t + 2]].map(i => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]);
    const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const i of [ids[t], ids[t + 1], ids[t + 2]]) { const k = key(i), s0 = acc.get(k) || [0, 0, 0]; acc.set(k, [s0[0] + n[0], s0[1] + n[1], s0[2] + n[2]]); }
  }
  const vert = (i) => {
    if (!map.has(i)) {
      let n = acc.get(key(i)) || [0, 1, 0];
      const o = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]];
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = [-n[0], -n[1], -n[2]];
      let l = Math.hypot(n[0], n[1], n[2]);
      // faces round this corner cancel out (thin slimmed parts far away): use the model's own direction (a zero
      // direction drew black trunks)
      if (!(l > 1e-9)) { n = Math.hypot(o[0], o[1], o[2]) > 1e-6 ? o : [0, 1, 0]; l = Math.hypot(n[0], n[1], n[2]); }
      map.set(i, w.v([m.pos[i * 3] * H, m.pos[i * 3 + 1] * H, m.pos[i * 3 + 2] * H], [n[0] / l, n[1] / l, n[2] / l], m.uv[i * 2], m.uv[i * 2 + 1] * 4, 2, 0.95));
    }
    return map.get(i);
  };
  for (let t = 0; t < ids.length; t += 3) w.t(vert(ids[t]), vert(ids[t + 1]), vert(ids[t + 2]));
  addLeaves(w, planOf(id, seed), level, BAOBAB_TUNE.cards, BAOBAB_TUNE.cardSize, false);   // no solid fillers: hundreds of small clumps made the far copies heavy, and baobabs look sparse anyway
  return w.done();
}

for (const [name, id] of Object.entries(BAOBABS)) {
  setTreeBuilder(id, {
    info: () => { const p = planOf(id, 1); return { height: BAOBAB_TUNE.height[id], reach: Math.max(...p.blobs.map(b => Math.hypot(b.c[0], b.c[2]) + b.r[0])) }; },
    build: (seed, lod, between) => build(id, seed, lod, between),
  });
  SPECIES[name] = { built: id, height: [9, 12], lean: 0, card: 0.9, leaf: 'birch', noAge: true, hue: 0.05, sat: [0.85, 1.0], bright: [0.9, 1.06] };
  // fresh green leaves (baobabs are greener than the olive acacias), smooth grey-brown bark
  PALETTE[name] = {
    fluffy: { litColor: '#7fae36', shadowColor: '#1c2a14', highlightColor: '#c0d45a', highlightStart: 0.45, highlightEnd: 1.7, leafShadowDarkness: 0.35 },
    rim: '#e4f0a0', bark: '#9a7c66', game: '#93b23c', toon: ['#a6c64c', '#6e9a2c', '#3c5a22', '#1c2c16', '#8a6e5a'],
  };
}
export const clearBaobabPlans = () => plans.clear();
