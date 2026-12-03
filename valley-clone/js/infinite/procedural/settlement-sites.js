// Procedural settlement site generator for varied sizes and shapes in the endless world
import { makeRng, hash } from '../../rng.js';
import { lakeEdgeDist } from './watersheds.js';
import { SETTLEMENT_SPECTRUM } from '../world-config.js';
import { extentFor } from '../village-plan.js';

const PREFIXES = [
  'Ash', 'Alder', 'Bram', 'Black', 'Broad', 'Cold', 'Cliff', 'Copper', 'Dov', 'Dun',
  'Elm', 'Fair', 'Fern', 'Fox', 'Glen', 'Green', 'Grey', 'Hart', 'High', 'Holm',
  'Honey', 'Ivy', 'Kirk', 'Lark', 'Low', 'Mill', 'Moss', 'Nether', 'Oak', 'Old',
  'Owl', 'Penny', 'Pine', 'Raven', 'Red', 'Rose', 'Rye', 'Sandy', 'Silver', 'Stoke',
  'Stone', 'Thorn', 'Well', 'West', 'White', 'Willow', 'Wind', 'Wood', 'Wren', 'Yew'
];

const SUFFIXES = [
  'borough', 'bourne', 'bridge', 'brook', 'bury', 'by', 'caster', 'combe', 'dale', 'den',
  'field', 'ford', 'garth', 'gate', 'grove', 'ham', 'haven', 'head', 'hill', 'holt',
  'hurst', 'lea', 'leigh', 'low', 'mere', 'minster', 'moor', 'mouth', 'ness', 'pool',
  'stead', 'stone', 'stow', 'thorpe', 'thwaite', 'ton', 'vale', 'water', 'wick', 'wold', 'worth'
];

function generateSettlementName(rng, kind) {
  const p = PREFIXES[rng.int(0, PREFIXES.length - 1)];
  const s = SUFFIXES[rng.int(0, SUFFIXES.length - 1)];
  if (kind === 'farm') return `${p} Farm`;
  if (kind === 'cottage') return `${p} Cottage`;
  if (kind === 'cluster') return `${p} Cottages`;
  return `${p}${s.toLowerCase()}`;
}

export class SettlementSiteGenerator {
  constructor(macroWorld, watershedSystem, seed = 1) {
    this.macro = macroWorld;
    this.hydro = watershedSystem;
    this.seed = seed >>> 0;
  }

  // One possible village spot: dry, not too high, not on a lake or river, not steep, not near another
  // village of this region. coastal = sea within 80 m.
  _candidate(cx, cz, hydrology, sites) {
    const ch = this.macro.getBroadElevation(cx, cz);
    // Dry land check
    if (ch <= 0.8) return null; // water
    if (ch > 160) return null;  // too high / mountainous
    if (hydrology && ((hydrology.nearLakes || hydrology.lakes).some(lk => lakeEdgeDist(lk, cx, cz) < 35) ||
      hydrology.rivers.some(line => line.some(p => Math.hypot(cx - p.x, cz - p.z) < p.hw + 30)))) return null;

    // Sample roughness
    let minH = Infinity, maxH = -Infinity;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const h = this.macro.getBroadElevation(cx + Math.cos(ang) * 45, cz + Math.sin(ang) * 45);
      minH = Math.min(minH, h);
      maxH = Math.max(maxH, h);
    }

    const slope = maxH - minH;
    if (slope > 14) return null; // too steep

    // Distance to existing sites in this region
    const tooClose = sites.some(s => Math.hypot(s.x - cx, s.z - cz) < 380);
    if (tooClose) return null;

    // Check if coastal (water within 40-120m)
    let coastal = false;
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const wh = this.macro.getBroadElevation(cx + Math.cos(ang) * 80, cz + Math.sin(ang) * 80);
      if (wh <= 0.2) { coastal = true; break; }
    }

    return { x: cx, z: cz, h: ch, slope, coastal };
  }

  generateRegionSettlements(rx, rz, regionSize = 2048, hydrology = null) {
    const rng = makeRng(hash(this.seed, 'towns', rx, rz));
    const x0 = rx * regionSize;
    const z0 = rz * regionSize;

    const sites = [];
    const fishRng = makeRng(hash(this.seed, 'fishing', rx, rz));
    // Between 1 and 3 settlements per 2048m region
    const count = rng.int(1, 3);

    for (let i = 0; i < count; i++) {
      // Find candidate flat location
      let bestX = 0, bestZ = 0, bestScore = -Infinity, bestH = 0;
      let isCoast = false;

      const candidates = [];
      for (let attempt = 0; attempt < 25; attempt++) {
        const c = this._candidate(x0 + rng.range(200, regionSize - 200), z0 + rng.range(200, regionSize - 200), hydrology, sites);
        if (!c) continue;
        const { x: cx, z: cz, h: ch, slope, coastal } = c;

        const score = (100 - slope * 4) + (ch > 4 && ch < 45 ? 20 : 0);
        candidates.push({x:cx,z:cz,h:ch,coastal,score});
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
          bestZ = cz;
          bestH = ch;
          isCoast = coastal;
        }
      }

      // About a quarter of the regions that touch the sea get a fishing village: search the shore band on purpose
      // (random spots rarely land within 80 m of the water, so fishing villages were very rare).
      let forceFish = false;
      if (i === 0 && fishRng.chance(0.25)) {
        for (let attempt = 0; attempt < 90; attempt++) {
          const c = this._candidate(x0 + fishRng.range(200, regionSize - 200), z0 + fishRng.range(200, regionSize - 200), hydrology, sites);
          if (!c || !c.coastal || c.h < 2) continue;
          candidates.push({ x: c.x, z: c.z, h: c.h, coastal: true, score: (100 - c.slope * 4) + (c.h > 4 && c.h < 45 ? 20 : 0) });
          forceFish = true;
        }
        if (forceFish) bestScore = Math.max(bestScore, 0);
      }

      if (bestScore === -Infinity) continue;

      // Pick settlement category from spectrum
      const roll = rng.int(1, 100);
      let cat = SETTLEMENT_SPECTRUM.SMALL_VILLAGE;
      let tier = 'small';
      let size = 18;
      let E = 85;

      if (forceFish || (isCoast && rng.chance(0.35))) {
        // Coastal Fishing Village!
        tier = 'fishing';
        cat = { key: 'fishing', label: 'Coastal Fishing Village' };
        size = rng.int(10, 24);
        E = 75;
      } else if (roll <= 12) {
        cat = SETTLEMENT_SPECTRUM.LONE_HOUSE;
        tier = 'cottage'; size = 1;
      } else if (roll <= 30) {
        // Lone Farm (1 house + barn/yard)
        cat = SETTLEMENT_SPECTRUM.LONE_FARM;
        tier = 'farm';
        size = 1;
        E = 42;
      } else if (roll <= 45) {
        // Tiny Cottage Cluster (2-5 cottages)
        cat = SETTLEMENT_SPECTRUM.TINY_CLUSTER;
        tier = 'cluster';
        size = rng.int(3, 5);
        E = 52;
      } else if (roll <= 60) {
        // Very Small Hamlet (6-12)
        cat = SETTLEMENT_SPECTRUM.HAMLET;
        tier = 'hamlet';
        size = rng.int(6, 12);
        E = 68;
      } else if (roll <= 80) {
        // Small Village (13-24)
        cat = SETTLEMENT_SPECTRUM.SMALL_VILLAGE;
        tier = 'small';
        size = rng.int(13, 24);
        E = 85;
      } else if (roll <= 95) {
        // Medium Village (25-45)
        cat = SETTLEMENT_SPECTRUM.MEDIUM_VILLAGE;
        tier = 'medium';
        size = rng.int(25, 42);
        E = 110;
      } else {
        // Town (46-75, rare)
        cat = SETTLEMENT_SPECTRUM.TOWN;
        tier = 'town';
        size = rng.int(48, 70);
        E = 145;
      }

      // Determine village morphology type
      let type = 'street';
      if (tier === 'fishing') type = 'fishing';
      else if (tier === 'farm') type = 'farm';
      else if (tier === 'cluster' || tier === 'cottage') type = 'cluster';
      else if (tier === 'hamlet') type = 'hamlet';
      else if (tier === 'town') type = rng.chance(0.6) ? 'market' : 'crossroads';
      else if (tier === 'medium') type = rng.chance(0.5) ? 'green' : 'street';
      else type = rng.chance(0.4) ? 'crossroads' : 'street';

      E = extentFor(size, type);
      let fit = null;
      for(const c of candidates.sort((a,b)=>b.score-a.score)){
        if(tier==='fishing' && (!c.coastal || c.h < 2))continue;   // by the sea, but its middle up off the sand (roads out of it stayed on the beach)
        let lo=c.h,hi=c.h;
        for(let dz=-E*.6;dz<=E*.61;dz+=E*.3)for(let dx=-E*.6;dx<=E*.61;dx+=E*.3){const h=this.macro.getBroadElevation(c.x+dx,c.z+dz);lo=Math.min(lo,h);hi=Math.max(hi,h);}
        if(hi-lo>24)continue;
        fit=c;break;
      }
      if(!fit)continue;
      bestX=fit.x;bestZ=fit.z;bestH=fit.h;isCoast=fit.coastal;

      // Pick theme
      const biome = this.macro.getClimate(bestX, bestZ, bestH).biomeId;
      let theme = 'cotswold';
      if (isCoast || tier === 'fishing') theme = 'seaside';
      else if (biome === 12) theme = 'savanna';
      else if (biome === 13) theme = 'jungle';
      else if (bestH > 80) theme = 'alpine';
      else if (tier === 'farm') theme = 'meadow';
      else theme = rng.pick(['cotswold', 'meadow', 'storybook', 'dutch']);

      const name = generateSettlementName(rng, tier);
      const detail = `${cat.label} · ${theme} style`;

      // Ground, planner, clipping, and worker tree exclusion must share a size.
      E = extentFor(size, type);

      sites.push({
        id: `town_inf_${rx}_${rz}_${i}`,
        x: bestX,
        z: bestZ,
        H: Math.max(2.5, bestH),
        size,
        tier,
        type,
        theme,
        E,
        Eplan: E,
        name,
        detail,
        coastal: isCoast,
        seed: hash(this.seed, 'spec', rx, rz, i) % 99999,
        roadAngles: []
      });
    }

    return sites;
  }
}
