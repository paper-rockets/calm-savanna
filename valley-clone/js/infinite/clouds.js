// Puffy clouds for the big world: the generator's cloud recipe (lumps from Builder), made much bigger and kept
// around the camera, drifting with the wind and visible from above as well as below.
import * as THREE from 'three';
import { Builder, P } from '../builder.js';
import { toonGradient } from '../toon.js';
import { CLOUD_SHADOW, CLOUD_MAX,updateCloudShadowMap } from '../cloud-shadow.js';
import { qualityFor } from './quality.js';

// smooth light-to-dark ramp (the old 4 hard steps showed as stair-stepped bands inside the clouds)
function softRamp() {
  const n = 64, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const x = i / (n - 1), t = THREE.MathUtils.smoothstep(x, 0.05, 0.95), v = Math.round(255 * (0.46 + 0.54 * t)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}
const SPAN = 6000;            // clouds fill a square this wide around the camera
const BIG = 7;                // size of a cloud compared with the village-page ones

export class BigClouds {
  constructor(scene, count = 48) {
    this.group = new THREE.Group(); this.group.name = 'clouds'; scene.add(this.group);
    this.mat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: softRamp(), emissive: '#ffffff', emissiveIntensity: 0.12 });
    let s = 424242;
    const rng = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    this.items = [];
    this.qualityCount=count;this.cover=.3;this.cloudSize=1;this.windSpeed=12;
    for (let i = 0; i < count; i++) {
      const B = new Builder(rng); B.jit = 0;
      const k = 5 + Math.floor(rng() * 6), W = 14 + rng() * 22;
      for (let j = 0; j < k; j++) {
        const x = (rng() - 0.5) * W, z = (rng() - 0.5) * W * 0.45, r = 5 + rng() * 7 * (1 - Math.abs(x) / W);
        B.sphere(x, r * 0.35, z, r, r * 0.8, r * 0.9, '#ffffff', { proto: P.lump[j % 4] });
      }
      B.box(0, 0.5, 0, W * 0.9, 1, W * 0.35, '#ffffff');
      const mesh = B.finish({ solid: this.mat }, { castShadow: false });
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      mesh.scale.setScalar(BIG * (1.2 + rng() * 1.1));
      this.group.add(mesh);
      this.items.push({ mesh, W, sc: mesh.scale.x, x: rng() * SPAN, z: rng() * SPAN, y: 650 + rng() * 350, speed: 6 + rng() * 6 });
    }
  }
  setColor(c) { this.mat.color.set(c); this.mat.emissive.set(c); }
  setQuality(mode){this.qualityCount=qualityFor(mode).puffyClouds;}
  update(dt, camera, sunDir) {
    this.group.visible = true;
    // Shadows remain visible when flying above the clouds, and fade at low sun.
    const count=Math.min(this.items.length,Math.ceil(this.qualityCount*Math.min(1,this.cover/.6)));
    const shade = count>0 && sunDir && sunDir.y > 0.12;
    CLOUD_SHADOW.uCloudN.value = shade ? Math.min(CLOUD_MAX, count) : 0;
    const cx = camera.position.x, cz = camera.position.z;
    let i = 0;const shadows=[];
    for (let index=0;index<this.items.length;index++) {
      const it=this.items[index];it.x += it.speed * dt*this.windSpeed/12;
      it.mesh.visible=index<count;if(!it.mesh.visible)continue;
      const scale=it.sc*this.cloudSize*(.8+this.cover);it.mesh.scale.setScalar(scale);
      // wrap so every cloud stays within SPAN/2 of the camera, drifting east
      const wx = ((it.x - cx + SPAN / 2) % SPAN + SPAN) % SPAN - SPAN / 2 + cx;
      const wz = ((it.z - cz + SPAN / 2) % SPAN + SPAN) % SPAN - SPAN / 2 + cz;
      it.mesh.position.set(wx, it.y, wz);
      if (shade && i < CLOUD_MAX) {
        // Project to approximate terrain level along the actual sun direction.
        const k = (it.y - 20) / sunDir.y;
        CLOUD_SHADOW.uCloudS.value[i].set(wx - sunDir.x * k, wz - sunDir.z * k, (it.W * 0.5 + 6) * scale * 1.3, (it.W * 0.25 + 6) * scale * 1.3);
      }
      if(shade){const v=CLOUD_SHADOW.uCloudS.value[i];shadows.push([v.x,v.y,v.z,v.w]);}
      i++;
    }
    this.shadowTime=(this.shadowTime||0)+dt;
    if(shade && (this.shadowTime>.16||this.shadowX===undefined||Math.hypot(cx-this.shadowX,cz-this.shadowZ)>64)){
      updateCloudShadowMap(shadows,cx,cz,SPAN*1.5);this.shadowTime=0;this.shadowX=cx;this.shadowZ=cz;
    }
  }
}
