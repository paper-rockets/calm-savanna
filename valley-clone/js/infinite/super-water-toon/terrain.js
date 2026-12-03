import * as THREE from 'three';
// Native Toon R/G/B/A maps, at three resolutions for an endless world.
export const STREAM_TERRAIN_GLSL = `uniform sampler2D tTerrain,tTerrainWide,tTerrainNear;
uniform float uMapSize;
uniform vec4 uTerrainRect,uTerrainWideRect,uTerrainNearRect;
vec4 toonTerrainSample(sampler2D tex,vec4 rect,vec2 p,vec4 fallback){
  if(rect.z<=0.0)return fallback;
  vec2 uv=(p-rect.xy)*rect.z;
  float edge=max(abs(uv.x-.5),abs(uv.y-.5));
  if(edge>=.5)return fallback;
  vec4 data=texture2D(tex,uv);
  return mix(data,fallback,smoothstep(.46,.495,edge));
}
vec4 toonTerrainData(vec2 p){
  vec4 data=toonTerrainSample(tTerrainWide,uTerrainWideRect,p,vec4(-60.0,1000.0,-60.0,1000.0));
  data=toonTerrainSample(tTerrain,uTerrainRect,p,data);
  return toonTerrainSample(tTerrainNear,uTerrainNearRect,p,data);
}
vec2 terrainAt(vec2 p){return toonTerrainData(p).xy;}
vec3 terrainAt3(vec2 p){return toonTerrainData(p).xyz;}`;
export function createToonTerrain(level=0){
  const worker=new Worker(new URL('./terrain-worker.js',import.meta.url),{type:'module'});
  const maps=Array.from({length:3},()=>({tex:new THREE.DataTexture(new Uint16Array(4),1,1,THREE.RGBAFormat,THREE.HalfFloatType),rect:{value:new THREE.Vector4()},data:null,cx:Infinity,cz:Infinity}));
  for(const m of maps){m.tex.minFilter=m.tex.magFilter=THREE.LinearFilter;m.tex.needsUpdate=true;}
  const uniforms={tTerrain:{value:maps[1].tex},tTerrainWide:{value:maps[0].tex},tTerrainNear:{value:maps[2].tex},uMapSize:{value:4096},uTerrainRect:maps[1].rect,uTerrainWideRect:maps[0].rect,uTerrainNearRect:maps[2].rect};
  let version=0,currentLand=null,busy=false,lastError='',completed=0;
  const jobs=[{index:1,size:4096,res:256,snap:512},{index:2,size:1024,res:512,snap:128},{index:0,size:32768,res:128,snap:4096}];
  worker.onerror=e=>{busy=false;lastError=e.message;console.error('Toon shore map failed:',e.message);};
  worker.onmessage=({data:m})=>{
    busy=false;if(m.version!==version)return;
    if(m.error){lastError=m.error;console.error('Toon shore map failed:',m.error);return;}
    const map=maps[m.index];map.tex.dispose();map.tex.image={data:m.bytes,width:m.res,height:m.res};map.tex.needsUpdate=true;
    Object.assign(map,{data:m.data,res:m.res,size:m.size,cx:m.cx,cz:m.cz,ms:m.ms});
    map.rect.value.set(m.cx-m.size/2,m.cz-m.size/2,1/m.size,1/m.size);completed++;
  };
  return {uniforms,maps,
    get ready(){return !!maps[1].data;},get status(){return {busy,error:lastError,completed,version,maps:maps.map(m=>({ready:!!m.data,cx:m.cx,cz:m.cz,size:m.size,res:m.res,ms:m.ms}))};},
    update(camera,land){
      if(land!==currentLand){currentLand=land;version++;for(const m of maps){m.data=null;m.rect.value.set(0,0,0,0);m.cx=m.cz=Infinity;}worker.postMessage({type:'init',seed:land.seed,mode:land.mode,continentData:land.t0||null,tune:land.use?.tune||null});}
      if(busy||lastError)return;
      for(const j of jobs){const m=maps[j.index];if(m.data&&Math.max(Math.abs(camera.position.x-m.cx),Math.abs(camera.position.z-m.cz))<j.size*.2)continue;
        busy=true;worker.postMessage({...j,type:'sample',version,level,cx:Math.round(camera.position.x/j.snap)*j.snap,cz:Math.round(camera.position.z/j.snap)*j.snap});break;}
    },
    sample(x,z){
      let out=[-60,1000,-60,1000];
      for(const index of [0,1,2]){const m=maps[index];if(!m.data)continue;const ux=(x-m.cx)/m.size+.5,uz=(z-m.cz)/m.size+.5,edge=Math.max(Math.abs(ux-.5),Math.abs(uz-.5));if(edge>=.5)continue;
        const px=Math.min(Math.max(ux*m.res-.5,0),m.res-1.001),pz=Math.min(Math.max(uz*m.res-.5,0),m.res-1.001),ix=Math.floor(px),iz=Math.floor(pz),fx=px-ix,fz=pz-iz;
        const e=Math.min(1,Math.max(0,(edge-.46)/.035)),blend=e*e*(3-2*e);
        out=out.map((old,ch)=>{const g=(i,j)=>m.data[((iz+j)*m.res+ix+i)*4+ch];const value=(g(0,0)*(1-fx)+g(1,0)*fx)*(1-fz)+(g(0,1)*(1-fx)+g(1,1)*fx)*fz;return value*(1-blend)+old*blend;});
      }return out;
    },
    dispose(){worker.terminate();for(const m of maps)m.tex.dispose();}
  };
}
