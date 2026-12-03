// Base heightmap generation for the continent.
// Elevation in feet. Sea level = 0, sea floor negative.
// Preserves 55%-75% land ratio across all grid sizes and keeps real-world feature sizes in metres.

import { makeNoise } from './fast-noise.js';

// Smooth interpolation curve (Hermite smoothstep)
function sm(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function generateHeights(seed, width, height) {
  const size = width * height;
  const heights = new Float32Array(size);

  const nWarp1 = makeNoise(seed * 7 + 1);
  const nWarp2 = makeNoise(seed * 7 + 2);
  const nRidge = makeNoise(seed * 7 + 3);
  const nHills = makeNoise(seed * 7 + 4);
  const nFine = makeNoise(seed * 7 + 5);
  const nIsland = makeNoise(seed * 7 + 6);
  const nCoast = makeNoise(seed * 7 + 7);

  const invW = 1 / (width - 1);
  const invH = 1 / (height - 1);

  for (let z = 0; z < height; z++) {
    const rowOffset = z * width;
    // Normalized coordinates from -1 to 1 (centered at continent middle)
    const nz = (z * invH - 0.5) * 2;
    // Physical metres (1 cell = 24 metres)
    const mz = z * 24;

    for (let x = 0; x < width; x++) {
      const nx = (x * invW - 0.5) * 2;
      const mx = x * 24;

      // Real-metre domain warping for natural wobbly coastlines, bays, and headlands
      const wx = nWarp1.fbm(mx / 2200, mz / 2200, 3) * 0.24 + nWarp2.n2(mx / 600, mz / 600) * 0.08;
      const wz = nWarp1.fbm(mx / 2200 + 41.2, mz / 2200 - 33.7, 3) * 0.24 + nWarp2.n2(mx / 600 + 19.5, mz / 600 - 27.1) * 0.08;

      const ux = nx + wx;
      const uz = nz + wz;

      // Slight squircle shape to maximize cozy interior while keeping natural bays
      const u4 = ux * ux * ux * ux;
      const v4 = uz * uz * uz * uz;
      const rSquircle = Math.pow(u4 * 1.08 + v4 * 0.95, 0.25);
      const rRadial = Math.hypot(ux * 1.04, uz * 0.96);
      const dist = rRadial * 0.7 + rSquircle * 0.3;

      // Main continent land mask: 1 deep inland, drops to 0 at the coast
      let landMask = sm(0.88, 0.62, dist);

      // Fine coastal wobble to create small coves, inlets, and headlands
      const coastDetail = nCoast.n2(mx / 320, mz / 320) * 0.06;
      landMask = sm(0.88 + coastDetail, 0.62, dist);

      // Offshore islands in the coastal shallows
      if (dist >= 0.75 && dist <= 1.15) {
        const islNoise = nIsland.n2(mx / 1400, mz / 1400);
        if (islNoise > 0.42) {
          const islWeight = sm(0.42, 0.68, islNoise) * sm(1.2, 0.85, dist);
          landMask = Math.max(landMask, islWeight * 0.72);
        }
      }

      // Height calculation in feet
      let h = 0;
      if (landMask <= 0.001) {
        // Ocean seabed shelf and deep ocean trench
        const shelf = sm(0.88, 1.35, dist);
        h = -40 - shelf * 850 + nHills.n2(mx / 800, mz / 800) * 60;
      } else {
        // Mountain region in the north-central area
        const mtnDist = Math.hypot(nx + 0.12, (nz + 0.32) * 1.55);
        const mtnRegion = sm(0.56, 0.08, mtnDist) * landMask;

        // Sharp craggy mountain crests (ridged noise)
        const ridgeVal = 1 - Math.abs(nRidge.fbm(mx / 950, mz / 950, 4));
        const ridgeH = ridgeVal * ridgeVal * 7400;

        // Rolling hills and farmland (gentle topography)
        const hillsVal = nHills.fbm(mx / 380, mz / 380, 3);
        const fineVal = nFine.n2(mx / 85, mz / 85);
        const rollingH = 110 + hillsVal * 280 + fineVal * 32;

        // Inland base slope: higher near mountain foothills, gentle gradient toward south and coasts
        const slopeH = (180 - nz * 90) * landMask;

        // Combine layers
        h = (landMask * rollingH) + (mtnRegion * ridgeH) + slopeH;

        // Transition smoothly down to sea level at the coastline
        const coastFade = sm(0.0, 0.22, landMask);
        h = h * coastFade - 28 * (1 - coastFade);

        // Soft shore flattening near the waterline (prevents steep cliffs at beaches)
        if (h > -18 && h < 24) {
          const t = Math.abs(h) / 24;
          h *= 0.45 + 0.55 * t;
        }
      }

      // Peak clamp to guarantee heights stay safely under 10000 ft (and under 11000 ft test limit)
      if (h > 9500) h = 9500 + (h - 9500) * 0.3;

      heights[rowOffset + x] = h;
    }
  }

  return heights;
}
