import { WorldParameters, WorldPresetName } from '../types';

export const WORLD_PRESETS: Record<WorldPresetName, Omit<WorldParameters, 'seed'>> = {
  archipelago: {
    preset: 'archipelago',
    seaLevel: 0.0,
    continentScale: 0.00065,
    islandDensity: 0.85,
    hillHeight: 22.0,
    valleyDepth: 16.0,
    mountainStrength: 0.85,
    erosionIntensity: 0.55,
    terrainDetail: 1.0,
    vegetationDensity: 1.25,
  },
  mixed: {
    preset: 'mixed',
    seaLevel: 0.0,
    continentScale: 0.0012,
    islandDensity: 0.5,
    hillHeight: 35.0,
    valleyDepth: 22.0,
    mountainStrength: 1.15,
    erosionIntensity: 0.7,
    terrainDetail: 1.0,
    vegetationDensity: 1.0,
  },
  mainland: {
    preset: 'mainland',
    seaLevel: -14.0,
    continentScale: 0.0022,
    islandDensity: 0.2,
    hillHeight: 52.0,
    valleyDepth: 28.0,
    mountainStrength: 1.55,
    erosionIntensity: 0.85,
    terrainDetail: 1.1,
    vegetationDensity: 0.95,
  },
};

/**
 * Returns a cloned WorldParameters object for the requested preset and seed.
 */
export function getPresetParameters(
  preset: WorldPresetName = 'mixed',
  seed: number = 1337
): WorldParameters {
  const base = WORLD_PRESETS[preset] ?? WORLD_PRESETS.mixed;
  return {
    ...base,
    seed,
  };
}

/**
 * Validates and clamps parameter boundaries to prevent numerical instabilities.
 */
export function sanitizeParameters(params: WorldParameters): WorldParameters {
  return {
    seed: Math.floor(params.seed) || 1337,
    preset: params.preset in WORLD_PRESETS ? params.preset : 'mixed',
    seaLevel: Number.isFinite(params.seaLevel) ? params.seaLevel : 0.0,
    continentScale: Math.max(0.0001, Math.min(0.01, params.continentScale || 0.001)),
    islandRadius: Math.max(0.0, Math.min(6000.0, params.islandRadius ?? 0.0)),
    islandDensity: Math.max(0.0, Math.min(2.0, params.islandDensity ?? 0.5)),
    hillHeight: Math.max(5.0, Math.min(200.0, params.hillHeight ?? 35.0)),
    valleyDepth: Math.max(2.0, Math.min(100.0, params.valleyDepth ?? 20.0)),
    mountainStrength: Math.max(0.0, Math.min(3.0, params.mountainStrength ?? 1.0)),
    erosionIntensity: Math.max(0.0, Math.min(1.5, params.erosionIntensity ?? 0.7)),
    terrainDetail: Math.max(0.1, Math.min(3.0, params.terrainDetail ?? 1.0)),
    vegetationDensity: Math.max(0.0, Math.min(2.0, params.vegetationDensity ?? 1.0)),
  };
}
