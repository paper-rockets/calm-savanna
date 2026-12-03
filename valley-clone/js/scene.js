import { applyVisualFog } from './visual-palette.js';
import { updatePaintedDay } from './painted-bounce.js';
// Renderer, sky, sun, day cycle, clouds, god rays, camera and the animation loop.
import * as THREE from 'three';
import { SAND_SUN,SAND_LIGHT } from './sand-surface.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Builder, P } from './builder.js';
import { FlightCloudsManager } from './flight-clouds.js';
import { rainyTime, makeRain } from './weather.js';

// Moments of the day. The hour slider blends smoothly between these.
// el / az = sun height and direction in degrees (at night it is the moon).
// rays = how strong god rays are at that moment.
const KEYS = [
  { h: 0, el: 42, az: 210, sun: '#b4c4ff', sunI: 0.9, sky: '#5a6ab0', gnd: '#262a44', hemiI: 1.05, top: '#0a1433', bot: '#2a3f78', fog: '#233058', glow: 1, lamps: 1, stars: 1, cloud: '#6a76a0', env: 0.18, rays: 0 },
  { h: 4.6, el: 30, az: 190, sun: '#b4c4ff', sunI: 0.8, sky: '#5a6ab0', gnd: '#262a44', hemiI: 1.0, top: '#0c1638', bot: '#34487e', fog: '#2a3660', glow: 1, lamps: 1, stars: 0.9, cloud: '#6a76a0', env: 0.18, rays: 0 },
  { h: 6.0, el: 3, az: 95, sun: '#ff9f86', sunI: 1.4, sky: '#b89ac8', gnd: '#4a4058', hemiI: 0.95, top: '#3f5a9a', bot: '#f6a98e', fog: '#d9a0a0', glow: 0.7, lamps: 0.7, stars: 0.2, cloud: '#ffc0b0', env: 0.45, rays: 1 },
  { h: 7.6, el: 28, az: 110, sun: '#ffdeb8', sunI: 2.3, sky: '#c6d5ee', gnd: '#a7abb9', hemiI: 1.9, top: '#78afe0', bot: '#fbe2c8', fog: '#bacbd8', glow: 0, lamps: 0, stars: 0, cloud: '#fff2e6', env: 0.8, rays: 0.85 },
  { h: 10, el: 42, az: 130, sun: '#fff0d9', sunI: 2.25, sky: '#c7d8ef', gnd: '#a7abb9', hemiI: 1.9, top: '#6da6dc', bot: '#dae8f1', fog: '#c0d1df', glow: 0, lamps: 0, stars: 0, cloud: '#fffaf0', env: 1, rays: 0.35 },
  { h: 13, el: 58, az: 170, sun: '#fff4de', sunI: 2.35, sky: '#cbdcf2', gnd: '#a7abb9', hemiI: 1.85, top: '#68a5df', bot: '#d9e9f4', fog: '#c0d1df', glow: 0, lamps: 0, stars: 0, cloud: '#fffaf0', env: 1, rays: 0.2 },
  { h: 16.5, el: 32, az: 225, sun: '#ffe6c0', sunI: 2.2, sky: '#d2daee', gnd: '#a7abb9', hemiI: 1.8, top: '#75a7d4', bot: '#f2e2c8', fog: '#e6dccb', glow: 0, lamps: 0, stars: 0, cloud: '#fff4e0', env: 0.9, rays: 0.5 },
  { h: 19.0, el: 7, az: 255, sun: '#ffac6a', sunI: 2.1, sky: '#f4b99c', gnd: '#5a4a52', hemiI: 1.0, top: '#5a6aa8', bot: '#ffb27a', fog: '#e8a98c', glow: 0.55, lamps: 0.6, stars: 0, cloud: '#ffd2b0', env: 0.6, rays: 1 },
  { h: 20.3, el: 1, az: 265, sun: '#d88aa8', sunI: 1.0, sky: '#8a86c0', gnd: '#3a3452', hemiI: 0.95, top: '#2a3a7a', bot: '#c88aa8', fog: '#7a6a98', glow: 0.9, lamps: 0.9, stars: 0.35, cloud: '#c8a0c0', env: 0.3, rays: 0.6 },
  { h: 21.6, el: 38, az: 215, sun: '#b4c4ff', sunI: 0.9, sky: '#5a6ab0', gnd: '#262a44', hemiI: 1.05, top: '#0a1433', bot: '#2a3f78', fog: '#233058', glow: 1, lamps: 1, stars: 1, cloud: '#6a76a0', env: 0.18, rays: 0 },
  { h: 24, el: 42, az: 210, sun: '#b4c4ff', sunI: 0.9, sky: '#5a6ab0', gnd: '#262a44', hemiI: 1.05, top: '#0a1433', bot: '#2a3f78', fog: '#233058', glow: 1, lamps: 1, stars: 1, cloud: '#6a76a0', env: 0.18, rays: 0 },
];
export const TIMES = {
  dawn: { label: 'Dawn', h: 6.1 }, morning: { label: 'Morning', h: 8 }, noon: { label: 'Midday', h: 13 },
  afternoon: { label: 'Afternoon', h: 16.5 }, sunset: { label: 'Sunset', h: 19 }, dusk: { label: 'Dusk', h: 20.3 }, night: { label: 'Night', h: 23 },
};
// cloud shape presets for the puffy (generator) clouds; 'puffy' is the original look
export const CLOUD_SHAPES = {
  puffy: { label: 'Puffy', count: 1, lumps: [5, 6], wide: 1, deep: 0.45, lump: 1, tall: 1, tower: 0, high: 1, scale: 1 },
  towering: { label: 'Towering heaps', count: 0.6, lumps: [8, 6], wide: 0.9, deep: 0.6, lump: 1.15, tall: 1.25, tower: 1.6, high: 1, scale: 1.25 },
  small: { label: 'Little puffs', count: 2.2, lumps: [3, 3], wide: 0.5, deep: 0.6, lump: 0.75, tall: 1, tower: 0, high: 1, scale: 0.8 },
  flat: { label: 'Flat layers', count: 0.9, lumps: [8, 6], wide: 2.6, deep: 0.35, lump: 0.9, tall: 0.45, tower: 0, high: 1.15, scale: 1 },
  wispy: { label: 'Thin streaks', count: 1, lumps: [7, 5], wide: 3.4, deep: 0.12, lump: 0.6, tall: 0.3, tower: 0, high: 1.5, scale: 1 },
};
const COLOR_KEYS = ['sun', 'sky', 'gnd', 'top', 'bot', 'fog', 'cloud'];
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _rv = new THREE.Vector3();
export function timeAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h || 1);
  const o = { h };
  for (const k in a) {
    if (k === 'h') continue;
    if (COLOR_KEYS.includes(k)) o[k] = '#' + _c1.set(a[k]).lerp(_c2.set(b[k]), t).getHexString();
    else if (k === 'az') { let d = b.az - a.az; if (d > 180) d -= 360; if (d < -180) d += 360; o.az = a.az + d * t; }
    else o[k] = a[k] + (b[k] - a[k]) * t;
  }
  return o;
}

function skyTexture(top, bot) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(0.62, bot); gr.addColorStop(1, bot);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// soft sun beam: brightest along its middle, fading at the edges and toward both ends
const RAY_VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const RAY_FS = `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){ float edge = pow(abs(dot(vN, vV)), 2.5); float ends = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
  float a = edge * ends * uOpacity; gl_FragColor = vec4(uColor * a, 1.0); }`;

export class Stage {
  constructor(el, mats) {
    this.el = el; this.mats = mats;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 5000);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.screenSpacePanning = false;
    this.hemi = new THREE.HemisphereLight('#cfe6fb', '#6f7a4a', 1.2);
    this.sun = new THREE.DirectionalLight('#fff6e6', 2.5);
    this.sun.castShadow = true;
    const maxT = r.capabilities.maxTextureSize;
    this.sun.shadow.mapSize.set(maxT >= 8192 ? 4096 : 2048, maxT >= 8192 ? 4096 : 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.clouds = new THREE.Group(); this.scene.add(this.clouds);
    this.cloudOpts = { amount: 1, size: 1, height: 1, wind: 1, shadows: true, shape: 'puffy' };
    this.cloudMode = 'generator';
    this.flightClouds = null;
    this.stars = this.makeStars(); this.scene.add(this.stars);
    this.rays = this.makeRays(); this.scene.add(this.rays);
    this.rain = makeRain(); this.scene.add(this.rain.lines); this.weather = null;
    this.rayOpts = { on: true, strength: 1 };
    this.world = null; this.hour = 13; this.clock = new THREE.Timer(); this.spin = false;
    this.onResize = () => this.resize();
    addEventListener('resize', this.onResize);
    new ResizeObserver(this.onResize).observe(el);
    this.resize();
    r.setAnimationLoop(() => this.tick());
  }
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.pointScale = h * this.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
  }
  makeStars() {
    const g = new THREE.BufferGeometry(), p = [];
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.3 + 0.08, R = 2400;
      p.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const s = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    s.frustumCulled = false;
    return s;
  }
  // ------------------------------------------------------------ god rays
  makeRays() {
    const g = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#fff0c8') }, uOpacity: { value: 0.2 } },
      vertexShader: RAY_VS, fragmentShader: RAY_FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    const geo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.userData = { off: new THREE.Vector2((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2), w: 0.4 + Math.random() * 0.9, ph: Math.random() * 6.28, sp: 0.2 + Math.random() * 0.3 };
      m.frustumCulled = false;
      g.add(m);
    }
    g.userData.mat = mat;
    return g;
  }
  updateRays(t) {
    const g = this.rays, mat = g.userData.mat, tm = this.timeNow;
    const strength = (this.rayOpts.on && tm ? tm.rays : 0) * this.rayOpts.strength;
    g.visible = strength > 0.02 && !!this.sunDir && this.sunDir.y > -0.02;
    if (!g.visible) return;
    const target = this.controls.target, dist = this.camera.position.distanceTo(target);
    // beams run from the ground up toward the sun, as far as the cloud layer
    const cloudY = (Math.min((this.cloudE || 300) * 0.75, 200) + 80) * this.cloudOpts.height;
    const spread = Math.min(400, Math.max(40, dist * 0.7)), rad = Math.max(4, dist * 0.06);
    const len = Math.min(700, cloudY / Math.max(0.12, this.sunDir.y));
    mat.uniforms.uColor.value.set(tm.sun).lerp(_c1.set('#ffffff'), 0.25);
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion().setFromUnitVectors(up, this.sunDir);
    for (const m of g.children) {
      const u = m.userData;
      m.position.set(target.x + u.off.x * spread, target.y - 5, target.z + u.off.y * spread);
      m.quaternion.copy(q);
      m.scale.set(rad * u.w, len, rad * u.w);
    }
    mat.uniforms.uOpacity.value = 0.2 * strength * (0.75 + 0.25 * Math.sin(t * 0.3));
    // each beam breathes on its own
    for (const m of g.children) m.visible = Math.sin(t * m.userData.sp + m.userData.ph) > -0.4;
  }
  // ------------------------------------------------------------ clouds
  makeClouds(E, seedRng) {
    this.cloudE = E; this.cloudRng = seedRng;
    this.rebuildClouds();
  }
  rebuildClouds() {
    const E = this.cloudE || 300, o = this.cloudOpts;
    this.clouds.traverse(ob => { if (ob.geometry) ob.geometry.dispose(); });
    this.clouds.clear();
    // same seed every time so dragging a slider doesn't reshuffle the sky
    let s = 1234567;
    const rng = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    // shape presets: how many clouds, how wide, how tall and how many lumps each one has
    const SH = CLOUD_SHAPES[o.shape] || CLOUD_SHAPES.puffy;
    const n = Math.round((6 + Math.min(E, 1300) / 30) * o.amount * SH.count);
    for (let i = 0; i < n; i++) {
      const B = new Builder(rng);
      B.jit = 0;
      const k = SH.lumps[0] + Math.floor(rng() * SH.lumps[1]), W = (14 + rng() * 22) * SH.wide;
      for (let j = 0; j < k; j++) {
        const x = (rng() - 0.5) * W, z = (rng() - 0.5) * W * SH.deep, r = (5 + rng() * 7 * (1 - Math.abs(x) / W)) * SH.lump;
        // towering clouds pile lumps higher toward the middle
        const up = SH.tower ? SH.tower * r * (1 - Math.abs(x) / W) * (0.6 + rng() * 0.8) : 0;
        B.sphere(x, r * 0.35 + up, z, r, r * 0.8 * SH.tall, r * 0.9, '#ffffff', { proto: P.lump[j % 4] });
      }
      B.box(0, 0.5, 0, W * 0.9, 1, W * 0.35 * SH.deep / 0.45, '#ffffff');
      const mesh = B.finish({ solid: this.mats.cloud }, { castShadow: o.shadows });
      mesh.traverse(ob => { if (ob.isMesh) { ob.castShadow = o.shadows; ob.receiveShadow = false; } });
      mesh.position.set((rng() - 0.5) * E * 2.6, (Math.min(E * 0.75, 200) + 60 + rng() * 60) * o.height * SH.high, (rng() - 0.5) * E * 2.6);
      mesh.scale.setScalar((1.3 + rng() * 0.8) * o.size * SH.scale);
      mesh.userData.speed = 1.2 + rng() * 1.5;
      this.clouds.add(mesh);
    }
    this.cloudSpan = E * 1.4;
  }
  setCloudOpts(opts) { Object.assign(this.cloudOpts, opts); this.rebuildClouds(); }
  setCloudMode(mode) {
    this.cloudMode = mode;
    if (mode === 'game') {
      if (!this.flightClouds) {
        this.flightClouds = new FlightCloudsManager(this.scene, this.camera, (x, z) => this.world ? this.world.terrain.sample(x, z) : 0);
      }
      this.clouds.visible = false;
      this.flightClouds.setVisible(true);
      if (this.camera.far < 18000) {
        this.camera.far = 18000;
        this.camera.updateProjectionMatrix();
      }
    } else {
      if (this.flightClouds) this.flightClouds.setVisible(false);
      this.clouds.visible = true;
      const E = this.L ? this.L.E : 200;
      this.camera.far = E * 12;
      this.camera.updateProjectionMatrix();
    }
  }
  // ------------------------------------------------------------ world + camera
  setWorld(world, L, keepCamera) {
    if (this.world) { this.scene.remove(this.world.group); dispose(this.world.group); }
    this.world = world; this.L = L;
    this.scene.add(world.group);
    const E = L.E;
    this.controls.maxDistance = E * 3.2; this.controls.minDistance = 6;
    if (!keepCamera) this.frame('reset');
    if (this.cloudMode === 'game' && this.camera.far < 18000) {
      this.camera.far = 18000;
      this.camera.updateProjectionMatrix();
    }
    this.setHour(this.hour);
  }
  frame(mode) {
    const L = this.L; if (!L) return;
    const y0 = this.world ? this.world.terrain.sample(0, 0) : 0;
    const d = L.R * 2.4 + 40;
    this.controls.target.set(0, y0, 0);
    if (mode === 'top') this.camera.position.set(0.01, y0 + d * 1.55, 0.01);
    else this.camera.position.set(d * 0.62, y0 + d * 0.62, d * 0.72);
    this.camera.near = Math.max(0.5, d / 400);
    this.camera.far = Math.max(L.E * 12, this.cloudMode === 'game' ? 18000 : 5000);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }
  // ------------------------------------------------------------ time of day
  setWeather(w) { this.weather = w || null; this.setHour(this.hour); }
  setTime(key) { this.setHour(TIMES[key] ? TIMES[key].h : 13); }
  setHour(hour) {
    this.hour = hour;
    const rainy = this.weather === 'rain';
    const t = this.timeNow = rainy ? rainyTime(timeAt(hour)) : timeAt(hour), E = this.L ? this.L.E : 200;
    updatePaintedDay(t);
    this.rain.lines.visible = rainy;
    const el = THREE.MathUtils.degToRad(t.el), az = THREE.MathUtils.degToRad(t.az);
    this.sunDir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    SAND_SUN.value.copy(this.sunDir);SAND_LIGHT.value=rainy?.08:Math.min(1,t.sunI/2.3);
    this.placeSun(true);
    this.sun.color.set(t.sun); this.sun.intensity = t.sunI;
    this.hemi.color.set(t.sky); this.hemi.groundColor.set(t.gnd); this.hemi.intensity = t.hemiI;
    if (this.scene.background) this.scene.background.dispose();
    this.scene.background = skyTexture(t.top, t.bot);
    this.scene.fog = rainy ? new THREE.Fog(t.fog, E * 0.5, E * 2.6) : new THREE.Fog(t.fog, E * 1.6, E * 5.5);
    applyVisualFog(this);
    this.stars.material.opacity = t.stars;
    this.scene.environmentIntensity = t.env;
    this.mats.glassLit.emissiveIntensity = t.glow * 2.4;
    this.mats.glow.color.set(t.lamps > 0.05 ? '#ffffff' : '#bdb3a0');
    this.mats.cloud.color.set(t.cloud);
    if (this.world) {
      this.world.glows.material.uniforms.uOpacity.value = t.lamps;
      for (const b of this.world.beams) b.userData.setLevel(t.lamps);
      if (this.world.smoke) this.world.smoke.points.material.uniforms.uColor.value.set(t.stars > 0.5 ? '#8a90a8' : '#eeeef2');
    }
  }
  // the sun's shadow box follows what you are looking at, so shadows stay crisp even on a big island
  placeSun(force) {
    if (!this.sunDir || !this.L) return;
    const t = this.controls.target, E = this.L.E;
    const dist = this.camera.position.distanceTo(t);
    const half = Math.max(60, Math.min(dist * 0.8, E, 450));
    const sc = this.sun.shadow.camera;
    if (force || Math.abs(half - (this.shadowHalf || 0)) > this.shadowHalf * 0.15) {
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.near = 1; sc.far = half * 2 + 900; sc.updateProjectionMatrix();
      this.shadowHalf = half;
    }
    // snap to shadow texels so edges don't shimmer while moving
    const texel = (half * 2) / this.sun.shadow.mapSize.x;
    const tx = Math.round(t.x / texel) * texel, tz = Math.round(t.z / texel) * texel;
    this.sun.target.position.set(tx, t.y, tz);
    this.sun.position.set(tx, t.y, tz).addScaledVector(this.sunDir, half + 450);
  }
  tick() {
    this.clock.update(); const dt = Math.min(0.05, this.clock.getDelta()), t = this.clock.getElapsed();
    if (this.spin) { this.controls.autoRotate = true; this.controls.autoRotateSpeed = 0.6; } else this.controls.autoRotate = false;
    this.controls.update();
    this.placeSun(false);
    const w = this.world;
    if (w) {
      for (const s of w.spinners) s.obj.rotation[s.axis] += s.speed * dt;
      for (const b of w.beams) b.userData.update(dt, this.camera);
      for (const m of w.waterMats) if (m.userData.time) m.userData.time.value = t;
      if (w.smoke) { w.smoke.update(t); w.smoke.points.material.uniforms.uScale.value = this.pointScale; }
      if (w.cozy) w.cozy.update(this.camera);
      if (w.kit) w.kit.update(this.camera);
      w.glows.material.uniforms.uScale.value = this.pointScale;
    }
    this.updateRays(t);
    if (this.rain.lines.visible) {
      const c = this.camera.getWorldDirection(_rv).multiplyScalar(60).add(this.camera.position);
      this.rain.update(t, c);
    }
    if (this.cloudMode === 'game' && this.flightClouds) {
      const target = this.controls.target;
      const yaw = Math.atan2(this.camera.position.x - target.x, this.camera.position.z - target.z);
      this.flightClouds.update(target, dt, yaw, this.timeNow, this.sunDir);
    } else {
      const span = this.cloudSpan || 300, wind = this.cloudOpts.wind;
      for (const c of this.clouds.children) { c.position.x += c.userData.speed * wind * dt; if (c.position.x > span) c.position.x = -span; }
    }
    this.renderer.render(this.scene, this.camera);
  }
}

function dispose(obj) {
  obj.traverse(o => {
    if (o.userData.cozyDispose) o.userData.cozyDispose();   // cozy buildings: batches + Optimized buildings
    if (o.isInstancedMesh || (o.isBatchedMesh && o._matricesTexture)) o.dispose();   // shared tree geometry does not own the per-world instance buffers
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();   // shared = palm shapes (super-palm.js)
    if (o.material && !o.material.userData?.shared) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (m.userData?.shared) continue; if (m.map) m.map.dispose(); m.dispose(); }
    }
  });
}



