// Turns a village plan (layout) into a 3D scene.
import * as THREE from 'three';
import { pondRadius } from './terrain.js';
import { createWorldTerrainSteps, restoreWorldTerrain } from './world-terrain.js';
import { Builder, P, shade } from './builder.js';
import { makeSpec, buildBuilding } from './buildings.js';
import { buildTree, buildCrop, orchardTrees } from './nature.js';
import { loadSavannaTrees, savannaKind, savannaSource, savannaGrove } from './savanna-trees.js';
import { palmShape, palmMaterials, PALM_LOOKS } from './super-palm.js';
import { buildProp, fenceLine, rectEdges, buildWashline, buildPier, buildBoat, buildBridge, buildWalls } from './props.js';
import { finishSteps, finishStepsAsync } from './build-steps.js';
import { paintGroundSteps } from './ground.js';
import { THEMES, SEASONS } from './themes.js';
import { makeRng, hash } from './rng.js';
import { toWorld } from './geom.js';
import { LAYER, makeGroundMaterial, makeWater } from './toon.js';
import { makeLighthouse, resetLighthouseLights } from './lighthouse.js';
import { lookTheme, lookSeason, lookWater } from './look-colours.js';
import { splitBuilderByCategorySteps } from './world-parts.js';
import { buildGardenDetailsSteps } from './garden-details.js';
import { fieldEdges } from './cozy-fields.js';
import { buildPatchCrop } from './cozy-field-crops.js';
import { buildScatterMarkers, scatterModelGroup } from './cozy-scatter-render.js';
import { CozyVillage } from './cozy-lod/village.js';
import { cozyStore } from './cozy-lod/store.js';
import { kitTakes, marketKitGroup } from './market-kit.js';
import { leafClump } from './leaf-clump.js';




export function buildWorld(L, cfg, res) {
  return finishSteps(buildWorldSteps(L, cfg, res));
}
export function buildWorldAsync(L, cfg, res, options) {
  return finishStepsAsync(buildWorldSteps(L, cfg, res, options?.prepared), options);
}
function* buildWorldSteps(L, cfg, res, prepared) {
  const group = new THREE.Group();
  let complete = false;
  try {
  const t0 = performance.now();
  const T = lookTheme(THEMES[L.themeKey], cfg && cfg.visualLook);
  // the season look (may be an extra one like cherry blossom), with dry / sandy ground for some styles
  const look = SEASONS[L.look] || SEASONS[L.season];
  const SEAS = lookSeason({ ...look, ...(T.ground && !look.snow ? T.ground : {}), label: SEASONS[L.season].label }, cfg && cfg.visualLook);
  const WC = lookWater(cfg && cfg.visualLook); // the user's own water colours, or null
  const season = L.season, winter = season === 'winter';
  const terrain = prepared ? restoreWorldTerrain(L, prepared) : yield* createWorldTerrainSteps(L, cfg);
  const rivers = L.rivers || (L.river ? [L.river] : []);
  const sea = !!(L.coast || L.island);

  // ---------- 2. heights for everything else
  for (const t of L.trees) t.y = terrain.sample(t.x, t.z);
  for (const r of L.rocks) r.y = terrain.sample(r.x, r.z);
  for (const p of L.props) {
    yield;
    p.y = terrain.sample(p.x, p.z);
    if (p.onWater) { const pond = L.ponds.find(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 1); if (pond) p.y = pond.level; }
  }
  const extraTrees = [];
  const ro = makeRng(hash(L.seed, 'orchard'));
  for (const f of L.fields) if (f.crop === 'orchard' || f.crop === 'olives' || f.crop === 'dates') for (const t of orchardTrees(f, ro)) { t.y = terrain.sample(t.x, t.z); extraTrees.push(t); }

  // ---------- 3. buildings
  const B = new Builder(makeRng(hash(L.seed, 'detail')));
  const boats = [];
  const anim = [];
  // where each building / section sits inside the merged shape, so the 3D export can split it again
  const mark = () => Object.fromEntries(Object.entries(B.buckets).map(([k, v]) => [k, v.len]));
  const parts = [], section = (name, from) => parts.push({ name, from, to: mark() });
  const cozyList = [];
  for (const b of L.buildings) {
    const from = mark();
    yield;
    const salt = (cfg.restyle && cfg.restyle[b.id]) || 0;
    const spec = makeSpec(b, T, L.themeKey, season, makeRng(hash(L.seed, 'spec', b.id, salt)));
    b.spec = spec;
    b.mapCol = winter ? '#eef3f7' : (b.kind === 'church' || b.kind === 'chapel' ? T.church.roof : b.kind === 'windmill' ? T.millCap : spec.roof.color);
    // a harbour-tool building picked for this plot (cozy-lod/village.js) stands here instead of the old v3 one
    const pick = L.cozyPlan && L.cozyPlan.picks.get(b.id);
    if (pick && cozyStore.get(pick.key, 'vl')) {
      b.height = pick.info.height * pick.scale;
      cozyList.push({ b, pick });
      if (b.kind === 'lighthouse') anim.push({ beam: true, world: new THREE.Vector3(b.x, b.y + b.height - 1.2, b.z), rotY: b.rot });
      continue;
    }
    B.rng = makeRng(hash(L.seed, 'bd', b.id, salt));
    buildBuilding(B, b, spec, T, B.rng, anim);
    parts.push({ name: `${b.kind}_${b.id}`, building: b.id, from, to: mark() });
  }
  let from = mark();
  B.rng = makeRng(hash(L.seed, 'misc'));

  // ---------- 4. walls, bridges, harbour
  if (L.walls) buildWalls(B, L.walls, terrain, T, season);
  for (const br of L.bridges) buildBridge(B, br, terrain, T, season);
  for (const p of L.piers) buildPier(B, p, terrain);
  for (const [boatIndex, bt] of L.boats.entries()) {
    yield;
    let wy = 0;
    if (bt.river && rivers.length) {
      const rv = rivers.reduce((m, r2) => (r2.path.nearest(bt.x, bt.z).d < m.path.nearest(bt.x, bt.z).d ? r2 : m));
      wy = terrain.riverLevelAt(rv, bt.x, bt.z);
    }
    B.rng = makeRng(hash(L.seed, 'boatdetail', boatIndex));
    if (cfg.animateBoats) {
      const bb = new Builder(B.rng);
      buildBoat(bb, { ...bt, x: 0, z: 0, rot: 0 }, T.boats, bb.rng, 0);
      boats.push({ builder: bb, x: bt.x, z: bt.z, y: wy + 0.10, rot: bt.rot, scale: bt.s || 1, river: !!bt.river });
    } else buildBoat(B, bt, T.boats, B.rng, wy);
  }
  section('harbour_bridges_walls', from); from = mark();
  B.log = [];   // the export can write fences as shared copies
  B.hedges = [];   // hedge pieces become shared copies (hedgeCopies), not baked leaves

  B.rng = makeRng(hash(L.seed, 'misc'));

  // ---------- 5. fences, hedges, garden walls, churchyards
  const rf = makeRng(hash(L.seed, 'fences'));
  for (const g of L.gardens) {
    for (const pts of rectEdges(g.o, 2, [1, 2, 3], 0.1)) fenceLine(B, pts, g.edge, terrain, rf, season);
    yield;
  }
  for (const f of L.fields) {
    yield;
    let edge = f.edge;
    if (f.crop === 'pasture' && L.feat.animals && edge === 'none') edge = 'fence';
    if (edge === 'none') continue;
    for (const pts of fieldEdges(f) || rectEdges(f.o, f.gate, [0, 1, 2, 3], -0.4)) fenceLine(B, pts, edge, terrain, rf, season);
  }
  for (const f of L.fences) fenceLine(B, f.pts, f.kind, terrain, rf, season);
  for (const c of L.churchyards) {
    yield;
    for (const pts of rectEdges(c.o, 0, [0, 1, 2, 3], 0)) fenceLine(B, pts, 'stone', terrain, rf, season);
    for (let lz = -c.o.hd + 1.5; lz < c.o.hd - 1; lz += 1.8) for (let lx = -c.o.hw + 1.2; lx < c.o.hw - 1; lx += 1.6) {
      if (rf() < 0.3) continue;
      const [x, z] = toWorld(c.o, lx + (rf() - 0.5) * 0.3, lz);
      buildProp(B, { kind: 'grave', x, z, y: terrain.sample(x, z), rot: c.o.rot + (rf() - 0.5) * 0.15 }, T, season, rf);
    }
  }

  section('fences_hedges', from); parts[parts.length - 1].inst = B.log; B.log = null; from = mark();
  const hedgePieces = B.hedges; B.hedges = null;
  // ---------- 6. props
  const rp = makeRng(hash(L.seed, 'propdetail'));
  for (const p of L.props) {
    yield;
    if (p.kind === 'washline') buildWashline(B, p, terrain);
    else if (!kitTakes(p)) buildProp(B, p, T, season, rp);   // market kit trial (kit=market) draws these
  }
  buildScatterMarkers(B,L,terrain);
  yield* buildGardenDetailsSteps(B, L, terrain, SEAS, season);


  section('props', from); from = mark();
  // ---------- 7. crops and trees
  const rc = makeRng(hash(L.seed, 'crops'));
  B.log = [];
  for (const f of L.fields) { if(!buildPatchCrop(B,f,terrain,season,rc)) buildCrop(B, f, terrain, season, rc); yield; }
  section('fields', from); parts[parts.length - 1].inst = B.log; B.log = null; from = mark();
  B.log = [];
  const rt = makeRng(hash(L.seed, 'treedetail'));
  const nearR = L.R * 1.15;
  // trees in and around the village are built one by one; the forest beyond is one shape per kind,
  // repeated many times (instancing) â€” much lighter, which is what a tablet needs
  const farTrees = [], palms = [], savannaTrees = [];
  for (const t of [...L.trees, ...extraTrees]) {
    yield;
    const near = t.near ?? (Math.hypot(t.x, t.z) < nearR);
    if (savannaKind(t.kind)!==undefined && savannaSource(savannaKind(t.kind))) savannaTrees.push(t);
    else if (t.kind === 'palm') palms.push(t);   // Super Water palms (super-palm.js), near and far alike
    else if (near || t.kind === 'bush' || t.kind === 'bushf') buildTree(B, savannaKind(t.kind)!==undefined ? {...t,kind:'umbrella'} : t, SEAS, season, rt, near);
    else farTrees.push(t);
  }

  section('trees_near', from); parts[parts.length - 1].inst = B.log; B.log = null;
  const mats = res.mats;
  yield;
  // one shape per group (buildings, fields, trees...) so each can be hidden or exported on its own
  const merged = yield* splitBuilderByCategorySteps(B, mats, parts);
  group.add(merged);
  if (hedgePieces.length) {
    const hedges = hedgeCopies(hedgePieces, mats, L.seed);
    (merged.children.find(g => g.name === 'fences') || merged).add(hedges);   // still hidden by the Fences switch
  }
  group.add(scatterModelGroup(L,terrain));
  const kit = marketKitGroup(L, terrain, res);   // market kit trial (kit=market): close / far sets by distance
  if (kit) group.add(kit.group);
  const cozy = cozyList.length ? new CozyVillage(cozyList, res) : null;
  if (cozy) group.add(cozy.group);
  for (const b of boats) {
    yield;
    b.obj = b.builder.finish(mats); delete b.builder;
    b.obj.name = 'floating_boat';
    b.obj.rotation.order = 'YXZ'; b.obj.rotation.y = b.rot;
    b.obj.position.set(b.x, b.y, b.z); group.add(b.obj);
  }
  if (farTrees.length) group.add(instancedForest(farTrees, SEAS, season, mats, L.seed));
  if (palms.length) group.add(palmGrove(palms));
  if (savannaTrees.length) group.add(savannaGrove(savannaTrees));

  // ---------- 8. ground
  yield;
  const { canvas, splat } = yield* paintGroundSteps(L, terrain, SEAS, L.island ? 4096 : 2048, prepared?.surface);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const spTex = new THREE.CanvasTexture(splat); spTex.anisotropy = 4;
  const paveLayer = { cobble: LAYER.cobble, paving: LAYER.flagstone, brick: LAYER.brickpave }[T.square] ?? LAYER.cobble;
  const groundMat = makeGroundMaterial(res.detail, res.gradient, map, spTex, { base: winter ? LAYER.snow : L.surfaceFn ? LAYER.wildgrass : LAYER.grass, pave: paveLayer, dirt: LAYER.dirt, sand: LAYER.sand, field: LAYER.forest });
  const ground = new THREE.Mesh(terrainGeometry(terrain), groundMat);
  ground.receiveShadow = true;
  ground.name = 'ground';
  group.add(ground);
  yield;
  if (!L.island) group.add(skirt(terrain, res));
  yield;




  // ---------- 9. water
  const waterMats = [];
  const depthTex = (sea || rivers.length || L.ponds.length) ? waterDepthTexture(L, terrain, rivers, sea) : null;
  if (sea && !(cfg && cfg.seaWater === false)) {   // the big world draws its own sea
    const n = Math.min(L.island ? 460 : 220, Math.round(L.E / 1.4));
    const m = makeWater({ deep: WC ? WC.deep : winter ? '#4f86a8' : '#1f74b0', shallow: WC ? WC.shallow : winter ? '#9fd0dc' : '#57d0cc', wave: 1, foam: 1, opacity: 0.9, depthTex, E: L.E, minWave: (2 * L.E / n) * 3 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2 * L.E, 2 * L.E, n, n).rotateX(-Math.PI / 2), m);
    sea.position.y = 0.02; sea.receiveShadow = true; group.add(sea); waterMats.push(m);
    // open sea all the way to the horizon: a big square with the map cut out of it, fewer points
    const far = 9 * L.E, shape = new THREE.Shape([new THREE.Vector2(-far, -far), new THREE.Vector2(far, -far), new THREE.Vector2(far, far), new THREE.Vector2(-far, far)]);
    shape.holes.push(new THREE.Path([new THREE.Vector2(-L.E, -L.E), new THREE.Vector2(-L.E, L.E), new THREE.Vector2(L.E, L.E), new THREE.Vector2(L.E, -L.E)]));
    const m2 = makeWater({ deep: WC ? WC.deep : winter ? '#4f86a8' : '#1f74b0', shallow: WC ? WC.deep : winter ? '#4f86a8' : '#1f74b0', wave: 0, foam: 0, opacity: 1 });
    m2.transparent = false;
    const outer = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), m2);
    outer.position.y = 0.02; group.add(outer); waterMats.push(m2);
  }
  if (rivers.length && !(cfg && cfg.riverWater === false)) {
    const m = makeWater({ deep: WC ? WC.deep : winter ? '#5a8aa8' : '#2a86b8', shallow: WC ? WC.shallow : winter ? '#a8d4de' : '#5cc8c8', wave: 0.12, flow: 1, foam: 0.35, opacity: 0.92, depthTex, E: L.E, bands: 0 });
    for (const rv of rivers) group.add(riverMesh(rv, m));
    waterMats.push(m);
  }
  const pondMat = !L.ponds.length ? null : winter
    ? makeWater({ deep: '#cfe6f0', shallow: '#eef7fb', wave: 0, foam: 0, opacity: 0.96 })
    : makeWater({ deep: WC ? WC.deep : '#2f8ab0', shallow: WC ? WC.shallow : '#62c8c0', wave: 0.05, foam: 0.6, opacity: 0.9, depthTex, E: L.E, bands: 0 });
  if (pondMat) waterMats.push(pondMat);
  for (const p of L.ponds) {
    const m = pondMat;
    const disc = new THREE.Mesh(new THREE.RingGeometry(0, p.r * 1.3 + 1, 40, 8).rotateX(-Math.PI / 2), m);
    disc.position.set(p.x, p.level, p.z); group.add(disc);
  }
  if (mats.water) waterMats.push(mats.water);

  // ---------- 10. rocks (your low-poly rock models, drawn in batches)
  if (res.rocks && res.rocks.length && L.rocks.length) {
    const byV = res.rocks.map(() => []);
    for (const r of L.rocks) byV[r.v % res.rocks.length].push(r);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    res.rocks.forEach((rk, i) => {
      const list = byV[i];
      if (!list.length) return;
      const im = new THREE.InstancedMesh(rk.geo, winter ? rk.matSnow : rk.mat, list.length);
      list.forEach((r, j) => {
        const s = (r.s * 2) / rk.size;
        e.set((rk.flat ? 0 : 0), r.rot, 0); q.setFromEuler(e);
        im.setMatrixAt(j, m4.compose(v.set(r.x, r.y - rk.base * s - 0.15 * s * rk.size, r.z), q, sc.set(s, s, s)));
      });
      im.castShadow = true; im.receiveShadow = true;
      group.add(im);
    });
  }

  // ---------- 11. moving parts
  const spinners = [], beams = [];
  resetLighthouseLights();
  for (const a of anim) {
    yield;
    if (a.beam) {
      // which directions look out over the sea (the light only shines there, never onto the village)
      const sea = [];
      for (let i = 0; i < 32; i++) {
        const ang = i / 32 * Math.PI * 2;
        let wet = 0;
        for (const d of [30, 45, 60, 75, 90]) if (terrain.sample(a.world.x + Math.cos(ang) * d, a.world.z - Math.sin(ang) * d) < 0) wet++;
        sea.push(wet / 5);
      }
      const bm = makeLighthouse(a.world, beams.length * 1.3, sea);
      group.add(bm); beams.push(bm);
      continue;
    }
    const mesh = a.builder.finish(mats);
    const pivot = new THREE.Object3D(); pivot.position.copy(a.world); pivot.rotation.y = a.rotY;
    const inner = new THREE.Object3D(); inner.add(mesh); pivot.add(inner);
    group.add(pivot);
    spinners.push({ obj: inner, axis: a.axis, speed: a.speed });
  }

  // ---------- 12. lamp glows + chimney smoke
  const glows = glowPoints(B.glows);
  group.add(glows);
  const smoke = L.feat.smoke ? smokeSystem(B.smoke, makeRng(hash(L.seed, 'smoke'))) : null;
  if (smoke) group.add(smoke.points);

  let verts = 0;
  group.traverse(o => { if (o.isMesh && o.geometry.attributes.position) verts += o.geometry.attributes.position.count * (o.isInstancedMesh ? o.count : 1); });
  complete = true;
  return {
    group, terrain, boats, spinners, beams, glows, smoke, waterMats, groundCanvas: canvas, merged, cozy, kit,
    stats: { ms: Math.round(performance.now() - t0), tris: Math.round(verts / 3), houses: L.buildings.filter(b => ['house', 'cottage', 'townhouse', 'farmhouse', 'inn', 'hall', 'bakery'].includes(b.kind)).length, trees: L.trees.length + extraTrees.length },
  };
  } finally {
    if (!complete) disposeWorldBuild(group);
  }
}

// Only resources owned by this build: shared tree shapes and the renderer's materials survive.
export function disposeWorldBuild(group) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  group.traverse(o => {
    if (o.userData.cozyDispose) o.userData.cozyDispose();   // cozy buildings: batches + Optimized buildings
    if (o.isInstancedMesh || (o.isBatchedMesh && o._matricesTexture)) o.dispose();   // instance attributes belong to this build, even when its shape is shared
    if (o.geometry && !o.geometry.userData.shared) geometries.add(o.geometry);
    for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
      if (m.userData.shared) continue;
      materials.add(m);
      for (const tex of [m.map, m.splatTexture, m.userData.uniforms?.uDepthTex?.value]) if (tex) textures.add(tex);
    }
  });
  for (const g of geometries) g.dispose();
  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
}

function terrainGeometry(t) {
  const n1 = t.N + 1, E = t.E;
  const pos = new Float32Array(n1 * n1 * 3), uv = new Float32Array(n1 * n1 * 2);
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
    const k = j * n1 + i;
    pos[k * 3] = -E + i * t.step; pos[k * 3 + 1] = t.h[k]; pos[k * 3 + 2] = -E + j * t.step;
    uv[k * 2] = i / t.N; uv[k * 2 + 1] = 1 - j / t.N;
  }
  const idx = new Uint32Array(t.N * t.N * 6);
  let o = 0;
  for (let j = 0; j < t.N; j++) for (let i = 0; i < t.N; i++) {
    const a = j * n1 + i, b = a + 1, c = a + n1, d = c + 1;
    idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

// earth sides so the map looks like a tidy diorama tile
function skirt(t, res) {
  const n1 = t.N + 1, E = t.E;
  let mn = Infinity; for (const h of t.h) mn = Math.min(mn, h);
  const bottom = mn - 6;
  const B = new Builder();
  const edges = [[i => [i, 0]], [i => [t.N, i]], [i => [t.N - i, t.N]], [i => [0, t.N - i]]];
  for (const [f] of edges) {
    for (let i = 0; i < t.N; i++) {
      const [a0, b0] = f(i), [a1, b1] = f(i + 1);
      const p0 = [-E + a0 * t.step, t.h[b0 * n1 + a0], -E + b0 * t.step], p1 = [-E + a1 * t.step, t.h[b1 * n1 + a1], -E + b1 * t.step];
      const q0 = [p0[0], bottom, p0[2]], q1 = [p1[0], bottom, p1[2]];
      const mid = [p0[0], Math.min(p0[1], p1[1]) - 0.6, p0[2]], mid1 = [p1[0], Math.min(p0[1], p1[1]) - 0.6, p1[2]];
      B.quad(mid, mid1, p1, p0, '#6f9a45', 'solid', true);
      B.quad(q0, q1, mid1, mid, '#8a6446', 'solid', true);
    }
  }
  const g = B.finish(res.mats, { castShadow: false });
  return g;
}

// How deep the water is at every ground point (sea level 0, river level, pond level), squeezed into a
// small picture the water shader reads: 0 = 1 m above the water, 255 = 8 m deep.
function waterDepthTexture(L, t, rivers, sea) {
  const n1 = t.N + 1, lv = new Float32Array(n1 * n1).fill(sea ? 0 : -1e9);
  const best = new Float32Array(n1 * n1).fill(1e9);
  for (const rv of rivers) {
    const P = rv.path.pts, hw = rv.hw;
    for (let i = 0; i < P.length; i++) {
      t._each(P[i][0], P[i][1], hw + 4, (k, x, z) => {
        const d = Math.hypot(x - P[i][0], z - P[i][1]);
        if (d < best[k] && d < hw + 4) { best[k] = d; lv[k] = Math.max(sea ? 0 : -1e9, rv.levels[i]); }
      });
    }
  }
  for (const p of L.ponds) t._each(p.x, p.z, p.r * 1.3 + 3, (k, x, z) => { if (Math.hypot(x - p.x, z - p.z) < pondRadius(p, Math.atan2(z - p.z, x - p.x)) + 2) lv[k] = p.level; });
  const data = new Uint8Array(n1 * n1 * 4);
  for (let k = 0; k < n1 * n1; k++) {
    const depth = lv[k] - t.h[k];
    const v = Math.max(0, Math.min(255, Math.round(((depth + 1) / 9) * 255)));
    data[k * 4] = v; data[k * 4 + 1] = v; data[k * 4 + 2] = v; data[k * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n1, n1, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function riverMesh(river, mat) {
  const P = river.path.pts, Lv = river.levels, w = river.hw + 1.4;
  const pos = [], idx = [], flow = [];
  // cut across the river too, so the gentle waves have points to move
  const across = 4;
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l, y = Lv[i] + 0.02;
    for (let j = 0; j <= across; j++) {
      const o = -w + (2 * w * j) / across;
      pos.push(P[i][0] + nx * o, y, P[i][1] + nz * o);
      flow.push(river.path.cum[i]);
    }
    if (i > 0) {
      const r0 = (i - 1) * (across + 1), r1 = i * (across + 1);
      for (let j = 0; j < across; j++) idx.push(r0 + j, r0 + j + 1, r1 + j, r0 + j + 1, r1 + j + 1, r1 + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('flowV', new THREE.Float32BufferAttribute(flow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure normals face up whatever the winding
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  const m = new THREE.Mesh(g, mat); m.material.side = THREE.DoubleSide; m.receiveShadow = true;
  return m;
}

const GLOW_VS = `attribute float aSize; attribute vec3 aCol; varying vec3 vC; uniform float uScale;
void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const GLOW_FS = `uniform float uOpacity; varying vec3 vC;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; gl_FragColor = vec4(vC * a * uOpacity, 1.0); }`;
function glowPoints(list) {
  const g = new THREE.BufferGeometry();
  const pos = [], size = [], colr = [];
  const c = new THREE.Color();
  for (const p of list) { pos.push(p.x, p.y, p.z); size.push(p.size); c.set(p.color); colr.push(c.r, c.g, c.b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(colr, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 0 }, uScale: { value: 500 } }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'glows';
  return pts;
}

const SMOKE_VS = `attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale;
void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const SMOKE_FS = `varying float vA; uniform vec3 uColor;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.15, d) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }`;
function smokeSystem(emitters, rng) {
  const src = emitters.filter(() => rng() < 0.55).slice(0, 70);
  const per = 9, n = src.length * per;
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 500 }, uColor: { value: new THREE.Color('#e8e8ec') } }, vertexShader: SMOKE_VS, fragmentShader: SMOKE_FS, transparent: true, depthWrite: false });
  const points = new THREE.Points(g, m); points.frustumCulled = false;
  const phase = src.map(() => rng());
  return {
    points,
    update(t) {
      for (let e = 0; e < src.length; e++) for (let k = 0; k < per; k++) {
        const i = e * per + k;
        const life = ((t * 0.12 + phase[e] + k / per) % 1);
        const [x, y, z] = src[e];
        pos[i * 3] = x + life * 2.2 + Math.sin(life * 6 + e) * 0.3;
        pos[i * 3 + 1] = y + life * 6;
        pos[i * 3 + 2] = z + life * 0.8;
        size[i] = 0.8 + life * 3.2;
        alpha[i] = Math.sin(life * Math.PI) * 0.45;
      }
      g.attributes.position.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true;
    },
  };
}

// Palms: Super Water's palm in its three looks, each look drawn once for every palm that uses it
function palmGrove(list) {
  const g = new THREE.Group(); g.name = 'palms';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const byLook = PALM_LOOKS.map(() => []);
  for (const t of list) byLook[((Math.floor(t.x * 7.3) ^ Math.floor(t.z * 3.7)) >>> 0) % PALM_LOOKS.length].push(t);
  byLook.forEach((ts, look) => {
    if (!ts.length) return;
    const im = new THREE.InstancedMesh(palmShape(look, 'near'), palmMaterials(), ts.length);
    ts.forEach((t, i) => {
      e.set(0, (t.x * 12.9898 + t.z * 78.233) % 6.283, 0); q.setFromEuler(e);
      im.setMatrixAt(i, m4.compose(v.set(t.x, t.y - 0.15, t.z), q, s.setScalar(t.s || 1)));
      const k = 0.9 + (((t.x * 7.7 + t.z * 3.3) % 1 + 1) % 1) * 0.2;
      im.setColorAt(i, c.setRGB(k, k, k));
    });
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    g.add(im);
  });
  return g;
}

// The far forest: a few ready-made trees per kind, each drawn thousands of times in one go.
// Village hedges as shared copies: 3 leafy pieces built once (props.js hedge look), each copy stretched to its
// own length and tinted (one baked clump per metre of hedge was the biggest part of a village: 20 MB).
function hedgeCopies(pieces, mats, seed) {
  const g = new THREE.Group(); g.name = 'hedges';
  const VAR = 3, REF = 1.1 * 0.62 + 0.26;   // the piece is built for a 1.1 m stretch and scaled to the rest
  const byVar = new Map();
  for (const p of pieces) {
    const k = p.color + ':' + ((Math.round(p.x * 7.3 + p.z * 13.1) % VAR + VAR) % VAR);
    if (!byVar.has(k)) byVar.set(k, []);
    byVar.get(k).push(p);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  for (const [k, list] of byVar) {
    const [color, vi] = k.split(':');
    const TB = new Builder(makeRng(hash(seed, 'hedgevar', k)));
    TB.jit = 0; TB.mat = 6;
    leafClump(TB, 0, 0, 0, { rx: 0.52, ry: 0.5, rz: REF, leaves: 24, leaf: 0.5, core: 0.58, color, seed: 17 + 31 * +vi });
    for (const part of TB.finish(mats).children) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
      list.forEach((p, i) => {
        e.set(0, p.ry, 0); q.setFromEuler(e);
        im.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z), q, s.set(1, 1, p.rz / REF)));
        im.setColorAt(i, c.setRGB(p.tint, p.tint, p.tint));
      });
      im.castShadow = part.castShadow; im.receiveShadow = true;
      im.customDepthMaterial = part.customDepthMaterial;   // leaf-shaped shadows, as before
      im.computeBoundingSphere();
      g.add(im);
    }
  }
  return g;
}

function instancedForest(trees, SEAS, season, mats, seed) {
  const g = new THREE.Group();
  const VAR = 3;
  const byKey = new Map();
  const r = makeRng(hash(seed, 'forestvar'));
  for (const t of trees) {
    const key = t.kind + ':' + Math.floor(r() * VAR);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(t);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  for (const [key, list] of byKey) {
    const kind = key.split(':')[0];
    const TB = new Builder(makeRng(hash(seed, 'fv', key)));
    TB.jit = 0;
    buildTree(TB, { x: 0, y: 0.1, z: 0, kind, s: 1 }, SEAS, season, TB.rng, false);
    const geo = TB.finish(mats).children[0].geometry;
    const im = new THREE.InstancedMesh(geo, mats.solid, list.length);
    list.forEach((t, i) => {
      e.set(0, (t.x * 12.9898 + t.z * 78.233) % 6.283, 0); q.setFromEuler(e);
      im.setMatrixAt(i, m4.compose(v.set(t.x, t.y, t.z), q, s.set(t.s, t.s * (0.9 + ((t.x * 3.1) % 0.2)), t.s)));
      const k = 0.88 + (((t.x * 7.7 + t.z * 3.3) % 1 + 1) % 1) * 0.24;
      im.setColorAt(i, c.setRGB(k, k, k));
    });
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    g.add(im);
  }
  return g;
}



