// Which harbour-tool building stands on each v3 plot.
// v3 style (theme) -> building family; v3 building kind -> a list of matching harbour types for that family.
// Both checked looks of every type (seeds 4217 and 77) can be picked, so a village gets variety.
import { makeRng, hash } from '../rng.js';

export const SEEDS = [4217, 77];

const FAMILY_OF_THEME = {
  meadow: 'classic', storybook: 'classic', alpine: 'classic', nordic: 'classic', dutch: 'classic', candy: 'classic', cotswold: 'classic',
  seaside: 'harbour', mediterranean: 'cyprus', greek: 'greek', japan: 'japanese', savanna: 'savanna', desert: 'savanna', jungle: 'savanna',
};
export function familyFor(themeKey, type) {
  const f = FAMILY_OF_THEME[themeKey] || 'classic';
  return f === 'classic' && type === 'fishing' ? 'harbour' : f;
}

// role -> harbour types. A role a family has no type for falls back to the classic list.
const MIX = {
  cottage:    ['cottage', 'seasidehouse', 'porchhouse', 'stephouse'],
  house:      ['house', 'seasidehouse', 'cottage', 'porchhouse', 'galleryhouse', 'plankloft', 'tallhouse', 'towerhouse'],
  townhouse:  ['house', 'tallhouse', 'towerhouse', 'stephouse', 'seasidehouse'],
  farmhouse:  ['cottage', 'house', 'netloft', 'porchhouse'],
  shop:       ['shopfront', 'apothecary', 'workshop', 'smithy', 'roundcafe'],
  inn:        ['inn', 'tavern'],
  hall:       ['harbourmaster'],
  bakery:     ['bakery'],
  school:     ['house', 'seasidehouse'],
  church:     ['chapel'],
  chapel:     ['chapel'],
  barn:       ['barn', 'netloft'],
  shed:       ['shed', 'plankloft'],
  windmill:   ['windmill'],
  watermill:  ['watermill'],
  tower:      ['lighthouse', 'ruinedtower'],
  lighthouse: ['lighthouse'],
  castle:     ['ruinedtower', 'ruinedchapel', 'ruinedwall'],
  markethall: ['marketstallhall', 'fishmarket'],
  ruins:      ['ruinedtower', 'ruinedchapel', 'ruinedwall'],
};
const POOLS = {
  classic: MIX,
  harbour: MIX,
  cyprus: {
    cottage: ['roofterrace', 'stonebalcony', 'lacehouse'], house: ['stonebalcony', 'courtyardhouse', 'verandahouse', 'kioskhouse', 'lacehouse'],
    townhouse: ['kioskhouse', 'stonebalcony', 'loggiahouse'], farmhouse: ['courtyardhouse', 'stablehouse'], shop: ['potteryshop', 'kafeneio'],
    inn: ['kafeneio', 'loggiahouse'], hall: ['loggiahouse', 'monasterygate'], bakery: ['ovenhouse'], school: ['villageschool'],
    church: ['domechurch'], chapel: ['smallchapel'], barn: ['storehouse', 'stablehouse'], shed: ['storehouse', 'fountainhouse', 'archwell'],
    watermill: ['stonemill'], windmill: ['cycladicmill'], markethall: ['olivemill'],
  },
  greek: {
    cottage: ['cubehouse', 'terracecube', 'fisherhouse'], house: ['stairbalcony', 'terracecube', 'cascadehouse', 'cubehouse'],
    townhouse: ['stairbalcony', 'terracecube', 'cubehouse'], farmhouse: ['cascadehouse', 'fisherhouse', 'winecellar'], shop: ['awningshop', 'bluekiosk'],
    inn: ['vinetaverna'], hall: ['neomansion'], bakery: ['pinkbakery'], school: ['islandschool'], church: ['domechapel', 'tieredbelfry'], chapel: ['domechapel'],
    barn: ['winecellar', 'boatgarage'], shed: ['kilnworkshop', 'cisternhouse', 'boatgarage'], windmill: ['cycladicmill'], watermill: ['stonemill'],
    tower: ['manitower', 'dovecote', 'tieredbelfry'], markethall: ['vinetaverna'],
  },
  savanna: {
    cottage: ['roundhut', 'rooftophouse'], house: ['mudhouse', 'paintedhouse', 'twinhut', 'coralhouse'], townhouse: ['coralhouse', 'rooftophouse', 'paintedhouse'],
    farmhouse: ['twinhut', 'stiltlodge', 'colonialhouse'], shop: ['dukashop', 'canopystall', 'forgeshed'], inn: ['colonialhouse', 'stiltlodge'], hall: ['colonialhouse'],
    bakery: ['clayoven'], school: ['tinschool'], church: ['mosque'], chapel: ['mosque'], barn: ['cattleshed', 'granary'], shed: ['granary', 'kraal', 'forgeshed'],
    tower: ['watertower', 'lookout'], markethall: ['pavilion', 'canopystall'],
  },
  japanese: {
    cottage: ['fishhut', 'kura', 'machiya'], house: ['machiya', 'bamboohouse', 'gassho'], townhouse: ['machiya'], farmhouse: ['gassho'],
    shop: ['noodleshop', 'yatai'], inn: ['ryokan', 'teahouse'], hall: ['shrinehall', 'sento'], bakery: ['noodleshop'], school: ['shrinehall'],
    church: ['shrinehall', 'templegate'], chapel: ['toriishrine', 'bellpavilion'], barn: ['ricestore', 'kura'], shed: ['kura', 'ricestore', 'wellhouse'],
    windmill: ['ricemill'], watermill: ['ricemill'], tower: ['pagoda', 'firelookout'], castle: ['castlekeep'], markethall: ['sento', 'yatai'],
  },
};
const ROLE_OF_KIND = { house: 'house', cottage: 'cottage', townhouse: 'townhouse', farmhouse: 'farmhouse', inn: 'inn', hall: 'hall' };
function roleFor(b) {
  if ((b.kind === 'house' || b.kind === 'townhouse') && b.shop) return 'shop';
  return ROLE_OF_KIND[b.kind] || b.kind;
}
export function poolFor(family, b) {
  const role = roleFor(b);
  return POOLS[family]?.[role] || POOLS.classic[role] || POOLS[family]?.house || POOLS.classic.house;
}

// The main body of a type: its own wall size when the recipe reports one, else its box minus the yard around it.
export function bodyOf(info) {
  const bw = info.max[0] - info.min[0], bd = info.max[2] - info.min[2];
  return { w: info.width || Math.max(2, bw - 2.6), d: info.depth || Math.max(2, bd - 2.6), cz: (info.min[2] + info.max[2]) / 2 };
}
export const SCALE_MIN = 0.85, SCALE_MAX = 1.15;

// Best-fitting type + look for this plot (a little dice so neighbours differ); stable for the same village seed.
// used = looks already picked in this village (key -> count): each use makes that look less likely again.
export const REPEAT_COST = 0.12;
export function pickVariant(levels, family, b, villageSeed, used = null) {
  const rng = makeRng(hash(villageSeed, 'cozy-pick', b.id));
  let best = null;
  for (const kind of poolFor(family, b)) for (const seed of SEEDS) {
    const key = `${kind}-${seed}`, info = levels[key];
    if (!info) continue;
    const body = bodyOf(info);
    const need = Math.min(b.w / (info.max[0] - info.min[0]), b.d / (info.max[2] - info.min[2]));
    const score = Math.abs(Math.log(Math.max(SCALE_MIN, Math.min(SCALE_MAX, need)) / need)) + rng() * 0.3 + (used?.get(key) || 0) * REPEAT_COST;
    if (!best || score < best.score) best = { key, info, body, need, score };
  }
  if (!best) return null;
  if (used) used.set(best.key, (used.get(best.key) || 0) + 1);
  const scale = Math.min(SCALE_MAX, best.need); // Never enlarge a model beyond its reserved plot.
  return { key: best.key, info: best.info, scale, body: best.body };
}
