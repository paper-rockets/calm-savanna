// Japanese village houses (looks with `wafu: true`): dark board skirting under white walls,
// wooden lattice over ground-floor windows, a little tiled roof between floors, shop curtains
// and red paper lanterns at shop and inn doors, wooden verandas, and steep thatched farmhouses.
import { P, shade } from './builder.js';

const SNOW = '#f5f8fb';
const WOOD = 3;   // TEX.wood in buildings.js

// extra recipe choices after the normal recipe (own dice, Japanese only)
export function wafuSpec(s, b, T, rng) {
  const k = s.kind;
  s.wafu = true;
  s.balcony = false; s.boxes = false; s.canopy = false; s.dormers = 0; s.porch = false;
  s.koshi = rng.chance(0.65);
  s.noren = !!s.awning || k === 'inn' || k === 'bakery';
  s.norenCol = rng.pick(['#2f3f6a', '#2f3f6a', '#3a4a3a', '#5a3d28']);
  s.awning = null;
  s.engawa = (k === 'house' || k === 'cottage') && s.floors === 1 && (b.frontSpace || 0) >= 1.4 && rng.chance(0.7);
  if (k === 'farmhouse' || (k === 'cottage' && rng.chance(0.3))) {
    // gassho-style farmhouse: very steep thatched gable roof
    s.roof = { mat: 'thatch', color: rng.pick(T.roofColors.thatch), type: 'gable', pitch: rng.range(1.5, 1.8), ov: 0.7, front: false };
    s.massing = 'simple';
  } else {
    s.roof.type = 'hip';
    s.roof.front = false;
  }
}

// details for one wall face (face frame: wall at z = 0, outward +z)
export function wafuFace(B, s, o) {
  const { len, y, fh, f, floors, isFront, isGround, kind, slots, doorX } = o;
  const dark = shade(s.timber, 1.25);
  if (isGround && kind !== 'wood') {
    // board skirting along the bottom of the wall
    B.mat = WOOD;
    B.box(0, y + 0.4, 0.035, len - 0.02, 0.8, 0.05, dark);
    B.mat = 0;
    for (let x = -len / 2 + 0.25; x < len / 2 - 0.1; x += 0.45) B.box(x, y + 0.4, 0.065, 0.05, 0.8, 0.02, s.timber);
    B.box(0, y + 0.82, 0.06, len, 0.06, 0.06, s.timber);
  }
  if (isGround && s.koshi) {
    // vertical wooden lattice in front of the ground-floor windows
    const wh = Math.min(s.winH, fh - 1.1), wy = y + 0.85, ww = s.winW;
    for (const x of slots) {
      if (isFront && Math.abs(x - doorX) < ww / 2 + 0.8) continue;
      const n = Math.max(4, Math.round(ww / 0.13));
      for (let i = 0; i <= n; i++) B.box(x - ww / 2 + i * ww / n, wy + wh / 2, 0.15, 0.045, wh + 0.12, 0.045, s.timber);
      for (const yy of [wy - 0.04, wy + wh + 0.06]) B.box(x, yy, 0.15, ww + 0.1, 0.06, 0.08, s.timber);
    }
  }
  if (f === 0 && floors > 1) {
    // a small tiled roof running along the wall between the floors
    const rc = s.snow ? SNOW : s.roof.color;
    B.box(0, y + fh - 0.2, 0.42, len + 0.6, 0.07, 0.9, rc, { rx: 0.42 });
    B.box(0, y + fh - 0.39, 0.84, len + 0.6, 0.08, 0.06, shade(rc, 0.8));
  }
  if (isFront && isGround && s.noren) {
    // split curtain over the door, and two red paper lanterns
    const top = s.plinth + 2.3;
    B.box(doorX, top, 0.22, 1.5, 0.05, 0.05, s.timber);
    for (let i = 0; i < 3; i++) B.box(doorX - 0.47 + i * 0.47, top - 0.38, 0.2, 0.44, 0.72, 0.02, s.norenCol);
    B.box(doorX, top - 0.32, 0.22, 0.2, 0.2, 0.01, '#f2ead6');
    for (const sx of [-1, 1]) {
      const lx = doorX + sx * 1.0, ly = s.plinth + 1.95;
      B.box(lx, ly + 0.48, 0.2, 0.04, 0.04, 0.4, s.timber);
      B.cyl(lx, ly + 0.3, 0.4, 0.13, 0.06, '#2a2622', 8);
      B.sphere(lx, ly, 0.4, 0.22, 0.32, 0.22, '#d8402e', { proto: P.sph2 });
      B.cyl(lx, ly - 0.33, 0.4, 0.13, 0.06, '#2a2622', 8);
      B.glow(lx, ly, 0.6, 1.4, '#ff9a6a');
    }
  }
}

// wooden veranda along the front of a single-storey house
export function engawa(B, blk, s) {
  if (!s.engawa) return;
  const dz = 0.85, z = blk.cz + blk.d / 2 + dz / 2, w = blk.w - 0.2, yTop = s.plinth;
  B.mat = WOOD;
  B.boxB(blk.cx, -0.05, z, w, yTop + 0.05, dz, '#9a7350');
  B.mat = 0;
  for (let x = -w / 2 + 0.15; x < w / 2; x += 0.3) B.box(blk.cx + x, yTop + 0.005, z, 0.02, 0.01, dz, shade('#9a7350', 0.8));
  const postH = s.floorH - 0.1;
  const n = Math.max(2, Math.round(w / 2.2));
  for (let i = 0; i <= n; i++) B.boxB(blk.cx - w / 2 + 0.1 + i * (w - 0.2) / n, yTop, z + dz / 2 - 0.1, 0.14, postH, 0.14, s.timber);
  B.box(blk.cx, yTop + postH - 0.07, z + dz / 2 - 0.1, w, 0.14, 0.16, s.timber);
  // a flat stepping stone in front
  B.boxB(blk.cx, -0.05, z + dz / 2 + 0.35, 0.9, 0.18, 0.5, '#a8a296');
}
