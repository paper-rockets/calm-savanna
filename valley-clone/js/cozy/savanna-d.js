// Savanna family, the five buildings only on savanna-sheet-b.webp.
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { barrel } from './details.js';
import { paint, ground, plinth, mudWall, gableEnd, parapet, thatchRoof, tinRoof, row, zigzag, patches, MUD, POLE, POLE2, PLINTH, DARK, PAINT, TAU } from './savanna-kit.js';
import { pole, ladder, leanTo, canopy, table, woodpile, potGroup, plankBench, penRail, bowl, jar, basket, CLOTH } from './savanna-parts.js';
import { lowBand } from './savanna-c.js';

const { rounded, beam, wallFaces } = K;

// Little white triangles painted here and there on a face (face-local).
function dots(B, len, y0, y1, q, gaps, n = 6) {
  for (let i = 0; i < n; i++) {
    const x = (q() - .5) * (len - .6), y = y0 + q() * (y1 - y0), s = .12 + q() * .06;
    if (gaps.some(g => Math.abs(x - g.x) < g.w / 2 + .3 && y > g.y - .3 && y < g.y + g.h + .3)) continue;
    B.tri([x - s, y - s * .8, .03], [x + s, y - s * .8, .03], [x, y + s, .03], PAINT, 'render');
  }
}

// Two-storey pink mud house: set-back upper room, roof terrace under a pole pergola with a cloth, outside ladder, painted triangles.
function rooftopHouse(B, s, r, q) {
  paint(s, r, r() < .6 ? 'pink' : 'red'); s.door = r.pick(['#3e6f8e', '#3f7f86']);
  const w = 4.8 * B.plan.width, d = 4.3 * B.plan.depth, h1 = 2.9, h2 = 2.5, foot = .4, uw = w * .55, ud = d * .55, ux = -w / 2 + uw / 2 + .1, uz = -d / 2 + ud / 2 + .1;
  ground(B, w + 1, d, q);
  const open = { front: [{ kind: 'door', x: w * .05, y: foot, w: .9, h: 2.0 }, { kind: 'win', x: w * .32, y: 1.2, w: .6, h: .75, shutters: true }], left: row(d, [1.2], { n: 1, w: .55, h: .6 }), right: row(d, [1.2], { n: 1, w: .55, h: .6 }), back: row(w, [1.2], { n: 2, w: .55, h: .6 }) };
  mudWall(B, w, d, 0, h1, s, q, open, { foot });
  for (const F of wallFaces(w, d)) { B.push(F.x, 0, F.z, F.ry); dots(B, F.len, 1.0, h1 - .3, q, open[F.id] || [], 5); zigzag(B, F.len - .1, h1 - .45, .3, q, { kind: 'teeth', lines: false }); B.pop(); }
  const uopen = { front: [{ kind: 'door', x: uw * .2, y: h1 + .15, w: .8, h: 1.85 }, { kind: 'win', x: -uw * .25, y: h1 + .9, w: .55, h: .6 }], right: row(ud, [h1 + .9], { n: 1, w: .55, h: .6 }) };
  mudWall(B, uw, ud, h1, h1 + h2, s, q, uopen, { x: ux, z: uz, foot: 0 });
  parapet(B, w, d, h1, s.wall, q, { h: .35, merlons: false, spouts: true });
  B.push(ux, 0, uz); parapet(B, uw, ud, h1 + h2, s.wall, q, { h: .3, merlons: false, spouts: false }); B.pop();
  const px = w / 2 - (w - uw) / 2 + .05, pw = w - uw - .4, pd = d - .6, ph = 2.1, pz = 0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(B, [px + sx * pw / 2, h1 + .1, pz + sz * pd / 2], [px + sx * pw / 2, h1 + ph + .1, pz + sz * pd / 2], .08, q);
  for (const sz of [-1, 1]) pole(B, [px - pw / 2 - .3, h1 + ph, pz + sz * pd / 2], [px + pw / 2 + .3, h1 + ph, pz + sz * pd / 2], .07, q);
  for (let i = 0; i < 6; i++) pole(B, [px - pw / 2 - .2 + i * (pw + .4) / 5, h1 + ph + .1, pz - pd / 2 - .3], [px - pw / 2 - .2 + i * (pw + .4) / 5, h1 + ph + .1, pz + pd / 2 + .3], .05, q);
  const cl = CLOTH.sand[2];
  for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6, sag = k => .45 * Math.sin(k * Math.PI); B.quad([px - pw / 2, h1 + ph - sag(t0), pz + pd / 2 - .02 - t0 * .1], [px + pw / 2, h1 + ph - sag(t0), pz + pd / 2 - .02 - t0 * .1], [px + pw / 2, h1 + ph - sag(t1), pz + pd / 2 - .02 - t1 * .1], [px - pw / 2, h1 + ph - sag(t1), pz + pd / 2 - .02 - t1 * .1], cl, 'cloth'); }
  for (let i = 0; i < 3; i++) jar(B, px - pw * .3 + i * pw * .3, h1 + .1, pz - pd * .3, .45, q);
  ladder(B, [-w / 2 - 1.0, 0, d * .15], [-w / 2 - .05, h1 + .5, d * .15], q, .5);
  potGroup(B, -w * .3, d / 2 + .6, q, 3);
  return { width: w + 1.2, depth: d + .6, floors: 2, roof: 'flat mud roofs and a pole pergola', feature: (s.wall === MUD.red[0] ? 'red' : 'pink') + ' two-storey mud house with painted white triangles, a set-back upper room, a roof terrace under a pole pergola with a hanging cloth and an outside ladder' };
}

// Smithy: mud forge room with a tall clay chimney, joined to an open thatched workshop with benches, anvil and tools.
function forgeShed(B, s, r, q) {
  paint(s, r, r() < .5 ? 'red' : 'orange');
  const w = 7.0 * B.plan.width, d = 4.6 * B.plan.depth, h = 2.7, rw = w * .38, rx = -w / 2 + rw / 2, pitch = .85;
  ground(B, w, d, q);
  mudWall(B, rw, d, 0, h, s, q, { front: [{ kind: 'door', x: -rw * .1, y: .4, w: .85, h: 1.9 }, { kind: 'win', x: rw * .33, y: 1.25, w: .45, h: .5 }], left: row(d, [1.2], { n: 1, w: .55, h: .6 }), back: row(rw, [1.2], { n: 1, w: .55, h: .6 }) }, { x: rx, foot: .4 });
  B.push(-w / 2, 0, 0, -Math.PI / 2); gableEnd(B, d, h, d / 2 * pitch, rw, s.wall); B.pop();
  rounded(B, 0, .12, 0, w - rw - .2 + rw, .04, d, '#b9946a', 'ground');
  const ox0 = -w / 2 + rw, ox1 = w / 2;
  for (const sz of [-1, 1]) for (let i = 0; i < 3; i++) { const x = ox0 + .2 + i * (ox1 - ox0 - .35) / 2; pole(B, [x, 0, sz * (d / 2 - .1)], [x, h + .05, sz * (d / 2 - .1)], .11, q); }
  for (const sz of [-1, 1]) pole(B, [ox0, h, sz * (d / 2 - .1)], [ox1 + .1, h, sz * (d / 2 - .1)], .1, q);
  B.push(ox1 - .15, 0, 0); for (const sd of [-1, 1]) pole(B, [0, h, sd * (d / 2 - .1)], [0, h + d / 2 * pitch - .05, 0], .08, q); pole(B, [0, h + .02, -d / 2], [0, h + .02, d / 2], .07, q); pole(B, [0, h + .4, -d * .35], [0, h + .4, d * .35], .05, q); B.pop();
  const R = thatchRoof(B, w, d, h, pitch, q, { hip: false, ov: .7, endOv: .5 });
  // forge chimney rising from the back of the mud room through the roof
  const cx = rx + rw * .2, cz = -d / 2 + .5;
  B.taper(cx, 0, cz, .55, .32, R.peak + 1.3, shade(s.wall, 1.05), 8, { bucket: 'plaster' });
  B.cyl(cx, R.peak + 1.25, cz, .38, .14, shade(s.wall, .9), 8, { bucket: 'plaster' });
  B.cyl(cx, R.peak + 1.3, cz, .24, .1, DARK, 8, { bucket: 'solid' });
  // workshop inside the open part
  const wx = (ox0 + ox1) / 2;
  table(B, wx - .6, -d * .25, 2.0, .8, .9, q);
  for (let i = 0; i < 4; i++) rounded(B, wx - 1.3 + i * .45, .95, -d * .25 + (q() - .5) * .3, .3, .06, .1, q.pick(['#6b6b66', '#8a6440', '#55554f']), 'metal');
  B.cyl(wx + .9, 0, d * .05, .28, .6, POLE2, 8, { bucket: 'wood' });
  rounded(B, wx + .9, .7, d * .05, .6, .2, .28, '#3b3b38', 'metal'); B.cone(wx + 1.25, .64, d * .05, .1, .3, '#3b3b38', 8, { rz: -Math.PI / 2, bucket: 'metal' });
  rounded(B, wx - 1.3, .45, d * .15, .9, .9, .9, shade(s.wall, .9), 'plaster');
  B.box(wx - 1.3, .92, d * .15, .6, .06, .6, '#e0773a', { bucket: 'glassLit' }); B.glow(wx - 1.3, 1.0, d * .15, .7, '#ff9c4a');
  plankBench(B, wx + .3, d * .32, 1.6, q);
  barrel(B, ox1 - .5, 0, -d * .32, .9);
  for (let i = 0; i < 4; i++) pole(B, [ox1 - .5 - i * .25, 0, d / 2 - .3], [ox1 - .45 - i * .25 + (q() - .5) * .1, 1.5 + q() * .3, d / 2 - .45], .035, q);
  woodpile(B, rx, d / 2 + .7, 1.4, q, 2);
  return { width: w + 1, depth: d + 1, floors: 1, roof: 'gable thatch over room and workshop', feature: 'smithy: a mud forge room with a tall clay chimney joined to an open thatched workshop with a workbench, anvil, fire pit, tools and a barrel' };
}

// Two-storey colonial house: plaster with a blue base band, white columns, an upper balcony with a wooden rail and a tin hip roof.
function colonialHouse(B, s, r, q) {
  s.wall = r.pick(['#ece3cf', '#e9dcc0', '#efe6d4']); s.frame = r.pick(['#3f6e4a', '#4c7f68']); s.shutter = s.frame; s.door = s.frame;
  const w = 7.6 * B.plan.width, d = 4.6 * B.plan.depth, FH = 3.0, h = FH * 2, vd = 1.7, foot = .35;
  ground(B, w, d + vd, q, { dz: .7 });
  const win = (x, y) => ({ kind: 'win', x, y, w: .75, h: 1.1, glass: true, shutters: true, frame: s.frame });
  const open = {
    front: [{ kind: 'door', x: 0, y: foot + .05, w: 1.0, h: 2.2, col: s.door }, win(-w * .3, 1.1), win(w * .3, 1.1), { kind: 'door', x: 0, y: FH + .1, w: .95, h: 2.1, col: s.door }, win(-w * .3, FH + .9), win(w * .3, FH + .9)],
    back: [win(-w * .25, 1.1), win(w * .25, 1.1), win(-w * .25, FH + .9), win(w * .25, FH + .9)],
    left: [win(0, 1.1), win(0, FH + .9)], right: [win(0, 1.1), win(0, FH + .9)]
  };
  plinth(B, w, d, foot, q);
  lowBand(B, w + .02, d + .02, foot, .95, '#3d64a0', open);
  mudWall(B, w, d, .02, h, s, q, open, { foot: 0, bucket: 'render' });
  rounded(B, 0, FH, 0, w + .14, .16, d + .14, '#f3eee2', 'render');
  rounded(B, 0, foot / 2, d / 2 + vd / 2, w + .2, foot, vd + .1, PLINTH[1], 'stone');
  for (let i = 0; i < 2; i++) rounded(B, 0, (i + .5) * foot / 2, d / 2 + vd + .2 + (1 - i) * .3, 1.8, foot / 2 * (i + 1), .3, PLINTH[3], 'stone');
  const nc = 5;
  for (let i = 0; i < nc; i++) {
    const x = -w / 2 + .3 + i * (w - .6) / (nc - 1), z = d / 2 + vd - .25;
    rounded(B, x, foot + .1, z, .42, .2, .42, '#f3eee2', 'render');
    B.cyl(x, foot + .2, z, .16, FH - foot - .45, '#f3eee2', 12, { bucket: 'render' });
    rounded(B, x, FH - .18, z, .42, .16, .42, '#f3eee2', 'render');
  }
  rounded(B, 0, FH - .05, d / 2 + vd / 2, w + .2, .22, vd + .1, '#f3eee2', 'render');
  B.push(0, 0, d / 2 + vd - .1);
  for (const yy of [FH + .2, FH + .95]) pole(B, [-w / 2 - .05, yy, 0], [w / 2 + .05, yy, 0], .05, q);
  for (let i = 0; i <= Math.round(w / .16); i++) rounded(B, -w / 2 + i * w / Math.round(w / .16), FH + .55, 0, .06, .72, .06, shade(POLE, 1.1), 'wood');
  for (let i = 0; i < nc; i++) pole(B, [-w / 2 + .3 + i * (w - .6) / (nc - 1), FH + .1, -.15], [-w / 2 + .3 + i * (w - .6) / (nc - 1), h + .05, -.15], .08, q);
  B.pop();
  for (const sd of [-1, 1]) { B.push(sd * (w / 2 + .03), 0, d / 2 + vd / 2, sd * Math.PI / 2); for (const yy of [FH + .2, FH + .95]) pole(B, [-vd / 2, yy, 0], [vd / 2, yy, 0], .05, q); B.pop(); }
  B.push(0, 0, vd / 2); tinRoof(B, w, d + vd, h, .45, q, { hip: true, ov: .45, rust: .1 }); B.pop();
  return { width: w + 1, depth: d + vd + .8, floors: 2, wall: 'pale plaster with a blue base band', roof: 'corrugated tin hip', feature: 'two-storey colonial house with white columns on a stone veranda, an upper balcony with a wooden rail, green shutters and a tin hip roof' };
}

// Open thatched cattle shed: mud end wall, wooden pens and a gate, hay and a water trough.
function cattleShed(B, s, r, q) {
  paint(s, r, 'ochre');
  const w = 7.0 * B.plan.width, d = 4.6 * B.plan.depth, h = 2.4, pitch = .8;
  ground(B, w, d, q);
  rounded(B, 0, .02, 0, w, .04, d, '#c49a62', 'ground');
  mudWall(B, .5, d, 0, h, s, q, {}, { x: -w / 2 + .25, foot: .35 });
  B.push(-w / 2, 0, 0, -Math.PI / 2); gableEnd(B, d, h, d / 2 * pitch, .5, s.wall); B.pop();
  for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) { const x = -w / 2 + .6 + i * (w - .7) / 3; pole(B, [x, 0, sz * (d / 2 - .1)], [x, h + .05, sz * (d / 2 - .1)], .11, q); }
  for (const sz of [-1, 1]) pole(B, [-w / 2, h, sz * (d / 2 - .1)], [w / 2 + .1, h, sz * (d / 2 - .1)], .1, q);
  B.push(w / 2 - .05, 0, 0); for (const sd of [-1, 1]) pole(B, [0, h, sd * (d / 2 - .1)], [0, h + d / 2 * pitch - .05, 0], .08, q); pole(B, [0, h + .02, -d / 2], [0, h + .02, d / 2], .07, q); B.pop();
  thatchRoof(B, w, d, h, pitch, q, { hip: false, ov: .7, endOv: .5 });
  penRail(B, -w / 2 + .5, w / 2 - .1, d / 2 - .1, 1.1, q, { gate: w * .15 });
  penRail(B, -w / 2 + .5, w / 2 - .1, -d / 2 + .1, 1.1, q);
  B.push(w * .05, 0, 0, Math.PI / 2); penRail(B, -d / 2 + .1, d / 2 - .1, 0, 1.1, q); B.pop();
  B.push(w / 2 - .1, 0, 0, Math.PI / 2); penRail(B, -d / 2 + .1, d / 2 - .1, 0, 1.1, q, { gate: 0 }); B.pop();
  for (let i = 0; i < 4; i++) rounded(B, -w * .3 + (q() - .5) * 1.4, .2 + q() * .1, (q() - .5) * d * .5, .9 + q() * .4, .4, .7, q.pick(['#c9a14f', '#bb9346', '#d0ab5e']), 'wood', (q() - .5) * .3);
  rounded(B, w * .3, .25, -d * .3, 1.6, .4, .5, shade(s.wall, .9), 'plaster'); B.box(w * .3, .42, -d * .3, 1.4, .04, .32, '#4d6f78', { bucket: 'glass' });
  basket(B, -w / 2 - .5, 0, d * .3, 1.2, q, ['#c9a14f', '#d0ab5e']);
  return { width: w + 1.2, depth: d + 1, floors: 0, roof: 'gable thatch', feature: 'open thatched cattle shed with a mud end wall, wooden pens and gates, hay and a water trough' };
}

// Big open pavilion: a wide thatch hip roof on painted mud columns over benches and tables, on a low stone platform.
function pavilion(B, s, r, q) {
  paint(s, r, 'orange');
  const w = 7.2 * B.plan.width, d = 5.6 * B.plan.depth, h = 3.0, ph = .3, bands = [MUD.red[0], '#3d64a0', PAINT, MUD.ochre[0]];
  ground(B, w + 1, d + 1, q);
  plinth(B, w + .8, d + .8, ph, q);
  rounded(B, 0, ph - .03, 0, w + .9, .08, d + .9, '#cfb48a', 'ground');
  const cols = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) cols.push([sx * w / 2, -d / 2 + i * d / 2]);
  for (const sz of [-1, 1]) cols.push([0, sz * d / 2]);
  for (const [x, z] of cols) {
    B.cyl(x, ph, z, .24, h - ph, shade(s.wall, 1.05), 12, { bucket: 'plaster' });
    for (let k = 0; k < 4; k++) B.cyl(x, ph + .35 + k * .45, z, .255, .16, bands[(k + (x > 0 ? 1 : 0)) % bands.length], 12, { bucket: 'render' });
    rounded(B, x, h, z, .6, .14, .6, POLE, 'wood');
  }
  for (const sz of [-1, 1]) pole(B, [-w / 2 - .2, h + .1, sz * d / 2], [w / 2 + .2, h + .1, sz * d / 2], .11, q);
  for (const sx of [-1, 1]) pole(B, [sx * w / 2, h + .22, -d / 2 - .2], [sx * w / 2, h + .22, d / 2 + .2], .1, q);
  thatchRoof(B, w, d, h + .2, .72, q, { hip: true, ov: .75 });
  B.push(0, ph, 0);
  for (const z of [-d * .2, d * .2]) { table(B, 0, z, 3.2, .8, .78, q); for (const sd of [-1, 1]) plankBench(B, 0, z + sd * .7, 3.0, q); }
  for (let i = 0; i < 3; i++) bowl(B, -1 + i, .78, -d * .2, .16, q);
  B.pop();
  jar(B, w / 2 + .5, 0, d / 2 + .3, .7, q); jar(B, -w / 2 - .5, 0, d * .1, .6, q);
  return { width: w + 2, depth: d + 2, floors: 0, roof: 'wide thatch hip', feature: 'big open meeting pavilion: a wide thatch hip roof on painted mud columns over benches and tables, on a low stone platform' };
}

export const SAVANNA_D = { rooftophouse: rooftopHouse, forgeshed: forgeShed, colonialhouse: colonialHouse, cattleshed: cattleShed, pavilion };
