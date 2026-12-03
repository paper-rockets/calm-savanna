// Japanese family, bottom row of japanese-sheet.webp: shrine hall, lantern and well, food stall, lantern inn, bamboo fence house.
import { shade, P } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { crate, barrel } from './details.js';
import { paint, ground, stoneBase, jWall, kawaraRoof, pentRoof, row, JSTONE, NAVY, RED, BAMBOO, GOLD, TAU } from './japanese-kit.js';
import { chochin, toro, noren, pine, railing, steps, shimenawa, offeringBox, jBench, bambooFence, engawa } from './japanese-parts.js';

const { rounded, beam } = K;

// Wooden shrine hall on a stone platform: railed veranda, lattice doors, deep hip-and-gable roof, rope and lanterns.
function shrineHall(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 4.0 * B.plan.width, d = 3.2 * B.plan.depth, ph = .7, fy = ph + .45, top = fy + 2.2, n = 3, run = .3;
  ground(B, w + 1.8, d + 2.4, q, { dz: .6 });
  stoneBase(B, w + 1.8, d + 1.8, ph, q);
  B.push(0, 0, (d + 1.8) / 2 + n * run); steps(B, 0, 0, 1.6, n, ph / n, run, q); B.pop();
  for (const x of [-w / 2, 0, w / 2]) for (const z of [-d / 2, d / 2]) B.boxB(x, ph, z, .18, fy - ph, .18, s.timber, { bucket: 'wood' });
  rounded(B, 0, fy - .05, 0, w + 1.0, .12, d + 1.0, shade(s.plank, 1.05), 'wood');
  jWall(B, w, d, fy, top, s, q, {
    front: [{ kind: 'slide', x: -w / 3, y: fy, w: w / 3 - .25, h: 1.75 }, { kind: 'slide', x: 0, y: fy, w: w / 3 - .25, h: 1.75, lit: r() < .5 }, { kind: 'slide', x: w / 3, y: fy, w: w / 3 - .25, h: 1.75 }],
    left: [{ kind: 'lattice', x: 0, y: fy + .6, w: 1.1, h: 1.0 }], right: [{ kind: 'lattice', x: 0, y: fy + .6, w: 1.1, h: 1.0 }], back: []
  }, { lower: null, posts: w / 3 });
  for (const F of K.wallFaces(w + .9, d + .9)) {
    B.push(F.x, 0, F.z, F.ry);
    if (F.id === 'front') for (const sg of [-1, 1]) railing(B, sg > 0 ? .7 : -F.len / 2, sg > 0 ? F.len / 2 : -.7, 0, fy, .55, s.timber, q, { step: .55 });
    else railing(B, -F.len / 2, F.len / 2, 0, fy, .55, s.timber, q, { step: .55 });
    B.pop();
  }
  B.push(0, ph, d / 2 + .45); steps(B, 0, (d + 1.8) / 2 - d / 2 - .45, 1.2, 2, (fy - ph) / 2, .25, q, { col: shade(s.plank, 1.05), bucket: 'wood' }); B.pop();
  B.push(0, 0, d / 2); shimenawa(B, -w * .4, w * .4, top - .3, .25, q); B.pop();
  kawaraRoof(B, w, d, top, .6, q, { type: 'irimoya', ov: 1.1, gable: s.wall, timber: s.timber });
  for (const x of [-w / 2 - .15, w / 2 + .15]) rounded(B, x, top + .05, d / 2 + .1, .2, .14, .2, GOLD, 'metal');
  offeringBox(B, 0, d / 2 + .7, q);
  for (const sd of [-1, 1]) toro(B, sd * (w / 2 + .3), (d + 1.8) / 2 + .7, q);
  return { width: w + 3, depth: d + 3.6, floors: 1, wall: 'natural timber and plaster on a stone platform', roof: 'deep kawara hip-and-gable', feature: 'wooden shrine hall with a railed veranda, lattice doors, a sacred rope and stone lanterns' };
}

// Covered well beside a tall stone lantern, on a low stone pad.
function wellHouse(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 3.8 * B.plan.width, d = 2.6 * B.plan.depth, wx = w * .18, side = r() < .5 ? 1 : -1;
  ground(B, w, d, q);
  stoneBase(B, w, d, .22, q);
  B.push(side * wx, .22, 0);
  const R = .62;
  B.cyl(0, 0, 0, R, .78, '#8c8a83', 16, { bucket: 'stone' });
  for (let i = 0; i < 14; i++) { const a = i * TAU / 14; for (const [yy, hh] of [[.2, .38], [.58, .36]]) { B.push(Math.sin(a + (yy > .3 ? .22 : 0)) * (R + .02), 0, Math.cos(a + (yy > .3 ? .22 : 0)) * (R + .02), a + (yy > .3 ? .22 : 0)); rounded(B, 0, yy, 0, .3, hh - .03, .16, q.pick(JSTONE), 'stone'); B.pop(); } }
  B.cyl(0, .76, 0, R - .08, .02, '#1f2a2c', 16, { bucket: 'glass' });
  rounded(B, 0, .82, 0, R * 2 + .15, .1, R * 2 + .15, '#6b4a2e', 'wood');
  for (const sd of [-1, 1]) B.boxB(sd * (R + .2), -.1, 0, .16, 2.45, .16, s.timber, { bucket: 'wood' });
  rounded(B, 0, 1.95, 0, R * 2 + .7, .14, .14, s.timber, 'wood');
  B.add(P.torus, 0, 1.75, 0, .32, .32, 1.6, '#4b3a2a', 0, 0, 0, 'wood');
  B.cyl(0, .95, .06, .01, .8, '#a08a5a', 6, { bucket: 'wood' });
  B.cyl(.0, .82, .06, .16, .26, '#7a5a3a', 10, { bucket: 'wood' });
  kawaraRoof(B, R * 2 + .6, 1.3, 2.3, .62, q, { type: 'gable', ov: .3, endOv: .25, gableFill: false, timber: s.timber });
  B.pop();
  B.push(-side * w * .28, 0, -.1); toro(B, 0, 0, q, { y: .22, size: 1.45 }); B.pop();
  B.push(side * wx + side * (R + .6), .22, .5); rounded(B, 0, .15, 0, .9, .3, .45, q.pick(JSTONE), 'stone'); B.box(0, .3, 0, .7, .02, .3, '#5f8fa0', { bucket: 'glass' }); B.pop();
  for (let i = 0; i < 3; i++) if (q() < .8) B.sphere(-side * (w / 2 + .2) + i * side * .35, .2, d / 2 + .1 - i * .3, .28, .24, .28, q.pick(['#5b7b3c', '#4f6e35', '#6b8a45']), { proto: P.lump[i % 4], bucket: 'leaf' });
  return { width: w + 1.4, depth: d + 1.4, floors: 1, wall: 'stone well ring and timber posts', roof: 'small kawara gable', feature: 'roofed stone well with a pulley and bucket beside a tall stone lantern' };
}

// Food stall (yatai): plank deck, counter, a short tiled roof with a noren strip, red lantern and a banner pole.
function yatai(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 3.4 * B.plan.width, d = 2.2 * B.plan.depth, dy = .3, ph = 2.45, side = r() < .5 ? 1 : -1;
  ground(B, w + .6, d + 1.4, q, { dz: .6 });
  rounded(B, 0, dy / 2, 0, w + .2, dy, d + .2, shade(s.plank, .85), 'wood');
  for (let x = -w / 2; x < w / 2; x += .22) rounded(B, x + .1, dy + .01, 0, .2, .03, d + .15, shade(s.plank, .95 + q() * .1), 'wood');
  for (const x of [-w / 2 + .1, w / 2 - .1]) for (const z of [-d / 2 + .1, d / 2 - .1]) B.boxB(x, dy, z, .14, ph, .14, s.timber, { bucket: 'wood' });
  // counter along the front, shelves behind
  B.boxB(0, dy, d / 2 - .45, w - .4, .85, .5, shade(s.plank, 1.05), { bucket: 'wood' });
  rounded(B, 0, dy + .9, d / 2 - .45, w - .2, .08, .65, '#9a7448', 'wood');
  for (let i = 0; i < 5; i++) { const x = -w / 2 + .5 + i * (w - 1) / 4; B.cyl(x, dy + .94, d / 2 - .45, .12, .14, i % 2 ? '#2c3a5e' : '#e8e0cc', 10, { bucket: 'render' }); }
  for (const yy of [1.1, 1.6]) rounded(B, 0, dy + yy, -d / 2 + .25, w - .4, .06, .4, '#7a5634', 'wood');
  for (let i = 0; i < 6; i++) B.cyl(-w / 2 + .5 + i * (w - 1) / 5, dy + 1.66, -d / 2 + .25, .1, .22, q.pick(['#7a5a3a', '#4b3a2a', '#c9b27a']), 8, { bucket: 'wood' });
  for (const sd of [-1, 1]) { B.push(sd * (w / 2 - .1), 0, 0, sd * Math.PI / 2); railing(B, -d / 2 + .1, d / 2 - .1, 0, dy, .7, s.timber, q, { step: .6 }); B.pop(); }
  kawaraRoof(B, w, d, dy + ph, .42, q, { type: 'gable', ov: .45, endOv: .35, gableFill: false, timber: s.timber });
  B.push(0, 0, d / 2 + .3); noren(B, 0, dy + ph - .05, w - .1, .5, q, { panels: 5, crest: 'circle', col: NAVY, z: 0 }); B.pop();
  chochin(B, side * (w / 2 + .1), dy + ph - .55, d / 2 + .25, { col: RED[2], size: 1.2 });
  B.push(-side * (w / 2 + .45), 0, d / 2 - .1);
  B.cyl(0, 0, 0, .05, 3.6, BAMBOO[0], 6, { bucket: 'wood' });
  rounded(B, 0, 2.3, .05, .5, 1.6, .02, r() < .5 ? '#c84a35' : '#e7dfc8', 'cloth');
  B.cyl(-.3, 3.1, .05, .025, .6, BAMBOO[1], 6, { rz: -Math.PI / 2, bucket: 'wood' });
  B.pop();
  for (const x of [-w * .25, w * .2]) { B.cyl(x, 0, d / 2 + .75, .2, .45, '#7a5634', 10, { bucket: 'wood' }); }
  if (r() < .7) jBench(B, 0, d / 2 + 1.3, 1.6, q);
  if (r() < .6) crate(B, side * (w / 2 + .5), 0, -d * .2, .9);
  return { width: w + 1.6, depth: d + 2.4, floors: 1, wall: 'open timber posts with a counter', roof: 'short kawara gable', feature: 'food stall with a counter, a noren strip along the eave, a red lantern and a banner pole' };
}

// Lantern inn (ryokan): two storeys, lit lattice and paper windows, balcony, lanterns along the eaves, a pine at the door.
function ryokan(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 6.4 * B.plan.width, d = 4.6 * B.plan.depth, sb = .35, h1 = sb + 2.6, h2 = h1 + 2.2, pitch = .55;
  ground(B, w + .6, d + 1.4, q, { dz: .7 });
  stoneBase(B, w + .1, d + .1, sb, q);
  jWall(B, w, d, sb, h1, s, q, {
    front: [{ kind: 'slide', x: 0, y: sb, w: 1.7, h: 2.0, lit: true, paper: true }, { kind: 'lattice', x: -w * .32, y: sb + .6, w: 1.5, h: 1.3, lit: true }, { kind: 'lattice', x: w * .32, y: sb + .6, w: 1.5, h: 1.3, lit: true }],
    left: row(d, [sb + .8], { n: 2, kind: 'shoji', w: .9, h: 1.1, lit: true }), right: row(d, [sb + .8], { n: 2, kind: 'shoji', w: .9, h: 1.1, lit: true }), back: row(w, [sb + .8], { n: 3, w: .9, h: 1.0 })
  }, { lowerH: .55 });
  B.push(0, 0, d / 2);
  noren(B, 0, sb + 2.15, 1.6, .7, q, { panels: 3, crest: 'circle', z: .18 });
  pentRoof(B, 0, w + .4, .9, h1 + .2, .5, q);
  for (let i = 0; i < 4; i++) chochin(B, -w * .42 + i * w * .28, h1 - .5, .75);
  engawa(B, -w / 2, w / 2, .7, h1 + .5, q, { posts: false });
  railing(B, -w / 2, w / 2, .62, h1 + .5, .55, s.timber, q, { step: .6 });
  B.pop();
  jWall(B, w, d, h1, h2, s, q, {
    front: row(w, [h1 + .55], { n: 3, kind: 'shoji', w: 1.4, h: 1.2, lit: true }),
    left: [{ kind: 'shoji', x: 0, y: h1 + .55, w: 1.2, h: 1.0, lit: true }], right: [{ kind: 'shoji', x: 0, y: h1 + .55, w: 1.2, h: 1.0, lit: true }], back: row(w, [h1 + .6], { n: 2, w: .9, h: .9 })
  }, { lower: null });
  kawaraRoof(B, w, d, h2, pitch, q, { type: 'irimoya', ov: .85, gable: s.wall, timber: s.timber });
  for (const sd of [-1, 1]) toro(B, sd * 1.4, d / 2 + 1.0, q, { size: .85 });
  const ps = r() < .5 ? -1 : 1;
  pine(B, ps * (w / 2 + .9), d * .25, 3.0, q);
  B.push(-ps * (w / 2 + .3), 0, d * .2, -ps * Math.PI / 2); bambooFence(B, -d * .5, d * .5, 0, 1.4, q); B.pop();
  return { width: w + 2.6, depth: d + 2.4, floors: 2, wall: 'plaster and timber with lit lattice and paper windows', roof: 'kawara hip-and-gable', feature: 'two-storey inn with glowing windows, a railed balcony, lanterns along the eaves and a pine by the door' };
}

// Small house behind a bamboo fence: round window, tiled porch over the door, pines in the garden.
function bambooHouse(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 4.4 * B.plan.width, d = 3.4 * B.plan.depth, sb = .3, h = sb + 2.5, side = r() < .5 ? 1 : -1, fz = d / 2 + 1.5;
  ground(B, w + 1.2, d + 2.6, q, { dz: .8 });
  stoneBase(B, w + .1, d + .1, sb, q);
  jWall(B, w, d, sb, h, s, q, {
    front: [{ kind: 'slide', x: side * w * .25, y: sb, w: 1.1, h: 1.9, paper: true }, { kind: 'round', x: -side * w * .22, y: sb + .7, w: 1.0, h: 1.0, lit: r() < .5 }],
    left: [{ kind: 'shoji', x: 0, y: sb + .8, w: 1.0, h: 1.0 }], right: [{ kind: 'lattice', x: 0, y: sb + .8, w: 1.0, h: 1.0 }], back: row(w, [sb + .8], { n: 2, kind: 'shoji', w: .9, h: .9 })
  }, { lowerH: .5 });
  B.push(side * w * .25, 0, d / 2); pentRoof(B, 0, 1.9, .7, sb + 2.25, .5, q); B.pop();
  kawaraRoof(B, w, d, h, .58, q, { type: 'irimoya', ov: .8, gable: s.wall, timber: s.timber });
  const gx = side * w * .25, hw = w / 2 + .9;
  B.push(0, 0, fz); bambooFence(B, -hw, hw, 0, 1.5, q, { gap: [gx - .6, gx + .6] }); B.pop();
  for (const sd of [-1, 1]) { B.push(sd * hw, 0, (fz - d / 2 - .4) / 2 + .1, sd * Math.PI / 2); bambooFence(B, -(fz + d / 2 + .3) / 2, (fz + d / 2 + .3) / 2 - .1, 0, 1.5, q); B.pop(); }
  for (let i = 0; i < 4; i++) rounded(B, gx + (q() - .5) * .3, .05, fz - .3 - i * .35, .45, .1, .3, q.pick(JSTONE), 'stone');
  for (const sd of [-1, 1]) if (q() < .8) pine(B, sd * (w / 2 + .35), -d * .35, 2.4 + q() * .6, q);
  for (let i = 0; i < 3; i++) B.sphere(-side * (w * .3 - i * .45), .25, d / 2 + .8, .32, .3, .32, q.pick(['#5b7b3c', '#4f6e35', '#6b8a45']), { proto: P.lump[i], bucket: 'leaf' });
  return { width: w + 2.4, depth: d + 3.4, floors: 1, wall: 'plaster and timber behind a bamboo fence', roof: 'kawara hip-and-gable', feature: 'small house with a round window and a tiled porch, behind a bound bamboo fence with pines' };
}

export const JAPANESE_C = { shrinehall: shrineHall, wellhouse: wellHouse, yatai, ryokan, bamboohouse: bambooHouse };
