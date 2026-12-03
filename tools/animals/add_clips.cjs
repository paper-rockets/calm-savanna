// Copies named animations from one .glb into another that has the same skeleton (nodes matched by name).
// Meshes and pictures of the target are not touched. The target is backed up to tools/animals/old first.
// node tools/animals/add_clips.cjs <source.glb> <target.glb> "clip,clip,..."
const fs = require('fs'), path = require('path');
const [src, dst, list] = process.argv.slice(2);
function read(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12);
  const json = JSON.parse(b.slice(20, 20 + n));
  const at = 20 + n, len = b.readUInt32LE(at);
  return { json, bin: b.slice(at + 8, at + 8 + len) };
}
const S = read(src), D = read(dst);
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const parts = [D.bin];
let length = D.bin.length;
const done = new Map();
function copy(i) {
  if (done.has(i)) return done.get(i);
  const a = S.json.accessors[i], v = S.json.bufferViews[a.bufferView];
  if (a.sparse || v.extensions) throw Error('unsupported accessor ' + i);
  const item = SIZE[a.componentType] * COUNT[a.type], stride = v.byteStride || item;
  const start = (v.byteOffset || 0) + (a.byteOffset || 0), data = Buffer.alloc(item * a.count);
  for (let k = 0; k < a.count; k++) S.bin.copy(data, k * item, start + k * stride, start + k * stride + item);
  const pad = (4 - (length % 4)) % 4;
  parts.push(Buffer.alloc(pad), data);
  D.json.bufferViews.push({ buffer: 0, byteOffset: length + pad, byteLength: data.length });
  length += pad + data.length;
  const { bufferView, byteOffset, ...rest } = a;
  D.json.accessors.push({ ...rest, bufferView: D.json.bufferViews.length - 1 });
  done.set(i, D.json.accessors.length - 1);
  return done.get(i);
}
const short = (n) => n.replace(/^.*\|/, '');
const nodes = new Map(D.json.nodes.map((n, i) => [n.name, i]));
for (const want of list.split(',')) {
  if (D.json.animations.some((a) => short(a.name) === want)) { console.log('already there:', want); continue; }
  const a = S.json.animations.find((x) => short(x.name) === want);
  if (!a) throw Error('not in source: ' + want);
  const samplers = [], channels = [];
  for (const c of a.channels) {
    const node = nodes.get(S.json.nodes[c.target.node].name);
    if (node === undefined) throw Error('no node for ' + S.json.nodes[c.target.node].name);
    const s = a.samplers[c.sampler];
    samplers.push({ ...s, input: copy(s.input), output: copy(s.output) });
    channels.push({ sampler: samplers.length - 1, target: { node, path: c.target.path } });
  }
  D.json.animations.push({ name: a.name, samplers, channels });
  console.log('added:', want);
}
const backup = path.join(__dirname, 'old', path.basename(dst, '.glb') + '_before_calm_moves.glb');
if (!fs.existsSync(backup)) fs.copyFileSync(dst, backup);
const pad4 = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
const bin = pad4(Buffer.concat(parts), 0);
D.json.buffers[0].byteLength = bin.length;
const json = pad4(Buffer.from(JSON.stringify(D.json)), 0x20);
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + bin.length, 8);
jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(dst, Buffer.concat([head, jh, json, bh, bin]));
