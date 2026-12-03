// Greek island landmarks:
//   greekChurch    white chapel with a blue dome or a barrel vault, a bell wall with hanging bells;
//                  the big church is cross-shaped with a domed drum and a stacked bell tower
//   greekWindmill  Mykonos-style round white mill, conical cap, eight spokes with triangle sails
import { Builder, P, shade } from './builder.js';
import { vaultRoof } from './greek.js';

const SNOW = '#f5f8fb';
const WHITE = '#ffffff';
const DARK = '#2a2622';
const BRONZE = '#b8903a';
const STONE = 1, PLASTER = 4;   // TEX values in buildings.js

// the four outward faces of a w x d box centred at (cx, cz); local +z points out
const faces = (w, d, cx = 0, cz = 0) => [
  [cx, cz + d / 2, 0, w], [cx, cz - d / 2, Math.PI, w], [cx + w / 2, cz, Math.PI / 2, d], [cx - w / 2, cz, -Math.PI / 2, d],
];

function arch(B, x, y, w, h, color, bucket = 'solid') {
  B.box(x, y + h / 2, 0.03, w, h, 0.08, color, { bucket });
  B.add(P.halfCyl, x, y + h, 0.07, w, 0.08, w, color, -Math.PI / 2, 0, 0, bucket);
}
function cross(B, x, y, z, size = 1) {
  B.box(x, y + 0.45 * size, z, 0.1 * size, 0.9 * size, 0.1 * size, WHITE);
  B.box(x, y + 0.62 * size, z, 0.5 * size, 0.1 * size, 0.1 * size, WHITE);
}
function dome(B, x, y, z, r, s, windows = 8) {
  const drumH = Math.max(0.9, r * 0.7);
  B.mat = PLASTER; B.cyl(x, y, z, r * 1.02, drumH, WHITE, 16); B.mat = 0;
  for (let k = 0; k < windows; k++) {
    const a = (k + 0.5) / windows * Math.PI * 2;
    B.push(x + Math.sin(a) * r * 1.0, 0, z + Math.cos(a) * r * 1.0, a);
    arch(B, 0, y + drumH * 0.25, Math.min(0.4, r * 0.35), drumH * 0.4, '#34506a', 'glassLit');
    B.pop();
  }
  B.cyl(x, y + drumH, z, r * 1.1, 0.14, WHITE, 16);
  B.add(P.dome, x, y + drumH + 0.1, z, r * 2.1, r * 2.2, r * 2.1, s.snow ? SNOW : s.domeCol);
  cross(B, x, y + drumH + 0.1 + r * 1.1, z, Math.max(0.8, r * 0.45));
  return y + drumH + r * 1.1 + 1;
}
// a flat wall standing up from the front with arched openings and bells in them
function bellWall(B, z, yBase, yTop, width, openings) {
  const h = 2.3, ow = Math.min(0.9, width / (openings + 1));
  B.mat = PLASTER; B.boxB(0, yBase, z, width, yTop + h - yBase, 0.45, WHITE); B.mat = 0;
  B.add(P.halfCyl, 0, yTop + h - 0.2, z + 0.23, width * 0.55, 0.45, 1.2, WHITE, -Math.PI / 2);
  for (let i = 0; i < openings; i++) {
    const x = -width / 2 + (i + 1) * width / (openings + 1);
    B.push(0, 0, z + 0.2); arch(B, x, yTop + 0.3, ow, 1.0, DARK); B.pop();
    B.push(0, 0, z - 0.2, Math.PI); arch(B, -x, yTop + 0.3, ow, 1.0, DARK); B.pop();
    B.taper(x, yTop + 0.55, z + 0.36, ow * 0.34, ow * 0.14, 0.55, BRONZE, 8);
    B.box(x, yTop + 1.2, z + 0.3, 0.06, 0.06, 0.2, DARK);
    B.box(x, yTop + 1.15, z + 0.36, 0.04, 0.12, 0.04, DARK);
  }
  cross(B, 0, yTop + h + 0.35, z, 1);
  return yTop + h + 1.3;
}
function body(B, w, d, cx, cz, h, wall, doorFace, s) {
  B.mat = PLASTER; B.boxB(cx, 0.4, cz, w, h, d, wall); B.mat = 0;
  for (const [fx, fz, rot, len] of faces(w, d, cx, cz)) {
    B.push(fx, 0, fz, rot);
    const isDoor = doorFace && rot === 0;
    if (isDoor) {
      arch(B, 0, 0.4, 1.5, 2.3, s.door);
      B.box(0, 0.4 + 1.2, 0.08, 0.05, 2.2, 0.03, shade(s.door, 0.75));
      B.boxB(0, -0.05, 0.5, 2.4, 0.45, 1.0, '#e8e2d6');
      B.push(0, 0, 0.02); arch(B, 0, 0.4 + 2.75, 0.55, 0.5, '#34506a', 'glassLit'); B.pop();
    } else if (len > 3) {
      const n = Math.max(1, Math.floor(len / 3.2));
      for (let i = 0; i < n; i++) arch(B, -len / 2 + (i + 0.5) * len / n, 0.4 + h * 0.4, 0.6, 1.1, '#34506a', 'glassLit');
    }
    B.pop();
  }
}

export function greekChurch(B, b, s, ctx, C, small, rng) {
  const W = b.w, D = b.d;
  const cs = { ...s, door: C.door || '#2f6fb8', domeCol: C.roof };
  B.mat = STONE; B.boxB(0, -ctx.drop, 0, W + 0.2, ctx.drop + 0.4, D + 0.2, '#e8e2d6'); B.mat = 0;
  if (small) {
    const nw = Math.min(W * 0.85, 6), nd = D - 0.6, h = 3.8;
    body(B, nw, nd, 0, 0, h, WHITE, true, cs);
    if (rng.chance(0.55)) {
      // cube chapel with a blue dome
      B.box(0, 0.4 + h + 0.1, 0, nw + 0.12, 0.2, nd + 0.12, WHITE);
      const top = dome(B, 0, 0.4 + h + 0.2, -nd * 0.1, Math.min(nw, nd) * 0.32, cs, 6);
      return { yr: Math.max(top, bellWall(B, nd / 2 - 0.25, 0.4 + h, 0.4 + h, Math.min(nw * 0.6, 2.6), 1)) };
    }
    // barrel-vaulted chapel with a two-bell wall over the door
    const v = vaultRoof(B, nw, nd, 0.4 + h, s, WHITE);
    return { yr: Math.max(v.yr, bellWall(B, nd / 2 - 0.25, 0.4 + h, v.yr - 0.3, Math.min(nw * 0.85, 3.4), 2)) };
  }
  // big church: cross plan, vaults on the arms, domed drum over the crossing, bell tower at a front corner
  const nw = Math.min(W * 0.5, 7), nd = D * 0.88, h = 5.4, cz = -D * 0.08, tw = W * 0.92, td = nw;
  const towerS = Math.min(3.2, (W - nw) / 2 - 0.3);
  body(B, nw, nd, 0, 0, h, WHITE, true, cs);
  body(B, tw, td, 0, cz, h * 0.9, WHITE, false, cs);
  B.push(0, 0, 0); vaultRoof(B, nw, nd, 0.4 + h, s, WHITE); B.pop();
  B.push(0, 0, cz); vaultRoof(B, tw, td, 0.4 + h * 0.9, s, WHITE); B.pop();
  B.mat = PLASTER; B.boxB(0, 0.4 + h, cz, nw * 0.8, nw * 0.3 + 0.4, nw * 0.8, WHITE); B.mat = 0;
  let top = dome(B, 0, 0.4 + h + nw * 0.3 + 0.4, cz, nw * 0.36, cs, 8);
  if (towerS > 1.8) {
    const tx = (rng.chance(0.5) ? 1 : -1) * (nw / 2 + towerS / 2 + 0.1), tz = D / 2 - towerS / 2 - 0.2;
    let y = 0.4, w = towerS;
    for (let tier = 0; tier < 3; tier++) {
      const th = tier === 0 ? h + 0.6 : 2.4;
      B.mat = PLASTER; B.boxB(tx, y, tz, w, th, w, WHITE); B.mat = 0;
      if (tier > 0) for (const [fx, fz, rot] of faces(w, w, tx, tz)) { B.push(fx, 0, fz, rot); arch(B, 0, y + 0.4, w * 0.45, 1.3, DARK); B.pop(); }
      if (tier > 0) B.taper(tx, y + 0.9, tz, w * 0.17, w * 0.07, 0.6, BRONZE, 8);
      y += th;
      B.box(tx, y + 0.08, tz, w + 0.3, 0.16, w + 0.3, WHITE);
      w *= 0.78;
    }
    top = Math.max(top, dome(B, tx, y + 0.1, tz, w * 0.48, cs, 4));
  }
  return { yr: top };
}

export function greekWindmill(B, b, s, ctx, rng, anim) {
  const r0 = 2.5, r1 = 2.3, H = rng.range(6.5, 8);
  B.mat = STONE; B.cyl(0, -ctx.drop, 0, r0 + 0.4, ctx.drop + 0.4, '#e8e2d6', 12); B.mat = 0;
  B.mat = PLASTER; B.taper(0, 0.4, 0, r0, r1, H, WHITE, 16); B.mat = 0;
  B.cyl(0, 0.4 + H - 0.1, 0, r1 + 0.12, 0.22, WHITE, 16);
  B.cone(0, 0.4 + H + 0.1, 0, r1 + 0.25, 2.3, s.snow ? SNOW : '#8a6a3e', 12);
  B.sphere(0, 0.4 + H + 2.35, 0, 0.18, 0.18, 0.18, '#6a4a32');
  const blue = s.door || '#2f6fb8';
  B.push(0, 0, r0 - 0.02); arch(B, 0, 0.4, 1.0, 1.9, blue); B.pop();
  for (let k = 0; k < 3; k++) {
    const a = k * 2.2 + 1.2, y = 2.4 + k * 1.8, rr = r0 - (r0 - r1) * (y / H);
    B.push(Math.sin(a) * rr, 0, Math.cos(a) * rr, a);
    B.box(0, y + 0.35, 0.04, 0.55, 0.7, 0.06, '#34506a', { bucket: 'glassLit' });
    B.box(0, y + 0.35, 0.07, 0.7, 0.85, 0.04, blue);
    B.box(0, y + 0.35, 0.09, 0.5, 0.65, 0.04, '#34506a', { bucket: 'glassLit' });
    B.pop();
  }
  const hubY = 0.4 + H + 0.6, hubZ = r1 + 0.6;
  B.box(0, hubY, hubZ - 0.7, 0.3, 0.3, 1.8, '#4a3a2e');
  // sails: their own little mesh so they can turn
  const SB = new Builder(B.rng), len = 6.4, cloth = '#fbf6ea';
  SB.cyl(0, 0, 0, 0.28, 0.5, '#4a3a2e', 8, { rx: Math.PI / 2 });
  SB.box(0, 0, 1.4, 0.1, 0.1, 2.6, '#4a3a2e');                 // the pole the ropes run to
  for (let k = 0; k < 8; k++) {
    SB.push(0, 0, 0.25, 0, 0, k * Math.PI / 4);
    SB.box(0, len / 2, 0, 0.12, len, 0.12, '#6a4a32');
    SB.tri([0.06, 0.9, 0.04], [0.06, len - 0.2, 0.04], [1.5, len * 0.5, 0.04], cloth);
    SB.pop();
  }
  for (let k = 0; k < 8; k++) {
    // ropes from each spoke tip back to the pole
    const a = k * Math.PI / 4, tx = -Math.sin(a) * (len - 0.2), ty = Math.cos(a) * (len - 0.2);
    const dx = -tx, dy = -ty, dz = 2.4, L = Math.hypot(dx, dy, dz);
    SB.push(tx / 2, ty / 2, 0.25 + dz / 2, 0, 0, a);
    SB.box(0, 0, 0, 0.03, L, 0.03, '#4a3a2e', { rx: -Math.atan2(dz, Math.hypot(dx, dy)) });
    SB.pop();
  }
  anim.push({ builder: SB, local: [0, hubY, hubZ + 0.25], axis: 'z', speed: rng.range(0.45, 0.8) * (rng() < 0.5 ? 1 : -1) });
  return { yr: hubY + len };
}
