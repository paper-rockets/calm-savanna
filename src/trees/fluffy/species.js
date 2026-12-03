// species.js - the list of tree types and the triangle limits. Data only.
//
// Triangle limit per tree for each detail level (near, middle, far, horizon).
// The horizon level (LOD 3) is made from the far level in js/horizon-level.js.
export const BUDGET = [1960, 490, 98, 14];
// Detail levels as the app counts them (owner, 2026-11-12: LOD 0 and the middle level looked the same, "make something
// in between, like 1000 tris"): 0 near, 1 between (new), 2 middle, 3 far, 4 horizon. The builders still count their own
// way (BUDGET above: near, middle, far, horizon); LEVEL_KIND says which builder level each app level uses.
// Only the model trees (Oak, Birch, Silver Birch, Maple, Beech/Elm, Sapling) have their own "between" shape; every other
// species draws its near shape there (LEVEL_SAME), so it looks and costs exactly as before.
export const LEVELS = 5;
export const LEVEL_BUDGET = [1960, 1040, 490, 98, 14];
export const LEVEL_KIND = [0, 0, 1, 2, 3];

// How uneven trees are when nothing else is said (0 = tidy, 1 = wild).
export const DEFAULT_VARIATION = 0.7;

// shape = how the tree is put together (see js/shapes.js):
//   round  one main ball of leaves with smaller balls around it (oak, beech, sapling, willow)
//   stack  overlapping balls making one tall pointed column (cypress, poplar)
//   tiers  flat, drooping layers around the trunk (no species uses it now; Pine/Fir deleted 2026-11-11)
//   fork   thin stems, each with one oval crown made of a few balls (not used at the moment)
//   model  a hand-made model: the birch model for Birch, Silver Birch, and (with brown bark, no birch marks,
//          wider crowns: wide) Oak, Beech/Elm, Autumn Maple, Sapling (owner, 2026-11-11)
//   bush   balls sitting on the ground (bush, shrub)
//   built  shapes made by another file that registers with treegen.js: 'valley' = the Valley Oak (js/valley-oak.js),
//          the new close tree with its MED and FAR versions (owner 2026-11-12); Oak colours and leaf picture
//   glbPalm the owner's palm model drawn as it is (js/glb-palm.js, owner 2026-11-11; the old built palm was deleted)
// lean = how far the top may sit off the middle, as a part of the height (0.05 is about 3 degrees).
// hue = how far the leaf colour may turn (0.4 is about 23 degrees on the colour wheel),
// sat = how washed-out or rich, bright = how dark or light. Each tree picks its own values.
// warm: true = leaves that are not green, so they never get the "yellowing tree" colour turn.
// bark: 0 = plain, 1 = birch (white with dark marks). leaf = which leaf picture (see js/leaf-textures.js).
const T = (hue, sat, bright) => ({ hue, sat, bright });
export const SPECIES = {
    'Oak':          { shape: 'model', model: 'birch', height: [5.0, 8.0], wide: 1.35, lean: 0.06, trunkR: 0.30, card: 0.90, leaf: 'birch', ...T(0.22, [0.75, 1.0], [0.80, 1.10]) },
    'Cypress':      { shape: 'stack', leafyCore: true, height: [4.8, 8.4], blobs: [4, 6], baseR: [0.10, 0.16], tier: [1.25, 1.50], taper: [0.55, 0.80], baseY: [0.04, 0.12], lean: 0.02, lump: [0.04, 0.10], trunkR: 0.20, card: 0.70, ...T(0.18, [0.75, 1.0], [0.80, 1.10]) },
    'Autumn Maple': { shape: 'model', model: 'birch', height: [5.0, 7.6], wide: 1.2, lean: 0.06, trunkR: 0.30, card: 0.90, leaf: 'birch', warm: true, ...T(0.10, [0.80, 1.0], [0.85, 1.08]) },
    'Bush':         { shape: 'bush',  height: [1.0, 2.2], blobs: [4, 6], squash: [0.65, 0.90], spread: [0.80, 1.25], lean: 0, lump: [0.08, 0.22], trunkR: 0, card: 0.50, noAge: true, ...T(0.22, [0.75, 1.0], [0.80, 1.10]) },

    // The two birches use the hand-made birch model (assets/birch-model.glb, see js/model-tree.js).
    // bark 2 = the white bark and black marks come from the model. slim = narrower crown.
    'Birch':        { shape: 'model', model: 'birch', height: [5.5, 8.0], lean: 0.04, trunkR: 0.15, card: 0.70, leaf: 'birch', bark: 2, ...T(0.18, [0.75, 1.0], [0.85, 1.10]) },
    'Silver Birch/Aspen': { shape: 'model', model: 'birch', height: [7.0, 10.0], slim: 0.72, lean: 0.03, trunkR: 0.13, card: 0.60, leaf: 'birch', bark: 2, ...T(0.18, [0.75, 1.0], [0.88, 1.12]) },
    'Poplar':       { shape: 'stack', height: [8.5, 12.5], blobs: [5, 7], baseR: [0.065, 0.09], tier: [1.30, 1.55], taper: [0.60, 0.85], baseY: [0.08, 0.14], lean: 0.02, lump: [0.04, 0.10], trunkR: 0.16, card: 0.60, ...T(0.16, [0.75, 1.0], [0.82, 1.10]) },
    'Beech/Elm':    { shape: 'model', model: 'birch', height: [6.5, 9.5], wide: 1.5, lean: 0.05, trunkR: 0.36, card: 1.00, leaf: 'birch', ...T(0.20, [0.75, 1.0], [0.80, 1.08]) },
    'Palm':         { shape: 'glbPalm', height: [5.0, 8.5], lean: 0, trunkR: 0.16, card: 1.00, leaf: 'palm', sourceColor: true, noAge: true, ...T(0.14, [0.75, 1.0], [0.85, 1.10]) },
    'Shrub':        { shape: 'bush',  height: [0.6, 1.3], blobs: [3, 5], squash: [0.60, 0.85], spread: [0.85, 1.35], lean: 0, lump: [0.10, 0.24], trunkR: 0, card: 0.40, noAge: true, ...T(0.22, [0.75, 1.0], [0.80, 1.10]) },
    'Valley Oak':   { built: 'valley', height: [5.0, 8.0], lean: 0, card: 0.90, leaf: 'birch', noAge: true, ...T(0.22, [0.75, 1.0], [0.80, 1.10]) },
    'Sapling':      { shape: 'model', model: 'birch', height: [1.8, 3.2], wide: 0.9, lean: 0.06, trunkR: 0.10, card: 0.45, leaf: 'birch', noAge: true, ...T(0.20, [0.75, 1.0], [0.88, 1.12]) }
};
// The ghibli-trees pine models (js/ghibli-models.js; the cartoon trees are left out on purpose), cut down to low triangle counts by tools/bake-ghibli-models.py.
// Only Pine C6 is kept (owner, 2026-11-10). gleaf 'card' = leaf cards with the model's own leaf picture;
// gleaf 'solid' = leaves with no picture; sourceColor = the picture also gives the colour.
export const GHIBLI_MODELS = {
    'Spruce 6': { h: [3.0, 12.0], gleaf: 'card', glbPine: true }     // (Forest Pine from the stylized pack was tried and deleted by the owner, 2026-11-11)
};
for (const [name, g] of Object.entries(GHIBLI_MODELS)) SPECIES[name] = {
    shape: 'gmodel', gmodel: name, height: g.h, leaf: g.gleaf === 'card' ? 'gm:' + name : undefined,
    gleaf: g.gleaf || 'solid', glbPine: !!g.glbPine, sourceColor: !!g.sourceColor, lean: 0, card: 1, noAge: true, ...T(0.16, [0.80, 1.05], [0.82, 1.12])   // wider tree-to-tree colour spread (was 0.09, [0.90, 1.0], [0.92, 1.08]; owner, 2026-11-11)
};
export const SPECIES_NAMES = Object.keys(SPECIES);

// "Random Mix": these species are special (not green, or odd shapes), so they show up far less often.
export const RARE_IN_MIX = ['Autumn Maple', 'Palm'];
export const RANDOM_MIX = SPECIES_NAMES.filter(name => !SPECIES[name].gmodel).map(name => [name, RARE_IN_MIX.includes(name) ? 0.2 : 1]);
