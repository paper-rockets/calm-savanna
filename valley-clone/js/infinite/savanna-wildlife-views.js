import * as THREE from 'three';
import { TARN } from './valley-shape.js';
import { lakeShoreAt } from './procedural/watersheds.js';
import { SAVANNA2_START_ANGLE } from './savanna2-land.js';

export const SAVANNA_SHOTS = {
  'Savanna plain': 'plain',
  'Giraffe and calf': 'giraffes',
  'Flamingo shallows': 'flamingos',
  'Elephant waterhole': 'elephants',
};

export const BANK = 3.86;

export function shorePoint(lake, angle, offset) {
  const radius = lakeShoreAt(lake, angle) + offset;
  return new THREE.Vector2(lake.x + radius * Math.cos(angle), lake.z + radius * Math.sin(angle));
}

export function wildlifeView(land, shot, portrait) {
  if (shot === 'giraffes') {
    const heading = SAVANNA2_START_ANGLE + .065;
    const eye = land.height(0, 0) + 1.72;
    return {
      position: new THREE.Vector3(0, eye, 0),
      target: new THREE.Vector3(Math.cos(heading) * 30, eye + 1.3, Math.sin(heading) * 30),
      fov: portrait ? 74 : 38,
    };
  }
  const lake = land.lakeNear(...TARN.at)?.lk;
  if (!lake) return null;
  const birds = shot === 'flamingos';
  const eye = birds ? shorePoint(lake, BANK + .13, portrait ? -16.5 : -15) : shorePoint(lake, BANK - .36, -8);
  const aim = birds ? shorePoint(lake, BANK, -2.5) : shorePoint(lake, BANK, 3.8);
  if (!birds) {
    const away = eye.clone().sub(aim);
    eye.addScaledVector(away, portrait ? .55 : .26);
    aim.addScaledVector(new THREE.Vector2(away.y, -away.x).normalize(), portrait ? -1.6 : -1);
  }
  return {
    position: new THREE.Vector3(eye.x, lake.level + (birds ? 2.9 : 4.1), eye.y),
    target: new THREE.Vector3(aim.x, lake.level + (birds ? .66 : 1.6), aim.y),
    fov: portrait ? (birds ? 72 : 81) : (birds ? 47 : 51),
  };
}

export const isWaterholeShot = shot => shot === 'flamingos' || shot === 'elephants';
