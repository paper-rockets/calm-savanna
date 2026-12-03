// Test views for OUR clipmap ground (owner 2026-11-15 terrain audit). Open the clone with &gdebug=<mode>:
//   flat   plain grey ground lit by a fixed sun, no paint (judge the shape only)
//   height greyscale height, black = sea level, white = 700 m
//   slope  steepness of each triangle: green < 27 deg, yellow < 45, orange < 63, red < 76, magenta above
//   lod    each ring of the mesh in its own colour (4 m, 8 m, 16 m, 32 m, 64 m, 128 m, 256 m spacing)
//   wire   the ring colours with every triangle edge drawn
// From the console: __groundDebug('slope'), __groundDebug('off').
// Each triangle is shaded by its own face (screen derivatives), so these views show the real mesh, not the
// smoothed shading the normal ground uses.
import * as THREE from 'three';

const RING = ['#e6194b', '#f58231', '#ffe119', '#3cb44b', '#42d4f4', '#4363d8', '#911eb4'];
const MODES = { flat: 0, height: 1, slope: 2, lod: 3, wire: 3 };

function makeMaterial(mode, ring) {
  return new THREE.ShaderMaterial({
    wireframe: false,
    uniforms: { uMode: { value: MODES[mode] }, uRing: { value: new THREE.Color(RING[ring % RING.length]) } },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform int uMode; uniform vec3 uRing; varying vec3 vW;
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        if (n.y < 0.0) n = -n;
        float sun = 0.35 + 0.65 * max(dot(n, normalize(vec3(0.5, 0.8, 0.3))), 0.0);
        vec3 c;
        if (uMode == 0) c = vec3(0.72) * sun;
        else if (uMode == 1) c = vec3(clamp(vW.y / 700.0, 0.0, 1.0));
        else if (uMode == 2) {
          float a = degrees(acos(clamp(n.y, -1.0, 1.0)));
          c = a < 27.0 ? vec3(0.25, 0.7, 0.3) : a < 45.0 ? vec3(0.95, 0.85, 0.2) : a < 63.0 ? vec3(0.95, 0.5, 0.1) : a < 76.0 ? vec3(0.85, 0.1, 0.1) : vec3(0.9, 0.1, 0.9);
          c *= 0.55 + 0.45 * sun;
        } else c = uRing * sun;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

export function groundDebug(group, mode) {
  const meshes = [];
  group.traverse((o) => { if (o.isMesh && o.parent === group) meshes.push(o); });
  for (const [i, m] of meshes.entries()) {
    if (!m.userData.realMaterial) m.userData.realMaterial = m.material;
    m.children.filter((c) => c.userData.debugWire).forEach((c) => m.remove(c));
    if (!mode || mode === 'off' || !(mode in MODES)) { m.material = m.userData.realMaterial; continue; }
    m.material = makeMaterial(mode, i);
    if (mode === 'wire') {
      const w = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x111111, wireframe: true, transparent: true, opacity: 0.55 }));
      w.userData.debugWire = true; w.renderOrder = 2; m.add(w);
    }
  }
  return meshes.length;
}
