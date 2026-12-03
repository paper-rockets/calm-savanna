// Harbour houses, bottom row of the reference sheet.
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, crate, lantern, vine, flowerBox } from './details.js';
import { win as paneWindow, WALLS, SHUTTERS, PLANKS, block, stoneFace, plankBlock, jetty, cartDoor, doorGap, ironBalcony, canopy, outsideStair, sideWins, band, halfCone } from './harbour-kit.js';
import { FH, PL, wy } from './harbour-a.js';
import { capFloors } from './floor-limit.js';

const { C, rounded, archedDoor, gableRoof, chimney, balcony, awning, patio } = K;

// Window set into a stone storey: brought forward so the coursed stone does not cover it.
function stoneWindow(B, x, y, w, h, s, q) { B.push(0, 0, .1); paneWindow(B, x, y, w, h, s, q, { shutters: false, stone: false, flowers: false, lit: false }); B.pop(); }

// Blue house on a stone basement, outside steps up to the door, wooden balcony.
function stepHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.blue); s.shutter = r.pick(['#8a7fa8', '#e4d8c2', '#7c75a0']); s.door = '#8f6a46';
  const w = 4.6 * B.plan.width, d = 4.4 * B.plan.depth, g = 1.4, h = g + 2 * FH, dx = -w * .18;
  patio(B, w, d, q);
  block(B, w, d, 0, g, s, q, { stone: true });
  block(B, w, d, g, h, s, q);
  band(B, w, d, g); band(B, w, d, g + FH - .04);
  const y = f => g + f * FH + .7;
  sideWins(B, w, d, [y(0), y(1)], s, q, { width: .78, height: 1.1 });
  B.push(0, 0, d / 2);
  stoneWindow(B, w * .25, .45, .7, .55, s, q);
  archedDoor(B, dx, g, 1.0, 2.05, s, q);
  paneWindow(B, w * .3, y(0), .78, 1.1, s, q, { flowers: true });
  paneWindow(B, -w * .25, y(1), .78, 1.1, s, q, { flowers: false });
  balcony(B, w * .22, g + FH + .06, .04, 1.9, q);
  paneWindow(B, w * .22, g + FH + .12, .8, 1.6, s, q, { stone: false, shutters: false, flowers: false });
  const x1 = dx - .55;
  outsideStair(B, x1 - Math.ceil(g / .21) * .28, x1, g, q, { depth: 1.0, landing: 1.1 });
  B.pop();
  const peak = gableRoof(B, w, d, h, .95, s, q, { frontGable: true, attic: true });
  chimney(B, -w * .2, -d * .25, h - .1, peak - h + .8, q);
  planter(B, w / 2 + .5, .07, d / 2 + .6, .7, q);
  return { width: w, depth: d, floors: 2, feature: 'blue house on a stone basement with outside stone steps and iron rail up to the door, and a wooden balcony' };
}

// Round-fronted corner cafe: curved bay of shop windows, red-white awning, iron balcony.
function roundCafe(B, s, r, q) {
  s.wall = r.pick(WALLS.cream); s.shutter = r.pick(SHUTTERS.green); s.door = '#4f8a6e'; s.awning = '#c4544a';
  const green = r.pick(WALLS.green), w = 6.4 * B.plan.width, d = 4.4 * B.plan.depth, g = PL + FH, h = PL + 3 * FH;
  const R = w * .42, n = 7, len = 2 * R * Math.sin(Math.PI / (2 * n)), apo = R * Math.cos(Math.PI / (2 * n));
  patio(B, w, d + R, q);
  block(B, w, d, 0, g, { ...s, wall: green }, q, { color: green });
  block(B, w, d, g, h, s, q);
  band(B, w, d, g - .04); band(B, w, d, g + FH - .04);
  sideWins(B, w, d, [wy(1), wy(2)], s, q);
  for (let i = 0; i < n; i++) {
    const mid = (i + .5) * Math.PI / n, ry = Math.atan2(Math.cos(mid), Math.sin(mid)), centre = i === (n - 1) / 2;
    B.push(Math.cos(mid) * apo, 0, d / 2 + Math.sin(mid) * apo, ry);
    B.boxB(0, -.035, -.15, len + .03, .405, .3, C.mortar, { bucket: 'stone' });
    stoneFace(B, len, .08, .5, q, centre ? [{ x: 0, w: 1.2, y0: 0, y1: 2.6 }] : [], .14);
    B.boxB(0, PL, -.15, len + .03, g - PL, .3, green, { bucket: 'plaster' });
    B.boxB(0, g, -.15, len + .03, h - g, .3, s.wall, { bucket: 'plaster' });
    for (const yy of [g - .04, g + FH - .04]) rounded(B, 0, yy, 0, len + .06, .13, .16, '#c7b99a', 'stone');
    if (centre) archedDoor(B, 0, PL, .82, 1.95, s, q);
    else paneWindow(B, 0, .7, len - .45, 1.55, s, q, { shop: true, shutters: false, stone: false });
    if (i > 0 && i < n - 1) awning(B, 0, g - .25, .19, len + .02, s, q);
    if (centre) ironBalcony(B, 0, g + .12, len - .1, s, q, { shutters: false, flowers: true });
    else paneWindow(B, 0, wy(1), .62, 1.15, s, q, { shutters: false, stone: false, flowers: i === 1 || i === n - 2 });
    paneWindow(B, 0, wy(2), .6, 1.05, s, q, { shutters: false, stone: false, flowers: false });
    B.pop();
  }
  const peak = gableRoof(B, w, d, h, .8, s, q, { attic: true });
  halfCone(B, 0, d / 2, R + .42, h + .05, Math.min(peak - h - .2, R * .8), s, q);
  chimney(B, -w * .3, -d * .15, h - .1, peak - h + .9, q);
  chimney(B, w * .28, -d * .2, h - .1, peak - h + .6, q);
  for (const sd of [-1, 1]) barrel(B, sd * (R + .7), .06, d / 2 + R * .6, .6);
  return { width: w, depth: d + R, floors: 3, feature: 'round-fronted corner cafe with a curved bay of shop windows, red and white awning, iron balcony and a cone roof' };
}

// Green plank loft over a tall stone ground floor with a cart door.
function plankLoft(B, s, r, q) {
  const col = PLANKS.green, out = .35;
  s.wall = col; s.shutter = r.pick(SHUTTERS.green); s.door = '#6f9e88';
  const w = 5.0 * B.plan.width, d = 4.6 * B.plan.depth, g = 3.1, h = g + 2.5;
  patio(B, w, d, q);
  block(B, w, d, 0, g, s, q, { stone: true, gaps: { front: [doorGap(w * .1, .05, 2.0, 2.4)] } });
  B.push(0, 0, d / 2);
  cartDoor(B, w * .1, .05, 2.0, 2.4, s.door, q);
  stoneWindow(B, -w * .36, 1.3, .55, .7, s, q);
  B.pop();
  B.push(-w / 2, 0, 0, -Math.PI / 2);
  stoneWindow(B, 0, 1.2, .55, .75, s, q);
  canopy(B, 0, 2.55, d * .7, .95, s, q);
  B.pop();
  jetty(B, w, d, g, out);
  plankBlock(B, w, d + out, g, h, col, q, { z: out / 2 });
  B.push(0, 0, d / 2 + out);
  paneWindow(B, -w * .27, g + .75, .75, 1.05, s, q, { stone: false, flowers: false });
  paneWindow(B, w * .22, g + .7, 1.0, 1.0, s, q, { stone: false, shutters: false, flowers: false });
  canopy(B, w * .22, g + 2.05, 1.6, .7, s, q, { brackets: true });
  flowerBox(B, w * .22, g + .45, .35, 1.1, q);
  B.pop();
  B.push(0, 0, out / 2);
  const peak = gableRoof(B, w, d + out, h, .82, s, q, { attic: true, timber: true });
  chimney(B, w * .3, -d * .2, h - .1, peak - h + .7, q);
  B.pop();
  crate(B, w / 2 + .55, .06, d / 2 + .5, .75); barrel(B, -w / 2 - .6, .06, d / 2 + .9, .65);
  return { width: w, depth: d + out, floors: 2, feature: 'green plank loft over a tall stone ground floor with a cart door, side canopy and a little roofed window' };
}

// Cream house on a stone ground floor, a long outside stair up to the first-floor door.
function stairHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.cream); s.shutter = r.pick(SHUTTERS.blue); s.door = '#4c7fa8';
  const w = 5.0 * B.plan.width, d = 4.6 * B.plan.depth, g = 2.6, h = g + 2 * FH, ux = w * .18, lowDoor = -w * .3;
  patio(B, w, d, q);
  block(B, w, d, 0, g, s, q, { stone: true, gaps: { front: [{ x: lowDoor, w: 1.5, y0: 0, y1: 2.35 }] } });
  block(B, w, d, g, h, s, q);
  band(B, w, d, g); band(B, w, d, g + FH - .04);
  const y = f => g + f * FH + .72;
  sideWins(B, w, d, [y(0), y(1)], s, q);
  B.push(0, 0, d / 2);
  archedDoor(B, lowDoor, .1, .85, 1.8, s, q);
  archedDoor(B, ux, g, .95, 2.0, s, q);
  paneWindow(B, -w * .28, y(0), .82, 1.15, s, q, { flowers: true });
  for (const xx of [-w * .26, w * .22]) paneWindow(B, xx, y(1), .82, 1.15, s, q, { flowers: xx > 0 });
  const x1 = ux + .55, n = Math.ceil(g / .24);
  outsideStair(B, x1 + n * .25, x1, g, q, { depth: 1.0, landing: 1.1 });
  B.pop();
  B.push(w / 2, 0, 0, Math.PI / 2); canopy(B, -d * .1, g - .1, d * .6, .9, s, q); stoneWindow(B, -d * .1, 1.0, .55, .7, s, q); B.pop();
  const peak = gableRoof(B, w, d, h, .9, s, q, { frontGable: B.plan.roofAxis, attic: true });
  chimney(B, -w * .25, -d * .2, h - .1, peak - h + 1.2, q);
  chimney(B, w * .3, -d * .25, h - .1, peak - h + .9, q);
  planter(B, -w / 2 - .5, .07, d / 2 + .7, .7, q);
  return { width: w, depth: d, floors: 3, feature: 'cream house on a stone ground floor with a long railed outside stair up to the first-floor door' };
}

// Wide blue house with a wrap-around wooden gallery under a tiled roof, over a stone ground floor.
function galleryHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.blue); s.shutter = r.pick(['#e6dac4', '#d9cdb5']); s.door = '#5d86a9';
  const w = 7.6 * B.plan.width, d = 5.6 * B.plan.depth, g = PL + 2.6, NU = Math.max(1, capFloors(3) - 1), h = g + NU * FH;
  B.plan.dormers = 2;
  patio(B, w, d, q);
  const doors = [[-w * .2, 1.5, 2.3], [w * .25, 1.5, 2.3]];
  block(B, w, d, 0, g, s, q, { stone: true, gaps: { front: [...doors.map(([x, dw, dh]) => doorGap(x, .05, dw, dh)), { x: -w * .42, w: 1.3, y0: 0, y1: 2.3 }] } });
  block(B, w, d, g, h, s, q);
  band(B, w, d, g); if (NU > 1) band(B, w, d, g + FH - .04);
  const y = f => g + f * FH + .72;
  sideWins(B, w, d, [y(NU - 1)], s, q, { faces: ['left', 'back'] });
  B.push(0, 0, d / 2);
  for (const [x, dw, dh] of doors) cartDoor(B, x, .05, dw, dh, s.door, q);
  archedDoor(B, -w * .42, .1, .8, 1.8, s, q);
  stoneWindow(B, w * .03, 1.0, .6, .8, s, q);
  for (const xx of [-w * .33, 0, w * .33]) paneWindow(B, xx, g + .2, .82, 1.65, s, q, { stone: false, flowers: false });
  if (NU > 1) for (const xx of [-w * .33, 0, w * .33]) paneWindow(B, xx, y(1), .82, 1.15, s, q, { flowers: false });
  balcony(B, 0, g + .06, .04, w - .3, q);
  canopy(B, 0, g + FH - .2, w + .1, 1.15, s, q, { brackets: false });
  for (const xx of [-w / 2 + .2, -w * .17, w * .17, w / 2 - .2]) rounded(B, xx, g + (FH - .7) / 2 + .1, .87, .13, FH - .7, .13, C.timber, 'wood');
  B.pop();
  B.push(w / 2, 0, 0, Math.PI / 2);
  for (const xx of [-d * .22, d * .22]) paneWindow(B, xx, g + .2, .8, 1.6, s, q, { stone: false, flowers: false });
  if (NU > 1) paneWindow(B, 0, y(1), .82, 1.15, s, q, { flowers: false });
  balcony(B, 0, g + .06, .04, d - .3, q);
  canopy(B, 0, g + FH - .2, d + .1, 1.15, s, q, { brackets: false });
  for (const xx of [-d / 2 + .2, d / 2 - .2]) rounded(B, xx, g + (FH - .7) / 2 + .1, .87, .13, FH - .7, .13, C.timber, 'wood');
  B.pop();
  const peak = gableRoof(B, w, d, h, .72, s, q, { attic: true, dormer: true });
  chimney(B, -w * .3, -d * .1, h - .1, peak - h + .9, q);
  chimney(B, w * .3, -d * .16, h - .1, peak - h + .8, q);
  lantern(B, w * .03, 2.2, d / 2 + .2, .85);
  return { width: w, depth: d, floors: NU + 1, feature: 'wide blue house over a stone ground floor with two cart doors and a wrap-around wooden gallery under a tiled roof' };
}

export const HARBOUR_C = { stephouse: stepHouse, roundcafe: roundCafe, plankloft: plankLoft, stairhouse: stairHouse, galleryhouse: galleryHouse };
