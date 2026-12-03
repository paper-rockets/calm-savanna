// Writes an animal's skeleton and movements (clips) from a .glb into a plain text JSON file that any AI can read and edit.
// The mesh and pictures are left out (an AI cannot use them); motion_import.cjs puts edited clips back into the .glb.
// node tools/animals/motion_export.cjs <model.glb> <out.json> ["clip,clip,..."]   (no list = every clip)
const fs = require('fs'), path = require('path');
const [src, out, list] = process.argv.slice(2);
const b = fs.readFileSync(src), n = b.readUInt32LE(12);
const json = JSON.parse(b.slice(20, 20 + n));
const at = 20 + n, bin = b.slice(at + 8, at + 8 + b.readUInt32LE(at));
const COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const READ = {
  5126: [4, (o) => bin.readFloatLE(o), 1],
  5120: [1, (o) => bin.readInt8(o), 127], 5121: [1, (o) => bin.readUInt8(o), 255],
  5122: [2, (o) => bin.readInt16LE(o), 32767], 5123: [2, (o) => bin.readUInt16LE(o), 65535],
};
function values(i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], c = COUNT[a.type];
  if (a.sparse) throw Error('sparse accessor ' + i);
  if (!v) return Array.from({ length: a.count }, () => (c === 1 ? 0 : new Array(c).fill(0)));
  const [size, get, max] = READ[a.componentType];
  const stride = v.byteStride || size * c, start = (v.byteOffset || 0) + (a.byteOffset || 0);
  const scale = a.normalized ? 1 / max : 1, rows = [];
  for (let k = 0; k < a.count; k++) {
    const row = [];
    for (let j = 0; j < c; j++) row.push(Math.max(-1e9, get(start + k * stride + j * size) * scale));
    rows.push(c === 1 ? row[0] : row);
  }
  return rows;
}
const r4 = (x) => Math.round(x * 1e4) / 1e4, r3 = (x) => Math.round(x * 1e3) / 1e3;
const parent = new Map();
json.nodes.forEach((nd, i) => (nd.children || []).forEach((c) => parent.set(c, i)));
const skinned = new Set((json.skins || []).flatMap((s) => s.joints));
const name = (i) => json.nodes[i].name || 'node' + i;
const bones = json.nodes.map((nd, i) => {
  const o = { name: name(i), parent: parent.has(i) ? name(parent.get(i)) : null };
  if (skinned.has(i)) o.bone = true;
  if (nd.translation) o.t = nd.translation.map(r4);
  if (nd.rotation) o.r = nd.rotation.map(r4);
  if (nd.scale) o.s = nd.scale.map(r4);
  if (nd.matrix) o.matrix = nd.matrix.map(r4);
  return o;
});
const want = list ? list.split(',') : null;
const short = (s) => (s || '').replace(/^.*\|/, '');
const clips = [];
for (const a of json.animations || []) {
  if (want && !want.includes(short(a.name))) continue;
  const channels = [];
  let length = 0;
  for (const c of a.channels) {
    if (c.target.node === undefined || c.target.path === 'weights') continue;
    const s = a.samplers[c.sampler], times = values(s.input).map(r4);
    length = Math.max(length, times[times.length - 1]);
    const round = c.target.path === 'rotation' ? r4 : r4;
    channels.push({ bone: name(c.target.node), path: c.target.path, interp: s.interpolation || 'LINEAR',
      times, values: values(s.output).map((v) => (Array.isArray(v) ? v.map(round) : round(v))) });
  }
  clips.push({ name: short(a.name), seconds: r3(length), channels });
}
const doc = {
  file: path.basename(src),
  format: 'glTF rules: Y is up, metres before node scale, rotation = quaternion [x, y, z, w], every value is LOCAL to the parent bone. '
    + 'A channel moves one bone: times in seconds, values[k] is the pose at times[k]. interp LINEAR (blend between keys) or STEP. '
    + 'A bone with no channel in a clip stays at its rest pose (t, r, s in bones). bone:true = it bends the skin.',
  clipsInFile: (json.animations || []).map((a) => short(a.name)),
  bones, clips,
};
fs.writeFileSync(out, JSON.stringify(doc).replace(/\{"bone"/g, '\n{"bone"').replace(/\{"name"/g, '\n{"name"'));
console.log(out, (fs.statSync(out).size / 1024).toFixed(0) + ' KB', clips.map((c) => c.name + ' ' + c.seconds + 's').join(', '));
