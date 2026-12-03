// Field grass sandbox (field-grass.html): gold wheat and green crop fields with 3D blades (field-grass.js),
// lit like the clone (main.js: sky, sun, sky light, tone curve, exposure, fog). Gentle farmland, fields 285 x 210 m
// with grass strips between them, as in our-ground-paint.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createFieldGrass } from './field-grass.js';

const $ = (id) => document.getElementById(id);
const phone = matchMedia('(max-width: 767px)').matches || matchMedia('(hover: none) and (pointer: coarse)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: !phone, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = ACESFilmicToneMapping( color ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); return clamp( mix( vec3( l ), c, 1.15 ), 0.0, 1.0 ); }');
renderer.toneMapping = THREE.CustomToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.info.autoReset = false;
$('view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe0f2');
scene.fog = new THREE.Fog('#d6e8f6', 250, 1500);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 4000);
scene.add(new THREE.HemisphereLight('#e4f1ff', '#7f8a58', 0.9));
const sun = new THREE.DirectionalLight('#fff3dc', 2.0); scene.add(sun, sun.target);
const SUN_DIR = new THREE.Vector3(Math.cos(0.73) * Math.cos(2.2), Math.sin(0.73), Math.cos(0.73) * Math.sin(2.2)).normalize();

// ---- land: gentle hills + crop fields ----
const height = (x, z) => 6 * Math.sin(x * 0.006) * Math.cos(z * 0.005) + 2.5 * Math.sin(x * 0.017 + z * 0.011) + 1.2 * Math.sin(z * 0.023 - x * 0.007);
const FA = 0.2, CA = Math.cos(FA), SA = Math.sin(FA);
let FIELD_L = 285, FIELD_W = 210;   // Field size slider scales these
const hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
const wob = (x, z) => Math.sin(x / 24) * Math.cos(z / 19) + 0.6 * Math.sin(x / 61 + z / 47);
function field(x, z) {
  const u = x * CA + z * SA, v = -x * SA + z * CA, i = Math.floor(u / FIELD_L), j = Math.floor(v / FIELD_W);
  const a = u - i * FIELD_L, b = v - j * FIELD_W, edge = Math.min(a, FIELD_L - a, b, FIELD_W - b);
  if (hash(i, j) < 0.18) return { crop: 0, row: FA };                  // some meadows
  const kind = ((i + j) % 3 + 3) % 3 !== 0 ? 1 : 2;                   // 1 wheat (gold), 2 green (olive)
  const row = hash(j, i) < 0.3 ? FA + Math.PI / 2 : FA;
  return { crop: edge < 4 + wob(x, z) * 1.5 ? 0 : kind, row };
}
const sample = (x, z) => { const f = field(x, z); return { h: height(x, z), crop: f.crop, row: f.row }; };

const GOLD = new THREE.Color('#e5ba49'), OLIVE = new THREE.Color('#99ae43'), MEADOW = new THREE.Color('#6f9a3e');
const SIZE = 1600, SEG = phone ? 400 : 640;
const gGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); gGeo.rotateX(-Math.PI / 2);
const gp = gGeo.attributes.position, gc = new Float32Array(gp.count * 3);
for (let n = 0; n < gp.count; n++) gp.setY(n, height(gp.getX(n), gp.getZ(n)));
gGeo.setAttribute('color', new THREE.BufferAttribute(gc, 3)); gGeo.computeVertexNormals();
function paintGround() {
  for (let n = 0; n < gp.count; n++) {
    const f = field(gp.getX(n), gp.getZ(n)), c = f.crop === 1 ? GOLD : f.crop === 2 ? OLIVE : MEADOW, k = f.crop ? 0.92 : 1;
    gc[n * 3] = c.r * k; gc[n * 3 + 1] = c.g * k; gc[n * 3 + 2] = c.b * k;
  }
  gGeo.attributes.color.needsUpdate = true;
}
paintGround();
const ground = new THREE.Mesh(gGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
scene.add(ground);

// ---- grass ----
const qs = new URLSearchParams(location.search);
let quality = qs.get('q') || (phone ? 'low' : 'medium');   // medium holds 60 FPS on the PC (high measured 52)
const grass = createFieldGrass({ scene, sample, quality });

// ---- camera ----
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.screenSpacePanning = false; controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 1; controls.maxDistance = 600;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
// start just inside the corner of the first wheat field next to the middle, looking into it
const START = (() => {
  for (let r = 0; r < 4; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    if (hash(i, j) < 0.18 || ((i + j) % 3 + 3) % 3 === 0) continue;
    const u = i * FIELD_L + 40, v = j * FIELD_W + 40;
    return new THREE.Vector3(u * CA - v * SA, 0, u * SA + v * CA);
  }
  return new THREE.Vector3();
})();
const VIEWS = { walk: [1.7, 6], low: [18, 45], high: [120, 220] };
function setView(name) {
  const [up, back] = VIEWS[name], t = controls.target;
  if (!t.lengthSq()) t.copy(START);
  t.y = height(t.x, t.z) + (name === 'walk' ? 1.2 : 0);
  // stand on the field's corner side (towards its grass strip), look into the field
  camera.position.set(t.x - back * 0.6 * (CA - SA), height(t.x, t.z) + up, t.z - back * 0.6 * (SA + CA));
  controls.update();
  for (const b of $('cam').children) b.classList.toggle('on', b.dataset.v === name);
}
setView('low');
window.__sandbox = { camera, controls, grass, sample, setView };   // for speed checks from the browser console

const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; });
addEventListener('keyup', (e) => { keys[e.code] = false; });
function walk(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (!f && !s) return;
  const d = new THREE.Vector3().subVectors(controls.target, camera.position); d.y = 0; d.normalize();
  const r = new THREE.Vector3(-d.z, 0, d.x), speed = (keys.ShiftLeft ? 40 : 12) * Math.max(1, camera.position.y - controls.target.y) ** 0.3;
  const mv = d.multiplyScalar(f * speed * dt).add(r.multiplyScalar(s * speed * dt));
  controls.target.add(mv); camera.position.add(mv);
}

// ---- settings (the editor): kept in this browser between visits ----
const SAVE = 'fieldGrassEditor';
const DEFAULTS = { wind: 0.6, gust: 0.8, rows: 0.7, height: 1, scale: 1, cover: 1, density: 1, fieldSize: 1 };
let saved = {};
try { saved = JSON.parse(localStorage.getItem(SAVE) || '{}'); } catch (e) {}
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(saved)); } catch (e) {} };
function seg(id, cur, fn) { for (const b of $(id).children) { b.classList.toggle('on', b.dataset.v === cur); b.onclick = () => { for (const o of $(id).children) o.classList.toggle('on', o === b); fn(b.dataset.v); }; } }
seg('quality', quality, (v) => { quality = v; grass.setDensity(+$('density').value, v); });
seg('blades', '1', (v) => grass.setVisible(v === '1'));
for (const b of $('cam').children) b.onclick = () => setView(b.dataset.v);
const U = grass.uniforms;
let sizeTimer = 0;
const APPLY = {
  wind: (v) => { U.uWind.value = v; }, gust: (v) => { U.uGust.value = v; }, rows: (v) => { U.uRowPull.value = v; },
  height: (v) => { U.uHeightMul.value = v; }, scale: (v) => { U.uScale.value = v; }, cover: (v) => { U.uCover.value = v; },
  density: (v, first) => { if (!first) grass.setDensity(v, quality); },
  fieldSize: (v, first) => {
    FIELD_L = 285 * v; FIELD_W = 210 * v;
    if (first) return;
    clearTimeout(sizeTimer); sizeTimer = setTimeout(() => { paintGround(); grass.refresh(); }, 150);   // wait for the finger to stop
  },
};
const fmt = (id, v) => id === 'cover' ? Math.round(v * 100) + '%' : id === 'fieldSize' ? Math.round(285 * v) + ' x ' + Math.round(210 * v) + ' m' : id === 'density' ? 'x' + v.toFixed(2) : v.toFixed(2);
function setSlider(id, v, first) { const el = $(id); el.value = v; $('v-' + id).textContent = fmt(id, +el.value); APPLY[id](+el.value, first); }
for (const id of Object.keys(DEFAULTS)) {
  setSlider(id, saved[id] ?? DEFAULTS[id], true);
  $(id).oninput = () => { $('v-' + id).textContent = fmt(id, +$(id).value); if (id !== 'density') APPLY[id](+$(id).value); };
  $(id).onchange = () => { saved[id] = +$(id).value; store(); if (id === 'density') APPLY.density(+$(id).value); };
}
if ((saved.density ?? 1) !== 1) grass.setDensity(saved.density, quality);
if ((saved.fieldSize ?? 1) !== 1) { paintGround(); grass.refresh(); }
$('reset').onclick = () => { saved = {}; store(); for (const id of Object.keys(DEFAULTS)) setSlider(id, DEFAULTS[id]); };
$('open').onclick = () => $('panel').classList.add('open');
renderer.domElement.addEventListener('pointerdown', () => $('panel').classList.remove('open'));

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---- loop ----
const clock = new THREE.Clock();
let frames = 0, acc = 0, worst = 0, fps = 0, cpuMs = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t0 = performance.now();
  walk(dt);
  const ty = height(controls.target.x, controls.target.z); if (controls.target.y < ty) { camera.position.y += ty - controls.target.y; controls.target.y = ty; }
  controls.update();
  const gy = height(camera.position.x, camera.position.z) + 0.4; if (camera.position.y < gy) camera.position.y = gy;
  sun.position.copy(controls.target).addScaledVector(SUN_DIR, 200); sun.target.position.copy(controls.target);
  grass.update(camera, dt, clock.elapsedTime);
  renderer.info.reset();
  renderer.render(scene, camera);
  cpuMs = cpuMs * 0.9 + (performance.now() - t0) * 0.1;
  frames++; acc += dt; worst = Math.max(worst, dt);
  if (acc >= 0.5) {
    fps = frames / acc;
    $('stats').textContent = `${fps.toFixed(0)} FPS  worst ${(worst * 1000).toFixed(0)} ms\nblades ${(grass.stats.blades / 1000).toFixed(0)}k in ${grass.stats.tiles} tiles\ndraws ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1e6).toFixed(2)}M\nquality ${quality}`;
    window.__grassStats = { fps, worst, blades: grass.stats.blades, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, cpuMs };
    frames = 0; acc = 0; worst = 0;
  }
});
