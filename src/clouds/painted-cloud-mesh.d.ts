import * as THREE from 'three';

export interface PaintedClouds {
  group: THREE.Group;
  uniforms: Record<string, { value: unknown }>;
  settings: { skinFade: number; fogLength: number; morph: number; fade: number };
  setLight(sunDir: THREE.Vector3, haze?: THREE.Color, night?: number): void;
  update(dt: number, camera: THREE.Camera, renderer?: THREE.WebGLRenderer, speed?: number): void;
  setVisible(v: boolean): void;
  stats(): Record<string, unknown>;
}

export function createPaintedCloudMeshes(
  scene: THREE.Scene,
  options?: {
    seed?: number;
    far?: number;
    max?: number;
    cellsClose?: number;
    cellsNear?: number;
    cellsFar?: number;
    closeDist?: number;
    nearDist?: number;
    workers?: number;
    skinFade?: number;
    fogLength?: number;
  }
): PaintedClouds;
