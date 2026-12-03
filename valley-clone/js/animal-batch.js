// Merged rigid-joint instances: one draw per animal kind and level, including the fine ink silhouette.
// The old bake() parts/pivots contract remains intact; joints keep the existing walk and grazing motion.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const IDENTITY = new THREE.Matrix4();
function checkMatrix(m, label) {
  if (!m || !m.elements || m.elements.length !== 16 || m.elements.some(v => !Number.isFinite(v)))
    throw new Error('Animal batch: invalid ' + label + ' matrix');
}
function bindJoints(kit) {
  return kit.pivots.map((p, j) => {
    if (p.parent >= j) throw new Error('Animal batch: joint parent must precede its child');
    return null;
  }).map(() => new THREE.Matrix4());
}

// jointMatrices[j] is the root-relative transform of kit.pivots[j]; baseMatrix is the animal/world transform.
// flush() works without a renderer; onBeforeRender reads the current viewport for a constant CSS-pixel line.
export function createAnimalBatch(kit, materialFactory, capacity, { outline = false, outlinePixels = 0.8 } = {}) {
  if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Animal batch: capacity must be positive');
  if (kit.parts.length !== kit.pivots.length + 1) throw new Error('Animal batch: parts and joints disagree');
  const jointCount = kit.parts.length, width = jointCount * 4, data = new Float32Array(width * capacity * 4);
  const texture = new THREE.DataTexture(data, width, capacity, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter; texture.generateMipmaps = false;
  const uniforms = {
    uAnimalJoints: { value: texture },
    uAnimalJointSize: { value: new THREE.Vector2(width, capacity) },
    uAnimalViewport: { value: new THREE.Vector2(1, 1) },
    uAnimalInkWidth: { value: outlinePixels },
    uAnimalInk: { value: new THREE.Color(0x45372f) }
  };
  const joints = bindJoints(kit), bounds = new THREE.Box3(), box = new THREE.Box3(), tm = new THREE.Matrix4();
  kit.pivots.forEach((p, j) => joints[j].multiplyMatrices(p.parent < 0 ? IDENTITY : joints[p.parent], tm.makeTranslation(p.pos.x, p.pos.y, p.pos.z)));
  const pieces = []; let bodyTriangles = 0;
  kit.parts.forEach((source, j) => {
    if (!source || !source.attributes.position) throw new Error('Animal batch: empty part ' + j);
    let g = source.clone(); if (g.index) g = g.toNonIndexed(); g.clearGroups();
    g.deleteAttribute('iTint'); g.deleteAttribute('iSlot');
    const n = g.attributes.position.count;
    g.setAttribute('aJoint', new THREE.Float32BufferAttribute(new Float32Array(n).fill(j), 1));
    g.setAttribute('aShell', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    g.computeBoundingBox(); box.copy(g.boundingBox).applyMatrix4(j ? joints[j - 1] : IDENTITY); bounds.union(box);
    bodyTriangles += n / 3; pieces.push(g);
    if (outline) {
      // Original smooth normals are expanded in screen space, so thin legs and broad bodies share one ink width.
      const shell = g.clone(); shell.setAttribute('aShell', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
      pieces.push(shell);
    }
  });
  const geometry = mergeGeometries(pieces); pieces.forEach(g => g.dispose());
  if (!geometry) throw new Error('Animal batch: incompatible geometry attributes');
  geometry.boundingBox = bounds.clone(); geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  geometry.setAttribute('iSlot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: capacity }, (_, i) => i), 1));
  const tint = new Float32Array(capacity * 2); for (let i = 0; i < capacity; i++) tint[i * 2 + 1] = 1;
  geometry.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 2));

  const declarations = `
    attribute float aJoint; attribute float aShell; attribute float iSlot;
    varying float vAnimalShell;
    uniform sampler2D uAnimalJoints; uniform vec2 uAnimalJointSize;
    mat4 animalJoint(float joint) {
      float x = joint * 4.0; float y = (iSlot + 0.5) / uAnimalJointSize.y;
      return mat4(texture2D(uAnimalJoints,vec2((x+0.5)/uAnimalJointSize.x,y)),
                  texture2D(uAnimalJoints,vec2((x+1.5)/uAnimalJointSize.x,y)),
                  texture2D(uAnimalJoints,vec2((x+2.5)/uAnimalJointSize.x,y)),
                  texture2D(uAnimalJoints,vec2((x+3.5)/uAnimalJointSize.x,y)));
    }`;
  const deform = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + declarations)
      .replace('void main() {', 'void main() {\nmat4 animalJointMatrix=animalJoint(aJoint);vAnimalShell=aShell;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=mat3(animalJointMatrix)*objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=(animalJointMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAnimalShell;');
  };
  const material = materialFactory(), oldCompile = material.onBeforeCompile;
  material.side = THREE.DoubleSide; material.shadowSide = THREE.DoubleSide;
  material.onBeforeCompile = (shader, renderer) => {
    if (oldCompile) oldCompile.call(material, shader, renderer);
    deform(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uAnimalViewport;uniform float uAnimalInkWidth;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        if(aShell>0.5){
          vec4 tip=projectionMatrix*vec4(mvPosition.xyz+normalize(transformedNormal),1.0);
          vec2 direction=tip.xy/tip.w-gl_Position.xy/gl_Position.w;
          float edgeLength=length(direction);
          if(edgeLength>0.00001)gl_Position.xy+=direction/edgeLength*(2.0*uAnimalInkWidth/uAnimalViewport)*gl_Position.w;
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAnimalInk;')
      .replace('void main() {', 'void main() {\nif((vAnimalShell>0.5&&gl_FrontFacing)||(vAnimalShell<0.5&&!gl_FrontFacing))discard;')
      .replace('#include <opaque_fragment>', 'if(vAnimalShell>0.5)outgoingLight=uAnimalInk;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'animal-rigid-batch-ink-v1';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = shader => {
    deform(shader);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'void main() {\nif(vAnimalShell>0.5)discard;');
  };
  depth.customProgramCacheKey = () => 'animal-rigid-batch-depth-v1';
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'animal-batch'; mesh.userData.animalBatch = true; mesh.frustumCulled = false; mesh.count = 0; mesh.customDepthMaterial = depth;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); geometry.attributes.iTint.setUsage(THREE.DynamicDrawUsage);
  const viewport = new THREE.Vector4();
  mesh.onBeforeRender = renderer => {
    renderer.getViewport(viewport); uniforms.uAnimalViewport.value.set(Math.max(1, viewport.z), Math.max(1, viewport.w));
  };
  let dirty = false;
  return {
    mesh, capacity, bounds, bodyTriangles, outlineTriangles: outline ? bodyTriangles : 0,
    triangles: bodyTriangles * (outline ? 2 : 1),
    reset() { mesh.count = 0; mesh.visible = false; dirty = false; },
    put(baseMatrix, jointMatrices = joints, instanceTint = [0, 1]) {
      if (mesh.count >= capacity) throw new Error('Animal batch: instance capacity exceeded');
      if (jointMatrices.length < kit.pivots.length) throw new Error('Animal batch: missing joint matrices');
      checkMatrix(baseMatrix, 'base');
      if (!Number.isFinite(instanceTint[0]) || !Number.isFinite(instanceTint[1])) throw new Error('Animal batch: invalid tint');
      const slot = mesh.count; mesh.setMatrixAt(slot, baseMatrix);
      for (let j = 0; j < jointCount; j++) {
        const m = j ? jointMatrices[j - 1] : IDENTITY; checkMatrix(m, 'joint ' + j);
        data.set(m.elements, (slot * width + j * 4) * 4);
      }
      tint[slot * 2] = instanceTint[0]; tint[slot * 2 + 1] = instanceTint[1]; mesh.count++; dirty = true;
    },
    flush() {
      mesh.visible = mesh.count > 0; if (!dirty) return;
      mesh.instanceMatrix.needsUpdate = true; geometry.attributes.iTint.needsUpdate = true; texture.needsUpdate = true;
      mesh.boundingBox = null; mesh.computeBoundingBox(); dirty = false;
    },
    dispose() { mesh.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); texture.dispose(); }
  };
}

