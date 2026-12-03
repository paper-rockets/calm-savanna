// More landmarks: the market hall (open arcade below, a room above, clock on top)
// and old ruins (a roofless chapel with broken walls, ivy and fallen stones).
// H = helpers handed over from buildings.js: TEX, texFor, faceList, windowAt, hipRoof.
import { P, shade } from './builder.js';
import { leafVine } from './leaf-clump.js';

const SNOW = '#f5f8fb';

export function buildMarketHall(B, b, s, ctx, T, rng, H) {
  const W = b.w, D = b.d, kind = s.walls[0], wall = s.wallCols[0];
  const stone = T.colors.stone[0];
  const wooden = kind === 'wood' || kind === 'timber';
  const pillar = wooden ? s.timber : stone;
  B.mat = H.TEX.stone; B.boxB(0, -ctx.drop, 0, W + 0.3, ctx.drop + 0.35, D + 0.3, s.plinthCol); B.mat = 0;
  const y0 = 0.35, ph = 3.3;
  // open ground floor: a ring of pillars carrying a beam
  const nx = Math.max(3, Math.round(W / 2.8)), nz = Math.max(2, Math.round(D / 2.8));
  const xs = [...Array(nx + 1)].map((_, i) => -W / 2 + 0.35 + i * (W - 0.7) / nx);
  const zs = [...Array(nz + 1)].map((_, i) => -D / 2 + 0.35 + i * (D - 0.7) / nz);
  const post = (x, z) => {
    B.mat = wooden ? H.TEX.wood : H.TEX.stone;
    B.boxB(x, y0, z, 0.55, ph, 0.55, pillar);
    B.mat = 0;
    B.boxB(x, y0, z, 0.75, 0.3, 0.75, shade(pillar, 0.9));
    B.boxB(x, y0 + ph - 0.3, z, 0.75, 0.3, 0.75, shade(pillar, 1.08));
  };
  for (const x of xs) for (const z of [zs[0], zs[zs.length - 1]]) post(x, z);
  for (const z of zs.slice(1, -1)) for (const x of [xs[0], xs[xs.length - 1]]) post(x, z);
  // little arches between the front and back pillars
  for (const z of [zs[0], zs[zs.length - 1]]) for (let i = 0; i < nx; i++) {
    const cx = (xs[i] + xs[i + 1]) / 2, span = xs[i + 1] - xs[i] - 0.55;
    B.add(P.halfCyl, cx, y0 + ph - span / 2 - 0.1, z, span, 0.5, span, shade(pillar, 1.05), -Math.PI / 2);
  }
  B.boxB(0, y0 + ph, 0, W, 0.4, D, shade(pillar, 0.92));
  // the room upstairs
  const uy = y0 + ph + 0.4, uh = 2.8;
  B.mat = H.texFor(kind === 'timber' ? 'plaster' : kind); B.boxB(0, uy, 0, W - 0.3, uh, D - 0.3, wall); B.mat = 0;
  for (const F of H.faceList(W - 0.3, D - 0.3)) {
    B.push(F.x, 0, F.z, F.rot);
    const n = Math.max(1, Math.floor(F.len / 2.4));
    for (let i = 0; i < n; i++) H.windowAt(B, -F.len / 2 + (i + 0.5) * F.len / n, uy + 0.7, 0.9, 1.3, s, { lit: rng() < 0.5, noShutters: true });
    B.pop();
  }
  const info = H.hipRoof(B, W - 0.3, D - 0.3, uy + uh, { ...s.roof, type: 'hip', pitch: Math.min(0.9, Math.max(0.5, s.roof.pitch)), ov: 0.5 }, s);
  // clock turret
  const cy = info.yr - 0.5;
  B.boxB(0, cy, 0, 1.5, 1.8, 1.5, s.trim);
  for (const [x, z, rot] of [[0, 0.76, 0], [0, -0.76, Math.PI]]) {
    B.push(x, 0, z, rot);
    B.cyl(0, cy + 1.0, 0, 0.5, 0.06, '#fbf7ec', 16, { rx: Math.PI / 2 });
    B.box(0, cy + 1.13, 0.05, 0.05, 0.3, 0.03, '#2a2622'); B.box(0.1, cy + 1.0, 0.05, 0.24, 0.05, 0.03, '#2a2622');
    B.pop();
  }
  B.cone(0, cy + 1.8, 0, 1.25, 1.6, s.snow ? SNOW : s.roof.color, 4);
  B.cyl(0, cy + 3.3, 0, 0.04, 0.8, '#d9b44a', 6);
  B.box(0.18, cy + 3.9, 0, 0.45, 0.2, 0.03, '#d9b44a');
  // market stalls under the arches: tables with fruit, veg and flowers
  const goods = ['#e63946', '#ff9f1c', '#ffd23f', '#6fbf4a', '#b06ad0', '#f7a1c4'];
  for (let i = 0; i < nx; i++) {
    if (rng() < 0.25) continue;
    const cx = (xs[i] + xs[i + 1]) / 2;
    for (const sz of [-1, 1]) {
      const z = sz * (D / 2 - 1.6);
      B.boxB(cx, y0, z, 1.6, 0.8, 0.8, '#8a6a4a');
      for (let k = 0; k < 6; k++) B.sphere(cx - 0.6 + (k % 3) * 0.6, y0 + 0.92, z - 0.2 + Math.floor(k / 3) * 0.4, 0.16, 0.14, 0.16, rng.pick(goods), { proto: P.sph0 });
    }
  }
  return { yr: cy + 4.2 };
}

export function buildRuins(B, b, s, ctx, T, rng, H) {
  const W = Math.min(b.w * 0.8, 11), D = Math.min(b.d * 0.55, 7);
  const stone = shade(T.colors.stone[0], 0.9);
  const hmax = rng.range(3.5, 5.5);
  const ivy = ['#4f8a3a', '#5f9a44', '#3f7a32'];
  B.box(0, 0.04, 0, W - 0.6, 0.08, D - 0.6, s.snow ? SNOW : '#9a9484');
  // broken walls: built in short pieces, each a different height, some missing
  for (const F of H.faceList(W, D)) {
    B.push(F.x, 0, F.z, F.rot);
    const segW = 0.9, n = Math.max(2, Math.round(F.len / segW)), w = F.len / n;
    const back = F.id === 'back';
    for (let i = 0; i < n; i++) {
      const x = -F.len / 2 + (i + 0.5) * w;
      const mid = 1 - Math.abs(x) / (F.len / 2);
      if (F.id === 'front' && Math.abs(x) < 1.0) continue;            // the old doorway
      if (rng() < 0.12) continue;                                      // fallen away
      let h = hmax * (0.25 + 0.75 * rng()) * (back ? 0.8 + mid * 0.7 : 1);
      if (i === 0 || i === n - 1) h = Math.max(h, hmax * 0.8);         // corners last longest
      const c = shade(stone, 0.88 + rng() * 0.2);
      B.mat = H.TEX.stone;
      const win = !back && F.id !== 'front' && i % 3 === 1 && h > 3;   // a window hole
      if (win) { B.boxB(x, -ctx.drop, 0, w + 0.02, ctx.drop + 1.3, 0.7, c); B.boxB(x, 2.7, 0, w + 0.02, h - 2.7, 0.7, c); }
      else B.boxB(x, -ctx.drop, 0, w + 0.02, ctx.drop + h, 0.7, c);
      B.mat = 0;
      if (s.snow) B.boxB(x, h, 0, w, 0.12, 0.72, SNOW);
      else if (rng() < 0.35) leafVine(B, x, h * (0.55 + rng() * 0.4), { z: 0.37, spread: Math.min(0.9, w), leaf: 0.26, color: rng.pick(ivy), density: 6, shoots: 2, seed: Math.round(x * 311 + h * 97 + i * 13) || 1 });
    }
    B.pop();
  }
  // the stump of a round tower at one corner
  const tx = (rng() < 0.5 ? -1 : 1) * W / 2, tz = -D / 2, th = hmax * 1.25;
  B.mat = H.TEX.stone; B.cyl(tx, -ctx.drop, tz, 1.3, ctx.drop + th, stone, 12); B.mat = 0;
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; if (rng() < 0.4) continue; B.boxB(tx + Math.cos(a) * 1.0, th, tz + Math.sin(a) * 1.0, 0.6, 0.4 + rng() * 0.8, 0.5, stone, { ry: -a }); }
  // ivy climbing the outside of the tower stump (turned so its leaves face away from the stone)
  if (!s.snow) { B.push(tx, 0, tz, Math.PI / 4); leafVine(B, 0, th * 0.85, { z: 1.24, spread: 1.5, leaf: 0.28, color: ivy[0], density: 7, shoots: 3, seed: Math.round(tx * 53 + tz * 29 + th * 7) || 1 }); B.pop(); }
  // fallen blocks lying in the grass
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, d = rng.range(0.4, 1.3) * (W / 2 + 1.5);
    B.box(Math.cos(a) * d, 0.2, Math.sin(a) * d * 0.8, 0.5 + rng() * 0.5, 0.35, 0.4 + rng() * 0.3, shade(stone, 0.85 + rng() * 0.2), { ry: rng() * 3, rz: (rng() - 0.5) * 0.3 });
  }
  return { yr: th + 1 };
}
