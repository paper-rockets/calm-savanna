// Cuts the triangles of a .glb WITHOUT a Blender round trip (Blender re-exported the big lion tipped over and lost
// alligator A, 2026-11-25). Only the mesh changes: every triangle list is simplified with meshoptimizer (keeps UV seams),
// unused corners are dropped from every corner list (position, normal, uv, skin weights, morphs), and the file is
// re-packed. Bones, moves, materials and pictures are untouched.
// Run: node slim_glb.mjs <in.glb> <out.glb> <share of triangles to keep, e.g. 0.25> [max error, default 0.01]
import fs from 'fs';
import { MeshoptSimplifier as M } from 'meshoptimizer';

const [src, dst, keepArg, errArg] = process.argv.slice(2);
const KEEP = Number(keepArg), ERR = Number(errArg ?? 0.01);
await M.ready;
const b = fs.readFileSync(src);
const jl = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + jl).toString('utf8'));
const bin = b.slice(28 + jl, 28 + jl + b.readUInt32LE(20 + jl));
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const fresh = [];   // new buffer views: { data }
const elem = (a) => N[a.type] * BYTES[a.componentType];
function rawElements(ai) {   // -> array of Buffers, one per element
  const a = j.accessors[ai];
  if (a.sparse) throw new Error('sparse accessor ' + ai + ' not handled');
  const v = j.bufferViews[a.bufferView], size = elem(a), stride = v.byteStride || size, off = (v.byteOffset || 0) + (a.byteOffset || 0);
  return Array.from({ length: a.count }, (_, i) => bin.subarray(off + i * stride, off + i * stride + size));
}
function floats(ai) {
  const a = j.accessors[ai]; if (a.componentType !== 5126) throw new Error('positions are not floats');
  const out = new Float32Array(a.count * 3); rawElements(ai).forEach((e, i) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = e.readFloatLE(k * 4); });
  return out;
}
function indices(ai) {
  const a = j.accessors[ai], out = new Uint32Array(a.count);
  rawElements(ai).forEach((e, i) => { out[i] = a.componentType === 5125 ? e.readUInt32LE(0) : a.componentType === 5123 ? e.readUInt16LE(0) : e[0]; });
  return out;
}
function addView(data, target) { fresh.push({ data, target }); return -fresh.length; }   // negative = new, fixed below
function newAccessor(from, data, count, extra = {}) {
  const a = { ...j.accessors[from], ...extra, count, byteOffset: undefined };
  delete a.byteOffset; delete a.sparse;
  a.bufferView = addView(data, from === undefined ? 34963 : 34962);
  j.accessors.push(a); return j.accessors.length - 1;
}
function remapAttr(ai, remap, unique) {
  const a = j.accessors[ai], size = elem(a), out = Buffer.alloc(size * unique);
  const src = rawElements(ai);
  for (let i = 0; i < src.length; i++) if (remap[i] !== 0xffffffff) src[i].copy(out, remap[i] * size);
  const na = { ...a, count: unique }; delete na.byteOffset; delete na.sparse;
  if (a.min && a.type === 'VEC3' && a.componentType === 5126) {   // exact bounds again
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < unique; i++) for (let k = 0; k < 3; k++) { const x = out.readFloatLE(i * size + k * 4); lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }
    na.min = lo; na.max = hi;
  }
  na.bufferView = addView(out, 34962); j.accessors.push(na); return j.accessors.length - 1;
}

let before = 0, after = 0;
for (const mesh of j.meshes) for (const p of mesh.primitives) {
  if ((p.mode ?? 4) !== 4 || p.indices === undefined) continue;
  const pos = floats(p.attributes.POSITION), idx = indices(p.indices);
  const target = Math.max(3, Math.floor(idx.length * KEEP / 3) * 3);
  const [simple, err] = M.simplify(idx, pos, 3, target, ERR, []);
  const [remap, unique] = M.compactMesh(simple);   // simple is rewritten in place to the new corner numbers
  before += idx.length / 3; after += simple.length / 3;
  console.log(`${mesh.name || 'mesh'}: ${idx.length / 3} -> ${simple.length / 3} triangles, corners ${pos.length / 3} -> ${unique}, error ${err.toFixed(4)}`);
  for (const k of Object.keys(p.attributes)) p.attributes[k] = remapAttr(p.attributes[k], remap, unique);
  for (const t of p.targets || []) for (const k of Object.keys(t)) t[k] = remapAttr(t[k], remap, unique);
  const wide = unique > 65535, ib = Buffer.alloc(simple.length * (wide ? 4 : 2));
  simple.forEach((v, i) => wide ? ib.writeUInt32LE(v, i * 4) : ib.writeUInt16LE(v, i * 2));
  const ia = { componentType: wide ? 5125 : 5123, count: simple.length, type: 'SCALAR' };
  ia.bufferView = addView(ib, 34963); j.accessors.push(ia); p.indices = j.accessors.length - 1;
}

// re-pack: keep only the buffer views something still points at
const used = new Set();
for (const a of j.accessors) if (a.bufferView !== undefined) used.add(a.bufferView);
for (const im of j.images || []) if (im.bufferView !== undefined) used.add(im.bufferView);
// accessors nobody uses any more are left in the list but emptied of data (keeps every accessor number valid)
const refAcc = new Set();
for (const m of j.meshes) for (const p of m.primitives) { Object.values(p.attributes).forEach((x) => refAcc.add(x)); if (p.indices !== undefined) refAcc.add(p.indices); (p.targets || []).forEach((t) => Object.values(t).forEach((x) => refAcc.add(x))); }
for (const s of j.skins || []) if (s.inverseBindMatrices !== undefined) refAcc.add(s.inverseBindMatrices);
for (const an of j.animations || []) for (const s of an.samplers) { refAcc.add(s.input); refAcc.add(s.output); }
used.clear();
j.accessors.forEach((a, i) => { if (refAcc.has(i) && a.bufferView !== undefined) used.add(a.bufferView); });
for (const im of j.images || []) if (im.bufferView !== undefined) used.add(im.bufferView);
const views = [], parts = []; let len = 0;
const place = (data, view) => { while (len % 4) { parts.push(Buffer.alloc(1)); len++; } const nv = { ...view, buffer: 0, byteOffset: len, byteLength: data.length }; parts.push(data); len += data.length; views.push(nv); return views.length - 1; };
const oldToNew = new Map();
j.bufferViews.forEach((v, i) => { if (used.has(i)) oldToNew.set(i, place(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), v)); });
fresh.forEach((f, i) => { if (used.has(-(i + 1))) oldToNew.set(-(i + 1), place(f.data, { target: f.target })); });
j.accessors.forEach((a, i) => {
  if (a.bufferView === undefined) return;
  if (!refAcc.has(i)) { a.bufferView = undefined; delete a.bufferView; delete a.byteOffset; return; }   // unused: no data (reads as zeros)
  a.bufferView = oldToNew.get(a.bufferView);
});
for (const im of j.images || []) if (im.bufferView !== undefined) im.bufferView = oldToNew.get(im.bufferView);
while (len % 4) { parts.push(Buffer.alloc(1)); len++; }
j.bufferViews = views; j.buffers = [{ byteLength: len }];
const body = Buffer.concat(parts);
let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + body.length, 8);
const chunk = (n, t) => { const h = Buffer.alloc(8); h.writeUInt32LE(n, 0); h.writeUInt32LE(t, 4); return h; };
fs.writeFileSync(dst, Buffer.concat([head, chunk(text.length, 0x4e4f534a), text, chunk(body.length, 0x004e4942), body]));
console.log(`triangles ${before} -> ${after}; file ${(b.length / 1048576).toFixed(2)} MB -> ${(fs.statSync(dst).size / 1048576).toFixed(2)} MB`);
