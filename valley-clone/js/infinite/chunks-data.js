// The numbers for one piece of ground (pure data, no three.js), so it can be made in a background worker:
// the ground grid (height, colour, grain mix, crop rows), and for the Homeland continent also the
// river water, lakes, 3D roads and trees standing on it — all fitted to THIS piece's own ground,
// so nothing floats or sinks at any detail level.
import { roadRibbons } from './ribbons-data.js';
import { waterSurface } from './water-map.js';
import { chunkTrees } from './tree-data.js';
import { chunkHedges } from './hedge-data.js';
import { coastRockRecords } from './coast-rock-data.js';
import { coastalPaintWeight } from './coastal-profile.js';

export const CHUNK = 256;                         // metres per side
export const SINK = 1.0;                          // metres the ground sinks under a village's own ground

const AVG = [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]];
const NS = 4;                                     // metres either side used to measure the slope (= finest usual detail)

// Rock colour minus the ground under it, and sand colour minus the land beside it, at one corner.
// Corners are 4-16 m apart, so their blended weights drew straight, saw-toothed edges; with these
// differences the ground shader moves each rock/sand edge to its own wavy line per pixel.
export function paintDiffs(s, r, g, b, drk, dsd, k) {
  const w = s.rock || 0, sw = s.sand || 0, R = s.rockCol, S = s.sandCol;
  let G0 = r, G1 = g, G2 = b;                        // the colour with no rock
  if (R) {
    if (w < 0.85) { const q = 1 / (1 - w); G0 = Math.max(0, (r - w * R[0]) * q); G1 = Math.max(0, (g - w * R[1]) * q); G2 = Math.max(0, (b - w * R[2]) * q); }
    else if (s.groundCol) [G0, G1, G2] = s.groundCol;
    drk[k] = R[0] - G0; drk[k + 1] = R[1] - G1; drk[k + 2] = R[2] - G2;
  }
  if (S) {
    let L0, L1, L2;                                  // the colour with no sand
    if (sw < 0.85) { const q = 1 / (1 - sw); L0 = Math.max(0, (G0 - sw * S[0]) * q); L1 = Math.max(0, (G1 - sw * S[1]) * q); L2 = Math.max(0, (G2 - sw * S[2]) * q); }
    else if (s.landCol) [L0, L1, L2] = s.landCol;
    else { L0 = S[0]; L1 = S[1]; L2 = S[2]; }
    dsd[k] = S[0] - L0; dsd[k + 1] = S[1] - L1; dsd[k + 2] = S[2] - L2;
  }
}

export function chunkData(land, cx, cz, res, treeRes = res, shadows = false) {
  const n1 = res + 1, cell = CHUNK / res, x0 = cx * CHUNK, z0 = cz * CHUNK, m = n1 + 2;
  // Edges now match their neighbours exactly (ground-stitch.js bends a finer edge onto a coarser one),
  // so the skirt only covers the short moment before both pieces are shown together. It used to drop
  // 16-40 m and showed as a thick dark wall whenever a neighbour was late (owner video 2026-11-12).
  const skirt = 1 + cell * 0.1;
  const ws = !!land.surface;
  const sink = land.mode === 'endless' ? .08 : SINK;
  const hAt = (x, z) => land.height(x, z) - land.cover(x, z) * sink;
  // heights on a grid with a one-point border; wet = river/lake water level (NaN = dry)
  const H = new Float32Array(m * m), W = ws ? null : new Float32Array(n1 * n1);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const x = x0 + (i - 1) * cell, z = z0 + (j - 1) * cell;
    H[j * m + i] = hAt(x, z);
  }
  const nv = n1 * n1 + 4 * n1;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), mixw = new Float32Array(nv * 3);
  const coast = new Float32Array(nv), beach = new Float32Array(nv);
  const fld = new Float32Array(nv * 3), drk = new Float32Array(nv * 3), dsd = new Float32Array(nv * 3);
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
    const k = j * n1 + i, x = x0 + i * cell, z = z0 + j * cell, c0 = (j + 1) * m + i + 1;
    const h = H[c0];
    // Slope is always measured 4 m either side, whatever this piece's detail, so light and paint
    // (rock on slopes) are the same at a point on every detail level: no light/dark line where two
    // detail levels meet, and no shading jump when a piece is swapped for a finer one.
    const gx = cell === NS ? (H[c0 + 1] - H[c0 - 1]) / (2 * NS) : (hAt(x + NS, z) - hAt(x - NS, z)) / (2 * NS);
    const gz = cell === NS ? (H[c0 + m] - H[c0 - m]) / (2 * NS) : (hAt(x, z + NS) - hAt(x, z - NS)) / (2 * NS);
    const onEdge = i === 0 || j === 0 || i === res || j === res;
    const inv = 1 / Math.hypot(gx, 1, gz), slope = Math.hypot(gx, gz);
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    nor[k * 3] = -gx * inv; nor[k * 3 + 1] = inv; nor[k * 3 + 2] = -gz * inv;
    if (ws) {
      coast[k]=coastalPaintWeight(land.macro,x,z);
      const s = land.surface(x, z, h, slope);
      beach[k] = s.beach || 0;
      let r = s.r, g = s.g, b = s.b;
      if (res <= 16 && !onEdge) {
        // coarse far pieces: average a few nearby points so whole fields do not show as hard 16-32 m squares
        // (not on the edge: there the colour must equal the finer neighbour's colour at the same point)
        let rr = r, gg = g, bb = b;
        for (const [dx, dz] of AVG) { const q = land.surface(x + dx * cell, z + dz * cell, h, slope); rr += q.r; gg += q.g; bb += q.b; }
        r = rr / 5; g = gg / 5; b = bb / 5;
      }
      col[k * 3] = r; col[k * 3 + 1] = g; col[k * 3 + 2] = b;
      mixw[k * 3] = Math.max(0, 1 - s.rock - s.sand); mixw[k * 3 + 1] = s.rock; mixw[k * 3 + 2] = s.sand;
      paintDiffs(s, r, g, b, drk, dsd, k * 3);
      // Water/shore surface records have no crop rows. Undefined values become
      // NaNs in the GPU varying and turn adjoining triangles solid black.
      fld[k * 3] = s.rowC ?? 0; fld[k * 3 + 1] = s.rowS ?? 0;
      fld[k * 3 + 2] = s.crop ? -(.001 + (s.rowK ?? 0)) : (s.rowK ?? 0);
    } else {
      const wet = land.waterAt(x, z); W[k] = wet;
      const c = land.colour(x, z, h, slope, wet === wet && h < wet - 0.6 ? wet : NaN);   // teal only where the ground really is under water
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
      mixw[k * 3] = 1 - c[3] - c[4]; mixw[k * 3 + 1] = c[3]; mixw[k * 3 + 2] = c[4];
    }
  }
  // skirt: a copy of each edge point, dropped down, hides cracks between detail levels
  const edge = [k => k, k => res * n1 + k, k => k * n1, k => k * n1 + res];
  edge.forEach((f, s) => {
    for (let k = 0; k < n1; k++) {
      const i = n1 * n1 + s * n1 + k, src = f(k);
      pos[i * 3] = pos[src * 3]; pos[i * 3 + 1] = pos[src * 3 + 1] - skirt; pos[i * 3 + 2] = pos[src * 3 + 2];
      coast[i]=coast[src]; beach[i]=beach[src];
      for (const a of [nor, col, mixw, fld, drk, dsd]) a.copyWithin(i * 3, src * 3, src * 3 + 3);
    }
  });
  const idx = new (nv < 65535 ? Uint16Array : Uint32Array)((res * res + 4 * res) * 6);
  let o = 0;
  const quad = (a, b, c, d) => { idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; };
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const a = j * n1 + i; quad(a, a + 1, a + n1, a + n1 + 1); }
  const b = n1 * n1;
  for (let k = 0; k < res; k++) {
    quad(b + k + 1, b + k, k + 1, k);
    quad(b + n1 + k, b + n1 + k + 1, res * n1 + k, res * n1 + k + 1);
    quad(b + 2 * n1 + k, b + 2 * n1 + k + 1, k * n1, (k + 1) * n1);
    quad(b + 3 * n1 + k + 1, b + 3 * n1 + k, (k + 1) * n1 + res, k * n1 + res);
  }
  const out = { pos, nor, col, mix: mixw, fld, drk, dsd, coast, beach, idx, water: null, rivers: null, lakes: null, roads: null, trees: null };
  if (!ws) { out.water = oldWater(W, res, n1, x0, z0, cell); return out; }

  // the height of THIS piece's surface at any point inside it (exactly on its triangles)
  const groundY = (x, z) => {
    const fx = Math.min(res - 1e-6, Math.max(0, (x - x0) / cell)), fz = Math.min(res - 1e-6, Math.max(0, (z - z0) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, c = (j + 1) * m + i + 1;
    const h00 = H[c], h10 = H[c + 1], h01 = H[c + m], h11 = H[c + m + 1];
    return u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  };
  const lift = 0.04 + cell * 0.012;
  const stampsNear = (x, z) => land.stampsNear ? land.stampsNear(x, z) : null;
  out.rivers = waterSurface(land, x0, z0, CHUNK, res, groundY, lift);      // ONE water surface for rivers, lakes and mouths (water-map.js)
  out.roads = roadRibbons(land, x0, z0, CHUNK, groundY, lift, stampsNear);
  // trees: all of them near, fewer (but bigger) further out, and a thin scatter of very simple ones to the horizon
  const keep = treeRes >= 64 ? 1 : treeRes >= 32 ? 0.65 : treeRes >= 16 ? 0.22 : 0.065;
  const grow = treeRes >= 64 ? 1 : treeRes >= 32 ? 1.08 : treeRes >= 16 ? 1.45 : 1.9;
  out.trees = chunkTrees(land, x0, z0, CHUNK, groundY, keep, grow, stampsNear);
  // Shadow roots always use the same full-density natural ground samples,
  // independently of visible tree and terrain detail. Limited to nearby jobs.
  if(shadows)out.shadowTrees=chunkTrees(land,x0,z0,CHUNK,(x,z)=>land.height(x,z),1,1,stampsNear);
  if (res >= 16) out.coastRocks = coastRockRecords(land, x0, z0, CHUNK);
  if (treeRes >= 64) out.hedges = chunkHedges(land, x0, z0, CHUNK, groundY);
  land.decorateChunk?.(out);
  return out;
}

// river / lake water for the older world types: flat squares where all four corners are under water
function oldWater(W, res, n1, x0, z0, cell) {
  const wp = [];
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const q0 = W[j * n1 + i], q1 = W[j * n1 + i + 1], q2 = W[(j + 1) * n1 + i], q3 = W[(j + 1) * n1 + i + 1];
    if (q0 !== q0 || q1 !== q1 || q2 !== q2 || q3 !== q3) continue;
    const xa = x0 + i * cell, za = z0 + j * cell;
    wp.push(xa, q0, za, xa, q2, za + cell, xa + cell, q1, za, xa + cell, q1, za, xa, q2, za + cell, xa + cell, q3, za + cell);
  }
  return wp.length ? new Float32Array(wp) : null;
}

export const transferList = d => {
  const l = [d.pos.buffer, d.nor.buffer, d.col.buffer, d.mix.buffer, d.fld.buffer, d.drk.buffer, d.dsd.buffer, d.coast.buffer, d.beach.buffer, d.idx.buffer];
  if (d.water) l.push(d.water.buffer);
  for (const s of [d.rivers, d.lakes, d.roads]) if (s) l.push(s.pos.buffer, s.col.buffer, s.idx.buffer);
  for (const s of [d.rivers, d.lakes]) if (s?.waterInfo) l.push(s.waterInfo.buffer);
  if (d.roads?.acr) l.push(d.roads.acr.buffer);
  if (d.trees) for (const t of d.trees) l.push(t.m.buffer, t.c.buffer);
  if (d.shadowTrees) for (const t of d.shadowTrees) l.push(t.m.buffer,t.c.buffer);
  if (d.hedges) for (const a of d.hedges) l.push(a.buffer);
  return l;
};
