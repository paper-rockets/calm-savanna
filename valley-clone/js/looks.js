// Extra roof and tower shapes for the newer looks:
//   flareHip    Japanese roofs: the four corners turn up, and the ridge ends get little horns
//   churchTop   'pagoda' (stacked roofs), 'dome' (Greek / desert), 'battlement' (English square tower)
//   castleKeep  'pagoda' keep for the Japanese castle (white floors, dark stacked roofs)
import { P, shade } from './builder.js';

const SNOW = '#f5f8fb';
const GOLD = '#d9b44a';

// a slim upturned tip from point (x, y, z), pointing outward along angle a and rising at angle up
function tip(B, x, y, z, a, len, up, color) {
  B.taper(x, y, z, 0.3, 0.12, len, color, 6, { rz: -(Math.PI / 2 - up), ry: -a });
}

export function flareHip(B, hx, hz, ye, yr, rl, r, s) {
  const c = s.snow ? SNOW : shade(r.color, 0.8);
  const len = Math.min(0.85, 0.35 + r.ov * 0.45);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const a = Math.atan2(sz * hz, sx * hx);
    tip(B, sx * (hx - 0.25), ye - 0.02, sz * (hz - 0.25), a, len, 0.4, c);
  }
  // ridge horns
  if (rl > 0.3) for (const sx of [1, -1]) tip(B, sx * (rl + 0.1), yr + 0.05, 0, sx > 0 ? 0 : Math.PI, 0.6, 0.9, shade(r.color, 0.7));
  else B.cone(0, yr - 0.05, 0, 0.18, 0.7, shade(r.color, 0.7), 6);
}

// stacked roofs: tiers shrink toward the top, finished with a spire of rings
function pagoda(B, y, w, n, roofCol, bodyCol, s, hipRoof) {
  const r = { pitch: 0.42, ov: 0.95, color: roofCol, mat: 'tile' };
  const fs = { ...s, flare: true };
  for (let i = 0; i < n; i++) {
    const wi = w * (1 - i * 0.16);
    const info = hipRoof(B, wi, wi, y, r, fs);
    if (i === n - 1) { y = info.yr; break; }
    const bw = wi * 0.72, bh = 1.5;
    B.boxB(0, info.yr - 0.6, 0, bw, bh + 0.6, bw, bodyCol);
    B.box(0, info.yr + bh * 0.5, 0, bw + 0.04, 0.5, bw * 0.6, '#f2e8d0');
    y = info.yr + bh;
  }
  B.cyl(0, y - 0.2, 0, 0.12, 3.2, '#8a7a5a', 8);
  for (let k = 0; k < 5; k++) B.cyl(0, y + 0.6 + k * 0.42, 0, 0.32 - k * 0.03, 0.1, '#a8905a', 12);
  B.sphere(0, y + 3.1, 0, 0.18, 0.24, 0.18, GOLD, { proto: P.sph0 });
  return y + 3.3;
}

// returns the height of the top, or 0 when this top is not one of ours
export function churchTop(B, top, topY, tz, tw, wallCol, roofCol, s, hipRoof) {
  if (top === 'pagoda') {
    B.push(0, 0, tz);
    const y = pagoda(B, topY, tw + 0.6, 3, s.snow ? SNOW : roofCol, wallCol, s, hipRoof);
    B.pop();
    return y;
  }
  if (top === 'dome') {
    // a round drum, a blue (or teal) dome and a small gold finial
    const R = tw * 0.46;
    B.cyl(0, topY - 0.1, tz, R * 1.04, R + 0.9, wallCol, 16);
    B.cyl(0, topY + R + 0.7, tz, R * 1.1, 0.18, shade(wallCol, 0.92), 16);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2;
      B.push(Math.cos(a) * R * 1.05, 0, tz + Math.sin(a) * R * 1.05, Math.PI / 2 - a);
      B.box(0, topY + R * 0.55, 0.02, 0.32, 0.8, 0.06, '#34506a', { bucket: 'glassLit' });
      B.pop();
    }
    B.add(P.dome, 0, topY + R + 0.8, tz, R * 2.12, R * 2.1, R * 2.12, s.snow ? SNOW : roofCol);
    B.cyl(0, topY + R * 2 + 0.7, tz, 0.06, 0.8, GOLD, 6);
    B.sphere(0, topY + R * 2 + 1.55, tz, 0.16, 0.16, 0.16, GOLD, { proto: P.sph0 });
    return topY + R * 2 + 1.8;
  }
  if (top === 'battlement') {
    // a square tower top with a parapet of merlons and a little pinnacle at each corner
    const h = tw / 2;
    B.box(0, topY + 0.1, tz, tw + 0.4, 0.3, tw + 0.4, shade(wallCol, 0.92));
    for (const [fx, fz, rot] of [[0, h, 0], [0, -h, 0], [h, 0, Math.PI / 2], [-h, 0, Math.PI / 2]]) {
      B.push(fx, 0, tz + fz, rot);
      for (let x = -h + 0.55; x < h - 0.4; x += 0.95) B.boxB(x, topY + 0.25, 0, 0.5, 0.7, 0.4, wallCol);
      B.pop();
    }
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = dx * (h - 0.1), z = tz + dz * (h - 0.1);
      B.boxB(x, topY + 0.25, z, 0.55, 1.2, 0.55, wallCol);
      B.cone(x, topY + 1.45, z, 0.32, 1.4, s.snow ? SNOW : shade(wallCol, 0.9), 4);
    }
    B.cyl(0, topY + 0.25, tz, 0.05, 2.6, '#555', 6);
    B.box(0.45, topY + 2.5, tz, 0.9, 0.5, 0.03, '#c0392b');
    return topY + 3;
  }
  return 0;
}

// Japanese castle keep: stone base, white floors, stacked dark roofs. Returns the top height.
export function castleKeep(B, kw, kd, kh, C, s, hipRoof) {
  const w = Math.min(kw, kd) * 1.1;
  const base = Math.min(3.5, kh * 0.28);
  B.boxB(0, 0, 0, w + 1.2, base, w + 1.2, C.wall);
  for (let k = 0; k < 4; k++) B.box(0, base * (k + 0.5) / 4, 0, w + 1.24, 0.05, w + 1.24, shade(C.wall, 0.85));
  let y = base;
  const roof = { pitch: 0.42, ov: 0.9, color: s.snow ? SNOW : C.roof, mat: 'tile' };
  const fs = { ...s, flare: true };
  for (let i = 0; i < 3; i++) {
    const wi = w * (1 - i * 0.2), fh = 2.6;
    B.boxB(0, y, 0, wi, fh, wi, C.keep || '#fbfaf6');
    for (const [fx, fz, rot] of [[0, wi / 2, 0], [0, -wi / 2, Math.PI], [wi / 2, 0, Math.PI / 2], [-wi / 2, 0, -Math.PI / 2]]) {
      B.push(fx, 0, fz, rot);
      const n = Math.max(1, Math.floor(wi / 2.2));
      for (let j = 0; j < n; j++) B.box(-wi / 2 + (j + 0.5) * wi / n, y + fh * 0.55, 0.03, 0.7, 0.8, 0.06, '#3a2a20');
      B.pop();
    }
    const info = hipRoof(B, wi, wi, y + fh, roof, fs);
    y = info.yr - 0.4;
  }
  return y + 1;
}

// Japanese temple in place of a church: stone platform, wooden hall with a big double roof,
// a five-storey pagoda at the front corner, a red gate and two stone lanterns. Returns the top height.
export function temple(B, b, s, ctx, C, hipRoof) {
  const W = b.w, D = b.d, roofC = s.snow ? SNOW : C.roof, wood = '#5a3d28';
  const fs = { ...s, flare: true };
  B.boxB(0, -ctx.drop, 0, W, ctx.drop + 0.5, D, '#b5afa3');
  // the hall
  const hw = W * 0.6, hd = D * 0.42, hz = -D * 0.18, wallH = 3.6, y0 = 0.5;
  B.push(-W * 0.12, 0, hz);
  B.boxB(0, y0, 0, hw + 1.6, 0.35, hd + 1.6, '#8a6a4a');                     // veranda
  B.boxB(0, y0 + 0.35, 0, hw, wallH, hd, C.walls);
  for (const sz of [1, -1]) for (let x = -hw / 2; x <= hw / 2 + 0.01; x += hw / 5) B.boxB(x, y0 + 0.35, sz * (hd / 2 + 0.7), 0.3, wallH, 0.3, wood);
  for (let x = -hw / 2; x <= hw / 2 + 0.01; x += hw / 5) B.box(x, y0 + 0.35 + wallH * 0.5, hd / 2 + 0.03, 0.18, wallH, 0.06, wood);
  B.box(0, y0 + 0.35 + wallH - 0.3, hd / 2 + 0.04, hw, 0.25, 0.08, wood);
  B.box(0, y0 + 1.5, hd / 2 + 0.05, 2.0, 2.3, 0.06, '#c0392b');             // doors
  const r1 = hipRoof(B, hw + 0.4, hd + 0.4, y0 + 0.35 + wallH, { pitch: 0.42, ov: 1.5, color: roofC, mat: 'tile' }, fs);
  B.boxB(0, r1.yr - 1.0, 0, hw * 0.55, 1.4, hd * 0.45, C.walls);
  const r2 = hipRoof(B, hw * 0.6, hd * 0.5, r1.yr + 0.3, { pitch: 0.6, ov: 0.9, color: roofC, mat: 'tile' }, fs);
  B.pop();
  // pagoda
  const px = W * 0.3, pz = D * 0.24, pw = Math.min(4, W * 0.18);
  B.push(px, 0, pz);
  B.boxB(0, 0.5, 0, pw + 0.8, 0.5, pw + 0.8, '#a8a296');
  B.boxB(0, 1.0, 0, pw, 2.4, pw, C.walls);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.boxB(sx * pw / 2, 1.0, sz * pw / 2, 0.3, 2.4, 0.3, '#c0392b');
  const top = pagoda(B, 3.4, pw + 0.4, 5, roofC, '#c0392b', s, hipRoof);
  B.pop();
  // red gate (torii) on the path in
  B.push(-W * 0.12, 0, D / 2 - 0.8);
  for (const sx of [-1, 1]) B.cyl(sx * 1.6, 0, 0, 0.2, 4.2, '#c8402e', 12);
  B.box(0, 4.3, 0, 4.8, 0.32, 0.4, '#2a2622', { rz: 0 });
  for (const sx of [-1, 1]) B.box(sx * 2.5, 4.42, 0, 0.5, 0.18, 0.42, '#2a2622', { rz: sx * 0.25 });
  B.box(0, 3.5, 0, 3.8, 0.22, 0.26, '#c8402e');
  B.box(0, 3.9, 0, 0.3, 0.5, 0.2, '#c8402e');
  B.pop();
  // stone lanterns
  for (const sx of [-1, 1]) {
    B.push(-W * 0.12 + sx * 2.6, 0.5, D / 2 - 2.6);
    B.cyl(0, 0, 0, 0.18, 1.0, '#a8a296', 6);
    B.boxB(0, 1.0, 0, 0.6, 0.5, 0.6, '#b5afa3');
    B.box(0, 1.25, 0.31, 0.25, 0.22, 0.02, '#ffd27a', { bucket: 'glassLit' });
    B.cone(0, 1.5, 0, 0.55, 0.45, s.snow ? SNOW : '#9a948a', 4);
    B.pop();
  }
  return Math.max(top, r2.yr);
}
