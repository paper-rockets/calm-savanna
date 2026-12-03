// Hydrology generator: natural downhill rivers, clean lake basins, and confluences
import { makeRng, makeNoise, hash } from '../../rng.js';

const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Lakes fill a real dip in the ground. lk.shore holds the distance from the lake's middle to its shore in
// LAKE_DIRS directions (where the ground rises above the water), so the shore follows the land.
export const LAKE_DIRS = 64;
export function lakeShoreAt(lk, ang) {
  if (!lk.shore) return lk.r;                          // a plain round lake (no measured shore)
  const S = lk.shore, N = S.length;
  let t = (ang / (Math.PI * 2)) * N; t = ((t % N) + N) % N;
  const i = Math.floor(t), f = t - i;
  // a smooth curve through the measured directions (straight lines between them made pointed corners)
  const p0 = S[(i + N - 1) % N], p1 = S[i], p2 = S[(i + 1) % N], p3 = S[(i + 2) % N];
  const radius = 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
  // Remain inside the indexed bounding radius: cubic overshoot used to
  // let the water mesh extend past the basin's spatial lookup.
  return Math.max(4, Math.min(Math.max(p1, p2), Math.max(Math.min(p1, p2), radius)));
}
// distance from (x, z) to the lake's shore: below 0 = in the water
export function lakeEdgeDist(lk, x, z) {
  const dx = x - lk.x, dz = z - lk.z, raw = Math.hypot(dx, dz);
  if (raw > lk.r + 400) return raw - lk.r;
  return raw - lakeShoreAt(lk, Math.atan2(dz, dx));
}

export class WatershedSystem {
  constructor(macroWorld, seed = 1) {
    this.macro = macroWorld;
    this.seed = seed >>> 0;
    this.noise = makeNoise(this.seed * 23 + 5);
    this.lakeCache = new Map();
  }

  // Lakes of one region (own random numbers, cached: neighbouring regions' rivers need them too).
  // Each try rolls a random spot downhill to the bottom of its dip, then fills the dip with water up to
  // just under its lowest edge. Only lakes whose middle lies in this region belong to it (no doubles).
  regionLakes(rx, rz, regionSize = 2048) {
    const k = rx + ',' + rz;
    let lakes = this.lakeCache.get(k);
    if (lakes) return lakes;
    lakes = [];
    const x0 = rx * regionSize, z0 = rz * regionSize;
    const rng = makeRng(hash(this.seed, 'lakes', rx, rz));
    const H = (x, z) => this.macro.getBroadElevation(x, z);
    const climate = this.macro.getClimate(x0 + regionSize * 0.5, z0 + regionSize * 0.5, 30);
    const abundance = this.noise.n2(rx / 3 + 17, rz / 3 - 11) * 0.5 + 0.5;
    const limit = abundance < 0.25 ? 0 : abundance > 0.68 && climate.moist > 0.48 ? 3 : 1 + (rng() < climate.moist ? 1 : 0);
    for (let t = 0; t < 8 && lakes.length < limit; t++) {
      let x = x0 + rng.range(0, regionSize), z = z0 + rng.range(0, regionSize), h = H(x, z);
      if (h < 4 || h > 120) continue;
      // roll downhill to the bottom of the dip
      for (let i = 0; i < 160; i++) {
        let best = null;
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2, nx = x + Math.cos(ang) * 20, nz = z + Math.sin(ang) * 20, nh = H(nx, nz);
          if (!best || nh < best.h) best = { x: nx, z: nz, h: nh };
        }
        if (best.h >= h) break;
        x = best.x; z = best.z; h = best.h;
      }
      if (h < 3 || x < x0 || x >= x0 + regionSize || z < z0 || z >= z0 + regionSize) continue;   // ran down to the sea, or left the region
      if (lakes.some(lk => Math.hypot(lk.x - x, lk.z - z) < lk.r + 300)) continue;
      // lowest edge: along each direction the highest ground within 500 m; the lowest of those is where it would spill
      let rim = Infinity;
      for (let a = 0; a < LAKE_DIRS; a++) {
        const ang = (a / LAKE_DIRS) * Math.PI * 2, c = Math.cos(ang), sn = Math.sin(ang);
        let top = -Infinity;
        for (let d = 10; d <= 500; d += 10) top = Math.max(top, H(x + c * d, z + sn * d));
        rim = Math.min(rim, top);
      }
      const fillDepth = rng.range(2.4, 11.5);
      const level = Math.min(rim - 0.4, h + fillDepth);
      if (level - h < 1.6) continue;                     // too shallow a dip
      // the shore: first point along each direction where the ground rises above the water
      const shore = [];
      for (let a = 0; a < LAKE_DIRS; a++) {
        const ang = (a / LAKE_DIRS) * Math.PI * 2, c = Math.cos(ang), sn = Math.sin(ang);
        let d = 4;
        while (d < 500 && H(x + c * d, z + sn * d) < level) d += 4;
        shore.push(d);
      }
      // soften single-direction spikes (narrow gullies) so the shore is a smooth wobbly line
      let sm2 = shore.map((d, i) => Math.min(d, (shore[(i + LAKE_DIRS - 1) % LAKE_DIRS] + shore[(i + 1) % LAKE_DIRS]) * 0.5 + 25));
      // One light smoothing pass keeps the measured coves and fingers of the basin.
      for (let pass = 0; pass < 1; pass++) sm2 = sm2.map((d, i) => d * 0.5 + (sm2[(i + LAKE_DIRS - 1) % LAKE_DIRS] + sm2[(i + 1) % LAKE_DIRS]) * 0.25);
      const mean = sm2.reduce((a, b) => a + b, 0) / LAKE_DIRS, r = Math.max(...sm2);
      if (mean < 24 || r > 480) continue;                // retain small ponds alongside larger valley lakes
      lakes.push({ x, z, r, level, shore: sm2, bottom: h });
    }
    this.lakeCache.set(k, lakes);
    if (this.lakeCache.size > 120) this.lakeCache.delete(this.lakeCache.keys().next().value);
    return lakes;
  }

  // Generates rivers and lakes for a specific region (rx, rz, size = 2048m)
  generateRegionHydrology(rx, rz, regionSize = 2048, riversEnabled = true) {
    const x0 = rx * regionSize;
    const z0 = rz * regionSize;
    const rng = makeRng(hash(this.seed, 'hydro', rx, rz));

    const rivers = [];
    const lakes = [];

    // 1. Lakes: this region's own, plus the neighbours' (a river that reaches one ends there)
    lakes.push(...this.regionLakes(rx, rz, regionSize));
    const nearLakes = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) nearLakes.push(...this.regionLakes(rx + dx, rz + dz, regionSize));
    if (!riversEnabled) return { rivers, lakes, nearLakes };

    // 2. River sources: each try takes the highest of 6 spots (a valley head on the hills), then
    // traces downhill to a lake or the sea. Aim: about one river per land region, all ending in water.
    const riverSources = rng.int(1, 3);
    for (let s = 0, tries = 0; s < riverSources && tries < 14; tries++) {
      let sx = 0, sz = 0, startH = -Infinity;
      for (let k = 0; k < 6; k++) {
        const x = x0 + rng.range(150, regionSize - 150), z = z0 + rng.range(150, regionSize - 150);
        const h = this.macro.getBroadElevation(x, z);
        if (h <= 320 && h > startH) { sx = x; sz = z; startH = h; }
      }
      if (startH < 16) continue;
      // not too close to a river this region already has
      if (rivers.some(r => r.some(q => Math.hypot(q.x - sx, q.z - sz) < 260))) continue;

      if (nearLakes.some(lk => lakeEdgeDist(lk, sx, sz) < 60)) continue;
      const path = this.traceDownhillRiver(sx, sz, startH, nearLakes);
      if (path && path.length >= 8) {
        rivers.push(path); s++;
      }
    }

    return { rivers, lakes, nearLakes };   // nearLakes: this region's and its neighbours' (villages keep clear of all of them)
  }

  // Trace a river from its spring down to a lake or the sea. Each step goes to the lowest ground ahead
  // (within 75 degrees of the way it is flowing, so it never doubles back). The water level only ever
  // drops, and stays about 0.6 m under the ground, so the river sits in a shallow bed, never a deep ditch.
  // A river that gets stuck in a hollow, or never reaches the sea or a lake, is thrown away
  // (so no river ever just stops in the grass, and no short stream ends in a round pond).
  traceDownhillRiver(startX, startZ, startH, lakes) {
    const step = 32, maxSteps = 170;
    let curX = startX, curZ = startZ, hw = 3.2, dir = null;
    const pts = [{ x: curX, z: curZ, lv: startH - 0.6, hw }];
    let end = null;
    for (let i = 0; i < maxSteps; i++) {
      let best = null;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        if (dir !== null) { let d = Math.abs(ang - dir) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; if (d > 1.31) continue; }
        const nx = curX + Math.cos(ang) * step, nz = curZ + Math.sin(ang) * step;
        const nh = this.macro.getBroadElevation(nx, nz);
        if (!best || nh < best.h) best = { x: nx, z: nz, h: nh, ang };
      }
      // the lowest ground ahead is higher than here: a hollow. Climb out only over a low rim.
      const lastLv = pts[pts.length - 1].lv;
      // stuck in a dip: look further ahead (up to 260 m) for ground lower than the water and cut a shallow
      // channel there through the low rim (never more than 4 m deep). No way out = no river (no tadpole ponds).
      if (best.h - 0.6 > lastLv) {
        const out = this.findSpill(curX, curZ, dir, lastLv);
        if (!out) { if (best.h - 0.6 > lastLv + 3.5) return null; }
        else { best = out; }
      }
      dir = dir === null ? best.ang : Math.atan2(Math.sin(dir) * 0.35 + Math.sin(best.ang), Math.cos(dir) * 0.35 + Math.cos(best.ang));
      curX = best.x; curZ = best.z;
      const lv = Math.min(lastLv, best.h - 0.6);
      hw = Math.min(9.0, hw + 0.07);
      let lake = null;
      for (const lk of lakes) if (lakeEdgeDist(lk, curX, curZ) < 0) { lake = lk; break; }
      if (lake) { pts.push({ x: curX, z: curZ, lv: Math.max(lake.level, Math.min(lastLv, lake.level + 0.05)), hw }); end = 'lake'; break; }
      if (best.h <= 0.2) {
        // run on a little past the beach so the river mouth opens into the sea, no gap at the shore
        pts.push({ x: curX, z: curZ, lv: 0.1, hw: hw + 1.5 });
        pts.push({ x: curX + Math.cos(dir) * step * 1.5, z: curZ + Math.sin(dir) * step * 1.5, lv: 0.05, hw: hw + 2.5 });
        end = 'sea'; break;
      }
      pts.push({ x: curX, z: curZ, lv: Math.max(0.2, lv), hw });
    }
    if (!end || pts.length < 18) return null;           // short streams (under ~550 m) look like tadpoles: leave them out
    return this.smoothRiverPath(pts);
  }

  // Lowest spot 64-260 m ahead (within 100 degrees of the flow) whose ground is under the water level,
  // reachable without cutting more than 4 m through the rim on the way. Returns the first point of the way.
  findSpill(x, z, dir, lv) {
    let best = null;
    for (let r = 64; r <= 260; r += 32) {
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * Math.PI * 2;
        if (dir !== null) { let d = Math.abs(ang - dir) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; if (d > 1.75) continue; }
        const tx = x + Math.cos(ang) * r, tz = z + Math.sin(ang) * r;
        const th = this.macro.getBroadElevation(tx, tz);
        if (th - 0.6 > lv - 0.3) continue;
        let rim = -Infinity;
        for (let k = 1; k < r / 16; k++) rim = Math.max(rim, this.macro.getBroadElevation(x + Math.cos(ang) * k * 16, z + Math.sin(ang) * k * 16));
        if (rim - lv > 4.6) continue;
        const score = rim + r * 0.004;
        if (!best || score < best.score) best = { score, ang, r };
      }
      if (best) break;
    }
    if (!best) return null;
    const nx = x + Math.cos(best.ang) * 32, nz = z + Math.sin(best.ang) * 32;
    return { x: nx, z: nz, h: this.macro.getBroadElevation(nx, nz), ang: best.ang };
  }

  smoothRiverPath(pts) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      out.push({
        x: p0.x * 0.75 + p1.x * 0.25,
        z: p0.z * 0.75 + p1.z * 0.25,
        lv: p0.lv * 0.75 + p1.lv * 0.25,
        hw: p0.hw * 0.75 + p1.hw * 0.25
      });
      out.push({
        x: p0.x * 0.25 + p1.x * 0.75,
        z: p0.z * 0.25 + p1.z * 0.75,
        lv: p0.lv * 0.25 + p1.lv * 0.75,
        hw: p0.hw * 0.25 + p1.hw * 0.75
      });
    }
    out.push(pts[pts.length - 1]);

    // Ensure strict monotonicity after smoothing
    for (let i = 1; i < out.length; i++) {
      out[i].lv = Math.min(out[i - 1].lv, out[i].lv);
    }
    return out;
  }
}
