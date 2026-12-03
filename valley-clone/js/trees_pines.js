// Pines, in the same smooth style as the leafy trees:
//   tieredPine - stacked thick soft layers; each layer's rim is cut into rounded lobes that droop like
//                branch tips. Few deep lobes = spruce, many shallow ones = scalloped fir.
//   cloudPine  - tall curving reddish trunk, near-level branches ending in soft cloud pads (Scots / Japanese pine)
import * as THREE from 'three';
import { paint, at, cached, arrays, knot, tube, barkPair, outDir, lump, ID, UP, TEX_WOOD } from './trees_lowpoly.js';
import { trunkPiece, V } from './trees_more.js';
import { mix, shade } from './builder.js';

const TAU = Math.PI * 2;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hv = (i, s) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };

// one layer: side outline [radius, height] from the top middle, out over the top, round the rim and back
// underneath. Radius 1, height about 0.8. Lobes are cut only into the outer part, so the middle stays whole.
const PROFILE = [[0.04, 0.62], [0.3, 0.46], [0.58, 0.27], [0.82, 0.09], [0.97, -0.02], [1.0, -0.1], [0.88, -0.17], [0.25, -0.06]];
const RIM = 5;   // index of the outer edge in PROFILE
function tierGeo(lobes, notch, droop, seed) {
  return cached(`ptier${lobes}:${notch}:${droop}:${seed}`, () => {
    const NT = lobes * (lobes > 8 ? 3 : 4), pos = [], shadeA = [], idx = [];
    const fl = []; for (let i = 0; i < lobes; i++) fl.push(0.84 + hv(i, seed) * 0.32);   // branch tips differ in length
    PROFILE.forEach(([r0, y0], k) => {
      for (let j = 0; j < NT; j++) {
        const th = j / NT * TAU, li = Math.round(th * lobes / TAU) % lobes;
        const ln = Math.abs(Math.cos(lobes * th / 2)) ** 0.6;   // 1 in the middle of a lobe, 0 in the cut between two
        const w = ss(0.35, 1, r0), L = 1 - notch * w + notch * w * ln * fl[li];
        const r = r0 * L, y = y0 - droop * r0 * r0 * ln * fl[li];
        pos.push(Math.cos(th) * r, y, Math.sin(th) * r);
        // deeper inside and underneath = darker; lobe tips catch a little more light
        const inner = k <= RIM ? 0.76 + 0.24 * ss(0.1, 0.9, r0) : 0.66;
        shadeA.push(inner + 0.08 * ln * w);
      }
    });
    for (let k = 0; k < PROFILE.length - 1; k++) for (let j = 0; j < NT; j++) {
      const a = k * NT + j, b = k * NT + (j + 1) % NT, c = a + NT, d = b + NT;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('shade', new THREE.Float32BufferAttribute(shadeA, 1));
    g.setIndex(idx); g.computeVertexNormals();
    return arrays(g);
  });
}

// leaf colours for a layer: f = 0 at the bottom (deep, cool) to 1 at the top (fresh, sunny)
function tierCols(dark, light, f) {
  const base = mix(dark, light, 0.22 + 0.75 * f);
  return [mix(shade(base, 0.6), '#183c34', 0.25), mix(base, '#f6f2a8', 0.25)];
}

// o: { height, width, tiers, lobes, notch (0..1), droop, tall (layer height / width), bare (bare trunk part),
//      shrink (how much smaller the top layer is), leaf (top colour), dark (bottom colour), bark, thick }
export function tieredPine(B, rng, o = {}) {
  const H = (o.height || 1) * (6.2 + rng() * 1.2), W = (o.width || 1) * (2.4 + rng() * 0.3);
  const n = o.tiers || 5, lobes = o.lobes || 7, notch = o.notch ?? 0.3, droop = o.droop ?? 0.3, tall = o.tall ?? 0.85;
  const bare = o.bare ?? 0.12, shrink = o.shrink ?? 0.74, dark = o.dark || '#2f7450', light = o.leaf || '#8ccc5e';
  const topY = H * 0.8;
  trunkPiece(B, [V(0, -0.1, 0), V(0, topY * 0.5, 0), V(0, topY, 0)], (o.thick || 1) * (0.2 + H * 0.018), 0.05, o.bark || '#8a4f34', 0.6);
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), R = W * (1 - f * shrink) * (0.95 + rng() * 0.1);
    const y = H * bare + f * (topY - H * bare);
    const [lo, hi] = tierCols(dark, light, f);
    const lb = Math.max(5, lobes - Math.round(f * 2));
    paint(B, tierGeo(lb, notch, droop, i % 3), at((rng() - 0.5) * 0.1, y, (rng() - 0.5) * 0.1, R, R * tall, R, rng() * TAU, (rng() - 0.5) * 0.07, (rng() - 0.5) * 0.07), lo, hi);
  }
  // soft pointed top: a small, tall layer
  const Rt = W * (1 - shrink) * 0.75, [lo, hi] = tierCols(dark, light, 1.05);
  paint(B, tierGeo(5, notch * 0.7, droop, 3), at(0, topY + W * (1 - shrink) * tall * 0.35, 0, Rt, Rt * 2.2, Rt, rng() * TAU), lo, hi);
}

// o: { height, bend (trunk S-curve), low (where the lowest branch starts, 0..1 of the trunk), branches,
//      reach (branch length), pad (pad size), leaf, bark, thick }
export function cloudPine(B, rng, o = {}) {
  const H = (o.height || 1) * (7 + rng() * 1.2), side = outDir(rng() * TAU), bend = o.bend ?? 0.6;
  const bark = o.bark || '#b0643c', [blo, bhi] = barkPair(bark), leaf = o.leaf || '#3f7a4e';
  const pts = [V(0, -0.1, 0), V(0, H * 0.35, 0).addScaledVector(side, 0.5 * bend), V(0, H * 0.7, 0).addScaledVector(side, -0.3 * bend), V(0, H, 0).addScaledVector(side, 0.35 * bend)];
  const R0 = (o.thick || 1) * (0.24 + H * 0.012), rAt = t => R0 * (1 - t * 0.65);
  const trunk = trunkPiece(B, pts, rAt, 0, bark, 0.8);
  // a cloud of needles: one soft flattened lump with two smaller ones tucked beside it
  const pad = (c, R, dir, f) => {
    const base = mix(shade(leaf, 0.85), mix(leaf, '#9ccf6a', 0.35), f);
    const lo = mix(shade(base, 0.6), '#183c34', 0.25), hi = mix(base, '#f2f0a8', 0.22);
    paint(B, lump(Math.floor(rng() * 8), true), at(c.x, c.y + R * 0.2, c.z, R * 2, R * 0.95, R * 2, rng() * TAU), lo, hi);
    const perp = V(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) {
      const q = c.clone().addScaledVector(dir, -R * 0.35).addScaledVector(perp, s * R * 0.7);
      const r = R * (0.62 + rng() * 0.12);
      paint(B, lump(Math.floor(rng() * 8), true), at(q.x, q.y + r * 0.05, q.z, r * 2, r * 0.9, r * 2, rng() * TAU), lo, hi);
    }
  };
  const low = o.low ?? 0.5, nb = o.branches || 5, a0 = rng() * TAU;
  for (let i = 0; i < nb; i++) {
    const f = nb > 1 ? i / (nb - 1) : 0, t = low + f * (0.9 - low) + (rng() - 0.5) * 0.04;
    const p = trunk.getPointAt(t), a = a0 + i * 2.4 + (rng() - 0.5) * 0.5, d = outDir(a);
    const len = (o.reach || 1) * (1.3 + rng() * 0.6) * (1.15 - f * 0.55), r = 0.14 * (1 - f * 0.35);
    const sj = V(-d.z, 0, d.x).multiplyScalar((rng() - 0.5) * len * 0.4);
    const bp = [p.clone().addScaledVector(d, -rAt(t) * 0.5), p.clone().addScaledVector(d, len * 0.35).add(V(0, 0.05, 0)), p.clone().addScaledVector(d, len * 0.75).add(sj).add(V(0, 0.22, 0)), p.clone().addScaledVector(d, len).add(V(0, 0.5, 0))];
    knot(B, p.clone().addScaledVector(d, rAt(t) * 0.6), r * 1.5, blo, bhi);
    const T = tube(bp, r, r * 0.45, 6, 5);
    paint(B, T.geo, ID, blo, bhi, TEX_WOOD);
    pad(bp[3], (o.pad || 1) * (0.9 + rng() * 0.3) * (1.12 - f * 0.4), d, f);
  }
  const top = trunk.getPointAt(1);
  pad(top.clone().add(V(0, 0.1, 0)), (o.pad || 1) * 1.05, side, 1);
}
