// Greek island family, middle row of the reference sheets.
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, crate, lantern, vine } from './details.js';
import { canopy, hoist } from './harbour-kit.js';
import { hipRoof } from './cyprus-kit.js';
import { arcadeWall, pergola, jar, breadOven } from './cyprus-parts.js';
import { GR_STONE, GR_MORTAR, LIME, paint, gGable, gWall, row, gFlat, gChimney, gStair, gBalcony, terrace } from './greek-kit.js';
import { boat, breadShelf, basket } from './greek-parts.js';
import { FH, G, up } from './greek-a.js';

const { C, rounded, awning, patio } = K;
const STONE_RING = { pal: GR_STONE, mortar: GR_MORTAR, ring: { key: LIME, soffit: GR_MORTAR, edge: GR_STONE[3] } };

// Stone ground floor with a big arched boat bay (boat half out), whitewashed upper floor, balcony, hoist and net.
function boatGarage(B, s, r, q) {
  paint(s, r, 'white');
  const w = 5.6 * B.plan.width, d = 5.0 * B.plan.depth, g = FH + .3, h = g + FH, bay = 2.6, aw = 2.9, gable = r() < .45;
  const n = Math.ceil(g / .22), x0 = -d / 2 + .15, x1 = x0 + n * .25;
  patio(B, w + 1.2, d + 1, q);
  gWall(B, w, d - bay, 0, g, s, q, { back: row(w, [1.2], { n: 1, kind: 'small', w: .5, h: .6 }) }, { stone: true, z: -bay / 2 });
  for (const sd of [-1, 1]) gWall(B, .5, bay, 0, g, s, q, {}, { stone: true, x: sd * (w / 2 - .25), z: d / 2 - bay / 2, corners: false, faces: [sd < 0 ? 'left' : 'right'] });
  B.push(0, 0, d / 2 - .25); arcadeWall(B, w, g, .5, [{ x: 0, w: aw, spring: g - aw / 2 - .35 }], q, STONE_RING); B.pop();
  B.box(0, g / 2, d / 2 - bay + .02, w - 1, g, .02, '#40382f', { bucket: 'solid' });
  B.boxB(0, g - .12, d / 2 - bay / 2, w - .9, .1, bay - .4, '#4a4036', { bucket: 'solid' });
  boat(B, 0, .3, d / 2 - .4, 3.8, q, { band: r.pick(['#2f63a8', '#c0503a', '#3f8486']) });
  rounded(B, 0, g + .02, 0, w + .14, .16, d + .14, LIME, 'render');
  gWall(B, w, d, g + .08, h, s, q, {
    front: [{ kind: 'door', x: -w * .14, y: g + .2, w: .85, h: 1.95 }, { kind: 'win', x: w * .24, y: g + 1.0, w: .75, h: 1.05 }],
    left: [{ kind: 'door', x: x1 + .5, y: g + .2, w: .8, h: 1.9 }], right: row(d, [g + 1.0], { n: 1 }), back: row(w, [g + 1.0], { n: 2 })
  });
  B.push(0, 0, d / 2); gBalcony(B, -w * .02, g + .2, w * .72, .9, s, q, { brackets: false }); B.pop();
  B.push(-w / 2, 0, 0, -Math.PI / 2); gStair(B, x0, x1, g + .15, q, s.wall, { landing: 1.0 }); B.pop();
  let top;
  if (gable) { top = gGable(B, w, d, h, .5, s, q, { attic: false, ov: .35 }); gChimney(B, -w * .3, -d * .2, h - .2, top - h + .7, s.wall); }
  else { gFlat(B, w, d, h, s, q, { parapet: .4 }); gChimney(B, -w * .3, -d * .2, h + .1, 1.2, s.wall); }
  B.push(0, 0, d / 2); hoist(B, w / 2 - .2, h - .35, 1.3, q, { net: true }); B.pop();
  barrel(B, w / 2 + .5, .05, d / 2 + .4, .75); crate(B, w / 2 + .55, .05, d / 2 - .5, .7);
  for (let i = 0; i < 4; i++) K.rounded(B, w / 2 + .5, .1 + i * .07, d / 2 + 1.3, .75 - i * .1, .08, .75 - i * .1, '#b79a62', 'solid');
  return { width: w + 1.2, depth: d + 1, floors: 2, feature: 'pale stone boat bay with a big arched opening and a painted boat, whitewashed upper floor with a blue balcony, outside stair, hoist and net, ' + (gable ? 'tiled gable roof' : 'flat roof') };
}

// Pink (or yellow) two-storey bakery: open front with bread shelves under a tiled lean-to, domed oven beside.
function pinkBakery(B, s, r, q) {
  const pink = r() < .6; paint(s, r, pink ? 'pink' : 'yellow');
  const w = 4.6 * B.plan.width, d = 4.2 * B.plan.depth, h = 2 * FH, cx = w * .14, cw = w * .6, cd = 1.9;
  patio(B, w + 2.4, d + 1, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: -w * .33, y: .14, w: .85, h: 2.1 }, { kind: 'door', open: true, x: cx, y: .14, w: cw - .5, h: 2.0 }, ...row(w, [up(1)], { n: 2 })],
    right: row(d, [G, up(1)], { n: 1 }), left: row(d, [G, up(1)], { n: 1 }), back: row(w, [G, up(1)], { n: 2 })
  });
  B.push(0, 0, d / 2);
  breadShelf(B, cx, .3, cw - .75, 1.8, q);
  const y = 2.85;
  canopy(B, cx, y, cw + .4, cd, { ...s, blue: false }, q, { brackets: false, pitch: .4 });
  const fy = y - cd * .8 * .4 - .05;
  for (const sd of [-1, 1]) { rounded(B, cx + sd * (cw / 2 + .05), fy / 2, cd * .82, .14, fy, .14, C.timber, 'wood'); rounded(B, cx + sd * (cw / 2 + .05), .08, cd * .82, .26, .16, .26, LIME, 'stone'); }
  rounded(B, cx, fy, cd * .82, cw + .2, .15, .15, C.timber, 'wood');
  rounded(B, cx, .45, 1.0, cw - .3, .9, .6, '#8a6440', 'wood');
  for (let i = 0; i < 3; i++) basket(B, cx - cw * .3 + i * cw * .3, .9, 1.0, .9, q, ['#c58a45', '#b8783a', '#d29a55']);
  B.pop();
  const peak = hipRoof(B, w, d, h, .55, s, q);
  gChimney(B, w * .25, -d * .2, h - .1, peak - h + .6, s.wall);
  breadOven(B, w / 2 + 1.2, d * .05, .8, q);
  for (let i = 0; i < 5; i++) rounded(B, w / 2 + 1.2, .1 + i * .13, -d * .38, .9, .11, .45, '#8d6a46', 'wood');
  planter(B, -w / 2 - .4, .07, d / 2 + .4, .6, q); crate(B, -w * .1, .05, d / 2 + 1.0, .65);
  return { width: w + 2.4, depth: d + cd, floors: 2, feature: (pink ? 'pink' : 'yellow') + ' two-storey bakery with an open front of bread shelves under a tiled lean-to, baskets of loaves and a domed oven beside, hipped clay roof' };
}

// Whitewashed cube on a stone platform: terrace with a pierced parapet, set-back upper room, pergola.
function terraceCube(B, s, r, q) {
  paint(s, r, 'white');
  const w = 5.6 * B.plan.width, d = 5.0 * B.plan.depth, g = FH + .3, uw = w * .6, ud = d * .62, ux = -w / 2 + uw / 2, uz = -d / 2 + ud / 2, th = .45;
  patio(B, w, d + 1.5, q);
  terrace(B, 0, d / 2 + .75, w, 1.5, th, q, { sx: w * .12 });
  gWall(B, w, d, 0, g, s, q, {
    front: [{ kind: 'door', arch: true, x: w * .12, y: th + .02, w: 1.0, h: 2.2, lamp: true }, { kind: 'win', x: -w * .28, y: 1.25, w: .85, h: 1.1 }],
    right: row(d, [1.2], { n: 1 }), left: row(d, [1.2], { n: 1 }), back: row(w, [1.2], { n: 2 })
  });
  const top = gFlat(B, w, d, g, s, q, { parapet: .5, pierced: ['front', 'right'] });
  gWall(B, uw, ud, top - .03, top + 2.5, s, q, {
    front: [{ kind: 'door', x: uw * .22, y: top + .05, w: .85, h: 1.95 }, { kind: 'win', x: -uw * .25, y: top + .9, w: .7, h: 1.0 }],
    right: row(ud, [top + .9], { n: 1 }), left: row(ud, [top + .9], { n: 1, kind: 'small', w: .5, h: .6 })
  }, { x: ux, z: uz });
  B.push(ux, 0, uz); gFlat(B, uw, ud, top + 2.5, s, q, { parapet: .3 }); gChimney(B, -uw * .3, -ud * .25, top + 2.6, 1.1, s.wall); B.pop();
  const pw = w - uw - .5;
  pergola(B, w / 2 - pw / 2 - .3, -d * .05, pw, d * .62, top, 2.1, q, { cloth: r() < .35 });
  for (const [x, z] of [[-w * .2, d / 2 - .55], [w * .05, d / 2 - .55], [w / 2 - .55, d / 2 - .55]]) planter(B, x, top, z, .55, q);
  jar(B, -w / 2 + .5, th, d / 2 + 1.0, .65, q); planter(B, w / 2 - .5, th, d / 2 + 1.0, .6, q);
  return { width: w, depth: d + 1.5, floors: 2, feature: 'whitewashed cube on a stone platform with a pierced-parapet roof terrace, a set-back upper room and a pergola' };
}

// Three stacked whitewashed blocks climbing back: terraces, stairs, a tiled canopy and a small tiled roof on top.
function cascadeHouse(B, s, r, q) {
  paint(s, r, 'white');
  const w = 6.2 * B.plan.width, d = 5.4 * B.plan.depth, g = FH;
  const w2 = w * .62, d2 = d * .65, x2 = -w / 2 + w2 / 2, z2 = -d / 2 + d2 / 2;
  const w3 = w2 * .62, d3 = d2 * .62, x3 = x2 - w2 / 2 + w3 / 2 + .15, z3 = z2 - d2 / 2 + d3 / 2 + .1;
  patio(B, w + 1.2, d, q);
  gWall(B, w, d, 0, g, s, q, {
    front: [{ kind: 'door', arch: true, x: -w * .08, y: .14, w: 1.0, h: 2.15 }, { kind: 'small', x: -w * .34, y: 1.3, w: .5, h: .6 }, { kind: 'win', x: w * .26, y: G, w: .75, h: 1.0 }],
    left: row(d, [1.1], { n: 1 }), right: row(d, [1.1], { n: 1, kind: 'small', w: .5, h: .6 }), back: row(w, [1.1], { n: 2 })
  });
  const t1 = gFlat(B, w, d, g, s, q, { parapet: .45, rail: ['front'], none: ['right'] });
  const n1 = Math.ceil(t1 / .22), a0 = -d / 2 + .15, a1 = a0 + n1 * .25;
  B.push(w / 2, 0, 0, Math.PI / 2); gStair(B, a0, a1, t1 - .03, q, s.wall, { landing: Math.min(1.0, d / 2 - a1 - .05) }); B.pop();
  gWall(B, w2, d2, t1 - .03, t1 + g, s, q, {
    front: [{ kind: 'door', x: w2 * .22, y: t1 + .05, w: .85, h: 1.95 }, { kind: 'win', x: -w2 * .22, y: t1 + .9, w: .72, h: 1.0 }],
    right: [{ kind: 'small', x: d2 * .3, y: t1 + 1.3, w: .45, h: .55 }], left: row(d2, [t1 + .9], { n: 1 })
  }, { x: x2, z: z2 });
  B.push(x2, 0, z2 + d2 / 2); canopy(B, w2 * .22, t1 + 2.35, 1.6, .9, { ...s, blue: false }, q, { pitch: .45 }); B.pop();
  B.push(x2, 0, z2); const t2 = gFlat(B, w2, d2, t1 + g, s, q, { parapet: .4, rail: ['front'] }); B.pop();
  const n2 = Math.ceil(g / .22), b0 = -d2 / 2 + .1;
  B.push(x2 + w2 / 2, t1, z2, 0, 0, 0); B.push(0, 0, 0, Math.PI / 2); gStair(B, b0, b0 + n2 * .2, g, q, s.wall, { landing: Math.max(.6, d2 / 2 - (b0 + n2 * .2)), depth: .9 }); B.pop(); B.pop();
  gWall(B, w3, d3, t2 - .03, t2 + 2.3, s, q, { front: [{ kind: 'win', x: 0, y: t2 + .7, w: .7, h: 1.0 }], right: [{ kind: 'small', x: 0, y: t2 + 1.1, w: .45, h: .55 }] }, { x: x3, z: z3 });
  B.push(x3, 0, z3); const peak = gGable(B, w3, d3, t2 + 2.3, .55, s, q, { attic: false, ov: .3 }); gChimney(B, w3 * .25, -d3 * .15, t2 + 2.1, peak - t2 - 1.6, s.wall); B.pop();
  for (const [x, y, z] of [[w / 2 - .5, t1, d / 2 - .5], [w * .05, t1, d / 2 - .5], [x2 + w2 / 2 - .4, t2, z2 + d2 / 2 - .4], [w * .3, t1, -d * .1]]) planter(B, x, y, z, .55, q);
  vine(B, w / 2 - .2, .1, d / 2 + .1, 2.2, q);
  jar(B, -w / 2 - .5, 0, d / 2 + .2, .75, q); planter(B, -w * .2, .07, d / 2 + .5, .6, q);
  return { width: w + 1.2, depth: d, floors: 3, feature: 'three whitewashed blocks stepping up and back, with stairs between the roof terraces, blue rails, a tiled door canopy and a small tiled gable on top' };
}

// Two-storey shop: open front with shelves of pots under a blue striped awning, goods outside.
function awningShop(B, s, r, q) {
  const yellow = r() < .6; paint(s, r, yellow ? 'yellow' : 'white');
  const w = 5.0 * B.plan.width, d = 4.4 * B.plan.depth, h = 2 * FH, sx = w * .14, sw = 2.3;
  patio(B, w, d, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: -w * .32, y: .14, w: .85, h: 2.1 }, { kind: 'door', open: true, x: sx, y: .14, w: sw, h: 2.15 }, ...row(w, [up(1)], { n: 2 }).map(o => ({ ...o, flowers: true }))],
    right: row(d, [G, up(1)], { n: 1 }), left: row(d, [up(1)], { n: 1 }), back: row(w, [G, up(1)], { n: 2 })
  });
  B.push(0, 0, d / 2);
  for (const [i, yy] of [.75, 1.3, 1.85].entries()) {
    rounded(B, sx, yy, .14, sw - .1, .06, .26, '#8a6440', 'wood');
    for (let k = 0; k < 5; k++) jar(B, sx - sw / 2 + .3 + k * (sw - .5) / 4, yy + .03, .14, .24 + ((k + i) % 3) * .05, q);
  }
  awning(B, sx, 2.75, .1, sw + .8, s, q);
  lantern(B, -w * .32 - .8, 2.3, 0, .8);
  B.pop();
  gFlat(B, w, d, h, s, q, { parapet: .4 });
  gChimney(B, -w * .3, -d * .25, h + .1, 1.2, s.wall);
  rounded(B, sx + .2, .4, d / 2 + 1.45, 1.6, .8, .55, '#8a6440', 'wood');
  for (let i = 0; i < 3; i++) basket(B, sx - .3 + i * .5, .8, d / 2 + 1.45, .85, q);
  for (const [x, z, sz] of [[sx - 1.4, d / 2 + .9, .8], [w / 2 + .5, d / 2 + .3, .9], [w / 2 + .4, d / 2 + 1.1, .6]]) jar(B, x, 0, z, sz, q);
  crate(B, -w / 2 - .55, .05, d / 2 + .3, .7);
  return { width: w, depth: d, floors: 2, feature: (yellow ? 'yellow' : 'white') + ' two-storey shop with an open front of shelved pots under a blue striped awning, baskets of fruit and jars outside' };
}

export const GREEK_B = { boatgarage: boatGarage, pinkbakery: pinkBakery, terracecube: terraceCube, cascadehouse: cascadeHouse, awningshop: awningShop };
