// Our clipmap ground (terrain + painted ground shader) packaged for valley-clone.
// Built to valley-clone/js/infinite/our-ground.js by vite.clone.config.ts (npm run build:clone). Height comes from the clone's land.
import * as THREE from 'three';
import { GeometryClipmap } from './terrain/clipmap';
import { createTerrainMaterial } from './rendering/terrain-shader';

// opts.material + opts.extra: draw with the sandbox's own ground material, fed per point by opts.extra.fill
export function createOurGround(scene: THREE.Scene, heightAt: (x: number, z: number) => number, sunDirection: THREE.Vector3,
  opts: {
    material?: THREE.Material;
    gridSize?: number;
    polygonOffsetFactor?: number;
    extra?: { attrs: [string, number][]; stride: number; fill: (x: number, z: number, h: number, out: Float32Array, slope: number) => void };
  } = {}) {
  const E = 0.6;
  const world: any = {
    config: { seaLevel: 0 },
    getHeightAt: heightAt,
    getSlopeAt: (x: number, z: number) => {
      const nx = -(heightAt(x + E, z) - heightAt(x - E, z)) / (2 * E), nz = -(heightAt(x, z + E) - heightAt(x, z - E)) / (2 * E);
      return 1 - 1 / Math.hypot(nx, 1, nz);
    },
    getNormalAt: (x: number, z: number, out = new THREE.Vector3()) => {
      const nx = -(heightAt(x + E, z) - heightAt(x - E, z)) / (2 * E), nz = -(heightAt(x, z + E) - heightAt(x, z - E)) / (2 * E);
      const l = Math.hypot(nx, 1, nz); return out.set(nx / l, 1 / l, nz / l);
    },
  };
  const material: THREE.Material = opts.material ?? createTerrainMaterial({
    sunDirection, sunColor: 0xfff6e4, sunIntensity: 1.4, ambientIntensity: 0.42,
    grassColor: 0x5aab2c, slopeColor: 0xc8e63b, meadowColor: 0x3d7a22, beachColor: 0xdfcc94, rockColor: 0x858075,
    fogColor: 0xbcd8f6, fogDensity: 0.00022, cloudSpeed: 16.0, cloudScale: 0.0011, cloudDensity: 0.52, cloudDarkness: 0.68,
  });
  // gridSize: points per ring side (default 64); Savanna 2 passes more so its far mountains are drawn finer (2026-11-17)
  const clipmap = new GeometryClipmap({
    world, material, extra: opts.extra, gridSize: opts.gridSize,
    receiveShadow: !!opts.material, polygonOffsetFactor: opts.polygonOffsetFactor,
  });
  scene.add(clipmap.group);
  return {
    group: clipmap.group, material,
    update(dt: number, camera: THREE.PerspectiveCamera, sun: THREE.Vector3) { clipmap.update(camera); if (!opts.material) (material as any).update(dt, camera, sun); },
    refresh() { clipmap.refresh(); },
    repaint() { clipmap.repaint(); },
  };
}
