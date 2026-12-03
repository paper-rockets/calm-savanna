// Gives flamingo_b.glb moves (owner 2026-12-03: 'show the other' flamingo, 'can you add moves'). Its only clip stood on one
// leg; that one is kept as 'OneLeg'. Adds 'Walk' (legs by two-bone IK, the bird's backward knee, planted feet slide back at a
// steady speed, body a little lower, small head bob) and 'Idle' (both feet down, slow breathing, gentle neck sway).
// Keys are written straight into the .glb (same way as ostrich_walk.cjs). Original kept in tools/animals/old.
// Run: node tools/animals/flamingo_b_moves.cjs
const THREE = require('../../node_modules/three/build/three.cjs');
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '../../valley-clone/assets/savanna-animals/flamingo_b.glb');
const BACKUP = path.join(__dirname, 'old/flamingo_b_before_moves.glb');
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
const idx = (name) => { const i = g.nodes.findIndex((n) => n.name === name); if (i < 0) throw Error('no node ' + name); return i; };

// standing pose = the first key of the old clip (right leg down, left leg tucked up)
const anim = g.animations[0];
const first = (i) => {
  const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = { VEC3: 3, VEC4: 4 }[a.type];
  if (a.componentType !== 5126) throw Error('keys are not floats');
  const at = (v.byteOffset || 0) + (a.byteOffset || 0);
  return Array.from({ length: n }, (_, k) => BIN.readFloatLE(at + k * 4));
};
anim.channels = anim.channels.filter((c) => c.target.path !== 'weights');   // one empty morph-weights channel (no data) on the body mesh
const base = anim.channels.map((c) => {
  const value = first(anim.samplers[c.sampler].output), p = c.target.path, o = objs[c.target.node];
  if (p === 'rotation') o.quaternion.fromArray(value); else if (p === 'translation') o.position.fromArray(value); else o.scale.fromArray(value);
  return { node: c.target.node, path: p, value };
});
root.updateMatrixWorld(true);

const at = (i) => objs[i].getWorldPosition(new THREE.Vector3());
const turnOf = (i) => objs[i].getWorldQuaternion(new THREE.Quaternion());
const setTurn = (i, q) => { objs[i].quaternion.copy(objs[i].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); objs[i].updateMatrixWorld(true); };
const aim = (i, child, dir) => { const now = at(child).sub(at(i)).normalize(); setTurn(i, new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize()).multiply(turnOf(i))); };

const BODY = idx('Skeleton_01'), NECK = idx('Neck_08_Root_011'), HEAD = idx('Head_Rotate_019');
const leg = (s, phase) => ({ hip: idx(`Leg_Upper_${s}_0${s === 'L' ? 22 : 27}`), knee: idx(`Leg_Lower_${s}_0${s === 'L' ? 23 : 28}`), ankle: idx(s === 'L' ? 'Leg_Ankle_L_00' : 'Leg_Ankle_R_029'), foot: idx(s === 'L' ? 'Feet_01_L_024' : 'Feet_01_R_030'), phase });
const LEGS = [leg('R', 0), leg('L', .5)];
const FWD = new THREE.Vector3(0, 0, 1), BACK = FWD.clone().negate(), SIDE = new THREE.Vector3(1, 0, 0);   // after the first key the bird faces +Z (head z .82, tail z -.68)
const R = LEGS[0];
const GROUND = at(R.ankle).y, DROP = at(R.foot).sub(at(R.ankle)), FOOT_TURN = turnOf(R.foot);
const centre = at(BODY).x;
for (const l of LEGS) {
  l.upper = at(l.hip).distanceTo(at(l.knee));
  l.lower = at(l.knee).distanceTo(at(l.ankle));
}
R.side = at(R.ankle).x; LEGS[1].side = 2 * centre - R.side;
const bodyPos = objs[BODY].position.clone(), neckTurn = objs[NECK].quaternion.clone(), headTurn = objs[HEAD].quaternion.clone();
const MID = at(R.hip).z + 0.12;
console.log('head', at(HEAD).toArray().map(v => v.toFixed(2)), 'tail', at(idx('bone1_05')).toArray().map(v => v.toFixed(2)), 'body', at(BODY).toArray().map(v => v.toFixed(2)), 'R ankle', at(R.ankle).toArray().map(v => v.toFixed(2)), 'R hip', at(R.hip).toArray().map(v => v.toFixed(2)));
console.log('leg', R.upper.toFixed(2), R.lower.toFixed(2), '| hip height above ankle', (at(R.hip).y - GROUND).toFixed(2), '| model height', at(HEAD).y.toFixed(2));

// move the body by a world-space offset (its parent may be turned and scaled)
function placeBody(worldDelta) {
  objs[BODY].position.copy(bodyPos);
  objs[BODY].updateMatrixWorld(true);
  const p = at(BODY).add(worldDelta);
  objs[BODY].position.copy(objs[BODY].parent.worldToLocal(p));
  objs[BODY].updateMatrixWorld(true);
}
function placeLeg(l, along, up) {
  const hip = at(l.hip), target = new THREE.Vector3(l.side, GROUND + up, along);
  const to = target.clone().sub(hip), d = Math.min(to.length(), (l.upper + l.lower) * 0.998);
  to.normalize();
  const cos = (l.upper * l.upper + d * d - l.lower * l.lower) / (2 * l.upper * d), a = Math.acos(THREE.MathUtils.clamp(cos, -1, 1));
  const back = BACK.clone().addScaledVector(to, -BACK.dot(to)).normalize();
  aim(l.hip, l.knee, to.clone().multiplyScalar(Math.cos(a)).addScaledVector(back, Math.sin(a)));
  aim(l.knee, l.ankle, hip.clone().addScaledVector(to, d).sub(at(l.knee)));
  const curl = new THREE.Quaternion().setFromAxisAngle(SIDE, 1.0 * Math.min(1, up / .15));   // toes hang while lifted
  aim(l.ankle, l.foot, DROP.clone().applyQuaternion(curl));
  setTurn(l.foot, curl.clone().multiply(FOOT_TURN));
}
function bendNeck(downRad, yawRad) {
  objs[NECK].quaternion.copy(neckTurn); objs[NECK].updateMatrixWorld(true);
  setTurn(NECK, new THREE.Quaternion().setFromAxisAngle(SIDE, downRad).multiply(turnOf(NECK)));
  objs[HEAD].quaternion.copy(headTurn); objs[HEAD].updateMatrixWorld(true);
  setTurn(HEAD, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRad).multiply(turnOf(HEAD)));
}

const HALF = 0.3, STANCE = 0.6, LIFT = 0.28, LOW = 0.12;
function walk(t) {
  placeBody(new THREE.Vector3(0, -LOW - 0.02 * Math.cos(4 * Math.PI * t), 0));
  for (const l of LEGS) {
    const p = (t + l.phase) % 1;
    let x, up = 0;
    if (p < STANCE) x = MID + HALF - 2 * HALF * (p / STANCE);
    else { const s = (p - STANCE) / (1 - STANCE); x = MID - HALF + 2 * HALF * (0.5 - 0.5 * Math.cos(Math.PI * s)); up = LIFT * Math.sin(Math.PI * s); }
    placeLeg(l, x, up);
  }
  bendNeck(0.06 * Math.sin(4 * Math.PI * t), 0);
}
function idle(t) {
  const w = 2 * Math.PI * t;
  placeBody(new THREE.Vector3(0, -0.01 + 0.008 * Math.sin(2 * w), 0));
  for (const l of LEGS) placeLeg(l, MID + (l === R ? 0.04 : -0.04), 0);
  bendNeck(0.05 * Math.sin(w), 0.12 * Math.sin(w + 1));
}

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
const moving = [BODY, NECK, HEAD, ...LEGS.flatMap((l) => [l.hip, l.knee, l.ankle, l.foot])];
function makeClip(name, poseFn, dur, nKeys) {
  const rot = new Map(moving.map((i) => [i, []])), body = [];
  let worst = 0;
  for (let k = 0; k < nKeys; k++) {
    const t = (k / (nKeys - 1)) % 1;
    poseFn(t);
    for (const i of moving) rot.get(i).push(...objs[i].quaternion.toArray());
    body.push(...objs[BODY].position.toArray());
    for (const l of LEGS) { const y = at(l.ankle).y; if (name === 'Idle' || ((t + l.phase) % 1) < STANCE) worst = Math.max(worst, Math.abs(y - GROUND)); }
  }
  console.log(name, '| planted ankle height error', worst.toFixed(3), name === 'Walk' ? '| model units walked per cycle ' + (2 * HALF / STANCE).toFixed(2) : '');
  const times = Array.from({ length: nKeys }, (_, k) => (k / (nKeys - 1)) * dur);
  const long = add(times, 'SCALAR', { min: [0], max: [dur] }), short = add([0, dur], 'SCALAR', { min: [0], max: [dur] });
  const samplers = [], channels = [];
  const put = (node, p, input, values, type) => { samplers.push({ input, output: add(values, type), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path: p } }); };
  for (const c of base) {
    if ((c.path === 'rotation' && rot.has(c.node)) || (c.path === 'translation' && c.node === BODY)) continue;
    put(c.node, c.path, short, [...c.value, ...c.value], c.path === 'rotation' ? 'VEC4' : 'VEC3');
  }
  for (const i of moving) put(i, 'rotation', long, rot.get(i), 'VEC4');
  put(BODY, 'translation', long, body, 'VEC3');
  g.animations.push({ name, samplers, channels });
}
makeClip('Walk', walk, 1.2, 37);
makeClip('Idle', idle, 5, 41);
anim.name = 'OneLeg';

const pad4 = (buf, fill) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, fill)]);
const bin = pad4(Buffer.concat(parts), 0);
g.buffers[0].byteLength = bin.length;
const json = pad4(Buffer.from(JSON.stringify(g)), 0x20);
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + bin.length, 8);
jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(FILE, Buffer.concat([head, jh, json, bh, bin]));
console.log('written', FILE);

