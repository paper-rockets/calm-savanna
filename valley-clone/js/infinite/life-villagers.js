// Villagers in the endless world's full-detail villages: people walking the streets, pairs chatting on the square,
// farmers digging and hoeing in the fields, fishermen casting from the piers. Each village also asks AnimalLife for
// its farm animals (pasture herds, chickens by the farmhouses, a dog on the streets).
// Same people as the villagers sandbox (js/villager-shapes.js, villagers_sandbox.html); everything comes from the
// village's own seed, so a village always has the same people when it comes back.
// Three levels: detailed (near, outlined), simple (middle) and still (far: one merged shape, one draw per kind).
import * as THREE from 'three';
import { SHAPES, buildVillager, bake, villagerMaterials, randomColours, addColourSlots, setColours, actionAngle, WORK_ITEMS, WORK_ACTS } from '../villager-shapes.js';
import { hash, makeRng } from '../rng.js';
import { AnimalLife, speciesId as SP } from './life-animals.js';
import { BoatLife } from './life-boats.js';
import {isVillagerPilot} from '../villager-pilot.js';
import {createRigBatch,writeRigPose,touchRigBatch,disposeRigBatch} from '../villager-rig.js';
import { TripoPeople } from './life-tripo.js';

const NEAR = 18, MID = 60;
const FRUSTUM = new THREE.Frustum(), PV = new THREE.Matrix4(), SPHERE = new THREE.Sphere(undefined, 1.5);
const byName = n => SHAPES.findIndex(s => s.name === n);
const FARM = { savanna: ['Goat', 'Cow', 'Donkey'], jungle: ['Pig', 'Goat'], other: ['Cow', 'Sheep', 'Sheep', 'Goat', 'Pig', 'Donkey'] };
const FARM_SIZE = { Cow: [5, 6], Sheep: [9, 6], Goat: [6, 5], Pig: [4, 4], Donkey: [2, 4] };

function stillKit(sh, work) { if(isVillagerPilot(sh))return bake(buildVillager('far',sh,work)); const root = buildVillager(false, sh, work); root.traverse(o => { if (o !== root && o.userData.kind) o.userData = { ...o.userData, kind: undefined }; }); return bake(root); }

export class VillagerLife {
  constructor(scene, animals) {
    this.group = new THREE.Group(); this.group.name = 'villagers'; scene.add(this.group);
    this.animals = animals; const m = villagerMaterials(); this.bodyMat = m.body; this.lineMat = m.line;
    this.kits = new Map(); this.meshes = new Map(); this.cap = new Map(); this.want = new Set();
    this.towns = new Map(); this.ents = []; this.land = null; this.population = 1; this.enabled = true; this.density = 1; this.minPx = 3; this.far = 500;
    this.mats = Array.from({ length: 24 }, () => new THREE.Matrix4());
    this.tripo = new TripoPeople(this.group);   // near the camera: Tripo models with Mixamo moves
  }
  setQuality(q) { this.tripo.setQuality(q); this.density = q === 'fast' ? 0.5 : q === 'detailed' ? 1.3 : 1; this.minPx = q === 'fast' ? 4 : q === 'detailed' ? 2 : 3; this.far = q === 'fast' ? 350 : q === 'detailed' ? 650 : 500; for (const id of [...this.towns.keys()]) this._drop(id); }

  setPopulation(v){this.population=Math.max(0,Math.min(3,v));for(const id of [...this.towns.keys()])this._drop(id);}
  _person(r, shape, x, z, extra) {
    const work = extra.act && WORK_ACTS.includes(extra.act) && WORK_ITEMS.includes(SHAPES[shape].item);
    const key = shape + (work ? 'w' : ''); this.want.add(key);
    return { key, shape, x, z, y: 0, hx: 1e9, hz: 0, hy: 0, yaw: r() * 6.3, ph: r() * 6, move: 0, cols: randomColours(r, SHAPES[shape]), ...extra };
  }
  _spawn(v) {
    const { spec, L } = v, ox = spec.x, oz = spec.z, r = makeRng(hash(spec.seed, 'people')), land = this.land, ents = [], D = this.density, AD = this.density;
    const theme = L.themeKey, warm = theme === 'savanna';
    const walkShapes = SHAPES.map((s, i) => i).filter(i => !!SHAPES[i].warm === warm && !WORK_ITEMS.includes(SHAPES[i].item) && SHAPES[i].item !== 'rod' && SHAPES[i].item !== 'net');
    // a handful of body shapes per village (each shape in view costs draws); colours give the variety
    r.shuffle(walkShapes); const pool = walkShapes.slice(0, 7);
    const diggers = warm ? [byName('Farmer with shovel (warm)')] : [byName('Farmer with shovel'), byName('Farmer with hoe')];
    const roads = L.roads.filter(rd => rd.path && rd.path.len > 8), homes = spec.homes || L.buildings.length;
    // street walkers
    const nWalk = roads.length ? Math.round(Math.min(30, Math.max(3, homes * 0.7)) * D) : 0;
    const total = roads.reduce((s, rd) => s + rd.path.len, 0);
    for (let i = 0; i < nWalk; i++) {
      let w = r() * total, rd = roads[0]; for (const q of roads) { w -= q.path.len; if (w <= 0) { rd = q; break; } }
      const d = r() * rd.path.len, side = (r() < 0.5 ? -1 : 1) * Math.max(0.3, rd.width / 2 - 0.5) * (0.4 + r() * 0.6);
      ents.push(this._person(r, pool[Math.floor(r() * pool.length)], 0, 0, { walker: true, rd, d, td: d, side, sp: 0.8 + r() * 0.5, wait: r() * 4, ox, oz }));
    }
    // pairs talking on the squares (buying and selling on a market square)
    for (const p of L.plazas) {
      if (p.kind === 'quay' || p.kind === 'green') continue;
      const pairs = Math.max(0, Math.round((p.r / 8) * D));
      for (let k = 0; k < pairs; k++) {
        const a = r() * 6.3, d = r() * p.r * 0.55, x = ox + p.x + Math.cos(a) * d, z = oz + p.z + Math.sin(a) * d, f = r() * 6.3, sx = Math.sin(f) * 0.55, sz = Math.cos(f) * 0.55;
        const market = p.kind === 'market' && r() < 0.6;
        ents.push(this._person(r, pool[Math.floor(r() * pool.length)], x - sx, z - sz, { act: market ? 'sell' : 'talk', yaw: f }));
        ents.push(this._person(r, pool[Math.floor(r() * pool.length)], x + sx, z + sz, { act: market ? 'buy' : 'listen', yaw: f + Math.PI }));
      }
    }
    // the fields: farmers at work in the crops, farm animals in the pastures
    const spots = [], kinds = FARM[warm ? 'savanna' : theme === 'jungle' ? 'jungle' : 'other'];
    let worked = 0;
    for (const f of L.fields) {
      const o = f.o, at = (a, b) => [ox + o.x + a * o.ux + b * o.vx, oz + o.z + a * o.uz + b * o.vz];
      if (f.crop === 'pasture') {
        const name = kinds[Math.floor(r() * kinds.length)], [n, rad] = FARM_SIZE[name], R = Math.min(rad, Math.max(1.5, Math.min(o.hw, o.hd) - 2));
        const pick = () => at((r() * 2 - 1) * Math.max(0, o.hw - R - 1), (r() * 2 - 1) * Math.max(0, o.hd - R - 1));
        const [x, z] = pick(); if(!L.scatter) spots.push({ sp: SP(name), n: Math.max(1, Math.round(n * AD)), rad: R, x, z, pick });
      } else if (worked < 6 * D && r() < 0.7) {
        worked++;
        for (let k = 0, n = 1 + (r() < 0.4 ? 1 : 0); k < n; k++) {
          const sh = diggers[Math.floor(r() * diggers.length)], [x, z] = at((r() * 2 - 1) * Math.max(0, o.hw - 2), (r() * 2 - 1) * Math.max(0, o.hd - 2));
          ents.push(this._person(r, sh, x, z, { act: SHAPES[sh].item === 'hoe' ? 'hoe' : 'dig' }));
        }
      }
    }
    // fishermen at the ends of the piers, casting out to sea
    const fishers = [byName('Fisherman'), byName('Fisher boy')];
    for (const p of L.piers) {
      if (D===0 || r() > Math.min(1,0.75*D)) continue;
      const dx = Math.sin(p.rot), dz = Math.cos(p.rot), s = (r() < 0.5 ? -1 : 1) * 0.6;
      ents.push(this._person(r, fishers[Math.floor(r() * 2)], ox + p.x + dx * (p.len / 2 - 1.2) + dz * s, oz + p.z + dz * (p.len / 2 - 1.2) - dx * s, { act: 'cast', yaw: p.rot, fixedY: 0.9 }));
    }
    // chickens by the farmhouses and barns, a dog trotting about the streets
    let hens = 0;
    for (const b of L.buildings) {
      if (hens >= 3 || !/farm|barn/.test(b.kind)) continue; hens++;
      const o = b.o, a = r() < 0.5 ? 1 : -1, x = ox + o.x + a * (o.hw + 3) * o.ux, z = oz + o.z + a * (o.hw + 3) * o.uz;
      if(!L.scatter) spots.push({ sp: SP('Chicken'), n: 4 + Math.floor(r() * 3), rad: 2.2, x, z });
    }
    if (roads.length && r() < 0.8) {
      const onRoad = () => { const rd = roads[Math.floor(r() * roads.length)], p = rd.path.at(r() * rd.path.len); return [ox + p.x, oz + p.z]; };
      const [x, z] = onRoad(); spots.push({ sp: SP(warm ? 'Goat' : 'Dog'), n: 1, rad: 1.5, x, z, pick: onRoad });
      if (!warm && r() < 0.6) { const [cx, cz] = onRoad(); spots.push({ sp: SP('Cat'), n: 1, rad: 1.2, x: cx, z: cz }); }
    }
    this.animals.addVillage(spec.id, spots, spec.seed);
    // Scale a stable base population so small farms also decrease predictably.
    // Farm animal placement keeps its own original sequence at every NPC setting.
    const target = Math.round(ents.length * this.population), scaled = [];
    for (let k = 0; k < target; k++) {
      const index = this.population <= 1 ? Math.floor(k * ents.length / target) : k % ents.length;
      const base = ents[index], repeat = Math.floor(k / ents.length);
      if (!repeat) { scaled.push(base); continue; }
      const copy = { ...base, ph: base.ph + repeat * 1.7, yaw: base.yaw + repeat * .4 };
      if (copy.walker) { copy.d = (base.d + repeat * 3.5) % copy.rd.path.len; copy.td = copy.d; copy.side = base.side + repeat * .35; }
      else { copy.x += Math.cos(k * 2.4) * .8 * repeat; copy.z += Math.sin(k * 2.4) * .8 * repeat; }
      scaled.push(copy);
    }
    this.tripo.assign(scaled, spec.seed);
    this.towns.set(spec.id, { v, ents: scaled }); this._list();
  }
  _drop(id) { if (this.towns.delete(id)) { this.animals.dropVillage(id); this._list(); } }
  _list() { this.ents = [...this.towns.values()].flatMap(t => t.ents); }

  _kit(key) {
    const sh = SHAPES[parseInt(key)], work = key.endsWith('w');
    const kit = [stillKit(sh, work), bake(buildVillager(false, sh, work)), bake(buildVillager(true, sh, work), true)];
    while (this.mats.length < kit[2].pivots.length) this.mats.push(new THREE.Matrix4());
    this.kits.set(key, kit); this.cap.set(key, 0);
  }
  prepareStep() {
    const keys = this.prepareKeys || (this.prepareKeys = SHAPES.flatMap((s,i) =>
      [String(i), ...(WORK_ITEMS.includes(s.item) ? [i + 'w'] : [])]));
    while ((this.prepareIndex || 0) < keys.length) {
      const key = keys[this.prepareIndex || 0]; this.prepareIndex = (this.prepareIndex || 0) + 1;
      if (!this.kits.has(key)) this._kit(key);
      if (!this.cap.get(key)) { this._grow(key, 16); return this.prepareIndex === keys.length; }
    }
    return true;
  }
  get preparation() { return { ready: this.kits.size, total: SHAPES.length + SHAPES.filter(s => WORK_ITEMS.includes(s.item)).length }; }

  _grow(key, need) {
    const cap = Math.max(8, 1 << Math.ceil(Math.log2(Math.max(1, need)))), old = this.meshes.get(key);
    if (old) for (const lv of old) { if(lv.rig)disposeRigBatch(lv); for (const o of [...lv.body, ...lv.line]) if (o) { this.group.remove(o); if(!lv.rig)o.dispose(); } }
    const mk = (g, mat, body) => { if (!g.attributes.position) return null; if (body) { g.dispose(); addColourSlots(g, cap); } const o = new THREE.InstancedMesh(g, mat, cap); o.frustumCulled = false; o.count = 0; this.group.add(o); return o; };
    this.meshes.set(key, this.kits.get(key).map(kit => {if(kit.rig){const batch=createRigBatch(kit,this.bodyMat,this.lineMat,cap,addColourSlots);for(const o of [...batch.body,...batch.line])if(o){o.frustumCulled=false;o.count=0;this.group.add(o)}return batch}return { body: kit.parts.map(g => mk(g, this.bodyMat, true)), line: kit.lines ? kit.lines.map(g => mk(g, this.lineMat, false)) : [] }}));
    this.cap.set(key, cap);
  }

  update(land, villages, camera, t, dt) {
    if (land !== this.land) { this.land = land; for (const id of [...this.towns.keys()]) this._drop(id); }
    for (const [id, tw] of this.towns) { const v = villages.live.get(id); if (v !== tw.v || v.warming) this._drop(id); }
    let made = 0;
    for (const [id, v] of villages.live) if (!v.warming && !this.towns.has(id) && made++ < 1) this._spawn(v);
    for (const key of this.want) if (!this.kits.has(key)) { this._kit(key); break; }
    const cam = camera.position;
    this.group.visible = this.ents.length > 0 && cam.y - Math.max(0, land.height(cam.x, cam.z)) < 1200;
    if (!this.group.visible) return;
    this._move(dt, cam);
    if(!this.enabled||this.population===0){this.group.visible=false;return;}
    this._draw(t, camera, dt);
  }
  _move(dt, cam) {
    for (const e of this.ents) {
      if (e.walker) {
        const P = e.rd.path, left = e.td - e.d;
        if (Math.abs(left) < 0.2) {
          e.move = Math.max(0, e.move - dt * 3);
          if ((e.wait -= dt) < 0) { e.td = Math.max(0, Math.min(P.len, e.d + (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 35))); e.wait = 1 + Math.random() * 5; }
        } else {
          e.move = Math.min(1, e.move + dt * 3);
          const st = Math.sign(left) * Math.min(Math.abs(left), e.sp * e.move * dt); e.d += st;
          const p = P.at(e.d), q = P.at(Math.max(0, Math.min(P.len, e.d + Math.sign(left) * 0.6)));
          const want = Math.atan2(q.x - p.x, q.z - p.z); let a = want - e.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); e.yaw += Math.max(-4 * dt, Math.min(4 * dt, a));
          // keep to your own side of the street, facing the way you walk
          e.x = e.ox + p.x + p.nx * e.side; e.z = e.oz + p.z + p.nz * e.side;
        }
        if (e.hx === 1e9) { const p = P.at(e.d); e.x = e.ox + p.x + p.nx * e.side; e.z = e.oz + p.z + p.nz * e.side; }
        e.ph += dt * e.sp * e.move * 5;
      }
      if (e.fixedY != null) e.y = e.fixedY;
      else if (Math.abs(e.x - e.hx) + Math.abs(e.z - e.hz) > 0.4 && Math.abs(e.x - cam.x) + Math.abs(e.z - cam.z) < this.far * 1.5) { e.hx = e.x; e.hz = e.z; e.y = this.land.height(e.x, e.z) + 0.05; }
    }
  }
  _draw(t, camera, dt) {
    camera.updateMatrixWorld(); const cam = camera.position, seen = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * this.minPx); FRUSTUM.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.tripo.update(this.ents, camera, dt, FRUSTUM, SPHERE);   // the nearest people: Tripo models (skipped below)
    for (const lvs of this.meshes.values()) for (const lv of lvs) for (const o of [...lv.body, ...lv.line]) if (o) o.count = 0;
    const need = new Map(); for (const e of this.ents) if (this.kits.has(e.key)) need.set(e.key, (need.get(e.key) || 0) + 1);
    for (const [k, n] of need) if (n > this.cap.get(k)) this._grow(k, n);
    const base = new THREE.Matrix4(), tm = new THREE.Matrix4(), rm = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), one = new THREE.Vector3();
    for (const e of this.ents) {
      const kits = this.kits.get(e.key); if (!kits || e._tpf === this.tripo.frame) continue;
      const dist = Math.hypot(e.x - cam.x, e.y - cam.y, e.z - cam.z); if (dist > Math.min(this.far, 1.75 * kits[2].scale * seen)) continue;   // drawn while at least minPx pixels tall
      SPHERE.center.set(e.x, e.y + 1, e.z); if (!FRUSTUM.intersectsSphere(SPHERE)) continue;   // behind or beside the camera
      const l = dist < NEAR ? 2 : dist < MID ? 1 : 0, kit = kits[l], ms = this.meshes.get(e.key)[l];
      base.compose(pos.set(e.x, e.y + Math.abs(Math.sin(e.ph)) * 0.03 * e.move, e.z), q.setFromAxisAngle(up, e.yaw), one.setScalar(kit.scale));
      const put = (j, m) => { if(kit.rig)return; const b = ms.body[j]; if (b) { setColours(b.geometry, b.count, e.cols); b.setMatrixAt(b.count++, m); } const o = ms.line[j]; if (o) o.setMatrixAt(o.count++, m); };
      put(0, base);
      kit.pivots.forEach((p, j) => {
        const a = angle(e, p.kind, t);
        if (p.axis == 'x') rm.makeRotationX(a); else if (p.axis == 'y') rm.makeRotationY(a); else rm.makeRotationZ(a);
        put(j + 1, this.mats[j].multiplyMatrices(p.parent < 0 ? base : this.mats[p.parent], tm.makeTranslation(p.pos.x, p.pos.y, p.pos.z)).multiply(rm));
      });
      if(kit.rig)writeRigPose(ms,ms.body[0].count,kit,base,this.mats,e.cols,setColours);
    }
    for(const lvs of this.meshes.values())for(const lv of lvs)if(lv.rig)touchRigBatch(lv);
    for (const lvs of this.meshes.values()) for (const lv of lvs) for (const o of [...lv.body, ...lv.line]) if (o) {
      o.visible = o.count > 0; if (!o.visible) continue; o.instanceMatrix.needsUpdate = true;
      if (o.geometry.attributes.iColA) { o.geometry.attributes.iColA.needsUpdate = true; o.geometry.attributes.iColB.needsUpdate = true; }
    }
  }
}
// joint angles: the sandbox's walk and standing sway; actions (dig, hoe, cast, talk ...) from villager-shapes.js
function angle(e, k, t) {
  if (e.act) { const a = actionAngle(e.act, k, t, e.ph); if (a != null) return a; if (k === 'spine') return 0; }
  if (k === 'spine') return 0.03 * Math.sin(e.ph * 2) * e.move;
  const s = Math.sin(e.ph), c = Math.cos(e.ph), m = e.move;
  switch (k) {
    case 'legA': return s * 0.5 * m; case 'legB': return -s * 0.5 * m;
    case 'kneeA': return Math.max(0, -c) * 0.8 * m; case 'kneeB': return Math.max(0, c) * 0.8 * m;
    case 'armA': return -s * 0.45 * m; case 'armB': return s * 0.45 * m;
    case 'elbowA': return -0.2 - 0.35 * Math.max(0, s) * m; case 'elbowB': return -0.2 - 0.35 * Math.max(0, -s) * m;
    case 'head': return 0.04 * Math.sin(t * 0.9 + e.ph);
  }
  return 0;
}

// owner 2026-11-16: remove all animals AND villagers (boats stay). Set false to bring them back.
const NO_ANIMALS = true;
// the whole living world: one call per frame from main.js
export class Life {
  constructor(scene) { this.animals = new AnimalLife(scene); this.people = new VillagerLife(scene, this.animals); this.boats = new BoatLife(scene); this.t = 0; this.on = true; }
  setQuality(q) { this.animals.setQuality(q); this.people.setQuality(q); this.boats.setQuality(q); }
  setOn(on) { this.on = on; this.animals.group.visible = this.people.group.visible = on && this.animals.group.visible; this.boats.group.visible = on; }
  setPopulation({animalsOn,npcsOn,animals,npcs}){
    this.animals.enabled=animalsOn;this.people.enabled=npcsOn;
    if(this.animals.population!==animals){this.animals.setPopulation(animals);for(const id of [...this.people.towns.keys()])this.people._drop(id);}
    if(this.people.population!==npcs)this.people.setPopulation(npcs);
    if(!animalsOn)this.animals.group.visible=false;if(!npcsOn)this.people.group.visible=false;
  }
  prepareStep() {
    if (!this.on || this.noFauna) return true;
    // owner 2026-11-16: animals removed (NO_ANIMALS), not waited for
    if (!NO_ANIMALS && this.animals.enabled && this.animals.population > 0 && !this.animals.prepareStep()) return false;
    return NO_ANIMALS || !this.people.enabled || this.people.population === 0 || this.people.prepareStep();
  }
  // water + time: the sea's waves, so the boats ride them
  update(land, villages, camera, dt, water, time) {
    if (!this.on) { this.animals.group.visible = this.people.group.visible = this.boats.group.visible = false; return; }
    this.boats.group.visible = true; this.boats.update(land, camera, dt, water, time);
    if (this.noFauna) { this.animals.group.visible = this.people.group.visible = false; return; }   // valley sandbox: boats only, no animals, birds or villagers
    this.t += dt;
    if (NO_ANIMALS) this.people.group.visible = false; else this.people.update(land, villages, camera, this.t, dt);       // first: it hands its farm animals to the animals   (owner 2026-11-16: no villages / villagers either)
    if (NO_ANIMALS) this.animals.group.visible = false; else this.animals.update(land, villages.style || null, camera, this.t, dt);
  }
  stats() { return { ...this.animals.stats(), people: this.people.ents.length, tripoPeople: this.people.tripo.shown, villages: this.people.towns.size, boats: this.boats.stats() }; }
}
