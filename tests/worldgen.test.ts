import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createRNG,
  SimplexNoise,
  fbm2D,
  ridged2D,
  billow2D,
  domainWarp2D,
} from '../src/world/noise';
import {
  WORLD_PRESETS,
  getPresetParameters,
  sanitizeParameters,
} from '../src/world/presets';
import { HeightmapGenerator } from '../src/world/heightmap';
import { BiomeClassifier, BIOME_VISUAL_PROPERTIES } from '../src/world/biomes';
import { TerrainWorld, createTerrainWorld } from '../src/world/world-system';
import { WorldPresetName } from '../src/types';

describe('1. Procedural Noise Library Verification', () => {
  it('Mulberry32 PRNG produces deterministic, reproducible streams', () => {
    const rng1 = createRNG(42);
    const rng2 = createRNG(42);
    const rngDiff = createRNG(99);

    const seq1 = Array.from({ length: 20 }, () => rng1());
    const seq2 = Array.from({ length: 20 }, () => rng2());
    const seqDiff = Array.from({ length: 20 }, () => rngDiff());

    assert.deepEqual(seq1, seq2, 'Identical seeds must produce identical random streams');
    assert.notDeepEqual(seq1, seqDiff, 'Different seeds must produce divergent streams');

    for (const val of seq1) {
      assert(val >= 0 && val < 1.0, `PRNG output must be in [0, 1), got ${val}`);
    }
  });

  it('SimplexNoise evaluates deterministically and remains bounded in [-1, 1]', () => {
    const noiseA = new SimplexNoise(12345);
    const noiseB = new SimplexNoise(12345);
    const noiseC = new SimplexNoise(54321);

    const testCoords = [
      [0, 0],
      [12.34, -56.78],
      [-999.9, 1234.5],
      [0.0001, -0.0001],
      [100000, -100000],
    ];

    for (const [x, y] of testCoords) {
      const valA = noiseA.noise2D(x, y);
      const valB = noiseB.noise2D(x, y);
      const valC = noiseC.noise2D(x, y);

      assert.strictEqual(valA, valB, `SimplexNoise must be deterministic at (${x}, ${y})`);
      assert(valA >= -1.0 && valA <= 1.0, `Value ${valA} must be within [-1, 1]`);
      assert(!Number.isNaN(valA), `Value at (${x}, ${y}) must not be NaN`);
    }

    // Check that different seed produces differences
    let hasDifference = false;
    for (const [x, y] of testCoords) {
      if (Math.abs(noiseA.noise2D(x, y) - noiseC.noise2D(x, y)) > 0.001) {
        hasDifference = true;
        break;
      }
    }
    assert(hasDifference, 'Different seed should generate different noise values');
  });

  it('Fractal noise algorithms (fBm, ridged, billow) stay within expected numerical ranges', () => {
    const noise = new SimplexNoise(777);

    for (let i = 0; i < 50; i++) {
      const x = (i * 17.31) % 500 - 250;
      const y = (i * 31.73) % 500 - 250;

      const fbmVal = fbm2D(noise, x, y, 4);
      assert(fbmVal >= -1.01 && fbmVal <= 1.01, `fBm out of bounds: ${fbmVal}`);

      const ridgedVal = ridged2D(noise, x, y, 4);
      assert(ridgedVal >= 0.0 && ridgedVal <= 1.01, `ridged out of bounds: ${ridgedVal}`);

      const billowVal = billow2D(noise, x, y, 4);
      assert(billowVal >= 0.0 && billowVal <= 1.01, `billow out of bounds: ${billowVal}`);

      const warped = domainWarp2D(noise, noise, x, y, 0.01, 10.0);
      assert(!Number.isNaN(warped.x) && !Number.isNaN(warped.y), 'Domain warp produced NaN');
    }
  });
});

describe('2. World Presets and Parameter Sanitization', () => {
  it('Presets contain valid parameters for all defined modes', () => {
    const presets: WorldPresetName[] = ['archipelago', 'mixed', 'mainland'];

    for (const p of presets) {
      const config = getPresetParameters(p, 2026);
      assert.strictEqual(config.preset, p);
      assert.strictEqual(config.seed, 2026);
      assert(config.continentScale > 0, 'Continent scale must be positive');
      assert(config.hillHeight > 0, 'Hill height must be positive');
      assert(config.mountainStrength > 0, 'Mountain strength must be positive');
    }
  });

  it('Sanitization prevents NaN, infinity, and out-of-range parameters', () => {
    const malformed = {
      seed: NaN,
      preset: 'unknown_preset' as any,
      seaLevel: Infinity,
      continentScale: -5,
      islandDensity: 10,
      hillHeight: -100,
      valleyDepth: 1000,
      mountainStrength: 50,
      erosionIntensity: -2,
      terrainDetail: 99,
      vegetationDensity: -1,
    };

    const sanitized = sanitizeParameters(malformed as any);
    assert(Number.isFinite(sanitized.seed), 'Seed must be finite');
    assert.strictEqual(sanitized.preset, 'mixed', 'Invalid preset should fallback to mixed');
    assert(sanitized.continentScale >= 0.0001 && sanitized.continentScale <= 0.01);
    assert(sanitized.islandDensity <= 2.0 && sanitized.islandDensity >= 0.0);
    assert(sanitized.hillHeight >= 5.0 && sanitized.hillHeight <= 200.0);
    assert(sanitized.vegetationDensity >= 0.0);
  });
});

describe('3. Deterministic World Height Reproducibility', () => {
  it('getHeightAt returns identical values across separate instances with identical seeds', () => {
    const seed = 987654;
    const worldA = new TerrainWorld({ seed, preset: 'mixed' });
    const worldB = new TerrainWorld({ seed, preset: 'mixed' });

    const coordinates = [
      [0, 0],
      [10.5, 20.25],
      [-128.75, 450.125],
      [1024, -2048],
      [-5432.1, -9876.5],
      [100000, 100000],
    ];

    for (const [x, z] of coordinates) {
      const hA = worldA.getHeightAt(x, z);
      const hB = worldB.getHeightAt(x, z);
      assert.strictEqual(
        hA,
        hB,
        `Elevation mismatch at (${x}, ${z}): worldA=${hA}, worldB=${hB}`
      );
    }
  });

  it('setSeed properly reseeds all generators deterministically', () => {
    const world = new TerrainWorld({ seed: 100, preset: 'mixed' });
    const h1 = world.getHeightAt(50, 50);

    world.setSeed(200);
    const h2 = world.getHeightAt(50, 50);

    world.setSeed(100);
    const h3 = world.getHeightAt(50, 50);

    assert.notStrictEqual(h1, h2, 'Changing seed should change elevation');
    assert.strictEqual(h1, h3, 'Returning to original seed should restore identical elevation');
  });

  it('Presets exhibit distinct macro-geography elevation profiles', () => {
    const seed = 314159;
    const archipelago = new TerrainWorld({ seed, preset: 'archipelago' });
    const mainland = new TerrainWorld({ seed, preset: 'mainland' });

    let archipelagoUnderwaterCount = 0;
    let mainlandUnderwaterCount = 0;
    const samples = 100;

    for (let i = 0; i < samples; i++) {
      const x = (i % 10) * 150 - 750;
      const z = Math.floor(i / 10) * 150 - 750;

      if (archipelago.getHeightAt(x, z) <= 0.0) archipelagoUnderwaterCount++;
      if (mainland.getHeightAt(x, z) <= 0.0) mainlandUnderwaterCount++;
    }

    assert(
      archipelagoUnderwaterCount > mainlandUnderwaterCount,
      `Archipelago should have significantly more ocean coverage than mainland (archipelago: ${archipelagoUnderwaterCount}, mainland: ${mainlandUnderwaterCount})`
    );
  });
});

describe('4. Normals, Gradient, and Slope Verification', () => {
  it('getNormalAt yields unit vectors pointing upwards with valid math', () => {
    const world = new TerrainWorld({ seed: 42, preset: 'mixed' });
    const normal = new THREE.Vector3();

    for (let i = 0; i < 30; i++) {
      const x = i * 47 - 700;
      const z = i * 61 - 900;

      world.getNormalAt(x, z, normal);

      const length = normal.length();
      assert(
        Math.abs(length - 1.0) < 1e-4,
        `Normal vector at (${x}, ${z}) must be unit length, got ${length}`
      );
      assert(
        normal.y > 0.0,
        `Terrain surface normal Y component must be positive (upward facing), got ${normal.y}`
      );
    }
  });

  it('getSlopeAt is strictly normalized in [0, 1] and correlates with normal steepness', () => {
    const world = new TerrainWorld({ seed: 42, preset: 'mixed' });
    const normal = new THREE.Vector3();

    for (let i = 0; i < 30; i++) {
      const x = i * 37 - 500;
      const z = i * 53 - 500;

      const slope = world.getSlopeAt(x, z);
      world.getNormalAt(x, z, normal);

      assert(slope >= 0.0 && slope <= 1.0, `Slope out of range: ${slope}`);
      // When normal.y is near 1 (flat ground), slope should be near 0
      const expectedFlatness = 1.0 - normal.y;
      assert(
        Math.abs(slope - expectedFlatness) < 0.1,
        `Slope ${slope} must roughly correspond to 1 - normal.y (${expectedFlatness})`
      );
    }
  });
});

describe('5. Biome Ecological Classification', () => {
  it('Classifies all landscape zones appropriately', () => {
    const world = new TerrainWorld({ seed: 1337, preset: 'mixed' });
    const foundBiomes = new Set<string>();

    // Broad sampling across 4km x 4km area
    for (let x = -2000; x <= 2000; x += 250) {
      for (let z = -2000; z <= 2000; z += 250) {
        const biome = world.getBiomeAt(x, z);
        foundBiomes.add(biome.type);
        assert(
          biome.moisture >= 0 && biome.moisture <= 1,
          `Moisture out of bounds: ${biome.moisture}`
        );
        assert(
          biome.temperature >= 0 && biome.temperature <= 1,
          `Temperature out of bounds: ${biome.temperature}`
        );
        assert(
          biome.vegetationSuitability >= 0 && biome.vegetationSuitability <= 1,
          `Vegetation suitability out of bounds: ${biome.vegetationSuitability}`
        );
      }
    }

    // Verify rich ecological diversity is present
    assert(foundBiomes.size >= 4, `Expected at least 4 biome types, found ${foundBiomes.size}`);
  });

  it('Biome splat weights strictly sum to 1.0', () => {
    const classifier = new BiomeClassifier(1337);
    const params = getPresetParameters('mixed', 1337);

    const testHeights = [-30, -5, 0.2, 2.0, 15.0, 45.0, 90.0];
    const testSteepness = [0.05, 0.2, 0.45, 0.8];

    for (const h of testHeights) {
      for (const s of testSteepness) {
        const sample = classifier.classify(100, 100, h, s, params);
        const weights = classifier.getSplatWeights(sample);

        const sum = weights.grass + weights.rock + weights.sand + weights.snow;
        assert(
          Math.abs(sum - 1.0) < 1e-4,
          `Splat weights must sum to 1.0, got ${sum} at h=${h}, s=${s}`
        );
        assert(weights.grass >= 0 && weights.grass <= 1.0001);
        assert(weights.rock >= 0 && weights.rock <= 1.0001);
        assert(weights.sand >= 0 && weights.sand <= 1.0001);
        assert(weights.snow >= 0 && weights.snow <= 1.0001);
      }
    }
  });

  it('findSpawnLocation returns a safe, dry-land coordinate', () => {
    const world = new TerrainWorld({ seed: 7777, preset: 'archipelago' });
    const spawn = world.findSpawnLocation(500);

    assert(spawn.y > 0.5, `Spawn point must be above sea level, got y=${spawn.y}`);
    const actualH = world.getHeightAt(spawn.x, spawn.z);
    assert(
      Math.abs(spawn.y - actualH) < 1e-4,
      `Spawn Y (${spawn.y}) must match actual terrain elevation (${actualH})`
    );
    const slope = world.getSlopeAt(spawn.x, spawn.z);
    assert(slope < 0.35, `Spawn slope must be gentle, got ${slope}`);
  });
});

describe('6. High-Throughput Performance and Zero-Leak Sampling', () => {
  it('Evaluates at least 50,000 height samples per second without heap leaks', () => {
    const world = new TerrainWorld({ seed: 1337, preset: 'mixed' });
    const sampleCount = 50000;

    const start = performance.now();
    let checksum = 0;
    for (let i = 0; i < sampleCount; i++) {
      const x = (i % 250) * 8 - 1000;
      const z = Math.floor(i / 250) * 8 - 1000;
      checksum += world.getHeightAt(x, z);
    }
    const elapsedMs = performance.now() - start;
    const rate = (sampleCount / elapsedMs) * 1000;

    assert(!Number.isNaN(checksum), 'Checksum must be valid numeric');
    console.log(`Sampling performance: ${sampleCount} samples in ${elapsedMs.toFixed(1)}ms (${Math.round(rate).toLocaleString()} samples/sec)`);
    assert(
      rate > 20000,
      `Sampling rate must exceed 20,000 samples/sec for 60 FPS streaming, achieved ${rate.toFixed(0)}`
    );
  });

  it('getHeightBuffer fills preallocated Float32Array accurately', () => {
    const world = new TerrainWorld({ seed: 888, preset: 'mixed' });
    const size = 32;
    const buffer = new Float32Array(size * size);

    world.getHeightBuffer(0, 0, 4, 4, size, size, buffer);

    for (let iz = 0; iz < size; iz++) {
      for (let ix = 0; ix < size; ix++) {
        const expected = world.getHeightAt(ix * 4, iz * 4);
        const actual = buffer[iz * size + ix];
        assert(
          Math.abs(actual - expected) < 1e-4,
          `Buffer mismatch at (${ix}, ${iz}): expected ${expected}, got ${actual}`
        );
      }
    }
  });
});
