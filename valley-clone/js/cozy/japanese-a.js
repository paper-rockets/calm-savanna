// Japanese family, top row of japanese-sheet.webp: townhouse, thatched farmhouse, tea house, torii shrine, pagoda.
import * as THREE from 'three';
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { thatchRoof } from './savanna-kit.js';
import { paint, ground, stoneBase, jWall, kawaraRoof, pentRoof, row, shoji, latticeWin, COPPER, RED, PLASTER, JSTONE, TIMBER } from './japanese-kit.js';
import { chochin, toro, noren, pine, torii, engawa, railing, steps, shimenawa, offeringBox, signBoard, fox } from './japanese-parts.js';

const { rounded, proto } = K;

// Plaster gable end with timber posts and small paper windows (thatched farmhouse), on the left and right walls.
function gableWalls(B, w, d, y, pitch, s, q) {
  const rise = d / 2 * pitch;
  for (const sd of [-1, 1]) {
    B.push(sd * w / 2, 0, 0, sd * Math.PI / 2);
    const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, rise); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: false }); g.translate(0, 0, -.2);
    B.add(proto(g), 0, y - .02, 0, 1, 1, 1, s.wall, 0, 0, 0, 'render'); g.dispose();
    for (const yy of [y + .1, y + rise * .45]) { const half = d / 2 * (1 - (yy - y) / rise); rounded(B, 0, yy, .04, half * 2, .14, .1, s.timber, 'wood'); }
    for (const xx of [-d * .22, 0, d * .22]) { const hh = rise * (1 - Math.abs(xx) / (d / 2)) - .15; rounded(B, xx, y + hh / 2, .04, .14, hh, .1, s.timber, 'wood'); }
    for (const xx of [-d * .11, d * .11]) shoji(B, xx, y + .45, .5, .7, s, q, { cols: 2, rows: 3 });
    if (rise > 2.4) shoji(B, 0, y + rise * .55, .45, .55, s, q, { cols: 2, rows: 2 });
    B.pop();
  }
}

// Two-storey townhouse (machiya): lattice fronts, a tiled pent roof between floors, gable roof along the street.
function machiya(B, s, r, q) {
  paint(s, r, r() < .55 ? 'natural' : 'dark');
  const w = 5.0 * B.plan.width, d = 4.2 * B.plan.depth, sb = .3, h1 = sb + 2.5, h2 = h1 + 1.9, pitch = .5 + r() * .1, side = r() < .5 ? -1 : 1;
  ground(B, w, d, q);
  stoneBase(B, w + .1, d + .1, sb, q);
  jWall(B, w, d, sb, h1, s, q, {
    front: [{ kind: 'slide', x: side * w * .3, y: sb, w: 1.2, h: 1.95, lit: r() < .5 }, { kind: 'lattice', x: -side * w * .14, y: sb + .55, w: w * .45, h: 1.3, lit: r() < .4 }],
    left: [{ kind: 'lattice', x: 0, y: sb + .9, w: 1.0, h: .9 }], right: [{ kind: 'lattice', x: 0, y: sb + .9, w: 1.0, h: .9 }], back: row(w, [sb + .9], { n: 2, w: .9, h: .9 })
  }, { lowerH: .55 });
  B.push(0, 0, d / 2); pentRoof(B, 0, w + .4, .85, h1 + .2, .5, q); B.pop();
  if (r() < .6) { B.push(-w / 2, 0, 0, -Math.PI / 2); pentRoof(B, 0, d + .3, .6, h1 + .2, .5, q, { brackets: false }); B.pop(); }
  jWall(B, w, d, h1, h2, s, q, {
    front: [{ kind: 'lattice', x: 0, y: h1 + .5, w: w * .62, h: 1.0, slat: .08 }],
    left: [{ kind: 'shoji', x: 0, y: h1 + .55, w: .9, h: .8 }], right: [{ kind: 'shoji', x: 0, y: h1 + .55, w: .9, h: .8 }], back: [{ kind: 'shoji', x: 0, y: h1 + .55, w: 1.2, h: .8 }]
  }, { lower: null });
  kawaraRoof(B, w, d, h2, pitch, q, { type: 'gable', ov: .6, endOv: .45, gable: s.wall, timber: s.timber });
  if (r() < .6) { B.push(side * w * .3 - side * .9, 0, d / 2 + .15); signBoard(B, 0, h1 - .15, 0, q, { w: .36, h: 1.1 }); B.pop(); }
  if (r() < .5) chochin(B, side * (w * .3 + .85), h1 - .5, d / 2 + .3);
  return { width: w + 1.2, depth: d + 1.6, floors: 2, wall: 'cream plaster in a dark timber frame over a grey stone base', roof: 'blue-grey kawara tile gable', feature: 'two-storey townhouse with lattice windows, a sliding door and a tiled pent roof between the floors' };
}

// Thatched farmhouse (gassho): very steep straw gable with crossed ridge logs, plaster gables with small windows.
function gassho(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 6.2 * B.plan.width, d = 4.6 * B.plan.depth, sb = .45, h = sb + 2.2, pitch = 1.45 + r() * .2;
  ground(B, w, d, q);
  stoneBase(B, w + .1, d + .1, sb, q);
  jWall(B, w, d, sb, h, s, q, {
    front: [{ kind: 'slide', x: -w * .18, y: sb, w: 1.3, h: 1.8, paper: true }, { kind: 'lattice', x: w * .25, y: sb + .6, w: 1.6, h: 1.0 }, { kind: 'shoji', x: -w * .4, y: sb + .7, w: .7, h: .9 }],
    back: row(w, [sb + .7], { n: 3, kind: 'shoji', w: .9, h: .9 }), left: [{ kind: 'lattice', x: 0, y: sb + .7, w: 1.0, h: .9 }], right: [{ kind: 'lattice', x: 0, y: sb + .7, w: 1.0, h: .9 }]
  }, { lowerH: .6 });
  gableWalls(B, w, d, h, pitch, s, q);
  thatchRoof(B, w, d, h, pitch, q, { hip: false, ov: .75, endOv: .55, sticks: true, thick: .45 });
  for (let i = 0; i < 4; i++) rounded(B, -w * .18 + (i - 1.5) * .45, .06, d / 2 + .9 + (i % 2) * .2, .4, .12, .35, q.pick(JSTONE), 'stone');
  if (r() < .7) pine(B, w / 2 + 1.1, -d * .2, 3.2, q);
  return { width: w + 1.6, depth: d + 1.8, floors: 2, wall: 'cream plaster and dark timber on a stone base', roof: 'steep straw thatch with crossed ridge logs', feature: 'thatched farmhouse with a very steep straw gable, plaster gable ends with little windows and a tiled porch' };
}

// Tea house: raised floor and veranda, bamboo blinds, a round window, hip-and-gable roof with deep eaves.
function teahouse(B, s, r, q) {
  paint(s, r, 'natural');
  const w = 4.2 * B.plan.width, d = 3.3 * B.plan.depth, fy = .65, h = fy + 2.15, pitch = .55 + r() * .08, round = r() < .5 ? -1 : 1;
  ground(B, w + .8, d + .8, q);
  stoneBase(B, w, d, .3, q);
  rounded(B, 0, (fy + .3) / 2, 0, w - .05, fy - .3, d - .05, s.plank, 'wood');
  jWall(B, w, d, fy, h, s, q, {
    front: [{ kind: 'blind', x: -w * .18, y: fy + .1, w: w * .5, h: 1.8, lit: true }, { kind: 'shoji', x: w * .3, y: fy + .1, w: w * .3, h: 1.8 }],
    [round < 0 ? 'left' : 'right']: [{ kind: 'round', x: 0, y: fy + .55, w: 1.0, h: 1.0, lit: r() < .5 }],
    [round < 0 ? 'right' : 'left']: [{ kind: 'shoji', x: 0, y: fy + .6, w: 1.2, h: 1.0 }], back: row(w, [fy + .6], { n: 2, kind: 'shoji', w: .9, h: 1.0 })
  }, { lower: 'plank', lowerH: .4 });
  B.push(0, 0, d / 2); engawa(B, -w / 2 - .1, w / 2 + .1, .95, fy, q); B.pop();
  B.push(-round * w / 2, 0, 0, -round * Math.PI / 2); engawa(B, round < 0 ? -d / 2 - .95 : -d / 2, round < 0 ? d / 2 : d / 2 + .95, .8, fy, q, { posts: true }); B.pop();
  kawaraRoof(B, w, d, h, pitch, q, { type: 'irimoya', ov: 1.0, gable: s.wall, timber: s.timber });
  rounded(B, 0, .15, d / 2 + 1.3, 1.0, .3, .5, q.pick(JSTONE), 'stone');
  if (r() < .7) pine(B, round * (w / 2 + 1.0), -d * .3, 2.6, q);
  for (const xx of [-w * .42, w * .42]) if (q() < .7) { B.cyl(xx, fy, d / 2 + .7, .17, .3, '#6d4f37', 10, { bucket: 'wood' }); B.sphere(xx, fy + .45, d / 2 + .7, .26, .24, .26, '#5b7b3c', { bucket: 'leaf' }); }
  return { width: w + 2.6, depth: d + 2.6, floors: 1, wall: 'plaster and timber on a raised wooden floor', roof: 'hip-and-gable kawara tiles', feature: 'tea house with a veranda, bamboo blinds, a round window and deep hip-and-gable eaves' };
}

// Torii shrine: big vermilion gate, stone steps and lanterns, a small red shrine on a stone platform.
function toriiShrine(B, s, r, q) {
  paint(s, r, 'red');
  const pw = 5.4 * B.plan.width, pd = 4.0 * B.plan.depth, ph = .9, n = 4, run = .32, front = pd / 2 - .6;
  ground(B, pw, pd + 3.4, q, { dz: 1.2 });
  stoneBase(B, pw, pd, ph, q, { z: -.6 });
  B.push(0, 0, front + n * run); steps(B, 0, 0, 1.9, n, ph / n, run, q); B.pop();
  const sw = 2.6 * B.plan.width, sd = 2.0, sy = ph + .4, top = sy + 1.8;
  B.push(0, 0, -.9);
  rounded(B, 0, ph + .2, 0, sw + .7, .4, sd + .7, '#6b4a2e', 'wood');
  jWall(B, sw, sd, sy, top, s, q, { front: [{ kind: 'slide', x: 0, y: sy, w: 1.3, h: 1.5 }], left: [{ kind: 'lattice', x: 0, y: sy + .5, w: .8, h: .8 }], right: [{ kind: 'lattice', x: 0, y: sy + .5, w: .8, h: .8 }] }, { lower: null, posts: 1.3 });
  B.push(0, 0, sd / 2); shimenawa(B, -sw * .4, sw * .4, top - .25, .2, q); for (const sg of [-1, 1]) railing(B, sg > 0 ? .75 : -sw / 2 - .3, sg > 0 ? sw / 2 + .3 : -.75, .35, sy - .02, .5, s.timber, q, { step: .5 }); B.pop();
  for (const x of [-1, 1]) { B.push(x * (sw / 2 + .32), 0, 0, x * Math.PI / 2); railing(B, -sd / 2 - .3, sd / 2 + .3, 0, sy - .02, .5, s.timber, q); B.pop(); }
  kawaraRoof(B, sw, sd, top, .62, q, { type: 'irimoya', ov: .65, pal: COPPER, gable: PLASTER[0], timber: s.timber });
  B.pop();
  offeringBox(B, 0, front - .1, q);
  for (const sd2 of [-1, 1]) toro(B, sd2 * (pw / 2 - .5), front - .2, q, { y: ph });
  torii(B, 0, front + n * run + 1.1, 3.4 * B.plan.width, 4.2, q, { col: RED[0] });
  if (r() < .6) for (const sd2 of [-1, 1]) fox(B, sd2 * 1.25, ph, front - .3, q, { ry: -sd2 * .4, size: .8 });
  for (const sd2 of [-1, 1]) if (q() < .8) pine(B, sd2 * (pw / 2 + .9), -pd * .6, 2.8, q);
  return { width: pw + 2.4, depth: pd + 4.4, floors: 1, wall: 'vermilion posts and plaster on a stone platform', roof: 'green copper hip-and-gable', feature: 'big vermilion torii gate in front of stone steps, stone lanterns and a small shrine on a stone platform' };
}

// Three-storey pagoda: red posts and white panels, deep pyramid roofs, railed balconies and a ringed spire.
function pagoda(B, s, r, q) {
  paint(s, r, 'red');
  const base = 4.8 * B.plan.width, by = .55, sizes = [3.0, 2.55, 2.15].map(v => v * B.plan.width), hs = [1.55, 1.25, 1.15], pitch = .42;
  ground(B, base, base, q);
  stoneBase(B, base, base, by, q);
  B.push(0, 0, base / 2 + 3 * .3); steps(B, 0, 0, 1.6, 3, by / 3, .3, q); B.pop();
  let y = by;
  for (let i = 0; i < 3; i++) {
    const tw = sizes[i], top = y + hs[i];
    if (i) { rounded(B, 0, y - .05, 0, tw + .7, .12, tw + .7, shade(s.plank, .9), 'wood'); for (const F of K.wallFaces(tw + .6, tw + .6)) { B.push(F.x, 0, F.z, F.ry); railing(B, -F.len / 2, F.len / 2, 0, y, .4, s.timber, q, { step: .5 }); B.pop(); } }
    const door = i === 0 ? { kind: 'slide', x: 0, y, w: .9, h: 1.35 } : { kind: 'lattice', x: 0, y: y + .2, w: .7, h: .8 };
    jWall(B, tw, tw, y, top, s, q, { front: [door], back: [door], left: [{ ...door, kind: 'lattice', y: y + .3, h: Math.min(.9, hs[i] - .5) }], right: [{ ...door, kind: 'lattice', y: y + .3, h: Math.min(.9, hs[i] - .5) }] }, { lower: null, posts: 1.0 });
    for (const F of K.wallFaces(tw + .3, tw + .3)) { B.push(F.x, 0, F.z, F.ry); for (let x = -F.len / 2 + .2; x < F.len / 2; x += .35) rounded(B, x, top - .06, .05, .2, .14, .22, i % 2 ? '#e2c46a' : shade(s.timber, 1.1), 'wood'); B.pop(); }
    const R = kawaraRoof(B, tw, tw, top + .12, pitch, q, { type: 'hip', ov: 1.05, timber: s.timber, ridge: i === 2 });
    y = i < 2 ? R.peak - (sizes[i + 1] / 2 + .35) * pitch : R.peak;
  }
  B.cyl(0, y - .2, 0, .06, 2.6, '#7c6a3e', 8, { bucket: 'metal' });
  for (let k = 0; k < 9; k++) B.cyl(0, y + .35 + k * .19, 0, .2 - k * .008, .06, '#a98f45', 12, { bucket: 'metal' });
  B.sphere(0, y + 2.3, 0, .12, .16, .12, '#c9a24a', { bucket: 'metal' });
  for (let k = 0; k < 4; k++) B.cone(Math.sin(k * Math.PI / 2) * .12, y + 2.05, Math.cos(k * Math.PI / 2) * .12, .05, .25, '#a98f45', 6, { bucket: 'metal' });
  for (const [x, z] of [[-1, 1], [1, 1]]) toro(B, x * (base / 2 + .3), z * (base / 2 + .6), q);
  return { width: base + 2.4, depth: base + 2.4, floors: 3, wall: 'vermilion posts and white panels', roof: 'three tiers of deep kawara pyramid roofs', feature: 'three-storey pagoda with railed balconies, deep tiled roofs and a ringed bronze spire' };
}

export const JAPANESE_A = { machiya, gassho, teahouse, toriishrine: toriiShrine, pagoda };
