// What covers the land at any point: forest, meadow, farm fields, river banks, road sides, or a town.
// One rule for the whole continent, read from the Homeland biome map, so the 3D always matches the map:
//   forest biomes (taiga, temperate forest, rainforest, jungle) = woods with clearings,
//   grassland / steppe / savanna = open meadow with copses and lone trees,
//   around every town = a ring of fields (hedges, fences, walls), bigger in open country than in forest,
//   deserts, ice, high mountains = bare.
// Pure maths (no three.js), so the background workers use exactly the same rules as the page.
import { SAVANNA_MIX, SAVANNA_KIND_BY_KEY } from '../savanna-tree-data.js';
import { makeNoise, hash } from '../rng.js';

export const KIND = { BARE: 0, MEADOW: 1, FOREST: 2, FIELD: 3, VERGE: 4, BANK: 5, TOWN: 6, BORDER: 7 };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.pow(v / 255, 2.2)); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const h01 = (...v) => hash(...v) / 4294967296;

// biome numbers (Homeland): 0 ocean 1 lake 2 ice 3 tundra 4 alpine 5 taiga 6 temperate forest
// 7 temperate rainforest 8 grassland 9 steppe 10 cold desert 11 hot desert 12 savanna 13 jungle 14 swamp 15 volcanic 16 salt flat
const FORESTNESS = [0, 0, 0, 0.05, 0.25, 0.9, 0.88, 0.92, 0.1, 0.05, 0, 0, 0.12, 0.95, 0.45, 0, 0];
// meadow grass per biome (screen colours; the summer grass of the village generator for green country,
// so a village's own ground and the land around it are the same green)
const GRASS = ['#a6b35e', '#a6b35e', '#eef4f8', '#a3ad7c', '#98a275', '#7aa46b', '#88ad68', '#739c65', '#a6b35e', '#aeb865', '#c4b48a', '#e2c690', '#c4b65a', '#65945a', '#78945e', '#5d5650', '#ece8dc'].map(lin);
const FLOOR = ['#526f43', '#526f43', '#dfe8ee', '#7d8a5c', '#76805a', '#4f7448', '#526f43', '#497044', '#526f43', '#7a8a46', '#a09070', '#c0a070', '#8e8a40', '#3f7040', '#526e43', '#4a4440', '#d8d2c0'].map(lin);
// which trees grow where: [kind, weight] — kinds: 0 oak 1 birch 2 pine 3 palm 4 acacia 5 bush 6 fruit 7 dark broadleaf
const TREES = [
  [[0, 1]], [[0, 1]], [[2, 1]], [[5, 0.6], [2, 0.4]], [[2, 1]], [[2, 0.85], [1, 0.15]], [[0, 0.55], [1, 0.2], [2, 0.25]],
  [[7, 0.6], [0, 0.2], [2, 0.2]], [[0, 0.7], [1, 0.15], [5, 0.15]], [[5, 0.6], [0, 0.4]], [[5, 1]], [[3, 1]], SAVANNA_MIX,
  [
    [SAVANNA_KIND_BY_KEY.jungleBroad, 0.43], [SAVANNA_KIND_BY_KEY.jungleEmergent, 0.17],
    [SAVANNA_KIND_BY_KEY.stranglerFig, 0.30],
    [SAVANNA_KIND_BY_KEY.banana, 0.07], [SAVANNA_KIND_BY_KEY.fern, 0.03],
  ], [[7, 0.6], [5, 0.4]], [[5, 1]], [[5, 1]],
];
// farm groups: how big the field ring is around a town (times its size) and what is grown there
const GROUP_OF = [0, 0, 4, 4, 4, 4, 0, 0, 0, 1, 1, 2, 1, 3, 5, 1, 2];
const FARM_R = [3.3, 2.6, 1.5, 2.0, 1.8, 1.6];
export const CROPS = {
  wheat: { c: '#dcb54e', rows: 0.32 }, barley: { c: '#d6cc7a', rows: 0.28 }, plowed: { c: '#7c5438', rows: 0.6 },
  pasture: { c: '#8ec258', rows: 0, sheep: true }, hay: { c: '#a8cc62', rows: 0.12 }, greens: { c: '#5f9e3c', rows: 0.55 },
  rapeseed: { c: '#e6d548', rows: 0.2 }, orchard: { c: '#86b850', rows: 0, orchard: 6 }, copse: { c: '#4f8a36', rows: 0, copse: true },
  millet: { c: '#c99a4a', rows: 0.35 }, dryplowed: { c: '#a07850', rows: 0.55 }, drypasture: { c: '#b4b866', rows: 0, sheep: true },
  sunflower: { c: '#d9b22a', rows: 0.45 }, olives: { c: '#a8a860', rows: 0, orchard: 6 }, dates: { c: '#c8b070', rows: 0, orchard: 3 },
  rice: { c: '#86cc5a', rows: 0.4 }, bananas: { c: '#6aa848', rows: 0, orchard: 7 }, redplowed: { c: '#9a5a3a', rows: 0.55 },
  lavender: { c: '#9a86c8', rows: 0.7 },
};
for (const k in CROPS) { CROPS[k].name = k; CROPS[k].lin = lin(CROPS[k].c); }
const CROP_SETS = [
  { wheat: 3, barley: 2, plowed: 2, pasture: 3, hay: 1.5, greens: 1, rapeseed: 1, orchard: 0.8, copse: 0.5 },
  { wheat: 3, millet: 1.5, dryplowed: 2, drypasture: 3, sunflower: 1.5, olives: 1, lavender: 0.5 },
  { dates: 2, greens: 2, dryplowed: 1, drypasture: 1 },
  { rice: 3, greens: 2, bananas: 1.5, redplowed: 1, pasture: 1 },
  { pasture: 4, barley: 2, plowed: 1.5, hay: 2, copse: 0.5 },
  { pasture: 2, rice: 1, hay: 2 },
];
const DRY = lin('#b4b45e');
const pickW =(set, r) => { let t = 0; for (const k in set) t += set[k]; let x = r * t; for (const k in set) { x -= set[k]; if (x <= 0) return CROPS[k]; } return CROPS[Object.keys(set)[0]]; };
export const EDGE = { HEDGE: 0, FENCE: 1, WALL: 2, NONE: 3 };

// ctx: { seed, biomeAt(x, z, out) -> out = [b1, b2, blend], seaDist(x, z) -> metres to the open sea, towns: { near(x, z) -> stamps }, roads, rivers, lakeAt(x, z) }
export function makeLandUse(ctx) {
  const n1 = makeNoise(ctx.seed * 13 + 1), n2 = makeNoise(ctx.seed * 13 + 2), n3 = makeNoise(ctx.seed * 13 + 3), n4 = makeNoise(ctx.seed * 13 + 4);
  // menu sliders: forest = how much of the open land is deep woods (0..1), fields = fields per house
  const tune = { forest: 0.5, fields: 1.6, density: 1 };
  const info = new Map();                                     // per town: field grid angle, parcel size, field ring radius
  const bio = [8, 8, 0];
  function townInfo(p) {
    let I = info.get(p.id);
    if (!I) {
      ctx.biomeAt(p.x, p.z, bio);
      const g = GROUP_OF[bio[0]] ?? 0, sd = hash(Math.round(p.x), Math.round(p.z), 'fields');
      const open = 1 - FORESTNESS[bio[0]] * 0.35;
      I = { seed: sd, group: g, ang: h01(sd, 1) * Math.PI, pw: 26 + h01(sd, 2) * 20, pd: 44 + h01(sd, 3) * 34,
        farmR: p.E * FARM_R[g] * open * (p.farm ?? 1), core: p.E * 0.55 };
      if (p.n != null) {
        // fields to match the houses: a farm works about 9 fields, every other house about tune.fields.
        // The ring (outside the village edge) is just big enough to hold that many parcels.
        const want = (p.t === 'farm' ? 9 : p.n * tune.fields) * (FARM_R[g] / 3.3) * open * (p.farm ?? 1);
        const inner = p.E * 0.7, area = want * I.pw * I.pd;
        I.farmR = Math.min(p.E * 3.6, Math.sqrt(area / Math.PI + inner * inner));
      }
      info.set(p.id, I);
      if(info.size>128)info.delete(info.keys().next().value);
    }
    return I;
  }
  // the field ring is not a circle: it bulges and dents by direction (no straight or round edges in nature)
  const wobble = (I, dx, dz, d) => 1 + 0.16 * n2.n2(dx / (d || 1) * 1.3 + (I.seed % 97), dz / (d || 1) * 1.3);
  const U = { kind: 0, crop: null, edge: 3, edgeD: 99, rowC: 0, rowS: 0, rowK: 0, trees: 0, treeSet: 8, b1: 8, b2: 8, blend: 0, F: 0,
    town: null, I: null, pu: 0, pv: 0, snapX: 0, snapZ: 0, river: null };

  // a field parcel is in only when no river or lake touches it (checked once per parcel: centre, 4 sides, 4 corners)
  const dryParcel = new Map();
  function parcelDry(p, I, i, j, uc, vc, ca, sa) {
    if (!ctx.nearWater) return true;
    const key = p.id + ',' + i + ',' + j;
    let ok = dryParcel.get(key);
    if (ok === undefined) {
      ok = true;
      for (const [a, b] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
        const u = uc + a * I.pw, v = vc + b * I.pd;
        if (ctx.nearWater(p.x + u * ca - v * sa, p.z + u * sa + v * ca, 4)) { ok = false; break; }
      }
      dryParcel.set(key, ok);
      if(dryParcel.size>4096)dryParcel.delete(dryParcel.keys().next().value);
    }
    return ok;
  }

  // loose boulders inland: clusters (about 60 m across) with a thin scatter between, more on slopes
  function inlandRocks(x, z, slope) {
    const k = n1.fbm(x / 70 + 101, z / 70 - 9, 2);
    return (k > 0.3 ? 1 / 260 : 1 / 6000) * (1 + Math.min(slope, 0.5) * 6);
  }

  // everything at one point. h = ground height, slope = steepness (rise / run)
  function at(x, z, h, slope) {
    // wobbly biome edges at three sizes (700 m bays, 160 m tongues, 70 m frays): a forest edge is never one long smooth curve
    const wx = n3.fbm(x / 700 + 3, z / 700, 2) * 420 + n3.n2(x / 160, z / 160 + 5) * 90 + n3.n2(x / 70, z / 70) * 22;
    const wz = n3.fbm(z / 700 - 6, x / 700, 2) * 420 + n3.n2(z / 160 + 2, x / 160) * 90 + n3.n2(z / 70 + 9, x / 70) * 22;
    ctx.biomeAt(x + wx, z + wz, bio);
    const b1 = bio[0], b2 = bio[1], bl = bio[2];
    U.b1 = b1; U.b2 = b2; U.blend = bl; U.crop = null; U.edge = EDGE.NONE; U.edgeD = 99; U.rowK = 0; U.town = null; U.I = null; U.river = null; U.rocks = 0;
    U.treeSet = b1;
    const F = styleForestness ?? (FORESTNESS[b1] * (1 - bl * 0.5) + FORESTNESS[b2] * bl * 0.5);
    U.F = F;
    // ---- water edges and roads come first
    const rv = ctx.rivers && ctx.rivers.near(x, z);
    if (rv) {
      const hw = rv.a.hw + (rv.b.hw - rv.a.hw) * rv.t, u = rv.d / hw;
      U.river = u;
      if (u < 1.6) { U.kind = KIND.BANK; U.trees = 0; return U; }
    }
    const rd = ctx.roads && ctx.roads.near(x, z);
    const rw = rd ? (rd.a ? rd.a.w : (rd.w || 4)) : 0;
    if (rd && rd.d < rw * 0.5 + 2.2) { U.kind = KIND.VERGE; U.trees = 0; return U; }
    const exposed = ctx.rockAt ? ctx.rockAt(x, z, h, slope) > 0.62 : false;
    const bare = exposed || h > 300 || slope > 0.95 || h < 0.6;
    let shoreTreeK = 1;   // trees fade in over ~28 m behind the bare strip at the water
    // ---- the shore: beach then dune meadow; fields and woods keep back from the sea (wobbly, never a straight line)
    const sd = ctx.seaDist ? ctx.seaDist(x, z) : 1e9;
    // rocky headland: metres inland of the wall's top lip (negative = on the wall, 1e9 = no cliff coast here).
    // No trees on exposed rock; forest thickens gradually behind the shared rock lip.
    const cl = ctx.cliffDist ? ctx.cliffDist(x, z) : 1e9;
    if (cl < 1e8) {
      // Dedicated coastal meshes own the wall foot. Loose stones stay on topsoil behind the lip.
      const rkc = n1.fbm(x / 45 + 17, z / 45 - 3, 2);
      if (cl < 0) { U.kind = KIND.BARE; U.trees = 0; U.rocks = 0; U.treeSet = 4; return U; }
      shoreTreeK = sm(6, 22, cl) * (0.65 + 0.35 * sm(22, 80, cl));
      U.rocks = cl < 30 ? (rkc > 0.1 ? 1 / 150 : 1 / 900) : 0;
    }
    const shoreW = 55 + n3.fbm(x / 120, z / 120 + 4, 2) * 30;
    if (cl > 1e8 && sd < shoreW && h < 14 && !bare) {
      const near = ctx.towns.near(x, z);
      let inCore = false;
      if (near) for (const p of near) if (Math.hypot(x - p.x, z - p.z) < townInfo(p).core) inCore = true;
      if (!inCore) {
        // rocks and boulders along the shore, in clusters (rocky stretches) with a few loose ones between
        const rk = n1.fbm(x / 45 + 17, z / 45 - 3, 2);
        U.rocks = sd < shoreW * 0.7 ? (rk > 0.08 ? 1 / 120 : 1 / 900) : 0;
        // only the strip at the water stays bare; behind it the woods / meadow rules below run and fade in
        // (coast pictures: forest reaches right down to the rock band)
        const bareW = 12 + n3.fbm(x / 60 + 9, z / 60 - 4, 2) * 6;
        if (sd < bareW) { U.kind = KIND.MEADOW; U.trees = 0; return U; }
        shoreTreeK = sm(bareW, bareW + 28, sd);
      }
    }
    // ---- towns and their fields
    let best = 9, bp = null, bI = null;
    const near = ctx.towns.near(x, z);
    if (near) for (const p of near) {
      const I = townInfo(p), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      const r = d / (I.farmR * wobble(I, dx, dz, d));
      if (r < best) { best = r; bp = p; bI = I; }
    }
    if (bp) {
      const dx = x - bp.x, dz = z - bp.z, d = Math.hypot(dx, dz);
      if (d < bI.core) { U.kind = KIND.TOWN; U.town = bp; U.I = bI; U.trees = 0; return U; }
      if (best < 1.12 && !bare && slope < 0.3) {
        const ca = Math.cos(bI.ang), sa = Math.sin(bI.ang);
        const u = dx * ca + dz * sa, v = -dx * sa + dz * ca;
        const i = Math.floor(u / bI.pw), off = h01(bI.seed, i, 7) * bI.pd, j = Math.floor((v + off) / bI.pd);
        const uc = (i + 0.5) * bI.pw, vc = (j + 0.5) * bI.pd - off;
        const dc = Math.hypot(uc, vc);
        // whole parcels only: a field is in or out, so the ring has a stepped field-shaped edge, not a circle
        const pcx = bp.x + uc * ca - vc * sa, pcz = bp.z + uc * sa + vc * ca;          // parcel centre in the world
        const farSea = !ctx.seaDist || ctx.seaDist(pcx, pcz) > 70 + Math.max(bI.pw, bI.pd) * 0.6;
        if (farSea && parcelDry(bp, bI, i, j, uc, vc, ca, sa) && dc <bI.farmR * wobble(bI, uc * ca - vc * sa, uc * sa + vc * ca, dc) && dc > bp.E * 0.7) {
          const ph = hash(bI.seed, i, j);
          const crop = pickW(CROP_SETS[styleGroup >= 0 ? styleGroup : bI.group], (ph & 0xffff) / 65536);
          const fu = u - i * bI.pw, fv = v + off - j * bI.pd;
          const eu = Math.min(fu, bI.pw - fu), ev = Math.min(fv, bI.pd - fv);
          U.edgeD = Math.min(eu, ev);
          const er = (ph >>> 16) & 15;
          U.edge = bI.group === 4 ? (er < 5 ? EDGE.WALL : er < 10 ? EDGE.FENCE : er < 15 ? EDGE.HEDGE : EDGE.NONE)
            : (er < 8 ? EDGE.HEDGE : er < 12 ? EDGE.FENCE : er < 15 ? EDGE.WALL : EDGE.NONE);
          // nearest point on the field edge (hedge trees stand on it)
          if (eu < ev) { const su = fu < bI.pw / 2 ? i * bI.pw : (i + 1) * bI.pw; U.snapX = bp.x + su * ca - v * sa; U.snapZ = bp.z + su * sa + v * ca; }
          else { const sv = (fv < bI.pd / 2 ? j * bI.pd : (j + 1) * bI.pd) - off; U.snapX = bp.x + u * ca - sv * sa; U.snapZ = bp.z + u * sa + sv * ca; }
          U.pu = fu; U.pv = fv;
          U.crop = crop; U.town = bp; U.I = bI;
          const rowAng = bI.ang + ((ph >>> 20) & 1 ? Math.PI / 2 : 0);
          U.rowC = Math.cos(2 * rowAng); U.rowS = Math.sin(2 * rowAng);
          if (U.edgeD < 1.3) { U.kind = KIND.BORDER; U.trees = 0; return U; }
          U.kind = KIND.FIELD;
          U.rowK = crop.rows * sm(1.3, 3, U.edgeD);
          U.trees = crop.copse ? 1 / 55 : 0;
          if (crop.copse) U.treeSet = b1;
          return U;
        }
      }
    }
    if (bare) { U.kind = KIND.BARE; U.trees = exposed || h > 300 || h < 0.6 ? 0 : (b1 === 4 || b1 === 5) && slope < 0.6 ? 1 / 400 : 0; U.treeSet = 4; return U; }
    // ---- forest or meadow, from the map's biome
    const clear = n1.fbm(x / 160, z / 160, 3);
    // deep woods: big wobbly blocks of forest (about a kilometre) even in open country, more with the slider
    const woods = sm(0, 0.18, n4.fbm(x / 900 + 13, z / 900 - 5, 3) + (tune.forest - 0.5) * 0.5);
    const fz = F + (n2.fbm(x / 90 + 5, z / 90, 2)) * 0.35 + n2.fbm(x / 380 - 8, z / 380 + 2, 2) * 0.4 - (clear > 0.32 ? 0.6 : 0) + woods * 0.9 + (tune.forest - 0.5) * 0.4;
    if (fz > 0.5) {
      U.kind = KIND.FOREST;
      if (!U.rocks) U.rocks = inlandRocks(x, z, slope);
      U.trees = (1 / 52) * sm(0.5, 0.62, fz);
      if (h > 240) U.trees *= 1 - sm(240, 290, h);
      U.trees *= shoreTreeK;
      return U;
    }
    U.kind = KIND.MEADOW;
    if (!U.rocks) U.rocks = inlandRocks(x, z, slope);
    // copses and lone trees in open country (more where the biome is half wooded)
    const copse = n1.fbm(x / 65 + 31, z / 65, 2);
    U.trees = copse > 0.2 ? (1 / 60) * (0.45 + F) : (1 / 1800) * (0.5 + F * 4);
    if (rv && U.river < 4.5) U.trees = Math.max(U.trees, 1 / 160);     // trees line the rivers
    if (h > 240) U.trees *= 1 - sm(240, 290, h);
    U.trees *= shoreTreeK;
    return U;
  }

  // the ground colour for a point already looked at (linear light)
  const tmp = [0, 0, 0];
  function colour(x, z, h, slope) {
    let g = mix(GRASS[U.b1], GRASS[U.b2], U.blend * 0.5);
    if (styleGrass && !KEEP_COLOUR.has(U.b1)) g = mix(g, styleGrass, 0.7);
    // meadows are never one flat green: lush and dark hollows, sunny light patches, dry hay-coloured stretches
    const v = n2.fbm(x / 140, z / 140, 2) * 0.5 + 0.5, v2 = n1.n2(x / 32, z / 32), dry = sm(0.15, 0.55, n3.fbm(x / 380 + 7, z / 380, 2));
    let c = mix([g[0] * 1.14, g[1] * 1.08, g[2] * 1.02], [g[0] * 0.74, g[1] * 0.84, g[2] * 0.78], v * 0.85);
    c = mix(c, DRY, dry * 0.45);
    c = [c[0] * (1 + v2 * 0.07), c[1] * (1 + v2 * 0.05), c[2] * (1 + v2 * 0.04)];
    switch (U.kind) {
      case KIND.FOREST: c = mix(FLOOR[U.b1], FLOOR[U.b2], U.blend * 0.5); break;
      case KIND.FIELD: {
        const k = (hash(U.I.seed, Math.floor(U.pu), 3) & 255) / 255 * 0.08;
        c = U.crop.lin.map(q => q * (0.96 + k)); break;
      }
      case KIND.BORDER: c = U.edge === EDGE.HEDGE ? mix(c, FLOOR[U.b1], 0.7) : U.edge === EDGE.WALL ? mix(c, lin('#9a968a'), 0.45) : mix(c, lin('#6f9a45'), 0.4); break;
      case KIND.VERGE: c = mix(c, [c[0] * 1.08, c[1] * 1.06, c[2]], 0.6); break;
      case KIND.BANK: c = mix(c, [c[0] * 0.9, c[1] * 1.02, c[2] * 0.95], 0.6); break;
      case KIND.TOWN: {
        // seen from afar a town is a patch of roofs and streets (the real village replaces it up close)
        const cs = 9, bx = Math.floor(x / cs), bz = Math.floor(z / cs), r = (hash(bx, bz, 11) & 255) / 255;
        const lane = Math.min(x / cs - bx, z / cs - bz) < 0.22;
        c = lane ? lin('#c9b48c') : r < 0.45 ? lin(['#b0553c', '#9a4a36', '#7a6a62', '#5a6878'][hash(bx, bz, 5) & 3]) : mix(c, lin('#a8b878'), 0.3);
        break;
      }
    }
    tmp[0] = c[0]; tmp[1] = c[1]; tmp[2] = c[2];
    return tmp;
  }
  // a tree kind for this spot (r = random 0..1)
  // a chosen architecture style turns the whole land into that region: its trees, grass colour and crops
  let styleOptions = null, styleSet = null, styleGrass = null, styleGroup = -1, styleForestness = null;
  function setStyle(o) { styleOptions=o; styleForestness = o?.forestness ?? null; styleSet = o && o.trees && o.trees.length ? o.trees : null; styleGrass = o && o.grass ? lin(o.grass) : null; styleGroup = o && o.group != null ? o.group : -1; }
  const KEEP_COLOUR = new Set([2, 10, 11, 15, 16]);        // snow, sand, desert, volcanic, salt flat keep their own colour
  function treeKind(r) {
    if (U.crop && U.crop.orchard) return U.crop.name === 'dates' ? 3 : U.crop.name === 'bananas' ? SAVANNA_KIND_BY_KEY.banana : 6;
    const set = styleSet || TREES[U.treeSet] || TREES[8];
    let x = r; for (const [k, w] of set) { x -= w; if (x <= 0) return k; }
    return set[0][0];
  }
  function setTune(o) { if (!o) return; if (o.forest != null) tune.forest = +o.forest; if (o.fields != null) tune.fields = +o.fields; if (o.density != null) tune.density = Math.max(0.05, Math.min(1, +o.density)); info.clear(); }
  function styleSurface(s,x,z,h){
    if(!styleGrass || h<3.2 || h>240)return s;
    const k=.8*Math.max(0,1-(s.rock||0)-(s.sand||0))*(1-(s.crop||0));
    const variation=1+n2.fbm(x/140,z/140,2)*.18;
    s.r+=(styleGrass[0]*variation-s.r)*k;s.g+=(styleGrass[1]*variation-s.g)*k;s.b+=(styleGrass[2]*variation-s.b)*k;
    return s;
  }
  return { at, colour, treeKind, setStyle, styleSurface, get style(){return styleOptions;}, setTune, tune, U, townInfo, cacheStats:()=>({towns:info.size,parcels:dryParcel.size}) };
}

