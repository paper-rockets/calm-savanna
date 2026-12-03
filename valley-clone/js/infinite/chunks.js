// Chunked ground: the world is cut into square pieces (chunks). Near pieces are fine, far pieces are coarse.
// Every piece is rebuilt from the land function alone, so pieces appear and vanish as you move, forever.
// The heavy number work (ground, water, roads, trees) runs in background workers (chunk-worker.js),
// so moving never stutters; this file only turns the finished numbers into 3D shapes.
import * as THREE from 'three';
import { chunkData, CHUNK, SINK } from './chunks-data.js';
import { treeGroup, hedgeGroup, splitNear, freeShell } from './forests.js';
import { toonGradient } from '../toon.js';
import { TreeTiles } from './tree-tiles.js';
import { setTreeFar } from './tree-far-fade.js';
import { roadMaterial } from './road-material.js';
import { flatWater } from './super-water/sea.js';
import { GroundTiles } from './ground-tiles.js';
import { qualityFor } from './quality.js';
import { styleLand } from './style-trees.js';
import { shoreResolution } from './shore-survey.js';
import { treeShadowGroup, updateTreeShadows } from './tree-shadows.js';
import { treeBlobGroup, setBlobCamera } from './tree-blob.js';
import { coastRockMesh } from './coast-rock-mesh.js';

export { CHUNK, SINK };
export const LODS = [                             // up to this many chunks away -> this many squares per side
  { d: 1.6, res: 64 },                            // 4 m squares near you
  { d: 3.6, res: 32 },
  { d: 7.5, res: 16 },
  { d: Infinity, res: 8 },                        // 32 m squares at the horizon
];
export const NEAR_TREES = 70;                     // metres: closer trees are drawn whole
export function lodFor(distChunks) { return LODS.find(l => distChunks <= l.d).res; }

function geometryFrom(d, cx, cz) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(d.col, 3));
  g.setAttribute('aMix', new THREE.BufferAttribute(d.mix, 3));
  if (d.fld) g.setAttribute('aField', new THREE.BufferAttribute(d.fld, 3));
  // rock / sand colour differences: the ground shader moves their edges per pixel (chunks-data.js paintDiffs)
  g.setAttribute('aRockD', new THREE.BufferAttribute(d.drk, 3));
  g.setAttribute('aSandD', new THREE.BufferAttribute(d.dsd, 3));
  g.setAttribute('aCoast', new THREE.BufferAttribute(d.coast, 1));
  g.setAttribute('aBeach', new THREE.BufferAttribute(d.beach, 1));
  g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  // a ball that holds the whole chunk (heights run from deep sea to high peaks)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((cx + 0.5) * CHUNK, 250, (cz + 0.5) * CHUNK), Math.hypot(CHUNK * 0.71, 420));
  return g;
}
// one piece made right here (used when saving files)
export function chunkGeometry(land, cx, cz, res) { return geometryFrom(chunkData(land, cx, cz, res), cx, cz); }

// shared looks for the extra layers on every chunk
const MATS = {};
function mats() {
  if (MATS.road) return MATS;
  MATS.road = roadMaterial();
  MATS.water = flatWater;
  return MATS;
}
function stripMesh(s, mat, sphere, name) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(s.col, 3));
  if (s.waterInfo) g.setAttribute('aWaterInfo', new THREE.BufferAttribute(s.waterInfo, 4));
  if (s.acr) g.setAttribute('aRoadAcross', new THREE.BufferAttribute(s.acr, 2));
  g.setIndex(new THREE.BufferAttribute(s.idx, 1));
  g.computeVertexNormals();
  g.boundingSphere = sphere;
  const m = new THREE.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false;
  return m;
}

// keeps the right pieces alive around the camera
export class Terrain {
  constructor(scene, land, material, radiusChunks = 12, waterMaterial = null) {
    this.waterMaterial = waterMaterial; this.scene = scene; this.land = land; this.material = material; this.radius = radiusChunks;
    this.group = new THREE.Group(); scene.add(this.group);
    this.qualityMode='balanced';this.quality=qualityFor(this.qualityMode);
    this.groundTiles=new GroundTiles(this.group,material);
    this.treeTiles = new TreeTiles(scene);           // far trees, one batch per shape per 1 km tile
    this.chunks = new Map();                       // "cx,cz" -> { mesh, res }
    this.inflight = new Map();                     // "cx,cz" -> res being built
    this.want = new Map();
    this.shoreCache = new Map();
    this.ver = 0;
    this.valleyShadeRevision = 0;
    this.keyGen = new Map();                       // "cx,cz" -> redo count: a village stamp redoes only its own pieces, not every job
    this.onChange = null;                          // called when the set of finished pieces changes
    this.treesVisible = true;
    this.showTrees = true;
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    this.workers = [];
    this.respawns = 0;
    for (let i = 0; i < n; i++) this.workers.push(this._spawn());
    this._init();
  }
  // one background worker. If it crashes or fails to start (seen on the phone: "worker error", loading stuck at 82-89 %), the dead worker is
  // replaced by a fresh one and every job in flight is asked for again, so a pieces-never-arrive stall cannot happen (at most 8 replacements)
  _spawn() {
    const w = new Worker(new URL('./chunk-worker.js', import.meta.url), { type: 'module' });
    const o = { w, busy: 0 };
    w.onmessage = e => this._done(o, e.data);
    w.onerror = e => {
      e.preventDefault?.();
      this.workerError = (e.message || 'worker error') + ' ' + String(e.filename || '').split('/').pop() + ':' + e.lineno + (this.respawns >= 8 ? ' (gave up)' : ' (restarted ' + this.respawns + ')');
      console.error('chunk worker', this.workerError);
      const at = this.workers.indexOf(o);
      if (at < 0 || this.respawns >= 8) { o.busy = Math.max(0, o.busy - 1); return; }
      this.respawns++;
      try { o.w.terminate(); } catch (err) { /* already gone */ }
      const fresh = this._spawn(); this.workers[at] = fresh;
      this._initOne(fresh);
      this.inflight.clear(); this.lastDemand = null;
      for (const q of this.workers) q.busy = 0;
    };
    return o;
  }
  _initOne(o) { o.busy = 0; o.w.postMessage({ type: 'init', seed: this.land.seed, mode: this.land.mode, stamps: this.land.stamps.map(s => ({ ...s })), continentData: this.land.t0 || null, style: this.style || null, tune: this.land.use?.tune || null }); }
  _init() { for (const o of this.workers) { o.busy = 0; o.w.postMessage({ type: 'init', seed: this.land.seed, mode: this.land.mode, stamps: this.land.stamps.map(s => ({ ...s })), continentData: this.land.t0 || null, style: this.style || null, tune: this.land.use?.tune || null }); } }
  _sendStamps() { for (const o of this.workers) o.w.postMessage({ type: 'stamps', stamps: this.land.stamps.map(({ id, x, z, E, H, n, t }) => ({ id, x, z, E, H, n, t })) }); }
  _free(mesh) {
    this.group.remove(mesh);
    this.valleyShadeRevision++;
    if (mesh.userData.key) this.treeTiles.remove(mesh.userData.key);
    if (mesh.userData.key) this.groundTiles.remove(mesh.userData.key);
    mesh.traverse(ch => {
      if (ch.geometry && !ch.isInstancedMesh) ch.geometry.dispose();
      if (ch.isInstancedMesh) { ch.dispose(); if (ch.geometry.userData.shell) freeShell(ch.geometry); }
    });
  }
  // Exact coast/water surveys arrive from the worker that builds this piece.
  // Demand never generates cold hydrology on the animation thread.
  shore(cx, cz) { const key = cx + ',' + cz; return this.shoreCache.get(key) || this.chunks.get(key)?.shore || null; }
  // a village was added or removed: rebuild the pieces it touches
  refreshArea(x, z, r) {
    this.refreshAreas([{ x, z, r }]);
  }
  refreshAreas(areas) {
    // Only pieces under the changed areas are redone (their jobs in flight are ignored when they come back);
    // other jobs stay valid, so a village appearing at start-up no longer throws away all the ground work.
    this.lastDemand = null;
    this._sendStamps();
    for (const {x, z, r} of areas) {
    for (let cz = Math.floor((z - r) / CHUNK); cz <= Math.floor((z + r) / CHUNK); cz++) for (let cx = Math.floor((x - r) / CHUNK); cx <= Math.floor((x + r) / CHUNK); cx++) {
      const k = cx + ',' + cz, c = this.chunks.get(k);
      this.keyGen.set(k, (this.keyGen.get(k) || 0) + 1); this.inflight.delete(k);
      if (this.arrived) this.arrived = this.arrived.filter(m => m.key !== k);
      if (c) { this._free(c.mesh); this.chunks.delete(k); }
      this.shoreCache.delete(k);
    }
    }
    // Old worker jobs still occupy their queue. _done releases those slots.
    this.onChange && this.onChange();
  }
  // a world-wide architecture style changes the trees everywhere: send it on and rebuild all pieces
  setStyle(key) {
    this.style = key || null; this.land.use?.setStyle(styleLand(this.style)); this.ver++; this.inflight.clear(); this.arrived = []; this.lastDemand = null;
    for (const o of this.workers) { o.busy = 0; o.w.postMessage({ type: 'style', style: this.style }); }
    for (const c of this.chunks.values()) this._free(c.mesh);
    this.chunks.clear(); this.shoreCache.clear();
    this.onChange && this.onChange();
  }
  // forest / fields sliders: same full rebuild as a style change, with the new numbers
  setTune(t) {
    this.land.use && this.land.use.setTune(t);
    this.ver++; this.inflight.clear(); this.arrived = []; this.lastDemand = null;
    for (const o of this.workers) { o.busy = 0; o.w.postMessage({ type: 'tune', tune: t }); }
    for (const c of this.chunks.values()) this._free(c.mesh);
    this.chunks.clear(); this.shoreCache.clear();
    this.onChange && this.onChange();
  }
  setLand(land) {
    this.lastDemand=null;
    this.land = land; this.land.use?.setStyle(styleLand(this.style)); this.ver++; this.inflight.clear(); this.arrived = []; this.lastDemand = null;
    for (const c of this.chunks.values()) this._free(c.mesh);
    this.groundTiles.clear();this.treeTiles.clear();
    this.chunks.clear(); this.shoreCache.clear(); this.keyGen.clear(); this._init();
    this.onChange && this.onChange();
  }
  // finished pieces wait here and are put in the scene a few per frame (update), so a burst of arrivals while
  // flying never lands in one frame
  _done(o, m) {
    o.busy = Math.max(0, o.busy - 1);
    if(m.cacheStats)o.cacheStats=m.cacheStats;
    if (m.ver !== this.ver || (m.id || 0) !== (this.keyGen.get(m.key) || 0)) return;
    if (m.shore) {
      if (!this.shoreCache.has(m.key)) this.lastDemand = null;
      this.shoreCache.set(m.key, m.shore);
      if (this.shoreCache.size > 512) this.shoreCache.delete(this.shoreCache.keys().next().value);
    }
    // The worker can sharpen a newly surveyed shoreline before it builds it.
    // Track that actual signature so queued arrivals do not launch duplicate jobs.
    const requested = `${m.requestedRes ?? m.res}:${m.treeRes}`;
    if (this.inflight.get(m.key) === requested) this.inflight.set(m.key, `${m.res}:${m.treeRes}`);
    (this.arrived ??= []).push(m);
  }
  _applyArrived(budgetMs) {
    const q = this.arrived; if (!q || !q.length) return;
    const t0 = performance.now();
    // nearest wanted first
    if (q.length > 1) q.sort((a, b) => (this.want.get(a.key)?.d ?? 1e9) - (this.want.get(b.key)?.d ?? 1e9));
    let n = 0;
    while (q.length && (n === 0 || performance.now() - t0 < budgetMs)) { this._apply(q.shift()); n++; }
  }
  _apply(m) {
    if (m.ver !== this.ver || (m.id || 0) !== (this.keyGen.get(m.key) || 0)) return;
    if(this.inflight.get(m.key)===`${m.res}:${m.treeRes}`)this.inflight.delete(m.key);
    const w = this.want.get(m.key);
    if (!w || w.res !== m.res || w.treeRes !== m.treeRes) return;
    const old = this.chunks.get(m.key);
    const geo = geometryFrom(m.d, w.cx, w.cz), sphere = geo.boundingSphere;
    const mesh = new THREE.Group(); mesh.geometry=geo;
    mesh.name = `chunk_${w.cx}_${w.cz}`; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    const M = mats();
    if (m.d.water && this.waterMaterial) {               // older world types: square water pieces
      const up = new Float32Array(m.d.water.length);
      for (let i = 1; i < up.length; i += 3) up[i] = 1;
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.BufferAttribute(m.d.water, 3));
      wg.setAttribute('normal', new THREE.BufferAttribute(up, 3));
      wg.boundingSphere = sphere;
      const wm = new THREE.Mesh(wg, this.waterMaterial); wm.name = 'water'; wm.renderOrder = 1; mesh.add(wm);
    }
    if (m.d.roads) mesh.add(stripMesh(m.d.roads, M.road, sphere, 'roads'));
    for (const [s, name] of [[m.d.rivers, 'river'], [m.d.lakes, 'lake']]) if (s) { const wm = stripMesh(s, M.water, sphere, name); wm.renderOrder = 1; mesh.add(wm); }
    const treeLod = m.treeRes >= 64 ? 0 : m.treeRes >= 32 ? 1 : m.treeRes >= 16 ? 2 : 3;
    const trees = treeLod === 0 ? treeGroup(m.d.trees, m.treeRes, sphere) : null;   // near: per chunk (whole trees, shadows)
    if (trees) { trees.visible = this.treesVisible; mesh.add(trees); }
    const shadowTrees=m.d.shadowTrees?treeShadowGroup(m.d.shadowTrees,sphere):null;
    if(shadowTrees)mesh.add(shadowTrees);
    const valley = String(this.land.mode).startsWith('island-');
    const blobs = !valley && m.d.shadowTrees ? treeBlobGroup(m.d.shadowTrees, sphere) : null;   // cheap ground patches under near trees
    if(blobs)mesh.add(blobs);
    const coastRocks = coastRockMesh(m.d.coastRocks, this.material.gradientMap, m.res);
    if (coastRocks) mesh.add(coastRocks);
    mesh.userData.key = m.key;
    const hedges = hedgeGroup(m.d.hedges, sphere);
    if (hedges) mesh.add(hedges);
    this.group.add(mesh);
    if (old) this._free(old.mesh);
    this.groundTiles.set(m.key,w.cx,w.cz,geo,m.res);
    if (treeLod > 0) this.treeTiles.set(m.key, w.cx, w.cz, m.d.trees, treeLod);   // after freeing the old piece
    // trees / treeShadows: kept here so the per-frame loops do not search every piece's children by name (measured on the phone)
    this.chunks.set(m.key, { mesh, res: m.res, treeRes: m.treeRes, cx: w.cx, cz: w.cz, shore: m.shore || old?.shore || null, trees, treeShadows: shadowTrees, treeBlobs: blobs, valleyShadeTrees: valley ? m.d.trees : null });
    this.valleyShadeRevision++;
    // Ground coverage changes only when its tile merge is actually displayed.
  }
  setTreesVisible(v) {
    this.showTrees = v;
    this._applyTreeVisibility();
  }
  setMeasuredTreeVisibility(v) {
    this.measuredTreeVisibility = v;
    this._applyTreeVisibility();
  }
  _applyTreeVisibility() {
    const v = this.measuredTreeVisibility ?? this.showTrees;
    if (this.treesVisible === v) return;
    this.treesVisible = v; this.treeTiles.group.visible = v;
    for (const c of this.chunks.values()) { const t = c.trees; if (t) t.visible = v; }
  }
  setQuality(mode) {
    if(mode===this.qualityMode)return;
    this.qualityMode=mode;this.quality=qualityFor(mode);this.lastDemand=null;
    this.ver++;this.inflight.clear();this.arrived=[];
  }
  // Select each tree's detail by 3D distance, even while an old close chunk awaits replacement.
  _nearTrees(cam) {
    // treeNear / treeMid: the owner's own distances from the Trees panel (tree-debug.js), else the quality's
    const near = this.treeNear ?? this.quality.nearTrees, coarseRadius = this.treeMid ?? Math.max(140, near * 2.5);
    const fullRadius = this.measureCloseOff ? 0 : near;
    for (const c of this.chunks.values()) {
      const t = c.trees;
      if (!t || !t.userData.near) continue;
      const last = t.userData.at;
      if (last && t.userData.nearRadius === fullRadius && t.userData.midRadius === coarseRadius && Math.hypot(cam.x - last[0], cam.y - last[1], cam.z - last[2]) < 4) continue;
      splitNear(t, cam.x, cam.z, fullRadius, cam.y, coarseRadius);
      t.userData.at = [cam.x, cam.y, cam.z]; t.userData.nearRadius = fullRadius; t.userData.midRadius = coarseRadius;
    }
  }
  // look around the camera, drop what is far away, and ask the workers for what is missing (nearest first)
  update(cam, lookaheadX = 0, lookaheadZ = 0) {
    const ccx = cam.x / CHUNK - 0.5, ccz = cam.z / CHUNK - 0.5;
    const aheadX=ccx+lookaheadX/CHUNK,aheadZ=ccz+lookaheadZ/CHUNK;
    const R = this.radius;
    const agl = Math.max(0, cam.y - this.land.natural(cam.x, cam.z));
    const altitude = Math.max(0, agl - 80) / CHUNK;
    const last=this.lastDemand;
    let want=this.want;
    if (!last || Math.hypot(ccx-last.x,ccz-last.z)>0.06 || Math.abs(altitude-last.alt)>.2 || last.radius!==R || Math.hypot(aheadX-last.aheadX,aheadZ-last.aheadZ)>.25) {
    want = new Map();
    for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
      const cx = Math.round(ccx) + dx, cz = Math.round(ccz) + dz;
      const d = Math.hypot(cx - ccx, cz - ccz);
      if (d > R + 0.5) continue;
      const visualD=Math.hypot(d,altitude);
      const Q=this.quality;
      const tx=Math.max(0,Math.abs((cx+.5)*CHUNK-cam.x)-CHUNK*.5),tz=Math.max(0,Math.abs((cz+.5)*CHUNK-cam.z)-CHUNK*.5);
      // Full trees only in chunks that actually reach the nearby 3D radius.
      let treeRes=lodFor(visualD*Q.treeScale);
      if(Math.hypot(tx,tz,agl)>(this.treeNear??Q.nearTrees))treeRes=Math.min(32,treeRes);
      let res = lodFor(Math.hypot(d,altitude*.65));
      const sh = this.shore(cx, cz);
      // Unknown shorelines are classified and sharpened in the same worker job.
      // Cached surveys retain the exact existing coastal silhouette policy.
      res = shoreResolution(res, sh, d, Q);
      if(this.qualityMode==='fast')res=Math.min(res,64);
      want.set(cx + ',' + cz, { cx, cz, d, res, treeRes });
    }
    // A small coarse patch ahead is prepared opportunistically after nearby work.
    // Keep the visible circle centred on the camera when changing direction.
    if(Math.hypot(lookaheadX,lookaheadZ)>32)for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
      const cx=Math.round(aheadX)+dx,cz=Math.round(aheadZ)+dz,k=cx+','+cz;
      if(!want.has(k))want.set(k,{cx,cz,d:R+2+Math.hypot(dx,dz),res:8,treeRes:8,prefetch:true});
    }
    this.want = want;
    this.lastDemand={x:ccx,z:ccz,alt:altitude,radius:R,aheadX,aheadZ};
    }
    this._applyArrived(4);
    const groundChanged = this.groundTiles.flush(cam,3);
    this.treeTiles.flush(cam, 3);
    this.treeTiles.cull(cam, setTreeFar(agl));        // the higher you fly, the sooner trees give way to painted woods
    this._nearTrees(cam);
    setBlobCamera(cam, this.qualityMode === 'fast' ? 130 : 200);
    for (const c of this.chunks.values()) {
      if(c.treeBlobs)c.treeBlobs.visible=this.treesVisible&&this.treeShadows!==false&&this.treeBlobsOn!==false;   // treeBlobsOn: cheap shadows switch (tree-debug.js)
      const trees=c.trees;
      if(trees)for(const child of trees.children)child.castShadow=false;
      const shadows=c.treeShadows;
      if(shadows)updateTreeShadows(shadows,cam,this.qualityMode === 'fast' ? 100 : 220,this.treesVisible&&this.treeShadows!==false&&this.treeRealShadowsOn!==false);   // treeRealShadowsOn: tree-debug.js
    }
    let dropped = false;
    for (const [k, c] of this.chunks) {
      if(want.has(k)){c.lastWanted=performance.now();continue;}
      // A bounded one-chunk margin avoids churn when flying or turning at a boundary.
      if(Math.hypot(c.cx-ccx,c.cz-ccz)<R+1.5 && performance.now()-(c.lastWanted||0)<1500)continue;
      this._free(c.mesh);this.chunks.delete(k);this.shoreCache.delete(k);dropped=true;
    }
    if (groundChanged || dropped) this.onChange?.();
    const todo = [];
    for (const [k, w] of want) {
      const have = this.chunks.get(k);
      const signature=`${w.res}:${w.treeRes}`;
      if ((!have || have.res !== w.res || have.treeRes !== w.treeRes) && this.inflight.get(k) !== signature) todo.push([k, w]);
    }
    // missing pieces first (nearest first), then sharper versions of pieces we already show
    todo.sort((a, b) => (Number(!!a[1].prefetch)-Number(!!b[1].prefetch)) || (this.chunks.has(a[0]) - this.chunks.has(b[0])) || a[1].d - b[1].d);
    for (const [k, w] of todo) {
      const o = this.workers.reduce((a, b) => (a.busy <= b.busy ? a : b));
      if (o.busy >= 2) break;                       // keep the workers fed but not flooded
      o.busy++; this.inflight.set(k, `${w.res}:${w.treeRes}`);
      o.w.postMessage({ type: 'build', id: this.keyGen.get(k) || 0, key: k, cx: w.cx, cz: w.cz, res: w.res, treeRes:w.treeRes, distance:w.d, quality:this.qualityMode, prefetch:!!w.prefetch, ver: this.ver });
    }
    return todo.length + this.inflight.size;
  }
}
