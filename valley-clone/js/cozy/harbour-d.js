// Harbour houses, second sheet (harbour-houses-sheet-b): harbourmaster, fish market, chapel, chandlery, seafront inn.
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, crate, lantern, hangingSign, vine } from './details.js';
import { win as paneWindow, WALLS, SHUTTERS, IRON, block, porthole, ironBalcony, canopy, sideWins, band } from './harbour-kit.js';
import { plasterArches } from './greek-kit.js';
import { bell, cafeSet } from './cyprus-parts.js';
import { FH, PL, wy } from './harbour-a.js';

const { rounded, beam, wallFaces, archedDoor, gableRoof, chimney, awning, patio, C } = K;

// Round clock face with a stone rim and two hands (face-local, wall at z=0).
function clock(B, x, y, r) {
  B.cyl(x, y, 0, r + .12, .1, '#cfc1a2', 16, { rx: Math.PI / 2, bucket: 'stone' });
  B.cyl(x, y, .05, r, .08, '#f4efe2', 16, { rx: Math.PI / 2, bucket: 'render' });
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; B.box(x + Math.sin(a) * r * .82, y + Math.cos(a) * r * .82, .14, .04, .1, .02, '#2f3335', { rz: -a, bucket: 'metal' }); }
  B.box(x + .06, y + .14, .15, .05, r * .62, .02, '#2f3335', { rz: -.5, bucket: 'metal' });
  B.box(x - .16, y - .04, .15, r * .82, .045, .02, '#2f3335', { rz: .25, bucket: 'metal' });
}

// Flag pole with a small two-colour pennant.
function flag(B, x, y, z, h, q, cols = ['#c8463a', '#f2ede0']) {
  B.cyl(x, y, z, .04, h, '#e6e0d2', 8, { bucket: 'wood' });
  B.sphere(x, y + h + .05, z, .07, .07, .07, '#c9a75a', { bucket: 'metal' });
  const t = y + h - .1, wv = k => Math.sin(k * 2.2) * .08;
  for (let k = 0; k < 4; k++) B.quad([x + k * .3, t + wv(k), z], [x + (k + 1) * .3, t + wv(k + 1), z], [x + (k + 1) * .3, t - .55 + wv(k + 1), z], [x + k * .3, t - .55 + wv(k), z], cols[k % 2], 'cloth');
}

// Old ship anchor leaning on a wall (along x, face-local).
function anchor(B, x, z, q, size = 1) {
  B.push(x, 0, z, 0, -.25, 0, size);
  beam(B, [0, .15, 0], [0, 1.25, 0], .09, .09, IRON, 'metal');
  B.add(P.torus, 0, 1.38, 0, .26, .26, 1.6, IRON, 0, 0, 0, 'metal');
  beam(B, [-.32, 1.05, 0], [.32, 1.05, 0], .07, .07, IRON, 'metal');
  for (const sd of [-1, 1]) { beam(B, [0, .12, 0], [sd * .38, .32, 0], .08, .08, IRON, 'metal'); B.cone(sd * .4, .3, 0, .07, .2, IRON, 4, { rz: -sd * .7, bucket: 'metal' }); }
  B.pop();
}

// Coil of hemp rope on the ground.
function ropeCoil(B, x, z, q, r = .32) {
  for (let i = 0; i < 4; i++) B.add(P.torus, x, .05 + i * .06, z, (r - i * .03) * 2, (r - i * .03) * 2, 2.2, shade('#b89a62', .92 + q() * .14), Math.PI / 2, 0, 0, 'solid');
}

// Two-storey office with a square clock tower, pyramid roof and a flag.
function harbourMaster(B, s, r, q) {
  s.wall = r.pick(WALLS.yellow); s.shutter = r.pick(SHUTTERS.blue); s.door = '#4f7fa6';
  const w = 5.6 * B.plan.width, d = 4.6 * B.plan.depth, h = PL + 2 * FH, tw = 2.1, th = h + 2.6, tx = w / 2 - tw / 2 + .25, tz = d / 2 - tw / 2 + .2, side = r() < .5 ? 1 : -1;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: -w * .12, w: 1.7, y0: 0, y1: 2.6 }] } });
  band(B, w, d, PL + FH - .04);
  sideWins(B, w, d, [wy(0), wy(1)], s, q, { faces: ['left', 'back'] });
  B.push(0, 0, d / 2);
  archedDoor(B, -w * .12, PL, 1.1, 2.15, s, q);
  canopy(B, -w * .12, PL + 2.55, 1.8, .8, s, q);
  paneWindow(B, -w * .36, wy(0), .9, 1.2, s, q, { flowers: true });
  paneWindow(B, -w * .12, wy(1), .9, 1.2, s, q, { flowers: false });
  paneWindow(B, -w * .36, wy(1), .9, 1.2, s, q, { flowers: true });
  B.pop();
  const peak = gableRoof(B, w, d, h, .75, s, q, { attic: false });
  chimney(B, -w * .3, -d * .2, h - .1, peak - h + .9, q);
  // tower stands proud on the front corner and rises two storeys above the eave
  B.push(side * tx, 0, tz);
  block(B, tw, tw, 0, th, s, q, { stone: false, quoin: true });
  for (const f of wallFaces(tw, tw)) {
    if (f.id === 'back') continue;
    B.push(f.x, 0, f.z, f.ry);
    if (f.id !== (side > 0 ? 'left' : 'right')) { paneWindow(B, 0, wy(0), .7, 1.1, s, q, { flowers: false, shutters: false }); paneWindow(B, 0, wy(1), .7, 1.1, s, q, { flowers: false, shutters: false }); }
    clock(B, 0, th - 1.0, .5);
    B.pop();
  }
  rounded(B, 0, th + .05, 0, tw + .3, .16, tw + .3, '#cfc1a2', 'stone');
  B.add(P.cone4, 0, th + .12, 0, (tw + .45) * 1.41, 1.7, (tw + .45) * 1.41, r.pick(C.roof), 0, 0, 0, 'tile');
  flag(B, 0, th + 1.7, 0, 1.6, q);
  B.pop();
  for (let i = 0; i < 2; i++) planter(B, -w / 2 - .5, .07, d / 2 + .3 + i * .7, .7, q);
  return { width: w + .6, depth: d + .4, floors: 2, feature: 'yellow harbourmaster\'s house with a square corner clock tower, pyramid tile roof and a flag on top' };
}

// Open fish market: tiled gable roof on plaster arches, fish stalls, crates and baskets underneath.
function fishMarket(B, s, r, q) {
  s.wall = r.pick([...WALLS.cream, ...WALLS.white]); s.shutter = r.pick(SHUTTERS.teal);
  const w = 7.6 * B.plan.width, d = 4.8 * B.plan.depth, h = 3.4, depth = .45;
  patio(B, w, d, q);
  rounded(B, 0, .04, 0, w, .08, d, '#cfc4ad', 'stone');
  for (const f of wallFaces(w, d)) {
    const n = Math.max(1, Math.round(f.len / 2.4)), aw = f.len / n - .55;
    B.push(f.x, 0, f.z, f.ry); B.push(0, 0, -depth / 2);
    plasterArches(B, f.len, h, depth, Array.from({ length: n }, (_, i) => ({ x: -f.len / 2 + (i + .5) * f.len / n, w: aw, spring: h - aw / 2 - .45 })), s.wall, q);
    B.pop(); B.pop();
  }
  const peak = gableRoof(B, w, d, h, .55, s, q, { attic: false });
  // stalls: tables of fish on ice, crates, baskets and a hanging scale
  for (const sx of [-1, 1]) {
    const x = sx * w * .22;
    rounded(B, x, .85, 0, w * .32, .1, 1.2, C.wood, 'wood');
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) rounded(B, x + lx * (w * .16 - .1), .42, lz * .5, .08, .84, .08, C.timber, 'wood');
    rounded(B, x, .93, 0, w * .3, .05, 1.1, '#e6eef0', 'glass');
    for (let i = 0; i < 9; i++) B.sphere(x - w * .13 + i * w * .26 / 8, .99, (q() - .5) * .6, .2, .06, .07, q.pick(['#9aa7ad', '#b3bdc0', '#c98c6a', '#8f9ea6']), { ry: (q() - .5) * .6, bucket: 'metal' });
    crate(B, x + sx * w * .14, 0, .9, .7);
  }
  B.push(0, 0, 0);
  beam(B, [0, peak - .2, 0], [0, h - 1.1, 0], .02, .02, '#c1a475', 'solid');
  B.cyl(0, h - 1.25, 0, .22, .04, '#a0a29a', 12, { bucket: 'metal' });
  B.pop();
  for (let i = 0; i < 3; i++) barrel(B, w / 2 + .6, .06, -d * .3 + i * .7, .6);
  crate(B, -w / 2 - .6, 0, d * .2, .75); crate(B, -w / 2 - .6, .5, d * .2, .6);
  ropeCoil(B, -w * .1, d / 2 + .8, q);
  return { width: w + 1.2, depth: d, floors: 1, roof: 'terracotta pan tiles', feature: 'open fish market hall: a tiled gable roof on plastered arches over two fish stalls with ice, crates, barrels and a hanging scale', peak };
}

// Small seaside chapel: front gable with a round window, bell gable on top, little porch canopy.
function seaChapel(B, s, r, q) {
  s.wall = r.pick(WALLS.white); s.shutter = r.pick(SHUTTERS.blue); s.door = r.pick(['#4f7fa6', '#8a5a36']);
  const w = 3.8 * B.plan.width, d = 5.6 * B.plan.depth, h = PL + 3.0, pitch = .9;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: 0, w: 1.6, y0: 0, y1: 2.7 }] } });
  for (const f of wallFaces(w, d)) {
    if (f.id === 'front' || f.id === 'back') continue;
    B.push(f.x, 0, f.z, f.ry);
    for (const x of [-d * .25, d * .2]) { paneWindow(B, x, PL + 1.0, .55, 1.5, s, q, { flowers: false, shutters: false }); rounded(B, x, PL + 2.62, .06, .75, .16, .12, '#cfc1a2', 'stone'); }
    B.pop();
  }
  B.push(0, 0, d / 2);
  archedDoor(B, 0, PL, 1.1, 2.2, s, q);
  canopy(B, 0, PL + 2.6, 1.9, .9, s, q);
  B.pop();
  const peak = gableRoof(B, w, d, h, pitch, s, q, { frontGable: true, attic: false });
  B.push(0, 0, d / 2 + .06); porthole(B, 0, h + (peak - h) * .38, .38, q); B.pop();
  B.push(0, peak - .25, d / 2 - .25);
  plasterArches(B, 1.5, 1.9, .35, [{ x: 0, w: .72, y0: .3, spring: 1.05 }], s.wall, q);
  bell(B, 0, 1.2, 0, .6);
  rounded(B, 0, 1.95, 0, 1.7, .12, .5, '#cfc1a2', 'stone');
  B.cyl(0, 2.0, 0, .04, .5, IRON, 6, { bucket: 'metal' }); B.box(0, 2.35, 0, .3, .05, .05, IRON, { bucket: 'metal' });
  B.pop();
  lantern(B, -.95, PL + 2.0, d / 2 + .1, .7);
  planter(B, w / 2 + .5, .07, d / 2 + .3, .7, q); planter(B, -w / 2 - .5, .07, d / 2 + .3, .7, q);
  return { width: w + 1.2, depth: d, floors: 1, feature: 'small white seaside chapel with a round gable window, a bell gable with a bell on top and a tiled porch canopy over the door' };
}

// Ship chandlery: shop window under a striped awning, ropes, anchors, lanterns and oars on show.
function chandlery(B, s, r, q) {
  s.wall = r.pick([...WALLS.blue, ...WALLS.teal]); s.shutter = r.pick(SHUTTERS.blue); s.door = '#3f6f9a'; s.awning = r.pick(['#3f74a6', '#c8463a', '#3a7b80']);
  const w = 5.2 * B.plan.width, d = 4.4 * B.plan.depth, h = PL + 2 * FH, sx = -w * .15;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: sx, w: 2.6, y0: 0, y1: 2.7 }, { x: w * .32, w: 1.5, y0: 0, y1: 2.6 }] } });
  band(B, w, d, PL + FH - .04);
  sideWins(B, w, d, [wy(0), wy(1)], s, q);
  B.push(0, 0, d / 2);
  B.box(sx, PL + 1.15, .03, 2.1, 1.6, .06, '#2f4a55', { bucket: 'glass' });
  for (let i = 0; i <= 3; i++) rounded(B, sx - 1.05 + i * .7, PL + 1.15, .08, .07, 1.6, .06, C.frame, 'wood');
  for (const yy of [PL + .35, PL + 1.95]) rounded(B, sx, yy, .09, 2.3, .1, .1, C.frame, 'wood');
  rounded(B, sx, PL + .2, .2, 2.4, .3, .3, '#cfc1a2', 'stone');
  for (let i = 0; i < 3; i++) B.cyl(sx - .6 + i * .6, PL + .95, .05, .12, .2, '#c9a75a', 8, { bucket: 'metal' });
  awning(B, sx, PL + 2.55, .19, 2.9, s, q);
  archedDoor(B, w * .32, PL, 1.0, 2.1, s, q);
  ironBalcony(B, sx, PL + FH + .12, 2.0, s, q, { flowers: true });
  paneWindow(B, w * .32, wy(1), .8, 1.15, s, q, { flowers: false });
  hangingSign(B, w * .32 + .6, PL + 2.55, .1, 'bakery');
  lantern(B, w * .15, PL + 2.1, .1, .75);
  B.pop();
  const peak = gableRoof(B, w, d, h, .8, s, q, { attic: true });
  chimney(B, w * .28, -d * .2, h - .1, peak - h + .9, q);
  ropeCoil(B, sx - .8, d / 2 + .7, q); ropeCoil(B, sx + .2, d / 2 + .8, q, .26);
  anchor(B, w * .1, d / 2 + .3, q);
  for (let i = 0; i < 3; i++) beam(B, [-w / 2 - .25 + i * .18, 0, d / 2 + .1], [-w / 2 - .05 + i * .18, 2.6, d / 2 + .05], .07, .05, C.wood, 'wood');
  barrel(B, w / 2 + .5, .06, d / 2 + .1, .7); crate(B, w / 2 + .5, 0, d * .1, .7);
  return { width: w + 1, depth: d + .8, floors: 2, feature: 'painted ship chandlery with a big shop window under a striped awning, coiled ropes, an anchor, oars and lanterns by the door' };
}

// Three-storey seafront inn: terrace tables with lanterns, iron balconies, hanging sign, two chimneys.
function seafrontInn(B, s, r, q) {
  s.wall = r.pick([...WALLS.pink, ...WALLS.cream]); s.shutter = r.pick(SHUTTERS.green); s.door = '#5a7f5f';
  const fh = 2.5, w = 6.8 * B.plan.width, d = 5.0 * B.plan.depth, h = PL + 3 * fh, td = 2.6;
  patio(B, w, d + td * .6, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: 0, w: 1.7, y0: 0, y1: 2.6 }] } });
  for (let f = 1; f < 3; f++) band(B, w, d, PL + f * fh - .04);
  sideWins(B, w, d, [PL + .7, PL + fh + .7, PL + 2 * fh + .7], s, q, { faces: ['right', 'left'] });
  sideWins(B, w, d, [PL + fh + .7], s, q, { faces: ['back'], shutters: false });
  B.push(0, 0, d / 2);
  archedDoor(B, 0, PL, 1.1, 2.15, s, q);
  for (const x of [-w * .32, w * .32]) paneWindow(B, x, PL + .7, 1.0, 1.25, s, q, { flowers: true, lit: true });
  for (let f = 1; f < 3; f++) {
    ironBalcony(B, 0, PL + f * fh + .1, 1.6, s, q, { flowers: f === 1 });
    for (const x of [-w * .32, w * .32]) paneWindow(B, x, PL + f * fh + .7, .85, 1.15, s, q, { flowers: f === 2 });
  }
  hangingSign(B, .9, PL + 2.6, .1, 'inn');
  vine(B, -w / 2 + .3, .3, .19, PL + fh * 1.6, q);
  B.pop();
  const peak = gableRoof(B, w, d, h, .7, s, q, { attic: true });
  for (const x of [-w * .32, w * .32]) chimney(B, x, -d * .1, h - .1, peak - h + .7, q);
  // terrace: low stone edge, tables, string of lanterns on posts
  const tz = d / 2 + td / 2 + .1;
  rounded(B, 0, .08, tz, w + .4, .16, td, '#d9cdb3', 'stone');
  for (const x of [-w * .25, w * .25]) cafeSet(B, x + (q() - .5) * .3, tz + (q() - .5) * .4, q, (q() - .5) * .5);
  for (const sx of [-1, 1]) { beam(B, [sx * (w / 2 + .1), 0, tz + td / 2 - .1], [sx * (w / 2 + .1), 2.5, tz + td / 2 - .1], .09, .09, C.timber); lantern(B, sx * (w / 2 + .1), 2.2, tz + td / 2 - .02, .6); }
  for (let i = 0; i < 7; i++) {
    const t = i / 6, x = -w / 2 - .1 + t * (w + .2), y = 2.45 - Math.sin(t * Math.PI) * .35;
    B.sphere(x, y - .1, tz + td / 2 - .1, .07, .07, .07, '#ffd27a', { bucket: 'glassLit' }); B.glow(x, y - .1, tz + td / 2 - .1, .25);
    if (i < 6) { const x2 = x + (w + .2) / 6, y2 = 2.45 - Math.sin((i + 1) / 6 * Math.PI) * .35; beam(B, [x, y, tz + td / 2 - .1], [x2, y2, tz + td / 2 - .1], .015, .015, '#3a3a36', 'metal'); }
  }
  planter(B, -w / 2 - .5, .07, d / 2 + .3, .75, q); barrel(B, w / 2 + .5, .06, d * .1, .7);
  return { width: w + 1, depth: d + td, floors: 3, feature: 'three-storey seafront inn with a terrace of tables under a string of lights, iron balconies, a hanging sign and two chimneys' };
}

export const HARBOUR_D = { harbourmaster: harbourMaster, fishmarket: fishMarket, seachapel: seaChapel, chandlery, seafrontinn: seafrontInn };
