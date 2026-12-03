// Animals in the endless world: wild herds by biome, ducks and hippos on lakes, animals on lake banks, bird flocks,
// and (asked for by life-villagers.js) farm animals in village pastures, chickens by farmhouses and a village dog.
// Wild animals come from the world seed + a 128 m grid square near the camera: the same square always gets the same herd.
// Shapes and the walk are the animals sandbox's (js/animal-shapes.js, animals_sandbox.html).
// Three levels: detailed (near, outlined), simple (middle) and still (far: one merged shape, one draw per kind).
import * as THREE from 'three';
import { streamLifeCells } from './life-cells.js';
import { SPECIES, bake, animalMaterial, addTint } from '../animal-shapes.js';
import { createAnimalBatch } from '../animal-batch.js';
const PILOT = new Set([4, 23, 10]), ROOT_JOINT = new THREE.Matrix4();
import { hash, makeRng } from '../rng.js';

const CELL = 128, NEAR = 40, MID = 120;
const ID = n => SPECIES.findIndex(s => s.name === n);
const BABY = SPECIES.map((s, i) => SPECIES.findIndex(b => b.parent === i));
const ZEBRA = 0, CHICKEN = 6, ALLIGATOR = 7, FISH = 3;
// [kind, herd size, herd radius, weight] per land zone
const WILD = {
  savanna: [['Zebra', 10, 8, 3], ['Giraffe', 5, 10, 2], ['Elephant', 5, 12, 2], ['Antelope', 10, 9, 3], ['Rhino', 2, 6, 1], ['Warthog', 4, 4, 1.5], ['Ostrich', 4, 6, 1.5], ['Lion', 4, 6, 1]],
  jungle: [['Monkey', 6, 5, 3], ['Elephant', 4, 10, 1], ['Warthog', 4, 4, 1], ['Capybara', 6, 4, 1]],
  swamp: [['Capybara', 7, 4, 2], ['Hippo', 3, 5, 1], ['Warthog', 3, 4, 1]],
  meadow: [['Antelope', 6, 9, 1]],
  alpine: [['Goat', 6, 6, 1]],
};
const FLOCK = { savanna: ['Bird'], jungle: ['Parrot', 'Toucan'], swamp: ['Bird'], meadow: ['Bird'], alpine: [] };
const BANK = { savanna: ['Flamingo'], jungle: ['Alligator', 'Capybara'], swamp: ['Alligator', 'Flamingo', 'Capybara'], meadow: ['Capybara'], alpine: [] };
const HIPPO = { savanna: true, jungle: true, swamp: true };
// personal space (metres from the centre), copied from the sandbox; babies get 55 %
const SPACE = { 0: 0.8, 1: 1.0, 4: 1.0, 5: 0.55, 6: 0.2, 7: 1.2, 8: 0.9, 9: 0.5, 10: 0.25, 11: 0.12, 12: 1.7, 13: 1.3, 14: 0.6, 15: 0.6, 16: 0.7, 17: 0.3, 20: 0.45, 21: 0.55, 22: 0.8, 23: 0.35, 24: 0.25, 25: 1.4, 26: 0.3 };
SPECIES.forEach((s, i) => { if (s.parent != null) SPACE[i] = (SPACE[s.parent] ?? 0.5) * 0.55; });
const BIO = [8, 8, 0];
// an animal is drawn while it would stand at least minPx pixels tall on screen: elephants show from far off, chickens only close by
const FRUSTUM = new THREE.Frustum(), PV = new THREE.Matrix4(), SPHERE = new THREE.Sphere();

// a still copy: the same shapes with every moving part frozen in place, merged into one piece
function stillKit(build, level = false) { const root = build(level); root.traverse(o => { if (o !== root && o.userData.kind) o.userData = { ...o.userData, kind: undefined }; }); return bake(root); }

export class AnimalLife {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'animals'; scene.add(this.group);
    this.mat = animalMaterial(); this.lineMat = new THREE.MeshBasicMaterial({ color: 0x2a2018, side: THREE.BackSide });
    this.kits = []; this.meshes = []; this.lines = []; this.batches = []; this.cap = []; this.want = new Set();
    this.cells = new Map(); this.villages = new Map(); this.land = null; this.style = null;
    this.ents = []; this.herds = []; this.flocks = []; this.dirty = true;
    this.population = 1; this.enabled = true; this.density = 1; this.minPx = 3; this.far = 900; this.range = Math.ceil(this.far / CELL); this.tall = []; this.mats = Array.from({ length: 40 }, () => new THREE.Matrix4());
  }
  setQuality(q) { const fast = q === 'fast', high = q === 'detailed'; this.density = fast ? 0.55 : high ? 1.3 : 1; this.minPx = fast ? 4 : high ? 2 : 3; this.far = fast ? 600 : high ? 1200 : 900; this.range = Math.ceil(this.far / CELL); this.reset(); }
  setPopulation(v){this.population=Math.max(0,Math.min(3,v));this.reset();}
  reset() { this.cells.clear(); this.cellDemand=null; this.dirty = true; }
  setLand(land, style) { this.land = land; this.style = style; this.cells.clear(); this.cellDemand=null; this.dirty = true; }   // village animals come and go with their village

  zone(x, z, h) {
    const st = this.style;
    if (st === 'savanna') return 'savanna'; if (st === 'jungle') return 'jungle';
    const b = this.land.biomeAt ? this.land.biomeAt(x, z, BIO)[0] : 8;
    if (b === 12) return 'savanna'; if (b === 13) return 'jungle'; if (b === 14) return 'swamp';
    if (b === 4 || h > 160) return 'alpine'; return 'meadow';
  }
  // open dry ground, not in a village, not too steep
  dry(x, z) {
    const L = this.land, h = L.height(x, z);
    if (!(h > 1.2)) return false;
    if (L.waterAt && Number.isFinite(L.waterAt(x, z, h))) return false;
    if (L.cover && L.cover(x, z) > 0.01) return false;
    return Math.abs(L.height(x + 3, z) - h) + Math.abs(L.height(x, z + 3) - h) < 2.2;
  }

  // ---- making animals ----
  _ent(sp, x, z, extra) { this.want.add(sp); return { sp, x, z, y: 0, hx: 1e9, hz: 0, hy: 0, yaw: 0, pitch: 0, roll: 0, ph: 0, move: 0, graze: 1, flap: 0, flap2: 0, seed: 0, walk: false, timer: 0, ...extra }; }
  _herd(list, r, sp, n, rad, x, z, pick, fixed = false) {
    n=Math.round(n*this.population);if(n===0)return null;
    const h = { x, z, tx: x, tz: z, wait: r() * 8, rad, sp, pick, fixed }, out = [];
    const baby = BABY[sp];
    for (let i = 0; i < n; i++) {
      const a = r() * 6.3, d = 1 + r() * (rad - 1), me = baby >= 0 && i > 0 && r() < 0.28 ? baby : sp;
      out.push(this._ent(me, x + Math.cos(a) * d, z + Math.sin(a) * d, { herd: h, ox: Math.cos(a) * d, oz: Math.sin(a) * d, yaw: r() * 6.3, ph: r() * 6.3, seed: r() * 9, timer: r() * 6 }));
    }
    list.herds.push(h); list.ents.push(...out); return h;
  }
  _flock(list, r, sp, n, x, z) {
    n=Math.round(n*this.population);if(n===0)return;
    const f = { hx: x, hz: z, cx: x, cz: z, h: 10 + r() * 8, hd: r() * 6.3, turn: 0, turnTo: 0, next: 0, gl: 0, gy: this.land.height(x, z), gt: 0 };
    list.flocks.push(f);
    // a loose V: the leader in front, the others in two arms behind it; places are in wingspans
    // (set to metres once the shapes are known) with a little randomness so it never looks drawn with a ruler
    for (let k = 0; k < n; k++) {
      const row = Math.ceil(k / 2), side = k === 0 ? 0 : k % 2 ? 1 : -1;
      list.ents.push(this._ent(sp, x - row * 2, z, { flock: f, back: row * (1.15 + r() * 0.35), lat: side * row * (1.0 + r() * 0.3) + (r() - 0.5) * 0.4,
        dy: row * 0.15 + (r() - 0.5) * 0.6, wob: r() * 6.3, graze: 0, seed: r() * 9 }));
    }
  }
  _swim(list, r, sp, cx, cz, rad, level, n, dy, followers = 0) {
    if(this.population===0)return;followers=Math.round(followers*this.population);if(this.population<1&&r()>this.population)return;
    const a0 = r() * 6.3, dir = r() < 0.5 ? -1 : 1, w = (sp === ID('Hippo') ? 0.05 : 0.12) * dir;
    list.ents.push(this._ent(sp, cx, cz, { swim: true, cx, cz, a: a0, w, r: rad, y: level + dy, graze: 0, move: 0.4, seed: r() * 9 }));
    for (let k = 1; k <= followers; k++) list.ents.push(this._ent(ID('Duckling'), cx, cz, { swim: true, cx, cz, a: a0 - dir * k * 0.13, w, r: rad, y: level + 0.01, graze: 0, move: 0.5, ph: k, seed: r() * 9 }));
  }
  _cell(cx, cz) {
    const L = this.land, r = makeRng(hash(L.seed || 1, 'life', cx, cz)), list = { ents: [], herds: [], flocks: [] }, D = this.density;
    const x0 = cx * CELL, z0 = cz * CELL, mx = x0 + CELL / 2, mz = z0 + CELL / 2, zn = this.zone(mx, mz, L.height(mx, mz));
    const hx = x0 + CELL * (0.15 + r() * 0.7), hz = z0 + CELL * (0.15 + r() * 0.7), herdRoll = r(), flockRoll = r();
    // a wild herd
    const kinds = WILD[zn];
    if (herdRoll < (zn === 'savanna' ? 0.45 : zn === 'meadow' ? 0.12 : 0.3) * D && kinds.length && this.dry(hx, hz)) {
      let w = r() * kinds.reduce((s, k) => s + k[3], 0), pick = kinds[0];
      for (const k of kinds) { w -= k[3]; if (w <= 0) { pick = k; break; } }
      const [name, n, rad] = pick, home = [hx, hz];
      const roam = () => { for (let k = 0; k < 12; k++) { const x = home[0] + (r() * 2 - 1) * 55, z = home[1] + (r() * 2 - 1) * 55; if (this.dry(x, z) && this.dry((x + home[0]) / 2, (z + home[1]) / 2)) return [x, z]; } return null; };
      this._herd(list, r, ID(name), Math.max(1, Math.round(n * (0.7 + r() * 0.6))), rad, hx, hz, roam);
    }
    // a bird flock
    const fk = FLOCK[zn];
    if (fk.length && flockRoll < 0.2 * D) this._flock(list, r, ID(fk[Math.floor(r() * fk.length)]), zn === 'jungle' ? 6 : 10, mx, mz);
    // lakes: ducks (and hippos in warm lands) swimming, animals on the bank
    if (L.lakeNear) {
      let swim = false, bank = false;
      for (let k = 0; k < 8 && !(swim && bank); k++) {
        const x = x0 + r() * CELL, z = z0 + r() * CELL, lk = L.lakeNear(x, z);
        if (!lk) continue;
        const level = lk.lk.level, e = lk.edgeDistance;
        if (!swim && e < -9 && level - L.height(x, z) > 0.4) {
          swim = true;
          if (r() < 0.6 * D) this._swim(list, r, ID('Duck'), x, z, 3 + r() * 3, level, 1, -0.04, 3 + Math.floor(r() * 3));
          if (HIPPO[zn] && e < -14 && r() < 0.5 * D) this._swim(list, r, ID('Hippo'), x, z, 4 + r() * 3, level, 1, -0.54);
        } else if (!bank && e > 1.5 && e < 5 && BANK[zn].length && this.dry(x, z) && r() < 0.6 * D) {
          bank = true;
          const sp = ID(BANK[zn][Math.floor(r() * BANK[zn].length)]), at = [x, z];
          const h = this._herd(list, r, sp, sp === ALLIGATOR ? 1 : sp === ID('Flamingo') ? 6 : 5, sp === ALLIGATOR ? 1.2 : 2.5, x, z, null, true);
          if (sp === ALLIGATOR && h) { const e0 = list.ents[list.ents.length - 1]; e0.ox = e0.oz = 0; e0.x = at[0]; e0.z = at[1]; e0.lie = true; e0.graze = 0; e0.pitch = 0.05;
            const g = L.lakeNear(x + 2, z), g2 = L.lakeNear(x - 2, z); e0.yaw = g && g2 && g.edgeDistance < g2.edgeDistance ? Math.PI / 2 : -Math.PI / 2; h.fixed = true; }
        }
      }
    }
    return list;
  }

  // farm animals for a village (life-villagers.js): spots = [{sp, n, rad, x, z, pick}], all in world metres
  addVillage(id, spots, seed) {
    const r = makeRng(hash(seed, 'farm')), list = { ents: [], herds: [], flocks: [] };
    for (const s of spots) this._herd(list, r, s.sp, s.n, s.rad, s.x, s.z, s.pick || null, !s.pick);
    this.villages.set(id, list); this.dirty = true;
  }
  dropVillage(id) { if (this.villages.delete(id)) this.dirty = true; }

  _kit(sp) {
    const s = SPECIES[sp], kit = PILOT.has(sp)
      ? [stillKit(s.build, 'far'), bake(s.build(false)), bake(s.build(true))]
      : [stillKit(s.build), bake(s.build(false)), bake(s.build(true), true)];
    // four-legged walk: hind legs a quarter step behind, their lower joint bends the other way (sandbox rule)
    for (const k of kit) { const P = k.pivots, legs = P.filter(p => p.parent < 0 && /^leg[AB]$/.test(p.kind));
      if (legs.length >= 4) P.forEach(p => { const top = p.parent < 0 ? p : P[p.parent]; p.hind = /^(leg|knee)[AB]$/.test(p.kind) && top.pos.z < 0; }); }
    while (this.mats.length < kit[2].pivots.length) this.mats.push(new THREE.Matrix4());
    const g = kit[0].parts[0]; g.computeBoundingBox(); const b = g.boundingBox;
    this.tall[sp] = Math.max(b.max.y - b.min.y, (b.max.z - b.min.z) * 0.6, (b.max.x - b.min.x) * 0.6) * (s.size || 1);   // birds: their wingspan
    this.kits[sp] = kit; this.cap[sp] = 0;
  }
  // Shape every species during the loading phase. Crossing a biome should only
  // allocate instance capacity, never synchronously bake a new three-tier model.
  prepareStep() {
    while ((this.prepareIndex || 0) < SPECIES.length) {
      const sp = this.prepareIndex || 0; this.prepareIndex = sp + 1;
      if (!this.kits[sp]) this._kit(sp);
      if (!this.cap[sp]) { this._grow(sp, SPECIES[sp].fly ? 128 : 32); return this.prepareIndex === SPECIES.length; }
    }
    return true;
  }
  get preparation() { return { ready: this.kits.filter(Boolean).length, total: SPECIES.length }; }

  _grow(sp, need) {
    const cap = Math.max(8, 1 << Math.ceil(Math.log2(Math.max(1, need))));
    if (PILOT.has(sp)) {
      for (const old of this.batches[sp] || []) { this.group.remove(old.mesh); old.dispose(); }
      this.batches[sp] = this.kits[sp].map((kit, level) => {
        const batch = createAnimalBatch(kit, animalMaterial, cap, { outline: level > 0 });
        this.group.add(batch.mesh); return batch;
      });
      this.meshes[sp] = this.batches[sp].map(batch => [batch.mesh]);
      this.lines[sp] = this.kits[sp].map(() => []); this.cap[sp] = cap; return;
    }
    for (const o of [...(this.meshes[sp] || []).flat(), ...(this.lines[sp] || []).flat()]) if (o) { this.group.remove(o); o.dispose(); }
    // flying birds throw sun shadows on the ground (inside the sun-shadow area around the camera)
    this.meshes[sp] = this.kits[sp].map(kit => kit.parts.map(g => { g.dispose(); addTint(g, cap); const o = new THREE.InstancedMesh(g, this.mat, cap); o.frustumCulled = false; o.count = 0; o.castShadow = !!SPECIES[sp].fly; this.group.add(o); return o; }));
    this.lines[sp] = this.kits[sp].map(kit => (kit.lines || []).map(g => { if (!g) return null; const o = new THREE.InstancedMesh(g, this.lineMat, cap); o.frustumCulled = false; o.count = 0; this.group.add(o); return o; }));
    this.cap[sp] = cap;
  }

  // ---- each frame ----
  update(land, style, camera, t, dt) {
    if(!this.enabled||this.population===0){this.group.visible=false;return;}
    if (land !== this.land || style !== this.style) this.setLand(land, style);
    const cx = Math.floor(camera.position.x / CELL), cz = Math.floor(camera.position.z / CELL), R = this.range;
    streamLifeCells(this,cx,cz,R,2,(x,z)=>this._cell(x,z));
    if (this.dirty) {
      const all = [...this.cells.values(), ...this.villages.values()];
      this.ents = all.flatMap(c => c.ents); this.herds = all.flatMap(c => c.herds); this.flocks = all.flatMap(c => c.flocks); this.dirty = false;
    }
    // one new kind of animal is shaped per frame (no long stall when a new biome comes into view)
    for (const sp of this.want) { if (!this.kits[sp]) { this._kit(sp); break; } }
    const cam = camera.position, ground = Math.max(0, land.height(cam.x, cam.z));
    this.group.visible = cam.y - ground < 1500 && this.ents.length > 0;
    if (!this.group.visible) return;
    this._move(t, dt, cam);
    this._draw(t, camera);
  }

  _move(t, dt, cam) {
    const L = this.land, rnd = Math.random;
    for (const h of this.herds) {
      if (h.fixed || !h.pick) continue;
      const d = Math.hypot(h.tx - h.x, h.tz - h.z);
      if (d < 1) { if ((h.wait -= dt) < 0) { const p = h.pick(); if (p) { h.tx = p[0]; h.tz = p[1]; } h.wait = 6 + rnd() * 10; } }
      else { const s = 0.45 * dt / d; h.x += (h.tx - h.x) * s; h.z += (h.tz - h.z) * s; }
    }
    // far animals (well past drawing distance) move every 4th frame with the time saved up: same paths, a quarter of the work
    const tick = this._tick = ((this._tick || 0) + 1) & 3, dt0 = dt;
    for (const e of this.ents) {
      const far = Math.abs(e.x - cam.x) + Math.abs(e.z - cam.z) > this.far * 1.6;
      e.acc = (e.acc || 0) + dt0; e.skip = far && ((((e.seed * 997) | 0) & 3) !== tick);
      if (e.skip) continue;
      dt = e.acc; e.acc = 0;
      if (e.swim) { e.a += dt * e.w; const nx = e.cx + Math.cos(e.a) * e.r, nz = e.cz + Math.sin(e.a) * e.r; e.yaw = Math.atan2(nx - e.x, nz - e.z); e.x = nx; e.z = nz; e.ph += dt * 6; e.graze = Math.max(0, Math.sin(t * 0.4 + e.seed * 3)) > 0.9 ? 1 : 0; continue; }
      if (e.lie) { e.graze = 0; e.move = 0; this._ground(e); continue; }
      if (e.herd) {
        const dx = e.herd.x + e.ox - e.x, dz = e.herd.z + e.oz - e.z, d = Math.hypot(dx, dz);
        if (e.walk) { if (d < 0.8) { e.walk = false; e.timer = 3 + rnd() * 8; } }
        else if ((e.timer -= dt) < 0 || d > 4) { e.walk = true; const a = rnd() * 6.3, rr = 1 + rnd() * (e.herd.rad - 1); e.ox = Math.cos(a) * rr; e.oz = Math.sin(a) * rr; }
        const w = e.walk ? 1 : 0; e.move += (w - e.move) * Math.min(1, dt * 2); e.graze += ((1 - w) - e.graze) * Math.min(1, dt * 1.5);
        const S = SPECIES[e.sp];
        if (e.move > 0.05) { turnTo(e, Math.atan2(dx, dz), 2 * dt); const st = S.speed * e.move * dt; e.x += Math.sin(e.yaw) * st; e.z += Math.cos(e.yaw) * st; }
        e.ph += dt * S.speed * e.move * S.gait; e.pitch = e.sp === ZEBRA ? e.graze * 0.08 : 0;
        if (!far) this._ground(e);
      } else if (e.flock) {
        const f = e.flock, glide = f.gl > 0;
        // spacing in metres = wingspan x 1.8, so wings never touch
        const span = Math.max(1, this.tall[e.sp] || 1.5) * 1.8, fx = Math.sin(f.hd), fz = Math.cos(f.hd);
        const wob = Math.sin(t * 0.35 + e.wob) * 0.25, back = (e.back + wob * 0.5) * span, lat = (e.lat + Math.cos(t * 0.27 + e.wob) * 0.2) * span;
        e.gy = (e.gy || 0) + ((glide ? -0.25 : 0.05) * dt); e.gy = Math.max(-1.5, Math.min(0, e.gy));
        const nx = f.cx - fx * back + fz * lat, nz = f.cz - fz * back - fx * lat, ny = f.gy + f.h + e.dy * span + e.gy + Math.sin(t * 0.5 + e.seed) * 0.6;
        // follow the place smoothly (turning flocks swing round instead of jumping); face where it is going
        const k = e.placed ? Math.min(1, dt * 2) : 1, px = e.x, pz = e.z; e.placed = true;
        e.x += (nx - e.x) * k; e.y = e.y == null ? ny : e.y + (ny - e.y) * k; e.z += (nz - e.z) * k;
        const vx = e.x - px + fx * 1e-3, vz = e.z - pz + fz * 1e-3;
        if (dt > 0) { const old = e.yaw; turnTo(e, Math.atan2(vx, vz), 2.5 * dt); e.roll += (Math.max(-0.5, Math.min(0.5, -(e.yaw - old) / dt * 0.4)) - e.roll) * Math.min(1, dt * 3); }
        flapBird(e, t, dt, !glide && Math.sin(t * 0.5 + e.seed) > -0.6);
      }
    }
    dt = dt0;
    // flocks wander around their home: change turn direction every few seconds, steer back when far out, glide now and then
    for (const f of this.flocks) {
      if ((f.next -= dt) < 0) { f.turnTo = rnd() < 0.25 ? 0 : (0.15 + rnd() * 0.3) * (rnd() < 0.5 ? -1 : 1); f.next = 3 + rnd() * 6; }
      const ox = f.cx - f.hx, oz = f.cz - f.hz; let want = f.turnTo;
      if (Math.hypot(ox, oz) > 70) { let d = Math.atan2(-ox, -oz) - f.hd; d = Math.atan2(Math.sin(d), Math.cos(d)); want = Math.sign(d) * 0.5; }
      f.turn += (want - f.turn) * Math.min(1, dt * 0.8); f.hd += f.turn * dt;
      const sp = f.gl > 0 ? 3.2 : 4; f.cx += Math.sin(f.hd) * sp * dt; f.cz += Math.cos(f.hd) * sp * dt;
      if ((f.gl -= dt) < -(4 + rnd() * 4) && rnd() < dt * 0.3) f.gl = 2.5 + rnd() * 2.5;
      if ((f.gt -= dt) < 0) { f.gt = 0.5; f.gy = Math.max(0, L.height(f.cx, f.cz)); }
    }
    // Numeric grid keys avoid strings/temporary arrays for every neighbour query.
    // Keep entity and neighbour order, including the original separation equation.
    const grid = new Map(), C = 4;
    for (const e of this.ents) {
      if (!e.herd) continue;
      const gx = Math.floor(e.x / C), gz = Math.floor(e.z / C);
      let row = grid.get(gx); if (!row) grid.set(gx, row = new Map());
      let cell = row.get(gz); if (!cell) row.set(gz, cell = []);
      cell.push(e);
    }
    for (const e of this.ents) {
      if (!e.herd || e.lie || e.skip) continue;
      const gx = Math.floor(e.x / C), gz = Math.floor(e.z / C), re = SPACE[e.sp] ?? 0.5;
      for (let i = -1; i <= 1; i++) {
        const row = grid.get(gx + i); if (!row) continue;
        for (let j = -1; j <= 1; j++) {
          const cell = row.get(gz + j); if (!cell) continue;
          for (const o of cell) {
            if (o === e) continue;
            const dx = e.x - o.x, dz = e.z - o.z, min = re + (SPACE[o.sp] ?? 0.5);
            // Cheap axis rejection cannot exclude an overlapping pair.
            if (Math.abs(dx) >= min || Math.abs(dz) >= min) continue;
            const d = Math.hypot(dx, dz);
            if (d >= min || d < 1e-4) continue;
            const push = (min - d) * 0.5 * Math.min(1, dt * 8) / d;
            e.x += dx * push; e.z += dz * push;
          }
        }
      }
    }
  }
  // ground height, looked up again only after moving 0.4 m
  _ground(e) { if (Math.abs(e.x - e.hx) + Math.abs(e.z - e.hz) > 0.4) { e.hx = e.x; e.hz = e.z; e.hy = this.land.height(e.x, e.z); } e.y = e.hy + (e.lie ? -0.15 : 0); }

  _draw(t, camera) {
    camera.updateMatrixWorld(); const cam = camera.position, seen = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * this.minPx); FRUSTUM.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const sp in this.meshes) for (const o of [...this.meshes[sp].flat(), ...this.lines[sp].flat()]) if (o) o.count = 0;
    for (const levels of this.batches) if (levels) levels.forEach(batch => batch.reset());
    const need = [];
    for (const e of this.ents) if (this.kits[e.sp]) need[e.sp] = (need[e.sp] || 0) + 1;
    need.forEach((n, sp) => { if (n > this.cap[sp]) this._grow(sp, n); });
    const base = this.base || (this.base = new THREE.Matrix4()), tm = new THREE.Matrix4(), rm = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3();
    for (const e of this.ents) {
      const kit3 = this.kits[e.sp]; if (!kit3) continue;
      const dist = Math.hypot(e.x - cam.x, e.y - cam.y, e.z - cam.z); if (dist > Math.min(this.far, this.tall[e.sp] * seen * (e.flock ? this.minPx / 12 : 1))) continue;
      SPHERE.center.set(e.x, e.y + 1, e.z); SPHERE.radius = 3; if (!FRUSTUM.intersectsSphere(SPHERE)) continue;   // behind or beside the camera
      const l = dist < NEAR ? 2 : dist < MID ? 1 : 0, kit = kit3[l], ms = this.meshes[e.sp][l], ls = this.lines[e.sp][l], S = SPECIES[e.sp];
      const bob = e.herd && !S.fly ? Math.abs(Math.sin(e.ph)) * 0.03 * e.move : 0;
      base.compose(pos.set(e.x, e.y + bob, e.z), q.setFromEuler(eu.set(e.pitch, e.yaw, e.roll, 'YXZ')), one.setScalar(S.size));
      const put = (o, m) => { const a = o.geometry.attributes.iTint.array, tn = e.tint || (e.tint = tintFor(e)); a[o.count * 2] = tn[0]; a[o.count * 2 + 1] = tn[1]; o.setMatrixAt(o.count++, m); };
      const batch = this.batches[e.sp]?.[l];
      if (batch) {
        kit.pivots.forEach((p, j) => {
          const a = angle(e, p.kind, t, p);
          if (p.axis === 'x') rm.makeRotationX(a); else if (p.axis === 'y') rm.makeRotationY(a); else rm.makeRotationZ(a);
          this.mats[j].multiplyMatrices(p.parent < 0 ? ROOT_JOINT : this.mats[p.parent], tm.makeTranslation(p.pos.x, p.pos.y, p.pos.z)).multiply(rm);
        });
        batch.put(base, this.mats, e.tint || (e.tint = tintFor(e))); continue;
      }
      put(ms[0], base); if (ls[0]) ls[0].setMatrixAt(ls[0].count++, base);
      kit.pivots.forEach((p, j) => {
        const a = angle(e, p.kind, t, p);
        if (p.axis == 'x') rm.makeRotationX(a); else if (p.axis == 'y') rm.makeRotationY(a); else rm.makeRotationZ(a);
        const m = this.mats[j].multiplyMatrices(p.parent < 0 ? base : this.mats[p.parent], tm.makeTranslation(p.pos.x, p.pos.y, p.pos.z)).multiply(rm);
        put(ms[j + 1], m); if (ls[j + 1]) ls[j + 1].setMatrixAt(ls[j + 1].count++, m);
      });
    }
    for (const levels of this.batches) if (levels) levels.forEach(batch => batch.flush());
    for (const sp in this.meshes) for (const o of [...this.meshes[sp].flat(), ...this.lines[sp].flat()]) if (o) {
      o.visible = o.count > 0; if (!o.visible) continue; o.instanceMatrix.needsUpdate = true; const tA = o.geometry.attributes.iTint; if (tA) tA.needsUpdate = true;
    }
  }
  stats() { const c = {}; for (const e of this.ents) c[SPECIES[e.sp].name] = (c[SPECIES[e.sp].name] || 0) + 1; return { animals: this.ents.length, cells: this.cells.size, kinds: c }; }
}

function tintFor(e) { const hv = SPECIES[e.sp].hue ?? 0.025, r = (e.seed * 7.31) % 1, r2 = (e.seed * 3.17 + 0.3) % 1; return [(r * 2 - 1) * hv, 0.86 + r2 * 0.26]; }
function turnTo(e, want, max) { let d = want - e.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); e.yaw += Math.max(-max, Math.min(max, d)); }
function flapBird(e, t, dt, flapping) { // outer wing lags the inner wing, so the wing curls on the upstroke
  const p = t * 6.5 + e.seed * 3, k = Math.min(1, dt * 8);
  e.flap = (e.flap || 0) + ((flapping ? Math.sin(p) * 0.6 + 0.1 : 0.12) - (e.flap || 0)) * k;
  e.flap2 = (e.flap2 || 0) + ((flapping ? Math.sin(p - 0.9) * 0.5 : -0.06) - (e.flap2 || 0)) * k;
}
// joint angles: the sandbox's walk, graze, peck, tail, trunk and wing motions
function angle(e, k, t, p) {
  const S = SPECIES[e.sp], ph = e.ph + (p && p.hind ? Math.PI / 2 : 0), kd = p && p.hind ? -0.7 : 1;
  switch (k) {
    case 'legA': return Math.sin(ph) * (S.swing ?? 0.45) * e.move; case 'legB': return -Math.sin(ph) * (S.swing ?? 0.45) * e.move;
    case 'neck': return e.graze * (S.neck || 0) + (e.sp == CHICKEN ? Math.max(0, Math.sin(t * 9 + e.seed)) * 0.3 * e.graze : 0); case 'head': return e.graze * (S.head || 0);
    case 'jaw': return Math.pow(Math.max(0, Math.sin(t * 0.7 + e.seed)), 6) * 0.6; case 'tail1': return Math.sin(t * 1.6 + e.seed) * 0.25; case 'tail2': return Math.sin(t * 1.6 + e.seed - 0.8) * 0.3; case 'tail3': return Math.sin(t * 1.6 + e.seed - 1.6) * 0.35;
    case 'kneeA': return kd * Math.max(0, -Math.cos(ph)) * 0.8 * e.move; case 'kneeB': return kd * Math.max(0, Math.cos(ph)) * 0.8 * e.move;
    case 'wingR2': return e.flap2; case 'wingL2': return -e.flap2; case 'tail': return Math.sin(t * 2.3 + e.seed) * 0.35;
    case 'wingR': return S.fly ? e.flap : 0.06 * Math.sin(t * 3 + e.seed); case 'wingL': return S.fly ? -e.flap : -0.06 * Math.sin(t * 3 + e.seed);
    case 'trunk': return 0.1 * Math.sin(t * 1.1 + e.seed) + e.graze * 0.35; case 'trunk2': return -0.12 + 0.2 * Math.sin(t * 1.1 + e.seed - 0.7) + e.graze * 0.6;
    case 'trunk3': return -0.4 + 0.3 * Math.sin(t * 1.1 + e.seed - 1.4) + e.graze * 0.9; case 'fin': return Math.sin(e.ph) * 0.5;
  }
  return 0;
}
export { ID as speciesId };

