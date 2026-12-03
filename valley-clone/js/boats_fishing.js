// Fishing boat: decked hull with a square stern, a wheelhouse with windows all round (lit at night),
// a funnel, a foremast with a cargo boom, rigging lines and flags, nets, buoys, a life ring,
// tyre fenders and fish crates. Bow points to +z.
import { P, shade } from './builder.js';

const ROPE = '#4a3a2e', DARK = '#34312f', GLASS = '#34506a';

// a thin rod from point a to point b
function line(B, a, b, r, color) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
  const rx = Math.acos(Math.max(-1, Math.min(1, dy / L))), ry = Math.atan2(dx, dz);
  B.add(P.box, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, L, r, color, rx, ry, 0);
}
// a chunky ring of 10 short segments, standing upright and facing along ry
function ring(B, x, y, z, ry, r, t, colorAt) {
  B.push(x, y, z, ry);
  for (let k = 0; k < 10; k++) {
    const a = (k + 0.5) / 10 * Math.PI * 2;
    B.box(Math.cos(a) * r, Math.sin(a) * r, 0, t, r * 0.68, t, colorAt(k), { rz: a });
  }
  B.pop();
}
const lifeRing = (B, x, y, z, ry) => ring(B, x, y, z, ry, 0.19, 0.08, k => (k % 5 === 1 || k % 5 === 3 ? '#d9463a' : '#fbf6ea'));

export function buildFishingBoat(B, rng, { paint, wood, trim, hull }) {
  const boot = rng.pick(['#8a2f2a', '#2f3a44']);
  const house = rng.pick(['#fbf6ea', '#f3e9d2', '#e8eef0']);
  const H = hull(B, { length: 4.0, beam: 0.9, depth: 0.62, bowRise: 0.45, sternRise: 0.1, transom: true, decked: true, paint, boot, trim, wood });
  const dy = H.deckY;
  // wheelhouse
  const hz = -0.7, hw = 1.0, hd = 0.95, hh = 0.95, hy = dy;
  B.boxB(0, hy, hz, hw, hh, hd, house);
  B.box(0, hy + 0.08, hz, hw + 0.03, 0.16, hd + 0.03, shade(paint, 0.9));
  const win = (x, z, ry, w) => {
    B.push(x, 0, z, ry);
    B.box(0, hy + hh * 0.66, 0.01, w, 0.3, 0.03, GLASS, { bucket: 'glassLit' });
    B.box(0, hy + hh * 0.66 + 0.17, 0.02, w + 0.06, 0.04, 0.03, paint);
    B.box(0, hy + hh * 0.66 - 0.17, 0.02, w + 0.06, 0.04, 0.03, paint);
    B.pop();
  };
  for (const x of [-0.32, 0, 0.32]) win(x, hz + hd / 2, 0, 0.26);           // front: three panes
  for (const s of [-1, 1]) { win(s * hw / 2, hz + 0.18, s * Math.PI / 2, 0.3); }
  win(0, hz - hd / 2, Math.PI, 0.3);
  B.box(hw / 2 + 0.01, hy + 0.36, hz - 0.22, 0.03, 0.62, 0.3, paint);         // side door
  // roof with a little overhang, rail, searchlight, horn and an antenna mast
  const ry = hy + hh;
  B.box(0, ry + 0.04, hz + 0.05, hw + 0.24, 0.08, hd + 0.3, paint);
  for (const s of [-1, 1]) line(B, [s * 0.5, ry + 0.08, hz - 0.45], [s * 0.5, ry + 0.08, hz + 0.45], 0.025, trim);
  B.cyl(0.28, ry + 0.08, hz + 0.3, 0.07, 0.1, DARK, 8);
  B.cyl(0.28, ry + 0.2, hz + 0.33, 0.09, 0.14, '#d8d2c0', 8, { rx: Math.PI / 2 });
  B.cyl(-0.1, ry + 0.08, hz - 0.2, 0.025, 0.95, trim, 6);
  B.box(-0.1, ry + 0.82, hz - 0.2, 0.5, 0.03, 0.03, trim);
  B.box(-0.1, ry + 0.95, hz - 0.2, 0.32, 0.05, 0.08, DARK);
  // funnel with a painted band
  B.cyl(0, dy, hz - hd / 2 - 0.22, 0.13, 1.15, shade(house, 0.95), 8);
  B.cyl(0, dy + 0.85, hz - hd / 2 - 0.22, 0.135, 0.14, paint, 8);
  B.cyl(0, dy + 1.12, hz - hd / 2 - 0.22, 0.14, 0.07, DARK, 8);
  lifeRing(B, hw / 2 + 0.04, hy + 0.55, hz + 0.25, Math.PI / 2);
  lifeRing(B, -hw / 2 - 0.04, hy + 0.55, hz + 0.25, -Math.PI / 2);
  // foremast with a cargo boom, stays to bow and wheelhouse, and flags
  const mz = 0.85, mt = dy + 2.5, bowP = H.st[H.st.length - 1];
  B.cyl(0, dy, mz, 0.05, 2.5, trim, 8);
  B.cyl(0, dy + 0.15, mz, 0.09, 0.2, shade(paint, 0.9), 8);
  line(B, [0, dy + 0.5, mz + 0.05], [0, dy + 1.6, mz + 1.05], 0.045, wood);
  line(B, [0, mt - 0.05, mz], [0, dy + 1.6, mz + 1.05], 0.015, ROPE);
  line(B, [0, dy + 1.6, mz + 1.05], [0, dy + 0.5, mz + 1.2], 0.012, ROPE);
  line(B, [0, mt, mz], [0, bowP.top, bowP.z], 0.015, ROPE);
  line(B, [0, mt, mz], [0, ry + 0.1, hz + hd / 2], 0.015, ROPE);
  for (const s of [-1, 1]) line(B, [0, mt - 0.3, mz], [s * 0.8, dy + 0.15, mz - 0.1], 0.012, ROPE);
  const flag = rng.pick(['#d9463a', '#2f6fb8', '#ffc94a', '#3fb58f']);
  B.tri([0, mt + 0.05, mz], [0, mt - 0.25, mz], [0, mt - 0.1, mz - 0.6], flag);
  // a string of little signal flags from the mast to the bow
  for (let k = 1; k < 7; k++) {
    const t = k / 7, x = 0, y = mt + (bowP.top - mt) * t, z = mz + (bowP.z - mz) * t;
    B.tri([x, y - 0.02, z], [x, y - 0.24, z - 0.04], [x, y - 0.05, z + 0.12], ['#d9463a', '#ffc94a', '#2f6fb8', '#fbf6ea'][k % 4]);
  }
  // working deck at the stern: heaped net with floats, marker buoys, fish crates
  const sz = -1.6;
  for (let k = 0; k < 6; k++) {
    B.sphere((rng() - 0.5) * 0.6, dy + 0.12, sz + (rng() - 0.5) * 0.35, 0.28, 0.16, 0.24, rng() < 0.5 ? '#3f6f5a' : '#4a7a8a', { proto: P.lump[k % 4] });
  }
  for (let k = 0; k < 7; k++) B.sphere((rng() - 0.5) * 0.7, dy + 0.24, sz + (rng() - 0.5) * 0.4, 0.05, 0.05, 0.05, '#ffb02e', { proto: P.sph0 });
  for (const s of [-1, 1]) {
    B.sphere(s * 0.55, dy + 0.16, -1.15, 0.13, 0.13, 0.13, '#ff7a2e', { proto: P.sph1 });
    B.cyl(s * 0.55, dy + 0.2, -1.15, 0.012, 0.65, wood, 6);
    B.tri([s * 0.55, dy + 0.85, -1.15], [s * 0.55, dy + 0.65, -1.15], [s * 0.55, dy + 0.76, -0.95], flag);
  }
  for (let k = 0; k < 2; k++) {
    B.boxB(0.35, dy + k * 0.22, 0.25, 0.4, 0.2, 0.32, k ? '#3f8fd0' : '#2f6fb8');
    for (let f = 0; f < 3; f++) B.sphere(0.25 + f * 0.1, dy + 0.42, 0.25, 0.04, 0.025, 0.12, '#b8c8cc');
  }
  // tyre fenders hanging over the sides, and the rudder
  for (const s of [-1, 1]) for (const z of [-0.9, 0.2, 1.1]) {
    const p = H.at(z);
    line(B, [s * (p.w - 0.04), p.top, z], [s * (p.w + 0.05), p.top - 0.3, z], 0.012, ROPE);
    ring(B, s * (p.w + 0.07), p.top - 0.4, z, Math.PI / 2, 0.11, 0.07, () => '#2a2826');
  }
  B.box(0, 0.0, -2.04, 0.08, 0.5, 0.36, DARK);
}
