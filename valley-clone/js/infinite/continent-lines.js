// Rivers and roads of the Homeland continent as smooth lines in world metres.
// The ground (channel carving, road tint) and the 3D ribbons (water surface, road surface) all read
// the SAME lines, so water always sits inside its own channel and roads always lie on their own strip.
import { makeNoise } from '../rng.js';
import { ELEV_SCALE } from './homeland/units.js';
import { keepOffRivers } from '../water-rules.js';

const SRC_MAX = 120;                              // metres: rivers start no higher than this
const KEEP_HW = 6, KEEP_LEN = 800;                // quality over quantity: only rivers at least this wide (half width, m) and long (m) stay, plus the rivers they flow into
const SLOPE_MAX = 0.04;                           // water never drops faster than 4 m per 100 m (steeper made broken "staircase" waterfalls)
const RAPIDS = 0.12;                              // except just below a lake outlet: short rapids, so the river never sits high above its ground
const CUT_MAX = 8;                                // a river that would need a cut deeper than this starts below that point instead
const BIN = 48;                                   // metres per lookup square
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const binKey = (bx, bz) => (bz + 4096) * 8192 + (bx + 4096);

// a grid of squares that remembers which line pieces pass through each one
class Bins {
  constructor() { this.m = new Map(); }
  add(id, x1, z1, x2, z2, pad) {
    const bx0 = Math.floor((Math.min(x1, x2) - pad) / BIN), bx1 = Math.floor((Math.max(x1, x2) + pad) / BIN);
    const bz0 = Math.floor((Math.min(z1, z2) - pad) / BIN), bz1 = Math.floor((Math.max(z1, z2) + pad) / BIN);
    for (let bz = bz0; bz <= bz1; bz++) for (let bx = bx0; bx <= bx1; bx++) {
      const k = binKey(bx, bz); let l = this.m.get(k);
      if (!l) { l = []; this.m.set(k, l); }
      l.push(id);
    }
  }
  at(x, z) { return this.m.get(binKey(Math.floor(x / BIN), Math.floor(z / BIN))); }
}

// one smoothing pass that also blends the extra values (level, width) of each point
function chaikin(P) {
  const Q = [P[0]];
  for (let k = 0; k + 1 < P.length; k++) {
    const a = P[k], b = P[k + 1], q = {}, r = {};
    for (const key in a) { q[key] = a[key] * 0.75 + b[key] * 0.25; r[key] = a[key] * 0.25 + b[key] * 0.75; }
    Q.push(q, r);
  }
  Q.push(P[P.length - 1]);
  return Q;
}

// ---------------------------------------------------------------- rivers
// Each river: points with x, z, lv (water level, only ever going downhill) and hw (half width).
// Homeland's river height equals the ground height at that spot, so the level is exact; the width comes
// from how much water flows (big rivers 20 m wide, streams 4 m) — shrunk to fit this smaller 3D continent.
export function buildRivers(t0, toWorld, seed, groundAt, lakeAt) {
  const noise = makeNoise(seed * 31 + 7);
  const list = [];
  for (let r = 0; r < t0.rivers.length; r++) {
    let P = [];
    for (const [fx, fy, fz, q] of t0.rivers[r]) {
      const [x, z] = toWorld(fx, fy);
      const last = P[P.length - 1];
      if (last && Math.hypot(x - last.x, z - last.z) < 1) continue;
      P.push({ x, z, lv: fz * ELEV_SCALE, hw: Math.min(10, Math.max(1.8, 1.6 + Math.sqrt(Math.max(0, q)) * 0.0021)) });
    }
    if (P.length < 2) continue;
    if (P[0].lv < P[P.length - 1].lv) P.reverse();              // always from the source down to the mouth
    // no streams up on the bare mountain sides (they only made zigzag ribbons on the rock): start below the rock line
    const first = P.findIndex(p => p.lv <= SRC_MAX);
    if (first < 0) continue;
    P = P.slice(Math.max(0, first - 1));
    if (P.length < 4) continue;
    if (groundAt) extendToSea(P, groundAt);
    // width changes gently along the river
    const hw = P.map(p => p.hw);
    for (let k = 0; k < P.length; k++) { let s = 0, n = 0; for (let j = Math.max(0, k - 2); j <= Math.min(P.length - 1, k + 2); j++) { s += hw[j]; n++; } P[k].hw = s / n; }
    P = chaikin(chaikin(P));
    // gentle bends between the map points (they sit on a 24 m grid); none at the ends, so joins stay joined
    let s = 0;
    const S = P.map((p, k) => (k ? (s += Math.hypot(p.x - P[k - 1].x, p.z - P[k - 1].z)) : 0));
    const len = s, out = [];
    for (let k = 0; k < P.length; k++) {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)];
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const amp = Math.min(5, 1 + P[k].hw * 0.5) * sm(0, 40, S[k]) * sm(0, 40, len - S[k]);
      const off = noise.n2(S[k] / 55, r * 3.7) * amp * 1.6;
      // a stream begins thin and widens over its first 180 m (it never starts as a full-width cut in the meadow)
      out.push({ x: P[k].x - tz / tl * off, z: P[k].z + tx / tl * off, lv: P[k].lv, hw: Math.max(1.3, P[k].hw * (0.3 + 0.7 * sm(0, 180, S[k]))) });   // never thinner than 1.3 m: the water surface is cut on a 2 m grid
    }
    for (let k = 1; k < out.length; k++) out[k].lv = Math.min(out[k].lv, out[k - 1].lv);
    for (const p of out) p.lv = Math.max(0.1, p.lv);
    list.push(out);
  }
  return makeLineSet(keepBigRivers(list, lakeAt), p => p.hw * 2.4 + 7);
}

// line length in metres
function lineLen(L) { let s = 0; for (let k = 1; k < L.length; k++) s += Math.hypot(L[k].x - L[k - 1].x, L[k].z - L[k - 1].z); return s; }

// Keep the big rivers only (and every river a kept one flows into, so none stops in a meadow), then give each kept
// river one tidy water level: flat across a lake at the lake's level, meeting the river it joins at that river's
// level (no step or grass strip at a junction), and never steeper than SLOPE_MAX.
function keepBigRivers(list, lakeAt) {
  const all = makeLineSet(list, p => p.hw * 2.4 + 7);
  // the river each one flows into: the other line nearest its last point (none if it reaches the sea)
  const parent = list.map((L, i) => {
    const e = L[L.length - 1];
    if (e.lv <= 0.5) return -1;
    const r = all.near(e.x, e.z, 8, i);
    return r && r.d - (r.a.hw + (r.b.hw - r.a.hw) * r.t) < 14 ? r.line : -1;
  });
  const keep = list.map(L => Math.max(...L.map(p => p.hw)) >= KEEP_HW && lineLen(L) >= KEEP_LEN);
  const q = keep.flatMap((k, i) => (k ? [i] : []));
  while (q.length) { const p = parent[q.pop()]; if (p >= 0 && !keep[p]) { keep[p] = true; q.push(p); } }
  // rivers before the rivers that flow into them, so a junction always reads the finished level of the bigger one
  const depth = list.map(() => -1);
  const depthOf = i => {
    if (depth[i] >= 0) return depth[i];
    depth[i] = 0;                                          // guards against a loop in the map data
    const p = parent[i];
    return (depth[i] = p >= 0 && keep[p] ? depthOf(p) + 1 : 0);
  };
  const order = keep.flatMap((k, i) => (k ? [i] : [])).sort((a, b) => depthOf(a) - depthOf(b));
  const done = new Map();
  for (const i of order) {
    const p = parent[i], e = list[i][list[i].length - 1];
    if (p >= 0 && !done.has(p)) continue;                 // the river it flows into was dropped (too steep): this one goes too
    const into = p >= 0 ? done.get(p) : null;
    if (into && nearOnLine(into, e.x, e.z).e > 14) continue;   // that river now starts below this junction
    const L = tidyLevels(list[i], lakeAt, into);
    if (L) done.set(i, L);
  }
  // short leftovers (a steep river cut down to its last few hundred metres) only stay if another river flows into them
  const feeds = new Set([...done.keys()].map(i => parent[i]));
  return order.filter(i => done.has(i) && (feeds.has(i) || lineLen(done.get(i)) >= 600)).map(i => done.get(i));
}

// nearest point of line P to (x, z): distance from its edge (e) and from its middle (d), its half width, the water
// level there and the point itself
function nearOnLine(P, x, z) {
  const r = { e: 1e9, d: 0, hw: 0, lv: NaN, x: 0, z: 0 };
  for (let k = 1; k < P.length; k++) {
    const a = P[k - 1], b = P[k], q = distSeg(x, z, a.x, a.z, b.x, b.z);
    const hw = a.hw + (b.hw - a.hw) * q.t, e = q.d - hw;
    if (e < r.e) { r.e = e; r.d = q.d; r.hw = hw; r.lv = a.lv + (b.lv - a.lv) * q.t; r.x = a.x + (b.x - a.x) * q.t; r.z = a.z + (b.z - a.z) * q.t; }
  }
  return r;
}

// A river that flows into a bigger one stops at the bigger one's middle line: the map often lets it run on along
// (or beside) the bigger river for a while, and that drew a wide bulge and a blob of water poking out past the far bank.
function endAtJoin(L, into) {
  for (let k = 0; k < L.length; k++) {
    const r = nearOnLine(into, L[k].x, L[k].z);
    if (r.d <= Math.max(1.5, r.hw * 0.35)) return [...L.slice(0, k).map(p => ({ ...p })), { ...L[k], x: r.x, z: r.z }];
  }
  const e = L[L.length - 1], r = nearOnLine(into, e.x, e.z);       // stops just short: carry it on to the middle line
  return [...L.map(p => ({ ...p })), { ...e, x: r.x, z: r.z }];
}

// returns the river with its finished levels (a new array), or null when nothing usable is left
function tidyLevels(L, lakeAt, into) {
  if (into) {
    L = endAtJoin(L, into);
    if (L.length < 4) return null;
    // never wider than the river it joins (its round end would poke out of both banks)
    const last = nearOnLine(into, L[L.length - 1].x, L[L.length - 1].z).hw;
    for (const p of L) if (p.hw > last * 0.9) p.hw = last * 0.9;
  }
  const n = L.length, o = L.map(p => p.lv), lv = o.slice(), pin = new Float32Array(n).fill(NaN);
  const D = L.map((p, k) => (k ? Math.hypot(p.x - L[k - 1].x, p.z - L[k - 1].z) : 0));
  // pins: across a lake the water lies at the lake's level; where it runs into the bigger river, at that river's level
  if (lakeAt) for (let k = 0; k < n; k++) { const v = lakeAt(L[k].x, L[k].z); if (v === v && Math.abs(v - o[k]) < 6) pin[k] = v; }   // a river high up the slope beside a lake is not in it
  if (into) {
    for (let k = n - 1; k >= 0; k--) {
      const r = nearOnLine(into, L[k].x, L[k].z);
      if (k < n - 1 && r.e > 2) break;                     // the end point always joins; before it, only points in the bigger river's water
      pin[k] = r.lv;
    }
  }
  for (let k = 0; k < n; k++) if (pin[k] === pin[k]) lv[k] = pin[k];
  // upstream is never lower than downstream (a pin downstream lifts the stretch above it)
  for (let k = n - 2; k >= 0; k--) lv[k] = Math.max(lv[k], lv[k + 1]);
  // no drop steeper than SLOPE_MAX: first cut the stretch above a steep drop down (the channel goes deeper)...
  for (let k = n - 2; k >= 0; k--) if (pin[k] !== pin[k]) lv[k] = Math.min(lv[k], lv[k + 1] + SLOPE_MAX * D[k + 1]);
  // ...and where a pin forbids that (a lake outlet), the water below it runs down as short rapids instead of a drop
  for (let k = 1; k < n; k++) if (pin[k] !== pin[k]) lv[k] = Math.max(lv[k], lv[k - 1] - RAPIDS * D[k]);
  for (let k = 1; k < n; k++) lv[k] = Math.min(lv[k], lv[k - 1]);
  // a cut deeper than CUT_MAX (a steep hillside stream): the river starts just below the last such point
  let first = 0;
  for (let k = 0; k < n; k++) if (o[k] - lv[k] > CUT_MAX) first = k + 1;
  if (n - first < 4) return null;
  const out = [];
  let s = 0;
  for (let k = first; k < n; k++) {
    if (k > first) s += D[k];
    // a river that now starts lower down begins thin again and widens over its first 180 m
    const hw = first > 0 ? Math.max(1.3, L[k].hw * (0.3 + 0.7 * sm(0, 180, s))) : L[k].hw;
    out.push({ x: L[k].x, z: L[k].z, lv: Math.max(0.1, lv[k]), hw });
  }
  if (lineLen(out) < 120 && !into) return null;
  return out;
}

// A map river can stop on dry land. Walk its mouth on downhill until it reaches the sea (ground at 0 m) or a dip it
// cannot leave, so every stream ends in water. Steps are 24 m like the map grid; the level only ever goes down.
function extendToSea(P, groundAt) {
  const STEP = 24;
  let a = P[P.length - 1], prev = P[P.length - 2];
  let dir = Math.atan2(a.z - prev.z, a.x - prev.x);
  for (let n = 0; n < 120; n++) {
    const h0 = groundAt(a.x, a.z);
    if (h0 <= 0.3) {                                  // in the sea: carry on a little so the mouth opens out
      for (let k = 1; k <= 2; k++) P.push({ x: a.x + Math.cos(dir) * STEP * k, z: a.z + Math.sin(dir) * STEP * k, lv: 0.1, hw: a.hw });
      return;
    }
    let best = null, bh = 1e9;
    for (let i = 0; i < 16; i++) {
      const d = i * Math.PI / 8;
      let turn = Math.abs(d - dir) % (Math.PI * 2); if (turn > Math.PI) turn = Math.PI * 2 - turn;
      const x = a.x + Math.cos(d) * STEP, z = a.z + Math.sin(d) * STEP;
      const score = groundAt(x, z) + turn * 0.35;      // a little inertia, so the path does not zigzag
      if (score < bh) { bh = score; best = { d, x, z }; }
    }
    const hb = groundAt(best.x, best.z);
    if (hb > h0 + 0.05) return;                        // a dip: stop here (lake or hollow)
    dir = best.d;
    const np = { x: best.x, z: best.z, lv: Math.min(a.lv, Math.max(0.1, hb)), hw: a.hw };
    P.push(np); a = np;
  }
}

// ---------------------------------------------------------------- roads
// Road classes: 0 = king's road (cobbles), 1 = road, 2 = track. The map stores a point every metre;
// we keep one every few metres, smooth them, and drop stretches another road already covers.
const ROAD_W = [5.2, 4.2, 3.2];
// water-rules.js riverAt for the map's river line set: nearest river point, its direction and half width (null when none near)
export function riverAtLines(rivers) {
  return (x, z) => {
    const r = rivers.near(x, z, 12); if (!r) return null;
    const a = r.a, b = r.b, tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
    return { px: a.x + tx * r.t, pz: a.z + tz * r.t, tx: tx / tl, tz: tz / tl, hw: (a.hw ?? 2) + ((b.hw ?? 2) - (a.hw ?? 2)) * r.t };
  };
}

export function buildRoads(t0, toWorld, rivers) {
  const riverAt = rivers ? riverAtLines(rivers) : null;
  const list = [], seen = new Bins(), segs = [];
  const covered = (x, z) => {
    const l = seen.at(x, z); if (!l) return false;
    for (const i of l) { const s = segs[i]; if (distSeg(x, z, s[0], s[1], s[2], s[3]).d < 1.5) return true; }
    return false;
  };
  const order = t0.roads.map((r, i) => i).sort((a, b) => t0.roads[a].roadClass - t0.roads[b].roadClass);
  for (const ri of order) {
    const rd = t0.roads[ri], w = ROAD_W[rd.roadClass] ?? 3.2;
    let P = [];
    for (const pt of rd.pts) {
      const [x, z] = toWorld(pt[0], pt[1]);
      const last = P[P.length - 1];
      if (last && Math.hypot(x - last.x, z - last.z) < 5) continue;
      P.push({ x, z, w, c: rd.roadClass });
    }
    if (P.length < 2) continue;
    P = chaikin(P);
    if (riverAt) {                                   // a road crosses a river, it never runs along inside it (water-rules.js)
      const moved = keepOffRivers(P.map(p => [p.x, p.z]), riverAt, w / 2);
      P = P.map((p, i) => ({ ...p, x: moved[i][0], z: moved[i][1] }));
    }
    // split where another road already runs (shared stretches would draw twice and flicker);
    // each kept stretch starts / ends ON the other road, so the two still join
    const mine = [];
    let run = [], lastCovered = null;
    const flush = () => { if (run.length >= 2) { list.push(run); mine.push(run); } run = []; };
    for (const p of P) {
      if (covered(p.x, p.z)) { if (run.length) { run.push(p); flush(); } lastCovered = p; continue; }
      if (!run.length && lastCovered) run.push(lastCovered);
      lastCovered = null;
      run.push(p);
    }
    flush();
    for (const L of mine) for (let k = 1; k < L.length; k++) {
      const id = segs.length; segs.push([L[k - 1].x, L[k - 1].z, L[k].x, L[k].z]);
      seen.add(id, L[k - 1].x, L[k - 1].z, L[k].x, L[k].z, 2);
    }
  }
  return makeLineSet(list, p => p.w + 6);
}

// nearest point on a segment
function distSeg(x, z, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz;
  let t = l2 > 1e-6 ? ((x - x1) * dx + (z - z1) * dz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = x1 + t * dx, pz = z1 + t * dz;
  return { d: Math.hypot(x - px, z - pz), t };
}

// ---------------------------------------------------------------- shared lookups
// lines: array of point arrays. reachOf(point) = how far from the line the ground still feels it.
function makeLineSet(lines, reachOf) {
  const bins = new Bins(), seg = [];                         // seg = [lineIndex, pointIndex]
  for (let li = 0; li < lines.length; li++) {
    const L = lines[li];
    for (let k = 1; k < L.length; k++) {
      const a = L[k - 1], b = L[k];
      bins.add(seg.length / 2, a.x, a.z, b.x, b.z, Math.max(reachOf(a), reachOf(b)));
      seg.push(li, k);
    }
  }
  const segLine = Int32Array.from(seg.filter((v, i) => i % 2 === 0)), segPt = Int32Array.from(seg.filter((v, i) => i % 2 === 1));
  const res = { d: 0, t: 0, line: 0, k: 0, a: null, b: null };
  // nearest line piece measured from its EDGE (so a wide river wins over a thin stream that joins it)
  function near(x, z, extra = 0, skip = -1) {           // skip = a line to leave out
    const l = bins.at(x, z); if (!l) return null;
    let best = 1e9, found = false;
    for (let n = 0; n < l.length; n++) {
      const id = l[n];
      if (segLine[id] === skip) continue;
      const L = lines[segLine[id]], k = segPt[id], a = L[k - 1], b = L[k];
      const q = distSeg(x, z, a.x, a.z, b.x, b.z);
      const half = (a.hw ?? a.w / 2) + ((b.hw ?? b.w / 2) - (a.hw ?? a.w / 2)) * q.t;
      const e = q.d - half;
      if (q.d < reachOf(a) + extra && e < best) { best = e; found = true; res.d = q.d; res.t = q.t; res.line = segLine[id]; res.k = k; res.a = a; res.b = b; }
    }
    return found ? res : null;
  }
  // every piece whose middle lies inside the square [x0, x0+size) x [z0, z0+size), grouped per line
  function piecesIn(x0, z0, size) {
    const got = new Map();
    const bx0 = Math.floor(x0 / BIN), bx1 = Math.floor((x0 + size - 1e-6) / BIN), bz0 = Math.floor(z0 / BIN), bz1 = Math.floor((z0 + size - 1e-6) / BIN);
    const seenId = new Set();
    for (let bz = bz0; bz <= bz1; bz++) for (let bx = bx0; bx <= bx1; bx++) {
      const l = bins.m.get(binKey(bx, bz)); if (!l) continue;
      for (const id of l) {
        if (seenId.has(id)) continue; seenId.add(id);
        const L = lines[segLine[id]], k = segPt[id], mx = (L[k - 1].x + L[k].x) / 2, mz = (L[k - 1].z + L[k].z) / 2;
        if (mx < x0 || mx >= x0 + size || mz < z0 || mz >= z0 + size) continue;
        let s = got.get(segLine[id]); if (!s) { s = []; got.set(segLine[id], s); }
        s.push(k);
      }
    }
    for (const s of got.values()) s.sort((a, b) => a - b);
    return got;
  }
  return { lines, near, piecesIn };
}

// side direction of a line at point k (averaged over its two neighbours, so pieces join without gaps)
export function sideAt(L, k) {
  const a = L[Math.max(0, k - 1)], b = L[Math.min(L.length - 1, k + 1)];
  const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
  return [-tz / tl, tx / tl];
}
