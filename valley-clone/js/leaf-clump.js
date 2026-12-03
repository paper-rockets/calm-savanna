// Leafy bushes and climbing vines made of LEAF CARDS, built straight into a Builder.
// Same idea as Super Water's bushes (E:\X Water\Super Water\js\plants.js): a few big squares, each carrying a
// picture of many small oval leaves with see-through gaps (toon.js cuts the gaps out). Every corner is shaded
// with a normal pointing out of the whole bush, so the clump shades like one soft ball.
// A bush also gets a small dark lumpy core, so you cannot see straight through the middle.
import * as THREE from 'three';
import { P, col } from './builder.js';

const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3();

function rngFor(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// x, y, z = the middle of the clump; rx, ry, rz = its half sizes (m); leaves = how leafy (about 2 leaves per card);
// rot = yaw, for clumps longer than they are wide (hedge pieces); core = size of the solid middle
// (0 = none). The clump rolls its own dice, so the village's own dice are left exactly as they were.
export function leafClump(B, x, y, z, o = {}) {
  const { rx = 0.8, ry = 0.6, rz = 0.8, leaves = 48, color = '#4f8f3a', rot = 0, seed = 1, core = 0.55 } = o;
  const cards = Math.max(5, Math.round(leaves * 0.5));
  const rng = rngFor(seed * 2654435761);
  const keepRng = B.rng, keepJit = B.jit, keepMat = B.mat;
  B.rng = rng; B.jit = 0;
  const base = col(color), c = new THREE.Color();
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const size0 = (rx + rz) * 0.5 * 1.5;
  try {
    if (core > 0) {
      c.copy(base).multiplyScalar(0.7);
      const bumpy = P.lump[(seed >>> 0) % P.lump.length];
      B.mat = 0;
      B.sphere(x, y, z, rx * core, ry * core, rz * core, c, { proto: bumpy, ry: rot });
    }
    for (let i = 0; i < cards; i++) {
      // a point inside the ellipsoid, leaning to the sunny top half
      const u = rng() * 2 - 1, th = rng() * Math.PI * 2, rr = 0.25 + 0.6 * Math.cbrt(rng());
      const w = Math.sqrt(1 - u * u);
      let ox = w * Math.cos(th) * rr * rx, oz = w * Math.sin(th) * rr * rz;
      const oy = (Math.abs(u) * 0.8 + 0.12) * rr * ry;
      if (rot) { const t = ox * cs + oz * sn; oz = oz * cs - ox * sn; ox = t; }
      const cx = x + ox, cy = y + oy, cz = z + oz;
      const s = size0 * (0.75 + rng() * 0.4);
      _e.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI); _q.setFromEuler(_e);
      const pts = [], nrm = [];
      for (const [lx, ly] of CORNERS) {
        _v.set(lx * s, ly * s, 0).applyQuaternion(_q);
        const px = cx + _v.x, py = cy + _v.y, pz = cz + _v.z;
        pts.push([px, py, pz]);
        // out of the whole clump (centre a little below its middle), measured in the clump's own frame
        let dx = px - x, dz = pz - z;
        if (rot) { const t = dx * cs - dz * sn; dz = dx * sn + dz * cs; dx = t; }
        _n.set(dx / rx, (py - (y - ry * 0.25)) / ry, dz / rz).normalize();
        if (rot) { const t = _n.x * cs + _n.z * sn; _n.z = _n.z * cs - _n.x * sn; _n.x = t; }
        _n.y += 0.25; _n.normalize();
        nrm.push([_n.x, _n.y, _n.z]);
      }
      c.copy(base).multiplyScalar(0.86 + 0.3 * rng() + 0.2 * Math.max(0, oy / (ry || 1)));
      B.card(pts, nrm, c);
    }
  } finally { B.rng = keepRng; B.jit = keepJit; B.mat = keepMat; }
}

// A climbing vine: a thin woody stem that wanders up a flat face, with small leaf cards lying on the wall.
// Built in the caller's local frame: +y up the wall, +z out of it, x along it.
// x0 = where it starts along the wall, h = how high it climbs, spread = how far it may wander sideways.
export function leafVine(B, x0, h, o = {}) {
  const { spread = 1.6, z = 0.1, leaf = 0.3, color = '#4f8a3a', flower = null, flowerP = 0, seed = 1,
    density = 7, stem = '#6a5a3e', shoots = 3, stemMat = 3 } = o;
  const rng = rngFor(seed * 2246822519);
  const keepRng = B.rng, keepJit = B.jit, keepMat = B.mat;
  B.rng = rng; B.jit = 0;
  const base = col(color), fl = flower ? col(flower) : null, c = new THREE.Color();
  try {
    for (let sh = 0; sh < shoots; sh++) {
      const top = h * (sh === 0 ? 1 : 0.4 + rng() * 0.5);
      const steps = Math.max(4, Math.round(top / 0.3));
      let x = x0 + (sh === 0 ? 0 : (rng() - 0.5) * spread), y = 0.1, vx = (rng() - 0.5) * 0.5;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        vx = vx * 0.72 + (rng() - 0.5) * 0.6;                       // the stem sways instead of zig-zagging
        const nx = Math.max(x0 - spread / 2, Math.min(x0 + spread / 2, x + vx * 0.26));
        const ny = y + top / steps;
        const dx = nx - x, dy = ny - y, slen = Math.hypot(dx, dy);
        B.mat = stemMat;
        B.box(x + dx / 2, y + dy / 2, z - 0.045, 0.04, slen + 0.04, 0.05, stem, { rz: -Math.atan2(dx, dy) });
        // a card or two along this stretch, fewer towards the growing tip
        const count = Math.max(1, Math.round(density * (1 - t * 0.5) / 4));
        for (let k = 0; k < count; k++) {
          const lx = x + dx * rng() + (rng() - 0.5) * 0.3;
          const ly = y + dy * rng() + (rng() - 0.5) * 0.2;
          const isFlower = fl && rng() < flowerP;
          c.copy(isFlower ? fl : base).multiplyScalar(isFlower ? 0.9 + 0.22 * rng() : 0.74 + 0.36 * rng());
          const s = leaf * 2.6 * (0.75 + rng() * 0.5), a = rng() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          const zz = z + 0.02 + rng() * 0.07;
          const pts = CORNERS.map(([cx, cy]) => [lx + (cx * ca - cy * sa) * s, ly + (cx * sa + cy * ca) * s, zz]);
          const nrm = pts.map(() => [(rng() - 0.5) * 0.3, 0.2 + rng() * 0.2, 1]);
          B.card(pts, nrm, c);
        }
        x = nx; y = ny;
      }
    }
  } finally { B.rng = keepRng; B.jit = keepJit; B.mat = keepMat; }
}
