import { Terrain } from './terrain.js';
import { obbOverlap, smooth } from './geom.js';

export function* createWorldTerrainSteps(L, cfg) {
  const terrain = L.island ? new Terrain(L.E, L.h0, 2.2, 1000, true) : new Terrain(L.E, L.h0, L.E > 190 ? 2.0 : 1.7, 280, true);
  yield* terrain.fillHeights(L.h0);
  const rivers = L.rivers || (L.river ? [L.river] : []);
  const sea = !!(L.coast || L.island);

  // ---------- 1. shape the ground
  terrain.flattenRoads(L.roads);
  yield;
  for (const p of L.plazas) {
    let s = 0, n = 0;
    for (let a = 0; a < 6.28; a += 0.8) { s += terrain.sample(p.x + Math.cos(a) * p.r * 0.6, p.z + Math.sin(a) * p.r * 0.6); n++; }
    p.y = s / n;
  }
  for (const p of L.plazas) terrain.flattenCircle(p.x, p.z, p.r + (p.kind === 'green' ? 4 : 0.5), p.y, 5);
  for (const y of [...L.yards, ...L.churchyards]) { const a = terrain.avgRect(y.o); terrain.flattenRect(y.o, a.avg, 3); }
  if (cfg && cfg.carveFn) yield* terrain.carveWithSteps(cfg.carveFn);
  else for (const rv of rivers) terrain.carveRiver(rv);
  for (const p of L.ponds) { if (p.level === undefined) p.level = terrain.sample(p.x, p.z) - 0.35; terrain.carvePond(p); }

  // Fit after all garden/channel operations, which used to overwrite house pads.
  for (const b of L.buildings) {
    const a = terrain.avgRect(b.cozyFootprint || b.o); b.y = a.avg; b.minH = a.min;
  }
  yield* fitBuildingPads(terrain, L.buildings);
  for (const b of L.buildings) if (b.cozyFootprint) {
    b.minH = terrain.avgRect(b.cozyFootprint).min;
  }

  return terrain;
}

export function restoreWorldTerrain(L, data) {
  const terrain = Object.assign(Object.create(Terrain.prototype), data.terrain);
  L.roads.forEach((r, i) => { r.hs = data.roads[i]; });
  L.plazas.forEach((p, i) => { p.y = data.plazas[i]; });
  L.buildings.forEach((b, i) => { [b.y, b.minH] = data.buildings[i]; });
  L.ponds.forEach((p, i) => { p.level = data.ponds[i]; });
  // Non-fixed village rivers may be reversed by carving.
  if (data.rivers) L.rivers = data.rivers;
  return terrain;
}

// The endless world's base colours under a village (fields and meadow around it), using the final village grid for
// slope. Worked out on the old 96 x 96 grid first; cells whose corners differ (a field edge, a shore) are filled in
// at 4x finer dots (lo 384, ~1.5 m), the rest smoothly from their corners. 96 dots alone (5-8 m each) showed the
// fields around a village as blurred blotches from the air (user recording 2026-10-10).
export function villageSurfacePixels(L, terrain) {
  if (!L.surfaceFn) return null;
  const R = 4, G = 97, lo = (G - 1) * R, E = L.E, cell = 2 * E / lo;
  const pixels = new Uint8ClampedArray(lo * lo * 4);
  const toByte = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - .055);
  const at = (i, j, out, o) => {
    const x = Math.min(E, -E + (i + 0.5) * cell), z = Math.min(E, -E + (j + 0.5) * cell), h = terrain.sample(x, z);
    const gx = (terrain.sample(x+cell,z)-terrain.sample(x-cell,z))/(2*cell), gz = (terrain.sample(x,z+cell)-terrain.sample(x,z-cell))/(2*cell);
    const surface = L.surfaceFn(x,z,h,Math.hypot(gx,gz));
    out[o] = toByte(surface.r); out[o+1] = toByte(surface.g); out[o+2] = toByte(surface.b); out[o+3] = surface.crop ? (surface.edgeD ?? 99) : 99;
  };
  const grid = new Float32Array(G * G * 4), one = new Float32Array(4);
  for (let gj = 0; gj < G; gj++) for (let gi = 0; gi < G; gi++) at(gi * R, gj * R, grid, (gj * G + gi) * 4);
  for (let cj = 0; cj < G - 1; cj++) for (let ci = 0; ci < G - 1; ci++) {
    const a = (cj * G + ci) * 4, b = a + 4, c = a + G * 4, d = c + 4;
    let diff = 0;
    for (let q = 0; q < 3; q++) diff = Math.max(diff, Math.max(grid[a+q], grid[b+q], grid[c+q], grid[d+q]) - Math.min(grid[a+q], grid[b+q], grid[c+q], grid[d+q]));
    const smooth = diff < 6 && Math.min(grid[a+3], grid[b+3], grid[c+3], grid[d+3]) >= 9;
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
      const k = ((cj * R + j) * lo + ci * R + i) * 4;
      if (smooth) {
        const u = i / R, w = j / R, A = (1-u)*(1-w), B = u*(1-w), C = (1-u)*w, D = u*w;
        for (let q = 0; q < 3; q++) pixels[k+q] = grid[a+q]*A + grid[b+q]*B + grid[c+q]*C + grid[d+q]*D;
      } else { at(ci * R + i, cj * R + j, one, 0); pixels[k] = one[0]; pixels[k+1] = one[1]; pixels[k+2] = one[2]; }
      pixels[k+3] = 255;
    }
  }
  return pixels;
}

// Nearby pads share a terrace when their interpolation guards overlap.
// Core pads always win over another pad's blending shoulder; sequential
// flattenRect calls used to raise the edge of a previously fitted porch.
function* fitBuildingPads(terrain, buildings) {
  const pads = buildings.map(b => {
    const o = b.cozyFootprint || b.o;
    const guard = b.cozyFootprint ? terrain.step * Math.SQRT2 : 0;
    return { b, o: { ...o, hw: o.hw + guard, hd: o.hd + guard, br: o.br + guard * Math.SQRT2 }, margin: b.kind === 'castle' ? 5 : 2.5 };
  });
  const parent = pads.map((_, i) => i);
  const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let i = 0; i < pads.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = pads[i].o, b = pads[j].o;
      if (Math.hypot(a.x - b.x, a.z - b.z) < a.br + b.br && obbOverlap(a, b)) parent[find(i)] = find(j);
    }
    yield;
  }
  const sums = new Map();
  pads.forEach((p, i) => { const k = find(i), s = sums.get(k) || [0, 0]; s[0] += p.b.y; s[1]++; sums.set(k, s); });
  const weights = new Float32Array(terrain.h.length), targets = new Float32Array(terrain.h.length);
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i], o = p.o, sum = sums.get(find(i)); p.b.y = sum[0] / sum[1];
    terrain._each(o.x, o.z, o.br + p.margin, (k, x, z) => {
      const dx = x - o.x, dz = z - o.z;
      const lx = Math.abs(dx * o.ux + dz * o.uz) - o.hw, lz = Math.abs(dx * o.vx + dz * o.vz) - o.hd;
      const d = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)), w = 1 - smooth(0, p.margin, d);
      if (w > weights[k]) { weights[k] = w; targets[k] = p.b.y; }
    });
    yield;
  }
  for (let k = 0; k < terrain.h.length; k++) if (weights[k] > 0) terrain.h[k] += (targets[k] - terrain.h[k]) * weights[k];
}
