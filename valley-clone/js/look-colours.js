// Colour editor: swaps style / season colours for the user's own palettes.
// The colour lists keep their length, so the village plan and its dice stay exactly the same.
export const COLOUR_PARTS = [
  { key: 'roof', label: 'Roofs', n: 3, def: ['#c95a3e', '#4f6f8a', '#d8a85c'] },
  { key: 'wall', label: 'Walls', n: 3, def: ['#fbf3e1', '#f3d7a8', '#e9b9a0'] },
  { key: 'tree', label: 'Trees', n: 3, def: ['#5fae45', '#7cc452', '#468f36'] },
  { key: 'ground', label: 'Ground', n: 1, def: ['#7fc04e'] },
  { key: 'water', label: 'Water (deep, shallow)', n: 2, def: ['#1f74b0', '#57d0cc'] },
];
const HEX = /^#[0-9a-f]{6}$/i;

export function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
// the palette for one part, or null when that part follows the style
export function partColours(look, key) {
  const c = look && look.colours && look.colours[key];
  return Array.isArray(c) && c.length && c.every(x => HEX.test(x)) ? c : null;
}
// repeat the palette over the original list, slightly lighter/darker each time round so houses still differ
const VARY = [1, 0.92, 1.08, 0.86, 1.13];
const spread = (pal, list) => list.map((_, i) => shadeHex(pal[i % pal.length], VARY[Math.floor(i / pal.length) % VARY.length]));

export function lookTheme(T, look) {
  const roof = partColours(look, 'roof'), wall = partColours(look, 'wall');
  if (!roof && !wall) return T;
  const t = { ...T, colors: { ...T.colors }, church: { ...T.church }, barn: { ...T.barn } };
  if (T.castle) t.castle = { ...T.castle };
  if (roof) {
    t.roofColors = Object.fromEntries(Object.entries(T.roofColors).map(([k, v]) => [k, spread(roof, v)]));
    t.church.roof = roof[1 % roof.length];
    if (t.castle) t.castle.roof = roof[1 % roof.length];
    if (T.millCap) t.millCap = shadeHex(roof[0], 0.8);
    if (T.barn && T.barn.roofs) t.barn.roofs = spread(roof, T.barn.roofs);
  }
  if (wall) {
    for (const k of ['plaster', 'timberFill', 'brick']) if (T.colors[k]) t.colors[k] = spread(wall, T.colors[k]);
    t.church.walls = wall[0];
    if (T.millWall) t.millWall = wall[0];
    if (T.barn && T.barn.walls) t.barn.walls = spread(wall, T.barn.walls);
  }
  return t;
}

export function lookSeason(SEAS, look) {
  const tree = partColours(look, 'tree'), ground = partColours(look, 'ground');
  if (!tree && !ground) return SEAS;
  const s = { ...SEAS };
  if (tree) { s.canopy = tree.slice(); s.leafCols = spread(tree, Array(6).fill(0)); }
  if (ground) {
    const g = ground[0];
    Object.assign(s, { grass: g, grass2: shadeHex(g, 1.1), grassDark: shadeHex(g, 0.82), forestFloor: shadeHex(g, 0.72) });
  }
  return s;
}

// null = the normal water colours
export function lookWater(look) {
  const w = partColours(look, 'water');
  return w ? { deep: w[0], shallow: w[1] || w[0] } : null;
}
