// Greek island family, third sheet (greek-sheet-c): fisherman's house, pottery, Mani tower, school, cistern.
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, crate, lantern, bench } from './details.js';
import { jar, bell } from './cyprus-parts.js';
import { GR_STONE, GR_MORTAR, GR_BLUE, LIME, paint, gGable, gWall, row, gFlat, gChimney, plasterArches, blueDome, terrace, archPlate, band } from './greek-kit.js';
import { boat, basket } from './greek-parts.js';
import { FH, G, up } from './greek-a.js';

const { C, rounded, beam, wallFaces, patio } = K;
const NET = ['#7f8a63', '#6f7a58', '#8a8f6a'];

// Fishing net drying over a rail between two posts, with cork floats (along x at depth z).
function netRail(B, x0, x1, z, h, q) {
  for (const x of [x0, x1]) beam(B, [x, 0, z], [x, h, z], .1, .1, C.timber);
  beam(B, [x0, h, z], [x1, h, z], .07, .07, C.timber);
  const n = Math.round((x1 - x0) / .35);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * (x1 - x0) / n, b = a + (x1 - x0) / n, drop = h - .4 - q() * .5, col = q.pick(NET);
    B.quad([a, h - .02, z + .03], [b, h - .02, z + .03], [b + .02, drop, z + .12], [a + .02, drop + .05, z + .12], col, 'cloth');
    B.quad([a, h - .02, z - .03], [b, h - .02, z - .03], [b, drop + .2, z - .1], [a, drop + .2, z - .1], shade(col, .9), 'cloth');
  }
  for (let x = x0 + .2; x < x1 - .1; x += .32) B.sphere(x, h - .05, z + .06, .06, .06, .06, '#e3a03a', { bucket: 'solid' });
}

// Fisherman's house: whitewashed cube with a blue door, nets drying on a rail and a boat pulled up beside it.
function fisherHouse(B, s, r, q) {
  paint(s, r, 'white');
  const w = 5.0 * B.plan.width, d = 4.2 * B.plan.depth, h = 3.2, side = 1;
  patio(B, w + 3, d, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: -w * .2, y: .25, w: .95, h: 2.1, lamp: true }, { kind: 'win', x: w * .25, y: 1.15, w: .75, h: 1.0 }],
    right: row(d, [1.15], { n: 1 }), left: row(d, [1.15], { n: 1 }), back: row(w, [1.3], { n: 2, kind: 'small', w: .5, h: .6 })
  });
  gFlat(B, w, d, h, s, q, { parapet: .35 });
  gChimney(B, -w * .3, -d * .25, h + .1, 1.3, s.wall);
  boat(B, side * (w / 2 + 1.6), 0, .2, 4.0, q, { band: r.pick(GR_BLUE) });
  netRail(B, -w / 2 - 1.8, -w / 2 - .4, d * .25, 1.9, q);
  for (let i = 0; i < 2; i++) basket(B, -w * .05 + i * .55, 0, d / 2 + .8, 1.1, q, ['#9aa7ad', '#b3bdc0', '#c98c6a']);
  crate(B, w * .2, 0, d / 2 + .9, .7);
  for (let i = 0; i < 2; i++) beam(B, [w / 2 + .05 + i * .2, 0, -d * .3], [w / 2 + .15 + i * .2, 2.4, -d * .3 + .1], .07, .05, C.wood, 'wood');
  planter(B, -w * .38, .07, d / 2 + .5, .6, q);
  return { width: w + 4, depth: d, floors: 1, feature: 'whitewashed fisherman\'s house with a blue door, fishing nets with cork floats drying on a rail and a painted boat pulled up beside it' };
}

// Painted plate on a wall (face-local): white disc with a blue rim and a simple flower.
function plate(B, x, y, r, q) {
  B.cyl(x, y, .01, r, .04, '#f4efe2', 12, { rx: Math.PI / 2, bucket: 'tile' });
  B.add(P.torus, x, y, .05, r * 1.8, r * 1.8, 1, q.pick(GR_BLUE), 0, 0, 0, 'tile');
  B.cyl(x, y, .03, r * .32, .04, q.pick(['#d4523a', '#e8a03a', '#2f63a8']), 8, { rx: Math.PI / 2, bucket: 'tile' });
}

// Pottery workshop: whitewashed house with a tiled roof, shelves of pots, painted plates and a dome kiln.
function kilnWorkshop(B, s, r, q) {
  paint(s, r, r() < .6 ? 'white' : 'cream');
  const w = 5.4 * B.plan.width, d = 4.2 * B.plan.depth, h = 3.0, ox = -w * .12, ow = 2.2;
  patio(B, w + 2.4, d, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'gap', x: ox, w: ow + .3, y0: 0, y1: 2.5 }, { kind: 'door', x: w * .3, y: .2, w: .9, h: 2.05 }],
    right: row(d, [1.15], { n: 1 }), left: row(d, [1.15], { n: 1 }), back: row(w, [1.15], { n: 2 })
  });
  B.push(0, 0, d / 2);
  B.box(ox, 1.25, .01, ow, 2.1, .04, '#3a3128', { bucket: 'solid' });
  band(B, ox, .2, ow, 2.1, false, q);
  for (const yy of [.6, 1.25, 1.9]) { rounded(B, ox, yy, .12, ow - .1, .06, .24, C.wood, 'wood'); for (let i = 0; i < 5; i++) jar(B, ox - ow / 2 + .25 + i * (ow - .5) / 4, yy + .03, .12, .28 + q() * .06, q); }
  for (const [x, y] of [[w * .08, 2.6], [w * .2, 2.45], [w * .32, 2.65], [-w * .38, 1.6], [-w * .38, 2.3]]) plate(B, x, y, .2, q);
  B.pop();
  gGable(B, w, d, h, .55, s, q, { ov: .3 });
  // whitewashed dome kiln with a glowing mouth on the free side
  const kx = w / 2 + 1.2, kr = .95;
  B.push(kx, 0, d * .05);
  rounded(B, 0, .3, 0, kr * 2.3, .6, kr * 2.3, s.wall, 'render');
  B.add(P.dome, 0, .58, 0, kr * 2, kr * 1.8, kr * 2, s.wall, 0, 0, 0, 'render');
  B.push(0, .6, kr * .9); archPlate(B, 0, 0, .55, .55, .05, '#2a1d14'); B.box(0, .1, .08, .4, .12, .04, '#e0773a', { bucket: 'glassLit' }); B.glow(0, .2, .2, .5, '#ff9c4a'); B.pop();
  B.cyl(-kr * .3, .58 + kr * .85, -kr * .3, .1, .45, s.wall, 8, { bucket: 'render' });
  B.pop();
  for (let i = 0; i < 4; i++) jar(B, -w / 2 - .5 + (i % 2) * .5, 0, d / 2 + .3 - Math.floor(i / 2) * .6, .55 + q() * .25, q);
  rounded(B, kx, .1, d / 2 + .9, 1.2, .2, .5, C.wood, 'wood');
  return { width: w + 2.6, depth: d, floors: 1, feature: 'whitewashed pottery workshop with an open front of shelved pots, painted plates on the wall, a tiled roof and a white dome kiln glowing beside it' };
}

// Mani tower house: tall square pale stone tower with small windows, a low stone annex with a tiled roof.
function maniTower(B, s, r, q) {
  paint(s, r, 'white'); s.door = r.pick(['#7b5636', '#2f63a8']); s.shutter = s.door;
  const tw = 3.6 * B.plan.width, th = 8.6 + r() * 1.2, aw = 4.0, ad = 3.4 * B.plan.depth;
  patio(B, tw + aw, tw, q);
  const small = (y, x = 0) => ({ kind: 'small', x, y, w: .45, h: .6 });
  gWall(B, tw, tw, 0, th, s, q, { front: [{ kind: 'door', arch: true, x: 0, y: .2, w: .95, h: 2.1 }, small(3.6), small(5.8), small(7.6)], right: [small(4.2), small(6.8)], left: [small(3.0), small(6.0)], back: [small(4.8), small(7.4)] }, { stone: true });
  // machicolation box over the door on stone corbels
  B.push(0, 0, tw / 2);
  for (const sx of [-.4, 0, .4]) rounded(B, sx, th - 1.25, .3, .16, .4, .6, GR_STONE[2], 'stone');
  rounded(B, 0, th - .8, .45, 1.2, .7, .55, GR_MORTAR, 'stone');
  B.pop();
  rounded(B, 0, th + .05, 0, tw + .2, .14, tw + .2, GR_STONE[2], 'stone');
  for (const F of wallFaces(tw, tw)) { B.push(F.x, 0, F.z, F.ry); rounded(B, 0, th + .45, -.15, F.len + .1, .7, .3, GR_MORTAR, 'stone'); for (let i = 0; i < 3; i++) rounded(B, -F.len / 2 + .5 + i * (F.len - 1) / 2, th + .95, -.15, .5, .35, .3, GR_STONE[i % 3], 'stone'); B.pop(); }
  // low annex beside
  const ax = tw / 2 + aw / 2 - .05;
  gWall(B, aw, ad, 0, 2.8, s, q, { front: [{ kind: 'door', x: -aw * .15, y: .15, w: .9, h: 2.0 }, small(1.4, aw * .28)], right: [small(1.4)] }, { stone: true, x: ax, z: -(tw - ad) / 2 });
  B.push(ax, 0, -(tw - ad) / 2); gGable(B, aw, ad, 2.8, .5, s, q, { ov: .25 }); B.pop();
  jar(B, ax + aw * .3, 0, ad / 2 - (tw - ad) / 2 + .5, .7, q);
  return { width: tw + aw, depth: tw, floors: 3, wall: 'pale stone', feature: 'tall square Mani stone tower house with small windows, an arched door under a stone machicolation box, a flat roof with a low wall, and a low stone annex with a tiled roof' };
}

// Island school: long whitewashed house, blue door and windows, a bell hanging in a little arch on the roof.
function islandSchool(B, s, r, q) {
  paint(s, r, 'white');
  const w = 7.4 * B.plan.width, d = 4.4 * B.plan.depth, h = 3.4, yard = 2.0;
  patio(B, w, d + yard, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [...row(w, [1.15], { n: 4, w: .85, h: 1.15 }).filter((o, i) => i !== 1), { kind: 'door', arch: true, x: -w / 8, y: .25, w: 1.0, h: 2.25 }],
    back: row(w, [1.15], { n: 4, w: .85, h: 1.15 }), left: row(d, [1.15], { n: 1 }), right: row(d, [1.15], { n: 1 })
  });
  gFlat(B, w, d, h, s, q, { parapet: .3 });
  B.push(-w / 8, h + .1, d / 2 - .3);
  plasterArches(B, 1.4, 2.0, .35, [{ x: 0, w: .7, y0: .35, spring: 1.15 }], s.wall, q);
  bell(B, 0, 1.3, 0, .55);
  rounded(B, 0, 2.05, 0, 1.6, .12, .5, LIME, 'render');
  B.pop();
  const zw = d / 2 + yard;
  for (const [x0, x1] of [[-w / 2, -w / 8 - .8], [-w / 8 + .8, w / 2]]) { rounded(B, (x0 + x1) / 2, .45, zw, x1 - x0, .9, .35, s.wall, 'render'); rounded(B, (x0 + x1) / 2, .93, zw, x1 - x0 + .06, .08, .45, LIME, 'render'); }
  for (const sd of [-1, 1]) { rounded(B, sd * w / 2, .45, d / 2 + yard / 2, .35, .9, yard, s.wall, 'render'); rounded(B, sd * w / 2, .93, d / 2 + yard / 2, .45, .08, yard + .06, LIME, 'render'); }
  bench(B, w * .25, .05, d / 2 + .7, 1.6);
  planter(B, -w * .35, .07, d / 2 + .6, .7, q); planter(B, w * .4, .07, d / 2 + .6, .7, q);
  return { width: w + .4, depth: d + yard, floors: 1, feature: 'long whitewashed island school with blue door and windows, a bell hanging in a little arch on the flat roof and a low white yard wall' };
}

// Fountain and cistern house: whitewashed vaulted cistern on a stone base, arched niche with a spout and basin, steps down to it.
function cisternHouse(B, s, r, q) {
  paint(s, r, 'white');
  const w = 4.6 * B.plan.width, d = 4.0 * B.plan.depth, ph = .9, vh = 2.2, nw = 1.6;
  patio(B, w + 3, d + 1, q);
  terrace(B, 0, 0, w + 2.6, d + 1.2, ph, q, { steps: false });
  // steps down from the terrace on both sides of the niche
  for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const top = ph * (3 - i) / 4; rounded(B, sd * (nw / 2 + .9), top / 2, (d + 1.2) / 2 + .15 + i * .3, 1.2, top, .3, shade(GR_STONE[2], .95 + q() * .07), 'stone'); }
  gWall(B, w, d, ph, ph + vh, s, q, { left: row(d, [ph + 1.0], { n: 1, kind: 'small', w: .45, h: .55 }), back: [] }, { blotch: true });
  B.cyl(w / 2 + .01, ph + vh - .05, 0, .85, w + .02, s.wall, 16, { rz: Math.PI / 2, rz2: d / 2 + .05, bucket: 'render' });
  // niche at ground level in the terrace front, with spout and basin
  B.push(0, 0, (d + 1.2) / 2 + .02);
  archPlate(B, 0, 0, nw, 2.1, .02, '#a99a7c', 'stone');
  band(B, 0, 0, nw, 2.1, true, q, { bw: .2, dz: .1 });
  B.cyl(0, 1.25, .05, .05, .3, '#8a7a55', 8, { rx: Math.PI / 2, bucket: 'metal' });
  beam(B, [0, 1.22, .32], [0, .55, .36], .03, .03, '#9ec4cf', 'glass');
  rounded(B, 0, .25, .45, nw + .4, .5, .8, GR_STONE[2], 'stone');
  B.box(0, .5, .45, nw + .1, .04, .55, '#5d8a98', { bucket: 'glass' });
  B.pop();
  B.push(0, ph, d / 2); archPlate(B, w * .2, 0, .9, 1.9, .02, '#2f63a8', 'wood'); band(B, w * .2, 0, .9, 1.9, true, q); B.pop();
  jar(B, w / 2 + 1.0, ph, -d * .2, .7, q); planter(B, -w / 2 - .8, ph, d * .2, .6, q);
  return { width: w + 3, depth: d + 2, floors: 1, feature: 'whitewashed barrel-vaulted cistern house on a stone terrace, with an arched fountain niche below, a spout pouring into a stone basin and steps down either side' };
}

export const GREEK_D = { fisherhouse: fisherHouse, kilnworkshop: kilnWorkshop, manitower: maniTower, islandschool: islandSchool, cisternhouse: cisternHouse };
