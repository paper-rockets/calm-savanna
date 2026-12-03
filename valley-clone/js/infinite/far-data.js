// The whole continent as one light, coarse ground (a point every 48 m), shown wherever the detailed
// pieces are not (yet) built — so the land reaches the horizon and there are never holes while loading.
// Pure data (runs in a background worker).
export function farData(land) {
  const t0 = land.t0, C = 24, step = 2, W = t0.width, HN = t0.height, hx = (W - 1) / 2, hz = (HN - 1) / 2;
  const nx = Math.floor((W - 1) / step) + 1, nz = Math.floor((HN - 1) / step) + 1;
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3);
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = (i * step - hx) * C, z = (j * step - hz) * C;
    H[j * nx + i] = land.height(x, z) - land.cover(x, z) * 1.0;
  }
  const d = step * C;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = (i * step - hx) * C, z = (j * step - hz) * C, h = H[k];
    const gx = (H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)]) / (2 * d);
    const gz = (H[Math.min(nz - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i]) / (2 * d);
    const inv = 1 / Math.hypot(gx, 1, gz);
    pos[k * 3] = x; pos[k * 3 + 1] = h - 0.6; pos[k * 3 + 2] = z;
    nor[k * 3] = -gx * inv; nor[k * 3 + 1] = inv; nor[k * 3 + 2] = -gz * inv;
    const s = land.surface(x, z, h, Math.hypot(gx, gz));
    col[k * 3] = s.r; col[k * 3 + 1] = s.g; col[k * 3 + 2] = s.b;
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let o = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, e = c + 1;
    idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = e;
  }
  return { pos, nor, col, idx };
}
