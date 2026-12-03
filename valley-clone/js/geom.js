// Small 2D helpers: paths (roads, rivers), rotated rectangles (house plots) and a spatial grid.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Path {
  constructor(pts, closed = false) {
    this.pts = pts;
    this.closed = closed;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    this.len = this.cum[this.cum.length - 1];
  }
  // point, unit tangent and left normal at distance s along the path
  at(s) {
    s = clamp(s, 0, this.len);
    let lo = 0, hi = this.cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.cum[m] <= s) lo = m; else hi = m; }
    const a = this.pts[lo], b = this.pts[hi];
    const segL = this.cum[hi] - this.cum[lo] || 1;
    const t = (s - this.cum[lo]) / segL;
    const tx = (b[0] - a[0]) / segL, tz = (b[1] - a[1]) / segL;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx, tz, nx: -tz, nz: tx };
  }
  nearest(x, z) {
    let best = { d: Infinity, s: 0, x: 0, z: 0, i: 0 };
    const P = this.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const L2 = dx * dx + dz * dz || 1;
      let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2;
      t = clamp(t, 0, 1);
      const px = a[0] + dx * t, pz = a[1] + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { d, s: this.cum[i] + t * Math.sqrt(L2), x: px, z: pz, i };
    }
    return best;
  }
}

export function chaikin(pts, iters = 2, closed = false) {
  let p = pts;
  for (let k = 0; k < iters; k++) {
    const out = closed ? [] : [p[0]];
    const n = p.length;
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const a = p[i], b = p[(i + 1) % n];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) out.push(p[n - 1]); else out.push(out[0]);
    p = out;
  }
  return p;
}

export function resample(pts, step) {
  const P = new Path(pts);
  const n = Math.max(1, Math.round(P.len / step));
  const out = [];
  for (let i = 0; i <= n; i++) { const q = P.at(P.len * i / n); out.push([q.x, q.z]); }
  return out;
}

// Rotated rectangle. rot follows three.js rotation.y: local +z (the front) points to (sin rot, cos rot).
export function obb(x, z, rot, hw, hd) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return { x, z, rot, hw, hd, ux: c, uz: -s, vx: s, vz: c, br: Math.hypot(hw, hd) };
}
export function toWorld(o, lx, lz) { return [o.x + lx * o.ux + lz * o.vx, o.z + lx * o.uz + lz * o.vz]; }
export function toLocal(o, px, pz) { const dx = px - o.x, dz = pz - o.z; return [dx * o.ux + dz * o.uz, dx * o.vx + dz * o.vz]; }
export function obbCorners(o) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toWorld(o, a * o.hw, b * o.hd));
}
export function obbOverlap(a, b, m = 0) {
  const axes = [[a.ux, a.uz], [a.vx, a.vz], [b.ux, b.uz], [b.vx, b.vz]];
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const [ax, az] of axes) {
    const ra = (a.hw + m) * Math.abs(a.ux * ax + a.uz * az) + (a.hd + m) * Math.abs(a.vx * ax + a.vz * az);
    const rb = b.hw * Math.abs(b.ux * ax + b.uz * az) + b.hd * Math.abs(b.vx * ax + b.vz * az);
    if (Math.abs(dx * ax + dz * az) > ra + rb) return false;
  }
  return true;
}
export function circleObb(px, pz, r, o) {
  const [lx, lz] = toLocal(o, px, pz);
  const cx = clamp(lx, -o.hw, o.hw), cz = clamp(lz, -o.hd, o.hd);
  return (lx - cx) ** 2 + (lz - cz) ** 2 < r * r;
}
export function pointInObb(px, pz, o, m = 0) {
  const [lx, lz] = toLocal(o, px, pz);
  return Math.abs(lx) <= o.hw + m && Math.abs(lz) <= o.hd + m;
}

// Uniform grid of buckets; items are inserted with a bounding radius.
export class Grid {
  constructor(cell = 12) { this.cell = cell; this.map = new Map(); }
  _range(x, z, r) {
    const c = this.cell;
    return [Math.floor((x - r) / c), Math.floor((x + r) / c), Math.floor((z - r) / c), Math.floor((z + r) / c)];
  }
  insert(item, x, z, r) {
    const [i0, i1, j0, j1] = this._range(x, z, r);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * 100003 + j;
      let a = this.map.get(k);
      if (!a) { a = []; this.map.set(k, a); }
      a.push(item);
    }
  }
  // calls fn(item) once per nearby item; stops early if fn returns true
  query(x, z, r, fn) {
    const [i0, i1, j0, j1] = this._range(x, z, r);
    const seen = new Set();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.map.get(i * 100003 + j);
      if (!a) continue;
      for (const it of a) {
        if (seen.has(it)) continue;
        seen.add(it);
        if (fn(it)) return true;
      }
    }
    return false;
  }
}
