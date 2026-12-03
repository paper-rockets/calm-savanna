// Coherent incoming swell refracts toward the true coastline. Independent
// trains and finite travelling sets keep coves from breaking in synchrony.
export const SHORE_CLOCK_GLSL=/* glsl */`
uniform float uSwellScale,uSwellSize;
uniform vec2 uSwellDir;
uniform sampler2D tSurfVariation;
float breakerHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float breakerNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(breakerHash(i),breakerHash(i+vec2(1,0)),f.x),mix(breakerHash(i+vec2(0,1)),breakerHash(i+vec2(1,1)),f.x),f.y);}
float breakerSpeed(float storm){return (.165+.018*storm)/sqrt(max(.3,uSwellSize));}
vec2 swellPhase(vec2 foot,float sd,vec4 variation,float t,float storm){
 float size=clamp(uSwellSize,.4,2.0),speed=breakerSpeed(storm);
 vec2 crossDir=vec2(uSwellDir.x*.82-uSwellDir.y*.57,uSwellDir.x*.57+uSwellDir.y*.82);
 return vec2(sd/(12.5*size)+dot(foot,uSwellDir)/(31.0*size)+variation.r*1.3+t*speed,
  sd/(17.7*size)+dot(foot,crossDir)/(39.0*size)+variation.g*1.7+t*speed*.74);
}
`;
export const SHORE_WAVES_GLSL=SHORE_CLOCK_GLSL+/* glsl */`
// x: surface height; y: fresh lip; z: trailing aerated water; w: shore wash.
vec4 shoreSurf(vec2 p,float sd,float depth,vec2 normalSea,float t,float storm){
 if(sd>23.0||sd< -6.0||uSwellScale<.0001)return vec4(0.0);
 float size=clamp(uSwellSize,.4,2.0),amplitude=min(uSwellScale*sqrt(size),2.0);
 // A smooth world potential keeps one coherent front across the medial
 // axis of a cove. Using p-normal*sd folded phases at nearest-shore changes.
 vec2 foot=p;
 vec4 variation=textureLod(tSurfVariation,foot/310.0,0.0);
 vec4 detail=textureLod(tSurfVariation,p/32.0,0.0);
 vec2 phase=swellPhase(foot,sd+(detail.r-.5)*2.2,variation,t,storm);
 vec2 d=fract(phase+.5)-.5;
 // Steep shoreward face and a broad back, wide enough for the 1 m surface.
 vec2 width=mix(vec2(145.0),vec2(68.0),step(vec2(0.0),d));
 vec2 crest=exp(-d*d*width);
 vec2 sets=smoothstep(vec2(.22),vec2(.78),.5+.5*sin(vec2(t*.16,t*.117)+variation.ba*12.0));
 float exposed=mix(.48,1.0,smoothstep(-.2,.8,dot(normalSea,uSwellDir)));
 vec2 power=(.4+.6*sets)*vec2(1.0,.55)*exposed;
 float envelope=smoothstep(-2.2,-.25,sd)*(1.0-smoothstep(13.0,23.0,sd));
 float height=dot(crest-.1,power)*(.62+.35*storm)*envelope;
 // The local bed controls where each train spills; steep rock contact stays
 // narrow while a shallow beach allows a broader moving broken-water zone.
 // Super Water V3 keeps whitewater within ~5 m of the waterline (no offshore rings).
 float zone=smoothstep(-.15,.15,depth)*(1.0-smoothstep(1.0,2.4,depth))*
  (1.0-smoothstep(1.3,5.0,sd));
 vec2 c2=crest*crest,c4=c2*c2;
 vec2 lip=c4*c4;
 vec2 age=fract(phase+.018);
 vec2 tail=smoothstep(vec2(0.0),vec2(.045),age)*(1.0-smoothstep(vec2(.2),vec2(.62),age));
 float fresh=max(lip.x*power.x,lip.y*power.y)*zone;
 float trail=max(tail.x*power.x,tail.y*power.y)*zone;
 // No permanent wash floor: the thin run-up advances, then drains away.
 vec2 edgePhase=swellPhase(foot,0.0,variation,t,storm);
 vec2 edge=fract(edgePhase+.5)-.5;
 vec2 pulse=exp(-edge*edge*12.0);
 // Run-up: a thin foamy sheet climbs several metres onto the sand, as in Super Water V3.
 float wash=max(pulse.x*power.x,pulse.y*power.y)*(1.0-smoothstep(1.0,4.0,max(sd,0.0)))*smoothstep(-6.0,-1.0,sd);
 height+=wash*.6;
 return vec4(height*amplitude,min(vec3(fresh,trail,wash)*min(amplitude,1.0),vec3(1.0)));
}
// Spray uses the same incoming train and exposed shore as the surface.
vec2 shoreSpray(vec2 p,vec2 normalSea,float t,float storm){
 vec4 variation=textureLod(tSurfVariation,p/310.0,0.0);
 float speed=breakerSpeed(storm),phase=swellPhase(p,0.0,variation,t,storm).x;
 float set=smoothstep(.22,.78,.5+.5*sin(t*.16+variation.b*12.0));
 float exposed=mix(.48,1.0,smoothstep(-.2,.8,dot(normalSea,uSwellDir)));
 return vec2(fract(phase)/speed,set*exposed);
}
`;
