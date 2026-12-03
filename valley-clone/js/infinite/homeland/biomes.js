// Biome classification and packing for the homeland continent.
// Only uses permitted biomes:
//   0: ocean, 1: lake, 4: alpine, 5: taiga, 6: temperate forest,
//   8: grassland, 9: steppe, 12: savanna, 14: swamp.
// Steppe and savanna occur exclusively towards the southern edge.

import { makeNoise } from './fast-noise.js';

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function generateBiomes(seed, width, height, heights, waters) {
  const size = width * height;
  const biomes = new Uint32Array(size);

  const nForest = makeNoise(seed * 23 + 1);
  const nMoist = makeNoise(seed * 23 + 2);

  const invW = 1 / (width - 1);
  const invH = 1 / (height - 1);

  for (let z = 0; z < height; z++) {
    const row = z * width;
    const lat = z * invH; // 0 = North, 1 = South
    const mz = z * 24;

    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const h = heights[idx];
      const w = waters[idx];
      const mx = x * 24;

      let b1 = 8;
      let b2 = 8;
      let blend = 0;

      if (h <= 0) {
        // 0: Ocean
        b1 = 0;
        b2 = 0;
        blend = 0;
      } else if (w > h + 2 && w > 5) {
        // 1: Lake
        b1 = 1;
        b2 = 1;
        blend = 0;
      } else {
        // Land Biomes
        const forestNoise = nForest.fbm(mx / 750, mz / 750, 3);
        const moistNoise = nMoist.fbm(mx / 600, mz / 600, 2);

        if (h > 5200) {
          // 4: Alpine (high peaks and rocky crags)
          b1 = 4;
          b2 = 5; // fades into taiga on lower shoulders
          blend = Math.round(clamp((6200 - h) / 1000, 0, 1) * 255);
        } else if (h > 3400 || (lat < 0.20 && h > 600)) {
          // 5: Taiga (conifers and subalpine woods)
          b1 = 5;
          b2 = forestNoise > 0 ? 6 : 8;
          blend = Math.round(clamp((3800 - h) / 600, 0, 1) * 255);
        } else if (lat > 0.74) {
          // Warm and dry South: Steppe (9) and Savanna (12)
          const southFactor = clamp((lat - 0.74) / 0.26, 0, 1);
          if (moistNoise < -0.05) {
            // 9: Steppe
            b1 = 9;
            b2 = 8;
            blend = Math.round((1 - southFactor) * 255);
          } else {
            // 12: Savanna
            b1 = 12;
            b2 = 8;
            blend = Math.round((1 - southFactor) * 255);
          }
        } else if (h < 50 && moistNoise > 0.38) {
          // 14: Swamp (flat low-lying coastal/river wetlands)
          b1 = 14;
          b2 = 6;
          blend = Math.round(clamp((0.55 - moistNoise) / 0.17, 0, 1) * 255);
        } else {
          // Temperate Heartland: Broadleaf Woods (6) and Rolling Grassland (8)
          if (forestNoise > 0.08) {
            b1 = 6;
            b2 = 8;
            blend = Math.round(clamp((0.35 - forestNoise) / 0.27, 0, 1) * 255);
          } else {
            b1 = 8;
            b2 = 6;
            blend = Math.round(clamp((forestNoise + 0.15) / 0.23, 0, 1) * 255);
          }
        }
      }

      blend = clamp(blend, 0, 255);
      biomes[idx] = (b1 & 0xff) | ((b2 & 0xff) << 8) | ((blend & 0xff) << 16);
    }
  }

  return biomes;
}
