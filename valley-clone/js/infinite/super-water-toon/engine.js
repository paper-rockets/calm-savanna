import * as THREE from 'three';
import { createOcean } from './vendor/pro/js/ocean.js';
import { createToonWaterMaterial } from './vendor/toon/js/toon-water.js';
import { SKY_UNIFORMS } from './vendor/pro/js/sky.js';
import { TERRAIN_GLSL } from './vendor/pro/js/water-glsl.js';
import { QUALITY } from './vendor/toon/js/quality.js';
import { createToonTerrain,STREAM_TERRAIN_GLSL } from './terrain.js';
import { createDrawnWater } from './drawn-water.js';
import { createWaterSplash,createSlaps } from './vendor/toon/js/water-splash.js';
import { createWake } from './wake-adapter.js';
import { bindToonGround } from './ground-wash.js';
import { blendToonSurface } from './surface-blend.js';
import { createFullToonEditor } from './editor.js';
import { createLowResWater } from './low-res-water.js';
const qualityName=name=>({fast:'low',balanced:'medium',detailed:'high'}[name]||name);
const defaultScaleForQuality=q=>(q==='low'?0.5:q==='medium'?0.65:0.75);
function horizonGeometry(){
  const positions=[],indices=[],segments=96,rings=6;
  for(let i=0;i<=rings;i++){const r=9000*Math.pow(10,i/rings);for(let j=0;j<segments;j++){const a=j/segments*Math.PI*2;positions.push(Math.cos(a)*r,0,Math.sin(a)*r);}}
  for(let i=0;i<rings;i++)for(let j=0;j<segments;j++){const a=i*segments+j,b=i*segments+(j+1)%segments,c=a+segments,d=b+segments;indices.push(a,b,c,b,d,c);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);return g;
}
export function createToonWater({renderer,scene,ground,legacy,getLand,getBoats,onSceneChange,onPixelRatioChange}){
  const terrain=createToonTerrain(legacy.uniforms.uSeaLevel.value);
  const sky=THREE.UniformsUtils.clone(SKY_UNIFORMS),empty=new THREE.DataTexture(new Uint8Array(4),1,1);empty.needsUpdate=true;
  const wake=createWake({safeHash:true,scaleAware:true});
  const ocean=createOcean(renderer,{quality:QUALITY.medium,terrainTex:terrain.uniforms.tTerrain.value,mapSize:4096,foamTex:empty,wakeTex:wake.texture,sky});
  const original=ocean.material,material=createToonWaterMaterial(ocean.uniforms);
  Object.assign(material.uniforms,terrain.uniforms);ocean.uniforms=material.uniforms;
  material.vertexShader=material.vertexShader.replace(TERRAIN_GLSL,STREAM_TERRAIN_GLSL);
  material.fragmentShader=material.fragmentShader.replace(TERRAIN_GLSL,STREAM_TERRAIN_GLSL);
  // Match the source viewer's Neutral + sRGB water output without changing the world's renderer.
  try{blendToonSurface(material);}catch(e){}
  material.toneMapped=false;
  material.uniforms.uToonExposure={value:1};
  material.fragmentShader=THREE.ShaderChunk.tonemapping_pars_fragment.replaceAll('toneMappingExposure','uToonExposure')+'\n'+material.fragmentShader.replace('#include <tonemapping_fragment>','gl_FragColor.rgb=NeutralToneMapping(gl_FragColor.rgb);').replace('#include <colorspace_fragment>','gl_FragColor=sRGBTransferOETF(gl_FragColor);');
  // Far sea already hidden by the water's own haze: draw only the haze colour, skip all wave/foam work.
  const farSkip='if (terP.x >= 0.0) discard;';
  if(!material.fragmentShader.includes(farSkip))throw new Error('Toon dry-sand discard missing');
  material.fragmentShader=material.fragmentShader.replace(farSkip,farSkip+`
  if (dist > uFog*3.2){gl_FragColor=vec4(skyColor(normalize(vec3(-V.x,0.02,-V.z))),1.0);gl_FragColor.rgb=NeutralToneMapping(gl_FragColor.rgb);gl_FragColor=sRGBTransferOETF(gl_FragColor);return;}`);
  ocean.mesh.material=material;original.dispose();ocean.mesh.name='Super Water Toon';ocean.mesh.userData.toonWater=true;
  const outer=new THREE.Mesh(horizonGeometry(),material);outer.frustumCulled=false;outer.userData.toonWater=true;ocean.mesh.add(outer);
  const root=new THREE.Group();root.name='Full Super Water Toon';root.visible=false;root.add(ocean.mesh);scene.add(root);
  const uniforms=material.uniforms;uniforms.uEdgeCut.value=1;
  const lowRes=createLowResWater({renderer,ocean,outer,full:material});
  const splash=createWaterSplash(root,uniforms,{cap:3000}),slaps=createSlaps(splash);
  const drawn=createDrawnWater(ocean,{data:[],res:1},1,(x,z)=>terrain.sample(x,z));
  const sandRatio=new THREE.Color(1,1,1),grassRatio=new THREE.Color(1,1,1);
  const api={ocean,root,mesh:ocean.mesh,material,uniforms,terrain,splash,drawn,sandRatio,grassRatio,wake,enabled:false,active:false,time:0,editor:null,lowRes};
  const wash=bindToonGround(ground,api);
  let lastInput=null,lastWakeBoat=null,lastQuality='medium',facade=null;
  function syncLight(){
    const u=legacy.uniforms;uniforms.uSunDir.value.copy(u.uSunDir.value);uniforms.uSunColor.value.copy(u.uSunCol.value).multiplyScalar(u.uSunK.value);
    uniforms.uZenith.value.copy(u.uZenith.value);uniforms.uHorizon.value.copy(u.uHorizon.value);
    uniforms.uAmbient.value.setRGB(.5,.6,.7).multiplyScalar(Math.max(.2,u.uWaterLight.value));uniforms.uSunSize.value=u.uSunK.value;
    uniforms.uGlow.value.copy(u.uSunCol.value).multiplyScalar(Math.max(0,1-u.uSunDir.value.y*5)*.12);
    uniforms.uSkyTime.value=api.time;
  }
  Object.assign(api,{
    setEnabled(value){api.enabled=!!value;if(!value){api.active=false;root.visible=false;wash.setEnabled(false);splash.clear();}api.editor?.syncVisibility();},
    prepass(camera){return lowRes.prepass(camera,api.active&&root.visible);},
    applyMenu(mode,pr,waterScale=1){const q=qualityName(mode);lowRes.setScale(waterScale<1?waterScale:defaultScaleForQuality(q));const ed=api.editor;if(!ed){api.setQuality(mode);return;}ed.state.pr=pr;ed.state.quality=q;ed.refresh();},
    setQuality(name){name=qualityName(name);if(!QUALITY[name]||name===lastQuality)return;lastQuality=name;ocean.setQuality(QUALITY[name]);if(api.editor){api.editor.state.quality=name;api.editor.sync();}},
    makeEditor(host){api.editor=createFullToonEditor({water:api,renderer,host,onSceneChange,onPixelRatioChange});return api.editor;},
    heightForBoat(x,z,t,level=0,inland=false){if(inland||level>.3)return null;return drawn.heightAt(x,z,api.time);},
    boatFacade(){
      if(!facade)facade={...legacy,fft:{...legacy.fft,height:(x,z)=>drawn.heightAt(x,z,api.time)},heightForBoat:(x,z,t,level,inland)=>api.heightForBoat(x,z,t,level,inland)};
      return facade;
    },
    update(input,camera,showWater=true){
      const elapsed=lastInput==null?0:Math.max(0,input-lastInput);lastInput=input;
      lowRes.reset();
      if(!api.enabled){api.active=false;root.visible=false;wash.setEnabled(false);return false;}
      terrain.update(camera,getLand());api.active=terrain.ready;root.visible=api.active&&showWater;
      if(!api.active){wash.setEnabled(false);return false;}
      const speed=api.editor?.paused?0:(api.editor?.waveSpeed??.6),delta=elapsed*speed;api.time+=delta;
      syncLight();ocean.update(api.time,delta,camera);ocean.mesh.position.y=legacy.uniforms.uSeaLevel.value;
      wash.setEnabled(root.visible);
      const rawBoats=getBoats?.()||[];
      let boat=null,bestD2=250*250;
      const cx=camera.position.x,cz=camera.position.z;
      for(let i=0;i<rawBoats.length;i++){
        const b=rawBoats[i];if(!b||!b.sea)continue;
        const dx=b.x-cx,dz=b.z-cz,d2=dx*dx+dz*dz;
        if(d2<bestD2){bestD2=d2;boat=b;}
      }
      if(boat&&root.visible){
        const sn=Math.sin(boat.yaw),cs=Math.cos(boat.yaw),length=boat.v>=4?7.5:4.6,beam=length*.25;
        if(lastWakeBoat&&lastWakeBoat!==boat){wake.clear();uniforms.uWakeRect.value.w=0;}lastWakeBoat=boat;
        wake.uAmp.value=.6*(api.editor?.state.wake??1)*(1+(boat.speed||0)/30);
        uniforms.uWakeRect.value.copy(wake.update(api.time,{length,beam,bow:{x:boat.x+sn*length*.5,z:boat.z+cs*length*.5},dir:{x:sn,z:cs},speed:boat.speed||0}));
        wake.render(renderer);uniforms.uWakeK.value=Math.min(1,length*beam/(16*4.8));
        const hull=drawn.heightAt(boat.x,boat.z,api.time),contacts=[];
        for(const side of [-1,1]){const x=boat.x+cs*beam*.5*side,z=boat.z-sn*beam*.5*side;contacts.push({x,z,water:drawn.heightAt(x,z,api.time),hull,ox:cs*side,oz:-sn*side});}
        slaps(Math.min(delta,.1),contacts);splash.update(Math.min(delta,.1));
      }else{uniforms.uWakeRect.value.w=0;lastWakeBoat=null;splash.update(Math.min(delta,.1));}
      return api.active;
    },
    status:null
  });
  Object.defineProperty(api,'status',{get:()=>({enabled:api.enabled,active:api.active,time:api.time,quality:lastQuality,terrain:terrain.status})});
  return api;
}

