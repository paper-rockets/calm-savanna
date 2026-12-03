import { TerrainWorld, createTerrainWorld } from './world-system';
import * as THREE from 'three';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

console.log('--- STARTING WORLD GENERATION TEST SUITE ---');

// 1. Instantiation & Presets
const worldMixed = new TerrainWorld({ seed: 42, preset: 'mixed' });
const worldArchi = new TerrainWorld({ seed: 42, preset: 'archipelago' });
const worldMain = new TerrainWorld({ seed: 42, preset: 'mainland' });

assert(worldMixed.config.preset === 'mixed', 'Mixed preset mismatch');
assert(worldArchi.config.preset === 'archipelago', 'Archipelago preset mismatch');
assert(worldMain.config.preset === 'mainland', 'Mainland preset mismatch');
console.log('✓ Presets initialized successfully.');

// 2. Determinism Test
const h1 = worldMixed.getHeightAt(123.456, -789.012);
const h2 = worldMixed.getHeightAt(123.456, -789.012);
assert(h1 === h2, `Determinism on same instance failed: ${h1} !== ${h2}`);

const worldMixedClone = new TerrainWorld({ seed: 42, preset: 'mixed' });
const h3 = worldMixedClone.getHeightAt(123.456, -789.012);
assert(h1 === h3, `Determinism across new instance failed: ${h1} !== ${h3}`);

const worldDiffSeed = new TerrainWorld({ seed: 9999, preset: 'mixed' });
const hDiff = worldDiffSeed.getHeightAt(123.456, -789.012);
assert(h1 !== hDiff, 'Different seeds should produce different heights');
console.log(`✓ Determinism verified: height=${h1} at (123.456, -789.012)`);

// 3. Strict Boundary Continuity (Seam Test)
const chunkEdgeX = 64.0;
let maxDiff = 0;
for (let z = -200; z <= 200; z += 5) {
  const hLeft = worldMixed.getHeightAt(chunkEdgeX - 0.0000001, z);
  const hExact = worldMixed.getHeightAt(chunkEdgeX, z);
  const hRight = worldMixed.getHeightAt(chunkEdgeX + 0.0000001, z);
  const diff = Math.max(Math.abs(hExact - hLeft), Math.abs(hRight - hExact));
  if (diff > maxDiff) maxDiff = diff;
}
assert(maxDiff < 1e-4, `Seam detected at chunk boundary! maxDiff = ${maxDiff}`);
console.log(`✓ Strict chunk continuity verified across boundaries (max delta: ${maxDiff.toExponential(4)})`);

// 4. Normal & Slope Evaluation
const norm = worldMixed.getNormalAt(50, 50);
assert(Math.abs(norm.length() - 1.0) < 1e-3, `Normal vector length is not 1: ${norm.length()}`);
const slope = worldMixed.getSlopeAt(50, 50);
assert(slope >= 0 && slope <= 1, `Slope out of range [0, 1]: ${slope}`);
console.log(`✓ Normal and slope verified: normal=(${norm.x.toFixed(3)}, ${norm.y.toFixed(3)}, ${norm.z.toFixed(3)}), slope=${slope.toFixed(3)}`);

// 5. Biome Sampling Coverage
const biomesFound = new Set<string>();
for (let x = -500; x <= 500; x += 35) {
  for (let z = -500; z <= 500; z += 35) {
    const biome = worldMixed.getBiomeAt(x, z);
    biomesFound.add(biome.type);
    assert(biome.moisture >= 0 && biome.moisture <= 1, 'Moisture range invalid');
    assert(biome.temperature >= 0 && biome.temperature <= 1, 'Temperature range invalid');
    assert(biome.vegetationSuitability >= 0 && biome.vegetationSuitability <= 1, 'Vegetation suitability range invalid');
  }
}
console.log(`✓ Biomes detected across mixed terrain map: [${Array.from(biomesFound).join(', ')}]`);

// 6. Height Buffer Benchmark
const t0 = performance.now();
const buffer = worldMixed.getHeightBuffer(-100, -100, 1.0, 1.0, 128, 128); // 16,384 points
const elapsed = performance.now() - t0;
console.log(`✓ Generated 16,384 terrain height samples in ${elapsed.toFixed(2)}ms (~${((16384 / elapsed) * 1000).toFixed(0)} samples/sec)`);

// 7. Spawn Location Finder
const spawn = worldMixed.findSpawnLocation(200);
const spawnBiome = worldMixed.getBiomeAt(spawn.x, spawn.z);
console.log(`✓ Safe spawn found at (${spawn.x.toFixed(1)}, ${spawn.y.toFixed(1)}, ${spawn.z.toFixed(1)}) in biome: ${spawnBiome.type}`);
assert(spawn.y > 1.0, 'Spawn point is underwater');

console.log('--- ALL TESTS PASSED SUCCESSFULLY! ---');
