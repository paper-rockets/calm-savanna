import * as THREE from 'three';
import { WorldParameters } from '../types';
import { SimplexNoise, fbm2D } from './noise';
// @ts-ignore plain JS copied from valley-sandbox
import { islandShape, valleyLand } from './valley-shape.js';

/**
 * Procedural Heightmap Generator
 * Mirrors the GPU clipmap terrain shader in TypeScript for zero-desync CPU queries.
 */
export class HeightmapGenerator {
  private noise: SimplexNoise;
  private cachedSeed: number = -1;

  constructor(seed: number = 1337) {
    this.noise = new SimplexNoise(seed);
    this.cachedSeed = seed;
  }

  public setSeed(seed: number): void {
    if (this.cachedSeed === seed) return;
    this.cachedSeed = seed;
    this.noise.reseed(seed);
  }

  public getHeight(x: number, z: number, params: WorldParameters): number {
    // The valley-sandbox's own land (src/world/valley-shape.js, copied unchanged): island oval + the valley's hills.
    // Same world coordinates as the sandbox, so (0, 0) is its start hill. hillHeight 30 = the sandbox's own height.
    const f = islandShape(x, z); // above 0 on land, below 0 in the sea
    if (f < 0) {
      const t = Math.min(1, -f / 0.3);
      return -(t * t * (3 - 2 * t)) * 90.0 - Math.min(1, -f / 0.02) * 2.0; // beach drops to the sea floor
    }
    const sm = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const gain = (params.hillHeight ?? 30) / 30;
    // the game's flat island base is about 26 m; the valley's hills come down to the coast
    return 26 * sm(0, 0.1, f) + valleyLand(x, z) * gain * sm(0.02, 0.2, f);
  }

  public getNormal(x: number, z: number, params: WorldParameters, out = new THREE.Vector3()): THREE.Vector3 {
    const eps = 0.5;
    const hL = this.getHeight(x - eps, z, params);
    const hR = this.getHeight(x + eps, z, params);
    const hD = this.getHeight(x, z - eps, params);
    const hU = this.getHeight(x, z + eps, params);
    const nx = -(hR - hL) / (2 * eps);
    const nz = -(hU - hD) / (2 * eps);
    const len = Math.hypot(nx, 1.0, nz);
    return out.set(nx / len, 1.0 / len, nz / len);
  }

  public getSlope(x: number, z: number, params: WorldParameters): number {
    const eps = 0.5;
    const hL = this.getHeight(x - eps, z, params);
    const hR = this.getHeight(x + eps, z, params);
    const hD = this.getHeight(x, z - eps, params);
    const hU = this.getHeight(x, z + eps, params);
    const nx = -(hR - hL) / (2 * eps);
    const nz = -(hU - hD) / (2 * eps);
    const len = Math.hypot(nx, 1.0, nz);
    return 1.0 - (1.0 / len);
  }
}
