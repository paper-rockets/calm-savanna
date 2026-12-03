// Loads the ready-made building files once and keeps them for every village.
// levels.json / image.json list the 280 shapes; each size is fetched only when a village needs it.
// Image Low pictures go into one atlas per family (one fixed cell per shape, filled as shapes are needed).
import * as THREE from 'three';
import { decodeShape } from './pack.js';

const BASE = new URL('../../assets/cozy/', import.meta.url).href;
export const CELL = 192;                     // atlas cell (px) per Image Low shape; the bake is 384, far views need less
// .binz = the .bin shape gzip-packed (about a third of the download; work/cozy-bake/pack-gzip.py), unpacked here
const FILE = { vl: k => `levels/${k}.vl.binz`, low: k => `levels/${k}.low.binz`, img: k => `image/${k}.img.binz` };
async function unpack(buf) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;   // already unpacked (a server that unpacks .gz on the way)
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

class CozyStore {
  constructor() { this.levels = null; this.images = null; this.shapes = new Map(); this.pending = new Map(); this.atlases = new Map(); this.loading = null; this.bytes = 0; }
  ready() {
    if (!this.loading) this.loading = Promise.all([fetch(BASE + 'levels.json').then(r => r.json()), fetch(BASE + 'image.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))])
      .then(([levels, images]) => { this.levels = levels; this.images = images; return this; });
    return this.loading;
  }
  get isReady() { return !!this.levels; }
  info(key) { return this.levels?.[key] || null; }
  // a ready geometry, or null while it is still loading
  get(key, level) { return this.shapes.get(level + ':' + key) || null; }
  load(key, level) {
    const id = level + ':' + key;
    if (this.shapes.has(id)) return Promise.resolve(this.shapes.get(id));
    if (this.pending.has(id)) return this.pending.get(id);
    if (level === 'img' && !this.images?.[key]) return Promise.resolve(null);
    const p = fetch(BASE + FILE[level](key)).then(r => { if (!r.ok) throw Error(`${r.status} ${FILE[level](key)}`); return r.arrayBuffer(); })
      .then(async packed => {
        this.bytes += packed.byteLength;   // download size
        const buf = await unpack(packed);
        const d = decodeShape(buf), g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
        if (level === 'img') {
          const atlas = this.atlas(this.images[key].family), slot = atlas.slots.get(key), uv = d.uv;
          const cx = (slot % atlas.cols) * CELL, cy = Math.floor(slot / atlas.cols) * CELL;
          for (let i = 0; i < uv.length; i += 2) { uv[i] = (cx + uv[i] * CELL) / atlas.size; uv[i + 1] = 1 - (cy + (1 - uv[i + 1]) * CELL) / atlas.size; }
          g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          await this.cell(key, atlas, cx, cy);
        } else {
          g.setAttribute('color', new THREE.BufferAttribute(d.color, 3));
          g.setAttribute('surfaceSides', new THREE.BufferAttribute(d.surfaceSides || new Float32Array(d.vertexCount), 1));
          // surface number per corner; on Very Low the roof tile number 6 is marked 16 so the paint adds tile rows (Low has real tile rows)
          const sid = new Float32Array(d.vertexCount);
          if (d.surfaceId) for (let i = 0; i < sid.length; i++) sid[i] = level === 'vl' && d.surfaceId[i] === 6 ? 16 : d.surfaceId[i];
          g.setAttribute('surfaceId', new THREE.BufferAttribute(sid, 1));
        }
        g.setIndex(new THREE.BufferAttribute(d.index, 1));
        g.computeBoundingBox(); g.computeBoundingSphere();
        g.userData.shared = true;   // owned by the store, never disposed with a village
        this.shapes.set(id, g); this.pending.delete(id);
        return g;
      })
      .catch(e => { this.pending.delete(id); console.warn('Cozy shape not loaded', id, e.message); return null; });
    this.pending.set(id, p);
    return p;
  }
  // one atlas per family, a fixed cell for every shape of that family
  atlas(family) {
    let a = this.atlases.get(family);
    if (a) return a;
    const keys = Object.keys(this.images || {}).filter(k => this.images[k].family === family).sort();
    const cols = Math.max(1, Math.ceil(Math.sqrt(keys.length))), size = cols * CELL;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#c8bfa9'; ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    a = { family, cols, size, canvas, ctx, texture, slots: new Map(keys.map((k, i) => [k, i])), filled: new Set() };
    this.atlases.set(family, a);
    return a;
  }
  async cell(key, atlas, cx, cy) {
    if (atlas.filled.has(key)) return;
    atlas.filled.add(key);
    const img = new Image(); img.decoding = 'async'; img.src = BASE + `image/${key}.webp`;
    try { await img.decode(); } catch (e) { atlas.filled.delete(key); return; }
    atlas.ctx.drawImage(img, cx, cy, CELL, CELL);
    atlas.texture.needsUpdate = true;
  }
}
export const cozyStore = new CozyStore();
