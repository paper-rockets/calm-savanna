// Cyprus village, third sheet (cyprus-sheet-c): watermill, school, lace-maker's house, well house, monastery gate.
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, lantern, bench, vine } from './details.js';
import { canopy } from './harbour-kit.js';
import { CY_SHUTTERS, CY_DOORS, CY_PLASTER, HONEY, MORTAR, TRIM, honeyFace, storey, wins, hipRoof, stoneGable, cyChimney } from './cyprus-kit.js';
import { arcadeWall, jar, cypress, pergola, bell, bellCote, cross, yardWall, CLAY } from './cyprus-parts.js';
import { waterWheel } from './japanese-parts.js';
import { FH, G, up } from './cyprus-a.js';

const { C, rounded, beam, wallFaces, patio } = K;

// Round millstone standing on its edge (axis along x).
function millstone(B, x, z, r, q) {
  B.cyl(x - .14, r, z, r, .28, shade(HONEY[3], .92), 16, { rz: -Math.PI / 2, bucket: 'stone' });
  B.cyl(x + .15, r, z, .12, .02, '#5d5446', 8, { rz: -Math.PI / 2, bucket: 'solid' });
}

// Stone watermill: a wooden wheel on the side, fed by a raised stone chute on arches.
function stoneMill(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.green); s.door = r.pick(CY_DOORS);
  const w = 5.2 * B.plan.width, d = 4.4 * B.plan.depth, h = FH + .7, R = 1.7, side = 1, wx = side * (w / 2 + .45);
  patio(B, w + 3, d, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: -side * w * .15, y: .16, w: 1.05, h: 2.2, lamp: true }, { kind: 'win', x: side * w * .28, y: G + .2, w: .75, h: 1.0 }],
    back: wins(w, [G + .2], { n: 2 }), [side > 0 ? 'left' : 'right']: wins(d, [G + .2], { n: 1 }), [side > 0 ? 'right' : 'left']: [{ kind: 'small', x: d * .28, y: 2.0, w: .5, h: .55 }]
  });
  const peak = hipRoof(B, w, d, h, .62, s, q);
  cyChimney(B, -side * w * .25, -d * .2, h - .1, peak - h + .8, q);
  // wheel turning against the side wall, half sunk into a stone-lined pit of water
  B.push(wx, 0, 0, Math.PI / 2);
  waterWheel(B, 0, R - .35, 0, R, .7, q, { turn: q() * .5 });
  B.pop();
  B.push(wx, 0, 0);
  rounded(B, 0, -.1, 0, 1.2, .2, 2 * R + .8, '#5d8a98', 'glass');
  for (const sz of [-1, 1]) rounded(B, 0, .12, sz * (R + .5), 1.4, .4, .3, q.pick(HONEY), 'stone');
  for (const sx of [-1, 1]) rounded(B, sx * .65, .12, 0, .2, .4, 2 * R + 1, q.pick(HONEY), 'stone');
  B.pop();
  // chute on arches from the back, ending over the top of the wheel
  const cz0 = -d / 2 - 2.6, cz1 = -R * .2, ch = 2 * R - .2;
  B.push(wx, 0, (cz0 + cz1) / 2, Math.PI / 2);
  arcadeWall(B, cz1 - cz0, ch - .25, .7, [{ x: -.9, w: 1.1, spring: ch - 1.2 }, { x: .9, w: 1.1, spring: ch - 1.2 }], q);
  B.pop();
  B.push(wx, 0, 0);
  rounded(B, 0, ch, (cz0 + cz1) / 2, .8, .2, cz1 - cz0, TRIM, 'stone');
  for (const sx of [-1, 1]) rounded(B, sx * .36, ch + .15, (cz0 + cz1) / 2, .1, .3, cz1 - cz0, q.pick(HONEY), 'stone');
  rounded(B, 0, ch + .12, (cz0 + cz1) / 2 + .2, .55, .04, cz1 - cz0 - .4, '#5d8a98', 'glass');
  beam(B, [0, ch + .05, cz1 + .05], [0, R * 1.6, cz1 + .45], .3, .05, '#9ec4cf', 'glass');
  B.pop();
  millstone(B, -side * (w / 2 + .5), d / 2 + .4, .55, q);
  for (let i = 0; i < 3; i++) rounded(B, -side * w * .35 + i * .45, .25, d / 2 + .7, .4, .5, .35, '#e2d4b2', 'cloth', (q() - .5) * .2);
  return { width: w + 3, depth: d + 2.6, floors: 1, feature: 'honey stone watermill with a wooden water wheel on its side, fed by a raised stone chute on arches, and a millstone by the door' };
}

// Village school: long stone hall with tall arched windows, a bell cote on the roof and a stone yard wall.
function villageSchool(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = r.pick(CY_DOORS);
  const w = 7.6 * B.plan.width, d = 4.6 * B.plan.depth, h = FH + 1.0, yard = 2.2;
  patio(B, w, d + yard, q);
  const tall = n => wins(w, [.95], { n, kind: 'archwin', w: .75, h: 1.9 });
  storey(B, w, d, 0, h, s, q, {
    front: [...tall(4).filter((o, i) => i !== 1), { kind: 'door', x: -w / 8, y: .16, w: 1.1, h: 2.3 }],
    back: tall(4), left: wins(d, [.95], { n: 1, kind: 'archwin', w: .75, h: 1.9 }), right: wins(d, [.95], { n: 1, kind: 'archwin', w: .75, h: 1.9 })
  });
  const peak = hipRoof(B, w, d, h, .55, s, q);
  B.push(0, 0, d / 2 - .2);
  bellCote(B, -w / 8, h + .1, 0, 1.4, q);
  bell(B, -w / 8, h + 1.1, 0, .55);
  cross(B, -w / 8, h + 2.5, 0, .7);
  B.pop();
  canopy(B, -w / 8, 2.75, 1.9, .8, s, q);
  const zw = d / 2 + yard;
  yardWall(B, -w / 2 + (w / 2 - 1.2) / 2 - .2, zw, w / 2 - 1.2, 1.0, q);
  yardWall(B, w / 2 - (w / 2 - .6) / 2 + .2, zw, w / 2 - .6, 1.0, q);
  for (const sd of [-1, 1]) yardWall(B, sd * (w / 2 + .2), d / 2 + yard / 2, yard, 1.0, q, Math.PI / 2);
  bench(B, w * .25, .05, d / 2 + .7, 1.6);
  cypress(B, -w / 2 - .9, -d * .2, 5.5, q);
  return { width: w + 1, depth: d + yard, floors: 1, feature: 'long honey stone village school with tall arched windows, a bell cote with a bell on the roof and a low stone yard wall' };
}

// Simple wooden loom with warp threads and a half-made cloth (along x).
function loom(B, x, z, q) {
  B.push(x, 0, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rounded(B, sx * .6, .65, sz * .45, .08, 1.3, .08, C.timber, 'wood');
  for (const yy of [.75, 1.25]) for (const sz of [-1, 1]) rounded(B, 0, yy, sz * .45, 1.3, .07, .07, C.timber, 'wood');
  for (let i = 0; i < 14; i++) beam(B, [-.5 + i * 1 / 13, .78, .45], [-.5 + i * 1 / 13, .78, -.45], .012, .012, '#efe9da', 'solid');
  B.quad([-.52, .79, .45], [.52, .79, .45], [.52, .79, .05], [-.52, .79, .05], '#f6f1e4', 'cloth');
  rounded(B, 0, .45, .7, .9, .06, .35, C.wood, 'wood');
  B.pop();
}

// Lace hanging on a rail: white panels with a darker scalloped pattern (face-local, top at y).
function laceRail(B, x0, x1, y, z, q) {
  beam(B, [x0, y, z], [x1, y, z], .05, .05, C.timber);
  for (let x = x0 + .15; x < x1 - .3; x += .6) {
    const w = .45, h = .55 + q() * .25;
    B.quad([x, y - .03, z], [x + w, y - .03, z], [x + w, y - h, z], [x, y - h, z], '#f7f3ea', 'cloth');
    for (let k = 0; k < 3; k++) B.cyl(x + w / 2, y - .15 - k * h * .28, z + .01, .07, .005, '#d9d1bf', 8, { rx: Math.PI / 2, bucket: 'cloth' });
  }
}

// Lace-maker's house: plastered upper floor over stone, a shaded wooden porch with a loom and lace on a rail.
function laceHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.teal || CY_SHUTTERS.blue); s.door = r.pick(CY_DOORS);
  const tone = r.pick(['cream', 'white', 'pink']), wall = r.pick(CY_PLASTER[tone]);
  const w = 5.4 * B.plan.width, d = 4.4 * B.plan.depth, h = 2 * FH + .3, pd = 2.2;
  patio(B, w, d + pd, q);
  storey(B, w, d, 0, FH, s, q, { front: [{ kind: 'door', x: w * .22, y: .16, w: 1.0, h: 2.15 }, { kind: 'win', x: -w * .25, y: G, w: .8, h: 1.1 }], right: wins(d, [G], { n: 1 }), left: wins(d, [G], { n: 1 }), back: wins(w, [G], { n: 2 }) });
  storey(B, w, d, FH, h, s, q, { front: [{ kind: 'win', x: -w * .25, y: up(1), w: .8, h: 1.1, flowers: true }, { kind: 'win', x: w * .22, y: up(1), w: .8, h: 1.1, flowers: true }], right: wins(d, [up(1)], { n: 1 }), back: wins(w, [up(1)], { n: 2 }) }, { plaster: wall });
  rounded(B, 0, FH, 0, w + .2, .14, d + .2, TRIM, 'stone');
  const peak = stoneGable(B, w, d, h, .6, s, q);
  cyChimney(B, w * .3, -d * .2, h - .1, peak - h + .8, q);
  // porch: posts, beams and a reed roof, shading the loom and the lace rail
  const pz = d / 2 + pd / 2;
  pergola(B, 0, pz, w - .2, pd, .05, 2.5, q, { cloth: false });
  rounded(B, 0, .04, pz, w, .08, pd, '#d9c9a2', 'stone');
  loom(B, -w * .2, pz - .1, q);
  laceRail(B, w * .05, w * .45, 2.2, pz + pd / 2 - .1, q);
  bench(B, w * .3, .05, pz - .4, 1.3);
  vine(B, -w / 2 + .2, .1, d / 2 + pd - .1, 2.4, q);
  jar(B, -w / 2 - .5, 0, d / 2 + .3, .75, q); planter(B, w / 2 + .5, .07, d / 2 + pd, .7, q);
  return { width: w + 1, depth: d + pd, floors: 2, feature: tone + ' plastered lace-maker\'s house over a stone ground floor, with a shaded wooden porch holding a loom and white lace hanging on a rail' };
}

// Open stone well house: arched sides, little tiled roof, well head with a pulley and bucket, stone trough.
function archWell(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue);
  const w = 3.4 * B.plan.width, d = 3.0 * B.plan.depth, h = 3.0, t = .45;
  patio(B, w + 1.5, d, q);
  for (const F of wallFaces(w, d)) {
    B.push(F.x, 0, F.z, F.ry); B.push(0, 0, -t / 2);
    arcadeWall(B, F.len + t, h, t, [{ x: 0, w: F.len - .9, spring: h - (F.len - .9) / 2 - .35 }], q);
    B.pop(); B.pop();
  }
  const peak = stoneGable(B, w + .3, d + .3, h, .55, s, q);
  B.cyl(0, 0, 0, .75, .85, MORTAR, 16, { bucket: 'stone' });
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; B.box(Math.sin(a) * .76, .42, Math.cos(a) * .76, .42, .8, .1, q.pick(HONEY), { ry: a, bucket: 'stone' }); }
  B.cyl(0, .82, 0, .82, .1, TRIM, 16, { bucket: 'stone' });
  B.cyl(0, .8, 0, .6, .04, '#3e5a63', 16, { bucket: 'glass' });
  for (const sx of [-1, 1]) beam(B, [sx * .85, .85, 0], [sx * .85, 2.1, 0], .14, .14, C.timber);
  beam(B, [-.95, 2.05, 0], [.95, 2.05, 0], .14, .14, C.timber);
  B.cyl(0, 2.05, 0, .16, .2, '#6b604d', 12, { rz: Math.PI / 2, bucket: 'wood' });
  beam(B, [.1, 2.0, .15], [.1, 1.2, .15], .02, .02, '#c1a475', 'solid');
  B.taper(.1, .95, .15, .16, .2, .26, '#7a5634', 10, { bucket: 'wood' });
  rounded(B, w / 2 + 1.0, .3, d * .1, .8, .6, 1.8, q.pick(HONEY), 'stone');
  rounded(B, w / 2 + 1.0, .58, d * .1, .55, .04, 1.55, '#5d8a98', 'glass');
  jar(B, -w / 2 - .5, 0, d / 2 + .2, .7, q);
  return { width: w + 2, depth: d, floors: 0, peak, feature: 'open honey stone well house with an arch on every side, a small tiled roof, a well head with a pulley, rope and bucket, and a stone trough beside it' };
}

// Monastery gatehouse: a big arched gateway right through a two-storey stone block, bell cote and walls either side.
function monasteryGate(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.green); s.door = '#7b5636';
  const w = 5.0 * B.plan.width, d = 4.2 * B.plan.depth, h1 = FH + .9, h = h1 + FH, gw = 2.4, gs = 2.3, wall = 3.4;
  patio(B, w + 2 * wall, d, q);
  for (const sz of [-1, 1]) { B.push(0, 0, sz * (d / 2 - .25), sz > 0 ? 0 : Math.PI); arcadeWall(B, w, h1, .5, [{ x: 0, w: gw, spring: gs }], q); B.pop(); }
  const pw = (w - gw) / 2;
  for (const sd of [-1, 1]) storey(B, pw, d - .98, 0, h1, s, q, { [sd < 0 ? 'left' : 'right']: [{ kind: 'small', x: 0, y: G + .3, w: .5, h: .6 }] }, { x: sd * (w / 2 - pw / 2), faces: ['left', 'right'], corners: false });
  rounded(B, 0, h1 - .2, 0, gw + .1, .3, d - .9, MORTAR, 'stone');
  rounded(B, 0, .03, 0, gw + .2, .06, d + .4, '#cdbb96', 'stone');
  storey(B, w, d, h1, h, s, q, { front: [{ kind: 'archwin', x: -w * .22, y: h1 + .8, w: .65, h: 1.3 }, { kind: 'archwin', x: w * .22, y: h1 + .8, w: .65, h: 1.3 }], back: wins(w, [h1 + .8], { n: 2, kind: 'archwin', w: .65, h: 1.3 }), left: wins(d, [h1 + .8], { n: 1 }), right: wins(d, [h1 + .8], { n: 1 }) });
  rounded(B, 0, h1, 0, w + .2, .16, d + .2, TRIM, 'stone');
  hipRoof(B, w, d, h, .55, s, q);
  B.push(0, 0, d / 2 - .3);
  bellCote(B, 0, h + .4, 0, 1.5, q); bell(B, 0, h + 1.45, 0, .6); cross(B, 0, h + 2.8, 0, .75);
  B.pop();
  for (const sd of [-1, 1]) yardWall(B, sd * (w / 2 + wall / 2), -.3, wall, 2.4, q);
  lantern(B, -gw / 2 - .5, 2.2, d / 2 + .05, .8);
  cypress(B, w / 2 + wall - .5, d / 2 + .8, 5.2, q); cypress(B, -w / 2 - wall + .5, d / 2 + .8, 4.8, q);
  return { width: w + 2 * wall, depth: d, floors: 2, feature: 'two-storey honey stone monastery gatehouse with a big open arched gateway right through it, a bell cote with a bell and cross, and stone walls either side' };
}

export const CYPRUS_D = { stonemill: stoneMill, villageschool: villageSchool, lacehouse: laceHouse, archwell: archWell, monasterygate: monasteryGate };
