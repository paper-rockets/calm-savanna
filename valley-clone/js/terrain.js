// Ground height. First a smooth "natural" height (hills, coast, hilltop), then a grid that gets
// flattened under roads, squares and houses, and carved for rivers and ponds.
import { finishSteps } from './build-steps.js';
import { clamp, smooth, lerp, Path } from './geom.js';

export function coastSd(c, noise, x, z) {
  // > 0 means sea side
  const u = x * c.tx + z * c.tz;
  return x * c.cx + z * c.cz - c.o - noise.fbm(u / 60, 7.7, 2) * 12;
}

// ponds and lakes are not perfect circles: their edge wobbles a little
export function pondRadius(p, ang) {
  const ph = p.ph ?? ((p.x * 12.9898 + p.z * 78.233) % 6.283);
  const w = p.wob ?? 0.22;
  return p.r * (1 + w * (0.55 * Math.sin(2 * ang + ph) + 0.3 * Math.sin(3 * ang + ph * 1.7) + 0.15 * Math.sin(5 * ang + ph * 2.3)));
}

export function makeBaseHeight(opt, noise, R, E) {
  const amp = 1.5 + opt.hills * 15;
  const coast = opt.coast;
  return function h0(x, z) {
    const d = Math.hypot(x, z);
    const calm = 0.25 + 0.75 * smooth(R * 0.25, R * 1.25, d);
    let h = amp * (noise.fbm(x / 120, z / 120, 4) + 0.3 * noise.fbm(x / 38 + 50, z / 38 - 20, 3)) * calm;
    // gentle hills rising around the edges frame the village like a valley
    h += amp * 0.6 * smooth(R * 0.95, E * 1.05, d) * (0.6 + 0.4 * noise.fbm(x / 70 + 9, z / 70 + 3, 2));
    if (opt.hillH) h += opt.hillH * Math.exp(-(d * d) / (R * R * 0.32));
    if (coast) {
      const sd = coastSd(coast, noise, x, z);
      const land = 1.3 + Math.max(0, h) * 0.8 + Math.max(0, -sd) * 0.05;
      const sea = -1.2 - Math.max(0, sd) * 0.13;
      const t = smooth(-5, 6, sd);
      h = land * (1 - t) + Math.min(sea, land) * t;
    }
    return h;
  };
}

export class Terrain {
  constructor(E, h0, step = 1.8, maxN = 280, defer = false) {
    this.E = E;
    this.N = Math.min(maxN, Math.ceil((2 * E) / step));
    this.step = (2 * E) / this.N;
    const n1 = this.N + 1;
    this.h = new Float32Array(n1 * n1);
    if (!defer) finishSteps(this.fillHeights(h0));
  }
  *fillHeights(h0) {
    const n1 = this.N + 1, E = this.E;
    for (let j = 0; j <= this.N; j++) {
      for (let i = 0; i <= this.N; i++) this.h[j * n1 + i] = h0(-E + i * this.step, -E + j * this.step);
      yield;
    }
  }
  sample(x, z) {
    const n1 = this.N + 1;
    const fx = clamp((x + this.E) / this.step, 0, this.N - 0.0001);
    const fz = clamp((z + this.E) / this.step, 0, this.N - 0.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const h = this.h;
    const a = h[j * n1 + i], b = h[j * n1 + i + 1], c = h[(j + 1) * n1 + i], d = h[(j + 1) * n1 + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  // visit every grid vertex inside a square window
  _each(x, z, r, fn) {
    const n1 = this.N + 1;
    const i0 = Math.max(0, Math.floor((x - r + this.E) / this.step)), i1 = Math.min(this.N, Math.ceil((x + r + this.E) / this.step));
    const j0 = Math.max(0, Math.floor((z - r + this.E) / this.step)), j1 = Math.min(this.N, Math.ceil((z + r + this.E) / this.step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      fn(j * n1 + i, -this.E + i * this.step, -this.E + j * this.step);
    }
  }

  // Roads follow a smoothed height so they never climb in steps; the land beside them blends in.
  flattenRoads(roads) {
    const n = this.h.length;
    const bestK = new Float32Array(n).fill(1e9), bestH = new Float32Array(n);
    for (const r of roads) {
      const P = r.path.pts;
      let hs = P.map(p => this.sample(p[0], p[1]));
      for (let pass = 0; pass < 3; pass++) {
        const o = hs.slice();
        for (let i = 0; i < hs.length; i++) {
          let s = 0, c = 0;
          for (let k = -6; k <= 6; k++) { const q = hs[Math.min(hs.length - 1, Math.max(0, i + k))]; s += q; c++; }
          o[i] = s / c;
        }
        hs = o;
      }
      r.hs = hs;
      const hw = r.width / 2;
      for (let i = 0; i < P.length; i++) {
        const [px, pz] = P[i];
        this._each(px, pz, hw + 5, (k, x, z) => {
          const key = Math.hypot(x - px, z - pz) - hw;
          if (key < bestK[k]) { bestK[k] = key; bestH[k] = hs[i]; }
        });
      }
    }
    for (let k = 0; k < n; k++) {
      if (bestK[k] > 5) continue;
      const w = 1 - smooth(0.2, 5, bestK[k]);
      this.h[k] = lerp(this.h[k], bestH[k] - 0.04, w);
    }
  }
  flattenRect(o, pad, margin = 3) {
    this._each(o.x, o.z, o.br + margin, (k, x, z) => {
      const dx = x - o.x, dz = z - o.z;
      const lx = Math.abs(dx * o.ux + dz * o.uz) - o.hw, lz = Math.abs(dx * o.vx + dz * o.vz) - o.hd;
      const d = Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
      if (d > margin) return;
      const w = 1 - smooth(0, margin, d);
      this.h[k] = lerp(this.h[k], pad, w);
    });
  }
  flattenCircle(cx, cz, r, pad, margin = 4) {
    this._each(cx, cz, r + margin, (k, x, z) => {
      const d = Math.max(0, Math.hypot(x - cx, z - cz) - r);
      if (d > margin) return;
      this.h[k] = lerp(this.h[k], pad, 1 - smooth(0, margin, d));
    });
  }
  avgRect(o) {
    let s = 0, mn = Infinity, n = 0;
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
      const x = o.x + a * o.hw * o.ux + b * o.hd * o.vx, z = o.z + a * o.hw * o.uz + b * o.hd * o.vz;
      const h = this.sample(x, z); s += h; n++; if (h < mn) mn = h;
    }
    return { avg: s / n, min: mn };
  }

  // River: water level only ever goes downhill; the bed and banks are carved into the ground.
  carveRiver(river) {
    const P = river.path.pts, hw = river.hw;
    // fixed = the big world already knows this river's water level point by point: use it as given
    let L;
    if (river.fixed && river.levels && river.levels.length === P.length) L = river.levels.slice();
    else {
      L = P.map(p => {
        let m = Infinity;
        for (const [ox, oz] of [[0, 0], [hw, 0], [-hw, 0], [0, hw], [0, -hw]]) m = Math.min(m, this.sample(p[0] + ox, p[1] + oz));
        return m - 0.9;
      });
      if (L[0] < L[L.length - 1]) { L.reverse(); P.reverse(); river.path = new Path(P); }
      for (let i = 1; i < L.length; i++) L[i] = Math.min(L[i], L[i - 1] - 0.004);
      river.levels = L;
    }
    const n = this.h.length;
    const bestD = new Float32Array(n).fill(1e9), bestL = new Float32Array(n);
    for (let i = 0; i < P.length; i++) {
      const [px, pz] = P[i];
      this._each(px, pz, hw + 9, (k, x, z) => {
        const d = Math.hypot(x - px, z - pz);
        if (d < bestD[k]) { bestD[k] = d; bestL[k] = L[i]; }
      });
    }
    for (let k = 0; k < n; k++) {
      const d = bestD[k];
      if (d > hw + 9) continue;
      const lv = bestL[k];
      let target;
      if (d < hw) target = lv - 0.35 - 1.3 * (1 - (d / hw) ** 2);
      else target = lv + 0.25 + (d - hw) * 0.45;
      if (target < this.h[k]) this.h[k] = d < hw ? target : lerp(this.h[k], target, 1 - smooth(hw, hw + 9, d) * 0.6);
      else if (river.fixed && d >= hw && d < hw + 3 && this.h[k] > -0.5 && this.h[k] < lv + 0.3) this.h[k] = lv + 0.3;   // low banks stay above the water
    }
  }
  // someone else's channel rule (the big world's land, fn(x, z, h) -> h): every grid point is cut exactly the way the
  // land cuts its own ground, so the village's banks meet the land's water surface with no gaps or zigzag edges
  carveWith(fn) { finishSteps(this.carveWithSteps(fn)); }
  *carveWithSteps(fn) {
    const n1 = this.N + 1;
    for (let j = 0; j <= this.N; j++) {
      for (let i = 0; i <= this.N; i++) {
        const k = j * n1 + i;
        this.h[k] = fn(-this.E + i * this.step, -this.E + j * this.step, this.h[k]);
      }
      yield;
    }
  }
  riverLevelAt(river, x, z) {
    const q = river.path.nearest(x, z);
    const i = Math.min(river.levels.length - 1, Math.round(q.s / (river.path.len / (river.levels.length - 1))));
    return river.levels[i];
  }
  carvePond(p) {
    const lv = p.level, deep = Math.min(4, Math.max(1.1, p.r * 0.1));
    this._each(p.x, p.z, p.r * 1.35 + 4, (k, x, z) => {
      const d = Math.hypot(x - p.x, z - p.z), rr = pondRadius(p, Math.atan2(z - p.z, x - p.x));
      let target;
      if (d < rr) target = lv - 0.3 - deep * (1 - (d / rr) ** 2);
      else target = lv + 0.2 + (d - rr) * 0.3;
      if (target < this.h[k]) this.h[k] = target;
    });
  }
}
