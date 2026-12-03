// Hedges, fences and stone walls along the field edges of one ground piece, plus a few sheep in the pastures
// (made in a background worker, only for the pieces nearest the camera). Each edge is walked in 4 m steps
// and every step that really lies on that field's edge (not on a road, river or in a village) gets a piece.
import { hash } from '../rng.js';
import { KIND, EDGE } from './landuse.js';

const STEP = 4;
// out: per type (0 hedge, 1 fence, 2 wall, 3 sheep) instance numbers [x, y, z, angle, length]
export function chunkHedges(land, x0, z0, size, groundY) {
  if (!land.use || !land.stampsNearFarm) return null;
  const out = [[], [], [], []];
  const towns = new Set();
  let gate = [0, 0, 0, 0, 0, 1];
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const l = land.stampsNearFarm(x0 + i * size / 4, z0 + j * size / 4); if (l) for (const t of l) towns.add(t); }
  for (const t of towns) {
    const I = land.use.townInfo(t), ca = Math.cos(I.ang), sa = Math.sin(I.ang);
    const R = I.farmR * 1.25;
    // field-grid lines that cross this chunk: lines of constant u (every pw) and of constant v (every pd, offset per column)
    const toW = (u, v) => [t.x + u * ca - v * sa, t.z + u * sa + v * ca];
    const iMin = Math.floor(-R / I.pw), iMax = Math.ceil(R / I.pw);
    for (let i = iMin; i <= iMax; i++) {
      const off = (hash(I.seed, i, 7) / 4294967296) * I.pd;
      // edge along u = i * pw (between columns i-1 and i), and the cross edges of column i
      for (let v = -R; v < R; v += STEP) {
        const w = v + STEP / 2 + off, j = Math.floor(w / I.pd);
        gate = [I.seed, i, j, 5, Math.floor((w - j * I.pd) / STEP), Math.ceil(I.pd / STEP)];
        tryPiece(t, i * I.pw + 0.01, v + STEP / 2, toW, ca, sa, Math.PI / 2 + I.ang, true);
      }
      for (let j = Math.floor((-R + off) / I.pd); j <= Math.ceil((R + off) / I.pd); j++) {
        const v = j * I.pd - off + 0.01;
        for (let u = i * I.pw; u < (i + 1) * I.pw - 0.1; u += STEP) {
          gate = [I.seed, i, j, 6, Math.floor((u - i * I.pw) / STEP), Math.ceil(I.pw / STEP)];
          tryPiece(t, u + STEP / 2, v, toW, ca, sa, I.ang, false);
        }
      }
    }
  }
  function tryPiece(t, u, v, toW, ca, sa, ang, alongV) {
    const [x, z] = toW(u, v);
    if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) return;
    const h = groundY(x, z);
    const U = land.use.at(x, z, h, 0);
    if (land.nearWater && land.nearWater(x, z, 3.5)) return;                 // never across a lake or river
    if (Math.hypot(groundY(x + 3, z) - h, groundY(x, z + 3) - h) / 3 > 0.5) return;   // nor up a cliff
    if (U.town !== t || (U.kind !== KIND.BORDER && U.kind !== KIND.FIELD) || U.edge === EDGE.NONE || U.edgeD > 1.5) return;
    // gates: at most one gap (one piece wide) per field side, on about half of the sides
    const gh = hash(gate[0], gate[1], gate[2], gate[3]);
    if ((gh & 1) && gate[4] === (gh >>> 4) % gate[5]) return;
    out[U.edge === EDGE.HEDGE ? 0 : U.edge === EDGE.FENCE ? 1 : 2].push(x, h, z, ang, STEP);
  }
  // sheep in the pastures
  for (let k = 0; k < 40; k++) {
    const r = hash(x0, z0, k, 'sheep');
    const x = x0 + (r & 1023) / 1024 * size, z = z0 + ((r >>> 10) & 1023) / 1024 * size;
    const h = groundY(x, z), U = land.use.at(x, z, h, 0);
    if (U.kind !== KIND.FIELD || !U.crop.sheep || U.edgeD < 4) continue;
    out[3].push(x, h, z, ((r >>> 20) & 255) / 255 * 6.283, 1);
  }
  return out.some(a => a.length) ? out.map(a => new Float32Array(a)) : null;
}
