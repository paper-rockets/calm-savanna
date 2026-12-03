// Greek island family, bottom row of the reference sheets.
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, crate, lantern, bench } from './details.js';
import { porthole } from './harbour-kit.js';
import { hipRoof, stoneGable, cornerStones } from './cyprus-kit.js';
import { arcadeWall, jar, bell } from './cyprus-parts.js';
import { GR_BLUE, GR_STONE, GR_MORTAR, LIME, paint, gWall, row, gChimney, gBalcony, blueDome, plasterArches, finial, terrace } from './greek-kit.js';
import { basket, lattice } from './greek-parts.js';
import { FH } from './greek-a.js';

const { rounded, beam, wallFaces, awning, patio } = K;
const STONE_RING = { pal: GR_STONE, mortar: GR_MORTAR, ring: { key: LIME, soffit: GR_MORTAR, edge: GR_STONE[3] } };

// One open tier of a bell tower: four whitewashed walls with arches, a bell, a cornice slab on top.
function bellTier(B, w, y, h, s, q, bellSize) {
  const aw = w * .45;
  for (const F of wallFaces(w, w)) {
    B.push(F.x, y, F.z, F.ry); B.push(0, 0, -.15);
    plasterArches(B, w + .3, h, .3, [{ x: 0, w: aw, y0: .25, spring: h - .35 - aw / 2 }], s.wall, q);
    B.pop(); B.pop();
  }
  bell(B, 0, y + h - .55, 0, bellSize);
  rounded(B, 0, y + h + .06, 0, w + .5, .14, w + .5, LIME, 'render');
  return y + h + .13;
}

// Whitewashed bell tower in three stepped tiers, two bells, a small blue dome and cross.
function tieredBelfry(B, s, r, q) {
  paint(s, r, 'white');
  const w = 2.8 * B.plan.width, h0 = 3.4, w1 = w - .35, w2 = w1 - .45, domeCol = r.pick(GR_BLUE);
  patio(B, w + 1, w + 1, q);
  terrace(B, 0, w / 2 + .45, w + .6, .9, .3, q);
  gWall(B, w, w, 0, h0, s, q, { front: [{ kind: 'door', arch: true, x: 0, y: .32, w: .9, h: 2.0 }], right: [{ kind: 'small', x: 0, y: 2.0, w: .4, h: .55 }], left: [{ kind: 'small', x: 0, y: 2.0, w: .4, h: .55 }] }, { plinth: .9 });
  rounded(B, 0, h0 + .06, 0, w + .4, .14, w + .4, LIME, 'render');
  const y1 = bellTier(B, w1, h0 + .12, 2.1, s, q, .75);
  const y2 = bellTier(B, w2, y1, 1.8, s, q, .6);
  B.cyl(0, y2, 0, w2 * .45, .3, s.wall, 16, { bucket: 'render' });
  blueDome(B, 0, y2 + .4, 0, w2 * .42, domeCol);
  bench(B, -w / 2 - .9, .05, w / 2 + .1, 1.4);
  planter(B, w / 2 + .5, .07, w / 2 + .4, .6, q); planter(B, -w / 2 - .4, .07, -w / 2 + .3, .55, q);
  return { width: w + 1, depth: w + 1, floors: 3, feature: 'whitewashed bell tower in three stepped tiers with open arches, two bells, a small blue dome and a cross' };
}

// Two-storey neoclassical house: stone quoins and plinth, string course, central balcony with pilasters, hipped roof.
function neoMansion(B, s, r, q) {
  const cream = r() < .6; paint(s, r, cream ? 'cream' : 'white');
  const w = 7.2 * B.plan.width, d = 5.6 * B.plan.depth, f1 = FH + .4, h = 2 * f1 + .2, wy = f1 + 1.0;
  patio(B, w, d, q);
  const side = row(d, [1.1, wy], { n: 2, w: .8, h: 1.3 });
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', arch: true, x: 0, y: .3, w: 1.2, h: 2.5, lamp: true }, { kind: 'win', x: -w * .3, y: 1.1, w: .8, h: 1.3 }, { kind: 'win', x: w * .3, y: 1.1, w: .8, h: 1.3 },
      { kind: 'door', x: -w * .13, y: f1 + .15, w: .8, h: 2.1 }, { kind: 'door', x: w * .13, y: f1 + .15, w: .8, h: 2.1 }, { kind: 'win', x: -w * .37, y: wy, w: .8, h: 1.3 }, { kind: 'win', x: w * .37, y: wy, w: .8, h: 1.3 }],
    right: side, left: side, back: row(w, [1.1, wy], { n: 3, w: .8, h: 1.3 })
  }, { plinth: 1.0, blotch: false });
  cornerStones(B, w, d, 1.0, h, q, GR_STONE);
  rounded(B, 0, f1, 0, w + .22, .16, d + .22, LIME, 'render');
  rounded(B, 0, h - .12, 0, w + .3, .22, d + .3, LIME, 'render');
  B.push(0, 0, d / 2);
  gBalcony(B, 0, f1 + .14, w * .48, .85, s, q, { col: '#2d3f52' });
  for (const x of [-w * .13 - .75, 0, w * .13 + .75]) {
    rounded(B, x, (f1 + .2 + h - .25) / 2, .06, .3, h - .25 - f1 - .2, .12, LIME, 'render');
    rounded(B, x, h - .3, .1, .44, .14, .2, LIME, 'render');
  }
  for (const x of [-w * .3, w * .3]) { rounded(B, x, 1.1 + 1.3 + .3, .08, 1.2, .12, .2, LIME, 'render'); beam(B, [x - .55, 2.75, .1], [x, 2.98, .1], .08, .14, LIME, 'render'); beam(B, [x, 2.98, .1], [x + .55, 2.75, .1], .08, .14, LIME, 'render'); }
  B.pop();
  const peak = hipRoof(B, w, d, h, .5, s, q, { ov: .45 });
  for (const sd of [-1, 1]) gChimney(B, sd * w * .3, -d * .1, h - .1, peak - h + .4, s.wall);
  for (const sd of [-1, 1]) planter(B, sd * 1.2, .07, d / 2 + .6, .7, q);
  return { width: w, depth: d, floors: 2, feature: (cream ? 'cream' : 'white') + ' neoclassical house with stone quoins and plinth, a string course, a central balcony between pilasters and a hipped clay roof' };
}

// Small whitewashed kiosk: two open serving windows with shelves under striped awnings, blue pyramid roof.
function blueKiosk(B, s, r, q) {
  paint(s, r, 'white'); s.blue = true;
  const w = 3.2 * B.plan.width, d = 3.0 * B.plan.depth, h = 3.0;
  patio(B, w, d, q);
  gWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', open: true, x: 0, y: .85, w: 1.7, h: 1.3 }], right: [{ kind: 'door', open: true, x: 0, y: .85, w: 1.2, h: 1.2 }],
    left: [{ kind: 'door', x: 0, y: .14, w: .8, h: 2.0 }], back: [{ kind: 'small', x: 0, y: 1.4, w: .5, h: .6 }]
  }, { plinth: .7 });
  for (const [F, ow] of [[wallFaces(w, d)[0], 1.7], [wallFaces(w, d)[1], 1.2]]) {
    B.push(F.x, 0, F.z, F.ry);
    rounded(B, 0, .88, .18, ow + .3, .1, .4, '#8a6440', 'wood');
    for (const [i, yy] of [1.3, 1.7].entries()) {
      rounded(B, 0, yy, .06, ow - .1, .05, .14, '#8a6440', 'wood');
      for (let k = 0; k < Math.round(ow / .32); k++) jar(B, -ow / 2 + .2 + k * .32, yy + .03, .07, .2 + ((k + i) % 3) * .04, q);
    }
    for (let k = 0; k < 3; k++) jar(B, -ow / 2 + .3 + k * (ow - .6) / 2, .93, .22, .28, q);
    awning(B, 0, h - .25, .05, ow + .6, s, q);
    B.pop();
  }
  const peak = hipRoof(B, w, d, h, .75, s, q, { ov: .4 });
  finial(B, 0, peak, 0, s.shutter);
  basket(B, -w / 2 - .5, 0, d / 2 + .3, 1, q); crate(B, w / 2 + .3, .05, d / 2 + 1.0, .65); planter(B, -w / 2 - .4, .07, -d * .2, .6, q);
  return { width: w, depth: d, floors: 1, feature: 'small whitewashed kiosk with two open serving windows of shelved pots under striped awnings and a blue tiled pyramid roof with a finial' };
}

// Square dovecote tower: stone base, whitewashed upper part with triangle lattice on every face, tiled pyramid roof.
function dovecote(B, s, r, q) {
  paint(s, r, 'white');
  const w = 3.2 * B.plan.width, h = 6.4 + r() * .6, sb = 2.2, uw = w - .1;
  patio(B, w, w, q);
  gWall(B, w, w, 0, sb, s, q, { front: [{ kind: 'door', x: w * .12, y: .14, w: .75, h: 1.8 }], right: [{ kind: 'small', x: 0, y: 1.2, w: .4, h: .5 }] }, { stone: true });
  rounded(B, 0, sb + .02, 0, w + .2, .14, w + .2, LIME, 'render');
  gWall(B, uw, uw, sb + .06, h, s, q, { front: [{ kind: 'small', x: -uw * .25, y: sb + .5, w: .4, h: .5 }], left: [{ kind: 'small', x: uw * .2, y: sb + .7, w: .4, h: .5 }] });
  for (const F of wallFaces(uw, uw)) { B.push(F.x, 0, F.z, F.ry); lattice(B, 0, h - 1.45, 5, 4, uw * .14, .03); rounded(B, 0, h - 2.45, .1, uw * .8, .08, .2, LIME, 'render'); B.pop(); }
  rounded(B, 0, h - .05, 0, uw + .25, .16, uw + .25, LIME, 'render');
  const peak = hipRoof(B, uw, uw, h + .03, .8, s, q, { ov: .35, cornice: false });
  finial(B, 0, peak - .02, 0, '#b8673f');
  for (const [x, z] of [[-uw * .3, uw / 2 + .12], [uw * .2, uw / 2 + .12], [uw / 2 + .12, 0]]) {
    B.sphere(x, h - 2.33, z, .1, .09, .14, '#ece9e2', { bucket: 'solid' });
    B.sphere(x, h - 2.22, z + .1, .06, .06, .06, '#d9d6cf', { bucket: 'solid' });
  }
  planter(B, -w / 2 - .4, .07, w / 2 + .3, .6, q); jar(B, w / 2 + .45, 0, w / 2 + .2, .7, q);
  return { width: w, depth: w, floors: 2, feature: 'square dovecote tower with a stone base, whitewashed upper part with a lattice of triangle openings on every face, doves and a tiled pyramid roof' };
}

// Front-gabled pale stone cellar with two arched bays, blue leaves swung open, barrels and jars inside.
function wineCellar(B, s, r, q) {
  paint(s, r, 'white');
  const w = 6.2 * B.plan.width, d = 5.0 * B.plan.depth, h = 3.4, bay = 1.7, aw = 2.0, ax = w * .24, sp = 1.6;
  patio(B, w, d, q);
  gWall(B, w, d - bay, 0, h, s, q, { back: row(w, [1.6], { n: 1, kind: 'small', w: .5, h: .55 }), left: [{ kind: 'small', x: -.3, y: 1.6, w: .5, h: .55 }] }, { stone: true, z: -bay / 2 });
  for (const sd of [-1, 1]) gWall(B, .5, bay, 0, h, s, q, {}, { stone: true, x: sd * (w / 2 - .25), z: d / 2 - bay / 2, corners: false, faces: [sd < 0 ? 'left' : 'right'] });
  B.push(0, 0, d / 2 - .25); arcadeWall(B, w, h, .5, [{ x: -ax, w: aw, spring: sp }, { x: ax, w: aw, spring: sp }], q, STONE_RING); B.pop();
  B.box(0, h / 2, d / 2 - bay + .02, w - 1, h, .02, '#3e362d', { bucket: 'solid' });
  B.boxB(0, sp + aw / 2 + .05, d / 2 - bay / 2, w - .9, .1, bay - .4, '#4a4036', { bucket: 'solid' });
  for (const sd of [-1, 1]) {
    barrel(B, sd * ax - .45, .04, d / 2 - bay + .55, .78); barrel(B, sd * ax + .45, .04, d / 2 - bay + .55, .78);
    jar(B, sd * ax, 0, d / 2 - .75, .6, q);
    for (const dir of [-1, 1]) {
      const hx = sd * ax + dir * aw / 2, th = 1.15;
      B.push(hx, .05, d / 2 + .03, dir > 0 ? -th : th - Math.PI);
      for (let i = 0; i < 5; i++) rounded(B, (i + .5) * aw / 10, (sp + .5) / 2, 0, aw / 10 - .015, sp + .5, .07, shade(s.door, i % 2 ? 1 : .88), 'wood');
      for (const yy of [.4, sp]) rounded(B, aw / 4, yy, .05, aw / 2 - .1, .1, .03, '#24456f', 'wood');
      B.pop();
    }
  }
  const peak = stoneGable(B, w, d, h, .6, s, q, { frontGable: true, pal: GR_STONE, mortar: GR_MORTAR, gaps: { front: [{ x: 0, w: .9, y0: h + .45, y1: h + 1.35 }] } });
  B.push(0, 0, d / 2 + .05); porthole(B, 0, h + .9, .28, q); B.pop();
  gChimney(B, -w * .28, -d * .2, h - .1, peak - h + .5, GR_STONE[2]);
  lantern(B, 0, 2.5, d / 2 + .05, .8);
  for (const [x, z, sz] of [[-w / 2 - .5, d / 2 + .2, .9], [w / 2 + .5, d / 2 + .3, .75], [w / 2 + .45, d / 2 - .6, .6]]) jar(B, x, 0, z, sz, q);
  planter(B, -w / 2 - .4, .07, d / 2 - .8, .65, q);
  return { width: w, depth: d, floors: 1, feature: 'front-gabled pale stone wine cellar with two arched bays, blue plank leaves swung open, barrels and clay jars, round gable window' };
}

export const GREEK_C = { tieredbelfry: tieredBelfry, neomansion: neoMansion, bluekiosk: blueKiosk, dovecote, winecellar: wineCellar };
