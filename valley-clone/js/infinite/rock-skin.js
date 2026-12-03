// Rock skin: turns the steep part of the game land into stepped rock: upright faces, grass ledges between them,
// and blocks split by cracks. It is a thin surface laid over the ground, built square by square, so nothing is
// hidden inside the hill and the far squares can simply use bigger cells.
// Plain functions and typed arrays only (no Three.js), so the same file can run in the game's chunk workers.

export const ROCK_DEFAULTS = {
  step: 9,       // height of one rock layer (m)
  sharp: 4,      // how upright the faces are (1 = plain slope, 6 = near vertical)
  block: 16,     // width of the blocks the cracks cut (m)
  jump: 0.6,     // how far neighbouring blocks sit higher / lower, as a share of a layer
  tilt: 5,       // layers lean a little across the land (m)
  slope0: 0.38,  // land steeper than this starts to turn to rock (rise per metre) ...
  slope1: 0.6,   // ... and is all rock from here (the game starts its grey paint at 0.55)
  lift: 0.35,    // rock sits this far above the ground so the ground never shows through
  jitter: 0.3,   // sideways shake of the points, as a share of a cell, so the grid never shows
  seed: 7
};

// ---- small noise kit ----
function hash(ix, iz, s) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, s), b = hash(ix + 1, iz, s), c = hash(ix, iz + 1, s), d = hash(ix + 1, iz + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// cells of a broken pattern: which block a point is in (id 0..1) and how close it is to the block's edge
function blocks(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let d1 = 9, d2 = 9, id = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const cx = ix + dx, cz = iz + dz;
    const px = cx + hash(cx, cz, s), pz = cz + hash(cx, cz, s + 7), d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < d1) { d2 = d1; d1 = d; id = hash(cx, cz, s + 13); } else if (d < d2) d2 = d;
  }
  return { id, edge: Math.sqrt(d2) - Math.sqrt(d1) };
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// rock height at one point, from the ground height h: always at or above h
// returns [height, crack darkness 0..1, face-foot darkness 0..1]
export function rockAt(x, z, h, o) {
  const s = o.seed;
  const wx = x + (noise(x / 23, z / 23, s + 3) - 0.5) * o.block * 0.5;      // wobbly crack lines
  const wz = z + (noise(x / 23, z / 23, s + 5) - 0.5) * o.block * 0.5;
  const b = blocks(wx / o.block, wz / o.block, s);
  const tilt = (noise(x / 190, z / 190, s + 9) - 0.5) * 2 * o.tilt;
  const step = o.step * (0.75 + 0.5 * noise(x / 300, z / 300, s + 11));   // layers thicker in some places
  const off = (b.id - 0.5) * step * o.jump;
  const t = (h + tilt + off) / step, i = Math.floor(t), fr = t - i;
  const g = 1 - Math.pow(1 - fr, o.sharp);                                   // steep face first, then a flat ledge
  return [(i + g) * step - tilt - off, 1 - sm(0.02, 0.14, b.edge), 1 - sm(0.0, 0.22, fr)];
}

// how much of a point is rock (0..1) from the land slope, with a ragged edge
function rockMask(slope, x, z, o) {
  const n = (noise(x / 60, z / 60, o.seed + 21) - 0.5) * 0.16;
  return sm(o.slope0 + n, o.slope1 + n, slope);
}

// Build one square of rock skin. land.height(x, z) is the game land. Returns null when the square has no rock.
// Output (positions are relative to x0, z0): { x0, z0, positions, normals, shade, index, triangles }
// shade = 2 numbers per point: crack darkness, face-foot darkness (for the paint)
export function buildRockSquare(land, x0, z0, size, cell, opts = {}) {
  const o = { ...ROCK_DEFAULTS, ...opts };
  const n = Math.round(size / cell), P = 3, m = n + 1 + 2 * P;               // P rings of extra points round the edge
  const H = new Float32Array(m * m), M = new Float32Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) H[j * m + i] = land.height(x0 + (i - P) * cell, z0 + (j - P) * cell);
  // rock share from the slope, then softened once so single squares never pop out
  const raw = new Float32Array(m * m);
  let any = false;
  for (let j = 1; j < m - 1; j++) for (let i = 1; i < m - 1; i++) {
    const k = j * m + i, gx = (H[k + 1] - H[k - 1]) / (2 * cell), gz = (H[k + m] - H[k - m]) / (2 * cell);
    raw[k] = H[k] > -2 ? rockMask(Math.hypot(gx, gz), x0 + (i - P) * cell, z0 + (j - P) * cell, o) : 0;
    if (raw[k] > 0) any = true;
  }
  if (!any) return null;
  for (let j = 2; j < m - 2; j++) for (let i = 2; i < m - 2; i++) {
    let s = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) s += raw[(Math.min(m - 1, Math.max(0, j + b))) * m + Math.min(m - 1, Math.max(0, i + a))];
    M[j * m + i] = s / 25;
  }
  // points of the skin (one ring kept outside the square so the shading matches the next square)
  const q = n + 3, X = new Float32Array(q * q), Y = new Float32Array(q * q), Z = new Float32Array(q * q);
  const shadeAll = new Float32Array(q * q * 2), up = new Float32Array(q * q);
  for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) {
    const gi = i + P - 1, gj = j + P - 1, k = gj * m + gi, h = H[k];
    const wx = x0 + (gi - P) * cell, wz = z0 + (gj - P) * cell;
    const w = sm(0.12, 0.5, M[k]);
    const r = rockAt(wx, wz, h, o);
    const y = w > 0 ? h - 1.5 + (r[0] + o.lift - (h - 1.5)) * w : h - 1.5;   // under the ground where there is no rock
    const sh = cell * o.jitter;
    const e = q * j + i;
    X[e] = (gi - P) * cell + (noise(wx * 0.37, wz * 0.37, o.seed + 31) - 0.5) * sh;
    Z[e] = (gj - P) * cell + (noise(wx * 0.37, wz * 0.37, o.seed + 33) - 0.5) * sh;
    Y[e] = y; up[e] = y - h;
    shadeAll[e * 2] = r[1] * w; shadeAll[e * 2 + 1] = r[2] * w;
  }
  // keep only cells where some rock shows above the ground
  const vid = new Int32Array(q * q).fill(-1), index = [];
  let count = 0;
  const vert = e => (vid[e] < 0 ? (vid[e] = count++) : vid[e]);
  for (let j = 1; j <= n; j++) for (let i = 1; i <= n; i++) {
    const a = j * q + i, b = a + 1, c = a + q, d = c + 1;
    if (Math.max(up[a], up[b], up[c], up[d]) < -0.3) continue;
    // split each cell along the diagonal with the smaller height change: keeps faces and ledges crisp
    if (Math.abs(Y[b] - Y[c]) <= Math.abs(Y[a] - Y[d])) index.push(vert(a), vert(c), vert(b), vert(b), vert(c), vert(d));
    else index.push(vert(a), vert(c), vert(d), vert(a), vert(d), vert(b));
  }
  if (!count) return null;
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), shade = new Float32Array(count * 2);
  for (let e = 0; e < q * q; e++) {
    const v = vid[e]; if (v < 0) continue;
    positions[v * 3] = X[e]; positions[v * 3 + 1] = Y[e]; positions[v * 3 + 2] = Z[e];
    // normal from the four neighbours (the extra ring makes this match across squares)
    const l = e - 1, r = e + 1, u = e - q, dn = e + q;
    const ax = X[dn] - X[u], ay = Y[dn] - Y[u], az = Z[dn] - Z[u];        // along z
    const bx = X[r] - X[l], by = Y[r] - Y[l], bz = Z[r] - Z[l];           // along x
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    normals[v * 3] = nx / len; normals[v * 3 + 1] = ny / len; normals[v * 3 + 2] = nz / len;
    shade[v * 2] = shadeAll[e * 2]; shade[v * 2 + 1] = shadeAll[e * 2 + 1];
  }
  const idx = count > 65535 ? new Uint32Array(index) : new Uint16Array(index);
  return { x0, z0, positions, normals, shade, index: idx, triangles: index.length / 3 };
}

// rock share at a single point (for placing stones and repainting the ground under the rock)
export function rockShareAt(land, x, z, opts = {}) {
  const o = { ...ROCK_DEFAULTS, ...opts }, e = 3;
  const h = land.height(x, z);
  if (h < -2) return 0;
  const gx = (land.height(x + e, z) - land.height(x - e, z)) / (2 * e), gz = (land.height(x, z + e) - land.height(x, z - e)) / (2 * e);
  return rockMask(Math.hypot(gx, gz), x, z, o);
}

// rock share from a slope already known (the ground builder has it): same rule as the skin uses
export function rockShareFromSlope(slope, x, z, opts = {}) { return rockMask(slope, x, z, { ...ROCK_DEFAULTS, ...opts }); }
