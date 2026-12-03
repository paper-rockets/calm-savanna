import * as THREE from 'three';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { initSky, envConfigs } from './sky.js';
import { createNightSky } from './night-sky.js';
import { createGroundMist } from './ground-mist.js';
import { GROUND_LOOK, GRASS_PICTURES, setGrassPicture } from '../infinite/ground-look.js';
import { defaults } from './defaults.js';
import { setupSavannaMenu } from './savanna-menu.js';
import { updatePaintedSavannaLighting, NIGHT_LOOK, NIGHT_COLOUR } from '../infinite/savanna-lighting.js';
const NIGHT_BASE = 0.8;
import { PAINTED_CANOPY_DAY } from '../infinite/painted-canopy-trees.js';
import { ISLAND_LOOK } from '../infinite/island-look.js';
import { GRADE_DEFAULTS, buildGradeGUI, gradeActive } from './grade.js';
import { bindWorld, getWorldSurface } from './world.js';
import { initPlayer } from './player.js';
import { initFlight } from './flight.js';
import { initFlightEffects } from './flight-effects.js';
import { getInputState } from './input.js';
import { biplaneEngine, windGain, windFilter, initAudio, setMusicVolume, tracks, selectTrack } from './audio.js';
import { roystanParams, syncRoystanUniforms, applyRoystanShader } from './shaders/roystanToon.js';
import { toonGradient } from '../toon.js';
import { createWorldMap } from './world-map.js';
import { THEME_KEYS, THEMES } from '../themes.js';
import { COZY, saveCozy } from '../cozy-lod/settings.js';

const $=id=>document.getElementById(id);
const safeRead=key=>{try{return JSON.parse(localStorage.getItem(key)||'{}');}catch{return {};}};
export function createFlightEditor(ctx){
  const {scene,camera,renderer,controls,light,hemi,sun,aerial,post,clouds,atmosphere,life,getLand,say}=ctx;
  const isPaintedSavanna = getLand().mode === 'island-savanna2';
  // As Trees Terrains: no film curve and no screen-brightening step at the end. Its composer has no OutputPass,
  // so the raw colours go straight to the screen (deep blue day, crimson dusk). The Exposure setting has no effect then, as there.
  renderer.toneMapping=THREE.NoToneMapping;renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
  bindWorld(getLand);
  const saved=safeRead('vg.v3.editor');
  const p=Object.assign({},GRADE_DEFAULTS,defaults,ISLAND_LOOK?{sunElevation:38,sunAzimuth:218}:{},saved.settings||{},{flightActive:false});
  p.skyPreset=saved.settings?.skyPreset||'day';
  if(p.skyPreset==='reference')p.skyPreset='dusk';
  // Day at 10 am: at noon the sun is straight overhead, never on screen, so no god rays
  const presetHours={day:ISLAND_LOOK?16.2:10,dusk:19,night:23};
  if(saved.settings?.raysVersion!==1){
    if(p.skyPreset==='day'&&saved.settings?.skyHour===12)saved.settings.skyHour=10;
    p.raysVersion=1;
  }
  // Once: god rays and haze switch to the Trees Terrains look (user, 2026-10-13). Hand-edited ray values stay.
  if((saved.settings?.ttLookVersion||0)<2){
    if(p.godRayDensity===.35&&p.godRayDecay===.93&&p.godRayWeight===.4)Object.assign(p,{godRayDensity:defaults.godRayDensity,godRayDecay:defaults.godRayDecay,godRayWeight:defaults.godRayWeight});
    Object.assign(p,{hazeShafts:defaults.hazeShafts,godRays:defaults.godRays,summerFilter:defaults.summerFilter,exposure:defaults.exposure});
    if(saved.settings)for(const k of ['cinematicLook','cinematicStrength','cinematicContrast','cinematicSaturation','cinematicWarmth','cinematicVignette','cinematicGrain','cinematicBars','cinematicDepthBlur'])delete saved.settings[k];
    if(saved.palettes?.[0]?.zenith==='#417898')delete saved.palettes[0];   // island-look Day colours -> Trees Terrains Day
    p.ttLookVersion=2;
  }
  // Once: Sky tab back to the Trees Terrains values (user, 2026-10-13): gradient .7/.08 and the code's Day/Dusk/Night colours and light.
  if((saved.settings?.ttLookVersion||0)<3){
    Object.assign(p,{gradientPower:defaults.gradientPower,gradientMidOffset:defaults.gradientMidOffset});
    delete saved.palettes;
    p.ttLookVersion=3;
  }
  // Once: Night = the Wanderlust-II night sky (user, 2026-10-13): its Night colours replace the saved Night palette.
  if((saved.settings?.ttLookVersion||0)<5){if(saved.palettes)delete saved.palettes[2];p.ttLookVersion=5;}
  // Once: keep a thin horizon veil instead of the broad flat band (user, 2026-10-13).
  if((saved.settings?.horizonHazeVersion||0)<1){
    p.gradientMidOffset=Math.min(p.gradientMidOffset,defaults.gradientMidOffset);
    p.horizonHazeVersion=1;
  }
  // Wanderlust azimuth zero points toward -Z, 270 degrees in this viewer.
  if (isPaintedSavanna && p.moonAzimuth === defaults.moonAzimuth) p.moonAzimuth = 270;
  p.skyHour=Number.isFinite(saved.settings?.skyHour)?saved.settings.skyHour:(presetHours[p.skyPreset]??light.hour);
  p.animalsOn=saved.settings?.animalsOn??true;p.npcsOn=saved.settings?.npcsOn??true;
  p.animalPopulation=saved.settings?.animalPopulation??1;p.npcPopulation=saved.settings?.npcPopulation??1;
  p.engineOn=saved.settings?.engineOn??true;p.engineVolume=saved.settings?.engineVolume??.038;
  Object.assign(p,{cinematicLook:saved.settings?.cinematicLook||'natural',cinematicStrength:saved.settings?.cinematicStrength??1,cinematicContrast:saved.settings?.cinematicContrast??1,cinematicSaturation:saved.settings?.cinematicSaturation??1,cinematicWarmth:saved.settings?.cinematicWarmth??0,cinematicVignette:saved.settings?.cinematicVignette??0,cinematicGrain:saved.settings?.cinematicGrain??0,cinematicBars:saved.settings?.cinematicBars??false,smoothFlightShadows:saved.settings?.smoothFlightShadows??true,cinematicDepthBlur:saved.settings?.cinematicDepthBlur??0,cinematicFocus:saved.settings?.cinematicFocus??600,cinematicFocusRange:saved.settings?.cinematicFocusRange??1200,dslr:saved.settings?.dslr??false});
  window.params=p;
  const palettes=envConfigs.map((c,i)=>Object.assign({zenith:'#'+new THREE.Color(c.bg).getHexString(),mid:'#'+new THREE.Color(c.skyMid).getHexString(),horizon:'#'+new THREE.Color(c.skyHorizon).getHexString(),horizonGlow:c.horizonGlow,ambient:'#'+new THREE.Color(c.amb).getHexString(),sun:'#'+new THREE.Color(c.dir).getHexString(),ambientIntensity:c.ambI,sunIntensity:c.dirI,cloud:'#'+new THREE.Color(c.cloudCol).getHexString()},saved.palettes?.[i]||{}));
  // Migrate only untouched legacy palettes; edited/imported colors remain the user's.
  const legacyPalettes=[null,{zenith:'#2a5090',mid:'#c85078',horizon:'#ffa07a',cloud:'#fffaec',sun:'#f09e9e',ambient:'#ffffff',sunIntensity:4.92,ambientIntensity:1.833},{zenith:'#162d5a',mid:'#1d3a6e',horizon:'#224888',cloud:'#2e4a80',sun:'#ffbb55',ambient:'#7788bb',sunIntensity:3.5,ambientIntensity:1.5}];
  const oldDusk={zenith:'#22153f',mid:'#a62552',horizon:'#ff5930',cloud:'#ffb76e',sun:'#ffb870',ambient:'#d8a2aa'};
  const goldDusk={zenith:'#2b3470',mid:'#c0809e',horizon:'#ffb877',cloud:'#ffd3b8',sun:'#ffc994',ambient:'#b4b2d8'};
  if(saved.palettes?.[1]&&[oldDusk,goldDusk].some(old=>Object.entries(old).every(([k,v])=>saved.palettes[1][k]===v))){const c=envConfigs[1];Object.assign(palettes[1],{zenith:'#'+new THREE.Color(c.bg).getHexString(),mid:'#'+new THREE.Color(c.skyMid).getHexString(),horizon:'#'+new THREE.Color(c.skyHorizon).getHexString(),horizonGlow:c.horizonGlow,cloud:'#'+new THREE.Color(c.cloudCol).getHexString(),sun:'#'+new THREE.Color(c.dir).getHexString(),ambient:'#'+new THREE.Color(c.amb).getHexString(),ambientIntensity:c.ambI});}
  // Dusk/Night colours that were v3's own defaults before the Trees Terrains sky came back: swap them for the current defaults.
  const prevDefaults=[null,{zenith:'#2e2f6e',mid:'#c06a96',horizon:'#ff9468',cloud:'#f6aab8',sun:'#ffb08a',ambient:'#b4b2d8'},{zenith:'#0c1430',mid:'#172545',horizon:'#203352',cloud:'#2e4a80',sun:'#bdcaff',ambient:'#8396be'}];
  for(const i of [1,2])if(saved.palettes?.[i]&&Object.entries(prevDefaults[i]).every(([k,v])=>saved.palettes[i][k]===v)){const c=envConfigs[i];Object.assign(palettes[i],{zenith:'#'+new THREE.Color(c.bg).getHexString(),mid:'#'+new THREE.Color(c.skyMid).getHexString(),horizon:'#'+new THREE.Color(c.skyHorizon).getHexString(),horizonGlow:c.horizonGlow,cloud:'#'+new THREE.Color(c.cloudCol).getHexString(),sun:'#'+new THREE.Color(c.dir).getHexString(),ambient:'#'+new THREE.Color(c.amb).getHexString(),sunIntensity:c.dirI,ambientIntensity:c.ambI});}
  for(const i of [1,2])if(saved.palettes?.[i]&&Object.entries(legacyPalettes[i]).every(([k,v])=>saved.palettes[i][k]===v)){
    const c=envConfigs[i];Object.assign(palettes[i],{zenith:'#'+new THREE.Color(c.bg).getHexString(),mid:'#'+new THREE.Color(c.skyMid).getHexString(),horizon:'#'+new THREE.Color(c.skyHorizon).getHexString(),cloud:'#'+new THREE.Color(c.cloudCol).getHexString(),sun:'#'+new THREE.Color(c.dir).getHexString(),ambient:'#'+new THREE.Color(c.amb).getHexString(),sunIntensity:c.dirI,ambientIntensity:c.ambI});
  }
  const sky=initSky(scene,p);const nightSky=createNightSky(scene,p);const mist=createGroundMist(scene,p);sky.skyDome.name='Trees Terrains procedural sky';
  aerial.dome.visible=false;
  clouds.configure({...atmosphere,cloudStyle:'off'});
  clouds.configure=()=>{}; // its flat cloud layer stays off; it only keeps the ground cloud-shadow map (painted clouds, main.js)
  for(const id of ['cloudStyle','cloudCover','cloudSize','cloudSpeed'])$(id).closest('.row').hidden=true;
  const loader=new GLTFLoader(),draco=new DRACOLoader();draco.setDecoderPath('assets/draco/');loader.setDRACOLoader(draco);loader.setKTX2Loader(new KTX2Loader().setTranscoderPath('assets/basis/').detectSupport(renderer));loader.setMeshoptDecoder(MeshoptDecoder);
  const player=initPlayer(scene,{spawnPosition:{x:0,z:0}},loader,toonGradient(),p);
  player.playerGrp.visible=false;
  const followCamera=camera.clone();
  const flight=initFlight(scene,followCamera,renderer,player.playerGrp,player.playerVisuals,null,p);
  const effects=initFlightEffects(scene,camera,player.playerGrp,p);
  effects.setTrailsVisible(false);effects.setStreaksVisible(false);
  const modelSelect=$('top-model-select');
  for(const m of player.flightModels)modelSelect.add(new Option(m.name,m.id));
  modelSelect.value=player.flightModels.some(m=>m.id===p.model)?p.model:'kiki';
  if(isPaintedSavanna)p.model=modelSelect.value;
  function loadModel(){p.model=modelSelect.value;const index=player.flightModels.findIndex(m=>m.id===p.model);say('Loading '+player.flightModels[index].name+'…');player._fmLoadAndActivate(index,()=>say(player.flightModels[index].name+' ready'));save();}
  modelSelect.onchange=loadModel;
  addEventListener('flight-model-changed',e=>{p.model=e.detail.config.id;modelSelect.value=p.model;save();});
  addEventListener('flight-model-error',e=>say('Could not load '+e.detail.name+'. Choose another model.'));
  const biome=$('top-biome-select'),worldBiome=$('wStyle');
  biome.setAttribute('aria-label','Village architecture');biome.title='Village architecture. Locations and layouts follow the terrain.';
  biome.add(new Option('Local village styles',''));
  for(const key of THEME_KEYS)biome.add(new Option(key==='seaside'?'Fishing / harbour':key==='savanna'?'Savanna villages':THEMES[key].label,key));
  biome.onchange=()=>{ctx.villages.setStyle(biome.value);save();say(biome.selectedOptions[0].textContent+' · village locations stay the same');};
  worldBiome.addEventListener('change',save);
  function save(){try{localStorage.setItem('vg.v3.editor',JSON.stringify({version:3,settings:p,palettes,roystan:roystanParams,world:{biome:worldBiome.value,architecture:biome.value}}));}catch{say('Settings could not be saved on this device.');}}
  if(saved.world?.biome&&[...worldBiome.options].some(o=>o.value===saved.world.biome)){worldBiome.value=saved.world.biome;worldBiome.onchange();}
  const architecture=saved.world?.architecture??saved.world?.biome??'';if([...biome.options].some(o=>o.value===architecture)){biome.value=architecture;ctx.villages.setStyle(architecture);}
  Object.assign(roystanParams,saved.roystan||{});syncRoystanUniforms();
  const root=$('editor-panel');
  const panel=document.querySelector('.panel');panel.classList.remove('hidden');$('world-pane').append(panel);
  function setTab(tab){root.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});root.querySelectorAll('[data-pane]').forEach(e=>e.hidden=e.dataset.pane!==tab);$('editor-search').hidden=isPaintedSavanna||tab==='world';root.querySelector('.editor-scroll').scrollTop=0;}
  root.querySelectorAll('[data-tab]').forEach(b=>{b.onclick=()=>setTab(b.dataset.tab);b.onkeydown=e=>{const tabs=[...root.querySelectorAll('[data-tab]:not([hidden])')],i=tabs.indexOf(b);let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();setTab(tabs[next].dataset.tab);tabs[next].focus();};});
  $('editor-import-button').onclick=()=>$('editor-import').click();
  function setSettings(open, restoreFocus = true) {
    root.hidden = !open;
    const button = $('settings-button');
    button.setAttribute('aria-expanded', String(open));
    if (open) {
      setBar(false);
      if (isPaintedSavanna) {
        for (const id of ['dbPanel', 'tdPanel', 'sgPanel']) {
          const drawer = $(id);
          if (drawer && !drawer.hidden) drawer.querySelector('[data-a="close"]')?.click();
        }
        if (ctx.waterEditor && !ctx.waterEditor.el.hidden) ctx.waterEditor.toggle();
        root.querySelector('[data-tab][aria-selected="true"]')?.focus();
      }
    } else if (restoreFocus && isPaintedSavanna) button.focus();
  }
  function toggleSettings(){setSettings(root.hidden);}
  // phone menu button: shows / hides the top bar (on a computer the bar is always there)
  function setBar(open){document.body.classList.toggle('bar-open',open);$('top-menu-btn').setAttribute('aria-expanded',String(open));}
  $('top-menu-btn').onclick=()=>{const open=!document.body.classList.contains('bar-open');setBar(open);if(open&&!root.hidden){root.hidden=true;$('settings-button').setAttribute('aria-expanded','false');}};
  $('settings-button').onclick=toggleSettings;$('editor-close').onclick=toggleSettings;
  $('panelToggle').onclick=toggleSettings;
  $('editor-search').oninput=e=>{const q=e.target.value.toLowerCase();root.querySelectorAll('.lil-gui .controller').forEach(el=>{el.hidden=!!q&&!el.textContent.toLowerCase().includes(q);});};
  const guis={};for(const tab of isPaintedSavanna ? ['sky','flight','world'] : ['sky','clouds','flight','life','debug']){const gui=new GUI({container:$(tab+'-pane'),title:tab,width:320});gui.domElement.classList.add('editor-gui');gui.domElement.querySelector(':scope > .title')?.setAttribute('hidden','');guis[tab]=gui;}
  const savannaTimeButtons = isPaintedSavanna ? setupSavannaMenu(root, guis, {
    closeSettings: restoreFocus => setSettings(false, restoreFocus),
    chooseTime: selectTimeOfDay,
    setupViewingMode: ctx.setupViewingMode,
  }) : null;
  const add=(g,obj,key,label,min,max,step)=>{const c=min===undefined?g.add(obj,key):g.add(obj,key,min,max,step);return c.name(label).onChange(()=>{apply();save();});};
  const color=(g,obj,key,label)=>g.addColor(obj,key).name(label).onChange(()=>{apply();save();});
  const skyGUI=guis.sky;
  const performanceGUI=isPaintedSavanna?skyGUI.addFolder('Performance').close():null;
  if(performanceGUI)ctx.setupPerformance(performanceGUI);
  const advancedGUI=isPaintedSavanna?skyGUI.addFolder('Advanced').close():skyGUI;
  const lightingGUI=isPaintedSavanna?advancedGUI.addFolder('Lighting'):skyGUI;
  // Savanna 2 (owner 2026-11-22: 'improve the Sunset and Night menus, currently its all over the place, messy' + 'controls
  // for fast edit'): everything for the sunset in one folder and everything for the night in another, on the main Scene
  // page, most used rows first. The rows are created here once (not copies); other terrains keep the old places.
  const sunsetGUI=isPaintedSavanna?skyGUI.addFolder('Sunset'):null,nightTimeGUI=isPaintedSavanna?skyGUI.addFolder('Night'):null;
  const skyTime={hour:p.skyHour};
  function selectTimeOfDay(preset){
    p.skyPreset=preset;p.skyHour=presetHours[preset];
    skyTime.hour=p.skyHour;light.setHour(p.skyHour);apply();refresh();syncTimeButtons();save();
  }
  function syncTimeButtons(){
    const selected=['day','dusk','night'][phase()];
    if (savannaTimeButtons) {
      for (const [preset, button] of Object.entries(savannaTimeButtons)) button.setAttribute('aria-pressed', String(preset === selected));
    }
    for(const b of document.querySelectorAll('#time-of-day [data-time-of-day]'))b.setAttribute('aria-pressed',String(b.dataset.timeOfDay===selected));
  }
  // one button: it shows the current time; a tap moves on to the next one
  const nextTime={day:'dusk',dusk:'night',night:'day'};
  for(const b of document.querySelectorAll('[data-time-of-day]')){const now=b.dataset.timeOfDay,label=now[0].toUpperCase()+now.slice(1)+' - tap for '+nextTime[now];b.title=label;b.setAttribute('aria-label',label);b.onclick=()=>selectTimeOfDay(nextTime[now]);}
  // The simple presets live in the toolbar. Exact hours remain an advanced sun control.
  $('hourSel').closest('label').hidden=true;
  // Atmosphere tab, laid out like Trees Terrains' "Sky & Light": Sun & God Rays, Sky & Gradients (with the three colour sets), Fog, then the camera look.
  const gradFolder=lightingGUI.addFolder('Sky & Gradients');
  // One slider for the pale band above the horizon: it sets "Mid-sky height" and "Gradient power" together (0 = thin line, 1 = wide band; .05 = the thin horizon veil)
  const bandProxy={t:Math.min(1,Math.max(0,(p.gradientMidOffset-.01)/.29))};
  gradFolder.add(bandProxy,'t',0,1,.01).name('Horizon haze thickness').listen().onChange(t=>{p.gradientMidOffset=.01+t*.29;p.gradientPower=.25+t*1.8;apply();refresh();save();});
  add(gradFolder,p,'skyVisible','Procedural sky');add(gradFolder,p,'gradientEnabled','Gradient curve');add(gradFolder,p,'gradientPower','Gradient power',.2,3,.05);add(gradFolder,p,'gradientMidOffset','Mid-sky height',.01,.8,.01);
  for(const [i,name] of ['Day colors','Dusk colors','Night colors'].entries()){const f=isPaintedSavanna&&i>0?(i===1?sunsetGUI:nightTimeGUI).addFolder('Sky and light colours'):gradFolder.addFolder(name);color(f,palettes[i],'zenith','Zenith');color(f,palettes[i],'mid','Mid-sky');color(f,palettes[i],'horizon','Horizon and haze');add(f,palettes[i],'horizonGlow','Horizon glow',0,1.5,.05);color(f,palettes[i],'sun','Sunlight');color(f,palettes[i],'ambient','Ambient light');add(f,palettes[i],'sunIntensity','Sun intensity',0,6,.05);add(f,palettes[i],'ambientIntensity','Ambient intensity',0,3,.05);color(f,palettes[i],'cloud','Cloud light');f.close();}
  // Night sky, as Wanderlust-II "Moonlight & Night": stars, Milky Way, moon, aurora. All fade in only at Night.
  const nightGUI=lightingGUI.addFolder('Night sky');
  for(const [k,l,a,b,st] of [['starDensity','Star density',0,.25,.005],['starBrightness','Star brightness',0,3,.05],['starTwinkle','Star twinkle',0,1,.05],['nightSkyLift','Night sky lift',0,3,.05],['milkyWay','Milky Way band strength',0,3,.05],['milkyDust','Milky Way dust lanes',0,1,.05]])add(isPaintedSavanna?(nightTimeGUI.folders.find(f=>f._title==='Stars and sky')||nightTimeGUI.addFolder('Stars and sky')):nightGUI,p,k,l,a,b,st);
  // Savanna 2 Night look (owner 2026-11-22 "night too bright, too colourful"): 1 = the old look; applied each frame in update()
  if(isPaintedSavanna){const nightLookGUI=nightTimeGUI;for(const [k,l,a,b,st] of [['nightBrightness','Brightness',.2,1.5,.05],['nightColour','Colour amount',0,1.5,.05],['nightGround','Grass and ground',.1,1.5,.05],['nightHills','Far hills colour',0,1,.05],['nightAnimals','Animal colour',0,1,.05],['nightClouds','Cloud brightness',.1,1.5,.05],['nightWater','Water brightness',.1,1.5,.05]])add(nightLookGUI,p,k,l,a,b,st);}
  const moonGUI=(isPaintedSavanna?nightTimeGUI:nightGUI).addFolder('Moon');
  for(const [k,l,a,b,st] of [['moonOn','Show moon'],['moonSize','Size',.1,8,.05],['moonBrightness','Brightness',0,5,.05],['moonGlow','Glow',0,2,.02],['moonGlowRadius','Glow radius',1,2.5,.01],['moonAzimuth','Direction (degrees)',0,360,1],['moonHeight','Height in the sky',500,30000,100],['moonSpin','Spin speed',-.05,.05,.0005]])add(moonGUI,p,k,l,a,b,st);
  color(moonGUI,p,'moonColor','Moon colour');color(moonGUI,p,'moonGlowColor','Glow colour');moonGUI.close();
  const mwGUI=nightGUI.addFolder('Milky Way photo');
  for(const [k,l,a,b,st] of [['mwOpacity','Opacity',0,1,.05],['mwBrightness','Brightness',0,6,.05],['mwContrast','Contrast',0,4,.05],['mwSaturation','Saturation',0,3,.05],['mwHue','Hue shift',-180,180,1],['mwTiltX','Tip up / down',-180,180,1],['mwTiltY','Spin left / right',-180,180,1],['mwTiltZ','Roll',-180,180,1]])add(mwGUI,p,k,l,a,b,st);mwGUI.close();
  const auroraGUI=nightGUI.addFolder('Aurora');
  for(const [k,l,a,b,st] of [['auroraOpacity','Opacity',0,1,.05],['auroraIntensity','Intensity',0,3,.1],['auroraSpeed','Speed',.1,4,.1],['auroraAltitude','Altitude',-2000,8000,100]])add(auroraGUI,p,k,l,a,b,st);auroraGUI.close();nightGUI.close();
  // Weather, as Trees Terrains' Weather folder: same boxes as the World tab (weather, cloud cover), plus wind and wind trails.
  const weatherGUI = skyGUI.addFolder('Weather');
  const mirrorSelect = (id, label, options) => {
    const el = $(id), box = { v: el.value };
    weatherGUI.add(box, 'v', options).name(label).onChange(v => { el.value = v; el.dispatchEvent(new Event('change')); });
    el.addEventListener('change', () => { box.v = el.value; weatherGUI.controllersRecursive().forEach(c => c.updateDisplay()); });
  };
  mirrorSelect('weatherSel', 'Weather', { Clear: 'clear', 'Morning mist': 'mist', Overcast: 'overcast', Rain: 'rain' });
  if (isPaintedSavanna) {
    add(weatherGUI, p, 'showClouds', 'Painted clouds');
    weatherGUI.close();
  } else {
    mirrorSelect('cloudCover', 'Cloud cover', { 'Follow weather': 'auto', 'Clear sky': 'clear', Few: 'few', Cloudy: 'cloudy', Heavy: 'heavy' });
    add(weatherGUI, p, 'wind', 'Wind');add(weatherGUI, p, 'trails', 'Wind trails');
  }
  const cinema=advancedGUI.addFolder('Cinematic look');cinema.close();
  const looks={natural:[1,1,0,0,0],soft:[.94,.92,.08,.12,.007],warm:[1.04,.9,.4,.18,.01],cool:[1.1,.82,-.32,.2,.005],vintage:[.9,.76,.25,.25,.018]};
  cinema.add(p,'cinematicLook',{'Natural / off':'natural','Soft film':'soft','Warm postcard':'warm','Cool cinema':'cool','Vintage film':'vintage','Custom':'custom'}).name('Look').onChange(v=>{if(looks[v])[p.cinematicContrast,p.cinematicSaturation,p.cinematicWarmth,p.cinematicVignette,p.cinematicGrain]=looks[v];apply();refresh();save();});
  for(const [k,l,a,b,st] of [['cinematicStrength','Effect strength',0,1,.01],['cinematicContrast','Contrast',.7,1.3,.01],['cinematicSaturation','Saturation',0,1.5,.01],['cinematicWarmth','Warmth',-.6,.6,.01],['cinematicVignette','Vignette',0,.5,.01],['cinematicGrain','Film grain',0,.04,.001],['cinematicBars','Wide framing'],['cinematicDepthBlur','Depth blur',0,1,.01],['cinematicFocus','Focus distance (m)',100,3000,50],['cinematicFocusRange','Focus transition (m)',100,3000,50]]){const c=a===undefined?cinema.add(p,k):cinema.add(p,k,a,b,st);c.name(l).onChange(()=>{p.cinematicLook='custom';apply();refresh();save();});}
  add(cinema,p,'dslr','DSLR lens (blur in front of focus)');
  {const gradeGUI=buildGradeGUI(advancedGUI,p,{apply,refresh,save},isPaintedSavanna?skyGUI:null);}   // Savanna 2: its Picture folder goes first among the Scene page folders (the folder order list below)
  const sunGUI=lightingGUI.addFolder('Sun & god rays');
  sunGUI.add(skyTime,'hour',0,24,.05).name('Custom hour').onChange(v=>{p.skyHour=v;p.skyPreset='follow';light.setHour(v);apply();syncTimeButtons();save();});
  add(sunGUI,p,'manualSun','Manual sun position').onChange(()=>{light.setHour(p.skyHour);apply();refresh();save();});
  const editSunPosition=()=>{p.manualSun=true;apply();refresh();save();};
  add(sunGUI,p,'sunElevation','Sun elevation',-30,90,1).onChange(editSunPosition);
  // Trees Terrains sun path: Sun height in metres (its sun sits 20 km away, so this is the same as Sun elevation), Lock sun to player, Normalize sun.
  const sunHeight={get m(){return Math.round(20000*Math.tan(THREE.MathUtils.degToRad(Math.max(-80,Math.min(80,p.sunElevation)))));},set m(m){p.manualSun=true;p.sunElevation=Math.round(THREE.MathUtils.radToDeg(Math.atan2(m,20000))*10)/10;}};
  if(!isPaintedSavanna)sunGUI.add(sunHeight,'m',-8000,15000,50).name('Sun height (m)').listen().onChange(()=>{refresh();save();});
  add(sunGUI,p,'lockSunToPlayer','Lock sun to player (turns with the plane)');
  let unNormal=null;   // disc size / ray intensity / ray weight from before Normalize sun, put back when it is switched off
  sunGUI.add(p,'normalizeSun').name('Normalize sun').onChange(on=>{
    if(on){unNormal=[p.sunDiscScale,p.godRayIntensity,p.godRayWeight];if(p.sunDiscScale>1)p.sunDiscScale=1;if(p.godRayIntensity>.3)p.godRayIntensity=.2;if(p.godRayWeight>.45)p.godRayWeight=.35;}
    else if(unNormal)[p.sunDiscScale,p.godRayIntensity,p.godRayWeight]=unNormal;
    apply();refresh();save();});
  add(sunGUI,p,'sunAzimuth','Sun azimuth',0,360,1).onChange(editSunPosition);add(sunGUI,p,'sunDiscScale','Sun disc size',.5,5,.1);
  add(sunGUI,p,'godRays','God rays');
  // Ray style: Volumetric (stylized-components, MIT) or the Trees Terrains rays; only the chosen style's sliders show.
  const ttRayControls=[],volRayControls=[];
  const showRayStyle=()=>{ttRayControls.forEach(c=>c.show(p.rayStyle==='tt'));volRayControls.forEach(c=>c.show(p.rayStyle!=='tt'));};
  sunGUI.add(p,'rayStyle',{'Volumetric (clouds block light)':'volumetric','Trees Terrains':'tt'}).name('Ray style').onChange(()=>{showRayStyle();apply();save();});
  for(const [k,l,a,b,step] of [['godRayIntensity','Ray intensity',0,2.5,.05],['godRayDensity','Ray density',.1,1.5,.05],['godRayDecay','Ray decay',.8,.995,.005],['godRayWeight','Ray weight',.1,1.5,.05],['lumMin','Light gate minimum',0,1,.01],['lumMax','Light gate maximum',0,1,.01]])ttRayControls.push(add(sunGUI,p,k,l,a,b,step));
  for(const [k,l,a,b,step] of [['volIntensity','Ray intensity',0,2,.05],['volGain','Ray strength boost',1,8,.1],['volLength','Ray length',.1,1,.01],['volFalloff','Ray falloff',.9,1,.001],['volSamples','Ray samples (quality)',8,64,1],['volThreshold','Light threshold',0,1.5,.01],['volSoftness','Threshold softness',0,1,.01],['volReach','Ray reach',.2,3,.05],['volReachPow','Reach curve',.5,4,.1]])volRayControls.push(add(sunGUI,p,k,l,a,b,step));
  volRayControls.push(color(sunGUI,p,'volTint','Ray tint'));
  for(const [k,l,a,b,step] of [['volTintMix','Tint amount',0,1,.01],['volDust','Dust beams',0,1,.01],['volDustScale','Dust beam count',1,20,.5],['volDustSpeed','Dust drift',0,.5,.01]])volRayControls.push(add(sunGUI,p,k,l,a,b,step));
  showRayStyle();
  // Savanna 2 sunset sliders (only the Dusk look reads them): ray strength, haze amount / height / start, sun height
  if(isPaintedSavanna)for(const [k,l,a,b,step] of [['duskSunElevation','Sun height',0,20,.1],['duskRayStrength','Rays',0,3,.1],['duskContrast','Contrast',1,2,.05],['duskHazeAmount','Haze',0,.8,.01],['duskHazeHeight','Haze height',5,150,1],['duskHazeNear','Haze start',0,400,5]])add(sunsetGUI,p,k,l,a,b,step);
  add(sunGUI,p,'hazeShafts','Sunlit haze (light shafts)');add(sunGUI,p,'hazeStrength','Haze strength',0,1,.01);
  color(sunGUI,p,'rayColorInner','Inner ray color');color(sunGUI,p,'rayColorOuter','Outer ray color');add(sunGUI,p,'summerFilter','Summer color filter');
  // Fog, as Trees Terrains' Environment panel: a look, where the fog starts and the view distance (main.js moves both out above 300 m), plus height haze.
  // Fog colour = the time of day's "Horizon and haze" colour above. Off = fog only at the far end of the land.
  const fogGUI=lightingGUI.addFolder('Fog');
  const fogLooks={'Gentle Sea Mist':[220,1400,true,.18,5.5,1],'Clean & Crisp':[400,1800,false,0,5.5,1],'Atmospheric':[120,950,true,.32,12,2],'Off':[7000,9000,false,0,5.5,1]};
  const hazeOut=()=>{const r=$('fogAmount'),o=$('fogValue');if(r)r.value=Math.round(p.fogHaze*100);if(o)o.textContent=Math.round(p.fogHaze*100)+'%';};
  add(fogGUI,p,'showFog','Fog');
  if(!isPaintedSavanna)add(fogGUI,p,'farMountains','Far mountains (off = faster)');
  const fogLook=fogGUI.add(p,'fogPreset',[...Object.keys(fogLooks),'Custom']).name('Fog look').onChange(v=>{if(fogLooks[v]){[p.fogNearDist,p.fogFarDist,p.fogPlane,p.fogMistOpacity,p.fogMistHeight,p.fogMistLayers]=fogLooks[v];fogStart.updateDisplay();fogEnd.updateDisplay();refresh();apply();}save();});
  const custom=()=>{if(p.fogPreset!=='Custom'){p.fogPreset='Custom';fogLook.updateDisplay();}save();};
  const fogStart=fogGUI.add(p,'fogNearDist',20,isPaintedSavanna?2500:800,20).name('Fog start (m)').onChange(custom);
  const fogEnd=fogGUI.add(p,'fogFarDist',400,isPaintedSavanna?12000:3000,50).name(isPaintedSavanna?'Fog end (m)':'View distance (m)').onChange(custom);
  // Ground mist (Trees Terrains "Ground Mist"): drifting low mist planes. Mist opacity is the fog density you see near the ground.
  for(const [k,l,a,b,st] of [['fogPlane','Ground mist'],['fogMistOpacity','Mist opacity (fog density)',0,.8,.02],['fogMistHeight','Mist height (m)',3,35,.5],['fogMistLayers','Mist layers',1,3,1]]){const c=a===undefined?fogGUI.add(p,k):fogGUI.add(p,k,a,b,st);c.name(l).onChange(()=>{custom();apply();});}
  fogGUI.add(p,'fogHaze',0,1,.01).name('Haze density').listen().onChange(()=>{hazeOut();save();});
  hazeOut();
  // Bloom & shadows, as Trees Terrains' Performance switches (Shadows, Tree Shadows, Shadow Dist, Bloom). Bloom strength multiplies the time of day's own glow.
  const fxGUI=(performanceGUI??advancedGUI).addFolder('Bloom & shadows');
  for(const [k,l,a,b,st] of [['bloomOn','Bloom'],['bloomStrength','Bloom strength',0,20,.1],['shadows','Shadows'],['treeShadows','Tree shadows']])add(fxGUI,p,k,l,a,b,st);
  fxGUI.add(p,'shadowDist',['Close','Regular','Far']).name('Shadow distance').onChange(()=>{apply();save();});
  fxGUI.close();
  // Painted ground, as Trees Terrains' "Painted Grass & Biome Colors". One colour set for all land (this game has no per-biome ground id).
  const groundGUI=advancedGUI.addFolder('Painted ground');
  const grassGUI=groundGUI.addFolder('Ground texture');
  if(!isPaintedSavanna)add(grassGUI,p,'groundTexture','Painted grass');
  grassGUI.add(p,'groundPicture',GRASS_PICTURES).name('Grass picture').onChange(()=>{apply();save();});
  for(const [k,l,a,b,st] of [['groundScale','Picture size',.1,5,.05],['groundStrength','Texture strength',0,2,.05]])add(grassGUI,p,k,l,a,b,st);
  const rockGUI=groundGUI.addFolder('Cliff rock & steep slopes');
  for(const [k,l,a,b,st] of [['cliffRock','Cliff rock'],['cliffRockScale','Rock size',.2,4,.05],['cliffRockStrength','Rock strength',0,2,.05],['cliffThreshold','Cliff threshold (higher = more rock)',.5,.9,.02]])add(rockGUI,p,k,l,a,b,st);
  const reliefGUI=groundGUI.addFolder('Surface depth');
  for(const [k,l,a,b,st] of [['groundRelief','Surface depth'],['grassRelief','Grass depth',0,3,.05],['rockRelief','Rock depth',0,3,.05]])add(reliefGUI,p,k,l,a,b,st);
  const groundColGUI=groundGUI.addFolder('Ground colour');
  for(const [k,l,a,b,st] of [['groundBrightness','Brightness',.3,2.2,.05],['groundVariation','Colour variation',0,2.5,.05]])add(groundColGUI,p,k,l,a,b,st);color(groundColGUI,p,'groundTint','Ground tint');
  groundColGUI.add({reset(){Object.assign(p,{groundBrightness:1,groundVariation:1,groundTint:'#ffffff'});apply();refresh();save();}},'reset').name('Reset ground colour');
  // Trial looks (owner 2026-11-10: "add that in game menu"): the same switches as ?crops=paint and ?ground=pbr in the
  // address. They are read when the game loads (the pictures are only loaded when on), so a tick reloads the game.
  const trialGUI=groundGUI.addFolder('New looks (reloads the game)');
  {const q=new URLSearchParams(location.search),t={crops:q.get('crops')==='paint',grass:q.get('ground')==='pbr'};
  const flip=(key,val,on)=>{const u=new URL(location.href);if(on)u.searchParams.set(key,val);else u.searchParams.delete(key);location.replace(u);};
  if(!isPaintedSavanna)trialGUI.add(t,'crops').name('Painted crop pictures').onChange(v=>flip('crops','paint',v));
  trialGUI.add(t,'grass').name('Softer photo grass').onChange(v=>flip('ground','pbr',v));}
  for(const f of [grassGUI,rockGUI,reliefGUI,groundColGUI,trialGUI])f.close();groundGUI.close();
  // Folder order on screen, as Trees Terrains: Sun & God Rays, Fog, Sky & Gradients, then the camera look and colour grade.
  if(isPaintedSavanna)for(const g of [sunsetGUI,nightTimeGUI]){for(const f of g.folders){g.$children.appendChild(f.domElement);f.close();}g.close();}   // Sunset / Night: sliders first, then their sub folders, all closed
  {const kids=skyGUI.$children,want=isPaintedSavanna?['Picture','Sunset','Night','Performance','Music and wildlife','Tools','Weather','Advanced']:['Sun & god rays','Fog','Bloom & shadows','Painted ground','Weather','Sky & Gradients','Night sky','Cinematic look'];const byTitle=t=>skyGUI.folders.find(f=>f._title===t);for(const t of want){const f=byTitle(t);if(f)kids.appendChild(f.domElement);}for(const f of skyGUI.folders)if(!want.includes(f._title))kids.appendChild(f.domElement);}
  if (!isPaintedSavanna) {
    const dome=guis.clouds.addFolder('Procedural dome clouds');for(const [k,l,a,b,st] of [['domeClouds','Enabled'],['domeCloudCoverage','Coverage',0,1,.01],['domeCloudEdge','Edge softness',.02,.4,.01],['domeCloudSpeed','Wind speed',0,.1,.001],['domeCloudOpacity','Opacity',0,1,.01]])add(dome,p,k,l,a,b,st);
    add(guis.clouds,p,'showClouds','Show 3D clouds');
  }
  const flightGUI=guis.flight;
  if(!isPaintedSavanna)flightGUI.add({fly:()=>setFlying(!p.flightActive)},'fly').name('Enter / leave flight');
  const flightOptions = isPaintedSavanna ? flightGUI.addFolder('Flight controls') : flightGUI;
  const soundOptions = isPaintedSavanna ? flightGUI.addFolder('Sound') : flightGUI;
  if (isPaintedSavanna) {
    flightOptions.close();
    flightOptions.add(p,'godMode').name('Free camera').onChange(v=>{
      if(v)ctx.leaveSatellite?.();
      apply();save();
    });
  }
  for(const [k,l,a,b,st] of [['enableGlidePhysics','Glide physics'],['seaplaneStartOnWater','Seaplanes start on the water'],['enableFlightBob','Flight bob'],['enableVaporTrails','Vapor trails'],['enableSpeedStreaks','Speed streaks'],['wind','Wind turbulence'],['modelVisible','Show flight model'],['smoothFlightShadows','Smooth moving shadows'],['cameraFov','Editor field of view',35,100,1],['modelBrightness','Model brightness',.2,3,.05],['engineOn','Plane engine audio'],['engineVolume','Engine volume',0,.12,.002],['musicVolume','Music volume',0,1,.01]]) {
    if (isPaintedSavanna && k === 'cameraFov') continue; // the flight camera uses its own FOV
    add(['engineOn','engineVolume','musicVolume'].includes(k)?soundOptions:flightOptions,p,k,l,a,b,st);
  }
  const modelLight = flightGUI.addFolder('Model illumination');
  for (const [k, l, a, b, st] of [['brightness', 'Overall brightness', .2, 3, .05], ['backPower', 'Back / fill light', .5, 6, .1], ['bouncePower', 'Ground bounce', .2, 4, .1], ['rimPower', 'Side and front rim', .2, 3.5, .1], ['nightBoost', 'Night clarity', .5, 2.5, .05]])
    modelLight.add(player.modelLightingParams, k, a, b, st).name(l).onChange(save);
  if(isPaintedSavanna)modelLight.close();
  const audio={track:0};soundOptions.add(audio,'track',Object.fromEntries(tracks.map((t,i)=>[t.name,i]))).name('Music track').onChange(v=>selectTrack(+v));
  if(!isPaintedSavanna)flightGUI.add({pause:()=>window.setFlightPaused(!flight.isPaused())},'pause').name('Pause / resume flight');
  const populationInfo={animals:0,npcs:0};
  if (!isPaintedSavanna) {
    const populations=guis.life;
    add(populations,p,'animalsOn','Animals');populations.add(p,'animalPopulation',0,3,.1).name('Animal population').onFinishChange(()=>{applyPopulation();save();});
    add(populations,p,'npcsOn','NPCs');populations.add(p,'npcPopulation',0,3,.1).name('NPC population').onFinishChange(()=>{applyPopulation();save();});
    populations.add(populationInfo,'animals').name('Loaded animals').listen().disable();populations.add(populationInfo,'npcs').name('Loaded NPCs').listen().disable();
    const zelda=guis.debug.addFolder('Zelda / Roystan toon');
    for(const [k,l,a,b,st] of [['enabled','Enable toon mode'],['rimEnabled','Rim light'],['rimThreshold','Rim threshold',0,1,.01],['rimAmount','Rim width',0,1,.01],['rimIntensity','Rim intensity',0,3,.05],['specularEnabled','Cartoon specular'],['specularSize','Specular size',0,1,.01],['specularSmoothness','Specular softness',.001,.2,.001],['shininess','Shininess',1,128,1],['applyTerrain','Apply to terrain'],['applyPlayer','Apply to flight models'],['applyProps','Apply to props']])add(zelda,roystanParams,k,l,a,b,st);
    const cozyGUI=guis.debug.addFolder('Cozy buildings'),cozyRefresh=()=>{saveCozy();for(const v of ctx.villages.live.values())v.W.cozy?.refresh();};
    cozyGUI.add(COZY,'enabled').name('Cozy buildings (off = old v3)').onChange(()=>{saveCozy();ctx.villages.rebuildAll();});
    cozyGUI.add(COZY,'optimized').name('Optimized when close').onChange(cozyRefresh);
    cozyGUI.add(COZY,'near',2,40,1).name('Optimized within (m)').onChange(cozyRefresh);
    cozyGUI.add(COZY,'low',10,200,5).name('Low within (m)').onChange(cozyRefresh);
    cozyGUI.add(COZY,'vl',40,800,10).name('Very Low within (m)').onChange(cozyRefresh);
    color(zelda,roystanParams,'rimColor','Rim color');color(zelda,roystanParams,'specularColor','Specular color');
    for(const [k,l] of [['godMode','Free camera'],['showStats','Performance overlay'],['wireframe','Wireframe'],['showAxes','World axes'],['showTerrain','Terrain'],['showWater','Water'],['showTrees','Trees']]){const c=add(guis.debug,p,k,l);if(k==='godMode')c.onChange(v=>{if(v)ctx.leaveSatellite?.();apply();save();});}
    guis.debug.add({god:()=>{ctx.leaveSatellite?.();p.godMode=true;if(p.flightActive)setFlying(false);apply();save();controls.maxDistance=85000;controls.maxPolarAngle=Math.PI;camera.position.y+=250;controls.update();say('Free camera: orbit, pan and zoom without the ground camera limits.');}},'god').name('Enable free camera');
  } else {
    for (const folder of [sunGUI, fogGUI, gradFolder, nightGUI, lightingGUI]) folder.close();
    const inspection = advancedGUI.addFolder('Inspection');
    add(inspection,p,'wireframe','Wireframe');
    add(inspection,p,'showAxes','World axes');
    add(inspection,p,'showStats','Render statistics');
    inspection.$children.append($('debug-stats'));
    inspection.close();
  }
  const axes=new THREE.AxesHelper(100);scene.add(axes);axes.visible=false;
  const map=createWorldMap(ctx,()=>{ctx.leaveSatellite?.();if(p.flightActive)setFlying(false);});
  $('editor-save').onclick=()=>{save();say('V3 editor settings saved.');};
  $('editor-export').onclick=()=>{save();const blob=new Blob([JSON.stringify(safeRead('vg.v3.editor'),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='village-v3-settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $('editor-import').onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(data.version!==3||!data.settings)throw Error('Use a v3 settings file.');localStorage.setItem('vg.v3.editor',JSON.stringify(data));location.reload();}catch(err){say('Could not import settings: '+err.message);}e.target.value='';};
  function refresh(){for(const gui of Object.values(guis))gui.controllersRecursive().forEach(c=>c.updateDisplay());}
  function applyPopulation(){life.setPopulation({animalsOn:p.animalsOn,npcsOn:p.npcsOn,animals:p.animalPopulation,npcs:p.npcPopulation});}
  let activePhase=0,oldPhase=-1,lightingSignature='',flightState=null,debugTimer=0;
  function phase(){return p.skyPreset==='day'?0:['dusk','reference'].includes(p.skyPreset)?1:p.skyPreset==='night'?2:(light.hour<6||light.hour>=21?2:light.hour>=18||light.hour<8?1:0);}
  function apply(){
    // Old signed directions keep their position while fitting the full-circle slider.
    p.sunAzimuth=Number.isFinite(p.sunAzimuth)?(p.sunAzimuth===360?360:((p.sunAzimuth%360)+360)%360):(ISLAND_LOOK?218:0);
    for(let i=0;i<3;i++){const c=palettes[i];Object.assign(envConfigs[i],{bg:c.zenith,skyMid:c.mid,skyHorizon:c.horizon,horizonGlow:c.horizonGlow,cloudCol:c.cloud,amb:c.ambient,dir:c.sun,ambI:c.ambientIntensity,dirI:c.sunIntensity});}
    post.setCinematic(p);post.setGrade(p,gradeActive(p));post.setDSLR(p.dslr);$('top-dslr-btn').setAttribute('aria-pressed',String(p.dslr));$('top-animals-btn').setAttribute('aria-pressed',String(p.animalsOn));$('top-npcs-btn').setAttribute('aria-pressed',String(p.npcsOn));const u=sky.skyUniforms;u.uGradientPower.value=p.gradientPower;u.uGradientMidOffset.value=p.gradientMidOffset;u.uGradientSkyEnabled.value=p.gradientEnabled?1:0;u.uCloudCoverage.value=p.domeCloudCoverage;u.uCloudEdge.value=p.domeCloudEdge;u.uCloudSpeed.value=p.domeCloudSpeed;u.uCloudOpacity.value=p.domeCloudOpacity;u.uEnableProceduralClouds.value=p.domeClouds?1:0;u.uSunDiscScale.value=p.sunDiscScale;u.uStarDensity.value=p.starDensity;u.uStarBrightness.value=p.starBrightness;u.uStarTwinkle.value=p.starTwinkle;u.uMilkyWay.value=p.milkyWay;u.uMilkyDust.value=p.milkyDust;u.uNightSkyLift.value=p.nightSkyLift;
    sky.skyDome.visible=p.skyVisible;
    syncRoystanUniforms();
    camera.fov=p.cameraFov;camera.updateProjectionMatrix();
    player.setModelVisible(p.modelVisible);player.playerVisuals.traverse(o=>{if(o.isLight)o.intensity=(o.userData.originalIntensity??=o.intensity)*p.modelBrightness;});setMusicVolume(p.musicVolume);
    biplaneEngine?.setEnabled(p.engineOn);if(biplaneEngine)biplaneEngine.volume=p.engineVolume;
    if(p.godMode && p.flightActive)setFlying(false);controls.maxDistance=p.godMode?85000:35000;controls.minPolarAngle=0;controls.maxPolarAngle=ctx.isSatellite?.()?0:p.godMode?Math.PI:Math.PI*.495;player.playerGrp.visible=p.flightActive||p.godMode;axes.visible=p.showAxes;$('debug-stats').hidden=!p.showStats;$('top-engine-btn').setAttribute('aria-pressed',String(p.engineOn));
    scene.userData.bloomScale=p.bloomOn?p.bloomStrength:0;
    {const G=GROUND_LOOK;setGrassPicture(p.groundPicture);G.uGlTex.value=p.groundTexture?1:0;G.uGlScale.value=p.groundScale;G.uGlStrength.value=p.groundStrength;
     G.uGlRock.value=p.cliffRock?1:0;G.uGlRockScale.value=p.cliffRockScale;G.uGlRockStr.value=p.cliffRockStrength;G.uGlSlope.value=p.cliffThreshold-.74;
     G.uGlRelief.value=p.groundRelief?1:0;G.uGlGrassN.value=p.grassRelief;G.uGlRockN.value=p.rockRelief;G.uGlBright.value=p.groundBrightness;G.uGlVar.value=p.groundVariation;G.uGlTint.value.set(p.groundTint);}
    light.shadowsOn=p.shadows;light.shadowScale={Close:.55,Far:1.6}[p.shadowDist]??1;light.place?.(true);if(ctx.terrain)ctx.terrain.treeShadows=p.treeShadows;
    mist.apply();applyPopulation();lightingSignature='';
  }
  $('top-engine-btn').onclick=()=>{initAudio();p.engineOn=!p.engineOn;apply();save();};
  $('top-flight-btn').onclick=()=>{
    const wasFlying = p.flightActive;
    setFlying(!wasFlying);
    if(isPaintedSavanna && p.flightActive !== wasFlying)setSettings(false);
  };
  // quick switches: DSLR lens, all animals, all villagers (same settings as Sky > Cinematic look and the Life tab)
  for(const [id,key] of [['top-dslr-btn','dslr'],['top-animals-btn','animalsOn'],['top-npcs-btn','npcsOn']])$(id).onclick=()=>{p[key]=!p[key];apply();refresh();save();};
  // flight-only Pause / Play and Land / Take off (top bar, shown while flying; the world keeps moving)
  const FLIGHT_ICON={pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5Z"/></svg>',land:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M12 3v12M7 10l5 5 5-5"/></svg>',takeoff:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M12 16V4M7 9l5-5 5 5"/></svg>'};
  let shownPause=null,shownLand=null;
  function syncFlightButtons(){
    const paused=flight.isPaused(),ls=flight.getLandState(),down=['rolling','landed','seaRun','taxi','beached','afloat'].includes(ls),seaplane=!!player.flightModels.find(m=>m.id===p.model)?.seaplane,lk=ls+seaplane;
    if(paused!==shownPause){shownPause=paused;const b=$('top-pause-btn'),t=paused?'Play: the plane flies on':'Pause the plane (the world keeps moving)';b.innerHTML=paused?FLIGHT_ICON.play:FLIGHT_ICON.pause;if(isPaintedSavanna)b.append(paused?'Resume':'Pause');b.title=t;b.setAttribute('aria-label',t);b.setAttribute('aria-pressed',String(paused));}
    if(lk!==shownLand){shownLand=lk;const b=$('top-land-btn'),t=down?'Take off':ls==='landing'||ls==='seaLanding'?'Landing (W pulls up)':ls==='takeoff'||ls==='seaTakeoff'?'Taking off':seaplane?'Land on the nearest water':'Land on the ground ahead';b.innerHTML=down?FLIGHT_ICON.takeoff:FLIGHT_ICON.land;if(isPaintedSavanna)b.append(down?'Take off':'Land');b.title=t;b.setAttribute('aria-label',t);b.setAttribute('aria-pressed',String(['landing','takeoff','seaLanding','seaTakeoff'].includes(ls)));}
  }
  $('top-pause-btn').onclick=()=>{window.setFlightPaused(!flight.isPaused());syncFlightButtons();};
  $('top-land-btn').onclick=()=>{const seaplane=!!player.flightModels.find(m=>m.id===p.model)?.seaplane;
    if(flight.getLandState()==='air'&&seaplane){if(flight.landOnWater())say('Flying to the nearest water to land, then taxiing to the shore. W: pull up.');else say('No open water near enough to land on.');}
    else if(flight.land())say('Landing on the ground ahead. A/D: steer · W: pull up and land later.');else if(flight.takeOff())say('Taking off. W also takes off.');syncFlightButtons();};
  function setFlying(active){
    if(active&&ctx.canFly&&!ctx.canFly()){say('Preparing the starting area…');return;}
    if(active===p.flightActive)return;
    if(active){p.godMode=false;camera.near=.1;camera.updateProjectionMatrix();const dir=camera.getWorldDirection(new THREE.Vector3());player.playerGrp.position.copy(camera.position).addScaledVector(dir,14);flight.setFlightHeading(Math.atan2(-dir.x,-dir.z));flight.cameraBase.position.copy(player.playerGrp.position);flight.cameraPivot.rotation.set(0,0,0);followCamera.position.set(0,4,window.cameraZoomDist||14);followCamera.quaternion.identity();window.setFlightPaused(false);initAudio();say('W/S: climb/dive · A/D: turn · Shift: boost · Space: brake · Drag: look · Wheel: zoom');}
    else{camera.getWorldDirection(flightDir);controls.target.copy(camera.position).addScaledVector(flightDir,100);controls.update();effects.setTrailsVisible(false);effects.setStreaksVisible(false);}
    if(active){flight.resetLanding();if(p.seaplaneStartOnWater&&player.flightModels.find(m=>m.id===p.model)?.seaplane&&flight.startOnWater())say('On the water. W or Take off: run along the water and take off.');}else flight.clearSpray();$('top-pause-btn').hidden=!active;$('top-land-btn').hidden=!active;
    if(active&&isPaintedSavanna&&!player.isModelReady())loadModel();
    p.flightActive=active;player.playerGrp.visible=active;$('top-flight-btn').setAttribute('aria-pressed',String(active));$('touch-controls').classList.toggle('is-active',active);ctx.onFlying(active);
  }
  const flightDir=new THREE.Vector3(),sunPoint=new THREE.Vector3(),sunUV=new THREE.Vector2();
  function stepFlight(dt){const input=getInputState();window.__flightBoosting=!!input.isBoosting;flightState=flight.updateFlight(dt,input,p.wind,input.isBoosting,input.isBraking);followCamera.aspect=camera.aspect;followCamera.near=camera.near;followCamera.far=camera.far;followCamera.updateProjectionMatrix();followCamera.updateWorldMatrix(true,false);followCamera.getWorldPosition(camera.position);{const cg=getWorldSurface(camera.position.x,camera.position.z)+1.2;if(camera.position.y<cg)camera.position.y=cg;}followCamera.getWorldQuaternion(camera.quaternion);camera.fov=followCamera.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();camera.getWorldDirection(flightDir);controls.target.copy(camera.position).addScaledVector(flightDir,250);effects.update(dt,flightState.velocity,flightState.turnVelocity,input.isBoosting,flightState.currentPitch);syncFlightButtons();}
  let shaderScan=0,lockYaw=0;const appliedMaterials=new WeakSet(),UP=new THREE.Vector3(0,1,0);
  function update(dt){
    activePhase=phase();const cfg=envConfigs[activePhase],signature=JSON.stringify([activePhase,light.hour,light.weather,palettes[activePhase],p.manualSun,p.sunElevation,p.sunAzimuth,p.lockSunToPlayer&&p.flightActive?Math.round(lockYaw*30):0, activePhase===2?p.moonAzimuth:0, activePhase===2?p.moonHeight:0, activePhase===1?p.duskSunElevation:0, activePhase===2&&isPaintedSavanna?p.nightWater:0]);
    // The automatic Day look stays at its original afternoon position; manual settings always win.
    const afternoonSun=ISLAND_LOOK&&p.skyPreset==='day'&&!p.manualSun;
    // a manual sun below the ground still lit the world at full strength FROM BELOW: leaf undersides, grass blades and ground glowed white
    // (owner 2026-11-16 phone, Manual sun at -20); the light now never goes under 2 degrees
    if(p.manualSun||afternoonSun){const el=THREE.MathUtils.degToRad(afternoonSun?38:Math.max(2,p.sunElevation)),az=THREE.MathUtils.degToRad(afternoonSun?218:p.sunAzimuth);light.sunDir.set(Math.cos(el)*Math.cos(az),Math.sin(el),Math.cos(el)*Math.sin(az));
      // Lock sun to player (Trees Terrains): while flying, the sun keeps its angle to the plane's nose, so it turns with the plane
      if(p.lockSunToPlayer&&p.flightActive){lockYaw=flight.getCurrentYaw();light.sunDir.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)).applyAxisAngle(UP,lockYaw);}
      light.place(true);}
    updatePaintedSavannaLighting(light, p, activePhase, signature !== lightingSignature);
    if(signature!==lightingSignature){
      const t={...light.timeNow,top:cfg.bg,bot:cfg.skyHorizon,fog:cfg.skyHorizon,sun:cfg.dir,sunI:cfg.dirI,sky:cfg.amb,hemiI:cfg.ambI,cloud:cfg.cloudCol};
      if(isPaintedSavanna&&activePhase===2)t.nightWater=p.nightWater;   // Night look "Water brightness" (super-water/sea.js)
      // Water, haze and the sky use the same selected palette and actual sun direction.
      aerial.setDay(t,light.sunDir,atmosphere.weather);ctx.superWater.setDay(t,light.sunDir,atmosphere.weather);
      light.fogColor.set(cfg.skyHorizon);scene.fog.color.copy(light.fogColor);lightingSignature=signature;
    }
    hemi.color.set(cfg.amb);hemi.intensity=cfg.ambI;sun.color.set(cfg.dir);sun.intensity=cfg.dirI;
    renderer.toneMappingExposure=p.exposure;   // Trees Terrains brightness (1.8)
    if(isPaintedSavanna){   // Savanna 2 Night look sliders: brightness through the exposure, blended in with the night
      const nf=sky.skyUniforms.uNightFactor.value||0;renderer.toneMappingExposure*=1+((p.nightBrightness??1)*NIGHT_BASE-1)*nf;   /* NIGHT_BASE: the whole night a step darker under the slider (owner 2026-11-22 'too bright overall') */
      NIGHT_LOOK.value.set(p.nightGround??1,p.nightHills??1,p.nightAnimals??1,p.nightClouds??1);NIGHT_COLOUR.value=1+((p.nightColour??1)-1)*nf;
      PAINTED_CANOPY_DAY.value=1-Math.max(nf,sky.skyUniforms.uDuskFactor.value||0);   // painted canopy colours by day only (painted-canopy-trees.js)
    }
    sky.updateSky(dt,activePhase,null,null,camera);aerial.setSkyGradient(sky.skyUniforms,p.skyVisible);nightSky.update(camera,sky.skyUniforms.uNightFactor.value,dt);mist.update(dt,camera,light.fogColor);sky.skyUniforms.uSunPosition.value.copy(light.sunDir);sky.skyUniforms.uSunColor.value.copy(sun.color);sky.skyDome.scale.setScalar(camera.far/50000);sky.skyDome.updateMatrixWorld();
    if(window.fmCurrentMixer&&p.flightActive)window.fmCurrentMixer.update(dt);
    const current=player.flightModels.find(m=>m.id===p.model);biplaneEngine?.setActive(p.flightActive&&!!current?.isPlane);biplaneEngine?.setEnabled(p.engineOn);if(biplaneEngine){biplaneEngine.volume=p.engineVolume;biplaneEngine.update(dt,getInputState().isBoosting,getInputState().isBraking,flight.isPaused(),flightState?.velocity||18,window.cameraZoomDist||14,flightState?.turnVelocity||0,flightState?.currentPitch||0);}
    if(windGain){const wg=p.flightActive && p.wind ? .004 : 0,wf=400+(flightState?.velocity||0)*10;   // only tell the sound system when the target really changes (it was told twice every frame, flying or not: 0.3 ms a frame on the phone)
      if(wg!==windGain.__last){windGain.__last=wg;windGain.gain.setTargetAtTime(wg,windGain.context.currentTime,.1);}
      if(Math.abs(wf-(windFilter.__last??-1e9))>.5){windFilter.__last=wf;windFilter.frequency.setTargetAtTime(wf,windGain.context.currentTime,.1);}}
    // Fade before the sun leaves the useful screen-space region; never project a sun behind the camera.
    camera.updateMatrixWorld();
    const facing=camera.getWorldDirection(flightDir).dot(light.sunDir);
    let visible=0;sunUV.set(.5,.5);
    if(activePhase!==2 && facing>.05 && light.sunDir.y>-.02){
      sunPoint.copy(camera.position).addScaledVector(light.sunDir,10000).project(camera);
      sunUV.set(sunPoint.x*.5+.5,sunPoint.y*.5+.5);
      const edge=Math.max(Math.abs(sunPoint.x),Math.abs(sunPoint.y));
      visible=(1-THREE.MathUtils.smoothstep(edge,1.2,3.5))*THREE.MathUtils.smoothstep(facing,.25,.7)*THREE.MathUtils.smoothstep(light.sunDir.y,-.02,.035);
    }
    post.setRays(p,sunUV,isPaintedSavanna&&activePhase===2?0:visible,sun.color);
    map.update(dt);axes.position.copy(controls.target);
    shaderScan+=dt;if(shaderScan>.5){shaderScan=0;scene.traverse(o=>{if(!o.isMesh)return;const terrain=o===ctx.terrain.group||o.parent===ctx.terrain.group;const model=player.playerGrp.getObjectById(o.id);const toonAllowed=terrain?roystanParams.applyTerrain:model?roystanParams.applyPlayer:roystanParams.applyProps;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m&&!m.isShaderMaterial){m.wireframe=p.wireframe;if(m.userData.roystanLocalEnabled)m.userData.roystanLocalEnabled.value=roystanParams.enabled&&toonAllowed?1:0;if(roystanParams.enabled&&!appliedMaterials.has(m)){applyRoystanShader(m);appliedMaterials.add(m);m.needsUpdate=true;}}}});ctx.terrain.group.visible=p.showTerrain;ctx.terrain.setTreesVisible(p.showTrees);ctx.superWater.mesh.visible=p.showWater;ctx.terrain.group.traverse(o=>{if(o.isMesh&&o.name === 'water' || o.userData.waterKinds != null)o.visible=p.showWater;});scene.traverse(o=>{if(['trees','hedges','forests'].includes(o.name))o.visible=p.showTrees;});const stats=life.stats();if(!isPaintedSavanna){populationInfo.animals=stats.animals||stats.entities||life.animals.ents.length;populationInfo.npcs=life.people.ents.length;}}
    debugTimer+=dt;if(debugTimer>.5){debugTimer=0;const stats=ctx.getStats();$('location-label').textContent=(worldBiome.value===''||worldBiome.value==='auto'?'Gemini':worldBiome.selectedOptions[0]?.textContent||'Gemini');$('flight-hud').textContent=`ALT ${Math.round(camera.position.y)} m${p.flightActive?' · '+Math.round(flightState?.velocity||0)+' m/s':''}`;if(p.showStats)$('debug-stats').textContent=JSON.stringify({...(stats||{}),cozy:ctx.villages.cozyStats(),animals:life.animals.ents.length,npcs:life.people.ents.length,flight:flightState},null,2);}
    if(oldPhase!==activePhase){oldPhase=activePhase;skyTime.hour=light.hour;syncTimeButtons();refresh();}
  }
  light.setHour(p.skyHour);apply();syncTimeButtons();setTab('sky');root.hidden=true;if(!isPaintedSavanna)loadModel();
  addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!root.hidden){setSettings(false);return;}
    if(e.target.closest('input,select,textarea'))return;
    if(isPaintedSavanna && e.code==='Backquote' && !root.hidden && !e.ctrlKey && !e.metaKey && !e.altKey)setSettings(false,false);
    if(!e.repeat&&e.key.toLowerCase()==='f')setFlying(!p.flightActive);
  });
  return {settings:p,palettes,sky,player,flight,followCamera,effects,guis,map,setFlying,isFlying:()=>p.flightActive,stepFlight,update,apply,save};
}



