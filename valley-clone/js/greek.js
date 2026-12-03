// Greek island (Cycladic) houses: whitewashed cubes that step down, soft rounded roof edges,
// barrel-vaulted roofs, little white chimneys and white stairs up to the roof terraces.
// Only used when the look has `cycladic: true`, so the other looks are unchanged.
import { P, shade } from './builder.js';

const SNOW = '#f5f8fb';
const PLASTER = 4;   // TEX.plaster in buildings.js

// extra recipe choices, made after the normal recipe (uses its own dice, Greek only)
export function cycladicSpec(s, b, T, rng) {
  const k = s.kind;
  s.cycladic = true;
  s.floors = Math.min(s.floors, 2);
  s.trim = rng.chance(0.45) ? s.shutterCol : (rng.chance(0.5) ? '#ffffff' : '#e8e2d2');
  s.chimneys = 0;
  s.roof.type = 'flat';
  if ((k === 'cottage' || (k === 'house' && s.floors === 1)) && rng.chance(0.45)) s.roof.type = 'vault';
  const cubey = k === 'house' || k === 'cottage' || k === 'farmhouse' || k === 'inn' || k === 'bakery';
  s.massing = cubey && b.w > 5.5 && rng.chance(0.75) ? 'cubes' : 'simple';
  if (s.massing === 'simple' && s.roof.type === 'flat' && rng.chance(0.15)) s.roof.type = 'hip';
  s.annexRoof = rng.chance(0.75) ? 'flat' : 'vault';
  s.annexSide = rng.chance(0.5) ? 1 : -1;
  s.annexDepth = rng.range(0.62, 0.85);
  s.annexW = rng.range(0.36, 0.46);
}

// a big cube for living in and a lower cube beside it, set back a little
export function cubesMassing(s, W, D) {
  const aw = W * s.annexW, mw = W - aw + 0.05, side = s.annexSide, ad = D * s.annexDepth;
  const lower = s.floors >= 2;
  return [
    { cx: -side * (W - mw) / 2, cz: 0, w: mw, d: D, floors: s.floors, main: true, doorX: 0 },
    { cx: side * (W / 2 - aw / 2), cz: -(D - ad) / 2, w: aw, d: ad,
      floors: lower ? s.floors - 1 : 1, floorH: lower ? undefined : s.floorH * 0.8,
      roof: { ...s.roof, type: s.annexRoof } },
  ];
}

// flat roof with a soft, rounded whitewashed rim and sometimes a little Cycladic chimney
export function cycladicParapet(B, w, d, y0, s, wallCol) {
  const c = s.snow ? SNOW : wallCol, r = 0.17, y = y0 + 0.55;
  B.cyl(w / 2 - 0.12, y, d / 2 - 0.12, r, w - 0.24, c, 8, { rz: Math.PI / 2 });
  B.cyl(w / 2 - 0.12, y, -d / 2 + 0.12, r, w - 0.24, c, 8, { rz: Math.PI / 2 });
  B.cyl(w / 2 - 0.12, y, -d / 2 + 0.12, r, d - 0.24, c, 8, { rx: Math.PI / 2 });
  B.cyl(-w / 2 + 0.12, y, -d / 2 + 0.12, r, d - 0.24, c, 8, { rx: Math.PI / 2 });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.sphere(x * (w / 2 - 0.12), y, z * (d / 2 - 0.12), r, r, r, c, { proto: P.sph1 });
  if (w > 3 && d > 3 && B.rng() < 0.55) {
    const cx = (B.rng() < 0.5 ? -1 : 1) * (w / 2 - 0.6), cz = (B.rng() - 0.5) * (d - 1.6);
    B.mat = PLASTER;
    B.boxB(cx, y0, cz, 0.55, 1.05, 0.55, wallCol);
    B.mat = 0;
    B.box(cx, y0 + 1.12, cz, 0.85, 0.1, 0.85, c);
    B.boxB(cx, y0 + 1.17, cz, 0.32, 0.3, 0.32, wallCol);
    B.box(cx, y0 + 1.5, cz, 0.55, 0.08, 0.55, c);
  }
}

// barrel-vaulted roof along the longer side: a low white half-cylinder on a thin ledge
export function vaultRoof(B, w, d, y0, s, wallCol) {
  const c = s.snow ? SNOW : wallCol, alongX = w >= d;
  const span = (alongX ? d : w) + 0.16, len = (alongX ? w : d) + 0.16, rise = span * 0.32;
  B.box(0, y0 + 0.06, 0, w + 0.16, 0.12, d + 0.16, shade(wallCol, 0.97));
  B.mat = PLASTER;
  if (alongX) B.add(P.halfCyl, len / 2, y0 + 0.1, 0, span, len, rise * 2, c, -Math.PI / 2, Math.PI / 2, 0);
  else B.add(P.halfCyl, 0, y0 + 0.1, len / 2, span, len, rise * 2, c, -Math.PI / 2, 0, 0);
  B.mat = 0;
  return { yr: y0 + 0.1 + rise, ye: y0, rise };
}

// white masonry steps on the lower cube's terrace, climbing to the big cube's roof
export function cycladicStairs(B, blocks, s) {
  const [main, annex] = blocks;
  if (!annex || !main.res || !annex.res) return;
  if ((annex.roof || s.roof).type !== 'flat') return;
  const y0 = annex.res.top + 0.08, rise = main.res.top + 0.08 - y0;
  if (rise < 1.2) return;
  const n = Math.ceil(rise / 0.26), stepH = rise / n, run = 0.3;
  if (n * run > annex.d - 0.8) return;
  const side = Math.sign(annex.cx - main.cx) || 1;
  const x = main.cx + side * (main.w / 2 + 0.5);
  const z0 = annex.cz + annex.d / 2 - 0.5;
  const wall = s.wallCols[s.wallCols.length - 1];
  B.mat = PLASTER;
  for (let i = 0; i < n; i++) {
    const z = z0 - i * run;
    B.boxB(x, y0, z, 0.9, (i + 1) * stepH, run, wall);
    B.boxB(x + side * 0.5, y0 + (i + 1) * stepH, z, 0.14, 0.5, run, wall);
  }
  B.mat = 0;
}
