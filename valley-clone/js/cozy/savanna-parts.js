// Bigger pieces for the Savanna family: poles, ladders, stilts, woven granary drum, braced towers,
// water tank, lean-to roofs, cloth canopies, clay oven, pots, rugs, minaret and crescent.
import * as THREE from 'three';
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { jar } from './cyprus-parts.js';
import { basket } from './greek-parts.js';
import { THATCH, POLE, POLE2, DARK, TIN, RUST, PLINTH, MUD, CORAL, PAINT, TAU, zigzag } from './savanna-kit.js';

const { rounded, beam, proto } = K;
const POLES = [POLE, POLE2, '#6e4c2f', '#836141'];
export const CLOTH = { sand: ['#e2cfa4', '#d8c497', '#e9d9b3'], red: ['#b8462f', '#c4553a'], blue: ['#3e5f8e', '#4a6c9a'], ochre: ['#d99a3a', '#e0a845'], green: ['#4f7a52'] };

// Rough round pole between two points.
export function pole(B, a, b, r = .08, q = null) { beam(B, a, b, r * 2, r * 2, q ? q.pick(POLES) : POLE, 'wood'); }

// Two crossed poles on one side of a frame (face-local, from x0..x1 between heights y0..y1, at depth z).
export function xBrace(B, x0, x1, y0, y1, z, q, r = .055) { pole(B, [x0, y0, z], [x1, y1, z], r, q); pole(B, [x1, y0, z], [x0, y1, z], r, q); }

// Ladder from a (foot) to b (top), w wide.
export function ladder(B, a, b, q, w = .5) {
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), len = d.length(), side = new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(w / 2);
  if (side.lengthSq() < 1e-6) side.set(w / 2, 0, 0);
  for (const sd of [-1, 1]) pole(B, [a[0] + side.x * sd, a[1], a[2] + side.z * sd], [b[0] + side.x * sd, b[1], b[2] + side.z * sd], .045, q);
  for (let t = .3 / len; t < 1; t += .32 / len) {
    const p = [a[0] + d.x * t, a[1] + d.y * t, a[2] + d.z * t];
    pole(B, [p[0] - side.x * 1.15, p[1], p[2] - side.z * 1.15], [p[0] + side.x * 1.15, p[1], p[2] + side.z * 1.15], .03, q);
  }
}

// Grid of stilt posts on flat stones with ring beams on top (centred, nx x nz posts).
export function stilts(B, w, d, h, q, { nx = 3, nz = 3, beams = true } = {}) {
  const pts = [];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    if (nx > 2 && nz > 2 && i > 0 && i < nx - 1 && k > 0 && k < nz - 1) continue;
    const x = -w / 2 + i * w / (nx - 1), z = -d / 2 + k * d / (nz - 1);
    rounded(B, x, .1, z, .5, .22, .5, q.pick(PLINTH), 'stone');
    pole(B, [x + (q() - .5) * .04, .15, z], [x, h + .05, z], .11, q);
    pts.push([x, z]);
  }
  if (beams) for (const sz of [-1, 1]) { pole(B, [-w / 2 - .2, h, sz * d / 2], [w / 2 + .2, h, sz * d / 2], .1, q); pole(B, [sz * w / 2, h + .18, -d / 2 - .2], [sz * w / 2, h + .18, d / 2 + .2], .1, q); }
  return pts;
}

// Woven basket drum (granary body) with sticks and bands, plus a small plank door at the front.
export function wovenDrum(B, y, r, h, q) {
  B.cyl(0, y, 0, r, h, '#b08a4f', 16, { bucket: 'wood' });
  const nb = Math.round(h / .22);
  for (let i = 0; i <= nb; i++) B.add(P.torus, 0, y + .05 + i * (h - .1) / nb, 0, r * 2.02, r * 2.02, 2.4, shade('#9c7842', .9 + q() * .2), Math.PI / 2, 0, 0, 'wood');
  const ns = Math.round(TAU * r / .32);
  for (let i = 0; i < ns; i++) { const a = i * TAU / ns; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .3) continue; pole(B, [Math.sin(a) * (r + .03), y - .05, Math.cos(a) * (r + .03)], [Math.sin(a) * (r + .03), y + h + .05, Math.cos(a) * (r + .03)], .035, q); }
  B.push(0, 0, r - .02);
  B.box(0, y + h * .5, .02, .6, h * .6, .06, DARK, { bucket: 'solid' });
  for (let i = 0; i < 4; i++) rounded(B, -.21 + i * .14, y + h * .5, .07, .12, h * .56, .05, shade(POLE2, .9 + q() * .2), 'wood');
  for (const sd of [-1, 1]) pole(B, [sd * .36, y + h * .15, .06], [sd * .36, y + h * .85, .06], .05, q);
  B.pop();
}

// Four-legged braced timber tower: legs lean in from spread b at the ground to spread t at height h.
export function bracedTower(B, b, t, h, q, { levels = 2, ring = true } = {}) {
  const at = y => b + (t - b) * y / h, corner = (sx, sz, y) => [sx * at(y) / 2, y, sz * at(y) / 2];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    rounded(B, sx * b / 2, .12, sz * b / 2, .5, .26, .5, q.pick(PLINTH), 'stone');
    pole(B, corner(sx, sz, .15), corner(sx, sz, h + .05), .12, q);
  }
  const lv = h / levels;
  for (let l = 0; l < levels; l++) {
    const y0 = l * lv + .25, y1 = (l + 1) * lv;
    for (let f = 0; f < 4; f++) {
      const sx = [1, 1, -1, -1][f], sz = [1, -1, -1, 1][f], nx = [1, -1, -1, 1][f], nz = [-1, -1, 1, 1][f];
      const a0 = corner(sx, sz, y0), b0 = corner(nx, nz, y0), a1 = corner(sx, sz, y1), b1 = corner(nx, nz, y1);
      pole(B, a0, b1, .06, q); pole(B, b0, a1, .06, q);
      if (ring || l < levels - 1) pole(B, a1, b1, .08, q);
    }
  }
}

// Riveted water tank with bands, a shallow cone lid and an overflow pipe.
export function tank(B, y, r, h, q, { col = '#4b4a46' } = {}) {
  B.cyl(0, y, 0, r, h, col, 16, { bucket: 'metal' });
  for (let i = 0; i <= 4; i++) B.add(P.torus, 0, y + .06 + i * (h - .12) / 4, 0, r * 2.03, r * 2.03, 1.2, shade(col, .8), Math.PI / 2, 0, 0, 'metal');
  for (let i = 0; i < 9; i++) { const a = q() * TAU; B.push(Math.sin(a) * (r + .005), y + .2 + q() * (h - .6), Math.cos(a) * (r + .005), a); B.box(0, 0, 0, .3 + q() * .4, .5 + q() * .8, .02, q.pick(RUST), { bucket: 'metal' }); B.pop(); }
  B.cone(0, y + h, 0, r + .06, .45, shade(col, 1.1), 16, { bucket: 'metal' });
  B.cyl(0, y + h + .4, 0, .12, .14, shade(col, .9), 8, { bucket: 'metal' });
  beam(B, [r * .7, y + h * .8, r * .72], [r * .7, .2, r * .72], .1, .1, '#6c6a63', 'metal');
}

// Lean-to roof along a face (face-local, wall at z=0): thatch, tin or poles; posts at the front.
export function leanTo(B, x, len, depth, yh, yl, q, { kind = 'thatch', posts = null, postGround = 0 } = {}) {
  B.push(x, 0, 0);
  const n = posts ?? Math.max(2, Math.round(len / 2) + 1);
  for (let i = 0; i < n; i++) { const px = -len / 2 + .15 + i * (len - .3) / (n - 1); pole(B, [px, postGround, depth - .2], [px, yl + .05, depth - .2], .09, q); }
  pole(B, [-len / 2 - .2, yl, depth - .2], [len / 2 + .2, yl, depth - .2], .1, q);
  for (let px = -len / 2 + .2; px <= len / 2; px += .8) pole(B, [px, yh - .05, 0], [px, yl - .08, depth + .25], .05, q);
  const slope = Math.hypot(depth + .5, yh - yl), dy = (yl - yh) / (depth + .5);
  if (kind === 'tin') {
    const ns = Math.max(2, Math.round(len));
    for (let i = 0; i < ns; i++) { const a = -len / 2 - .2 + i * (len + .4) / ns, b = a + (len + .4) / ns; B.quad([a, yh + .1, 0], [b, yh + .1, 0], [b, yh + .1 + dy * (depth + .5), depth + .5], [a, yh + .1 + dy * (depth + .5), depth + .5], q() < .35 ? q.pick(RUST) : q.pick(TIN), 'metal'); }
    for (let px = -len / 2 - .1; px < len / 2 + .2; px += .24) beam(B, [px, yh + .13, 0], [px, yh + .13 + dy * (depth + .5), depth + .5], .04, .04, q.pick(TIN), 'metal');
  } else if (kind === 'poles') {
    for (let pz = .1; pz < depth + .5; pz += .11) pole(B, [-len / 2 - .2, yh + .08 + dy * pz, pz], [len / 2 + .2, yh + .08 + dy * pz, pz], .045, q);
  } else {
    const nz = Math.max(2, Math.ceil(slope / .45)), dz = (depth + .5) / nz;
    for (let i = 0; i < nz; i++) {
      const z0 = i * dz, z1 = (i + 1) * dz, col = shade(q.pick(THATCH), .92 + q() * .14);
      B.quad([-len / 2 - .25, yh + .12 + dy * z0, z0], [len / 2 + .25, yh + .12 + dy * z0, z0], [len / 2 + .25, yh + .2 + dy * z1, z1], [-len / 2 - .25, yh + .2 + dy * z1, z1], col, 'wood');
    }
    beam(B, [-len / 2 - .3, yh + .05 + dy * (depth + .45), depth + .45], [len / 2 + .3, yh + .05 + dy * (depth + .45), depth + .45], .3, .24, shade(THATCH[3], .9), 'wood');
    for (let px = -len / 2 - .15; px < len / 2 + .2; px += .2 + q() * .05) beam(B, [px, yl - .02, depth + .45], [px + (q() - .5) * .08, yl - .3 - q() * .12, depth + .55], .08, .05, shade(q.pick(THATCH), .8 + q() * .2), 'wood');
  }
  B.pop();
}

// Sagging cloth sheet between four corners at height y (w along x, d along z), optionally striped.
export function canopy(B, x, y, z, w, d, q, { cols = CLOTH.sand, stripes = 0, sag = .25, tilt = 0, pattern = null } = {}) {
  const nx = 8, nz = 6, H = (u, v) => y - sag * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) - tilt * v;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const u0 = i / nx, u1 = (i + 1) / nx, v0 = k / nz, v1 = (k + 1) / nz, X = u => x - w / 2 + u * w, Z = v => z - d / 2 + v * d;
    const col = stripes ? cols[Math.floor(u0 * stripes + .001) % cols.length] : cols[0];
    B.quad([X(u0), H(u0, v0), Z(v0)], [X(u1), H(u1, v0), Z(v0)], [X(u1), H(u1, v1), Z(v1)], [X(u0), H(u0, v1), Z(v1)], col, 'cloth');
  }
  if (pattern) for (let i = 0; i < Math.round(w / .5); i++) { const px = x - w / 2 + (i + .5) * w / Math.round(w / .5), pz = z + d / 2; B.tri([px - .2, H(.5, 1) + .01, pz + .01], [px + .2, H(.5, 1) + .01, pz + .01], [px, H(.5, 1) - .25, pz + .01], pattern, 'cloth'); }
  const edge = z + d / 2;
  for (let i = 0; i < Math.round(w / .35); i++) { const px = x - w / 2 + (i + .5) * w / Math.round(w / .35); B.tri([px - .17, y - tilt, edge], [px + .17, y - tilt, edge], [px, y - tilt - .22, edge], cols[i % cols.length], 'cloth'); }
}

// Woven rug hanging from a rail: bands of colour with a pale zigzag (face-local, top at y).
export function rug(B, x, y, z, w, h, q, cols = [CLOTH.red[0], CLOTH.ochre[0], CLOTH.blue[0]]) {
  const nb = 5;
  for (let i = 0; i < nb; i++) B.quad([x - w / 2, y - i * h / nb, z], [x + w / 2, y - i * h / nb, z], [x + w / 2, y - (i + 1) * h / nb, z], [x - w / 2, y - (i + 1) * h / nb, z], cols[i % cols.length], 'cloth');
  for (let i = 0; i < 3; i++) B.tri([x - w / 2 + .05 + i * (w - .1) / 3, y - h * .5, z + .01], [x - w / 2 + .05 + (i + 1) * (w - .1) / 3, y - h * .5, z + .01], [x - w / 2 + .05 + (i + .5) * (w - .1) / 3, y - h * .32, z + .01], PAINT, 'cloth');
  for (let i = 0; i < Math.round(w / .08); i++) beam(B, [x - w / 2 + (i + .5) * w / Math.round(w / .08), y - h, z], [x - w / 2 + (i + .5) * w / Math.round(w / .08), y - h - .12, z], .02, .01, cols[0], 'cloth');
}

// Dried gourd hanging on a cord.
export function gourd(B, x, y, z, q, size = 1) {
  beam(B, [x, y, z], [x, y - .3 * size, z], .02, .02, '#5a4632', 'wood');
  B.sphere(x, y - .52 * size, z, .2 * size, .24 * size, .2 * size, q.pick(['#c89a52', '#b98a46', '#d4a865']), { bucket: 'wood', proto: P.sph2 });
  B.sphere(x, y - .3 * size, z, .09 * size, .1 * size, .09 * size, '#b08045', { bucket: 'wood' });
}

// Clay bowl / wide pot, plain or painted.
export function bowl(B, x, y, z, r, q, col = null) {
  const c = col || q.pick(['#b8653f', '#c9774a', '#a85a38', '#3e5f8e', '#d4a24c']);
  B.taper(x, y, z, r * .55, r, r * .7, c, 12, { bucket: 'tile' });
  B.add(P.torus, x, y + r * .7, z, r * 2, r * 2, 2, shade(c, 1.1), Math.PI / 2, 0, 0, 'tile');
  B.cyl(x, y + r * .55, z, r * .9, .02, '#3a2a1e', 12, { bucket: 'solid' });
}

// Plank table on four legs (top at h).
export function table(B, x, z, w, d, h, q, ry = 0) {
  B.push(x, 0, z, ry);
  rounded(B, 0, h - .04, 0, w, .08, d, shade(POLE2, .95 + q() * .1), 'wood');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(B, [sx * (w / 2 - .1), 0, sz * (d / 2 - .1)], [sx * (w / 2 - .1), h - .06, sz * (d / 2 - .1)], .05, q);
  B.pop();
}

// Stack of split firewood (along x).
export function woodpile(B, x, z, len, q, rows = 3) {
  for (let r = 0; r < rows; r++) for (let i = 0; i < 5 - r; i++) {
    const yy = .12 + r * .2, zz = z - (4 - r) * .1 + i * .2;
    B.cyl(x - len / 2, yy, zz, .1, len, q.pick(['#8a6440', '#7a5634', '#9b7448']), 8, { rz: -Math.PI / 2, bucket: 'wood' });
    B.cyl(x + len / 2 + .005, yy, zz, .08, .01, '#c9a271', 8, { rz: -Math.PI / 2, bucket: 'wood' });
  }
}

// Mud dome oven on a block base, fire glowing in the mouth (mouth faces +z).
export function clayOven(B, x, z, r, q, { base = .7, col = MUD.orange[0] } = {}) {
  B.push(x, 0, z);
  rounded(B, 0, base / 2, 0, r * 2.3, base, r * 2.2, shade(col, .92), 'plaster');
  B.add(P.dome, 0, base - .02, 0, r * 2, r * 1.8, r * 2, col, 0, 0, 0, 'plaster');
  B.add(P.torus, 0, base + .02, 0, r * 2, r * 2, 2.5, shade(col, .85), Math.PI / 2, 0, 0, 'plaster');
  B.push(0, base, r * .86);
  B.add(P.halfCyl, 0, 0, .12, r * .95, .34, r * 1.05, shade(col, 1.08), -Math.PI / 2, 0, 0, 'plaster');
  B.add(P.halfCyl, 0, .01, .13, r * .62, .02, r * .7, '#2a1d14', -Math.PI / 2, 0, 0, 'solid');
  B.box(0, .08, .14, r * .45, .12, .05, '#e0773a', { bucket: 'glassLit' });
  B.glow(0, .15, .3, .5, '#ff9c4a');
  B.pop();
  B.cyl(-r * .3, base + r * .8, -r * .2, .09, .4, shade(col, .8), 8, { bucket: 'plaster' });
  B.pop();
}

// Flat round loaves in a row on a surface at y.
export function loaves(B, x0, x1, y, z, q) {
  for (let x = x0; x <= x1; x += .32) B.sphere(x, y + .05, z + (q() - .5) * .12, .15, .06, .15, q.pick(['#d9b07a', '#c9975a', '#e2bd86']), { bucket: 'solid' });
}

// Little potted palm (roof gardens).
export function pottedPalm(B, x, y, z, q, size = 1) {
  B.push(x, y, z, q() * TAU, 0, 0, size);
  B.taper(0, 0, 0, .18, .26, .4, '#b8653f', 10, { bucket: 'tile' });
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7, l = .55 + q() * .2;
    B.tri([0, .4, 0], [Math.sin(a + .25) * l * .5, .75 + q() * .1, Math.cos(a + .25) * l * .5], [Math.sin(a) * l, .55 + q() * .2, Math.cos(a) * l], q.pick(['#4f7a3a', '#5d8a42', '#46703a']), 'leaf');
    B.tri([0, .4, 0], [Math.sin(a - .25) * l * .5, .75 + q() * .1, Math.cos(a - .25) * l * .5], [Math.sin(a) * l, .55 + q() * .2, Math.cos(a) * l], q.pick(['#4f7a3a', '#5d8a42', '#46703a']), 'leaf');
  }
  B.pop();
}

// Thin crescent moon on a short rod (faces +z), for the mosque dome and minaret.
export function crescent(B, x, y, z, size = 1) {
  const sh = new THREE.Shape(), R = .2 * size;
  for (let i = 0; i <= 14; i++) { const a = .3 * Math.PI + i / 14 * 1.4 * Math.PI; i ? sh.lineTo(Math.cos(a) * R, Math.sin(a) * R) : sh.moveTo(Math.cos(a) * R, Math.sin(a) * R); }
  for (let i = 14; i >= 0; i--) { const a = .4 * Math.PI + i / 14 * 1.2 * Math.PI; sh.lineTo(.07 * size + Math.cos(a) * R * .82, Math.sin(a) * R * .82); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: .04, bevelEnabled: false }); g.translate(0, 0, -.02);
  B.cyl(x, y - .3 * size, z, .025, .32 * size, '#b89a52', 6, { bucket: 'metal' });
  B.add(proto(g), x, y + .2 * size, z, 1, 1, 1, '#c9a75a', 0, 0, 0, 'metal'); g.dispose();
}

// Low stepped merlons with a small triangle cut (white coral or mosque parapets), face-local.
export function merlonRow(B, len, y, q, { col = CORAL[2], mw = .34, h = .36, z = -.1, depth = .24, bucket = 'render' } = {}) {
  const n = Math.max(2, Math.round(len / (mw * 1.9)));
  rounded(B, 0, y + .12, z, len + .1, .24, depth, col, bucket);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + .5) * len / n;
    rounded(B, x, y + .24 + h * .35, z, mw, h * .7, depth, col, bucket);
    rounded(B, x, y + .24 + h * .82, z, mw * .55, h * .36, depth, col, bucket);
  }
}

// Wooden pen rails around part of a yard (along x, face-local at depth z).
export function penRail(B, x0, x1, z, h, q, { gate = null } = {}) {
  const n = Math.max(2, Math.round(Math.abs(x1 - x0) / 1.0) + 1);
  for (let i = 0; i < n; i++) pole(B, [x0 + i * (x1 - x0) / (n - 1), 0, z], [x0 + i * (x1 - x0) / (n - 1) + (q() - .5) * .04, h, z], .06, q);
  for (const yy of [h * .35, h * .7, h * .97]) pole(B, [x0 - .1, yy, z + .06], [x1 + .1, yy + (q() - .5) * .06, z + .06], .045, q);
  if (gate != null) { for (let i = 0; i < 4; i++) pole(B, [gate - .5 + i * .33, .1, z + .16], [gate - .5 + i * .33, h * .9, z + .16], .04, q); pole(B, [gate - .55, .2, z + .16], [gate + .55, h * .85, z + .16], .04, q); }
}

// Plank bench (along x).
export function plankBench(B, x, z, len, q, ry = 0) {
  B.push(x, 0, z, ry);
  rounded(B, 0, .44, 0, len, .07, .32, shade(POLE2, 1 + q() * .1), 'wood');
  for (const sx of [-1, 1]) rounded(B, sx * (len / 2 - .15), .2, 0, .08, .42, .26, POLE, 'wood');
  B.pop();
}

// Pots, bowls and baskets scattered on the ground around (x, z).
export function potGroup(B, x, z, q, n = 3) {
  for (let i = 0; i < n; i++) {
    const px = x + (i - (n - 1) / 2) * .55 + (q() - .5) * .15, pz = z + (q() - .5) * .3, k = q();
    if (k < .45) jar(B, px, 0, pz, .55 + q() * .2, q);
    else if (k < .75) basket(B, px, 0, pz, .9 + q() * .3, q, ['#d4a24c', '#c58a45', '#7da13f']);
    else bowl(B, px, 0, pz, .26, q);
  }
}

export { jar, basket, zigzag };
