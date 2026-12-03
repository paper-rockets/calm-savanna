// More smooth trees, same style as trees_lowpoly.js:
//   warm places: palm, date palm, saguaro and barrel cactus, cypress (pines are in trees_pines.js)
// (umbrella pine, olive and acacia are smoothTree options, see trees_sandbox.js)
import * as THREE from 'three';
import { paint, at, tube, cached, arrays, knot, barkPair, leafPair, outDir, bend, ID, UP, TEX_WOOD } from './trees_lowpoly.js';
import { mix, shade } from './builder.js';

const TAU = Math.PI * 2;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

// shape turned round the up axis from a side outline [[radius, height], ...]; `wave` makes a scalloped rim
export function turned(key, outline, seg, wave = 0, waves = 7) {
  return cached(key, () => {
    const g = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    if (wave) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        _v.fromBufferAttribute(pos, i);
        const r = Math.hypot(_v.x, _v.z), edge = Math.max(0, 1 - _v.y / 0.25);   // only near the bottom rim
        _v.y -= wave * edge * (0.5 + 0.5 * Math.cos(Math.atan2(_v.z, _v.x) * waves)) * r;
        pos.setXYZ(i, _v.x, _v.y, _v.z);
      }
    }
    g.computeVertexNormals();
    return arrays(g);
  });
}
export const trunkPiece = (B, pts, r0, r1, bark, flare = 0, ribs = 0, radial = 8) => {
  const [lo, hi] = barkPair(bark), T = tube(pts, r0, r1, radial, 7, flare, ribs);
  paint(B, T.geo, ID, lo, hi, TEX_WOOD);
  return T.curve;
};
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- warm places
// palm: a curving ringed trunk and a crown of long arching leaves, a few coconuts
const leafStrip = (feathered = true) => cached(feathered ? 'palm-feathered' : 'palmleaf', () => {
  // a long leaf: wide in the middle, a soft fold down its centre, arching down toward the tip
  const N = 8, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, w = 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.04)) ** 0.8, x = t, y = 0.35 * t - 0.75 * t * t;
    pos.push(x, y - w * 0.25, -w, x, y + 0.03, 0, x, y - w * 0.25, w);
  }
  if (feathered) {
    pos.length=0;
    const arch=t=>.48*t-.95*t*t;
    const tri=(a,b,c)=>{const j=pos.length/3;pos.push(...a,...b,...c);idx.push(j,j+1,j+2);};
    // Narrow curved midrib, with paired tapered leaflets and gaps along the rim.
    for(let i=0;i<N;i++){
      const t=i/N,u=(i+1)/N,w=.014*(1-t*.7);
      const a=[t,arch(t),-w],b=[u,arch(u),-w],c=[u,arch(u),w],d=[t,arch(t),w];
      tri(a,b,c);tri(a,c,d);
    }
    for(let i=1;i<=N;i++)for(const side of [-1,1]){
      const t=i/(N+1),w=.52*Math.sin(Math.PI*t)**.7;
      const root=[t-.04,arch(t-.04),0], tip=[Math.min(1,t+.15),arch(t)-w*.23,side*w];
      const fold=[t+.055,arch(t)+.025,side*w*.5], heel=[t+.05,arch(t+.05),0];
      tri(root,fold,tip);tri(heel,tip,fold);
    }
  } else for (let i = 0; i < N; i++) { const a = i * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // both faces, so the leaf shows from below too
  const back = g.clone(); back.setIndex(idx.slice().reverse()); back.computeVertexNormals();
  const a = arrays(g), b = arrays(back);
  const p = new Float32Array(a.p.length * 2), n = new Float32Array(a.n.length * 2);
  p.set(a.p); p.set(b.p, a.p.length); n.set(a.n); n.set(b.n, a.n.length);
  return { p, n };
});
export function palm(B, rng, o = {}) {
  const date = o.kind === 'date';
  const [lo, hi] = leafPair(o.leaf || (date ? '#758a51' : '#608d65'));
  const H = (o.height || 1) * (date ? 6 : 6.5) + rng(), dir = rng() * TAU, bendAmt = date ? 0.25 : 1.4 + rng() * 0.6;
  const side = outDir(dir);
  const pts = [V(0, -0.1, 0), V(0, H * 0.35, 0).addScaledVector(side, bendAmt * 0.15), V(0, H * 0.7, 0).addScaledVector(side, bendAmt * 0.5), V(0, H, 0).addScaledVector(side, bendAmt)];
  const curve = trunkPiece(B, pts, date ? 0.36 : 0.3, date ? 0.3 : 0.22, o.bark || '#a07a50', 0.35);
  // rings round the trunk
  const [blo, bhi] = barkPair(shade(o.bark || '#a07a50', 0.85));
  const ring = turned('palm-scar', [[0.96, 0], [1, 0.4], [0.96, 1]], 6);
  for (let t = 0.12; t < 0.97; t += 0.085) {
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t), r = (date ? 0.36 : 0.3) * (1 - t * 0.25);
    _q.setFromUnitVectors(UP, tan);
    paint(B, ring, _m.compose(_p.copy(p), _q, _s.set(r * 1.08, 0.055, r * 1.08)), blo, bhi, TEX_WOOD);
  }
  const top = curve.getPointAt(1);
  knot(B, top, date ? 0.45 : 0.36, shade(lo, 0.9), lo);
  const n = date ? 12 : 9, L = date ? 3.6 : 3.4;
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n + rng() * 0.3, up = date ? 0.5 + (i % 3) * 0.25 : 0.25 + rng() * 0.3;
    paint(B, leafStrip(o.feathered !== false), at(top.x, top.y + 0.1, top.z, L * (0.85 + rng() * 0.3), L * 0.9, L * 0.42, a, 0, up), lo, hi);
  }
  if (!date) for (let i = 0; i < 3; i++) { const a = rng() * TAU; knot(B, V(top.x + Math.cos(a) * 0.3, top.y - 0.3, top.z + Math.sin(a) * 0.3), 0.18, '#5a4024', '#8a6a3a'); }
  else for (let i = 0; i < 4; i++) { const a = rng() * TAU; knot(B, V(top.x + Math.cos(a) * 0.45, top.y - 0.45, top.z + Math.sin(a) * 0.45), 0.24, '#b8641e', '#f0a030'); }
}

// cactus: thick ribbed columns with rounded tops; arms bend out and turn smoothly upward
const roundEnd = (R, k = 0.18) => t => (t < 1 - k ? R : R * Math.sqrt(Math.max(0.02, 1 - ((t - (1 - k)) / k) ** 2)));
export function saguaro(B, rng, o = {}) {
  const c = o.leaf || '#6aa83e', lo = mix(shade(c, 0.6), '#2a5a3a', 0.2), hi = mix(c, '#e8f0a0', 0.3);
  const H = (o.height || 1) * (4.6 + rng() * 1.2), R = 0.5 * (o.thick || 1);
  const column = (pts, r, k) => paint(B, tube(pts, roundEnd(r, k), 0, 12, 14, 0, 10).geo, ID, lo, hi);
  column([V(0, -0.2, 0), V(0, H * 0.5, 0), V(0, H, 0)], R, 0.1);
  const arms = o.arms ?? 2 + (rng() < 0.4 ? 1 : 0), a0 = rng() * TAU;
  for (let i = 0; i < arms; i++) {
    const a = a0 + i * TAU / arms + (rng() - 0.5) * 0.7, d = outDir(a), y0 = H * (0.32 + rng() * 0.22), out = 1.0 + rng() * 0.3, up = H * (0.25 + rng() * 0.2);
    const p0 = V(0, y0, 0);
    column([p0.clone(), p0.clone().addScaledVector(d, out * 0.6).add(V(0, 0.05, 0)), p0.clone().addScaledVector(d, out).add(V(0, 0.5, 0)), p0.clone().addScaledVector(d, out).add(V(0, 0.5 + up, 0))], R * 0.68, 0.16);
  }
}
// barrel cactus: a fat ribbed ball, a little flower crown on top
export function barrel(B, rng, o = {}) {
  const c = o.leaf || '#5a9a3e', lo = mix(shade(c, 0.6), '#2a5a3a', 0.2), hi = mix(c, '#e8f0a0', 0.3);
  const R = (o.size || 1) * (1.0 + rng() * 0.2);
  paint(B, tube([V(0, -0.1, 0), V(0, R * 0.8, 0), V(0, R * 1.5, 0)], t => R * Math.sqrt(Math.max(0.03, 1 - ((t - 0.42) / 0.58) ** 2)) + (t < 0.42 ? R * 0.04 : 0), 0, 14, 10, 0, 12).geo, ID, lo, hi);
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5; knot(B, V(Math.cos(a) * 0.14, R * 1.5, Math.sin(a) * 0.14), 0.1, '#e05a7a', '#ffb0c8'); }
}

// cypress: a tall slim flame shape, soft and smooth
export function cypress(B, rng, o = {}) {
  const [lo, hi] = leafPair(o.leaf || '#3f7a4a'), H = (o.height || 1) * (6 + rng() * 1.5), W = H * 0.2;
  trunkPiece(B, [V(0, -0.1, 0), V(0, 0.5, 0), V(0, 1, 0)], 0.22, 0.18, o.bark || '#7a5a40', 0.5);
  const flame = turned('cypress', [[0.02, 0], [0.32, 0.05], [0.46, 0.2], [0.48, 0.38], [0.38, 0.62], [0.2, 0.86], [0.05, 0.98], [0, 1]], 12, 0.08, 9);
  paint(B, flame, at(0, 0.6, 0, W * 2, H, W * 2, rng() * TAU), lo, hi);
}

