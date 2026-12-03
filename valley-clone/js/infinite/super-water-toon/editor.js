import * as THREE from 'three';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { createToonEditor } from './editor-adapter.js';
import { TOON_PRESETS } from './vendor/toon/js/toon-presets.js';
const ORIGINAL=structuredClone(TOON_PRESETS),KEY='village-full-toon-scene-v1';
const STATE={preset:'sunny',hour:13,wind:9,peak:36,clouds:.3,rain:0,shore:1,wake:1,soft:.5,pr:Math.min(devicePixelRatio,matchMedia('(pointer: coarse)').matches?2:1),quality:matchMedia('(pointer: coarse)').matches?'low':'medium',exposure:1,paused:false};
const RANGES={hour:[0,24],wind:[2,30],peak:[10,200],clouds:[0,1],rain:[0,1],shore:[0,2],wake:[0,2],soft:[0,1],pr:[.5,2],exposure:[.1,3]};
const EFFECTS={bands:[0,3],bigShapes:[0,3],farVariation:[0,2],seaNet:[0,3],caps:[0,3],patches:[0,3],height:[.2,3],speed:[.1,2],chop:[0,2.5],splash:[0,3],shallowSheen:[0,1]};
function validState(value){const out={...STATE};for(const [key,[min,max]]of Object.entries(RANGES))if(Number.isFinite(value[key]))out[key]=Math.min(max,Math.max(min,value[key]));if(TOON_PRESETS[value.preset])out.preset=value.preset;if(['low','medium','high','ultra'].includes(value.quality))out.quality=value.quality;if(typeof value.paused==='boolean')out.paused=value.paused;return out;}
export function createFullToonEditor({water,renderer,host,onSceneChange,onPixelRatioChange}){
  let stored={};try{stored=JSON.parse(localStorage.getItem(KEY)||'{}');}catch{}
  const S=validState(stored),tu=water.uniforms,ocean=water.ocean;
  const wrapper=document.createElement('div');wrapper.id='full-toon-editor';host.append(wrapper);
  const style=document.createElement('style');style.textContent=`#full-toon-editor .lil-gui.root{width:100%;--background-color:#1e1f22;--widget-color:#2c2e33;--text-color:#d8d9dc;--number-color:#9fc3ee;--color:#d8d9dc;--font-size:12px;--input-font-size:12px;--folder-indent:8px}#full-toon-editor .lil-gui.root>.title{display:none}#full-toon-editor .toon-files{display:flex;flex-wrap:wrap;gap:6px;padding:10px 0}#full-toon-editor .toon-files button{flex:1;min-height:34px}#full-toon-editor .toon-state{padding:6px 0;color:#9fc3ee;line-height:1.4}#full-toon-editor input:focus-visible,#full-toon-editor button:focus-visible,#wpanel select:focus-visible{outline:2px solid #9fc3ee;outline-offset:2px}@media(max-width:700px){#full-toon-editor .lil-gui{--font-size:14px;--input-font-size:14px;--widget-height:32px;--padding:8px}#full-toon-editor .toon-files button{min-height:44px}}`;wrapper.append(style);
  const gui=new GUI({title:'Super Water Toon',autoPlace:false,width:300});wrapper.append(gui.domElement);
  let native=null,lastScene=JSON.stringify([S.hour,S.clouds,S.rain]),lastPR=S.pr;
  const view={swell:0};
  const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));}catch{}};
  function sync(){gui.controllersRecursive().forEach(c=>c.updateDisplay());view.swell=native?.wavePreset.swell??0;}
  function refresh(){
    const p=TOON_PRESETS[S.preset];for(const key of ['Shallow','Mid','Deep','Far','Crest'])tu['uT'+key].value.set(p['t'+key]);tu.uTSand.value.set(p.sand);
    tu.uWind.value=S.wind;tu.uSoft.value=S.soft;tu.uRain.value=S.rain;tu.uCloudCover.value=S.clouds;tu.uToonExposure.value=S.exposure;
    const defaultSand=new THREE.Color(ORIGINAL.sunny.sand),defaultGrass=new THREE.Color(ORIGINAL.sunny.grass),sand=new THREE.Color(p.sand),grass=new THREE.Color(p.grass);
    water.sandRatio.setRGB(sand.r/defaultSand.r,sand.g/defaultSand.g,sand.b/defaultSand.b);water.grassRatio.setRGB(grass.r/defaultGrass.r,grass.g/defaultGrass.g,grass.b/defaultGrass.b);
    const swell=native?.wavePreset.swell??0;
    if(ocean.wind!==S.wind||ocean.peak!==S.peak||ocean.swell!==swell)ocean.setWaves(S.wind,S.peak,swell);
    tu.uShoreAmp.value=THREE.MathUtils.clamp(.25+S.wind*.03+S.peak*.004,.2,1.6)*S.shore;
    tu.uShoreFoam.value=Math.min(1,.6+S.wind*.02)*S.shore;tu.uFoamAmount.value=p.foam;tu.uFog.value=p.fog;
    native?.apply();water.setQuality(S.quality);
    if(water.enabled&&S.pr!==lastPR){renderer.setPixelRatio(S.pr);onPixelRatioChange?.();lastPR=S.pr;}
    const sceneState=JSON.stringify([S.hour,S.clouds,S.rain]);if(water.enabled&&sceneState!==lastScene){lastScene=sceneState;onSceneChange?.(S);}
    store();sync();
  }
  function applyPreset(name){const p=TOON_PRESETS[name];S.preset=name;const waves=native.wavePreset;Object.assign(S,{hour:p.hour,clouds:p.clouds,rain:p.rain,wind:waves.wind,peak:waves.peak,exposure:p.exposure??1});native.syncPreset();refresh();}
  gui.add(S,'preset',Object.fromEntries(Object.entries(TOON_PRESETS).map(([key,p])=>[p.label,key]))).name('Scene preset').onChange(applyPreset);
  const waves=gui.addFolder('Water & waves');
  waves.add(S,'wind',2,30,.5).name('Wind speed (m/s)').onChange(refresh);waves.add(S,'peak',10,200,1).name('Wave length (m)').onChange(refresh);
  waves.add(view,'swell',0,6,.1).name('Swell height (m)').onChange(v=>native.setSwell(v));waves.add(S,'shore',0,2,.05).name('Shore waves').onChange(refresh);
  waves.add(S,'paused').name('Pause water').onChange(refresh);
  const sky=gui.addFolder('Sky & weather');sky.add(S,'hour',0,24,.05).name('Time of day').onChange(refresh);sky.add(S,'clouds',0,1,.01).name('Cloud cover').onChange(refresh);sky.add(S,'rain',0,1,.01).name('Rain').onChange(refresh);
  const surface=gui.addFolder('Surface effects'),colours=gui.addFolder('Colours'),boat=gui.addFolder('Boat');boat.add(S,'wake',0,2,.05).name('Wake strength').onChange(refresh);
  const boatNotice=document.createElement('div');boatNotice.className='toon-state';boatNotice.textContent='Wake and splash follow the nearest moving village boat.';
  const advanced=gui.addFolder('Advanced'),waveTuning=advanced.addFolder('Wave tuning'),rendering=advanced.addFolder('Rendering');
  rendering.add(S,'quality',{Low:'low',Medium:'medium',High:'high',Ultra:'ultra'}).name('Quality').onChange(refresh);
  rendering.add(S,'pr',.5,2,.05).name('Pixel density').onChange(refresh);rendering.add(S,'exposure',.1,3,.05).name('Water exposure').onChange(refresh);
  native=createToonEditor({tu,ocean,splash:water.splash,S,refresh,syncUI:()=>{store();sync();},gui,sections:{colours,waveTuning,surface,boat,boatNotice}});
  for(const f of gui.folders)f.close();waves.open();gui.open();
  const files=document.createElement('div');files.className='toon-files';const status=document.createElement('div');status.className='toon-state';status.setAttribute('role','status');
  const download=document.createElement('button'),upload=document.createElement('button'),input=document.createElement('input');download.textContent='Export Toon JSON';upload.textContent='Import Toon JSON';input.type='file';input.accept='.json,application/json';input.hidden=true;
  const snapshot=()=>({format:'village-full-super-water-toon',version:1,state:{...S},water:native.snapshot()});
  download.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='village-super-water-toon.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='Toon settings exported.';};
  function load(value){
    if(value?.format!=='village-full-super-water-toon'||!value.state||!value.water?.E||typeof value.water.presets!=='object')throw new Error('Choose an exported Toon water settings file');
    const effects={};for(const [key,[min,max]]of Object.entries(EFFECTS)){const v=value.water.E[key];if(v!==undefined){if(!Number.isFinite(v))throw new Error('Invalid '+key);effects[key]=Math.min(max,Math.max(min,v));}}
    if(['preset','storm'].includes(value.water.E.waveProfile))effects.waveProfile=value.water.E.waveProfile;if(/^#[0-9a-f]{6}$/i.test(value.water.E.foamTint||''))effects.foamTint=value.water.E.foamTint;
    const presets={};for(const [key,p]of Object.entries(value.water.presets)){if(!ORIGINAL[key]||!p||typeof p!=='object')continue;const values={};for(const c of ['tShallow','tMid','tDeep','tFar','tCrest','sand','grass'])if(/^#[0-9a-f]{6}$/i.test(p[c]||''))values[c]=p[c];if(Number.isFinite(p.swell))values.swell=Math.min(6,Math.max(0,p.swell));presets[key]=values;}
    Object.assign(S,validState(value.state));native.load({E:effects,presets});refresh();native.syncPreset();
  }
  upload.onclick=()=>input.click();input.onchange=async()=>{try{if(!input.files[0])return;if(input.files[0].size>65536)throw new Error('File exceeds 64 KB');load(JSON.parse(await input.files[0].text()));status.textContent='Toon settings imported.';}catch(error){status.textContent='Import failed: '+error.message;}finally{input.value='';}};
  files.append(download,upload,input);wrapper.append(files,status);
  refresh();
  return {gui,wrapper,state:S,refresh,sync,snapshot,load,applyPreset,syncVisibility(){wrapper.hidden=!water.enabled;},get waveSpeed(){return native.waveSpeed;},get paused(){return S.paused;},get native(){return native;}};
}
