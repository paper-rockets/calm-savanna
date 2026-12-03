// Boats out on the water in the endless world: rowing boats on lakes (some rowing round, some lying still at anchor)
// and sailing and fishing boats moving along the coasts. Like the herds, they come from the world seed + a 128 m grid
// square near the camera, and are drawn only while they would be a few pixels long on screen.
// The boats are the village generator's own (js/boats.js), made once per style, one instanced draw per style.
import * as THREE from 'three';
import { streamLifeCells } from './life-cells.js';
import { Builder } from '../builder.js';
import { buildDetailedBoat } from '../boats.js';
import { toonGradient } from '../toon.js';
import { THEMES } from '../themes.js';
import { hash, makeRng } from '../rng.js';

const CELL = 128;
// styles: rowing boats, little sailboats, fishing boats (the boat recipe picks sail / oars from its own random numbers)
const sails = seed => { const r = makeRng(seed); r(); return r() < 0.4; };
function seedsFor(want, n) { const out = []; for (let s = 1; out.length < n; s++) if (sails(s) === want) out.push(s); return out; }
const STYLES = [
  ...seedsFor(false, 2).map(seed => ({ seed, s: 1, kind: 'row', len: 3.8 })),
  ...seedsFor(true, 2).map(seed => ({ seed, s: 1.2, kind: 'sail', len: 4.6 })),
  ...[11, 12].map(seed => ({ seed, s: 1.7, kind: 'fish', len: 7.5 })),
];

export class BoatLife {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'boats'; scene.add(this.group);
    this.mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
    this.parts = null; this.meshes = []; this.cap = [];
    this.cells = new Map(); this.boats = []; this.land = null; this.dirty = true;
    this.density = 1; this.minPx = 3; this.far = 1200; this.range = Math.ceil(this.far / CELL);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
  }
  setQuality(q) { const fast = q === 'fast', high = q === 'detailed'; this.density = fast ? 0.6 : high ? 1.3 : 1; this.minPx = fast ? 4 : high ? 2 : 3; this.far = fast ? 800 : high ? 1600 : 1200; this.range = Math.ceil(this.far / CELL); this.cells.clear(); this.cellDemand=null; this.dirty = true; }
  _shapes() { // each style: the boat's merged pieces, made once
    const colors = THEMES.meadow.boats;
    this.parts = STYLES.map(st => { const B = new Builder(makeRng(st.seed)); buildDetailedBoat(B, { x: 0, z: 0, rot: 0, s: st.s }, colors, makeRng(st.seed), 0);
      return [...B.finish({ solid: this.mat }, { castShadow: false }).children].map(o => o.geometry); });
    this.cap = STYLES.map(() => 0);
  }
  _pick(r, kinds) { const i = STYLES.map((s, k) => k).filter(k => kinds.includes(STYLES[k].kind)); return i[Math.floor(r() * i.length)]; }
  _cell(cx, cz) {
    const L = this.land, r = makeRng(hash(L.seed || 1, 'boats', cx, cz)), out = [], D = this.density;
    const x = (cx + 0.2 + r() * 0.6) * CELL, z = (cz + 0.2 + r() * 0.6) * CELL, roll = r(), h = L.height(x, z);
    // lakes: a rowing boat going round slowly, or lying still at anchor
    const lk = L.lakeNear ? L.lakeNear(x, z) : null;
    if (lk && lk.edgeDistance < -10 && lk.lk.level - h > 1 && roll < 0.35 * D) {
      const rad = Math.min(14, -lk.edgeDistance - 6), still = r() < 0.5;
      out.push({ v: this._pick(r, ['row']), lake: true, level: lk.lk.level, cx: x, cz: z, a: r() * 6.3, w: still ? 0 : (0.6 + r() * 0.4) / Math.max(3, rad) * (r() < 0.5 ? -1 : 1), r: still ? 0 : Math.max(2, rad), yaw: r() * 6.3, x, z, seed: r() * 9 });
    }
    // the sea: sailing and fishing boats, only near a coast (not far out in empty ocean)
    else if (h < -4 && roll < 0.14 * D) {
      let coast = false; for (let k = 0; k < 6 && !coast; k++) { const a = k / 6 * 6.283; coast = L.height(x + Math.cos(a) * 500, z + Math.sin(a) * 500) > 0; }
      if (coast) out.push({ v: this._pick(r, ['sail', 'sail', 'fish']), sea: true, level: 0, hx: x, hz: z, x, z, yaw: r() * 6.3, turn: 0, turnTo: 0, next: 0, probe: 0, speed: 1.8 + r() * 1.8, seed: r() * 9 });
    }
    return out;
  }
  update(land, camera, dt, water, time) {
    if (land !== this.land) { this.land = land; this.cells.clear(); this.cellDemand=null; this.dirty = true; }
    if (!this.parts) this._shapes();
    const cam = camera.position, cx = Math.floor(cam.x / CELL), cz = Math.floor(cam.z / CELL), R = this.range;
    streamLifeCells(this,cx,cz,R,3,(x,z)=>this._cell(x,z));
    if (this.dirty) { this.boats = [...this.cells.values()].flat(); this.dirty = false; }
    this._move(dt);
    this._draw(camera, water, time);
  }
  _move(dt) {
    const L = this.land, rnd = Math.random;
    for (const b of this.boats) {
      if (b.lake) { if (b.w) { b.a += b.w * dt; const nx = b.cx + Math.cos(b.a) * b.r, nz = b.cz + Math.sin(b.a) * b.r; b.yaw = Math.atan2(nx - b.x, nz - b.z); b.x = nx; b.z = nz; } continue; }
      // at sea: wander with slow turns; look ahead and steer away from shallow water; come back if far from home
      if ((b.next -= dt) < 0) { b.turnTo = rnd() < 0.4 ? 0 : (0.03 + rnd() * 0.06) * (rnd() < 0.5 ? -1 : 1); b.next = 6 + rnd() * 10; }
      if ((b.probe -= dt) < 0) {
        b.probe = 0.5; const ahead = (a, d) => L.height(b.x + Math.sin(b.yaw + a) * d, b.z + Math.cos(b.yaw + a) * d);
        if (ahead(0, 60) > -3) { b.turnTo = ahead(0.6, 60) < ahead(-0.6, 60) ? 0.25 : -0.25; b.next = 3; }
        else if (Math.hypot(b.x - b.hx, b.z - b.hz) > 700) { let d = Math.atan2(b.hx - b.x, b.hz - b.z) - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); b.turnTo = Math.sign(d) * 0.12; b.next = 4; }
      }
      b.turn += (b.turnTo - b.turn) * Math.min(1, dt * 0.7); b.yaw += b.turn * dt;
      const sp = b.speed * (L.height(b.x, b.z) > -2 ? 0.2 : 1);       // nearly stops if it ever reaches the shallows
      b.x += Math.sin(b.yaw) * sp * dt; b.z += Math.cos(b.yaw) * sp * dt;
    }
  }
  _draw(camera, water, time) {
    camera.updateMatrixWorld();
    const cam = camera.position, fr = this.fr || (this.fr = new THREE.Frustum()), sph = this.sph || (this.sph = new THREE.Sphere(undefined, 6));
    fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * this.minPx);
    const need = STYLES.map(() => 0); for (const b of this.boats) need[b.v]++;
    need.forEach((n, v) => { if (n > this.cap[v]) this._grow(v, n); });
    for (const lv of this.meshes) for (const o of lv || []) o.count = 0;
    for (const b of this.boats) {
      const st = STYLES[b.v], d = Math.hypot(b.x - cam.x, b.level - cam.y, b.z - cam.z);
      if (d > Math.min(this.far, st.len * seen)) continue;
      sph.center.set(b.x, b.level + 1, b.z); if (!fr.intersectsSphere(sph)) continue;
      // ride the waves: average height at bow, stern and both sides, tilt with the difference (as the village boats do)
      let y = b.level + 0.1, pitch = 0, roll = 0;
      const wave = water && (b.lake ? water.ffts.lake : water.fft);
      if (wave && d < 400) {
        const k = b.lake ? 1 : 0.8, sn = Math.sin(b.yaw), cs = Math.cos(b.yaw), Ln = 0.42 * st.len, Bm = 0.65 * st.s, H = (x, z) => water.heightForBoat?.(x,z,time,b.level,b.lake) ?? wave.height(x, z, time) * k;
        const bow = H(b.x + sn * Ln, b.z + cs * Ln), stern = H(b.x - sn * Ln, b.z - cs * Ln), right = H(b.x + cs * Bm, b.z - sn * Bm), left = H(b.x - cs * Bm, b.z + sn * Bm);
        y += (bow + stern + right + left) * 0.25; pitch = THREE.MathUtils.clamp((stern - bow) / (Ln * 2), -0.16, 0.16); roll = THREE.MathUtils.clamp((right - left) / (Bm * 2), -0.13, 0.13);
      }
      if (b.sea && st.kind === 'sail') roll += 0.08 * Math.sign(b.turn || 1);     // a sailboat leans a little in the wind
      this.m.compose(this.p.set(b.x, y, b.z), this.q.setFromEuler(this.e.set(pitch, b.yaw, roll)), this.one);
      for (const o of this.meshes[b.v]) o.setMatrixAt(o.count++, this.m);
    }
    for (const lv of this.meshes) for (const o of lv || []) { o.visible = o.count > 0; if (o.visible) o.instanceMatrix.needsUpdate = true; }
  }
  _grow(v, need) {
    const cap = Math.max(4, 1 << Math.ceil(Math.log2(need)));
    for (const o of this.meshes[v] || []) { this.group.remove(o); o.dispose(); }
    this.meshes[v] = this.parts[v].map(g => { const o = new THREE.InstancedMesh(g, this.mat, cap); o.frustumCulled = false; o.count = 0; this.group.add(o); return o; });
    this.cap[v] = cap;
  }
  stats() { const c = { row: 0, sail: 0, fish: 0 }; for (const b of this.boats) c[STYLES[b.v].kind]++; return c; }
}
