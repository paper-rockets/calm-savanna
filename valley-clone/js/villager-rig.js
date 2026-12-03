// Our procedural villager rig: merged, palette-coloured geometry and independent
// instanced poses. The original Group/pivot builder remains the source of truth.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const SLOT = { skin: 1, hair: 2, shirt: 3, lower: 4, shoes: 5, hat: 6, accent: 7, item: 8 };
const OUTLINE_WIDTH = 0.0028;
const IDENTITY = new THREE.Matrix4();
const triangles = g => g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
const smoothstep = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

// Optional smoothing welds positions only for the normal calculation. Actual
// vertex/colour seams and caller geometry remain intact. Preserve supplied
// normals by default; builders may request userData.normalMode='smooth'/'flat'.
function smoothNormals(geometry) {
  const p = geometry.attributes.position, normals = new Float32Array(p.count * 3);
  const sums = new Map(), keys = new Array(p.count), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const key = Math.round(p.getX(i) * 1e5) + ',' + Math.round(p.getY(i) * 1e5) + ',' + Math.round(p.getZ(i) * 1e5);
    keys[i] = key; if (!sums.has(key)) sums.set(key, new THREE.Vector3());
  }
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    b.sub(a); c.sub(a); b.cross(c);
    for (let k = 0; k < 3; k++) sums.get(keys[i + k]).add(b);
  }
  for (const normal of sums.values()) normal.normalize();
  for (let i = 0; i < p.count; i++) sums.get(keys[i]).toArray(normals, i * 3);
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

// aJoints contains primary/secondary bone IDs. aWeight is the primary weight;
// a skinBand fades to skinTo at its low Y end, in the primary bone's bind space.
export function bakeRig(root, outline = false) {
  root.updateMatrixWorld(true);
  const bones = [];
  root.traverse(o => { if (o !== root && o.userData.kind) bones.push(o); });
  const boneIndex = new Map(bones.map((b, i) => [b, i + 1]));
  const boneName = new Map(bones.map((b, i) => [b.userData.kind, i + 1]));
  const rootInverse = root.matrixWorld.clone().invert();
  const bindMatrices = [new THREE.Matrix4(), ...bones.map(b => rootInverse.clone().multiply(b.matrixWorld))];
  const bindInverses = bindMatrices.map(m => m.clone().invert());
  const nearest = o => { for (let p = o; p && p !== root; p = p.parent) if (boneIndex.has(p)) return p; return null; };
  const pivots = bones.map(b => {
    const parentBone = nearest(b.parent), parent = parentBone ? boneIndex.get(parentBone) - 1 : -1;
    const local = (parentBone ? parentBone.matrixWorld.clone().invert() : rootInverse.clone()).multiply(b.matrixWorld);
    return { pos: new THREE.Vector3().setFromMatrixPosition(local), axis: b.userData.axis, kind: b.userData.kind, parent };
  });
  const bodyParts = [], lineParts = [], vertex = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const primaryBone = nearest(o.parent), primary = primaryBone ? boneIndex.get(primaryBone) : 0;
    const secondary = o.userData.skinTo ? boneName.get(o.userData.skinTo) : primary;
    if (secondary == null) throw new Error('Unknown villager skinTo joint: ' + o.userData.skinTo);
    const band = o.userData.skinBand;
    if (band && (!Number.isFinite(band[0]) || !Number.isFinite(band[1]) || band[1] <= band[0])) {
      throw new Error('Villager skinBand must contain increasing finite Y limits');
    }
    let g = o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(rootInverse.clone().multiply(o.matrixWorld));
    if (g.index) { const old = g; g = old.toNonIndexed(); old.dispose(); }
    g.clearGroups();
    if (o.userData.normalMode === 'flat') g.computeVertexNormals();
    else if (o.userData.normalMode === 'smooth') smoothNormals(g);
    const n = g.attributes.position.count, shade = g.attributes.color;
    const colours = new Float32Array(n * 3), slots = new Float32Array(n);
    const joints = new Float32Array(n * 2), weights = new Float32Array(n);
    const fixed = typeof o.userData.col === 'number';
    const colour = new THREE.Color(fixed ? o.userData.col : 0xffffff), slot = fixed ? 0 : (SLOT[o.userData.col] || 0);
    for (let i = 0; i < n; i++) {
      colours[i * 3] = colour.r * (shade ? shade.getX(i) : 1);
      colours[i * 3 + 1] = colour.g * (shade ? shade.getY(i) : 1);
      colours[i * 3 + 2] = colour.b * (shade ? shade.getZ(i) : 1); slots[i] = slot;
      joints[i * 2] = primary; joints[i * 2 + 1] = secondary;
      weights[i] = band ? smoothstep((vertex.fromBufferAttribute(g.attributes.position, i).applyMatrix4(bindInverses[primary]).y - band[0]) / (band[1] - band[0])) : 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slots, 1));
    g.setAttribute('aJoints', new THREE.BufferAttribute(joints, 2));
    g.setAttribute('aWeight', new THREE.BufferAttribute(weights, 1));
    bodyParts.push(g);
    if (outline && o.userData.line !== false) {
      let shell = g.clone(); shell.deleteAttribute('color'); shell.deleteAttribute('aSlot'); shell.deleteAttribute('normal');
      const old = shell; shell = mergeVertices(old, 1e-5); old.dispose(); shell.computeVertexNormals();
      const p = shell.attributes.position, normal = shell.attributes.normal;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + normal.getX(i) * OUTLINE_WIDTH, p.getY(i) + normal.getY(i) * OUTLINE_WIDTH, p.getZ(i) + normal.getZ(i) * OUTLINE_WIDTH);
      if (shell.index) { const indexed = shell; shell = indexed.toNonIndexed(); indexed.dispose(); }
      shell.clearGroups(); lineParts.push(shell);
    }
  });
  const merge = parts => {
    if (!parts.length) return new THREE.BufferGeometry();
    const g = mergeGeometries(parts, false);
    parts.forEach(p => p.dispose());
    if (!g) throw new Error('Could not merge villager rig geometry');
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  };
  const body = merge(bodyParts), shell = outline && lineParts.length ? merge(lineParts) : null;
  return { rig: true, parts: [body], lines: shell ? [shell] : null, pivots, bindInverses, scale: root.userData.scale || 1, tris: triangles(body), lineTris: shell ? triangles(shell) : 0 };
}

const RIG_GLSL = `
attribute vec2 aJoints;
attribute float aWeight;
attribute float iRig;
uniform sampler2D uVillagerRig;
uniform vec2 uVillagerRigSize;
mat4 villagerJoint(float joint) {
  float x = joint * 4.0;
  float y = (iRig + 0.5) / uVillagerRigSize.y;
  return mat4(
    texture2D(uVillagerRig, vec2((x + 0.5) / uVillagerRigSize.x, y)),
    texture2D(uVillagerRig, vec2((x + 1.5) / uVillagerRigSize.x, y)),
    texture2D(uVillagerRig, vec2((x + 2.5) / uVillagerRigSize.x, y)),
    texture2D(uVillagerRig, vec2((x + 3.5) / uVillagerRigSize.x, y))
  );
}
`;

function riggedMaterial(source, rig, preserveHook = true, softDiffuse = false) {
  // Pilot villagers use broad, continuous diffuse light; retain the palette
  // hook while avoiding the cel bands and hard specular of the legacy shader.
  const material = softDiffuse ? new THREE.MeshStandardMaterial({
    color: source.color, vertexColors: true, roughness: 0.95, metalness: 0,
    side: source.side, opacity: source.opacity, transparent: source.transparent,
    depthTest: source.depthTest, depthWrite: source.depthWrite,
    fog: source.fog, toneMapped: source.toneMapped,
  }) : source.clone();
  const originalHook = source.onBeforeCompile;
  const originalKey = source.customProgramCacheKey.call(source);
  material.onBeforeCompile = shader => {
    if (preserveHook) originalHook.call(material, shader);
    shader.uniforms.uVillagerRig = { value: rig.texture };
    shader.uniforms.uVillagerRigSize = { value: rig.size };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + RIG_GLSL)
      .replace(/void\s+main\s*\(\s*\)\s*\{/, 'void main() {\nmat4 villagerSkin = villagerJoint(aJoints.x) * aWeight + villagerJoint(aJoints.y) * (1.0 - aWeight);')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(villagerSkin) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (villagerSkin * vec4(transformed, 1.0)).xyz;');
  };
  material.customProgramCacheKey = () => 'villager-merged-rig-v2|' + material.type + '|' + originalKey;
  return material;
}

// Batch owns cloned geometry, its instance attributes, rig texture and materials.
// It does not own kit geometry, source materials, or the source palette texture.
export function createRigBatch(kit, bodyMat, lineMat, capacity, addColourSlots) {
  if (!kit.rig || !kit.bindInverses?.length) throw new Error('Expected a baked villager rig');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 16384) throw new Error('Invalid villager rig capacity');
  const joints = kit.bindInverses.length, width = joints * 4;
  const data = new Float32Array(capacity * joints * 16);
  for (let i = 0; i < capacity * joints; i++) IDENTITY.toArray(data, i * 16);
  const texture = new THREE.DataTexture(data, width, capacity, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter; texture.generateMipmaps = false;
  texture.needsUpdate = true;
  const rig = { texture, data, size: new THREE.Vector2(width, capacity), joints, capacity, disposed: false, dirty: false, inverseBase: new THREE.Matrix4(), matrix: new THREE.Matrix4(), materials: [], stats: { capacity, joints, poseBytes: data.byteLength, bodyTriangles: kit.tris, lineTriangles: kit.lineTris || 0, draws: kit.lines?.[0] ? 2 : 1 } };
  const bodyMaterial = riggedMaterial(bodyMat, rig, true, true), lineMaterial = kit.lines?.[0] ? riggedMaterial(lineMat, rig) : null;
  const depthSource = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const distanceSource = new THREE.MeshDistanceMaterial();
  const depthMaterial = riggedMaterial(depthSource, rig, false), distanceMaterial = riggedMaterial(distanceSource, rig, false);
  depthSource.dispose(); distanceSource.dispose();
  rig.materials.push(bodyMaterial, depthMaterial, distanceMaterial); if (lineMaterial) rig.materials.push(lineMaterial);
  const makeMesh = (source, material, body) => {
    const geometry = source.clone();
    geometry.setAttribute('iRig', new THREE.InstancedBufferAttribute(Float32Array.from({ length: capacity }, (_, i) => i), 1));
    if (body) addColourSlots(geometry, capacity);
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.userData.villagerRig = rig.stats;
    if (body) { mesh.customDepthMaterial = depthMaterial; mesh.customDistanceMaterial = distanceMaterial; }
    return mesh;
  };
  const batch = { body: [makeMesh(kit.parts[0], bodyMaterial, true)], line: lineMaterial ? [makeMesh(kit.lines[0], lineMaterial, false)] : [], rig };
  batch.dispose = () => disposeRigBatch(batch);
  return batch;
}

// boneMatrices are WORLD pose matrices in kit.pivots order, excluding root.
// Strip base so the shader can apply the ordinary instanceMatrix exactly once.
// Frame callers reset mesh.count to zero before writing visible instances.
export function writeRigPose(batch, index, kit, base, boneMatrices, colours, setColours) {
  const rig = batch.rig;
  if (rig.disposed) throw new Error('Villager rig batch was disposed');
  if (!Number.isInteger(index) || index < 0 || index >= rig.capacity) throw new Error('Villager rig instance index is out of range');
  if (boneMatrices.length < kit.pivots.length) throw new Error('Missing villager joint pose matrices');
  if (kit.bindInverses.length !== rig.joints) throw new Error('Villager pose and batch rigs differ');
  const determinant = base.determinant();
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) throw new Error('Villager instance transform is singular');
  rig.inverseBase.copy(base).invert(); rig.dirty = true;
  const row = index * rig.joints * 16;
  IDENTITY.toArray(rig.data, row);
  for (let j = 1; j < rig.joints; j++) {
    rig.matrix.multiplyMatrices(rig.inverseBase, boneMatrices[j - 1]).multiply(kit.bindInverses[j]);
    const e = rig.matrix.elements, offset = row + j * 16;
    for (let k = 0; k < 16; k++) {
      if (!Number.isFinite(e[k])) throw new Error('Non-finite villager joint transform');
      rig.data[offset + k] = e[k];
    }
  }
  const body = batch.body[0];
  setColours(body.geometry, index, colours); body.setMatrixAt(index, base); body.count = Math.max(body.count, index + 1);
  for (const line of batch.line) { line.setMatrixAt(index, base); line.count = Math.max(line.count, index + 1); }
}

export function touchRigBatch(batch) {
  if (batch.rig.disposed) return;
  if (batch.rig.dirty) { batch.rig.texture.needsUpdate = true; batch.rig.dirty = false; }
  for (let i = 0; i < batch.body.length + batch.line.length; i++) {
    const mesh = i < batch.body.length ? batch.body[i] : batch.line[i - batch.body.length];
    mesh.visible = mesh.count > 0; if (!mesh.visible) continue;
    mesh.instanceMatrix.needsUpdate = true;
    const g = mesh.geometry;
    if (g.attributes.iColA) { g.attributes.iColA.needsUpdate = true; g.attributes.iColB.needsUpdate = true; }
  }
}

export function disposeRigBatch(batch) {
  const rig = batch.rig; if (rig.disposed) return; rig.disposed = true;
  for (const mesh of [...batch.body, ...batch.line]) { mesh.removeFromParent(); mesh.dispose(); mesh.geometry.dispose(); }
  rig.texture.dispose(); rig.materials.forEach(m => m.dispose());
}

