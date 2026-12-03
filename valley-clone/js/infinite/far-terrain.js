// The whole continent remains 3D at every zoom level. Detailed chunks replace
// this coarse terrain locally; there is no atlas texture or name overlay.
import * as THREE from 'three';
import { toonGradient } from '../toon.js';
import { CHUNK } from './chunks-data.js';

const MASK_N = 128, MASK_HALF = 64;

export class FarTerrain {
  constructor(scene) {
    this.scene = scene; this.ver = 0; this.mesh = null; this.worker = null;
    this.maskData = new Uint8Array(MASK_N * MASK_N);
    this.mask = new THREE.DataTexture(this.maskData, MASK_N, MASK_N, THREE.RedFormat, THREE.UnsignedByteType);
    this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter;
    this.mask.needsUpdate = true;
    this.mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
    const uniforms = { uMask: { value: this.mask }, uMaskRect: { value: new THREE.Vector4(-MASK_HALF * CHUNK, -MASK_HALF * CHUNK, 1 / (MASK_N * CHUNK), 1 / (MASK_N * CHUNK)) } };
    this.mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFarW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarW = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFarW;\nuniform sampler2D uMask;\nuniform vec4 uMaskRect;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(uMask, (vFarW.xz - uMaskRect.xy) * uMaskRect.zw).r > 0.5) discard;');
    };
    this.mat.customProgramCacheKey = () => 'homeland-far-terrain-3d-v1';
  }
  start(land) {
    this.ver++;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
    if (land.mode !== 'homeland' || !land.t0) return;
    if (!this.worker) {
      this.worker = new Worker(new URL('./far-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.ver !== this.ver) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(data.far.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(data.far.nor, 3));
        g.setAttribute('color', new THREE.BufferAttribute(data.far.col, 3));
        g.setIndex(new THREE.BufferAttribute(data.far.idx, 1));
        g.computeBoundingSphere();
        this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'far_land';
        this.mesh.matrixAutoUpdate = false; this.scene.add(this.mesh);
      };
    }
    this.worker.postMessage({ type: 'make', ver: this.ver, seed: land.seed, continentData: land.t0, stamps: land.stamps.map(({ id, x, z, E, H, n, t }) => ({ id, x, z, E, H, n, t })) });
  }
  setMask(chunks) {
    this.maskData.fill(0);
    for (const c of chunks.values()) {
      const i = c.cx + MASK_HALF, j = c.cz + MASK_HALF;
      if (i >= 0 && j >= 0 && i < MASK_N && j < MASK_N) this.maskData[j * MASK_N + i] = 255;
    }
    this.mask.needsUpdate = true;
  }
}
