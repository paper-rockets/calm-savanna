// Deterministic global terrain, climate, and biome generator for endless world
import { makeNoise, makeRng, hash } from '../../rng.js';
import { formForSeed } from './biome-worlds.js';
import { BEACH_SAND } from '../coastal-colours.js';

const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const lin = hex => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.pow(v / 255, 2.2));
};

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Stylized palette colors in linear light
const PAL = {
  deepOcean: lin('#1f4d66'),
  shallowSea: lin('#3e8a9c'),
  beach: BEACH_SAND,
  grassFresh: lin('#72af42'),
  grassDark: lin('#48782a'),
  grassSunny: lin('#96c84c'),
  forestGreen: lin('#366a2e'),
  dryGrass: lin('#b2a85e'),
  swamp: lin('#4a5e38'),
  rockLight: lin('#a5a8a9'),
  rockDark: lin('#62686c'),
  snow: lin('#f5f8ff'),
  dirt: lin('#9a7848'),
  olive: lin('#8f9a44'),
  blueGreen: lin('#4a8a50'),
  straw: lin('#bfb06a'),
  rockUnderLight: lin('#90999b'),
  rockUnderDark: lin('#59666b'),
  moss: lin('#727b62'),
  wetSand: lin('#ded1b0'),
  pebble: lin('#a29a8a'),
  wrack: lin('#6a5f44'),
  bed: lin('#2e6c78'),
  seaPatch: lin('#144758'),
  cliff: lin('#e7d5b8'),
  cliffD: lin('#c9b895'),
  cliffStone: lin('#a1a5a7'),
  cliffStoneD: lin('#70777b'),
  rockGap: lin('#555d62')
};

export class MacroWorld {
  constructor(seed = 1) {
    this.seed = seed >>> 0;
    const s = this.seed;
    // Multi-scale noise fields
    this.nCont = makeNoise(s * 13 + 1);    // Large continental land/sea mask (~5 km)
    this.nIslands = makeNoise(s * 13 + 2); // Archipelago & island scatter (~1.8 km)
    this.nMountains = makeNoise(s * 13 + 3); // Mountain ridge chains (~1.2 km)
    this.nHills = makeNoise(s * 13 + 4);  // Rolling countryside & hills (~400 m)
    this.nFine = makeNoise(s * 13 + 5);   // Fine ground relief (~60 m)
    this.nTemp = makeNoise(s * 13 + 6);   // Regional temperature (~8 km)
    this.nMoist = makeNoise(s * 13 + 7);  // Regional moisture/rainfall (~7 km)
    this.nValleys = makeNoise(s * 13 + 8);// Valley drainage corridors (~1.5 km)
    this.nDetail = makeNoise(s * 13 + 9); // Micro detail (~15 m)
    this.nRelief = makeNoise(s * 13 + 10); // Which kind of land (plain / hills / ridges), ridge crests (~3 km, 700 m)
    this.nErode = makeNoise(s * 13 + 11);  // Hill shapes and gullies (~800 m down to 240 m)
    this.form = formForSeed(s);           // biome worlds: land shape + climate (biome-worlds.js)
  }

  // rounded boulders 0..1: high in the middle of each boulder, ~0 in the thin cracks between them (about 13 m across)
  boulder(x, z) {
    return sm(0.0, 0.32, Math.abs(this.nDetail.fbm(x / 13 - 13, z / 13 + 29, 2) + this.nFine.fbm(x / 4, z / 4, 1) * 0.04));
  }

  // Regional beaches, low rocky shelves and tall headlands. Noise is centred on zero:
  // the old positive-only thresholds classified almost every shore as a full cliff.
  coastRocky(x, z) {
    const a = this.nHills.fbm(x / 380 + 23, z / 380 - 61, 2) + this.nFine.fbm(x / 90 + 3, z / 90, 2) * 0.16;
    return 1 - sm(-0.14, 0.13, a);
  }

  coastCliff(x, z, rocky = this.coastRocky(x, z)) {
    return sm(0.48, 0.86, rocky) * sm(-0.20, 0.04, this.nValleys.fbm(x / 900 + 37, z / 900 - 12, 2));
  }

  coastWidth(x, z, rocky = this.coastRocky(x, z), cliff = this.coastCliff(x, z, rocky)) {
    return (170 * (1 - rocky) + 30 * rocky) * (1 - cliff) + (22 + this.nFine.fbm(x / 72 + 3, z / 72, 2) * 3) * cliff;
  }

  // How the land is shaped here, in regions a few km across: flat plain, rolling hills, or eroded ridges cut by gullies. Extra height in metres (>= 0), faded out within ~280 m of the coast
  // (d = metres inland, 1e4 when far from any coast). Each part is skipped when its weight is 0 (speed).
  terrainRelief(x, z, d) {
    const fade = sm(150, 800, d);
    if (fade <= 0) return 0;
    const a = this.nRelief.fbm(x / 3400 + 5, z / 3400 - 9, 2);
    const wHill = sm(-0.07, 0.07, a) * (1 - sm(0.13, 0.27, a));
    const wRough = sm(0.1, 0.26, a);
    if (wHill <= 0.002 && wRough <= 0.002) return 0;
    const mul = 0.25 + 0.75 * Math.min(1.6, this.form.hills);
    let r = 0;
    if (wHill > 0.002) {
      const hh = this.nErode.fbm(x / 800 + 3, z / 800 - 4, 3) * 0.5 + 0.5;
      r += wHill * hh * hh * 110;
    }
    if (wRough > 0.002) {
      // eroded ridges: warped crests with thin V gullies running down their sides
      const wx = x + this.nErode.fbm(x / 520 + 11, z / 520 - 2, 2) * 300, wz = z + this.nErode.fbm(x / 520 - 7, z / 520 + 19, 2) * 300;
      let ridge = Math.max(0, 1 - Math.abs(this.nRelief.fbm(wx / 1000 + 21, wz / 1000 - 33, 3)) * 2.0);
      ridge *= ridge;
      const cut = 1 - sm(0, 0.1, Math.abs(this.nErode.fbm(wx / 240 + 50, wz / 240 - 8, 3)));
      const rough = Math.max(0, ridge * 85 - cut * 10 * ridge);
      r += wRough * rough;
    }
    return r * mul * fade;
  }

  // Shared bare-rock rule: paint and tree placement agree on exposed faces.
  rockAt(x, z, h, slope, tint = this.nFine.fbm(x / 120, z / 120, 2) * 0.5 + 0.5) {
    const exposure = this.nRelief.n2(x / 750 + 17, z / 750 - 8) * 0.12;
    return Math.max(sm(0.55, 1.30, slope + exposure), sm(150, 300, h + exposure * 160 + tint * 25));
  }

  // Broad domain warping gives chains, broad islands and narrow peninsulas
  // different proportions. Coast-distance gradients query this SAME field.
  landField(x, z) {
    const wx = this.nRelief.n2(x / 5200 + 31, z / 5200 - 7) * 650;
    const wz = this.nValleys.n2(x / 6100 - 19, z / 6100 + 41) * 650;
    return this.nCont.fbm(x / 4600, z / 4600, 3) * 0.75
      + this.nIslands.fbm((x + wx) / 1600 + 17, (z + wz) / 1600 - 23, 2) * 0.35 * this.form.islands;
  }

  // The actual coast mask, also used to measure the support under a headland.
  coastMask(x, z, broadLand = this.landField(x, z)) {
    const F = this.form;
    let landMask = broadLand - 0.04 + F.land;
    const smoothMask = landMask;   // before the cove / point wobble (getBroadElevation: coast distance away from the shore)
    // small coves and points (about 150 m), so a coast is never one long smooth curve
    landMask += this.nDetail.fbm(x / 170 + 9, z / 170 - 4, 2) * 0.012;
    // rugged coast: ridged points and coves (about 70 m) plus rocky nubs (about 26 m), only near the water line
    const nearCoast = 1 - sm(0.0, 0.3, Math.abs(landMask));
    if (nearCoast > 0) {
      const ridge = 1 - Math.abs(this.nDetail.fbm(x / 70 + 101, z / 70 - 57, 2));
      const rough = (ridge - 0.7) * 0.05 + this.nFine.fbm(x / 26 + 7, z / 26 + 3, 2) * 0.014;
      // Tiny mask islands became one-vertex stone blades. Keep large coves,
      // but round the small rocky points within the immediate coastal band.
      const rounded = (1 - Math.abs(this.nDetail.fbm(x / 140 + 101, z / 140 - 57, 2)) - 0.7) * 0.022
        + this.nFine.fbm(x / 68 + 7, z / 68 + 3, 2) * 0.004;
      const roundK = (1 - sm(0.025, 0.07, Math.abs(landMask))) * sm(0.35, 0.75, this.coastRocky(x, z));
      landMask += (rough + (rounded - rough) * roundK) * nearCoast;
    }
    return { landMask, nearCoast, smoothMask };
  }

  // Pure mathematical broad elevation in metres at world coordinates (x, z)
  getBroadElevation(x, z) {
    // 1. Continent vs Sea mask: creates varied landmasses and wide open ocean channels
    // Positive = landmass, Negative = ocean
    const broadLand = this.landField(x, z), F = this.form;
    const { landMask, nearCoast, smoothMask } = this.coastMask(x, z, broadLand);
    const landT = sm(-0.08, 0.16, landMask); // 0 in ocean, 1 on land

    // 2. Mountains: ridged multi-octave noise along continental belts
    const mtnBelt = sm(0.08, 0.42, this.nMountains.fbm(x / 2800 + 41, z / 2800 - 19, 2)) * landT;
    const character = Math.max(0, Math.min(1, 0.5 + this.nRelief.n2(x / 4800 + 8, z / 4800 - 13) * 0.7));
    let sharpRidge = 0, mountainGain = 1;
    if (mtnBelt > 0.002 && F.mtn > 0) {
      const wx = x + this.nErode.n2(x / 1800 + 7, z / 1800 - 2) * 320;
      const wz = z + this.nErode.n2(x / 1800 - 17, z / 1800 + 23) * 320;
      const scale = 720 + character * 880;
      const ridgeNoise = Math.abs(this.nMountains.fbm(wx / scale, wz / (scale * 0.78), 3));
      // A narrow rounded cap removes the cusp which alternated high/low samples
      // along a grid-crossing crest. Outside this cap the mountain is unchanged.
      const roundedNoise = ridgeNoise < 0.06 ? ridgeNoise * ridgeNoise / 0.12 + 0.03 : ridgeNoise;
      const capDelta = roundedNoise - ridgeNoise;
      const crestNoise = capDelta > 1e-12 ? ridgeNoise + capDelta * sm(0.10, 0.30, mtnBelt) : ridgeNoise;
      const crest = Math.max(0, 1 - crestNoise * 1.45);
      // Rounded uplands blend into sharper folded ridges, with broad saddles
      // and off-centre shoulders rather than one repeated conical mountain.
      const shoulder = 0.5 + this.nRelief.fbm(wx / 1800 + 19, wz / 1800 - 31, 2) * 0.5;
      sharpRidge = Math.pow(crest, 1.7 + character * 2.0) * (0.65 + shoulder * 0.35);
      // Continuous erosion-style channels break up the broad mountain faces.
      // The ridge's own warped coordinates keep the cuts coherent across LODs;
      // their strength fades at the crest and foot instead of adding spikes.
      const flank = sm(0.08, 0.30, crest) * (1 - sm(0.80, 0.98, crest));
      const drainage = 1 - sm(0.025, 0.19, Math.abs(this.nErode.fbm(wx / 190 + 31, wz / 190 - 47, 2)));
      const tributary = 1 - sm(0.015, 0.11, Math.abs(this.nErode.n2(wx / 72 + 11, wz / 72 - 29)));
      sharpRidge *= 1 - flank * (drainage * 0.20 + tributary * 0.055) * (0.6 + character * 0.4);
      mountainGain = 0.72 + character * 0.75;
    }

    // 3. Rolling hills and valleys
    const hills = this.nHills.fbm(x / 320, z / 320, 3);
    const fine = this.nFine.fbm(x / 65, z / 65, 2);
    const micro = this.nDetail.n2(x / 14, z / 14) * 0.35;

    // 4. Natural valley carving: dips where valley noise aligns
    const valleyField = Math.abs(this.nValleys.fbm(x / 1400, z / 1400, 2));
    const valleyDip = sm(0.2, 0.0, valleyField) * 16 * landT;

    // 5. Elevation synthesis (in METRES, sea level = 0)
    // Distance to the water line in metres (+ land, - sea), from how fast the big land shapes change here.
    // Beaches, low rocky shelves and tall headlands use independent height and rock rules.
    let d = 1e4, rocky = 0, cliff = 0, gully = 0;
    if (nearCoast > 0) {
      const e = 25, L0 = broadLand;
      const reuse = this._mx === x && this._mz === z;   // a coastMask override may have measured this already (sandbox-land.js)
      const gx = reuse ? this._mgx : (this.landField(x + e, z) - L0) / e;
      const gz = reuse ? this._mgz : (this.landField(x, z + e) - L0) / e;
      const G = Math.max(Math.hypot(gx, gz), 1.5e-4);
      d = landMask / G;
      // (2026-11-15) The cove / point wobble (26-170 m noise) divided by the small land gradient swung d by up to
      // ~90 m within a few metres far inland (wherever the island is gently shaped, so most of it). Hills, the
      // island relief and the shore profile all follow d, so that swing became needles and walls. Away from the
      // water use the smooth outline; within ~60 m of it nothing changes, so the coastline itself stays put.
      const dSmooth = smoothMask / G, keep = 1 - sm(60, 220, Math.min(Math.abs(d), Math.abs(dSmooth)));
      d = dSmooth + (d - dSmooth) * keep;
      rocky = this.coastRocky(x, z);
      cliff = this.coastCliff(x, z, rocky);
      // A coarse continent gradient overestimated the thickness of tiny
      // coastal fingers. Limit their rise by the real mask around the point.
      const supportK = sm(0.35, 0.75, rocky) * (1 - sm(70, 120, d));
      if (landMask > 0 && supportK > 0) {
        const supportRadius = 24;
        const support = Math.max(0,
          landMask - this.coastMask(x + supportRadius, z).landMask,
          landMask - this.coastMask(x - supportRadius, z).landMask,
          landMask - this.coastMask(x, z + supportRadius).landMask,
          landMask - this.coastMask(x, z - supportRadius).landMask) / supportRadius;
        const thick = landMask / Math.max(Math.hypot(gx, gz), support, 1.5e-4);
        d += (thick - d) * supportK;
      }
      // Two scales of erosion: broad inlets and narrower gullies cut 12-15 m back
      // into the wall. Buttresses stand between them; the same distance drives paint
      // and tree exclusion, so vegetation follows the broken lip.
      const eNear = 1 - sm(22, 65, Math.abs(d));
      if (cliff > 0.001 && eNear > 0) {
        const broad = 1 - sm(0.035, 0.24, Math.abs(this.nFine.fbm(x / 110 + 5, z / 110 - 9, 2)));
        const narrow = 1 - sm(0.018, 0.12, Math.abs(this.nDetail.fbm(x / 64 - 17, z / 64 + 8, 2)));
        const buttress = sm(0.04, 0.24, this.nDetail.fbm(x / 60 + 12, z / 60 - 4, 2));
        gully = Math.max(broad, narrow * 0.65);
        d -= (broad * 8 + narrow * 1.5 - buttress * 1.5) * cliff * eNear;
      }
    }
    let h = 0;
    if (nearCoast > 0 ? d < 0 : landMask < 0) {
      // Ocean bathymetry: shallow continental shelves down to deep sea basins.
      // Near the coast the sea floor drops fast (rocky: ~14 m in 100 m; coves gentler), so the turquoise is a narrow band.
      const shelfDepth = Math.min(Math.max(0, -d) * (0.035 + 0.11 * rocky), 16);
      // Eroded gullies move the actual coast away from the broad mask. Using
      // the un-eroded mask here left a jump at the land/sea boundary.
      const deepDepth = Math.max(0, -landMask * 90);
      const depth = nearCoast > 0
        ? shelfDepth + (Math.max(deepDepth, shelfDepth) - shelfDepth) * sm(0.10, 0.30, Math.abs(landMask))
        : deepDepth;
      h = -Math.min(55, depth);
      // rocks standing in the shallows at the foot of rocky shores
      if (rocky > 0 && d > -35) {
        const b = this.nDetail.fbm(x / 8 + 33, z / 8 - 71, 2) + this.nFine.fbm(x / 21 - 9, z / 21 + 4, 2) * 0.5;
        // Submerged rubble only. Separate broad rock meshes make the exposed blocks;
        // lifting isolated height-grid samples produced the pointed cones.
        h = Math.min(-Math.min(0.15, -d * 0.03), h + Math.max(0, b - 0.18) * 5 * rocky * (1 - sm(3, 35, -d)));
      }
    } else {
      // Land elevation: rolling plains, plateaus, valleys, and mountain peaks
      const baseGround = 8 + landT * 18;
      const hillHeight = hills * (17 + character * 17) * F.hills;
      const mtnHeight = mtnBelt * mtnBelt * sharpRidge * 440 * F.mtn * mountainGain;
      const fineRelief = fine * 2.8 * sm(2, 20, baseGround + hillHeight);

      h = baseGround + hillHeight + mtnHeight + fineRelief + micro - valleyDip + this.terrainRelief(x, z, d + (1 - sm(0.0, 0.16, nearCoast)) * 10000);
      // Both branches meet at 0. Previously land started 8â€“40 metres above
      // the adjacent seabed, making every coast an artificial vertical wall.
      // Rocky stretches rise as a cliff within ~18 m (top 6-22 m, then the land keeps climbing);
      // sandy coves keep a gentle beach for ~200 m.
      // Broad curved foot and shoulder rather than a narrow stepped wall.
      // All detail levels sample this same profile, so no thin face is added.
      const faceW = this.coastWidth(x, z, rocky, cliff);
      const shore = sm(0, faceW, d);
      const cliffTop = 3 + 4 * rocky + cliff * (9 + 12 * (this.nFine.fbm(x / 140 - 31, z / 140 + 12, 2) * 0.5 + 0.5) - gully * 3) + Math.max(0, d) * (0.20 + 0.30 * cliff);
      const capK = sm(0.0, 0.15, nearCoast) * (1 - sm(60, 220, d));
      const top = Math.max(2, h) * (1 - capK) + Math.min(Math.max(2, h), cliffTop + (1 - rocky) * 80) * capK;
      h = d * 0.022 * (1 - shore) + top * shore;
      // scree fan at the mouth of each gully: loose stone piled at the foot of the wall
      if (gully > 0) h += gully * 1.0 * cliff * sm(0, 1.5, d) * (1 - sm(2, 10, d));
      // a few rounded rocks at the foot of the wall (the wall itself stays clean and straight-edged)
      if (rocky > 0 && d < 20) {
        const lump = this.boulder(x, z);
        h += (lump - 0.45) * 2.2 * rocky * sm(0, 3, d) * (1 - sm(8, 20, d));
      }
      // uneven beach: low humps and dips in the sand (strongest at the water line, gone by 6 m up)
      // Beach humps live above the waterline. Both elevation branches still meet at zero;
      // adding micro noise there made a discontinuous, saw-toothed land/sea edge.
      h += this.nDetail.fbm(x / 18 + 50, z / 18 - 30, 2) * 0.4 * sm(0.35, 1.5, h) * (1 - sm(3, 6, h));
    }

    this._cx = x; this._cz = z; this._cd = d; this._cr = rocky; this._cc = cliff;   // getSurface reuses the coast distance
    return h;
  }

  // where the top lip of a rocky wall is, in metres inland from the water line (varies by shore type): rock paint and
  // the forest edge both use it, so they meet on one clean line
  cliffLip(x, z) { return this.coastWidth(x, z) + 1.0; }

  // distance to the water line (+ land) and rockiness at a point; reuses the last height call when it was here
  coastAt(x, z) {
    if (this._cx !== x || this._cz !== z) this.getBroadElevation(x, z);
    return this._cd;
  }

  // Regional climate and biome properties at (x, z)
  getClimate(x, z, h) {
    if (h === undefined) h = this.getBroadElevation(x, z);
    const temp = Math.min(1, Math.max(0, this.nTemp.fbm(x / 8500, z / 8500, 2) * 0.5 + 0.5 + this.form.temp)); // 0 (cold) to 1 (warm)
    const moist = Math.min(1, Math.max(0, this.nMoist.fbm(x / 7200, z / 7200, 2) * 0.5 + 0.5 + this.form.moist)); // 0 (dry) to 1 (wet)

    // Altitude lapse rate: colder high in the mountains
    const altLapse = Math.min(1, Math.max(0, h / 360));
    const localTemp = Math.max(0, temp - altLapse * 0.65);

    // Biome classification
    let biomeId = 8; // grassland default
    let isOcean = h <= 0;
    let isAlpine = h > 180 || localTemp < 0.22;
    let isForest = moist > 0.52 && localTemp >= 0.3 && !isAlpine;
    let isJungle = localTemp > 0.62 && moist > 0.62 && !isAlpine;
    let isSwamp = h > 0.5 && h < 7 && moist > 0.65;
    let isSavanna = localTemp > 0.72 && moist < 0.45;
    let isTaiga = localTemp < 0.38 && moist > 0.4 && !isAlpine;

    if (isOcean) biomeId = 0;
    else if (h < 2.5) biomeId = 8; // beach / coastal meadow
    else if (isAlpine) biomeId = 4;
    else if (isTaiga) biomeId = 5;
    else if (isSwamp) biomeId = 14;
    else if (isJungle) biomeId = 13;
    else if (isForest) biomeId = 6;
    else if (isSavanna) biomeId = 12;
    else biomeId = 8;

    return { temp: localTemp, moist, biomeId, isOcean, isAlpine, isForest };
  }

  // Returns linear light [r, g, b, rockWeight, sandWeight]
  getSurface(x, z, h, slope, wet) {
    if (h === undefined) h = this.getBroadElevation(x, z);
    const climate = this.getClimate(x, z, h);
    const tint = this.nFine.fbm(x / 120, z / 120, 2) * 0.5 + 0.5;

    if (h <= 0) {
      // A sandy submerged shelf meets dry sand continuously at sea level.
      // The old teal surface extended ABOVE the sea and drew a hard sawtooth band.
      let c = mix(PAL.beach, PAL.deepOcean, sm(0.3, 18, -h));
      // dark weed and rock patches on the shallow sea floor, seen through the clear water
      const sh = (1 - sm(1.5, 9, -h)) * sm(0.15, 0.6, -h);
      if (sh > 0) {
        const pt = this.nDetail.fbm(x / 13 + 71, z / 13 - 29, 2) * 0.5 + 0.5 + this.nFine.fbm(x / 40 - 5, z / 40 + 19, 2) * 0.25;
        c = mix(c, PAL.seaPatch, sm(0.58, 0.72, pt) * sh * 0.85 * (this.seaPatchK ?? 1));   // seaPatchK: islands keep the shallows clean (sandbox-land.js)
      }
      // boulders carry on under the water at the foot of rocky shores
      if (h > -8) {
        const cd = this.coastAt(x, z), cr = this._cr;
        if (cr > 0 && cd > -25) {
          const lump = this.boulder(x, z), k = cr * (1 - sm(4, 25, -cd)) * sm(0.25, 0.6, lump) * (1 - sm(5.5, 8, -h));
          c = mix(c, mix(PAL.rockUnderDark, PAL.rockUnderLight, lump), k * 0.9 * (this.seaPatchK ?? 1));
        }
      }
      return { r: c[0], g: c[1], b: c[2], rock: 0, sand: 1.0, snow: 0, road: 0 };
    }

    // Sea floor and river/lake bed
    if (wet !== undefined && wet === wet) {
      return { r: PAL.bed[0], g: PAL.bed[1], b: PAL.bed[2], rock: 0, sand: 0.9, snow: 0, road: 0 };
    }

    // Beach sand band (0.4m to 3.2m elevation)
    const edge = this.nDetail.fbm(x / 22 + 5, z / 22 + 8, 2);          // ragged sand / grass edge
    let sandWeight = 1 - sm(0.6, 3.2, h + edge * 1.4);

    // Steep slope & high elevation rock
    let rockWeight = this.rockAt(x, z, h, slope, tint) * (1 - sandWeight);

    // Alpine snow
    const snowWeight = sm(270, 360, h + (tint - 0.5) * 50) * (1 - sm(0.75, 1.2, slope));

    // Vegetated land color based on climate
    let landCol;
    if (climate.biomeId === 13) { // tropical jungle
      landCol = mix(PAL.forestGreen, PAL.blueGreen, tint * 0.55);
    } else if (climate.biomeId === 6) { // temperate forest
      landCol = mix(PAL.forestGreen, PAL.grassDark, tint);
    } else if (climate.biomeId === 5) { // taiga
      landCol = mix(PAL.forestGreen, PAL.swamp, tint);
    } else if (climate.biomeId === 12) { // savanna
      landCol = mix(PAL.dryGrass, PAL.grassSunny, tint);
    } else if (climate.biomeId === 14) { // swamp
      landCol = mix(PAL.swamp, PAL.grassDark, tint);
    } else { // meadow / grassland
      landCol = mix(PAL.grassDark, PAL.grassFresh, tint);
      landCol = mix(landCol, PAL.grassSunny, tint * 0.6);
    }
    // never one flat green: big lush or olive areas (~1.5 km), dry straw patches (~300 m),
    // small mottling (~25 m) and a few worn bare-earth spots
    if (climate.biomeId !== 2) {
      const big = this.nHills.fbm(x / 1500 + 70, z / 1500 - 20, 2);
      landCol = big > 0 ? mix(landCol, PAL.olive, sm(0, 0.45, big) * 0.55) : mix(landCol, PAL.blueGreen, sm(0, -0.45, big) * 0.5);
      const dry = this.nValleys.fbm(x / 300 + 11, z / 300 + 5, 2);
      landCol = mix(landCol, PAL.straw, sm(0.15, 0.42, dry) * 0.5);
      const mott = 1 + this.nDetail.fbm(x / 25 - 7, z / 25 + 3, 2) * 0.16;
      landCol = [landCol[0] * mott, landCol[1] * mott, landCol[2] * mott];
      const worn = this.nDetail.fbm(x / 38 + 31, z / 38 - 17, 2);
      landCol = mix(landCol, PAL.dirt, sm(0.4, 0.5, worn) * 0.35);
    }

    // Mix rock, beach, snow
    let finalCol = landCol, sandCol, rockCol;
    // Near a beach, give the sand colour even where the weight is 0, so the ground shader can move the
    // sand edge per pixel (corners are 4-16 m apart). Same for rock below.
    if (sandWeight > 0.01 || h < 6) {
      // Pale, continuous sand like the approved beach reference. Wetness is
      // a gentle tide-edge tone; no baked weed, dirt or pebble blotches.
      const wetSand = (1 - sm(0.12, 0.65, h)) * 0.55;
      let sand = mix(PAL.beach, PAL.wetSand, wetSand);
      const grain = 1 + this.nFine.fbm(x / 55 + 13, z / 55 - 9, 2) * 0.012;
      sand = sand.map(c => c * grain);
      sandCol = sand;
      if (sandWeight > 0.01) finalCol = mix(finalCol, sand, sandWeight);
    }
    const groundCol = finalCol;
    if (rockWeight > 0.01 || slope > 0.15 || h > 100) {
      // Rock uses cool greys with only a restrained moss hint on lower, gentler slopes.
      const rv = this.nFine.fbm(x / 90 + 3, z / 90 - 6, 2) * 0.5 + 0.5;
      const patch = this.nDetail.fbm(x / 40 + 2, z / 40 - 11, 2) * 0.5 + 0.5;
      let rockTone = mix(PAL.rockLight, PAL.rockDark, (slope > 0.8 ? 0.55 : 0.15) + patch * 0.3);
      const fineStone = this.nDetail.fbm(x / 4.8 + 13, z / 4.8 - 17, 2) * 0.5 + 0.5;
      rockTone = rockTone.map(c => c * (0.94 + fineStone * 0.12));
      rockTone = mix(rockTone, PAL.moss, (1 - sm(0.7, 1.1, slope)) * (1 - sm(120, 220, h)) * (1 - rv) * 0.18);
      // Near-shore cliff faces keep their painted bedding, recoloured to the same grey stone.
      const seaCliff = (1 - sm(25, 45, h)) * this.coastRocky(x, z) * (1 - sm(60, 140, this.coastAt(x, z)));   // only near the water
      if (seaCliff > 0) rockTone = mix(rockTone, mix(PAL.rockLight, PAL.rockDark, sm(0.3, 0.8, patch)), seaCliff);
      rockCol = rockTone;
      if (rockWeight > 0.01) finalCol = mix(finalCol, rockTone, rockWeight);
    }
    // rocky coasts: the wall is pale limestone in layers (about 2 m) with thin dark cracks, a dark wet foot and
    // a bright lip; it ends exactly at the lip line that the forest also starts from (cliffLip)
    if (h < 40) {
      const cd = this.coastAt(x, z), cr = this._cr;
      if (cr > 0 && cd < 64) {
        const e = cd - this.cliffLip(x, z);
        const band0 = cr * (1 - sm(-3.0, 10.0, e));   // rock paint runs a little past the lip: no green smeared down the wall
        // shoreRockSlope (islands, sandbox-land.js): bare shore rock only where the ground is steep, not on flat shelves
        const band = band0 * (this.shoreRockSlope ? sm(this.shoreRockSlope[0], this.shoreRockSlope[1], slope) : 1);
        if (band > 0) {
          const face = this.nFine.fbm(x / 43 + 8, z / 43 - 3, 2) * 0.5 + 0.5;
          const lay = this.nDetail.fbm(x / 11 + 8, z / 11 - 3, 1) * 2.6;
          const st = 0.5 + 0.5 * Math.sin((h + lay) * (1.1 + face * 1.2));
          // Only a quiet bedding hint in the ground picture. The side-on shader
          // supplies broken joints; regular baked stripes made every wall identical.
          let rc = mix(mix(PAL.cliffStoneD, PAL.rockLight, 0.22), PAL.cliffStone, 0.60 + face * 0.25 + (st - 0.5) * 0.12);
          const crack = 1 - sm(0, 0.075, Math.abs(this.nFine.fbm(x / 2.6 + 11, z / 2.6 - 7, 1)));
          rc = mix(rc, PAL.rockGap, crack * 0.8);
          const foot = 0.7 + 0.3 * sm(0, 3, h), lip = 1 + 0.12 * sm(-2.5, -0.5, e) * (1 - sm(-0.5, 0.6, e));
          rc = [rc[0] * foot * lip, rc[1] * foot * lip, rc[2] * foot * lip];
          finalCol = mix(finalCol, rc, band);
          if (band >= rockWeight) rockCol = rc;
          rockWeight = Math.max(rockWeight, band); sandWeight *= 1 - band;
        }
      }
    }
    if (snowWeight > 0.01) {
      finalCol = mix(finalCol, PAL.snow, snowWeight);
    }

    return {
      r: finalCol[0],
      g: finalCol[1],
      b: finalCol[2],
      rock: rockWeight,
      sand: sandWeight,
      beach: sandWeight * (1 - rockWeight),
      snow: snowWeight,
      road: 0,
      rowC: 0,
      rowS: 0,
      rowK: 0,
      kind: climate.biomeId,
      landCol, groundCol, sandCol, rockCol
    };
  }
}
