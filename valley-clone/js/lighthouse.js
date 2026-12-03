// Lighthouse lamp: two beams turning round, each with a real spotlight that makes a pool of light
// on the sea (switched off while the beam faces land, so the village is never floodlit),
// and a bright flash when a beam swings past the camera.
// Fades in at dusk and out at dawn (setLevel gets the day cycle's lamp level, 0..1).
import * as THREE from 'three';

const BEAM_LEN = 95, BEAM_R = 6.5, TILT = -0.07, SPEED = 0.7, INTENSITY = 160;
let lightsMade = 0;      // real spotlights are limited, so a big island stays fast

const beamMat = () => new THREE.ShaderMaterial({
  uniforms: { uLevel: { value: 0 }, uColor: { value: new THREE.Color('#fff2c4') } },
  vertexShader: `
    varying float vT; varying vec3 vN; varying vec3 vV;
    void main() {
      vT = clamp(position.x / ${BEAM_LEN.toFixed(1)}, 0.0, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
      vV = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: `
    uniform float uLevel; uniform vec3 uColor;
    varying float vT; varying vec3 vN; varying vec3 vV;
    void main() {
      float along = pow(1.0 - vT, 1.6) * smoothstep(0.0, 0.04, vT);
      float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.4);
      gl_FragColor = vec4(uColor * along * edge * 0.55 * uLevel, 1.0);
    }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
});

function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.18, 'rgba(255,240,190,0.85)');
  gr.addColorStop(0.5, 'rgba(255,220,150,0.18)'); gr.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let flashTex = null;

export function resetLighthouseLights() { lightsMade = 0; }

// sea[i] = how much of direction i (of 32, same angles as the beam) is open sea, 0..1
export function makeLighthouse(pos, startAngle = 0, sea = null) {
  const root = new THREE.Group();
  root.position.copy(pos);
  const spin = new THREE.Group(); spin.rotation.y = startAngle; root.add(spin);
  const mat = beamMat();
  const geo = new THREE.ConeGeometry(BEAM_R, BEAM_LEN, 20, 1, true).translate(0, -BEAM_LEN / 2, 0).rotateZ(Math.PI / 2);
  const lights = [];
  const real = lightsMade < 2; if (real) lightsMade++;
  for (const side of [0, Math.PI]) {
    const arm = new THREE.Group(); arm.rotation.y = side; spin.add(arm);
    const tilt = new THREE.Group(); tilt.rotation.z = TILT; arm.add(tilt);
    tilt.add(new THREE.Mesh(geo, mat));
    if (real) {
      // the real light makes a pool of light on the water; it is only lit while the beam faces the sea
      const sp = new THREE.SpotLight('#ffe7b0', 0, 160, 0.2, 0.75, 0.6);
      sp.castShadow = false;
      sp.target.position.set(65, -16, 0);
      arm.add(sp, sp.target);
      lights.push({ sp, side });
    }
  }
  flashTex = flashTex || flashTexture();
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  root.add(flash);
  spin.traverse(o => { if (o.isMesh) o.renderOrder = 5; });
  flash.renderOrder = 6;

  // the spotlights stay in the scene in daytime (at zero brightness): switching lights on and off
  // would make every material rebuild its shader and stutter at dusk
  let level = 0;
  const beams = [], dir = new THREE.Vector3(), toCam = new THREE.Vector3();
  spin.traverse(o => { if (o.isMesh) beams.push(o); });
  root.userData.mat = mat;
  root.userData.setLevel = l => {
    level = THREE.MathUtils.smoothstep(l, 0.1, 0.6);
    const on = level > 0.01;
    for (const m of beams) m.visible = on;
    flash.visible = on;
    mat.uniforms.uLevel.value = level;
    if (!on) for (const l of lights) l.sp.intensity = 0;
  };
  // 0 over land (or the village), 1 over open sea, blended between the 32 directions
  const seaFactor = ang => {
    if (!sea) return 0;
    const f = ((ang / (Math.PI * 2)) % 1 + 1) % 1 * 32, i = Math.floor(f) % 32, t = f - Math.floor(f);
    const v = sea[i] * (1 - t) + sea[(i + 1) % 32] * t;
    return THREE.MathUtils.smoothstep(v, 0.6, 1);
  };
  root.userData.update = (dt, camera) => {
    spin.rotation.y += dt * SPEED;
    if (!flash.visible) return;
    for (const l of lights) l.sp.intensity = INTENSITY * level * seaFactor(spin.rotation.y + l.side);
    // the flash: brightest when one of the beams points straight at the camera
    toCam.subVectors(camera.position, root.position).normalize();
    dir.set(Math.cos(spin.rotation.y), 0, -Math.sin(spin.rotation.y));
    const face = Math.abs(dir.dot(toCam.setY(0).normalize()));
    const f = Math.pow(face, 24);
    const d = camera.position.distanceTo(root.position);
    const size = (2.5 + f * 9) * Math.max(1, d / 120);
    flash.scale.set(size, size, 1);
    flash.material.opacity = level * (0.55 + 0.45 * f);
  };
  root.userData.setLevel(0);
  return root;
}
