import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TerrainWorld } from '../src/world/world-system';
import { TerrainChunk } from '../src/terrain/chunk';
import { ChunkPool } from '../src/terrain/chunk-pool';
import { QuadTreeLOD } from '../src/terrain/quadtree-lod';
import { TerrainSystem } from '../src/terrain/terrain-system';

describe('1. Chunk Boundary Continuity & Seam-Free Stitching', () => {
  it('East-West adjacent chunks share exact vertex coordinates along boundary', () => {
    const world = new TerrainWorld({ seed: 42, preset: 'mixed' });
    const res = 24;
    const chunkSize = 96; // 96 / 24 = 4.0m vertex spacing!

    const chunkA = new TerrainChunk(res);
    const chunkB = new TerrainChunk(res);

    // Chunk A: [0, 96] in X, [0, 96] in Z
    // Chunk B: [96, 192] in X, [0, 96] in Z
    chunkA.build(world, 0, 0, chunkSize, 0, 0, 0);
    chunkB.build(world, chunkSize, 0, chunkSize, 0, 1, 0);

    const posA = chunkA.geometry.attributes.position.array as Float32Array;
    const posB = chunkB.geometry.attributes.position.array as Float32Array;
    const normA = chunkA.geometry.attributes.normal.array as Float32Array;
    const normB = chunkB.geometry.attributes.normal.array as Float32Array;

    let maxGap = 0;
    let maxNormalDiff = 0;

    for (let iz = 0; iz <= res; iz++) {
      // Chunk A East edge: ix = res
      const idxA = (iz * (res + 1) + res) * 3;
      // Chunk B West edge: ix = 0
      const idxB = (iz * (res + 1) + 0) * 3;

      const gapX = Math.abs(posA[idxA] - posB[idxB]);
      const gapY = Math.abs(posA[idxA + 1] - posB[idxB + 1]);
      const gapZ = Math.abs(posA[idxA + 2] - posB[idxB + 2]);
      const gap = Math.hypot(gapX, gapY, gapZ);
      if (gap > maxGap) maxGap = gap;

      const diffN = Math.hypot(
        normA[idxA] - normB[idxB],
        normA[idxA + 1] - normB[idxB + 1],
        normA[idxA + 2] - normB[idxB + 2]
      );
      if (diffN > maxNormalDiff) maxNormalDiff = diffN;
    }

    assert(maxGap < 1e-4, `East-West seam gap must be < 1e-4, got ${maxGap}`);
    assert(maxNormalDiff < 1e-3, `East-West normal difference must be < 1e-3, got ${maxNormalDiff}`);
  });

  it('North-South adjacent chunks share exact vertex coordinates along boundary', () => {
    const world = new TerrainWorld({ seed: 777, preset: 'mainland' });
    const res = 24;
    const chunkSize = 96; // 4.0m vertex spacing

    const chunkSouth = new TerrainChunk(res);
    const chunkNorth = new TerrainChunk(res);

    // South chunk: [0, 96] in X, [0, 96] in Z
    // North chunk: [0, 96] in X, [96, 192] in Z
    chunkSouth.build(world, 0, 0, chunkSize, 0, 0, 0);
    chunkNorth.build(world, 0, chunkSize, chunkSize, 0, 0, 1);

    const posS = chunkSouth.geometry.attributes.position.array as Float32Array;
    const posN = chunkNorth.geometry.attributes.position.array as Float32Array;

    let maxGap = 0;
    for (let ix = 0; ix <= res; ix++) {
      // South chunk North edge: iz = res
      const idxS = (res * (res + 1) + ix) * 3;
      // North chunk South edge: iz = 0
      const idxN = (0 * (res + 1) + ix) * 3;

      const gap = Math.hypot(
        posS[idxS] - posN[idxN],
        posS[idxS + 1] - posN[idxN + 1],
        posS[idxS + 2] - posN[idxN + 2]
      );
      if (gap > maxGap) maxGap = gap;
    }

    assert(maxGap < 1e-4, `North-South seam gap must be < 1e-4, got ${maxGap}`);
  });

  it('Skirt geometry extends downwards with correct depth to prevent LOD cracks', () => {
    const world = new TerrainWorld({ seed: 101 });
    const res = 16;
    const size = 64;
    const skirtDepth = 20;

    const chunk = new TerrainChunk(res);
    chunk.build(world, 0, 0, size, 0, 0, 0, skirtDepth);

    const pos = chunk.geometry.attributes.position.array as Float32Array;
    const surfaceVerts = (res + 1) * (res + 1);
    const skirtStart = surfaceVerts * 3;

    // Check skirt vertex positions
    const southSkirtStart = skirtStart;
    for (let ix = 0; ix <= res; ix++) {
      const surfaceY = pos[(0 * (res + 1) + ix) * 3 + 1];
      const skirtY = pos[southSkirtStart + ix * 3 + 1];

      assert(
        Math.abs(skirtY - (surfaceY - skirtDepth)) < 1e-4,
        `Skirt Y must equal surface Y minus skirtDepth (${surfaceY} - ${skirtDepth} = ${surfaceY - skirtDepth}), got ${skirtY}`
      );
    }
  });
});

describe('2. Resolution Compliance (4-Meter Grid Requirement)', () => {
  it('LOD 0 chunks provide <= 4.0m vertex grid spacing', () => {
    const world = new TerrainWorld({ seed: 1337 });

    // With 64m chunk and res 16 -> 4.0m
    // With 96m chunk and res 24 -> 4.0m
    // With 128m chunk and res 32 -> 4.0m
    // With 256m chunk and res 64 -> 4.0m
    const testConfigs = [
      { size: 64, res: 16 },
      { size: 96, res: 24 },
      { size: 128, res: 32 },
      { size: 256, res: 64 },
    ];

    for (const { size, res } of testConfigs) {
      const step = size / res;
      assert(
        step <= 4.001,
        `Chunk resolution step must be <= 4.0m, got ${step}m for size=${size}, res=${res}`
      );

      const chunk = new TerrainChunk(res);
      chunk.build(world, 0, 0, size, 0, 0, 0);
      const pos = chunk.geometry.attributes.position.array as Float32Array;

      // Distance between adjacent vertices in X
      const v0x = pos[0];
      const v1x = pos[3];
      const actualSpacingX = Math.abs(v1x - v0x);

      assert(
        Math.abs(actualSpacingX - 4.0) < 1e-3,
        `Actual vertex spacing must be 4.0m, got ${actualSpacingX}m`
      );
    }
  });
});

describe('3. Chunk Pooling and Memory Recycling', () => {
  it('ChunkPool reuses chunks without garbage collection allocations', () => {
    const world = new TerrainWorld({ seed: 42 });
    const pool = new ChunkPool({ resolution: 24, initialCapacity: 8, maxCapacity: 32 });

    assert.strictEqual(pool.getFreeCount(), 8);
    assert.strictEqual(pool.getActiveCount(), 0);

    const c1 = pool.acquire(0, 0, 96, 0, 0, 0, world);
    assert.strictEqual(pool.getActiveCount(), 1);
    assert.strictEqual(pool.getFreeCount(), 7);

    const c2 = pool.acquire(96, 0, 96, 0, 1, 0, world);
    assert.strictEqual(pool.getActiveCount(), 2);
    assert.strictEqual(pool.getFreeCount(), 6);

    // Release c1
    pool.release(c1.key);
    assert.strictEqual(pool.getActiveCount(), 1);
    assert.strictEqual(pool.getFreeCount(), 7);

    // Reacquire chunk at different coordinates
    const c3 = pool.acquire(192, 0, 96, 0, 2, 0, world);
    assert.strictEqual(
      c3,
      c1,
      'Pool must recycle released chunk instance without allocating new objects'
    );
    assert.strictEqual(c3.minX, 192);
  });
});

describe('4. Altitude-Adaptive QuadTree LOD Coverage', () => {
  const altitudes = [
    { altitude: 50, expectedMinChunks: 10, label: '50m ground/treetop' },
    { altitude: 300, expectedMinChunks: 15, label: '300m low aerial' },
    { altitude: 1000, expectedMinChunks: 20, label: '1km high flight' },
    { altitude: 3000, expectedMinChunks: 20, label: '3km panoramic stratosphere' },
  ];

  const qlod = new QuadTreeLOD({
    minChunkSize: 64,
    maxLOD: 4,
    maxViewDistance: 3500,
  });

  for (const { altitude, expectedMinChunks, label } of altitudes) {
    it(`Computes valid LOD coverage at ${label} (${altitude}m)`, () => {
      const cameraPos = new THREE.Vector3(0, altitude, 0);
      const plan = qlod.computeLOD(cameraPos);

      assert(
        plan.size >= expectedMinChunks,
        `Expected at least ${expectedMinChunks} chunks at ${label}, got ${plan.size}`
      );

      // Verify all chunks have non-negative size and valid lod levels
      for (const [key, node] of plan) {
        assert(node.size >= 64, `Chunk ${key} size ${node.size} must be >= minChunkSize 64`);
        assert(node.lodLevel >= 0 && node.lodLevel <= 4, `Chunk ${key} LOD out of range: ${node.lodLevel}`);
        assert(node.distance <= 7000, `Chunk ${key} distance too far: ${node.distance}`);
      }
    });
  }
});

describe('5. Concentric Geometry Clipmap Verification', () => {
  it('GeometryClipmap builds 7 concentric levels with 4.0m resolution and < 60k triangles', async () => {
    const { GeometryClipmap } = await import('../src/terrain/clipmap');
    const world = new TerrainWorld({ seed: 1337, preset: 'mixed' });

    const clipmap = new GeometryClipmap({
      world,
      levels: 7,
      gridSize: 64,
      baseSpacing: 4.0,
    });

    assert.strictEqual(clipmap.levels.length, 7, 'Must have exactly 7 concentric levels');
    assert.strictEqual(clipmap.baseSpacing, 4.0, 'Level 0 spacing must be exactly 4.0m');

    // Check level spacings: 4m, 8m, 16m, 32m, 64m, 128m, 256m
    for (let l = 0; l < 7; l++) {
      const expectedSpacing = 4.0 * Math.pow(2, l);
      assert.strictEqual(
        clipmap.levels[l].spacing,
        expectedSpacing,
        `Level ${l} spacing must be ${expectedSpacing}m, got ${clipmap.levels[l].spacing}m`
      );
    }

    const totalTris = clipmap.getTotalTriangles();
    console.log(`GeometryClipmap total triangles: ${totalTris.toLocaleString()}`);
    assert(
      totalTris < 60000,
      `Total triangles must be under 60,000 for 120 FPS mobile budget, got ${totalTris}`
    );

    // Test camera update
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 1, 10000);
    cam.position.set(500, 150, -300);
    clipmap.update(cam);

    assert(clipmap.levels[0].lastSnapX !== Infinity, 'Level 0 must be updated with camera snap');
  });
});

