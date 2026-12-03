// Harbour houses, middle row of the reference sheet.
import { capFloors } from './floor-limit.js';
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, crate, lantern, vine } from './details.js';
import { win as paneWindow, WALLS, SHUTTERS, PLANKS, block, planks, plankBlock, jetty, porthole, cartDoor, doorGap, ironBalcony, canopy, hoist, sideWins, band } from './harbour-kit.js';
import { FH, PL, wy } from './harbour-a.js';

const { C, rounded, beam, wallFaces, archedDoor, gableRoof, chimney, balcony, awning, patio } = K;

function doorLeaf(B, x, z, w, h, yaw, col, q) {
  B.push(x, .3, z, yaw); B.push(w / 2, 0, 0);
  planks(B, w, 0, h, col, q);
  beam(B, [-w / 2 + .1, .25, .08], [w / 2 - .1, h - .25, .08], .12, .06, shade(col, .75));
  B.pop(); B.pop();
}

// Blue plank boat shed with open doors, a boat inside and a hoist with a hook.
function boatShed(B, s, r, q) {
  const col = PLANKS.blue, w = 6.6 * B.plan.width, d = 7.0 * B.plan.depth, h = 3.8 * B.plan.height, open = 3.4, ph = 3.0;
  s.wall = col; s.door = col;
  rounded(B, 0, -.15, .6, w + 2.2, .3, d + 2.8, '#d6c8ae', 'ground');
  block(B, w, d, 0, .55, s, q, { stone: true, quoin: false, gaps: { front: [{ x: 0, w: open, y0: -1, y1: 2 }] } });
  B.box(0, .5, .1, w - .3, .1, d - .4, '#8e7454', { bucket: 'wood' });
  for (const f of wallFaces(w, d)) {
    B.push(f.x, 0, f.z, f.ry);
    if (f.id !== 'front') { planks(B, f.len, .55, h, col, q); B.box(0, h / 2 + .2, -.12, f.len - .3, h - .4, .05, '#4d443a', { bucket: 'wood' }); }
    else {
      const pier = (w - open) / 2;
      for (const sd of [-1, 1]) planks(B, pier, .55, h, col, q, sd * (open / 2 + pier / 2));
      planks(B, open, ph, h, col, q);
      rounded(B, 0, ph - .05, .1, open + .3, .2, .2, C.timber, 'wood');
      for (const sd of [-1, 1]) rounded(B, sd * (open / 2 + .05), ph / 2, .1, .2, ph, .2, C.timber, 'wood');
    }
    B.pop();
  }
  for (const sd of [-1, 1]) {
    B.push(sd * w / 2, 0, 0, sd * Math.PI / 2);
    paneWindow(B, -d * .2, 1.5, .6, .7, s, q, { shutters: false, stone: false, flowers: false });
    B.pop();
  }
  doorLeaf(B, -open / 2, d / 2 + .08, open / 2, ph - .35, -1.3, shade(col, .92), q);
  doorLeaf(B, open / 2, d / 2 + .08, open / 2, ph - .35, Math.PI + 1.3, shade(col, .92), q);
  gableRoof(B, w, d, h, .85, s, q, { frontGable: true, timber: true, attic: false, ov: .45 });
  B.push(0, 0, d / 2 + .02); porthole(B, 0, h + 1.45, .3, q, { ring: 'wood' }); hoist(B, 0, h + .55, 1.6, q); B.pop();
  // Rowing boat on trestles inside the open bay.
  for (const zz of [-.9, .9]) for (const sd of [-1, 1]) beam(B, [sd * .45, .55, zz], [sd * .2, 1.0, zz], .08, .08, C.timber);
  B.sphere(0, 1.25, 0, .72, .42, 2.3, '#b9593b', { proto: P.sph2, bucket: 'wood' });
  B.sphere(0, 1.43, 0, .62, .1, 2.1, '#a07a50', { proto: P.sph2, bucket: 'wood' });
  for (const zz of [-.6, .5]) rounded(B, 0, 1.47, zz, 1.1, .06, .25, '#b48a58', 'wood');
  barrel(B, w / 2 + .55, .05, d / 2 + .3, .75); crate(B, -w / 2 - .6, .05, d / 2 + .5, .8); crate(B, -w / 2 - .6, .85, d / 2 + .5, .6);
  return { width: w, depth: d, floors: 1, feature: 'blue plank boat shed with open doors, a rowing boat on trestles, porthole and a gable hoist hook' };
}

// Yellow corner shop with a striped awning and a low green side annex.
function cornerShop(B, s, r, q) {
  s.wall = r.pick(WALLS.yellow); s.shutter = r.pick(SHUTTERS.green); s.door = '#4f8a6e'; s.awning = '#5b8bb5';
  const w = 5.6 * B.plan.width, d = 4.6 * B.plan.depth, h = PL + 2 * FH, sx = -w * .1, dx = w * .33;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: dx, w: 1.5, y0: 0, y1: 2.6 }, { x: sx, w: 2.8, y0: 0, y1: 2.6 }] } });
  band(B, w, d, PL + FH - .04);
  sideWins(B, w, d, [wy(1)], s, q, { faces: ['right', 'back'] });
  B.push(0, 0, d / 2);
  paneWindow(B, sx, .75, 2.3, 1.7, s, q, { shop: true, shutters: false, stone: false });
  awning(B, sx, 2.92, .19, 2.9, s, q);
  archedDoor(B, dx, PL, .95, 2.05, s, q);
  for (const xx of [-w * .26, w * .24]) paneWindow(B, xx, wy(1), .95, 1.2, s, q, { flowers: true });
  for (let i = 0; i < 2; i++) rounded(B, sx, .06 + i * .09, .55 + .7 - i * .25, 2.6, .14 + i * .08, .3, '#d4c7ad', 'stone');
  B.pop();
  const peak = gableRoof(B, w, d, h, .85, s, q, { attic: true });
  chimney(B, w * .25, -d * .15, h - .1, peak - h + 1.0, q);
  const green = r.pick(WALLS.green), aw = 2.2, ad = d * .8, ah = 2.95;
  B.push(-w / 2 - aw / 2 + .05, 0, -.15);
  block(B, aw, ad, 0, ah, { ...s, wall: green }, q, { color: green });
  B.push(0, 0, ad / 2); paneWindow(B, 0, .95, .8, 1.1, s, q, { flowers: true }); B.pop();
  gableRoof(B, aw, ad, ah, .62, { ...s, wall: green }, q, { frontGable: true, attic: false, ov: .22, variation: false });
  B.pop();
  crate(B, sx - .8, .06, d / 2 + 1.5, .65); crate(B, sx + .9, .06, d / 2 + 1.6, .6); planter(B, w / 2 + .5, .07, d / 2 + .6, .7, q);
  return { width: w + aw, depth: d, floors: 2, feature: 'yellow corner shop with a big shop window, blue striped awning and a low green annex' };
}

// Slim cream house, three storeys, iron balconies and two arched doors.
function slimHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.cream); s.shutter = r.pick(SHUTTERS.blue); s.door = '#4c7fa8';
  const fh = 2.45, w = 3.9 * B.plan.width, d = 4.2 * B.plan.depth, h = PL + 3 * fh;
  const y = f => PL + f * fh + .66;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: -w * .22, w: 1.5, y0: 0, y1: 2.6 }, { x: w * .26, w: 1.3, y0: 0, y1: 2.6 }] } });
  for (let f = 1; f < 3; f++) band(B, w, d, PL + f * fh - .04);
  sideWins(B, w, d, [y(1), y(2)], s, q, { width: .72, height: 1.05 });
  B.push(0, 0, d / 2);
  archedDoor(B, -w * .22, PL, .95, 2.1, s, q);
  archedDoor(B, w * .26, PL, .8, 1.85, s, q);
  for (let f = 1; f < 3; f++) {
    paneWindow(B, -w * .27, y(f), .7, 1.1, s, q, { flowers: false });
    ironBalcony(B, w * .23, PL + f * fh + .12, 1.25, s, q, { flowers: true });
  }
  vine(B, -w / 2 + .35, .3, .19, h - .75, q);
  B.pop();
  const peak = gableRoof(B, w, d, h, 1.0, s, q, { frontGable: true, attic: true });
  chimney(B, -w * .15, -d * .25, h - .1, peak - h + .8, q);
  planter(B, -w / 2 - .5, .07, d / 2 + .7, .65, q);
  return { width: w, depth: d, floors: 3, feature: 'slim cream gable house with blue shutters, two flower-hung iron balconies and twin arched doors' };
}

// Big pink house over a stone ground floor of arched cart doors.
function arcadeHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.pink); s.shutter = r.pick(SHUTTERS.green); s.door = '#5e8f7b';
  const w = 7.6 * B.plan.width, d = 5.6 * B.plan.depth, g = PL + 2.75, NU = Math.max(1, capFloors(4) - 1), h = g + NU * FH;
  B.plan.dormers = 2;
  patio(B, w, d, q);
  const doors = [[-w * .38, 1.05, 2.0], [-w * .13, 1.5, 2.35], [w * .13, 1.5, 2.35], [w * .38, 1.05, 2.0]];
  block(B, w, d, 0, g, s, q, { stone: true, gaps: { front: doors.map(([x, dw, dh]) => doorGap(x, PL - .25, dw, dh)) } });
  block(B, w, d, g, h, s, q);
  band(B, w, d, g); for (let f = 1; f < NU; f++) band(B, w, d, g + f * FH - .04);
  const y = f => g + f * FH + .7;
  sideWins(B, w, d, Array.from({ length: NU }, (_, i) => y(i)), s, q);
  B.push(0, 0, d / 2);
  for (const [x, dw, dh] of doors) cartDoor(B, x, PL - .25, dw, dh, s.door, q);
  for (let f = 0; f < NU; f++) for (const [x] of doors) {
    if (f < NU - 1 && Math.abs(x) < w * .2) ironBalcony(B, x, g + f * FH + .12, 1.4, s, q, { flowers: f === 0 });
    else paneWindow(B, x, y(f), .82, 1.2, s, q, { flowers: false });
  }
  B.pop();
  const peak = gableRoof(B, w, d, h, .7, s, q, { attic: true, dormer: true });
  chimney(B, -w * .3, -d * .1, h - .1, peak - h + .9, q);
  chimney(B, w * .32, -d * .16, h - .1, peak - h + .7, q);
  lantern(B, 0, 2.6, d / 2 + .16, .85); barrel(B, w / 2 + .5, .06, d / 2 + .3, .7);
  return { width: w, depth: d, floors: NU + 1, feature: 'large pink house over a stone ground floor of four arched cart doors, with iron balconies and dormers' };
}

// Net loft: stone ground floor, white plank upper floor sticking out on braces, net on a hoist.
function netLoft(B, s, r, q) {
  const col = PLANKS.white, out = .6, side = .35;
  s.shutter = r.pick(SHUTTERS.blue); s.door = '#6e93b3'; s.wall = col;
  const w = 5.2 * B.plan.width, d = 4.6 * B.plan.depth, g = 3.0, h = g + 2.55, W = w + side * 2, D = d + out;
  patio(B, w, d, q);
  block(B, w, d, 0, g, s, q, { stone: true, gaps: { front: [doorGap(w * .12, .05, 2.1, 2.45), { x: -w * .36, w: 1.1, y0: 0, y1: 2.4 }] } });
  B.push(0, 0, d / 2);
  cartDoor(B, w * .12, .05, 2.1, 2.45, s.door, q);
  archedDoor(B, -w * .36, .1, .8, 1.85, s, q);
  B.pop();
  jetty(B, w, d, g, out, { sides: side });
  plankBlock(B, W, D, g, h, col, q, { z: out / 2 });
  B.push(0, 0, d / 2 + out);
  for (const xx of [-W * .25, W * .25]) paneWindow(B, xx, g + .75, .8, 1.1, s, q, { stone: false, flowers: xx < 0 });
  B.pop();
  B.push(-W / 2, 0, out / 2, -Math.PI / 2); paneWindow(B, 0, g + .75, .75, 1.05, s, q, { stone: false, flowers: false }); B.pop();
  B.push(W / 2, 0, out / 2, Math.PI / 2);
  balcony(B, .8, g + .1, .02, 1.7, q);
  paneWindow(B, .8, g + .15, .75, 1.5, s, q, { stone: false, shutters: false, flowers: false });
  hoist(B, -1.0, h - .3, 1.5, q, { net: true });
  B.pop();
  B.push(0, 0, out / 2);
  const peak = gableRoof(B, W, D, h, .85, s, q, { attic: true, dormer: true, timber: true });
  chimney(B, -W * .3, -D * .2, h - .1, peak - h + .8, q);
  B.pop();
  crate(B, -w / 2 - .6, .06, d / 2 + 1.0, .75); barrel(B, w / 2 + .6, .06, d / 2 + .9, .7);
  return { width: W, depth: D, floors: 2, feature: 'net loft with a stone ground floor and cart door, white plank upper floor on braces, side balcony and a hanging fishing net' };
}

export const HARBOUR_B = { boatshed: boatShed, cornershop: cornerShop, slimhouse: slimHouse, arcadehouse: arcadeHouse, netloft: netLoft };
