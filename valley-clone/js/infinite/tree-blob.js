import * as THREE from 'three';
import { TREE_SHAPES } from './tree-data.js';
import { PACK_BY_KIND } from '../savanna-tree-data.js';

// Cheap "baked" tree shadows: one soft dark patch on the ground under every near tree, slid away from the sun.
// One draw call per ground piece, no shadow map, so it costs next to nothing on the phone. The real tree shadows
// (tree-shadows.js) stay on top where the shadow map reaches; this is what you see everywhere else, fading out by 'far'.
export const blobUniforms = {
  uCam: { value: new THREE.Vector3() },
  uFar: { value: 160 },
  uOff: { value: new THREE.Vector2(0.5, 0.5) },     // slide of the patch, in tree sizes, away from the sun
  uStrength: { value: 0.42 },
  uTint: { value: new THREE.Vector3(0.015, 0.03, 0.02) },
};
const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const material = new THREE.ShaderMaterial({
  uniforms: blobUniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false,
  vertexShader: `
    uniform vec3 uCam; uniform float uFar; uniform vec2 uOff;
    varying vec2 vP; varying float vFade;
    void main(){
      mat4 M = modelMatrix * instanceMatrix;
      vec3 root = (M * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float s = length(M[0].xyz);
      vec3 p = root + vec3(uOff.x, 0.0, uOff.y) * s * 1.6 + vec3(position.x, 0.0, position.z) * s * 2.4;
      p.y += 0.2 + 0.25 * s;                       // a little above the roots so slopes do not swallow it
      vP = position.xz;
      vFade = 1.0 - smoothstep(uFar * 0.55, uFar, distance(root, uCam));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `
    uniform float uStrength; uniform vec3 uTint; varying vec2 vP; varying float vFade;
    void main(){
      float a = (1.0 - smoothstep(0.15, 1.0, length(vP))) * uStrength * vFade;
      if (a < 0.004) discard;
      gl_FragColor = vec4(uTint, a);
    }`,
});

// trees = the near full-density list from the chunk worker ({k, m (16 floats per tree), c})
export function treeBlobGroup(trees, sphere) {
  const group = new THREE.Group(); group.name = 'tree_blobs';
  for (const t of trees || []) {
    const kind = t.k >> 1;
    if (t.k >= TREE_SHAPES || kind === 10 || PACK_BY_KIND[kind]?.small) continue;   // not rocks or ground plants
    const count = t.c.length / 3; if (!count) continue;
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(t.m, 16);
    mesh.boundingSphere = sphere.clone(); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = 2;
    group.add(mesh);
  }
  return group.children.length ? group : null;
}

export function setBlobCamera(cam, far) { blobUniforms.uCam.value.copy(cam); blobUniforms.uFar.value = far; }
export function setBlobSun(dir) {                       // dir = unit vector towards the sun
  const k = 1 / Math.max(dir.y, 0.3);
  blobUniforms.uOff.value.set(-dir.x * k, -dir.z * k).clampLength(0, 2.2);
}
