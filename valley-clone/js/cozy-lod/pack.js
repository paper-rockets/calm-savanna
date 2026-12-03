// Small binary files for the ready-made building sizes (Low, Very Low, Image Low).
// One file = one shape. No three.js here, so the Node bake, the Chrome bake and the game share it.
// Positions are 16-bit inside the shape's box, normals 8-bit, colours 8-bit sRGB + the surface number.
const MAGIC = 0x315a4f43; // 'COZ1'
const F_COLOR = 1, F_UV = 2, F_SIDES = 4, F_INDEX32 = 8;
const HEADER = 40;
const pad4 = n => (n + 3) & ~3;
const toSrgb = c => { c = c < 0 ? 0 : c > 1 ? 1 : c; return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
const LINEAR = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });

// a = { position: Float32Array, normal, color?, surfaceId?, surfaceSides?, uv?, index: Uint16/32/Array }
export function encodeShape(a) {
  const n = a.position.length / 3, index = a.index, ni = index.length;
  const flags = (a.color ? F_COLOR : 0) | (a.uv ? F_UV : 0) | (a.surfaceSides ? F_SIDES : 0) | (n > 65535 ? F_INDEX32 : 0);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = a.position[i * 3 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  const posBytes = pad4(n * 6), nrmBytes = n * 4, colBytes = a.color ? n * 4 : 0, uvBytes = a.uv ? n * 4 : 0, idxBytes = pad4(ni * (flags & F_INDEX32 ? 4 : 2));
  const buf = new ArrayBuffer(HEADER + posBytes + nrmBytes + colBytes + uvBytes + idxBytes), dv = new DataView(buf);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, n, true); dv.setUint32(8, ni, true); dv.setUint32(12, flags, true);
  for (let k = 0; k < 3; k++) { dv.setFloat32(16 + k * 4, min[k], true); dv.setFloat32(28 + k * 4, max[k], true); }
  let o = HEADER;
  const pos = new Uint16Array(buf, o, n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const span = max[k] - min[k] || 1; pos[i * 3 + k] = Math.round((a.position[i * 3 + k] - min[k]) / span * 65535); }
  o += posBytes;
  const nrm = new Int8Array(buf, o, n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) nrm[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, a.normal[i * 3 + k])) * 127);
    nrm[i * 4 + 3] = a.surfaceSides ? (a.surfaceSides[i] > 0.5 ? 127 : 0) : 0;
  }
  o += nrmBytes;
  if (a.color) {
    const col = new Uint8Array(buf, o, n * 4);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round(toSrgb(a.color[i * 3 + k]) * 255); col[i * 4 + 3] = a.surfaceId ? Math.round(a.surfaceId[i]) : 0; }
    o += colBytes;
  }
  if (a.uv) {
    const uv = new Uint16Array(buf, o, n * 2);
    for (let i = 0; i < n * 2; i++) uv[i] = Math.round(Math.max(0, Math.min(1, a.uv[i])) * 65535);
    o += uvBytes;
  }
  const idx = flags & F_INDEX32 ? new Uint32Array(buf, o, ni) : new Uint16Array(buf, o, ni);
  for (let i = 0; i < ni; i++) idx[i] = index[i];
  return buf;
}

// back to plain Float32 arrays the game can hand to three.js
export function decodeShape(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC) throw Error('Not a cozy shape file');
  const n = dv.getUint32(4, true), ni = dv.getUint32(8, true), flags = dv.getUint32(12, true);
  const min = [0, 1, 2].map(k => dv.getFloat32(16 + k * 4, true)), max = [0, 1, 2].map(k => dv.getFloat32(28 + k * 4, true));
  let o = HEADER;
  const pos = new Uint16Array(buf, o, n * 3), position = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) position[i * 3 + k] = min[k] + pos[i * 3 + k] / 65535 * (max[k] - min[k]);
  o += pad4(n * 6);
  const nrm = new Int8Array(buf, o, n * 4), normal = new Float32Array(n * 3), surfaceSides = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = nrm[i * 4] / 127, y = nrm[i * 4 + 1] / 127, z = nrm[i * 4 + 2] / 127, l = Math.hypot(x, y, z) || 1;
    normal[i * 3] = x / l; normal[i * 3 + 1] = y / l; normal[i * 3 + 2] = z / l; surfaceSides[i] = nrm[i * 4 + 3] > 63 ? 1 : 0;
  }
  o += n * 4;
  const out = { vertexCount: n, indexCount: ni, min, max, position, normal, surfaceSides: flags & F_SIDES ? surfaceSides : null };
  if (flags & F_COLOR) {
    const col = new Uint8Array(buf, o, n * 4); out.color = new Float32Array(n * 3); out.surfaceId = new Float32Array(n);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) out.color[i * 3 + k] = LINEAR[col[i * 4 + k]]; out.surfaceId[i] = col[i * 4 + 3]; }
    o += n * 4;
  }
  if (flags & F_UV) {
    const uv = new Uint16Array(buf, o, n * 2); out.uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 2; i++) out.uv[i] = uv[i] / 65535;
    o += n * 4;
  }
  out.index = flags & F_INDEX32 ? new Uint32Array(buf.slice(o, o + ni * 4)) : new Uint16Array(buf.slice(o, o + ni * 2));
  return out;
}
