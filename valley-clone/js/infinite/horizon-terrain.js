// Dynamic 3D Horizon Terrain system for endless worlds.
// Follows camera at any altitude/distance, providing continuous 3D relief to the horizon.
import * as THREE from 'three';
import { toonGradient } from '../toon.js';
import { CHUNK } from './chunks-data.js';
import { horizonData } from './horizon-data.js';
import { PAINTED_MEADOW_GLSL, MEADOW_UNIFORM } from '../painted-meadow.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';
import { GROUND_ATLAS, GROUND_ATLAS_GLSL, AERIAL_NOISE, AERIAL_DETAIL_GLSL } from './aerial-look.js';
import { GROUND_LOOK, GROUND_LOOK_GLSL } from './ground-look.js';
import { valleyGroundDepth } from './valley-ground.js';

const MASK_N = 128, MASK_HALF = 64;

export class HorizonTerrain {
  static UPLOAD = 512 * 1024;   // bytes of far-land points sent to the graphics card per frame while a new one comes in
  constructor(scene) {
    this.scene = scene;
    this.land = null;
    this.mesh = null;
    this.lastCamX = 0;
    this.lastCamZ = 0;
    this.gridN = 256;
    this.step = 16;

    this.ver=0;this.busy=false;
    this.worker=new Worker(new URL('./horizon-worker.js',import.meta.url),{type:'module'});
    this.worker.onmessage=({data:m})=>{
      if(m.ver!==this.ver)return;
      if(m.stage==='trees'){this.onWoods?.(m.d);return;}   // far woods (horizon-trees.js), valley only
      if(m.stage==='geometry'){this.accept(m.d);return;}
      this.busy=false;
      if(m.stage==='atlas')this.acceptAtlas(m.d);else this.accept(m.d);
    };
    this.worker.onerror=()=>{this.worker.terminate();this.worker=null;this.busy=false;this.buildMesh(this.lastCamX,this.lastCamZ);};
    this.maskData = new Uint8Array(MASK_N * MASK_N);
    this.mask = new THREE.DataTexture(this.maskData, MASK_N, MASK_N, THREE.RedFormat, THREE.UnsignedByteType);
    this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter;
    this.mask.needsUpdate = true;

    this.mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
    // Fill gaps with distant ground. The stencil records where detailed terrain was actually drawn,
    // so even an uncarved horizon that sits higher cannot cover it.
    Object.assign(this.mat,{stencilWrite:true,stencilRef:1,stencilWriteMask:0,stencilFuncMask:1,
      stencilFunc:THREE.NotEqualStencilFunc,stencilFail:THREE.KeepStencilOp,
      stencilZFail:THREE.KeepStencilOp,stencilZPass:THREE.KeepStencilOp});
    this.mat.polygonOffset=true;this.mat.polygonOffsetFactor=1;this.mat.polygonOffsetUnits=2;
    this.uniforms = {
      ...GROUND_ATLAS,uAerialNoise:AERIAL_NOISE,uMeadow:MEADOW_UNIFORM,...CLOUD_SHADOW,uGlBright:GROUND_LOOK.uGlBright,uGlVar:GROUND_LOOK.uGlVar,uGlTint:GROUND_LOOK.uGlTint,
      uMask: { value: this.mask },
      uMaskRect: { value: new THREE.Vector4(-MASK_HALF * CHUNK, -MASK_HALF * CHUNK, 1 / (MASK_N * CHUNK), 1 / (MASK_N * CHUNK)) }
    };

    this.mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFarW;\nattribute float aMeadow;attribute float aRock;varying float vMeadow;varying float vFarRock;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarW = (modelMatrix * vec4(position, 1.0)).xyz;vMeadow=aMeadow;vFarRock=aRock;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFarW;varying float vMeadow;varying float vFarRock;\nuniform sampler2D uMask;\nuniform vec4 uMaskRect;\n'+PAINTED_MEADOW_GLSL+CLOUD_SHADOW_GLSL+AERIAL_DETAIL_GLSL+GROUND_ATLAS_GLSL+GROUND_LOOK_GLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 vgBase=diffuseColor.rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,vgPaintMeadow(diffuseColor.rgb,vFarW.xz),vMeadow);
          diffuseColor.rgb=vgAerialDetail(vgBase,diffuseColor.rgb,vFarW.xz,length(vViewPosition),vMeadow);
          if (uValleyDepth > 0.001) {
            float vgDist = length(vViewPosition);
            vec4 vgFieldPaint = vgGroundAtlasSample(vFarW.xz);
            if (vgFieldPaint.a > 0.004) {
              vec3 vgFieldColor = vgFieldPaint.rgb / vgFieldPaint.a;
              diffuseColor.rgb = mix(diffuseColor.rgb, vgFieldColor, vgFieldPaint.a);
              vgFarCrop = vgValleyField(vgFieldColor) * vgFieldPaint.a;
            }
            diffuseColor.rgb = vgValleyGrass(diffuseColor.rgb, vFarW.xz, vMeadow * (1.0 - vgFarCrop), vgDist);
            diffuseColor.rgb = vgValleyCrop(diffuseColor.rgb, vFarW.xz, vgFarCrop, vgDist);
          } else {
            diffuseColor.rgb = vgGroundAtlas(diffuseColor.rgb, vFarW.xz, 1.0);
          }
          diffuseColor.rgb=vgGroundLook(diffuseColor.rgb,vFarW.xz);
          diffuseColor.rgb*=vgCloudShade(vFarW.xz);
        `)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nvec2 vgChunkEdge=min(fract(vFarW.xz/256.0),1.0-fract(vFarW.xz/256.0))*256.0;\nif (uValleyDepth < 0.001 && min(vgChunkEdge.x,vgChunkEdge.y)>1.5 && texture2D(uMask, (vFarW.xz - uMaskRect.xy) * uMaskRect.zw).r > 0.5) discard;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_toon_fragment>', `
        if (uValleyDepth > 0.001 && vFarRock > 0.01) {
          float up = clamp(dot(normal, viewMatrix[1].xyz), 0.0, 1.0);
          float fade = 1.0 - smoothstep(1700.0, 3800.0, length(vViewPosition));
          diffuseColor.rgb = vgValleyRock(diffuseColor.rgb, vFarW, vec3(0.0, up, 0.0), vFarRock * fade);
        }
        #include <lights_toon_fragment>`);
      valleyGroundDepth(shader);
    };
    this.mat.customProgramCacheKey = () => 'endless-horizon-3d-v12';
  }

  // metres from the grid centre to where the land stops
  get edge() { return this.step * 8 * this.gridN / 2; }

  start(land, camX = 0, camZ = 0) {
    if(this.land?.seed!==land.seed||this.land?.mode!==land.mode)GROUND_ATLAS.uGroundRect.value.z=0;
    this.land = land;this.ver++;this.busy=false;this._dropPending();
    if (this.mesh) {
      this.scene.remove(this.mesh);this.scene.remove(this.loader);
      this.mesh.geometry.dispose();this.back?.dispose();
      this.mesh = null;this.back = null;this.loader = null;
    }
    this.buildMesh(camX, camZ);
  }

  // forest / fields sliders changed: draw the far land again
  refresh(){this.ver++;this.busy=false;this._dropPending();if(this.land)this.buildMesh(this.lastCamX??0,this.lastCamZ??0);}

  setQuality(mode){
    const N=mode==='fast'?128:mode==='detailed'?384:256,step=mode==='fast'?32:16;
    if(this.gridN===N && this.step===step)return;
    this.gridN=N;this.step=step;this.ver++;this.busy=false;this._dropPending();
    if(this.land)this.buildMesh(this.lastCamX,this.lastCamZ);
  }

  buildMesh(cx, cz) {
    if (!this.land) return;
    const originX=Math.floor(cx/this.step)*this.step,originZ=Math.floor(cz/this.step)*this.step;
    if(this.worker && (this.land.mode==='endless' || String(this.land.mode).startsWith('island-'))){
      if(this.busy)return;
      this.lastCamX=originX;this.lastCamZ=originZ;this.busy=true;
      this.lastStamps=this.land.stamps.map(s=>s.id).join(',');
      this.worker.postMessage({seed:this.land.seed,mode:this.land.mode,stamps:this.land.stamps.map(({id,x,z,E,H,n,t})=>({id,x,z,E,H,n,t})),x:cx,z:cz,N:this.gridN,step:this.step,ver:this.ver,style:this.land.use?.style||null,tune:this.land.use?.tune?{...this.land.use.tune}:null,woods:this.woods||null});
      return;
    }
    this.lastCamX=originX;this.lastCamZ=originZ;
    this.accept(horizonData(this.land,this.gridN,this.step,cx,cz));
  }

  // New far land: the first one is shown at once. Later ones are poured into the hidden second copy of the shape a
  // piece at a time (ground picture first, then at most UPLOAD bytes of points per frame), then the two copies swap.
  // Sending all ~8 MB in one frame (new buffers + the unchanging triangle list) froze flight 90-200 ms every 1 km.
  accept(d) {
    if (!this.mesh || !this.renderer || !this._fits(d)) { this._dropPending(); this._show(d, null); return; }
    this._dropPending();
    this.pending = { d, atlas: null, step: 0, key: 0, at: 0 };
  }
  acceptAtlas(d) {
    const atlas=this._makeAtlas(d);this.renderer?.initTexture(atlas);
    if(this.pending){
      this.pending.atlas?.dispose();this.pending.atlas=atlas;
      this.pending.d.cropRect=d.cropRect;
    }else{
      GROUND_ATLAS.uGround.value?.dispose();GROUND_ATLAS.uGround.value=atlas;
      GROUND_ATLAS.uGroundRect.value.fromArray(d.cropRect);
    }
  }
  _dropPending() { this.pending?.atlas?.dispose(); this.pending = null; }
  // the back copy can take this data in place (same grid size)
  _fits(d) { return !!this.back && this.back.attributes.position.array.length === d.pos.length && this.sharedIndex && this.sharedIndex.array.length === d.idx.length; }
  _advance() {
    const p = this.pending; if (!p) return;
    if (p.step === 0) {
      if(p.d.crops){p.atlas = this._makeAtlas(p.d);this.renderer.initTexture(p.atlas);}
      p.step = 1; return;
    }
    const KEYS = [['position', 'pos'], ['normal', 'nor'], ['color', 'col'], ['aMeadow', 'meadow'], ['aRock', 'rock']];
    if (p.key < KEYS.length) {
      // copy the next piece in and send just that piece (the hidden loader mesh makes three.js send it this frame)
      const [name, src] = KEYS[p.key], attr = this.back.attributes[name], from = p.d[src];
      const n = Math.min(from.length - p.at, HorizonTerrain.UPLOAD / 4);
      attr.array.set(from.subarray(p.at, p.at + n), p.at); attr.addUpdateRange(p.at, n); attr.needsUpdate = true;
      p.at += n; if (p.at >= from.length) { p.key++; p.at = 0; }
      return;
    }
    // all in: swap the copies (the picture swaps in the same frame, so land and fields always match)
    this.pending = null;
    this.back.computeBoundingSphere();
    if(p.atlas){
      GROUND_ATLAS.uGround.value?.dispose(); GROUND_ATLAS.uGround.value = p.atlas; GROUND_ATLAS.uGroundRect.value.fromArray(p.d.cropRect);
    }
    const shown = this.mesh.geometry; this.mesh.geometry = this.back; this.back = shown; this.loader.geometry = shown;
  }
  _makeAtlas({crops,cropN}) {
    const atlas=new THREE.DataTexture(crops,cropN,cropN,THREE.RGBAFormat);
    atlas.colorSpace=THREE.NoColorSpace;atlas.magFilter=THREE.LinearFilter;atlas.minFilter=THREE.LinearMipmapLinearFilter;atlas.generateMipmaps=true;atlas.anisotropy=8;atlas.needsUpdate=true;
    return atlas;
  }
  // a far-land shape that uses the shared triangle list (it only depends on the grid size)
  _geometry(pos, nor, col, meadow, rock) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setAttribute('aMeadow',new THREE.BufferAttribute(meadow,1));
    geom.setAttribute('aRock', new THREE.BufferAttribute(rock, 1, true));
    geom.setIndex(this.sharedIndex);
    return geom;
  }
  _show({pos,nor,col,meadow,rock,idx,crops,cropN,cropRect}, ready) {
    // fields, rivers and roads: premultiplied linear colour, smooth filtering (aerial-look.js GROUND_ATLAS)
    if(crops || ready){
      GROUND_ATLAS.uGround.value?.dispose();
      GROUND_ATLAS.uGround.value=ready||this._makeAtlas({crops,cropN});GROUND_ATLAS.uGroundRect.value.fromArray(cropRect);
    }
    // new grid size (or first time): fresh shared triangle list + two copies of the shape (shown + back)
    if (this.mesh) { this.mesh.geometry.dispose(); this.back?.dispose(); }
    this.sharedIndex = new THREE.BufferAttribute(idx, 1);
    const geom = this._geometry(pos, nor, col, meadow, rock);
    geom.computeBoundingSphere();
    this.back = this._geometry(pos.slice(), nor.slice(), col.slice(), meadow.slice(), rock.slice());

    if (this.mesh) {
      this.mesh.geometry = geom;
      this.loader.geometry = this.back;
    } else {
      this.mesh = new THREE.Mesh(geom, this.mat);
      this.mesh.name = 'horizon_terrain';
      this.mesh.renderOrder = 2;   // after the near ground (1): far land hidden behind near land is skipped, not painted
      this.mesh.matrixAutoUpdate = false;
      this.scene.add(this.mesh);
      // never drawn (material hidden), but three.js still sends its shape's changed pieces each frame: that is how
      // the back copy gets filled a piece at a time before it is shown
      this.loader = new THREE.Mesh(this.back, new THREE.MeshBasicMaterial({ visible: false }));
      this.loader.name = 'horizon_loader'; this.loader.frustumCulled = false; this.loader.matrixAutoUpdate = false;
      this.scene.add(this.loader);
    }
  }

  update(camPos) {
    if (!this.mesh || !this.land) return;
    this._advance();
    const dx = camPos.x - this.lastCamX;
    const dz = camPos.z - this.lastCamZ;
    // Re-center when camera moves more than 1 km
    if (Math.hypot(dx, dz) > 1024 || (this.land.mode==='endless' && this.lastStamps!==this.land.stamps.map(s=>s.id).join(','))) {
      this.buildMesh(camPos.x, camPos.z);
    }
  }

  setMask(chunks, camX = 0, camZ = 0) {
    // A loaded valley tile can still miss a draw during shader warm-up. Let stencil coverage decide.
    if (String(this.land?.mode).startsWith('island-')) return;
    const baseCx = Math.floor(camX / CHUNK);
    const baseCz = Math.floor(camZ / CHUNK);
    const minX = (baseCx - MASK_HALF) * CHUNK;
    const minZ = (baseCz - MASK_HALF) * CHUNK;
    if (this.uniforms && this.uniforms.uMaskRect) {
      this.uniforms.uMaskRect.value.set(minX, minZ, 1 / (MASK_N * CHUNK), 1 / (MASK_N * CHUNK));
    }
    this.maskData.fill(0);
    for (const c of chunks.values()) {
      const i = c.cx - (baseCx - MASK_HALF);
      const j = c.cz - (baseCz - MASK_HALF);
      if (i >= 0 && j >= 0 && i < MASK_N && j < MASK_N) {
        this.maskData[j * MASK_N + i] = 255;
      }
    }
    this.mask.needsUpdate = true;
  }
}
