// Bigger pieces for the Greek island family: round stone mill tower, straw cap, canvas sail wheel,
// vine pergola, blue taverna chairs, painted boat, bread shelves, baskets and the dovecote lattice.
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { GR_STONE, GR_MORTAR, LIME, TAU } from './greek-kit.js';

const { C, rounded, beam } = K;
const GREENS = ['#56793c', '#4b6f35', '#62853f', '#6f8f45'];

// Tapered round tower of pale stone blocks; skip(a, y) leaves a hole (doors, windows).
export function stoneTower(B, r0, r1, h, q, skip = () => false) {
  B.taper(0, 0, 0, r0, r1, h, GR_MORTAR, 16, { bucket: 'stone' });
  const rows = Math.round(h / .42), rh = h / rows;
  for (let row = 0; row < rows; row++) {
    const yy = (row + .5) * rh, rr = r0 + (r1 - r0) * yy / h, n = Math.max(10, Math.round(TAU * rr / .62));
    for (let i = 0; i < n; i++) {
      const a = (i + (row % 2) * .5 + (q() - .5) * .15) * TAU / n;
      if (skip(Math.atan2(Math.sin(a), Math.cos(a)), yy)) continue;
      B.push(Math.sin(a) * rr, yy, Math.cos(a) * rr, a);
      rounded(B, 0, 0, .04, TAU * rr / n - .04, rh - .035, .14, q() < .12 ? shade(q.pick(GR_STONE), .9) : q.pick(GR_STONE), 'stone');
      B.pop();
    }
  }
}

// Straw cap: a cone in three overlapping skirts with strands down the slope.
export function strawCone(B, y, r, h, q) {
  const cols = ['#8c6c45', '#7d5f3d', '#9a7a50'];
  for (let k = 0; k < 3; k++) {
    const t = k / 3, rr = r * (1 - t * .55), yy = y + h * t * .62;
    B.cone(0, yy - .1, 0, rr, h * (1 - t * .62) + .1, cols[k], 16, { bucket: 'wood' });
  }
  const n = 34;
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n + q() * .05;
    beam(B, [Math.sin(a) * r * 1.01, y - .05, Math.cos(a) * r * 1.01], [Math.sin(a) * .1, y + h - .05, Math.cos(a) * .1], .07, .05, shade(cols[i % 3], .9 + q() * .2), 'wood');
  }
  B.cyl(0, y + h - .2, 0, .14, .35, '#6b5236', 8, { bucket: 'wood' });
}

// Wheel of wooden spokes with triangular canvas sails, facing +z, hub at (x, y, z).
export function sailWheel(B, x, y, z, R, q, { n = 8, turn = 0 } = {}) {
  B.push(x, y, z);
  B.cyl(0, 0, -.9, .16, 1.3, C.timber, 8, { rx: Math.PI / 2, bucket: 'wood' });
  B.cyl(0, 0, .35, .26, .3, '#5d4630', 12, { rx: Math.PI / 2, bucket: 'wood' });
  const tips = [];
  for (let i = 0; i < n; i++) {
    const a = turn + i * TAU / n, c = Math.cos(a), s = Math.sin(a);
    beam(B, [c * .2, s * .2, .45], [c * R, s * R, .45], .08, .08, '#7a5634');
    tips.push([c * R, s * R, .45]);
    const b = a + TAU / n * .62, cb = Math.cos(b), sb = Math.sin(b);
    B.tri([c * R * .3, s * R * .3, .5], [c * R * .97, s * R * .97, .5], [cb * R * .82, sb * R * .82, .5], shade('#efe6cf', .95 + q() * .07), 'cloth');
  }
  for (let i = 0; i < n; i++) beam(B, tips[i], tips[(i + 1) % n], .02, .02, '#c1a475', 'solid');
  for (const t of tips) beam(B, [0, 0, 1.0], t, .015, .015, '#c1a475', 'solid');
  B.cyl(0, 0, .75, .06, .5, C.timber, 6, { rx: Math.PI / 2, bucket: 'wood' });
  B.pop();
}

// Pergola on four posts with a thick vine roof and trunks winding up the front posts.
export function vinePergola(B, x, z, w, d, base, h, q, { trunks = true } = {}) {
  B.push(x, base, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rounded(B, sx * (w / 2 - .08), h / 2, sz * (d / 2 - .08), .15, h, .15, '#7a5634', 'wood');
  for (const sz of [-1, 1]) rounded(B, 0, h - .06, sz * (d / 2 - .08), w + .3, .14, .14, '#7a5634', 'wood');
  for (let i = 0; i <= Math.ceil(w / .6); i++) rounded(B, -w / 2 + i * w / Math.ceil(w / .6), h + .06, 0, .1, .1, d + .35, '#86613f', 'wood');
  const n = Math.round(w * d * 1.6);
  for (let i = 0; i < n; i++) {
    const lx = (q() - .5) * (w + .2), lz = (q() - .5) * (d + .2), sz = .45 + q() * .45;
    B.add(P.lump[i % 4], lx, h + .2 + q() * .15, lz, sz * 1.4, sz * .7, sz * 1.4, q.pick(GREENS), 0, q() * TAU, 0, 'leaf');
  }
  for (let i = 0; i < Math.round(w * 1.2); i++) {
    const lx = (q() - .5) * w, sd = q() < .5 ? -1 : 1;
    B.add(P.lump[i % 4], lx, h - .25 - q() * .3, sd * (d / 2 + .05), .4, .6, .3, q.pick(GREENS), 0, q() * TAU, 0, 'leaf');
  }
  if (trunks) for (const sx of [-1, 1]) {
    let p = [sx * (w / 2 - .25), 0, d / 2 - .05];
    for (let k = 1; k <= 6; k++) { const nx = [sx * (w / 2 - .2 + Math.sin(k * 1.7) * .12), k * h / 6, d / 2 - .05 + Math.cos(k * 1.3) * .1]; beam(B, p, nx, .07, .07, '#5a4430'); p = nx; }
  }
  B.pop();
}

// Square taverna table with four blue rush chairs.
export function tavernaSet(B, x, z, q, ry = 0, col = '#3567a8') {
  B.push(x, 0, z, ry);
  B.box(0, .74, 0, .8, .05, .8, '#8a5a36', { bucket: 'wood' });
  B.box(0, .7, 0, .82, .03, .82, '#efe8da', { bucket: 'cloth' });
  for (const [lx, lz] of [[-.34, -.34], [.34, -.34], [-.34, .34], [.34, .34]]) B.box(lx, .36, lz, .06, .72, .06, '#7a4f30', { bucket: 'wood' });
  for (let k = 0; k < 4; k++) {
    B.push(0, 0, 0, k * Math.PI / 2); B.push(0, 0, .72, Math.PI);
    for (const [lx, lz] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) B.box(lx, .22, lz, .05, .44, .05, col, { bucket: 'wood' });
    B.box(0, .46, 0, .4, .06, .4, '#c9a35e', { bucket: 'wood' });
    for (const lx of [-.17, .17]) B.box(lx, .74, .18, .05, .58, .05, col, { bucket: 'wood' });
    for (const yy of [.76, .96]) B.box(0, yy, .18, .38, .06, .04, col, { bucket: 'wood' });
    B.pop(); B.pop();
  }
  B.pop();
}

// White fishing boat with a blue band, lying along z.
export function boat(B, x, y, z, len, q, { band = '#2f63a8', ry = 0 } = {}) {
  B.push(x, y, z, ry);
  B.sphere(0, .42, 0, .78, .5, len / 2, '#eeeae0', { proto: P.sph2, bucket: 'wood' });
  B.sphere(0, .62, 0, .8, .14, len / 2 + .02, band, { proto: P.sph2, bucket: 'wood' });
  B.sphere(0, .78, 0, .66, .06, len / 2 - .12, '#a07a50', { proto: P.sph2, bucket: 'wood' });
  for (const zz of [-len * .2, len * .15]) rounded(B, 0, .8, zz, 1.2, .06, .26, '#b48a58', 'wood');
  beam(B, [.2, .85, -.3], [.75, .95, len * .35], .05, .05, '#9a7a50');
  B.pop();
  for (const zz of [-len * .3, len * .3]) for (const sd of [-1, 1]) beam(B, [x + sd * .55, 0, z + zz], [x + sd * .25, y + .3, z + zz], .08, .08, C.timber);
}

// Open shelf of round loaves (face-local, against the wall).
export function breadShelf(B, x, z, w, h, q) {
  for (const sd of [-1, 1]) rounded(B, x + sd * (w / 2 - .05), h / 2, z, .08, h, .5, '#7a5634', 'wood');
  for (const yy of [.35, .85, 1.35].filter(v => v < h - .1)) {
    rounded(B, x, yy, z, w, .06, .5, '#8a6440', 'wood');
    for (let i = 0; i < Math.round(w / .3); i++) B.sphere(x - w / 2 + .2 + i * (w - .4) / Math.max(1, Math.round(w / .3) - 1), yy + .1, z + (q() - .5) * .15, .14, .09, .12, q.pick(['#c58a45', '#b8783a', '#d29a55']), { bucket: 'solid' });
  }
}

// Woven basket, filled with fruit or bread.
export function basket(B, x, y, z, size, q, fill = ['#d4523a', '#e8a03a', '#7da13f']) {
  B.push(x, y, z, 0, 0, 0, size);
  B.taper(0, 0, 0, .24, .32, .3, '#a8834f', 10, { bucket: 'wood' });
  B.add(P.torus, 0, .3, 0, .64, .64, .7, '#8f6c3e', Math.PI / 2, 0, 0, 'wood');
  for (let i = 0; i < 6; i++) B.sphere((q() - .5) * .3, .32 + q() * .06, (q() - .5) * .3, .09, .09, .09, q.pick(fill), { bucket: 'solid' });
  B.pop();
}

// Panel of dark triangles in a lattice, the dovecote pattern (face-local, centred at cx, cy).
export function lattice(B, cx, cy, cols, rows, cell, dz = .02) {
  const dark = '#3b342c';
  for (let rw = 0; rw < rows; rw++) for (let c = 0; c < cols; c++) {
    const x = cx - cols * cell / 2 + (c + .5) * cell + (rw % 2) * cell / 2 - cell / 4, y = cy - rows * cell / 2 + (rw + .5) * cell, s = cell * .34;
    if (x > cx + cols * cell / 2 - cell * .3) continue;
    const up = (c + rw) % 2 === 0;
    B.tri([x - s, y + (up ? -s : s) * .8, dz], [x + s, y + (up ? -s : s) * .8, dz], [x, y + (up ? s : -s) * .9, dz], dark, 'solid');
  }
  B.box(cx, cy, dz - .012, cols * cell + .1, rows * cell + .1, .02, LIME, { bucket: 'render' });
}
