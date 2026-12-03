// Painted valley's cloud shapes in plain JavaScript (no Three.js), so a worker can build them: the billow noise,
// the cumulus heaps, which cloud stands in which 9 km square, the distance to a cloud's skin, and the cloud
// turned into a mesh with its paint worked out once per corner (painted-cloud-mesh.js draws it).
// The shapes and the paint are from E:\Z Current Projects\painted-valley src/valley/clouds.js (MIT, Patch;
// LICENSES/painted-valley-MIT.txt); the mesh-making (surface nets) is new.

export const PER_CLOUD = 44;
// owner 2026-11-14: the sky clouds looked too big, so every main cloud is this share of its old width and height (the horizon ring is not touched)
const CLOUD_SIZE = 0.3;   // valley: owner 2026-11-15 'too massive', dark grey towers filled the sky
// test: ?puffs=2 = twice as many bumps per small cloud, each a bit smaller (more painted shading)
const MORE = Math.max(0.5, +(new URLSearchParams(globalThis.location?.search || '').get('puffs') || 1));
export const CELL = 2800;   // metres: one cloud at most in each square of this size
export const BILLOW = 64;   // the billow noise repeats every this many texels

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Painted valley's billows: 4 numbers a texel (round lumps big, smaller, a smooth field, fine lumps), 64^3. */
let billowCache = null;
export function billowData() {
  if (billowCache) return billowCache;
  const size = BILLOW;
  const random = mulberry(90210);
  const grid = (f) => { const p = new Float32Array(f * f * f * 3); for (let i = 0; i < p.length; i++) p[i] = random(); return p; };
  const lumps = (pts, f, x, y, z) => {
    const px = x * f, py = y * f, pz = z * f;
    const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) {
      const cz = (iz + dz + f) % f;
      for (let dy = -1; dy <= 1; dy++) {
        const cy = (iy + dy + f) % f;
        for (let dx = -1; dx <= 1; dx++) {
          const cx = (ix + dx + f) % f;
          const k = (cx + (cy + cz * f) * f) * 3;
          const ex = ix + dx + pts[k] - px, ey = iy + dy + pts[k + 1] - py, ez = iz + dz + pts[k + 2] - pz;
          const d = ex * ex + ey * ey + ez * ez;
          if (d < best) best = d;
        }
      }
    }
    return Math.sqrt(Math.max(0, 1 - best * 1.5));
  };
  const lattice = (f) => { const p = new Float32Array(f * f * f); for (let i = 0; i < p.length; i++) p[i] = random(); return p; };
  const value = (lat, f, x, y, z) => {
    const px = x * f, py = y * f, pz = z * f;
    const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    const s = (t) => t * t * (3 - 2 * t);
    const fx = s(px - ix), fy = s(py - iy), fz = s(pz - iz);
    const at = (i, j, k) => lat[((ix + i) % f) + (((iy + j) % f) + ((iz + k) % f) * f) * f];
    const x00 = at(0, 0, 0) + (at(1, 0, 0) - at(0, 0, 0)) * fx;
    const x10 = at(0, 1, 0) + (at(1, 1, 0) - at(0, 1, 0)) * fx;
    const x01 = at(0, 0, 1) + (at(1, 0, 1) - at(0, 0, 1)) * fx;
    const x11 = at(0, 1, 1) + (at(1, 1, 1) - at(0, 1, 1)) * fx;
    const y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy;
    return y0 + (y1 - y0) * fz;
  };
  const w = [grid(3), grid(6), grid(12), grid(24)];
  const v = [lattice(4), lattice(8), lattice(16)];
  const data = new Float32Array(size * size * size * 4);
  let k = 0;
  for (let zi = 0; zi < size; zi++) {
    const z = (zi + 0.5) / size;
    for (let yi = 0; yi < size; yi++) {
      const y = (yi + 0.5) / size;
      for (let xi = 0; xi < size; xi++) {
        const x = (xi + 0.5) / size;
        const a = lumps(w[0], 3, x, y, z), b = lumps(w[1], 6, x, y, z), c = lumps(w[2], 12, x, y, z), d = lumps(w[3], 24, x, y, z);
        data[k++] = Math.min(1, a * 0.6 + b * 0.28 + c * 0.12);
        data[k++] = Math.min(1, b * 0.55 + c * 0.3 + d * 0.15);
        data[k++] = value(v[0], 4, x, y, z) * 0.57 + value(v[1], 8, x, y, z) * 0.29 + value(v[2], 16, x, y, z) * 0.14;
        data[k++] = Math.min(1, c * 0.6 + d * 0.4);
      }
    }
  }
  billowCache = data;
  return data;
}

/** One channel of the billows at q, read as the GLSL billow() reads it (smoothed between texels, repeating). */
function billow(data, qx, qy, qz, ch) {
  const N = BILLOW;
  const sx = qx * N + 0.5, sy = qy * N + 0.5, sz = qz * N + 0.5;
  const ix = Math.floor(sx), iy = Math.floor(sy), iz = Math.floor(sz);
  let fx = sx - ix, fy = sy - iy, fz = sz - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  // the GLSL reads at (i + f - 0.5) / N with linear filtering: between texels i-1 and i, weight f
  const x0 = ((ix - 1) % N + N) % N, x1 = (x0 + 1) % N;
  const y0 = ((iy - 1) % N + N) % N, y1 = (y0 + 1) % N;
  const z0 = ((iz - 1) % N + N) % N, z1 = (z0 + 1) % N;
  const at = (x, y, z) => data[((x + (y + z * N) * N) << 2) + ch];
  const a = at(x0, y0, z0) + (at(x1, y0, z0) - at(x0, y0, z0)) * fx;
  const b = at(x0, y1, z0) + (at(x1, y1, z0) - at(x0, y1, z0)) * fx;
  const c = at(x0, y0, z1) + (at(x1, y0, z1) - at(x0, y0, z1)) * fx;
  const d = at(x0, y1, z1) + (at(x1, y1, z1) - at(x0, y1, z1)) * fx;
  const e = a + (b - a) * fy, f = c + (d - c) * fy;
  return e + (f - e) * fz;
}

/** A cumulus (Painted valley clouds.js layout(): heap() and cumulus(), unchanged but for its own random numbers). */
// squash < 1 narrows the cloud across its length (long streaks and bands); turn = which way its length points (radians)
export function cumulusShape(random, cx, cz, base, width, height, puffs, heads, squash = 1, turn = 0, rScale = 1) {
  const list = [];
  const heap = (x, y, z, w, h, n) => {
    for (let i = 0; i < n; i++) {
      const a = random() * Math.PI * 2;
      const up = -0.15 + 1.15 * random();
      const out = Math.sqrt(Math.max(0, 1 - up * up)) * (0.35 + 0.65 * Math.sqrt(random()));
      const r = Math.min(w * 0.3, h * 0.62) * (0.72 + 0.5 * random()) * rScale;
      list.push([x + Math.cos(a) * out * (w * 0.5 - r * 0.6), y + up * (h - r * 0.7), z + Math.sin(a) * out * (w * 0.5 - r * 0.6) * 0.85 * squash, r]);
    }
  };
  const each = Math.max(4, Math.floor(puffs / (heads + 1.6)));
  const first = heads ? height * 0.42 : height;
  heap(cx, base + first * 0.1, cz, width, first, Math.round(each * 1.6));
  const lean = random() * Math.PI * 2;
  let x = cx, z = cz, y = base + first * 0.55, w = width;
  for (let k = 0; k < heads; k++) {
    w *= 0.66 + 0.12 * random();
    const a = lean + (random() - 0.5) * 1.6;
    x += Math.cos(a) * w * 0.2;
    z += Math.sin(a) * w * 0.2;
    const h = ((height - first * 0.55) / heads) * 1.25;
    heap(x, y, z, w, h, each);
    y += h * 0.72;
  }
  if (turn) { const c = Math.cos(turn), n = Math.sin(turn); for (const q of list) { const dx = q[0] - cx, dz = q[2] - cz; q[0] = cx + dx * c - dz * n; q[2] = cz + dx * n + dz * c; } }
  const kept = list.slice(0, PER_CLOUD);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of kept) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - p[3]); hi[a] = Math.max(hi[a], p[a] + p[3]); }
  const centre = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  const k = Math.floor(random() * 14);   // which billows it takes (Painted valley: its place in the list)
  return { puffs: kept, base, scale: width * 0.07, x: cx, z: cz, width, height, lo, hi, centre, radius, k };
}

/** The cloud of one 9 km square of the world, or null: always the same for the same square and seed. */
const cellCache = new Map();
// A few big towers (owner 2026-11-15, after the cloud sandbox's tower: "majestic, painted", "yes, a few towers"):
// at most one in each block of TOWER_BLOCK x TOWER_BLOCK cells, in about half the blocks, built like the sandbox's
// big tower (many puffs, three heads) but a little smaller. The small clouds of the cells it stands on step aside.
export const TOWER_BLOCK = 5;
const towerCache = new Map();
export function towerOfBlock(bi, bj, seed = 1) {
  const key = 'T' + bi + ',' + bj + ',' + seed;
  if (towerCache.has(key)) return towerCache.get(key);
  const random = mulberry((Math.imul(bi, 2654435761) ^ Math.imul(bj, 40503) ^ Math.imul(seed | 0, 97531)) >>> 0);
  let tower = null;
  if (random() < 0.5) {
    const span = TOWER_BLOCK * CELL;
    const x = (bi + 0.25 + 0.5 * random()) * span, z = (bj + 0.25 + 0.5 * random()) * span;
    tower = cumulusShape(random, x, z, 1350 + 100 * random(), 6500 + 3000 * random(), 5500 + 3000 * random(), 34 + Math.floor(8 * random()), 3, 0.75 + 0.25 * random(), random() * Math.PI);
    if (tower) tower.key = key;
  }
  towerCache.set(key, tower);
  return tower;
}
export function cloudOfCell(i, j, seed = 1) {
  const key = i + ',' + j + ',' + seed;
  if (cellCache.has(key)) return cellCache.get(key);
  const random = mulberry((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(seed | 0, 83492791)) >>> 0);
  let cloud = null;
  if (random() < 0.93) {
    const kind = random();
    const x = (i + 0.15 + 0.7 * random()) * CELL, z = (j + 0.15 + 0.7 * random()) * CELL;
    // sizes as Painted valley's own clouds: towers, heaped clouds, fair-weather cumulus
    // owner 2026-11-14: smaller, more of them, and more varied: every cloud gets its own size, and its own length (round puffs,
    // long streaks and bands), and one kind in five is a long low band
    const sz = CLOUD_SIZE * (0.55 + 0.95 * random() * random() + 0.35 * random()), len = 0.6 + 0.9 * random() * random() + 0.2 * random();   // valley: shorter, so clouds stay compact puffs (owner 2026-11-15)
    const turnA = random() * Math.PI;
    if (kind < 0.06) cloud = cumulusShape(random, x, z, 1400 + 120 * random(), sz * len * (5000 + 3000 * random()), sz * (3600 + 2400 * random()), Math.round((30 + Math.floor(12 * random())) * MORE), 2 + Math.floor(2 * random()), 0.45 + 0.55 * random(), turnA, 1 / Math.sqrt(MORE));
    else if (kind < 0.40) cloud = cumulusShape(random, x, z, 1350 + 150 * random(), sz * len * (4400 + 3800 * random()), sz * (2300 + 2900 * random()), Math.round((14 + Math.floor(12 * random())) * MORE), 1 + Math.floor(2 * random()), 0.3 + 0.7 * random(), turnA, 1 / Math.sqrt(MORE));
    else if (kind < 0.62) cloud = cumulusShape(random, x, z, 1250 + 200 * random(), sz * (6500 + 6000 * random()) * (0.8 + len), sz * (350 + 650 * random()), Math.round((10 + Math.floor(10 * random())) * MORE), random() < 0.5 ? 1 : 0, 0.16 + 0.2 * random(), turnA, 1 / Math.sqrt(MORE));   // long low band
    else cloud = cumulusShape(random, x, z, 1160 + 140 * random(), sz * len * (1500 + 2500 * random()), sz * (600 + 1100 * random()), Math.round((6 + Math.floor(6 * random())) * MORE), random() < 0.3 ? 1 : 0, 0.35 + 0.65 * random(), turnA, 1 / Math.sqrt(MORE));
    if (cloud) cloud.key = key;
    // no small cloud inside a big tower
    const tw = towerOfBlock(Math.floor(i / TOWER_BLOCK), Math.floor(j / TOWER_BLOCK), seed);
    if (cloud && tw && Math.hypot(cloud.x - tw.x, cloud.z - tw.z) < (tw.width + cloud.width) * 0.5) cloud = null;
  }
  cellCache.set(key, cloud);
  return cloud;
}

/** Painted valley's map() for one cloud: distance to its skin in metres, negative inside. fine: with the small billows. */
export function cloudDistance(c, data, x, y, z, fine = true) {
  if (c.soft) fine = false;   // soft clouds (Savanna painted): no small billows, only round bumps
  let dc = 1e9;
  for (const s of c.puffs) {
    // optional 5th number = vertical squash (ry / r): flat ellipsoid, distance scaled so it stays roughly metric
    const d = s.length > 4 ? (Math.hypot(x - s[0], (y - s[1]) / s[4], z - s[2]) - s[3]) * (0.4 + 0.6 * s[4]) : Math.hypot(x - s[0], y - s[1], z - s[2]) - s[3];
    const kk = s[3] * 0.55, h = Math.max(kk - Math.abs(dc - d), 0) / kk;
    dc = Math.min(dc, d) - h * h * kk * 0.25;
  }
  const sc = c.scale, off = c.k * 0.37;
  const qx = x / (sc * 7.5) + off, qy = y / (sc * 7.5) + off, qz = z / (sc * 7.5) + off;
  let lump = (0.55 - billow(data, qx, qy, qz, 0)) * 2.4;
  if (fine) lump += (0.55 - billow(data, qx * 2.7 + 0.3, qy * 2.7 + 0.3, qz * 2.7 + 0.3, 0)) * 1.0 + (0.55 - billow(data, qx * 7.3 + 0.7, qy * 7.3 + 0.7, qz * 7.3 + 0.7, 0)) * 0.36;
  dc += sc * lump;
  const under = c.base - y + sc * (0.55 * Math.sin(x / (sc * 2.3) + c.k) * Math.sin(z / (sc * 1.9) + 1.7) + 0.3 * Math.sin(x / (sc * 0.9) + z / (sc * 1.2))) * (c.soft ? 0.3 : 1);
  const kk = sc * 1.3, hh = Math.max(kk - Math.abs(dc - under), 0) / kk;
  return Math.max(dc, under) + hh * hh * kk * 0.25;
}

/**
 * The cloud as a mesh (surface nets on a grid of `cells` across its width), its corners in metres from the cloud's
 * centre, with what the paint needs worked out once per corner for light from `sun` ([x,y,z], normalised):
 * normal = the skin's way out (Painted valley Nf), ns = its big forms' way out (Ns), bake = [shadow, open, billow].
 */
export function buildCloudMesh(c, data, sun, cells = 48) {
  if (c.soft) {
    // soft clouds: the billow lumps are never smaller than about 2 grid cells, so the outline is smooth round bumps
    const ext = ((c.hi[0] - c.lo[0]) + (c.hi[2] - c.lo[2])) / 2 + c.scale * 4.4;
    c = { ...c, scale: Math.max(c.scale, 1.7 * ext / cells) };
  }
  const sc = c.scale;
  const margin = sc * 2.2;
  const lo = [c.lo[0] - margin, Math.max(c.lo[1] - margin, c.base - sc * 1.2), c.lo[2] - margin];
  const hi = [c.hi[0] + margin, c.hi[1] + margin, c.hi[2] + margin];
  const h = (hi[0] - lo[0] + hi[2] - lo[2]) / 2 / cells;
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const field = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = lo[0] + i * h, y = lo[1] + j * h, z = lo[2] + k * h;
    // skip the fine billows far from the skin (they move it by under a scale)
    let d = cloudDistance(c, data, x, y, z, false);
    if (Math.abs(d) < sc * 1.5) d = cloudDistance(c, data, x, y, z, true);
    // the grid's outer layer is always outside, so the skin closes
    if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) d = Math.max(d, h);
    field[id(i, j, k)] = d;
  }
  // one corner in each grid cell the skin passes through, at the mean of where it crosses the cell's edges
  const vIndex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cornerOff = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const v8 = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let q = 0; q < 8; q++) { const o = cornerOff[q]; v8[q] = field[id(i + o[0], j + o[1], k + o[2])]; if (v8[q] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) {
      if ((v8[a] < 0) === (v8[b] < 0)) continue;
      const t = v8[a] / (v8[a] - v8[b]);
      const oa = cornerOff[a], ob = cornerOff[b];
      sx += oa[0] + (ob[0] - oa[0]) * t; sy += oa[1] + (ob[1] - oa[1]) * t; sz += oa[2] + (ob[2] - oa[2]) * t; n++;
    }
    vIndex[cid(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  // a quad round every grid edge the skin crosses, facing out
  const index = [];
  const quad = (a, b, cc, d, flip) => {
    if (a < 0 || b < 0 || cc < 0 || d < 0) return;
    if (flip) index.push(a, cc, b, a, d, cc); else index.push(a, b, cc, a, cc, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = field[id(i, j, k)], b = field[id(i + 1, j, k)];
    if ((a < 0) === (b < 0)) continue;
    quad(vIndex[cid(i, j - 1, k - 1)], vIndex[cid(i, j, k - 1)], vIndex[cid(i, j, k)], vIndex[cid(i, j - 1, k)], a > 0);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = field[id(i, j, k)], b = field[id(i, j + 1, k)];
    if ((a < 0) === (b < 0)) continue;
    quad(vIndex[cid(i - 1, j, k - 1)], vIndex[cid(i - 1, j, k)], vIndex[cid(i, j, k)], vIndex[cid(i, j, k - 1)], a > 0);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = field[id(i, j, k)], b = field[id(i, j, k + 1)];
    if ((a < 0) === (b < 0)) continue;
    quad(vIndex[cid(i - 1, j - 1, k)], vIndex[cid(i, j - 1, k)], vIndex[cid(i, j, k)], vIndex[cid(i - 1, j, k)], a > 0);
  }
  // Round off the corners (owner 2026-11-13: torn, jagged shards on the edges). Each corner's neighbours along the
  // mesh, then a few rounds of "move towards the neighbours' middle, then a little back out" (Taubin), which smooths
  // the stair-steps of the grid without shrinking the cloud.
  const count = pos.length / 3;
  const nbStart = new Int32Array(count + 1), nbList = [];
  {
    const sets = Array.from({ length: count }, () => new Set());
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], d = index[t + 2];
      sets[a].add(b); sets[a].add(d); sets[b].add(a); sets[b].add(d); sets[d].add(a); sets[d].add(b);
    }
    for (let v = 0; v < count; v++) { nbStart[v] = nbList.length; for (const n of sets[v]) nbList.push(n); }
    nbStart[count] = nbList.length;
  }
  const relax = (arr, k, normalise) => {
    const out = new Float32Array(arr.length);
    for (let v = 0; v < count; v++) {
      const s = nbStart[v], e = nbStart[v + 1];
      if (e === s) { out[v * 3] = arr[v * 3]; out[v * 3 + 1] = arr[v * 3 + 1]; out[v * 3 + 2] = arr[v * 3 + 2]; continue; }
      let mx = 0, my = 0, mz = 0;
      for (let q = s; q < e; q++) { const n = nbList[q]; mx += arr[n * 3]; my += arr[n * 3 + 1]; mz += arr[n * 3 + 2]; }
      const m = 1 / (e - s);
      let x = arr[v * 3] + k * (mx * m - arr[v * 3]), y = arr[v * 3 + 1] + k * (my * m - arr[v * 3 + 1]), z = arr[v * 3 + 2] + k * (mz * m - arr[v * 3 + 2]);
      if (normalise) { const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; }
      out[v * 3] = x; out[v * 3 + 1] = y; out[v * 3 + 2] = z;
    }
    return out;
  };
  let P = new Float32Array(pos);
  for (let r = 0, rounds = c.soft ? 8 : 4; r < rounds; r++) { P = relax(P, 0.5, false); P = relax(P, -0.53, false); }
  for (let v = 0; v < count * 3; v++) pos[v] = P[v];
  // the paint's numbers at each corner (Painted valley paint(): Nf, Ns, shadow, open, the broad billow)
  const normal = new Float32Array(count * 3), ns = new Float32Array(count * 3), bake = new Float32Array(count * 3);
  const L = norm([sun[0], sun[1] + 0.5, sun[2]]);
  const K = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]];
  const grad = (x, y, z, e, fine) => {
    let gx = 0, gy = 0, gz = 0;
    for (const k of K) { const d = cloudDistance(c, data, x + k[0] * e, y + k[1] * e, z + k[2] * e, fine); gx += k[0] * d; gy += k[1] * d; gz += k[2] * d; }
    return norm([gx, gy, gz]);
  };
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const Nf = grad(x, y, z, sc * 0.65, true), Ns = grad(x, y, z, sc * 1.2, false);
    let shadow = Math.min(1, Math.max(0, -cloudDistance(c, data, x + L[0] * sc * 2.6, y + L[1] * sc * 2.6, z + L[2] * sc * 2.6, false) / (sc * 0.8))) * 0.5;
    shadow += Math.min(1, Math.max(0, -cloudDistance(c, data, x + L[0] * sc * 6.5, y + L[1] * sc * 6.5, z + L[2] * sc * 6.5, false) / (sc * 1.4))) * 0.7;
    const open = Math.min(1, Math.max(0, cloudDistance(c, data, x + Nf[0] * sc * 1.2, y + Nf[1] * sc * 1.2, z + Nf[2] * sc * 1.2, true) / (sc * 1.2)));
    const broad = billow(data, x / (sc * 16) + 0.3, y / (sc * 16) + 0.3, z / (sc * 16) + 0.3, 2);
    normal.set(Nf, v * 3); ns.set(Ns, v * 3); bake.set([shadow, open, broad], v * 3);
  }
  // the numbers jump from corner to corner where the fine billows are; the triangles then draw those jumps as
  // straight-sided shards of light. Even them out a little with each corner's neighbours.
  let Nsm = normal, Bsm = bake;
  for (let r = 0, rounds = c.soft ? 5 : 2; r < rounds; r++) { Nsm = relax(Nsm, 0.6, true); Bsm = relax(Bsm, 0.6, false); }
  normal.set(Nsm); bake.set(Bsm);
  // corners from the cloud's middle (keeps the numbers small on the graphics card)
  const position = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) { position[v * 3] = pos[v * 3] - c.centre[0]; position[v * 3 + 1] = pos[v * 3 + 1] - c.centre[1]; position[v * 3 + 2] = pos[v * 3 + 2] - c.centre[2]; }
  const IndexArray = count > 65535 ? Uint32Array : Uint16Array;
  return { position, normal, ns, bake, index: new IndexArray(index), triangles: index.length / 3, cell: h };
}

function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
