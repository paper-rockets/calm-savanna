// Rainy weather: a grey, softer sky and falling rain streaks that follow the camera.
import * as THREE from 'three';

const _a = new THREE.Color(), _b = new THREE.Color();
const toward = (hex, grey, k) => '#' + _a.set(hex).lerp(_b.set(grey), k).getHexString();

// turn a time-of-day setting into its rainy version (same hour, overcast)
export function rainyTime(t) {
  const o = { ...t };
  for (const k of ['sky', 'top', 'bot', 'fog', 'cloud']) o[k] = toward(t[k], t.stars > 0.5 ? '#2a3040' : '#9aa4ae', 0.6);
  o.sun = toward(t.sun, '#d8dde2', 0.5);
  o.sunI = t.sunI * 0.4;
  o.hemiI = t.hemiI * 1.05;
  o.env = t.env * 0.7;
  o.rays = 0;
  o.stars = 0;
  o.glow = Math.max(t.glow, 0.35);     // lamps and windows on a dull day
  return o;
}

const VS = `uniform float uTime; uniform vec3 uCenter; uniform float uBox; attribute float aSeed; attribute float aEnd; varying float vDistance;
void main(){
  vec3 p = position;
  float h = uBox * 0.8;
  float y = mod(p.y - uTime * 38.0 * (0.8 + aSeed * 0.4), h);
  vec3 w = vec3(uCenter.x + mod(p.x - uCenter.x + uBox, uBox * 2.0) - uBox, uCenter.y - h * 0.5 + y + aEnd * 1.1, uCenter.z + mod(p.z - uCenter.z + uBox, uBox * 2.0) - uBox);
  w.x += aEnd * 0.09;
  w.x -= (y - h * 0.5) * 0.08;   // a little slant, as if there is wind
  vDistance=length(w-cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FS = `uniform vec3 uColor; uniform float uLight; varying float vDistance;
void main(){
  float fade=1.0-smoothstep(65.0,130.0,vDistance);
  gl_FragColor = vec4(uColor*uLight,0.42*fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeRain(count = 5000) {
  const box = 120;
  const pos = new Float32Array(count * 6), seed = new Float32Array(count * 2), end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() * 2 - 1) * box, y = Math.random() * box, z = (Math.random() * 2 - 1) * box, s = Math.random();
    pos.set([x, y, z, x, y, z], i * 6);   // both ends share a spot; aEnd lifts the top end in the shader
    seed[i * 2] = seed[i * 2 + 1] = s; end[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: box }, uColor: { value: new THREE.Color('#dfe6ee') }, uLight: { value: 1 } },
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
  });
  const lines = new THREE.LineSegments(g, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  return {
    lines,
    setCount(n) { g.setDrawRange(0, Math.max(0,Math.min(count,Math.floor(n))) * 2); },
    setDay(t) {
      // Weather can suppress stars; use the hour to keep rain subdued at night.
      const night=Number.isFinite(t.h)?Math.max(1-THREE.MathUtils.smoothstep(t.h,5,8),THREE.MathUtils.smoothstep(t.h,19,22)):(t.stars??0);
      mat.uniforms.uLight.value=0.22+0.78*(1-night);
    },
    dispose() { lines.removeFromParent(); g.dispose(); mat.dispose(); },
    update(time, center) { mat.uniforms.uTime.value = time; mat.uniforms.uCenter.value.copy(center); },
  };
}
