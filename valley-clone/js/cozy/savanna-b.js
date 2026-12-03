// Savanna family, middle row of savanna-sheet-a.webp (plus the sheet B versions picked by seed).
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { crate } from './details.js';
import { gStair } from './greek-kit.js';
import { paint, ground, mudWall, coralWall, parapet, thatchRoof, row, sWindow, patches, CORAL, POLE, POLE2, DARK, THATCH, PLINTH, TAU } from './savanna-kit.js';
import { pole, xBrace, ladder, stilts, bracedTower, tank, leanTo, canopy, rug, gourd, bowl, table, potGroup, merlonRow, pottedPalm, jar, basket, CLOTH } from './savanna-parts.js';

const { rounded, beam, wallFaces } = K;

// Open market stall: four poles, a cloth canopy (plain sand or a patterned red cloth), table of pots, rugs and gourds.
function canopyStall(B, s, r, q) {
  const w = 3.8 * B.plan.width, d = 2.6 * B.plan.depth, red = r() < .4, hf = 2.35, hb = 2.65;
  ground(B, w, d, q, { dz: .2 });
  for (const sx of [-1, 1]) { pole(B, [sx * w / 2, 0, d / 2], [sx * w / 2, hf + .25, d / 2], .09, q); pole(B, [sx * w / 2, 0, -d / 2], [sx * w / 2, hb + .25, -d / 2], .09, q); }
  for (const sz of [-1, 1]) pole(B, [-w / 2 - .15, sz > 0 ? hf : hb, sz * d / 2], [w / 2 + .15, sz > 0 ? hf : hb, sz * d / 2], .07, q);
  for (const sx of [-1, 1]) pole(B, [sx * w / 2, hb, -d / 2], [sx * w / 2, hf, d / 2], .06, q);
  canopy(B, 0, hb + .12, 0, w + .3, d + .3, q, red ? { cols: [CLOTH.red[0], CLOTH.ochre[0], CLOTH.red[1]], stripes: 6, sag: .12, tilt: hb - hf, pattern: '#efe2c6' } : { cols: CLOTH.sand, sag: .3, tilt: hb - hf });
  table(B, 0, d * .22, w * .85, .9, .85, q);
  for (let i = 0; i < 6; i++) { const x = -w * .38 + i * w * .76 / 5; if (i % 3 === 1) jar(B, x, .85, d * .22 + (q() - .5) * .2, .45, q); else bowl(B, x, .85, d * .22 + (q() - .5) * .25, .2 + q() * .06, q); }
  rounded(B, 0, .45, d * .22, w * .8, .05, .8, POLE2, 'wood');
  for (let i = 0; i < 3; i++) bowl(B, -w * .3 + i * w * .3, .48, d * .22, .18, q);
  pole(B, [-w / 2, 1.95, -d / 2 + .1], [w / 2, 1.95, -d / 2 + .1], .04, q);
  for (let i = 0; i < 3; i++) rug(B, -w * .28 + i * w * .28, 1.95, -d / 2 + .12, .7, 1.25, q, [q.pick([CLOTH.red[0], CLOTH.blue[0]]), CLOTH.ochre[0], q.pick([CLOTH.red[1], CLOTH.green[0]])]);
  for (let i = 0; i < 4; i++) gourd(B, -w * .42 + i * w * .28, hf - .05, d / 2, q, .9 + q() * .3);
  crate(B, w / 2 + .5, 0, d * .3, .8); crate(B, w / 2 + .45, .5, d * .3, .65);
  basket(B, -w / 2 - .5, 0, d * .35, 1.3, q, ['#d4a24c', '#e8a03a', '#7da13f']); basket(B, -w / 2 - .45, 0, d * -.2, 1.1, q);
  jar(B, w * .3, 0, d / 2 + .5, .6, q);
  return { width: w + 1.6, depth: d + .6, floors: 0, roof: red ? 'patterned red cloth canopy' : 'sand cloth canopy', feature: 'open market stall on four poles under a ' + (red ? 'patterned red' : 'sand') + ' cloth canopy, with a table of pots and bowls, hanging rugs, gourds and baskets' };
}

// Pale coral-stone tower house with merlons: carved door and lattice balcony (A) or blue arched doors, outside stair and roof garden (B).
function coralHouse(B, s, r, q) {
  const w = 4.6 * B.plan.width, d = 4.3 * B.plan.depth, FH = 2.9, h = FH * 2, garden = r() < .45;
  s.door = garden ? r.pick(['#2f63a8', '#3569ae']) : r.pick(['#7a5634', '#6d4b2e']);
  ground(B, w + (garden ? 1.4 : 0), d, q);
  const front = garden
    ? [{ kind: 'door', arch: true, x: -w * .22, y: .18, w: 1.0, h: 2.2, col: s.door, step: true }, { kind: 'door', arch: true, x: w * .22, y: .18, w: 1.0, h: 2.2, col: s.door }, { kind: 'arch', x: w * .28, y: FH + .9, w: .6, h: 1.1, grille: true }]
    : [{ kind: 'door', arch: true, carved: true, x: w * .2, y: .18, w: 1.05, h: 2.3, col: s.door }, { kind: 'arch', x: -w * .25, y: 1.0, w: .6, h: 1.1, grille: true }];
  coralWall(B, w, d, 0, h, s, q, { front, left: row(d, [1.1, FH + 1.0], { n: 1, kind: 'arch', w: .55, h: 1.0 }), right: garden ? row(d, [1.1], { n: 1, kind: 'arch', w: .55, h: 1.0 }) : row(d, [1.1, FH + 1.0], { n: 1, kind: 'arch', w: .55, h: 1.0 }), back: row(w, [1.1, FH + 1.0], { n: 2, kind: 'arch', w: .55, h: 1.0 }) });
  rounded(B, 0, FH, d / 2 + .08, w + .1, .14, .14, CORAL[3], 'stone');
  rounded(B, 0, h + .05, 0, w + .2, .14, d + .2, CORAL[2], 'render');
  for (const F of wallFaces(w, d)) { B.push(F.x, 0, F.z, F.ry); merlonRow(B, F.len, h + .1, q, { z: -.08 }); B.pop(); }
  if (garden) {
    B.push(w / 2, 0, 0, Math.PI / 2); gStair(B, d / 2 - .3, -d / 2 + 1.6, h, q, CORAL[0], { depth: 1.1, landing: 1.3 }); B.pop();
    const pw = w * .55, pd = d * .6, ph = 2.2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(B, [-w * .15 + sx * pw / 2, h + .1, -d * .1 + sz * pd / 2], [-w * .15 + sx * pw / 2, h + ph, -d * .1 + sz * pd / 2], .08, q);
    for (const sz of [-1, 1]) pole(B, [-w * .15 - pw / 2 - .2, h + ph, -d * .1 + sz * pd / 2], [-w * .15 + pw / 2 + .2, h + ph, -d * .1 + sz * pd / 2], .07, q);
    for (let i = 0; i < 8; i++) pole(B, [-w * .15 - pw / 2 - .1 + i * (pw + .2) / 7, h + ph + .1, -d * .1 - pd / 2 - .2], [-w * .15 - pw / 2 - .1 + i * (pw + .2) / 7, h + ph + .1, -d * .1 + pd / 2 + .2], .05, q);
    canopy(B, -w * .15, h + ph + .2, -d * .1, pw * .8, pd * .7, q, { cols: CLOTH.sand, sag: .05 });
    for (const [x, z] of [[-w * .38, d * .32], [w * .1, d * .35], [-w * .38, -d * .35], [w * .12, -d * .35]]) pottedPalm(B, x, h + .1, z, q, 1.0 + q() * .3);
    for (let i = 0; i < 3; i++) pottedPalm(B, -w / 2 - .5 + i * .2, 0, d / 2 + .3 + i * .5, q, .8);
  } else {
    // upper floor: lattice balcony under a timber canopy
    B.push(0, 0, d / 2 + .1);
    sWindow(B, -w * .18, FH + .9, .6, 1.1, s, q, { frame: POLE });
    rounded(B, w * .18, FH + 1.05, -.02, .9, 2.1, .05, DARK, 'solid');
    rounded(B, 0, FH + .1, .55, w * .9, .16, 1.1, CORAL[2], 'render');
    for (const sx of [-1, 1]) beam(B, [sx * w * .38, FH - .5, .05], [sx * w * .38, FH, .9], .14, .14, CORAL[2], 'render');
    rounded(B, 0, FH + .65, 1.05, w * .9, .9, .12, CORAL[0], 'render');
    for (let i = 0; i < Math.round(w * .9 / .32); i++) { const x = -w * .45 + (i + .5) * w * .9 / Math.round(w * .9 / .32); rounded(B, x, FH + .65, 1.12, .17, .45, .03, DARK, 'solid'); }
    for (const sx of [-1, 1]) pole(B, [sx * w * .43, FH + .2, .95], [sx * w * .43, FH + 2.35, .95], .08, q);
    leanTo(B, 0, w * .9, 1.15, FH + 2.6, FH + 2.3, q, { kind: 'poles', posts: 0 });
    B.pop();
    jar(B, -w / 2 - .45, 0, d / 2 + .3, .7, q);
  }
  return { width: w + (garden ? 1.4 : .6), depth: d + 1.2, floors: 2, wall: 'pale coral stone blocks', roof: 'flat roof behind stepped merlons', feature: 'two-storey pale coral-stone house with stepped merlons, ' + (garden ? 'blue arched doors, an outside stair and a roof garden under a pergola with potted palms' : 'a carved wooden door and a lattice balcony under a timber canopy') };
}

// Mud shop with a crenellated parapet, open counter front with shelves and a pole veranda or striped awning.
function dukaShop(B, s, r, q) {
  const cloth = r() < .45; paint(s, r, cloth ? 'ochre' : 'orange'); s.door = r.pick(['#3e6f8e', '#2f63a8', '#7a5634']);
  const w = 5.2 * B.plan.width, d = 4.0 * B.plan.depth, h = 3.2, foot = .45, sx = -w * .12, sw = w * .5, vd = 1.9;
  ground(B, w, d + vd, q, { dz: .9 });
  mudWall(B, w, d, 0, h, s, q, { front: [{ kind: 'gap', x: sx, y: foot, w: sw, h: 1.9 }, { kind: 'door', x: w * .33, y: foot, w: .85, h: 1.95, col: s.door }], left: row(d, [1.3], { n: 1 }), right: row(d, [1.3], { n: 1 }), back: row(w, [1.3], { n: 1 }) }, { foot });
  parapet(B, w, d, h, s.wall, q, { h: .32, mw: .4, gap: .7 });
  B.push(0, 0, d / 2);
  B.box(sx, foot + .95, .01, sw, 1.9, .04, DARK, { bucket: 'solid' });
  for (const yy of [foot + .55, foot + 1.15]) { rounded(B, sx, yy, .08, sw - .1, .05, .2, POLE2, 'wood'); for (let i = 0; i < 5; i++) bowl(B, sx - sw / 2 + .3 + i * (sw - .6) / 4, yy + .03, .1, .13, q); }
  for (const sd of [-1, 1]) rounded(B, sx + sd * (sw / 2 + .05), foot + 1, .06, .12, 2.0, .12, POLE, 'wood');
  rounded(B, sx, foot + 2.05, .08, sw + .6, .16, .16, POLE, 'wood');
  table(B, sx, .55, sw, .6, .95, q);
  for (let i = 0; i < 4; i++) basket(B, sx - sw / 2 + .35 + i * (sw - .7) / 3, .95, .55, .8, q, ['#d4523a', '#e8a03a', '#7da13f', '#d4a24c']);
  if (cloth) {
    const aw = w + .3;
    for (const x of [-aw / 2, 0, aw / 2]) pole(B, [x, 0, vd], [x, 2.45, vd], .08, q);
    canopy(B, 0, h - .25, vd / 2, aw, vd + .2, q, { cols: [CLOTH.red[0], CLOTH.ochre[0], CLOTH.red[1], '#efe2c6'], stripes: 9, sag: .08, tilt: .55 });
  } else leanTo(B, 0, w + .2, vd, h - .3, 2.45, q, { kind: 'poles' });
  for (let i = 0; i < 2; i++) gourd(B, w * .1 + i * .5, 2.4, vd - .2, q);
  B.pop();
  potGroup(B, w * .38, d / 2 + vd * .6, q, 3);
  crate(B, -w / 2 - .5, 0, d / 2 + .6, .8);
  return { width: w + 1, depth: d + vd, floors: 1, roof: 'flat mud roof with crenellations', feature: (cloth ? 'ochre' : 'orange') + ' mud shop with a crenellated parapet, an open counter with shelves of bowls and ' + (cloth ? 'a striped cloth awning' : 'a pole-roofed veranda') };
}

// Raised lodge on stilts: open sides with curtains, cross-braced rails, steps and a big gable thatch roof.
function stiltLodge(B, s, r, q) {
  const w = 6.0 * B.plan.width, d = 4.4 * B.plan.depth, sh = .85, ph = 2.45, top = sh + .25 + ph;
  ground(B, w + 1, d + 1, q);
  stilts(B, w, d, sh, q, { nx: 4, nz: 3, beams: false });
  rounded(B, 0, sh + .1, 0, w + .4, .2, d + .4, POLE, 'wood');
  for (let i = 0; i < Math.round((w + .4) / .22); i++) rounded(B, -w / 2 - .2 + (i + .5) * (w + .4) / Math.round((w + .4) / .22), sh + .23, 0, .2, .05, d + .4, shade('#9b7448', .9 + q() * .2), 'wood');
  const y0 = sh + .25;
  B.boxB(0, y0, -d / 2 + .1, w - .2, ph, .1, '#a07e52', { bucket: 'wood' });
  for (const F of wallFaces(w, d)) {
    B.push(F.x, 0, F.z, F.ry);
    const n = Math.max(2, Math.round(F.len / 1.6)) + 1, step = F.len / (n - 1);
    for (let i = 0; i < n; i++) pole(B, [-F.len / 2 + i * step, y0, 0], [-F.len / 2 + i * step, top + .1, 0], .09, q);
    pole(B, [-F.len / 2, top, 0], [F.len / 2, top, 0], .1, q);
    if (F.id !== 'back') for (let i = 0; i < n - 1; i++) {
      const a = -F.len / 2 + i * step, b = a + step;
      if (F.id === 'front' && i === Math.floor((n - 1) / 2)) continue;
      pole(B, [a, y0 + .95, .02], [b, y0 + .95, .02], .05, q); xBrace(B, a + .05, b - .05, y0 + .1, y0 + .9, .02, q, .04);
      const tied = q() < .5, cx = a + step / 2;
      for (const sd of [-1, 1]) {
        const cw = tied ? step * .16 : step * .42, cx2 = cx + sd * (step / 2 - cw / 2 - .08);
        B.quad([cx2 - cw / 2, top - .05, -.08], [cx2 + cw / 2, top - .05, -.08], [cx2 + cw / 2 + sd * .05, y0 + 1.0, -.1], [cx2 - cw / 2 + sd * .05, y0 + 1.0, -.1], shade('#ece4d0', .95 + q() * .05), 'cloth');
      }
    }
    B.pop();
  }
  thatchRoof(B, w, d, top, 1.05, q, { hip: false, ov: .85, endOv: .6, sticks: true });
  for (const sd of [-1, 1]) { B.push(sd * w / 2, 0, 0, sd * Math.PI / 2); for (let i = 0; i < 9; i++) pole(B, [-d / 2 + .1 + i * (d - .2) / 8, top, -.02], [-d / 2 + .1 + i * (d - .2) / 8, top + (d / 2 - Math.abs(-d / 2 + .1 + i * (d - .2) / 8)) * 1.05 * .9, -.02], .04, q); B.pop(); }
  const sxs = 0;
  for (let i = 0; i < 4; i++) rounded(B, sxs, (i + .5) * (sh + .25) / 4, d / 2 + .35 + (3 - i) * .28, 1.2, .07, .3, shade(POLE2, .95 + q() * .1), 'wood');
  for (const sd of [-1, 1]) pole(B, [sxs + sd * .62, 0, d / 2 + 1.35], [sxs + sd * .62, sh + .25, d / 2 + .25], .05, q);
  rounded(B, -w * .2, y0 + .45, -d * .1, 1.6, .1, .9, POLE2, 'wood');
  return { width: w + 1.7, depth: d + 1.8, floors: 1, roof: 'steep gable thatch', feature: 'raised lodge on stilts with open sides, tied curtains, cross-braced rails, front steps and a steep gable thatch roof' };
}

// Riveted water tank on a braced timber tower with a deck, rail and a ladder up the side.
function waterTower(B, s, r, q) {
  const h = 5.4 + r() * .6, b = 3.0 * B.plan.width, t = b * .78, tr = 1.25, dark = r() < .5;
  ground(B, b + 1, b + 1, q);
  bracedTower(B, b, t, h, q, { levels: 3 });
  rounded(B, 0, h + .12, 0, t + .7, .16, t + .7, POLE, 'wood');
  for (let i = 0; i < Math.round((t + .7) / .25); i++) rounded(B, -t / 2 - .35 + (i + .5) * (t + .7) / Math.round((t + .7) / .25), h + .23, 0, .22, .05, t + .7, shade('#9b7448', .9 + q() * .2), 'wood');
  tank(B, h + .26, tr, 1.9, q, { col: dark ? '#3f3e3a' : '#6c5a4a' });
  ladder(B, [-b / 2 - .5, 0, b / 2 - .4], [-t / 2 - .3, h + .25, t / 2 - .4], q, .5);
  beam(B, [tr * .7, h + .3, tr * .72], [b * .3, .15, b * .45], .08, .08, '#6c6a63', 'metal');
  rounded(B, b * .3, .15, b * .45 + .3, .5, .3, .6, PLINTH[1], 'stone');
  return { width: b + 1.2, depth: b + 1, floors: 0, roof: 'cone tank lid', feature: 'riveted ' + (dark ? 'black' : 'rusty') + ' water tank on a braced timber tower with a plank deck and a ladder up the side' };
}

export const SAVANNA_B = { canopystall: canopyStall, coralhouse: coralHouse, dukashop: dukaShop, stiltlodge: stiltLodge, watertower: waterTower };
