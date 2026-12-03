// Harbour houses, top row of the reference sheet.
import { capFloors } from './floor-limit.js';
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, crate, bench, vine } from './details.js';
import { win as paneWindow, WALLS, SHUTTERS, PLANKS, block, porthole, cartDoor, doorGap, ironBalcony, canopy, sideWins, band } from './harbour-kit.js';

const { rounded, beam, archedDoor, gableRoof, chimney, balcony, awning, patio, seededWing, cottagePorch, C } = K;
export const FH = 2.55, PL = .37;
export const wy = (f, fh = FH) => PL + f * fh + .72;

// Cream house with a wooden balcony and a little tiled canopy.
function balconyHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.cream); s.shutter = r.pick(SHUTTERS.blue); s.door = '#5f88ad';
  const w = 5.8 * B.plan.width, d = 4.6 * B.plan.depth, h = PL + 2 * FH, dx = w * .14;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: dx, w: 1.7, y0: 0, y1: 2.6 }] } });
  band(B, w, d, PL + FH - .04);
  sideWins(B, w, d, [wy(0), wy(1)], s, q);
  B.push(0, 0, d / 2);
  archedDoor(B, dx, PL, 1.1, 2.15, s, q);
  paneWindow(B, -w * .3, wy(0), .95, 1.2, s, q, { flowers: true });
  canopy(B, -w * .3, PL + FH - .3, 2.3, .95, s, q, { brackets: false });
  paneWindow(B, -w * .3, wy(1), .95, 1.2, s, q, { flowers: true });
  paneWindow(B, dx, PL + FH + .12, .95, 1.7, s, q, { flowers: false, stone: false });
  balcony(B, dx, PL + FH + .06, .04, 2.7, q);
  vine(B, w / 2 - .4, .3, .19, h - .75, q);
  B.pop();
  const peak = gableRoof(B, w, d, h, .8, s, q, { attic: true });
  chimney(B, -w * .28, -d * .12, h - .1, peak - h + 1.0, q);
  planter(B, -w / 2 - .6, .07, d / 2 + .8, .8, q); barrel(B, w / 2 + .5, .06, .6, .7);
  return { width: w, depth: d, floors: 2, feature: 'cream harbour house with blue shutters, wooden flower balcony and a tiled canopy over the ground window' };
}

// Tall narrow pink house, four storeys, iron balconies, side wing.
function tallHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.pink); s.shutter = r.pick(SHUTTERS.green); s.door = '#4f8a76';
  const NF = capFloors(4), fh = 2.45, w = 3.9 * B.plan.width, d = 4.0 * B.plan.depth, h = PL + NF * fh;
  const y = f => PL + f * fh + .66;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: -w * .12, w: 1.6, y0: 0, y1: 2.6 }] } });
  for (let f = 1; f < NF; f++) band(B, w, d, PL + f * fh - .04);
  sideWins(B, w, d, Array.from({ length: NF - 1 }, (_, i) => y(i + 1)), s, q, { width: .74, height: 1.08 });
  B.push(0, 0, d / 2);
  archedDoor(B, -w * .12, PL, 1.0, 2.1, s, q);
  paneWindow(B, w * .3, y(0), .6, .9, s, q, { shutters: false, flowers: false });
  paneWindow(B, 0, y(1), .74, 1.1, s, q, { flowers: true });
  for (let f = 2; f < NF; f++) {
    ironBalcony(B, w * .2, PL + f * fh + .12, 1.4, s, q, { flowers: f === 2 });
    paneWindow(B, -w * .29, y(f), .62, 1.05, s, q, { flowers: false, shutters: false });
  }
  B.pop();
  const peak = gableRoof(B, w, d, h, .95, s, q, { frontGable: true, attic: true });
  chimney(B, w * .18, -d * .24, h - .1, peak - h + .8, q);
  seededWing(B, w, d, h, s, q);
  planter(B, w / 2 + .45, .07, d / 2 + .6, .7, q);
  return { width: w, depth: d, floors: NF, feature: 'tall narrow pink house with green shutters, two wrought-iron balconies and a low side wing' };
}

// Front-gabled house with a covered wooden porch and a porthole in the painted gable.
function porchHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.cream); s.shutter = r.pick(SHUTTERS.blue); s.door = '#5a83a8';
  const w = 5.4 * B.plan.width, d = 5.0 * B.plan.depth, h = PL + 2 * FH - .45, dx = w * .06;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: dx, w: 1.6, y0: 0, y1: 2.6 }] } });
  band(B, w, d, PL + FH - .04);
  sideWins(B, w, d, [wy(0), wy(1) - .2], s, q, { width: .8, height: 1.08 });
  B.push(0, 0, d / 2);
  archedDoor(B, dx, PL, 1.05, 2.1, s, q);
  paneWindow(B, -w * .32, wy(0), .78, 1.15, s, q, { flowers: false, avoid: [dx - 1.1, dx + 1.1] });
  paneWindow(B, w * .34, wy(0), .78, 1.15, s, q, { flowers: false, avoid: [dx - 1.1, dx + 1.1] });
  for (const xx of [-w * .24, w * .24]) paneWindow(B, xx, wy(1) - .2, .8, 1.08, s, q, { flowers: true });
  B.pop();
  gableRoof(B, w, d, h, .95, { ...s, wall: PLANKS.blue }, q, { frontGable: true, attic: false });
  B.push(0, 0, d / 2 + .02); porthole(B, 0, h + .95, .3, q, { ring: 'wood' }); B.pop();
  for (let i = 0; i < 9; i++) beam(B, [-w * .3 + i * w * .075, h + .25, d / 2 + .03], [-w * .3 + i * w * .075, h + .25 + .55 * (1 - Math.abs(i - 4) / 5), d / 2 + .03], .02, .02, '#5d7f9d', 'wood');
  chimney(B, -w * .22, -d * .26, h - .1, 2.6, q);
  // Porch: stone footing, plank deck, rails with a gap for the steps.
  cottagePorch(B, dx, d, h, s, q);
  rounded(B, dx, .14, d / 2 + .64, 2.45, .28, 1.32, q.pick(C.stone), 'stone');
  for (let i = 0; i < 8; i++) rounded(B, dx - 1.15 + (i + .5) * 2.3 / 8, .33, d / 2 + .64, 2.3 / 8 - .02, .1, 1.25, '#9b7650', 'wood');
  for (const [a, b] of [[-1.12, -.42], [.42, 1.12]]) {
    rounded(B, dx + (a + b) / 2, .92, d / 2 + 1.24, b - a, .08, .09, C.timber, 'wood');
    for (let t = 0; t <= 4; t++) rounded(B, dx + a + t * (b - a) / 4, .64, d / 2 + 1.24, .06, .56, .06, '#8c6a49', 'wood');
  }
  for (const sd of [-1, 1]) {
    rounded(B, dx + sd * 1.12, .92, d / 2 + .64, .08, .08, 1.2, C.timber, 'wood');
    for (let t = 1; t < 4; t++) rounded(B, dx + sd * 1.12, .64, d / 2 + t * .3, .06, .56, .06, '#8c6a49', 'wood');
  }
  for (let i = 0; i < 2; i++) rounded(B, dx, .08 + i * .1, d / 2 + 1.62 - i * .22, .9, .16 + i * .1, .32, '#d4c7ad', 'stone');
  planter(B, dx - 1.6, .06, d / 2 + 1.7, .7, q); B.push(w / 2 + .62, 0, .2, Math.PI / 2); bench(B, 0, .1, 0, 1.5); B.pop();
  return { width: w, depth: d + 1.3, floors: 2, feature: 'front-gabled house with a railed porch, blue painted gable and a round porthole window' };
}

// Four-storey tenement with iron balconies, dormers and a striped-awning shop.
function tenement(B, s, r, q) {
  s.wall = r.pick(WALLS.cream); s.shutter = r.pick(SHUTTERS.blue); s.door = '#5c86aa'; s.awning = '#5b8bb5';
  const w = 7.0 * B.plan.width, d = 5.0 * B.plan.depth, NF = capFloors(4), h = PL + NF * FH, cx = w / 2 - 1.35;
  B.plan.dormers = 2;
  patio(B, w, d, q);
  const shop = -cx, door = .15, cart = cx;
  block(B, w, d, 0, h, s, q, { gaps: { front: [{ x: door, w: 1.6, y0: 0, y1: 2.6 }, doorGap(cart, PL, 1.5, 2.35)] } });
  for (let f = 1; f < NF; f++) band(B, w, d, PL + f * FH - .04);
  sideWins(B, w, d, Array.from({ length: NF - 1 }, (_, i) => wy(i + 1)), s, q);
  B.push(0, 0, d / 2);
  paneWindow(B, shop, .78, 2.0, 1.6, s, q, { shop: true, shutters: false, stone: false });
  awning(B, shop, 2.78, .19, 2.5, s, q);
  archedDoor(B, door, PL, .95, 2.05, s, q);
  cartDoor(B, cart, PL, 1.5, 2.35, '#5a86ab', q);
  for (let f = 1; f < NF; f++) for (const xx of [-cx, 0, cx]) {
    if (xx !== 0 && f < NF - 1) ironBalcony(B, xx, PL + f * FH + .12, 1.45, s, q, { flowers: (f + (xx > 0 ? 1 : 0)) % 2 === 0 });
    else paneWindow(B, xx, wy(f), .82, 1.2, s, q, { flowers: false, shutters: xx !== 0 });
  }
  B.pop();
  const peak = gableRoof(B, w, d, h, .72, s, q, { attic: true, dormer: true });
  chimney(B, -w * .34, -d * .1, h - .1, peak - h + .9, q);
  chimney(B, w * .3, -d * .14, h - .1, peak - h + .7, q);
  crate(B, -w / 2 - .5, .06, d / 2 + .5, .7); barrel(B, w / 2 + .5, .06, d / 2 + .3, .7);
  return { width: w, depth: d, floors: NF, feature: 'four-storey harbour tenement with paired iron balconies, dormers, a striped-awning shop and a cart arch' };
}

// Teal tower house with a cart door, porthole and a jutting covered balcony.
function towerHouse(B, s, r, q) {
  s.wall = r.pick(WALLS.teal); s.shutter = r.pick(SHUTTERS.teal); s.door = '#8a6a48';
  const fh = 2.6, w = 4.3 * B.plan.width, d = 4.3 * B.plan.depth, NF = capFloors(3), top = NF - 1, h = PL + NF * fh, cx = w * .1;
  patio(B, w, d, q);
  block(B, w, d, 0, h, s, q, { gaps: { front: [doorGap(cx, PL, 1.7, 2.3)] } });
  band(B, w, d, PL + fh - .04);
  sideWins(B, w, d, Array.from({ length: top }, (_, i) => PL + (i + 1) * fh + .7), s, q, { width: .7, height: 1.0, faces: ['right', 'back'] });
  B.push(0, 0, d / 2);
  cartDoor(B, cx, PL, 1.7, 2.3, s.door, q);
  // The middle floor (small window and porthole) is left out when the floor limit makes this a two-floor house.
  if (NF > 2) { paneWindow(B, -w * .32, PL + fh + .7, .66, 1.05, s, q, { shutters: false, flowers: false }); porthole(B, w * .26, PL + fh + 1.15, .26, q); }
  paneWindow(B, -w * .26, PL + top * fh + .55, .72, 1.25, s, q, { shutters: false, flowers: true });
  balcony(B, w * .2, PL + top * fh + .06, .04, 2.0, q);
  paneWindow(B, w * .2, PL + top * fh + .12, .8, 1.6, s, q, { shutters: false, stone: false, flowers: false });
  canopy(B, w * .2, PL + top * fh + 2.05, 2.2, 1.0, s, q, { brackets: false });
  B.pop();
  // A lean-to canopy runs along the left wall over a side door.
  B.push(-w / 2, 0, 0, -Math.PI / 2);
  archedDoor(B, d * .1, PL, .9, 1.95, s, q);
  canopy(B, 0, PL + fh - .05, d * .85, 1.05, s, q);
  B.pop();
  const peak = gableRoof(B, w, d, h, .78, s, q, { attic: true });
  chimney(B, w * .22, -d * .2, h - .1, peak - h + .7, q);
  planter(B, -w / 2 - .5, .07, d / 2 + .7, .7, q);
  return { width: w, depth: d, floors: NF, feature: 'teal tower house with an arched cart door, porthole, side canopy and a jutting covered balcony' };
}

export const HARBOUR_A = { balconyhouse: balconyHouse, tallhouse: tallHouse, porchhouse: porchHouse, tenement, towerhouse: towerHouse };
