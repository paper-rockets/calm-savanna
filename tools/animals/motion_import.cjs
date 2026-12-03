// Puts clips from a motion JSON (made by motion_export.cjs, edited by an AI) back into the .glb.
// A clip with the same name is replaced, a new name is added. Mesh, pictures and other clips stay as they are.
// The .glb is backed up to tools/animals/old first.
// node tools/animals/motion_import.cjs <motion.json> <model.glb> ["clip,clip,..."]   (no list = every clip in the JSON)
const fs = require('fs'), path = require('path');
const [src, dst, list] = process.argv.slice(2);
const doc = JSON.parse(fs.readFileSync(src, 'utf8'));
const b = fs.readFileSync(dst), n = b.readUInt32LE(12);
const json = JSON.parse(b.slice(20, 20 + n));
const at = 20 + n, bin = b.slice(at + 8, at + 8 + b.readUInt32LE(at));
const nodes = new Map(json.nodes.map((nd, i) => [nd.name || 'node' + i, i]));
const SIZE = { translation: 3, rotation: 4, scale: 3 }, TYPE = { 1: 'SCALAR', 3: 'VEC3', 4: 'VEC4' };
const parts = [bin];
let length = bin.length;
function add(rows, width) {
  const flat = rows.flat();
  if (flat.length !== rows.length * width || flat.some((x) => typeof x !== 'number' || !isFinite(x))) throw Error('bad numbers');
  const data = Buffer.alloc(flat.length * 4);
  flat.forEach((x, k) => data.writeFloatLE(x, k * 4));
  const pad = (4 - (length % 4)) % 4;
  parts.push(Buffer.alloc(pad), data);
  json.bufferViews.push({ buffer: 0, byteOffset: length + pad, byteLength: data.length });
  length += pad + data.length;
  const acc = { bufferView: json.bufferViews.length - 1, componentType: 5126, count: rows.length, type: TYPE[width] };
  if (width === 1) { acc.min = [Math.min(...flat)]; acc.max = [Math.max(...flat)]; }
  json.accessors.push(acc);
  return json.accessors.length - 1;
}
const short = (s) => (s || '').replace(/^.*\|/, '');
const want = list ? list.split(',') : null;
json.animations = json.animations || [];
for (const clip of doc.clips) {
  if (want && !want.includes(clip.name)) continue;
  const samplers = [], channels = [];
  for (const c of clip.channels) {
    if (!nodes.has(c.bone)) throw Error(clip.name + ': no bone named ' + c.bone);
    if (!SIZE[c.path]) throw Error(clip.name + ': unknown path ' + c.path);
    if (c.times.length !== c.values.length) throw Error(clip.name + ' ' + c.bone + ': times and values differ in count');
    for (let k = 1; k < c.times.length; k++) if (!(c.times[k] > c.times[k - 1])) throw Error(clip.name + ' ' + c.bone + ': times must go up');
    let rows = c.values;
    if (c.path === 'rotation') rows = rows.map((q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); });
    const interp = c.interp === 'STEP' ? 'STEP' : 'LINEAR';
    samplers.push({ input: add(c.times.map((t) => [t]), 1), output: add(rows, SIZE[c.path]), interpolation: interp });
    channels.push({ sampler: samplers.length - 1, target: { node: nodes.get(c.bone), path: c.path } });
  }
  const old = json.animations.findIndex((a) => short(a.name) === clip.name);
  let kept = 0;
  if (old >= 0 && !clip.replaceAll) {
    // bones the JSON does not mention keep their old movement in this clip
    const given = new Set(channels.map((c) => c.target.node + '/' + c.target.path));
    const prev = json.animations[old];
    for (const c of prev.channels) {
      if (given.has(c.target.node + '/' + c.target.path)) continue;
      samplers.push(prev.samplers[c.sampler]);
      channels.push({ sampler: samplers.length - 1, target: c.target });
      kept++;
    }
  }
  if (kept) console.log('  kept ' + kept + ' unchanged channels of ' + clip.name);
  const anim = { name: old >= 0 ? json.animations[old].name : clip.name, samplers, channels };
  if (old >= 0) json.animations[old] = anim; else json.animations.push(anim);
  console.log((old >= 0 ? 'replaced ' : 'added ') + clip.name + ' (' + channels.length + ' channels)');
}
const backup = path.join(__dirname, 'old', path.basename(dst, '.glb') + '_before_import_' + Date.now() + '.glb');
fs.mkdirSync(path.dirname(backup), { recursive: true });
fs.copyFileSync(dst, backup);
const body = Buffer.concat(parts), binPad = Buffer.alloc((4 - (body.length % 4)) % 4);
json.buffers[0].byteLength = body.length + binPad.length;
let text = Buffer.from(JSON.stringify(json));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
jh.writeUInt32LE(text.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(body.length + binPad.length, 0); bh.writeUInt32LE(0x004e4942, 4);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
head.writeUInt32LE(12 + 8 + text.length + 8 + body.length + binPad.length, 8);
fs.writeFileSync(dst, Buffer.concat([head, jh, text, bh, body, binPad]));
console.log('saved', dst, '(backup ' + path.basename(backup) + ')');
