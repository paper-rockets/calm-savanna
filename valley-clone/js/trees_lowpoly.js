// Light trees with smooth soft shading (no visible facets). Three families, from the user's pictures:
//   dome    - twisty curved trunk and branches, smooth dome caps with flat undersides, twigs curling underneath
//   lump    - twisty trunk splitting into a few long thin branches, each holding a soft lumpy crown
//   balloon - short trunk, short branches, long smooth balloon-shaped leaf lobes bunched together
import * as THREE from 'three';
import { col, mix, shade } from './builder.js';

const TAU = Math.PI * 2;
export const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _s = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _M = new THREE.Matrix4(), _N = new THREE.Matrix3();
const _lo = new THREE.Color(), _hi = new THREE.Color(), _k = new THREE.Color();
export const ID = new THREE.Matrix4();
export const TEX_WOOD = 3;   // wood grain channel in the toon material

export function arrays(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const out = { p: g.attributes.position.array, n: g.attributes.normal.array };
  if (g.attributes.shade) out.k = g.attributes.shade.array;   // optional extra light/shadow per corner
  return out;
}

// put a shape into the builder; each corner is coloured from `low` (facing down) to `high` (facing the sky)
export function paint(B, pr, mat, low, high, tex = 0) {
  _M.multiplyMatrices(B.top(), mat);
  _N.getNormalMatrix(_M);
  const bucket = B.bucket('solid');
  const arr = pr.p, nrm = pr.n;
  B._grow(bucket, arr.length / 3);
  _lo.copy(col(low)); _hi.copy(col(high));
  const j = 1 + (B.rng() - 0.5) * 0.08, keep = B.mat;
  B.mat = tex;
  for (let i = 0; i < arr.length; i += 3) {
    _n.set(nrm[i], nrm[i + 1], nrm[i + 2]).applyMatrix3(_N).normalize();
    const t = Math.min(1, Math.max(0, 0.45 + _n.y * 0.6));
    _k.copy(_lo).lerp(_hi, t).multiplyScalar(pr.k ? j * pr.k[i / 3] : j);
    _v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(_M);
    B._put(bucket, _v.x, _v.y, _v.z, _n.x, _n.y, _n.z, _k.r, _k.g, _k.b);
  }
  B.mat = keep;
}
export function at(x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

// smooth tube along a curve, radius running from r0 to r1 (the foot can flare out)
export function tube(points, r0, r1, radial, segs, flare = 0, ribs = 0) {
  const curve = new THREE.CatmullRomCurve3(points);
  const fr = curve.computeFrenetFrames(segs, false);
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), N = fr.normals[i], Bn = fr.binormals[i];
    let r = typeof r0 === 'function' ? r0(t) : r0 + (r1 - r0) * t;
    if (flare && t < 0.3) r *= 1 + flare * (1 - t / 0.3) ** 2;
    for (let k = 0; k < radial; k++) {
      const a = k / radial * TAU, rr = ribs ? r * (1 + 0.07 * Math.cos(a * ribs)) : r, ca = Math.cos(a) * rr, sa = Math.sin(a) * rr;
      pos.push(c.x + N.x * ca + Bn.x * sa, c.y + N.y * ca + Bn.y * sa, c.z + N.z * ca + Bn.z * sa);
    }
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < radial; k++) {
    const a = i * radial + k, b = i * radial + (k + 1) % radial, c = a + radial, d = b + radial;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return { geo: arrays(g), curve };
}

// round knot where a branch leaves its parent
const knotGeo = () => cached('knot', () => arrays(new THREE.SphereGeometry(0.5, 8, 6)));
export function knot(B, p, r, lo, hi) { paint(B, knotGeo(), at(p.x, p.y, p.z, r * 2, r * 2, r * 2), lo, hi, TEX_WOOD); }

// ---------------------------------------------------------------- leaf shapes (made once, reused)
const shapeCache = new Map();
export function cached(key, make) { if (!shapeCache.has(key)) shapeCache.set(key, make()); return shapeCache.get(key); }

// dome cap: round on top, nearly flat underneath, gentle swells so no two look stamped
export const dome = seed => cached('dome' + seed, () => {
  const g = new THREE.SphereGeometry(0.5, 10, 6), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    const k = 1 + 0.05 * Math.sin(_v.x * 9 + seed) * Math.sin(_v.z * 8 + seed * 2);
    pos.setXYZ(i, _v.x * k, _v.y < 0 ? _v.y * 0.2 : _v.y * k, _v.z * k);
  }
  g.computeVertexNormals();
  return arrays(g);
});

// lumpy crown: a ball with a handful of soft swellings (like the sculpted crowns in the picture)
export const lump = (seed, light = false) => cached('lump' + seed + (light ? 'lo' : ''), () => {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const bumps = [];
  for (let i = 0; i < 7; i++) bumps.push(new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.25, rnd() - 0.5).normalize());
  const g = new THREE.SphereGeometry(0.5, light ? 10 : 14, light ? 7 : 9), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).normalize();
    let r = 0.42;
    for (const b of bumps) { const d = Math.max(0, _v.dot(b)); r += 0.07 * d ** 6; }
    if (_v.y < -0.4) r *= 0.9;
    pos.setXYZ(i, _v.x * r, _v.y * r, _v.z * r);
  }
  g.computeVertexNormals();
  return arrays(g);
});

// balloon lobe: a long smooth egg, a bit fatter at the outer end
const balloon = () => cached('balloon', () => {
  const g = new THREE.SphereGeometry(0.5, 12, 8), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    const k = 1 + 0.18 * (_v.y * 2);   // y runs along the lobe
    pos.setXYZ(i, _v.x * k, _v.y, _v.z * k);
  }
  g.computeVertexNormals();
  return arrays(g);
});

export const barkPair = bark => [shade(bark, 0.72), mix(bark, '#f4e4c8', 0.15)];
// leaf colours: cool and deep underneath, warm and sunny on top
export const leafPair = c => [mix(shade(c, 0.62), '#1f5a4a', 0.2), mix(c, '#f6f2a0', 0.2)];
export const outDir = a => new THREE.Vector3(Math.cos(a), 0, Math.sin(a));

// a curving piece from p heading along dir; the end lifts a little, like a reaching branch
export function bend(p, dir, len, rng, wiggle = 0.35) {
  const side = new THREE.Vector3(rng() - 0.5, 0, rng() - 0.5).normalize().multiplyScalar(len * wiggle);
  return [p.clone(),
    p.clone().addScaledVector(dir, len * 0.35).addScaledVector(side, 0.6),
    p.clone().addScaledVector(dir, len * 0.7).addScaledVector(side, -0.3),
    p.clone().addScaledVector(dir, len).addScaledVector(UP, len * 0.18)];
}

// ---------------------------------------------------------------- the tree
// o: { kind: 'dome' | 'lump' | 'balloon', leaf, bark, height (1 = normal), spread (1 = normal), twist (0..1) }
export function smoothTree(B, rng, o = {}) {
  const kind = o.kind || 'dome', H = (o.height || 1), spread = o.spread || 1, twist = o.twist ?? 0.6;
  const capW = o.capW || 1, capH = o.capH || 1, crown = o.crown || 1, depth0 = o.depth ?? 2;
  const [blo, bhi] = barkPair(o.bark || '#8a6448'), [llo, lhi] = leafPair(o.leaf || '#5cb83a');
  const caps = [];
  const limb = (pts, r0, r1, flare = 0) => {
    const T = tube(pts, r0, r1, r0 > 0.15 ? 8 : 5, r0 > 0.15 ? 7 : 4, flare);
    paint(B, T.geo, ID, blo, bhi, TEX_WOOD);
    return T.curve;
  };
  // a branch: starts a little inside its parent, with a round knot hiding the join
  const branch = (pts, r0, r1) => {
    const back = pts[1].clone().sub(pts[0]).normalize().multiplyScalar(-r0 * 1.2);
    pts[0].add(back);
    knot(B, pts[0].clone().addScaledVector(back, -0.6), r0 * 1.35, blo, bhi);
    return limb(pts, r0, r1);
  };

  // trunk: an S-shaped lean (less of one when twist is low)
  const lean = rng() * TAU, TH = (kind === 'balloon' ? 2.4 : kind === 'lump' ? 2.2 : 2.6) * H + rng() * 0.6;
  const tr = kind === 'balloon' ? 0.3 : 0.42;
  const tp = [new THREE.Vector3(0, -0.1, 0),
    outDir(lean).multiplyScalar(0.4 * twist).setY(TH * 0.35),
    outDir(lean + 2.6).multiplyScalar(0.3 * twist).setY(TH * 0.7),
    outDir(lean).multiplyScalar(0.5 * twist).setY(TH)];
  const trunk = limb(tp, tr, tr * 0.62, kind === 'balloon' ? 0.4 : 1.0);
  if (kind !== 'balloon') for (let i = 0, n = 4; i < n; i++) {   // roots spreading into the ground
    const a = i * TAU / n + rng() * 0.6, d = outDir(a);
    limb([new THREE.Vector3(0, 0.45, 0).addScaledVector(d, 0.2), new THREE.Vector3(0, 0.15, 0).addScaledVector(d, 0.65), new THREE.Vector3(0, -0.05, 0).addScaledVector(d, 1.05 + rng() * 0.3)], 0.17, 0.04);
  }
  const top = trunk.getPointAt(1), topDir = outDir(lean).multiplyScalar(0.4 * twist).setY(1).normalize();

  if (kind === 'dome') {
    const grow = (p, dir, len, r, depth) => {
      const curve = branch(bend(p, dir, len, rng, 0.35 * twist + 0.1), r, r * 0.62);
      const end = curve.getPointAt(1), tan = curve.getTangentAt(1);
      if (!depth) { caps.push({ p: end, R: 0.9 + len * 0.33 + rng() * 0.25 }); return; }
      const n = 2 + (rng() < 0.35 ? 1 : 0), a0 = rng() * TAU;
      for (let i = 0; i < n; i++) {
        const a = a0 + i * TAU / n + (rng() - 0.5) * 0.7;
        const d = outDir(a).multiplyScalar((0.9 + rng() * 0.5) * spread).add(tan.clone().multiplyScalar(0.5)).setY(0.55 + rng() * 0.35).normalize();
        grow(end, d, len * (0.72 + rng() * 0.18), r * 0.62, depth - 1);
      }
      if (depth === 2 || rng() < 0.4) {   // a short side branch part-way along, ending in a lower cap
        const d = outDir(rng() * TAU).setY(0.25 + rng() * 0.3).normalize();
        grow(curve.getPointAt(0.45 + rng() * 0.2), d, len * 0.6, r * 0.5, 0);
      }
    };
    grow(top, topDir, 1.9 * spread, 0.26, depth0);
    grow(trunk.getPointAt(0.55), outDir(lean + Math.PI + (rng() - 0.5)).setY(0.35).normalize(), 1.7 * spread, 0.16, 0);
    for (const c of caps) {
      paint(B, dome(Math.floor(rng() * 6)), at(c.p.x, c.p.y + c.R * 0.12, c.p.z, c.R * 2 * capW, c.R * 1.7 * capH, c.R * 2 * capW, rng() * TAU, (rng() - 0.5) * 0.12, (rng() - 0.5) * 0.12), llo, lhi);
      for (let i = 0, nt = rng() < 0.5 ? 1 : 2; i < nt; i++) {   // thin twigs curling out under the cap
        const d = outDir(rng() * TAU), q0 = c.p.clone().addScaledVector(UP, -0.05);
        limb([q0, q0.clone().addScaledVector(d, c.R * 0.45).addScaledVector(UP, -0.15), q0.clone().addScaledVector(d, c.R * 0.85).addScaledVector(UP, 0.05)], 0.06, 0.015);
      }
    }
  } else if (kind === 'lump') {
    // a few long thin branches fanning up, a soft lumpy crown on each
    const n = (o.branches || 3) + (rng() < 0.3 ? 1 : 0), a0 = rng() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * TAU / n + (rng() - 0.5) * 0.6, len = (2.0 + rng() * 1.2) * H * (o.reach || 1);
      const d = outDir(a).multiplyScalar((0.55 + rng() * 0.3) * spread).setY(o.rise || 1).normalize();
      const curve = branch(bend(top, d, len, rng, 0.3 * twist + 0.05), 0.16, 0.08);
      const end = curve.getPointAt(1), R = (1.15 + rng() * 0.5) * crown, fl = o.flat || 1;
      paint(B, lump(Math.floor(rng() * 8)), at(end.x, end.y + R * 0.45 * fl, end.z, R * 2, R * 1.85 * fl, R * 2, rng() * TAU), llo, lhi);
    }
  } else {
    // short branches, each holding a long balloon lobe pointing out and up, plus one upright in the middle
    const n = 5 + Math.floor(rng() * 2), a0 = rng() * TAU;
    const lobe = (p, d, L, R) => {
      _q.setFromUnitVectors(UP, d);
      _m.compose(_p.copy(p).addScaledVector(d, L * 0.45), _q, _s.set(R * 2, L, R * 2));
      paint(B, balloon(), _m, llo, lhi);
    };
    for (let i = 0; i < n; i++) {
      const a = a0 + i * TAU / n + (rng() - 0.5) * 0.5;
      const d = outDir(a).multiplyScalar((0.9 + rng() * 0.4) * spread).setY(0.45 + rng() * 0.5).normalize();
      const curve = branch(bend(top, d, 0.9 + rng() * 0.4, rng, 0.2), 0.1, 0.06);
      lobe(curve.getPointAt(0.7), d, 2.0 + rng() * 0.6, 0.7 + rng() * 0.15);
    }
    lobe(top, new THREE.Vector3((rng() - 0.5) * 0.3, 1, (rng() - 0.5) * 0.3).normalize(), 2.3, 0.9);
  }
}
