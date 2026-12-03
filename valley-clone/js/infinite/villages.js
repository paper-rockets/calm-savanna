// Villages in the infinite world: the Homeland towns (and any you place yourself) are built by the real
// village generator, on the land's own ground, with the land's own rivers and road directions.
// A village is only built while the camera is near, so the world stays light.
// Its ground fades into the open land through a soft wobbly edge; the map's roads are joined to its streets.
import * as THREE from 'three';
import { planVillage, cfgFunctions } from './village-planner.js';
import { unpackPaths, restoreFns, packPaths, plainCfg } from './plan-pack.js';
import { generateLayout } from '../layout.js';
import { buildWorld, buildWorldAsync, disposeWorldBuild } from '../world.js';
import { loadSavannaTrees, savannaGrove } from '../savanna-trees.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from '../savanna-tree-data.js';
import { shapeFor, kindMaterial } from './forests.js';
import { THEMES } from '../themes.js';
import { makeRng, hash } from '../rng.js';
import { obb, obbOverlap, Path } from '../geom.js';
import { loadDetailTextures, toonGradient, makeToon, makeWater, DETAIL } from '../toon.js';
import { makeRocks } from '../rocks.js';
import { extentFor, edgeMetric, edgeAt, wobbleSeed, EDGE_GLSL } from './village-plan.js';
import { villageConnectors } from './countryside.js';
import { WORN_UNIFORMS, WORN_GLSL, RAGGED_EDGE_GLSL, EDGE_COLOUR_GLSL, EDGES_NEW } from './village-worn.js';
import { riverFit } from './continent-towns.js';
import { Builder } from '../builder.js';
import { makeSpec } from '../buildings.js';
import { buildSavannaProxy } from '../savanna-buildings.js';
import { qualityFor } from './quality.js';
import { buildDetailedBoat } from '../boats.js';
import { prepareCozy, cozyImageGroup } from '../cozy-lod/village.js';
import { cozyStore } from '../cozy-lod/store.js';
export { extentFor };

const LOAD = 750, UNLOAD = 1050, DISCOVER = 3200;  // full detail nearby, simple settlements farther out
export const SIZES = { hamlet: 10, small: 24, village: 42, town: 80 };

function pickType(size, seed) {
  const r = makeRng(hash(seed, 'infinite-type'));
  if (size === 1) return 'cluster';
  if (size <= 2) return 'farm';
  if (size <= 5) return 'cluster';
  if (size <= 14) return 'hamlet';
  if (size >= 60) return 'market';
  return r.pick(['street', 'crossroads', 'green', 'hilltop', 'street', 'green']);
}
function disposeTree(g) {
  g.traverse(o => {
    if (o.userData.cozyDispose) o.userData.cozyDispose();   // cozy buildings: batches + Optimized buildings
    if (o.isInstancedMesh || (o.isBatchedMesh && o._matricesTexture)) o.dispose();   // release this village's instance buffers; shared plant shapes survive
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();   // shared = palm shapes used by every village
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) { if (m.userData && m.userData.shared) continue; if (m.map && m.map.dispose) m.map.dispose(); if (m.splatTexture) m.splatTexture.dispose(); m.dispose(); }
  });
}
// the village's own ground is shown only inside its soft outline (the open land carries on outside it)
function softEdge(W, spec) {
  const ground = W.group.getObjectByName('ground');
  if (!ground) return;
  const i = W.group.children.indexOf(ground), skirt = W.group.children[i + 1];
  if (skirt && !skirt.isMesh && skirt.name !== 'ground') skirt.visible = false;     // the diorama sides are not wanted here
  const m = ground.material, prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uVC = { value: new THREE.Vector2(spec.x, spec.z) };
    sh.uniforms.uVE = { value: spec.E };
    sh.uniforms.uVS = { value: wobbleSeed(spec.id) };
    Object.assign(sh.uniforms, WORN_UNIFORMS);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uVC;\nuniform float uVE, uVS;\n' + WORN_GLSL)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + EDGE_GLSL + RAGGED_EDGE_GLSL)
      .replace('#include <lights_toon_fragment>', EDGE_COLOUR_GLSL + '#include <lights_toon_fragment>');
  };
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '-infinite-edge' + (EDGES_NEW.value ? '-ragged' : '');
}
export class Villages {
  constructor(scene, land, terrain, renderer, camera) {
    this.scene = scene; this.land = land; this.terrain = terrain; this.renderer = renderer; this.camera = camera;
    this.specs = [];                              // { id, x, z, seed, size, theme, type, E, H, name }
    this.live = new Map();                        // id -> { W, group, L, spec, links }
    this.busy = false; this.t = 0; this.visible = true;
    this.res = null;
    this.proxies = new Map();
    this.landVer = 0; this.planId = 0; this.planWait = new Map(); this.planWorker = null;
    this.proxyMat = new THREE.MeshToonMaterial({vertexColors:true, gradientMap:toonGradient()});
    this.proxyMat.userData.shared = true;
  }
  async init() {
    const gradient = toonGradient();
    const [tex] = await Promise.all([loadDetailTextures('assets/tex/', 512), loadSavannaTrees()]);
    DETAIL.value = tex;
    const solid = makeToon(tex, gradient);
    this.res = {
      gradient, detail: tex, rocks: makeRocks(gradient),
      mats: {
        solid,
        glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.55 }),
        glassLit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.55, emissive: '#ffc46a', emissiveIntensity: 0 }),
        glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
        water: makeWater({ deep: '#3f9fc8', shallow: '#7fd4e0', wave: 0, foam: 0, opacity: 0.85 }),
        cloud: new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: toonGradient([0.78, 0.9, 1, 1]) }),
      },
    };
    for (const m of Object.values(this.res.mats)) m.userData.shared = true;
  }
  // a new world: forget everything, then add the towns' flat spots
  setLand(land, specs) {
    for (const v of this.live.values()) this._drop(v);
    for (const id of this.proxies.keys()) this.dropProxy(id);
    this.live.clear(); this.land = land; this.specs = []; land.stamps.length = 0;
    this.discoveredAt = null; this.settled = false;
    this.landVer++; this._initPlanWorker();
    for (const s of specs) this._stamp(s);
    land.stampsChanged && land.stampsChanged();
    if (this.terrain && this.terrain._sendStamps) this.terrain._sendStamps();
  }
  _stamp(s) { this.landVer++; this.specs.push(s); this.land.stamps.push({ id: s.id, x: s.x, z: s.z, E: s.E, H: s.H, n: s.size, t: s.type }); }

  // check a spot and add a village there (not built yet). Returns { spec } or { error }
  placement(x, z, o) {
    const size = o.size, seed = o.seed >>> 0;
    const type = pickType(size, seed), Eplan = extentFor(size, type);
    const E = Eplan;
    for (const p of this.specs) if (Math.hypot(p.x - x, p.z - z) < E + p.E + 20) return { E, error: 'Too close to another village. Leave room for the countryside.' };
    const H0 = this.land.levelAt(x, z, E * 0.5);
    if (!Number.isFinite(H0) || H0 < 4 || this.land.natural(x, z) < 2 || Number.isFinite(this.land.waterAt(x, z))) return { E, H: H0, error: 'That is too close to the water. Pick dry land.' };
    const H = riverFit(this.land, x, z, E, H0);
    let minH = Infinity, maxH = -Infinity;
    for (let dy = -E * 0.6; dy <= E * 0.6; dy += E * 0.3) for (let dx = -E * 0.6; dx <= E * 0.6; dx += E * 0.3) {
      const h = this.land.natural(x + dx, z + dy); minH = Math.min(minH, h); maxH = Math.max(maxH, h);
    }
    if (maxH - minH > 24) return { E, H, error: 'Terrain is too steep and mountainous here. Pick a flatter valley or plateau.' };
    const spec = { id: seed + '_' + Math.round(x) + '_' + Math.round(z), x, z, seed, size, theme: o.theme, type, E, Eplan, H, name: '' };
    return { spec, E, H };
  }
  add(x, z, o) {
    const out = this.placement(x, z, o);
    if (out.error) return out;
    const spec = out.spec;
    this._stamp(spec);
    this.land.stampsChanged && this.land.stampsChanged();
    this.terrain.refreshArea(x, z, spec.E * 4);
    return { spec };
  }
  remove(id) {
    const i = this.specs.findIndex(s => s.id === id); if (i < 0) return;
    const s = this.specs[i]; this.landVer++; this.specs.splice(i, 1);
    const j = this.land.stamps.findIndex(p => p.id === id); if (j >= 0) this.land.stamps.splice(j, 1);
    this.land.stampsChanged && this.land.stampsChanged();
    this.unload(id);
    this.dropProxy(id);
    this.terrain.refreshArea(s.x, s.z, s.E * 3.4);
  }
  _drop(v) {
    this.scene.remove(v.group); disposeTree(v.group);
    if (v.links) { this.scene.remove(v.links); disposeTree(v.links); }
  }
  // one architecture style for every map town (null = each town's own); rebuilds the ones on screen
  setStyle(key) { this.landVer++; this.style = key || null; for (const s of this.specs) if (s.id.startsWith('town_')) { this.unload(s.id); this.dropProxy(s.id); } }
  // the cozy buildings switch changed: every village and far town is made again
  rebuildAll() { this.landVer++; for (const id of [...this.live.keys()]) this.unload(id); for (const id of [...this.proxies.keys()]) this.dropProxy(id); }
  // how many cozy buildings show each size right now (Debug performance overlay)
  cozyStats() { const t = { villages: 0, optimized: 0, low: 0, veryLow: 0, image: 0 }; for (const v of this.live.values()) { const c = v.W.cozy; if (!c) continue; t.villages++; const s = c.stats(); for (const k of ['optimized', 'low', 'veryLow', 'image']) t[k] += s[k]; } return t; }
  unload(id) { const v = this.live.get(id); if (!v) return; this._drop(v); this.live.delete(id); }
  // the generator does the real work: plan the village on the land's ground, then build it
  plan(spec) { return planVillage(this.land, spec, this.style); }
  // the same plan worked out in a background worker (the page keeps drawing). Resolves null when it went stale.
  _initPlanWorker() {
    for (const r of this.planWait.values()) r.resolve(null);
    this.planWait.clear();
    if (!this.planWorker && typeof Worker !== 'undefined') {
      try {
        this.planWorker = new Worker(new URL('./plan-worker.js', import.meta.url), { type: 'module' });
        this.planWorker.onmessage = e => { const r = this.planWait.get(e.data.id); if (r) { this.planWait.delete(e.data.id); r.resolve(e.data); } };
        this.planWorker.onerror = () => { this.planWorker = null; for (const r of this.planWait.values()) r.resolve(undefined); this.planWait.clear(); };
      } catch (e) { this.planWorker = null; }
    }
    const land = this.land;
    this.planWorker && this.planWorker.postMessage({ type: 'init', seed: land.seed, mode: land.mode, continentData: land.t0 || null, style: null, tune: land.use?.tune || null });
  }
  async planAsync(spec) {
    const land = this.land, ver = this.landVer;
    if (!this.planWorker) return this.plan(spec);
    const id = ++this.planId;
    const res = await new Promise(resolve => {
      this.planWait.set(id, { resolve });
      this.planWorker.postMessage({ type: 'plan', id, spec, style: this.style, tune: land.use?.tune || null, stamps: land.stamps.map(({ id, x, z, E, H, n, t }) => ({ id, x, z, E, H, n, t })) });
    });
    if (res === undefined) return this.plan(spec);                       // the worker failed: plan here
    if (res === null || ver !== this.landVer || land !== this.land) return null;
    if (res.error) { console.error(res.error); return this.plan(spec); }
    const cfg = { ...res.cfg, ...cfgFunctions(land, spec) };
    return { L: restoreFns(unpackPaths(res.L), cfg), cfg };
  }
  build(spec, planned) {
    const {L,cfg}=this.proxies.get(spec.id) || planned || this.plan(spec), ox=spec.x,oz=spec.z,land=this.land;
    const W = buildWorld(L, cfg, this.res);
    return this._attach(spec, L, W, land);
  }
  async buildAsync(spec, planned) {
    const land = this.land, ver = this.landVer, style = this.style, quality = this.quality;
    const valid = () => land === this.land && ver === this.landVer && style === this.style && quality === this.quality && this.specs.includes(spec) && !this.live.has(spec.id) && Math.hypot(spec.x-this.camera.position.x, spec.z-this.camera.position.z, this.camera.position.y-spec.H) < (this.quality?.villageUnload || UNLOAD);
    const plan = this.proxies.get(spec.id) || planned || await this.planAsync(spec);
    if (!plan || !valid()) return null;
    await prepareCozy(plan.L).catch(e => { console.warn('Cozy buildings not ready', e); return null; });
    if (!valid()) return null;
    const prepared = await this.prepareAsync(spec, plan);
    if (!valid()) return null;
    const slices = [];
    const W = await buildWorldAsync(plan.L, plan.cfg, this.res, { valid, prepared, onSlice: ms => slices.push(ms) });
    if (!W) return null;
    if (!valid()) { disposeWorldBuild(W.group); return null; }
    W.stats.buildSlices = { count: slices.length, maxMs: Math.max(...slices), cpuMs: slices.reduce((a,b)=>a+b,0) };
    return this._attach(spec, plan.L, W, land);
  }
  async prepareAsync(spec, plan) {
    if (!this.planWorker) return null;                  // incremental page recipe is the fallback
    const id = ++this.planId;
    const response = await new Promise(resolve => {
      this.planWait.set(id, { resolve });
      this.planWorker.postMessage({ type: 'prepare', id, spec, L: packPaths(plan.L), cfg: plainCfg(plan.cfg), style: this.style, tune: this.land.use?.tune || null, stamps: this.land.stamps.map(({ id, x, z, E, H, n, t }) => ({ id, x, z, E, H, n, t })) });
    });
    if (response?.error) { console.error(response.error); return null; }
    if (response?.prepared?.rivers) unpackPaths(response.prepared.rivers);
    return response?.prepared || null;
  }
  _attach(spec, L, W, land) {
    const ox = spec.x, oz = spec.z;
    softEdge(W, spec);
    W.group.position.set(ox, 0.05, oz);
    // shown only once its shaders are ready (warm): compiling them on first draw froze the flight for seconds
    W.group.visible = false;
    this.scene.add(W.group);
    const links = villageConnectors(spec, L, land, this.res);
    if (links) { links.visible = false; this.scene.add(links); }
    this.live.set(spec.id, { W, group: W.group, L, spec, links, warming: true });
    if (!spec.name) spec.name = L.name; spec.style = THEMES[L.themeKey].label; spec.homes = W.stats.houses;
    return spec;
  }
  // a full village counts as shown only once its shaders are compiled (until then its proxy stays up)
  shown(id) { const l = this.live.get(id); return !!l && !l.warming; }
  async warm(v) {
    if (!v) return;
    try {
      // compile for the target the frame is really drawn into (post layer = linear colour, a different shader)
      const R = this.renderer, before = R.getRenderTarget(), target = this.compileTarget ? this.compileTarget() : null;
      R.setRenderTarget(target);
      const jobs = [R.compileAsync(v.group, this.camera, this.scene)];
      if (v.links) jobs.push(R.compileAsync(v.links, this.camera, this.scene));
      R.setRenderTarget(before);
      await Promise.all(jobs);
    } catch (e) { /* compile errors show on first draw anyway */ }
    if (this.live.get(v.spec.id) !== v) return;          // unloaded while compiling
    v.warming = false;
    v.group.visible = this.visible; if (v.links) v.links.visible = this.visible;
    const proxy = this.proxies.get(v.spec.id); if (proxy) proxy.group.visible = false;
  }
  dropProxy(id) {
    const p=this.proxies.get(id); if(!p)return;
    this.scene.remove(p.group);disposeTree(p.group);this.proxies.delete(id);
  }
  buildProxy(spec, planned) {
    const {L,cfg}=planned || this.plan(spec), B=new Builder(makeRng(hash(spec.seed,'proxy'))), T=THEMES[L.themeKey];
    // Ground stays in the terrain renderer so its distant colour and LOD match.
    // A merged mesh carries streets, copses and recognizable roof silhouettes.
    const point=(x,z,lift=.06)=>[x,this.land.height(spec.x+x,spec.z+z)+lift,z];
    for(const rd of L.roads){
      let prev=null;
      for(let d=0;d<=rd.path.len;d+=3){const p=rd.path.at(d),hw=rd.width/2;
        const row=[point(p.x+p.nx*hw,p.z+p.nz*hw,.12),point(p.x-p.nx*hw,p.z-p.nz*hw,.12)];
        if(prev)B.quad(prev[0],prev[1],row[1],row[0],'#b6a788','solid',true);prev=row;
      }
    }
    const packTrees=[];
    for(const t of L.trees){
      const y=cfg.heightFn(t.x,t.z),h=5*t.s,def=PACK_BY_KIND[PACK_KIND_BY_KEY[t.kind]];
      if(def){if(!def.nearOnly)packTrees.push({...t,y});continue;}
      B.boxB(t.x,y,t.z,.35*t.s,h*.65,.35*t.s,'#80674e');
      if(t.kind==='cone')B.cone(t.x,y+h*.25,t.z,1.8*t.s,h,'#61865b',4);
      else B.sphere(t.x,y+h*.75,t.z,2*t.s,2.4*t.s,2*t.s,'#708d5b');
    }
    const cozyFar=[];
    for(const b of L.buildings){
      const pick=L.cozyPlan&&L.cozyPlan.picks.get(b.id);
      if(pick&&cozyStore.get(pick.key,'img')){cozyFar.push({b,pick,y:cfg.heightFn(b.x,b.z)+.05});continue;}   // Image Low of the cozy building
      const s=makeSpec(b,T,L.themeKey,'summer',makeRng(hash(L.seed,'spec',b.id,0)));
      const y=cfg.heightFn(b.x,b.z)+.05, h=s.plinth+s.floors*s.floorH;
      B.push(b.x,y,b.z,b.rot);
      if(s.architecture==='savanna'){buildSavannaProxy(B,b,s);B.pop();continue;}
      B.boxB(0,0,0,b.w,h,b.d,s.wallCols[0]);
      if(s.roof.type==='flat')B.box(0,h+.15,0,b.w+.3,.3,b.d+.3,s.roof.color);
      else {
        const x=b.w/2+.25,z=b.d/2+.25,rise=Math.min(b.d,b.w)*s.roof.pitch*.5;
        B.quad([-x,h,-z],[x,h,-z],[x,h+rise,0],[-x,h+rise,0],s.roof.color,'solid',true);
        B.quad([-x,h+rise,0],[x,h+rise,0],[x,h,z],[-x,h,z],s.roof.color,'solid',true);
        B.tri([-x,h,-z],[-x,h+rise,0],[-x,h,z],s.wallCols[0]);
        B.tri([x,h,z],[x,h+rise,0],[x,h,-z],s.wallCols[0]);
      }
      B.pop();
    }
    // the harbour boats too, so a coast village shows its boats from far off (same boats as the full village)
    for(const [i,bt] of L.boats.entries())if(!bt.river)buildDetailedBoat(B,bt,T.boats,makeRng(hash(L.seed,'boatdetail',i)),.1);
    const group=B.finish({solid:this.proxyMat},{castShadow:false});
    if(packTrees.length)group.add(savannaGrove(packTrees,{geometryFor:(kind,look)=>shapeFor(kind*2+look,2),materialFor:(kind,look)=>kindMaterial(kind*2+look,2),castShadow:false}));
    if(cozyFar.length)group.add(cozyImageGroup(cozyFar,this.res));
    group.position.set(spec.x,0,spec.z);group.name='village_lod';
    const links=villageConnectors(spec,L,this.land,this.res);if(links){links.position.set(-spec.x,0,-spec.z);group.add(links);}
    group.visible=this.visible&&!this.shown(spec.id);this.scene.add(group);
    this.proxies.set(spec.id,{group,L,cfg});
  }
  setVisible(v) {
    if (this.visible === v) return;
    this.visible = v;
    for(const [id,p] of this.proxies)p.group.visible=v&&!this.shown(id);
    for (const l of this.live.values()) { l.group.visible = v && !l.warming; if (l.links) l.links.visible = v && !l.warming; }
  }
  setQuality(mode){this.quality=qualityFor(mode);}
  // Hull waterline is at local y=0. Sample bow/stern and port/starboard so
  // moored boats rise, pitch and roll with the same spectrum as their water.
  floatBoats(water, t, dt) {
    const blend = 1-Math.exp(-dt*5);
    for (const v of this.live.values()) for (const b of v.W.boats || []) {
      if (!v.group.visible) continue;
      const x=v.group.position.x+b.x, z=v.group.position.z+b.z;
      const wave = b.river ? water.ffts.river : water.fft;
      const depth = Math.max(0,b.y-this.land.height(x,z));
      const damping = b.river ? 0.25 : THREE.MathUtils.smoothstep(depth,0,5);
      const height = (sx,sz) => water.heightForBoat?.(sx,sz,t,b.y,b.river) ?? wave.height(sx,sz,t)*damping;
      const sn=Math.sin(b.rot), cs=Math.cos(b.rot), length=1.6*b.scale, beam=.65*b.scale;
      const bow=height(x+sn*length,z+cs*length), stern=height(x-sn*length,z-cs*length);
      const right=height(x+cs*beam,z-sn*beam), left=height(x-cs*beam,z+sn*beam);
      const y=b.y+(bow+stern+right+left)*.25;
      b.obj.position.y += (y-b.obj.position.y)*blend;
      b.obj.rotation.x += (THREE.MathUtils.clamp((stern-bow)/(length*2),-.16,.16)-b.obj.rotation.x)*blend;
      b.obj.rotation.z += (THREE.MathUtils.clamp((right-left)/(beam*2),-.13,.13)-b.obj.rotation.z)*blend;
      b.obj.position.x=b.x+Math.sin(t*.7+b.x)*.07*damping;
      b.obj.position.z=b.z+Math.cos(t*.6+b.z)*.07*damping;
    }
  }
  // build villages that came close, drop the ones far away, and animate the live ones
  async update(cam, dt, onBuilt) {
    this.t += dt;
    const ps = this.renderer.domElement.clientHeight * this.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    for (const [, v] of this.live) {
      const W = v.W;
      for (const s of W.spinners) s.obj.rotation[s.axis] += s.speed * dt;
      for (const m of W.waterMats) if (m.userData.time) m.userData.time.value = this.t;
      if (W.smoke) { W.smoke.update(this.t); W.smoke.points.material.uniforms.uScale.value = ps; }
      if (W.cozy) W.cozy.update(this.camera);
      if (W.kit) W.kit.update(this.camera);
      W.glows.material.uniforms.uScale.value = ps;
      W.glows.material.uniforms.uOpacity.value = 0;
    }
    if (this.busy || !this.res) return;
    if (this.land && this.land.settlementsIn && (!this.discoveredAt || Math.hypot(cam.x - this.discoveredAt.x, cam.z - this.discoveredAt.z) > 384)) {
      this.discoveredAt = { x: cam.x, z: cam.z };
      // owner 2026-11-11: no generated villages (the roads and paths of the land stay); old line: this.land.settlementsIn(cam.x - DISCOVER, cam.x + DISCOVER, cam.z - DISCOVER, cam.z + DISCOVER)
      const active = [];
      const activeIds = new Set(active.map(s => s.id)), changed = [];
      for (const s of this.specs.slice()) if (s.id.startsWith('town_inf_') && !activeIds.has(s.id)) {
        this.unload(s.id); this.dropProxy(s.id); this.specs.splice(this.specs.indexOf(s), 1);
        const i = this.land.stamps.findIndex(p => p.id === s.id);
        if (i >= 0) this.land.stamps.splice(i, 1);
        changed.push({x:s.x,z:s.z,r:s.E*4});
      }
      for (const s of active) {
        if (!this.specs.some(p => p.id === s.id)) {
          this._stamp(s);
          changed.push({x:s.x,z:s.z,r:s.E*4});
        }
      }
      if (changed.length) {
        this.land.stampsChanged && this.land.stampsChanged();
        this.terrain.refreshAreas(changed);
      }
    }
    let near = null, nd = this.quality?.villageLoad||LOAD, proxyNear=null, pd=DISCOVER;
    for (const s of this.specs) {
      const d = Math.hypot(s.x - cam.x, s.z - cam.z, cam.y-s.H);
      if (!this.proxies.has(s.id) && d<pd) {pd=d;proxyNear=s;}
      if (this.live.has(s.id)) { if (d > (this.quality?.villageUnload||UNLOAD) || cam.y-s.H>650) this.unload(s.id); }
      else if (d < nd && cam.y-s.H<500) { nd = d; near = s; }
      const p=this.proxies.get(s.id);if(p)p.group.visible=this.visible&&!this.shown(s.id)&&d<DISCOVER+400;
    }
    this.settled = !near && !proxyNear && ![...this.live.values()].some(l => l.warming);   // nothing left to build here (loading screen waits for this)
    if (!near && !proxyNear) return;
    this.busy = true;                                    // one village job at a time, spread across frames
    const land=this.land;
    await new Promise(r => setTimeout(r, 30));
    try {
      // one heavy job per turn (a proxy OR a full village), so two never land in the same frame
      if(land===this.land){
        // the planning runs in the background worker; only the building of meshes happens here
        if(proxyNear){const pl=await this.planAsync(proxyNear);if(pl)await prepareCozy(pl.L,['img']).catch(e=>console.warn('Cozy far buildings not ready',e));if(pl&&land===this.land&&this.specs.includes(proxyNear)&&!this.proxies.has(proxyNear.id))this.buildProxy(proxyNear,pl);}
        else if(near){const pl=this.proxies.has(near.id)?null:await this.planAsync(near);if((pl||this.proxies.has(near.id))&&land===this.land&&this.specs.includes(near)&&!this.live.has(near.id)){const built=await this.buildAsync(near,pl);if(built){await this.warm(this.live.get(near.id));if(this.shown(near.id))onBuilt&&onBuilt(near);}}}
      }
    } catch (e) { console.error(e); }
    this.busy = false;
  }
}
