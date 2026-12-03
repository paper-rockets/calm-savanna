// Rock on steep land in the game: turns the rock numbers a background worker made for one land piece
// (rock-skin.js: the stepped rock skin, rock-stones.js: where boulders go) into 3D shapes.
// One shared rock paint for every piece (rock-look.js, the game's toon light); ledge grass takes the
// piece's own ground colour, sent along by the worker.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadRockPicture, rockMaterial } from './rock-look.js';
import { makeStoneShapes } from './rock-stones.js';

export const ROCK_PICTURE = 'cliff2_limestone';
let mat = null, stoneMat = null, shapes = null;

function blank(v) { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; }
function setup(ramp) {
  if (mat) return;
  // plain stand-in pictures until the real ones have loaded (the shader is the same, only the pictures change)
  const stand = { color: blank(170), height: blank(128), macro: blank(128) };
  const base = { look: 'painted', rock: new THREE.Color('#c4bcae'), grass: new THREE.Color(0.2, 0.4, 0.08), tile: 14, ramp, grassFromVertex: true };
  mat = rockMaterial(stand, base);
  stoneMat = rockMaterial(stand, { ...base, ledge: 0.95 });
  loadRockPicture(null, ROCK_PICTURE).then(p => {
    for (const m of [mat, stoneMat]) { const u = m.userData.rockUniforms; u.uPic.value = p.color; u.uRockHeight.value = p.height; u.uRockMacro.value = p.macro; }
  }).catch(e => console.warn('rock pictures did not load', e));
  shapes = makeStoneShapes(THREE, mergeVertices, 5);
  for (const g of shapes) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3));
}

// r = { x0, z0, positions, normals, shade, index, grass: [r, g, b], stones: Float32Array (x, y, z, size, turn, shape) | null }
export function rockGroup(r, ramp) {
  if (!r || (!r.positions && !r.stones)) return null;
  setup(ramp);
  const out = new THREE.Group(); out.name = 'rock'; out.matrixAutoUpdate = false;
  const [gr, gg, gb] = r.grass;
  if (r.positions) {
    const g = new THREE.BufferGeometry(), n = r.positions.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(r.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(r.normals, 3));
    g.setAttribute('shade', new THREE.BufferAttribute(r.shade, 2));
    const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = gr; col[i * 3 + 1] = gg; col[i * 3 + 2] = gb; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(r.index, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = 'rockSkin';
    m.position.set(r.x0, 0, r.z0); m.updateMatrix(); m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = true;
    out.add(m);
  }
  if (r.stones && r.stones.length) {
    const S = r.stones, mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(gr, gg, gb);
    shapes.forEach((shape, k) => {
      const mine = []; for (let i = 0; i < S.length; i += 6) if (S[i + 5] === k) mine.push(i);
      if (!mine.length) return;
      const im = new THREE.InstancedMesh(shape, stoneMat, mine.length); im.name = 'boulders';
      mine.forEach((i, j) => { q.setFromAxisAngle(up, S[i + 4]); const s = S[i + 3]; mtx.compose(new THREE.Vector3(S[i], S[i + 1], S[i + 2]), q, new THREE.Vector3(s, s, s)); im.setMatrixAt(j, mtx); im.setColorAt(j, c); });
      im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.matrixAutoUpdate = false;
      out.add(im);
    });
  }
  return out;
}
