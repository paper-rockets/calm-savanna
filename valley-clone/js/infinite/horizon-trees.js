// Far woods for the valley (terrain=island-sandbox): the cheapest tree level (sandbox LOD 4, the game's horizon slot,
// 12-14 triangles) on the far land, wherever the forest rules want woods (horizon-trees-data.js plants them in the
// far-land worker). Owner 2026-11-12: from the air the far hills were bare, "we need some LOD 4 trees there".
// One instanced draw per tree shape (8 at most). Each tree grows in where the near trees shrink away
// (tree-far-fade.js TREE_FAR, which moves with flying height) and shrinks out again near the far fog (FAR_WOODS).
import * as THREE from 'three';
import { shapeFor, shell, freeShell, speciesFor, treeShapesReady } from './forests.js';
import { fluffyFarMaterial } from './fluffy-trees.js';
import { TREE_FAR } from './tree-far-fade.js';

// metres from the camera: [shrink starts, gone]; the worker plants REACH round the far land's centre, which moves
// only every 1 km, so REACH = gone + 1.1 km
// grid was 16 / 24 m (20,592 trees on PC, all drawn every frame); owner 2026-11-13 "why 20k far wood trees":
// wider grid, and only the trees in view and past the near trees go to the graphics card (see _cull)
const SETUP = { balanced: { grid: 22, end: 4000 }, fast: { grid: 32, end: 2800 } };
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sp = new THREE.Sphere(), _dir = new THREE.Vector3();
export const FAR_WOODS = { value: new Float32Array([3400, 4000]) };
// ?farwoods=0 in the address = no far woods (the look before, to compare speed)
const OFF = typeof location !== 'undefined' && /[?&]farwoods=0/.test(location.search);

const FADE = `
#ifdef USE_INSTANCING
{ vec3 vgWoodAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float vgWoodD = length(vgWoodAt.xz - cameraPosition.xz);
  transformed *= smoothstep(uTreeFar.x, uTreeFar.y, vgWoodD) * (1.0 - smoothstep(uFarWoods.x, uFarWoods.y, vgWoodD)); }
#endif`;
function addFade(sh) {
  sh.uniforms.uTreeFar = TREE_FAR; sh.uniforms.uFarWoods = FAR_WOODS;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uTreeFar;\nuniform vec2 uFarWoods;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>' + FADE);
}

export class HorizonTrees {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'far_woods_group'; this.group.matrixAutoUpdate = false;
    scene.add(this.group);
    this.meshes = new Map();   // shape -> InstancedMesh
    this.waiting = null;       // data that came before the tree shapes were built
    this.all = new Map();      // shape -> { m, c, n }: every far tree the worker planted; the meshes hold only the shown ones
    this.total = 0;            // planted
    this._at = null;           // camera place, look and near-fade distance at the last cull
  }
  // what the far-land worker should plant (horizon-terrain.js sends it along); null = no far woods
  setup(mode) {
    if (OFF) return null;
    const q = SETUP[mode === 'fast' ? 'fast' : 'balanced'];
    FAR_WOODS.value[0] = q.end - 600; FAR_WOODS.value[1] = q.end;
    return { grid: q.grid, reach: q.end + 1100 };
  }
  accept(d) {
    if (!treeShapesReady()) { this.waiting = d; return; }
    this.waiting = null;
    const used = new Set();
    for (const { k, m, c } of d.trees) {
      const name = speciesFor(k), n = c.length / 3;
      if (!name || !n) continue;
      used.add(k);
      let im = this.meshes.get(k);
      if (im && im.instanceMatrix.count < n) { this._drop(k); im = null; }
      if (!im) {
        const cap = Math.ceil(n * 1.25) + 16;
        im = new THREE.InstancedMesh(shell(shapeFor(k, 3)), fluffyFarMaterial(name, addFade), cap);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        im.name = 'far_woods'; im.matrixAutoUpdate = false; im.castShadow = false; im.receiveShadow = false;
        im.frustumCulled = false;   // spread over the whole far land: one ball round it would never cull anything
        this.group.add(im); this.meshes.set(k, im);
      }
      im.count = 0;
      this.all.set(k, { m, c, n });
    }
    for (const k of [...this.meshes.keys()]) if (!used.has(k)) this._drop(k);
    this.total = 0; for (const a of this.all.values()) this.total += a.n;
    this._at = null;   // cull again on the next frame
  }
  // each frame: picks up data that arrived before the tree shapes were ready, and re-culls when the camera moved
  // 40 m, turned about 3 degrees, or the near trees' fade distance changed (flying height)
  update(camera) {
    if (this.waiting && treeShapesReady()) this.accept(this.waiting);
    if (!camera || !this.all.size) return;
    camera.getWorldDirection(_dir);
    const p = camera.position, a = this._at;
    if (a && Math.hypot(p.x - a.x, p.z - a.z) < 40 && Math.abs(p.y - a.y) < 40 && _dir.dot(a.d) > 0.9986 && Math.abs(TREE_FAR.value[0] - a.f) < 30) return;
    this._at = { x: p.x, y: p.y, z: p.z, d: _dir.clone(), f: TREE_FAR.value[0] };
    this._cull(camera);
  }
  // copies into each mesh only the trees between the near fade and the far fog that sit inside a widened view
  // (the widening covers turning between two culls)
  _cull(camera) {
    camera.updateMatrixWorld();
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
    const cx = camera.position.x, cz = camera.position.z;
    const r0 = Math.max(0, TREE_FAR.value[0] - 60), r1 = FAR_WOODS.value[1];
    for (const [k, { m, c, n }] of this.all) {
      const im = this.meshes.get(k); if (!im) continue;
      const M = im.instanceMatrix.array, C = im.instanceColor.array;
      let j = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 16, x = m[o + 12], z = m[o + 14], d = Math.hypot(x - cx, z - cz);
        if (d < r0 || d > r1) continue;
        _sp.center.set(x, m[o + 13], z); _sp.radius = 40 + d * 0.12;
        if (!_fr.intersectsSphere(_sp)) continue;
        M.set(m.subarray(o, o + 16), j * 16); C[j * 3] = c[i * 3]; C[j * 3 + 1] = c[i * 3 + 1]; C[j * 3 + 2] = c[i * 3 + 2];
        j++;
      }
      im.count = j;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, j * 16); im.instanceMatrix.needsUpdate = true;
      im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, j * 3); im.instanceColor.needsUpdate = true;
    }
  }
  clear() { this.waiting = null; this.all.clear(); this.total = 0; for (const k of [...this.meshes.keys()]) this._drop(k); }
  // trees drawn now (in view, past the near trees); `total` = planted
  get count() { let n = 0; for (const im of this.meshes.values()) n += im.count; return n; }
  _drop(k) { this.all.delete(k); const im = this.meshes.get(k); this.meshes.delete(k); this.group.remove(im); im.dispose(); freeShell(im.geometry); }
}
