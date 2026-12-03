import * as THREE from 'three';
import { ITerrainWorld } from '../types';

export interface TreeInstanceData {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  r: number;
  g: number;
  b: number;
  type: number; // 0: broad deciduous, 1: tall meadow elm, 2: compact grove bush
}

// Low-poly stylized foliage palette matching the reference photos:
// Rich forest emeralds, sun-dappled meadow greens, and warm olive tones
export const FOLIAGE_COLORS = [
  new THREE.Color(0x2f6b32), // Lush deep emerald green
  new THREE.Color(0x438e36), // Vibrant mid-summer grass green
  new THREE.Color(0x6ca534), // Sun-warmed golden-green
  new THREE.Color(0x275d2d), // Deep shadowed grove pine/elm green
  new THREE.Color(0x529a3e), // Soft meadow copse green
];

export const TRUNK_COLOR = new THREE.Color(0x4a3728);

/**
 * Deterministic pseudo-random float [0, 1) based on integer coordinates and seed.
 */
export function hash2D(x: number, z: number, seed: number): number {
  let h = (Math.sin(x * 12.9898 + z * 78.233 + seed * 137.5) * 43758.5453) % 1;
  return h < 0 ? h + 1 : h;
}

/**
 * 2D Value Noise for natural tree clustering into groves and copses.
 */
function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const sx = smoothstep(fx);
  const sz = smoothstep(fz);

  const n00 = hash2D(ix, iz, seed);
  const n10 = hash2D(ix + 1, iz, seed);
  const n01 = hash2D(ix, iz + 1, seed);
  const n11 = hash2D(ix + 1, iz + 1, seed);

  const nx0 = n00 * (1 - sx) + n10 * sx;
  const nx1 = n01 * (1 - sx) + n11 * sx;

  return nx0 * (1 - sz) + nx1 * sz;
}

/**
 * Multiscale cluster noise: high values = dense tree groves, low values = open rolling meadow.
 */
export function getTreeClusterDensity(x: number, z: number, seed: number): number {
  const n1 = valueNoise2D(x * 0.012, z * 0.012, seed);
  const n2 = valueNoise2D(x * 0.035, z * 0.035, seed + 42) * 0.5;
  return (n1 + n2) / 1.5;
}

/**
 * Generates deterministic tree instances inside a bounding grid cell [minX, minZ] to [minX + size, minZ + size].
 */
export function generateFoliageForCell(
  world: ITerrainWorld,
  cellX: number,
  cellZ: number,
  cellSize: number,
  densityMultiplier: number = 1.0,
): TreeInstanceData[] {
  const instances: TreeInstanceData[] = [];
  const seed = world.config.seed;
  const seaLevel = world.config.seaLevel ?? 0;
  const baseVegDensity = world.config.vegetationDensity ?? 1.0;
  const totalDensity = baseVegDensity * densityMultiplier;

  if (totalDensity <= 0.01) return instances;

  // Adaptive sub-grid resolution based on cell size and density
  // E.g. for cellSize = 64, step around 4 to 6 meters
  const baseStep = 5.5 / Math.sqrt(Math.max(0.2, Math.min(2.5, totalDensity)));
  const stepsPerSide = Math.max(4, Math.floor(cellSize / baseStep));
  const step = cellSize / stepsPerSide;

  const normalOut = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let ix = 0; ix < stepsPerSide; ix++) {
    for (let iz = 0; iz < stepsPerSide; iz++) {
      // Deterministic jitter inside the grid cell
      const jitterX = (hash2D(cellX + ix * 17, cellZ + iz * 29, seed + 1) - 0.5) * 0.85 * step;
      const jitterZ = (hash2D(cellX + ix * 31, cellZ + iz * 13, seed + 2) - 0.5) * 0.85 * step;

      const px = cellX + (ix + 0.5) * step + jitterX;
      const pz = cellZ + (iz + 0.5) * step + jitterZ;

      // 1. Check elevation vs Sea Level
      const height = world.getHeightAt(px, pz);
      if (height <= seaLevel + 1.2) {
        // Absolutely zero vegetation below or immediately near water
        continue;
      }

      // 2. Check Biome & Suitability
      const biome = world.getBiomeAt(px, pz);
      if (
        biome.type === 'deep_ocean' ||
        biome.type === 'ocean' ||
        biome.type === 'shallow_water' ||
        biome.type === 'beach' ||
        biome.type === 'rock_cliff'
      ) {
        // No trees on beaches, rock cliffs, or oceans
        continue;
      }

      // 3. Check slope / steepness (no trees on steep cliffs)
      const slope = world.getSlopeAt(px, pz);
      if (slope > 0.42) {
        // Too steep for trees
        continue;
      }

      // 4. Cluster density check (reproducing reference image groves and clear meadows)
      const clusterNoise = getTreeClusterDensity(px, pz, seed);
      const randVal = hash2D(cellX + ix * 71, cellZ + iz * 93, seed + 3);

      // Trees cluster primarily in valleys and depressions (lower relative slope, higher suitability)
      let spawnThreshold = 0.52; // Needs clusterNoise >= 0.52 for dense copse
      if (biome.type === 'forest') {
        spawnThreshold = 0.35;
      } else if (biome.type === 'lowland_meadow') {
        spawnThreshold = 0.42;
      } else if (biome.type === 'highland') {
        spawnThreshold = 0.65; // Sparser on higher ridges
      }

      // Probability based on cluster strength
      if (clusterNoise < spawnThreshold) {
        // Rare solitary tree on rolling meadow (as seen in screenshots 03_40_42 and 03_40_51)
        if (randVal > 0.015 * totalDensity) {
          continue;
        }
      } else {
        // Inside a grove/copse: higher chance to spawn
        const copseProbability = (clusterNoise - spawnThreshold) * 2.8 * totalDensity;
        if (randVal > copseProbability) {
          continue;
        }
      }

      // 5. Normal and orientation
      world.getNormalAt(px, pz, normalOut);

      // Slight alignment to terrain normal, but trees predominantly grow upright
      const tiltStrength = 0.25;
      const treeUp = new THREE.Vector3().copy(upVec).lerp(normalOut, tiltStrength).normalize();
      const rotY = hash2D(cellX + ix * 101, cellZ + iz * 67, seed + 4) * Math.PI * 2;

      // Pitch and roll from tilted up vector
      const rotX = Math.asin(-treeUp.z);
      const rotZ = Math.atan2(treeUp.x, treeUp.y);

      // 6. Scale and type
      const sizeRand = hash2D(cellX + ix * 131, cellZ + iz * 157, seed + 5);
      const typeRand = hash2D(cellX + ix * 179, cellZ + iz * 193, seed + 6);
      const colorRand = hash2D(cellX + ix * 223, cellZ + iz * 239, seed + 7);

      let treeType = 0; // 0 = standard broad oak, 1 = tall meadow tree, 2 = compact grove shrub/small tree
      if (typeRand > 0.7) treeType = 1;
      else if (typeRand < 0.25) treeType = 2;

      // Base height in meters: 3.5m to 6.8m, with natural variations
      const baseHeight = treeType === 2 ? 2.6 + sizeRand * 1.5 : 4.0 + sizeRand * 2.8;
      const widthScale = 0.85 + (hash2D(cellX + ix * 269, cellZ + iz * 281, seed + 8) - 0.5) * 0.3;

      // Color variation
      const colorIdx = Math.floor(colorRand * FOLIAGE_COLORS.length) % FOLIAGE_COLORS.length;
      const color = FOLIAGE_COLORS[colorIdx];

      instances.push({
        x: px,
        y: height,
        z: pz,
        rotX,
        rotY,
        rotZ,
        scaleX: baseHeight * widthScale * 0.9,
        scaleY: baseHeight,
        scaleZ: baseHeight * widthScale * 0.9,
        r: color.r,
        g: color.g,
        b: color.b,
        type: treeType,
      });
    }
  }

  return instances;
}
