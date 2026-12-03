import * as THREE from 'three';
import {
  BiomeSample,
  ITerrainWorld,
  WorldParameters,
  WorldPresetName,
} from '../types';
import { HeightmapGenerator } from './heightmap';
import { BiomeClassifier } from './biomes';
import { getPresetParameters, sanitizeParameters } from './presets';

/**
 * TerrainWorld System
 * Primary world generation coordinator implementing ITerrainWorld.
 * Manages deterministic height generation, normals, slope calculations,
 * and ecological biome classification.
 */
export class TerrainWorld implements ITerrainWorld {
  private _config: WorldParameters;
  private heightmap: HeightmapGenerator;
  private biomeClassifier: BiomeClassifier;

  constructor(initialParams?: Partial<WorldParameters>) {
    const preset = initialParams?.preset ?? 'mixed';
    const seed = initialParams?.seed ?? 1337;
    const baseParams = getPresetParameters(preset, seed);

    this._config = sanitizeParameters({
      ...baseParams,
      ...initialParams,
    });

    this.heightmap = new HeightmapGenerator(this._config.seed);
    this.biomeClassifier = new BiomeClassifier(this._config.seed);
  }

  public get config(): WorldParameters {
    return this._config;
  }

  /**
   * Updates world seed deterministically.
   */
  public setSeed(seed: number): void {
    const s = Math.floor(seed) || 1337;
    this._config = {
      ...this._config,
      seed: s,
    };
    this.heightmap.setSeed(s);
    this.biomeClassifier.setSeed(s);
  }

  /**
   * Applies one of the three standard presets ('archipelago' | 'mixed' | 'mainland')
   * while maintaining the current seed.
   */
  public setPreset(preset: WorldPresetName): void {
    const currentSeed = this._config.seed;
    const newParams = getPresetParameters(preset, currentSeed);
    this._config = sanitizeParameters({ ...newParams, islandRadius: this._config.islandRadius });
  }

  /**
   * Merges partial parameters and sanitizes the state.
   */
  public updateParameters(params: Partial<WorldParameters>): void {
    this._config = sanitizeParameters({
      ...this._config,
      ...params,
    });

    if (params.seed !== undefined) {
      this.setSeed(this._config.seed);
    }
  }

  /**
   * Evaluates continuous world terrain elevation at (x, z).
   * Fully deterministic, continuous across all coordinates without seams.
   */
  public getHeightAt(x: number, z: number): number {
    return this.heightmap.getHeight(x, z, this._config);
  }

  /**
   * Computes unit surface normal vector at (x, z).
   */
  public getNormalAt(x: number, z: number, out?: THREE.Vector3): THREE.Vector3 {
    return this.heightmap.getNormal(x, z, this._config, out);
  }

  /**
   * Computes surface steepness at (x, z) [0.0 = flat ground, 1.0 = vertical wall].
   */
  public getSlopeAt(x: number, z: number): number {
    return this.heightmap.getSlope(x, z, this._config);
  }

  /**
   * Evaluates biome properties and ecological classification at (x, z).
   */
  public getBiomeAt(x: number, z: number): BiomeSample {
    const h = this.getHeightAt(x, z);
    const slope = this.getSlopeAt(x, z);
    return this.biomeClassifier.classify(x, z, h, slope, this._config);
  }

  /**
   * High-performance batch evaluation of heights into a Float32Array.
   * Useful for chunk mesh geometry construction without object overhead.
   */
  public getHeightBuffer(
    minX: number,
    minZ: number,
    stepX: number,
    stepZ: number,
    countX: number,
    countZ: number,
    out?: Float32Array
  ): Float32Array {
    const total = countX * countZ;
    const buffer = out && out.length >= total ? out : new Float32Array(total);

    let idx = 0;
    for (let iz = 0; iz < countZ; iz++) {
      const z = minZ + iz * stepZ;
      for (let ix = 0; ix < countX; ix++) {
        const x = minX + ix * stepX;
        buffer[idx++] = this.getHeightAt(x, z);
      }
    }
    return buffer;
  }

  /**
   * Searches for a safe, picturesque dry-land spawn location near the world origin.
   * Ensures starting position is above sea level, on gentle slope, and in an accessible biome.
   */
  public findSpawnLocation(searchRadius: number = 250): { x: number; y: number; z: number } {
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -Infinity;
    let bestY = 0;

    // Spiral search pattern outward from origin
    const rings = 12;
    const pointsPerRing = 16;
    for (let r = 0; r < rings; r++) {
      const radius = (r / rings) * searchRadius;
      for (let i = 0; i < pointsPerRing; i++) {
        const angle = (i / pointsPerRing) * Math.PI * 2 + r * 0.4;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const h = this.getHeightAt(x, z);
        const slope = this.getSlopeAt(x, z);

        // Disqualify underwater spots or steep cliffs
        if (h <= 1.0 || slope > 0.35) continue;

        // Prefer gentle meadows and beaches between 2m and 18m altitude
        let score = 100.0 - Math.abs(h - 6.0) * 3.0 - slope * 150.0 - radius * 0.1;
        const biome = this.getBiomeAt(x, z);
        if (biome.type === 'lowland_meadow' || biome.type === 'rolling_grass') {
          score += 30.0;
        } else if (biome.type === 'beach') {
          score += 20.0;
        }

        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestZ = z;
          bestY = h;
        }
      }
    }

    // Fallback if no ideal point found
    if (bestScore === -Infinity) {
      bestY = this.getHeightAt(0, 0);
      return { x: 0, y: Math.max(bestY, 1.5), z: 0 };
    }

    return { x: bestX, y: bestY, z: bestZ };
  }
}

/**
 * Factory helper for creating an ITerrainWorld instance.
 */
export function createTerrainWorld(params?: Partial<WorldParameters>): ITerrainWorld {
  return new TerrainWorld(params);
}
