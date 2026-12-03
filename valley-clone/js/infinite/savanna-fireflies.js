import * as THREE from 'three';
import { SEA_LEVEL } from './world-config.js';

const COUNT = 144;
const RADIUS = 110;
const REFRESH_DISTANCE = 48;

export function createSavannaFireflies(scene) {
  const position = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const motion = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('aMotion', motion);

  const uniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uPixelRatio: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aMotion;
      uniform float uTime, uPixelRatio;
      varying float vGlow;
      varying float vTint;
      void main() {
        float phase = aMotion.x;
        float drift = uTime * 0.53 + phase;
        vec3 p = position + vec3(cos(drift) * 0.48, sin(drift * 0.9) * 0.22, sin(drift) * 0.53);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float distanceToEye = length(view.xyz);
        float pulse = 0.5 + 0.5 * sin(uTime * aMotion.y + phase);
        float rangeFade = smoothstep(3.0, 11.0, distanceToEye)
          * (1.0 - smoothstep(65.0, 118.0, distanceToEye));
        vGlow = (0.035 + 0.965 * pow(pulse, 12.0)) * rangeFade;
        vTint = aMotion.z;
        gl_PointSize = clamp(3.0 + 47.0 / max(distanceToEye, 1.0), 3.0, 8.0) * uPixelRatio;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying float vGlow;
      varying float vTint;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float core = 1.0 - smoothstep(0.0, 0.38, r);
        float glow = 1.0 - smoothstep(0.02, 0.90, r);
        vec3 warm = mix(vec3(1.0, 0.59, 0.18), vec3(0.86, 1.0, 0.42), vTint);
        gl_FragColor = vec4(warm, (core * 0.87 + glow * 0.13) * vGlow * uNight);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'savanna_fireflies';
  points.visible = false;
  points.frustumCulled = false; // The attributes hold world coordinates and change with the local patch.
  points.renderOrder = 10;
  scene.add(points);

  let lastLand;
  let patchX = Infinity;
  let patchZ = Infinity;

  // Deterministic patches keep the opening composition on reload and stay still when the camera turns.
  function plantPatch(land, x, z) {
    lastLand = land;
    patchX = Math.round(x / REFRESH_DISTANCE) * REFRESH_DISTANCE;
    patchZ = Math.round(z / REFRESH_DISTANCE) * REFRESH_DISTANCE;
    let state = (Math.imul(patchX, 12289) ^ Math.imul(patchZ, 51787) ^ 739391) || 1;
    const random = () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
    let draws = 0;
    for (let i = 0; i < COUNT; i++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * RADIUS;
      const px = patchX + Math.cos(angle) * radius;
      const pz = patchZ + Math.sin(angle) * radius;
      const ground = land.height(px, pz);
      if (!(ground > SEA_LEVEL + 0.55)) continue;
      position.setXYZ(draws, px, ground + 0.65 + random() * 1.65, pz);
      motion.setXYZ(draws, random() * Math.PI * 2, 0.65 + random() * 0.85, random() * 0.65);
      draws++;
    }
    position.needsUpdate = true;
    motion.needsUpdate = true;
    geometry.setDrawRange(0, draws);
  }

  return {
    points,
    update(camera, land, night, dt, pixelRatio = 1) {
      points.visible = Boolean(land && night > 0.7);
      if (!points.visible) return;
      const { x, y, z } = camera.position;
      if (y - Math.max(land.height(x, z), SEA_LEVEL) > 125) {
        points.visible = false;
        return;
      }
      if (lastLand !== land || Math.hypot(x - patchX, z - patchZ) > REFRESH_DISTANCE) plantPatch(land, x, z);
      uniforms.uTime.value += dt;
      uniforms.uNight.value = THREE.MathUtils.smoothstep(night, 0.7, 1);
      uniforms.uPixelRatio.value = pixelRatio;
    },
    dispose() {
      scene.remove(points);
      geometry.dispose();
      material.dispose();
    },
  };
}
