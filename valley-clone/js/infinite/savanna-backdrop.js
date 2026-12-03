// Savanna 2: Savanna Contemplation's far painted backdrop (owner 2026-11-16 "bring over what works in 3D"): its painted
// pictures of the far, middle and near mountain bands, the far gold field and the dark green bush line
// (assets/savanna-backdrop/, copied from Savanna Contemplation art/layers/), wrapped round the camera on one ring far out,
// so the land you walk on stays real 3D and the painting only shows beyond it. The ring moves with the camera (never
// reached), and the pictures sit at the same height as there: their horizon line at eye level.
// One mesh, one draw: the shader lays the three pictures over each other, far to near.
// Each picture spans 60 degrees of the ring (as wide as Contemplation's view), mirrored every other time so the joins match.
// Fades out when flying high (the painting only works near the ground).
import * as THREE from 'three';

const DIR = 'assets/savanna-backdrop/';
const LAYERS = ['mountains_far', 'mountains_mid', 'mountains_near'];   // far to near (owner 2026-11-16: mountains only; no painted field or bush band)
const R = 20000;                    // ring radius (m): past the island's own land, inside the sky dome (25 km)
const ROWS = 941, HORIZON = 564.6;  // picture rows; Contemplation puts the horizon 60% down its 941-row picture
const TAN_HALF = Math.tan(THREE.MathUtils.degToRad(17.5));   // its 35 degree view, top to bottom
const TOP = 440, BOTTOM = HORIZON;  // the picture rows the ring shows; its bottom edge is the horizon itself, so nothing is drawn below eye level
const FADE_OPAQUE = 535, FADE_CLEAR = 563;   // picture rows: mountains fully solid at 535, fully clear at 563 (soft bottom, just above the horizon)
const REPEAT = 6;                   // pictures round the ring (6 x 60 degrees)
const yAt = (row) => R * (HORIZON - row) / (ROWS - HORIZON) * TAN_HALF;   // height on the ring that the camera sees at that picture row

export function createSavannaBackdrop(scene) {
  const loader = new THREE.TextureLoader();
  const maps = LAYERS.map((n) => {
    const t = loader.load(DIR + n + '.png');
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.anisotropy = 4;
    return t;
  });
  const yTop = yAt(TOP), yBottom = yAt(BOTTOM);
  const geo = new THREE.CylinderGeometry(R, R, yTop - yBottom, 128, 1, true);
  geo.translate(0, (yTop + yBottom) / 2, 0);
  const uniforms = {
    uOpacity: { value: 1 },
    uRows: { value: new THREE.Vector2(1 - TOP / ROWS, 1 - BOTTOM / ROWS) },   // texture v at the ring's top and bottom
    uRepeat: { value: REPEAT },
    uFade: { value: new THREE.Vector2(1 - FADE_CLEAR / ROWS, 1 - FADE_OPAQUE / ROWS) },   // texture v where the mountains reach 0 and 1 opacity
  };
  LAYERS.forEach((n, i) => { uniforms['uMap' + i] = { value: maps[i] }; });
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap0, uMap1, uMap2;
      uniform vec2 uRows, uFade;
      uniform float uOpacity, uRepeat;
      varying vec2 vUv;
      void main() {
        vec2 uv = vec2(vUv.x * uRepeat, mix(uRows.y, uRows.x, vUv.y));
        vec4 c = texture2D(uMap0, uv);
        vec4 l;
        l = texture2D(uMap1, uv); c.rgb = mix(c.rgb, l.rgb, l.a); c.a = l.a + c.a * (1.0 - l.a);
        l = texture2D(uMap2, uv); c.rgb = mix(c.rgb, l.rgb, l.a); c.a = l.a + c.a * (1.0 - l.a);
        c.a *= smoothstep(uFade.x, uFade.y, uv.y) * uOpacity;   // soft fade to nothing toward the horizon
        if (c.a < 0.01) discard;
        gl_FragColor = c;
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: true, depthTest: true, side: THREE.BackSide, fog: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.name = 'savanna-backdrop';
  ring.frustumCulled = false;
  ring.renderOrder = -1;   // before the other see-through things (clouds), after the ground, which hides it where it is nearer
  scene.add(ring);
  return {
    ring,
    setVisible(on) { ring.visible = on; },
    // keep the ring centred on the camera, its horizon at eye level; fade out from 400 m to 1500 m up
    update(camera) {
      ring.position.copy(camera.position);
      const up = camera.position.y;
      uniforms.uOpacity.value = 1 - THREE.MathUtils.smoothstep(up, 400, 1500);
      ring.visible = uniforms.uOpacity.value > 0.001;
    },
  };
}
