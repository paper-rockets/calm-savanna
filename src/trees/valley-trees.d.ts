import * as THREE from 'three';
import { ITerrainWorld } from '../types';

export function createValleyTrees(
  scene: THREE.Scene,
  camera: THREE.Camera,
  world: ITerrainWorld,
  sunLight: THREE.DirectionalLight
): { group: THREE.Group; update(): void; stats(): Record<string, unknown> };
