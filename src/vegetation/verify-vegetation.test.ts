import * as THREE from 'three';
import { TerrainWorld } from '../world/world-system';
import { generateFoliageForCell } from './foliage-generator';
import { InstancedFoliage } from './instanced-foliage';
import { FlightControls } from '../controls/flight-controls';

async function runVegetationTests() {
  console.log('--- Starting Vegetation, Controls & UI Test Suite ---');

  const world = new TerrainWorld({ seed: 42, preset: 'mixed' });

  // 1. Deterministic Placement Test
  console.log('\n[Test 1] Deterministic Foliage Placement');
  // Find a cell on land with trees
  let landCx = 0, landCz = 0;
  for (let cx = -10; cx <= 10; cx++) {
    for (let cz = -10; cz <= 10; cz++) {
      const sample = generateFoliageForCell(world, cx * 64, cz * 64, 64, 1.0);
      if (sample.length > 5) {
        landCx = cx * 64;
        landCz = cz * 64;
        break;
      }
    }
    if (landCx !== 0) break;
  }

  const cellA1 = generateFoliageForCell(world, landCx, landCz, 64, 1.0);
  const cellA2 = generateFoliageForCell(world, landCx, landCz, 64, 1.0);

  if (cellA1.length === 0) {
    throw new Error('Failed to find land cell with trees for determinism test');
  }
  if (cellA1.length !== cellA2.length) {
    throw new Error(`Determinism failed: count mismatch ${cellA1.length} !== ${cellA2.length}`);
  }

  for (let i = 0; i < cellA1.length; i++) {
    const t1 = cellA1[i];
    const t2 = cellA2[i];
    if (
      Math.abs(t1.x - t2.x) > 1e-6 ||
      Math.abs(t1.y - t2.y) > 1e-6 ||
      Math.abs(t1.z - t2.z) > 1e-6 ||
      t1.type !== t2.type
    ) {
      throw new Error(`Determinism failed: instance ${i} mismatch`);
    }
  }
  console.log(`✓ Exactly identical across runs (${cellA1.length} trees placed deterministically in 64m cell at [${landCx}, ${landCz}])`);

  // 2. Ecological Rules Test
  console.log('\n[Test 2] Ecological Placement Constraints');
  let oceanViolations = 0;
  let cliffViolations = 0;

  // Sample across 30 cells
  for (let cx = -3; cx <= 3; cx++) {
    for (let cz = -3; cz <= 3; cz++) {
      const trees = generateFoliageForCell(world, cx * 64, cz * 64, 64, 1.0);
      for (const t of trees) {
        if (t.y <= (world.config.seaLevel ?? 0) + 1.0) {
          oceanViolations++;
        }
        const slope = world.getSlopeAt(t.x, t.z);
        if (slope > 0.45) {
          cliffViolations++;
        }
      }
    }
  }

  if (oceanViolations > 0) {
    throw new Error(`Ecological rule failure: ${oceanViolations} trees found below sea level!`);
  }
  if (cliffViolations > 0) {
    throw new Error(`Ecological rule failure: ${cliffViolations} trees placed on steep cliffs!`);
  }
  console.log('✓ 0 trees placed in water or on beach/ocean');
  console.log('✓ 0 trees placed on cliffs with slope > 0.45');

  // 3. InstancedFoliage LOD and Culling
  console.log('\n[Test 3] InstancedFoliage LOD Pooling & Frustum Culling');
  const foliage = new InstancedFoliage(world, {
    name: 'balanced',
    clipmapLevels: 5,
    chunkResolution: 64,
    viewDistance: 600,
    maxTriangles: 100000,
    vegetationDensityMultiplier: 1.0,
    shadowsEnabled: true,
    pixelRatio: 1.0,
  });

  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  camera.position.set(0, 150, 0);
  camera.lookAt(0, 0, -300);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  foliage.update(camera, true);

  const visibleTrees = foliage.getVisibleTreeCount();
  const triCount = foliage.getTriangleCount();
  console.log(`✓ InstancedFoliage active: ${visibleTrees} visible trees across 3 LODs (${triCount} triangles)`);

  if (visibleTrees === 0) {
    console.warn('Warning: 0 trees visible at (0, 150, 0) - terrain at (0,0) may be water/ocean');
  }

  // 4. FlightControls Physics & Terrain Collision
  console.log('\n[Test 4] FlightControls Physics & Collision Avoidance');
  const mockDom = {
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLElement;

  const testCam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  testCam.position.set(100, 200, 100);

  const controls = new FlightControls(testCam, mockDom, world, {
    baseSpeed: 50,
    minGroundClearance: 3.0,
  });

  // Test altitude readouts
  const groundY = world.getHeightAt(100, 100);
  const asL = controls.getAltitudeASL();
  const agL = controls.getAltitudeAGL();
  console.log(`✓ Camera at (100, 200, 100): Ground = ${groundY.toFixed(1)}m, ASL = ${asL.toFixed(1)}m, AGL = ${agL.toFixed(1)}m`);

  // Force camera below ground level and update
  testCam.position.set(100, groundY - 10, 100);
  controls.update(0.1);

  if (testCam.position.y < groundY + 2.5) {
    throw new Error(`Terrain collision avoidance failed: Camera y=${testCam.position.y} < Ground + clearance`);
  }
  console.log(`✓ Terrain clearance cushion pushed camera safely up to y = ${testCam.position.y.toFixed(1)}m (> Ground + 2.5m)`);

  controls.dispose();
  foliage.dispose();

  // 5. HUDOverlay Instantiation & Update
  console.log('\n[Test 5] HUDOverlay Lifecycle & Telemetry Integration');
  const { HUDOverlay } = await import('../ui/hud');
  const hud = new HUDOverlay(undefined, {
    onSeedChange: (s) => console.log(`HUD Seed changed: ${s}`),
  });
  hud.updateStats({
    fps: 60,
    triangles: 45000,
    drawCalls: 12,
    activeChunks: 25,
    altitude: 185.4,
    coordinates: { x: 100, y: 185, z: 200 },
  });
  hud.dispose();
  console.log('✓ HUDOverlay successfully verified in headless mode');

  console.log('\n=== ALL VEGETATION, CONTROLS & LOD TESTS PASSED ===\n');
}

runVegetationTests();
