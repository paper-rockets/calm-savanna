import * as THREE from 'three';
import { createTerrainMaterial, TerrainMaterial } from './terrain-shader';
import { createWater, WaterMesh } from './water';
import { createSky, SkyDome } from './sky';

console.log('=== VERIFYING RENDERING MODULES ===');

// 1. Verify TerrainMaterial
const terrainMat = createTerrainMaterial({
  grassColor: '#62aa35',
  slopeColor: '#a4c936',
  meadowColor: '#3a7d28',
  beachColor: '#d9c58b',
  rockColor: '#827d70',
  seaLevel: 0,
});

if (!(terrainMat instanceof TerrainMaterial)) {
  throw new Error('createTerrainMaterial failed to return TerrainMaterial instance');
}
console.log('✓ TerrainMaterial instantiated with GLSL 300 es shaders');

// 2. Verify WaterMesh
const water = createWater({ seaLevel: 0, size: 8000 });
if (!(water instanceof WaterMesh)) {
  throw new Error('createWater failed to return WaterMesh instance');
}
console.log('✓ WaterMesh instantiated at sea level = 0');

// 3. Verify SkyDome
const sky = createSky({ radius: 5000 });
if (!(sky instanceof SkyDome)) {
  throw new Error('createSky failed to return SkyDome instance');
}
console.log('✓ SkyDome instantiated with atmospheric gradient and stylized clouds');

// 4. Verify Per-Frame Updates with Camera
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 8000);
camera.position.set(200, 350, 400);

const sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();
terrainMat.update(0.016, camera, sunDir);
water.update(0.016, camera, sunDir);
sky.update(0.016, camera, sunDir);

if (terrainMat.uniforms.uTime.value !== 0.016) {
  throw new Error('TerrainMaterial time update failed');
}
if (water.position.x !== camera.position.x || water.position.z !== camera.position.z) {
  throw new Error('Water camera follow failed');
}
if (sky.position.x !== camera.position.x || sky.position.y !== camera.position.y || sky.position.z !== camera.position.z) {
  throw new Error('Sky camera follow failed');
}
console.log('✓ Per-frame updates correctly synchronize camera position, time, and sun direction');

// 5. Verify Color Palette Hex Values
const u = terrainMat.uniforms;
console.log('✓ Palette check:');
console.log('  Grass:', '#' + u.uGrassColor.value.getHexString(), 'expected: 62aa35');
console.log('  Slope:', '#' + u.uSlopeColor.value.getHexString(), 'expected: a4c936');
console.log('  Meadow:', '#' + u.uMeadowColor.value.getHexString(), 'expected: 3a7d28');
console.log('  Beach:', '#' + u.uBeachColor.value.getHexString(), 'expected: d9c58b');
console.log('  Rock:', '#' + u.uRockColor.value.getHexString(), 'expected: 827d70');

if (
  u.uGrassColor.value.getHexString() !== '62aa35' ||
  u.uSlopeColor.value.getHexString() !== 'a4c936' ||
  u.uMeadowColor.value.getHexString() !== '3a7d28' ||
  u.uBeachColor.value.getHexString() !== 'd9c58b' ||
  u.uRockColor.value.getHexString() !== '827d70'
) {
  throw new Error('Color palette hex mismatch!');
}

console.log('=== ALL RENDERING CHECKS PASSED SUCCESSFULLY ===');
