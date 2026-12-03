// Gives ostrich.glb a walk (its only clip was standing, owner 2026-12-03: 'make it walk'). Writes the keys straight into
// the .glb: legs by two-bone IK (hip, knee bent backwards), planted feet slide back at a steady speed, a small head bob.
// The old standing clip is renamed Idle. Original kept in tools/animals/old. Run once: node tools/animals/ostrich_walk.cjs
const THREE = require('../../node_modules/three/build/three.cjs');
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '../../valley-clone/assets/savanna-animals/ostrich.glb');
const BACKUP = path.join(__dirname, 'old/ostrich_before_walk.glb');
if (!fs.existsSync(BACKUP)) fs.copyFileSync(FILE, BACKUP);
const b = fs.readFileSync(BACKUP), jn = b.readUInt32LE(12);
const g = JSON.parse(b.slice(20, 20 + jn));
const BIN = b.slice(28 + jn, 28 + jn + b.readUInt32LE(20 + jn));

const objs = g.nodes.map((n) => {
  const o = new THREE.Object3D();
  if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale);
  else { if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); }
  return o;
});
g.nodes.forEach((n, i) => (n.children || []).forEach((c) => objs[i].add(objs[c])));
const root = new THREE.Group();
g.scenes[0].nodes.forEach((i) => root.add(objs[i]));

// standing pose = the first key of the old clip
const anim = g.animations[0];
const first = (i) => {
  const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = { VEC3: 3, VEC4: 4 }[a.type];
  if (a.componentType !== 5126) throw Error('keys are not floats');
  const at = (v.byteOffset || 0) + (a.byteOffset || 0);
  return Array.from({ length: n }, (_, k) => BIN.readFloatLE(at + k * 4));
};
const base = anim.channels.map((c) => {
  const value = first(anim.samplers[c.sampler].output), p = c.target.path;
  const o = objs[c.target.node];
  if (p === 'rotation') o.quaternion.fromArray(value); else if (p === 'translation') o.position.fromArray(value); else o.scale.fromArray(value);
  return { node: c.target.node, path: p, value };
});
root.updateMatrixWorld(true);

const LEGS = [{ hip: 30, knee: 31, ankle: 32, foot: 33, phase: 0 }, { hip: 45, knee: 46, ankle: 47, foot: 48, phase: 0.5 }];
const NECK = 83;
const at = (i) => objs[i].getWorldPosition(new THREE.Vector3());
const turnOf = (i) => objs[i].getWorldQuaternion(new THREE.Quaternion());
const setTurn = (i, q) => { objs[i].quaternion.copy(objs[i].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); objs[i].updateMatrixWorld(true); };
const aim = (i, child, dir) => {
  const now = at(child).sub(at(i)).normalize();
  setTurn(i, new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize()).multiply(turnOf(i)));
};
for (const l of LEGS) {
  l.upper = at(l.hip).distanceTo(at(l.knee));
  l.lower = at(l.knee).distanceTo(at(l.ankle));
  l.footTurn = turnOf(l.foot);
  l.x = at(l.ankle).x;
}
// the left leg is the one standing flat in the old pose: its ankle height and ankle-to-foot offset serve both legs
const GROUND = at(LEGS[0].ankle).y, DROP = at(LEGS[0].foot).sub(at(LEGS[0].ankle));
const MID = at(LEGS[0].hip).z + 0.05, HALF = 0.6, STANCE = 0.6, LIFT = 0.4, DUR = 1.0, KEYS = 31;
const neckTurn = objs[NECK].quaternion.clone();

function pose(t) {
  for (const l of LEGS) {
    const p = (t + l.phase) % 1;
    let z, up = 0;
    if (p < STANCE) z = MID + HALF - 2 * HALF * (p / STANCE);
    else { const s = (p - STANCE) / (1 - STANCE); z = MID - HALF + 2 * HALF * (0.5 - 0.5 * Math.cos(Math.PI * s)); up = Math.sin(Math.PI * s); }
    const hip = at(l.hip), target = new THREE.Vector3(l.x, GROUND + LIFT * up, z);
    const to = target.clone().sub(hip), d = Math.min(to.length(), (l.upper + l.lower) * 0.998);
    to.normalize();
    const cos = (l.upper * l.upper + d * d - l.lower * l.lower) / (2 * l.upper * d), a = Math.acos(THREE.MathUtils.clamp(cos, -1, 1));
    const back = new THREE.Vector3(0, 0, -1);
    back.addScaledVector(to, -back.dot(to)).normalize();
    aim(l.hip, l.knee, to.clone().multiplyScalar(Math.cos(a)).addScaledVector(back, Math.sin(a)));
    aim(l.knee, l.ankle, hip.clone().addScaledVector(to, d).sub(at(l.knee)));
    const curl = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.7 * up);   // toes hang while lifted
    aim(l.ankle, l.foot, DROP.clone().applyQuaternion(curl));
    setTurn(l.foot, curl.clone().multiply(l.footTurn));
  }
  objs[NECK].quaternion.copy(neckTurn);
  objs[NECK].updateMatrixWorld(true);
  setTurn(NECK, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.07 * Math.sin(4 * Math.PI * t)).multiply(turnOf(NECK)));
}

const moving = [...LEGS.flatMap((l) => [l.hip, l.knee, l.ankle, l.foot]), NECK];
const keys = new Map(moving.map((i) => [i, []]));
let slip = 0;
for (let k = 0; k < KEYS; k++) {
  pose((k / (KEYS - 1)) % 1);
  for (const i of moving) keys.get(i).push(...objs[i].quaternion.toArray());
  const p = (k / (KEYS - 1)) % 1;
  if (p < STANCE) slip = Math.max(slip, Math.abs(at(32).y - GROUND));
}
console.log('planted ankle height error', slip.toFixed(3), '| model units walked per cycle', (2 * HALF / STANCE).toFixed(2));

const parts = [BIN];
let length = BIN.length;
function add(values, type, extra) {
  const data = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => data.writeFloatLE(v, i * 4));
  const pad = (4 - (length % 4)) % 4;
  parts.push(Buffer.alloc(pad), data);
  g.bufferViews.push({ buffer: 0, byteOffset: length + pad, byteLength: data.length });
  length += pad + data.length;
  g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType: 5126, count: values.length / { SCALAR: 1, VEC3: 3, VEC4: 4 }[type], type, ...extra });
  return g.accessors.length - 1;
}
const times = Array.from({ length: KEYS }, (_, k) => (k / (KEYS - 1)) * DUR);
const long = add(times, 'SCALAR', { min: [0], max: [DUR] }), short = add([0, DUR], 'SCALAR', { min: [0], max: [DUR] });
const samplers = [], channels = [];
const put = (node, p, input, values, type) => {
  samplers.push({ input, output: add(values, type), interpolation: 'LINEAR' });
  channels.push({ sampler: samplers.length - 1, target: { node, path: p } });
};
for (const c of base) {
  if (c.path === 'rotation' && keys.has(c.node)) continue;
  put(c.node, c.path, short, [...c.value, ...c.value], c.path === 'rotation' ? 'VEC4' : 'VEC3');
}
for (const i of moving) put(i, 'rotation', long, keys.get(i), 'VEC4');
anim.name = 'Idle';
g.animations.push({ name: 'Walk', samplers, channels });

const pad4 = (buf, fill) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, fill)]);
const bin = pad4(Buffer.concat(parts), 0);
g.buffers[0].byteLength = bin.length;
const json = pad4(Buffer.from(JSON.stringify(g)), 0x20);
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + bin.length, 8);
jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(FILE, Buffer.concat([head, jh, json, bh, bin]));
