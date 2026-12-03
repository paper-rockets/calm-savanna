// The near ground picture on the graphics card: sharp field edges and lake shores (1 m per dot) for the 2 km
// around the camera, read by the ground material (ground-material.js). Worked out per 64 m block by up to 3
// background workers, nearest blocks first; when the camera has moved 512 m the picture moves with it and keeps
// every block it already has. ?nearatlas=0 = off for one visit (old look).
import * as THREE from 'three';
import { NEAR_BLOCK } from './near-atlas-data.js';
export const NEAR_ATLAS = { uNear: { value: null }, uNearRect: { value: new THREE.Vector4() } };   // rect z = 0: none yet
export const NEAR_ATLAS_GLSL = `
uniform sampler2D uNear; uniform vec4 uNearRect;
// returns how much the near picture's area covers this spot (0 outside it, fading to 0 over its outer 5%)
float vgNearAtlas(inout vec3 c, vec2 wp){
  if (uNearRect.z <= 0.0) return 0.0;
  vec2 uv = (wp - uNearRect.xy) * uNearRect.zw;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  vec2 rim = min(uv, 1.0 - uv);
  float zone = smoothstep(0.0, 0.05, min(rim.x, rim.y));
  vec4 g = texture2D(uNear, uv);
  // un-premultiply safely: on phone GPUs (low precision) a nearly clear dot divided out to huge values and the ground
  // glowed white day and night (owner 2026-11-16); clear dots now count as not painted, and the colour is held to 0..1
  if (g.a > 0.03) c = mix(c, clamp(g.rgb / g.a, 0.0, 1.0), g.a * zone);
  return zone;
}`;
const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('nearatlas') === '0';
const SNAP = 256;

export class NearAtlas {
  constructor(renderer) {
    this.renderer = renderer; this.land = null; this.span = 2048; this.N = 2048;
    this.job = 0; this.epochJob = 0; this.landKey = null; this.x0 = null; this.z0 = null;
    this.crops = null; this.known = new Set(); this.dirty = false; this.lastUpload = 0; this.stats = { blocks: 0, drawn: 0, ms: 0, sent: 0 };
    // two reused pictures in memory (the move copies one into the other), one picture on the graphics card,
    // and the 64 m blocks that arrived since the last send (only those go to the graphics card)
    this.spare = null; this.tex = null; this.src = null; this.fresh = new Set(); this.whole = false; this.box = new THREE.Box2(); this.at = new THREE.Vector2();
    this.workers = [];
    if (OFF || typeof Worker === 'undefined') return;
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 3));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./near-atlas-worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data: m }) => this._take(m);
      w.onerror = e => { console.warn('near ground picture worker failed', e.message); w.terminate(); this.workers = this.workers.filter(x => x !== w); };
      this.workers.push(w);
    }
  }
  get step() { return this.span / this.N; }
  // fast quality: 2 m per dot (a quarter of the memory and work)
  setQuality(mode) { const N = mode === 'fast' ? 1024 : 2048; if (N !== this.N) { this.N = N; this.landKey = null; } }
  start(land) { this.land = land; this.landKey = null; }
  get busy() { return this.known.size < this.wanted; }
  update(camPos) {
    if (!this.workers.length || !this.land || !['endless','island-sandbox','island-savanna','island-savanna2'].includes(this.land.mode)) return;
    const L = this.land, key = this.N + '|' + L.stamps.map(s => s.id).join(',') + '|' + JSON.stringify(L.use?.style || null) + JSON.stringify(L.use?.tune || null);
    const fresh = key !== this.landKey;
    if (fresh) { this.landKey = key; this.known.clear(); this.epochJob = this.job + 1; }
    const half = this.span / 2;
    if (fresh || this.x0 === null || Math.hypot(camPos.x - (this.x0 + half), camPos.z - (this.z0 + half)) > this.span / 4) this._move(camPos, fresh);
    // finished blocks reach the graphics card at most ~1.5 times a second while a picture is being made
    const now = performance.now();
    if (this.dirty && (now - this.lastUpload > 700 || !this.busy)) { this._send(); this.dirty = false; this.lastUpload = now; }
  }
  // send only the arrived blocks, merged into runs along each block row; the small pictures for far viewing
  // (mipmaps) are remade on the graphics card once, after the last run
  _send() {
    const B = Math.round(NEAR_BLOCK / this.step), fresh = this.fresh;
    if (this.whole || !fresh.size) { fresh.clear(); return; }   // a full send is already waiting: it has these blocks too
    const rows = new Map();
    for (const k of fresh) { const j = k >> 16, i = k & 0xffff; (rows.get(j) || rows.set(j, []).get(j)).push(i); }
    fresh.clear();
    const runs = [];
    for (const [j, is] of rows) {
      is.sort((a, b) => a - b);
      for (let s = 0; s < is.length;) { let e = s; while (e + 1 < is.length && is[e + 1] === is[e] + 1) e++; runs.push([is[s], is[e] + 1, j]); s = e + 1; }
    }
    const t = this.tex;
    // three's copy asks the graphics card for five "unpack" settings before every copy, and each question makes the
    // game wait until the card has finished everything queued (measured 2026-11-10: 8 ms per frame on average while a
    // picture was being made, single stalls over 1 s). three itself always leaves those five at 0, so answer 0 here
    // without asking; every other question still goes to the card.
    const gl = this.renderer.getContext(), own = Object.prototype.hasOwnProperty.call(gl, 'getParameter'), ask = gl.getParameter;
    const zero = [gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES];
    gl.getParameter = p => zero.includes(p) ? 0 : ask.call(gl, p);
    try {
      runs.forEach(([i0, i1, j], n) => {
        t.generateMipmaps = n === runs.length - 1;
        this.box.min.set(i0 * B, j * B); this.box.max.set(i1 * B, (j + 1) * B); this.at.set(i0 * B, j * B);
        this.renderer.copyTextureToTexture(this.src, t, this.box, this.at);
      });
    } finally { if (own) gl.getParameter = ask; else delete gl.getParameter; }
    t.generateMipmaps = true; this.stats.sent += runs.length;
  }
  _move(cam, fresh) {
    const N = this.N, step = this.step, half = this.span / 2;
    const x0 = Math.round(cam.x / SNAP) * SNAP - half, z0 = Math.round(cam.z / SNAP) * SNAP - half;
    const size = N * N * 4, same = this.crops?.length === size;
    let crops = same && this.spare?.length === size ? this.spare : null;
    if (crops) crops.fill(0); else crops = new Uint8Array(size);
    const known = new Set();
    // keep what the old picture already has where the two overlap (block keys are world positions)
    if (!fresh && same) {
      const dx = Math.round((x0 - this.x0) / step), dz = Math.round((z0 - this.z0) / step);
      const i0 = Math.max(0, -dx), i1 = Math.min(N, N - dx);
      if (i1 > i0) for (let j = Math.max(0, -dz); j < Math.min(N, N - dz); j++)
        crops.set(this.crops.subarray(((j + dz) * N + i0 + dx) * 4, ((j + dz) * N + i1 + dx) * 4), (j * N + i0) * 4);
      for (const k of this.known) { const [bx, bz] = k.split(',').map(Number); if (bx >= x0 && bz >= z0 && bx < x0 + this.span && bz < z0 + this.span) known.add(k); }
    }
    this.spare = same ? this.crops : null; this.crops = crops; this.known = known; this.x0 = x0; this.z0 = z0;
    // the graphics card picture is only made again when its size changes (quality switch); a move sends it whole once
    if (!this.tex || this.tex.image.width !== N) {
      this.tex?.dispose();
      const t = this.tex = new THREE.DataTexture(crops, N, N, THREE.RGBAFormat);
      t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.anisotropy = 8;
      this.src = new THREE.DataTexture(crops, N, N, THREE.RGBAFormat);   // never sent itself: the block copies read from it
    }
    this.tex.image.data = crops; this.src.image.data = crops;
    this.tex.needsUpdate = true; this.whole = true; this.tex.onUpdate = () => { this.whole = false; }; this.fresh.clear();
    NEAR_ATLAS.uNear.value = this.tex; NEAR_ATLAS.uNearRect.value.set(x0, z0, 1 / this.span, 1 / this.span);
    // every missing block, nearest the camera first, dealt out to the workers in turn
    const list = [];
    for (let bz = z0; bz < z0 + this.span; bz += NEAR_BLOCK) for (let bx = x0; bx < x0 + this.span; bx += NEAR_BLOCK)
      if (!known.has(bx + ',' + bz)) list.push([bx, bz, Math.hypot(bx + 32 - cam.x, bz + 32 - cam.z)]);
    list.sort((a, b) => a[2] - b[2]);
    this.wanted = (this.span / NEAR_BLOCK) ** 2; this.job++; this.t0 = performance.now();
    const L = this.land, W = this.workers.length;
    const landMsg = { land: true, mode: L.mode, seed: L.seed, stamps: L.stamps.map(({ id, x, z, E, H, n, t }) => ({ id, x, z, E, H, n, t })), style: L.use?.style || null, tune: L.use?.tune ? { ...L.use.tune } : null };
    this.workers.forEach((w, i) => w.postMessage({ ...landMsg, job: this.job, step, blocks: list.filter((_, k) => k % W === i).map(([bx, bz]) => [bx, bz]) }));
  }
  _take(m) {
    if (m.job < this.epochJob || m.step !== this.step || !this.crops) return;
    const N = this.N, B = Math.round(NEAR_BLOCK / this.step);
    for (const { bx, bz, px } of m.done) {
      const key = bx + ',' + bz;
      if (bx < this.x0 || bz < this.z0 || bx >= this.x0 + this.span || bz >= this.z0 + this.span || this.known.has(key)) continue;
      this.known.add(key); this.stats.blocks++;
      if (!px) continue;
      this.stats.drawn++;
      const i0 = Math.round((bx - this.x0) / this.step), j0 = Math.round((bz - this.z0) / this.step);
      for (let j = 0; j < B; j++) this.crops.set(px.subarray(j * B * 4, (j + 1) * B * 4), ((j0 + j) * N + i0) * 4);
      this.fresh.add((j0 / B) << 16 | (i0 / B)); this.dirty = true;
    }
    if (!this.busy) this.stats.ms = Math.round(performance.now() - this.t0);
  }
}
