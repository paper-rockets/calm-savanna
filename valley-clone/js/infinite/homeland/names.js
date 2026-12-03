// English-sounding town name and atmospheric flavor generator.
// Guarantees zero duplicate names across the entire continent.

import { makeRng } from './fast-noise.js';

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

const MODIFIERS = [
  'Great', 'Little', 'Upper', 'Lower', 'High', 'Old', 'New', "King's", "Bishop's"
];

const DETAILS = {
  port: [
    'a breezy harbor town with white sails and weathered quays',
    'a busy merchant port nestled inside a deep sheltered bay',
    'a seaside haven where trading sloops unload cargo at dusk',
    'a coastal roadstead guarded by a weathered sea-wall'
  ],
  fishing: [
    'a fishing village tucked beneath chalk sea-cliffs',
    'a quiet cove of cobbled stone cottages and drying nets',
    'a tranquil fishing hamlet smelling of sea-salt and woodsmoke',
    'a cluster of boat-sheds along a pebble strand'
  ],
  river: [
    'a riverside village where arched stone bridges span the water',
    'a quiet hamlet shaded by weeping willows along the riverbank',
    'a river crossing town with watermills and wooden footpaths',
    'a calm settlement perched beside a slow-flowing river curve'
  ],
  market: [
    'a bustling market town with a cobbled central square',
    'a lively trading crossroads of farmers, craftsfolk, and merchants',
    'a prosperous market hub surrounded by neat stone walls',
    'an open market borough filled with cloth banners and timber inns'
  ],
  farming: [
    'a peaceful farming village surrounded by golden wheat fields',
    'a cozy cluster of thatched cottages, hayricks, and apple orchards',
    'a quiet agricultural hamlet surrounded by tidy stone walls',
    'a sunlit farming village in a gentle green hollow'
  ],
  lumber: [
    'a foresters’ village nestled deep among ancient broadleaf woods',
    'a timber hamlet smelling of freshly sawn pine and woodchips',
    'a woodcutters’ outpost beside a tranquil woodland clearing',
    'a woodland village surrounded by tall oaks and mossy trails'
  ],
  mining: [
    'a hillside quarry settlement tucked beneath craggy rock bluffs',
    'a stone-carvers’ village perched on the upper mountain flanks',
    'a rugged mining camp surrounded by slate heaps and ironworks',
    'an upland settlement hollowed into the grey mountain shoulders'
  ],
  fortress: [
    'a fortified stronghold guarding the northern mountain pass',
    'a hillside redoubt with sturdy bastions overlooking the valley',
    'a walled citadel standing watch along the borderlands',
    'a stone fortress town crowned by a weathered keep'
  ],
  herding: [
    'a pastoral hamlet surrounded by rolling sheep meadows and drystone walls',
    'a sunny upland village of shepherds and gentle clover pastures',
    'a tranquil herders’ camp on the wide southern grasslands',
    'a breezy village of green grazing commons and stone barns'
  ]
};

export function makeNameGenerator(seed) {
  const rng = makeRng(seed * 47 + 101);
  const usedNames = new Set();

  function nextName(kind, tier, isCoastal) {
    for (let attempt = 0; attempt < 500; attempt++) {
      let p = rng.pick(PREFIXES);
      let s = rng.pick(SUFFIXES);

      // Tailor suffixes for coastal or river sites when appropriate
      if (isCoastal && rng.chance(0.35)) {
        s = rng.pick(['haven', 'mouth', 'ness', 'port', 'cove', 'quay']);
      } else if (kind === 'river' && rng.chance(0.35)) {
        s = rng.pick(['ford', 'bridge', 'brook', 'water', 'mere']);
      }

      let name = p + s;
      if (rng.chance(0.12) || (tier === 'city' && rng.chance(0.25))) {
        name = rng.pick(MODIFIERS) + ' ' + name;
      }

      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }

    // Fallback if thousands generated
    const fallback = 'Settlement ' + (usedNames.size + 1);
    usedNames.add(fallback);
    return fallback;
  }

  function getDetail(kind) {
    const list = DETAILS[kind] || DETAILS.farming;
    return rng.pick(list);
  }

  return { nextName, getDetail };
}
