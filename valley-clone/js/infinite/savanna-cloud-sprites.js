// Savanna 2 clouds from the owner's own painted cloud sheet (2026-11-16: "dont you see the ref image?"; the 3D cloud meshes came
// out as angular slabs). The sheet (reference/savanna-painted/cloud-sheet.webp) is cut into one see-through picture,
// assets/savanna-clouds/clouds.png, with each cloud's rectangle in clouds.json. Each sky cloud is one flat card that always
// faces you, as in a painting. They drift with the wind, slowly breathe and ripple at the edges so their shapes keep shifting,
// and fade out far away so the wrap round the camera never pops. Cost: one quad (2 triangles) and one draw per cloud.
import * as THREE from 'three';

const vertex = /* glsl */ `
uniform vec2 uSize;        // card width, height in metres
uniform float uBreath;     // slow stretch, 1 = none
varying vec2 vUv;
varying float vDist;
void main() {
  vUv = uv;
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);   // card centre in view space; the card faces the eye
  vec2 off = (uv - vec2(0.5, 0.0)) * uSize * vec2(uBreath, 2.0 - uBreath);   // pivot at the flat bottom
  c.xy += off;
  vDist = length(c.xyz);
  gl_Position = projectionMatrix * c;
}
`;
const fragment = /* glsl */ `
uniform sampler2D uMap;
uniform vec4 uRect;        // cloud's rectangle in the atlas (u0, v0, du, dv)
uniform float uFlip, uTime, uSeed, uFade, uNight, uHazeFar;
uniform vec3 uHaze;
varying vec2 vUv;
varying float vDist;
void main() {
  vec2 p = vUv;
  if (uFlip > 0.5) p.x = 1.0 - p.x;
  // slow ripple: the edges swell and shrink a little, more at the top than at the flat bottom
  float k = smoothstep(0.0, 0.6, p.y);
  p += vec2(sin(p.y * 9.0 + uTime * 0.35 + uSeed) * 0.006, sin(p.x * 13.0 - uTime * 0.27 + uSeed * 1.7) * 0.018 * k);
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
  vec4 t = texture2D(uMap, uRect.xy + p * uRect.zw);
  float a = t.a * uFade;
  if (a < 0.01) discard;
  vec3 col = t.rgb * (1.0 - 0.8 * uNight);
  float haze = (1.0 - exp(-vDist / uHazeFar)) * 0.55;   // far clouds sink a little into the sky haze
  gl_FragColor = vec4(mix(col, uHaze, haze), a);
  #include <colorspace_fragment>
}
`;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * @param options.count clouds round you; options.radius half the side of the square they wrap in (m);
 * options.metresPerPixel card size per sheet pixel; options.base [lo, hi] height of the flat bottoms (m)
 */
export function createSavannaCloudSprites(scene, { count = 36, radius = 10000, metresPerPixel = 6, base = [1200, 3800], seed = 7, url = new URL('../../assets/savanna-clouds/', import.meta.url).href } = {}) {
  const group = new THREE.Group();
  group.name = 'Savanna painted cloud cards';
  scene.add(group);
  const shared = { uTime: { value: 0 }, uNight: { value: 0 }, uHaze: { value: new THREE.Color(0.45, 0.6, 0.85) }, uHazeFar: { value: 30000 }, uMap: { value: null } };
  const geo = new THREE.PlaneGeometry(1, 1);
  const list = [];
  const wind = new THREE.Vector3();
  let ready = false;
  const settings = { count, radius, metresPerPixel, breathe: 1, shift: 1 };

  const build = (atlas, info) => {
    for (const c of list) { group.remove(c.mesh); c.mesh.material.dispose(); }
    list.length = 0;
    const r = rng(seed);
    for (let i = 0; i < settings.count; i++) {
      const s = info.clouds[Math.floor(r() * info.clouds.length)];
      const mat = new THREE.ShaderMaterial({
        vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, fog: false, toneMapped: false,
        uniforms: {
          ...shared,
          uRect: { value: new THREE.Vector4(s.x / info.width, 1 - (s.y + s.h) / info.height, s.w / info.width, s.h / info.height) },
          uSize: { value: new THREE.Vector2(s.w * settings.metresPerPixel, s.h * settings.metresPerPixel) },
          uFlip: { value: r() < 0.5 ? 1 : 0 }, uSeed: { value: r() * 50 }, uFade: { value: 0 }, uBreath: { value: 1 },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;   // the card is moved in the shader; it is only a few draws
      mesh.renderOrder = -1;       // drawn behind the land's see-through things (grass, leaves)
      group.add(mesh);
      list.push({ mesh, home: new THREE.Vector3((r() * 2 - 1) * settings.radius, base[0] + (base[1] - base[0]) * r(), (r() * 2 - 1) * settings.radius), w: s.w * settings.metresPerPixel, phase: r() * 6.28, rate: 0.6 + 0.8 * r() });
    }
    ready = true;
  };
  const tex = new THREE.TextureLoader().load(url + 'clouds.png');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  shared.uMap.value = tex;
  let info = null;
  fetch(url + 'clouds.json').then(r => r.json()).then(j => { info = j; build(tex, info); });

  const rel = new THREE.Vector3();
  return {
    group, settings, uniforms: shared,
    rebuild() { if (info) build(tex, info); },
    setVisible(v) { group.visible = v; },
    /** haze THREE.Color (linear); night 0..1 */
    setLight(haze, night = 0) { if (haze) shared.uHaze.value.copy(haze); shared.uNight.value = night; },
    update(dt, camera, speed = 0) {
      if (!ready) return;
      shared.uTime.value += dt * settings.shift;
      wind.x += speed * dt; wind.z += speed * 0.22 * dt;
      const R = settings.radius, t = shared.uTime.value;
      for (const c of list) {
        // where the cloud is, wrapped into the square round the camera
        rel.set(c.home.x + wind.x - camera.position.x, 0, c.home.z + wind.z - camera.position.z);
        rel.x = ((rel.x + R) % (2 * R) + 2 * R) % (2 * R) - R;
        rel.z = ((rel.z + R) % (2 * R) + 2 * R) % (2 * R) - R;
        c.mesh.position.set(camera.position.x + rel.x, c.home.y, camera.position.z + rel.z);
        const edge = Math.max(Math.abs(rel.x), Math.abs(rel.z));
        const u = c.mesh.material.uniforms;
        u.uFade.value = 1 - THREE.MathUtils.smoothstep(edge, R * 0.72, R * 0.98);
        u.uBreath.value = 1 + 0.05 * settings.breathe * Math.sin(t * 0.09 * c.rate + c.phase);
      }
    },
    /** Soft ground shadows: one ellipse [x, z, rx, rz] per cloud where the sun throws it (same form as painted-cloud-mesh.js). */
    footprints(sunDir, groundY = 20) {
      const out = [];
      if (!ready || !group.visible || !sunDir || sunDir.y < 0.12) return out;
      for (const c of list) {
        const f = c.mesh.material.uniforms.uFade.value;
        if (f < 0.05) continue;
        const k = (c.mesh.position.y - groundY) / sunDir.y * 0.5;
        out.push([c.mesh.position.x - sunDir.x * k, c.mesh.position.z - sunDir.z * k, c.w * 0.4 * f, c.w * 0.25 * f]);
      }
      return out;
    },
    stats: () => ({ clouds: list.length, shown: list.filter(c => c.mesh.material.uniforms.uFade.value > 0.01).length }),
  };
}
