import * as THREE from 'three';
import { BiomeSample, BiomeType, WorldParameters } from '../types';
import { SimplexNoise, fbm2D } from './noise';

export interface BiomeVisualProperties {
  name: BiomeType;
  color: THREE.Color;
  roughness: number;
  metalness: number;
  grassDensity: number;
  treeDensity: number;
  rockDensity: number;
}

export const BIOME_VISUAL_PROPERTIES: Record<BiomeType, BiomeVisualProperties> = {
  deep_ocean: {
    name: 'deep_ocean',
    color: new THREE.Color('#0a1b2a'),
    roughness: 0.1,
    metalness: 0.8,
    grassDensity: 0.0,
    treeDensity: 0.0,
    rockDensity: 0.1,
  },
  ocean: {
    name: 'ocean',
    color: new THREE.Color('#103b54'),
    roughness: 0.15,
    metalness: 0.6,
    grassDensity: 0.0,
    treeDensity: 0.0,
    rockDensity: 0.15,
  },
  shallow_water: {
    name: 'shallow_water',
    color: new THREE.Color('#25899b'),
    roughness: 0.2,
    metalness: 0.4,
    grassDensity: 0.0,
    treeDensity: 0.0,
    rockDensity: 0.2,
  },
  beach: {
    name: 'beach',
    color: new THREE.Color('#d9c596'),
    roughness: 0.9,
    metalness: 0.0,
    grassDensity: 0.1,
    treeDensity: 0.05,
    rockDensity: 0.1,
  },
  lowland_meadow: {
    name: 'lowland_meadow',
    color: new THREE.Color('#789c48'),
    roughness: 0.85,
    metalness: 0.0,
    grassDensity: 0.7,
    treeDensity: 0.25,
    rockDensity: 0.05,
  },
  rolling_grass: {
    name: 'rolling_grass',
    color: new THREE.Color('#4c7d38'),
    roughness: 0.8,
    metalness: 0.0,
    grassDensity: 0.9,
    treeDensity: 0.45,
    rockDensity: 0.1,
  },
  forest: {
    name: 'forest',
    color: new THREE.Color('#2d5e2e'),
    roughness: 0.85,
    metalness: 0.0,
    grassDensity: 0.6,
    treeDensity: 0.95,
    rockDensity: 0.15,
  },
  highland: {
    name: 'highland',
    color: new THREE.Color('#58634a'),
    roughness: 0.9,
    metalness: 0.05,
    grassDensity: 0.35,
    treeDensity: 0.2,
    rockDensity: 0.45,
  },
  rock_cliff: {
    name: 'rock_cliff',
    color: new THREE.Color('#646059'),
    roughness: 0.95,
    metalness: 0.05,
    grassDensity: 0.0,
    treeDensity: 0.0,
    rockDensity: 1.0,
  },
  mountain_peak: {
    name: 'mountain_peak',
    color: new THREE.Color('#e0e6ed'),
    roughness: 0.65,
    metalness: 0.1,
    grassDensity: 0.0,
    treeDensity: 0.0,
    rockDensity: 0.85,
  },
};

/**
 * Biome Classifier
 * Determines macro temperature, moisture, ecological zones and vegetation suitability
 * based on altitude, slope steepness, and deterministic geographical noise.
 */
export class BiomeClassifier {
  private noiseMoisture: SimplexNoise;
  private noiseTemperature: SimplexNoise;
  private cachedSeed: number = -1;

  constructor(seed: number = 1337) {
    this.noiseMoisture = new SimplexNoise(seed + 909);
    this.noiseTemperature = new SimplexNoise(seed + 919);
    this.cachedSeed = seed;
  }

  public setSeed(seed: number): void {
    if (this.cachedSeed === seed) return;
    this.cachedSeed = seed;
    this.noiseMoisture.reseed(seed + 909);
    this.noiseTemperature.reseed(seed + 919);
  }

  /**
   * Samples biome parameters and determines biome type for given coordinates, elevation, and steepness.
   */
  public classify(
    x: number,
    z: number,
    height: number,
    steepness: number,
    params: WorldParameters
  ): BiomeSample {
    // 1. Temperature model (regional climate + altitude lapse rate)
    const baseTemp =
      fbm2D(this.noiseTemperature, x * 0.00035, z * 0.00035, 3, 2.0, 0.5) * 0.5 + 0.5;
    const lapseRate = 0.006; // temperature drops with altitude
    const temperature = Math.max(
      0.0,
      Math.min(1.0, baseTemp - Math.max(0.0, height) * lapseRate)
    );

    // 2. Moisture model (regional precipitation + proximity to sea level)
    const baseMoisture =
      fbm2D(this.noiseMoisture, x * 0.00045, z * 0.00045, 3, 2.0, 0.5) * 0.5 + 0.5;
    const coastalMoistureBonus = height < 12.0 && height >= -2.0 ? 0.12 : 0.0;
    const moisture = Math.max(
      0.0,
      Math.min(1.0, baseMoisture + coastalMoistureBonus - Math.max(0, height - 50.0) * 0.004)
    );

    // 3. Biome Type Decision
    let type: BiomeType;
    let vegetationSuitability = 0.0;

    if (height < -20.0) {
      type = 'deep_ocean';
      vegetationSuitability = 0.0;
    } else if (height < -4.0) {
      type = 'ocean';
      vegetationSuitability = 0.0;
    } else if (height <= 0.6) {
      type = 'shallow_water';
      vegetationSuitability = 0.02;
    } else if (height <= 3.2 && steepness < 0.38) {
      type = 'beach';
      vegetationSuitability = 0.15;
    } else if (steepness > 0.48) {
      // Steep rock walls and cliffs
      type = 'rock_cliff';
      vegetationSuitability = 0.0;
    } else if (height > 68.0) {
      // Alpine mountain summit
      if (steepness > 0.36 || temperature < 0.22) {
        type = 'mountain_peak';
        vegetationSuitability = 0.02;
      } else {
        type = 'highland';
        vegetationSuitability = 0.25;
      }
    } else if (height > 38.0) {
      // High alpine plateaus and slopes
      type = 'highland';
      vegetationSuitability = 0.4;
    } else {
      // Lowlands and rolling foothills
      if (steepness > 0.4) {
        type = 'rock_cliff';
        vegetationSuitability = 0.05;
      } else if (moisture > 0.54 && temperature > 0.32) {
        type = 'forest';
        vegetationSuitability = 0.95;
      } else if (moisture > 0.32) {
        type = 'rolling_grass';
        vegetationSuitability = 0.75;
      } else {
        type = 'lowland_meadow';
        vegetationSuitability = 0.55;
      }
    }

    // Scale vegetation suitability by world parameter density
    vegetationSuitability = Math.max(
      0.0,
      Math.min(1.0, vegetationSuitability * params.vegetationDensity)
    );

    return {
      type,
      moisture,
      temperature,
      vegetationSuitability,
      steepness,
      height,
    };
  }

  /**
   * Computes splatting weights for 4 primary material layers:
   * (grass, rock, sand, snow) - guaranteed to sum to 1.0.
   */
  public getSplatWeights(sample: BiomeSample): {
    grass: number;
    rock: number;
    sand: number;
    snow: number;
  } {
    let grass = 0.0;
    let rock = 0.0;
    let sand = 0.0;
    let snow = 0.0;

    switch (sample.type) {
      case 'deep_ocean':
      case 'ocean':
        sand = 0.3;
        rock = 0.7;
        break;
      case 'shallow_water':
      case 'beach':
        sand = 0.85;
        rock = 0.15;
        break;
      case 'lowland_meadow':
        grass = 0.8;
        sand = 0.1;
        rock = 0.1;
        break;
      case 'rolling_grass':
        grass = 0.85;
        rock = 0.15;
        break;
      case 'forest':
        grass = 0.75;
        rock = 0.25;
        break;
      case 'highland':
        grass = 0.4;
        rock = 0.55;
        snow = 0.05;
        break;
      case 'rock_cliff':
        rock = 0.95;
        grass = 0.05;
        break;
      case 'mountain_peak':
        snow = 0.75;
        rock = 0.25;
        break;
    }

    // Slope bias: steep surfaces always expose bedrock
    if (sample.steepness > 0.35) {
      const rockFactor = Math.min(1.0, (sample.steepness - 0.35) / 0.25);
      rock = rock * (1 - rockFactor) + 1.0 * rockFactor;
      grass *= 1 - rockFactor;
      sand *= 1 - rockFactor;
      snow *= 1 - rockFactor;
    }

    // Normalize sum to 1.0
    const total = grass + rock + sand + snow;
    const invTotal = total > 1e-5 ? 1.0 / total : 1.0;

    return {
      grass: grass * invTotal,
      rock: rock * invTotal,
      sand: sand * invTotal,
      snow: snow * invTotal,
    };
  }
}
