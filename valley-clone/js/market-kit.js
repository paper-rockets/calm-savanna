// Market kit (2026-10-09): 115 pieces cut from two Tripo sheets ("market stalls" + "village market props")
// (work/market-kit/cut_market_kit.py -> assets/market-kit/market_kit.glb, one shared picture, metres,
// origin = centre of the base, front = +z like the code props) stand in for the code-made market props,
// and each stall gets a few small goods beside it. On by default; kit=0 in the page address turns it off.
// Two sets: close (full triangles, 2048 picture) within NEAR metres of the camera, far
// (work/market-kit/make_far.py: ~35% triangles, 512 picture) beyond; checked every 250 ms.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeRng, hash } from './rng.js';
import { kitLook } from './market-kit-look.js';

// on by default (single village + endless world); kit=0 in the page address turns it off for one visit
const ON = typeof location !== 'undefined' && !/[?#&]kit=(0|off)\b/.test(location.search + '&' + location.hash);
const NEAR = 35, MARGIN = 1.1;
// two sheets: market_kit (2048 picture) and market_kit_b (village market props sheet, 512 picture);
// every piece keeps its own sheet's picture
const sets = { close: { shapes: new Map(), pictures: new Map() }, far: { shapes: new Map(), pictures: new Map() } };
async function loadSet(set, file) {
  const gltf = await new GLTFLoader().loadAsync(new URL('../assets/market-kit/' + file, import.meta.url).href);
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.userData.shared = true;           // every village uses the same shapes; never disposed
    o.geometry.computeBoundingSphere();
    set.shapes.set(o.name, o.geometry);
    set.pictures.set(o.name, o.material.map);
  });
}
// The game waits only for the small far set (2.2 MB). The close set (6.9 MB, needed within NEAR m of a stall)
// comes in the background; until it is there, close pieces show the far version.
let closeReady = false;
if (ON) {
  try {
    await Promise.all([loadSet(sets.far, 'market_kit_far.glb'), loadSet(sets.far, 'market_kit_b_far.glb')]);
    Promise.all([loadSet(sets.close, 'market_kit.glb'), loadSet(sets.close, 'market_kit_b.glb')])
      .then(() => { closeReady = true; }, e => console.warn('Market kit close set not loaded; the far set is used up close.', e.message));
  } catch (e) { sets.far.shapes.clear(); console.warn('Market kit not loaded; the code props stay.', e.message); }
}
const shapes = sets.far.shapes;

// code prop -> kit pieces (one picked per prop)
const SWAP = {
  stall: ['stall_noren', 'stall_fish', 'awning_stall_blue', 'awning_stall_red'], barrels: ['barrel_big', 'barrel_oak'],
  crates: ['crates_stack', 'crates_pair'], cart: ['hand_cart', 'covered_wagon'], well: ['well', 'stone_well'],
  bench: ['bench', 'blue_bench'], nets: ['net_floats', 'net_basket'],
};
// small goods set beside each stall
const GOODS = ['crate', 'sacks', 'vase_brown', 'vase_white', 'vase_blue', 'barrel_small', 'bottle_basket',
  'straw_bales', 'pot_plant_red', 'fish_crate', 'watering_can', 'rope_coil', 'crate_goods', 'barrel_mid',
  'barrel_mini', 'vase_terracotta', 'vase_orange', 'vase_blue_small', 'sacks_b', 'tulip_tub', 'red_rose_pot',
  'lantern_tall', 'crate_small'];

export function kitTakes(p) { return shapes.size > 0 && !!SWAP[p.kind]; }

const mats = new Map();
function kitMaterial(res, which, name) {
  const pic = sets[which].pictures.get(name) || sets.far.pictures.get(name);
  const key = pic.uuid + ':' + res.gradient?.uuid;
  let m = mats.get(key);
  if (!m) {
    pic.anisotropy = 8;   // sharp when seen at a slant (the game caps it to what the card allows)
    m = kitLook(new THREE.MeshToonMaterial({ map: pic, gradientMap: res.gradient, side: THREE.DoubleSide }));   // brighter, more colour
    m.userData.shared = true; m.name = 'market-kit-' + which;
    mats.set(key, m);
  }
  return m;
}

// returns { group, update(camera) } or null when the kit is off
export function marketKitGroup(L, terrain, res) {
  if (!shapes.size) return null;
  const group = new THREE.Group(); group.name = 'market_kit';
  const rng = makeRng(hash(L.seed, 'marketkit'));
  const spots = new Map();
  const add = (name, x, z, rot) => { if (shapes.has(name)) (spots.get(name) || spots.set(name, []).get(name)).push([x, z, rot]); };
  for (const p of L.props) {
    const list = SWAP[p.kind];
    if (!list) continue;
    const rot = p.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
    add(list[Math.floor(rng() * list.length)], p.x, p.z, rot);
    if (p.kind !== 'stall') continue;
    for (const side of [-1, 1]) {
      if (rng() < 0.25) continue;
      const lx = side * (2.0 + rng() * 0.3), lz = 0.3 + rng() * 0.5;   // beside the stall, a little to the front
      add(GOODS[Math.floor(rng() * GOODS.length)], p.x + lx * c + lz * s, p.z - lx * s + lz * c, rot + (rng() - 0.5) * 0.8);
    }
  }
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const kinds = [];
  for (const [name, list] of spots) {
    const mats4 = list.map(([x, z, rot]) => new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.sample(x, z), z), q.setFromAxisAngle(up, rot), one));
    const make = which => {
      const mesh = new THREE.InstancedMesh(sets[which].shapes.get(name) || shapes.get(name), kitMaterial(res, which, name), list.length);
      mesh.name = 'kit_' + name + '_' + which; mesh.castShadow = true; mesh.receiveShadow = true;
      mats4.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.computeBoundingSphere();               // over every spot, kept while the counts change
      group.add(mesh); return mesh;
    };
    const far = make('far');                      // start far; the close copies are made once the close set is in
    kinds.push({ name, make, mats4, pos: list.map(([x, , ], i) => new THREE.Vector3().setFromMatrixPosition(mats4[i])), near: list.map(() => false), close: null, far });
  }
  const cam = new THREE.Vector3();
  let last = -1e9;
  return {
    group,
    update(camera) {
      const now = performance.now();
      if (now - last < 250) return;
      last = now;
      camera.getWorldPosition(cam);               // the camera may sit inside a moving parent
      group.worldToLocal(cam);                    // spots are in village space (endless-world villages stand away from 0,0)
      if (!closeReady) return;                    // everything stays far until the close set is in
      for (const k of kinds) {
        if (!k.close) { k.close = k.make('close'); k.close.count = 0; }
        let changed = false;
        k.pos.forEach((p, i) => { const d = p.distanceTo(cam), n = k.near[i] ? d < NEAR * MARGIN : d < NEAR; if (n !== k.near[i]) { k.near[i] = n; changed = true; } });
        if (!changed) continue;
        let a = 0, b = 0;
        k.mats4.forEach((m, i) => { if (k.near[i]) k.close.setMatrixAt(a++, m); else k.far.setMatrixAt(b++, m); });
        k.close.count = a; k.far.count = b;
        k.close.instanceMatrix.needsUpdate = true; k.far.instanceMatrix.needsUpdate = true;
      }
    },
    stats() { let close = 0, far = 0; for (const k of kinds) { close += k.close ? k.close.count : 0; far += k.far.count; } return { close, far }; },
  };
}
