// Which of the 10 tree kinds a village style uses in the open country, from the style's own forest mix.
// kinds: 0 oak 1 birch 2 pine 3 palm 4 acacia 5 bush 6 fruit 7 dark broadleaf 8 cypress 9 cloud pine
import { PACK_KIND_BY_KEY, PACK_TREE_KINDS } from '../savanna-tree-data.js';
import { THEMES } from '../themes.js';

const KIND = { ...PACK_KIND_BY_KEY, round: 0, oak: 0, willow: 0, birch: 1, poplar: 1, cone: 2, jpine: 9, cypress: 8, palm: 3, umbrella: 4, bush: 5, bamboo: 5, fruit: 6, blossom: 6, lemon: 6, olive: 6 };

const GROUP = { greek: 1, mediterranean: 1, desert: 2, japan: 3, savanna: 1, jungle: 3 };   // crop sets in landuse.js: dry, oasis, rice paddies

export function styleLand(key) {
  const t = THEMES[key];
  if (!t) return null;
  return { trees: styleTreeSet(key), grass: t.ground && t.ground.grass, group: GROUP[key] ?? null, forestness: key === 'savanna' ? 0.12 : key === 'desert' ? 0.04 : key === 'jungle' ? 0.95 : null };
}

export function styleTreeSet(key) {
  const f = THEMES[key] && THEMES[key].trees && THEMES[key].trees.forest;
  if (!f) return null;
  const w = new Array(PACK_TREE_KINDS).fill(0);
  for (const n in f) w[KIND[n] ?? 0] += f[n];
  const tot = w.reduce((a, b) => a + b, 0);
  return w.map((v, k) => [k, v / tot]).filter(e => e[1] > 0);
}
