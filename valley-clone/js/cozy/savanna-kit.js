// Walls, openings and roofs for the Savanna family (reference\savanna-sheet-a/b.webp):
// orange mud walls with pale patches, painted zigzag bands, rough stone plinths,
// thatch cones and slopes, and corrugated tin.
import * as THREE from 'three';
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { honeyFace } from './cyprus-kit.js';
import { gDoor, archPlate, band } from './greek-kit.js';

const { rounded, beam, wallFaces, proto } = K;
export const TAU = Math.PI * 2;

export const MUD = { orange: ['#bf6a3c', '#c47243', '#b76338', '#c9784a'], red: ['#a94f33', '#b0573a', '#a1472f'],
  ochre: ['#c98a48', '#cf9352', '#c48444'], pink: ['#cf8a76', '#d4937e'], cream: ['#e7d6b4', '#ecdcbd'] };
export const PATCH = ['#d9a777', '#d29b6a', '#e0b483'];
export const PAINT = '#efe2c6';
export const PLINTH = ['#9a8f80', '#a89c8a', '#8e8475', '#b2a690', '#857b6d'];
export const CORAL = ['#ece3cf', '#e3d8c0', '#f2eadb', '#d9cdb4', '#e8ddc6'];
export const CORAL_MORTAR = '#cfc3aa';
export const THATCH = ['#c7a052', '#bb9346', '#d0ab5e', '#b0873d', '#c49a4b'];
export const POLE = '#7a5634', POLE2 = '#8b6842', DARK = '#2c241d', DIRT = '#d6b27c';
export const TIN = ['#9fa19e', '#aeb0ab', '#94968f', '#a7a9a3'], RUST = ['#a35a3a', '#b46a43', '#8e4b31', '#b8794d'];

// Colours for one building. tone picks the mud (orange / red / ochre / pink / cream).
export function paint(s, r, tone = 'orange') {
  s.wall = r.pick(MUD[tone]); s.door = r.pick(['#7a5634', '#6d4b2e', '#86603a']);
  s.frame = '#6b4a2f'; s.shutter = s.door; s.paint = PAINT;
  return s;
}

// Bare earth pad with a few stones and dry grass tufts.
export function ground(B, w, d, q, { dz = .3 } = {}) {
  rounded(B, 0, -.15, dz, w + 2.4, .3, d + 2.4, DIRT, 'ground');
  for (let i = 0; i < 7; i++) {
    const a = q() * TAU, rr = Math.max(w, d) / 2 + .5 + q() * .6, x = Math.sin(a) * rr * (w / Math.max(w, d)), z = Math.cos(a) * rr * (d / Math.max(w, d)) + dz;
    if (q() < .5) rounded(B, x, .02, z, .22 + q() * .2, .12, .18 + q() * .15, q.pick(PLINTH), 'stone');
    else for (let k = 0; k < 4; k++) beam(B, [x, 0, z], [x + (q() - .5) * .3, .22 + q() * .15, z + (q() - .5) * .3], .03, .03, q.pick(['#b89a55', '#a88d4c', '#c4a862']), 'wood');
  }
}

// Rough grey-brown stone footing around a w x d box (h tall), a little proud of the wall.
export function plinth(B, w, d, h, q, { x = 0, z = 0 } = {}) {
  B.push(x, 0, z);
  B.boxB(0, -.04, 0, w + .14, h + .04, d + .14, '#8a8072', { bucket: 'stone' });
  for (const F of wallFaces(w + .14, d + .14)) { B.push(F.x, 0, F.z, F.ry); honeyFace(B, F.len + .1, 0, h, q, [], { pal: PLINTH, depth: .1 }); B.pop(); }
  B.pop();
}

// Pale soft patches where the mud has been re-plastered (face-local, wall at z=0).
export function patches(B, len, y0, y1, q, gaps = [], { n = null, pal = PATCH, bucket = 'plaster' } = {}) {
  const count = n ?? Math.max(1, Math.min(6, Math.round(len * (y1 - y0) / 4)));
  for (let i = 0; i < count; i++) {
    const cx = (q() - .5) * (len - .7), cy = y0 + .25 + q() * Math.max(.1, y1 - y0 - .5);
    if (gaps.some(g => Math.abs(cx - g.x) < g.w / 2 + .3 && cy > g.y - .3 && cy < g.y + g.h + .3)) continue;
    for (let k = 0; k < 1 + Math.floor(q() * 2); k++)
      rounded(B, cx + (q() - .5) * .5, cy + (q() - .5) * .3, .01, .35 + q() * .55, .2 + q() * .32, .03, q.pick(pal), bucket, (q() - .5) * .4);
  }
}

// Painted band along a face: 'zig' line, 'teeth' (filled triangles) or 'diamond' (face-local, x from -len/2).
export function zigzag(B, len, y, h, q, { col = PAINT, z = .03, kind = 'zig', lines = true, x0 = -len / 2 } = {}) {
  const n = Math.max(2, Math.round(len / (h * 1.15))), tw = len / n;
  if (lines) for (const yy of [y, y + h]) rounded(B, x0 + len / 2, yy, z, len, .07, .025, col, 'render');
  for (let i = 0; i < n; i++) {
    const a = x0 + i * tw, m = a + tw / 2, b = a + tw;
    if (kind === 'zig') { beam(B, [a, y + .1, z], [m, y + h - .1, z], .08, .025, col, 'render'); beam(B, [m, y + h - .1, z], [b, y + .1, z], .08, .025, col, 'render'); }
    else if (kind === 'teeth') B.tri([a + .03, y + .08, z + .014], [b - .03, y + .08, z + .014], [m, y + h - .08, z + .014], col, 'render');
    else { const c = y + h / 2, hh = h / 2 - .08; B.quad([a + .04, c, z + .014], [m, c - hh, z + .014], [b - .04, c, z + .014], [m, c + hh, z + .014], col, 'render'); }
  }
}

// Wooden window: dark recess, chunky frame, cross bar, sill and a log lintel (face-local).
export function sWindow(B, x, y, w, h, s, q, { glass = false, shutters = false, frame = s.frame, wz = 0 } = {}) {
  B.box(x, y + h / 2, wz + .012, w, h, .04, glass ? '#2f4a55' : DARK, { bucket: glass ? 'glass' : 'solid' });
  for (const sd of [-1, 1]) rounded(B, x + sd * (w / 2 + .03), y + h / 2, wz + .05, .1, h + .12, .1, frame, 'wood');
  rounded(B, x, y - .04, wz + .07, w + .3, .1, .16, shade(frame, 1.1), 'wood');
  rounded(B, x, y + h + .07, wz + .07, w + .5, .14, .14, POLE, 'wood');
  rounded(B, x, y + h / 2, wz + .045, .05, h, .04, frame, 'wood');
  rounded(B, x, y + h * .55, wz + .045, w, .05, .04, frame, 'wood');
  if (glass) for (const lx of [-w / 4, w / 4]) for (const ly of [h * .3, h * .78]) B.box(x + lx, y + ly, wz + .035, w / 2 - .12, h * .36, .01, q.pick(['#3c606b', '#436976', '#b58c51']), { bucket: 'glass' });
  if (shutters) for (const sd of [-1, 1]) {
    rounded(B, x + sd * (w * .78 + .06), y + h / 2, wz + .06, w / 2, h + .04, .05, s.shutter, 'wood');
    for (let k = 0; k < 4; k++) rounded(B, x + sd * (w * .78 + .06), y + (k + .6) * h / 4.3, wz + .09, w / 2 - .06, .03, .02, shade(s.shutter, .82), 'wood');
  }
}

// Plank door in a pole frame with a lintel log; arch=true crops it round (face-local).
export function sDoor(B, x, y, w, h, col, q, { arch = false, carved = false, frame = POLE, wz = 0, step = true, lintel = true } = {}) {
  B.push(0, 0, wz);
  gDoor(B, x, y, w, h, col, q, arch);
  if (carved) for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
    const yy = y + .3 + i * (h - .7) / 4;
    rounded(B, x + sd * w * .22, yy + .18, .14, w * .3, .3, .04, shade(col, .82), 'wood');
    rounded(B, x + sd * w * .22, yy + .18, .16, w * .14, .14, .03, shade(col, 1.15), 'wood');
  }
  if (!arch) {
    for (const sd of [-1, 1]) rounded(B, x + sd * (w / 2 + .05), y + h / 2, .06, .12, h + .05, .12, frame, 'wood');
    if (lintel) rounded(B, x, y + h + .08, .08, w + .6, .16, .16, POLE, 'wood');
  }
  if (step && y > .05 && y < .9) rounded(B, x, y / 2 - .02, .35, w + .5, y + .04, .6, q.pick(PLINTH), 'stone');
  B.pop();
}

// Round-topped window: dark glass, light surround (coral house, mosque).
export function archWin(B, x, y, w, h, q, { col = CORAL[2], glass = '#2f4f5a', grille = false, wz = 0 } = {}) {
  B.push(0, 0, wz);
  archPlate(B, x, y, w, h, .02, glass, 'glass');
  if (grille) for (let i = 1; i < 4; i++) { rounded(B, x - w / 2 + i * w / 4, y + (h - w / 2) / 2, .035, .03, h - w / 2, .02, '#d9ccb0', 'render'); rounded(B, x, y + i * (h - w / 2) / 4, .035, w, .03, .02, '#d9ccb0', 'render'); }
  band(B, x, y, w, h, true, q, { bw: .14, dz: .07, col });
  rounded(B, x, y - .06, .07, w + .28, .09, .14, col, 'render');
  B.pop();
}

// Draws one opening (see sWindow / sDoor / archWin for the options).
export function sOpening(B, o, s, q, wz = 0) {
  if (o.kind === 'gap') return;
  if (o.kind === 'win') sWindow(B, o.x, o.y, o.w, o.h, s, q, { ...o, wz });
  else if (o.kind === 'door') sDoor(B, o.x, o.y, o.w, o.h, o.col || s.door, q, { ...o, wz });
  else if (o.kind === 'arch') archWin(B, o.x, o.y, o.w, o.h, q, { ...o, wz });
}

// One block of mud wall (soft corners), with a stone plinth when it starts at the ground.
export function mudWall(B, w, d, base, top, s, q, open = {}, { x = 0, z = 0, faces = null, col = s.wall, foot = .45, bucket = 'plaster', spots = true } = {}) {
  B.push(x, 0, z);
  if (base < .01 && foot > 0) plinth(B, w, d, foot, q);
  rounded(B, 0, (base + top) / 2, 0, w, top - base, d, col, bucket);
  for (const F of wallFaces(w, d)) {
    if (faces && !faces.includes(F.id)) continue;
    B.push(F.x, 0, F.z, F.ry);
    const list = open[F.id] || [];
    if (spots) patches(B, F.len, Math.max(base, foot), top, q, list);
    for (const o of list) sOpening(B, o, s, q);
    B.pop();
  }
  B.pop();
}

// Coral-stone wall: pale blocks in courses all the way up (Swahili coast house, mosque).
export function coralWall(B, w, d, base, top, s, q, open = {}, { x = 0, z = 0, faces = null } = {}) {
  B.push(x, 0, z);
  B.boxB(0, base - (base < .01 ? .04 : 0), 0, w, top - base, d, CORAL_MORTAR, { bucket: 'stone' });
  for (const F of wallFaces(w, d)) {
    if (faces && !faces.includes(F.id)) continue;
    B.push(F.x, 0, F.z, F.ry);
    const list = open[F.id] || [];
    const gaps = list.map(o => ({ x: o.x, w: o.w + .36, y0: o.y - (o.kind === 'door' ? .4 : .15), y1: o.y + o.h + .2, ...(o.kind === 'arch' || o.arch ? { spring: o.y + o.h - o.w / 2 } : {}) }));
    honeyFace(B, F.len, base, top - base, q, gaps, { pal: CORAL, depth: .1 });
    for (const o of list) sOpening(B, o, s, q, .1);
    B.pop();
  }
  B.pop();
}

// Evenly spaced openings along one face.
export function row(len, ys, { w = .7, h = .9, n = null, kind = 'win', ...rest } = {}) {
  const count = n ?? Math.max(1, Math.min(3, Math.floor(len / 2.3)));
  const out = [];
  for (const y of ys) for (let i = 0; i < count; i++) out.push({ kind, x: -len / 2 + (i + .5) * len / count, y, w, h, ...rest });
  return out;
}

// Round mud wall (16 flats, flat 0 faces +z). door/wins give the flat index; zig = height of the painted band.
export function roundWall(B, r, h, s, q, { door = 0, dw = .9, dh = 2.0, wins = [], zig = null, zkind = 'zig', foot = .4, col = s.wall } = {}) {
  const n = 16, ap = r * Math.cos(Math.PI / n), fw = 2 * r * Math.sin(Math.PI / n);
  for (let i = 0; i < Math.round(TAU * (r + .1) / .45); i++) {
    const a = i * TAU / Math.round(TAU * (r + .1) / .45);
    for (const [yy, hh] of [[foot * .27, foot * .54], [foot * .76, foot * .46]]) {
      B.push(Math.sin(a) * (r + .03), 0, Math.cos(a) * (r + .03), a);
      rounded(B, (q() - .5) * .05, yy, .02, .42 + q() * .1, hh - .03, .2, q.pick(PLINTH), 'stone');
      B.pop();
    }
  }
  B.taper(0, 0, 0, r, r * .97, h, col, 16, { bucket: 'plaster', ry: Math.PI / n });
  for (let k = 0; k < n; k++) {
    const a = k * TAU / n;
    B.push(Math.sin(a) * ap, 0, Math.cos(a) * ap, a);
    const isDoor = k === door, win = wins.find(o => o.k === k);
    if (q() < .5 && !isDoor) patches(B, fw, foot, h, q, [], { n: 1 });
    if (zig != null && !isDoor && !(win && win.y < zig + .5 && win.y + win.h > zig)) zigzag(B, fw + .02, zig, .5, q, { kind: zkind, x0: -fw / 2 - .01 });
    if (isDoor) sDoor(B, 0, foot - .05, dw, dh, s.door, q, { lintel: true });
    if (win) sWindow(B, 0, win.y, win.w, win.h, s, q);
    B.pop();
  }
}

// Straw cone roof: thick eave bundle, overlapping skirts, strands, a fringe and a tied top knot.
export function thatchCone(B, y, r, h, q, { knot = true, spike = true } = {}) {
  B.taper(0, y - .34, 0, r, r * .93, .36, shade(THATCH[3], .9), 16, { bucket: 'wood' });
  for (let k = 0; k < 4; k++) {
    const t = k / 4, rr = r * (1 - t * .5) * .99, yy = y + h * t * .55;
    B.cone(0, yy - .06, 0, rr, h * (1 - t * .55) + .06, shade(THATCH[k % THATCH.length], .95 + q() * .1), 16, { bucket: 'wood' });
  }
  const ns = Math.round(TAU * r / .32);
  for (let i = 0; i < ns; i++) {
    const a = i * TAU / ns + q() * .06;
    if (q() < .6) beam(B, [Math.sin(a) * r * 1.01, y - .04, Math.cos(a) * r * 1.01], [Math.sin(a) * .15, y + h - .1, Math.cos(a) * .15], .04, .03, shade(q.pick(THATCH), .86 + q() * .16), 'wood');
    const b = a + TAU / ns / 2, rr = r + .02 + q() * .05;
    for (const db of [0, .45]) beam(B, [Math.sin(b + db * TAU / ns) * (r - .05), y - .2, Math.cos(b + db * TAU / ns) * (r - .05)], [Math.sin(b + db * TAU / ns) * rr, y - .38 - q() * .22, Math.cos(b + db * TAU / ns) * rr], .09 + q() * .05, .05, shade(q.pick(THATCH), .82 + q() * .2), 'wood');
  }
  if (knot) { B.taper(0, y + h - .45, 0, .22, .1, .45, shade(THATCH[1], .8), 8, { bucket: 'wood' }); B.add(P.torus, 0, y + h - .3, 0, .38, .38, 1.4, POLE, Math.PI / 2, 0, 0, 'wood'); }
  if (spike) { B.cyl(0, y + h - .1, 0, .045, .7, POLE, 6, { bucket: 'wood' }); B.sphere(0, y + h + .6, 0, .07, .07, .07, POLE, { bucket: 'wood' }); }
}

// Shape of a sloped roof over a w x d box with its ridge along x: faces in roof-local frames.
export function roofFrame(w, d, y, pitch, ov, hip, endOv = ov) {
  const W = w + 2 * (hip ? ov : endOv), D = d + 2 * ov, run = D / 2, ridgeHalf = hip ? Math.max(0, W - D) / 2 : W / 2;
  const lift = .06, peak = y + (d / 2) * pitch + lift, slope = Math.hypot(run, run * pitch), angle = Math.atan(pitch);
  const faces = [{ ry: 0, ox: 0, top: ridgeHalf, grow: hip }, { ry: Math.PI, ox: 0, top: ridgeHalf, grow: hip }];
  if (hip) faces.push({ ry: Math.PI / 2, ox: ridgeHalf, top: 0, grow: true }, { ry: -Math.PI / 2, ox: -ridgeHalf, top: 0, grow: true });
  for (const f of faces) f.hw = u => f.grow ? f.top + u / slope * run : f.top;
  return { W, D, run, ridgeHalf, peak, slope, angle, faces, eave: peak - run * pitch };
}

// Thatch over one roof frame: stepped courses, a thick eave, strands, hanging fringe, hip and ridge bundles.
export function thatchRoof(B, w, d, y, pitch, q, { hip = true, ov = .7, endOv = .45, along = 'x', sticks = true, thick = .3 } = {}) {
  const turn = along === 'z'; if (turn) B.push(0, 0, 0, Math.PI / 2);
  const L = turn ? d : w, S = turn ? w : d, R = roofFrame(L, S, y, pitch, ov, hip, endOv);
  for (const f of R.faces) {
    B.push(f.ox, R.peak, 0, f.ry, R.angle);
    const nz = Math.max(3, Math.ceil(R.slope / .42)), step = R.slope / nz;
    for (let iz = 0; iz < nz; iz++) {
      const z0 = iz * step - (iz ? .05 : 0), z1 = (iz + 1) * step, h0 = f.hw(z0) + .03, h1 = f.hw(z1) + .03;
      const nc = Math.max(1, Math.round(h1 * 2 / 1.1));
      for (let c = 0; c < nc; c++) {
        const u0 = -1 + c * 2 / nc, u1 = u0 + 2 / nc, e = c === nc - 1 ? 0 : .04, dz = (q() - .5) * .12, col = shade(q.pick(THATCH), .9 + q() * .16);
        B.quad([u0 * h0, .02, z0], [(u1 + e) * h0, .02, z0], [(u1 + e) * h1, .1, z1 + dz], [u0 * h1, .1, z1 + dz], col, 'wood');
        B.quad([u0 * h1, .1, z1 + dz], [(u1 + e) * h1, .1, z1 + dz], [(u1 + e) * h1, -.04, z1 + dz + .02], [u0 * h1, -.04, z1 + dz + .02], shade(col, .93), 'wood');
      }
    }
    const hs = f.hw(R.slope);
    B.quad([-f.hw(0), -thick, 0], [f.hw(0), -thick, 0], [hs, -thick, R.slope], [-hs, -thick, R.slope], shade(THATCH[3], .55), 'wood');
    beam(B, [-hs - .05, -thick / 2 + .02, R.slope - .02], [hs + .05, -thick / 2 + .02, R.slope - .02], thick + .12, .28, shade(THATCH[3], .9), 'wood');
    for (let xx = -hs + .08; xx < hs - .05; xx += .1 + q() * .12)
      beam(B, [xx, -thick + .05, R.slope - .08], [xx + (q() - .5) * .1, -thick - .04 - q() * .22, R.slope + .06], .08 + q() * .05, .05, shade(q.pick(THATCH), .8 + q() * .2), 'wood');
    for (let i = 0; i < Math.round(hs * 2 / .9); i++) {
      const t = (i + q() * .9) / Math.round(hs * 2 / .9), xb = -hs + .15 + t * (hs * 2 - .3), xt = xb * f.hw(R.slope * .1) / hs;
      beam(B, [xt, .14, R.slope * (.1 + q() * .4)], [xb, .16, R.slope - .1], .035, .03, shade(q.pick(THATCH), .85 + q() * .15), 'wood');
    }
    if (f.grow) for (const sd of [-1, 1]) beam(B, [sd * f.top, .12, 0], [sd * hs, .1, R.slope], .3, .22, shade(THATCH[1], .88), 'wood');
    else for (const sd of [-1, 1]) beam(B, [sd * f.top, .08, 0], [sd * f.top, .04, R.slope], .26, .3, shade(THATCH[1], .9), 'wood');
    B.pop();
  }
  if (R.ridgeHalf > .01) {
    beam(B, [-R.ridgeHalf - .1, R.peak + .14, 0], [R.ridgeHalf + .1, R.peak + .14, 0], .34, .4, shade(THATCH[1], .82), 'wood');
    if (sticks) for (let xx = -R.ridgeHalf + .3; xx <= R.ridgeHalf - .2; xx += .9)
      for (const sd of [-1, 1]) beam(B, [xx, R.peak - .1, sd * .55], [xx, R.peak + .55, -sd * .3], .06, .06, POLE, 'wood');
  } else B.taper(0, R.peak - .1, 0, .3, .12, .5, shade(THATCH[1], .8), 8, { bucket: 'wood' });
  if (turn) B.pop();
  return R;
}

// Corrugated tin over one roof frame: sheets with ribs, rust streaks, ridge and hip caps.
export function tinRoof(B, w, d, y, pitch, q, { hip = false, ov = .55, endOv = .4, along = 'x', rust = .35 } = {}) {
  const turn = along === 'z'; if (turn) B.push(0, 0, 0, Math.PI / 2);
  const L = turn ? d : w, S = turn ? w : d, R = roofFrame(L, S, y, pitch, ov, hip, endOv);
  for (const f of R.faces) {
    B.push(f.ox, R.peak, 0, f.ry, R.angle);
    const hs = f.hw(R.slope), sheets = Math.max(2, Math.round(hs * 2 / 1.0));
    for (let i = 0; i < sheets; i++) {
      const a = -hs + i * hs * 2 / sheets, b = a + hs * 2 / sheets, col = q() < rust ? q.pick(RUST) : q.pick(TIN);
      const ta = f.grow ? a * f.hw(0) / hs : a, tb = f.grow ? b * f.hw(0) / hs : b;
      B.quad([ta, 0, 0], [tb, 0, 0], [b, 0, R.slope], [a, 0, R.slope], col, 'metal');
      if (q() < .5) { const sx = a + (b - a) * (.2 + q() * .6), k = f.grow ? f.hw(R.slope * .4) / hs : 1; if (!f.grow || Math.abs(sx * k) < f.hw(R.slope * .4) - .2) B.quad([sx * k - .12, .012, R.slope * .4], [sx * k + .12, .012, R.slope * .4], [sx + .2, .012, R.slope], [sx - .2, .012, R.slope], q.pick(RUST), 'metal'); }
    }
    for (let xx = -hs + .12; xx < hs; xx += .24) {
      const u0 = f.grow && Math.abs(xx) > f.top ? (Math.abs(xx) - f.top) / (hs - f.top) * R.slope : 0;
      if (R.slope - u0 > .15) beam(B, [xx, .03, u0], [xx, .03, R.slope], .04, .04, q.pick(TIN), 'metal');
    }
    rounded(B, 0, -.05, R.slope - .02, hs * 2 + .04, .12, .06, shade(TIN[2], .8), 'metal');
    if (f.grow) for (const sd of [-1, 1]) beam(B, [sd * f.top, .06, 0], [sd * hs, .06, R.slope], .14, .07, shade(TIN[1], .9), 'metal');
    B.pop();
  }
  if (R.ridgeHalf > .01) beam(B, [-R.ridgeHalf - .05, R.peak + .05, 0], [R.ridgeHalf + .05, R.peak + .05, 0], .16, .3, shade(TIN[0], .9), 'metal');
  if (turn) B.pop();
  return R;
}

// Triangle of wall that fills a gable end (face-local, base at y, width len, apex height rise).
export function gableEnd(B, len, y, rise, depth, col, bucket = 'plaster') {
  const sh = new THREE.Shape(); sh.moveTo(-len / 2, 0); sh.lineTo(len / 2, 0); sh.lineTo(0, rise); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); g.translate(0, 0, -depth);
  B.add(proto(g), 0, y - .02, 0, 1, 1, 1, col, 0, 0, 0, bucket); g.dispose();
}

// Mud gable ends on the left and right walls (for a roof whose ridge runs along x).
export function mudGables(B, w, d, y, pitch, col, q) {
  for (const sd of [-1, 1]) {
    B.push(sd * w / 2, 0, 0, sd * Math.PI / 2);
    gableEnd(B, d, y, d / 2 * pitch, w / 2, col);
    patches(B, d * .5, y, y + d / 2 * pitch * .5, q, [], { n: 1 });
    B.pop();
  }
}

// Mud parapet blocks along the top of a flat roof; crenellated=true stands little merlons on it.
export function parapet(B, w, d, y, col, q, { h = .4, merlons = true, mw = .38, gap = .6, faces = null, spouts = true } = {}) {
  rounded(B, 0, y - .05, 0, w + .1, .16, d + .1, shade(col, .95), 'plaster');
  for (const F of wallFaces(w, d)) {
    if (faces && !faces.includes(F.id)) continue;
    B.push(F.x, 0, F.z, F.ry);
    rounded(B, 0, y + h / 2, -.12, F.len + .1, h, .26, col, 'plaster');
    if (merlons) { const n = Math.max(2, Math.floor((F.len + gap) / (mw + gap))); for (let i = 0; i < n; i++) rounded(B, -F.len / 2 + mw / 2 + .02 + i * (F.len - mw - .04) / Math.max(1, n - 1), y + h + .12, -.12, mw, .26, .26, shade(col, .97 + q() * .06), 'plaster'); }
    if (spouts && F.len > 3) for (const sx of [-F.len * .28, F.len * .28]) B.cyl(sx, y + .1, .05, .07, .5, POLE, 6, { rx: Math.PI / 2, bucket: 'wood' });
    B.pop();
  }
}
