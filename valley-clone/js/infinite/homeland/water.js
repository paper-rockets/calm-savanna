// Lake placement, basin carving, and downhill river network generation.
// Enforces strict downhill monotonicity and guarantees all rivers terminate in sea or lakes.

import { makeRng, makeNoise } from './fast-noise.js';
import { drainage } from './drainage.js';

const CELL_FT = 6193;

// Compute 2-pass Euclidean distance to the sea in cell units
function computeSeaDist(heights, width, height) {
  const size = width * height;
  const dist = new Float32Array(size);
  const BIG = 1e6;
  const SQRT2 = 1.41421356;

  for (let i = 0; i < size; i++) {
    dist[i] = heights[i] <= 0 ? 0 : BIG;
  }

  // Forward pass: top-left to bottom-right
  for (let z = 0; z < height; z++) {
    const row = z * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
      if (z > 0) {
        d = Math.min(d, dist[idx - width] + 1);
        if (x > 0) d = Math.min(d, dist[idx - width - 1] + SQRT2);
        if (x < width - 1) d = Math.min(d, dist[idx - width + 1] + SQRT2);
      }
      dist[idx] = d;
    }
  }

  // Backward pass: bottom-right to top-left
  for (let z = height - 1; z >= 0; z--) {
    const row = z * width;
    for (let x = width - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x < width - 1) d = Math.min(d, dist[idx + 1] + 1);
      if (z < height - 1) {
        d = Math.min(d, dist[idx + width] + 1);
        if (x < width - 1) d = Math.min(d, dist[idx + width + 1] + SQRT2);
        if (x > 0) d = Math.min(d, dist[idx + width - 1] + SQRT2);
      }
      dist[idx] = d;
    }
  }

  return dist;
}

export function generateWater(seed, width, height, heights) {
  const size = width * height;
  const waters = new Float32Array(size);
  const rng = makeRng(seed * 19 + 7);
  const noise = makeNoise(seed * 19 + 13);
  const seaDist = computeSeaDist(heights, width, height);

  // 1. Lake Placement and Basin Carving
  const lakeCount = Math.max(2, Math.round(5 * ((width * height) / (1020 * 1020))));
  const lakes = [];
  const lakeOutlets = [];

  for (let attempt = 0; attempt < lakeCount * 10 && lakes.length < lakeCount; attempt++) {
    const lx = rng.int(Math.floor(width * 0.15), Math.floor(width * 0.85));
    const lz = rng.int(Math.floor(height * 0.15), Math.floor(height * 0.85));
    const centerIdx = lz * width + lx;
    const baseH = heights[centerIdx];

    // Place lakes in inland low-to-mid elevation basins
    if (baseH < 120 || baseH > 1800 || seaDist[centerIdx] < 20) continue;

    // Check spacing from existing lakes
    const tooClose = lakes.some(l => Math.hypot(l.x - lx, l.z - lz) < 60);
    if (tooClose) continue;

    const radius = rng.int(5, 11);

    // Find the lowest rim cell around the lake perimeter
    let minRimH = Infinity;
    let outletX = lx;
    let outletZ = lz;

    for (let a = 0; a < 24; a++) {
      const angle = (a / 24) * Math.PI * 2;
      const rx = Math.round(lx + Math.cos(angle) * (radius + 1));
      const rz = Math.round(lz + Math.sin(angle) * (radius + 1));
      if (rx < 0 || rx >= width || rz < 0 || rz >= height) continue;
      const rh = heights[rz * width + rx];
      if (rh < minRimH) {
        minRimH = rh;
        outletX = rx;
        outletZ = rz;
      }
    }

    const lakeSurface = Math.max(30, minRimH - 0.5);

    // Carve hollow basin and assign waters surface
    let carvedCells = 0;
    for (let dz = -radius - 2; dz <= radius + 2; dz++) {
      const pz = lz + dz;
      if (pz < 1 || pz >= height - 1) continue;
      for (let dx = -radius - 2; dx <= radius + 2; dx++) {
        const px = lx + dx;
        if (px < 1 || px >= width - 1) continue;
        const dist = Math.hypot(dx, dz);
        const wobble = 1 + 0.22 * noise.n2(px / 6, pz / 6);
        const normDist = dist / (radius * wobble);

        if (normDist <= 1.0) {
          const idx = pz * width + px;
          const basinDepth = (1 - normDist * normDist) * 16 + 4;
          heights[idx] = Math.min(heights[idx], lakeSurface - basinDepth);
          waters[idx] = lakeSurface;
          carvedCells++;
        }
      }
    }

    if (carvedCells >= 8) {
      lakes.push({ x: lx, z: lz, radius, surface: lakeSurface });
      lakeOutlets.push({ x: outletX, z: outletZ, surface: lakeSurface });
    }
  }

  // 2. Route rivers through the lowest connected valleys, ending at actual water.
  const { downstream, levels } = drainage(width, height, heights, waters);
  const targetRivers = Math.max(6, Math.round(18 * size / (1020 * 1020)));
  const sources = [];
  for (let attempt = 0; attempt < targetRivers * 80 && sources.length < targetRivers; attempt++) {
    const x = rng.int(Math.floor(width * 0.12), Math.floor(width * 0.88));
    const z = rng.int(Math.floor(height * 0.12), Math.floor(height * 0.88));
    const i = z * width + x;
    if (heights[i] < 500 || heights[i] > 2400 || waters[i] > 0 || seaDist[i] < 35) continue;
    if (sources.some(s => Math.hypot(s.x - x, s.z - z) < 35)) continue;
    sources.push({ x, z, i });
  }
  const rivers = [], used = new Uint8Array(size);
  for (const source of sources) {
    const cells = [], path = [];
    let i = source.i, q = 400000;
    while (i >= 0 && cells.length < size) {
      const x = i % width, z = (i - x) / width;
      cells.push(i);
      path.push([x * CELL_FT, z * CELL_FT, levels[i], q, 0]);
      if (downstream[i] < 0) break;
      q += 75000;
      i = downstream[i];
    }
    if (path.length < 30 || cells.filter(i => !used[i]).length < 25) continue;
    for (let k = 0; k < cells.length - 1; k++) {
      const cell = cells[k];
      // A shallow bed only. Never create an inland sea cell as a false mouth.
      if (waters[cell] === 0) heights[cell] = Math.max(0.25, levels[cell] - 2.5);
      used[cell] = 1;
    }
    rivers.push(path);
  }
  return { waters, rivers, lakes };
}
