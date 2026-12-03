// Cyprus village, middle row of the reference sheets.
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, crate, bench, lantern } from './details.js';
import { canopy, hoist } from './harbour-kit.js';
import { CY_SHUTTERS, CY_PLASTER, CY_DOORS, TRIM, storey, wins, hipRoof, stoneGable, flatRoof, cyChimney } from './cyprus-kit.js';
import { arcadeWall, gallery, pergola, jar, olivePress, breadOven, cyStair } from './cyprus-parts.js';
import { FH, G, up } from './cyprus-a.js';

const { C, rounded, beam, patio } = K;

// Plastered cube (cream or pink) with an outside stair to a roof terrace, pergola and jars.
function roofTerrace(B, s, r, q) {
  const pink = r() < .5, wall = r.pick(pink ? CY_PLASTER.pink : CY_PLASTER.cream);
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = s.shutter;
  const w = 5.2 * B.plan.width, d = 4.8 * B.plan.depth, h = 3.4;
  patio(B, w, d, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', arch: false, x: w * .08, y: .12, w: .95, h: 2.15 }, { kind: 'win', x: w * .33, y: 1.0, w: .7, h: 1.0 }, { kind: 'small', x: -w * .12, y: 2.3, w: .45, h: .5 }],
    right: wins(d, [1.0], { n: 1 }), back: wins(w, [1.0], { n: 2 }), left: [{ kind: 'small', x: -d * .3, y: 1.4, w: .45, h: .55 }]
  }, { plaster: wall });
  flatRoof(B, w, d, h, q, { parapet: .5, plaster: wall, rail: ['right', 'back'].filter(() => r() < .6) });
  pergola(B, -w * .18, d * .12, w * .5, d * .55, h + .04, 2.0, q, { cloth: pink });
  for (let i = 0; i < 3; i++) jar(B, w * .15 + i * .45, h + .04, -d / 2 + .55, .6, q);
  planter(B, w / 2 - .55, h + .04, d / 2 - .55, .6, q);
  B.push(-w / 2, 0, 0, -Math.PI / 2); cyStair(B, d / 2 - .15, -d / 2 + 1.0, h, q, { landing: .9 }); B.pop();
  cyChimney(B, w * .3, -d * .25, h - .1, 1.4, q);
  jar(B, w / 2 + .5, 0, d / 2 + .4, .85, q); planter(B, w * .3, .07, d / 2 + .6, .6, q);
  return { width: w, depth: d, floors: 1, feature: (pink ? 'pink' : 'cream') + ' plastered house with an outside stone stair up to a roof terrace with a pergola and clay jars' };
}

// Stone house whose upper floor has a wooden gallery on posts, under one big hipped roof.
function verandaHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.green); s.door = r.pick(CY_DOORS);
  const w = 5.8 * B.plan.width, d = 4.6 * B.plan.depth, h = 2 * FH, gd = 1.5;
  patio(B, w, d + gd, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: w * .1, y: .14, w: 1.0, h: 2.1 }, { kind: 'win', x: -w * .3, y: G, w: .8, h: 1.1 }, { kind: 'small', x: w * .36, y: 1.2, w: .5, h: .6 },
      { kind: 'door', arch: false, x: -w * .12, y: FH + .12, w: .9, h: 1.9 }, { kind: 'win', x: w * .25, y: up(1), w: .8, h: 1.1 }],
    right: wins(d, [G, up(1)], { n: 1 }), left: wins(d, [G, up(1)], { n: 1 }), back: wins(w, [G, up(1)])
  });
  const eave = h + .25;
  B.push(0, 0, d / 2 + .1); gallery(B, w + .2, gd - .15, FH + .08, q, { eave }); B.pop();
  B.push(0, 0, gd / 2);
  const peak = hipRoof(B, w + .2, d + gd, h + .1, .5, s, q, { cornice: false, ov: .35 });
  B.pop();
  rounded(B, 0, eave + .05, d / 2 + gd - .05, w + .5, .2, .2, C.timber, 'wood');
  cyChimney(B, -w * .28, -d * .2, h - .1, peak - h + .4, q);
  barrel(B, -w / 2 - .5, .06, d / 2 + .4, .7); planter(B, w / 2 + .5, .07, d / 2 + .9, .7, q);
  return { width: w, depth: d + gd, floors: 2, feature: 'stone house with a wooden upper gallery on posts under one wide hipped clay roof' };
}

// Open-fronted stone shed with a millstone olive mill, screw press and a little lean-to.
function oliveMill(B, s, r, q) {
  const w = 5.6 * B.plan.width, d = 5.0 * B.plan.depth, h = 3.1, t = .5;
  patio(B, w + 1.8, d, q);
  B.push(0, 0, -d / 2 + t / 2); arcadeWall(B, w, h, t, [], q); B.pop();
  for (const sd of [-1, 1]) { B.push(sd * (w / 2 - t / 2), 0, 0, Math.PI / 2); arcadeWall(B, d, h, t, sd < 0 ? [] : [{ x: -d * .15, w: 1.0, spring: 1.6 }], q); B.pop(); }
  for (const sd of [-1, 1]) storey(B, .7, .7, 0, h, s, q, {}, { corners: false, x: sd * (w / 2 - .35), z: d / 2 - .35 });
  rounded(B, 0, h - .14, d / 2 - .3, w, .3, .4, C.timber, 'wood');
  for (const z of [d * .2, -d * .2]) rounded(B, 0, h - .1, z, w - .4, .22, .22, C.timber, 'wood');
  const peak = stoneGable(B, w, d, h, .6, s, q, { frontGable: true });
  for (const z of [d * .2, -d * .2]) for (const sd of [-1, 1]) beam(B, [sd * (w / 2 - .4), h, z], [0, peak - .4, z], .16, .16, C.timber);
  olivePress(B, .6, d * .12, q);
  for (let i = 0; i < 4; i++) jar(B, -w / 2 + .7 + (i % 2) * .5, 0, -d / 2 + .8 + Math.floor(i / 2) * .55, .7, q);
  // lean-to store on the right
  B.push(w / 2 + .9, 0, -d * .1);
  storey(B, 1.8, d * .6, 0, 2.3, s, q, { front: [{ kind: 'door', arch: false, x: 0, y: .1, w: .8, h: 1.75, col: '#8a6440' }] }, { faces: ['front', 'right', 'back'] });
  hipRoof(B, 1.8, d * .6, 2.3, .45, s, q, { ov: .3, cornice: false });
  B.pop();
  crate(B, -w / 2 - .5, .06, d / 2 + .3, .8); barrel(B, w / 2 + .5, .06, d / 2 + .6, .7);
  return { width: w + 1.8, depth: d, floors: 1, feature: 'open-fronted stone olive mill with a millstone in a round basin, a wooden screw press, clay jars and a lean-to store' };
}

// Small stone house with a tall chimney; a tiled lean-to on posts shelters a domed bread oven.
function ovenHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = '#7b5636';
  const w = 4.8 * B.plan.width, d = 4.2 * B.plan.depth, h = 3.3, cx = w * .18, cw = w * .62, cd = 2.2;
  patio(B, w + 1, d + 1, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: -w * .3, y: .14, w: .95, h: 2.1 }, { kind: 'win', x: w * .3, y: 1.0, w: .7, h: .95 }],
    right: wins(d, [1.0], { n: 1 }), back: wins(w, [1.0], { n: 1 }), left: [{ kind: 'small', x: 0, y: 1.4, w: .45, h: .55 }]
  });
  const peak = stoneGable(B, w, d, h, .62, s, q);
  cyChimney(B, w * .3, -d * .05, h - .1, peak - h + 1.6, q);
  B.push(0, 0, d / 2 + .1);
  const y = h - .35;
  canopy(B, cx, y, cw, cd, { ...s, blue: false }, q, { brackets: false, pitch: .4 });
  const fy = y - cd * .8 * .4 - .05;
  for (const sd of [-1, 1]) { rounded(B, cx + sd * (cw / 2 - .1), fy / 2, cd * .82, .15, fy, .15, C.timber, 'wood'); rounded(B, cx + sd * (cw / 2 - .1), .1, cd * .82, .3, .2, .3, TRIM, 'stone'); }
  rounded(B, cx, fy, cd * .82, cw + .1, .16, .16, C.timber, 'wood');
  breadOven(B, cx + .2, 1.0, .75, q);
  bench(B, cx - cw / 2 + .7, .05, .55, 1.1);
  B.pop();
  for (let i = 0; i < 6; i++) rounded(B, w / 2 + .5, .12 + i * .14, -d * .2 + (i % 2) * .1, .9, .12, .5, shade('#8d6a46', .9 + q() * .2), 'wood');
  jar(B, -w / 2 - .5, 0, d / 2 + .5, .8, q);
  return { width: w + 1, depth: d + cd, floors: 1, feature: 'small stone house with a tall chimney and a tiled lean-to on posts over a domed clay bread oven' };
}

// Tall stone store with big blue doors, a hoist with a hanging net and an outside stair.
function storeHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = r.pick(['#4f7fae', '#5a89b6']);
  const w = 5.6 * B.plan.width, d = 5.0 * B.plan.depth, h = 4.9;
  patio(B, w, d, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'cart', arch: false, x: w * .08, y: .12, w: 2.4, h: 2.8 }, { kind: 'small', x: w * .08, y: 3.6, w: .55, h: .65 }],
    right: [{ kind: 'small', x: 0, y: 1.6, w: .5, h: .6 }], back: wins(w, [1.2], { n: 1, kind: 'small' }),
    left: [{ kind: 'door', arch: false, x: -d * .18, y: 2.62, w: .85, h: 1.8, col: s.door }]
  });
  const peak = stoneGable(B, w, d, h, .7, s, q, { frontGable: true });
  B.push(0, 0, d / 2); hoist(B, w * .08, peak - .7, 1.4, q, { net: r() < .6 }); B.pop();
  B.push(-w / 2, 0, 0, -Math.PI / 2); cyStair(B, d / 2 - .15, -d * .18 + .6, 2.5, q, { landing: .9 }); B.pop();
  lantern(B, w * .08 - 1.55, 2.4, d / 2 + .1, .8);
  crate(B, w / 2 + .5, .06, d / 2 + .3, .8); crate(B, w / 2 + .55, .7, d / 2 + .3, .65); barrel(B, -w / 2 + .2, .06, d / 2 + 1.0, .7);
  return { width: w, depth: d, floors: 2, feature: 'tall stone storehouse with wide blue doors, a hoist beam with a hanging net and an outside stair to the loft' };
}

export const CYPRUS_B = { roofterrace: roofTerrace, verandahouse: verandaHouse, olivemill: oliveMill, ovenhouse: ovenHouse, storehouse: storeHouse };
