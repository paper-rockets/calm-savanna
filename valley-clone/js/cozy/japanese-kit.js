// Walls, openings and roofs for the Japanese family (reference\japanese-sheet.webp and japanese-sheet-b.webp):
// dark timber frames with cream plaster panels, grey stone bases, lattice windows, paper screens,
// and blue-grey kawara tile roofs with ribs, heavy ridges and end tiles.
import * as THREE from 'three';
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { honeyFace } from './cyprus-kit.js';

const { rounded, beam, wallFaces, proto } = K;
export const TAU = Math.PI * 2;

export const PLASTER = ['#eee5d0', '#f1e9d6', '#e9dfc8', '#ece1c9'];
export const TIMBER = ['#5a3d26', '#634329', '#53371f'];
export const PLANK = ['#6b4a2e', '#5e4128', '#74522f', '#664629'];
export const CHAR = ['#3f342c', '#46392e', '#382e27'];
export const KAWARA = ['#3e4757', '#465063', '#394150', '#4b5568', '#424b5c'];
export const COPPER = ['#5d7d73', '#668a7e', '#557369'];
export const JSTONE = ['#9c9a92', '#a9a69c', '#8f8e88', '#b4b0a5', '#85847e', '#a19d92'];
export const RED = ['#c2462b', '#b83f27', '#cc5233'];
export const NAVY = '#2c3a5e', PAPER = '#f3ead2', GOLD = '#c9a24a', DARK = '#2a221c', LIT = '#f0c77a';
export const BAMBOO = ['#b9a35a', '#a99450', '#c4b066'];
export const GRAVEL = '#cfc4ab';

// Colours for one building: tone 'natural' (brown timber), 'dark' (old dark timber), 'red' (lacquered).
export function paint(s, r, tone = 'natural') {
  s.wall = r.pick(PLASTER);
  s.timber = tone === 'red' ? r.pick(RED) : tone === 'dark' ? r.pick(CHAR) : r.pick(TIMBER);
  s.plank = tone === 'dark' ? r.pick(CHAR) : r.pick(PLANK);
  s.door = r.pick(PLANK); s.frame = s.timber; s.shutter = s.plank; s.paint = PAPER;
  s.roof = KAWARA;
  return s;
}

// Raked gravel pad with a few stones and moss tufts.
export function ground(B, w, d, q, { dz = .3, col = GRAVEL } = {}) {
  rounded(B, 0, -.15, dz, w + 2.4, .3, d + 2.4, col, 'ground');
  for (let i = 0; i < 7; i++) {
    const a = q() * TAU, rr = Math.max(w, d) / 2 + .5 + q() * .6, x = Math.sin(a) * rr * (w / Math.max(w, d)), z = Math.cos(a) * rr * (d / Math.max(w, d)) + dz;
    if (q() < .55) rounded(B, x, .03, z, .3 + q() * .25, .16, .24 + q() * .2, q.pick(JSTONE), 'stone');
    else B.sphere(x, .06, z, .2 + q() * .12, .1, .18, q.pick(['#6f8a45', '#5f7d3c', '#7d9650']), { bucket: 'leaf' });
  }
}

// Grey stone footing (coursed blocks) around a w x d box, h tall.
export function stoneBase(B, w, d, h, q, { x = 0, z = 0, pal = JSTONE } = {}) {
  B.push(x, 0, z);
  B.boxB(0, -.04, 0, w, h + .04, d, '#8c8a83', { bucket: 'stone' });
  for (const F of wallFaces(w, d)) { B.push(F.x, 0, F.z, F.ry); honeyFace(B, F.len + .1, -.02, h + .02, q, [], { pal, depth: .1 }); B.pop(); }
  rounded(B, 0, h - .02, 0, w + .12, .08, d + .12, shade(pal[3], .95), 'stone');
  B.pop();
}

// Battered stone base (castle, bell tower): courses of big rough stones stepping inward as they rise.
export function batteredBase(B, w0, d0, w1, d1, h, q, { pal = JSTONE } = {}) {
  const rows = Math.max(3, Math.round(h / .42)), rh = h / rows;
  for (let i = 0; i < rows; i++) {
    const t = (i + .5) / rows, w = w0 + (w1 - w0) * t, d = d0 + (d1 - d0) * t, y = i * rh;
    B.boxB(0, y - (i ? 0 : .04), 0, w - .16, rh + (i ? .01 : .04), d - .16, '#8a8880', { bucket: 'stone' });
    for (const F of wallFaces(w, d)) {
      B.push(F.x, 0, F.z, F.ry);
      for (let x = -F.len / 2 - q() * .4; x < F.len / 2;) {
        const bw = .55 + q() * .5, l = Math.max(x, -F.len / 2), r = Math.min(x + bw - .03, F.len / 2);
        if (r - l > .1) rounded(B, (l + r) / 2, y + rh / 2, -.08, r - l, rh - .03, .2, q.pick(pal), 'stone', (q() - .5) * .05);
        x += bw;
      }
      B.pop();
    }
  }
  rounded(B, 0, h - .03, 0, w1 + .1, .1, d1 + .1, shade(pal[3], .92), 'stone');
}

// Lattice window (koshi): close vertical slats over a dark or lit backing (face-local).
export function latticeWin(B, x, y, w, h, s, q, { lit = false, slat = .11, col = s.timber } = {}) {
  B.box(x, y + h / 2, .01, w, h, .03, lit ? LIT : DARK, { bucket: lit ? 'glassLit' : 'solid' });
  for (let xx = -w / 2 + slat / 2; xx < w / 2 - .02; xx += slat) rounded(B, x + xx, y + h / 2, .045, .045, h, .05, col, 'wood');
  for (const yy of [h * .33, h * .7]) rounded(B, x, y + yy, .06, w, .04, .03, col, 'wood');
  frame(B, x, y, w, h, col);
}

// Paper screen (shoji): cream paper with a thin wooden grid, softly lit when lit=true.
export function shoji(B, x, y, w, h, s, q, { lit = false, cols = null, rows = null, col = '#8a6a48' } = {}) {
  B.box(x, y + h / 2, .015, w, h, .03, lit ? '#f6dfa8' : PAPER, { bucket: lit ? 'glassLit' : 'render' });
  const nc = cols ?? Math.max(2, Math.round(w / .32)), nr = rows ?? Math.max(2, Math.round(h / .38));
  for (let i = 1; i < nc; i++) rounded(B, x - w / 2 + i * w / nc, y + h / 2, .04, .03, h, .025, col, 'wood');
  for (let i = 1; i < nr; i++) rounded(B, x, y + i * h / nr, .04, w, .03, .025, col, 'wood');
  frame(B, x, y, w, h, s.timber);
}

// Chunky timber frame around an opening (face-local).
export function frame(B, x, y, w, h, col) {
  for (const sd of [-1, 1]) rounded(B, x + sd * (w / 2 + .05), y + h / 2, .06, .1, h + .1, .1, col, 'wood');
  rounded(B, x, y - .05, .07, w + .2, .1, .12, col, 'wood');
  rounded(B, x, y + h + .05, .07, w + .2, .1, .12, col, 'wood');
}

// Sliding door: two lattice leaves, the right one a little open onto a dark (or lit) inside.
export function slideDoor(B, x, y, w, h, s, q, { lit = false, paper = false } = {}) {
  B.box(x, y + h / 2, .01, w, h, .03, lit ? LIT : DARK, { bucket: lit ? 'glassLit' : 'solid' });
  for (const [cx, z] of [[-w * .25, .04], [w * .12, .07]]) {
    const lw = w / 2;
    rounded(B, x + cx, y + h / 2, z, lw, h, .04, shade(s.door, .9), 'wood');
    if (paper) shoji(B, x + cx, y + h * .3, lw - .14, h * .62, s, q, { cols: 2, rows: 3 });
    else for (let xx = -lw / 2 + .08; xx < lw / 2 - .04; xx += .12) rounded(B, x + cx + xx, y + h / 2, z + .03, .04, h - .1, .03, shade(s.door, 1.12), 'wood');
  }
  frame(B, x, y, w, h, s.timber);
}

// Heavy plank door (storehouse, mill) with iron studs.
export function plankDoor(B, x, y, w, h, s, q, { col = s.plank } = {}) {
  for (let i = 0; i < Math.round(w / .2); i++) rounded(B, x - w / 2 + (i + .5) * w / Math.round(w / .2), y + h / 2, .04, w / Math.round(w / .2) - .02, h, .06, shade(col, .9 + q() * .2), 'wood');
  for (const yy of [h * .22, h * .78]) rounded(B, x, y + yy, .08, w, .08, .03, '#4b4a46', 'metal');
  frame(B, x, y, w, h, s.timber);
}

// Round window with a lattice cross (tea house).
export function roundWin(B, x, y, r, s, q, { lit = false } = {}) {
  B.cyl(x, y, .0, r, .04, lit ? LIT : PAPER, 16, { rx: Math.PI / 2, bucket: lit ? 'glassLit' : 'render' });
  B.add(K.proto(new THREE.TorusGeometry(.5, .06, 6, 20)), x, y, .05, r * 2.1, r * 2.1, r * 2.4, s.timber, 0, 0, 0, 'wood');
  for (let i = -2; i <= 2; i++) { rounded(B, x + i * r * .36, y, .045, .025, Math.sqrt(Math.max(0, 1 - (i * .36) ** 2)) * r * 2, .02, s.timber, 'wood'); }
  rounded(B, x, y, .05, r * 2, .025, .02, s.timber, 'wood');
}

// Small window with square bars (castle, storehouse).
export function barWin(B, x, y, w, h, s, q, { col = s.timber, shutter = false } = {}) {
  B.box(x, y + h / 2, .01, w, h, .03, DARK, { bucket: 'solid' });
  for (let i = 1; i < 4; i++) rounded(B, x - w / 2 + i * w / 4, y + h / 2, .05, .05, h, .05, col, 'wood');
  frame(B, x, y, w, h, col);
  if (shutter) rounded(B, x + w * .9, y + h / 2, .1, w * .8, h + .1, .08, '#e9e2d0', 'render');
}

// Bamboo blind (sudare) hanging over an opening, rolled partly down.
export function blind(B, x, y, w, h, q) {
  for (let yy = 0; yy < h; yy += .07) rounded(B, x, y + h - yy - .03, .1, w, .05, .03, shade(q.pick(BAMBOO), .92 + q() * .12), 'wood');
  for (const sd of [-1, 1]) rounded(B, x + sd * w * .3, y + h / 2, .13, .03, h, .02, '#7a5a34', 'wood');
}

// Draws one opening (kinds: lattice, shoji, slide, plank, round, bar, blind, gap).
export function jOpening(B, o, s, q) {
  if (o.kind === 'gap') return;
  if (o.kind === 'lattice') latticeWin(B, o.x, o.y, o.w, o.h, s, q, o);
  else if (o.kind === 'shoji') shoji(B, o.x, o.y, o.w, o.h, s, q, o);
  else if (o.kind === 'slide') slideDoor(B, o.x, o.y, o.w, o.h, s, q, o);
  else if (o.kind === 'plank') plankDoor(B, o.x, o.y, o.w, o.h, s, q, o);
  else if (o.kind === 'round') roundWin(B, o.x, o.y + o.h / 2, o.h / 2, s, q, o);
  else if (o.kind === 'bar') barWin(B, o.x, o.y, o.w, o.h, s, q, o);
  else if (o.kind === 'blind') { latticeWin(B, o.x, o.y, o.w, o.h, s, q, o); blind(B, o.x, o.y + o.h * .35, o.w + .1, o.h * .65, q); }
}

// One storey of timber frame and plaster: posts, sill, head beam, optional plank or namako skirt.
// lower: null | 'plank' | 'namako'; plank=true makes the whole wall boards (storehouse, mill).
export function jWall(B, w, d, base, top, s, q, open = {}, { x = 0, z = 0, faces = null, lower = 'plank', lowerH = .85, plank = false, posts = 1.7, col = s.wall, timber = true } = {}) {
  B.push(x, 0, z);
  rounded(B, 0, (base + top) / 2, 0, w, top - base, d, plank ? s.plank : col, plank ? 'wood' : 'render');
  for (const F of wallFaces(w, d)) {
    if (faces && !faces.includes(F.id)) continue;
    B.push(F.x, 0, F.z, F.ry);
    const list = open[F.id] || [], L = F.len;
    const inOpen = (xx, pad = .12) => list.some(o => Math.abs(xx - o.x) < o.w / 2 + pad);
    if (plank) for (let xx = -L / 2 + .12; xx < L / 2 - .05; xx += .24) {
      const spans = list.filter(o => Math.abs(xx - o.x) < o.w / 2 + .1);
      let y0 = base;
      for (const o of spans.sort((a, b) => a.y - b.y)) { if (o.y - y0 > .1) rounded(B, xx, (y0 + o.y) / 2, .03, .22, o.y - y0, .05, shade(s.plank, .9 + q() * .2), 'wood'); y0 = o.y + o.h; }
      if (top - y0 > .1) rounded(B, xx, (y0 + top) / 2, .03, .22, top - y0, .05, shade(s.plank, .9 + q() * .2), 'wood');
    } else if (lower) for (let xx = -L / 2 + .1; xx < L / 2 - .05; xx += lower === 'namako' ? .5 : .2) {
      if (list.some(o => o.y < base + lowerH && Math.abs(xx - o.x) < o.w / 2 + .1)) continue;
      if (lower === 'plank') rounded(B, xx, base + lowerH / 2, .03, .19, lowerH, .05, shade(s.plank, .9 + q() * .2), 'wood');
      else { rounded(B, xx + .14, base + lowerH / 2, .02, .5, lowerH, .04, '#4b4f55', 'slate'); beam(B, [xx - .1, base + .05, .05], [xx + .38, base + lowerH - .05, .05], .06, .03, '#efeadf', 'render'); beam(B, [xx + .38, base + .05, .05], [xx - .1, base + lowerH - .05, .05], .06, .03, '#efeadf', 'render'); }
    }
    if (!plank && !timber) { if (lower) rounded(B, 0, base + lowerH + .05, .06, L + .06, .12, .12, '#e4dccb', 'render'); }
    else if (!plank) {
      if (lower) rounded(B, 0, base + lowerH + .04, .05, L, .08, .08, s.timber, 'wood');
      for (let i = 0, n = Math.max(1, Math.round(L / posts)); i <= n; i++) {
        const xx = -L / 2 + i * L / n; if (i > 0 && i < n && inOpen(xx)) continue;
        rounded(B, xx, (base + top) / 2, .05, .18, top - base, .1, s.timber, 'wood');
      }
      rounded(B, 0, top - .1, .06, L + .1, .2, .12, s.timber, 'wood');
      const head = Math.max(0, ...list.filter(o => o.kind !== 'gap').map(o => o.y + o.h));
      if (head > base + .5 && head < top - .45) rounded(B, 0, head + .08, .06, L + .06, .15, .11, s.timber, 'wood');
    } else for (const sd of [-1, 1]) rounded(B, sd * (L / 2 - .05), (base + top) / 2, .07, .16, top - base, .16, shade(s.plank, .8), 'wood');
    for (const o of list) jOpening(B, o, s, q);
    B.pop();
  }
  B.pop();
}

// Evenly spaced openings along one face.
export function row(len, ys, { w = .9, h = 1.0, n = null, kind = 'lattice', ...rest } = {}) {
  const count = n ?? Math.max(1, Math.min(4, Math.floor(len / 1.9)));
  const out = [];
  for (const y of ys) for (let i = 0; i < count; i++) out.push({ kind, x: -len / 2 + (i + .5) * len / count, y, w, h, ...rest });
  return out;
}

// Tiles one sloped face in its own frame: x across (half-width hw(u)), u down the slope from 0 to len.
// Ribs of round tiles run down the slope, with course lines, round end caps and a rafter fascia.
function tileFace(B, hw, len, q, { pal = KAWARA, bucket = 'slate', u0 = 0, fascia = true, rafters = true, caps = true, timber = TIMBER[0] } = {}) {
  const us = [u0, ...[.25, .5, .75].map(t => u0 + (len - u0) * t), len];
  for (let i = 0; i < us.length - 1; i++) {
    const a = us[i], b = us[i + 1];
    B.quad([-hw(a), 0, a], [hw(a), 0, a], [hw(b), 0, b], [-hw(b), 0, b], shade(pal[0], .78), bucket);
    B.quad([-hw(a), -.16, a], [hw(a), -.16, a], [hw(b), -.16, b], [-hw(b), -.16, b], shade(timber, .9), 'wood');
  }
  const H = hw(len), start = x => { let lo = u0, hi = len; if (hw(u0) >= Math.abs(x) + .05) return u0; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (hw(m) >= Math.abs(x) + .05) hi = m; else lo = m; } return hi; };
  const step = .27;
  for (let x = -H + step / 2; x < H - .05; x += step) {
    const s0 = start(x); if (len - s0 < .12) continue;
    const c = q.pick(pal);
    beam(B, [x, .05, s0 + .02], [x, .05, len + .02], .12, .1, c, bucket);
    if (caps) B.cyl(x, .05, len + .02, .075, .06, shade(c, 1.12), 8, { rx: Math.PI / 2, bucket });
  }
  for (let u = u0 + .42; u < len - .15; u += .42) { const h = hw(u) - .02; B.quad([-h, .018, u], [h, .018, u], [h, .018, u + .05], [-h, .018, u + .05], shade(pal[2], .62), bucket); }
  if (fascia) rounded(B, 0, -.1, len - .02, H * 2 - .02, .2, .14, timber, 'wood');
  if (rafters) for (let x = -H + .25; x < H - .2; x += .32) B.box(x, -.22, len - .2, .08, .1, .38, shade(timber, 1.15), { bucket: 'wood' });
}

// Kawara roof over a w x d box (ridge along x unless along='z'). type: 'gable' | 'hip' | 'irimoya' (hip below, gable above).
// Returns { peak, eave, W, D, xg } in the building frame (xg = half-length of the top ridge).
export function kawaraRoof(B, w, d, y, pitch, q, { type = 'irimoya', ov = .75, endOv = ov, along = 'x', pal = KAWARA, gable = PLASTER[0], timber = TIMBER[0], ridge = true, curl = true, gableFill = true } = {}) {
  const turn = along === 'z'; if (turn) B.push(0, 0, 0, Math.PI / 2);
  const L = turn ? d : w, S = turn ? w : d, hip = type !== 'gable';
  const W = L + 2 * (hip ? ov : endOv), D = S + 2 * ov, run = D / 2;
  const peak = y + (S / 2) * pitch + .08, eave = peak - run * pitch, angle = Math.atan(pitch), slope = Math.hypot(run, run * pitch);
  let xg = W / 2, zb = run;
  if (type === 'hip') { xg = Math.max(0, W / 2 - run); zb = 0; }
  if (type === 'irimoya') { zb = run * .42; xg = Math.max(.25, W / 2 - (run - zb)); }
  const uB = zb / run * slope, yb = peak - zb * pitch;
  const longHw = type === 'gable' ? () => W / 2 : u => u <= uB ? xg : xg + (u - uB) / (slope - uB) * (W / 2 - xg);
  const opt = { pal, timber, bucket: pal === COPPER ? 'metal' : 'slate' };
  for (const ry of [0, Math.PI]) { B.push(0, peak, 0, ry, angle); tileFace(B, longHw, slope, q, opt); B.pop(); }
  if (hip) {
    const elen = slope - uB, endHw = u => zb + u / elen * (run - zb);
    for (const sd of [-1, 1]) { B.push(sd * xg, yb, 0, sd * Math.PI / 2, angle); tileFace(B, endHw, elen, q, opt); B.pop(); }
    // hip ridges (and a swept-up tip at each eave corner)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = [sx * xg, yb + .1, sz * zb], b = [sx * W / 2, eave + .1, sz * D / 2];
      beam(B, a, b, .2, .2, shade(pal[0], .9), opt.bucket);
      if (curl) { beam(B, b, [b[0] + sx * .22, b[1] + .38, b[2] + sz * .22], .2, .2, shade(pal[0], .9), opt.bucket); rounded(B, b[0] + sx * .26, b[1] + .45, b[2] + sz * .26, .16, .2, .16, shade(pal[1], 1.05), opt.bucket); }
    }
  }
  // gable triangles: at the wall line for a plain gable, set back to xg for irimoya
  if (type !== 'hip') for (const sd of [-1, 1]) {
    const gx = type === 'gable' ? sd * L / 2 : sd * (xg - .12), zb2 = type === 'gable' ? S / 2 : zb, y0 = type === 'gable' ? y - .02 : yb;
    const ht = (type === 'gable' ? peak - .1 : peak) - y0;
    if (gableFill) {
      const sh = new THREE.Shape(); sh.moveTo(-zb2, 0); sh.lineTo(zb2, 0); sh.lineTo(0, ht); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: false }); g.translate(0, 0, -.2);
      B.push(gx, y0, 0, sd * Math.PI / 2); B.add(proto(g), 0, 0, 0, 1, 1, 1, gable, 0, 0, 0, 'render'); g.dispose();
      B.box(0, .1, .02, zb2 * 2, .16, .12, timber, { bucket: 'wood' });
      if (ht > .9) B.box(0, ht / 2, .02, .12, ht - .1, .1, timber, { bucket: 'wood' });
      B.pop();
    }
    // barge boards with a hanging ornament at the apex
    const bx = type === 'gable' ? sd * (W / 2 - .05) : sd * xg;
    for (const sz of [-1, 1]) beam(B, [bx, peak - .02, 0], [bx, type === 'gable' ? eave - .05 : yb - .05, sz * (type === 'gable' ? D / 2 : zb + .1)], .1, .24, timber);
    rounded(B, bx + sd * .05, peak - .32, 0, .08, .32, .3, GOLD, 'metal');
  }
  if (ridge && xg > .05) {
    const rl = xg * 2 + .2, col = shade(pal[0], .85);
    rounded(B, 0, peak + .1, 0, rl, .22, .36, col, opt.bucket);
    rounded(B, 0, peak + .27, 0, rl - .1, .14, .26, shade(pal[1], .9), opt.bucket);
    B.cyl(-rl / 2, peak + .36, 0, .1, rl, shade(pal[3], 1.05), 8, { rz: -Math.PI / 2, bucket: opt.bucket });
    for (const sd of [-1, 1]) {
      rounded(B, sd * (rl / 2 + .02), peak + .32, 0, .16, .62, .5, shade(pal[0], .95), opt.bucket);
      rounded(B, sd * (rl / 2 + .1), peak + .6, 0, .2, .2, .28, shade(pal[0], .95), opt.bucket, sd * .5);
    }
  } else if (ridge) {
    B.cyl(0, peak - .05, 0, .2, .25, shade(pal[0], .85), 8, { bucket: opt.bucket });
    B.sphere(0, peak + .3, 0, .16, .2, .16, GOLD, { bucket: 'metal' });
  }
  if (turn) B.pop();
  return { peak, eave, W, D, xg };
}

// Single-slope tiled pent roof (hisashi) along one face: face-local, wall at z=0, from yTop down to depth out.
export function pentRoof(B, x, len, depth, yTop, pitch, q, { pal = KAWARA, timber = TIMBER[0], brackets = true } = {}) {
  const angle = Math.atan(pitch), slope = Math.hypot(depth, depth * pitch), H = len / 2;
  B.push(x, yTop, -.05, 0, angle);
  tileFace(B, () => H, slope, q, { pal, timber, bucket: pal === COPPER ? 'metal' : 'slate' });
  B.pop();
  rounded(B, x, yTop + .06, .02, len + .1, .16, .2, shade(pal[0], .85), pal === COPPER ? 'metal' : 'slate');
  if (brackets) for (const sd of [-1, 1]) beam(B, [x + sd * (H - .2), yTop - .55, .02], [x + sd * (H - .2), yTop - depth * pitch - .05, depth - .2], .1, .1, timber);
  return yTop - depth * pitch;
}

// Board roof for sheds (weathered planks down the slope) over a w x d box, ridge along x.
export function boardRoof(B, w, d, y, pitch, q, { ov = .45, endOv = .35, cols = ['#7d6b55', '#8a775e', '#6e5e4b', '#938068'] } = {}) {
  const W = w + 2 * endOv, run = d / 2 + ov, peak = y + d / 2 * pitch + .06, slope = Math.hypot(run, run * pitch), angle = Math.atan(pitch);
  for (const ry of [0, Math.PI]) {
    B.push(0, peak, 0, ry, angle);
    for (let x = -W / 2 + .14; x < W / 2; x += .26) rounded(B, x, .02, slope / 2, .25, .06, slope + .05, shade(q.pick(cols), .9 + q() * .2), 'wood');
    for (const u of [slope * .25, slope * .75]) rounded(B, 0, .08, u, W, .07, .1, shade(cols[2], .8), 'wood');
    B.pop();
  }
  beam(B, [-W / 2 - .05, peak + .1, 0], [W / 2 + .05, peak + .1, 0], .2, .3, shade(cols[2], .85));
  for (const sd of [-1, 1]) {
    const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, d / 2 * pitch); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false }); g.translate(0, 0, -.12);
    B.push(sd * w / 2, y - .02, 0, sd * Math.PI / 2); B.add(proto(g), 0, 0, 0, 1, 1, 1, cols[1], 0, 0, 0, 'wood'); g.dispose();
    for (let zz = -d / 2 + .15; zz < d / 2; zz += .26) rounded(B, zz, Math.max(.1, (d / 2 - Math.abs(zz)) * pitch / 2), .02, .22, Math.max(.15, (d / 2 - Math.abs(zz)) * pitch - .05), .04, shade(q.pick(cols), .9 + q() * .15), 'wood');
    B.pop();
  }
  return peak;
}
