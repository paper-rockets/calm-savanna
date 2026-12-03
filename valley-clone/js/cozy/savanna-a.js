// Savanna family, top row of savanna-sheet-a.webp: huts, mud house, granary and the stick kraal.
import { shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { paint, ground, roundWall, thatchCone, mudWall, mudGables, thatchRoof, row, PLINTH, POLE, TAU } from './savanna-kit.js';
import { pole, ladder, stilts, wovenDrum, potGroup, woodpile, jar, basket } from './savanna-parts.js';

const { rounded } = K;

// Round mud hut with a painted zigzag band, stone footing and a tall straw cone.
function roundHut(B, s, r, q) {
  paint(s, r, r() < .8 ? 'orange' : 'ochre');
  const rad = 2.0 * B.plan.width, h = 2.35 + r() * .2, zk = r() < .6 ? 'zig' : 'teeth';
  ground(B, rad * 2, rad * 2, q);
  roundWall(B, rad, h, s, q, { door: 0, dw: .9, dh: 1.75, wins: r() < .5 ? [{ k: 4, y: 1.1, w: .5, h: .55 }] : [{ k: 12, y: 1.1, w: .5, h: .55 }], zig: .85, zkind: zk });
  thatchCone(B, h + .05, rad + .75, rad * 1.25 + .4, q);
  potGroup(B, rad * .9, rad + .5, q, 2);
  if (r() < .6) woodpile(B, -rad - .5, -.4, 1.1, q, 2);
  return { width: rad * 2 + 1.5, depth: rad * 2 + 1.5, floors: 1, feature: 'round orange mud hut with a painted ' + (zk === 'zig' ? 'zigzag' : 'triangle') + ' band, stone footing and a tall straw cone roof' };
}

// A big round hut joined to a smaller one, both thatched, sharing the painted band.
function twinHut(B, s, r, q) {
  paint(s, r, 'orange');
  const R1 = 1.9 * B.plan.width, R2 = R1 * (.62 + r() * .08), h1 = 2.3, h2 = 2.0, side = r() < .5 ? 1 : -1;
  const x1 = -side * R1 * .35, x2 = x1 + side * (R1 + R2 * .8), z2 = -R2 * .35;
  ground(B, R1 * 2 + R2 * 2, R1 * 2, q);
  B.push(x1, 0, 0); roundWall(B, R1, h1, s, q, { door: 0, dh: 1.7, wins: [{ k: side > 0 ? 13 : 3, y: 1.1, w: .45, h: .5 }], zig: .85 }); thatchCone(B, h1 + .05, R1 + .7, R1 * 1.3 + .4, q); B.pop();
  B.push(x2, 0, z2); roundWall(B, R2, h2, s, q, { door: 99, wins: [{ k: 0, y: 1.0, w: .45, h: .5 }], zig: .75 }); thatchCone(B, h2 + .05, R2 + .6, R2 * 1.45 + .4, q); B.pop();
  // the doorway between them is hidden under the eaves: just a short mud link wall
  rounded(B, (x1 + x2) / 2, h2 * .45, z2 * .5, Math.abs(x2 - x1) * .55, h2 * .9, R2, s.wall, 'plaster');
  potGroup(B, x2 + side * .2, R2 + .6, q, 2);
  return { width: R1 * 2 + R2 * 2 + 1.5, depth: R1 * 2 + 1.5, floors: 1, feature: 'big round mud hut joined to a smaller one, both with straw cone roofs and a painted zigzag band' };
}

// Rectangular mud house on a stone footing with a thick gabled thatch roof and crossed ridge sticks.
function mudHouse(B, s, r, q) {
  paint(s, r, r() < .6 ? 'orange' : 'ochre');
  const w = 5.4 * B.plan.width, d = 4.0 * B.plan.depth, h = 2.75, foot = .5, pitch = .95 + r() * .15;
  ground(B, w, d, q);
  mudWall(B, w, d, 0, h, s, q, {
    front: [{ kind: 'door', x: w * .12, y: foot, w: .95, h: 1.95 }, { kind: 'win', x: -w * .3, y: 1.25, w: .6, h: .65 }, { kind: 'win', x: w * .38, y: 1.25, w: .6, h: .65 }],
    left: row(d, [1.25], { n: 1, w: .6, h: .65 }), right: row(d, [1.25], { n: 1, w: .6, h: .65 }), back: row(w, [1.25], { n: 2, w: .6, h: .65 })
  }, { foot });
  mudGables(B, w, d, h, pitch, s.wall, q);
  thatchRoof(B, w, d, h, pitch, q, { hip: false, ov: .65, endOv: .45 });
  potGroup(B, -w * .45, d / 2 + .7, q, 3);
  if (r() < .5) woodpile(B, w / 2 + .6, -d * .2, 1.2, q);
  return { width: w + 1.3, depth: d + 1.3, floors: 1, feature: 'rectangular mud house on a rough stone footing with a gabled thatch roof and crossed ridge sticks' };
}

// Woven grain store on stilts with a thatch cone and a ladder up to its little door.
function granary(B, s, r, q) {
  paint(s, r, 'orange');
  const rad = 1.4 * B.plan.width, sh = 1.4 + r() * .2, bh = 1.9;
  ground(B, rad * 2 + 1, rad * 2 + 1, q);
  stilts(B, rad * 1.9, rad * 1.9, sh, q, { nx: 3, nz: 3 });
  rounded(B, 0, sh + .32, 0, rad * 2.4, .14, rad * 2.4, shade('#8b6842', 1.05), 'wood');
  for (let i = 0; i < 9; i++) rounded(B, -rad * 1.1 + i * rad * 2.2 / 8, sh + .41, 0, .2, .05, rad * 2.35, shade('#9b7448', .9 + q() * .2), 'wood');
  wovenDrum(B, sh + .44, rad, bh, q);
  thatchCone(B, sh + .44 + bh, rad + .65, rad * 1.2 + .5, q);
  ladder(B, [.35, 0, rad + 1.4], [.1, sh + .5, rad + .15], q, .55);
  if (r() < .7) for (let i = 0; i < 2; i++) basket(B, -rad - .4 + i * .6, 0, rad + .6, 1.1, q, ['#d4a24c', '#e8c070', '#c58a45']);
  return { width: rad * 2.4 + 1, depth: rad * 2.4 + 1.4, floors: 1, feature: 'woven basket granary on stilts with a thatch cone roof and a ladder up to its door' };
}

// Ring fence of rough sticks woven with bands, with a plank gate at the front.
function kraal(B, s, r, q) {
  const R = 4.0 * B.plan.width, gw = 1.6, ga = 0;
  rounded(B, 0, -.15, 0, R * 2 + 2, .3, R * 2 + 2, '#d6b27c', 'ground');
  rounded(B, 0, .01, 0, R * 2 - .4, .02, R * 2 - .4, '#cda36a', 'ground');
  const n = Math.round(TAU * R / .32), inGate = a => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < gw / R / 2;
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n + (q() - .5) * .02; if (inGate(a)) continue;
    const rr = R + (q() - .5) * .12, hh = 1.2 + q() * .55, lean = (q() - .5) * .14;
    pole(B, [Math.sin(a) * rr, 0, Math.cos(a) * rr], [Math.sin(a + lean * .1) * (rr + lean), hh, Math.cos(a + lean * .1) * (rr + lean)], .045 + q() * .025, q);
  }
  const seg = 28;
  for (const [yy, rr] of [[.45, R + .05], [.9, R - .05], [1.2, R + .02]])
    for (let i = 0; i < seg; i++) {
      const a0 = i * TAU / seg, a1 = (i + 1) * TAU / seg; if (inGate(a0) || inGate(a1)) continue;
      pole(B, [Math.sin(a0) * rr, yy + (q() - .5) * .08, Math.cos(a0) * rr], [Math.sin(a1) * rr, yy + (q() - .5) * .08, Math.cos(a1) * rr], .035, q);
    }
  for (let i = 0; i < 10; i++) { const a = q() * TAU; if (inGate(a)) continue; pole(B, [Math.sin(a) * R, .1, Math.cos(a) * R], [Math.sin(a + .25) * R, 1.3, Math.cos(a + .25) * R], .03, q); }
  // gate: two thick posts and a plank leaf standing half open
  const gx = gw / 2 + .05;
  for (const sd of [-1, 1]) pole(B, [sd * gx, 0, R], [sd * gx, 1.9, R], .1, q);
  B.push(gx, 0, R, -.8);
  for (let i = 0; i < 5; i++) rounded(B, -.15 - i * .29, .78, .04, .2, 1.45 + (i % 2) * .1, .06, shade('#8b6842', .9 + q() * .2), 'wood');
  for (const yy of [.35, 1.2]) rounded(B, -.7, yy, .09, 1.45, .1, .06, POLE, 'wood');
  B.pop();
  for (let i = 0; i < 3; i++) rounded(B, -R * .4 + i * .7, .15, -R * .3 + (q() - .5) * .4, .6, .3, .5, q.pick(['#c9a14f', '#bb9346']), 'wood', (q() - .5) * .3);
  jar(B, R * .4, 0, -R * .5, .7, q);
  for (let i = 0; i < 4; i++) rounded(B, -R * .6 + q() * R * 1.2, .05, -R * .2 + q() * R * .6, .3, .1, .25, q.pick(PLINTH), 'stone');
  return { width: R * 2 + 2, depth: R * 2 + 2, floors: 0, feature: 'ring fence of rough sticks woven with bands of branches and a plank gate, for keeping cattle at night' };
}

export const SAVANNA_A = { roundhut: roundHut, twinhut: twinHut, mudhouse: mudHouse, granary, kraal };
