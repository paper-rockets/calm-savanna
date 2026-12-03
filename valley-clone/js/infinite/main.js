import { SAND_SHIMMER } from '../sand-surface.js';
// Infinite world test page: fly over land that is made from the seed as you move. Nothing is stored.
import * as THREE from 'three';
import { makeLand, SEA } from './land.js';
import { Terrain, CHUNK } from './chunks.js';
import { toonGradient } from '../toon.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { exportArea } from './export-area.js';
import { makeChunkMaterial } from './ground-material.js';
import { DETAIL, RELIEF, GRAIN, WEATHERING, TOON_LINES } from '../toon.js';
import { Villages, extentFor } from './villages.js';
import { THEMES, THEME_KEYS } from '../themes.js';
import { loadContinent } from './homeland/load.js';
import { FarTerrain } from './far-terrain.js';
import { HorizonTerrain } from './horizon-terrain.js';
import { HorizonTrees } from './horizon-trees.js';
import { createTreePanel } from './tree-debug.js';
import { NearAtlas } from './near-atlas.js';
import { Lighting, TIMES } from './lighting.js';
import { WorldClouds } from './world-clouds.js';
import { buildTreeShapes } from './tree-shapes.js';
import { setTreeShapes } from './forests.js';
import { installIslandLook } from './island-look.js';
import { PAINTED_TREE_RAYS, setFluffySun, TREE_STYLES, fluffyStyle, setFluffyStyle } from './fluffy-trees.js';
import { installIslandPaint } from './island-paint.js';
import { setupToonStyle } from '../toon-style-ui.js';
import { WATER_TIME } from './painted-water.js';
import { createSuperWater, flatWater } from './super-water/sea.js';
import { createLakeReflection } from './super-water/lake-reflection.js';
import { createWaterEditor } from './super-water/water-editor.js';
import { createShoreDepth } from './super-water/shore-depth.js';
import { createToonWater } from './super-water-toon/engine.js';
import { BIOME_WORLDS, seedForBiome } from './procedural/biome-worlds.js';
import { createPost } from './atmosphere-post.js';
import { createDistanceMarker } from './distance-marker.js';
import { createSoftFocusPanel, SOFT_FOCUS_DEFAULTS } from './soft-focus-panel.js';
import { AerialLook } from './aerial-look.js';
import { makeRain } from '../weather.js';
import { qualityFor } from './quality.js';
import { createStars } from './stars.js';
import { bindRainWater } from './rain-water.js';
import { Life } from './life-villagers.js';
import { createPaintedCloudMeshes } from './painted-cloud-mesh.js';
import { createSavannaCloudSprites } from './savanna-cloud-sprites.js';
import { createSavannaBackdrop } from './savanna-backdrop.js';
import { installShaderGate } from './shader-gate.js';
import { createFlightEditor } from '../flight-editor/editor.js';
import { bindSeaWater, seaPlaneBoat } from '../flight-editor/sea-plane.js';
import { installVisibleMatrices } from './visible-matrices.js';
import { applyValleyLook, setValleyShadows } from './valley-look.js';
import { PAINTED_SAVANNA, PAINTED_CLOUD_MAX, PAINTED_CLOUD_OPTIONS, paintedShaderInAddress, applyPaintedSavanna, placeSavanna2Opening, savannaAmbientCloudOfCell, savannaOpeningClouds } from './savanna-painted.js';
import { createSavannaRidges } from './savanna-ridges.js';
import { createSavannaSceneCache } from './savanna-scene-cache.js';
import { SAVANNA_SHOTS, wildlifeView, isWaterholeShot } from './savanna-wildlife-views.js';
import { createLockedLake, setSavannaLakeLook } from './savanna-locked-lake.js';
import { clampTuftDistance, TUFT_DISTANCE } from './savanna-grass-settings.js';
import { VALLEY_GROUND } from './valley-ground.js';
import { updateValleyTreeShade } from './valley-tree-shade.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
paintedShaderInAddress();   // &look=painted on the savanna picks the Studio Ghibli shading (savanna-painted.js)
setupToonStyle(mode => {
  toonLook();
  const url = new URL(location.href); url.searchParams.set('shader', mode);
  history.replaceState(null, '', url);
});
let seed = params.has('seed') ? +params.get('seed') : 1;
// a chosen Terrain biome is its own world (biome-worlds.js): start on that biome's map
{ let b = null; try { b = JSON.parse(localStorage.getItem('vg.v3.editor') || 'null')?.world?.biome; } catch {} if (BIOME_WORLDS[b]) seed = BIOME_WORLDS[b].seed; }
// Savanna painted starts on the 'Cozy balanced' preset (owner 2026-11-21: 0.75 km, Balanced, Painted tufts 112 m);
// other worlds keep their old start. Saved choices and address switches still win.
const SAV2_START = params.get('terrain') === 'island-savanna2';
let radius = +params.get('view') || (SAV2_START ? 3 : 6);
const savedAtmosphere=(()=>{try{return JSON.parse(localStorage.getItem('vg.v3.atmosphere')||'{}');}catch{return {};}})();
const atmosphere={weather:params.get('weather')||savedAtmosphere.weather||'clear',fog:savedAtmosphere.fog??.55,blur:params.get('post')==='0'?0:savedAtmosphere.blur??.3,quality:params.get('quality')||(savedAtmosphere.qualityChosen?savedAtmosphere.quality:SAV2_START?'balanced':'detailed'),qualityChosen:!!savedAtmosphere.qualityChosen,cloudStyle:savedAtmosphere.cloudStyle||'procedural',cloudCover:savedAtmosphere.cloudCover||'auto',cloudSize:savedAtmosphere.cloudSize??1,cloudSpeed:savedAtmosphere.cloudSpeed??12};
if(!['clear','mist','overcast','rain'].includes(atmosphere.weather))atmosphere.weather='clear';
if(!['fast','balanced','detailed'].includes(atmosphere.quality))atmosphere.quality='balanced';
const RESOLUTION_SCALE = { regular: 1, medium: .85, low: 2 / 3 };
const requestedResolution = params.get('res') || savedAtmosphere.res;
atmosphere.res = Object.hasOwn(RESOLUTION_SCALE, requestedResolution) ? requestedResolution : 'regular';
const smoothingOptions = ['auto', 'edge', '2', '4', 'off'];
const requestedSamples = params.get('msaa');
const requestedSmoothing = params.get('aa') ?? ({'0':'off','1':'4','2':'2','4':'4'})[requestedSamples] ?? savedAtmosphere.smoothing;
atmosphere.smoothing=smoothingOptions.includes(requestedSmoothing)?requestedSmoothing:'auto';
atmosphere.exploringGrass=(params.get('grass')??savedAtmosphere.exploringGrass??(SAV2_START?'tufts':'blades'))==='tufts'?'tufts':'blades';
// Soft focus (depth of field, owner 2026-11-20): off unless switched on in Settings > Tools > Soft focus or &dof=1;
// &dofamount=0-100. The editor panel is soft-focus-panel.js.
atmosphere.dof=params.has('dof')?params.get('dof')==='1':!!savedAtmosphere.dof;
for(const [k,v] of Object.entries(SOFT_FOCUS_DEFAULTS))atmosphere[k]=savedAtmosphere[k]??v;
if(params.has('dofamount'))atmosphere.dofAmount=Math.max(0,Math.min(100,+params.get('dofamount')||0));
const requestedShot = params.get('shot');
let savannaShot = Object.values(SAVANNA_SHOTS).includes(requestedShot) ? requestedShot : 'plain';
const modeAtStart = params.get('mode') || (savannaShot === 'plain' ? savedAtmosphere.viewingMode : 'slow');
let viewingMode = modeAtStart === 'fast' ? 'fast' : 'slow';
let sceneLocked = false, startLocked = params.get('scene') === '1' || modeAtStart === 'locked';
if (viewingMode === 'fast' && !startLocked) savannaShot = 'plain';
let viewingModeControl, cameraHeightControl, savannaShotControl;
let resolutionControl, qualityControl, softnessControl, distanceControl, tuftDistanceControl;
atmosphere.tuftDistance = clampTuftDistance(savedAtmosphere.tuftDistance) ?? (SAV2_START ? TUFT_DISTANCE.medium : null);
if(!['procedural','puffy','off'].includes(atmosphere.cloudStyle))atmosphere.cloudStyle='procedural';
if(!['auto','clear','few','cloudy','heavy'].includes(atmosphere.cloudCover))atmosphere.cloudCover='auto';
atmosphere.cloudSize=Math.min(2,Math.max(.5,Number(atmosphere.cloudSize)||1));
atmosphere.cloudSpeed=Math.min(24,Math.max(0,Number(atmosphere.cloudSpeed)||0));

// The softening pass (post) does its own multisampling and nobody reads the canvas back, so the canvas itself needs neither.
// Test browsers (navigator.webdriver) keep both so the pixel-reading checks still work.
const renderer = new THREE.WebGLRenderer({ stencil: true, antialias: true, preserveDrawingBuffer: !!navigator.webdriver });
const IS_PHONE=matchMedia('(pointer:coarse)').matches||/Android|iPhone|iPad/.test(navigator.userAgent);
const legacyMediumResolution = !IS_PHONE && params.get('terrain') === 'island-savanna2' &&
  +params.get('scale') === RESOLUTION_SCALE.medium && atmosphere.res !== 'low';
if (legacyMediumResolution) atmosphere.res = 'medium';
const VALLEY_SCALE_DEFAULT=!legacyMediumResolution&&!IS_PHONE&&String(params.get('terrain')).startsWith('island-')?Math.min(1,Math.max(.4,+(params.get('scale')||1))):1;
let VALLEY_SCALE=VALLEY_SCALE_DEFAULT;   // owner 2026-11-15 'Yes, full size': the Valley draws at 100 % on computers (75 % made the far grass blocky). &scale=.75 brings back the smaller, faster picture and its Full size picture checkbox.
const screenRatio=()=>IS_PHONE?Math.min(1.5,Math.max(1,devicePixelRatio)):Math.max(1,devicePixelRatio)*VALLEY_SCALE;   // phones capped at 1.5 (user OK 2026-10-09)
// 2026-10-13 user: Fast must not make the whole picture blocky; only the sea is drawn smaller (WATER_SCALE)
const qualityRatio=()=>screenRatio()*RESOLUTION_SCALE[atmosphere.res];
const waterScale=mode=>mode==='fast'?.5:1;
renderer.setPixelRatio(screenRatio());
renderer.info.autoReset = false;
// Checking a shader for errors makes the browser wait for it to finish building (a stall mid-flight). Real users skip the check;
// test browsers keep it so shader errors still show up, unless the address has ?nocheck (used by the speed audit).
renderer.debug.checkShaderErrors = !!navigator.webdriver && !params.has('nocheck');
renderer.outputColorSpace = THREE.SRGBColorSpace;
// film curve (ACES, as Super Water) with 15 % more colour after it: plain ACES greyed everything out,
// the neutral curve made houses and trees dark and harsh (user: "not real"). Every material uses this curve.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = ACESFilmicToneMapping( color ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); return clamp( mix( vec3( l ), c, 1.15 ), 0.0, 1.0 ); }');
renderer.toneMapping = THREE.CustomToneMapping;
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene();
installVisibleMatrices(scene);   // hidden objects are not placed every frame (visible-matrices.js)
const shaderGate = params.has('nogate') ? null : installShaderGate(renderer, scene);   // things whose shader is still building wait, the game does not (shader-gate.js); ?nogate = old way for one visit
const SKY =new THREE.Color('#bfe0f2');
scene.background = SKY;
const camera = new THREE.PerspectiveCamera(55, 1, 1, 6000);
const hemi = new THREE.HemisphereLight('#e4f1ff', '#7f8a58', 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.0); scene.add(sun);

const material = makeChunkMaterial(toonGradient());
let tmode = params.get('terrain') || 'endless';
// Old saved links now open our own continent.
if (tmode === 'worldspring') tmode = 'homeland';
let land = makeLand(seed, tmode);
function updateGrassStrokes() {
  VALLEY_GROUND.uSav2SceneGrass.value=sceneLocked?1:tmode==='island-savanna2'&&atmosphere.exploringGrass==='tufts'?2:0;
}
updateGrassStrokes();
// Forest / Fields per house sliders (World Generation card), kept between visits
const worldTune = { forest: 0.5, fields: 1.6, rivers: false };
try { Object.assign(worldTune, JSON.parse(localStorage.getItem('infWorldTune') || '{}')); } catch (e) {}
// Savanna 2: the river is ON (owner 2026-11-22: the River pool view had hippos on dry grass; rivers had been off since
// 2026-11-17, so the river on the map plan was never drawn or carved). After the saved values, so an old saved
// "rivers: false" cannot switch it off again; &rivers=0 in the address shows the game without it.
if (tmode === 'island-savanna2' && params.get('rivers') !== '0') worldTune.rivers = true;
land.use && land.use.setTune(worldTune);
const terrain = new Terrain(scene, land, material, radius, flatWater);
// OUR ground (the Gemini Terrain clipmap + painted ground shader) draws the land; the sandbox's own ground pieces stay as hidden data for trees, roads and water
let ourGround = null;
if ((tmode.startsWith('island-') || (tmode === 'endless' && params.get('ground') === 'ours')) && params.get('ground') !== 'sandbox') {   // endless (the large infinite map) uses our ground only with &ground=ours for now
  globalThis.__ourGround = true;
  Promise.all([import('./our-ground.js'), import('./our-ground-paint.js')]).then(([mod, gp]) => {
    const paint = gp.groundPaint(() => land);
    const savanna2 = tmode === 'island-savanna2';
    ourGround = globalThis.__ourGroundObj = mod.createOurGround(scene, paint.heightAt, new THREE.Vector3(0.5, 0.8, 0.3).normalize(), {
      material,
      extra: paint.extra,
      gridSize: +(params.get('ggrid') || (savanna2 ? 96 : 64)), // Savanna 2 uses a finer grid for the far mountains.
      // At low angles, slope bias pulls edge-on terrain triangles in front of the grass, bushes, and animals.
      // Keep the fixed depth offset that separates overlapping terrain levels.
      polygonOffsetFactor: savanna2 ? 0 : undefined,
    });
    import('./ground-debug.js').then((dbg) => {
      globalThis.__groundDebug = (m) => dbg.groundDebug(ourGround.group, m);
      if (params.get('gdebug')) globalThis.__groundDebug(params.get('gdebug'));
    });
  }).catch(e => { console.error('our ground', e); globalThis.__ourGround = false; });
}
// Cliff rock on steep ground (the village_generator_v3 rock shapes) over OUR ground: savanna island and the large map (&ground=ours); sandbox island only with &rock=1; &rock=0 turns it off
let rockLayer = null;
if (globalThis.__ourGround && params.get('rock') !== '0' && (tmode === 'island-savanna' || tmode === 'endless' || (tmode === 'island-sandbox' && params.get('rock') === '1'))) import('./rock-layer.js').then((m) => { rockLayer = globalThis.__rockLayer = m.createRockLayer({ scene, mode: tmode, seed, ramp: material.gradientMap, tune: worldTune }); }).catch((e) => console.error('rock layer', e));
// Tall dry grass on the savanna island only (savanna-grass.js, blades from field-grass.js); &tallgrass=0 turns it off for speed checks
const phoneGrass = matchMedia('(hover: none) and (pointer: coarse)').matches;
let savannaGrass = null;
// Debug panel switches that are not saved (debug-panel.js): herds, bird flock, the three tall grass rings
const dbg = { animals: true, birds: true, grass: [true, true, true, true] };
function dbgGrass() { if (!savannaGrass) return; const mats = [...new Set(savannaGrass.group.children.map(m => m.material))]; mats.forEach((m, i) => { m.visible = dbg.grass[i] !== false; }); }
let savannaAnimals = null;   // the savanna's herds (savanna-animals.js); &animals=0 turns them off for speed checks (owner 2026-11-16: these 3D savanna herds stay; the OLD animals are removed in life-villagers.js NO_ANIMALS)
if (tmode.startsWith('island-savanna') && params.get('animals') !== '0') import('./savanna-animals.js').then((m) => { savannaAnimals = globalThis.__savannaAnimals = m.createSavannaAnimals({ scene, getLand: () => land, seed, phone: matchMedia('(hover: none) and (pointer: coarse)').matches }); }).catch(e => console.error('savanna animals', e));
// Savanna painted: a bird flock passing over the landscape (savanna-flock.js, owner 2026-11-17); &flock=0 turns it off
let savannaFlock = null, savannaFireflies = null;
if (tmode === 'island-savanna2' && params.get('animals') !== '0' && params.get('flock') !== '0') import('./savanna-flock.js').then((m) => { savannaFlock = globalThis.__savannaFlock = m.createSavannaFlock({ scene, getLand: () => land, phone: matchMedia('(hover: none) and (pointer: coarse)').matches }); }).catch(e => console.error('savanna flock', e));
if (tmode==='island-savanna2'&&params.get('fireflies')!=='0') import('./savanna-fireflies.js').then(({createSavannaFireflies})=>{savannaFireflies=createSavannaFireflies(scene);}).catch(e=>console.error('savanna fireflies',e));
if (tmode.startsWith('island-savanna') && params.get('tallgrass') !== '0') Promise.all([import('./savanna-grass.js'), import('./savanna-grass-panel.js')]).then(([m, p]) => { savannaGrass = globalThis.__savannaGrass = m.createSavannaGrass({ scene, getLand: () => land, exploringGrass: atmosphere.exploringGrass, tuftDistance: atmosphere.tuftDistance, phone: phoneGrass }); savannaGrass.onTuftDistance = (v) => { atmosphere.tuftDistance = v; saveAtmosphere(); }; savannaGrass.panel = p.createSavannaGrassPanel(savannaGrass); savannaGrass.setSceneMode(sceneLocked); }).catch(e => console.error('savanna grass', e));
// Coarse land fills beyond detailed chunks: FarTerrain for homeland, HorizonTerrain for endless.
const farTerrain = new FarTerrain(scene);
const horizonTerrain = new HorizonTerrain(scene);
const nearAtlas = new NearAtlas(renderer);   // sharp fields + lake shores near the camera (near-atlas.js)
horizonTerrain.renderer = renderer;
// the valley's far woods: cheapest tree level on the far land (horizon-trees.js, owner 2026-11-12)
const horizonTrees = new HorizonTrees(scene);
horizonTerrain.woods = horizonTrees.setup('balanced');
horizonTerrain.onWoods = d => { horizonTrees.accept(d); sceneCache?.invalidate(); };
terrain.onChange = () => {
  sceneCache?.invalidate();
  if (tmode === 'homeland') {
    farTerrain.setMask(terrain.groundTiles.rendered);
  } else {
    horizonTerrain.setMask(terrain.groundTiles.rendered, camera.position.x, camera.position.z);
  }
};

// fog: near the ground it softens the far land; high up it moves away so the whole map shows
function updateDynamicFog(alt) {
  const strength=Math.min(1,Math.max(0,atmosphere.fog));
  if(strength<.001){scene.fog.near=100000;scene.fog.far=200000;return;}
  const weather=atmosphere.weather==='mist'?.5:atmosphere.weather==='rain'?.6:atmosphere.weather==='overcast'?.8:1;
  const distance=(1.4-strength)*weather, altitude=Math.max(0,alt);
  const aerial=THREE.MathUtils.smoothstep(altitude,900,3500);
  const near=(220+altitude*.2)*distance;
  scene.fog.near=THREE.MathUtils.lerp(near,altitude*.98+220*distance,aerial);
  scene.fog.far=scene.fog.near+Math.max(600,(radius*CHUNK*2.8+altitude*.45)*distance);
}

let light = null;
function setView(r) {
  radius = r; terrain.radius = r;
  scene.fog = new THREE.Fog(light ? light.fogColor : SKY, r * CHUNK * 0.45, r * CHUNK * 3.2);
  camera.far = 90000; camera.updateProjectionMatrix();
}
setView(radius);
const villages = new Villages(scene, land, terrain, renderer, camera);
window.villages = villages; window.scene = scene; window.land = land;
// animals roaming the land, villagers in the villages (?life=0 leaves them out)
const life = new Life(scene); life.setOn(params.get('life') !== '0');
let savannaSettlements = null;   // Savanna 2 houses placed by hand (savanna-settlements.js). PARKED 2026-11-22 (owner: one house alone feels weird, maybe tiny villages later): off unless &settlements=1
villages.init().then(() => {
  if (tmode === 'island-savanna2' && params.get('settlements') === '1') import('./savanna-settlements.js')
    .then(m => m.createSavannaSettlements({ scene, getLand: () => land, res: villages.res }))
    .then(s => { savannaSettlements = s; window.savannaSettlements = s; })
    .catch(e => console.warn('Savanna settlements not built', e));
  if (tmode !== 'island-savanna2') say('Ready: press "Place Village" and click the ground.');
}).catch(error=>{console.error('Village resources could not load',error);say('Village assets could not load. Refresh to retry.');});
const storeKey = () => `vg.inf.villages.${seed}.${tmode}`;
const saved = () => { try { return JSON.parse(localStorage.getItem(storeKey()) || '[]'); } catch { return []; } };
const persist = () => {
  try {
    const custom = villages.specs.filter(s => !s.id.startsWith('town_'));
    localStorage.setItem(storeKey(), JSON.stringify(custom.map(s => ({ id: s.id, x: s.x, z: s.z, seed: s.seed, size: s.size, theme: s.theme, type: s.type, E: s.E, H: s.H, name: s.name }))));
  } catch { /* private mode */ }
};

// ------------------------------------------------ camera: orbit around a point on the ground
const cam = { x: 0, z: 0, y: 120, yaw: 0, pitch: 0 };       // x/z = the point we circle, y = camera height
const controls = new OrbitControls(camera, renderer.domElement);
window.controls = controls; window.camera = camera;
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 8; controls.maxDistance = 35000;
controls.maxPolarAngle = Math.PI * 0.495;
controls.screenSpacePanning = false;
controls.zoomSpeed = 1.2;
// Camera styles (owner 2026-12-03: 'not loving existing cam', picked four from camera-lab.html). All on the same orbit camera:
// glide = how long it keeps moving after you let go (lower damping = longer), cursor = zoom goes toward the finger/mouse,
// focus = double-tap/double-click a spot on the ground and the camera turns around it ('jump' at once, 'glide' smoothly).
const CAMERA_STYLES = {
  game:      { name: 'Game camera', damping: .08, rotate: 1,   cursor: false, focus: null },
  // owner 2026-12-03 'the precision controls': camera-lab Precision Orbit (settles fast, turns and zooms slower, zoom to cursor)
  precision: { name: 'Precision',   damping: .27, rotate: .65, zoom: .7, cursor: true, focus: null },
  silky:     { name: 'Silky',       damping: .04, rotate: .8,  cursor: false, focus: null },
  smooth:    { name: 'Smooth',      damping: .06, rotate: 1,   cursor: true,  focus: null },
  pivot:     { name: 'Pivot',       damping: .1,  rotate: 1,   cursor: true,  focus: 'jump' },
  cinematic: { name: 'Cinematic',   damping: .05, rotate: .75, cursor: true,  focus: 'glide' },
};
let cameraStyle = CAMERA_STYLES.game, focusGlide = null;
function setCameraStyle(key) {
  if (!CAMERA_STYLES[key]) key = 'game';
  cameraStyle = CAMERA_STYLES[key];
  controls.dampingFactor = cameraStyle.damping;
  controls.zoomToCursor = cameraStyle.cursor;
  focusGlide = null;
  try { localStorage.setItem('savannaCamera', key); } catch { /* private mode */ }
}
window.CAMERA_STYLES = CAMERA_STYLES; window.setCameraStyle = setCameraStyle;
window.getCameraStyle = () => Object.keys(CAMERA_STYLES).find(k => CAMERA_STYLES[k] === cameraStyle);
try { setCameraStyle(localStorage.getItem('savannaCamera') || 'game'); } catch { setCameraStyle('game'); }
// where a screen point meets the ground (walks along the view ray against the land height)
function groundAt(clientX, clientY) {
  const r = renderer.domElement.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((clientX - r.left) / r.width * 2 - 1, -(clientY - r.top) / r.height * 2 + 1), camera);
  const o = ray.ray.origin, d = ray.ray.direction, p = new THREE.Vector3();
  const above = (s) => { p.copy(o).addScaledVector(d, s); return p.y - Math.max(land.height(p.x, p.z), SEA); };
  let a = 0, s = 1;
  while (s < 20000) {
    if (above(s) < 0) { let b = s; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (above(m) < 0) b = m; else a = m; } above(b); return p.clone(); }
    a = s; s *= 1.25;
  }
  return null;
}
function focusOn(clientX, clientY) {
  if (!cameraStyle.focus) return;
  const hit = groundAt(clientX, clientY);
  if (!hit) return;
  if (cameraStyle.focus === 'jump') { controls.target.copy(hit); controls.update(); }
  else focusGlide = { from: controls.target.clone(), to: hit, start: performance.now() };
}
renderer.domElement.addEventListener('dblclick', (e) => { if (e.pointerType !== 'touch') focusOn(e.clientX, e.clientY); });
{ let lastTap = 0, lastXY = [0, 0];
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') return;
    const now = performance.now();
    if (now - lastTap < 300 && Math.hypot(e.clientX - lastXY[0], e.clientY - lastXY[1]) < 25) { focusOn(e.clientX, e.clientY); lastTap = 0; }
    else { lastTap = now; lastXY = [e.clientX, e.clientY]; }
  });
}
light = new Lighting(scene, renderer, camera, controls, hemi, sun);
scene.fog.color.copy(light.fogColor);
const aerial = new AerialLook(scene);          // height haze + sky dome (shared with the flight game)
const superWater = createSuperWater(renderer, scene, SEA);
for(const name of ['uTime','uStorm','uShoreFoam','uSwellScale','uSwellSize','uSwellDir','tSurfVariation','tShoreDetail','tShoreFlow','tShoreFoam','uShoreDetailRect']){
  if(superWater.uniforms[name])material.userData.uniforms[name]=superWater.uniforms[name];
}
material.userData.uniforms.uSeaY.value = SEA;   // wet sand band (ground-material.js)   // Super Water look: FFT sea waves
const toonWater = createToonWater({renderer,scene,ground:material,legacy:superWater,getLand:()=>land,getBoats:()=>{const plane=seaPlaneBoat();return plane?[plane]:life.boats.boats;},onPixelRatioChange:()=>resize(),
  onSceneChange:S=>{
    editor.settings.skyHour=S.hour;editor.settings.skyPreset=S.hour<6||S.hour>=21?'night':S.hour>=17.5||S.hour<8?'dusk':'day';editor.settings.manualSun=false;
    editor.settings.domeCloudCoverage=S.clouds;
    for(const prefix of ['cloudsLow','cloudsHigh','cloudsLowTower','cloudsGiant','cloudsLowBank','cloudsBillboard'])editor.settings[prefix+'Opacity']=Math.min(1,S.clouds/.3);
    editor.settings.showClouds=S.clouds>0;
    atmosphere.weather=S.rain>.001?'rain':'clear';$('weatherSel').value=atmosphere.weather;
    light.setWeather(atmosphere.weather);light.setHour(S.hour);rain.lines.visible=S.rain>.001;
    editor.apply();editor.save();saveAtmosphere();
  }});
const shoreDepth = createShoreDepth(superWater.uniforms, SEA);
const shoreDepthDetail = createShoreDepth(superWater.uniforms, SEA, { tex: 'tShoreDetail', rect: 'uShoreDetailRect', step: 2, onSample: m => superWater.breakers?.setShore(m.segments, m.surface) });
const shoreDepthFar = createShoreDepth(superWater.uniforms, SEA, { tex: 'tShoreFar', rect: 'uShoreFarRect', step: 32 });   // soft far coastlines (sea.js)
const lakeReflection = createLakeReflection(renderer, scene, superWater);
// the water editor's Wave detail IS Render quality: one setting, so the two always match
const waterEditor = createWaterEditor({ water: superWater, toonWater, light, quality: { get: () => atmosphere.quality, set: mode => setQuality(mode) } });
$('waterEditorBtn').onclick = () => waterEditor.toggle();
const stars=createStars(scene);
light.onSky = (t, dir, weather) => { aerial.setDay(t, dir, weather); superWater.setDay(t, dir, weather); stars.setDay(t, weather); clouds.setDay(t,dir,weather); };
const clouds = new WorldClouds(scene);clouds.configure(atmosphere);
const rain=makeRain(qualityFor('detailed').rainDrops);rain.lines.name='weather_rain';rain.lines.renderOrder=5;scene.add(rain.lines);
const rainWater=bindRainWater(rain,SEA);
{ const ws = $('wStyle'); if (ws) { const BIOME = { meadow: 'Countryside meadows', seaside: 'Harbour coast', storybook: 'Storybook timber', alpine: 'Alpine mountains', mediterranean: 'Adriatic coast', nordic: 'Nordic', dutch: 'Tulip fields', candy: 'Fairy pastel', japan: 'Japanese valley', greek: 'Greek islands', desert: 'Desert oasis', cotswold: 'English Cotswolds', savanna: 'Savanna', jungle: 'Tropical jungle' }; for (const k of THEME_KEYS) ws.add(new Option(BIOME[k] || THEMES[k].label, k)); ws.onchange = e => { terrain.setStyle(ws.value); horizonTerrain.refresh(); if (e && seedForBiome(ws.value) !== seed) go(seedForBiome(ws.value)); }; } }
light.onHour = t => rain.setDay(t);
{ const sel = $('hourSel'); if (sel) { for (const k in TIMES) sel.add(new Option(TIMES[k].label, TIMES[k].h)); sel.value = TIMES.morning.h; light.setHour(TIMES.morning.h); sel.onchange = () => light.setHour(+sel.value); } else light.setHour(10); }
light.setWeather(atmosphere.weather);rain.lines.visible=atmosphere.weather==='rain';
const keys = new Set();
addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') keys.add(e.key.toLowerCase()); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
let flying = false;
let waterWanted = null;   // Savanna painted water switch (see frame loop)
const SAV2_NO_OCEAN = tmode === 'island-savanna2' && params.get('ocean') !== '1';   // Savanna 2 without the sea (frame loop)
let flightSpeed = 85;
const flightDir = new THREE.Vector3();
let flightPointer = null;
let flightYawDelta = 0, flightPitchDelta = 0;

renderer.domElement.addEventListener('pointerdown', e => {

});
addEventListener('pointermove', e => {
  if (placing && !flying) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(terrain.group.children, false)[0];
    if (hit) updatePlacementPreview(hit.point);
    else if (previewGroup) previewGroup.visible = false;
  }
});
addEventListener('pointerup', () => { flightPointer = null; });
addEventListener('pointercancel', () => { flightPointer = null; });

let preparing=true,worldReady=false,prepareStarted=performance.now(),prepareToken=0,compileStarted=false,modelWarmed=0;
let prepScore=0;   // shown next to the loading message, so a stuck load shows where it stopped
function setPreparationStatus(message){const label=$('preflight-status'),text=message+'  '+prepScore+'%';if(label.dataset.err)return;if(label.textContent!==text)label.textContent=text;}
function beginPreparation(){
  preparing=true;worldReady=false;compileStarted=false;modelWarmed=0;terrainWaiting=1;prepareStarted=performance.now();prepareToken++;
  $('preflight').hidden=false;$('preflight-progress').value=0;prepScore=0;setPreparationStatus('Loading the starting landscape…');$('preflight-explore').hidden=true;
  controls.enabled=false;$('view').setAttribute('aria-busy','true');
}
function finishPreparation(){
  preparing=false;controls.enabled=true;$('preflight').hidden=true;$('view').setAttribute('aria-busy','false');
  if(startLocked&&tmode==='island-savanna2'){startLocked=false;setSceneLocked(true);}
}
$('preflight-explore').onclick=finishPreparation;
// Loading screen: play starts only when everything in view is really built (all ground pieces in the view radius,
// far land + its picture, sea, villages, animals, plane) and their shaders are warmed, so nothing pops in after it.
let terrainWaiting=1;
function startState(){
  const T=terrain;let wantN=0,built=0;
  if(worldReady)for(const [k,w] of T.want){if(w.prefetch)continue;wantN++;if(T.chunks.has(k)&&T.groundTiles.rendered.has(k))built++;}
  let dirty=false;for(const t of T.groundTiles.tiles.values())if(t.dirty){dirty=true;break;}
  if(!dirty)for(const t of T.treeTiles.tiles.values())if(t.dirty){dirty=true;break;}
  // our clipmap ground (Gemini Terrain) is there at once: do not wait for the sandbox's ground pieces or far land; trees and paint fill in as pieces arrive
  const ours=!!globalThis.__ourGround;
  const ground=ours?worldReady&&!!ourGround:worldReady&&wantN>0&&built===wantN&&terrainWaiting===0&&!T.arrived?.length&&!dirty;
  const horizon=ours?true:tmode==='homeland'?!!farTerrain.mesh:!!horizonTerrain.mesh&&!horizonTerrain.busy&&!horizonTerrain.pending&&!nearAtlas.busy;
  const scenic=tmode==='island-savanna2';
  const water=SAV2_NO_OCEAN||(scenic&&editor.settings.showWater===false)||!toonWater.enabled||toonWater.active;   // no ocean on Savanna 2: nothing to wait for
  const town=scenic||!!villages.res&&!!villages.settled;
  const model=scenic||editor.player.isModelReady();
  const life_=scenic||worldReady&&(life.noFauna=tmode.startsWith('island-'),life.prepareStep());
  return {ground,horizon,water,town,model,life:life_,wantN,built,all:ground&&horizon&&water&&town&&model&&life_};
}
function updatePreparation(){
  if(!preparing)return;
  const age=performance.now()-prepareStarted,S=startState();
  const score=Math.round((S.wantN?S.built/S.wantN:0)*60+(S.ground?5:0)+(S.horizon?8:0)+(S.water?6:0)+(S.town?6:0)+(S.model?5:0)+(S.life?5:0)+(modelWarmed?5:0));
  prepScore=score;if(+$('preflight-progress').value!==score)$('preflight-progress').value=score;
  if(S.all&&!compileStarted){
    compileStarted=true;const token=prepareToken,target=renderer.getRenderTarget(),modelVisible=editor.player.playerGrp.visible,animalsVisible=life.animals.group.visible,peopleVisible=life.people.group.visible;
    setPreparationStatus('Warming up the graphics…');
    renderer.setRenderTarget(post.target);
    let warm;try{
      if(tmode==='island-savanna2')warm=Promise.all([renderer.compileAsync(scene,camera),post.prepareShaders(true)]);
      else{editor.player.playerGrp.visible=true;life.animals.group.visible=true;life.people.group.visible=true;warm=Promise.all([renderer.compileAsync(scene,camera),renderer.compileAsync(editor.player.playerGrp,camera,scene),renderer.compileAsync(life.animals.group,camera,scene),renderer.compileAsync(life.people.group,camera,scene),post.prepareShaders()]);}
    }catch(err){console.warn('Flight shader warm-up unavailable',err);warm=Promise.resolve();}finally{editor.player.playerGrp.visible=modelVisible;life.animals.group.visible=animalsVisible;life.people.group.visible=peopleVisible;renderer.setRenderTarget(target);}
    Promise.resolve(warm).then(()=>{if(token===prepareToken)modelWarmed=performance.now();},()=>{if(token===prepareToken)modelWarmed=performance.now();});
  }
  // finish only while everything is still ready (a village found late redoes its ground) and a few frames have been drawn after the warm-up
  if(modelWarmed&&S.all){setPreparationStatus('Your starting area is ready.');if((globalThis.__ourGround||age>=5000)&&performance.now()-modelWarmed>400)finishPreparation();}
  else if(!worldReady)setPreparationStatus('Loading the starting landscape…');
  else if(!S.ground)setPreparationStatus('Building the land around you… ('+S.built+' of '+S.wantN+' pieces)'+(terrain.workerError?' ['+terrain.workerError+']':''));
  else if(!S.horizon)setPreparationStatus('Painting the far hills…');
  else if(!S.water)setPreparationStatus('Filling the sea…');
  else if(!S.town)setPreparationStatus('Building the villages…');
  else if(!S.life)setPreparationStatus('Preparing wildlife…');
  else if(!S.model)setPreparationStatus('Loading the flight model…');
  else if(!modelWarmed)setPreparationStatus('Warming up the graphics…');
  // safety only: if something never finishes (very slow device), let the player in after a minute
  if(age>60000&&$('preflight-explore').hidden){$('preflight-explore').hidden=false;}
}
// Fast travel cover (user 2026-11-10: "when you change location you see the blocks"): a jump far away puts the camera
// there at once behind the loading screen, and the screen lifts when the land around the new place is built
// (all ground pieces in view, far hills, near ground picture). Short hops still glide as before.
let arriving=false,arriveStarted=0;
const TRAVEL_COVER_FROM=700;   // metres: nearer than this the land is already built around you
function travel(target,pos,secs){
  setSceneLocked(false);
  if(preparing||Math.hypot(pos.x-camera.position.x,pos.z-camera.position.z)<TRAVEL_COVER_FROM){glide(target,pos,secs);return;}
  glideJob=null;controls.target.copy(target);camera.position.copy(pos);controls.update();
  arriving=true;arriveStarted=performance.now();
  $('preflight-title').textContent='Travelling';$('preflight').hidden=false;$('preflight-progress').value=0;$('preflight-explore').hidden=true;
  setPreparationStatus('Building the land around you…');controls.enabled=false;$('view').setAttribute('aria-busy','true');
}
function updateArrival(){
  if(!arriving)return;
  const age=performance.now()-arriveStarted,S=startState();
  const score=Math.round((S.wantN?S.built/S.wantN:0)*85+(S.ground?5:0)+(S.horizon?10:0));
  if(+$('preflight-progress').value!==score)$('preflight-progress').value=score;
  setPreparationStatus(!S.ground?'Building the land around you… ('+S.built+' of '+S.wantN+' pieces)':'Painting the far hills…');
  // the first half second the game has not yet worked out what the new place needs; 45 s = safety on a very slow device.
  // Measured on the PC (work/perf120/travel-timeline.cjs): ground pieces done ~7 s, near ground picture ~17 s, far hills ~25 s.
  if((age>500&&S.ground&&S.horizon)||age>45000){
    arriving=false;controls.enabled=true;$('preflight').hidden=true;$('preflight-title').textContent='Preparing your flight';$('view').setAttribute('aria-busy','false');
  }
}
let inMapView = false;
let inSatelliteView=false,savedSatelliteCam=null;
let savedGroundCam = null;
function leaveSatellite(){
  if(!inSatelliteView)return;
  inSatelliteView=false;
  controls.minPolarAngle=savedSatelliteCam?.min??0;
  controls.maxPolarAngle=savedSatelliteCam?.max??Math.PI*.495;
  $('top-satellite-btn').setAttribute('aria-pressed','false');
}

if ($('btnMap')) {
  $('btnMap').onclick = () => {
    leaveSatellite();
    if(flying){editor.setFlying(false);flying=false;}
    inMapView = !inMapView;
    $('btnMap').classList.toggle('on', inMapView);
    $('btnMap').textContent = inMapView ? 'Return to Ground' : '3D Overview';
    if (inMapView) {
      if (flying) {
        flying = false;
        $('btnFly').textContent = 'Flight Cam: OFF';
        $('btnFly').classList.remove('on');
        controls.enabled = true;
      }
      savedGroundCam = { pos: camera.position.clone(), target: controls.target.clone() };
      glide(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 21000, 3800));
      say('3D overview: scroll in to explore the landscape.');
    } else {
      if (savedGroundCam) glide(savedGroundCam.target, savedGroundCam.pos);
      say('Back on the ground.');
    }
  };
}
// smooth camera move (used by the map view button and town jumps)
let glideJob = null;
function glide(target, pos, secs = 1.4) {
  setSceneLocked(false);
  glideJob = { t: 0, secs, t0: controls.target.clone(), p0: camera.position.clone(), t1: target.clone(), p1: pos.clone() };
}
function stepGlide(dt) {
  if (!glideJob) return false;
  const g = glideJob; g.t = Math.min(1, g.t + dt / g.secs);
  const e = g.t * g.t * (3 - 2 * g.t);
  // go up in a curve (height eased in log space), so a long trip never skims the ground
  const lerpLog = (a, b) => Math.exp(Math.log(Math.max(1, a)) + (Math.log(Math.max(1, b)) - Math.log(Math.max(1, a))) * e);
  controls.target.lerpVectors(g.t0, g.t1, e);
  camera.position.lerpVectors(g.p0, g.p1, e);
  camera.position.y = lerpLog(g.p0.y, g.p1.y);
  controls.update();
  if (g.t >= 1) glideJob = null;
  return true;
}

$('btnFly').onclick=()=>editor.setFlying(!editor.isFlying());

const isWaterMesh=o=>{if(!o.isMesh)return false;const mt=Array.isArray(o.material)?o.material[0]:o.material;return mt===flatWater||(mt?.isShaderMaterial&&/uLake|uRiver|uFft/.test(mt.fragmentShader||''));};
function setWaterMeshes(on){scene.traverse(o=>{if(isWaterMesh(o))o.visible=on;});}
$('top-water-btn').onclick=()=>{
  editor.settings.showWater=!editor.settings.showWater;editor.apply();editor.save();
  setWaterMeshes(editor.settings.showWater);
  $('top-water-btn').setAttribute('aria-pressed',String(editor.settings.showWater));
  say(editor.settings.showWater?'Water on.':'Water off (faster).');
};
setInterval(()=>{try{   // keeps new lake/river pieces that stream in hidden while water is off
  const on=editor.settings.showWater!==false;
  $('top-water-btn').setAttribute('aria-pressed',String(on));
  if(!on){editor.apply();setWaterMeshes(false);}
}catch{}},1500);
// top-bar Trees / Grass texture buttons (saved with the other settings; off = faster)
function applyTreesGrass(){
  const trees=editor.settings.showTrees!==false,grass=editor.settings.showGrassTex!==false;
  terrain.setTreesVisible(trees);material.userData.uniforms.uGrassTex.value=grass?1:0;
  $('top-trees-btn').setAttribute('aria-pressed',String(trees));$('top-grass-btn').setAttribute('aria-pressed',String(grass));
}
$('top-trees-btn').onclick=()=>{editor.settings.showTrees=editor.settings.showTrees===false;editor.save();applyTreesGrass();say(editor.settings.showTrees?'Trees on.':'Trees off (faster).');};
$('top-grass-btn').onclick=()=>{editor.settings.showGrassTex=editor.settings.showGrassTex===false;editor.save();applyTreesGrass();say(editor.settings.showGrassTex?'Grass texture on.':'Grass texture off (faster).');};
$('top-satellite-btn').onclick=()=>{
  if(!inSatelliteView){
    if(editor.isFlying())editor.setFlying(false);
    inMapView=false;$('btnMap').classList.remove('on');$('btnMap').textContent='3D Overview';
    savedSatelliteCam={pos:camera.position.clone(),target:controls.target.clone(),min:controls.minPolarAngle,max:controls.maxPolarAngle,godMode:editor.settings.godMode};
    const focus=controls.target.clone();focus.y=Math.max(0,land.height(focus.x,focus.z));
    const height=Math.min(15000,Math.max(1600,camera.position.distanceTo(focus)*2));
    controls.minPolarAngle=controls.maxPolarAngle=0;inSatelliteView=true;
    glide(focus,new THREE.Vector3(focus.x,focus.y+height,focus.z),.7);
    say('Satellite view: straight down. Drag to pan; wheel to zoom.');
  }else{
    leaveSatellite();
    glide(savedSatelliteCam.target,savedSatelliteCam.pos,.7);say('Back to perspective.');
  }
  $('top-satellite-btn').setAttribute('aria-pressed',String(inSatelliteView));
};
// "Places" button, top centre (Savanna 2): jump to the spots in SAVANNA-MAP-PLAN.md (places-menu.js)
if(tmode==='island-savanna2')import('./places-menu.js').then(m=>m.createPlacesMenu({go:p=>{
  leaveSatellite();if(editor.isFlying())editor.setFlying(false);
  const [cx,cz,up]=p.cam,[lx,lz]=p.look;
  travel(new THREE.Vector3(lx,Math.max(0,land.height(lx,lz))+2,lz),new THREE.Vector3(cx,Math.max(0,land.height(cx,cz))+up,cz),.01);
  // ready scenes (owner 2026-11-21): the place's herds wait at home, and Water comes on for the view. The automatic Savanna 2
  // water rule in the frame loop stays; waterWanted is set to what it would pick now, so it only acts on its next real change.
  savannaAnimals?.gather?.(lx,lz);
  if(editor.settings.showWater===false){editor.settings.showWater=true;editor.apply();setWaterMeshes(true);$('top-water-btn').setAttribute('aria-pressed','true');}
  waterWanted=params.get('water')!=='0';
}}));
let groundSlow = 1;   // set at the end of look(): 0.75 near the ground, 1 up high
let rideG = null;     // Savanna painted: ground height under the circled point last frame (the view follows its changes only)
function look(dt) {
  if(sceneLocked&&!flying){rideG=null;return;}
  if(preparing){rideG=null;controls.update();return;}
  if(flying){rideG=null;editor.stepFlight(dt);camera.getWorldDirection(flightDir);cam.x=camera.position.x;cam.z=camera.position.z;cam.y=camera.position.y;return;}
  if (stepGlide(dt)) { rideG = null; cam.x = controls.target.x; cam.z = controls.target.z; cam.y = camera.position.y; return; }
  const t = controls.target, dist = camera.position.distanceTo(t);
  // W A S D / arrows slide the point over the ground (Shift = fast), Q / E circle left / right
  const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const sav2 = land.mode === 'island-savanna2';
  // Savanna painted (owner 2026-11-17 "slower and more precise close to ground, to set up a scene"): keys move at a
  // speed set by the height above the ground (walking pace in the grass), not by the distance to the circled point
  const aglNow = savannaCameraHeight();
  const cozy = sav2 && viewingMode === 'slow';
  // E / Q (or Page Up / Page Down): straight up / down, camera and circled point together (F is taken: flight on/off)
  const u = sav2 ? (keys.has('e') || keys.has('pageup') ? 1 : 0) - (keys.has('q') || keys.has('pagedown') ? 1 : 0) : 0;
  if (u) { const dyu = u * (1 + Math.max(0, aglNow) * 0.6) * (keys.has('shift') ? 4 : 1) * dt; t.y += dyu; camera.position.y += dyu; }
  if (f || r) {
    const dx = t.x - camera.position.x, dz = t.z - camera.position.z, l = Math.hypot(dx, dz) || 1;
    const sp = (cozy ? 1.45 : sav2 ? 5 + Math.max(0, aglNow) * .9 : (.6 + dist * .9) * groundSlow) * (keys.has('shift') ? (cozy ? 1.5 : 4) : 1) * dt;
    const mx = (dx / l * f - dz / l * r) * sp, mz = (dz / l * f + dx / l * r) * sp;
    t.x += mx; t.z += mz; camera.position.x += mx; camera.position.z += mz;
  }
  if(inSatelliteView||editor.settings.godMode){controls.update();cam.x=camera.position.x;cam.z=camera.position.z;cam.y=camera.position.y;return;}
  // the circled point rides the ground height AVERAGED over a patch and eased slowly, so bumps never jolt the view
  let g = 0; for (let i = 0; i < 9; i++) g += Math.max(land.height(t.x + ((i % 3) - 1) * 40, t.z + (((i / 3) | 0) - 1) * 40), SEA);
  g /= 9;
  if (sav2) {
    // Savanna painted (owner 2026-11-17 "it auto moves me to the ground"): never pull the view down to the ground; only
    // follow the land's rise and fall under the circled point as you move, so a height you set stays where you put it
    if (rideG === null || Math.abs(g - rideG) > 150) rideG = g;
    const dy = g - rideG; rideG = g;
    t.y += dy; camera.position.y += dy;
  } else {
    const dy = (g - t.y) * (1 - Math.exp(-dt * 1.5));
    t.y += dy; camera.position.y += dy;
  }
  if (focusGlide) {   // Cinematic camera style: the turning point glides to the double-tapped spot
    const a = Math.min(1, (performance.now() - focusGlide.start) / 550), s = a * a * (3 - 2 * a);
    t.lerpVectors(focusGlide.from, focusGlide.to, s);
    if (a === 1) focusGlide = null;
  }
  controls.update();
  const cg = Math.max(land.height(camera.position.x, camera.position.z), SEA) + (PAINTED_SAVANNA ? 0.7 : 4);   // Savanna 2: down to 0.7 m above the grass (owner: can't go low)
  if (camera.position.y < cg) {
    const lift = cg - camera.position.y;
    if (sav2) { camera.position.y = cg; t.y += lift; camera.updateMatrixWorld(); }
    else camera.position.y += lift * (1 - Math.exp(-dt * 8));
  }
  cam.x = t.x; cam.z = t.z; cam.y = camera.position.y;
  // push the near clip out when high up: far more depth precision, so water and shore stop flickering
  const agl = camera.position.y - Math.max(land.height(camera.position.x, camera.position.z), SEA);
  const near = Math.min(80, Math.max(sav2 ? .12 : 1, agl * .08));
  if (Math.abs(near - camera.near) > camera.near * 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
  // near the ground, moving is 25% slower (drag, pinch and keys), easing in below 120 m (owner 2026-11-16: hard to adjust on the phone)
  groundSlow = 1 - 0.25 * (1 - THREE.MathUtils.smoothstep(agl, 30, 120));
  // Savanna painted: much finer near the ground for setting up a scene: about a quarter speed under ~3 m, half at
  // ~20 m, full from ~120 m; turning too (owner 2026-11-17)
  if (sav2) groundSlow = 0.25 + 0.75 * Math.sqrt(THREE.MathUtils.smoothstep(agl, 1, 120));
  controls.panSpeed = sav2 && !cozy ? Math.max(.75, groundSlow) : groundSlow;
  controls.zoomSpeed = 1.2 * controls.panSpeed * (cameraStyle.zoom ?? 1);
  controls.rotateSpeed = (sav2 ? 0.45 + 0.55 * groundSlow : 1) * cameraStyle.rotate;
}

// ------------------------------------------------ villages: click the ground
$('vTheme').innerHTML = '<option value="random">Random</option>' + THEME_KEYS.map(k => `<option value="${k}">${THEMES[k].label}</option>`).join('');
let placing = false;
let placementSeed = 1;

// ------------------------------------------------ village placement preview box & outline
const previewGroup = new THREE.Group();
previewGroup.visible = false;
scene.add(previewGroup);

const EDGE_SEGS = 24;
const totalOutlinePts = EDGE_SEGS * 4 + 1;
const outlinePos = new Float32Array(totalOutlinePts * 3);
const outlineGeo = new THREE.BufferGeometry();
outlineGeo.setAttribute('position', new THREE.BufferAttribute(outlinePos, 3));
const outlineMat = new THREE.LineBasicMaterial({ color: '#ffe044', linewidth: 3, transparent: true, opacity: 0.95 });
const outlineLine = new THREE.Line(outlineGeo, outlineMat);
previewGroup.add(outlineLine);

// 4 Corner Posts (vertical lines at the 4 corners so the box volume is clear in 3D)
const cornerPostsGeo = new THREE.BufferGeometry();
const cornerPostsPos = new Float32Array(4 * 2 * 3);
cornerPostsGeo.setAttribute('position', new THREE.BufferAttribute(cornerPostsPos, 3));
const cornerPostsMat = new THREE.LineBasicMaterial({ color: '#ffe044', linewidth: 2, transparent: true, opacity: 0.9 });
const cornerPosts = new THREE.LineSegments(cornerPostsGeo, cornerPostsMat);
previewGroup.add(cornerPosts);

// Translucent wash plane showing the flat spot core & shoulder
const washGeo = new THREE.RingGeometry(0, 1, 36);
const washMat = new THREE.MeshBasicMaterial({ color: '#ffe044', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
const washMesh = new THREE.Mesh(washGeo, washMat);
washMesh.rotation.x = -Math.PI / 2;
previewGroup.add(washMesh);

// Center marker
const centerMarkerGeo = new THREE.BufferGeometry();
const centerMarkerPos = new Float32Array([
  -6, 0, 0,  6, 0, 0,
   0, 0, -6, 0, 0, 6,
   0, 0, 0,  0, 12, 0
]);
centerMarkerGeo.setAttribute('position', new THREE.BufferAttribute(centerMarkerPos, 3));
const centerMarker = new THREE.LineSegments(centerMarkerGeo, new THREE.LineBasicMaterial({ color: '#ffffff', linewidth: 2 }));
previewGroup.add(centerMarker);

let lastHoverPoint = null;

function updatePlacementPreview(hitPoint) {
  if (!placing || !hitPoint) {
    previewGroup.visible = false;
    return;
  }
  lastHoverPoint = hitPoint;
  const size = +$('vSize').value || 24;
  const cx = hitPoint.x, cz = hitPoint.z;
  const checked = villages.placement(cx, cz, {size, seed:placementSeed, theme:$('vTheme').value});
  const E = checked.E, H = checked.H ?? land.levelAt(cx, cz, E * 0.5);
  const isValid = !checked.error;
  const col = isValid ? '#ffe044' : '#ff4444';

  outlineMat.color.set(col);
  cornerPostsMat.color.set(col);
  washMat.color.set(col);

  let idx = 0;
  function addPt(px, pz) {
    const py = land.height(px, pz) + 0.5;
    outlinePos[idx * 3] = px;
    outlinePos[idx * 3 + 1] = py;
    outlinePos[idx * 3 + 2] = pz;
    idx++;
  }

  // Top edge (North: -E to +E at cz - E)
  for (let i = 0; i < EDGE_SEGS; i++) {
    const t = -1 + (2 * i) / EDGE_SEGS;
    addPt(cx + t * E, cz - E);
  }
  // Right edge (East: -E to +E at cx + E)
  for (let i = 0; i < EDGE_SEGS; i++) {
    const t = -1 + (2 * i) / EDGE_SEGS;
    addPt(cx + E, cz + t * E);
  }
  // Bottom edge (South: +E to -E at cz + E)
  for (let i = 0; i < EDGE_SEGS; i++) {
    const t = 1 - (2 * i) / EDGE_SEGS;
    addPt(cx + t * E, cz + E);
  }
  // Left edge (West: +E to -E at cx - E)
  for (let i = 0; i < EDGE_SEGS; i++) {
    const t = 1 - (2 * i) / EDGE_SEGS;
    addPt(cx - E, cz - t * E);
  }
  addPt(cx - E, cz - E);
  outlineGeo.attributes.position.needsUpdate = true;

  // 4 Corner Posts (vertical 3D markers at the 4 footprint corners)
  const corners = [
    [cx - E, cz - E],
    [cx + E, cz - E],
    [cx + E, cz + E],
    [cx - E, cz + E]
  ];
  for (let c = 0; c < 4; c++) {
    const [kx, kz] = corners[c];
    const ky = land.height(kx, kz) + 0.3;
    cornerPostsPos[c * 6] = kx;
    cornerPostsPos[c * 6 + 1] = ky;
    cornerPostsPos[c * 6 + 2] = kz;
    cornerPostsPos[c * 6 + 3] = kx;
    cornerPostsPos[c * 6 + 4] = ky + 14;
    cornerPostsPos[c * 6 + 5] = kz;
  }
  cornerPostsGeo.attributes.position.needsUpdate = true;

  washMesh.scale.set(E * 0.95, E * 0.95, 1);
  washMesh.position.set(cx, H + 0.3, cz);
  centerMarker.position.set(cx, H + 0.35, cz);

  previewGroup.visible = true;
}

if ($('vSize')) {
  $('vSize').addEventListener('change', () => {
    if (placing && lastHoverPoint) updatePlacementPreview(lastHoverPoint);
  });
}

$('vPlace').onclick = () => {
  placing = !placing;
  if (placing) placementSeed = 1 + Math.floor(Math.random() * 99999);
  $('vPlace').classList.toggle('on', placing);
  $('view').classList.toggle('place', placing);
  if (!placing) {
    previewGroup.visible = false;
    lastHoverPoint = null;
  }
  say(placing ? 'Hover to see footprint box, click to place.' : '');
};

let distanceMarker = null;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (distanceMarker?.armed || !placing || !down || e.button !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1));
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(terrain.group.children, false)[0];
  if (!hit) return say('Click on the ground.');
  const theme = $('vTheme').value === 'random' ? THEME_KEYS[Math.floor(Math.random() * THEME_KEYS.length)] : $('vTheme').value;
  const out = villages.add(hit.point.x, hit.point.z, { size: +$('vSize').value, seed: placementSeed, theme });
  if (out.error) return say(out.error);
  previewGroup.visible = false;
  lastHoverPoint = null;
  // The normal streaming queue plans and builds this village without blocking the click.
  persist(); drawList(); say('Village placed. Loading details�');
  placing = false; $('vPlace').classList.remove('on'); $('view').classList.remove('place');
});
function drawList() {
  const custom = villages.specs.filter(s => !s.id.startsWith('town_'));
  const header = $('vListHeader');
  if (header) header.textContent = `My Placed Villages (${custom.length})`;
  $('vList').innerHTML = '';
  if (!custom.length) {
    $('vList').innerHTML = '<div class="empty-tip">No custom villages placed yet.</div>';
    return;
  }
  for (const s of custom) {
    const row = document.createElement('div'); row.className = 'vrow';
    row.innerHTML = `<span><b>Village</b> · ${THEMES[s.theme]?.label || s.theme}</span>`;
    const go = document.createElement('button'); go.textContent = 'Go';
    go.onclick = () => { leaveSatellite();if(editor.isFlying())editor.setFlying(false);travel(new THREE.Vector3(s.x, s.H, s.z), new THREE.Vector3(s.x + s.E * 1.1, s.H + s.E * 0.9, s.z + s.E * 1.1), .01); };
    const rm = document.createElement('button'); rm.textContent = 'Remove';
    rm.onclick = () => { villages.remove(s.id); persist(); drawList(); };
    row.append(go, rm); $('vList').append(row);
  }
}

// ------------------------------------------------ controls
const post = createPost(renderer, scene, camera);
const sceneCache = tmode==='island-savanna2' ? createSavannaSceneCache(renderer, scene, camera) : null;
const lockedLake = sceneCache && createLockedLake(scene, terrain);
let sceneSettings='',scenePhase='',sceneSettleUntil=0,sceneMaintenanceAt=0,sceneCloudShadeAt=0;
let sceneGrassRevision = -1;
function updateSceneCache(now) {
  if(!sceneLocked)return;
  const grassRevision = savannaGrass?.stats.mapRevision ?? -1;
  if (grassRevision !== sceneGrassRevision) {
    sceneGrassRevision = grassRevision;
    sceneCache.invalidate();
  }
  const settings=JSON.stringify([editor.settings,radius,atmosphere.weather,atmosphere.quality,worldTune,savannaGrass?.settings,dbg.grass,terrain.treeNear,terrain.treeBlobsOn,terrain.treeRealShadowsOn,horizonTrees.hidden]);
  const phase=[editor.settings.skyPreset,editor.settings.skyHour,editor.settings.manualSun,editor.settings.sunElevation,editor.settings.sunAzimuth].join('|');
  if(settings!==sceneSettings||phase!==scenePhase){
    sceneCache.invalidate();
    sceneSettleUntil=now+(phase!==scenePhase?1800:120);
    sceneSettings=settings;scenePhase=phase;
  }
}
function drawLockedScene(target) {
  if(performance.now()<sceneSettleUntil||!worldReady||preparing)return false;
  const nightSky=editor.settings.auroraOpacity>.01?null:scene.getObjectByName('night_sky');
  const roots=[ourGround?.group,terrain.group,terrain.treeTiles.group,horizonTrees.group,editor.sky.skyDome,nightSky,superWater.mesh,toonWater.root].filter(Boolean);
  const showGrass = savannaGrass?.group.visible;
  const backdrop = draw => showGrass && savannaGrass.withSceneBackdrop
    ? savannaGrass.withSceneBackdrop(camera, WATER_TIME.value, draw, dbg.grass) : draw();
  const foreground = draw => savannaGrass?.withSceneForeground ? savannaGrass.withSceneForeground(draw) : draw();
  if (isWaterholeShot(savannaShot) && editor.settings.showWater !== false) {
    lockedLake.sync(land);
    return sceneCache.render(target, roots, sun, draw => lockedLake.capture(() => backdrop(draw)),
      draw => lockedLake.draw(() => foreground(draw)));
  }
  return sceneCache.render(target, roots, sun, backdrop, foreground);
}
function setSceneLocked(value) {
  const lock=value&&!!sceneCache&&tmode==='island-savanna2'&&!preparing&&!arriving&&!flying&&!inSatelliteView&&!inMapView;
  if(lock===sceneLocked)return;
  sceneLocked=lock;
  if (!lock) lockedLake?.clear();
  if(lock){glideJob=null;camera.updateMatrixWorld();sceneMaintenanceAt=sceneCloudShadeAt=0;}else if(sun.castShadow)renderer.shadowMap.needsUpdate=true;
  controls.enabled=!lock&&!preparing&&!arriving&&!flying;
  savannaGrass?.setSceneMode(lock);
  updateTuftDistanceControl();
  updateGrassStrokes();
  sceneCache.setLocked(lock);post.setScenePass(lock?drawLockedScene:null);applyPictureSmoothing();
  if (!lock && viewingMode === 'locked') viewingMode = 'slow';
  if (lock) viewingMode = 'locked';
  viewingModeControl?.updateDisplay();
  cameraHeightControl?.disable(lock);
}
function savannaCameraHeight() {
  const p = camera.position;
  return p.y - Math.max(land.height(p.x, p.z), SEA);
}
function placeSavannaShot(shot) {
  if (shot === 'plain') {
    placeSavanna2Opening(land, camera, controls);
    editor.settings.cameraFov = camera.fov;
    return true;
  }
  const view = wildlifeView(land, shot, innerWidth < innerHeight);
  if (!view) return false;
  camera.position.copy(view.position);
  controls.target.copy(view.target);
  camera.fov = editor.settings.cameraFov = view.fov;
  camera.updateProjectionMatrix();
  controls.update();
  camera.updateMatrixWorld();
  return true;
}
function saveSavannaView() {
  const url = new URL(location.href);
  url.searchParams.delete('scene');
  url.searchParams.set('mode', viewingMode);
  if (savannaShot === 'plain') url.searchParams.delete('shot');
  else url.searchParams.set('shot', savannaShot);
  history.replaceState(null, '', url);
}
function clearSavannaShot() {
  savannaShot = 'plain';
  savannaShotControl?.updateDisplay();
}
function setupViewingMode(gui) {
  const state = {
    get mode() { return viewingMode; },
    set mode(value) {
      if (value === 'locked' && (flying || inSatelliteView || inMapView || preparing || arriving)) {
        say('Return to the landscape to lock the view.');
        return;
      }
      setSceneLocked(value === 'locked');
      viewingMode = value;
      if (value === 'fast') clearSavannaShot();
      atmosphere.viewingMode = value;
      saveAtmosphere();
      saveSavannaView();
    },
    get shot() { return savannaShot; },
    set shot(value) {
      if (flying || preparing || arriving || inSatelliteView || inMapView) {
        say('Return to the landscape to choose a wildlife scene.');
        return;
      }
      const fromLake = isWaterholeShot(savannaShot);
      if (!placeSavannaShot(value)) return;
      if (fromLake !== isWaterholeShot(value)) savannaGrass?.refresh();
      glideJob = null;
      rideG = null;
      savannaShot = value;
      if (viewingMode === 'fast' && value !== 'plain') {
        viewingMode = 'slow';
        viewingModeControl?.updateDisplay();
      }
      sceneCache.invalidate();
      saveSavannaView();
    },
    get height() { return Math.round(savannaCameraHeight() * 10) / 10; },
    set height(value) {
      if (sceneLocked || flying || inSatelliteView || inMapView || preparing) return;
      const dy = value - savannaCameraHeight();
      camera.position.y += dy;
      controls.target.y += dy;
      controls.update();
      camera.updateMatrixWorld();
    },
  };
  viewingModeControl = gui.add(state, 'mode', { 'Locked (TV)': 'locked', 'Cozy (slow)': 'slow', 'Explore (fast)': 'fast' }).name('Viewing mode');
  savannaShotControl = gui.add(state, 'shot', SAVANNA_SHOTS).name('Wildlife scene');
  cameraHeightControl = gui.add(state, 'height', .7, 60, .1).name('Camera height (m)').listen();
}
// Soft focus: sharp on what you tapped (an animal is followed as it walks), else on the animal nearest the middle of
// the picture, else on the point the camera turns round. The focus eases over like a lens being pulled.
const lens = { tap: null, dist: 20, pick: null, pickT: 0, down: null, view: { focusView: false } };
if (tmode === 'island-savanna2') globalThis.__softFocus = createSoftFocusPanel(atmosphere, lens.view, { getFocus: () => lens.dist, onChange: () => { lens.tap = null; saveAtmosphere(); } });
const lensV = new THREE.Vector3(), lensBox = new THREE.Box3(), lensRay = new THREE.Raycaster();
function lensAnimals() { return savannaAnimals?.group?.visible ? savannaAnimals.group.children.filter(o => o.visible && !o.isMesh) : []; }
function lensAim(o) { lensBox.setFromObject(o); return lensBox.isEmpty() ? o.getWorldPosition(lensV) : lensBox.getCenter(lensV); }
function lensTap(x, y) {
  const r = renderer.domElement.getBoundingClientRect();
  lensRay.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1), camera);
  const ray = lensRay.ray;
  let best = null, bestD = Infinity;
  for (const o of lensAnimals()) { lensBox.setFromObject(o); const hit = ray.intersectBox(lensBox, lensV); if (hit) { const d = hit.distanceTo(ray.origin); if (d < bestD) { bestD = d; best = o; } } }
  if (best) { lens.tap = { animal: best }; return; }
  // ground: walk along the ray until it goes under the land
  let prev = 0;
  for (let t = 1; t < 4000; t *= 1.06) {
    const p = ray.at(t, lensV);
    if (p.y < Math.max(land.height(p.x, p.z), SEA)) {
      let a = prev, b = t;
      for (let i = 0; i < 12; i++) { const m = (a + b) / 2, q = ray.at(m, lensV); if (q.y < Math.max(land.height(q.x, q.z), SEA)) b = m; else a = m; }
      lens.tap = { point: ray.at(b, new THREE.Vector3()) };
      return;
    }
    prev = t;
  }
  lens.tap = null;   // the sky: back to automatic focus
}
renderer.domElement.addEventListener('pointerdown', e => { lens.down = atmosphere.dof ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
renderer.domElement.addEventListener('pointerup', e => {
  const d = lens.down; lens.down = null;
  if (distanceMarker?.armed || !d || !atmosphere.dof || atmosphere.dofFocusMode === 'manual' || flying) return;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && performance.now() - d.t < 400) lensTap(e.clientX, e.clientY);
});
function updateLens(dt) {
  const on = atmosphere.dof && !flying && !inSatelliteView && !inMapView;
  const back = atmosphere.dofStyle !== 'lens';   // Backdrop only: far blur is smooth, fewer samples do
  if (!on) post.setBands(0, 0);
  post.setLens(on, atmosphere.dofAmount, back ? (IS_PHONE ? 12 : 20) : (IS_PHONE ? 20 : 32), atmosphere.dofMax, lens.view.focusView, back, atmosphere.dofNear);
  if (!on) return;
  if (lens.tap?.animal && !lens.tap.animal.parent) lens.tap = null;   // that animal left the scene
  let want;
  if (atmosphere.dofFocusMode === 'manual') want = atmosphere.dofDistance;
  else if (atmosphere.dofFocusMode === 'centre') {
    // owner 2026-12-03 'autofocus centre' (as in the E:\Z REA\dof demo): sharp on whatever is in the middle of the picture,
    // an animal there first, else the ground; looked up ten times a second, the focus then eases there
    lens.pickT -= dt;
    if (lens.pickT <= 0 || lens.centreDist === undefined) {
      lens.pickT = .1;
      const r = renderer.domElement.getBoundingClientRect();
      const g = groundAt(r.left + r.width / 2, r.top + r.height / 2);
      let best = g ? camera.position.distanceTo(g) : camera.position.distanceTo(controls.target);
      for (const o of lensAnimals()) {
        const p = lensAim(o), d = camera.position.distanceTo(p);
        if (d > 400 || d > best) continue;
        p.project(camera);
        if (p.z < 1 && Math.abs(p.x) < .08 && Math.abs(p.y) < .12) best = d;
      }
      lens.centreDist = best;
    }
    want = lens.centreDist;
  }
  else if (lens.tap?.animal) want = camera.position.distanceTo(lensAim(lens.tap.animal));
  else if (lens.tap?.point) want = camera.position.distanceTo(lens.tap.point);
  else {
    lens.pickT -= dt;
    if (lens.pickT <= 0) {   // four times a second: the animal nearest the middle of the picture, within 250 m
      lens.pickT = .25; lens.pick = null;
      let best = Infinity;
      for (const o of lensAnimals()) {
        const p = lensAim(o), d = camera.position.distanceTo(p);
        if (d > 250) continue;
        p.project(camera);
        if (p.z > 1 || Math.abs(p.x) > .9 || Math.abs(p.y) > .95) continue;
        const score = Math.abs(p.x) + .5 * Math.abs(p.y) + d / 400;
        if (score < best) { best = score; lens.pick = o; }
      }
    }
    want = lens.pick?.parent ? camera.position.distanceTo(lensAim(lens.pick)) : camera.position.distanceTo(controls.target);
  }
  lens.dist += (want - lens.dist) * (1 - Math.exp(-dt * 4));
  window.__lensFocus = lens.dist;   // read by test scripts only
  post.setLensFocus(lens.dist, atmosphere.dofDepth);
  // Lower detail far away (graded-render.js): half size where the blur is at least 4 px, quarter size from 8 px,
  // so the coarser pixels always sit under enough blur. Same blur sum as atmosphere-post.js lensCoc (behind the focus).
  if (atmosphere.dofGraded === false || lens.view.focusView) { post.setBands(0, 0); return; }
  const u = post.uniforms, F = u.uLensFocus.value, R = u.uLensRange.value, K = u.uLensK.value, M = u.uLensMax.value, N = u.uLensNear.value;
  const reach = (px) => {
    if (K <= 0 || M < px) return Infinity;
    for (let z = Math.max(F + R, 1); z < camera.far; z *= 1.03) {
      const t = N > 0 ? Math.min(1, Math.max(0, (z - N) / (N * .25 + 1))) : 1, ramp = N > 0 ? t * t * (3 - 2 * t) : 1;
      if (Math.min(Math.max(z - F - R, 0) / z * K, M) * ramp >= px) return z;
    }
    return Infinity;
  };
  // 4 / 8 px, not 2 / 4 (owner screenshots 2026-11-21): thin grass blades drop out at half size, so the half-size band
  // must start where the blur already turns blades into a soft mass, or a flat strip shows behind the animals
  const d1 = Math.max(reach(4), 10), d2 = Math.max(reach(8), d1 + 10);
  post.setBands(d1, d2);
}
const dslrFocus = new THREE.Vector3();
villages.compileTarget = () => post.target;
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); if (post) post.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function saveAtmosphere(){try{localStorage.setItem('vg.v3.atmosphere',JSON.stringify(atmosphere));}catch{}}
// Character toon: flat colours like the characters (little grain, wear or bumpiness); other styles keep the full painted surface
function toonLook(){const toon=TOON_LINES.value>.5;GRAIN.value=toon?.25:1;WEATHERING.value=toon?.3:1;RELIEF.value=toon||atmosphere.quality==='fast'?0:1;}
if(VALLEY_SCALE_DEFAULT<1){const row=$('fullSizeRow'),box=$('fullSizePicture');row.hidden=false;box.onchange=()=>{VALLEY_SCALE=box.checked?1:VALLEY_SCALE_DEFAULT;applyQuality();};}   // valley sandbox on computers: go back to 100 % and again to the 75 % default
function applyPictureSmoothing(){
  const high=atmosphere.quality==='detailed';
  const oldAA=high&&atmosphere.res!=='low'&&(requestedSamples==='1'||(!IS_PHONE&&requestedSamples!=='0'))?4:0;
  const chosen=sceneLocked?'edge':atmosphere.smoothing;
  // phone on Auto: the cheap edge smoothing pass too (owner 2026-11-20: "over sharpening on my phone"; Auto gave a phone no smoothing at all)
  post.setEdgeSmoothing(tmode==='island-savanna2'&&(chosen==='edge'||(IS_PHONE&&chosen==='auto')));
  post.setSamples(tmode!=='island-savanna2'||chosen==='auto'?oldAA:atmosphere.res==='low'||(IS_PHONE&&requestedSamples!=='1')?0:chosen==='2'?2:chosen==='4'?4:0);
}
function applyQuality(){
  const fast=atmosphere.quality==='fast',high=atmosphere.quality==='detailed';
  toonLook();
  SAND_SHIMMER.value=fast?0:1;
  renderer.setPixelRatio(qualityRatio(atmosphere.quality));   // computer: full sharpness; phone: capped at 1.5 (user OK 2026-10-09); Fast: full picture, smaller sea only
  toonWater.applyMenu(atmosphere.quality,qualityRatio(atmosphere.quality),waterScale(atmosphere.quality));
  post.setStrength(fast?0:atmosphere.blur);post.setLite?.(fast&&IS_PHONE);applyPictureSmoothing();
  const shadowSize=+params.get('shadow')||(fast?1024:high?3072:2048);   // &shadow=2048: smaller sun shadow map (phone test)
  horizonTerrain.woods=horizonTrees.setup(fast?'fast':'balanced');horizonTerrain.setQuality(fast?'fast':high?'detailed':'balanced');nearAtlas.setQuality(fast?'fast':'balanced');
  terrain.setQuality(atmosphere.quality);villages.setQuality(atmosphere.quality);
  superWater.setQuality(atmosphere.quality);lakeReflection.setQuality(atmosphere.quality);
  stars.setQuality(atmosphere.quality);rain.setCount(qualityFor(atmosphere.quality).rainDrops);
  clouds.setQuality(atmosphere.quality);life.setQuality(atmosphere.quality);
  renderer.shadowMap.autoUpdate=false;
  if(params.get('shadows')==='0')sun.castShadow=false;   // &shadows=0: no sun shadows (phone white-glow test, owner 2026-11-16)
  if(sun.shadow.mapSize.x!==shadowSize){sun.shadow.mapSize.set(shadowSize,shadowSize);sun.shadow.map?.dispose();sun.shadow.map=null;}
  resize();$('blurAmount').disabled=fast;
  softnessControl?.disable(fast);
}
{
  const show=()=>{$('forestValue').textContent=`${Math.round(worldTune.forest*100)}%`;$('fieldsValue').textContent=worldTune.fields.toFixed(1);$('densityValue').textContent=`${Math.round((worldTune.density??1)*100)}%`;};
  $('forestAmount').value=Math.round(worldTune.forest*100);$('fieldsAmount').value=Math.round(worldTune.fields*10);$('densityAmount').value=Math.round((worldTune.density??1)*100);show();
  $('riversEnabled').checked=worldTune.rivers;
  $('riversEnabled').onchange=()=>{
    worldTune.rivers=$('riversEnabled').checked;
    try{localStorage.setItem('infWorldTune',JSON.stringify(worldTune));}catch(e){}
    go(seed);
  };
  const apply=()=>{try{localStorage.setItem('infWorldTune',JSON.stringify(worldTune));}catch(e){}
    terrain.setTune(worldTune);horizonTerrain.refresh();villages.setStyle(villages.style||'');};
  $('forestAmount').oninput=()=>{worldTune.forest=+$('forestAmount').value/100;show();};
  $('fieldsAmount').oninput=()=>{worldTune.fields=+$('fieldsAmount').value/10;show();};
  $('densityAmount').oninput=()=>{worldTune.density=+$('densityAmount').value/100;show();};
  $('forestAmount').onchange=$('fieldsAmount').onchange=$('densityAmount').onchange=apply;     // rebuild once, when the slider is let go
}
$('weatherSel').value=atmosphere.weather;$('qualitySel').value=atmosphere.quality;
for(const key of ['cloudStyle','cloudCover']){$(key).value=atmosphere[key];$(key).onchange=()=>{atmosphere[key]=$(key).value;clouds.configure(atmosphere);saveAtmosphere();};}
for(const [id,out,scale] of [['cloudSize','cloudSizeValue',100],['cloudSpeed','cloudSpeedValue',1]]){
  $(id).value=atmosphere[id]*scale;$(out).textContent=`${$(id).value}${scale===100?'%':''}`;
  $(id).oninput=()=>{atmosphere[id]=+$(id).value/scale;$(out).textContent=`${$(id).value}${scale===100?'%':''}`;clouds.configure(atmosphere);saveAtmosphere();};
}
// Distance haze = Sky > Fog > Haze density (one setting, editor.settings.fogHaze; the editor shows its value here)
$('fogAmount').oninput=()=>{editor.settings.fogHaze=+$('fogAmount').value/100;$('fogValue').textContent=`${$('fogAmount').value}%`;editor.save();};
function syncDistanceSoftness() {
  $('blurAmount').value = Math.round(atmosphere.blur * 100);
  $('blurValue').textContent = $('blurAmount').value + '%';
  softnessControl?.updateDisplay();
}
function setDistanceSoftness(value) {
  atmosphere.blur = value / 100;
  syncDistanceSoftness();
  post.setStrength(atmosphere.quality === 'fast' ? 0 : atmosphere.blur);
  saveAtmosphere();
}
syncDistanceSoftness();
$('blurAmount').oninput = () => setDistanceSoftness(+$('blurAmount').value);
$('weatherSel').onchange=()=>{atmosphere.weather=$('weatherSel').value;light.setWeather(atmosphere.weather);rain.lines.visible=atmosphere.weather==='rain';saveAtmosphere();};
// Render quality starts at Detailed (the top) on phone and PC (owner 2026-11-16); only a quality the owner picks by hand is kept
function updateSavannaPresetInAddress(key, value) {
  if (tmode !== 'island-savanna2') return;
  const url = new URL(location.href);
  const legacyKey = { res: 'scale', aa: 'msaa' }[key];
  if (!url.searchParams.has(key) && !(legacyKey && url.searchParams.has(legacyKey))) return;
  url.searchParams.set(key, value);
  if (legacyKey) url.searchParams.delete(legacyKey);
  history.replaceState(null, '', url);
}
function setQuality(mode) {
  atmosphere.quality = mode;
  atmosphere.qualityChosen = true;
  $('qualitySel').value = mode;
  qualityControl?.updateDisplay();
  applyQuality();
  saveAtmosphere();
  updateSavannaPresetInAddress('quality', mode);
  waterEditor.refresh();
}
$('qualitySel').onchange = () => setQuality($('qualitySel').value);
if (tmode === 'island-savanna2' || atmosphere.res === 'medium') {
  $('resSel').add(new Option('85% res', 'medium'), 1);
}
function setResolution(value, persist = true) {
  atmosphere.res = value;
  $('resSel').value = value;
  resolutionControl?.updateDisplay();
  if (persist && tmode === 'island-savanna2') VALLEY_SCALE = 1;
  applyQuality();
  if (persist) {
    saveAtmosphere();
    updateSavannaPresetInAddress('res', value);
  }
}
$('resSel').value = atmosphere.res;
$('resSel').onchange = () => setResolution($('resSel').value);
applyQuality();
// the nearest dry, fairly flat ground to the middle of the map, so every seed starts over land
function startPoint(L) {
  for (let r = 0; r < 12000; r += 120) for (let a = 0; a < 24; a++) {
    const x = Math.cos(a / 24 * 6.283) * r, z = Math.sin(a / 24 * 6.283) * r, h = L.height(x, z);
    if (h > 8 && h < 80 && Math.abs(L.height(x + 20, z) - h) < 6) return { x, z };
  }
  return { x: 0, z: 0 };
}

function updateTownDropdown(villageSpecs) {
  const sel = $('continentTowns');
  const wrap = $('continentTownWrap');
  if (!sel) return;
  if (!villageSpecs || !villageSpecs.length) {
    if (wrap) wrap.style.display = 'none';
    return;
  }
  if (wrap) wrap.style.display = '';
  sel.innerHTML = '<option value="">Jump to town...</option>';
  const tierWeight = { metropolis: 1, city: 2, town: 3, village: 4 };
  const sorted = [...villageSpecs].sort((a, b) => {
    const wa = tierWeight[a.tier] || 5, wb = tierWeight[b.tier] || 5;
    if (wa !== wb) return wa - wb;
    return a.name.localeCompare(b.name);
  });
  for (const s of sorted) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.name} (${s.tier}${s.coastal ? ' port' : ''})`;
    sel.appendChild(opt);
  }
}

if ($('continentTowns')) {
  $('continentTowns').onchange = () => {
    const id = $('continentTowns').value;
    if (!id) return;
    const s = villages.specs.find(v => v.id === id);
    if (!s) return;
    leaveSatellite();if(editor.isFlying())editor.setFlying(false);
    if (inMapView && $('btnMap')) {
      inMapView = false;
      $('btnMap').classList.remove('on');
      $('btnMap').textContent = '3D Overview';
    }
    glide(new THREE.Vector3(s.x, s.H, s.z), new THREE.Vector3(s.x + s.E * 1.3, s.H + s.E * 0.9, s.z + s.E * 1.3), 1.8);
    say('Traveling to the village.');
  };
}

// the trees (sandbox leaf-card trees, tree-shapes.js), made once (built while the continent loads)
setFluffySun(sun);
{const box=$('treeStyle');box.innerHTML=TREE_STYLES.map((n,i)=>`<option value="${i}">${n}</option>`).join('');box.value=String(fluffyStyle());box.onchange=()=>setFluffyStyle(+box.value);}   // tree look, separate from Shading (fluffy-trees.js)
const treesReady = buildTreeShapes({
  paintedStones: tmode.startsWith('island-'),
  paintedAcacia: tmode === 'island-savanna2' && params.get('acacia') !== '0',
  groundBushes: tmode === 'island-savanna2',
}).then(
  r => { setTreeShapes(r); console.log('trees', r.info.join(' | ')); })
  .catch(e => console.error('picked trees failed, using simple trees', e));

async function go(newSeed) {
  setSceneLocked(false);
  beginPreparation();leaveSatellite();glideJob=null;
  if(editor.isFlying())editor.setFlying(false);controls.enabled=false;
  seed = newSeed;
  let continentData = null;
  await treesReady;
  if (tmode === 'homeland') {
    try {
      say(`Generating Homeland continent ${seed}…`);
      continentData = await loadContinent(seed);
    } catch (e) {
      console.error(e);
      finishPreparation();say('Failed to generate continent. Try another seed.');
      return;
    }
  }
  setValleyShadows(tmode.startsWith('island-') && params.get('cloudshadow') !== '0', light, clouds);   // &cloudshadow=0: no cloud shadows (phone white-glow test)
  land = makeLand(seed, tmode, continentData);
  setSavannaLakeLook(superWater, land);
  land.use && land.use.setTune(worldTune);
  terrain.setLand(land);
  horizonTrees.clear();

  if (tmode === 'homeland' && land.villageSpecs && land.villageSpecs.length) {
    if (horizonTerrain.mesh) horizonTerrain.mesh.visible = false;
    const custom = saved();
    const allSpecs = [...land.villageSpecs, ...custom];
    villages.setLand(land, allSpecs);
    farTerrain.start(land, allSpecs, (continentData.features || []));
    if (farTerrain.mesh) farTerrain.mesh.visible = true;
    updateTownDropdown(land.villageSpecs);
    drawList();

    const startTown = land.villageSpecs.find(v => v.name.includes('Wolf')) || land.villageSpecs[0];
    const tx = startTown.x, tz = startTown.z, th = startTown.H;
    controls.target.set(tx, th, tz);
    camera.position.set(tx + startTown.E * 1.4, th + startTown.E * 1.0, tz + startTown.E * 1.4);
    controls.update();
    say('Exploring the Homeland.');
  } else {
    if (farTerrain.mesh) farTerrain.mesh.visible = false;
    const initialSpecs = (land.villageSpecs || []).concat(saved());
    updateTownDropdown(land.villageSpecs && land.villageSpecs.length ? land.villageSpecs : null);
    villages.setLand(land, initialSpecs);
    horizonTerrain.start(land, camera.position.x, camera.position.z);nearAtlas.start(land);
    horizonTerrain.setMask(terrain.groundTiles.rendered, camera.position.x, camera.position.z);
    if (horizonTerrain.mesh) horizonTerrain.mesh.visible = true;
    drawList();
    if (land.mode === 'island-savanna2') {
      if (!placeSavannaShot(savannaShot)) { clearSavannaShot(); placeSavannaShot('plain'); }
    } else {
      const st = startPoint(land);
      let best = -1e9, yaw = 0;
      for (let a = 0; a < 16; a++) {
        const y = a / 16 * 6.283;
        let m = 0;
        for (let d = 300; d <= 2400; d += 300) m += land.height(st.x - Math.sin(y) * d, st.z - Math.cos(y) * d);
        if (m > best) { best = m; yaw = y; }
      }
      const g = Math.max(land.height(st.x, st.z), SEA);
      controls.target.set(st.x, g, st.z);
      camera.position.set(st.x + Math.sin(yaw) * 420, g + 230, st.z + Math.cos(yaw) * 420);
      controls.update();
    }
    say('Endless world: 3D terrain to the horizon.');
  }

  keepAddress();
  $('seed').value = seed;
  $('tmode').value = tmode;worldReady=true;
}
$('seed').value = seed;
$('tmode').value = tmode;
$('tmode').onchange = () => {
  const next=$('tmode').value;
  if((tmode==='island-savanna2')!==(next==='island-savanna2')){
    const url=new URL(location.href);
    url.searchParams.set('terrain',next);
    url.searchParams.delete('scene');
    location.href=url;
    return;
  }
  tmode=next;go(seed);
};
$('seed').onchange = () => go(Math.max(1, Math.floor(+$('seed').value || 1)));
$('rand').onclick = () => go(1 + Math.floor(Math.random() * 999999));
$('dist').value = radius;
function setViewDistance(value) {
  setView(value);
  $('dist').value = value;
  distanceControl?.updateDisplay();
  keepAddress();
}
$('dist').onchange = () => setViewDistance(+$('dist').value);
// write the world into the address but keep every other switch in it (?crops=paint, ?ground=pbr ...), so a reload
// (the phone apps in work/apk reload when Android wakes them) still shows the same look
function keepAddress() {
  const url = new URL(location.href);
  for (const [k, v] of [['seed', seed], ['view', radius], ['terrain', tmode], ['shader', $('shaderStyle').value]]) url.searchParams.set(k, v);
  history.replaceState(null, '', url);
}
const say = t => { $('msg').textContent = t; clearTimeout(say.t); say.t = setTimeout(() => ($('msg').textContent = ''), 6000); };
$('save').onclick = async () => { say('Making the file…'); await new Promise(r => setTimeout(r, 30)); try { const r = await exportArea(land, cam, +$('area').value, +$('detail').value, false); say(r); } catch (e) { console.error(e); say('Could not save'); } };
$('saveZip').onclick = async () => { say('Making the files…'); await new Promise(r => setTimeout(r, 30)); try { const r = await exportArea(land, cam, +$('area').value, +$('detail').value, true); say(r); } catch (e) { console.error(e); say('Could not save'); } };

const editor=createFlightEditor({scene,camera,renderer,controls,light,hemi,sun,aerial,post,clouds,atmosphere,terrain,villages,life,superWater,waterEditor,getLand:()=>land,getStats:()=>renderStats,glide,travel,say,leaveSatellite,setupPerformance,setupViewingMode,canFly:()=>!preparing,isSatellite:()=>inSatelliteView,onFlying:active=>{if(active){setSceneLocked(false);if(tmode==='island-savanna2'){viewingMode='fast';if(savannaShot!=='plain'){clearSavannaShot();saveSavannaView();}}viewingModeControl?.updateDisplay();}flying=active;controls.enabled=!active;glideJob=null;if(active){inSatelliteView=false;controls.minPolarAngle=0;controls.maxPolarAngle=Math.PI*.495;$('top-satellite-btn').setAttribute('aria-pressed','false');inMapView=false;$('btnMap').classList.remove('on');$('btnMap').textContent='3D Overview';} $('btnFly').textContent=active?'Flight: ON':'Flight: OFF';$('btnFly').classList.toggle('on',active);}});
applyTreesGrass();   // saved Trees / Grass texture choice
function updateTuftDistanceControl() {
  tuftDistanceControl?.disable(sceneLocked || atmosphere.exploringGrass !== 'tufts');
}
function setupPerformance(gui) {
  const distances = { '0.75 km': 3, '1.0 km': 4, '1.5 km': 6, '2.0 km': 8, '3.0 km': 12, '4.0 km': 16, '5.0 km': 20 };
  if (!Object.values(distances).includes(radius)) distances[(radius * CHUNK / 1000).toFixed(2) + ' km (custom)'] = radius;
  const select = $('dist');
  select.replaceChildren(...Object.entries(distances).map(([label, value]) => new Option(label, value)));
  select.value = radius;
  const values = {
    get distance() { return radius; },
    set distance(value) { setViewDistance(value); },
    get softness() { return Math.round(atmosphere.blur * 100); },
    set softness(value) { setDistanceSoftness(value); },
  };
  // Preset (owner 2026-11-21): one choice sets every row below; 'Custom' shows once a row is changed by hand
  const PRESETS = {
    cozy: { distance: 3, softness: 30, quality: 'balanced', res: 'regular', smoothing: 'auto', grass: 'tufts', tufts: TUFT_DISTANCE.medium },
    full: { distance: 6, softness: 30, quality: 'detailed', res: 'regular', smoothing: 'auto', grass: 'blades' },
  };
  const matches = (p) => radius === p.distance && Math.round(atmosphere.blur * 100) === p.softness && atmosphere.quality === p.quality
    && atmosphere.res === p.res && atmosphere.smoothing === p.smoothing && atmosphere.exploringGrass === p.grass
    && (p.tufts === undefined || (atmosphere.tuftDistance ?? p.tufts) === p.tufts);
  const preset = {
    get name() { return Object.keys(PRESETS).find(k => matches(PRESETS[k])) ?? 'custom'; },
    set name(key) {
      const p = PRESETS[key]; if (!p) return;
      if (radius !== p.distance) setViewDistance(p.distance);
      setDistanceSoftness(p.softness);
      if (atmosphere.quality !== p.quality) setQuality(p.quality);
      if (atmosphere.res !== p.res) setResolution(p.res);
      atmosphere.smoothing = p.smoothing; applyPictureSmoothing();
      if (p.tufts !== undefined) { atmosphere.tuftDistance = p.tufts; savannaGrass?.setTuftDistance(p.tufts); }
      if (atmosphere.exploringGrass !== p.grass) { atmosphere.exploringGrass = p.grass; savannaGrass?.setExploringGrass(p.grass); updateGrassStrokes(); }
      updateTuftDistanceControl();
      saveAtmosphere();
      gui.controllersRecursive().forEach(c => c.updateDisplay());
    },
  };
  gui.add(preset, 'name', { 'Cozy balanced': 'cozy', 'Full detail': 'full', 'Custom': 'custom' }).name('Preset').listen();
  distanceControl = gui.add(values, 'distance', distances).name('View distance');
  softnessControl = gui.add(values, 'softness', 0, 100, 1).name('Distance softness (%)').disable(atmosphere.quality === 'fast');
  qualityControl = gui.add(atmosphere, 'quality', { Fast: 'fast', Balanced: 'balanced', Detailed: 'detailed' }).name('Render quality').onChange(setQuality);
  resolutionControl = gui.add(atmosphere, 'res', { 'Regular res': 'regular', '85% res': 'medium', 'Low res': 'low' }).name('Resolution').onChange(setResolution);
  const smoothing = { 'Auto (by quality)': 'auto', 'Fast (no MSAA)': 'edge', 'Off (fastest)': 'off' };
  if (!IS_PHONE) Object.assign(smoothing, { '2× MSAA': '2', '4× MSAA': '4' });
  const picture = { get smoothing() { return Object.values(smoothing).includes(atmosphere.smoothing) ? atmosphere.smoothing : 'auto'; }, set smoothing(v) { atmosphere.smoothing = v; } };
  gui.add(picture, 'smoothing', smoothing).name('Exploring edge smoothing').onChange(value => {
    atmosphere.smoothing = value;
    applyPictureSmoothing();
    saveAtmosphere();
    updateSavannaPresetInAddress('aa', value);
  });
  if (params.get('tallgrass') !== '0') {
    gui.add(atmosphere, 'exploringGrass', { 'Full blades': 'blades', 'Painted tufts': 'tufts' }).name('Exploring grass').onChange(value => {
      savannaGrass?.setExploringGrass(value);
      updateTuftDistanceControl();
      updateGrassStrokes();
      saveAtmosphere();
      updateSavannaPresetInAddress('grass', value);
    });
    const tuftReach = {
      get distance() {
        return atmosphere.tuftDistance ?? savannaGrass?.getTuftDistance() ?? TUFT_DISTANCE[phoneGrass ? 'low' : 'medium'];
      },
      set distance(value) { atmosphere.tuftDistance = clampTuftDistance(value); },
    };
    tuftDistanceControl = gui.add(tuftReach, 'distance', TUFT_DISTANCE.min, TUFT_DISTANCE.max, 1)
      .name('Tuft distance (m)').listen().onFinishChange(value => {
        savannaGrass?.setTuftDistance(value);
        saveAtmosphere();
      });
    updateTuftDistanceControl();
  }
}
if (tmode !== 'island-savanna2') {
  const sky = editor.guis.sky, folder = sky.addFolder('Picture');
  const sizes = { 'Regular res': 'regular', 'Low res': 'low' };
  if (atmosphere.res === 'medium') sizes['85% res'] = 'medium';
  folder.add(atmosphere, 'res', sizes).name('Size (low = faster, softer)').onChange(setResolution);
  sky.$children.prepend(folder.domElement);
}
{ // Quick Debug panel: "Debug" button bottom right or the ` key (debug-panel.js, owner 2026-11-17 "make debug mode faster to access, and add
  // other things, clouds, birds, animals, water, etc"). Switches for this game's own settings (water, trees, clouds...) change those
  // same saved settings, so the top-bar buttons stay in step; the debug-only ones (animals, birds, grass rings, shadows) reset on reload.
  const S=editor.settings,press=(id,on,cur)=>{if(cur!==on)$(id).click();};
  let resolutionBeforeDebugLow = atmosphere.res === 'low' ? 'regular' : atmosphere.res;
  function debugFullResolution(full) {
    if (full && atmosphere.res === 'low') setResolution(resolutionBeforeDebugLow, false);
    else if (!full && atmosphere.res !== 'low') {
      resolutionBeforeDebugLow = atmosphere.res;
      setResolution('low', false);
    }
  }
  const items=[
    {group:'Land',name:'Ground',get:()=>S.showTerrain!==false,set:v=>{S.showTerrain=v;editor.apply();}},
    {group:'Land',name:globalThis.__ourGround?'Distant trees':'Far mountains and far trees',get:()=>S.farMountains!==false,set:v=>{S.farMountains=v;editor.apply();}},
    {group:'Land',name:'Trees and bushes',get:()=>S.showTrees!==false,set:v=>press('top-trees-btn',v,S.showTrees!==false)},
    {group:'Land',name:'Ground grass texture',get:()=>S.showGrassTex!==false,set:v=>press('top-grass-btn',v,S.showGrassTex!==false)},
    {group:'Land',name:'Water',get:()=>S.showWater!==false,set:v=>press('top-water-btn',v,S.showWater!==false)},
  ];
  if(tmode.startsWith('island-savanna'))items.push(
    {group:'Tall grass',name:'Near blades',get:()=>dbg.grass[0],set:v=>{dbg.grass[0]=v;dbgGrass();}},
    {group:'Tall grass',name:tmode==='island-savanna2'?'Mid-distance grass':'Wide far blades',get:()=>dbg.grass[1],set:v=>{dbg.grass[1]=v;dbgGrass();}},
    {group:'Tall grass',name:'Outer blades',get:()=>dbg.grass[2],set:v=>{dbg.grass[2]=dbg.grass[3]=v;dbgGrass();}},
    {group:'Life',name:'Animals (herds)',get:()=>dbg.animals,set:v=>{dbg.animals=v;}},
    {group:'Life',name:'Bird flock',get:()=>dbg.birds,set:v=>{dbg.birds=v;}});
  items.push(
    {group:'Sky',name:'Clouds',get:()=>S.showClouds!==false,set:v=>{S.showClouds=v;}},
    {group:'Picture',name:'Sun shadows',get:()=>S.shadows!==false,set:v=>{S.shadows=v;editor.apply();renderer.shadowMap.needsUpdate=true;}},   // lighting.js place() sets sun.castShadow from this every frame
    {group:'Picture',name:'Bloom (soft glow)',get:()=>S.bloomOn!==false,set:v=>{S.bloomOn=v;editor.apply();}},
    {group:'Picture',name:'Full size picture (off = Low res)',get:()=>atmosphere.res!=='low',set:debugFullResolution});
  function openDistanceMarker(focus) {
    distanceMarker ??= createDistanceMarker(renderer, camera);
    distanceMarker.open(focus);
  }
  const canMarkDistance = tmode === 'island-savanna2';
  if (canMarkDistance && params.get('marker') === '1') openDistanceMarker(false);
  import('./debug-panel.js').then(m => {
    globalThis.__debugPanel = m.createDebugPanel(items, {
      onMarkDistance: canMarkDistance ? openDistanceMarker : null,
    });
  }).catch(e => console.error('debug panel', e));
}
if (tmode.startsWith('island-')) applyValleyLook(editor, renderer, THREE, { scene, camera, getLand: () => land });   // + 3D grass (valley-grass.js); Painted valley's daylight (valley-look.js, not saved)
applyPaintedSavanna(editor);   // only with &look=painted (savanna-painted.js)
if (tmode.startsWith('island-')) createTreePanel({ terrain, horizonTrees });   // Trees button: look, distances, counts, shadows, cost (tree-debug.js)
// Savanna sounds (savanna-audio.js, owner 2026-11-17): wind, grass, animal calls, background; starts on the first click / tap; &audio=0 turns it off
let savannaAudio = null;
if (tmode.startsWith('island-savanna') && params.get('audio') !== '0') import('./savanna-audio.js').then((m) => { savannaAudio = globalThis.__savannaAudio = m.createSavannaAudio({ camera, getLand: () => land, getHerds: () => savannaAnimals?.audibleHerds, getMode: () => viewingMode, editor, phone: IS_PHONE }); }).catch((e) => console.error('savanna audio', e));
// while flying the sun-shadow box also covers the plane, so its shadow shows on the ground (lighting.js place)
const planeAt = new THREE.Vector3();
light.follow = () => flying ? editor.player.playerGrp.getWorldPosition(planeAt) : null;
// Painted clouds from village_generator_v3, built once per cloud in workers, that you can fly through (painted-cloud-mesh.js).
// Kept within 34 km so the god-ray mask (open sky = past ~43 km) never takes a cloud top for sky.
// Savanna 2 uses this existing procedural mesh generator for its sky.
const savanna2Sky = tmode === 'island-savanna2';
const paintedClouds = createPaintedCloudMeshes(scene, { seed: 1, far: 34000, max: PAINTED_SAVANNA ? PAINTED_CLOUD_MAX : 30, cellsFar: 20, horizon: { cells: 24, towerCells: 30, towers: { count: 3, dist: [28500, 30000], base: [-1600, -800], width: [10000, 12500], height: [17000, 21000] }, banks: { count: 16, dist: [33000, 35000], base: [-900, -400], width: [6000, 8500], height: [1600, 2800] } }, ...(PAINTED_SAVANNA ? PAINTED_CLOUD_OPTIONS : {}),
  ...(savanna2Sky ? { max: 16, cellCloud: savannaAmbientCloudOfCell, extra: savannaOpeningClouds(seed) } : {}),
});
window.paintedClouds = paintedClouds;
// The original painted savanna uses the illustration cards.
const savannaClouds = PAINTED_SAVANNA && !savanna2Sky ? createSavannaCloudSprites(scene) : null;
window.savannaClouds = savannaClouds;
// Savanna 2: Savanna Contemplation's painted far mountains and bush line on a ring round the camera (savanna-backdrop.js) OFF by default (owner 2026-11-16: "I don't like the fake background", remove it all); &backdrop=1 shows it
const savannaBackdrop = PAINTED_SAVANNA && new URLSearchParams(location.search).get('backdrop') === '1' ? createSavannaBackdrop(scene) : null;
// flat painted ridge sheets OFF (owner 2026-11-17: "it's supposed to be real 3d mountains"; savanna2-land.js farRangeHeight); &ridges=1 shows them
const savannaRidges = !savannaBackdrop && tmode === 'island-savanna2' && new URLSearchParams(location.search).get('ridges') === '1' ? createSavannaRidges(scene) : null;
// the painted clouds throw soft shadows on the ground, in the cloud layer's shadow map (procedural-clouds.js)
clouds.procedural.extraShadows = dir => savannaClouds ? savannaClouds.footprints(dir) : paintedClouds.footprints(dir);
// between redraws the shadows slide with the painted clouds' wind (procedural-clouds.js; owner 2026-11-21 "cloud shadows must move")
if (!savannaClouds) clouds.procedural.shadowDrift = () => paintedClouds.windOffset();
// Savanna 2: cloud shadows are drawn down to a low sun and fade out there (savanna-grass.js) instead of switching off at once
if (savanna2Sky) clouds.procedural.minSunY = .1;
go(seed);
let last = performance.now(), fpsT = 0, frames = 0, renderStats = null, shadowT=0;
let previousCamX=camera.position.x,previousCamZ=camera.position.z,travelX=0,travelZ=0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), elapsed=Math.max(.001,(now-last)/1000),dt = Math.min(0.1, elapsed); last = now;
  WATER_TIME.value += dt;
  look(dt);
  updateSceneCache(now);
  if (savannaBackdrop) savannaBackdrop.update(camera);
  savannaRidges?.update(camera, land.mode === 'island-savanna2' && editor.settings.farMountains !== false, editor.sky.skyUniforms.uNightFactor.value);
  if(rain.lines.visible){rainWater.update(camera,land);rain.update(WATER_TIME.value,camera.position);}
  if(stars.points.visible)stars.update(WATER_TIME.value,camera,renderer.getPixelRatio());
  // end-of-land curtain = where the horizon terrain stops (it re-centres every ~1 km)
  // height haze = Sky > Fog > Haze density (default 0: Trees Terrains has plain fog only, user 2026-10-13)
  aerial.update(camera, editor.settings.fogHaze ?? 0, atmosphere.weather, tmode === 'homeland' ? radius * CHUNK * 3.2 : horizonTerrain.edge - 1100);
  if (tmode === 'homeland') updateDynamicFog(camera.position.y);
  { // fog distances = Trees Terrains (220 m / 1400 m, moving out above 300 m) (user, 2026-10-13)
    const ep = editor.settings, up = Math.max(0, camera.position.y - 300);
    if (ep && ep.showFog !== false) {
      scene.fog.near = ep.fogNearDist + up * 0.4;
      scene.fog.far = ep.fogFarDist + up * (tmode.startsWith('island-') ? 0.6 : 2.2);
    }
  }
  light.place(false); editor.update(dt);
  const skyUniforms=editor.sky.skyUniforms;
  const dusk=editor.settings.skyPreset==='dusk'?skyUniforms.uDuskFactor.value:0;
  const duskSky = savanna2Sky && dusk > .4 && editor.settings.skyVisible !== false;
  const paintedDuskRays = duskSky && params.get('duskrays') !== '0';
  post.setPaintedDuskRays(paintedDuskRays);
  post.setDuskTune({rayStrength:editor.settings.duskRayStrength??1.6,hazeAmount:editor.settings.duskHazeAmount??.30,hazeHeight:editor.settings.duskHazeHeight??38,hazeNear:editor.settings.duskHazeNear??60,contrast:duskSky?(editor.settings.duskContrast??1.15):1});
  const duskTipLight = duskSky && (paintedDuskRays || editor.settings.godRays)
    ? THREE.MathUtils.smoothstep(dusk, .4, .85) : 0;
  PAINTED_TREE_RAYS.value = duskTipLight;
  savannaGrass?.setDuskTipLight?.(duskTipLight);
  savannaFireflies?.update(camera,land,skyUniforms.uNightFactor.value,dt,renderer.getPixelRatio());
  material.userData.uniforms.uOn.value = DETAIL.value ? 1 : 0;
  // Preload in the direction of travel for orbit/pan as well as flight.
  const moveX=camera.position.x-previousCamX,moveZ=camera.position.z-previousCamZ;
  previousCamX=camera.position.x;previousCamZ=camera.position.z;
  const smoothing=1-Math.exp(-dt*6),speed=Math.hypot(moveX,moveZ)/Math.max(.001,dt);
  const scale=Math.min(1,600/Math.max(1,speed))/Math.max(.001,dt);
  travelX+=(moveX*scale-travelX)*smoothing;travelZ+=(moveZ*scale-travelZ)*smoothing;
  const velocity=flying?editor.flight.getVelocity():0,yaw=flying?editor.flight.getCurrentYaw():0;
  let lx=flying?-Math.sin(yaw)*velocity*4:travelX*4,lz=flying?-Math.cos(yaw)*velocity*4:travelZ*4;
  const lead=Math.hypot(lx,lz),limit=radius*CHUNK+256;
  if(lead>limit){lx*=limit/lead;lz*=limit/lead;}
  const settledShot=sceneLocked&&sceneCache.stats.ready;
  const maintenance=!settledShot||now>=sceneMaintenanceAt;
  if(maintenance)sceneMaintenanceAt=now+120;
  const waiting = worldReady ? (maintenance||terrainWaiting?terrain.update(camera.position,lx,lz):terrainWaiting) : 1;
  terrainWaiting = waiting;
  if (rockLayer) rockLayer.update(camera);
  if (ourGround) { ourGround.group.visible=editor.settings.showTerrain!==false;if(!settledShot)ourGround.update(dt, camera, light.sunDir); for (const c of scene.children) if (c.name === 'horizon_terrain' || c.name === 'horizon_loader') c.traverse(o => o.layers.disableAll()); }   // the sandbox's far land poked through our ground as green blobs
  if (tmode === 'island-savanna2') {   // owner 2026-11-18: water OFF by default on Savanna painted, on only in flight (and the waterhole scenes, which are the lake); &water=1 keeps it on. Top-bar Water button still works between changes.
    // owner 2026-11-22 (replaces the 2026-11-18 rule above): water ON by default on Savanna 2 (waterhole and river), with
    // the ocean taken out (SAV2_NO_OCEAN below); &water=0 starts with it off. The top-bar Water button still switches it.
    const wantWater = new URLSearchParams(location.search).get('water') !== '0';
    if (wantWater !== waterWanted) { waterWanted = wantWater; editor.settings.showWater = wantWater; editor.apply(); setWaterMeshes(wantWater); $('top-water-btn').setAttribute('aria-pressed', String(wantWater)); }
  }
  if (savannaAnimals && worldReady && !preparing) { savannaAnimals.setVisible(tmode.startsWith('island-savanna') && editor.settings.animalsOn !== false && dbg.animals); savannaAnimals.update(camera, dt, viewingMode, savannaShot, editor.settings.showWater !== false); }   // dbg: Debug panel switches
  if (savannaFlock) {
    const visible=(viewingMode==='fast'||!savannaAnimals?.encounter)&&worldReady&&!preparing&&editor.settings.animalsOn!==false&&dbg.birds&&editor.sky.skyUniforms.uNightFactor.value<.5;
    savannaFlock.setVisible(visible);
    if(visible)savannaFlock.update(camera,dt,dusk);
  }
  savannaAudio?.update(dt, editor.settings.animalsOn !== false);
  if (savannaGrass) { const on = tmode.startsWith('island-savanna') && camera.position.y < 260; savannaGrass.setVisible(on); savannaGrass.panel.setVisible(tmode.startsWith('island-savanna')); if (on) savannaGrass.update(camera, dt, WATER_TIME.value); if (!dbg.grass.every(Boolean)) dbgGrass(); }   // dbgGrass: Debug panel ring switches survive a blade rebuild; high up the blades are too small to see: skip them
  updateValleyTreeShade(terrain, camera.position, light.sunDir);
  if (savannaSettlements && worldReady && !preparing) savannaSettlements.update(camera);
  if (tmode !== 'homeland' && maintenance) {
    horizonTerrain.update(camera.position);nearAtlas.update(camera.position);
    if (horizonTerrain.mesh) horizonTerrain.mesh.visible = editor.settings.farMountains !== false;   // Atmosphere > Fog > Far mountains
    horizonTrees.group.visible = !horizonTrees.hidden && tmode.startsWith('island-') && terrain.treesVisible && editor.settings.farMountains !== false;
    if (horizonTrees.group.visible) horizonTrees.update(camera);
  }
  if(!settledShot||villages.live.size) villages.update(camera.position, dt, s => { persist(); drawList(); say('Village ready'); });
  renderer.info.reset();
  const waterVisible=editor.settings.showWater!==false;
  const skipWater=tmode==='island-savanna2'&&(!waterVisible||settledShot);
  if(!waterVisible&&skipWater)toonWater.root.visible=false;
  // Savanna 2 has no ocean (owner 2026-11-22 'put water on by default, but simply remove the ocean'): the sea sheet and its
  // wave work are skipped, the waterhole and the river stay. &ocean=1 brings the sea back.
  if(SAV2_NO_OCEAN)toonWater.root.visible=false;
  const toonActive=SAV2_NO_OCEAN ? false : skipWater ? waterVisible&&toonWater.active : toonWater.update(WATER_TIME.value,camera,editor.settings.showWater);
  const boatWater=toonActive?toonWater.boatFacade():superWater;
  bindSeaWater(boatWater,WATER_TIME.value,superWater.uniforms);   // seaplane floats + spray light (flight-editor/sea-plane.js)
  life.noFauna = tmode.startsWith('island-');   // valley sandbox: no animals, birds or villagers (boats stay); follows terrain switches
  if(!sceneLocked)life.update(land, villages, camera, dt, boatWater, WATER_TIME.value);
  renderer.info.reset();
  if(!skipWater)superWater.update(WATER_TIME.value, camera, toonActive||SAV2_NO_OCEAN);
  else if(waterVisible && isWaterholeShot(savannaShot)) superWater.uniforms.uTime.value = WATER_TIME.value;
  superWater.mesh.visible=editor.settings.showWater&&!toonActive&&!SAV2_NO_OCEAN;
  if(material.userData.uniforms.uShoreWet)material.userData.uniforms.uShoreWet.value=superWater.mesh.visible&&superWater.uniforms.uShoreFoam.value>.001?1:0;
  const waveCalls = renderer.info.render.calls;
  if(!skipWater){
    shoreDepth.update(camera, land); shoreDepthDetail.update(camera, land); shoreDepthFar.update(camera, land);
    villages.floatBoats(boatWater, WATER_TIME.value, dt);
    lakeReflection.setLow(!sceneLocked);
    lakeReflection.update(WATER_TIME.value, camera, controls.target, land);
  }
  const reflectionCalls = renderer.info.render.calls-waveCalls;
  shadowT+=dt;
  const shadowHz=flying&&editor.settings.smoothFlightShadows?Infinity:qualityFor(atmosphere.quality).shadowHz;
  if((!sceneLocked||!sceneCache.stats.ready)&&shadowT>=1/shadowHz&&sun.castShadow){renderer.shadowMap.needsUpdate=true;shadowT=0;}
  // DSLR lens focuses on the plane while flying, else on the point the camera orbits
  if (post) post.setDslrFocus(camera.position.distanceTo(flying ? editor.player.playerGrp.getWorldPosition(dslrFocus) : controls.target));
  if (post && tmode === 'island-savanna2') updateLens(dt);
  {   // painted clouds, lit by the game's sun (painted-cloud-mesh.js); Settings > Clouds > Show 3D clouds
    const on = editor.settings.showClouds !== false;
    paintedClouds.setVisible(on);
    if (on) { paintedClouds.setLight(light.sunDir, scene.fog?.color, editor.sky?.skyUniforms?.uNightFactor?.value || 0); paintedClouds.update(dt, camera, renderer, atmosphere.cloudSpeed * (savanna2Sky ? .9 : 2)); }
    if (savannaClouds) { savannaClouds.setVisible(on); if (on) { savannaClouds.setLight(scene.fog?.color, editor.sky?.skyUniforms?.uNightFactor?.value || 0); savannaClouds.update(dt, camera, atmosphere.cloudSpeed * 2); } }
    // ground cloud shadows: draws the painted clouds' footprints into the shadow map every frame (procedural-clouds.js).
    // This call had been lost since bee2173, so the map stayed empty and switched off (owner 2026-11-15: 'theres no shades').
    if(!settledShot||now>=sceneCloudShadeAt){clouds.update(dt, camera, light.sunDir);sceneCloudShadeAt=now+100;}
  }
  if(!skipWater&&!SAV2_NO_OCEAN)toonWater.prepass(camera);   // Fast: the sea drawn into a smaller picture first (low-res-water.js)
  if (post) post.render(dt, distanceMarker?.sample); else renderer.render(scene, camera);
  distanceMarker?.update();
  const mainCalls = renderer.info.render.calls-waveCalls-reflectionCalls;
  renderStats = { calls: renderer.info.render.calls, mainCalls, waveCalls, reflectionCalls, triangles: renderer.info.render.triangles, chunks: terrain.chunks.size, villages: villages.live.size, pixelRatio: renderer.getPixelRatio() };
  updatePreparation();updateArrival();
  frames++; fpsT += elapsed;
  if (fpsT > 0.5) {
    const fps=Math.round(frames/fpsT);$('top-fps').textContent=fps+' FPS';$('top-fps').title='Measured over the last '+fpsT.toFixed(1)+' seconds';
    $('info').textContent = `${Math.round(frames / fpsT)} fps · ${mainCalls} scene draws · ${renderer.info.render.calls} total · ${terrain.chunks.size} pieces${waiting ? ` (${waiting} still being made)` : ''} · x ${Math.round(cam.x)}  z ${Math.round(cam.z)}  height ${Math.round(cam.y)} m`;
    const stats = { ...renderStats };
    if (params.has('profile')) {
      let bushTriangles = 0, vegetationTriangles = 0, emptyMeshes = 0, shadowMeshes = 0;
      scene.traverse(o => {
        if (!o.isMesh) return;
        if (o.castShadow) shadowMeshes++;
        if (!o.isInstancedMesh) return;
        if (!o.count) emptyMeshes++;
        const n = (o.geometry.index?.count || o.geometry.attributes.position.count) / 3 * o.count;
        if (o.parent?.name === 'trees' || o.parent?.name === 'hedges') vegetationTriangles += n;
        if (o.userData.bush) bushTriangles += n;
      });
      Object.assign(stats, { bushTriangles, vegetationTriangles, emptyMeshes, shadowMeshes });
    }
    $('info').dataset.performance = JSON.stringify(stats);
    frames = 0; fpsT = 0;
  }
});
window.__inf = { travel, editor, terrain, nearAtlas, villages, cam, controls, get land() { return land; }, get renderStats() { return renderStats; }, camera, renderer, post, scene, go, atmosphere, sceneCache, rain, stars, light, horizonTerrain, horizonTrees, clouds, superWater, toonWater, waterEditor, shoreDepth, shoreDepthDetail, life, paintedClouds, shaderGate };
installIslandLook(window.__inf);installIslandPaint(window.__inf);
light.defaultShadowRadius = light.sun.shadow.radius;

