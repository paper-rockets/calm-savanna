// The Homeland continent as 3D land: ground height, water and ground cover at ANY point, worked out
// from the Homeland map (T0 grids + river and road lines) — the same answer in the page and in the workers.
import { makeNoise } from '../rng.js';
import { ELEV_SCALE, CELL_METERS } from './homeland/units.js';
import { buildRivers, buildRoads } from './continent-lines.js';
import { makeLandUse, KIND } from './landuse.js';
import { sinkAt, wobbleSeed } from './village-plan.js';
import { makeVillageSpecs } from './continent-towns.js';
export { ELEV_SCALE, CELL_METERS };

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.pow(v / 255, 2.2)); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// towns listed per square of the map, so a point only checks the few towns that can reach it
function stampGrid(stamps, reach, bin) {
  const m = new Map();
  for (const p of stamps) {
    const r = reach(p);
    for (let bz = Math.floor((p.z - r) / bin); bz <= Math.floor((p.z + r) / bin); bz++)
      for (let bx = Math.floor((p.x - r) / bin); bx <= Math.floor((p.x + r) / bin); bx++) {
        const k = bz * 65536 + bx; let l = m.get(k); if (!l) { l = []; m.set(k, l); } l.push(p);
      }
  }
  return (x, z) => m.get(Math.floor(z / bin) * 65536 + Math.floor(x / bin));
}

export function createContinentLand(t0, seed = 1) {
  const { width: W, height: HN, cellFt, heights, waters, biomes } = t0;
  const C = CELL_METERS, hx = (W - 1) / 2, hz = (HN - 1) / 2;
  const toWorld = (fx, fy) => [(fx / cellFt - hx) * C, (fy / cellFt - hz) * C];
  const fine = makeNoise(seed * 7 + 5), bump = makeNoise(seed * 7 + 11), tintN = makeNoise(seed * 7 + 13);
  // lake cells: their water level in metres (NaN = not a lake). The sea is one flat sheet at 0 m.
  const lake = new Float32Array(W * HN).fill(NaN);
  for (let i = 0; i < W * HN; i++) if (waters[i] > heights[i] + 2 && waters[i] > 5) lake[i] = waters[i] * ELEV_SCALE;
  // Real lakes only: a lake is a patch of at least 4 map cells lying at one level (the map also stores deep stretches
  // of its big rivers as "lake" cells, stepping down the valley; our own rivers draw those). Each lake then stands no
  // higher than the lowest ground around it, where a real lake spills out: the map's levels can sit above parts of the
  // shore, which left a sheet of water with a cut edge floating over lower ground. A lake left with no water is dropped.
  {
    const src = lake.slice(), seen = new Uint8Array(W * HN), cells = [], NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    lake.fill(NaN);
    for (let i0 = 0; i0 < W * HN; i0++) {
      if (seen[i0] || src[i0] !== src[i0]) continue;
      cells.length = 0; seen[i0] = 1; cells.push(i0);
      for (let c = 0; c < cells.length; c++) {          // neighbouring cells at (almost) the same level
        const i = cells[c], x = i % W, z = (i - x) / W;
        for (const [dx, dz] of NB) {
          const X = x + dx, Z = z + dz;
          if (X < 0 || Z < 0 || X >= W || Z >= HN) continue;
          const j = Z * W + X;
          if (!seen[j] && src[j] === src[j] && Math.abs(src[j] - src[i]) < 0.6) { seen[j] = 1; cells.push(j); }
        }
      }
      if (cells.length < 4) continue;
      let top = -Infinity, rim = Infinity, floor = Infinity;
      const mine = new Set(cells);
      for (const i of cells) {
        const x = i % W, z = (i - x) / W, cx = (x - hx) * C, cz = (z - hz) * C;
        top = Math.max(top, src[i]); floor = Math.min(floor, natural(cx, cz));
        for (const [dx, dz] of NB) {
          const X = x + dx, Z = z + dz;
          if (X < 0 || Z < 0 || X >= W || Z >= HN || mine.has(Z * W + X)) continue;
          const d = Math.hypot(dx, dz);               // the ground where the water must stop: 25 m out toward the outside
          rim = Math.min(rim, natural(cx + dx / d * 25, cz + dz / d * 25));
        }
      }
      const lv = Math.min(top, rim - 0.2);
      if (lv > floor + 0.3 && lv > 1) for (const i of cells) lake[i] = lv;
    }
  }
  const rivers =buildRivers(t0, toWorld, seed, natural, lakeLevelAt);   // rivers through a lake lie at its level
  const roads = buildRoads(t0, toWorld, rivers);

  // 1 on lake cells, 0 elsewhere (read smoothly): a village's flat ground never fills a lake basin
  const lakeMask = new Float32Array(W * HN);
  for (let i = 0; i < W * HN; i++) lakeMask[i] = lake[i] === lake[i] ? 1 : 0;

  // distance to the open sea (metres) on the map grid: shores get beaches and dune meadows, no fields to the waterline
  const seaD = new Float32Array(W * HN);
  {
    const BIG = 1e9, D = Math.SQRT2;
    for (let i = 0; i < W * HN; i++) seaD[i] = heights[i] <= 0 ? 0 : BIG;
    for (let z = 0; z < HN; z++) for (let x = 0; x < W; x++) {
      const i = z * W + x; let v = seaD[i];
      if (x > 0) v = Math.min(v, seaD[i - 1] + 1);
      if (z > 0) { v = Math.min(v, seaD[i - W] + 1); if (x > 0) v = Math.min(v, seaD[i - W - 1] + D); if (x < W - 1) v = Math.min(v, seaD[i - W + 1] + D); }
      seaD[i] = v;
    }
    for (let z = HN - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
      const i = z * W + x; let v = seaD[i];
      if (x < W - 1) v = Math.min(v, seaD[i + 1] + 1);
      if (z < HN - 1) { v = Math.min(v, seaD[i + W] + 1); if (x < W - 1) v = Math.min(v, seaD[i + W + 1] + D); if (x > 0) v = Math.min(v, seaD[i + W - 1] + D); }
      seaD[i] = v;
    }
    for (let i = 0; i < W * HN; i++) seaD[i] = Math.min(seaD[i], 50) * C;
  }
  // grid distance is coarse (24 m); near the shore the real ground height refines it so the beach follows the waterline
  function seaDist(x, z) {
    const gx = x / C + hx, gz = z / C + hz;
    if (gx < 0 || gx > W - 1 || gz < 0 || gz > HN - 1) return 0;
    return Math.max(0, bil(seaD, gx, gz) - C * 0.5);
  }
  function bil(arr, gx, gz) {
    const x0 = Math.min(W - 2, Math.max(0, Math.floor(gx))), z0 = Math.min(HN - 2, Math.max(0, Math.floor(gz)));
    const fx = Math.min(1, Math.max(0, gx - x0)), fz = Math.min(1, Math.max(0, gz - z0)), i = z0 * W + x0;
    return (arr[i] * (1 - fx) + arr[i + 1] * fx) * (1 - fz) + (arr[i + W] * (1 - fx) + arr[i + W + 1] * fx) * fz;
  }
  // the map's own ground, plus small bumps that fade out near the water line (so dry land never dips under the sea)
  function natural(x, z) {
    const gx = x / C + hx, gz = z / C + hz;
    if (gx < 0 || gx > W - 1 || gz < 0 || gz > HN - 1) return -45;
    let h = bil(heights, gx, gz) * ELEV_SCALE;
    if (h > 0.3) h += (fine.fbm(x / 45, z / 45, 2) * 1.5 + bump.n2(x / 12, z / 12) * 0.4) * sm(0.3, 6, h);
    return h;
  }
  // water level of a lake near this point (the nearest 3 x 3 cells), NaN if none
  function lakeLevelAt(x, z) {
    const gx = Math.round(x / C + hx), gz = Math.round(z / C + hz);
    let lv = NaN;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = gx + i, Z = gz + j;
      if (X < 0 || Z < 0 || X >= W || Z >= HN) continue;
      const v = lake[Z * W + X];
      if (v === v && !(v <= lv)) lv = v;
    }
    return lv;
  }

  // ---------------------------------------------------------------- villages (flat spots)
  const stamps = [];
  let ver = 0, builtVer = -1, builtLen = -1, flatAt = null, farmAt = null;
  function grids() {
    if (builtVer === ver && builtLen === stamps.length) return;
    for (const p of stamps) if (p.ws === undefined) p.ws = wobbleSeed(p.id);
    flatAt = stampGrid(stamps, p => p.E * 1.2, 256);
    farmAt = stampGrid(stamps, p => p.E * 4, 512);
    builtVer = ver; builtLen = stamps.length;
  }
  // how strongly the strongest nearby village flattens this point, and to what height
  const flat = { w: 0, H: 0, p: null };
  function flatten(x, z) {
    grids(); flat.w = 0; flat.p = null;
    const l = flatAt(x, z); if (!l) return flat;
    for (const p of l) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > p.E * 1.15) continue;
      const w = 1 - sm(p.E * 0.7, p.E * 1.15, d);
      if (w > flat.w) { flat.w = w; flat.H = p.H; flat.p = p; }
    }
    if (flat.w > 0) {
      const gx = x / C + hx, gz = z / C + hz;
      if (gx >= 0 && gx <= W - 1 && gz >= 0 && gz <= HN - 1) flat.w *= 1 - bil(lakeMask, gx, gz);   // lake basins keep their natural shore
      flat.w *= sm(0.3, 2.0, natural(x, z));   // a village's flat ground never fills the sea (that made green causeways out into the water)
    }
    return flat;
  }
  // ground under a village BEFORE the river channel: what the village planner builds on (it carves its own river)
  function villageHeight(x, z) {
    const h = natural(x, z), f = flatten(x, z);
    return f.w > 0 ? h + (f.H - h) * f.w : h;
  }

  // ---------------------------------------------------------------- rivers
  // channel shape: bed in the middle, water edge at about the river's half width, banks always a little
  // ABOVE the water so it can never spill out (that was the old "flooded" look)
  // The river keeps its own level everywhere, villages included (forcing it to a village's height made it climb in
  // and fall out again as a waterfall); the village's flat height is chosen to suit the river instead (continent-towns.js).
  const riv = { lv: 0, hw: 0, u: 9 };
  function riverAt(x, z) {
    const r = rivers.near(x, z); if (!r) return null;
    const hw = r.a.hw + (r.b.hw - r.a.hw) * r.t;
    riv.lv = r.a.lv + (r.b.lv - r.a.lv) * r.t; riv.hw = hw; riv.u = r.d / hw;
    return riv;
  }
  function carve(h, rv) {
    const u = rv.u, lv = rv.lv, depth = 0.5 + rv.hw * 0.15;
    if (u < 1.35) {
      const target = lv - (0.35 + depth) + (0.7 + depth) * sm(0.5, 1.2, u);
      // ground lower than the bed (a river a little above its valley floor, below a lake outlet) is filled up to the
      // bed, so the water never floats over a hollow; out over the sea floor it is left alone
      const want = h > target || h < -0.4 ? Math.min(h, target) : target;
      h += (want - h) * (1 - sm(1.1, 1.35, u));
    }
    const reach = 1.35 + 6 / rv.hw;
    if (u > 0.8 && u < reach && h < lv + 0.35 && h > -0.4) h += (lv + 0.35 - h) * sm(0.8, 1.05, u) * (1 - sm(1.35, reach, u));
    return h;
  }
  function height(x, z) {
    let h = natural(x, z);
    const f = flatten(x, z);
    if (f.w > 0) h += (f.H - h) * f.w;
    const rv = riverAt(x, z);
    if (rv) h = carve(h, rv);
    return h;
  }
  // the same river channel cut into someone else's ground (a village's own ground mesh), so its banks meet the water
  // exactly where the land's water surface ends
  function carveAt(x, z, h) {
    const rv = riverAt(x, z);
    return rv ? carve(h, rv) : h;
  }
  // ---------------------------------------------------------------- THE water rule (rivers + lakes)
  // One answer for the water surface mesh, the "is it wet" tests and the ground colour:
  // ws.lv = water surface height of the nearest source (NaN = none near), ws.g = how far inside the water the
  // point is (> 0 wet, < 0 dry; smooth, so the shore can be cut as a curve). h = the ground height here.
  // A river is wet inside its half width (all rivers together = one wet area, junctions have no overlap);
  // a lake is wet where the ground lies below its level, but only within 26 m of a lake cell (no sheet up a hillside).
  const ws = { lv: NaN, g: -1e3, h: NaN };
  function waterSource(x, z, h) {                 // h may be left out: the ground height is only worked out where water is near
    ws.lv = NaN; ws.g = -1e3; ws.h = NaN;
    const rv = riverAt(x, z);
    if (rv && rv.u < 6) {                         // beside a river: g runs on as a (negative) distance, so the shore can be cut exactly
      ws.lv = rv.lv; ws.g = (1 - rv.u) * rv.hw;
      if (rv.u < 1) { if (h === undefined) h = height(x, z); ws.g = Math.min(rv.lv - h, ws.g); ws.h = h; }
    }
    const gx = Math.round(x / C + hx), gz = Math.round(z / C + hz);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = gx + i, Z = gz + j;
      if (X < 0 || Z < 0 || X >= W || Z >= HN) continue;
      const lv = lake[Z * W + X];
      if (lv !== lv) continue;
      const d = Math.hypot(x - (X - hx) * C, z - (Z - hz) * C);
      if (26 - d <= ws.g) continue;
      if (h === undefined) h = height(x, z);
      const g = Math.min(lv - h, 26 - d);
      if (g > ws.g) { ws.lv = lv; ws.g = g; ws.h = h; }
    }
    return ws;
  }
  // water surface at a point (river or lake), NaN when dry. The open sea is the flat sheet at 0 m.
  function waterAt(x, z, h) {
    waterSource(x, z, h === undefined ? height(x, z) : h);
    return ws.g > 0 ? ws.lv : NaN;
  }
  // is there water within m metres of this point? (placing trees, hedges, fields, houses: keeps a margin from the shore)
  function nearWater(x, z, m) {
    const rv = rivers.near(x, z, m + 2);
    if (rv && rv.d - (rv.a.hw + (rv.b.hw - rv.a.hw) * rv.t) < m) return true;
    const lv = lakeLevelAt(x, z);
    if (lv !== lv) return false;
    return natural(x, z) < lv + 0.3 || natural(x + m, z) < lv || natural(x - m, z) < lv || natural(x, z + m) < lv || natural(x, z - m) < lv;
  }
  // how far the open ground sinks out of sight under a built village's own ground
  function cover(x, z) {
    grids();
    const l = flatAt(x, z); if (!l) return 0;
    let c = 0;
    for (const p of l) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) < p.E && Math.abs(dz) < p.E) c = Math.max(c, sinkAt(dx, dz, p.E, p.ws)); }
    return c;
  }
  function levelAt(x, z, r = 30) {
    let s = 0, n = 0;
    for (let j = -r; j <= r; j += r / 2) for (let i = -r; i <= r; i += r / 2) { s += natural(x + i, z + j); n++; }
    return s / n;
  }

  // ---------------------------------------------------------------- what covers the ground, and its colour
  function biomeAt(x, z, out) {
    const gx = Math.min(W - 1, Math.max(0, Math.round(x / C + hx))), gz = Math.min(HN - 1, Math.max(0, Math.round(z / C + hz)));
    const v = biomes[gz * W + gx];
    let b1 = v & 255, b2 = (v >> 8) & 255;
    if (b1 > 16) b1 = 8; if (b2 > 16) b2 = b1;
    if (b1 <= 1) b1 = b2 > 1 ? b2 : 8;                       // dry ground in a water cell borrows a land biome (like the map does)
    if (b2 <= 1) b2 = b1;
    out[0] = b1; out[1] = b2; out[2] = ((v >> 16) & 255) / 255;
    return out;
  }
  const use = makeLandUse({ seed, biomeAt, seaDist, towns: { near: (x, z) => { grids(); return farmAt(x, z); } }, roads, rivers, nearWater });
  const P = {
    bed: lin('#3e8a92'), sand: lin('#e8d69a'), rock: lin('#848688'), rockD: lin('#5c5e66'), rockL: lin('#a4a29a'), scree: lin('#9a9284'),
    snow: lin('#f4f7fc'), dune: lin('#c2c07a'), cobble: lin('#a39a88'), dirt: lin('#b89a6e'),
  };
  // S: colour (linear light), grain weights (rock, sand) and crop rows for one ground point
  const S = { r: 0, g: 0, b: 0, rock: 0, sand: 0, rowC: 0, rowS: 0, rowK: 0, kind: 0 };
  function surface(x, z, h, slope) {
    const U = use.at(x, z, h, slope);
    let c = use.colour(x, z, h, slope), rockW = 0, sandW = 0;
    c = [c[0], c[1], c[2]];
    S.rowC = U.rowC; S.rowS = U.rowS; S.rowK = U.rowK; S.kind = U.kind;
    const wl = waterAt(x, z, h);
    if (wl === wl && h < wl - 0.15) { c = mix(c, P.bed, sm(0.15, 0.8, wl - h)); sandW = 1; S.rowK = 0; }
    else if (U.kind !== KIND.TOWN) {
      // beach: low ground right by the sea, a wobbly band (never a straight edge), fading into dune grass
      const sd = seaDist(x, z), bw = 18 + 14 * (tintN.n2(x / 140 + 3, z / 140) * 0.5 + 0.5);
      let t = Math.max(1 - sm(0.8, 3.2, h), (1 - sm(bw * 0.6, bw, sd)) * (1 - sm(4, 9, h)) * (1 - sm(0.25, 0.45, slope)));
      if (t > 0) { c = mix(c, P.sand, t); sandW = Math.max(sandW, t); S.rowK *= 1 - t; }
      const dune = (1 - sm(bw, bw + 40, sd)) * (1 - t) * (1 - sm(8, 16, h));
      if (dune > 0) c = mix(c, P.dune, dune * 0.45);
    }
    if (U.b1 === 11 || U.b1 === 10 || U.b1 === 16) sandW = Math.max(sandW, 0.7);
    // mountains: grey rock on steep ground and high up, in layers; snow on the high tops
    const rk = Math.min(1, sm(0.42, 0.9, slope) + sm(220, 420, h) * 0.65);
    if (rk > 0) {
      const strata = Math.sin(h * 0.22 + tintN.n2(x / 50, z / 50) * 2.5) * 0.5 + 0.5;
      const rc = slope > 0.65 ? P.rockD : mix(P.rock, strata > 0.6 ? P.rockL : P.scree, 0.35);
      c = mix(c, rc, rk); rockW = Math.max(rockW, rk); sandW *= 1 - rk; S.rowK *= 1 - rk;
    }
    if (h > 330) { const sn = sm(330, 470, h + tintN.n2(x / 90, z / 90) * 40) * (1 - sm(0.8, 1.2, slope)); c = mix(c, P.snow, sn); rockW *= 1 - sn; }
    // roads: a soft strip under the 3D road (so far away, where the road is only a line, it still shows)
    const rd = roads.near(x, z);
    if (rd && h > 0.5) {
      const t = sm(rd.a.w * 0.75, rd.a.w * 0.3, rd.d) * (1 - sm(0.32, 0.55, slope));
      if (t > 0) { c = mix(c, rd.a.c === 0 ? P.cobble : P.dirt, t * 0.85); sandW = Math.max(sandW, t * 0.4); S.rowK *= 1 - t; }
    }
    S.r = c[0]; S.g = c[1]; S.b = c[2]; S.rock = Math.min(1, rockW); S.sand = Math.min(1, sandW);
    return S;
  }
  // old-style answer [r, g, b, rock, sand] (the other world types use this shape)
  function colour(x, z, h, slope) { const s = surface(x, z, h, slope); return [s.r, s.g, s.b, s.rock, s.sand]; }

  const land = {
    seed, mode: 'homeland', width: W, gridH: HN, cellFt, t0, stamps,
    height, natural, villageHeight, rawHeight: natural, baseHeight: natural, waterAt, waterSource, nearWater, lakeLevelAt, carveAt, cover, levelAt, colour, surface,
    biomeAt, use, rivers, roads, toWorld, seaDist,
    stampsChanged: () => { ver++; },
    stampsNear: (x, z) => { grids(); return flatAt(x, z); },
    stampsNearFarm: (x, z) => { grids(); return farmAt(x, z); },
    roadNear: (x, z) => roads.near(x, z),
    worldToGrid: (x, z) => [x / C + hx, z / C + hz],
    gridToWorld: (gx, gz) => [(gx - hx) * C, (gz - hz) * C],
    settlements: t0.settlements,
  };
  // the 168 named towns (worked out only when the page asks; the workers never need them)
  let specs = null;
  Object.defineProperty(land, 'villageSpecs', { get: () => (specs ??= makeVillageSpecs(land, t0)) });
  return land;
}
