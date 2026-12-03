import { buildDetailedBoat } from './boats.js';
// Small things that make a village feel lived in.
import { P, shade, mix } from './builder.js';
import { toWorld } from './geom.js';
import { fenceShapePositions } from './infinite/fence-shape.js';
import { TEX } from './buildings.js';
import { leafClump } from './leaf-clump.js';

const TAU = Math.PI * 2;
const SNOW = '#f5f8fb';
const IRON = '#2f3134';
const WOOD = '#8a6a4a';
let fenceVerts = null;
function railFencePiece(B, x0, z0, x1, z1, terrain) {
  fenceVerts ??= fenceShapePositions();
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len;
  const y0 = terrain.sample(x0, z0) - 0.05, y1 = terrain.sample(x1, z1) - 0.05, sx = len / 4;
  const at = i => { const u = fenceVerts[i] * sx / len + 0.5, lz = fenceVerts[i + 2]; return [x0 + dx * u - uz * lz, y0 + (y1 - y0) * u + fenceVerts[i + 1], z0 + dz * u + ux * lz]; };
  for (let i = 0; i < fenceVerts.length; i += 9) B.tri(at(i), at(i + 3), at(i + 6), shade(WOOD, 0.95 + 0.2 * Math.min(1, fenceVerts[i + 1] / 1.1)), 'solid', false);
}

// ---------------------------------------------------------------- fences & walls along a list of points
export function fenceLine(B, pts, kind, terrain, rng, season) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.2) continue;
    const ry = Math.atan2(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / (kind === 'picket' ? 0.2 : kind === 'fence' ? 2.2 : 1.1)));
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = terrain.sample(x, z);
      if (kind === 'fence') {
        // rail fence piece from the 3d models folder, stretched to this segment and following the ground at both ends
        if (k < n) railFencePiece(B, ax + (bx - ax) * t, az + (bz - az) * t, ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n, terrain);
      } else if (kind === 'picket') {
        B.boxB(x, y - 0.1, z, 0.1, 1.0, 0.05, '#fbf8f0', { ry: ry + Math.PI / 2 });
        if (k % 8 === 0 && k < n) {
          const seg = len * Math.min(8, n - k) / n, t2 = (k + Math.min(8, n - k) / 2) / n;
          const mx = ax + (bx - ax) * t2, mz = az + (bz - az) * t2, my = terrain.sample(mx, mz);
          B.box(mx, my + 0.62, mz, 0.04, 0.08, seg, '#fbf8f0', { ry });
        }
      } else if (kind === 'stone') {
        if (k === n) continue;
        const t2 = (k + 0.5) / n, mx = ax + (bx - ax) * t2, mz = az + (bz - az) * t2, my = terrain.sample(mx, mz);
        B.mat = TEX.stone;
        B.boxB(mx, my - 0.3, mz, 0.7, 1.05 + (rng() - 0.5) * 0.2, len / n + 0.08, shade('#b8ad98', 0.85 + rng() * 0.3), { ry: ry + (rng() - 0.5) * 0.1 });
        B.mat = 0;
        if (season === 'winter') B.boxB(mx, my + 0.75, mz, 0.6, 0.08, len / n, SNOW, { ry });
      } else if (kind === 'hedge') {
        if (k === n) continue;
        const t2 = (k + 0.5) / n, mx = ax + (bx - ax) * t2, mz = az + (bz - az) * t2, my = terrain.sample(mx, mz);
        const c = season === 'autumn' ? '#8a9a3a' : season === 'winter' ? '#5a7a52' : '#4f8f3a';
        const tint = 0.9 + rng() * 0.2;
        // B.hedges set = the village draws hedges as shared copies of a few pieces (world.js hedgeCopies):
        // one baked clump per metre made one 20 MB shape that froze low flight when a village arrived
        if (B.hedges) B.hedges.push({ x: mx, y: my + 0.5, z: mz, ry, rz: len / n * 0.62 + 0.26, tint, color: c });
        else {
          // leafy strip, not a row of smooth pills (same rule as the bushes, js/leaf-clump.js)
          const keepMat = B.mat; B.mat = 6;
          leafClump(B, mx, my + 0.5, mz, { rx: 0.52, ry: 0.5, rz: len / n * 0.62 + 0.26, leaves: 24, leaf: 0.5, core: 0.58, color: shade(c, tint), rot: ry, seed: Math.round(mx * 7.3 + mz * 13.1) || 1 });
          B.mat = keepMat;
        }
        if (season === 'winter') B.sphere(mx, my + 1.05, mz, 0.45, 0.14, len / n * 0.6, SNOW, { proto: P.sph0, ry });
      }
    }
  }
}

export function rectEdges(o, gapSide = -1, sides = [0, 1, 2, 3], inset = 0) {
  // returns point-lists for the edges of a rotated rect, leaving a 2 m gate in the middle of gapSide
  const hw = o.hw - inset, hd = o.hd - inset;
  const C = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]].map(([x, z]) => toWorld(o, x, z));
  const out = [];
  for (const i of sides) {
    const a = C[i], b = C[(i + 1) % 4];
    if (i === gapSide) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const g = Math.min(0.45, 1.2 / L);
      const m1 = [a[0] + (b[0] - a[0]) * (0.5 - g), a[1] + (b[1] - a[1]) * (0.5 - g)], m2 = [a[0] + (b[0] - a[0]) * (0.5 + g), a[1] + (b[1] - a[1]) * (0.5 + g)];
      out.push([a, m1], [m2, b]);
    } else out.push([a, b]);
  }
  return out;
}

// ---------------------------------------------------------------- single props
export function buildProp(B, p, T, season, rng) {
  const winter = season === 'winter';
  B.push(p.x, p.y, p.z, p.rot || 0, 0, 0, p.s || 1);
  switch (p.kind) {
    case 'lamp': {
      const wood = T.lamp === 'wood';
      B.cyl(0, 0, 0, wood ? 0.1 : 0.07, 3.1, wood ? '#6a4a32' : IRON, 6);
      B.cyl(0, 0, 0, 0.16, 0.3, wood ? '#6a4a32' : IRON, 6);
      B.box(0, 3.05, 0.25, 0.05, 0.05, 0.55, IRON);
      B.box(0, 2.72, 0.5, 0.26, 0.4, 0.26, '#ffe6a8', { bucket: 'glow' });
      B.cone(0, 2.92, 0.5, 0.26, 0.26, IRON, 4);
      B.glow(0, 2.72, 0.5, 2.6);
      break;
    }
    case 'bench': {
      B.box(0, 0.45, 0, 1.6, 0.08, 0.45, WOOD);
      B.box(0, 0.75, -0.22, 1.6, 0.35, 0.06, WOOD, { rx: -0.15 });
      for (const sx of [-0.7, 0.7]) B.box(sx, 0.22, 0, 0.08, 0.45, 0.45, IRON);
      break;
    }
    case 'well': {
      B.mat = TEX.stone; B.cyl(0, -0.2, 0, 1.0, 1.1, '#b8ad98', 12); B.mat = 0;
      B.cyl(0, 0.6, 0, 0.82, 0.08, '#2f4f6a', 12);
      for (const sx of [-0.85, 0.85]) B.box(sx, 1.5, 0, 0.14, 1.9, 0.14, WOOD);
      B.box(0, 1.85, 0, 1.8, 0.1, 0.1, WOOD);
      B.push(0, 2.45, 0, 0); B.box(0, 0.25, 0.45, 2.3, 0.08, 1.05, winter ? SNOW : '#b9503a', { rx: -0.5 }); B.box(0, 0.25, -0.45, 2.3, 0.08, 1.05, winter ? SNOW : '#b9503a', { rx: 0.5 }); B.pop();
      B.cyl(0, 1.25, 0, 0.18, 0.3, '#7a5a3a', 8);
      break;
    }
    case 'fountain': {
      B.mat = TEX.stone;
      B.cyl(0, -0.2, 0, 2.7, 0.75, '#d6ccbb', 16);
      B.mat = 0;
      B.cyl(0, 0.45, 0, 2.45, 0.1, winter ? '#dfe9f0' : '#5aa7c8', 16, { bucket: 'water' });
      B.cyl(0, 0.3, 0, 0.35, 1.6, '#d6ccbb', 8);
      B.cyl(0, 1.7, 0, 1.0, 0.25, '#d6ccbb', 12);
      B.cyl(0, 1.9, 0, 0.9, 0.05, winter ? '#dfe9f0' : '#5aa7c8', 12, { bucket: 'water' });
      B.cyl(0, 1.95, 0, 0.18, 0.8, '#d6ccbb', 8);
      B.sphere(0, 2.85, 0, 0.3, 0.3, 0.3, '#d6ccbb');
      if (!winter) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; B.box(Math.cos(a) * 1.2, 1.3, Math.sin(a) * 1.2, 0.05, 0.9, 0.05, '#bfe6f5', { bucket: 'water', rx: Math.sin(a) * 0.5, rz: -Math.cos(a) * 0.5 }); }
      break;
    }
    case 'statue': {
      B.mat = TEX.stone; B.boxB(0, -0.2, 0, 1.4, 1.4, 1.4, '#d6ccbb'); B.mat = 0;
      B.boxB(0, 1.2, 0, 1.6, 0.15, 1.6, '#c9bfae');
      B.taper(0, 1.35, 0, 0.35, 0.25, 1.4, '#8fb8a8', 8);
      B.sphere(0, 3.0, 0, 0.28, 0.3, 0.28, '#8fb8a8');
      B.box(0.35, 2.4, 0, 0.14, 0.9, 0.14, '#8fb8a8', { rz: 0.8 });
      break;
    }
    case 'stall': {
      const [c1, c2] = p.colors || ['#e63946', '#ffffff'];
      for (const [x, z] of [[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]]) B.boxB(x, 0, z, 0.08, 2.3, 0.08, WOOD);
      B.boxB(0, 0.8, 0.2, 2.3, 0.1, 1.2, WOOD);
      B.boxB(0, 0, 0.2, 2.2, 0.8, 1.1, shade(WOOD, 0.85));
      for (let i = 0; i < 6; i++) {
        const sx = -1.25 + (i + 0.5) * (2.5 / 6);
        B.box(sx, 2.45, 0.35, 2.5 / 6 + 0.01, 0.05, 1.25, i % 2 ? c1 : c2, { rx: 0.3 });
        B.box(sx, 2.45, -0.75, 2.5 / 6 + 0.01, 0.05, 1.2, i % 2 ? c1 : c2, { rx: -0.3 });
      }
      const goods = ['#e63946', '#ffd23f', '#7fc04e', '#ff8c42', '#9b5de5', '#f7a1c4'];
      for (let k = 0; k < 3; k++) {
        const gx = -0.7 + k * 0.7, gc = goods[Math.floor(rng() * goods.length)];
        B.box(gx, 0.98, 0.35, 0.55, 0.22, 0.5, '#b8905a');
        for (let i = 0; i < 5; i++) B.sphere(gx + (rng() - 0.5) * 0.4, 1.15, 0.35 + (rng() - 0.5) * 0.35, 0.1, 0.1, 0.1, gc, { proto: P.sph0 });
      }
      break;
    }
    case 'barrels': {
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.72, z = (rng() - 0.5) * 0.3;
        B.cyl(x, 0, z, 0.34, 0.95, '#8a5a34', 10);
        for (const y of [0.2, 0.72]) B.cyl(x, y, z, 0.355, 0.07, '#3a3a3a', 10);
      }
      break;
    }
    case 'crates': {
      for (let i = 0; i < 3; i++) B.boxB((i - 1) * 0.72, i === 2 ? 0 : 0, (rng() - 0.5) * 0.3, 0.65, 0.6, 0.65, shade('#b8905a', 0.9 + rng() * 0.2), { ry: rng() * 0.4 });
      B.boxB(-0.35, 0.6, 0, 0.6, 0.55, 0.6, '#b8905a', { ry: 0.3 });
      if (rng() < 0.6) for (let i = 0; i < 6; i++) B.sphere(-0.35 + (rng() - 0.5) * 0.4, 1.18, (rng() - 0.5) * 0.4, 0.1, 0.1, 0.1, ['#e63946', '#ffd23f', '#7fc04e'][Math.floor(rng() * 3)], { proto: P.sph0 });
      break;
    }
    case 'flowerpots': {
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.6;
        B.taper(x, 0, 0, 0.2, 0.28, 0.4, '#c8704a', 8);
        B.sphere(x, 0.55, 0, 0.3, 0.28, 0.3, '#4f8a3a', { proto: P.lumpLo[i % 3] });
        for (let k = 0; k < 4; k++) B.sphere(x + (rng() - 0.5) * 0.4, 0.7, (rng() - 0.5) * 0.4, 0.08, 0.08, 0.08, T.flowers[Math.floor(rng() * T.flowers.length)], { proto: P.sph0 });
      }
      break;
    }
    case 'woodpile': {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) B.cyl(-1 + i * 0.42 + r * 0.21, 0.2 + r * 0.36, 0, 0.19, 1.1, shade('#9a6a45', 0.9 + rng() * 0.2), 6, { rx: Math.PI / 2 });
      B.box(0, 1.3, 0, 2.4, 0.08, 1.4, winter ? SNOW : '#6a5a4a', { rx: 0.15 });
      break;
    }
    case 'cart': {
      B.boxB(0, 0.65, 0, 1.4, 0.35, 2.2, WOOD);
      for (const sx of [-0.8, 0.8]) { B.cyl(sx, 0.55, 0.2, 0.55, 0.1, '#5a4432', 12, { rz: Math.PI / 2 }); B.cyl(sx, 0.55, 0.2, 0.2, 0.14, '#3a3a3a', 8, { rz: Math.PI / 2 }); }
      B.box(0.3, 0.7, 1.9, 0.08, 0.08, 1.8, WOOD, { rx: 0.25 }); B.box(-0.3, 0.7, 1.9, 0.08, 0.08, 1.8, WOOD, { rx: 0.25 });
      if (rng() < 0.6) B.sphere(0, 1.2, 0, 0.65, 0.4, 1.0, winter ? SNOW : '#e6c35a', { proto: P.lumpLo[0] });
      break;
    }
    case 'haystack': {
      B.sphere(0, 0.8, 0, 1.4, 1.6, 1.4, winter ? SNOW : '#e6c35a', { proto: P.lumpLo[1] });
      B.cone(0, 1.8, 0, 0.9, 1.0, winter ? SNOW : '#d9b24a', 8);
      break;
    }
    case 'bale': {
      B.cyl(-0.6, 0.62, 0, 0.62, 1.2, winter ? SNOW : '#e6c35a', 12, { rz: -Math.PI / 2 });
      B.cyl(-0.61, 0.62, 0, 0.45, 1.22, winter ? SNOW : '#d4ae48', 12, { rz: -Math.PI / 2 });
      break;
    }
    case 'sheep': {
      const w = '#fbf8f0';
      B.sphere(0, 0.62, 0, 0.45, 0.4, 0.62, w, { proto: P.lumpLo[0] });
      B.sphere(0.1, 0.8, 0.1, 0.35, 0.3, 0.4, w, { proto: P.lumpLo[1] });
      B.box(0, 0.72, 0.62, 0.26, 0.3, 0.32, '#3a3432');
      for (const [x, z] of [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]]) B.boxB(x, 0, z, 0.1, 0.35, 0.1, '#3a3432');
      break;
    }
    case 'cow': {
      // rounded, chunky cow (soft shapes like the trees, no boxes): white with black patches, or brown with a white face
      const r = rng(), white = r < 0.5;
      const base = white ? '#fbf8f0' : '#8a5a3a', mark = white ? '#2e2a28' : '#fbf8f0', hoof = '#3a3230', pink = '#f2b8b0';
      const flip = (r * 7) % 1 < 0.5 ? 1 : -1;               // which side the big patch sits on
      for (const [x, z] of [[-0.24, -0.52], [0.24, -0.52], [-0.24, 0.5], [0.24, 0.5]]) {
        B.taper(x, 0.08, z, 0.085, 0.11, 0.66, base, 8);
        B.cyl(x, 0, z, 0.095, 0.1, hoof, 8);
      }
      B.sphere(0, 1.0, 0, 0.46, 0.42, 0.85, base, { proto: P.sph2 });                  // body
      B.sphere(0, 1.06, 0.42, 0.44, 0.41, 0.48, base, { proto: P.sph2 });               // shoulders
      B.sphere(0, 1.04, -0.46, 0.43, 0.4, 0.46, base, { proto: P.sph2 });               // hips
      if (white) {
        // patches: slightly offset copies of the body that poke out on one side only (soft organic edges)
        B.sphere(0.06 * flip, 1.04, 0.2, 0.44, 0.4, 0.5, mark, { proto: P.sph2 });
        B.sphere(-0.07 * flip, 1.0, -0.42, 0.43, 0.41, 0.42, mark, { proto: P.sph2 });
      }
      B.sphere(0, 0.62, -0.3, 0.15, 0.1, 0.15, pink, { proto: P.sph1 });                // udder
      B.sphere(0, 1.14, 0.86, 0.26, 0.28, 0.3, base, { proto: P.sph2 });                // neck
      B.sphere(0, 1.18, 1.12, 0.24, 0.27, 0.32, white ? base : mark, { proto: P.sph2, rx: 0.35 });   // head
      B.sphere(0, 1.02, 1.36, 0.19, 0.15, 0.15, pink, { proto: P.sph1 });               // muzzle
      for (const s of [-1, 1]) {
        B.sphere(s * 0.19, 1.25, 1.22, 0.045, 0.045, 0.045, '#1f1b1a', { proto: P.sph1 });   // eyes
        B.sphere(s * 0.31, 1.3, 1.02, 0.13, 0.05, 0.08, base, { proto: P.sph1, rz: -s * 0.3 });   // ears
        B.cone(s * 0.13, 1.38, 1.0, 0.045, 0.17, '#f4efe4', 8, { rz: -s * 0.5 });        // horns
      }
      B.taper(0, 0.74, -0.9, 0.03, 0.025, 0.5, base, 6, { rx: 0.1 });                  // tail, hanging from the rump
      B.sphere(0, 0.72, -0.9, 0.06, 0.1, 0.06, mark === '#fbf8f0' ? hoof : mark, { proto: P.sph1 });
      break;
    }
    case 'chicken': {
      const c = rng() < 0.5 ? '#ffffff' : '#c8743a';
      B.sphere(0, 0.25, 0, 0.16, 0.15, 0.22, c, { proto: P.sph0 });
      B.sphere(0, 0.42, 0.14, 0.09, 0.1, 0.09, c, { proto: P.sph0 });
      B.box(0, 0.5, 0.15, 0.03, 0.06, 0.06, '#e63946');
      B.box(0, 0.4, 0.24, 0.04, 0.03, 0.06, '#ffb347');
      break;
    }
    case 'duck': {
      B.sphere(0, 0.1, 0, 0.18, 0.12, 0.26, '#ffffff', { proto: P.sph0 });
      B.sphere(0, 0.28, 0.16, 0.09, 0.09, 0.09, '#2f7a4a', { proto: P.sph0 });
      B.box(0, 0.26, 0.27, 0.06, 0.03, 0.08, '#ffb347');
      break;
    }
    case 'snowman': {
      B.sphere(0, 0.5, 0, 0.55, 0.52, 0.55, '#ffffff', { proto: P.sph2 });
      B.sphere(0, 1.2, 0, 0.4, 0.38, 0.4, '#ffffff', { proto: P.sph2 });
      B.sphere(0, 1.72, 0, 0.28, 0.28, 0.28, '#ffffff', { proto: P.sph2 });
      B.cone(0, 1.72, 0.25, 0.05, 0.3, '#ff8c42', 6, { rx: Math.PI / 2 });
      B.cyl(0, 1.95, 0, 0.2, 0.3, '#2e2e2e', 8); B.cyl(0, 1.95, 0, 0.3, 0.03, '#2e2e2e', 8);
      B.box(0, 1.45, 0, 0.62, 0.1, 0.5, '#e63946');
      break;
    }
    case 'scarecrow': {
      B.box(0, 0.9, 0, 0.1, 1.8, 0.1, WOOD);
      B.box(0, 1.5, 0, 1.4, 0.08, 0.08, WOOD);
      B.box(0, 1.35, 0, 0.5, 0.6, 0.25, ['#4f86b8', '#e63946', '#7fc04e'][Math.floor(rng() * 3)]);
      B.sphere(0, 1.95, 0, 0.2, 0.22, 0.2, '#e6c35a', { proto: P.sph0 });
      B.cone(0, 2.1, 0, 0.35, 0.35, '#8a5a34', 8);
      break;
    }
    case 'signpost': {
      B.box(0, 1.1, 0, 0.1, 2.2, 0.1, WOOD);
      B.box(0.35, 1.85, 0, 0.8, 0.22, 0.05, '#c9a46a', { ry: 0.3 });
      B.box(-0.3, 1.5, 0, 0.7, 0.2, 0.05, '#c9a46a', { ry: -0.5 });
      break;
    }
    case 'nets': {
      for (const sx of [-1, 1]) B.box(sx, 0.8, 0, 0.08, 1.6, 0.08, WOOD);
      B.box(0, 1.55, 0, 2.1, 0.06, 0.06, WOOD);
      B.box(0, 1.1, 0, 1.9, 0.9, 0.03, '#6a8a8a', { rx: 0.05 });
      B.sphere(0.6, 0.6, 0, 0.1, 0.1, 0.1, '#ff8c42', { proto: P.sph0 });
      break;
    }
    case 'mushroom': {
      B.taper(0, 0, 0, 0.3, 0.22, 1.2, '#f4efe4', 8);
      B.sphere(0, 1.2, 0, 1.0, 0.6, 1.0, '#e63946', { proto: P.dome });
      for (let i = 0; i < 6; i++) { const a = rng() * TAU, d = 0.3 + rng() * 0.45; B.sphere(Math.cos(a) * d, 1.2 + 0.55 * Math.sqrt(1 - (d / 1.0) ** 2), Math.sin(a) * d, 0.1, 0.05, 0.1, '#ffffff', { proto: P.sph0 }); }
      break;
    }
    case 'grave': {
      B.mat = TEX.stone;
      B.boxB(0, -0.1, 0, 0.6, 0.8, 0.15, '#b8b2a6');
      B.add(P.halfCyl, 0, 0.7, 0.075, 0.6, 0.15, 0.6, '#b8b2a6', -Math.PI / 2);
      B.mat = 0;
      break;
    }
  }
  B.pop();
}

export function buildWashline(B, p, terrain) {
  const y1 = terrain.sample(p.x, p.z), y2 = terrain.sample(p.x2, p.z2);
  B.cyl(p.x, y1, p.z, 0.05, 2.1, WOOD, 6);
  B.cyl(p.x2, y2, p.z2, 0.05, 2.1, WOOD, 6);
  const len = Math.hypot(p.x2 - p.x, p.z2 - p.z), ry = Math.atan2(p.x2 - p.x, p.z2 - p.z);
  const mx = (p.x + p.x2) / 2, mz = (p.z + p.z2) / 2, my = (y1 + y2) / 2 + 2.0;
  B.box(mx, my, mz, 0.02, 0.02, len, '#eeeeee', { ry });
  for (let i = 0; i < 3; i++) {
    const t = 0.25 + i * 0.25;
    B.box(p.x + (p.x2 - p.x) * t, my - 0.35, p.z + (p.z2 - p.z) * t, 0.02, 0.65, 0.6, p.colors[i], { ry });
  }
}

// ---------------------------------------------------------------- harbour, bridges, walls
export function buildPier(B, pier, terrain) {
  B.push(pier.x, 0, pier.z, pier.rot);
  const y = 0.85, hl = pier.len / 2, w = pier.w;
  for (let z = -hl; z <= hl; z += 2.4) for (const sx of [-1, 1]) {
    const gy = terrain.sample(...rotXZ(pier, sx * (w / 2 - 0.1), z));
    B.cyl(sx * (w / 2 - 0.1), gy - 0.5, z, 0.16, y - gy + 1.0, '#5a4432', 8);
  }
  for (let z = -hl; z < hl; z += 0.42) B.box(0, y, z + 0.2, w, 0.1, 0.36, shade('#9a7a58', 0.9 + (Math.sin(z * 12.9) * 0.5 + 0.5) * 0.2));
  for (const sx of [-1, 1]) B.box(sx * w / 2, y + 0.06, 0, 0.12, 0.12, pier.len, '#7a5a40');
  for (const sx of [-1, 1]) B.cyl(sx * (w / 2 - 0.3), y, hl - 0.4, 0.14, 0.4, IRON, 8);
  B.pop();
}
function rotXZ(o, lx, lz) { const c = Math.cos(o.rot), s = Math.sin(o.rot); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; }

export function buildBoat(B, bt, colors, rng, waterY = 0) {
  return buildDetailedBoat(B, bt, colors, rng, waterY);
}

export function buildBridge(B, br, terrain, T, season) {
  B.push(br.x, 0, br.z, br.rot);
  const hl = br.len / 2, w = br.w;
  const e1 = terrain.sample(...rotXZ(br, 0, -hl)), e2 = terrain.sample(...rotXZ(br, 0, hl));
  const deck = Math.max(e1, e2) + 0.25;
  const bed = terrain.sample(br.x, br.z);
  if (br.kind === 'stone') {
    const n = 14, stone = '#c9bda8', archH = Math.max(0.8, deck - bed - 0.8);
    B.mat = TEX.stone;
    for (let i = 0; i < n; i++) {
      const z0 = -hl + (i / n) * br.len, z1 = z0 + br.len / n, zc = (z0 + z1) / 2;
      const t = zc / (hl * 0.85);
      const under = Math.abs(t) < 1 ? bed + archH * Math.sqrt(1 - t * t) : bed - 0.5;
      B.boxB(0, under, zc, w, deck - under, br.len / n + 0.02, shade(stone, 0.95 + (i % 2) * 0.06));
    }
    for (const sx of [-1, 1]) B.boxB(sx * (w / 2 - 0.2), deck, 0, 0.4, 0.7, br.len, shade(stone, 1.05));
    B.mat = 0;
    B.box(0, deck - 0.01, 0, w - 0.8, 0.04, br.len, '#b8a888');
    if (season === 'winter') for (const sx of [-1, 1]) B.boxB(sx * (w / 2 - 0.2), deck + 0.7, 0, 0.36, 0.08, br.len, SNOW);
  } else {
    for (let z = -hl; z < hl; z += 0.45) B.box(0, deck, z + 0.2, w, 0.12, 0.4, shade('#9a7a58', 0.9 + (Math.sin(z * 9.1) * 0.5 + 0.5) * 0.2));
    for (let z = -hl + 1; z < hl; z += 2.5) for (const sx of [-1, 1]) B.cyl(sx * (w / 2 - 0.1), bed - 0.5, z, 0.14, deck - bed + 1.5, '#6a4a32', 8);
    for (const sx of [-1, 1]) B.box(sx * (w / 2 - 0.1), deck + 0.95, 0, 0.1, 0.1, br.len, '#7a5a40');
  }
  B.pop();
}

export function buildWalls(B, W, terrain, T, season) {
  const stone = T.colors.stone[0], h = W.h;
  B.mat = TEX.stone;
  for (const s of W.segs) {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const ry = Math.atan2(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const n = Math.max(1, Math.round(len / 2));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = s.a[0] + (s.b[0] - s.a[0]) * t, z = s.a[1] + (s.b[1] - s.a[1]) * t;
      const y = terrain.sample(x, z);
      B.boxB(x, y - 1, z, 1.6, h + 1, len / n + 0.05, stone, { ry });
      B.boxB(x, y + h, z, 1.7, 0.2, len / n + 0.05, shade(stone, 1.06), { ry });
      B.push(x, y + h + 0.2, z, ry);
      B.boxB(0.65, 0, 0, 0.4, 0.7, 0.9, stone);
      if (season === 'winter') B.boxB(0, 0, 0, 1.2, 0.1, len / n, SNOW);
      B.pop();
    }
  }
  for (const [x, z] of W.towers) {
    const y = terrain.sample(x, z);
    B.cyl(x, y - 1, z, 2.8, h + 3.5, stone, 12);
    B.mat = 0;
    B.cone(x, y + h + 2.5, z, 3.3, 3.6, season === 'winter' ? SNOW : (T.roofColors.tile || T.roofColors.slate || ['#b9503a'])[0], 12);
    for (let k = 0; k < 3; k++) { const a = k * 2.1; B.box(x + Math.cos(a) * 2.8, y + h, z + Math.sin(a) * 2.8, 0.3, 0.8, 0.3, '#2a2622', { ry: -a }); }
    B.mat = TEX.stone;
  }
  for (const g of W.gates) {
    const y = terrain.sample(g.x, g.z);
    B.push(g.x, y, g.z, g.rot);
    for (const sx of [-1, 1]) {
      B.boxB(sx * (g.w / 2 + 1.6), -1, 0, 3.2, h + 4, 3.6, stone);
      B.mat = 0;
      B.cone(sx * (g.w / 2 + 1.6), h + 3, 0, 2.6, 2.8, season === 'winter' ? SNOW : '#8a4a3a', 4);
      B.mat = TEX.stone;
    }
    B.boxB(0, h - 0.5, 0, g.w + 0.4, 2.2, 3.4, stone);
    B.boxB(0, h + 1.7, 0, g.w + 0.6, 0.25, 3.6, shade(stone, 1.06));
    B.pop();
  }
  B.mat = 0;
}

