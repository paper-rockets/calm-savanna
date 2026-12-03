// The umbrella acacia's trunk and branches from a real model (owner 2026-11-16 picked "use the model": the owner's
// downloaded acaciatree.glb, copied to assets/savanna/acacia-model/), so the branching is naturally grown instead of
// made up by rules. Read once in the browser, then handed to fluffy-acacia.js (setAcaciaModel), which builds the
// tree's levels from it with the fluffy leaf cards placed where the model's leaves grow.
// Changes made to the model to match the owner's target acacia: scaled to the game height, crown a bit wider and
// flatter, the lower trunk thickened (it was a slender trunk), the model's own leaf cards dropped (only their
// positions are used). Simpler copies of the wood for the far levels (meshoptimizer).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setAcaciaModel } from './fluffy-acacia.js';

export const ACACIA_MODEL_TUNE = {
  height: 8.4,      // m, top of the leaves
  widen: 1.0,       // crown width against the model (1.15 made the covering crown 21-23 m wide: pancakes)
  flatten: 0.72,    // crown height against the model, above where the leaves start
  trunk: 0.26,      // extra trunk radius at the foot (m), fading out up the trunk
  trunkUp: 0.5,     // share of the height over which that extra fades out
};

let raw = null;
async function readModel() {
  if (raw) return raw;
  const gltf = await new GLTFLoader().loadAsync('assets/savanna/acacia-model/acaciatree.glb');
  gltf.scene.updateMatrixWorld(true);
  const out = {};
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    (/leaf/i.test(o.name) || /leaf/i.test(o.material?.name || '') ? (out.leaf = g) : (out.bark = g));
  });
  return (raw = out);
}

// builds the shape numbers fluffy-acacia.js needs, with the current ACACIA_MODEL_TUNE
export async function loadAcaciaModel() {
  const T = ACACIA_MODEL_TUNE, { bark, leaf } = await readModel();
  const { MeshoptSimplifier: S } = await import('../vendor/meshopt_simplifier.js'); await S.ready;
  // overall size: leaves' top = T.height
  leaf.computeBoundingBox(); bark.computeBoundingBox();
  const top = Math.max(leaf.boundingBox.max.y, bark.boundingBox.max.y), base = bark.boundingBox.min.y, k = T.height / (top - base);
  const crown0 = (leaf.boundingBox.min.y - base) * k;   // where the leaves start (m)
  const place = (x, y, z) => {
    let Y = (y - base) * k;
    if (Y > crown0) Y = crown0 + (Y - crown0) * T.flatten;
    const spread = Y > crown0 * 0.6 ? T.widen : 1 + (T.widen - 1) * Math.max(0, Y / (crown0 * 0.6));
    return [x * k * spread, Y, z * k * spread];
  };
  // wood: placed, lower trunk pushed out along its normals (thicker trunk), indexed
  const bp = bark.attributes.position, bn = bark.attributes.normal, bu = bark.attributes.uv;
  const pos = new Float32Array(bp.count * 3), nor = new Float32Array(bp.count * 3), uv = new Float32Array(bp.count * 2);
  for (let i = 0; i < bp.count; i++) {
    const p = place(bp.getX(i), bp.getY(i), bp.getZ(i));
    const n = new THREE.Vector3(bn.getX(i), bn.getY(i), bn.getZ(i)).normalize();
    const up = Math.min(1, p[1] / (T.height * T.trunkUp)), extra = T.trunk * (1 - up * up * (3 - 2 * up)) * (1 + 0.6 * Math.max(0, 1 - p[1] / 0.8));
    pos.set([p[0] + n.x * extra, p[1] + Math.min(0, n.y) * extra * 0.3, p[2] + n.z * extra], i * 3);
    nor.set([n.x, n.y, n.z], i * 3);
    uv.set(bu ? [bu.getX(i), bu.getY(i)] : [0, 0], i * 2);
  }
  const idx = bark.index ? new Uint32Array(bark.index.array) : Uint32Array.from({ length: bp.count }, (_, i) => i);
  const woodLevels = [idx];
  // lighter copies that keep the outline (owner 2026-11-16: far trees must keep their real shape on the ground-level
  // island): each may only drift a small share of the height, with a floor so shading stays round; never "sloppy"
  for (const [err, floor] of [[0.006, 1800], [0.012, 900], [0.025, 400]]) {
    let [o] = S.simplify(idx, pos, 3, 3, err, []);
    if (o.length / 3 < floor) [o] = S.simplify(idx, pos, 3, floor * 3, 1, []);
    woodLevels.push(o);
  }
  // leaf positions: the middle of each of the model's leaf cards (one per triangle pair is plenty)
  const lp = leaf.attributes.position, li = leaf.index ? leaf.index.array : null, nt = (li ? li.length : lp.count) / 3;
  const leaves = [];
  for (let t = 0; t < nt; t += 2) {
    let x = 0, y = 0, z = 0;
    for (let c = 0; c < 3; c++) { const v = li ? li[t * 3 + c] : t * 3 + c; x += lp.getX(v); y += lp.getY(v); z += lp.getZ(v); }
    leaves.push(place(x / 3, y / 3, z / 3));
  }
  setAcaciaModel({ wood: { pos, nor, uv, levels: woodLevels }, leaves });
  return { woodTris: woodLevels.map(l => l.length / 3), leaves: leaves.length };
}
