// Main entry point for the procedural homeland continent generator.
// Clean-room, deterministic storybook styled world.
// Exports makeContinent(seed, { cells = 1020 } = {}).

import { generateHeights } from './heights.js';
import { generateWater } from './water.js';
import { generateBiomes } from './biomes.js';
import { generateSettlements } from './settlements.js';
import { generateRoads } from './roads.js';

export const CELL_FT = 6193;

export function makeContinent(seed = 1, { cells = 1020 } = {}) {
  const width = cells;
  const height = cells;
  const s = (seed >>> 0) || 1;

  // 1. Generate base heightmap (elevation in feet, peaks < 10,000 ft)
  const heights = generateHeights(s, width, height);

  // 2. Place lakes, carve hollow basins, and generate downhill rivers
  const { waters, rivers } = generateWater(s, width, height, heights);

  // 3. Classify and pack biomes (ocean, lake, alpine, taiga, temperate forest, grassland, steppe, savanna, swamp)
  const biomes = generateBiomes(s, width, height, heights, waters);

  // 4. Place settlements on flat dry land
  const settlements = generateSettlements(s, width, height, heights, waters, biomes, rivers);

  // 5. Connect settlements with contoured roads
  const roads = generateRoads(s, width, height, heights, waters, settlements);

  return {
    width,
    height,
    cellFt: CELL_FT,
    heights,
    waters,
    biomes,
    rivers,
    roads,
    settlements,
    coasts: null,
    pois: [],
    biomeSeed: 0
  };
}
