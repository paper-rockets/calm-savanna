import * as THREE from 'three';
import { TerrainWorld } from '../world/world-system';
import { TerrainSystem } from './terrain-system';
import { TerrainChunk } from './chunk';
import { ChunkPool } from './chunk-pool';
import { QuadTreeLOD } from './quadtree-lod';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`Assertion failed: ${msg}`);
    process.exit(1);
  }
}

async function runVerification() {
  console.log('--- 1. Testing TerrainChunk and Geometry Skirts with 4-meter Vertex Resolution ---');
  const world = new TerrainWorld({ preset: 'mixed', seed: 42 });

  // 128m chunk with 32x32 segments = 4.0m vertex spacing
  const resolution = 32;
  const chunkSize = 128;
  const vertexSpacing = chunkSize / resolution;
  console.log(`Chunk size: ${chunkSize}m, Grid resolution: ${resolution}x${resolution}, Vertex spacing: ${vertexSpacing}m`);
  assert(vertexSpacing === 4.0, `LOD 0 vertex spacing must be exactly 4.0m (got ${vertexSpacing}m)`);

  const chunkA = new TerrainChunk(resolution);
  const chunkB = new TerrainChunk(resolution);

  // Generate adjacent chunks at LOD 0
  // Chunk A: [0, 128] in X, [0, 128] in Z
  // Chunk B: [128, 256] in X, [0, 128] in Z
  chunkA.build(world, 0, 0, chunkSize, 0, 0, 0);
  chunkB.build(world, 128, 0, chunkSize, 0, 1, 0);

  assert(chunkA.isGenerated, 'Chunk A should be marked generated');
  assert(chunkB.isGenerated, 'Chunk B should be marked generated');
  assert(chunkA.geometry.index !== null, 'Chunk should have shared index buffer');
  assert(chunkA.geometry.index === chunkB.geometry.index, 'Adjacent chunks of same resolution must share identical index buffer');

  // Verify boundary continuity along seam X = 128
  // Chunk A's East edge (ix = 32) should exactly match Chunk B's West edge (ix = 0)
  const posA = chunkA.geometry.attributes.position.array as Float32Array;
  const normA = chunkA.geometry.attributes.normal.array as Float32Array;
  const posB = chunkB.geometry.attributes.position.array as Float32Array;
  const normB = chunkB.geometry.attributes.normal.array as Float32Array;

  const N = resolution;
  let maxSeamGap = 0;
  let maxNormalDelta = 0;

  for (let iz = 0; iz <= N; iz++) {
    // In chunk A: East edge is ix = N
    const idxA = (iz * (N + 1) + N) * 3;
    // In chunk B: West edge is ix = 0
    const idxB = (iz * (N + 1) + 0) * 3;

    const xA = posA[idxA];
    const yA = posA[idxA + 1];
    const zA = posA[idxA + 2];

    const xB = posB[idxB];
    const yB = posB[idxB + 1];
    const zB = posB[idxB + 2];

    const gap = Math.hypot(xA - xB, yA - yB, zA - zB);
    if (gap > maxSeamGap) maxSeamGap = gap;

    const ndx = Math.abs(normA[idxA] - normB[idxB]);
    const ndy = Math.abs(normA[idxA + 1] - normB[idxB + 1]);
    const ndz = Math.abs(normA[idxA + 2] - normB[idxB + 2]);
    const normDelta = Math.hypot(ndx, ndy, ndz);
    if (normDelta > maxNormalDelta) maxNormalDelta = normDelta;
  }

  console.log(`Max seam gap between adjacent chunks: ${maxSeamGap.toExponential(4)}`);
  console.log(`Max normal delta between adjacent chunks: ${maxNormalDelta.toExponential(4)}`);
  assert(maxSeamGap < 1e-5, 'Chunk edge positions must match with zero crack');
  assert(maxNormalDelta < 1e-4, 'Chunk edge normals must be continuous');

  console.log('--- 2. Testing ChunkPool Recycling and GC Free Operation ---');
  const pool = new ChunkPool({ resolution: 32, initialCapacity: 10, maxCapacity: 50 });
  assert(pool.getFreeCount() === 10, 'Initial pool capacity should be 10');

  const c1 = pool.acquire(0, 0, chunkSize, 0, 0, 0, world);
  assert(pool.getActiveCount() === 1, 'Active count should be 1');
  assert(pool.getFreeCount() === 9, 'Free count should be 9');

  const key1 = c1.key;
  pool.release(key1);
  assert(pool.getActiveCount() === 0, 'Active count should be 0 after release');
  assert(pool.getFreeCount() === 10, 'Free count should be back to 10');

  // Re-acquire and verify instance was reused without new allocation
  const c2 = pool.acquire(0, 0, chunkSize, 0, 0, 0, world);
  assert(c2 === c1, 'ChunkPool must reuse released chunk instance');

  console.log('--- 3. Testing QuadTreeLOD Distance and Altitude Adaptive Scaling (50m, 300m, 1km, 3km) ---');
  const qlod = new QuadTreeLOD({
    minChunkSize: 128,
    chunkResolution: 32,
    maxLOD: 4,
    maxViewDistance: 3500,
  });

  const altitudes = [50, 300, 1000, 3000];
  for (const alt of altitudes) {
    const camPos = new THREE.Vector3(0, alt, 0);
    const plan = qlod.computeLOD(camPos);
    console.log(`Altitude ${alt}m: ${plan.size} active chunks`);
    assert(plan.size > 0, `Should have active chunks at altitude ${alt}m`);

    // Check min chunk size directly under camera
    let centerChunkSize = Infinity;
    let centerSpacing = Infinity;
    for (const node of plan.values()) {
      if (node.minX <= 0 && node.minX + node.size >= 0 && node.minZ <= 0 && node.minZ + node.size >= 0) {
        if (node.size < centerChunkSize) {
          centerChunkSize = node.size;
          centerSpacing = node.vertexSpacing;
        }
      }
    }
    console.log(`  -> Directly beneath camera at ${alt}m: chunk size = ${centerChunkSize}m, vertex spacing = ${centerSpacing}m`);
    if (alt === 50) {
      assert(centerSpacing === 4.0, `At 50m altitude, ground center must be 4.0m resolution (got ${centerSpacing}m)`);
    } else if (alt === 3000) {
      assert(centerChunkSize >= 512, `At 3000m altitude, chunks should adapt to coarse LOD (>= 512m) to protect frame rate`);
    }
  }

  console.log('--- 4. Testing TerrainSystem Full Streaming and Raycasting ---');
  const terrain = new TerrainSystem({
    world,
    chunkResolution: 32,
    minChunkSize: 128,
    maxViewDistance: 3000,
  });

  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 4000);
  camera.position.set(0, 80, 0);
  camera.lookAt(0, 0, -100);
  camera.updateMatrixWorld();

  terrain.forceUpdate(camera);
  const stats = terrain.getStats();
  console.log(`Active chunks: ${stats.activeChunks}, Triangles: ${stats.triangles}`);
  assert(stats.activeChunks > 0, 'TerrainSystem should have active chunks');
  assert(stats.triangles > 0, 'TerrainSystem should have rendered triangles');

  // Test continuous height query from ITerrainWorld
  const h = terrain.getHeightAt(50, 50);
  const worldH = world.getHeightAt(50, 50);
  assert(Math.abs(h - worldH) < 1e-7, 'TerrainSystem.getHeightAt must match world');

  // Test raycast against terrain
  const ray = new THREE.Ray(new THREE.Vector3(20, 100, 20), new THREE.Vector3(0, -1, 0));
  const hit = terrain.raycast(ray);
  assert(hit !== null, 'Raycast pointing down should intersect terrain');
  const expectedH = world.getHeightAt(20, 20);
  console.log(`Raycast hit Y: ${hit!.y.toFixed(4)}, world getHeightAt: ${expectedH.toFixed(4)}`);
  assert(Math.abs(hit!.y - expectedH) < 0.05, 'Raycast hit should match terrain height');

  console.log('ALL TERRAIN STREAMING, 4-METER LOD, AND VERIFICATION TESTS PASSED!');
  pool.dispose();
  terrain.dispose();
}

runVerification().catch((err) => {
  console.error('Verification error:', err);
  process.exit(1);
});

import { GeometryClipmap } from './clipmap';

async function testClipmap() {
  console.log('--- 5. Testing GeometryClipmap Concentric Rings ---');
  const world = new TerrainWorld({ preset: 'mixed', seed: 1337 });
  const clipmap = new GeometryClipmap({
    world,
    levels: 7,
    gridSize: 64,
    baseSpacing: 4.0,
  });

  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 10000);
  camera.position.set(0, 100, 0);
  clipmap.update(camera);

  const totalTris = clipmap.getTotalTriangles();
  console.log(`GeometryClipmap total levels: ${clipmap.levels.length}`);
  console.log(`GeometryClipmap total triangles: ${totalTris}`);
  console.log(`GeometryClipmap Level 0 spacing: ${clipmap.levels[0].spacing}m`);
  console.log(`GeometryClipmap Level 6 spacing: ${clipmap.levels[6].spacing}m`);

  assert(clipmap.levels.length === 7, 'Must have 7 clipmap levels');
  assert(clipmap.levels[0].spacing === 4.0, 'Level 0 spacing must be 4.0m');
  assert(clipmap.levels[6].spacing === 256.0, 'Level 6 spacing must be 256.0m');
  assert(totalTris < 60000, `Total triangles (${totalTris}) must be under 60k for 120 FPS mobile lock`);

  clipmap.dispose();
  console.log('GeometryClipmap test passed successfully!');
}

testClipmap().catch((err) => {
  console.error('Clipmap test failed:', err);
  process.exit(1);
});
