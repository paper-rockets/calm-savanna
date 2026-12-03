// Small parts for the Japanese family: lanterns, noren curtains, bamboo fences, pines, bells, torii,
// verandas, railings, steps, water wheels and little statues.
import * as THREE from 'three';
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { TAU, TIMBER, JSTONE, RED, NAVY, PAPER, GOLD, BAMBOO, DARK, KAWARA } from './japanese-kit.js';

const { rounded, beam } = K;

// Paper lantern (chochin) hanging from a short cord; glows.
export function chochin(B, x, y, z, { col = '#f2e3c0', size = 1 } = {}) {
  const s = size;
  B.sphere(x, y, z, .17 * s, .24 * s, .17 * s, col, { proto: P.sph2, bucket: 'glassLit' });
  for (const yy of [-.22, .22]) B.cyl(x, y + yy * s - .03 * s, z, .1 * s, .06 * s, DARK, 8, { bucket: 'solid' });
  for (const yy of [-.1, 0, .1]) B.add(P.torus, x, y + yy * s, z, .35 * s, .35 * s, .4 * s, shade(col, .8), Math.PI / 2, 0, 0, 'cloth');
  B.cyl(x, y + .25 * s, z, .012, .3, DARK, 6, { bucket: 'solid' });
  B.glow(x, y, z, .9 * s, col === '#f2e3c0' ? '#ffd27a' : '#ff9a5a');
}

// Stone lantern (toro): base, post, lit fire box, wide cap and a jewel top.
export function toro(B, x, z, q, { size = 1, y = 0 } = {}) {
  const s = size, c = q.pick(JSTONE);
  B.push(x, y, z, 0, 0, 0, s);
  rounded(B, 0, .1, 0, .6, .2, .6, shade(c, .9), 'stone');
  B.cyl(0, .2, 0, .13, .65, c, 8, { bucket: 'stone' });
  rounded(B, 0, .9, 0, .5, .12, .5, c, 'stone');
  B.boxB(0, .96, 0, .36, .34, .36, shade(c, 1.05), { bucket: 'stone' });
  B.box(0, 1.13, .17, .18, .18, .04, '#f6c76a', { bucket: 'glassLit' });
  B.box(0, 1.13, -.17, .18, .18, .04, '#f6c76a', { bucket: 'glassLit' });
  B.cone(0, 1.3, 0, .48, .26, shade(c, .95), 4, { bucket: 'stone', ry: Math.PI / 4 });
  B.sphere(0, 1.6, 0, .08, .1, .08, c, { bucket: 'stone' });
  B.pop();
  B.glow(x, y + 1.13 * s, z, .6 * s);
}

// Noren: split cloth panels hanging across a doorway, with a white crest on the middle panel (face-local).
export function noren(B, x, y, w, h, q, { col = NAVY, panels = 3, crest = 'circle', z = .14 } = {}) {
  B.cyl(x - w / 2 - .1, y + .04, z, .03, w + .2, '#5a3d26', 6, { rz: -Math.PI / 2, bucket: 'wood' });
  const pw = w / panels;
  for (let i = 0; i < panels; i++) {
    const cx = x - w / 2 + (i + .5) * pw;
    rounded(B, cx, y - h / 2, z, pw - .05, h, .025, shade(col, .95 + q() * .1), 'cloth');
  }
  const cx = panels % 2 ? x : x - pw / 2 + pw / 2, cy = y - h * .42, r = Math.min(pw, h) * .26;
  if (crest === 'circle') { B.add(P.torus, cx, cy, z + .02, r * 2, r * 2, r * 3, '#efe9da', 0, 0, 0, 'cloth'); B.cyl(cx, cy, z + .015, r * .45, .02, '#efe9da', 8, { rx: Math.PI / 2, bucket: 'cloth' }); }
  else if (crest === 'bowl') { B.sphere(cx, cy, z + .02, r * 1.1, r * .7, .02, '#efe9da', { proto: P.halfDome, rx: Math.PI, bucket: 'cloth' }); rounded(B, cx, cy + .02, z + .03, r * 2.4, .04, .02, '#efe9da', 'cloth'); for (const sd of [-1, 1]) beam(B, [cx + sd * r * .3, cy + r * 1.3, z + .03], [cx + sd * r * .5, cy + .06, z + .03], .025, .02, '#efe9da', 'cloth'); }
  else if (crest === 'yu') for (let i = -1; i <= 1; i++) for (let k = 0; k < 3; k++) beam(B, [cx + i * r * .6 + (k % 2 ? .04 : -.04), cy - r + k * r * .66, z + .03], [cx + i * r * .6 + (k % 2 ? -.04 : .04), cy - r + (k + 1) * r * .66, z + .03], .035, .02, '#efe9da', 'cloth');
}

// Bamboo fence from x0 to x1 (face-local at z): tight canes with bound rails.
export function bambooFence(B, x0, x1, z, h, q, { gap = null } = {}) {
  for (let x = x0 + .05; x < x1; x += .11) {
    if (gap && x > gap[0] && x < gap[1]) continue;
    B.cyl(x, 0, z, .052, h * (.97 + q() * .06), shade(q.pick(BAMBOO), .92 + q() * .12), 6, { bucket: 'wood' });
  }
  for (const yy of [h * .2, h * .55, h * .88]) for (const [a, b] of gap ? [[x0, gap[0]], [gap[1], x1]] : [[x0, x1]]) if (b - a > .1) {
    B.cyl(a, yy, z + .06, .035, b - a, shade(BAMBOO[1], .85), 6, { rz: -Math.PI / 2, bucket: 'wood' });
    for (let x = a + .3; x < b; x += .6) rounded(B, x, yy, z + .07, .06, .1, .1, '#4a3b2a', 'wood');
  }
  for (const xx of gap ? [x0, gap[0], gap[1], x1] : [x0, x1]) B.cyl(xx, 0, z, .07, h + .1, '#5a4630', 8, { bucket: 'wood' });
}

// Japanese pine: a leaning, twisting trunk with flat cloud-like needle pads.
export function pine(B, x, z, h, q, { lean = null } = {}) {
  const dir = lean ?? q() * TAU, pts = [[x, 0, z]];
  for (let i = 1; i <= 4; i++) { const t = i / 4, p = pts[i - 1]; pts.push([p[0] + Math.sin(dir + (q() - .5) * 1.4) * h * .13, h * .2 * i + (i === 4 ? 0 : 0), p[2] + Math.cos(dir + (q() - .5) * 1.4) * h * .13]); }
  for (let i = 0; i < 4; i++) beam(B, pts[i], pts[i + 1], .26 - i * .04, .24 - i * .04, q.pick(['#5b4636', '#4e3c2e', '#634b38']), 'wood');
  const pads = [pts[4], pts[3], pts[2]].map((p, i) => [p[0] + (i ? Math.sin(dir + i * 2.2) * h * .22 : 0), p[1] + (i ? .1 : .15), p[2] + (i ? Math.cos(dir + i * 2.2) * h * .22 : 0)]);
  pads.forEach((p, i) => {
    if (i) beam(B, [pts[4 - i][0], pts[4 - i][1], pts[4 - i][2]], p, .1, .1, '#56412f', 'wood');
    const R = h * (.26 - i * .03);
    for (let k = 0; k < 4; k++) B.sphere(p[0] + (q() - .5) * R, p[1] + (q() - .3) * .2, p[2] + (q() - .5) * R, R * (.55 + q() * .3), R * .22, R * (.5 + q() * .3), q.pick(['#4f6e35', '#5b7b3c', '#466530', '#62833f']), { proto: P.lump[k % 4], bucket: 'leaf' });
  });
}

// Bronze temple bell hanging from point (x, y, z): y is the top of the hanger.
export function bell(B, x, y, z, size = 1, q = null) {
  const s = size, c = '#4f6b5a';
  B.add(P.torus, x, y - .08 * s, z, .2 * s, .2 * s, .6 * s, '#3f4f45', 0, 0, 0, 'metal');
  B.sphere(x, y - .3 * s, z, .4 * s, .25 * s, .4 * s, c, { proto: P.dome, bucket: 'metal' });
  B.taper(x, y - 1.35 * s, z, .46 * s, .4 * s, 1.05 * s, c, 16, { bucket: 'metal' });
  B.cyl(x, y - 1.4 * s, z, .48 * s, .1 * s, shade(c, .85), 16, { bucket: 'metal' });
  for (const yy of [-.55, -.95]) B.cyl(x, y + yy * s, z, .435 * s, .05 * s, shade(c, 1.15), 16, { bucket: 'metal' });
  for (let i = 0; i < 4; i++) B.sphere(x + Math.sin(i * TAU / 4) * .42 * s, y - 1.1 * s, z + Math.cos(i * TAU / 4) * .42 * s, .07 * s, .07 * s, .07 * s, shade(c, 1.2), { bucket: 'metal' });
}

// Torii gate centred at (x, z), facing +z: pillars, tie beam, plaque, top lintel with swept-up ends.
export function torii(B, x, z, w, h, q, { col = RED[0], ry = 0 } = {}) {
  B.push(x, 0, z, ry);
  for (const sd of [-1, 1]) {
    B.taper(sd * w / 2, 0, 0, .2, .17, h - .3, col, 12, { bucket: 'wood' });
    B.cyl(sd * w / 2, 0, 0, .23, .35, DARK, 12, { bucket: 'solid' });
  }
  rounded(B, 0, h * .76, 0, w + .7, .2, .2, col, 'wood');
  rounded(B, 0, h - .32, 0, w + .9, .22, .26, col, 'wood');
  rounded(B, 0, h - .1, 0, w + 1.2, .22, .34, DARK, 'solid');
  for (const sd of [-1, 1]) beam(B, [sd * (w / 2 + .45), h - .1, 0], [sd * (w / 2 + .85), h + .08, 0], .22, .34, DARK, 'solid');
  rounded(B, 0, (h * .76 + h - .32) / 2, .02, .5, h - .32 - h * .76 - .1, .14, DARK, 'solid');
  rounded(B, 0, (h * .76 + h - .32) / 2, .1, .34, (h - .32 - h * .76) * .6, .04, GOLD, 'metal');
  B.pop();
}

// Raised plank veranda (engawa) from x0 to x1 at height y, depth out from the wall (face-local).
export function engawa(B, x0, x1, depth, y, q, { col = '#8a6440', posts = true } = {}) {
  rounded(B, (x0 + x1) / 2, y - .05, depth / 2 + .02, x1 - x0, .1, depth, shade(col, .9), 'wood');
  for (let z = .1; z < depth; z += .2) rounded(B, (x0 + x1) / 2, y + .01, z, x1 - x0 - .02, .03, .18, shade(col, .95 + q() * .1), 'wood');
  if (posts) for (let x = x0 + .1; x <= x1 - .05; x += Math.max(.9, (x1 - x0 - .2) / Math.max(1, Math.round((x1 - x0) / 1.4)))) {
    B.boxB(x, 0, depth - .12, .14, y - .1, .14, shade(col, .8), { bucket: 'wood' });
    rounded(B, x, .06, depth - .12, .3, .12, .3, q.pick(JSTONE), 'stone');
  }
}

// Railing from x0 to x1 at height y (face-local at z): posts, top rail and a lower rail.
export function railing(B, x0, x1, z, y, h, col, q, { step = .7, mid = true, ends = true } = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = ends ? 0 : 1; i <= (ends ? n : n - 1); i++) rounded(B, x0 + i * (x1 - x0) / n, y + h / 2, z, .08, h, .08, col, 'wood');
  rounded(B, (x0 + x1) / 2, y + h, z, x1 - x0 + .08, .07, .1, col, 'wood');
  if (mid) rounded(B, (x0 + x1) / 2, y + h * .45, z, x1 - x0, .05, .06, col, 'wood');
}

// Stone steps rising toward -z: the bottom step's front edge is at z, the top one meets the platform at z - n*run.
export function steps(B, x, z, w, n, rise, run, q, { col = null, bucket = 'stone' } = {}) {
  for (let i = 0; i < n; i++) rounded(B, x, rise * (i + 1) / 2, z - run * (i + n) / 2, w, rise * (i + 1), run * (n - i), col || q.pick(JSTONE), bucket);
}

// Wooden water wheel in the x-y plane at (x, y, z): two rims, spokes, paddles and a hub.
export function waterWheel(B, x, y, z, R, width, q, { turn = 0 } = {}) {
  const wood = ['#6b4a2e', '#5e4128', '#74522f'];
  for (const sd of [-1, 1]) {
    B.add(proto8(), x, y, z + sd * width / 2, R * 2, R * 2, 1, shade(wood[0], .9), 0, 0, 0, 'wood');
    const n = 8;
    for (let i = 0; i < n; i++) { const a = turn + i * TAU / n; beam(B, [x, y, z + sd * width / 2], [x + Math.cos(a) * R * .95, y + Math.sin(a) * R * .95, z + sd * width / 2], .1, .08, wood[1]); }
  }
  for (let i = 0, n = Math.round(TAU * R / .36); i < n; i++) {
    const a = turn + i * TAU / n, c = Math.cos(a), s = Math.sin(a);
    B.push(x + c * R * .98, y + s * R * .98, z, 0, 0, a);
    rounded(B, .08, 0, 0, .26, .05, width + .08, shade(q.pick(wood), .9 + q() * .2), 'wood');
    B.pop();
  }
  B.cyl(x, y, z - width / 2 - .3, .2, width + .6, '#4b3a2a', 12, { rx: Math.PI / 2, bucket: 'wood' });
}
let _rim = null;
function proto8() {
  if (!_rim) _rim = K.proto(new THREE.TorusGeometry(.5, .04, 4, 24));
  return _rim;
}

// Sitting fox statue (kitsune) with a red bib, facing +z.
export function fox(B, x, y, z, q, { ry = 0, size = 1 } = {}) {
  const c = '#e9e4d8';
  B.push(x, y, z, ry, 0, 0, size);
  rounded(B, 0, .1, 0, .6, .2, .6, q.pick(JSTONE), 'stone');
  B.sphere(0, .48, -.02, .22, .3, .26, c, { bucket: 'render' });
  B.sphere(0, .86, .06, .15, .15, .17, c, { bucket: 'render' });
  B.sphere(0, .82, .2, .07, .06, .1, c, { bucket: 'render' });
  for (const sd of [-1, 1]) B.cone(sd * .08, .96, .04, .05, .17, c, 6, { bucket: 'render' });
  B.sphere(0, .66, .1, .17, .09, .14, RED[0], { bucket: 'cloth' });
  beam(B, [0, .3, -.24], [.05, .75, -.36], .12, .12, c, 'render');
  B.pop();
}

// Temple guardian statue (nio) standing on a block, facing +z.
export function guardian(B, x, y, z, q, { ry = 0, size = 1, col = '#6d675d' } = {}) {
  B.push(x, y, z, ry, 0, 0, size);
  rounded(B, 0, .12, 0, .7, .24, .55, q.pick(JSTONE), 'stone');
  for (const sd of [-1, 1]) beam(B, [sd * .14, .24, 0], [sd * .18, .8, 0], .16, .16, col, 'stone');
  B.taper(0, .75, 0, .26, .3, .7, col, 8, { bucket: 'stone' });
  B.sphere(0, 1.6, 0, .15, .17, .15, shade(col, 1.08), { bucket: 'stone' });
  for (const sd of [-1, 1]) { beam(B, [sd * .3, 1.35, 0], [sd * .45, 1.0, .15], .1, .1, col, 'stone'); beam(B, [sd * .45, 1.0, .15], [sd * .3, 1.45, .25], .09, .09, col, 'stone'); }
  B.cyl(.35, .8, .25, .04, .9, '#4a3b2a', 6, { bucket: 'wood' });
  rounded(B, 0, 1.3, -.08, .5, .08, .1, RED[1], 'cloth');
  B.pop();
}

// Bundle of rice straw sacks (tawara) stacked by a wall.
export function tawara(B, x, z, q, n = 3, ry = 0) {
  B.push(x, 0, z, ry);
  for (let i = 0; i < n; i++) {
    const xx = (i - (n - 1) / 2) * .48, yy = i === n - 1 && n > 2 ? .6 : .22, x2 = i === n - 1 && n > 2 ? 0 : xx;
    B.cyl(x2, yy, -.35, .22, .7, shade(q.pick(BAMBOO), 1.05), 12, { rx: Math.PI / 2, bucket: 'wood' });
    for (const zz of [-.2, .2]) B.add(P.torus, x2, yy, zz, .46, .46, .6, '#8c7440', 0, 0, 0, 'wood');
  }
  B.pop();
}

// Simple wooden bench (face-local).
export function jBench(B, x, z, len, q, ry = 0) {
  B.push(x, 0, z, ry);
  rounded(B, 0, .45, 0, len, .07, .38, '#8a6440', 'wood');
  for (const sd of [-1, 1]) B.boxB(sd * (len / 2 - .15), 0, 0, .08, .42, .32, '#5e4128', { bucket: 'wood' });
  B.pop();
}

// Hanging sign board on a post (face-local), cream board with dark brush marks.
export function signBoard(B, x, y, z, q, { w = .4, h = 1.2 } = {}) {
  rounded(B, x, y - h / 2, z, w, h, .06, '#e8dcc0', 'wood');
  for (let i = 0; i < 4; i++) rounded(B, x, y - .2 - i * h * .21, z + .035, w * .45, .1, .01, DARK, 'solid');
  frameRect(B, x, y - h / 2, z, w, h);
}
function frameRect(B, x, y, z, w, h) {
  for (const sd of [-1, 1]) { rounded(B, x + sd * w / 2, y, z, .05, h + .05, .08, TIMBER[0], 'wood'); rounded(B, x, y + sd * h / 2, z, w + .05, .05, .08, TIMBER[0], 'wood'); }
}

// Shrine rope (shimenawa) with paper zigzags, hung between two points at height y (face-local).
export function shimenawa(B, x0, x1, y, z, q) {
  const n = 8;
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, sag = t => -Math.sin(t * Math.PI) * .12; beam(B, [x0 + (x1 - x0) * t0, y + sag(t0), z], [x0 + (x1 - x0) * t1, y + sag(t1), z], .1, .1, '#d6c38a', 'wood'); }
  for (const t of [.25, .5, .75]) { const xx = x0 + (x1 - x0) * t; for (let k = 0; k < 3; k++) rounded(B, xx + (k % 2 ? .04 : -.04), y - .12 - k * .1, z + .02, .08, .09, .01, PAPER, 'render'); }
}

// Small covered offering box (saisen) in front of a shrine.
export function offeringBox(B, x, z, q) {
  B.boxB(x, 0, z, .9, .55, .5, '#6b4a2e', { bucket: 'wood' });
  for (let i = 0; i < 5; i++) rounded(B, x - .36 + i * .18, .57, z, .1, .04, .5, '#4a3424', 'wood');
}

export { KAWARA };
