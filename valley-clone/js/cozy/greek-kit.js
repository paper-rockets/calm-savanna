// Walls, openings and roofs for the Greek island family (reference\greek-sheet-a/b.webp):
// whitewashed plaster over a rough pale stone plinth, Aegean blue doors, shutters and rails.
import * as THREE from 'three';
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { flowerBox, lantern } from './details.js';
import { honeyFace, shutterPair, cornerStones, archRing } from './cyprus-kit.js';
import { cross } from './cyprus-parts.js';

const { C, proto, rounded, beam, wallFaces, paneWindow } = K;
const TAU = Math.PI * 2;

export const GR_STONE = ['#d8ccb4', '#cfc2a8', '#e0d5bf', '#c7b99c', '#d4c6a8', '#bfb197'];
export const GR_MORTAR = '#bdb197';
export const GR_WALL = { white: ['#f1ece1', '#eee7d9', '#f3efe6'], yellow: ['#ecd28e', '#e8cb84'], pink: ['#e6a294', '#e09a8a'], cream: ['#efe0bd', '#ead8b1'] };
export const GR_BLUE = ['#2f63a8', '#3569ae', '#2b5b9c', '#3d72b4'];
export const SAND = ['#ebdfc3', '#e6d8b9', '#efe5cf'];
export const LIME = '#f6f2ea';
const TREAD = '#e7dfcd';

// Window frames: paneWindow paints them with C.frame, so swap that for one call.
function framed(col, draw) { const f = C.frame; C.frame = col; try { draw(); } finally { C.frame = f; } }

// Flat plate in the shape of a round-topped opening (w wide, h tall, base at y).
export function archPlate(B, x, y, w, h, z, col, bucket = 'solid') {
  const r = w / 2, sh = new THREE.Shape();
  sh.moveTo(-r, 0); sh.lineTo(r, 0); sh.lineTo(r, h - r); sh.absarc(0, h - r, r, 0, Math.PI, false); sh.closePath();
  const g = new THREE.ShapeGeometry(sh, 10);
  B.add(proto(g), x, y, z, 1, 1, 1, col, 0, 0, 0, bucket); g.dispose();
}

// Smooth whitewashed surround: two jambs and either a round arch or a flat lintel.
export function band(B, x, y, w, h, arch, q, { bw = .16, dz = .07, col = LIME } = {}) {
  const r = w / 2, side = arch ? h - r : h;
  for (const sd of [-1, 1]) rounded(B, x + sd * (r + bw / 2), y + side / 2, dz / 2, bw, side, dz, col, 'render');
  if (!arch) { rounded(B, x, y + h + bw / 2, dz / 2, w + bw * 2, bw, dz, col, 'render'); return; }
  const n = 9, R = r + bw / 2, sp = y + h - r;
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI / n, b = (i + 1) * Math.PI / n;
    beam(B, [x + R * Math.cos(a), sp + R * Math.sin(a), dz / 2], [x + R * Math.cos(b), sp + R * Math.sin(b), dz / 2], bw, dz, col, 'render');
  }
}

// Painted plank door, cropped to an arch when asked, with rails and a ring pull.
export function gDoor(B, x, base, w, h, col, q, arch = false) {
  const r = w / 2, spring = base + h - r, count = Math.max(4, Math.round(w / .17)), pw = w / count;
  if (arch) archPlate(B, x, base, w + .08, h + .04, .015, '#3a332b');
  else B.box(x, base + h / 2, .015, w + .08, h + .02, .03, '#3a332b', { bucket: 'solid' });
  for (let i = 0; i < count; i++) {
    const u = -r + (i + .5) * pw, t = arch ? spring + Math.sqrt(Math.max(0, r * r - u * u)) : base + h;
    rounded(B, x + u, base + (t - base) / 2, .06, pw - .012, t - base - .02, .07, shade(col, .9 + q() * .18), 'wood');
  }
  for (const yy of [base + .4, base + Math.min(h * .62, spring - .1)]) rounded(B, x, yy, .1, w * .84, .1, .03, shade(col, .78), 'wood');
  if (w > 1.25) B.box(x, base + h / 2, .1, .04, h - .1, .02, '#2d3b52', { bucket: 'wood' });
  B.add(P.torus, x + w * .22, base + .95, .12, .14, .14, .14, '#8f7a4c', 0, 0, 0, 'metal');
}

// Gap an opening leaves in the stone courses.
export function gGap(o) {
  if (o.kind === 'gap') return o;
  const arch = o.kind === 'archwin' || (o.kind === 'door' && o.arch);
  const g = { x: o.x, w: o.w + .44, y0: o.y - (o.kind === 'door' ? .4 : .22), y1: o.y + o.h + .22 };
  if (arch) g.spring = o.y + o.h - o.w / 2;
  return g;
}

// Draws one opening in a face (face-local, wall surface at z=0). stone walls stand .1 proud.
export function gOpening(B, o, s, q, wall, stone = false) {
  if (o.kind === 'gap') return;
  const prev = B.surface, wz = stone ? .1 : 0;
  if (o.kind === 'win' || o.kind === 'small') {
    B.box(o.x, o.y + o.h / 2, .012, o.w + .2, o.h + .2, .03, shade(wall, .78), { bucket: stone ? 'stone' : 'render' });
    framed(o.frame || s.frame, () => paneWindow(B, o.x, o.y, o.w, o.h, s, q, { shutters: false, stone: false, flowers: false, lit: !!o.lit }));
    if (stone) band(B, o.x, o.y, o.w + .08, o.h + .04, false, q, { bw: .2, dz: .16, col: GR_STONE[2] });
    rounded(B, o.x, o.y - .1, wz + .08, o.w + .36, .1, .2, stone ? GR_STONE[2] : LIME, stone ? 'stone' : 'render');
    if (o.kind === 'win' && o.shutters !== false) shutterPair(B, o.x, o.y, o.w, o.h, s, q, wz + .07);
    if (o.flowers) flowerBox(B, o.x, o.y - .22, wz + .25, o.w + .1, q);
  } else if (o.kind === 'archwin') {
    archPlate(B, o.x, o.y, o.w, o.h, .02, '#2f5370', 'glass');
    B.box(o.x, o.y + (o.h - o.w / 2) / 2 + .1, .04, .04, o.h - o.w / 2, .03, o.frame || s.frame, { bucket: 'wood' });
    if (stone) archRing(B, o.x, o.y + o.h - o.w / 2, o.w / 2, o.w / 2 + .22, wz + .02, q, { n: 7, pal: GR_STONE, key: LIME, soffit: GR_MORTAR, edge: GR_STONE[3] });
    band(B, o.x, o.y, o.w, o.h, true, q, { bw: stone ? .2 : .13, dz: stone ? .14 : .06, col: stone ? GR_STONE[2] : LIME });
    rounded(B, o.x, o.y - .08, wz + .06, o.w + .3, .1, .16, LIME, 'render');
  } else if (o.kind === 'door') {
    const arch = !!o.arch;
    if (o.open) {
      if (arch) archPlate(B, o.x, o.y, o.w, o.h, .015, '#3a3128'); else B.box(o.x, o.y + o.h / 2, .015, o.w, o.h, .03, '#3a3128', { bucket: 'solid' });
    } else gDoor(B, o.x, o.y, o.w, o.h, o.col || s.door, q, arch);
    if (stone && arch) archRing(B, o.x, o.y + o.h - o.w / 2, o.w / 2, o.w / 2 + .32, wz + .03, q, { n: 9, pal: GR_STONE, key: LIME, soffit: GR_MORTAR, edge: GR_STONE[3] });
    band(B, o.x, o.y, o.w, o.h, arch, q, { bw: stone ? .24 : .15, dz: stone ? .16 : .07, col: stone ? GR_STONE[2] : LIME });
    if (o.y > .05 && o.y < .7) rounded(B, o.x, o.y / 2 - .02, wz + .3, o.w + .5, o.y + .04, .55, TREAD, 'stone');
    if (o.lamp) lantern(B, o.x - o.w / 2 - .5, o.y + 2.0, wz, .8);
  }
  B.surface = prev;
}

// Sandy patches where the whitewash has worn thin.
export function blotches(B, len, y0, y1, q, gaps = []) {
  const n = Math.max(1, Math.min(3, Math.round(len * (y1 - y0) / 10)));
  for (let i = 0; i < n; i++) {
    const cx = (q() - .5) * (len - .8), cy = y0 + .3 + q() * Math.max(.1, y1 - y0 - .6);
    if (gaps.some(g => Math.abs(cx - g.x) < g.w / 2 + .4 && cy > g.y0 - .4 && cy < g.y1 + .4)) continue;
    for (let k = 0; k < 1 + Math.floor(q() * 2); k++)
      B.box(cx + (q() - .5) * .6, cy + (q() - .5) * .35, .006, .3 + q() * .5, .16 + q() * .28, .014, q.pick(SAND), { rz: (q() - .5) * .5, bucket: 'render' });
  }
}

// One block of wall: whitewash over a stone plinth (default) or pale stone all the way up.
export function gWall(B, w, d, base, top, s, q, open = {}, { x = 0, z = 0, plinth = .8, faces = null, wall = s.wall, stone = false, blotch = true, corners = true } = {}) {
  B.push(x, 0, z);
  const low = base < .01;
  B.boxB(0, base - (low ? .04 : 0), 0, w, top - base + (low ? .04 : 0), d, stone ? GR_MORTAR : wall, { bucket: stone ? 'stone' : 'render' });
  for (const F of wallFaces(w, d)) {
    if (faces && !faces.includes(F.id)) continue;
    B.push(F.x, 0, F.z, F.ry);
    const list = open[F.id] || [], gaps = list.map(gGap);
    if (stone) honeyFace(B, F.len, base, top - base, q, gaps, { pal: GR_STONE });
    else {
      if (low && plinth > 0) honeyFace(B, F.len + .12, 0, plinth, q, gaps, { pal: GR_STONE, depth: .09 });
      if (blotch) blotches(B, F.len, low ? plinth : base, top, q, gaps);
    }
    for (const o of list) gOpening(B, o, s, q, stone ? GR_MORTAR : wall, stone);
    B.pop();
  }
  if (stone && corners) cornerStones(B, w, d, base, top, q, GR_STONE);
  B.pop();
}

// Evenly spaced openings along one face.
export function row(len, ys, { w = .75, h = 1.05, n = null, kind = 'win' } = {}) {
  const count = n ?? Math.max(1, Math.min(3, Math.floor(len / 2.3)));
  const out = [];
  for (const y of ys) for (let i = 0; i < count; i++) out.push({ kind, x: -len / 2 + (i + .5) * len / count, y, w, h });
  return out;
}

// Blue painted rail along x (face-local) from x0 to x1 at depth z, standing on y.
export function blueRail(B, x0, x1, z, y, h, col, { step = .15 } = {}) {
  const len = Math.abs(x1 - x0), n = Math.max(2, Math.round(len / step));
  for (const yy of [y + .08, y + h]) beam(B, [x0, yy, z], [x1, yy, z], .06, .07, col, 'wood');
  for (let i = 0; i <= n; i++) { const xx = x0 + i * (x1 - x0) / n; beam(B, [xx, y + .08, z], [xx, y + h, z], i % 4 ? .035 : .06, i % 4 ? .035 : .06, shade(col, i % 4 ? 1.08 : .92), 'wood'); }
}

// Flat roof with a soft whitewashed parapet; faces in rail get blue rails, faces in pierced get holes.
export function gFlat(B, w, d, y, s, q, { parapet = .45, wall = s.wall, rail = [], pierced = [], none = [] } = {}) {
  B.boxB(0, y - .04, 0, w + .12, .14, d + .12, wall, { bucket: 'render' });
  B.boxB(0, y + .1, 0, w - .3, .03, d - .3, '#e3d8c4', { bucket: 'ground' });
  for (const F of wallFaces(w, d)) {
    if (none.includes(F.id)) continue;
    B.push(F.x, 0, F.z, F.ry);
    const y0 = y + .1;
    if (rail.includes(F.id)) {
      rounded(B, 0, y0 + .05, -.1, F.len + .1, .1, .22, LIME, 'render');
      blueRail(B, -F.len / 2 + .12, F.len / 2 - .12, -.1, y0 + .05, .95, s.rail || s.shutter);
    } else if (pierced.includes(F.id)) {
      const n = Math.max(3, Math.round(F.len / .55)), cw = F.len / n;
      B.boxB(0, y0, -.11, F.len + .12, .22, .22, wall, { bucket: 'render' });
      for (let i = 0; i <= n; i++) B.boxB(-F.len / 2 + i * cw, y0 + .2, -.11, i === 0 || i === n ? .2 : cw - .26, parapet, .22, wall, { bucket: 'render' });
      rounded(B, 0, y0 + parapet + .24, -.11, F.len + .16, .12, .3, LIME, 'render');
    } else if (parapet > 0) {
      B.boxB(0, y0, -.11, F.len + .12, parapet, .22, wall, { bucket: 'render' });
      rounded(B, 0, y0 + parapet, -.11, F.len + .16, .1, .3, LIME, 'render');
    }
    B.pop();
  }
  return y + .13;
}

// Whitewashed chimney with a little slab cap on four stubs.
export function gChimney(B, x, z, base, h, wall) {
  B.boxB(x, base, z, .55, h, .5, wall, { bucket: 'render' });
  rounded(B, x, base + h + .03, z, .66, .08, .6, LIME, 'render');
  B.box(x, base + h + .17, z, .36, .2, .3, '#3a332c', { bucket: 'solid' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(x + sx * .22, base + h + .17, z + sz * .19, .1, .22, .1, wall, { bucket: 'render' });
  rounded(B, x, base + h + .33, z, .74, .1, .66, LIME, 'render');
}

// Solid whitewashed stair along a face from x0 (ground) to x1 at height y1, low parapet on the open side.
export function gStair(B, x0, x1, y1, q, wall, { depth = 1.0, landing = 1.0, parapet = true } = {}) {
  const n = Math.max(3, Math.ceil(y1 / .22)), rise = y1 / n, run = (x1 - x0) / n, dir = Math.sign(x1 - x0);
  for (let i = 0; i < n; i++) {
    const top = (i + 1) * rise, xc = x0 + (i + .5) * run;
    B.boxB(xc, 0, depth / 2 + .02, Math.abs(run) + .02, top - .05, depth, wall, { bucket: 'render' });
    rounded(B, xc, top - .03, depth / 2 + .05, Math.abs(run) + .05, .07, depth + .04, shade(TREAD, .96 + q() * .06), 'stone');
  }
  const lx = x1 + dir * landing / 2;
  B.boxB(lx, 0, depth / 2 + .02, landing, y1 - .05, depth, wall, { bucket: 'render' });
  rounded(B, lx, y1 - .03, depth / 2 + .05, landing + .05, .08, depth + .04, TREAD, 'stone');
  if (!parapet) return;
  const zz = depth - .06;
  beam(B, [x0 - dir * .05, rise + .25, zz], [x1, y1 + .25, zz], .6, .16, wall, 'render');
  beam(B, [x1, y1 + .25, zz], [x1 + dir * landing, y1 + .25, zz], .6, .16, wall, 'render');
  beam(B, [x0 - dir * .05, rise + .56, zz], [x1, y1 + .56, zz], .08, .22, LIME, 'render');
  beam(B, [x1, y1 + .56, zz], [x1 + dir * landing, y1 + .56, zz], .08, .22, LIME, 'render');
}

// Balcony slab with a blue rail on three sides (face-local, wall at z=0).
export function gBalcony(B, x, y, w, depth, s, q, { col = s.rail || s.shutter, brackets = true } = {}) {
  rounded(B, x, y - .07, depth / 2, w, .14, depth, LIME, 'render');
  if (brackets) for (const sd of [-1, 1]) beam(B, [x + sd * (w / 2 - .25), y - .7, .05], [x + sd * (w / 2 - .25), y - .12, depth * .8], .12, .12, LIME, 'render');
  blueRail(B, x - w / 2 + .05, x + w / 2 - .05, depth - .05, y, .9, col);
  for (const sd of [-1, 1]) { B.push(x + sd * (w / 2 - .05), 0, depth / 2, Math.PI / 2); blueRail(B, depth / 2 - .05, -depth / 2 + .05, 0, y, .9, col); B.pop(); }
}

// Smooth painted dome on a lime ring, with a little lantern and a cross.
export function blueDome(B, x, y, z, r, col, { crossTop = true, h = .95 } = {}) {
  B.push(x, y, z);
  B.cyl(0, -.12, 0, r + .1, .16, LIME, 16, { bucket: 'render' });
  B.add(P.dome, 0, 0, 0, r * 2, r * 2 * h, r * 2, col, 0, 0, 0, 'render');
  B.cyl(0, r * h - .04, 0, .13, .18, LIME, 8, { bucket: 'render' });
  if (crossTop) cross(B, 0, r * h + .12, 0, .8);
  B.pop();
}

// Wall with round-topped openings right through it, whitewashed (for belfries and arcades).
export function plasterArches(B, len, h, depth, arches, wall, q, { rims = true } = {}) {
  const sh = new THREE.Shape(); sh.moveTo(-len / 2, 0);
  const holes = [];
  for (const a of [...arches].sort((m, n) => m.x - n.x)) {
    const r = a.w / 2, b = a.y0 ?? 0;
    if (b <= 0) { sh.lineTo(a.x - r, 0); sh.lineTo(a.x - r, a.spring); sh.absarc(a.x, a.spring, r, Math.PI, 0, true); sh.lineTo(a.x + r, 0); }
    else { const p = new THREE.Path(); p.moveTo(a.x - r, b); p.lineTo(a.x + r, b); p.lineTo(a.x + r, a.spring); p.absarc(a.x, a.spring, r, 0, Math.PI, false); p.closePath(); holes.push(p); }
  }
  sh.lineTo(len / 2, 0); sh.lineTo(len / 2, h); sh.lineTo(-len / 2, h); sh.closePath();
  sh.holes.push(...holes);
  const geo = new THREE.ExtrudeGeometry(sh, { depth, steps: 1, bevelEnabled: false, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2); B.add(proto(geo), 0, 0, 0, 1, 1, 1, wall, 0, 0, 0, 'render'); geo.dispose();
  if (rims) for (const a of arches) {
    const b = a.y0 ?? 0;
    B.push(0, 0, depth / 2); band(B, a.x, b, a.w, a.spring + a.w / 2 - b, true, q, { bw: .14, dz: .06 }); B.pop();
  }
}

// Colours for one building: whitewash (or yellow / pink / cream) with Aegean blue woodwork.
export function paint(s, r, tone = 'white') {
  s.wall = r.pick(GR_WALL[tone]); s.shutter = r.pick(GR_BLUE); s.door = r.pick(GR_BLUE);
  s.frame = shade(s.shutter, 1.15); s.rail = s.shutter; s.awning = '#2f63a8'; s.blue = false;
  return s;
}

// Raised stone platform with a stair of slabs down the front (centred at x, z).
export function terrace(B, x, z, w, d, h, q, { steps = true, sx = 0 } = {}) {
  B.push(x, 0, z);
  B.boxB(0, -.04, 0, w, h + .04, d, GR_MORTAR, { bucket: 'stone' });
  for (const F of wallFaces(w, d)) { B.push(F.x, 0, F.z, F.ry); honeyFace(B, F.len, 0, h, q, [], { pal: GR_STONE, depth: .07 }); B.pop(); }
  rounded(B, 0, h - .02, 0, w + .1, .07, d + .1, TREAD, 'stone');
  if (steps) {
    const n = Math.max(1, Math.round(h / .19));
    for (let i = 0; i < n; i++) { const top = (i + 1) * h / n, dz = (n - i) * .3; rounded(B, sx, top / 2, d / 2 + dz / 2, 1.5, top, dz, shade(TREAD, .95 + q() * .07), 'stone'); }
  }
  B.pop();
}

// Tiled gable roof whose whitewashed gable ends use the same smooth paint as the walls.
export function gGable(B, w, d, h, pitch, s, q, o = {}) {
  const tri = B.tri;
  B.tri = (a, b, c, col, bucket, two) => tri.call(B, a, b, c, col, bucket === 'plaster' ? 'render' : bucket, two);
  try { return K.gableRoof(B, w, d, h, pitch, s, q, { attic: false, ...o }); } finally { B.tri = tri; }
}

// Painted knob and spike on top of a pyramid roof.
export function finial(B, x, y, z, col) {
  B.cyl(x, y, z, .1, .2, col, 8, { bucket: 'render' });
  B.sphere(x, y + .3, z, .14, .16, .14, col, { bucket: 'render', proto: P.sph1 });
  B.cone(x, y + .42, z, .07, .28, col, 8, { bucket: 'render' });
}

export { TAU };
