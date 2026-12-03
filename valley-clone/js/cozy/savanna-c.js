// Savanna family, bottom row of savanna-sheet-a.webp (plus the sheet B versions picked by seed).
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { paint, ground, plinth, mudWall, coralWall, mudGables, parapet, thatchRoof, thatchCone, tinRoof, row, zigzag, archWin, MUD, CORAL, POLE, PLINTH } from './savanna-kit.js';
import { pole, ladder, bracedTower, leanTo, clayOven, loaves, table, woodpile, potGroup, crescent, merlonRow, rug, jar, basket, CLOTH } from './savanna-parts.js';

const { rounded, wallFaces } = K;

// Painted strip along the bottom of every face, broken where doors stand.
export function lowBand(B, w, d, y0, y1, col, open) {
  for (const F of wallFaces(w, d)) {
    B.push(F.x, 0, F.z, F.ry);
    const cuts = (open[F.id] || []).filter(o => o.kind === 'door').map(o => [o.x - o.w / 2 - .15, o.x + o.w / 2 + .15]).sort((a, b) => a[0] - b[0]);
    let x = -F.len / 2;
    for (const [a, b] of [...cuts, [F.len / 2, F.len / 2]]) { if (a - x > .1) rounded(B, (x + a) / 2, (y0 + y1) / 2, .015, a - x, y1 - y0, .04, col, 'render'); x = b; }
    B.pop();
  }
}

// Long schoolhouse: plastered walls with a painted base band, glazed windows, corrugated tin roof and a front veranda.
function tinSchool(B, s, r, q) {
  const blue = r() < .5;
  s.wall = blue ? r.pick(MUD.cream) : r.pick(['#d9a95a', '#dcb066']); s.door = blue ? '#3f6e4a' : '#7a5634'; s.frame = blue ? '#3f6e4a' : '#5c4030';
  const w = 8.6 * B.plan.width, d = 4.4 * B.plan.depth, h = 2.9, foot = .4, vd = 1.9, pitch = .42, band = blue ? '#3d64a0' : '#b5523a';
  ground(B, w, d + vd, q, { dz: .8 });
  const wins = n => row(w, [1.2], { n, w: .85, h: 1.0, glass: true, frame: s.frame });
  const front = [...wins(4).filter((o, i) => i !== 2), { kind: 'door', x: w * .12, y: foot + .2, w: .95, h: 2.0, col: s.door }];
  const open = { front, back: wins(4), left: row(d, [1.2], { n: 1, w: .85, h: 1.0, glass: true, frame: s.frame }), right: [{ kind: 'door', x: 0, y: foot + .2, w: .9, h: 2.0, col: s.door }] };
  plinth(B, w, d, foot + .2, q);
  lowBand(B, w + .02, d + .02, foot + .2, 1.0, band, open);
  mudWall(B, w, d, .02, h, s, q, open, { foot: 0 });
  mudGables(B, w, d, h, pitch, s.wall, q);
  tinRoof(B, w, d, h, pitch, q, { ov: .35, endOv: .5, rust: blue ? .15 : .55 });
  B.push(0, 0, d / 2); leanTo(B, 0, w + .2, vd, h - .05, 2.45, q, { kind: 'tin', posts: 6 }); B.pop();
  rounded(B, 0, (foot + .2) / 2, d / 2 + vd / 2 + .05, w + .4, foot + .2, vd, PLINTH[1], 'stone');
  rounded(B, w * .12, .12, d / 2 + vd + .35, 1.6, .24, .6, PLINTH[3], 'stone');
  if (r() < .6) { const bx = -w * .35; rounded(B, bx, 1.5, d / 2 + .06, 1.4, .9, .05, '#2f3a33', 'solid'); rounded(B, bx, 1.5, d / 2 + .04, 1.55, 1.05, .04, POLE, 'wood'); }
  return { width: w + 1, depth: d + vd + .8, floors: 1, wall: (blue ? 'cream' : 'yellow') + ' plaster with a painted base band', roof: 'corrugated tin gable with a tin veranda', feature: 'long schoolhouse with glazed windows, a ' + (blue ? 'blue' : 'red') + ' painted base band, corrugated tin roof and a veranda on posts' };
}

// White village mosque: coral blocks, stepped merlons, a dome with a crescent and a square minaret.
function mosque(B, s, r, q) {
  s.door = r.pick(['#6d4b2e', '#7a5634']);
  const w = 5.2 * B.plan.width, d = 5.0 * B.plan.depth, h = 3.7, mw = 1.5, mh = 7.8 + r() * .8, side = r() < .5 ? 1 : -1, teal = r() < .6;
  const mx = side * (w / 2 + mw / 2 - .05), mz = -d / 2 + mw / 2 + .3;
  ground(B, w + mw, d + 1, q);
  coralWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', arch: true, x: 0, y: .3, w: 1.15, h: 2.4, col: s.door }, { kind: 'arch', x: -w * .32, y: 1.0, w: .6, h: 1.25, grille: true }, { kind: 'arch', x: w * .32, y: 1.0, w: .6, h: 1.25, grille: true }],
    left: row(d, [1.0], { n: side < 0 ? 1 : 2, kind: 'arch', w: .6, h: 1.25, grille: true }), right: row(d, [1.0], { n: side > 0 ? 1 : 2, kind: 'arch', w: .6, h: 1.25, grille: true }), back: row(w, [1.0], { n: 1, kind: 'arch', w: .6, h: 1.25 })
  });
  if (teal) { B.push(0, 0, d / 2 + .12); rounded(B, 0, 1.7, 0, 1.8, 2.9, .05, '#3f8a86', 'render'); rounded(B, 0, 3.2, .03, 2.0, .14, .1, CORAL[2], 'render'); B.pop(); }
  for (let i = 0; i < 3; i++) rounded(B, 0, .05 + i * .1, d / 2 + .5 + (2 - i) * .3, 2.2 - i * .3, .1 + i * .2, .4, PLINTH[3], 'stone');
  rounded(B, 0, h + .05, 0, w + .2, .14, d + .2, CORAL[2], 'render');
  for (const F of wallFaces(w, d)) { B.push(F.x, 0, F.z, F.ry); merlonRow(B, F.len, h + .1, q, { z: -.08 }); B.pop(); }
  const dr = Math.min(w, d) * .36;
  B.cyl(0, h + .1, 0, dr + .05, .45, CORAL[0], 16, { bucket: 'render' });
  rounded(B, 0, h + .58, 0, (dr + .2) * 2, .1, (dr + .2) * 2, CORAL[2], 'render');
  B.add(P.dome, 0, h + .6, 0, dr * 2.1, dr * 2.0, dr * 2.1, CORAL[2], 0, 0, 0, 'render');
  crescent(B, 0, h + .6 + dr + .55, 0, 1.4);
  // minaret: square coral shaft, arched lantern, ring and little dome
  B.push(mx, 0, mz);
  coralWall(B, mw, mw, 0, mh, s, q, { front: [{ kind: 'arch', x: 0, y: 2.2, w: .4, h: .8 }, { kind: 'arch', x: 0, y: 4.6, w: .4, h: .8 }] });
  rounded(B, 0, mh + .05, 0, mw + .5, .14, mw + .5, CORAL[2], 'render');
  for (const F of wallFaces(mw + .4, mw + .4)) { B.push(F.x, 0, F.z, F.ry); merlonRow(B, F.len, mh + .1, q, { z: -.06, mw: .26, h: .28 }); B.pop(); }
  const lw = mw * .72, lh = 1.7;
  B.boxB(0, mh + .1, 0, lw, lh, lw, CORAL[0], { bucket: 'render' });
  for (const F of wallFaces(lw, lw)) { B.push(F.x, 0, F.z, F.ry); archWin(B, 0, mh + .45, .42, 1.0, q, { glass: '#2a2a28' }); B.pop(); }
  rounded(B, 0, mh + lh + .15, 0, lw + .2, .1, lw + .2, CORAL[2], 'render');
  B.add(P.dome, 0, mh + lh + .18, 0, lw * .95, lw * .9, lw * .95, CORAL[2], 0, 0, 0, 'render');
  crescent(B, 0, mh + lh + .2 + lw * .45 + .5, 0, 1.0);
  B.pop();
  return { width: w + mw + 1, depth: d + 1.5, floors: 1, wall: 'white coral stone', roof: 'flat roof, dome and minaret', feature: 'white coral-stone village mosque with stepped merlons, an arched ' + (teal ? 'teal-framed ' : '') + 'door, a dome with a crescent and a square minaret' };
}

// Mud dome oven in a yard under a pole shade (A) or a thatch lean-to (B), with a mud room, loaves, firewood and jars.
function clayOvenShelter(B, s, r, q) {
  paint(s, r, r() < .5 ? 'orange' : 'red');
  const thatch = r() < .45, rw = 2.8 * B.plan.width, rd = 3.2 * B.plan.depth, h = 2.9, yw = 3.6, side = r() < .5 ? 1 : -1;
  const rx = side * yw / 2, yx = -side * rw / 2;
  ground(B, rw + yw, rd, q);
  mudWall(B, rw, rd, 0, h, s, q, { front: [{ kind: 'door', x: 0, y: .4, w: .85, h: 1.9 }], back: row(rw, [1.3], { n: 1, w: .55, h: .55 }), [side > 0 ? 'right' : 'left']: row(rd, [1.3], { n: 1, w: .55, h: .55 }) }, { x: rx, foot: .4 });
  B.push(rx, 0, 0); parapet(B, rw, rd, h, s.wall, q, { h: .25, merlons: false }); B.pop();
  mudWall(B, yw, .4, 0, 2.3, s, q, {}, { x: yx, z: -rd / 2 + .2, foot: .3, faces: ['front'] });
  B.push(0, 0, -rd / 2 + .4);
  if (thatch) leanTo(B, yx, yw - .1, rd * .55, 3.0, 2.75, q, { kind: 'thatch', posts: 2 });
  else leanTo(B, yx, yw - .1, rd * .62, 3.0, 2.8, q, { kind: 'poles', posts: 2 });
  B.pop();
  clayOven(B, yx - side * .55, rd * .05, .8, q, { col: shade(s.wall, 1.05) });
  table(B, yx + side * .75, rd * .32, 1.3, .7, .85, q, Math.PI / 2);
  loaves(B, yx + side * .75 - .05, yx + side * .75 + .05, .85, rd * .32, q);
  for (let i = 0; i < 3; i++) loaves(B, yx + side * .75, yx + side * .75, .85, rd * .32 - .45 + i * .3, q);
  woodpile(B, yx - side * .55, rd * .05 + 1.3, 1.2, q, 2);
  potGroup(B, rx + side * .2, rd / 2 + .6, q, 2);
  basket(B, yx - side * 1.3, 0, rd * .35, 1.2, q, ['#d9b07a', '#c9975a']);
  if (thatch) for (let i = 0; i < 3; i++) jar(B, yx - side * (1.5 - i * .25), 2.3, -rd / 2 + .3, .4, q);
  return { width: rw + yw + .8, depth: rd + 1, floors: 1, roof: thatch ? 'thatch lean-to and flat mud roof' : 'pole shade and flat mud roof', feature: 'mud dome bread oven under a ' + (thatch ? 'thatch lean-to' : 'pole shade') + ' beside a small mud room, with a table of loaves, firewood, baskets and jars' };
}

// Braced timber lookout tower with a railed deck, a thatch cap and a ladder (sometimes a hanging banner).
function lookout(B, s, r, q) {
  const h = 5.2 + r() * .8, b = 2.6 * B.plan.width, t = b * .62, dk = t + .9, ph = 1.9, banner = r() < .45;
  ground(B, b + 1, b + 1, q);
  bracedTower(B, b, t, h, q, { levels: 3 });
  rounded(B, 0, h + .1, 0, dk, .16, dk, POLE, 'wood');
  for (let i = 0; i < Math.round(dk / .24); i++) rounded(B, -dk / 2 + (i + .5) * dk / Math.round(dk / .24), h + .21, 0, .21, .05, dk, shade('#9b7448', .9 + q() * .2), 'wood');
  for (const F of wallFaces(dk - .1, dk - .1)) {
    B.push(F.x, 0, F.z, F.ry);
    for (const sd of [-1, 1]) pole(B, [sd * (F.len / 2), h + .2, 0], [sd * (F.len / 2), h + .25 + ph, 0], .08, q);
    for (const yy of [.5, 1.0]) pole(B, [-F.len / 2, h + .2 + yy, .02], [F.len / 2, h + .2 + yy, .02], .05, q);
    for (let i = 1; i < Math.round(F.len / .3); i++) pole(B, [-F.len / 2 + i * F.len / Math.round(F.len / .3), h + .25, .03], [-F.len / 2 + i * F.len / Math.round(F.len / .3), h + 1.2, .03], .025, q);
    B.pop();
  }
  thatchCone(B, h + .25 + ph, dk * .82, 1.5, q, { spike: false });
  ladder(B, [.2, 0, b / 2 + .9], [.1, h + .2, t / 2 + .1], q, .5);
  if (banner) { B.push(0, 0, dk / 2 + .03); rug(B, -dk * .2, h + 1.15, 0, .55, 1.4, q, [CLOTH.red[0], '#efe2c6', CLOTH.red[1]]); B.pop(); }
  return { width: b + 1.2, depth: b + 1.6, floors: 0, roof: 'thatch cone over the deck', feature: 'braced timber lookout tower with a railed plank deck, thatch cap and a long ladder' + (banner ? ', with a red banner hanging from the rail' : '') };
}

// Red mud house covered in painted zigzag and triangle bands, veranda on poles; flat roof with corner pillars (A) or a thatch hip (B).
function paintedHouse(B, s, r, q) {
  paint(s, r, 'red');
  const hip = r() < .45, w = 5.8 * B.plan.width, d = 4.4 * B.plan.depth, h = hip ? 3.0 : 3.5, foot = .45, vd = 1.7;
  ground(B, w, d + vd, q, { dz: .7 });
  const open = {
    front: [{ kind: 'door', x: w * .12, y: foot, w: 1.0, h: 2.05 }, { kind: 'win', x: -w * .3, y: 1.15, w: .7, h: .8 }, { kind: 'win', x: w * .4, y: 1.15, w: .6, h: .8 }],
    left: row(d, [1.15], { n: 1, w: .6, h: .8 }), right: row(d, [1.15], { n: 1, w: .6, h: .8 }), back: row(w, [1.15], { n: 2, w: .6, h: .8 })
  };
  mudWall(B, w, d, 0, h, s, q, open, { foot });
  const kinds = r() < .5 ? ['teeth', 'zig'] : ['diamond', 'zig'];
  for (const F of wallFaces(w, d)) {
    B.push(F.x, 0, F.z, F.ry);
    const list = open[F.id] || [];
    const parts = [], cuts = list.map(o => [o.x - o.w / 2 - .25, o.x + o.w / 2 + .25]).sort((a, b) => a[0] - b[0]);
    let x = -F.len / 2; for (const [a, b] of [...cuts, [F.len / 2, F.len / 2]]) { if (a - x > .5) parts.push([x, a]); x = Math.max(x, b); }
    for (const [a, b] of parts) zigzag(B, b - a, .9, .5, q, { kind: kinds[0], x0: a });
    if (!hip) zigzag(B, F.len - .2, h - 1.05, .55, q, { kind: kinds[1] });
    B.pop();
  }
  if (hip) { B.push(0, 0, vd / 2); thatchRoof(B, w, d + vd, h, .85, q, { hip: true, ov: .55 }); B.pop(); }
  else {
    parapet(B, w, d, h, s.wall, q, { h: .3, merlons: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { rounded(B, sx * (w / 2 - .2), h + .55, sz * (d / 2 - .2), .5, 1.1, .5, s.wall, 'plaster'); rounded(B, sx * (w / 2 - .2), h + 1.15, sz * (d / 2 - .2), .58, .1, .58, shade(s.wall, 1.08), 'plaster'); }
    B.push(0, 0, d / 2); leanTo(B, 0, w * .9, vd, 2.75, 2.45, q, { kind: 'poles', posts: 4 }); B.pop();
  }
  if (hip) for (const x of [-w / 2 + .2, -w / 6, w / 6, w / 2 - .2]) pole(B, [x, foot, d / 2 + vd - .2], [x, h + .05, d / 2 + vd - .2], .1, q);
  rounded(B, 0, foot / 2, d / 2 + vd / 2, w + .2, foot, vd, PLINTH[1], 'stone');
  for (let i = 0; i < 2; i++) rounded(B, w * .12, (i + .5) * foot / 2, d / 2 + vd + .2 + (1 - i) * .3, 1.5, foot / 2 * (i + 1), .3, PLINTH[3], 'stone');
  potGroup(B, -w * .42, d / 2 + vd + .5, q, 2);
  return { width: w + 1, depth: d + vd + .6, floors: 1, wall: 'red mud with painted bands', roof: hip ? 'thatch hip over house and veranda' : 'flat mud roof with corner pillars', feature: 'red mud house painted with ' + kinds.join(' and ') + ' bands, a stone footing and a veranda' + (hip ? ' under one big thatch hip roof' : ' on poles, flat roof with corner pillars') };
}

export const SAVANNA_C = { tinschool: tinSchool, mosque, clayoven: clayOvenShelter, lookout, paintedhouse: paintedHouse };
