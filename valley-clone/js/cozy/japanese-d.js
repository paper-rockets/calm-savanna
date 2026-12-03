// Japanese family, five landmarks from japanese-sheet-b.webp: castle keep, red temple gate, bell pavilion,
// water wheel mill and fire lookout tower.
import { shade, P } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { barrel } from './details.js';
import { ladder } from './savanna-parts.js';
import { paint, ground, stoneBase, batteredBase, jWall, kawaraRoof, pentRoof, row, JSTONE, RED, GOLD, PLASTER, TAU } from './japanese-kit.js';
import { chochin, toro, pine, railing, steps, bell, waterWheel, guardian, tawara } from './japanese-parts.js';

const { rounded, beam, wallFaces } = K;

// Little gable dormer (chidori) sitting on a roof slope, facing +z (face-local at the slope).
function chidori(B, x, y, z, w, q, s) {
  B.push(x, y, z);
  B.boxB(0, -.6, -.5, w - .2, .95, 1.0, PLASTER[1], { bucket: 'render' });
  kawaraRoof(B, w - .2, 1.0, .35, .72, q, { type: 'gable', along: 'z', ov: .18, endOv: .3, gable: PLASTER[1], timber: '#3c3a38', ridge: false });
  B.pop();
}

// Castle keep: battered stone base, three white storeys with small windows, stacked tiled roofs, gable dormers, gold ridge fish.
function castleKeep(B, s, r, q) {
  paint(s, r, 'dark'); s.timber = '#3c3a38';
  const bw = 7.4 * B.plan.width, bd = 6.2 * B.plan.depth, bh = 2.6 + r() * .4;
  ground(B, bw, bd, q);
  batteredBase(B, bw, bd, bw - 1.0, bd - 1.0, bh, q);
  const tiers = [[bw - 1.4, bd - 1.4, 2.1], [bw - 2.8, bd - 2.6, 1.8], [bw - 3.9, bd - 3.6, 1.7]];
  let y = bh;
  tiers.forEach(([w, d, h], i) => {
    const top = y + h, wins = { kind: 'bar', w: .55, h: .55 }, n = Math.max(2, Math.round(w / 1.6));
    jWall(B, w, d, y, top, s, q, {
      front: row(w, [y + h * .4], { ...wins, n }), back: row(w, [y + h * .4], { ...wins, n }),
      left: row(d, [y + h * .4], { ...wins, n: Math.max(1, n - 1) }), right: row(d, [y + h * .4], { ...wins, n: Math.max(1, n - 1) })
    }, { lower: i === 0 ? 'plank' : null, lowerH: .55, timber: false, col: PLASTER[1] });
    rounded(B, 0, top - .12, 0, w + .1, .2, d + .1, '#3c3a38', 'wood');
    const last = i === 2, R = kawaraRoof(B, w, d, top, last ? .62 : .5, q, { type: last ? 'irimoya' : 'hip', ov: .75, gable: PLASTER[1], timber: '#3c3a38', ridge: last });
    if (!last) {
      const nw = tiers[i + 1][0], nd = tiers[i + 1][1], zf = (nd / 2 + d / 2) / 2 + .35, yf = R.peak - zf * (last ? .62 : .5);
      if (i === 0 || r() < .6) chidori(B, 0, yf, zf, Math.min(2.2, nw * .5), q, s);
      y = R.peak - (nd / 2 + .3) * .5;
    } else for (const sd of [-1, 1]) {
      const x = sd * (R.xg + .15);
      B.push(x, R.peak + .45, 0, 0, 0, sd * .3);
      B.sphere(0, .15, 0, .12, .32, .1, GOLD, { bucket: 'metal' });
      B.cone(0, .42, 0, .1, .3, GOLD, 6, { bucket: 'metal' });
      B.pop();
    }
  });
  B.push(0, 0, bd / 2); B.boxB(0, 0, -.25, 1.5, 1.9, .5, '#2a221c', { bucket: 'solid' }); rounded(B, 0, 1.95, .05, 1.9, .3, .3, '#3c3a38', 'wood'); B.pop();
  if (r() < .7) pine(B, bw / 2 + 1.0, bd * .3, 3.0, q);
  return { width: bw + 1.6, depth: bd + 1.4, floors: 3, wall: 'white plaster storeys on a battered stone base', roof: 'stacked kawara roofs with gable dormers', feature: 'castle keep with a sloping stone base, three white storeys, small barred windows, gable dormers and gold ridge fish' };
}

// Red two-storey temple gate: lacquered posts, open middle bay, guardian statues, railed upper hall, two big tiled roofs.
function templeGate(B, s, r, q) {
  paint(s, r, 'red');
  const w = 6.0 * B.plan.width, d = 3.4 * B.plan.depth, pb = .35, h1 = pb + 2.9, bay = w / 3;
  ground(B, w, d + 1, q);
  stoneBase(B, w + .8, d + .8, pb, q);
  for (const sd of [-1, 1]) { B.push(0, 0, sd * (d / 2 + .4 + 2 * .3), sd > 0 ? 0 : Math.PI); steps(B, 0, 0, bay - .2, 2, pb / 2, .3, q); B.pop(); }
  const xs = [-w / 2, -bay / 2, bay / 2, w / 2];
  for (const x of xs) for (const z of [-d / 2, 0, d / 2]) {
    rounded(B, x, pb + .06, z, .55, .12, .55, q.pick(JSTONE), 'stone');
    B.cyl(x, pb, z, .2, h1 - pb, s.timber, 12, { bucket: 'wood' });
  }
  for (const z of [-d / 2, d / 2]) for (const yy of [h1 - .2, pb + 2.2]) rounded(B, 0, yy, z, w + .4, .22, .22, s.timber, 'wood');
  for (const x of xs) rounded(B, x, h1 - .2, 0, .22, .22, d + .4, s.timber, 'wood');
  // side bays: lattice fronts with a guardian inside
  for (const sd of [-1, 1]) {
    const cx = sd * bay;
    for (const z of [-d / 2, d / 2]) { B.push(cx, 0, z, z > 0 ? 0 : Math.PI); for (let x = -bay / 2 + .25; x < bay / 2 - .15; x += .16) rounded(B, x, pb + 1.05, 0, .06, 1.4, .06, shade(s.timber, .85), 'wood'); railing(B, -bay / 2 + .2, bay / 2 - .2, 0, pb + .3, 1.5, s.timber, q, { step: bay, mid: true }); B.pop(); }
    rounded(B, sd * (w / 2 - .05), pb + 1.2, 0, .1, 2.0, d, PLASTER[0], 'render');
    guardian(B, cx, pb, 0, q, { ry: 0, size: 1.15 });
    chochin(B, cx, h1 - .7, d / 2 + .05, { size: 1.1 });
  }
  // bracket blocks under the lower eave
  for (const F of wallFaces(w + .3, d + .3)) { B.push(F.x, 0, F.z, F.ry); for (let x = -F.len / 2 + .2; x < F.len / 2; x += .4) rounded(B, x, h1 - .08, .05, .22, .14, .26, x % .8 < .4 ? GOLD : shade(s.timber, 1.1), 'wood'); B.pop(); }
  const R1 = kawaraRoof(B, w, d, h1 + .15, .42, q, { type: 'hip', ov: .95, timber: s.timber, ridge: false });
  const uw = w - .9, ud = d - .7, uy = R1.peak - (ud / 2 + .4) * .42;
  rounded(B, 0, uy - .05, 0, uw + .9, .14, ud + .9, shade(s.timber, .8), 'wood');
  for (const F of wallFaces(uw + .8, ud + .8)) { B.push(F.x, 0, F.z, F.ry); railing(B, -F.len / 2, F.len / 2, 0, uy, .55, s.timber, q, { step: .5 }); B.pop(); }
  const uh = uy + 1.75;
  jWall(B, uw, ud, uy, uh, s, q, {
    front: row(uw, [uy + .35], { n: 3, kind: 'lattice', w: .9, h: 1.0 }), back: row(uw, [uy + .35], { n: 3, kind: 'lattice', w: .9, h: 1.0 }),
    left: [{ kind: 'lattice', x: 0, y: uy + .35, w: .9, h: 1.0 }], right: [{ kind: 'lattice', x: 0, y: uy + .35, w: .9, h: 1.0 }]
  }, { lower: null, posts: 1.0 });
  for (const F of wallFaces(uw + .3, ud + .3)) { B.push(F.x, 0, F.z, F.ry); for (let x = -F.len / 2 + .2; x < F.len / 2; x += .4) rounded(B, x, uh - .08, .05, .22, .14, .26, GOLD, 'wood'); B.pop(); }
  kawaraRoof(B, uw, ud, uh + .15, .58, q, { type: 'irimoya', ov: 1.1, gable: PLASTER[0], timber: s.timber });
  B.push(0, 0, d / 2 + .02); rounded(B, 0, h1 - .75, .1, 1.1, .5, .08, '#2a221c', 'solid'); rounded(B, 0, h1 - .75, .15, .9, .34, .02, GOLD, 'metal'); B.pop();
  for (const sd of [-1, 1]) if (q() < .7) toro(B, sd * (w / 2 + .8), d / 2 + 1.3, q);
  return { width: w + 2.6, depth: d + 3.2, floors: 2, wall: 'vermilion lacquered posts and white panels', roof: 'two deep kawara roofs, hip below and hip-and-gable above', feature: 'two-storey red temple gate with an open middle bay, guardian statues, a railed upper hall and gold bracket blocks' };
}

// Bell pavilion: stone base with steps, four splayed posts, a big bronze bell and its striking log, deep hip-and-gable roof.
function bellPavilion(B, s, r, q) {
  paint(s, r, 'natural');
  const bw = 4.2 * B.plan.width, bh = 1.0 + r() * .3, pw = 2.9 * B.plan.width, ph = 3.7, n = 4, run = .3;
  ground(B, bw, bw + 1, q, { dz: .5 });
  if (r() < .5) batteredBase(B, bw, bw, bw - .4, bw - .4, bh, q); else stoneBase(B, bw, bw, bh, q);
  B.push(0, 0, bw / 2 + n * run - (bw - (bw - .4)) / 4); steps(B, 0, 0, 1.4, n, bh / n, run, q); B.pop();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    rounded(B, sx * pw / 2 * 1.08, bh + .06, sz * pw / 2 * 1.08, .45, .12, .45, q.pick(JSTONE), 'stone');
    beam(B, [sx * pw / 2 * 1.08, bh, sz * pw / 2 * 1.08], [sx * pw / 2, bh + ph, sz * pw / 2], .26, .26, s.timber);
  }
  for (const F of wallFaces(pw * 1.05, pw * 1.05)) { B.push(F.x, 0, F.z, F.ry); rounded(B, 0, bh + ph - .15, 0, F.len + .4, .22, .2, s.timber, 'wood'); rounded(B, 0, bh + ph - .6, 0, F.len, .16, .14, s.timber, 'wood'); B.pop(); }
  for (const F of wallFaces(pw * 1.08 + .3, pw * 1.08 + .3)) { B.push(F.x, 0, F.z, F.ry); if (F.id === 'front') for (const sg of [-1, 1]) railing(B, sg > 0 ? .6 : -F.len / 2, sg > 0 ? F.len / 2 : -.6, 0, bh, .5, s.timber, q, { step: .5 }); else railing(B, -F.len / 2, F.len / 2, 0, bh, .5, s.timber, q, { step: .5 }); B.pop(); }
  rounded(B, 0, bh + ph - .02, 0, .3, .26, pw + .3, s.timber, 'wood');
  bell(B, 0, bh + ph - .12, 0, 1.2);
  // striking log hung by two ropes
  const lz = .9, ly = bh + 1.75;
  for (const x of [-.5, .5]) B.cyl(.75 + x, ly, lz, .012, bh + ph - .2 - ly, '#c9b27a', 6, { bucket: 'wood' });
  B.cyl(.0, ly, lz, .11, 1.6, '#8a6a48', 10, { rz: -Math.PI / 2, bucket: 'wood' });
  kawaraRoof(B, pw, pw, bh + ph, .6, q, { type: 'irimoya', ov: 1.0, gable: PLASTER[0], timber: s.timber });
  if (r() < .6) pine(B, -bw / 2 - .9, -bw * .2, 2.8, q);
  return { width: bw + 1.6, depth: bw + 2.4, floors: 1, wall: 'open timber frame on a stone base', roof: 'deep kawara hip-and-gable', feature: 'bell pavilion with a big bronze bell, a hanging striking log and railings on a stone base' };
}

// Mill with a big water wheel turned by a wooden flume, stone footing, pool and rice sacks.
function riceMill(B, s, r, q) {
  paint(s, r, 'natural');
  B.push(-1.1, 0, 0);
  const w = 4.6 * B.plan.width, d = 3.8 * B.plan.depth, sb = .5, h = sb + 2.6, side = 1, R = 1.75, ww = .55; r();
  ground(B, w + 2.6, d, q);
  stoneBase(B, w + .1, d + .1, sb, q);
  jWall(B, w, d, sb, h, s, q, {
    front: [{ kind: 'plank', x: -side * w * .22, y: sb, w: 1.1, h: 1.85 }, { kind: 'lattice', x: side * w * .2, y: sb + .8, w: 1.0, h: .9 }],
    back: row(w, [sb + .9], { n: 2, w: .8, h: .8 }), [side > 0 ? 'left' : 'right']: [{ kind: 'lattice', x: 0, y: sb + .9, w: .9, h: .8 }]
  }, { lowerH: .7 });
  B.push(-side * w * .22, 0, d / 2); pentRoof(B, 0, 1.8, .7, sb + 2.25, .5, q); B.pop();
  kawaraRoof(B, w, d, h, .6, q, { type: 'gable', ov: .55, endOv: .45, gable: s.wall, timber: s.timber });
  // wheel on the side wall, a pool under it, the flume coming in over the top
  const wx = side * (w / 2 + ww / 2 + .8), wy = R + .25;
  B.cyl(side * w / 2, wy, 0, .12, wx - side * w / 2, '#4b3a2a', 10, { rz: -side * Math.PI / 2, bucket: 'wood' });
  B.push(wx, 0, 0, Math.PI / 2);
  waterWheel(B, 0, wy, 0, R, ww, q, { turn: r() * TAU });
  B.pop();
  rounded(B, wx, .08, 0, ww + 1.6, .2, 2 * R + .8, q.pick(JSTONE), 'stone');
  B.box(wx, .2, 0, ww + 1.0, .04, 2 * R + .2, '#5f8fa0', { bucket: 'glass' });
  for (const sd of [-1, 1]) { B.push(wx + sd * (ww / 2 + .65), 0, 0); stoneBase(B, .5, 2 * R + .8, .7, q); B.pop(); }
  const fy = wy + R + .15, fz0 = -d / 2 - 1.6, fz1 = -R * .35;
  rounded(B, wx, fy, (fz0 + fz1) / 2, .5, .12, fz1 - fz0, '#6b4a2e', 'wood');
  for (const sd of [-1, 1]) rounded(B, wx + sd * .22, fy + .15, (fz0 + fz1) / 2, .06, .3, fz1 - fz0, '#6b4a2e', 'wood');
  B.box(wx, fy + .08, (fz0 + fz1) / 2, .36, .03, fz1 - fz0, '#5f8fa0', { bucket: 'glass' });
  for (const z of [fz0 + .3, fz0 + 1.3]) B.boxB(wx, 0, z, .14, fy, .14, s.timber, { bucket: 'wood' });
  for (let i = 0; i < 6; i++) { const a = 1.85 + i * .24; B.box(wx, wy + Math.sin(a) * (R + .1), Math.cos(a) * (R + .1), .3, .32, .06, '#7fb2c8', { bucket: 'glass', rx: -a }); }
  for (let k = 0; k < 4; k++) B.box(wx, wy * .5 + k * .1, -R - .05 + k * .02, .28, wy * .9 - k * .2, .05, '#8cc0d4', { bucket: 'glass' });
  tawara(B, -side * (w / 2 + .7), d * .1, q, 3, Math.PI / 2);
  if (r() < .6) B.cyl(side * w * .1, 0, d / 2 + .9, .5, .25, '#9c9a92', 16, { rx: Math.PI / 2, bucket: 'stone' });
  if (r() < .6) barrel(B, -side * (w / 2 + .5), 0, d / 2 - .1, .8);
  B.pop();
  return { width: w + 4.0, depth: d + 2.4, floors: 1, wall: 'plaster, timber and planks on a stone footing', roof: 'kawara tile gable', feature: 'water mill with a big wooden wheel fed by a flume, a stone pool, a tiled door hood and rice sacks' };
}

// Fire lookout tower: four splayed timber legs with cross braces, a ladder, a railed platform, a little roof and an alarm bell.
function fireLookout(B, s, r, q) {
  paint(s, r, 'natural');
  const b = 2.7 * B.plan.width, t = 1.6, H = 6.4 + r() * .8, lv = 3;
  ground(B, b + 1, b + 1, q);
  const at = (sx, sz, y) => { const k = y / H, hw = (b + (t - b) * k) / 2; return [sx * hw, y, sz * hw]; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { rounded(B, sx * b / 2, .15, sz * b / 2, .55, .3, .55, q.pick(JSTONE), 'stone'); beam(B, at(sx, sz, .25), at(sx, sz, H + .1), .22, .22, s.timber); }
  for (let i = 0; i < lv; i++) {
    const y0 = .6 + i * (H - .6) / lv, y1 = .6 + (i + 1) * (H - .6) / lv;
    for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) {
      beam(B, at(ax, az, y0), at(bx, bz, y1), .1, .1, shade(s.timber, 1.1));
      beam(B, at(bx, bz, y0), at(ax, az, y1), .1, .1, shade(s.timber, 1.1));
      beam(B, at(ax, az, y1), at(bx, bz, y1), .14, .14, s.timber);
    }
  }
  rounded(B, 0, H, 0, t + .9, .14, t + .9, shade(s.plank, 1.05), 'wood');
  for (const F of wallFaces(t + .8, t + .8)) { B.push(F.x, 0, F.z, F.ry); railing(B, -F.len / 2, F.len / 2, 0, H + .07, .8, s.timber, q, { step: .45 }); B.pop(); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.boxB(sx * t / 2, H, sz * t / 2, .14, 1.75, .14, s.timber, { bucket: 'wood' });
  kawaraRoof(B, t, t, H + 1.75, .55, q, { type: 'hip', ov: .5, timber: s.timber });
  ladder(B, [.0, 0, b / 2 + .9], [0, H + .05, t / 2 + .15], q, .55);
  const side = r() < .5 ? 1 : -1;
  beam(B, [side * t / 2, H + 1.4, t / 2], [side * (t / 2 + .7), H + 1.4, t / 2 + .1], .1, .1, s.timber);
  bell(B, side * (t / 2 + .65), H + 1.35, t / 2 + .1, .32);
  if (r() < .6) { B.cyl(-side * b / 2 - .5, 0, b * .3, .3, .6, '#6b4a2e', 12, { bucket: 'wood' }); B.cyl(-side * b / 2 - .5, .58, b * .3, .27, .03, '#5f8fa0', 12, { bucket: 'glass' }); }
  return { width: b + 1.8, depth: b + 2.0, floors: 1, wall: 'open braced timber legs', roof: 'small kawara pyramid', feature: 'fire lookout tower with braced splayed legs, a ladder, a railed platform, a little tiled roof and an alarm bell' };
}

export const JAPANESE_D = { castlekeep: castleKeep, templegate: templeGate, bellpavilion: bellPavilion, ricemill: riceMill, firelookout: fireLookout };
