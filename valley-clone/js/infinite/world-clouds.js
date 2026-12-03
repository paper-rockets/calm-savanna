import * as THREE from 'three';
import { ProceduralClouds, CLOUD_LOOK } from './procedural-clouds.js';
import { BigClouds } from './clouds.js';

const coverage={clear:0,few:.3,cloudy:.65,heavy:.95};
export class WorldClouds {
  constructor(scene){this.scene=scene;this.procedural=new ProceduralClouds(scene);this.mode='procedural';this.qualityMode='balanced';this.config={cloudCover:'auto',cloudSize:1,cloudSpeed:12};this.weather='clear';}
  get group(){return this.mode==='puffy'?this.puffy.group:this.procedural.mesh;}
  get uniforms(){return CLOUD_LOOK;}
  configure(config){this.config=config;this.mode=config.cloudStyle||'procedural';this.apply();}
  setDay(t,dir,weather){
    this.weather=weather;
    const night=Math.max(1-THREE.MathUtils.smoothstep(t.h,5,8),THREE.MathUtils.smoothstep(t.h,19,22));
    const warmth=(1-night)*.5*(1-THREE.MathUtils.smoothstep(dir.y,.15,.55));
    this.setColor(new THREE.Color(t.cloud).lerp(new THREE.Color(t.sun),warmth).multiplyScalar(1-night*.7));this.apply();
  }
  setColor(c){this.color=c;this.procedural.setColor(c);this.puffy?.setColor(c);}
  setQuality(mode){this.qualityMode=mode;this.procedural.setQuality(mode);this.puffy?.setQuality(mode);}
  apply(){
    const c=this.config,cover=c.cloudCover==='auto'?({clear:.3,mist:.45,overcast:.85,rain:.95}[this.weather]??.3):(coverage[c.cloudCover]??.3);
    this.cover=this.mode==='off'?0:cover;
    this.procedural.configure(this.mode==='procedural'?this.cover:0,c.cloudSize??1,c.cloudSpeed??12);
    if(this.mode==='puffy'&&!this.puffy){this.puffy=new BigClouds(this.scene);this.puffy.setColor(this.color||'white');this.puffy.setQuality(this.qualityMode);}
    if(this.puffy){this.puffy.group.visible=this.mode==='puffy';this.puffy.cover=this.cover;this.puffy.cloudSize=c.cloudSize??1;this.puffy.windSpeed=c.cloudSpeed??12;}
  }
  update(dt,camera,dir){if(this.mode==='puffy'){this.procedural.hide();this.puffy.update(dt,camera,dir);}else {this.puffy&&(this.puffy.group.visible=false);this.procedural.update(dt,camera,dir);}}
}
