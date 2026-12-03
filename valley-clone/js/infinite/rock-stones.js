// Boulders: a handful of stone shapes made once, then copied many times (one draw call per shape).
// placeStones is plain JS (runs in a worker later); makeStoneShapes needs Three.js (main thread).
import { rockShareAt, noise } from './rock-skin.js';

// stone shapes: a ball pushed about by noise, chiselled flat on a few sides, squashed, flat underneath
export function makeStoneShapes(THREE, mergeVertices, count = 5, seed = 7) {
  const out = [];
  for (let k = 0; k < count; k++) {
    let g = new THREE.IcosahedronGeometry(1, 1);   // 80 triangles: boulders are many, keep them cheap
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.getAttribute('position'), v = new THREE.Vector3();
    const cuts = [0, 1, 2, 3].map(c => new THREE.Vector3(Math.sin(k * 7 + c * 2.1), Math.sin(k * 3 + c * 1.3) * 0.6 + 0.2, Math.cos(k * 5 + c * 1.7)).normalize());
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = noise(v.x * 1.6 + k * 10, v.z * 1.6 + v.y * 1.3, seed + k) - 0.5;
      v.multiplyScalar(1 + n * 0.45);
      for (const c of cuts) { const d = v.dot(c) - 0.72; if (d > 0) v.addScaledVector(c, -d * 0.85); }   // flat faces
      v.y *= 0.58 + 0.12 * Math.sin(k * 2.3);
      if (v.y < -0.18) v.y = -0.18 + (v.y + 0.18) * 0.25;                  // flat bottom (sits in the ground)
      v.x *= 1 + 0.25 * Math.sin(k * 1.7);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    g.setAttribute('shade', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
    out.push(g);
  }
  return out;
}

// where the stones go inside one square: piled at the foot of the rock, and a few in the shallow sea under it.
// returns a flat list: x, y, z, size, turn, shape number (6 numbers per stone)
export function placeStones(land, x0, z0, size, shapes, opts = {}) {
  const out = [], step = 7, seed = opts.seed ?? 7;
  for (let z = z0; z < z0 + size; z += step) for (let x = x0; x < x0 + size; x += step) {
    const r1 = noise(x * 0.71, z * 0.71, seed + 41), r2 = noise(x * 0.53, z * 0.53, seed + 43);
    const px = x + (noise(x * 0.9, z * 0.9, seed + 45) - 0.5) * step * 1.6, pz = z + (r2 - 0.5) * step * 1.6;
    const h = land.height(px, pz);
    if (h < -6) continue;
    const share = rockShareAt(land, px, pz, opts);
    if (share > 0.35) continue;
    const e = 4, gx = (land.height(px + e, pz) - land.height(px - e, pz)) / (2 * e), gz = (land.height(px, pz + e) - land.height(px, pz - e)) / (2 * e);
    const gl = Math.hypot(gx, gz) || 1;
    const upAt = d => rockShareAt(land, px + gx / gl * d, pz + gz / gl * d, opts);   // rock further uphill?
    let s = 0;
    if (h > 0.3 && upAt(10) > 0.5 && r1 < 0.6) s = 1.4 + 3.2 * r2;                    // pile at the foot
    else if (h <= 0.3 && upAt(22) > 0.5 && r1 < 0.32) s = 0.9 + 2.6 * r2;             // in the sea below the cliff
    if (!s) continue;
    out.push(px, h - s * 0.22, pz, s, r1 * 40, Math.floor(r2 * 997) % shapes);
  }
  return out;
}
