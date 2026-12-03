import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { connectHomes } from './cozy-paths.js';
import { shapeFields } from './cozy-fields.js';
const TAU=Math.PI*2;
export class Space {
  constructor(L, h0, noise) {
    this.L = L; this.E = L.E; this.h0 = h0; this.noise = noise;
    this.rects = new Grid(16); this.circ = new Grid(8); this.zones = [];
  }
  addRect(o, tag) { o.tag = tag; this.rects.insert(o, o.x, o.z, o.br); return o; }
  addCircle(x, z, r, tag, ref = null, s = 0) { const c = { x, z, r, tag, ref, s }; this.circ.insert(c, x, z, r); return c; }
  addPath(path, hw, tag, ref) { for (let s = 0; s <= path.len; s += 1.5) { const p = path.at(s); this.addCircle(p.x, p.z, hw, tag, ref, s); } }
  addZone(x, z, r, tag) { this.zones.push({ x, z, r, tag }); }
  onLand(x, z, m = 2.5) {
    if (this.L.lakeFn && this.L.lakeFn(x, z)) return false;
    if (this.L.waterFn && Number.isFinite(this.L.waterFn(x, z))) return false;
    if (this.L.heightFn) return this.h0(x, z) > 0.7 + m * 0.2;
    return !this.L.coast || coastSd(this.L.coast, this.noise, x, z) < -m;
  }
  _ign(opt, tag) { return opt.ignoreTags && opt.ignoreTags.includes(tag); }
  rectFree(o, opt = {}) {
    const m = opt.margin ?? 1, rm = opt.roadMargin ?? 0.5, slope = opt.slope ?? 2.5, E = this.E - (opt.edge ?? 3);
    const cs = obbCorners(o);
    for (const [x, z] of cs) if (Math.abs(x) > E || Math.abs(z) > E || (this.L.clipR && Math.hypot(x, z) > this.L.clipR - 3)) return false;
    if (this.rects.query(o.x, o.z, o.br + m, it => !this._ign(opt, it.tag) && obbOverlap(o, it, m))) return false;
    if (this.circ.query(o.x, o.z, o.br + rm + 1, c => !this._ign(opt, c.tag) && circleObb(c.x, c.z, c.r + rm, o))) return false;
    for (const zn of this.zones) if (!this._ign(opt, zn.tag) && circleObb(zn.x, zn.z, zn.r, o)) return false;
    const samples = [];
    for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) samples.push(toWorld(o, u * o.hw, v * o.hd));
    if (this.L.coast || this.L.heightFn || this.L.waterFn || this.L.lakeFn) for (const [x, z] of samples) if (!this.onLand(x, z, opt.coastM ?? 2.5)) return false;
    if (slope < 90) {
      let mn = Infinity, mx = -Infinity;
      for (const [x, z] of [...cs, [o.x, o.z]]) { const h = this.h0(x, z); if (h < mn) mn = h; if (h > mx) mx = h; }
      if (mx - mn > slope) return false;
    }
    return true;
  }
  circleFree(x, z, r, opt = {}) {
    const m = opt.margin ?? 0.5, rm = opt.roadMargin ?? 0.5, E = this.E - (opt.edge ?? 2);
    if (Math.abs(x) > E || Math.abs(z) > E || (this.L.clipR && Math.hypot(x, z) + r > this.L.clipR - 2)) return false;
    if (this.rects.query(x, z, r + m, it => !this._ign(opt, it.tag) && circleObb(x, z, r + m, it))) return false;
    if (this.circ.query(x, z, r + rm + 1, c => !this._ign(opt, c.tag) && Math.hypot(c.x - x, c.z - z) < c.r + r + (c.tag === 'road' || c.tag === 'river' ? rm : m))) return false;
    for (const zn of this.zones) if (!this._ign(opt, zn.tag) && Math.hypot(zn.x - x, zn.z - z) < zn.r + r) return false;
    if ((this.L.coast || this.L.heightFn) && !this.onLand(x, z, opt.coastM ?? 2)) return false;
    return true;
  }
  nearestRoad(x, z, r) {
    let best = null, bd = Infinity;
    this.circ.query(x, z, r, c => {
      if (c.tag !== 'road') return;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bd) { bd = d; best = c; }
    });
    return best && bd < r ? { c: best, d: bd } : null;
  }
}

