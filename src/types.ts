import * as THREE from 'three';

export type WorldPresetName = 'archipelago' | 'mixed' | 'mainland';

export interface WorldParameters {
  seed: number;
  preset: WorldPresetName;
  seaLevel: number;
  continentScale: number;
  /** Island radius in metres. 0 = infinite continents (old behaviour). */
  islandRadius?: number;
  islandDensity: number;
  hillHeight: number;
  valleyDepth: number;
  mountainStrength: number;
  erosionIntensity: number;
  terrainDetail: number;
  vegetationDensity: number;
}

export type BiomeType =
  | 'deep_ocean'
  | 'ocean'
  | 'shallow_water'
  | 'beach'
  | 'lowland_meadow'
  | 'rolling_grass'
  | 'forest'
  | 'highland'
  | 'rock_cliff'
  | 'mountain_peak';

export interface BiomeSample {
  type: BiomeType;
  moisture: number;
  temperature: number;
  vegetationSuitability: number;
  steepness: number;
  height: number;
}

export interface ITerrainWorld {
  readonly config: WorldParameters;
  setSeed(seed: number): void;
  setPreset(preset: WorldPresetName): void;
  updateParameters(params: Partial<WorldParameters>): void;
  getHeightAt(x: number, z: number): number;
  getNormalAt(x: number, z: number, out?: THREE.Vector3): THREE.Vector3;
  getSlopeAt(x: number, z: number): number;
  getBiomeAt(x: number, z: number): BiomeSample;
}

export type QualityPresetName = 'mobile' | 'balanced' | 'high';

export interface QualitySettings {
  name: QualityPresetName;
  clipmapLevels: number;
  chunkResolution: number;
  viewDistance: number;
  maxTriangles: number;
  vegetationDensityMultiplier: number;
  shadowsEnabled: boolean;
  pixelRatio: number;
}

export interface EngineStats {
  fps: number;
  triangles: number;
  drawCalls: number;
  activeChunks: number;
  altitude: number;
  coordinates: { x: number; y: number; z: number };
}
