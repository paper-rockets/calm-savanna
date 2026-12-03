// Greek island family, top row of the reference sheets (greek-sheet-a/b.webp).
import { architectureKit as K } from './building-proof.js';
import { planter, lantern, bench, vine } from './details.js';
import { jar, bell, cross } from './cyprus-parts.js';
import { GR_BLUE, GR_STONE, GR_MORTAR, LIME, paint, gGable, gWall, row, gFlat, gChimney, gStair, gBalcony, blueDome, plasterArches, archPlate, band, gDoor, gOpening, terrace, TAU } from './greek-kit.js';
import { archRing } from './cyprus-kit.js';
import { stoneTower, strawCone, sailWheel, vinePergola, tavernaSet } from './greek-parts.js';

const { patio } = K;
export const FH = 2.7, G = 1.0;
export const up = f => f * FH + .95;

// Whitewashed cube with blue door and shutters, flat roof and chimney; some grow a small upper room.
function cubeHouse(B, s, r, q) {
  paint(s, r, 'white');
  const w = 5.0 * B.plan.width, d = 4.4 * B.plan.depth, h = 3.3, upper = r() < .45;
  patio(B, w, d, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: -w * .04, y: .3, w: .95, h: 2.1, lamp: true }, { kind: 'win', x: -w * .32, y: 1.15, w: .72, h: 1.0 }, { kind: 'win', x: w * .3, y: 1.15, w: .72, h: 1.0 }],
    right: row(d, [1.15], { n: 1 }), left: row(d, [1.15], { n: 1 }), back: row(w, [1.3], { n: 2, kind: 'small', w: .5, h: .6 })
  });
  const top = gFlat(B, w, d, h, s, q, { parapet: .35, rail: upper ? ['front'] : [] });
  if (upper) {
    const uw = w * .5, ud = d * .55;
    gWall(B, uw, ud, top - .03, top + 2.4, s, q, { front: [{ kind: 'door', x: -uw * .18, y: top + .05, w: .85, h: 1.95 }, { kind: 'small', x: uw * .28, y: top + 1.0, w: .5, h: .6 }], right: row(ud, [top + .9], { n: 1 }) }, { x: w * .2, z: -d * .2 });
    B.push(w * .2, 0, -d * .2); gFlat(B, uw, ud, top + 2.4, s, q, { parapet: .25 }); B.pop();
    planter(B, -w * .1, top, d / 2 - .5, .6, q);
  }
  gChimney(B, -w * .32, -d * .25, h + .1, 1.4, s.wall);
  planter(B, -w * .18, .07, d / 2 + .55, .65, q); planter(B, w / 2 + .45, .07, d / 2 + .3, .6, q);
  if (r() < .6) jar(B, -w / 2 - .45, 0, d / 2 + .2, .75, q);
  return { width: w, depth: d, floors: upper ? 2 : 1, feature: 'whitewashed cube house with a stone plinth, blue door and shutters, flat roof and chimney' + (upper ? ', small upper room behind a railed terrace' : '') };
}

// Two storeys, outside stair up the side to the upper door, blue balcony along the front.
function stairBalcony(B, s, r, q) {
  const yellow = r() < .45; paint(s, r, yellow ? 'yellow' : 'white');
  const w = 5.4 * B.plan.width, d = 4.6 * B.plan.depth, h = 2 * FH + .3, gable = r() < .5;
  const n = Math.ceil(FH / .22), x0 = -d / 2 + .15, x1 = x0 + n * .25;
  patio(B, w + 1.2, d, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: w * .25, y: .14, w: .95, h: 2.1 }, { kind: 'win', x: -w * .25, y: G, w: .75, h: 1.05 },
      { kind: 'door', x: -w * .18, y: FH + .1, w: .85, h: 1.95 }, { kind: 'win', x: w * .25, y: up(1), w: .75, h: 1.05 }],
    left: [{ kind: 'door', x: x1 + .5, y: FH + .1, w: .8, h: 1.9 }],
    right: row(d, [G, up(1)], { n: 1 }), back: row(w, [G, up(1)], { n: 2 })
  });
  B.push(-w / 2, 0, 0, -Math.PI / 2); gStair(B, x0, x1, FH, q, s.wall, { landing: 1.0 }); planter(B, x1 + .5, FH, .55, .5, q); B.pop();
  B.push(0, 0, d / 2); gBalcony(B, -w * .02, FH + .02, w * .8, 1.0, s, q); B.pop();
  if (gable) {
    const peak = gGable(B, w, d, h, .55, s, q, { attic: false, ov: .35 });
    gChimney(B, w * .3, -d * .2, h - .2, peak - h + .7, s.wall);
  } else {
    gFlat(B, w, d, h, s, q, { parapet: .4 });
    gChimney(B, w * .3, -d * .2, h + .1, 1.2, s.wall);
  }
  vine(B, w / 2 - .25, .1, d / 2 + .15, 2.4, q);
  planter(B, w * .45, .07, d / 2 + 1.3, .65, q); planter(B, -w / 2 - 1.4, .07, d / 2 + .3, .6, q);
  return { width: w + 1.2, depth: d, floors: 2, feature: (yellow ? 'yellow' : 'white') + ' two-storey house with a whitewashed outside stair to the upper door and a blue railed front balcony, ' + (gable ? 'tiled gable roof' : 'flat roof') };
}

// Whitewashed chapel: blue dome on a windowed drum, blue barrel-vaulted porch, bell gable with a bell.
function domeChapel(B, s, r, q) {
  paint(s, r, 'white'); s.door = r.pick(GR_BLUE);
  const domeCol = r.pick(GR_BLUE), w = 4.2 * B.plan.width, d = 5.2 * B.plan.depth, h = 3.5, aw = w * .55, ad = 1.6, ah = 2.7, ax = -w * .2;
  patio(B, w + 1, d + ad, q);
  const side = [{ kind: 'archwin', x: d * .25, y: 1.4, w: .5, h: 1.1 }, { kind: 'archwin', x: -d * .25, y: 1.4, w: .5, h: 1.1 }];
  gWall(B, w, d, 0, h, s, q, { front: [{ kind: 'door', arch: true, x: w * .28, y: .2, w: .95, h: 2.2 }], left: side, right: side, back: [{ kind: 'archwin', x: 0, y: 1.5, w: .5, h: 1.1 }] }, { plinth: .6 });
  gFlat(B, w, d, h, s, q, { parapet: .18 });
  // drum and dome
  const dr = Math.min(w, d) * .34, dy = h + .15, dh = 1.0, dz = -d * .08;
  B.cyl(0, dy - .05, dz, dr, dh + .05, s.wall, 16, { bucket: 'render' });
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4 + TAU / 8;
    B.push(Math.sin(a) * (dr - .01), dy, dz + Math.cos(a) * (dr - .01), a);
    archPlate(B, 0, .22, .3, .58, .02, '#2f5370', 'glass'); band(B, 0, .22, .3, .58, true, q, { bw: .08, dz: .05 });
    B.pop();
  }
  B.cyl(0, dy + dh - .04, dz, dr + .12, .12, LIME, 16, { bucket: 'render' });
  blueDome(B, 0, dy + dh + .1, dz, dr + .05, domeCol);
  // front porch with a blue barrel vault
  gWall(B, aw, ad, 0, ah, s, q, { front: [{ kind: 'archwin', x: 0, y: 1.0, w: .5, h: 1.0 }], left: [{ kind: 'door', arch: true, x: 0, y: .15, w: .8, h: 1.9 }] }, { x: ax, z: d / 2 + ad / 2 - .02, faces: ['front', 'left', 'right'], plinth: .6 });
  B.cyl(ax, ah - .02, d / 2 - .25, aw / 2 + .06, ad + .35, domeCol, 16, { rx: Math.PI / 2, rz2: aw * .3, bucket: 'render' });
  B.cyl(ax, ah - .08, d / 2 + ad + .05, aw / 2 + .1, .1, LIME, 16, { rx: Math.PI / 2, rz2: aw * .32, bucket: 'render' });
  cross(B, ax, ah + aw * .3, d / 2 + ad - .1, .7);
  // bell gable over the front
  B.push(w * .28, h + .1, d / 2 - .2);
  plasterArches(B, 1.5, 2.0, .35, [{ x: 0, w: .75, y0: .35, spring: 1.15 }], s.wall, q);
  bell(B, 0, 1.3, 0, .6);
  K.rounded(B, 0, 2.05, 0, 1.7, .12, .5, LIME, 'render');
  cross(B, 0, 2.1, 0, .8);
  B.pop();
  bench(B, -w / 2 - .9, .05, d / 2 + .4, 1.5);
  planter(B, w / 2 + .5, .07, d / 2 + .5, .6, q);
  return { width: w + 1, depth: d + ad, floors: 1, feature: 'whitewashed chapel with a blue dome on a windowed drum, a blue barrel-vaulted porch and a bell gable with a bell' };
}

// Round stone windmill with a straw cap and a wheel of eight canvas sails.
function cycladicMill(B, s, r, q) {
  paint(s, r, 'white');
  const r0 = 2.0 * B.plan.width, r1 = r0 * .88, h = 5.0 + r() * .6, rad = y => r0 + (r1 - r0) * y / h;
  patio(B, r0 * 2, r0 * 2, q);
  const wins = [[-1.6, 3.3], [Math.PI, 2.2], [0, 3.9]];
  stoneTower(B, r0, r1, h, q, (a, y) => (Math.abs(a) < .34 && y < 2.5) || wins.some(([wa, wy]) => Math.abs(Math.atan2(Math.sin(a - wa), Math.cos(a - wa))) < .2 && Math.abs(y - wy) < .45));
  B.push(0, 0, rad(1) + .02);
  gDoor(B, 0, .14, .9, 1.95, s.door, q, true);
  archRing(B, 0, .14 + 1.95 - .45, .45, .78, .1, q, { n: 9, pal: GR_STONE, key: LIME, soffit: GR_MORTAR, edge: GR_STONE[3], back: -.1 });
  K.rounded(B, 0, .06, .3, 1.3, .14, .6, GR_STONE[2], 'stone');
  B.pop();
  for (const [a, y] of wins) { B.push(Math.sin(a) * rad(y), 0, Math.cos(a) * rad(y), a); gOpening(B, { kind: 'small', x: 0, y: y - .3, w: .4, h: .55 }, s, q, GR_MORTAR, true); B.pop(); }
  B.cyl(0, h - .04, 0, r1 + .14, .18, GR_STONE[2], 16, { bucket: 'stone' });
  strawCone(B, h + .12, r1 + .42, 2.1, q);
  B.push(r1 + .05, h + .55, 0, Math.PI / 2); sailWheel(B, 0, 0, 0, 3.4, q, { turn: TAU / 16 + q() * .3 }); B.pop();
  for (let i = 0; i < 3; i++) K.rounded(B, -r0 - .4 + i * .15, .2 + i * .02, r0 * .4 + i * .6, .7, .4, .5, '#d9c9a2', 'cloth');
  jar(B, r0 * .7, 0, r0 + .4, .7, q);
  return { width: r0 * 2 + 3.8, depth: r0 * 2, floors: 2, feature: 'round pale stone windmill with a blue arched door, straw cap and a wheel of eight canvas sails' };
}

// Taverna: whitewashed house, stone terrace under a vine pergola, blue chairs and tables.
function vineTaverna(B, s, r, q) {
  paint(s, r, 'white');
  const w = 5.4 * B.plan.width, d = 3.8 * B.plan.depth, h = 3.3, pd = 3.0, fz = d / 2 - pd / 2, ty = .3;
  patio(B, w + .6, d + pd, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', arch: true, x: -w * .22, y: ty + .02, w: 1.0, h: 2.15 }, { kind: 'win', x: w * .22, y: 1.25, w: .95, h: 1.05, lit: true }],
    right: row(d, [1.2], { n: 1 }), left: row(d, [1.2], { n: 1 }), back: row(w, [1.2], { n: 2 })
  }, { z: -pd / 2 });
  B.push(0, 0, -pd / 2); gFlat(B, w, d, h, s, q, { parapet: .35 }); gChimney(B, w * .32, -d * .2, h + .1, 1.2, s.wall); B.pop();
  terrace(B, 0, fz + pd / 2, w + .4, pd, ty, q, { sx: w * .25 });
  vinePergola(B, 0, fz + pd / 2, w + .2, pd - .1, ty, 2.55, q);
  B.push(0, ty, 0);
  tavernaSet(B, -w * .27, fz + pd * .62, q, (q() - .5) * .3, s.shutter);
  tavernaSet(B, w * .05, fz + pd * .55, q, (q() - .5) * .3, s.shutter);
  if (w > 5) tavernaSet(B, w * .36, fz + pd * .35, q, (q() - .5) * .3, s.shutter);
  B.pop();
  for (const x of [-w * .3, w * .2]) lantern(B, x, ty + 2.0, fz + pd * .55, .7);
  planter(B, -w / 2 - .1, ty, fz + pd - .3, .6, q); planter(B, w / 2 + .1, ty, fz + pd - .3, .6, q);
  jar(B, -w / 2 - .6, 0, fz - .4, .8, q);
  return { width: w + .6, depth: d + pd, floors: 1, feature: 'whitewashed taverna with a stone terrace under a vine-covered pergola, blue chairs and tables and lanterns' };
}

export const GREEK_A = { cubehouse: cubeHouse, stairbalcony: stairBalcony, domechapel: domeChapel, cycladicmill: cycladicMill, vinetaverna: vineTaverna };
