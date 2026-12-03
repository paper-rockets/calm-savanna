// Cyprus village, top row of the reference sheets (cyprus-sheet-a/b.webp).
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, lantern, bench, vine } from './details.js';
import { canopy } from './harbour-kit.js';
import { CY_SHUTTERS, CY_DOORS, TRIM, storey, wins, hipRoof, stoneGable, flatRoof, cyChimney, doorLeaves } from './cyprus-kit.js';
import { arcadeWall, column, gallery, pergola, jar, cypress, cafeSet, tiledDome, drum, belfry, cross, cyStair } from './cyprus-parts.js';

const { C, rounded, beam, balcony, patio } = K;
export const FH = 2.7, G = .95;
export const up = f => f * FH + .9;

// Two-storey stone house with a covered wooden balcony; some have an outside stair.
function stoneBalcony(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = r.pick(CY_DOORS);
  const w = 5.4 * B.plan.width, d = 4.8 * B.plan.depth, h = 2 * FH + .4, stair = r() < .5;
  const bx = w * .1, bw = 2.8, ld = -d * .3;
  patio(B, w, d, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: -w * .26, y: .16, w: 1.0, h: 2.15, lamp: true }, { kind: 'win', x: w * .27, y: G, w: .8, h: 1.15 },
      { kind: 'door', arch: false, x: bx - .55, y: FH + .12, w: .9, h: 1.85, col: s.door }, { kind: 'win', x: bx + .7, y: up(1), w: .75, h: 1.1 },
      { kind: 'win', x: -w * .36, y: up(1), w: .75, h: 1.1 }],
    right: wins(d, [G, up(1)]), back: wins(w, [G, up(1)]),
    left: stair ? [{ kind: 'door', arch: false, x: ld, y: FH + .12, w: .85, h: 1.85 }, { kind: 'small', x: d * .2, y: up(1) + .2, w: .5, h: .6 }] : wins(d, [G, up(1)], { n: 1 })
  });
  B.push(0, 0, d / 2 + .1);
  balcony(B, bx, FH + .06, 0, bw, q);
  const cy = FH + 2.45;
  for (const sd of [-1, 1]) rounded(B, bx + sd * (bw / 2 - .05), (FH + .1 + cy - .5) / 2, .85, .12, cy - .5 - FH - .1, .12, C.timber, 'wood');
  B.pop();
  canopy(B, bx, cy, bw + .3, 1.05, { ...s, wall: TRIM }, q, { brackets: false });
  if (stair) { B.push(-w / 2, 0, 0, -Math.PI / 2); cyStairTo(B, d, ld, FH + .1, q); B.pop(); }
  const peak = stoneGable(B, w, d, h, .62, s, q);
  cyChimney(B, -w * .3, -d * .15, h - .1, peak - h + .9, q);
  planter(B, w / 2 + .5, .07, d / 2 + .6, .7, q); jar(B, -w / 2 - .5, 0, d / 2 + .3, .8, q);
  return { width: w, depth: d, floors: 2, feature: 'honey stone house with a covered wooden flower balcony, blue shutters' + (stair ? ' and an outside stone stair' : '') };
}
// Outside stair up a side face to a door at x=ld (face-local, the face's +x is the front).
function cyStairTo(B, len, ld, y1, q) {
  const n = Math.ceil(y1 / .22), x1 = ld + .7, x0 = Math.min(len / 2 - .2, x1 + n * .25);
  cyStair(B, x0, x1, y1, q);
}

// Arched gateway in a courtyard wall, house behind, roof terrace with pergola and a cypress.
function courtyardHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.green); s.door = r.pick(CY_DOORS);
  const w = 6.6 * B.plan.width, d = 4.4 * B.plan.depth, yard = 1.6, hw = w * .55, ww = w - hw, z0 = -yard / 2, gw = 2.0;
  patio(B, w, d + yard, q);
  storey(B, hw, d, 0, 2 * FH, s, q, {
    front: wins(hw, [up(1)], { n: 2 }), left: wins(d, [G, up(1)], { n: 1 }), back: wins(hw, [G, up(1)], { n: 2 }), right: [{ kind: 'win', x: -d * .2, y: up(1), w: .7, h: 1.0 }]
  }, { x: -w / 2 + hw / 2, z: z0 });
  B.push(-w / 2 + hw / 2, 0, z0); const peak = hipRoof(B, hw, d, 2 * FH, .6, s, q); cyChimney(B, -hw * .25, -d * .2, 2 * FH - .1, peak - 2 * FH + .7, q); B.pop();
  storey(B, ww, d, 0, FH + .3, s, q, { back: wins(ww, [G], { n: 1 }), right: wins(d, [G], { n: 1 }), front: [{ kind: 'door', arch: false, x: 0, y: .14, w: .9, h: 2.0 }] }, { x: w / 2 - ww / 2, z: z0 });
  B.push(w / 2 - ww / 2, 0, z0);
  flatRoof(B, ww, d, FH + .3, q, { parapet: .55 });
  pergola(B, 0, d * .1, ww - .7, d * .6, FH + .34, 2.0, q, { cloth: r() < .4 });
  for (let i = 0; i < 3; i++) jar(B, -ww / 2 + .5 + i * .45, FH + .34, -d / 2 + .5, .55, q);
  planter(B, ww / 2 - .5, FH + .34, d / 2 - .5, .6, q);
  B.pop();
  B.push(0, 0, d / 2 + yard / 2 - .28);
  const gx = w * .18, spring = 2.0;
  arcadeWall(B, w, 3.0, .55, [{ x: gx, w: gw, spring }], q);
  doorLeaves(B, gx, 0, gw, spring + gw / 2, s.door, q, true);
  for (let i = 0; i < Math.ceil(w / .6); i++) rounded(B, -w / 2 + (i + .5) * w / Math.ceil(w / .6), 3.08, 0, w / Math.ceil(w / .6) - .04, .18, .66, shade(TRIM, .95 + q() * .08), 'stone');
  planter(B, -w * .3, 3.17, 0, .6, q); planter(B, w * .42, 3.17, 0, .55, q);
  vine(B, -w * .1, .2, .3, 2.6, q);
  lantern(B, gx + gw / 2 + .55, 2.2, .3, .8);
  B.pop();
  for (const sd of [-1, 1]) { B.push(sd * (w / 2 - .25), 0, d / 2 - yard / 2 + yard / 2, Math.PI / 2); arcadeWall(B, yard, 2.6, .5, [], q); B.pop(); }
  cypress(B, w / 2 - .4, z0 - d / 2 - .7, 6.8, q);
  jar(B, -w / 2 - .5, 0, d / 2 + yard / 2 + .4, .85, q);
  return { width: w, depth: d + yard, floors: 2, feature: 'stone courtyard house behind a wall with an arched wooden gate, roof terrace with a pergola and jars, cypress tree' };
}

// Two-storey house over an open arcade of stone arches and columns, gallery above, hipped roof.
function loggiaHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = r.pick(CY_DOORS);
  const w = 7.4 * B.plan.width, d = 5.6 * B.plan.depth, ld = 1.8, g = 3.0, h = g + FH, n = w > 7.6 ? 4 : 3, aw = (w - .6 * (n + 1)) / n;
  patio(B, w, d, q);
  storey(B, w, d - ld, 0, g, s, q, {
    front: [{ kind: 'door', x: 0, y: .12, w: 1.05, h: 2.2 }, { kind: 'win', x: -w * .3, y: G, w: .85, h: 1.2 }, { kind: 'win', x: w * .3, y: G, w: .85, h: 1.2 }],
    right: wins(d - ld, [G], { n: 1 }), left: wins(d - ld, [G], { n: 1 }), back: wins(w, [G])
  }, { z: -ld / 2 });
  const arches = Array.from({ length: n }, (_, i) => ({ x: -w / 2 + .6 + aw / 2 + i * (aw + .6), w: aw, spring: g - aw / 2 - .45 }));
  B.push(0, 0, d / 2 - .27); arcadeWall(B, w, g, .54, arches, q);
  for (let i = 1; i < n; i++) column(B, -w / 2 + i * (aw + .6) + .3, .45, g - .45, .17, q);
  B.pop();
  for (const sd of [-1, 1]) { B.push(sd * (w / 2 - .27), 0, d / 2 - ld / 2 - .27, Math.PI / 2); arcadeWall(B, ld - .02, g, .54, [], q); B.pop(); }
  rounded(B, 0, g + .02, 0, w + .2, .16, d + .2, TRIM, 'stone');
  storey(B, w, d, g + .1, h, s, q, {
    front: Array.from({ length: n }, (_, i) => i === (n - 1) / 2 || (n === 4 && i === 1) ? { kind: 'door', arch: false, x: arches[i].x, y: g + .22, w: .9, h: 1.95 } : { kind: 'win', x: arches[i].x, y: g + .95, w: .8, h: 1.15 }),
    right: wins(d, [g + .95]), left: wins(d, [g + .95]), back: wins(w, [g + .95])
  });
  B.push(0, 0, d / 2 + .11); gallery(B, w - .5, .9, g + .16, q, { ground: false }); B.pop();
  hipRoof(B, w, d, h, .55, s, q, { ov: .6 });
  for (const [x, z] of [[-w * .38, d / 2 - .8], [w * .15, d / 2 - 1.1]]) planter(B, x, .07, z, .65, q);
  jar(B, w / 2 + .6, 0, d / 2 + .3, .9, q);
  return { width: w, depth: d, floors: 2, feature: 'two-storey stone house over an open arcade of arches and columns, wooden gallery above, hipped clay roof' };
}

// Cross-shaped church: dome on a drum over the crossing, square belfry tower with a little dome.
function domeChurch(B, s, r, q) {
  s.door = r.pick(['#8a6440', '#7b5636']); s.shutter = CY_SHUTTERS.blue[0];
  const w = 4.6 * B.plan.width, d = 7.0 * B.plan.depth, h = 3.8, tw = w + 3.2, td = 2.6, th = 3.3, tz = -d * .1;
  patio(B, tw, d, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: 0, y: .2, w: 1.3, h: 2.5, lamp: true }],
    left: [{ kind: 'archwin', x: d * .32, y: 1.3, w: .55, h: 1.4 }, { kind: 'archwin', x: -d * .36, y: 1.3, w: .55, h: 1.4 }],
    right: [{ kind: 'archwin', x: d * .32, y: 1.3, w: .55, h: 1.4 }, { kind: 'archwin', x: -d * .36, y: 1.3, w: .55, h: 1.4 }],
    back: [{ kind: 'archwin', x: 0, y: 1.4, w: .6, h: 1.5 }]
  });
  const arm = [{ kind: 'archwin', x: -(w / 2 + .8), y: 1.2, w: .5, h: 1.2 }, { kind: 'archwin', x: w / 2 + .8, y: 1.2, w: .5, h: 1.2 }];
  storey(B, tw, td, 0, th, s, q, { front: arm, back: arm, left: [{ kind: 'archwin', x: 0, y: 1.2, w: .55, h: 1.3 }], right: [{ kind: 'archwin', x: 0, y: 1.2, w: .55, h: 1.3 }] }, { z: tz });
  const peak = stoneGable(B, w, d, h, .7, s, q, { frontGable: true, gaps: { front: [{ x: 0, w: 1.0, y0: h + .05, y1: h + 1.0 }] } });
  B.push(0, 0, tz); stoneGable(B, tw, td, th, .7, s, q); B.pop();
  B.push(0, 0, d / 2 + .05);
  B.cyl(0, h + .52, 0, .34, .1, '#3f6170', 16, { rx: Math.PI / 2, bucket: 'glass' });
  B.add(P.torus, 0, h + .52, .06, .86, .86, 1.6, TRIM, 0, 0, 0, 'stone');
  beam(B, [-.33, h + .52, .07], [.33, h + .52, .07], .04, .04, C.frame); beam(B, [0, h + .19, .07], [0, h + .85, .07], .04, .04, C.frame);
  B.pop();
  cross(B, 0, peak + .05, d / 2 + .2, 1.1);
  drum(B, 0, peak - .55, tz, 1.15, 1.35, q, { windows: 6 });
  tiledDome(B, 0, peak - .55 + 1.37, tz, 1.22, q);
  const tx = w / 2 + 1.0, tzz = -d / 2 + .9, ts = 1.8, tH = 5.4;
  storey(B, ts, ts, 0, tH, s, q, { front: [{ kind: 'small', x: 0, y: 3.6, w: .4, h: .7 }], right: [{ kind: 'small', x: 0, y: 2.0, w: .35, h: .6 }] }, { x: tx, z: tzz });
  rounded(B, tx, tH + .02, tzz, ts + .3, .16, ts + .3, TRIM, 'stone');
  belfry(B, tx, tzz, ts, tH + .1, q);
  bench(B, -w / 2 - .9, .05, d / 2 + .5, 1.6);
  cypress(B, -tw / 2 - .4, -d / 2 + .6, 5.5, q);
  return { width: tw, depth: d, floors: 1, feature: 'cross-shaped honey stone church with a tiled dome on a windowed drum and a square belfry tower' };
}

// Village cafe: shop windows, canvas or reed awning on posts, tables and chairs, hipped roof.
function kafeneio(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = s.shutter;
  const w = 6.2 * B.plan.width, d = 5.0 * B.plan.depth, h = 2 * FH, reed = r() < .5, ad = 2.4;
  patio(B, w, d + 1, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', arch: false, x: -w * .04, y: .12, w: 1.1, h: 2.3 }, { kind: 'win', x: -w * .33, y: .6, w: 1.35, h: 1.6, lit: true }, { kind: 'win', x: w * .3, y: .6, w: 1.35, h: 1.6, lit: true },
      ...wins(w, [up(1)], { n: 3 })],
    right: wins(d, [G, up(1)]), left: wins(d, [G, up(1)], { n: 1 }), back: wins(w, [G, up(1)])
  });
  B.push(0, 0, d / 2 + .1);
  const yw = 3.05, yf = 2.45, aw = w + .3;
  rounded(B, 0, yw, .05, aw, .16, .14, C.timber, 'wood');
  for (const px of [-aw / 2 + .1, 0, aw / 2 - .1]) rounded(B, px, yf / 2, ad, .15, yf, .15, C.timber, 'wood');
  rounded(B, 0, yf, ad, aw + .1, .16, .16, C.timber, 'wood');
  for (const px of [-aw / 2 + .1, aw / 2 - .1]) beam(B, [px, yw - .02, .1], [px, yf + .05, ad], .1, .1, C.timber);
  if (reed) for (let i = 0; i < Math.ceil(aw / .08); i++) { const x = -aw / 2 + (i + .5) * aw / Math.ceil(aw / .08); beam(B, [x, yw + .1, .1], [x, yf + .12, ad + .15], .05, .04, shade('#c9ad74', .88 + q() * .24), 'wood'); }
  else {
    B.quad([-aw / 2, yw + .1, .1], [aw / 2, yw + .1, .1], [aw / 2, yf + .1, ad], [-aw / 2, yf + .1, ad], '#ece0c2', 'cloth');
    for (let i = 0; i < Math.ceil(aw / .4); i++) { const x = -aw / 2 + i * aw / Math.ceil(aw / .4); B.quad([x, yf + .1, ad + .01], [x + aw / Math.ceil(aw / .4), yf + .1, ad + .01], [x + aw / Math.ceil(aw / .4) - .1, yf - .2, ad + .01], [x + .1, yf - .2, ad + .01], '#e3d4b2', 'cloth'); }
  }
  lantern(B, w / 2 - .5, 2.1, 0, .8);
  B.pop();
  for (const [x, z] of [[-w * .32, d / 2 + 1.4], [w * .28, d / 2 + 1.5], [w / 2 + 1.2, d / 2 + .3]]) cafeSet(B, x, z, q, (q() - .5) * .4);
  const peak = hipRoof(B, w, d, h, .55, s, q);
  cyChimney(B, w * .25, -d * .15, h - .1, peak - h + .5, q);
  planter(B, -w / 2 - .5, .07, d / 2 + .5, .7, q);
  return { width: w, depth: d + ad, floors: 2, feature: 'village kafeneio with blue shutters, a ' + (reed ? 'reed' : 'canvas') + ' awning on timber posts, cafe tables and a hipped clay roof' };
}

export const CYPRUS_A = { stonebalcony: stoneBalcony, courtyardhouse: courtyardHouse, loggiahouse: loggiaHouse, domechurch: domeChurch, kafeneio };
