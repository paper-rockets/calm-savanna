// Replaces the leopard's broken "Idle" (2026-11-25: the Blender merge lost the first idle file's still channels, so the
// leopard stood on its tail) with a 6 s standing one: the pose the model stands in at the start of "Attack2" (all four
// paws on the ground), with the neck and head looking one way, then the other, and a very small breathing nod.
// Run: node leopard_idle.cjs <in.glb> <out.glb>
const fs = require('fs');
const [src, dst] = process.argv.slice(2);
const b = fs.readFileSync(src);
const jsonLen = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + jsonLen).toString('utf8'));
const bin = b.slice(28 + jsonLen, 28 + jsonLen + b.readUInt32LE(20 + jsonLen));
const SIZE = { SCALAR: 1, VEC3: 3, VEC4: 4 };
const firstKey = (i) => {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView];
  if (a.componentType !== 5126) throw new Error('animation data is not plain floats');
  const off = (v.byteOffset || 0) + (a.byteOffset || 0);
  return Array.from({ length: SIZE[a.type] }, (_, k) => bin.readFloatLE(off + k * 4));
};
const pose = j.animations.find((a) => a.name === 'Attack2'), at = j.animations.findIndex((a) => a.name === 'Idle');
if (!pose || at < 0) throw new Error('needs the clips Attack2 and Idle');

// the standing pose, as node -> { translation, rotation, scale }
const local = j.nodes.map((n) => ({ translation: n.translation || [0, 0, 0], rotation: n.rotation || [0, 0, 0, 1] }));
for (const c of pose.channels) local[c.target.node][c.target.path] = firstKey(pose.samplers[c.sampler].output);

// quaternions [x, y, z, w]
const mul = (a, c) => [a[3] * c[0] + a[0] * c[3] + a[1] * c[2] - a[2] * c[1], a[3] * c[1] - a[0] * c[2] + a[1] * c[3] + a[2] * c[0],
  a[3] * c[2] + a[0] * c[1] - a[1] * c[0] + a[2] * c[3], a[3] * c[3] - a[0] * c[0] - a[1] * c[1] - a[2] * c[2]];
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
const turn = (axis, ang) => { const s = Math.sin(ang / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2)]; };
const rotate = (q, v) => mul(mul(q, [v[0], v[1], v[2], 0]), inv(q)).slice(0, 3);
const fromMatrix = (m) => {   // column-major 4x4 without scale (the two Sketchfab wrapper nodes)
  const [a, b2, c, , d, e, f, , g, h, i] = m, t = a + e + i;
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); return [(f - h) / s, (g - c) / s, (b2 - d) / s, s / 4]; }
  if (a > e && a > i) { const s = 2 * Math.sqrt(1 + a - e - i); return [s / 4, (d + b2) / s, (g + c) / s, (f - h) / s]; }
  if (e > i) { const s = 2 * Math.sqrt(1 + e - a - i); return [(d + b2) / s, s / 4, (h + f) / s, (g - c) / s]; }
  const s = 2 * Math.sqrt(1 + i - a - e); return [(g + c) / s, (h + f) / s, s / 4, (b2 - d) / s];
};
const parent = {}; j.nodes.forEach((n, i) => (n.children || []).forEach((c) => { parent[c] = i; }));
const worldQ = (i) => {
  const own = j.nodes[i].matrix ? fromMatrix(j.nodes[i].matrix) : local[i].rotation;
  return parent[i] === undefined ? own : mul(worldQ(parent[i]), own);
};
const find = (re) => j.nodes.findIndex((n) => re.test(n.name || ''));
const head = find(/^b_head(_\d+)?$/);
if (head < 0) throw new Error('no b_head');
const neck = []; for (let p = parent[head]; p !== undefined && /neck/i.test(j.nodes[p].name); p = parent[p]) neck.push(p);
if (!neck.length) throw new Error('no neck bones above b_head: ' + j.nodes[parent[head]].name);
console.log('head', j.nodes[head].name, 'neck', neck.map((i) => j.nodes[i].name).join(', '));

const KEYS = 181, LENGTH = 6;
const bump = (t, from, to) => (t <= from || t >= to ? 0 : Math.sin(Math.PI * (t - from) / (to - from)) ** 2);
const deg = Math.PI / 180;
const moving = new Map([...neck.map((i) => [i, 1 / neck.length * 0.65]), [head, 0.35]]);   // node -> share of the look
function rotationAt(node, t) {
  const share = moving.get(node);
  const look = (24 * bump(t, 0.05, 0.5) - 16 * bump(t, 0.55, 0.95)) * deg * share;      // + / - = one side, then the other
  const nod = 1.5 * Math.sin(2 * Math.PI * t * 3) * deg * share;
  const q = worldQ(parent[node]);
  const up = rotate(inv(q), [0, 1, 0]), side = rotate(inv(q), [1, 0, 0]);           // world axes in the parent's frame
  return mul(mul(turn(up, look), turn(side, nod)), local[node].rotation);
}

const parts = [bin]; let length = bin.length;
function accessor(values, type) {
  const pad = (4 - (length % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); length += pad; }
  const data = Buffer.alloc(values.length * 4); values.forEach((v, i) => data.writeFloatLE(v, i * 4));
  j.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length });
  parts.push(data); length += data.length;
  const a = { bufferView: j.bufferViews.length - 1, componentType: 5126, count: values.length / SIZE[type], type };
  if (type === 'SCALAR') { a.min = [Math.min(...values)]; a.max = [Math.max(...values)]; }
  j.accessors.push(a); return j.accessors.length - 1;
}
const stillTime = accessor([0, LENGTH], 'SCALAR'), moveTime = accessor(Array.from({ length: KEYS }, (_, k) => LENGTH * k / (KEYS - 1)), 'SCALAR');
const samplers = [], channels = [];
for (const c of pose.channels) {
  const { node, path } = c.target, moves = path === 'rotation' && moving.has(node);
  const values = [];
  if (moves) for (let k = 0; k < KEYS; k++) values.push(...rotationAt(node, k / (KEYS - 1)));
  else { const v = firstKey(pose.samplers[c.sampler].output); values.push(...v, ...v); }
  samplers.push({ input: moves ? moveTime : stillTime, output: accessor(values, path === 'rotation' ? 'VEC4' : 'VEC3'), interpolation: 'LINEAR' });
  channels.push({ sampler: samplers.length - 1, target: { node, path } });
}
j.animations[at] = { name: 'Idle', samplers, channels };

const body = Buffer.concat(parts), binPad = (4 - (body.length % 4)) % 4;
j.buffers[0].byteLength = body.length;
let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const out = Buffer.alloc(12); out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(28 + text.length + body.length + binPad, 8);
const chunk = (len, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(len, 0); h.writeUInt32LE(type, 4); return h; };
fs.writeFileSync(dst, Buffer.concat([out, chunk(text.length, 0x4e4f534a), text, chunk(body.length + binPad, 0x004e4942), body, Buffer.alloc(binPad)]));
console.log('WROTE', dst);
