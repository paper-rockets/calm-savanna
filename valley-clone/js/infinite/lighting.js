// The village generator's light for the big world: same time-of-day keys (timeAt), sky gradient, sun, sky light,
// room reflections and soft shadows that follow what you look at (same recipe as Stage in js/scene.js).
import * as THREE from 'three';
import { SAND_SUN,SAND_LIGHT } from '../sand-surface.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { timeAt, TIMES } from '../scene.js';
import { WATER_SKY } from './painted-water.js';
import { updatePaintedDay } from '../painted-bounce.js';
import { rainyTime } from '../weather.js';
import { setBlobSun } from './tree-blob.js';

export { TIMES };

// Neutral daylight fill preserves grass/stone colours; warmth comes from the
// low sun and horizon instead of an orange tint across the entire landscape.
const WORLD_LIGHT = [
  [0,'#bbc9eb',.65,'#8795bd','#454c63',.8,'#142443','#344660','#34435b','#9caac6'],
  [6.1,'#ffd6ba',1.25,'#c1cddd','#757987',1.25,'#607d9f','#e5b9a5','#b4b2b4','#ebd4c6'],
  [8,'#fff0dc',1.9,'#d0deeb','#949a98',1.55,'#76a3c3','#d5e2df','#c3d5db','#fff5e5'],
  [13,'#fff8eb',2.0,'#d1e1ed','#a0a69e',1.55,'#72a3c8','#d2e1e5','#c6d9df','#ffffff'],
  [16.5,'#fff0db',1.85,'#d1dfeb','#969d98',1.5,'#7ca4c4','#dde0d9','#cbd5d6','#fff7e9'],
  [19,'#ffd1a5',1.55,'#becddd','#85828a',1.2,'#7188a8','#e4baa0','#c3b6ad','#f4d7bc'],
  [20.3,'#d7cfdf',.55,'#a0b1cd','#626b7e',1.0,'#394f75','#8793af','#7b8b9f','#b5bed0'],
  [23,'#bbc9eb',.65,'#8795bd','#454c63',.8,'#142443','#344660','#34435b','#9caac6'],
  [24,'#bbc9eb',.65,'#8795bd','#454c63',.8,'#142443','#344660','#34435b','#9caac6']
];
function worldTime(hour){
  const h=((hour%24)+24)%24,t={...timeAt(h)};
  let i=0;while(i<WORLD_LIGHT.length-2&&h>WORLD_LIGHT[i+1][0])i++;
  const a=WORLD_LIGHT[i],b=WORLD_LIGHT[i+1],f=(h-a[0])/(b[0]-a[0]);
  const keys=['sun','sunI','sky','gnd','hemiI','top','bot','fog','cloud'];
  keys.forEach((key,j)=>{t[key]=typeof a[j+1]==='number'?a[j+1]+(b[j+1]-a[j+1])*f:new THREE.Color(a[j+1]).lerp(new THREE.Color(b[j+1]),f).getStyle();});
  return t;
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

export class Lighting {
  constructor(scene, renderer, camera, controls, hemi, sun) {
    this.scene = scene; this.renderer = renderer; this.camera = camera; this.controls = controls;
    this.hemi = hemi; this.sun = sun;
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    const maxT = renderer.capabilities.maxTextureSize, size = maxT >= 8192 ? 4096 : 2048;
    sun.castShadow = true; sun.shadow.mapSize.set(size, size);
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
    scene.add(sun.target);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.fogColor = new THREE.Color('#d6e8f6');
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.half = 0;
    this.shadowRight=new THREE.Vector3();this.shadowUp=new THREE.Vector3();this.shadowCenter=new THREE.Vector3();
    this.hour = 10;
    this.weather = 'clear';
    this.shadowsOn = true; this.shadowScale = 1;   // editor: Atmosphere > Bloom & shadows (Shadows, Shadow distance)
  }
  setWeather(mode) { this.weather=mode;this.setHour(this.hour); }
  setHour(hour) {
    this.hour = hour;
    let t = (this.timeFn || worldTime)(hour, this.weather);
    if(!t.superLook && (this.weather==='rain' || this.weather==='overcast'))t=rainyTime(t);
    if(this.weather==='mist')t={...t,hemiI:t.hemiI*1.08,sunI:t.sunI*.7};
    this.timeNow = t;
    this.renderer.toneMappingExposure = t.exposure ?? 0.9;
    this.scene.userData.waterBloom = t.bloom ?? 0;
    updatePaintedDay(t);
    WATER_SKY.value.set(t.bot);
    const el = THREE.MathUtils.degToRad(t.el), az = THREE.MathUtils.degToRad(t.az);
    this.sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    setBlobSun(this.sunDir);
    SAND_SUN.value.copy(this.sunDir);SAND_LIGHT.value=(this.weather==='rain'||this.weather==='overcast')?.08:this.weather==='mist'?.4:Math.min(1,t.sunI/2.3);
    this.sun.color.set(t.sun); this.sun.intensity = t.sunI;
    this.hemi.color.set(t.sky); this.hemi.groundColor.set(t.gnd);
    // shade is lit by the sky, never near-black: 20 % more sky light, up to 45 % when the sun is low (long dawn / dusk shadows)
    this.hemi.intensity = t.hemiI * (1.2 + 0.25 * (1 - THREE.MathUtils.smoothstep(t.el, 5, 30)));
    if (this.onSky) this.onSky(t, this.sunDir, this.weather);   // sky dome (aerial-look.js) instead of a flat screen picture
    else {
      if (this.scene.background && this.scene.background.dispose) this.scene.background.dispose();
      this.scene.background = skyTexture(t.top, t.bot);
    }
    this.fogColor.set(t.fog);
    if (this.scene.fog) this.scene.fog.color.copy(this.fogColor);
    this.scene.environmentIntensity = t.env;
    if (this.onHour) this.onHour(t);
    this.place(true);
  }
  // the shadow box follows the orbit point so shadows stay crisp near the camera; off when high up.
  // While flying, this.follow() gives the plane: the box then spans the plane and the orbit point, so the plane's
  // own shadow (on the same sun ray as the plane) lands inside it, and reaches deep enough for the ground below.
  place(force) {
    const t = this.controls.target, alt = this.camera.position.y, f = this.follow?.();
    const on = this.shadowsOn && alt < 900 && this.sunDir.y > 0.02;
    this.sun.castShadow = on;

    let cx = t.x, cy = t.y, cz = t.z, reach = 0, depth = 0;
    if (f) { cx = (t.x + f.x) / 2; cy = (t.y + f.y) / 2; cz = (t.z + f.z) / 2; reach = Math.hypot(t.x - f.x, t.y - f.y, t.z - f.z) / 2 + 40; depth = Math.max(0, f.y) / Math.max(this.sunDir.y, 0.2); }
    const half = Math.max(450, Math.min(reach, 600)) * this.shadowScale;
    const far = half * 2 + 1200 + depth;
    const sc = this.sun.shadow.camera;
    if (force || Math.abs(half - this.half) > this.half * 0.15 || far > sc.far || far < sc.far * 0.7) {
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.near = 1; sc.far = far; sc.updateProjectionMatrix();
      this.half = half;
    }
    // Reuse the actual shadow projection width between its updates.
    const texel = (this.half * 2) / this.sun.shadow.mapSize.x;
    // Snap in the light's image plane. World X/Z snapping drifted vertically
    // through the shadow pixels when the sun was tilted.
    const right=this.shadowRight.set(this.sunDir.z,0,-this.sunDir.x).normalize();
    if(right.lengthSq()<.5)right.set(1,0,0);
    const up=this.shadowUp.crossVectors(this.sunDir,right).normalize();
    const center=this.shadowCenter.set(cx,cy,cz),along=center.dot(this.sunDir);
    const u=Math.round(center.dot(right)/texel)*texel,v=Math.round(center.dot(up)/texel)*texel;
    center.copy(right).multiplyScalar(u).addScaledVector(up,v).addScaledVector(this.sunDir,along);
    this.sun.target.position.copy(center);
    this.sun.position.copy(center).addScaledVector(this.sunDir,this.half+600);
    this.sun.target.updateMatrixWorld();
  }
}
