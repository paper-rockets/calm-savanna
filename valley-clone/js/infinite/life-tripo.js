// Tripo people: the rigged Tripo models (Tripo/fixed, list in work/npc-mixamo/walker.js) playing real Mixamo moves
// (work/npc-mixamo/anims) in place of the code-made villagers close to the camera. Further away the code-made
// villagers stay (cheap: one draw per kind). Each model is loaded once and copied; each move is baked once per model
// into an ordinary clip (retarget.js bakeClip), a few ms per frame. Fishermen keep the code-made look (they need a rod).
// ?tripo=0 = code-made villagers only, for one visit.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { FILES, SKIRT, url, setup, loadSettings } from '../../work/npc-mixamo/walker.js';
import { loadMove, bakeClip } from '../../work/npc-mixamo/retarget.js';
import { toonGradient } from '../toon.js';
import { hash, makeRng } from '../rng.js';

const FARMERS = ['3d+farmer+character', 'farmer+3d+model', 'elderly+farmer+3d+model', 'farm+boy+3d+model', 'farmer+girl+3d+model'].map(f => FILES.indexOf(f)).filter(i => i >= 0);
const OLD = /elderly|grandmother/;
// walk move and its ground speed (m/s, measured with bakeClip on models 1, 3, 5, 29)
const WALK = { man: ['Walking_Male_Standard', 0.8], woman: ['Walking_Female', 0.95], old: ['Walking_OldMan', 0.3] };
const IDLE = ['Idle', 'Idle_Breathing', 'Look_Around', 'Idle_Happy'];
const FIELD = ['Farm_Pull_Plant_Stand', 'Farm_Dig_Plant_Seeds', 'Farm_Pull_Plant_Kneel', 'Farm_Plant_Kneel', 'Farm_Pick_Fruit_Low', 'Gather_Squat'];
const ACTS = { talk: ['Talking', 'Talking_Chat', 'Arguing'], listen: ['Agreeing', 'Nod_Yes', 'Thinking', 'Idle_Happy'],
  sell: ['Talking', 'Counting', 'Pointing'], buy: ['Agreeing', 'Thinking', 'Look_Around'], dig: FIELD, hoe: FIELD };
const LEVEL = { fast: [20, 45], normal: [40, 70], detailed: [60, 90] };   // most people shown, out to (m)
const FPS = 20, BUDGET = 4, SPARE = 12;   // bake samples per second, bake ms per frame, spare copies kept per model

export class TripoPeople {
  constructor(parent) {
    this.group = new THREE.Group(); this.group.name = 'tripo-people'; parent.add(this.group);
    this.on = new URLSearchParams(location.search).get('tripo') !== '0';
    this.kits = new Map(); this.moves = new Map(); this.clips = new Map(); this.wanted = new Set(); this.jobs = []; this.job = null;
    this.live = new Set(); this.frame = 0; this.shown = 0; [this.max, this.far] = LEVEL.normal;
    this.loader = new GLTFLoader(); this.gradient = toonGradient(); this.settings = this.on ? loadSettings() : null;
  }
  setQuality(q) { [this.max, this.far] = LEVEL[q] || LEVEL.normal; }

  // A model and moves for each person of a village (own random numbers, so the village's other choices stay the same).
  // Walkers get the walk's own pace, so the feet do not slide.
  assign(ents, seed) {
    if (!this.on) return;
    const r = makeRng(hash(seed, 'tripo')), pick = a => a[Math.floor(r() * a.length)];
    const others = FILES.map((f, i) => i).filter(i => !FARMERS.includes(i)); r.shuffle(others);
    const pool = others.slice(0, 6);   // a handful of models per village: each one costs a download and its bakes
    for (const e of ents) {
      if (e.act === 'cast') continue;
      const tm = pick(e.act === 'dig' || e.act === 'hoe' ? FARMERS : pool), f = FILES[tm];
      const kind = OLD.test(f) ? 'old' : SKIRT.has(f) || /girl|maid/.test(f) ? 'woman' : 'man';
      e.tm = tm; e.hs = /boy/.test(f) ? 0.84 : /girl/.test(f) ? 0.9 : OLD.test(f) ? 0.95 : 1;
      if (e.walker) { e.tw = WALK[kind][0]; e.ti = kind === 'old' ? 'Idle_OldMan' : pick(IDLE); e.sp *= WALK[kind][1] * e.hs / 1.05; }
      else e.ti = pick(ACTS[e.act] || IDLE);
    }
  }

  _kit(tm) {   // the loaded model (toon paint), or null while loading
    let k = this.kits.get(tm); if (k) return k.ready ? k : null;
    k = { ready: false, free: [] }; this.kits.set(tm, k);
    Promise.all([this.loader.loadAsync(url(FILES[tm])), this.settings]).then(([g, st]) => {
      const h = new THREE.Group(), p = setup(g.scene, h, FILES[tm], tm, st), paints = new Map();
      h.traverse(m => {
        if (!m.isMesh) return;
        let t = paints.get(m.material);
        if (!t) { t = new THREE.MeshToonMaterial({ map: m.material.map, color: m.material.color, gradientMap: this.gradient }); paints.set(m.material, t); m.material.dispose(); }
        m.material = t;
      });
      Object.assign(k, { h, p, ready: true });
    }).catch(err => { console.warn('Tripo model failed', FILES[tm], err); });
    return null;
  }
  _clip(tm, name) {   // the baked clip, or null while the move loads / bakes
    const key = tm + '|' + name, c = this.clips.get(key); if (c) return c;
    if (!this.wanted.has(key)) {
      this.wanted.add(key); this.jobs.push({ tm, name, key });
      if (!this.moves.has(name)) { this.moves.set(name, null); loadMove(name).then(mv => this.moves.set(name, mv)).catch(err => console.warn('Mixamo move failed', name, err)); }
    }
    return null;
  }
  _bake() {   // a few ms of baking per frame, oldest request first (the nearest people ask first)
    const end = performance.now() + BUDGET;
    while (performance.now() < end) {
      if (!this.job) {
        const i = this.jobs.findIndex(j => this.kits.get(j.tm)?.ready && this.moves.get(j.name));
        if (i < 0) return;
        const j = this.jobs.splice(i, 1)[0]; j.it = bakeClip(this.kits.get(j.tm).p, this.moves.get(j.name), FPS); this.job = j;
      }
      const r = this.job.it.next();
      if (r.done) { this.clips.set(this.job.key, r.value); this.job = null; }
    }
  }
  _take(k) {
    const inst = k.free.pop(); if (inst) return inst;
    const root = cloneSkinned(k.h); let mesh = null; root.traverse(m => { if (m.isSkinnedMesh) mesh = m; });
    return { root, mesh, k, mixer: new THREE.AnimationMixer(root), e: null, a: null, b: null, acc: 0 };
  }
  _give(inst) {
    inst.mixer.stopAllAction(); this.group.remove(inst.root); this.live.delete(inst);
    if (inst.e && inst.e._tpi === inst) inst.e._tpi = null; inst.e = null;
    if (inst.k.free.length < SPARE) inst.k.free.push(inst);
    else { inst.mixer.uncacheRoot(inst.root); inst.mesh?.skeleton.dispose(); }
  }

  // Once per frame from VillagerLife._draw: the nearest people in view become Tripo people (marked e._tpf = frame,
  // so the code-made one is not drawn); everyone else stays code-made.
  update(ents, camera, dt, frustum, sphere) {
    this.frame++; this.shown = 0;
    if (!this.on) return;
    this._bake();
    const cam = camera.position, near = [];
    for (const e of ents) {
      if (e.tm == null) continue;
      const d = Math.hypot(e.x - cam.x, e.y - cam.y, e.z - cam.z);
      if (d > (e._tpi ? this.far * 1.15 : this.far)) continue;   // a little further once shown: no flicker at the edge
      sphere.center.set(e.x, e.y + 1, e.z); if (!frustum.intersectsSphere(sphere)) continue;
      e._td = d; near.push(e);
    }
    near.sort((a, b) => a._td - b._td); if (near.length > this.max) near.length = this.max;
    const keep = new Set(near);
    for (const inst of [...this.live]) if (!keep.has(inst.e)) this._give(inst);
    let made = 0;
    for (const e of near) {
      let inst = e._tpi;
      if (!inst) {
        const k = this._kit(e.tm), a = this._clip(e.tm, e.tw || e.ti), b = e.tw ? this._clip(e.tm, e.ti) : null;
        if (!k || !a || (e.tw && !b) || made >= 2) continue;   // not ready yet: the code-made villager stands in
        made++; inst = this._take(k); inst.e = e; e._tpi = inst; this.live.add(inst); this.group.add(inst.root);
        inst.a = inst.mixer.clipAction(a); inst.a.reset().play(); inst.a.time = (e.ph * 1.7) % a.duration;
        inst.b = b && inst.mixer.clipAction(b);
        if (b) { inst.b.reset().play(); inst.b.time = (e.ph * 2.3) % b.duration; inst.a.timeScale = THREE.MathUtils.clamp(e.sp / Math.max(0.05, a.userData.speed * e.hs), 0.6, 1.6); }
        inst.mixer.update(0); inst.acc = 0;
      }
      e._tpf = this.frame; this.shown++;
      const r = inst.root; r.position.set(e.x, e.y - 0.05, e.z); r.rotation.y = e.yaw; r.scale.setScalar(e.hs);
      if (inst.b) { inst.a.setEffectiveWeight(e.move); inst.b.setEffectiveWeight(1 - e.move); }
      if (inst.mesh) inst.mesh.castShadow = e._td < 30;
      inst.acc += dt; const every = e._td < 20 ? 1 : e._td < 45 ? 2 : 4;   // far people move a little less often
      if ((this.frame + e.tm) % every === 0) { inst.mixer.update(inst.acc); inst.acc = 0; }
    }
  }
}
