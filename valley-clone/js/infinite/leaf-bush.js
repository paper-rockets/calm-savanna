// Leafy bushes after Super Water (E:\X Water\Super Water\js\plants.js): many leaf cards spread through an ellipsoid,
// every normal pointing away from the centre so the clump shades like one soft ball. Real small leaf shapes (no
// transparency cards), so they run through the same tree material and painted-leaf colours as the forest trees.
import * as THREE from 'three';

function rngFor(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// rx, ry, rz = half sizes of the clump (m); centre sits at height cy; leaf = size of one leaf (m)
export function leafBushGeometry({ rx = 1, ry = 0.75, rz = 1, cy = 0.6, leaves = 90, leaf = 0.5, seed = 5 } = {}) {
  const rng = rngFor(seed);
  const pos = [], nor = [], col = [];
  const c = new THREE.Color();
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const corners = [[0, -0.5], [0.34, 0], [0, 0.5], [-0.34, 0]];   // a pointed leaf
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < leaves; i++) {
    // a point inside the ellipsoid, biased to the outside so the middle is not wasted
    const u = rng() * 2 - 1, th = rng() * Math.PI * 2, rr = 0.35 + 0.65 * Math.cbrt(rng());
    const dir = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(th), Math.abs(u) * 0.85 + 0.05, Math.sqrt(1 - u * u) * Math.sin(th));
    const ctr = new THREE.Vector3(dir.x * rr * rx, dir.y * rr * ry + cy, dir.z * rr * rz);
    e.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    q.setFromEuler(e);
    const s = leaf * (0.75 + rng() * 0.5);
    // green family like the painted trees: brightness only (the tree shader maps it to its green ramp); lighter on top
    const k = 0.5 + 0.35 * rng() + 0.25 * dir.y;
    c.setRGB(0.2 * k, 0.42 * k, 0.12 * k);
    n.set((ctr.x) / rx, (ctr.y - cy * 0.6) / ry, (ctr.z) / rz).normalize();
    const p = corners.map(([x, y]) => v.set(x * s, y * s, 0).applyQuaternion(q).add(ctr).toArray());
    // the back faces get the OPPOSITE normal: with the same one they light up as if they faced you,
    // which made the whole bush read flat (the underside of a leaf should be in shade)
    for (const [a, b, d, sg] of [[0, 1, 2, 1], [0, 2, 3, 1], [0, 2, 1, -1], [0, 3, 2, -1]]) {
      for (const idx of [a, b, d]) { pos.push(...p[idx]); nor.push(n.x * sg, n.y * sg, n.z * sg); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('wood', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
  return g;
}
