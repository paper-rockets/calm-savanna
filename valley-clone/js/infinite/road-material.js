// Shared world-space dirt grain for regional roads and settlement entrances.
// Roads carry aRoadAcross = (across: -1..1 = the old edge, strips reach a little past it; solid: 1 = bridge deck).
// The edge is frayed here by world-space noise (grass bites in, the width swells and narrows, the line wanders a
// little inside its strip), and damp/dusty patches big enough to read from the air break up the one flat beige.
import * as THREE from 'three';
import { DETAIL, GRAIN, WEATHERING, TINT_MEAN, LAYER, toonGradient } from '../toon.js';
import { AERIAL_NOISE } from './aerial-look.js';
export { ROAD_COLOR,ROAD_SHOULDER } from './road-palette.js';
// On by default since 2026-11-10 (owner); ?paths=old shows the old road. Road look (owner 2026-11-10, roads looked "slapped on"): solid worn dirt from the air instead of a
// faint see-through strip, a photo dirt picture (work/pbr-paths/make.py -> layer 'path'), and two wheel ruts
const PATHS_NEW = { value: new URLSearchParams(location.search).get('paths') === 'old' ? 0 : 1 };
let material;
export function roadMaterial(){
  if(material)return material;
  material=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:toonGradient(),side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  material.userData.shared=true;
  // soft edges from afar (alpha, see 'soft' below): the hard cut read as a thin sharp line from the air (user 2026-10-10)
  material.transparent=true;material.depthWrite=false;
  // One draw per road piece. A see-through two-sided material is otherwise drawn twice by three (back faces, then front
  // faces), and each of those makes three look the shader up again: on every road piece, every frame (measured
  // 2026-11-10: the material's version counted up on every draw). Roads are flat strips that do not write depth, so
  // every triangle is still drawn exactly once with the same colour.
  material.forceSinglePass=true;
  material.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{uRoadDetail:DETAIL,uRoadGrain:GRAIN,uRoadWeather:WEATHERING,uRoadMean:{value:TINT_MEAN.value[LAYER.dirt]},uRoadNoise:AERIAL_NOISE,uPathNew:PATHS_NEW,uPathMean:{value:TINT_MEAN.value[LAYER.path]}});
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aRoadAcross;\nvarying vec3 vRoadWorld;\nvarying vec2 vRoadAcross;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRoadWorld=(modelMatrix*vec4(position,1.0)).xyz;\nvRoadAcross=aRoadAcross;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform mediump sampler2DArray uRoadDetail;uniform sampler2D uRoadNoise;uniform float uRoadGrain,uRoadWeather,uPathNew;uniform vec3 uRoadMean,uPathMean;varying vec3 vRoadWorld;varying vec2 vRoadAcross;').replace('#include <color_fragment>',`#include <color_fragment>
    // noise picture (aerial-look.js): .r = blobs 1/32 + 1/64 of the tile, .g = blobs 1/8 + 1/16 of the tile
    vec2 rw=vRoadWorld.xz;
    float swell=texture(uRoadNoise,rw/220.0+.13).g;              // the width swells and narrows every 15-30 m
    float bump=texture(uRoadNoise,rw/150.0+.57).r;               // 2-5 m bites of grass
    float fray=texture(uRoadNoise,rw/38.0+.29).r;                // ragged 1 m fringe
    // Detail by distance: once a bite or a hole is only a pixel or two wide it reads as a screen-door pattern that
    // crawls while flying, so the 1 m fringe and grass holes stop at 90 m, the bigger bumps and the wander at 320 m;
    // beyond that the road is cut at its plain width. Bridge decks (solid) are never cut.
    float roadDist=length(cameraPosition-vRoadWorld), solid=smoothstep(0.0,.5,vRoadAcross.y);
    float midK=1.0-smoothstep(120.0,320.0,roadDist), fineK=1.0-smoothstep(40.0,90.0,roadDist);
    float shift=(texture(uRoadNoise,rw/480.0+.9).g-.5)*.5*midK*(1.0-solid);   // the line wanders +-0.25 every 30-60 m
    float edgeAt=clamp(1.02+((swell-.5)*.46+(bump-.5)*.42)*midK+(fray-.5)*.30*fineK,.66,1.46);
    edgeAt=mix(min(edgeAt,1.48-abs(shift)),9.0,solid);
    float across=abs(vRoadAcross.x-shift);
    // the edge softens with distance: a hard cut close up, a wide soft fade into the grass from high up
    float farK=smoothstep(60.0,600.0,roadDist), soft=mix(.48,1.12,farK)*(1.0-solid);
    if(across>edgeAt+soft*.5)discard;
    float roadAlpha=(1.0-smoothstep(edgeAt-soft*.5,edgeAt+soft*.5,across))*mix(1.0,mix(.70,.16,farK)*(1.0-.7*smoothstep(500.,1500.,roadDist)),1.0-solid);   // and it sinks a little into the ground
    // a few grass tufts in the wheel-free middle, bunched along some stretches (close up only)
    float tuftZone=texture(uRoadNoise,rw/170.0+.81).g;
    if(solid<.01&&fineK>.5&&across<.55&&fray>.82&&tuftZone>.64&&texture(uRoadNoise,rw/23.0+.44).r>.62)discard;
    // shoulder: darker, slightly green where the grass meets the dirt
    float shoulder=smoothstep(edgeAt-.3,edgeAt,across);
    diffuseColor.rgb*=mix(vec3(1.0),vec3(.84,.9,.74),shoulder*.85*(1.0-.8*farK));   // the dark rim fades from afar
    // damp dark patches and pale dusty stretches, big enough to see from a plane
    float dampN=texture(uRoadNoise,rw/140.0+.37).g, dustN=texture(uRoadNoise,rw/420.0+.71).r;
    float damp=smoothstep(.5,.76,dampN), dust=smoothstep(.52,.8,dustN)*(1.0-damp);
    diffuseColor.rgb*=mix(vec3(1.0),vec3(.86,.87,.84),damp*.65);
    diffuseColor.rgb*=mix(vec3(1.0),vec3(1.06,1.06,1.02),dust);
    // 4-8 m mottling, so even an ordinary stretch is not one flat colour from 100 m up
    float mott=texture(uRoadNoise,rw/64.0+.23).g-.5;
    diffuseColor.rgb*=1.0+mott*.12;
    vec3 roadLinear=pow(texture(uRoadDetail,vec3(vRoadWorld.xz/1.25,5.0)).rgb,vec3(2.2));
    float roadFade=1.0-smoothstep(80.0,300.0,length(cameraPosition-vRoadWorld));
    vec3 roadVariation=clamp(roadLinear/max(uRoadMean,vec3(.01)),vec3(.65),vec3(1.45));
    diffuseColor.rgb*=mix(vec3(1.0),roadVariation,min(1.0,uRoadWeather*.16)*roadFade);
    float roadGrain=clamp(dot(roadLinear,vec3(.2126,.7152,.0722))/max(dot(uRoadMean,vec3(.2126,.7152,.0722)),.01),.7,1.4);
    diffuseColor.rgb*=mix(1.0,roadGrain,min(1.0,.16*uRoadGrain)*roadFade);
    if(uPathNew>.5&&solid<.5){
      // the body of the road stays solid from the air (only the edge fades), so it reads as worn ground, not a film
      // from the air the edge blurs wider into the grass and the strip sinks a little into it (owner 2026-11-10: "too crisp")
      float softN=mix(.5,1.9,farK);
      roadAlpha=(1.0-smoothstep(edgeAt-softN*.5,edgeAt+softN*.5,across))*mix(.95,.62,farK)*(1.0-.35*smoothstep(700.,1600.,roadDist));
      // photo dirt: a 2.6 m picture close up and the same picture at 9 m further out, so pebbles and dips never tile flat
      float pathLayer=${LAYER.path}.0;
      vec3 pA=pow(texture(uRoadDetail,vec3(rw/2.6,pathLayer)).rgb,vec3(2.2)), pB=pow(texture(uRoadDetail,vec3(rw/9.0+.31,pathLayer)).rgb,vec3(2.2));
      float nearP=1.0-smoothstep(60.0,220.0,roadDist), midP=1.0-smoothstep(220.0,700.0,roadDist);
      vec3 pathVar=clamp(mix(pB,pA,nearP*.6)/max(uPathMean,vec3(.01)),vec3(.6),vec3(1.5));
      diffuseColor.rgb*=mix(vec3(1.0),pathVar,.75*max(nearP,midP*.35));
      // two wheel ruts and a grassier crown between them, close up only: from the air they read as railway lines
      float rutK=1.0-smoothstep(60.0,180.0,roadDist);
      float rut=1.0-smoothstep(.07,.17,abs(across-.42));
      float crown=1.0-smoothstep(.12,.26,across);
      diffuseColor.rgb*=mix(vec3(1.0),vec3(.78,.74,.70),rut*.8*rutK);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.86,.98,.74),crown*.45*rutK);
    }
    diffuseColor.a*=roadAlpha;`)
    .replace('#include <opaque_fragment>',`
      // Calm the strong toon sun on earth only; bridge decks keep their light.
      if(solid<.5){
        vec3 lum=vec3(.2126,.7152,.0722);
        float level=dot(outgoingLight,lum)/max(dot(diffuseColor.rgb,lum),.01);
        float shade=mix(level,clamp(1.+(level-1.)*.16,.75,1.16),smoothstep(.25,.8,level));
        outgoingLight=mix(outgoingLight,diffuseColor.rgb*shade,.86);
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'regional-dirt-road-v6-muted'+(PATHS_NEW.value?'-pbr':'');
  return material;
}
