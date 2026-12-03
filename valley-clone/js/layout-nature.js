// Existing original village recipes, split for readable file sizes.
import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { connectHomes } from './cozy-paths.js';
import { shapeFields } from './cozy-fields.js';
const TAU=Math.PI*2;
export function placeVillageNature(C){
  const {L, S, cfg, seed, rp, N, type, town, themeKey, T, feat, noise, R, E, h0, wigK, slopeLim, HOUSEY, addRoad, addBuilding, branch, closedRing, addPlaza, wander, throughRoad}=C;
  // ---------------- 10. trees ----------------
  const rt = makeRng(hash(seed, 'trees'));
  const amt = cfg.trees;
  const treeDef = kind => PACK_BY_KIND[PACK_KIND_BY_KEY[kind]];
  const canopyMix = Object.fromEntries(Object.entries(T.trees.village).filter(([kind]) => !treeDef(kind)?.small && (treeDef(kind)?.height ?? 5) >= 3));
  const plazaKind = () => rt.weighted(canopyMix);
  const addTree = (x, z, kind, s, reg = true) => {
    const def = treeDef(kind);
    // Imported crowns vary from a metre-wide shrub to a twelve-metre canopy.
    // Use their real bounds even for plaza/garden spots which skip zone checks.
    if (def && S.rects.query(x, z, def.radius * s + .35, o => o.tag === 'building' && circleObb(x, z, def.radius * s + .35, o))) return false;
    L.trees.push({ x, z, kind, s });
    if (reg) S.addCircle(x, z, (def?.small ? .35 : 1.1) * s, 'tree');
    return true;
  };
  // plaza + green trees first so they get the good spots
  for (const pz of L.plazas) {
    if (pz.kind === 'green') {
      const n = rt.int(4, 8);
      for (let i = 0; i < n; i++) {
        const a = rt() * TAU, d = pz.r * rt.range(0.55, 0.85);
        const x = pz.x + Math.cos(a) * d, z = pz.z + Math.sin(a) * d;
        if (pz.pond && Math.hypot(x - pz.pond.x, z - pz.pond.z) < pz.pond.r * 1.3 + 3) continue;
        if (L.trees.some(t => Math.hypot(t.x - x, t.z - z) < 5)) continue;
        addTree(x, z, plazaKind(), rt.range(.9, 1.15));
      }
      if (!pz.pond || Math.hypot(pz.pond.x, pz.pond.z) > 6) {
        if (!rt.chance(0.6) || !addTree(pz.x, pz.z, plazaKind(), 1.1)) L.props.push({ kind: 'well', x: pz.x, z: pz.z, rot: rt() * TAU });
      }
    }
  }
  if (amt > 0) {
    const inner = type === 'hamlet' ? 0.45 : 0.85;
    const step = 6.2 - amt * 2.2;
    const th = 0.42 - amt * 0.62;
    let count = 0;
    const kinds = { ...T.trees.forest };
    const forestMax = cfg.nature === false ? (cfg.edgeTrees ? Math.min(48, N * 2 + 8) : 0) : 1600;
    for (let gx = -E + 2; gx < E - 2 && count < forestMax; gx += step) {
      for (let gz = -E + 2; gz < E - 2 && count < forestMax; gz += step) {
        const x = gx + rt.range(-step * 0.45, step * 0.45), z = gz + rt.range(-step * 0.45, step * 0.45);
        const dc = Math.hypot(x, z) / R;
        if (dc < inner) continue;
        const f = noise.fbm(x / 60 + 31, z / 60 - 17, 3) + (dc - 1.1) * 0.22;
        if (f < th) continue;
        if (!S.circleFree(x, z, 1.5, { margin: 0.4, roadMargin: 1.4 })) continue;
        const h = h0(x, z);
        let kind = rt.weighted(kinds);
        if (!['savanna', 'jungle', 'desert', 'mediterranean', 'greek'].includes(themeKey) && h > 14 + L.hillH && rt.chance(0.7)) kind = 'cone';
        if (addTree(x, z, kind, rt.range(0.8, 1.35))) count++;
      }
    }
    // loose trees inside the village
    const nv = Math.round(N * 0.9 * amt);
    for (let i = 0, made = 0; i < nv * 8 && made < nv; i++) {
      const a = rt() * TAU, d = Math.sqrt(rt()) * R * 1.05;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      // 2.8 m = the crown, not just the trunk: a crown must not poke into a house front
      if (!S.circleFree(x, z, 2.8, { margin: 0.8, roadMargin: 1.2, ignoreTags: ['garden'] })) continue;
      if (addTree(x, z, rt.weighted(T.trees.village), rt.range(0.8, 1.2))) made++;
    }
    // street trees
    if (T.streetTrees > 0 && rt() < T.streetTrees * 2.5) {
      const compact = Object.fromEntries(Object.entries(T.trees.village).filter(([kind]) => !treeDef(kind)?.small && (treeDef(kind)?.height ?? 5) >= 2 && (treeDef(kind)?.radius ?? 2) <= 2.5));
      const sk = Object.keys(compact).length ? rt.weighted(compact) : plazaKind();
      for (const r of L.roads) {
        if (r.kind !== 'main' && r.kind !== 'ring') continue;
        for (let s = 5; s < r.path.len; s += 11) {
          const p = r.path.at(s);
          if (Math.hypot(p.x, p.z) > R * 0.95) continue;
          for (const side of [1, -1]) {
            const d = r.width / 2 + 1.5;
            const x = p.x + p.nx * side * d, z = p.z + p.nz * side * d;
            if (S.circleFree(x, z, 0.8, { margin: 0.6, roadMargin: 0.2 })) addTree(x, z, sk, rt.range(0.85, 1.05));
          }
        }
      }
    }
    // willows along the river
    if (L.river) {
      const rv = L.river;
      for (let s = 0; s < rv.path.len; s += rt.range(9, 16)) {
        if (!rt.chance(0.55)) continue;
        const p = rv.path.at(s), side = rt.sign();
        const d = rv.hw + rt.range(3.5, 6);
        const x = p.x + p.nx * side * d, z = p.z + p.nz * side * d;
        if (cfg.clipR && Math.hypot(x, z) > cfg.clipR) continue;
        if (S.circleFree(x, z, 1.6, { margin: 0.5, roadMargin: 1, ignoreTags: ['river'] })) addTree(x, z, ['savanna', 'jungle', 'desert', 'mediterranean', 'greek'].includes(themeKey) ? plazaKind() : 'willow', rt.range(0.9, 1.3));
      }
    }
  }
  // garden and orchard trees
  for (const g of L.gardens) {
    if (g.kind === 'orchard' || (g.kind === 'lawn' && rt.chance(0.5))) {
      const n = g.kind === 'orchard' ? Math.max(1, Math.floor(g.o.hw * g.o.hd / 9)) : 1;
      for (let i = 0; i < n; i++) {
        const [x, z] = toWorld(g.o, rt.range(-0.6, 0.6) * g.o.hw, rt.range(-0.5, 0.5) * g.o.hd);
        if (L.trees.some(t => Math.hypot(t.x - x, t.z - z) < 3)) continue;
        addTree(x, z, themeKey === 'jungle' ? 'banana' : themeKey === 'desert' ? 'palm' : themeKey === 'mediterranean' ? 'lemon' : themeKey === 'alpine' ? 'cone' : 'fruit', rt.range(0.65, 0.85), false);
      }
    }
  }
  // bushes by the houses
  for (const b of L.buildings) {
    if (!HOUSEY.has(b.kind)) continue;
    for (const side of [1, -1]) {
      if (!rt.chance(0.55)) continue;
      const kind = themeKey === 'jungle' ? 'fern' : themeKey === 'savanna' ? rt.weighted({aloe: 1, dryGrass: 1}) : themeKey === 'desert' ? 'aloe' : ['mediterranean', 'greek'].includes(themeKey) ? 'fanPalmCluster' : rt.chance(0.4) ? 'bushf' : 'bush';
      const scale = rt.range(.8, 1.2), radius = treeDef(kind)?.radius ?? .6;
      const [x, z] = toWorld(b.o, side * (b.o.hw + Math.max(.8, radius * scale + .45)), b.o.hd - .6);
      if (S.circleFree(x, z, radius * scale, { margin: .05, roadMargin: .4, ignoreTags: ['garden', 'yard'] })) addTree(x, z, kind, scale, true);
    }
  }

  // ---------------- 11. rocks ----------------
  const rk = makeRng(hash(seed, 'rocks'));
  const addRock = (x, z, s, ign) => {
    if (!S.circleFree(x, z, s * 0.9, { margin: 0.2, roadMargin: 0.8, ignoreTags: ign, coastM: -1 })) return false;
    L.rocks.push({ x, z, s, rot: rk() * TAU, v: rk.int(0, 999) });
    S.addCircle(x, z, s * 0.9, 'rock');
    return true;
  };
  for (let i = 0; i < (cfg.nature === false ? 0 : 260); i++) {
    const x = rk.range(-E, E), z = rk.range(-E, E);
    const dc = Math.hypot(x, z) / R;
    if (dc < 0.8) continue;
    const g = Math.abs(h0(x + 2, z) - h0(x - 2, z)) + Math.abs(h0(x, z + 2) - h0(x, z - 2));
    if (g < 0.6 && !rk.chance(0.15)) continue;
    const s = rk.range(0.6, 2.2) * (g > 1.5 ? 1.4 : 1);
    if (addRock(x, z, s)) {
      const k = rk.int(0, 3);
      for (let j = 0; j < k; j++) addRock(x + rk.range(-3, 3) * s, z + rk.range(-3, 3) * s, s * rk.range(0.35, 0.7));
    }
  }
  if (L.coast && cfg.nature !== false) {
    const c = L.coast;
    const wig = u => noise.fbm(u / 60, 7.7, 2) * 12 * wigK;
    for (let u = -E; u < E; u += rk.range(4, 12)) {
      if (Math.abs(u) < R * 0.7 && rk.chance(0.7)) continue;
      const off = rk.range(-1.5, 3);
      addRock(c.tx * u + c.cx * (c.o + wig(u) + off), c.tz * u + c.cz * (c.o + wig(u) + off), rk.range(0.7, 2), []);
    }
  }
  if (L.river) {
    const rv = L.river;
    for (let s = 0; s < rv.path.len; s += rk.range(6, 16)) {
      const p = rv.path.at(s), side = rk.sign();
      if (cfg.clipR && Math.hypot(p.x, p.z) > cfg.clipR) continue;
      const d = rv.hw + rk.range(0, 2);
      addRock(p.x + p.nx * side * d, p.z + p.nz * side * d, rk.range(0.4, 1.1), ['river']);
    }
  }


  return {addTree,plazaKind};
}
