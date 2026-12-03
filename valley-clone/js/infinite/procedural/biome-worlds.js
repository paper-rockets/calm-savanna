// Each Terrain biome is its own world: a fixed seed (so the same biome always gives the same map)
// and a land shape + climate. The shape travels inside the seed, so every worker that builds
// the land from the seed (chunks, horizon, far, plans) gets the same shape without extra messages.
//   land     : more (+) or less (-) land than sea
//   islands  : how much the coast breaks into islands
//   mtn      : mountain height      hills : rolling hill height
//   temp     : warmer (+) / colder (-)      moist : wetter (+) / drier (-)
export const AUTO_SEED = 108858;
const FORMS = {
  meadow:        { land: 0.10, islands: 1.0, mtn: 0.40, hills: 1.0, temp: 0.00, moist: 0.00 },
  seaside:       { land: -0.06, islands: 1.3, mtn: 0.50, hills: 0.9, temp: 0.05, moist: 0.00 },
  storybook:     { land: 0.10, islands: 0.8, mtn: 0.60, hills: 1.5, temp: 0.00, moist: 0.20 },
  alpine:        { land: 0.22, islands: 0.6, mtn: 2.30, hills: 1.6, temp: -0.30, moist: 0.05 },
  mediterranean: { land: -0.05, islands: 1.2, mtn: 0.90, hills: 1.2, temp: 0.22, moist: -0.22 },
  nordic:        { land: -0.10, islands: 1.5, mtn: 1.70, hills: 1.3, temp: -0.38, moist: 0.20 },
  dutch:         { land: 0.28, islands: 0.5, mtn: 0.00, hills: 0.20, temp: 0.00, moist: 0.10 },
  candy:         { land: 0.10, islands: 1.0, mtn: 0.30, hills: 1.3, temp: 0.05, moist: 0.05 },
  japan:         { land: 0.00, islands: 1.2, mtn: 1.50, hills: 1.7, temp: 0.05, moist: 0.25 },
  greek:         { land: -0.26, islands: 1.8, mtn: 0.80, hills: 1.1, temp: 0.25, moist: -0.25 },
  desert:        { land: 0.28, islands: 0.6, mtn: 0.50, hills: 0.70, temp: 0.45, moist: -0.55 },
  cotswold:      { land: 0.20, islands: 0.7, mtn: 0.20, hills: 1.35, temp: -0.02, moist: 0.05 },
  savanna:       { land: 0.22, islands: 0.7, mtn: 0.30, hills: 0.60, temp: 0.38, moist: -0.30 },
  jungle:        { land: 0.02, islands: 1.1, mtn: 0.90, hills: 1.4, temp: 0.38, moist: 0.42 },
};
export const BIOME_WORLDS = Object.fromEntries(Object.entries(FORMS).map(([key, form], i) => [key, { seed: 710003 + i * 1009, form }]));
const BY_SEED = new Map(Object.values(BIOME_WORLDS).map(w => [w.seed, w.form]));
export const DEFAULT_FORM = { land: 0, islands: 1, mtn: 1, hills: 1, temp: 0, moist: 0 };
export const formForSeed = seed => BY_SEED.get(seed >>> 0) || DEFAULT_FORM;
export const seedForBiome = key => BIOME_WORLDS[key]?.seed ?? AUTO_SEED;
