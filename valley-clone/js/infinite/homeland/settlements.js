// Settlement placement and classification.
// Generates ~150 * (cells/1020)^2 settlements on flat dry land.
// Guarantees zero settlements in the sea or lakes.

import { makeRng, makeNoise } from './fast-noise.js';
import { makeNameGenerator } from './names.js';

const CELL_FT = 6193;

export function generateSettlements(seed, width, height, heights, waters, biomes, rivers) {
  const rng = makeRng(seed * 31 + 43);
  const nameGen = makeNameGenerator(seed);

  const targetCount = Math.max(8, Math.round(150 * Math.pow(width / 1020, 2)));

  // Mark river cells for fast proximity checks
  const riverGrid = new Uint8Array(width * height);
  for (const poly of rivers) {
    for (const pt of poly) {
      const rx = Math.round(pt[0] / CELL_FT);
      const rz = Math.round(pt[1] / CELL_FT);
      for (let dz = -3; dz <= 3; dz++) {
        const pz = rz + dz;
        if (pz < 0 || pz >= height) continue;
        for (let dx = -3; dx <= 3; dx++) {
          const px = rx + dx;
          if (px < 0 || px >= width) continue;
          riverGrid[pz * width + px] = 1;
        }
      }
    }
  }

  // Pre-filter valid dry land candidate cells
  const candidateCells = [];
  const approxSpacing = Math.max(12, Math.floor(Math.sqrt((width * height * 0.6) / targetCount) * 0.72));

  // Subdivided spatial grid for Poisson-disc spacing
  const gridStep = approxSpacing;
  const cols = Math.ceil(width / gridStep);
  const rows = Math.ceil(height / gridStep);
  const spatialBins = new Map();

  function canPlace(cx, cz, minDist) {
    const bx = Math.floor(cx / gridStep);
    const bz = Math.floor(cz / gridStep);
    for (let j = Math.max(0, bz - 2); j <= Math.min(rows - 1, bz + 2); j++) {
      for (let i = Math.max(0, bx - 2); i <= Math.min(cols - 1, bx + 2); i++) {
        const bin = spatialBins.get(j * cols + i);
        if (!bin) continue;
        for (const [ox, oz] of bin) {
          if (Math.hypot(ox - cx, oz - cz) < minDist) return false;
        }
      }
    }
    return true;
  }

  function addPlaced(cx, cz) {
    const bx = Math.floor(cx / gridStep);
    const bz = Math.floor(cz / gridStep);
    const k = bz * cols + bx;
    let bin = spatialBins.get(k);
    if (!bin) {
      bin = [];
      spatialBins.set(k, bin);
    }
    bin.push([cx, cz]);
  }

  // 1. Primary pass across jittered spatial buckets
  // Visit buckets in seeded random order so the warm south gets towns too.
  const buckets = rng.shuffle(Array.from({ length: cols * rows }, (_, i) => i));
  for (const bucket of buckets) {
      if (candidateCells.length >= targetCount) break;
      const bx = bucket % cols, bz = Math.floor(bucket / cols);
      const x0 = bx * gridStep;
      const z0 = bz * gridStep;

      let bestCell = null;
      let minSlope = Infinity;

      for (let attempt = 0; attempt < 8; attempt++) {
        const px = rng.int(x0, Math.min(width - 2, x0 + gridStep - 1));
        const pz = rng.int(z0, Math.min(height - 2, z0 + gridStep - 1));
        const idx = pz * width + px;

        const h = heights[idx];
        const w = waters[idx];

        // Must be on dry land, strictly not in lake or sea
        if (h <= 4 || (w > h + 2 && w > 5)) continue;

        // Local slope / roughness
        const hL = heights[idx - 1];
        const hR = heights[idx + 1];
        const hU = heights[idx - width];
        const hD = heights[idx + width];
        const roughness = Math.max(Math.abs(h - hL), Math.abs(h - hR), Math.abs(h - hU), Math.abs(h - hD));

        if (roughness < 45 && roughness < minSlope && canPlace(px, pz, approxSpacing)) {
          minSlope = roughness;
          bestCell = [px, pz, idx, h, roughness];
        }
      }

      if (bestCell) {
        candidateCells.push(bestCell);
        addPlaced(bestCell[0], bestCell[1]);
      }
  }

  // 2. Secondary fill pass if more settlements needed to hit target count exactly
  let fillDist = approxSpacing * 0.75;
  for (let attempt = 0; attempt < targetCount * 30 && candidateCells.length < targetCount; attempt++) {
    const px = rng.int(8, width - 9);
    const pz = rng.int(8, height - 9);
    const idx = pz * width + px;

    const h = heights[idx];
    const w = waters[idx];

    if (h <= 4 || (w > h + 2 && w > 5)) continue;

    const hL = heights[idx - 1];
    const hR = heights[idx + 1];
    const hU = heights[idx - width];
    const hD = heights[idx + width];
    const roughness = Math.max(Math.abs(h - hL), Math.abs(h - hR), Math.abs(h - hU), Math.abs(h - hD));

    if (roughness < 55 && canPlace(px, pz, fillDist)) {
      candidateCells.push([px, pz, idx, h, roughness]);
      addPlaced(px, pz);
    }
  }

  // 3. Classify and build settlement objects
  // Sort candidate cells by central suitability for capital and cities
  const centerCol = width * 0.5;
  const centerRow = height * 0.5;
  candidateCells.sort((a, b) => {
    const distA = Math.hypot(a[0] - centerCol, a[1] - centerRow) + a[4] * 2;
    const distB = Math.hypot(b[0] - centerCol, b[1] - centerRow) + b[4] * 2;
    return distA - distB;
  });

  const cityCount = Math.max(2, Math.min(4, Math.round(3 * (width / 1020))));
  const townCount = Math.max(4, Math.round(candidateCells.length * 0.12));

  const settlements = [];

  for (let i = 0; i < candidateCells.length; i++) {
    const [col, row, cellIdx, h] = candidateCells[i];
    const isRiver = riverGrid[cellIdx] === 1;

    // Check coastal proximity (any neighbor cell is sea)
    let isCoastal = false;
    for (let dz = -3; dz <= 3 && !isCoastal; dz++) {
      const pz = row + dz;
      if (pz < 0 || pz >= height) continue;
      for (let dx = -3; dx <= 3; dx++) {
        const px = col + dx;
        if (px < 0 || px >= width) continue;
        if (heights[pz * width + px] <= 0) {
          isCoastal = true;
          break;
        }
      }
    }

    // Assign Tier
    let tier = 'village';
    let capital = false;
    if (i === 0) {
      tier = 'metropolis';
      capital = true;
    } else if (i < cityCount) {
      tier = 'city';
    } else if (i < cityCount + townCount) {
      tier = 'town';
    }

    // Assign Kind
    let kind = 'farming';
    const mainBiome = biomes[cellIdx] & 0xff;

    if (isCoastal) {
      kind = tier === 'village' ? (rng.chance(0.6) ? 'fishing' : 'port') : 'port';
    } else if (isRiver) {
      kind = tier === 'village' ? 'river' : (rng.chance(0.5) ? 'market' : 'river');
    } else if (h > 1200 || mainBiome === 4) {
      kind = rng.chance(0.65) ? 'mining' : 'fortress';
    } else if (mainBiome === 6 || mainBiome === 5) {
      kind = 'lumber';
    } else if (mainBiome === 9 || mainBiome === 12) {
      kind = 'herding';
    } else {
      kind = tier === 'village' ? (rng.chance(0.7) ? 'farming' : 'market') : 'market';
    }

    // Population
    let pop = 150;
    if (tier === 'metropolis') pop = 24000 + rng.int(0, 7000);
    else if (tier === 'city') pop = 6000 + rng.int(0, 5000);
    else if (tier === 'town') pop = 1200 + rng.int(0, 1600);
    else pop = 75 + rng.int(0, 320);

    // Regional Culture (0..3)
    const culture = ((row > height * 0.5 ? 2 : 0) + (col > width * 0.5 ? 1 : 0)) % 4;

    const sSeed = (seed * 10007 + i * 269) >>> 0;
    const name = nameGen.nextName(kind, tier, isCoastal);
    const detail = nameGen.getDetail(kind);

    settlements.push({
      tier,
      kind,
      coastal: isCoastal,
      river: isRiver,
      capital,
      culture,
      cell: cellIdx,
      x: (col + 0.5) * CELL_FT,
      y: (row + 0.5) * CELL_FT,
      pop,
      seed: sSeed,
      name,
      detail
    });
  }

  return settlements;
}
