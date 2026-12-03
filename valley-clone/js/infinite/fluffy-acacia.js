// "Umbrella Acacia": a fluffy leaf-card tree for Savanna painted, matched to the owner's target acacia
// (reference/savanna-painted/ref-6.png and the owner's painted acacia picture, 2026-11-16): wide flat umbrella crown,
// thick trunk with root flare that splits into two limbs, each splitting again, thin twigs running out under the crown.
// It is a "built" tree for the fluffytree-sandbox code in js/fluffy/ (which stays unchanged): this file registers its
// own builder with treegen.js, so the tree makes its OWN trunk, branches and leaf cards at every detail level:
//   - smooth round wood: many sides close up, rings every ~30 cm, children start inside their parent and thick ends
//     get a rounded tip (owner: "high quality up close"; hard rings where limbs met the trunk);
//   - a root flare with buttress roots;
//   - many more leaf cards close up than the sandbox budget allowed (owner: "we can afford a bit more");
//   - leaves darker the lower they sit in the crown (lit top, near-black underside, like the target).
// App levels: 0 near, 1 between (near pieces), 2 middle, 3 far; 4 horizon is made by js/fluffy/horizon-level.js.
// The sandbox page acacia-sandbox.html shows one tree with all of these switchable.
// (Round 4 version, the plain-shape one, is kept in this chat's scratch only.)
import { setTreeBuilder } from '../fluffy/treegen.js';
import { SPECIES } from '../fluffy/species.js';
import { PALETTE } from '../fluffy/palettes.js';
import { TREE_RIM_HOOK } from './fluffy-trees.js';
import { PAINTED_SURFACE_PHASE, WANDERLUST_NIGHT } from './savanna-lighting.js';

export const ACACIA = 'Umbrella Acacia';

// numbers the sandbox page can change (then the tree is rebuilt)
export const ACACIA_TUNE = {
  height: 8.4,        // metres before the game's own per-tree size
  reach: 1.02,        // crown radius / height
  crown: 1.0,         // crown thickness
  trunk: 0.75,        // trunk radius at the foot (m), before the flare
  forkAt: 0.36,       // where the first limb leaves the trunk (share of the height)
  limb: 1.0,          // first limbs' thickness against the trunk top (nearly as thick: the split reads as one Y)
  twigs: 0,           // side twigs per medium branch (owner 2026-11-16: "we don't need that many small branches")
  cards: [2600, 1100, 380, 380],   // leaf cards per level (near, between, middle, far); far was 90 = leaves 5x bigger than close up (owner 2026-11-21), now the same as middle
  cardSize: 1.0,      // leaf card size
};

// ---- small helpers -------------------------------------------------------------------------------------
const rngOf = (seed) => { let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const bez = (A, B, C, t) => [0, 1, 2].map(i => (1 - t) * (1 - t) * A[i] + 2 * (1 - t) * t * B[i] + t * t * C[i]);
const smooth = (t) => t * t * (3 - 2 * t);
// a point along a branch: quadratic A-B-C, or (trunk) a smooth Catmull-Rom path through b.pts
function at(b, t) {
  if (!b.pts) return bez(b.A, b.B, b.C, t);
  const P = b.pts, n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), u = x - i;
  const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
  return [0, 1, 2].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
}
function radAt(b, t) {
  if (!b.rads) return b.r0 + (b.r1 - b.r0) * Math.pow(t, 0.85);
  const R = b.rads, n = R.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), u = x - i;
  return R[i] + (R[i + 1] - R[i]) * u;
}

// ---- 1. the plan of one tree (same seed = same tree) -----------------------------------------------------
const plans = new Map();
function planOf(seed) {
  const key = seed + ':' + JSON.stringify(ACACIA_TUNE) + (MODEL ? ':m' : '');
  if (plans.has(key)) return plans.get(key);
  const T = ACACIA_TUNE, r = rngOf(seed + 7);
  // model crowns are wider: a little thicker so they are not pancakes; each look its own thickness and width
  // (owner 2026-11-16: "some variation in the canopy")
  const vr = rngOf(seed * 7 + 3), crownK = MODEL ? 1.05 + vr() * 0.35 : 1, widthK = MODEL ? 1 + vr() * 0.14 : 1;
  const H = T.height * (0.92 + r() * 0.16), R = MODEL ? Math.max(H * T.reach * 0.92, MODEL.reach / 0.97) * widthK : H * T.reach * (0.92 + r() * 0.16), top = H - 0.95 * (T.crown * crownK);   // model: rim clumps reach past every branch end
  let lean = [(r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5];
  if (MODEL) { const f = seed % 2 ? -1 : 1; lean = [MODEL.cx * f, 0, MODEL.cz]; }   // crown over the model's wood (mirrored like it)
  // crown: many small round-ish clumps (inner, middle, drooping rim), so no clump reads as a flat plate
  const blobs = [];
  const blob = (c, rx, ry) => blobs.push({ c, r: [rx, ry, rx], lump: 0.1 + r() * 0.1, lobes: [0, 1, 2].map(() => ({ d: norm([r() - 0.5, r() - 0.5, r() - 0.5]), f: 1.5 + r() * 2, p: r() * 6.283 })) });
  blob([lean[0], top, lean[2]], R * 0.3, 1.15 * (T.crown * crownK));
  const ring = (n, dist, rad, ry, y, jitter) => {
    const a0 = r() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 6.283 / n + (r() - 0.5) * jitter, d = dist * (0.9 + r() * 0.2), rr = rad * (0.85 + r() * 0.3);
      blob([lean[0] + Math.cos(a) * d, y + (r() - 0.5) * 0.3, lean[2] + Math.sin(a) * d], rr, ry * (T.crown * crownK) * (0.85 + r() * 0.3));
    }
  };
  ring(5, R * 0.3, R * 0.2, 1.05, top - 0.25 * (T.crown * crownK), 0.6);
  ring(9, R * 0.55, R * 0.19, 0.95, top - 0.6 * (T.crown * crownK), 0.4);
  ring(14, R * 0.8, R * 0.16, 0.72, top - 1.1 * (T.crown * crownK), 0.3);
  // wood: trunk -> 2 (sometimes 3) limbs -> 2 sub-limbs each -> thin side twigs. Each branch is a curve A-B-C with
  // radius r0 -> r1; children start a little back inside their parent, so joints are smooth
  // Wood grown as a natural hierarchy (owner 2026-11-16 notes: no symmetric V of two equal arms, no bent pipes, the
  // middle of the crown needs support, branches all round in 3D, uneven junctions):
  //   trunk with a slight S-bend -> a LEADER that carries on the trunk's line up into the middle of the crown;
  //   3-4 main limbs leaving at different heights (one from the trunk, the rest from the leader), spread all round
  //   (golden-angle turns), each sweeping out low, bending and tapering; 2-3 medium branches on each limb, one of
  //   them rising into the central crown; thin twigs out to the leaves. Each child starts on its parent's middle line
  //   (inside it) and is thinner than the parent there, so junctions overlap unevenly instead of splitting cleanly.
  const reachIn = (p, lim) => { const x = p[0] - lean[0], z = p[2] - lean[2], d = Math.hypot(x, z); return d > lim ? [lean[0] + x * lim / d, p[1], lean[2] + z * lim / d] : p; };
  const r0 = T.trunk * (0.9 + r() * 0.2), sa = r() * 6.283, sx = Math.cos(sa), sz = Math.sin(sa), tw = sa + 1.9 + r();
  const fork = [lean[0] * 0.4 + sx * 0.35, H * T.forkAt, lean[2] * 0.4 + sz * 0.35];
  // ONE trunk piece from the ground up into the middle of the crown (owner 2026-11-16: the trunk ended in a flat
  // stump with thinner limbs stuck on): it twists (an S that leans one way low and another way high), gets thinner
  // as it rises and carries on as the leader; the limbs grow out of its side.
  const lTop = [lean[0] + Math.cos(tw) * R * 0.16, top - 0.75 * (T.crown * crownK), lean[2] + Math.sin(tw) * R * 0.16];
  const trunk = { trunk: true, pts: [[0, -0.3, 0], [-sx * 0.3, fork[1] * 0.4, -sz * 0.3], fork,
      [fork[0] + Math.cos(tw) * 0.9, fork[1] + (lTop[1] - fork[1]) * 0.45, fork[2] + Math.sin(tw) * 0.9], lTop],
    rads: [r0, r0 * 0.84, r0 * 0.7, r0 * 0.42, r0 * 0.06] };
  trunk.A = trunk.pts[0]; trunk.r0 = r0;
  const branches = [trunk], leader = trunk;
  const golden = 2.39996, a0 = r() * 6.283;
  const origins = [[trunk, 0.44, 0.82], [trunk, 0.53, 0.72], [trunk, 0.64, 0.66], [trunk, 0.76, 0.6]];   // big first limb low, the others higher up
  if (r() < 0.4) origins.pop();
  origins.forEach(([par, t, k], i) => {
    const from = at(par, t), lr = radAt(par, t) * k * T.limb;
    const a = a0 + i * golden + (r() - 0.5) * 0.5, d = [Math.cos(a), 0, Math.sin(a)], sd = [-d[2], 0, d[0]];
    const reach = R * (0.5 + r() * 0.16), endY = Math.max(from[1] + 0.8, top - 1.3 * (T.crown * crownK) + r() * 0.35);
    const C = reachIn([lean[0] + d[0] * reach, endY, lean[2] + d[2] * reach], R * 0.7);
    const sw = (r() < 0.5 ? -1 : 1) * reach * (0.2 + r() * 0.25);   // bends sideways too, not a flat arc
    const B = [from[0] + (C[0] - from[0]) * 0.62 + sd[0] * sw, from[1] + (C[1] - from[1]) * (0.05 + r() * 0.15), from[2] + (C[2] - from[2]) * 0.62 + sd[2] * sw];   // out low first, then up
    const limb = { A: from, B, C, r0: lr, r1: lr * 0.1 };
    branches.push(limb);
    const n = 2; r();   // 2 medium branches per limb (r() kept so the rest of the tree stays the same)
    for (let j = 0; j < n; j++) {
      const tj = 0.3 + 0.5 * (j + r() * 0.6) / n, sf = at(limb, tj), sr = radAt(limb, tj) * (0.55 + r() * 0.15);
      let tip;
      if (j === 0) {
        // one medium branch rises into the middle of the crown (support for the central leaves)
        const ca = a + (r() - 0.5) * 1.6, cr = R * (0.15 + r() * 0.2);
        tip = [lean[0] + Math.cos(ca) * cr, top - (0.55 + r() * 0.4) * (T.crown * crownK), lean[2] + Math.sin(ca) * cr];
      } else {
        const ba = a + (j % 2 ? 1 : -1) * (0.5 + r() * 0.5), fr = Math.hypot(sf[0] - lean[0], sf[2] - lean[2]), o = Math.min(R * 0.72, fr + R * (0.22 + r() * 0.2));
        tip = [lean[0] + Math.cos(ba) * o, top - 1.2 * (T.crown * crownK) + r() * 0.3, lean[2] + Math.sin(ba) * o];
      }
      tip = reachIn(tip, R * 0.72);
      const sB = [sf[0] + (tip[0] - sf[0]) * 0.55 + (r() - 0.5) * 1.4, sf[1] + (tip[1] - sf[1]) * (0.1 + r() * 0.25), sf[2] + (tip[2] - sf[2]) * 0.55 + (r() - 0.5) * 1.4];
      const sub_ = { A: sf, B: sB, C: tip, r0: sr, r1: sr * 0.1 };
      branches.push(sub_);
      for (let q = 0; q < T.twigs; q++) {
        const tq = 0.35 + 0.5 * (q + r() * 0.7) / T.twigs, tf = at(sub_, tq);
        const ta = a + (r() - 0.5) * 3, fr = Math.hypot(tf[0] - lean[0], tf[2] - lean[2]), o = Math.min(R * 0.72, fr + R * (0.1 + r() * 0.14));
        const twig = [lean[0] + Math.cos(ta) * o, Math.max(tf[1] + 0.3, top - 1.15 * (T.crown * crownK) + r() * 0.4), lean[2] + Math.sin(ta) * o];
        const rad = radAt(sub_, tq) * 0.65;
        branches.push({ A: tf, B: [(tf[0] + twig[0]) / 2, tf[1] + (twig[1] - tf[1]) * 0.3, (tf[2] + twig[2]) / 2], C: twig, r0: rad, r1: rad * 0.12, twig: true });
      }
    }
  });
  // model wood: extra leaf clumps exactly where the model's branches end (where its own leaves grew), so no branch end
  // shows bare under the umbrella with sky between it and the leaves (owner 2026-11-16: "some canopies are disconnected")
  if (MODEL) {
    const f = seed % 2 ? -1 : 1, cells = new Map();
    for (const p of MODEL.leaves) {
      const k = Math.floor(p[0] * f / 1.6) + ',' + Math.floor(p[1] / 1.2) + ',' + Math.floor(p[2] / 1.6), e = cells.get(k) || { s: [0, 0, 0], n: 0 };
      e.s = add(e.s, [p[0] * f, p[1], p[2]]); e.n++; cells.set(k, e);
    }
    let rimLo = 1e9;   // bottom of the umbrella: only the band just under it gets extra clumps (lower ones made bushes)
    for (const o of blobs) rimLo = Math.min(rimLo, o.c[1] - o.r[1]);
    for (const e of cells.values()) {
      if (e.n < 8) continue;
      const c = mul(e.s, 1 / e.n);
      if (c[1] < rimLo - 0.7) continue;
      const inside = blobs.some(o => { const q = [(c[0] - o.c[0]) / o.r[0], (c[1] - o.c[1]) / o.r[1], (c[2] - o.c[2]) / o.r[2]]; return q[0] * q[0] + q[1] * q[1] + q[2] * q[2] < 0.6; });
      if (inside) continue;
      const rr = 1.0 + r() * 0.35;
      blobs.push({ c, r: [rr, 0.7 + r() * 0.2, rr], lump: 0.12 + r() * 0.1, lobes: [0, 1, 2].map(() => ({ d: norm([r() - 0.5, r() - 0.5, r() - 0.5]), f: 1.5 + r() * 2, p: r() * 6.283 })) });
    }
  }
  // middle of all the leaves (for the soft "puffy" light direction), crown height range (for the dark underside)
  let centre = [0, 0, 0], w = 0, yLo = 1e9, yHi = -1e9;
  for (const b of blobs) { const k = b.r[0] * b.r[1]; centre = add(centre, mul(b.c, k)); w += k; yLo = Math.min(yLo, b.c[1] - b.r[1]); yHi = Math.max(yHi, b.c[1] + b.r[1]); }
  const plan = { H, R, blobs, branches, centre: mul(centre, 1 / w), yLo, yHi, seed };
  plans.set(key, plan);
  return plan;
}

// ---- 2. turning the plan into triangles -------------------------------------------------------------------
function writer() {
  const pos = [], nor = [], uv = [], info = [], idx = [];
  return {
    v(p, n, u, v, kind, shade) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(u, v); info.push(kind, shade, 0); return pos.length / 3 - 1; },
    t(a, b, c) { idx.push(a, b, c); },
    count() { return idx.length / 3; },
    done() {
      const n = pos.length / 3;
      return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uv), info: new Float32Array(info), index: n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), triangles: idx.length / 3 };
    },
  };
}

// one smooth branch: rings along the curve, sides by thickness and detail level, a rounded tip
const SIDES = [[14, 6], [9, 5], [6, 4], [4, 3]];   // [most, fewest] sides per level
const RING = [0.3, 0.6, 1.2, 3];                    // metres between rings per level
function addBranch(w, b, lod, flareSeed) {
  const [most, fewest] = SIDES[lod];
  if (lod >= 2 && b.twig) return;
  if (lod === 3 && !b.trunk && b.r0 < 0.18) return;
  const sides = Math.max(b.twig ? 3 : fewest, Math.min(most, Math.round(b.r0 * 30)));
  let length = 0; for (let i = 1; i <= 16; i++) length += len(sub(at(b, i / 16), at(b, (i - 1) / 16)));
  const segs = Math.max(lod === 0 ? 4 : 2, Math.ceil(length / (RING[lod] * (b.r0 < 0.12 ? 2.2 : 1))));   // thin twigs need fewer rings
  let side = null, along = 0, prev = at(b, 0), rad = radAt(b, 0);
  const rings = [];
  for (let s = 0; s <= segs; s++) {
    const t = s / segs, p = at(b, t);
    along += len(sub(p, prev)); prev = p;
    const tan = norm(sub(at(b, Math.min(1, t + 0.01)), at(b, Math.max(0, t - 0.01))));
    side = side ? norm(sub(side, mul(tan, side[0] * tan[0] + side[1] * tan[1] + side[2] * tan[2]))) : norm(cross(tan, Math.abs(tan[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const up = cross(tan, side);
    rad = radAt(b, t);
    const ring = [];
    const shade = 0.95 - 0.12 * Math.max(0, Math.min(1, (p[1] - 4) / 4));   // a touch darker up in the crown's shade
    for (let k = 0; k <= sides; k++) {
      const a = (k % sides) / sides * 6.283;
      let rr = rad;
      if (b.trunk) {
        // root flare with buttress roots at the foot, and a slightly uneven (not perfectly round) trunk
        const foot = Math.max(0, 1 - Math.max(0, p[1]) / (b.r0 * 2.2));
        rr *= 1 + foot * foot * (0.55 + 0.35 * Math.sin(a * 5 + flareSeed)) + 0.06 * Math.sin(a * 3 + flareSeed * 2 + t * 4);
      }
      const n = add(mul(side, Math.cos(a)), mul(up, Math.sin(a)));
      ring.push(w.v(add(p, mul(n, rr)), n, k / sides, along, 2, shade));   // k = sides: seam copy, the bark wraps cleanly
    }
    rings.push(ring);
  }
  for (let s = 0; s < segs; s++) for (let k = 0; k < sides; k++) {
    const a = rings[s][k], bb = rings[s][k + 1], c = rings[s + 1][k], d = rings[s + 1][k + 1];
    w.t(a, bb, c); w.t(bb, d, c);   // outward-facing (the other order drew the wood inside-out: ledges and 'pipe openings')
  }
  // rounded tip: no flat cut end ever shows
  const tipP = at(b, 1), tipT = norm(sub(tipP, at(b, 0.97))), apex = w.v(add(tipP, mul(tipT, Math.max(0.02, rad * 0.9))), tipT, 0.5, along, 2, 0.9), last = rings[segs];
  for (let k = 0; k < sides; k++) w.t(last[k], last[k + 1], apex);
}

// how far a crown clump's lumpy outline sticks out in direction d
const lumpAt = (b, d) => { let s = 0; for (const l of b.lobes) s += Math.sin(l.f * (d[0] * l.d[0] + d[1] * l.d[1] + d[2] * l.d[2]) * Math.PI + l.p); return 1 + b.lump * s / 3; };
const area = (b) => 4 * Math.PI * Math.pow((2 * Math.pow(b.r[0] * b.r[1], 1.6) + Math.pow(b.r[0] * b.r[0], 1.6)) / 3, 1 / 1.6);

// leaf cards spread evenly over the clumps, each shaded by how high it sits in the crown; plus a small dark solid
// filler in each clump on the lower levels (their fewer, bigger cards would otherwise show holes)
function addLeaves(w, plan, lod, cards = ACACIA_TUNE.cards, cardSize = ACACIA_TUNE.cardSize, fillers = true) {
  const T = { cardSize }, N = cards[lod], r = rngOf(plan.seed * 31 + 5 + lod);
  const areas = plan.blobs.map(area), total = areas.reduce((a, b) => a + b, 0);
  const size = T.cardSize * Math.sqrt(2.4 * total / N);
  const crownShade = (y) => { const t = Math.min(1, Math.max(0, (y - plan.yLo) / (plan.yHi - plan.yLo))); return 0.42 + 0.68 * smooth(t); };
  plan.blobs.forEach((b, bi) => {
    const share = N * areas[bi] / total, want = fillers ? Math.max(2, Math.round(share)) : Math.floor(share + r()), u0 = r(), v0 = r();   // baobabs (no fillers): many small clumps, so small ones may get no card far away
    let made = 0;
    for (let i = 0; made < want && i < want * 4; i++) {
      const u = (u0 + i * 0.7548776662) % 1, v = (v0 + i * 0.5698402910) % 1, z = 1 - 2 * u, s = Math.sqrt(1 - z * z);
      const d = [s * Math.cos(6.283 * v), z, s * Math.sin(6.283 * v)], k = lumpAt(b, d) * (0.88 + r() * 0.14);
      const p = [b.c[0] + d[0] * b.r[0] * k, b.c[1] + d[1] * b.r[1] * k, b.c[2] + d[2] * b.r[2] * k];
      let hidden = false;   // inside another clump: nobody sees it
      for (let j = 0; j < plan.blobs.length && !hidden; j++) { if (j === bi) continue; const o = plan.blobs[j], q = [(p[0] - o.c[0]) / o.r[0], (p[1] - o.c[1]) / o.r[1], (p[2] - o.c[2]) / o.r[2]]; hidden = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] < 0.72; }
      if (hidden) continue;
      made++;
      const n = norm(add(d, mul([r() - 0.5, r() - 0.5, r() - 0.5], 1.8))), roll = r() * 6.283, h = size * (0.85 + r() * 0.3) * 0.5;
      const t0 = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b0 = cross(n, t0), cs = Math.cos(roll) * h, sn = Math.sin(roll) * h;
      const tt = add(mul(t0, cs), mul(b0, sn)), uu = add(mul(t0, -sn), mul(b0, cs));
      const shade = crownShade(p[1]) * (0.93 + r() * 0.14);
      const puffy = norm(add(norm(sub(p, plan.centre)), norm(sub(p, b.c))));
      const ids = [sub(sub(p, tt), uu), sub(add(p, tt), uu), add(sub(p, tt), uu), add(add(p, tt), uu)].map((q, c) => w.v(q, puffy, c & 1, c >> 1, 0, shade));
      w.t(ids[0], ids[1], ids[2]); w.t(ids[2], ids[1], ids[3]);
    }
    if (lod > 0 && fillers) {
      const V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], F = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
      const ids = V.map(d => { const p = [b.c[0] + d[0] * b.r[0] * 0.45, b.c[1] + d[1] * b.r[1] * 0.45, b.c[2] + d[2] * b.r[2] * 0.45]; return w.v(p, norm(add(norm(sub(p, plan.centre)), d)), 0.5, 0.5, 1, 0.85 * crownShade(p[1])); });   // smaller and leaf-coloured: at 0.6 size and half brightness they showed as dark diamonds in far crowns (owner 2026-11-16)
      for (const f of F) w.t(ids[f[0]], ids[f[1]], ids[f[2]]);
    }
  });
}

// ---- 3. the same tree from a real model's wood (acacia-model.js: owner picked "use the model") ---------------
// wood = the model's trunk and branches (its own level copies); leaves = fluffy leaf cards where the model's leaves
// grow; odd seeds are mirrored, so the two looks in the game differ
let MODEL = null;
const LEAVES_FROM_MODEL = typeof location !== 'undefined' && /[?&]acacialeaves=model/.test(location.search);   // &acacialeaves=model = leaves at the model's own leaf spots
export function setAcaciaModel(m) {
  // where the wood reaches in the crown: the crown is centred over it and made wide enough to cover every branch end
  const P = m.wood.pos; let cx = 0, cz = 0, n = 0, top = 0;
  for (let i = 0; i < P.length; i += 3) top = Math.max(top, P[i + 1]);
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] > top * 0.55) { cx += P[i]; cz += P[i + 2]; n++; }
  cx /= n; cz /= n;
  let reach = 0;
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] > top * 0.45) reach = Math.max(reach, Math.hypot(P[i] - cx, P[i + 2] - cz));
  m.cx = cx; m.cz = cz; m.reach = reach;
  MODEL = m; plans.clear();
}
export const acaciaModelOn = () => !!MODEL;
function buildFromModel(seed, level) {
  const T = ACACIA_TUNE, w = writer(), M = MODEL, flip = seed % 2 ? -1 : 1, r = rngOf(seed * 13 + level);
  // wood
  const { pos, nor, uv, levels } = M.wood, ids = levels[Math.min(level, levels.length - 1)], map = new Map();
  const vert = (i) => {
    if (!map.has(i)) map.set(i, w.v([pos[i * 3] * flip, pos[i * 3 + 1], pos[i * 3 + 2]], [nor[i * 3] * flip, nor[i * 3 + 1], nor[i * 3 + 2]], uv[i * 2], uv[i * 2 + 1] * 4, 2, 0.95 - 0.12 * Math.max(0, Math.min(1, (pos[i * 3 + 1] - 4) / 4))));
    return map.get(i);
  };
  for (let t = 0; t < ids.length; t += 3) { const a = vert(ids[t]), b = vert(ids[t + 1]), c = vert(ids[t + 2]); flip > 0 ? w.t(a, b, c) : w.t(a, c, b); }
  // leaves: the umbrella crown of leaf clumps made for this tree (owner 2026-11-16: "replace its leaves with the
  // leaves you made"), not the model's own leaf spots
  if (!LEAVES_FROM_MODEL) { addLeaves(w, planOf(seed), level); return w.done(); }
  const L = M.leaves;
  if (!M.order) {   // one fixed spread-out order, so every lower level is an even subset of the one above
    const o = L.map((_, i) => i), rr = rngOf(99);
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    let c = [0, 0, 0], lo = 1e9, hi = -1e9, rx = 0, rz = 0;
    for (const p of L) { c = add(c, p); lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    c = mul(c, 1 / L.length);
    for (const p of L) { rx = Math.max(rx, Math.abs(p[0] - c[0])); rz = Math.max(rz, Math.abs(p[2] - c[2])); }
    // clumps for the solid fillers: leaves gathered in 2 m cells
    const cells = new Map();
    for (const p of L) { const key = Math.floor(p[0] / 2) + ',' + Math.floor(p[1] / 1.5) + ',' + Math.floor(p[2] / 2), e = cells.get(key) || { s: [0, 0, 0], n: 0 }; e.s = add(e.s, p); e.n++; cells.set(key, e); }
    M.order = o; M.centre = c; M.lo = lo; M.hi = hi; M.area = 2.6 * Math.PI * rx * rz;
    M.clumps = [...cells.values()].filter(e => e.n >= 6).map(e => mul(e.s, 1 / e.n));
  }
  const N = Math.min(T.cards[level], L.length * 3), size = T.cardSize * Math.sqrt(2.4 * M.area / N);
  const shadeAt = (y) => { const t = Math.min(1, Math.max(0, (y - M.lo) / (M.hi - M.lo))); return 0.42 + 0.68 * smooth(t); };
  for (let i = 0; i < N; i++) {
    const src = L[M.order[i % L.length]], j = i >= L.length ? 0.45 : 0.22;
    const p = [src[0] * flip + (r() - 0.5) * j * 2, src[1] + (r() - 0.5) * j, src[2] + (r() - 0.5) * j * 2];
    const out = norm([(p[0] - M.centre[0] * flip), (p[1] - M.centre[1]) * 2.2, p[2] - M.centre[2]]);
    const n = norm(add(out, mul([r() - 0.5, r() - 0.5, r() - 0.5], 1.8))), roll = r() * 6.283, h = size * (0.85 + r() * 0.3) * 0.5;
    const t0 = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b0 = cross(n, t0), cs = Math.cos(roll) * h, sn = Math.sin(roll) * h;
    const tt = add(mul(t0, cs), mul(b0, sn)), uu = add(mul(t0, -sn), mul(b0, cs)), shade = shadeAt(p[1]) * (0.93 + r() * 0.14);
    const q = [sub(sub(p, tt), uu), sub(add(p, tt), uu), add(sub(p, tt), uu), add(add(p, tt), uu)].map((v, c) => w.v(v, out, c & 1, c >> 1, 0, shade));
    w.t(q[0], q[1], q[2]); w.t(q[2], q[1], q[3]);
  }
  if (level > 0) {   // small dark solid filler in each leaf clump, so the fewer, bigger far cards show no holes
    const V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], F = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
    for (const c0 of M.clumps) {
      const c = [c0[0] * flip, c0[1], c0[2]];
      const q = V.map(d => { const p = [c[0] + d[0] * 0.8, c[1] + d[1] * 0.45, c[2] + d[2] * 0.8]; return w.v(p, norm(add(norm(sub(p, [M.centre[0] * flip, M.centre[1], M.centre[2]])), d)), 0.5, 0.5, 1, 0.5 * shadeAt(p[1])); });
      for (const f of F) flip > 0 ? w.t(q[f[0]], q[f[1]], q[f[2]]) : w.t(q[f[0]], q[f[2]], q[f[1]]);
    }
  }
  return w.done();
}

// treegen.js asks for builder levels: lod 0 near (between = the app's level 1), 1 middle, 2 far
function build(seed, lod, between) {
  const level = lod === 0 ? (between ? 1 : 0) : lod + 1;   // 0 near, 1 between, 2 middle, 3 far
  if (MODEL) return buildFromModel(seed, level);
  const plan = planOf(seed), w = writer();
  for (const b of plan.branches) addBranch(w, b, level, seed % 7);
  addLeaves(w, plan, level);
  return w.done();
}

setTreeBuilder('acacia', { info: (seed) => { if (MODEL) { const ys = MODEL.leaves.map(p => p[1]), xs = MODEL.leaves.map(p => Math.hypot(p[0], p[2])); return { height: Math.max(...ys), reach: Math.max(...xs) }; } const p = planOf(seed); return { height: p.H, reach: p.R }; }, build });
export const clearAcaciaPlans = () => plans.clear();

// leaf picture: 'birch' = the sandbox's birch leaves (default), undefined = the picture of the chosen tree style
// (Fluffy look: the sandbox's "Fluffy" leaves), 'gm:none' = the sandbox's painted toon leaves
const leafParam = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('acacialeaf') : null;
const LEAF = leafParam === 'style' ? undefined : leafParam === 'toon' ? 'gm:none' : 'birch';
SPECIES[ACACIA] = { built: 'acacia', height: [7.6, 9.2], lean: 0, card: 1.0, leaf: LEAF, noAge: true, hue: 0.06, sat: [0.85, 1.0], bright: [0.88, 1.06] };
// colours from the target picture and Savanna Contemplation's acacia: yellow-olive lit top, olive mid, near-black
// green shade under the crown, red-brown bark
PALETTE[ACACIA] = {
  fluffy: { litColor: '#8fa52a', shadowColor: '#1a2412', highlightColor: '#c4c84a', highlightStart: 0.45, highlightEnd: 1.7, leafShadowDarkness: 0.35 },
  rim: '#e0e890', bark: '#9a5228', game: '#a9b236', toon: ['#a9b83c', '#6f8a26', '#3b5220', '#1c2816', '#6a3420'],
};

// Painted bark on the acacia only (owner 2026-11-16: "a bit of bark texture colors"): dark grooves running up the
// trunk, warm orange-brown ridges where the sun hits, a darker foot. Added to this species' own material, every style.
export function paintAcaciaBark(material) {
  if (material.userData.acaciaBark) return;
  material.userData.acaciaBark = true;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('diffuseColor.rgb = bark * vInfo.y;', `{
          float barkAng = atan(puffyDir.z, puffyDir.x) + vWorldPos.y * 0.45;   // grooves spiral a little (twisting trunk)
          float g1 = texture2D(uNoiseMap, vec2(barkAng * 1.6 + vTree.x * 3.0, vWorldPos.y * 0.9)).r;
          float g2 = texture2D(uNoiseMap, vec2(barkAng * 3.4 + vTree.x * 5.0, vWorldPos.y * 2.4)).r;
          float grain = g1 * 0.6 + g2 * 0.4;
          bark *= mix(0.7, 1.22, smoothstep(0.3, 0.7, grain));
          bark = mix(bark, vec3(0.72, 0.30, 0.10), 0.45 * smoothstep(0.55, 0.78, grain) * smoothstep(-0.2, 0.6, lightAlignment));
          bark = mix(bark, vec3(0.06, 0.025, 0.012), 0.55 * smoothstep(0.32, 0.16, g2));
          bark *= mix(0.7, 1.0, smoothstep(0.0, 0.25, vLocalY));
        }
        diffuseColor.rgb = bark * vInfo.y;`);
  };
}

// Painted crown on the acacia (owner 2026-11-17: "tree could be painted", circled the speckled leafy crown): like the
// target picture, the crown is laid in a few flat colour masses instead of many lit and shaded leaf specks: pale
// yellow-olive on top where the sun hits, olive below it, deep green under the crown, near-black in its belly. The
// mass edges follow big soft brush shapes (world noise about 3 m across), not single leaf cards, so they read as paint.
// The leaf picture still cuts the crown's outline. Exact colours (no tone curve), so they match the picked ones.
// Also used by the Savanna painted bushes (they share this material), with their own per-plant tint kept.
const lin = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return `vec3(${[n >> 16, (n >> 8) & 255, n & 255].map(v => f(v).toFixed(4)).join(', ')})`; };
export function paintAcaciaLeaves(material) {
  if (material.userData.acaciaLeaves) return;
  material.userData.acaciaLeaves = true;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    sh.uniforms.uPaintedSurfacePhase = PAINTED_SURFACE_PHASE;
    sh.fragmentShader = 'uniform float uPaintedSurfacePhase;\n' + sh.fragmentShader.replace(TREE_RIM_HOOK, `
      if (vInfo.x < 1.5) {
        // v2 (owner 2026-11-17 "make the trees more painted"): colours measured from ref-6's acacia (mostly warm dark
        // olive, yellow-olive tops, near-black only as a thin belly; was 40% near-black + lime tops), and bigger brush
        // masses (noise ~2-3x larger, less weight on each leaf card's own facing, which made the speckle)
        float crownH = clamp((vInfo.y - 0.42) / 0.68, 0.0, 1.0);
        float brushSoft = 1.0 - 0.45 * uTreeSoft;
        float brush = texture2D(uNoiseMap, vWorldPos.xz * 0.045 + vec2(vWorldPos.y * 0.03, 0.37)).r * 0.7
                    + texture2D(uNoiseMap, vWorldPos.xz * 0.12 + vec2(0.71, vWorldPos.y * 0.08)).r * 0.3 - 0.5;
        float tone = crownH * 0.78 + puffyDir.y * 0.16 + lightAlignment * 0.08 + brush * 0.42 * brushSoft + 0.12;
        // Softness (savanna-lighting.js TREE_SOFT, declared by fluffy-trees.js gameLook): the flat colour masses melt
        // into each other instead of meeting on a hard line
        float sw = 0.10 * uTreeSoft;
        vec3 pc = ${lin('#2f301e')};
        pc = mix(pc, ${lin('#434a1a')}, smoothstep(0.13 - sw, 0.16 + sw, tone));
        pc = mix(pc, ${lin('#5a6219')}, smoothstep(0.40 - sw, 0.43 + sw, tone));
        pc = mix(pc, ${lin('#7a8420')}, smoothstep(0.63 - sw, 0.66 + sw, tone));
        pc = mix(pc, ${lin('#9aa030')}, smoothstep(0.86 - sw, 0.89 + sw, tone));
        if (uPaintedSurfacePhase > 1.5) {
          // Savanna Parallax 3D night: the crowns keep a dark green (deep green below, a muted moonlit olive-green on top),
          // darker than the olive ground, never pale blue (was #1b2638 to #455468, which looked frosted)
          float lift = smoothstep(0.25, 0.95, tone);
          pc = mix(${WANDERLUST_NIGHT ? lin('#10242e') : lin('#1b2638')}, ${WANDERLUST_NIGHT ? lin('#2f5660') : lin('#455468')}, lift);   /* night target picture: deep green with lighter green tops (the blue-green try was #16273a to #38525e) */   // Savanna 2: was green #1a2e22 to #3f5e30 (owner 2026-11-22 'night is like green, does not make sense')
          // follows the REAL moon (owner 2026-11-22 "still too bright, feels there's a source of light from unknown
          // location": the night crown was one painted green, the same from every side). uLightDirection is the moon at
          // night: the side facing it keeps the moonlit green, the side away from it falls to a dark blue-green shape
          pc *= mix(vec3(0.55, 0.62, 0.80), vec3(1.05, 1.08, 1.02), smoothstep(-0.25, 0.75, lightAlignment));
        } else if (uPaintedSurfacePhase > 0.5) {
          float rim = smoothstep(0.15, 0.85, lightAlignment) * smoothstep(0.35, 0.95, tone);
          // Savanna Parallax 3D sunset: dark brown-maroon crowns (theme.js standing #3c0f08) with a thin warm orange rim
          // (was blue-purple #30212a, which read as a flat stain)
          pc = mix(${lin('#2c0f0a')}, ${lin('#5e2412')}, smoothstep(0.3, 0.94, tone));
          // follows the REAL sun (uLightDirection = the sun light, so the Manual sun sliders move it): the side facing the sun
          // is warmer and brighter, the side away from it darker, instead of one flat maroon
          float duskSunLit = smoothstep(-0.25, 0.75, lightAlignment);
          pc *= mix(vec3(0.60, 0.45, 0.50), vec3(1.65, 1.10, 0.62), duskSunLit);
          pc = mix(pc, ${lin('#d0702a')}, rim * 0.7);
        }
        gl_FragColor.rgb = treeTint(pc, vTree.x + vInfo.z, vTree.y, vTree.z);
      } else if (uPaintedSurfacePhase > 1.5) {
        gl_FragColor.rgb *= ${WANDERLUST_NIGHT ? 'vec3(0.22, 0.22, 0.32)' : 'vec3(0.35, 0.54, 0.83)'};   // Savanna 2 night (Savanna Parallax 3D night): dark warm brown-maroon trunks, was a near black blue
      } else if (uPaintedSurfacePhase > 0.5) {
        gl_FragColor.rgb *= vec3(0.62, 0.36, 0.24);
      }
      ${TREE_RIM_HOOK}`);
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => (key ? key() : '') + '-acacia-painted-v9';
}

// shared with fluffy-baobab.js (same kind of tree, other shape)
export { writer, addLeaves, rngOf };
