// Existing original village recipes, split for readable file sizes.
import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { connectHomes } from './cozy-paths.js';
import { shapeFields } from './cozy-fields.js';
const TAU=Math.PI*2;
export function placeVillageProps(C, natureHelpers){
  const {L, S, cfg, seed, rp, N, type, town, themeKey, T, feat, noise, R, E, h0, wigK, slopeLim, HOUSEY, addRoad, addBuilding, branch, closedRing, addPlaza, wander, throughRoad}=C;
  const {addTree,plazaKind}=natureHelpers;

  // ---------------- 12. props ----------------
  const rq = makeRng(hash(seed, 'props'));
  const addProp = (kind, x, z, rot = 0, extra = {}, r = 0.6, opt = null) => {
    if (opt && !S.circleFree(x, z, r, opt)) return false;
    L.props.push({ kind, x, z, rot, ...extra });
    S.addCircle(x, z, r, 'prop');
    return true;
  };
  for (const pz of L.plazas) {
    if (pz.kind === 'green') {
      const nb = rq.int(2, 4);
      for (let i = 0; i < nb; i++) { const a = rq() * TAU, d = pz.r - 1.6; addProp('bench', pz.x + Math.cos(a) * d, pz.z + Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)), {}, 1, { margin: 0.4, roadMargin: 0.4, ignoreTags: ['green'] }); }
      if (L.season === 'winter') addProp('snowman', pz.x + rq.range(-5, 5), pz.z + rq.range(-5, 5), rq() * TAU, {}, 0.8, { margin: 0.5, ignoreTags: ['green'] });
      continue;
    }
    const ign = ['plaza'];
    let centre = 'none';
    if (pz.kind !== 'quay') {
      centre = (pz.kind === 'market' || pz.r >= 11) && rq.chance(0.75) ? 'fountain' : rq.weighted({ well: 2, tree: 2, statue: 1 });
      if (centre === 'tree') {
        if (addTree(pz.x, pz.z, plazaKind(), 1.1)) { for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .4; addProp('bench', pz.x + Math.cos(a) * 3.4, pz.z + Math.sin(a) * 3.4, Math.atan2(Math.cos(a), Math.sin(a)), {}, .9); } }
        else addProp('well', pz.x, pz.z, pz.rot, {}, 1.4);
      }
      else addProp(centre, pz.x, pz.z, pz.rot, {}, centre === 'fountain' ? 3.2 : 1.4);
    }
    if (feat.market && (pz.kind === 'market' || pz.kind === 'square' || pz.kind === 'quay')) {
      const ns = clamp(Math.round(pz.r * 0.55), 4, 11);
      for (let i = 0; i < ns; i++) {
        const a = (i / ns) * TAU + rq.range(-0.15, 0.15), d = pz.r * rq.range(0.55, 0.72);
        addProp('stall', pz.x + Math.cos(a) * d, pz.z + Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)), { colors: rq.pick(T.awnings) }, 1.6, { margin: 0.5, roadMargin: -1.2, ignoreTags: ign });
      }
    }
    for (let i = 0, nb = rq.int(2, 4); i < nb; i++) {
      const a = rq() * TAU, d = pz.r - 1.2;
      addProp('bench', pz.x + Math.cos(a) * d, pz.z + Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)), {}, 0.9, { margin: 0.4, roadMargin: 0.3, ignoreTags: ign });
    }
    if (feat.lamps) {
      const n = Math.max(4, Math.round(pz.r * TAU / 12));
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, d = pz.r - 0.5; addProp('lamp', pz.x + Math.cos(a) * d, pz.z + Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)), {}, 0.3, { margin: 0.3, roadMargin: 0.1, ignoreTags: ign }); }
    }
  }
  for (const p of L.ponds) {
    S.addZone(p.x, p.z, p.r * 1.3 + 0.5, 'pond');
    if (L.season !== 'winter') for (let i = 0, n = rq.int(2, 4); i < n; i++) { const a = rq() * TAU, d = rq() * p.r * 0.6; L.props.push({ kind: 'duck', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, rot: rq() * TAU, onWater: true }); }
  }
  if (feat.lamps) {
    for (const r of L.roads) {
      if (!['main', 'street', 'ring', 'quay'].includes(r.kind)) continue;
      let side = 1;
      for (let s = 6; s < r.path.len; s += rq.range(15, 21)) {
        const p = r.path.at(s);
        if (Math.hypot(p.x, p.z) > R * (town ? 1 : 0.8)) continue;
        const d = r.width / 2 + 0.6;
        const x = p.x + p.nx * side * d, z = p.z + p.nz * side * d;
        addProp('lamp', x, z, Math.atan2(-p.nx * side, -p.nz * side), {}, 0.3, { margin: 0.35, roadMargin: 0.05 });
        side = -side;
      }
    }
  }
  for (const b of L.buildings) {
    const o = b.o;
    const front = (lx, dz) => toWorld(o, lx, o.hd + dz);
    if (b.kind === 'inn') {
      for (const sx of [-1, 1]) { const [x, z] = front(sx * (o.hw - 1.8), 1.1); addProp('bench', x, z, o.rot, {}, 0.8, { margin: 0.1, roadMargin: 0.2 }); }
      const [x, z] = front(o.hw + 0.8, 0.8); addProp('barrels', x, z, rq() * TAU, {}, 0.8, { margin: 0.1, roadMargin: 0.2 });
    }
    if (b.shop && rq.chance(0.6)) { const [x, z] = front(rq.range(-1, 1) * (o.hw - 1), 0.9); addProp(rq.pick(['crates', 'barrels', 'flowerpots']), x, z, rq() * TAU, {}, 0.6, { margin: 0.1, roadMargin: 0.3 }); }
    if ((b.kind === 'cottage' || b.kind === 'farmhouse') && ['alpine', 'nordic', 'storybook', 'meadow'].includes(themeKey) && rq.chance(0.35)) {
      const side = rq.sign(); const [x, z] = toWorld(o, side * (o.hw + 0.7), 0);
      addProp('woodpile', x, z, o.rot + Math.PI / 2, {}, 0.7, { margin: 0.05, roadMargin: 0.3 });
    }
    if (b.kind === 'barn') { const [x, z] = front(rq.range(-3, 3), 3); addProp('cart', x, z, rq() * TAU, {}, 1.4, { margin: 0.2, ignoreTags: ['yard'] }); }
  }
  for (const y of L.yards) {
    const n = rq.int(1, 3);
    for (let i = 0; i < n; i++) { const [x, z] = toWorld(y.o, rq.range(-5, 5), rq.range(-4, 4)); addProp(rq.pick(['haystack', 'haystack', 'woodpile', 'barrels']), x, z, rq() * TAU, {}, 1.2, { margin: 0.3, ignoreTags: ['yard'] }); }
    if (feat.animals && L.season !== 'winter') for (let i = 0, n2 = rq.int(3, 6); i < n2; i++) { const [x, z] = toWorld(y.o, rq.range(-6, 6), rq.range(-5, 5)); L.props.push({ kind: 'chicken', x, z, rot: rq() * TAU }); }
  }
  for (const g of L.gardens) {
    if (rq.chance(0.2)) { const [a, b2] = [toWorld(g.o, -g.o.hw * 0.6, -g.o.hd * 0.3), toWorld(g.o, g.o.hw * 0.6, -g.o.hd * 0.3)]; L.props.push({ kind: 'washline', x: a[0], z: a[1], x2: b2[0], z2: b2[1], rot: g.o.rot, colors: [rq.pick(['#f25c54', '#4f86b8', '#ffffff', '#ffd23f', '#7fc04e', '#f7a1c4']), rq.pick(['#ffffff', '#f7a1c4', '#4f86b8']), rq.pick(['#ffd23f', '#ffffff', '#f25c54'])] }); }
    else if (L.season === 'winter' && rq.chance(0.15)) { const [x, z] = toWorld(g.o, 0, 0); L.props.push({ kind: 'snowman', x, z, rot: g.o.rot }); }
    else if (T.mushrooms && rq.chance(0.3)) { const [x, z] = toWorld(g.o, rq.range(-0.5, 0.5) * g.o.hw, rq.range(-0.5, 0.5) * g.o.hd); L.props.push({ kind: 'mushroom', x, z, rot: rq() * TAU, s: rq.range(0.6, 1.1) }); }
  }
  for (const f of L.fields) {
    const o = f.o;
    if (f.crop === 'hay' || (f.crop === 'wheat' && L.season === 'autumn')) {
      const n = rq.int(3, 9);
      for (let i = 0; i < n; i++) { const [x, z] = toWorld(o, rq.range(-0.8, 0.8) * o.hw, rq.range(-0.8, 0.8) * o.hd); L.props.push({ kind: rq.chance(0.6) ? 'bale' : 'haystack', x, z, rot: rq() * TAU }); }
    }
    if (f.crop === 'pasture' && feat.animals) {
      const cows = rq.chance(0.35);
      const n = cows ? rq.int(2, 5) : rq.int(4, 11);
      for (let i = 0; i < n; i++) { const [x, z] = toWorld(o, rq.range(-0.8, 0.8) * o.hw, rq.range(-0.8, 0.8) * o.hd); L.props.push({ kind: cows ? 'cow' : 'sheep', x, z, rot: rq() * TAU, s: rq.range(0.9, 1.1) }); }
    }
    if ((f.crop === 'wheat' || f.crop === 'greens' || f.crop === 'sunflower') && rq.chance(0.25)) { const [x, z] = toWorld(o, rq.range(-0.5, 0.5) * o.hw, rq.range(-0.5, 0.5) * o.hd); L.props.push({ kind: 'scarecrow', x, z, rot: rq() * TAU }); }
  }
  if (type === 'fishing') {
    for (const r of L.roads.filter(r => r.kind === 'quay')) {
      for (let s = 4; s < r.path.len; s += rq.range(6, 12)) {
        const p = r.path.at(s), side = rq.sign();
        addProp(rq.pick(['barrels', 'crates', 'nets', 'nets', 'crates']), p.x + p.nx * side * 1.7, p.z + p.nz * side * 1.7, Math.atan2(p.tx, p.tz), {}, 0.7, { margin: 0.2, roadMargin: -1.6, coastM: -1, ignoreTags: ['plaza'] });
      }
    }
  }
  if (T.mushrooms) {
    for (let i = 0; i < 40; i++) { const x = rq.range(-E, E), z = rq.range(-E, E); if (Math.hypot(x, z) < R * 0.7) continue; addProp('mushroom', x, z, rq() * TAU, { s: rq.range(0.7, 1.6) }, 0.8, { margin: 0.4, roadMargin: 0.6 }); }
  }
  // signposts where the main roads leave the village
  for (const r of L.roads.filter(r => r.kind === 'main')) {
    for (const s of [0, r.path.len]) {
      let best = null;
      for (let t = 0; t < r.path.len; t += 3) { const p = r.path.at(Math.abs(s - t)); if (Math.abs(Math.hypot(p.x, p.z) - R * 1.0) < 3) { best = p; break; } }
      if (best) addProp('signpost', best.x + best.nx * (r.width / 2 + 0.8), best.z + best.nz * (r.width / 2 + 0.8), Math.atan2(best.tx, best.tz), {}, 0.3, { margin: 0.2, roadMargin: 0 });
    }
  }
  if (L.river && L.season !== 'winter') {
    for (let i = 0, n = rq.int(0, 3); i < n; i++) {
      const rv = L.river;
      const s0 = rv.external ? rv.path.nearest(0, 0).s + rq.range(-40, 40) : rq.range(0.2, 0.8) * rv.path.len;
      const p = rv.path.at(s0);
      L.boats.push({ x: p.x + p.nx * rq.range(-0.5, 0.5) * rv.hw, z: p.z + p.nz * rq.range(-0.5, 0.5) * rv.hw, rot: Math.atan2(p.tx, p.tz), s: 0.85, moored: false, river: true });
    }
  }

}
