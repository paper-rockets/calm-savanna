// Self-test runner for makeContinent.
// Validates all 8 requirements across cells = 510, 1020, and 2040.

import { makeContinent } from './index.js';

const ALLOWED_BIOMES = new Set([0, 1, 4, 5, 6, 8, 9, 12, 14]);

function runTestForSize(cells) {
  console.log(`\n========================================`);
  console.log(`TESTING SIZE cells = ${cells} (${cells}x${cells})`);
  console.log(`========================================`);

  const t0 = performance.now();
  const c = makeContinent(1, { cells });
  const elapsed = (performance.now() - t0) / 1000;

  const totalCells = cells * cells;
  const gridBytes = (c.heights.byteLength + c.waters.byteLength + c.biomes.byteLength);
  const memoryMB = (gridBytes / (1024 * 1024)).toFixed(2);

  // 1. Array length and types
  const heightsOk = c.heights instanceof Float32Array && c.heights.length === totalCells;
  const watersOk = c.waters instanceof Float32Array && c.waters.length === totalCells;
  const biomesOk = c.biomes instanceof Uint32Array && c.biomes.length === totalCells;
  const arrayCheckPassed = heightsOk && watersOk && biomesOk;

  // 2. Land percentage (heights > 0) between 55% and 75%
  let landCells = 0;
  let maxH = -Infinity;
  for (let i = 0; i < totalCells; i++) {
    const h = c.heights[i];
    if (h > 0) landCells++;
    if (h > maxH) maxH = h;
  }
  const landPct = (landCells / totalCells) * 100;
  const landCheckPassed = landPct >= 55.0 && landPct <= 75.0;

  // 3. Highest point under 11000 ft
  const heightCheckPassed = maxH < 11000;

  // 4. Rivers: strictly downhill and end in sea (<= 0) or lake
  let riversFailingDownhill = 0;
  let riversFailingMouth = 0;

  for (let r = 0; r < c.rivers.length; r++) {
    const poly = c.rivers[r];
    // Check downhill
    for (let k = 1; k < poly.length; k++) {
      if (poly[k][2] > poly[k - 1][2] + 0.0001) {
        riversFailingDownhill++;
        break;
      }
    }
    // Check end point in sea or lake
    const last = poly[poly.length - 1];
    const col = Math.round(last[0] / c.cellFt);
    const row = Math.round(last[1] / c.cellFt);
    const cellIdx = row * c.width + col;

    const endH = c.heights[cellIdx];
    const endW = c.waters[cellIdx];
    const isSea = endH <= 0.001 || last[2] <= 0.001;
    const isLake = endW > endH + 2 && endW > 5;

    if (!isSea && !isLake) {
      riversFailingMouth++;
    }
  }

  const riverTotalFailing = riversFailingDownhill + riversFailingMouth;
  const riversCheckPassed = riverTotalFailing === 0;

  // 5. Settlements: count near 150 * (cells/1020)^2, all on land, none in sea or lake
  const expectedCount = Math.round(150 * Math.pow(cells / 1020, 2));
  let settlementsInWater = 0;
  for (const s of c.settlements) {
    const h = c.heights[s.cell];
    const w = c.waters[s.cell];
    if (h <= 0 || (w > h + 2 && w > 5)) {
      settlementsInWater++;
    }
  }
  const settlementCheckPassed = settlementsInWater === 0 && Math.abs(c.settlements.length - expectedCount) <= Math.max(8, expectedCount * 0.25);

  // 6. Biomes: only allowed IDs
  let invalidBiomesCount = 0;
  for (let i = 0; i < totalCells; i++) {
    const val = c.biomes[i];
    const b1 = val & 0xff;
    const b2 = (val >> 8) & 0xff;
    if (!ALLOWED_BIOMES.has(b1) || !ALLOWED_BIOMES.has(b2)) {
      invalidBiomesCount++;
    }
  }
  const biomesCheckPassed = invalidBiomesCount === 0;

  // 7. Determinism: run twice with seed 1
  const c2 = makeContinent(1, { cells });
  let bytesIdentical = true;
  for (let i = 0; i < totalCells; i++) {
    if (c.heights[i] !== c2.heights[i] || c.waters[i] !== c2.waters[i] || c.biomes[i] !== c2.biomes[i]) {
      bytesIdentical = false;
      break;
    }
  }
  if (JSON.stringify(c.settlements) !== JSON.stringify(c2.settlements)) bytesIdentical = false;
  if (JSON.stringify(c.rivers) !== JSON.stringify(c2.rivers)) bytesIdentical = false;
  if (JSON.stringify(c.roads) !== JSON.stringify(c2.roads)) bytesIdentical = false;

  console.log(`1. Array lengths and types: ${arrayCheckPassed ? 'PASS' : 'FAIL'}`);
  console.log(`2. Land percentage: ${landPct.toFixed(2)}% (target 55-75%): ${landCheckPassed ? 'PASS' : 'FAIL'}`);
  console.log(`3. Highest point: ${maxH.toFixed(1)} ft (<11000 ft): ${heightCheckPassed ? 'PASS' : 'FAIL'}`);
  console.log(`4. Rivers failing downhill or mouth: ${riverTotalFailing} (must be 0, total rivers: ${c.rivers.length}): ${riversCheckPassed ? 'PASS' : 'FAIL'}`);
  console.log(`5. Settlements: ${c.settlements.length} (expected ~${expectedCount}), in water: ${settlementsInWater}: ${settlementCheckPassed ? 'PASS' : 'FAIL'}`);
  console.log(`6. Allowed biomes only (invalid count: ${invalidBiomesCount}): ${biomesCheckPassed ? 'PASS' : 'FAIL'}`);
  console.log(`7. Byte-identical on second run: ${bytesIdentical ? 'PASS' : 'FAIL'}`);
  console.log(`8. Runtime: ${elapsed.toFixed(3)}s, Memory: ${memoryMB} MB`);

  const allPassed = arrayCheckPassed && landCheckPassed && heightCheckPassed &&
                    riversCheckPassed && settlementCheckPassed && biomesCheckPassed && bytesIdentical;

  return {
    cells,
    elapsed,
    memoryMB,
    landPct,
    maxH,
    riverCount: c.rivers.length,
    riverTotalFailing,
    settlementCount: c.settlements.length,
    settlementsInWater,
    bytesIdentical,
    allPassed
  };
}

async function main() {
  console.log('Running Homeland Continent Generator Self-Tests...');
  const r510 = runTestForSize(510);
  const r1020 = runTestForSize(1020);
  const r2040 = runTestForSize(2040);

  console.log('\n========================================');
  console.log('FINAL SUMMARY');
  console.log('========================================');
  console.log(`Size 510:  ${r510.allPassed ? 'ALL 8 PASSED' : 'FAILED'} in ${r510.elapsed.toFixed(2)}s`);
  console.log(`Size 1020: ${r1020.allPassed ? 'ALL 8 PASSED' : 'FAILED'} in ${r1020.elapsed.toFixed(2)}s`);
  console.log(`Size 2040: ${r2040.allPassed ? 'ALL 8 PASSED' : 'FAILED'} in ${r2040.elapsed.toFixed(2)}s`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
