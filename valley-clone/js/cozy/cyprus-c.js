// Cyprus village, bottom row of the reference sheets.
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { planter, barrel, bench } from './details.js';
import { CY_SHUTTERS, CY_DOORS, TRIM, HONEY, storey, wins, hipRoof, stoneGable, cyChimney, drawOpening } from './cyprus-kit.js';
import { arcadeWall, jar, cypress, tiledDome, drum, cross, oriel, fountain, fence, cyStair } from './cyprus-parts.js';
import { FH, G, up } from './cyprus-a.js';

const { C, rounded, beam, awning, patio } = K;

// Potter's shop: wide open front with shelves of pots, blue leaves folded back, canvas awning.
function potteryShop(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = s.shutter; s.awning = '#e6d8b6';
  const w = 5.2 * B.plan.width, d = 4.4 * B.plan.depth, h = 3.7, sx = w * .08, sw = 2.2, sh = 2.4;
  patio(B, w, d, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', arch: false, open: true, x: sx, y: .12, w: sw, h: sh }, { kind: 'win', x: -w * .37, y: G, w: .7, h: 1.05 }],
    right: wins(d, [G], { n: 1 }), back: wins(w, [G], { n: 1 }), left: [{ kind: 'small', x: 0, y: 1.3, w: .5, h: .6 }]
  });
  B.push(0, 0, d / 2);
  for (const sd of [-1, 1]) {
    const lx = sx + sd * (sw / 2 + .55);
    for (let i = 0; i < 4; i++) rounded(B, lx - .3 + i * .2, .12 + sh / 2, .2, .19, sh, .07, shade(s.door, .88 + q() * .22), 'wood');
    for (const yy of [.5, sh - .3]) rounded(B, lx, yy, .25, .74, .1, .03, shade(s.door, .75), 'wood');
  }
  for (const [i, yy] of [.75, 1.35, 1.95].entries()) {
    rounded(B, sx, yy, .16, sw - .1, .06, .3, '#8a6440', 'wood');
    for (let k = 0; k < 5; k++) jar(B, sx - sw / 2 + .3 + k * (sw - .5) / 4, yy + .03, .16, .26 + ((k + i) % 3) * .06, q);
  }
  awning(B, sx, 3.12, .15, sw + .8, s, q);
  B.pop();
  bench(B, -w * .3, .05, d / 2 + .6, 1.5);
  for (let k = 0; k < 3; k++) jar(B, -w * .3 - .5 + k * .5, .52, d / 2 + .6, .38, q);
  for (const [x, z, sz] of [[sx + 1.3, d / 2 + 1.0, .75], [sx + 1.9, d / 2 + .8, .55], [w / 2 + .5, d / 2 + .2, .9]]) jar(B, x, 0, z, sz, q);
  const peak = stoneGable(B, w, d, h, .6, s, q);
  cyChimney(B, -w * .28, -d * .2, h - .1, peak - h + .6, q);
  return { width: w, depth: d, floors: 1, feature: "potter's shop with a wide open front full of shelved pots, blue doors folded back and a canvas awning" };
}

// Cross-in-square wayside chapel: four short gabled arms around a domed centre.
function smallChapel(B, s, r, q) {
  s.door = r.pick(['#8a6440', '#7b5636']);
  const c = 3.6 * B.plan.width, ch = 4.4, aw = 2.8, al = 1.6, ah = 2.8;
  patio(B, c + 2 * al, c + 2 * al, q);
  storey(B, c, c, 0, ch, s, q);
  rounded(B, 0, ch + .02, 0, c + .2, .16, c + .2, TRIM, 'stone');
  const arms = [['front', 0, c / 2 + al / 2 - .05, 0], ['back', 0, -c / 2 - al / 2 + .05, Math.PI], ['right', c / 2 + al / 2 - .05, 0, Math.PI / 2], ['left', -c / 2 - al / 2 + .05, 0, -Math.PI / 2]];
  for (const [id, x, z, ry] of arms) {
    B.push(x, 0, z, ry);
    storey(B, aw, al, 0, ah, s, q, { front: id === 'front' ? [{ kind: 'door', x: 0, y: .18, w: 1.1, h: 2.15, lamp: true }] : [{ kind: 'archwin', x: 0, y: 1.0, w: .5, h: 1.25 }] }, { faces: ['front', 'left', 'right'] });
    const peak = stoneGable(B, aw, al, ah, .65, s, q, { frontGable: true, ov: .3 });
    if (id === 'front') cross(B, 0, peak + .02, al / 2 + .15, .9);
    B.pop();
  }
  drum(B, 0, ch + .1, 0, 1.1, 1.15, q, { windows: 4 });
  tiledDome(B, 0, ch + 1.27, 0, 1.18, q);
  bench(B, c / 2 + al + .5, .05, c / 2 + .4, 1.4);
  cypress(B, -c / 2 - al - .3, -c / 2 - .4, 5.2, q);
  planter(B, aw / 2 + .5, .07, c / 2 + al + .4, .6, q);
  return { width: c + 2 * al, depth: c + 2 * al, floors: 1, feature: 'small cross-shaped stone chapel with four gabled arms and a tiled dome on a windowed drum' };
}

// Front-gabled stone house with a public fountain in an arched niche and a painted door.
function fountainHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.teal); s.door = r.pick(CY_SHUTTERS.teal);
  const w = 4.8 * B.plan.width, d = 4.4 * B.plan.depth, h = 3.6, fx = -w * .2, fw = 1.9;
  patio(B, w, d + .6, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', arch: false, x: w * .28, y: .14, w: .95, h: 2.2 }, { kind: 'gap', x: fx, w: fw * .56 + .55, y0: .95, y1: 2.1 + fw * .28 + .3, spring: 2.1 }],
    right: wins(d, [G], { n: 1 }), left: wins(d, [G], { n: 1 }), back: wins(w, [G], { n: 1, kind: 'small' })
  });
  const peak = stoneGable(B, w, d, h, .75, s, q, { frontGable: true, gaps: { front: [{ x: 0, w: .9, y0: h + .1, y1: h + 1.0 }] } });
  B.push(0, 0, d / 2);
  fountain(B, fx, q, { w: fw });
  drawOpening(B, { kind: 'small', x: 0, y: h + .3, w: .45, h: .5 }, s, q, .11);
  for (const sd of [-1, 1]) beam(B, [sd * (w / 2 + .05), h + .02, .2], [0, peak - .12, .2], .16, .14, TRIM, 'stone');
  rounded(B, 0, h + .02, .2, w + .3, .16, .16, TRIM, 'stone');
  B.pop();
  planter(B, -w / 2 - .5, .07, d / 2 + .4, .6, q); jar(B, fx + fw / 2 + .5, 0, d / 2 + .5, .6, q);
  return { width: w, depth: d, floors: 1, feature: 'front-gabled stone house with a public fountain and stone trough in an arched niche, a pediment and a painted door' };
}

// Two-storey house with an outside stair, and a tiled stable shed with a rail fence and hay.
function stableHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.green); s.door = r.pick(CY_DOORS);
  const hw = 4.2 * B.plan.width, hd = 4.2 * B.plan.depth, sw = 4.0, sd = 3.8, w = hw + sw, hx = -w / 2 + hw / 2 + 1.0, z0 = -.4, h = 2 * FH;
  patio(B, w + 2, hd + .8, q);
  const ud = -hw * .2;
  storey(B, hw, hd, 0, h, s, q, {
    front: [{ kind: 'door', x: hw * .25, y: .14, w: .95, h: 2.05 }, { kind: 'door', arch: false, x: ud, y: FH + .1, w: .85, h: 1.85 }, { kind: 'win', x: hw * .28, y: up(1), w: .75, h: 1.05 }],
    left: wins(hd, [G, up(1)], { n: 1 }), back: wins(hw, [G, up(1)], { n: 1 }), right: [{ kind: 'win', x: -hd * .25, y: up(1), w: .7, h: 1.0 }]
  }, { x: hx, z: z0 });
  B.push(hx, 0, z0);
  const peak = stoneGable(B, hw, hd, h, .65, s, q);
  cyChimney(B, -hw * .25, -hd * .2, h - .1, peak - h + .7, q);
  B.push(0, 0, hd / 2); cyStair(B, -hw / 2 - 1.6, ud - .5, FH + .05, q, { landing: 1.0 }); B.pop();
  B.pop();
  const sx = hx + hw / 2 + sw / 2 - .05, sz = z0 - (hd - sd) / 2;
  B.push(sx, 0, sz);
  B.push(0, 0, -sd / 2 + .25); arcadeWall(B, sw, 2.3, .5, [], q); B.pop();
  B.push(sw / 2 - .25, 0, 0, Math.PI / 2); arcadeWall(B, sd, 2.3, .5, [], q); B.pop();
  for (const px of [-sw / 2 + .2, 0, sw / 2 - .2]) rounded(B, px, 1.2, sd / 2 - .2, .18, 2.4, .18, C.timber, 'wood');
  rounded(B, 0, 2.35, sd / 2 - .2, sw, .18, .2, C.timber, 'wood');
  fence(B, -sw / 2 + .2, sw / 2 - .2, sd / 2 - .1, 1.1, q);
  for (let i = 0; i < 2; i++) rounded(B, -sw * .2 + i * .9, .35, -sd * .15, .85, .7, .6, shade('#d8b45a', .9 + q() * .15), 'solid');
  rounded(B, sw * .25, .3, -sd / 2 + .7, 1.3, .4, .45, q.pick(HONEY), 'stone');
  hipRoof(B, sw, sd, 2.4, .42, s, q, { ov: .35, cornice: false });
  B.pop();
  barrel(B, sx + sw / 2 + .5, .06, sz + sd / 2, .7); planter(B, hx + hw / 2 - .3, .07, z0 + hd / 2 + .7, .6, q);
  return { width: w + 2, depth: hd, floors: 2, feature: 'stone farmhouse with an outside stair to the upper door, beside a tiled stable shed with a rail fence and hay' };
}

// Stone house with a blue enclosed wooden balcony (kioski) jutting from the upper floor.
function kioskHouse(B, s, r, q) {
  s.shutter = r.pick(CY_SHUTTERS.blue); s.door = s.shutter;
  const w = 5.6 * B.plan.width, d = 4.6 * B.plan.depth, h = 2 * FH + .3, ow = 3.2, stair = r() < .45, dx = d * .15;
  const sideX = ow / 2 + (w / 2 - ow / 2) / 2;
  patio(B, w, d, q);
  storey(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: 0, y: .14, w: 1.0, h: 2.15, lamp: true }, { kind: 'win', x: -w * .32, y: G, w: .75, h: 1.1 }, { kind: 'win', x: w * .32, y: G, w: .75, h: 1.1 },
      { kind: 'small', x: -sideX, y: up(1) + .1, w: .45, h: .7 }, { kind: 'small', x: sideX, y: up(1) + .1, w: .45, h: .7 }],
    left: wins(d, [G, up(1)], { n: 1 }), back: wins(w, [G, up(1)]),
    right: stair ? [{ kind: 'door', arch: false, x: dx, y: FH + .1, w: .85, h: 1.85 }] : wins(d, [G, up(1)], { n: 1 })
  });
  B.push(0, 0, d / 2 + .11); oriel(B, 0, FH + .3, ow, 1.9, .9, r.pick(['#4f7fae', '#4a74a3', '#567fa8']), s, q); B.pop();
  if (stair) { B.push(w / 2, 0, 0, Math.PI / 2); cyStair(B, -d / 2 + .15, dx - .45, FH + .05, q, { landing: .9 }); B.pop(); }
  const peak = hipRoof(B, w, d, h, .58, s, q);
  cyChimney(B, w * .25, -d * .15, h - .1, peak - h + .4, q);
  planter(B, -w / 2 - .5, .07, d / 2 + .5, .7, q);
  return { width: w, depth: d, floors: 2, feature: 'honey stone house with a blue enclosed wooden balcony on brackets over the arched door, hipped roof' + (stair ? ', outside stair' : '') };
}

export const CYPRUS_C = { potteryshop: potteryShop, smallchapel: smallChapel, fountainhouse: fountainHouse, stablehouse: stableHouse, kioskhouse: kioskHouse };
