// Japanese family, middle row of japanese-sheet.webp: storehouse, bathhouse, stilt fishing hut, noodle shop, raised rice store.
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { crate, barrel } from './details.js';
import { ladder, stilts } from './savanna-parts.js';
import { basket } from './greek-parts.js';
import { paint, ground, stoneBase, jWall, kawaraRoof, pentRoof, boardRoof, row, PLASTER, JSTONE, KAWARA, TAU } from './japanese-kit.js';
import { chochin, noren, jBench, signBoard, tawara, pine } from './japanese-parts.js';

const { rounded, beam } = K;

// White storehouse (kura): thick plaster walls, diamond-tile skirt, heavy door under a little hood, barred windows.
function kura(B, s, r, q) {
  paint(s, r, 'dark');
  const w = 4.0 * B.plan.width, d = 3.4 * B.plan.depth, sb = .45, h = sb + 3.9, pitch = .55 + r() * .08, wide = r() < .5;
  ground(B, w, d, q);
  stoneBase(B, w + .12, d + .12, sb, q);
  const bars = { kind: 'bar', w: .6, h: .6, shutter: true };
  jWall(B, w, d, sb, h, s, q, {
    front: [{ kind: 'plank', x: wide ? 0 : -w * .15, y: sb, w: 1.15, h: 1.85, col: '#3f342c' }, { ...bars, x: 0, y: sb + 2.6 }],
    left: [{ ...bars, x: 0, y: sb + 2.6 }], right: [{ ...bars, x: 0, y: sb + 2.6 }], back: [{ ...bars, x: 0, y: sb + 2.6 }]
  }, { lower: 'namako', lowerH: 1.1, timber: false, col: PLASTER[1] });
  B.push(wide ? 0 : -w * .15, 0, d / 2);
  for (const sd of [-1, 1]) rounded(B, sd * .78, sb + 1.05, .12, .3, 2.1, .24, '#f1ece1', 'render');
  rounded(B, 0, sb + 2.1, .12, 1.86, .3, .26, '#f1ece1', 'render');
  pentRoof(B, 0, 2.0, .55, sb + 2.55, .5, q, { brackets: false });
  B.pop();
  rounded(B, 0, h - .1, 0, w + .2, .2, d + .2, '#ece6d8', 'render');
  kawaraRoof(B, w, d, h, pitch, q, { type: 'gable', ov: .45, endOv: .4, gable: PLASTER[1], timber: '#4a3a2c' });
  if (r() < .7) tawara(B, w / 2 + .5, d * .2, q, 3, Math.PI / 2);
  if (r() < .5) crate(B, -w / 2 - .5, 0, d / 2 - .3, 1);
  return { width: w + 1.4, depth: d + 1.2, floors: 2, wall: 'thick white plaster with a dark diamond-tile skirt', roof: 'kawara tile gable', feature: 'white storehouse with a heavy plank door under a little tiled hood and small barred windows' };
}

// Bathhouse (sento): tall brick chimney, a curved front porch gable with a "hot water" noren, lanterns.
function sento(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 6.0 * B.plan.width, d = 4.8 * B.plan.depth, sb = .3, h = sb + 3.0, pitch = .55, cs = r() < .5 ? 1 : -1;
  ground(B, w, d + 1.2, q, { dz: .7 });
  stoneBase(B, w + .1, d + .1, sb, q);
  jWall(B, w, d, sb, h, s, q, {
    front: [{ kind: 'gap', x: 0, y: sb, w: 1.8, h: 2.1 }, { kind: 'lattice', x: -w * .33, y: sb + .7, w: 1.3, h: 1.2, lit: true }, { kind: 'lattice', x: w * .33, y: sb + .7, w: 1.3, h: 1.2, lit: true }],
    left: row(d, [sb + .9], { n: 2, kind: 'shoji', w: .9, h: 1.0 }), right: row(d, [sb + .9], { n: 2, kind: 'shoji', w: .9, h: 1.0 }), back: row(w, [sb + .9], { n: 3, w: .9, h: .9 })
  }, { lowerH: .6 });
  // porch: four posts, a front gable, a cusped barge board and the noren across the door
  B.push(0, 0, d / 2);
  B.box(0, sb + 1.05, .02, 1.8, 2.1, .04, '#3a2c22', { bucket: 'solid' });
  B.box(0, sb + 1.0, .05, 1.5, 1.9, .03, '#f0c77a', { bucket: 'glassLit' });
  for (const x of [-1.15, 1.15]) for (const z of [.15, 1.25]) { B.boxB(x, sb, z, .18, 2.45, .18, s.timber, { bucket: 'wood' }); rounded(B, x, sb + .05, z, .3, .1, .3, q.pick(JSTONE), 'stone'); }
  rounded(B, 0, sb + 2.5, 1.25, 2.6, .2, .16, s.timber, 'wood');
  B.push(0, 0, .7); const P = kawaraRoof(B, 2.3, 1.5, sb + 2.6, .75, q, { type: 'gable', along: 'z', ov: .35, endOv: .3, gable: s.wall, timber: s.timber }); B.pop();
  for (let i = 0; i < 8; i++) {
    const t0 = i / 8, t1 = (i + 1) / 8, xa = -1.45 + 2.9 * t0, xb = -1.45 + 2.9 * t1, cy = t => sb + 2.6 + (P.peak - sb - 2.6) * Math.sin(t * Math.PI) ** .7 + .12 * Math.sin(t * TAU * 2);
    beam(B, [xa, cy(t0), 1.75], [xb, cy(t1), 1.75], .14, .18, s.timber);
  }
  noren(B, 0, sb + 2.05, 1.6, .75, q, { crest: 'yu', panels: 3, z: .2 });
  for (const sd of [-1, 1]) chochin(B, sd * 1.15, sb + 2.0, 1.45);
  B.pop();
  kawaraRoof(B, w, d, h, pitch, q, { type: 'irimoya', ov: .7, gable: s.wall, timber: s.timber });
  // chimney on a stone foot behind the bath
  B.push(cs * (w / 2 - .4), 0, -d / 2 - .9);
  stoneBase(B, 1.4, 1.4, .7, q);
  B.taper(0, .7, 0, .5, .36, 7.6, '#8a5038', 12, { bucket: 'stone' });
  for (const yy of [2.5, 5.0, 7.9]) B.cyl(0, .7 + yy, 0, .5 - yy * .018, .14, '#3f3a36', 12, { bucket: 'metal' });
  B.smokeAt(0, 8.4, 0);
  B.pop();
  if (r() < .6) { jBench(B, -w * .33, d / 2 + .9, 1.4, q); barrel(B, w * .4, 0, d / 2 + .7, .8); }
  return { width: w + 1.6, depth: d + 3.0, floors: 1, wall: 'plaster and timber over a plank skirt', roof: 'kawara hip-and-gable with a curved porch gable', feature: 'bathhouse with a tall brick chimney, a curved porch gable, a hot-water noren and paper lanterns' };
}

// Fishing hut on stilts: weathered plank walls and board roof, nets, baskets and a ladder up to the deck.
function fishHut(B, s, r, q) {
  paint(s, r, 'natural');
  s.plank = q.pick(['#7d6b55', '#86735b', '#6f5f4c']); s.timber = '#4f4234';
  const w = 3.8 * B.plan.width, d = 2.9 * B.plan.depth, sh = 1.35 + r() * .2, top = sh + 2.1, deck = .8;
  ground(B, w + 1, d + deck + 1, q, { col: '#cbbf9f' });
  B.push(0, 0, deck / 2); stilts(B, w + .2, d + deck, sh, q, { nx: 3, nz: 3 }); B.pop();
  rounded(B, 0, sh + .05, deck / 2, w + .5, .12, d + deck + .4, shade(s.plank, .85), 'wood');
  for (let x = -w / 2 - .1; x < w / 2 + .2; x += .22) rounded(B, x, sh + .13, deck / 2, .2, .04, d + deck + .35, shade(s.plank, .9 + q() * .2), 'wood');
  const side = r() < .5 ? -1 : 1;
  jWall(B, w, d, sh + .15, top, s, q, {
    front: [{ kind: 'slide', x: side * w * .22, y: sh + .15, w: .9, h: 1.65 }, { kind: 'lattice', x: -side * w * .2, y: sh + .8, w: .9, h: .7 }],
    left: [{ kind: 'lattice', x: 0, y: sh + .8, w: .7, h: .6 }], back: [{ kind: 'lattice', x: 0, y: sh + .8, w: .8, h: .6 }]
  }, { plank: true });
  boardRoof(B, w, d, top, .6, q, { ov: .5, endOv: .4 });
  B.push(0, 0, d / 2);
  for (const sd of [-1, 1]) rounded(B, sd * (w / 2 + .2), sh + .55, deck + .1, .08, .9, .08, s.timber, 'wood');
  rounded(B, 0, sh + 1.0, deck + .1, w + .4, .07, .08, s.timber, 'wood');
  // net draped over the rail
  const nx0 = -side * w * .45, nw = 1.4;
  for (let i = 0; i <= 7; i++) beam(B, [nx0 - nw / 2 + i * nw / 7, sh + 1.0, deck + .14], [nx0 - nw / 2 + i * nw / 7 + .05, sh + .25, deck + .16], .02, .02, '#5a5040', 'wood');
  for (let k = 0; k < 5; k++) rounded(B, nx0, sh + .95 - k * .17, deck + .15, nw, .02, .02, '#5a5040', 'wood');
  B.pop();
  ladder(B, [side * w * .25, 0, d / 2 + deck + 1.0], [side * w * .25, sh + .15, d / 2 + deck + .1], q, .55);
  for (let i = 0; i < 3; i++) if (q() < .8) basket(B, -side * (w / 2 - .3 - i * .5), sh + .15, d / 2 + deck - .25, .9, q, ['#7d8d96', '#93a3ab', '#c9b27a']);
  if (r() < .6) { for (const x of [w / 2 + .7, w / 2 + 2.0]) B.cyl(x * -side, 0, -d * .2, .05, 1.9, '#6f5a42', 6, { bucket: 'wood' }); B.cyl(-side * (w / 2 + .6), 1.8, -d * .2, .04, 1.5, '#6f5a42', 6, { rz: side * Math.PI / 2, bucket: 'wood' }); for (let k = 0; k < 4; k++) rounded(B, -side * (w / 2 + .85 + k * .3), 1.55, -d * .2, .08, .4, .03, '#9aa6a8', 'metal'); }
  return { width: w + 2.4, depth: d + deck + 2.0, floors: 1, wall: 'weathered grey planks on stilts', roof: 'weathered board gable', feature: 'fishing hut on stilts with a plank deck, a draped net, baskets and a ladder' };
}

// Noodle shop: two storeys, a wide lit front behind a noren with a bowl crest, red lanterns, a bench and a sign.
function noodleShop(B, s, r, q) {
  paint(s, r, r() < .5 ? 'natural' : 'dark');
  const w = 4.6 * B.plan.width, d = 4.0 * B.plan.depth, sb = .3, h1 = sb + 2.55, h2 = h1 + 1.9, pitch = .55;
  ground(B, w, d + 1.4, q, { dz: .8 });
  stoneBase(B, w + .1, d + .1, sb, q);
  jWall(B, w, d, sb, h1, s, q, {
    front: [{ kind: 'slide', x: -w * .12, y: sb, w: w * .55, h: 2.0, lit: true, paper: true }, { kind: 'lattice', x: w * .36, y: sb + .7, w: w * .2, h: 1.2, lit: true }],
    left: [{ kind: 'lattice', x: 0, y: sb + .9, w: 1.0, h: .9 }], right: [{ kind: 'shoji', x: 0, y: sb + .9, w: 1.0, h: .9 }], back: row(w, [sb + .9], { n: 2, w: .8, h: .8 })
  }, { lowerH: .45 });
  B.push(0, 0, d / 2);
  pentRoof(B, 0, w + .4, .9, h1 + .2, .5, q);
  noren(B, -w * .12, sb + 2.15, w * .58, .72, q, { crest: 'bowl', panels: 3, z: .18 });
  for (const x of [-w / 2 - .05, w * .2]) chochin(B, x, h1 - .35, .55, { col: '#c8402c' });
  jBench(B, -w * .1, 1.1, 1.8, q);
  B.push(w / 2 + .35, 0, .45); B.cyl(0, 0, 0, .06, 2.6, '#5a3d26', 6, { bucket: 'wood' }); signBoard(B, 0, 2.55, .08, q, { w: .38, h: 1.3 }); B.pop();
  B.pop();
  jWall(B, w, d, h1, h2, s, q, {
    front: [{ kind: 'lattice', x: -w * .18, y: h1 + .45, w: w * .42, h: 1.0, slat: .08 }, { kind: 'shoji', x: w * .3, y: h1 + .45, w: .9, h: 1.0, lit: true }],
    left: [{ kind: 'shoji', x: 0, y: h1 + .5, w: .9, h: .8 }], right: [{ kind: 'shoji', x: 0, y: h1 + .5, w: .9, h: .8 }]
  }, { lower: null });
  kawaraRoof(B, w, d, h2, pitch, q, { type: 'gable', ov: .6, endOv: .45, gable: s.wall, timber: s.timber });
  if (r() < .6) for (let i = 0; i < 2; i++) barrel(B, -w / 2 - .55, 0, d * .2 - i * .8, .75);
  return { width: w + 1.6, depth: d + 2.4, floors: 2, wall: 'plaster and dark timber', roof: 'kawara gable with a front pent roof', feature: 'two-storey noodle shop with a lit front behind a bowl-crest noren, red lanterns, a bench and a tall sign' };
}

// Raised rice store (takakura): plank box on thick posts with rat-guard discs, a steep tiled roof and a ladder.
function riceStore(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 3.4 * B.plan.width, d = 3.0 * B.plan.depth, sh = 1.55 + r() * .2, top = sh + 2.2, six = w > 3.4;
  ground(B, w, d, q);
  const xs = six ? [-w / 2 + .3, 0, w / 2 - .3] : [-w / 2 + .3, w / 2 - .3];
  for (const x of xs) for (const z of [-d / 2 + .3, d / 2 - .3]) {
    rounded(B, x, .12, z, .6, .24, .6, q.pick(JSTONE), 'stone');
    B.cyl(x, .22, z, .17, sh - .2, '#5e4128', 12, { bucket: 'wood' });
    B.cyl(x, sh - .55, z, .34, .05, '#6b4a2e', 12, { bucket: 'wood' });
  }
  rounded(B, 0, sh, 0, w + .3, .2, d + .3, '#5a3d26', 'wood');
  jWall(B, w, d, sh + .1, top, s, q, { front: [{ kind: 'plank', x: 0, y: sh + .1, w: .9, h: 1.4 }], left: [{ kind: 'bar', x: 0, y: sh + 1.2, w: .5, h: .4 }] }, { plank: true });
  B.push(0, 0, d / 2); pentRoof(B, 0, 1.4, .4, sh + 1.85, .5, q, { brackets: false }); B.pop();
  kawaraRoof(B, w, d, top, .72, q, { type: 'gable', ov: .5, endOv: .4, gable: '#6b4a2e', timber: '#4a3a2c' });
  ladder(B, [0, 0, d / 2 + 1.2], [0, sh + .1, d / 2 + .1], q, .6);
  if (r() < .7) tawara(B, w / 2 + .8, d * .1, q, 3, Math.PI / 2);
  if (r() < .5) pine(B, -w / 2 - 1.2, -d * .3, 2.6, q);
  return { width: w + 2, depth: d + 1.8, floors: 1, wall: 'dark planks on thick posts', roof: 'steep kawara tile gable', feature: 'raised rice store on thick posts with rat-guard discs, a ladder and rice straw bales' };
}

export const JAPANESE_B = { kura, sento, fishhut: fishHut, noodleshop: noodleShop, ricestore: riceStore };
