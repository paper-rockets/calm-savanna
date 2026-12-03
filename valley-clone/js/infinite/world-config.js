// Configuration constants for the endless procedural world
export const CHUNK = 256;             // metres per chunk side
export const REGION_SIZE = 2048;       // metres per region side (8x8 chunks)
export const REGION_CHUNKS = 8;        // chunks per region side
export const SEA_LEVEL = 0;           // sea elevation in metres

export const MODES = {
  ENDLESS: 'endless',
  HOMELAND: 'homeland',
  MINE: 'mine',
  GEMINI: 'gemini'
};

// Settlement size categories across the spectrum
export const SETTLEMENT_SPECTRUM = {
  LONE_HOUSE: { key: 'cottage', label: 'Lone House', minN: 1, maxN: 1, weight: 12 },
  LONE_FARM: { key: 'farm', label: 'Lone Farm', minN: 1, maxN: 2, weight: 25 },
  TINY_CLUSTER: { key: 'cluster', label: 'Tiny Cottage Cluster', minN: 3, maxN: 5, weight: 15 },
  HAMLET: { key: 'hamlet', label: 'Very Small Hamlet', minN: 6, maxN: 12, weight: 20 },
  SMALL_VILLAGE: { key: 'small', label: 'Small Village', minN: 13, maxN: 24, weight: 20 },
  MEDIUM_VILLAGE: { key: 'medium', label: 'Medium Village', minN: 25, maxN: 45, weight: 15 },
  TOWN: { key: 'town', label: 'Town', minN: 46, maxN: 75, weight: 5 }
};
