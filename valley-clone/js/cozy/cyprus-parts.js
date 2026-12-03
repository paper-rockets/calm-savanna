// Bigger pieces for the Cyprus village: open arcades, domes, belfries, wooden galleries,
// the blue enclosed balcony, and yard things (olive press, bread oven, fountain, jars, cypress).
import * as THREE from 'three';
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { canopy, IRON } from './harbour-kit.js';
import { HONEY, MORTAR, TRIM, honeyFace, archRing } from './cyprus-kit.js';

const { C, proto, rounded, beam, wallFaces } = K;
const TAU = Math.PI * 2;
export const CLAY = ['#b8673f', '#c4754a', '#a95c3a', '#c98458'];

// A wall with arches open right through it (notches from the ground), stone on both faces.
export function arcadeWall(B, len, h, depth, arches, q, { back = true, pal = HONEY, mortar = MORTAR, ring = {} } = {}) {
  const sh = new THREE.Shape(); sh.moveTo(-len / 2, 0);
  for (const a of [...arches].sort((m, n) => m.x - n.x)) {
    const r = a.w / 2;
    sh.lineTo(a.x - r, 0); sh.lineTo(a.x - r, a.spring); sh.absarc(a.x, a.spring, r, Math.PI, 0, true); sh.lineTo(a.x + r, 0);
  }
  sh.lineTo(len / 2, 0); sh.lineTo(len / 2, h); sh.lineTo(-len / 2, h); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, steps: 1, bevelEnabled: false, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2); B.add(proto(geo), 0, 0, 0, 1, 1, 1, mortar, 0, 0, 0, 'stone'); geo.dispose();
  for (const side of back ? [1, -1] : [1]) {
    B.push(0, 0, side * depth / 2, side > 0 ? 0 : Math.PI);
    honeyFace(B, len, 0, h, q, arches.map(a => ({ x: side * a.x, w: a.w + .6, y0: -1, y1: a.spring + a.w / 2 + .3, spring: a.spring })), { pal });
    for (const a of arches) {
      archRing(B, side * a.x, a.spring, a.w / 2, a.w / 2 + .3, .12, q, { back: -depth / 2 - .01, pal, ...ring });
      const n = Math.max(1, Math.ceil(a.spring / .38));
      for (const sd of [-1, 1]) for (let i = 0; i < n; i++)
        rounded(B, side * a.x + sd * (a.w / 2 + .15), (i + .5) * a.spring / n, .06, .28, a.spring / n - .024, .14, q.pick(pal), 'stone');
    }
    B.pop();
  }
}

// Round column with a base and a block capital.
export function column(B, x, z, h, r, q) {
  B.cyl(x, 0, z, r * 1.35, .22, TRIM, 12, { bucket: 'stone' });
  B.cyl(x, .2, z, r, h - .52, shade(q.pick(HONEY), 1.05), 12, { bucket: 'stone' });
  B.taper(x, h - .34, z, r * 1.05, r * 1.5, .16, TRIM, 12, { bucket: 'stone' });
  rounded(B, x, h - .09, z, r * 3.2, .2, r * 3.2, TRIM, 'stone');
}

export function cross(B, x, y, z, size = 1) {
  beam(B, [x, y, z], [x, y + .75 * size, z], .06 * size, .06 * size, '#4b4741', 'metal');
  beam(B, [x - .22 * size, y + .52 * size, z], [x + .22 * size, y + .52 * size, z], .05 * size, .05 * size, '#4b4741', 'metal');
}

// Hemisphere of clay tiles in rows, with ribs and a cornice ring at its foot.
export function tiledDome(B, x, y, z, r, q, { segs = 16, rows = 6, ribs = 8 } = {}) {
  B.push(x, y, z);
  B.add(P.dome, 0, 0, 0, r * 2, r * 2, r * 2, shade(C.roof[0], .85), 0, 0, 0, 'tile');
  for (let row = 0; row < rows; row++) {
    const p0 = row / rows * Math.PI / 2 * .96, p1 = (row + 1) / rows * Math.PI / 2 * .96;
    for (let i = 0; i < segs; i++) {
      const sh = (row % 2) * Math.PI / segs, a = i * TAU / segs + sh + .01, b = (i + 1) * TAU / segs + sh - .01;
      const p = (ph, t, k) => [Math.cos(t) * (r * Math.cos(ph) + k), r * Math.sin(ph) + k * .6, Math.sin(t) * (r * Math.cos(ph) + k)];
      B.quad(p(p0, a, .05), p(p0, b, .05), p(p1, b, .02), p(p1, a, .02), q.pick(C.roof), 'tile');
    }
  }
  for (let k = 0; k < ribs; k++) {
    const t = k * TAU / ribs;
    for (let i = 0; i < 5; i++) {
      const pa = i / 5 * Math.PI / 2, pb = (i + 1) / 5 * Math.PI / 2, rr = r + .06;
      beam(B, [Math.cos(t) * rr * Math.cos(pa), rr * Math.sin(pa), Math.sin(t) * rr * Math.cos(pa)], [Math.cos(t) * rr * Math.cos(pb), rr * Math.sin(pb), Math.sin(t) * rr * Math.cos(pb)], .12, .1, q.pick(C.roof), 'tile');
    }
  }
  B.cyl(0, -.12, 0, r + .14, .16, TRIM, 16, { bucket: 'stone' });
  B.sphere(0, r + .05, 0, .1, .1, .1, '#b69a5d', { bucket: 'metal', proto: P.sph0 });
  cross(B, 0, r + .1, 0, .9);
  B.pop();
}

// Round stone drum with small arched windows, carrying a dome.
export function drum(B, x, y, z, r, h, q, { windows = 4 } = {}) {
  B.push(x, y, z);
  B.cyl(0, 0, 0, r, h, MORTAR, 16, { bucket: 'stone' });
  const rows = Math.max(2, Math.round(h / .34)), rh = h / rows, segs = 14;
  for (let row = 0; row < rows; row++) for (let i = 0; i < segs; i++) {
    const a = (i + (row % 2) * .5) * TAU / segs, yy = (row + .5) * rh;
    if (yy > h * .25 && yy < h * .85 && Array.from({ length: windows }, (_, k) => k * TAU / windows).some(w => Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w))) < .3)) continue;
    B.box(Math.sin(a) * (r + .03), yy, Math.cos(a) * (r + .03), TAU * r / segs - .03, rh - .03, .08, q.pick(HONEY), { ry: a, bucket: 'stone' });
  }
  for (let k = 0; k < windows; k++) {
    const a = k * TAU / windows;
    B.push(Math.sin(a) * (r + .02), 0, Math.cos(a) * (r + .02), a);
    B.box(0, h * .5, 0, .26, h * .5, .06, '#3f6170', { bucket: 'glass' });
    archRing(B, 0, h * .75, .14, .3, .08, q, { n: 5, back: -.02 });
    for (const sd of [-1, 1]) rounded(B, sd * .22, h * .5, .03, .14, h * .5, .1, TRIM, 'stone');
    B.pop();
  }
  B.cyl(0, h - .02, 0, r + .12, .16, TRIM, 16, { bucket: 'stone' });
  B.pop();
}

// Bronze bell hanging from a little wooden beam.
export function bell(B, x, y, z, size = 1) {
  beam(B, [x - .4 * size, y + .25 * size, z], [x + .4 * size, y + .25 * size, z], .12, .12, C.timber);
  B.taper(x, y - .45 * size, z, .3 * size, .13 * size, .55 * size, '#a9843f', 12, { bucket: 'metal' });
  B.cyl(x, y - .48 * size, z, .33 * size, .08 * size, '#9c7a3b', 12, { bucket: 'metal' });
  B.sphere(x, y + .12 * size, z, .07, .1, .07, '#6f6445', { bucket: 'metal' });
}

// Square belfry: four open arches, a cornice and a small tiled dome.
export function belfry(B, x, z, w, y, q) {
  B.push(x, y, z);
  for (const F of wallFaces(w, w)) { B.push(F.x, 0, F.z, F.ry); B.push(0, 0, -.15); arcadeWall(B, w + .3, 1.9, .3, [{ x: 0, w: w * .5, spring: 1.15 }], q, { back: false }); B.pop(); B.pop(); }
  rounded(B, 0, 1.95, 0, w + .55, .2, w + .55, TRIM, 'stone');
  bell(B, 0, 1.35, 0, .8);
  tiledDome(B, 0, 2.1, 0, w * .48, q, { segs: 12, rows: 5, ribs: 6 });
  B.pop();
}

// Bell gable: a stone slab standing on the facade with one arched opening and a bell.
export function bellCote(B, x, y, z, w, q) {
  B.push(x, y, z);
  arcadeWall(B, w, 2.1, .4, [{ x: 0, w: w * .48, spring: 1.0 }], q, { back: true });
  for (let i = 0; i < 4; i++) rounded(B, 0, 2.15 + i * .09, 0, w * (.9 - i * .2) + .1, .14, .5, TRIM, 'stone');
  bell(B, 0, 1.15, 0, .7);
  cross(B, 0, 2.5, 0, 1);
  B.pop();
}

// Wooden gallery along a face (face-local): deck on joists, rail, posts up to the eave.
export function gallery(B, len, depth, floorY, q, { eave = null, ground = true, x = 0 } = {}) {
  B.push(x, 0, 0);
  const posts = Math.max(2, Math.round(len / 1.7) + 1), wood = '#8a6141';
  for (let i = 0; i < Math.ceil(len / .22); i++) rounded(B, -len / 2 + (i + .5) * len / Math.ceil(len / .22), floorY, depth / 2 + .02, len / Math.ceil(len / .22) - .02, .1, depth, '#9a7450', 'wood');
  rounded(B, 0, floorY - .14, depth - .04, len + .1, .2, .14, C.timber, 'wood');
  for (let i = 0; i < Math.ceil(len / .55); i++) rounded(B, -len / 2 + (i + .5) * len / Math.ceil(len / .55), floorY - .14, depth / 2, .1, .14, depth, C.timber, 'wood');
  for (let i = 0; i < posts; i++) {
    const px = -len / 2 + .08 + i * (len - .16) / (posts - 1), base = ground ? 0 : floorY, top = eave ?? floorY + 1.0;
    rounded(B, px, (base + top) / 2, depth - .05, .17, top - base, .17, C.timber, 'wood');
    if (ground) rounded(B, px, .1, depth - .05, .34, .2, .34, TRIM, 'stone');
    else beam(B, [px, floorY - .95, .06], [px, floorY - .12, depth - .1], .13, .13, C.timber);
    if (eave) for (const sd of [-1, 1]) if ((i > 0 || sd > 0) && (i < posts - 1 || sd < 0)) beam(B, [px, eave - .55, depth - .05], [px + sd * .45, eave - .08, depth - .05], .1, .1, C.timber);
  }
  for (const yy of [floorY + .12, floorY + .92]) rounded(B, 0, yy, depth - .05, len, .09, .1, wood, 'wood');
  for (let i = 0; i <= Math.ceil(len / .16); i++) rounded(B, -len / 2 + i * len / Math.ceil(len / .16), floorY + .52, depth - .05, .05, .78, .05, '#7d593c', 'wood');
  for (const sd of [-1, 1]) {
    rounded(B, sd * (len / 2 - .02), floorY + .92, depth / 2, .1, .09, depth, wood, 'wood');
    for (let t = 1; t < Math.ceil(depth / .18); t++) rounded(B, sd * (len / 2 - .02), floorY + .52, t * depth / Math.ceil(depth / .18), .05, .78, .05, '#7d593c', 'wood');
  }
  B.pop();
}

// Blue enclosed wooden balcony (kioski) with a row of small-paned windows (face-local).
export function oriel(B, x, y, w, h, depth, col, s, q) {
  B.push(x, y, 0);
  B.boxB(0, 0, depth / 2, w, h, depth, shade(col, .7), { bucket: 'wood' });
  const n = Math.max(3, Math.round(w / .55)), pw = w / n;
  const panel = (len, cnt) => {
    for (let i = 0; i < cnt; i++) {
      const cx = -len / 2 + (i + .5) * len / cnt, cw = len / cnt;
      rounded(B, cx, .32, .03, cw - .06, .5, .06, shade(col, .92 + q() * .12), 'wood');
      B.box(cx, h * .58, .03, cw - .16, h * .5, .03, '#3e6070', { bucket: 'glass' });
      B.box(cx, h * .58, .05, .03, h * .5, .03, shade(col, 1.15), { bucket: 'wood' });
      for (const yy of [h * .45, h * .7]) B.box(cx, yy, .05, cw - .16, .03, .03, shade(col, 1.15), { bucket: 'wood' });
      rounded(B, cx - cw / 2, h / 2, .05, .08, h, .08, shade(col, 1.08), 'wood');
    }
    rounded(B, len / 2, h / 2, .05, .08, h, .08, shade(col, 1.08), 'wood');
    for (const yy of [.06, .6, h - .08]) rounded(B, 0, yy, .06, len + .06, .1, .08, shade(col, 1.1), 'wood');
  };
  B.push(0, 0, depth); panel(w, n); B.pop();
  for (const sd of [-1, 1]) { B.push(sd * w / 2, 0, depth / 2, sd * Math.PI / 2); panel(depth, Math.max(1, Math.round(depth / .55))); B.pop(); }
  for (let i = 0; i <= n; i += 2) beam(B, [-w / 2 + i * pw, -.95, .08], [-w / 2 + i * pw, -.08, depth - .15], .14, .14, C.timber);
  rounded(B, 0, -.06, depth / 2, w + .14, .14, depth + .1, C.timber, 'wood');
  B.pop();
  canopy(B, x, y + h + .05, w + .4, depth + .35, s, q, { brackets: false, pitch: .45 });
}

// Timber pergola on four posts; reed cover or a canvas sheet.
export function pergola(B, x, z, w, d, base, h, q, { cloth = false } = {}) {
  B.push(x, base, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rounded(B, sx * (w / 2 - .08), h / 2, sz * (d / 2 - .08), .14, h, .14, C.timber, 'wood');
  for (const sz of [-1, 1]) rounded(B, 0, h - .06, sz * (d / 2 - .08), w + .3, .14, .14, C.timber, 'wood');
  for (let i = 0; i < Math.ceil(w / .5) + 1; i++) rounded(B, -w / 2 + i * w / Math.ceil(w / .5), h + .06, 0, .09, .1, d + .35, '#86613f', 'wood');
  if (cloth) B.quad([-w / 2, h + .14, -d / 2], [w / 2, h + .14, -d / 2], [w / 2, h + .08, d / 2], [-w / 2, h + .08, d / 2], '#eadfc4', 'cloth');
  else for (let i = 0; i < Math.ceil(d / .09); i++) beam(B, [-w / 2 - .1, h + .14, -d / 2 + (i + .5) * d / Math.ceil(d / .09)], [w / 2 + .1, h + .14, -d / 2 + (i + .5) * d / Math.ceil(d / .09)], .05, .04, shade('#c9ad74', .9 + q() * .2), 'wood');
  B.pop();
}

// Clay storage jar (pithari).
export function jar(B, x, y, z, size = 1, q = null) {
  const col = q ? q.pick(CLAY) : CLAY[0];
  B.push(x, y, z, 0, 0, 0, size);
  B.cyl(0, 0, 0, .16, .1, shade(col, .85), 12, { bucket: 'tile' });
  B.sphere(0, .45, 0, .34, .42, .34, col, { bucket: 'tile', proto: P.sph2 });
  B.taper(0, .8, 0, .17, .13, .16, col, 12, { bucket: 'tile' });
  B.add(P.torus, 0, .96, 0, .3, .3, 1.6, shade(col, 1.08), Math.PI / 2, 0, 0, 'tile');
  B.pop();
}

// Tall dark cypress made of stacked lumps.
export function cypress(B, x, z, h, q, base = 0) {
  B.cyl(x, base, z, .1, .5, '#5e4a36', 8, { bucket: 'wood' });
  const n = Math.max(5, Math.round(h / .7));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r = .55 * Math.sin(Math.PI * (.18 + .82 * (1 - t) * .9)) * (1 - t * .55) + .12;
    B.add(P.lump[i % 4], x + (q() - .5) * .08, base + .5 + t * (h - .9), z + (q() - .5) * .08, r * 2, h / n * 2.1, r * 2, q.pick(['#3d5a33', '#46653a', '#365231']), 0, q() * TAU, 0, 'leaf');
  }
}

// Cafe table with two rush-seat chairs.
export function cafeSet(B, x, z, q, ry = 0) {
  B.push(x, 0, z, ry);
  B.cyl(0, .72, 0, .38, .05, '#8a5a36', 12, { bucket: 'wood' });
  B.cyl(0, 0, 0, .05, .72, '#4b4136', 8, { bucket: 'metal' });
  B.cyl(0, 0, 0, .22, .04, '#4b4136', 8, { bucket: 'metal' });
  for (const sd of [-1, 1]) {
    B.push(sd * .62, 0, 0, sd * Math.PI / 2 + Math.PI);
    for (const [lx, lz] of [[-.18, -.18], [.18, -.18], [-.18, .18], [.18, .18]]) B.box(lx, .22, lz, .05, .44, .05, '#7a4f30', { bucket: 'wood' });
    B.box(0, .46, 0, .42, .06, .42, '#c9a35e', { bucket: 'wood' });
    for (const lx of [-.18, .18]) B.box(lx, .72, -.19, .05, .55, .05, '#7a4f30', { bucket: 'wood' });
    for (const yy of [.72, .9]) B.box(0, yy, -.19, .4, .06, .04, '#7a4f30', { bucket: 'wood' });
    B.pop();
  }
  B.pop();
}

// Olive mill: round stone basin with an upright millstone, a beam to turn it, and a screw press.
export function olivePress(B, x, z, q) {
  B.push(x, 0, z);
  B.cyl(0, 0, 0, 1.15, .62, MORTAR, 16, { bucket: 'stone' });
  for (let i = 0; i < 14; i++) { const a = i * TAU / 14; B.box(Math.sin(a) * 1.16, .3, Math.cos(a) * 1.16, .5, .56, .08, q.pick(HONEY), { ry: a, bucket: 'stone' }); }
  B.cyl(0, .6, 0, 1.0, .05, '#bfb7a2', 16, { bucket: 'stone' });
  B.cyl(0, .6, 0, .16, 1.3, C.timber, 8, { bucket: 'wood' });
  B.cyl(.45, 1.15, 0, .55, .34, '#c8c0aa', 16, { rz: Math.PI / 2, bucket: 'stone' });
  B.add(P.torus, .62, 1.15, 0, 1.08, 1.08, 1.4, '#b3ab95', 0, Math.PI / 2, 0, 'stone');
  beam(B, [-.4, 1.15, 0], [2.0, 1.15, 0], .13, .13, C.timber);
  // screw press frame behind the mill
  B.push(-1.9, 0, -.3);
  for (const sd of [-1, 1]) rounded(B, sd * .55, 1.15, 0, .26, 2.3, .26, C.timber, 'wood');
  rounded(B, 0, 2.25, 0, 1.6, .3, .32, C.timber, 'wood');
  rounded(B, 0, .45, 0, 1.4, .25, .34, C.timber, 'wood');
  B.cyl(0, .9, 0, .09, 1.3, '#6b553c', 8, { bucket: 'wood' });
  for (let i = 0; i < 4; i++) B.cyl(0, .62 + i * .06, 0, .36, .05, i % 2 ? '#8f7a52' : '#a48b5c', 12, { bucket: 'solid' });
  B.pop();
  B.pop();
}

// Domed clay bread oven on a stone base with a glowing mouth (faces +z).
export function breadOven(B, x, z, r, q) {
  B.push(x, 0, z);
  B.boxB(0, 0, 0, r * 2.3, .7, r * 2.3, MORTAR, { bucket: 'stone' });
  for (const F of wallFaces(r * 2.3, r * 2.3)) { B.push(F.x, 0, F.z, F.ry); honeyFace(B, F.len, 0, .7, q); B.pop(); }
  rounded(B, 0, .72, 0, r * 2.4, .08, r * 2.4, TRIM, 'stone');
  B.add(P.dome, 0, .74, 0, r * 2, r * 1.7, r * 2, '#e6d3ad', 0, 0, 0, 'plaster');
  B.push(0, .76, r * .9);
  B.box(0, .22, .02, .5, .44, .1, '#2d241c', { bucket: 'solid' });
  archRing(B, 0, .3, .26, .42, .12, q, { n: 7, back: -.05 });
  B.box(0, .1, .06, .36, .14, .05, '#e0773a', { bucket: 'glassLit' });
  B.glow(0, .2, .2, .5, '#ff9c4a');
  B.pop();
  B.cyl(-r * .4, .74 + r * 1.1, -r * .3, .1, .45, '#b8673f', 8, { bucket: 'tile' });
  B.pop();
}

// Spout, basin and trough in front of an arched wall niche (face-local, wall at z=0).
export function fountain(B, x, q, { w = 1.9 } = {}) {
  B.push(x, 0, 0);
  B.box(0, 1.5, .02, w * .55, 1.2, .06, '#a99470', { bucket: 'stone' });
  archRing(B, 0, 2.1, w * .28, w * .28 + .26, .14, q, { n: 9, back: 0 });
  B.cyl(0, 1.25, .12, .05, .28, '#8a7a55', 8, { rx: Math.PI / 2, bucket: 'metal' });
  rounded(B, 0, 1.25, .1, .3, .3, .1, TRIM, 'stone');
  rounded(B, 0, .35, .55, w, .7, .9, q.pick(HONEY), 'stone');
  B.box(0, .62, .55, w - .28, .06, .62, '#5d8a98', { bucket: 'glass' });
  beam(B, [0, 1.18, .27], [0, .65, .3], .03, .03, '#9ec4cf', 'glass');
  B.pop();
}

// Rail fence between two posts (along x, face-local).
export function fence(B, x0, x1, z, h, q) {
  const n = Math.max(2, Math.round(Math.abs(x1 - x0) / 1.1) + 1);
  for (let i = 0; i < n; i++) rounded(B, x0 + i * (x1 - x0) / (n - 1), h / 2, z, .12, h, .12, C.timber, 'wood');
  for (const yy of [h * .3, h * .62, h * .92]) rounded(B, (x0 + x1) / 2, yy, z + .07, Math.abs(x1 - x0) + .1, .09, .06, shade('#8f6a46', .9 + q() * .2), 'wood');
}

// Free-standing dry stone yard wall (along x).
export function yardWall(B, x, z, len, h, q, ry = 0) {
  B.push(x, 0, z, ry);
  B.boxB(0, 0, 0, len, h, .5, MORTAR, { bucket: 'stone' });
  for (const side of [1, -1]) { B.push(0, 0, side * .25, side > 0 ? 0 : Math.PI); honeyFace(B, len, 0, h, q); B.pop(); }
  for (let i = 0; i < Math.ceil(len / .55); i++) rounded(B, -len / 2 + (i + .5) * len / Math.ceil(len / .55), h + .1, 0, len / Math.ceil(len / .55) - .04, .22, .58, q.pick(HONEY), 'stone');
  B.pop();
}

// Solid masonry stair climbing along a face from x0 (ground) to x1 at height y1, with a top landing.
export function cyStair(B, x0, x1, y1, q, { depth = 1.0, landing = 1.0 } = {}) {
  const n = Math.max(3, Math.ceil(y1 / .22)), rise = y1 / n, run = (x1 - x0) / n, dir = Math.sign(x1 - x0);
  for (let i = 0; i < n; i++) {
    const top = (i + 1) * rise, xc = x0 + (i + .5) * run;
    rounded(B, xc, top / 2, depth / 2 + .04, Math.abs(run) + .03, top, depth, q.pick(HONEY), 'stone');
    rounded(B, xc, top - .02, depth / 2 + .07, Math.abs(run) + .05, .06, depth + .04, TRIM, 'stone');
  }
  const lx = x1 + dir * landing / 2;
  rounded(B, lx, y1 / 2, depth / 2 + .04, landing, y1, depth, q.pick(HONEY), 'stone');
  rounded(B, lx, y1 - .02, depth / 2 + .07, landing + .05, .07, depth + .04, TRIM, 'stone');
  for (let i = 0; i < n; i++) rounded(B, x0 + (i + .5) * run, (i + 1) * rise + .25, depth + .02, Math.abs(run) + .04, .5, .14, q.pick(HONEY), 'stone');
}

export { IRON };
