// The cozy buildings of one village, drawn in batches: one copy per building shape, every building that uses it
// is just a placement. Each building swaps size by distance from the camera:
//   Optimized (made on the spot, closer than COZY.near) > Low (COZY.low) > Very Low (COZY.vl) > Image Low beyond.
// Very Low and Low share one batch (a building just points at a different shape); Image Low has its own batch per
// family picture. Repeated buildings never load or store their shape twice.
import * as THREE from 'three';
import { cozyStore } from './store.js';
import { familyFor, pickVariant } from './catalog-map.js';
import { cozyPlacement, cozyFootprint } from './placement.js';
import { cozyMaterials, cozyImageMaterial } from './materials.js';
import { COZY } from './settings.js';
import { buildOptimized } from './optimized.js';

const OPT = 0, LOW = 1, VL = 2, IMG = 3;
const STAY = 1.1;                 // a building keeps its finer size until 10% past the switch distance
const KEEP_OPTIMIZED = 3;         // Optimized buildings kept ready per village
const STONE = new THREE.Color('#8f8577');

function setPlan(L, plan) { Object.defineProperty(L, 'cozyPlan', { value: plan, writable: true, configurable: true, enumerable: false }); }

// Pick a harbour building for every plot and load the sizes needed to show the village (Very Low + Image Low).
// The pick is stored on the plan (not copied to the plan worker, not exported) so the proxy and the full village agree.
export async function prepareCozy(L, levels = ['vl', 'img']) {
  if (!COZY.enabled) { setPlan(L, null); for (const b of L.buildings) delete b.cozyFootprint; return null; }
  await cozyStore.ready();
  let plan = L.cozyPlan;
  if (!plan) {
    const family = familyFor(L.themeKey, L.type), picks = new Map(), used = new Map();
    for (const b of L.buildings) { const p = pickVariant(cozyStore.levels, family, b, L.seed, used); if (p) picks.set(b.id, p); }
    plan = { family, picks };
    setPlan(L, plan);
  }
  const keys = new Set([...plan.picks.values()].map(p => p.key));
  await Promise.all([...keys].flatMap(k => levels.map(l => cozyStore.load(k, l))));
  // a building whose shape did not load keeps its old v3 look
  if (levels.includes('vl')) for (const [id, p] of plan.picks) if (!cozyStore.get(p.key, 'vl')) plan.picks.delete(id);
  // Plain footprint data crosses to the plan worker before it prepares the ground.
  for (const b of L.buildings) {
    const pick = plan.picks.get(b.id);
    if (pick) b.cozyFootprint = cozyFootprint(b, pick); else delete b.cozyFootprint;
  }
  return plan;
}

// Where a cozy building stands inside its village: turned like the plot, its front wall on the plot's front edge.
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function cozyMatrix(b, pick, y, out = new THREE.Matrix4()) {
  const s = pick.scale, p = cozyPlacement(b, pick);
  _p.set(p.x, y, p.z);
  return out.compose(_p, _q.setFromAxisAngle(UP, b.rot), _s.setScalar(s));
}
function foundationMatrix(b, pick, y, minH, out = new THREE.Matrix4()) {
  const s = pick.scale, p = cozyPlacement(b, pick), bottom = minH - 0.3;
  _p.set(p.x, bottom, p.z);
  return out.compose(_p, _q.setFromAxisAngle(UP, b.rot), _s.set(pick.body.w * s + 0.1, y + 0.05 - bottom, pick.body.d * s + 0.1));
}
let boxGeo = null;
function foundationBox() {
  if (boxGeo) return boxGeo;
  boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  boxGeo.deleteAttribute('uv');
  const n = boxGeo.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) STONE.toArray(col, i * 3);
  boxGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  boxGeo.setAttribute('surfaceSides', new THREE.BufferAttribute(new Float32Array(n), 1));
  boxGeo.setAttribute('surfaceId', new THREE.BufferAttribute(new Float32Array(n), 1));
  boxGeo.computeBoundingSphere();
  boxGeo.userData.shared = true;
  return boxGeo;
}
const counts = g => [g.attributes.position.count, g.index.count];
function ensureRoom(batch, g) {
  const [v, i] = counts(g);
  if (batch.unusedVertexCount >= v && batch.unusedIndexCount >= i) return;
  batch.setGeometrySize(Math.ceil((batch._maxVertexCount + v) * 1.3), Math.ceil((batch._maxIndexCount + i) * 1.3));
}
// one Image Low batch per family picture
function imageBatches(items, res, castShadow) {
  const mats = cozyMaterials(res), byFamily = new Map();
  for (const it of items) {
    const g = cozyStore.get(it.pick.key, 'img');
    if (!g) continue;
    const family = cozyStore.images[it.pick.key].family;
    if (!byFamily.has(family)) byFamily.set(family, { list: [], shapes: new Map() });
    const f = byFamily.get(family); f.list.push(it); f.shapes.set(it.pick.key, g);
  }
  const out = [];
  for (const [family, f] of byFamily) {
    let v = 0, i = 0;
    for (const g of f.shapes.values()) { const [a, b] = counts(g); v += a; i += b; }
    const batch = new THREE.BatchedMesh(f.list.length, v, i, cozyImageMaterial(mats, family, cozyStore.atlas(family).texture));
    const ids = new Map([...f.shapes].map(([k, g]) => [k, batch.addGeometry(g)]));
    for (const it of f.list) { it.img = { batch, id: batch.addInstance(ids.get(it.pick.key)) }; batch.setMatrixAt(it.img.id, it.matrix); }
    batch.name = 'cozy_image_' + family; batch.castShadow = castShadow; batch.receiveShadow = false;   // the picture holds its light; double-sided shells shadowed themselves dark
    batch.computeBoundingSphere();
    out.push(batch);
  }
  return out;
}

// Far map towns: Image Low only, nothing changes with distance. list = [{ b, pick, y }]
export function cozyImageGroup(list, res) {
  const group = new THREE.Group(); group.name = 'cozy_far';
  const items = list.map(({ b, pick, y }) => ({ pick, matrix: cozyMatrix(b, pick, y) }));
  for (const batch of imageBatches(items, res, false)) group.add(batch);
  return group;
}

const _cam = new THREE.Vector3(), _c = new THREE.Vector3();
// A full village. list = [{ b, pick }]: b.y / b.minH are the plot's ground heights.
export class CozyVillage {
  constructor(list, res) {
    this.group = new THREE.Group(); this.group.name = 'cozy_buildings';
    this.group.userData.cozyDispose = () => this.dispose();
    this.items = list.map(({ b, pick }) => ({
      b, pick, key: pick.key, level: -1, matrix: cozyMatrix(b, pick, b.y),
      centre: new THREE.Vector3(b.x, b.y + pick.info.height * pick.scale * 0.5, b.z), optObj: null,
    }));
    // Very Low + Low batch: every Very Low shape now, Low shapes added when a building first comes close
    const vlShapes = new Map();
    for (const it of this.items) vlShapes.set(it.key, cozyStore.get(it.key, 'vl'));
    const ground = this.items.filter(it => it.b.y - it.b.minH > 0.1);
    let v = 0, i = 0;
    for (const g of [...vlShapes.values(), foundationBox()]) { const [a, b] = counts(g); v += a; i += b; }
    const batch = this.batch = new THREE.BatchedMesh(this.items.length + ground.length, v, i, cozyMaterials(res).vertex);
    this.vlIds = new Map([...vlShapes].map(([k, g]) => [k, batch.addGeometry(g)]));
    this.lowIds = new Map(); this.lowWait = new Set();
    for (const it of this.items) { it.inst = batch.addInstance(this.vlIds.get(it.key)); batch.setMatrixAt(it.inst, it.matrix); }
    if (ground.length) {
      const boxId = batch.addGeometry(foundationBox()), m = new THREE.Matrix4();
      for (const it of ground) batch.setMatrixAt(batch.addInstance(boxId), foundationMatrix(it.b, it.pick, it.b.y, it.b.minH, m));
    }
    batch.name = 'cozy_low_verylow'; batch.castShadow = true; batch.receiveShadow = true;
    batch.computeBoundingSphere();
    this.group.add(batch);
    this.images = imageBatches(this.items, res, true);
    for (const b of this.images) this.group.add(b);
    this.opt = new Map(); this.optWait = new Set(); this.optFailed = new Set();
    this.last = 0; this.lastCam = new THREE.Vector3(Infinity, 0, 0); this.again = true; this.disposed = false;
    for (const it of this.items) this.apply(it, VL);
  }
  // call every frame; the real work happens a few times a second, or at once after a shape has arrived
  update(camera) {
    if (this.disposed || !this.group.parent) return;
    camera.getWorldPosition(_cam); this.group.worldToLocal(_cam);
    const now = performance.now();
    if (!this.again && now - this.last < 250 && _cam.distanceToSquared(this.lastCam) < 1) return;
    this.last = now; this.lastCam.copy(_cam); this.again = false;
    const T = [COZY.near, COZY.low, COZY.vl];
    for (const it of this.items) {
      const d = _c.copy(it.centre).distanceTo(_cam);
      let want = d < T[0] ? OPT : d < T[1] ? LOW : d < T[2] ? VL : IMG;
      if (want === OPT && (!COZY.optimized || this.optFailed.has(it.key))) want = LOW;
      if (want === IMG && !it.img) want = VL;
      if (want > it.level && it.level >= 0 && d < T[it.level] * STAY && !(it.level === OPT && !COZY.optimized)) want = it.level;
      if (want !== it.want || want !== it.level) { it.want = want; this.apply(it, want); }
    }
  }
  apply(it, want) {
    let level = want;
    if (level === OPT && !this.optReady(it)) level = LOW;
    if (level === LOW && !this.lowReady(it)) level = VL;
    if (level !== OPT && it.optObj) { this.group.remove(it.optObj); it.optObj = null; }
    const b = this.batch;
    if (level === OPT) {
      b.setVisibleAt(it.inst, false);
      if (!it.optObj) { it.optObj = this.opt.get(it.key).group.clone(); it.optObj.matrixAutoUpdate = false; it.optObj.matrix.copy(it.matrix); this.group.add(it.optObj); }
      this.opt.get(it.key).used = performance.now();
    } else if (level === IMG) b.setVisibleAt(it.inst, false);
    else { b.setGeometryIdAt(it.inst, level === LOW ? this.lowIds.get(it.key) : this.vlIds.get(it.key)); b.setVisibleAt(it.inst, true); }
    if (it.img) it.img.batch.setVisibleAt(it.img.id, level === IMG);
    it.level = level;
  }
  lowReady(it) {
    if (this.lowIds.has(it.key)) return true;
    if (!this.lowWait.has(it.key)) {
      this.lowWait.add(it.key);
      cozyStore.load(it.key, 'low').then(g => {
        if (this.disposed || !g) return;
        ensureRoom(this.batch, g);
        this.lowIds.set(it.key, this.batch.addGeometry(g));
        this.again = true;
      });
    }
    return false;
  }
  optReady(it) {
    if (this.opt.has(it.key)) return true;
    if (!this.optWait.has(it.key)) {
      this.optWait.add(it.key);
      buildOptimized(it.key).then(opt => {
        this.optWait.delete(it.key);
        if (!opt) { this.again = true; return; }                  // another building was being made: ask again
        if (opt.failed) { this.optFailed.add(it.key); this.again = true; return; }
        if (this.disposed) { opt.dispose(); return; }
        this.opt.set(it.key, opt); opt.used = performance.now();
        this.trimOptimized();
        this.again = true;
      });
    }
    return false;
  }
  // keep the newest few; one still on screen is never dropped
  trimOptimized() {
    if (this.opt.size <= KEEP_OPTIMIZED) return;
    const inUse = new Set(this.items.filter(it => it.optObj).map(it => it.key));
    const old = [...this.opt].filter(([k]) => !inUse.has(k)).sort((a, b) => a[1].used - b[1].used);
    while (this.opt.size > KEEP_OPTIMIZED && old.length) { const [k, o] = old.shift(); o.dispose(); this.opt.delete(k); }
  }
  // put every building back to Very Low / Image (used when the Optimized switch goes off)
  refresh() { for (const it of this.items) it.want = -1; this.again = true; }
  stats() {
    const n = [0, 0, 0, 0];
    for (const it of this.items) n[it.level]++;
    return { optimized: n[OPT], low: n[LOW], veryLow: n[VL], image: n[IMG], shapes: this.vlIds.size, lowShapes: this.lowIds.size };
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const it of this.items) if (it.optObj) { this.group.remove(it.optObj); it.optObj = null; }
    for (const o of this.opt.values()) o.dispose();
    this.opt.clear();
    // the batches themselves are thrown away by the village's own clean-up (a batch can only be disposed once)
  }
}
