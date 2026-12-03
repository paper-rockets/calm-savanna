// Depth-aware distance softness in one five-tap pass, without a bloom mip chain.
import * as THREE from 'three';
import { TOON_LINES } from '../toon.js';
import { TOON_LOOK, LINE_SCALE, LINE_COLOR, LINE_STRENGTH } from '../toon-looks.js';
import { LOOK_GLSL } from './toon-look-pass.js';
import { initPostProcessingShaders } from '../flight-editor/postprocessing.js';
import { VALLEY_PAINT } from './valley-ground.js';
import { createGradedRender } from './graded-render.js';
import { NIGHT_COLOUR } from './savanna-lighting.js';

// Savanna soft focus (owner 2026-11-20, look of the Savanna DOF demo in E:\Z REA\dof): a camera lens, so things both in
// front of and behind the focus go soft. Blur size in pixels = (|distance - focus| - sharp zone) / distance x uLensK,
// at most uLensMax. Shared by the half-size blur pass (lensMaterial) and the full-size mix in the main pass.
const LENS_GLSL = `
 uniform float uLens,uLensFocus,uLensK,uLensMax,uLensRange,uLensTaps,uLensView,uLensBack,uLensNear;
 float lensCoc(float z){if(uLensBack>.5&&z<uLensFocus)return 0.;return min(max(abs(z-uLensFocus)-uLensRange,0.)/max(z,.1)*uLensK,uLensMax)*(uLensNear>0.?smoothstep(uLensNear,uLensNear*1.25+1.,z):1.);}   // uLensNear: sharp from the camera out to this many metres, then eases in
 // bright spots weigh more, so they open into round bokeh discs
 float lensHi(vec3 s){float v=clamp((dot(s,vec3(.2126,.7152,.0722))-.75)/.25,0.,1.);return 1.+1.6*sqrt(v);}`;

// Savanna 2 dusk rays: steps of the march from each (quarter-size) pixel toward the sun; fewer on phones on Fast (setLite)
const DUSK_RAY_SAMPLES = 16, DUSK_RAY_SAMPLES_LITE = 8;
// How strong the dusk light shafts, dark streaks and sun bloom are (1 = moderate, 1.6 = strong default, 0 = off)
const DUSK_RAY_STRENGTH = 1.6;
// Savanna 2 dusk haze (so the shafts and streaks have air to show on): a warm pale orange-yellow mist lying low over the
// ground, thickest in the first metres, thinning with height, none close to the camera, strongest in the mid and far distance.
//   DUSK_HAZE_AMOUNT = how much of the haze colour covers the picture at its thickest (0 = none, 0.5 = clearly visible, 0.8 = milky)
//   DUSK_HAZE_HEIGHT = height scale in metres: the haze thins to about a third at this height above the camera's ground
//   DUSK_HAZE_NEAR / DUSK_HAZE_FULL = distance in metres where it starts and where it reaches full thickness
const DUSK_HAZE_AMOUNT = 0.30, DUSK_HAZE_HEIGHT = 38, DUSK_HAZE_NEAR = 60, DUSK_HAZE_FULL = 1300;

export function createPost(renderer, scene, camera) {
  const depth = new THREE.DepthTexture(1,1,THREE.UnsignedInt248Type);
  depth.format=THREE.DepthStencilFormat;
  const target = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture:depth,stencilBuffer:true,samples:0});
  // Bloom is a soft light field, like the original Flight app's bloom mip buffers.
  // Keep scene color/depth and the final composite at native resolution; only the
  // diffuse halo is integrated separately with linear reconstruction.
  const bloomTarget=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false});
  // Light-ray / haze sky mask, worked out once per pixel at full size (r = ray source, g = open sky):
  // the ray and haze loops then read one small texel per step instead of colour + depth + the maths.
  const maskTarget=new THREE.WebGLRenderTarget(1,1,{format:THREE.RGFormat,type:THREE.UnsignedByteType,depthBuffer:false,stencilBuffer:false});
  // Volumetric ray style (stylized-components volumetricLight, MIT, Christian Ortiz): half-size, half-float
  // "light gets through here" image that keeps the sky's colour; the march reads only this.
  const volMaskTarget=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false});
  const duskTarget=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false});
  // soft focus blur, half size (a quarter of the pixels): rgb = blurred colour, a = near blur spilling over this spot
  const lensTarget=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false});
  const uniforms={tLens:{value:lensTarget.texture},tDuskGlow:{value:duskTarget.texture},tBloom:{value:bloomTarget.texture},tMask:{value:maskTarget.texture},tColor:{value:target.texture},tDepth:{value:depth},uPixel:{value:new THREE.Vector2()},uNear:{value:camera.near},uFar:{value:camera.far},uStart:{value:600},uEnd:{value:3200},uStrength:{value:.3},uAltitude:{value:0},uBloom:{value:0},uLines:TOON_LINES,uLineW:{value:1},uLook:TOON_LOOK,uLineScale:LINE_SCALE,uLineColor:LINE_COLOR,uLineStrength:LINE_STRENGTH,uPaint:VALLEY_PAINT};
  const sourcePasses=initPostProcessingShaders({addPass(){}},{},false);
  Object.assign(uniforms,sourcePasses.godRaysPass.uniforms);
  uniforms.uEdgeAA={value:0};uniforms.uRaysEnabled={value:0};uniforms.uSummerEnabled={value:0};
  uniforms.uNightGradeOn={value:0};uniforms.uNightColour=NIGHT_COLOUR;
  uniforms.uPaintedDuskRays={value:0};uniforms.uDuskRaySamples={value:DUSK_RAY_SAMPLES};uniforms.uDuskRayStrength={value:DUSK_RAY_STRENGTH};uniforms.uDuskHazeAmount={value:DUSK_HAZE_AMOUNT};uniforms.uDuskHazeHeight={value:DUSK_HAZE_HEIGHT};uniforms.uDuskHazeNear={value:DUSK_HAZE_NEAR};uniforms.uDuskContrast={value:1};
  uniforms.uDuskUpView={value:new THREE.Vector3(0,1,0)};
  uniforms.uViewScale={value:new THREE.Vector2()};
  uniforms.uHazeOn={value:0};uniforms.uHazeStrength={value:.6};uniforms.uHazeDist={value:1500};
  Object.assign(uniforms,{tVolMask:{value:volMaskTarget.texture},uVolRays:{value:0},uVolIntensity:{value:.5},uVolGain:{value:3.5},uVolLength:{value:.85},uVolFalloff:{value:.965},uVolSamples:{value:40},uVolThreshold:{value:.15},uVolSoftness:{value:.3},uVolReach:{value:1.6},uVolReachPow:{value:1.4},uVolTint:{value:new THREE.Color('#ffe6bd')},uVolTintMix:{value:.35},uVolDust:{value:.35},uVolDustScale:{value:6},uVolDustSpeed:{value:.05}});
  Object.assign(uniforms,{uCinema:{value:0},uCinemaContrast:{value:1},uCinemaSaturation:{value:1},uCinemaWarmth:{value:0},uCinemaVignette:{value:0},uCinemaGrain:{value:0},uCinemaBars:{value:0},uGrade:{value:0},uGradeMix:{value:1},uGradeA:{value:new THREE.Vector4(0,1,1,0)},uGradeB:{value:new THREE.Vector4()},uGradeShadow:{value:new THREE.Color(.5,.5,.5)},uGradeHigh:{value:new THREE.Color(.5,.5,.5)},uGradeBand:{value:Array.from({length:6},()=>new THREE.Vector2())},uFilmTime:{value:0},uDepthBlur:{value:0},uFocus:{value:600},uFocusRange:{value:1200},uDslr:{value:0},uDslrFocus:{value:25},uDslrBlur:{value:6},uAspect:{value:1},uLens:{value:0},uLensFocus:{value:20},uLensK:{value:12},uLensMax:{value:20},uLensRange:{value:1},uLensTaps:{value:32},uLensView:{value:0},uLensBack:{value:0},uLensNear:{value:0}});
  const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D tColor,tDepth,tBloom,tMask,tDuskGlow;uniform vec2 uPixel;
      uniform float uNear,uFar,uStart,uEnd,uStrength,uAltitude,uBloom,uLines,uLineW,uLook,uLineScale,uLineStrength;uniform vec3 uLineColor;varying vec2 vUv;
      
                
                uniform vec2 uSunScreenPos;
                uniform float uIntensity;
                uniform float uDecay;
                uniform float uDensity;
                uniform float uWeight;
                uniform float uLumMin;
                uniform float uLumMax;
                uniform vec3 uRayColorInner;
                uniform vec3 uRayColorOuter;
                uniform float uEdgeFadeDist;
                uniform float uSunVisible;
                
 uniform float uNightGradeOn,uNightColour;
 uniform float uRaysEnabled,uSummerEnabled,uHazeOn,uHazeStrength,uHazeDist,uPaintedDuskRays,uDuskRayStrength,uDuskHazeAmount,uDuskHazeHeight,uDuskHazeNear,uDuskContrast;
 uniform vec2 uViewScale;
 uniform vec3 uDuskUpView;
 uniform float uCinema,uCinemaContrast,uCinemaSaturation,uCinemaWarmth,uCinemaVignette,uCinemaGrain,uCinemaBars,uFilmTime,uDepthBlur,uFocus,uFocusRange;
 uniform float uDslr,uDslrFocus,uDslrBlur,uAspect;
 // DSLR lens (same as Super Water): blur only in FRONT of the focus, nothing behind it
 float dslrCoc(float z){return clamp(-(z-uDslrFocus)/max(z,.1)*1.1,0.,1.)*uDslrBlur;}
 // Savanna soft focus (owner 2026-11-20, look of the Savanna DOF demo in E:\Z REA\dof): a camera lens, so things both in
 // front of and behind the focus go soft; blur size in pixels = |distance - focus| / distance x uLensK, at most uLensMax.
 uniform sampler2D tLens;
 ${LENS_GLSL}
 uniform float uGrade,uGradeMix;uniform vec4 uGradeA,uGradeB;uniform vec3 uGradeShadow,uGradeHigh;uniform vec2 uGradeBand[6];
 vec3 gradeHsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x);}
 vec3 gradeRgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
 float gradeCenter(int i){return i==0?0.:i==1?40.:i==2?120.:i==3?180.:i==4?225.:300.;}
 float pseudoRand(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453123);}
 uniform sampler2D tVolMask;
 uniform float uVolRays,uVolGain,uVolIntensity,uVolLength,uVolFalloff,uVolSamples,uVolReach,uVolReachPow,uVolTintMix,uVolDust,uVolDustScale,uVolDustSpeed;
 uniform vec3 uVolTint;
 float vlHash(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+19.19);return fract(p.x*p.y);}
 float vlNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(vlHash(i),vlHash(i+vec2(1.,0.)),f.x),mix(vlHash(i+vec2(0.,1.)),vlHash(i+vec2(1.,1.)),f.x),f.y);}
 float distanceAt(vec2 uv){float z=texture2D(tDepth,uv).x;return uNear*uFar/(uFar-z*(uFar-uNear));}
 // Valley island only (valley-ground.js VALLEY_PAINT): Painted valley's frame as paint (src/lib/frame.js painted()).
 // Round each point, four overlapping patches; the calmest of them gives its colour, so edges stay and everything
 // between them goes flat, as a loaded brush leaves it. Broadest brush in the middle distance (16-140 m), where
 // grass is a mass; near and far a finer one; the sky is left alone.
 uniform float uPaint,uEdgeAA;
 // Smooth along a detected edge, with a contrast threshold that leaves flat paint alone.
 float aaLuma(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}
 vec3 edgeSmooth(vec2 uv,vec3 color){
   vec2 dx=vec2(uPixel.x,0.),dy=vec2(0.,uPixel.y);
   vec3 left=texture2D(tColor,uv-dx).rgb,right=texture2D(tColor,uv+dx).rgb;
   vec3 down=texture2D(tColor,uv-dy).rgb,up=texture2D(tColor,uv+dy).rgb;
   float l=aaLuma(left),r=aaLuma(right),b=aaLuma(down),t=aaLuma(up),m=aaLuma(color);
   float hi=max(m,max(max(l,r),max(b,t))),lo=min(m,min(min(l,r),min(b,t)));
   float contrast=hi-lo;
   if(contrast<max(.045,.15*hi))return color;
   vec2 edge=vec2(t-b,l-r);
   vec2 offset=edge/(abs(edge.x)+abs(edge.y)+.0001)*uPixel*.75;
   vec3 softened=(texture2D(tColor,uv-offset).rgb+texture2D(tColor,uv+offset).rgb)*.5;
   return mix(color,softened,.72);
 }
 vec3 vgPainted(vec2 uv,float d){
   int r=(d<16.||d>140.)?1:2;
   vec3 m0=vec3(0.),m1=vec3(0.),m2=vec3(0.),m3=vec3(0.),s0=vec3(0.),s1=vec3(0.),s2=vec3(0.),s3=vec3(0.);
   for(int j=-2;j<=2;j++){for(int i=-2;i<=2;i++){
     if(abs(i)>r||abs(j)>r)continue;
     vec3 c=texture2D(tColor,uv+vec2(float(i),float(j))*uPixel).rgb;c=c/(1.+c);vec3 cc=c*c;
     if(i<=0&&j<=0){m0+=c;s0+=cc;} if(i>=0&&j<=0){m1+=c;s1+=cc;}
     if(i<=0&&j>=0){m2+=c;s2+=cc;} if(i>=0&&j>=0){m3+=c;s3+=cc;}
   }}
   float n=float((r+1)*(r+1));
   vec3 sum=vec3(0.);float total=0.;
   for(int k=0;k<4;k++){
     vec3 m=k==0?m0:k==1?m1:k==2?m2:m3, s=k==0?s0:k==1?s1:k==2?s2:s3;
     vec3 mean=m/n,var=abs(s/n-mean*mean);float v=var.r+var.g+var.b;
     float w=1./(1e-7+v*v*v*v*1e12);   // the calmest patch nearly alone, never a hard choice (that flickers)
     sum+=mean*w;total+=w;
   }
   vec3 o=sum/total;return o/(1.-min(o,vec3(.985)));
 }
 // The dome has radius far/2. Reconstruct radial distance so the mask stays
 // correct at wide aspect ratios and low sun angles, rather than using a fixed depth.
 float skyOpen(vec2 uv){
   vec2 ray=(uv*2.-1.)*uViewScale;
   float radial=distanceAt(uv)*sqrt(1.+dot(ray,ray));
   return smoothstep(uFar*.485,uFar*.495,radial);
 }
 float inScreen(vec2 uv){
   vec2 rim=min(uv,1.-uv);
   return smoothstep(0.,.012,min(rim.x,rim.y));
 }
 // Distance and world height keep the warm haze low over the plain.
 float duskGroundHaze(vec2 uv,float d){
   vec3 ray=vec3((uv*2.-1.)*uViewScale,-1.);
   float worldHeight=uAltitude+d*dot(ray,uDuskUpView);
   // low mist: nothing within DUSK_HAZE_NEAR, full by DUSK_HAZE_FULL, thinning above a few metres with the height scale
   return smoothstep(uDuskHazeNear,${DUSK_HAZE_FULL.toFixed(1)},d)*exp(-max(0.,worldHeight-3.)/uDuskHazeHeight)*(1.-smoothstep(uFar*.38,uFar*.48,d));
 }
      void main(){
        float d=distanceAt(vUv);
        float depthBlur=smoothstep(uFocus,uFocus+uFocusRange,d)*uDepthBlur;
        float k=max(depthBlur,smoothstep(uStart,uEnd,sqrt(max(0.,d*d-uAltitude*uAltitude)))*uStrength);
        vec3 c=texture2D(tColor,vUv).rgb;float weight=1.;
        if(uEdgeAA>.5)c=edgeSmooth(vUv,c);
        if(uPaint>.5){if(d<uFar*.4)c=vgPainted(vUv,d);}
        if(k>.005){
          for(int i=0;i<4;i++){
            vec2 axis=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.);
            vec2 uv=vUv+axis*uPixel*(1.+k*2.+depthBlur*6.);
            // Keep foreground silhouettes sharp against a distant blurred sky.
            float w=k*(1.-smoothstep(.06,.25,abs(distanceAt(uv)-d)/max(d,1.)));
            c+=texture2D(tColor,uv).rgb*w;weight+=w;
          }
        }
        c/=weight;
        // DSLR lens: 24-tap disc gather; near things spill their blur over the focused ones (bokeh)
        if(uDslr>.5){
          float c0=dslrCoc(d);vec3 acc=c;float wsum=1.;
          for(int i=0;i<24;i++){
            float fi=float(i),r=sqrt((fi+.5)/24.)*uDslrBlur,a=fi*2.39996;
            vec2 uv=vUv+vec2(cos(a),sin(a))*r*uPixel;
            float zs=distanceAt(uv),cs=dslrCoc(zs);
            float reach=zs<d?cs:min(cs,c0);
            float w=smoothstep(r-.75,r+.75,reach);
            acc+=texture2D(tColor,uv).rgb*w;wsum+=w;
          }
          c=acc/wsum;
        }
        // Soft focus: near blurred things spill over sharp ones behind them (8 probes find them), then a disc gather
        // where each sample only counts if its own blur, or ours, reaches this pixel (no sharp halo round the subject).
        // The blur itself is worked out at half size (lensMaterial below, tLens: rgb = blurred colour, a = how far near
        // blur spills here); this full-size pass only decides, per pixel, how much of it to take.
        if(uLens>.5){
          float c0=lensCoc(d);
          if(uLensView>.5){   // focus view: green = sharp, red = blurred in front, blue = blurred behind
            float t=clamp(c0/max(uLensMax,1.),0.,1.);vec3 side=d<uLensFocus?vec3(.95,.2,.15):vec3(.2,.4,1.);
            c=mix(c,mix(vec3(.15,.95,.35),side,smoothstep(0.,.35,t)),.55);
          }else{
            vec4 L=texture2D(tLens,vUv);
            c=mix(c,L.rgb,smoothstep(.5,1.5,max(c0,L.a)));
          }
        }
        // Character toon outlines: a pixel is on an edge when the depth around it bends sharply (a wall in front of the
        // ground behind, a tree against the sky); smooth slopes cancel out. Lines fade out with distance.
        if(uLines>0.5){
          vec2 o=uPixel*max(1.,uLineW*uLineScale);
          float lap=(distanceAt(vUv+vec2(o.x,0.))+distanceAt(vUv-vec2(o.x,0.))+distanceAt(vUv+vec2(0.,o.y))+distanceAt(vUv-vec2(0.,o.y))-4.*d)/max(d,1.);
          float edge=smoothstep(.04,.12,lap)*(1.-smoothstep(220.,700.,d));
          c=mix(c,uLineColor,edge*uLineStrength);
        }
        if(uBloom>0.001)c+=texture2D(tBloom,vUv).rgb*uBloom;
        if(uPaintedDuskRays>.5 && uSunVisible>.001){
          float haze=duskGroundHaze(vUv,d);
          float warmSide=1.-smoothstep(.10,.74,length(2.*(vUv-uSunScreenPos)*uViewScale));
          // warm pale orange-yellow mist, thicker toward the sun, yellower the nearer the sun
          vec3 hazeCol=mix(vec3(.80,.36,.11),vec3(.98,.56,.18),warmSide);
          c=mix(c,hazeCol,clamp(haze*uDuskHazeAmount*mix(.65,1.,warmSide),0.,.45));
          vec2 view=(vUv*2.-1.)*uViewScale;
          float sky=smoothstep(uFar*.485,uFar*.496,d*sqrt(1.+dot(view,view)));
          // strong rays: shafts and dark streaks over the sky, the haze and the ground, scaled by one number
          // (DUSK_RAY_STRENGTH, uniform uDuskRayStrength). Away from the sun the sky keeps its orange-red; the haze near the
          // sun and along the shafts goes bright warm yellow, and the shafts reach the ground (less than the sky).
          // the quarter-size ray picture is read with a 9-tap tent (linear filter plus blur, one quarter-pixel step), so the
          // shafts and streaks come out smooth and soft-edged, with no square steps
          vec2 q4=uPixel*4.;
          vec3 dr=(texture2D(tDuskGlow,vUv).rgb*4.
            +(texture2D(tDuskGlow,vUv+vec2(q4.x,0.)).rgb+texture2D(tDuskGlow,vUv-vec2(q4.x,0.)).rgb+texture2D(tDuskGlow,vUv+vec2(0.,q4.y)).rgb+texture2D(tDuskGlow,vUv-vec2(0.,q4.y)).rgb)*2.
            +(texture2D(tDuskGlow,vUv+q4).rgb+texture2D(tDuskGlow,vUv-q4).rgb+texture2D(tDuskGlow,vUv+vec2(q4.x,-q4.y)).rgb+texture2D(tDuskGlow,vUv+vec2(-q4.x,q4.y)).rgb))/16.;
          // the mist is air the light can show in: shafts brighten it, shadow streaks darken it
          float receivingAir=max(sky,mix(.5,1.,clamp(haze,0.,1.)));   // near ground and grass take half (was .22), owner 2026-11-22 "god rays barely there, should make streaks on grass and terrain"
          // the owner's Sun & god rays sliders drive these shafts: Ray intensity (0.5 = the default strength)
          float K=uDuskRayStrength*(uVolIntensity/.5)*uSunVisible;
          // 4th pass, much less additive: the sky keeps its orange-red. The shafts are gold-orange (never white), saturate
          // softly (1-exp) and are added as a "screen", so nothing outside the small bloom can clip. Ray intensity 0.5 = the
          // clear default level, 1.0 about 1.4 times stronger.
          float lvl=sqrt(uVolIntensity/.5)*uSunVisible;
          float shaftA=1.-exp(-dr.r*K*.9);
          vec3 gold=mix(mix(vec3(1.0,.46,.09),vec3(1.0,.68,.20),shaftA),uVolTint*(1./max(max(uVolTint.r,uVolTint.g),uVolTint.b)),uVolTintMix*.5);   // Tint colour and Tint amount sliders (half weight, so it stays gold)
          c*=1.-clamp(dr.g*K*.42,0.,.62)*mix(.45,1.,1.-sky)*(.4+.6*receivingAir);
          vec3 addL=gold*shaftA*receivingAir*.50*lvl+vec3(1.0,.62,.20)*dr.b*max(sky*.7,haze*.5)*.36*lvl;   // shafts .30 -> .50, glow .26 -> .36
          c=1.-(1.-min(c,vec3(1.)))*(1.-min(addL,vec3(.8)))+max(c-1.,0.);
          // where a shaft lands on the ground, the grass or a tree top, that spot is lit warm (owner 2026-11-22 "a bit of
          // sun rays hitting the ground, treetops"); not on the sky, and nothing where clouds or trees block the shaft
          c*=1.+shaftA*(1.-sky)*.38*lvl*vec3(1.,.86,.62);
        }
        if(uRaysEnabled>.5 && uSunVisible>.001){
          // Trees Terrains rays exactly (its postprocessing.js): 14 dithered steps only density x the way toward
          // the sun, decaying weight. The old 24 steps all the way to the sun gave long white glare and stepped copies.
          vec2 deltaUV=(vUv-uSunScreenPos)*(1./14.)*uDensity;
          float dist=length(vUv-uSunScreenPos);
          float edgeFade=1.-smoothstep(.4,uEdgeFadeDist,dist);
          if(edgeFade>0.){   // beyond the fade the rays add exactly nothing: skip the 14 steps
          vec2 sampleUV=vUv-deltaUV*pseudoRand(gl_FragCoord.xy);
          float illumination=0.,currentWeight=uWeight;
          for(int i=0;i<14;i++){sampleUV-=deltaUV;illumination+=texture2D(tMask,clamp(sampleUV,.001,.999)).r*currentWeight;currentWeight*=uDecay;}
          illumination*=2.31;
          vec3 tint=mix(uRayColorInner,uRayColorOuter,smoothstep(0.,uEdgeFadeDist*.7,dist));
          c+=tint*illumination*uIntensity*edgeFade*uSunVisible;
          }
        }
        if(uVolRays>.5 && uSunVisible>.001){
          // Volumetric rays (stylized-components volumetricLight, MIT, Christian Ortiz): each pixel marches its own
          // line toward the sun in the same number of steps, so a gap between clouds throws a shaft all the way down
          // to the ground. The weighted average can never blow out to white.
          vec2 dv=vUv-uSunScreenPos;
          float vdist=length(dv*vec2(uAspect,1.));
          float vreach=pow(clamp(1.-vdist/max(uVolReach,1e-3),0.,1.),uVolReachPow);
          if(vreach>.001){
            vec2 stepUv=dv*(uVolLength/uVolSamples);
            vec2 suv=vUv-stepUv*vlHash(gl_FragCoord.xy);
            vec3 acc=vec3(0.);float w=1.,wsum=0.;
            for(int i=0;i<64;i++){
              if(float(i)>=uVolSamples)break;
              suv-=stepUv;
              vec2 e=smoothstep(vec2(0.),vec2(.03),suv)*smoothstep(vec2(1.),vec2(.97),suv);
              acc+=texture2D(tVolMask,clamp(suv,0.,1.)).rgb*(w*e.x*e.y);
              wsum+=w;w*=uVolFalloff;
            }
            acc/=max(wsum,1e-4);
            float strands=1.;
            if(uVolDust>.001){
              vec2 da=dv*vec2(uAspect,1.);
              float n=vlNoise(vec2(atan(da.y,da.x+1e-6)*uVolDustScale,uFilmTime*uVolDustSpeed*3.));   // beams change with the angle only; mixing the distance in drew rings / a disc round the sun
              strands=mix(1.,.3+1.4*smoothstep(.25,.75,n),uVolDust);
            }
            vec3 shaft=mix(acc,uVolTint*max(max(acc.r,acc.g),acc.b),uVolTintMix);
            // gain: the averaged mask is dim where clouds cover most of the line; lift it, then soft-clip so it cannot go white
            vec3 boosted=shaft*uVolGain;
            boosted=boosted/(1.+boosted*.5)*1.5;
            c+=boosted*(uVolIntensity*vreach*strands*uSunVisible);
          }
        }
 // Sunlit haze uses the same true sky mask as the shafts. Solid clouds and
 // hills occlude it; a sample outside the viewport never repeats its edge pixel.
 if(uHazeOn>.5 && uSunVisible>.001){
   vec2 toSun=uSunScreenPos-vUv;float lit=0.;
   float ang=length((vUv-uSunScreenPos)*vec2(uAspect,1.));
   if(ang<1.6){   // the haze fades to exactly nothing at 1.6: skip the 16 steps there
   for(int i=0;i<16;i++){
     vec2 uv=vUv+toSun*((float(i)+.5)/16.);
     if(all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.))))lit+=texture2D(tMask,uv).g;
   }
   }
   lit/=16.;
   float glow=.12+.8*exp(-ang*3.5);
   float air=1.-exp(-min(d,24000.)/max(uHazeDist,1.));
   vec3 tint=mix(uRayColorInner,uRayColorOuter,smoothstep(0.,.8,ang));
   c+=tint*lit*air*glow*uHazeStrength*uSunVisible*(1.-smoothstep(.6,1.6,ang));
 }
 if(uSummerEnabled>.5){float lum=dot(c,vec3(.299,.587,.114));c=mix(c*vec3(.93,.98,1.07),c*vec3(1.07,1.02,.92),smoothstep(.2,.75,lum));c=mix(vec3(lum),c,1.18);c+=max(vec3(0.),c-.55)*vec3(.12,.09,.02);vec2 uv=(vUv-.5)*2.;c*=clamp(1.-dot(uv,uv)*.14,0.,1.);}
 if(uDslr>.5){vec2 q=(vUv-.5)*vec2(uAspect,1.);c*=mix(1.,smoothstep(1.15,.25,length(q)),.45);c*=1.+(pseudoRand(vUv*917.+fract(uFilmTime)*61.)-.5)*.05;}
 // Savanna 2 sunset contrast (owner 2026-11-22, target painting: "more contrast"): darks go darker (trees, bushes, grass
 // roots become silhouettes), brights brighter (sky, sun), each pixel keeps its own colour. 1 = off (always 1 outside
 // the Savanna 2 dusk, main.js). Settings > Lighting > "Sunset contrast".
 if(uDuskContrast!=1.){float dL=max(dot(c,vec3(.2126,.7152,.0722)),1e-4);c*=max((dL-.18)*uDuskContrast+.18,dL*.55)/dL;}   // never below 55 % of what it was: dark maroon shapes, not black holes (owner "no too dark")
 gl_FragColor=vec4(max(c,vec3(0.)),1.);
        #include <tonemapping_fragment>
        if(uLook>0.5){${LOOK_GLSL}}
        if(uCinema>.001){
          vec3 original=gl_FragColor.rgb;
          vec3 film=original;
          float luma=dot(film,vec3(.2126,.7152,.0722));
          film=mix(vec3(luma),film,uCinemaSaturation);
          film=(film-vec3(.18))*uCinemaContrast+vec3(.18);
          film*=vec3(1.+uCinemaWarmth*.12,1.+uCinemaWarmth*.025,1.-uCinemaWarmth*.12);
          vec2 edge=(vUv-.5)*2.;film*=1.-smoothstep(.15,1.7,dot(edge,edge))*uCinemaVignette;
          float grain=pseudoRand(gl_FragCoord.xy+vec2(floor(uFilmTime*24.)))-.5;
          film+=grain*uCinemaGrain*(.4+.6*(1.-luma));
          if(uCinemaBars>.5 && (vUv.y<.085 || vUv.y>.915))film=vec3(0.);
          gl_FragColor.rgb=mix(original,max(film,vec3(0.)),uCinema);
        }
        if(uGrade>.5){
          vec3 original=gl_FragColor.rgb;
          vec3 g=original*exp2(uGradeA.x);
          g=max((g-vec3(.18))*uGradeA.y+vec3(.18),vec3(0.));
          vec3 h=gradeHsv(min(g,vec3(1.)));
          float hd=h.x*360.,ws=0.,dh=0.,ds=0.;
          for(int i=0;i<6;i++){float d=abs(mod(hd-gradeCenter(i)+180.,360.)-180.);float w=max(0.,1.-d/65.);ws+=w;dh+=w*uGradeBand[i].x;ds+=w*uGradeBand[i].y;}
          float keep=smoothstep(.04,.25,h.y),norm=1./max(ws,1.);
          h.x=fract(h.x+(dh*norm*keep+uGradeA.w)/360.+1.);
          h.y=clamp(h.y*(1.+ds*norm*keep),0.,1.);
          g=gradeRgb(h)*(g.r>1.||g.g>1.||g.b>1.?max(g.r,max(g.g,g.b)):1.);
          float L=dot(g,vec3(.2126,.7152,.0722));
          g=mix(vec3(L),g,uGradeA.z);
          g*=vec3(1.+uGradeB.x*.12,1.+uGradeB.x*.025,1.-uGradeB.x*.12);
          g*=vec3(1.+uGradeB.y*.06,1.-uGradeB.y*.08,1.+uGradeB.y*.06);
          g=mix(g,g*uGradeShadow*2.,(1.-smoothstep(.05,.5,L))*uGradeB.z);
          g=mix(g,g*uGradeHigh*2.,smoothstep(.45,.95,L)*uGradeB.w);
          gl_FragColor.rgb=mix(original,max(g,vec3(0.)),uGradeMix);
        }
        if(uNightGradeOn>.5){   // Savanna 2 Night look "Night colour amount" (savanna-lighting.js NIGHT_COLOUR)
          float nightL=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
          gl_FragColor.rgb=max(mix(vec3(nightL),gl_FragColor.rgb,uNightColour),vec3(0.));
        }
        #include <colorspace_fragment>
      }`});
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material),screen=new THREE.Scene();screen.add(quad);
  const screenCamera=new THREE.Camera();quad.frustumCulled=false;
  const bloomMaterial=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:material.vertexShader,
    fragmentShader:`uniform sampler2D tColor;uniform vec2 uPixel;varying vec2 vUv;
      void main(){vec3 glow=vec3(0.);
        for(int j=0;j<8;j++){
          float angle=float(j)*0.785398;vec2 axis=vec2(cos(angle),sin(angle));
          vec3 bright=texture2D(tColor,vUv+axis*uPixel*6.0).rgb;
          glow+=max(bright-vec3(1.),vec3(0.));
          bright=texture2D(tColor,vUv+axis*uPixel*18.0).rgb;
          glow+=max(bright-vec3(1.),vec3(0.))*.5;
        }
        gl_FragColor=vec4(glow/12.,1.);
      }`});
  const bloomQuad=new THREE.Mesh(quad.geometry,bloomMaterial),bloomScene=new THREE.Scene();bloomScene.add(bloomQuad);bloomQuad.frustumCulled=false;
  const maskMaterial=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:material.vertexShader,
    fragmentShader:`uniform sampler2D tColor,tDepth;uniform float uNear,uFar,uLumMin,uLumMax;uniform vec2 uViewScale;varying vec2 vUv;
      float distanceAt(vec2 uv){float z=texture2D(tDepth,uv).x;return uNear*uFar/(uFar-z*(uFar-uNear));}
      void main(){
        vec2 ray=(vUv*2.-1.)*uViewScale;
        float open=smoothstep(uFar*.485,uFar*.495,distanceAt(vUv)*sqrt(1.+dot(ray,ray)));
        vec2 rim=min(vUv,1.-vUv);open*=smoothstep(0.,.012,min(rim.x,rim.y));
        vec4 col=texture2D(tColor,vUv);
        float lum=dot(col.rgb,vec3(.299,.587,.114));
        // Ray source = bright OPEN sky only (the sun and its glow). 3D clouds, hills and land fail the depth test,
        // and the sky shader writes alpha 0 where its dome clouds cover it, so every cloud blocks light instead of
        // shining it (user 2026-10-13: rays came OUT of the clouds).
        open*=col.a;
        gl_FragColor=vec4(smoothstep(uLumMin,uLumMax,lum)*open,open,0.,1.);
      }`});
  const maskQuad=new THREE.Mesh(quad.geometry,maskMaterial),maskScene=new THREE.Scene();maskScene.add(maskQuad);maskQuad.frustumCulled=false;
  // Soft focus blur at half size. 8 probes find near blurred things that spill over sharp ones behind them, then a disc
  // gather where each sample only counts if its own blur, or ours, reaches this spot (no sharp halo round the subject).
  const lensMaterial=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:material.vertexShader,
    fragmentShader:`uniform sampler2D tColor,tDepth;uniform float uNear,uFar;uniform vec2 uPixel;varying vec2 vUv;
      float distanceAt(vec2 uv){float z=texture2D(tDepth,uv).x;return uNear*uFar/(uFar-z*(uFar-uNear));}
      ${LENS_GLSL}
      void main(){
        float d=distanceAt(vUv),c0=lensCoc(d),R=uLensMax*.5,spill=0.;
        if(uLensBack<.5)for(int i=0;i<8;i++){
          float a=float(i)*.785398;vec2 uv=vUv+vec2(cos(a),sin(a))*R*uPixel;
          float zs=distanceAt(uv);if(zs>d-uLensRange)continue;
          float cs=lensCoc(zs);spill=max(spill,cs*clamp((cs-R)/max(cs*.5,4.)+1.,0.,1.));
        }
        float he=max(c0,spill);
        vec3 c=texture2D(tColor,vUv).rgb;
        if(he>=.5){
          float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
          float w0=lensHi(c),inv=1./max(c0*.5,4.);vec3 acc=c*w0;float ws=w0;
          for(int i=0;i<48;i++){
            if(float(i)>=uLensTaps)break;
            float fi=float(i),r=sqrt((fi+.5)/uLensTaps)*he,a=fi*2.39996+jit;
            vec2 uv=vUv+vec2(cos(a),sin(a))*r*uPixel;
            float zs=distanceAt(uv),cs=lensCoc(zs);
            float nx=clamp((c0-r)*inv+1.,0.,1.),px=clamp((cs-r)/max(cs*.5,4.)+1.,0.,1.);
            float front=step(uLensRange,d-zs),back=step(uLensRange,zs-d);
            float w=front*px+back*nx+(1.-front)*(1.-back)*max(nx,px);
            if(w<=0.)continue;
            vec3 s=texture2D(tColor,uv).rgb;w*=lensHi(s);acc+=s*w;ws+=w;
          }
          c=acc/max(ws,1e-4);
        }
        gl_FragColor=vec4(c,spill);
      }`});
  const lensQuad=new THREE.Mesh(quad.geometry,lensMaterial),lensScene=new THREE.Scene();lensScene.add(lensQuad);lensQuad.frustumCulled=false;
  // Volumetric ray emitter: bright open sky only, in its own colour (stylized-components volumetricLight, MIT).
  const volMaskMaterial=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:material.vertexShader,
    fragmentShader:`uniform sampler2D tColor,tDepth;uniform float uNear,uFar,uVolThreshold,uVolSoftness;uniform vec2 uViewScale;varying vec2 vUv;
      float distanceAt(vec2 uv){float z=texture2D(tDepth,uv).x;return uNear*uFar/(uFar-z*(uFar-uNear));}
      void main(){
        vec2 ray=(vUv*2.-1.)*uViewScale;
        vec4 col=texture2D(tColor,vUv);
        // open sky = past the dome distance, and alpha 1 where no dome cloud covers it (sky.js)
        float open=smoothstep(uFar*.485,uFar*.495,distanceAt(vUv)*sqrt(1.+dot(ray,ray)))*col.a;
        float lum=dot(col.rgb,vec3(.2126,.7152,.0722));
        float lit=smoothstep(uVolThreshold,uVolThreshold+max(uVolSoftness,1e-3),lum);
        gl_FragColor=vec4(col.rgb*lit*open,1.);
      }`});
  const volMaskQuad=new THREE.Mesh(quad.geometry,volMaskMaterial),volMaskScene=new THREE.Scene();volMaskScene.add(volMaskQuad);volMaskQuad.frustumCulled=false;
  // Scatter the bright sky toward the camera at a quarter of the picture size.
  // The bilinear upscale softens small cloud breaks before the main depth mix.
  const duskMaterial=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:material.vertexShader,
    fragmentShader:`
      uniform sampler2D tColor,tDepth;
      uniform vec2 uSunScreenPos,uViewScale;
      uniform float uNear,uFar,uDuskRaySamples,uVolLength,uVolReach,uVolSamples;   // length, reach and samples come from the Sun & god rays sliders
      #define DUSK_RAY_MAX ${DUSK_RAY_SAMPLES}
      varying vec2 vUv;
      // Light gets through only where the sky itself shows (depth at the far plane): clouds, tree crowns and the land
      // block it. The sky pixels brighter in colour (near the sun) give a little more.
      float skyLight(vec2 uv){
        vec2 q=clamp(uv,vec2(.001),vec2(.999));
        float z=texture2D(tDepth,q).r;
        float d=uNear*uFar/(uFar-z*(uFar-uNear));
        vec2 v=(q*2.-1.)*uViewScale;
        float open=smoothstep(uFar*.485,uFar*.496,d*sqrt(1.+dot(v,v)));
        float intensity=dot(texture2D(tColor,q).rgb,vec3(.299,.587,.114));
        return open*(.55+.45*smoothstep(.2,.7,intensity));
      }
      void main(){
        vec2 uvToSun=uSunScreenPos-vUv;
        vec2 polar=-2.*uvToSun*uViewScale;
        float r=length(polar);
        float range=1.-smoothstep(.16,.95*max(uVolReach,.3)/1.6,r);
        if(range<.001){gl_FragColor=vec4(0.);return;}

        float sum=0.,total=0.,weight=1.;
        // a different start inside the first step for every pixel (two hashes added = soft triangular noise): breaks the
        // stair-step bands that 16 even steps made; the composite then blurs the grain away
        vec2 jp=gl_FragCoord.xy;
        float jit=fract(sin(dot(jp,vec2(12.9898,78.233)))*43758.5453)*.5+fract(sin(dot(jp,vec2(39.346,11.135)))*24634.6345)*.5;
        for(int i=0;i<DUSK_RAY_MAX;i++){
          float nSteps=min(uDuskRaySamples,max(4.,uVolSamples*.4));   // Ray samples slider (40 = 16 steps here, fewer on phones)
          if(float(i)>=nSteps)break;
          float stepAlong=(float(i)+jit)*(uVolLength*1.035/nSteps);
          sum+=skyLight(vUv+uvToSun*stepAlong)*weight;
          total+=weight;weight*=.95;
        }
        float angle=atan(polar.y,polar.x+1e-5);
        // wide fan (Savanna Parallax 3D sunset): seven broad soft spokes that overlap into one fan, not four thin streaks
        float fan=.62*pow(max(0.,cos(angle-.30)),12.);
        fan=max(fan,.80*pow(max(0.,cos(angle-.68)),12.));
        fan=max(fan,.74*pow(max(0.,cos(angle-1.02)),12.));
        fan=max(fan,.92*pow(max(0.,cos(angle-1.38)),12.));
        fan=max(fan,.76*pow(max(0.,cos(angle-1.80)),12.));
        fan=max(fan,.88*pow(max(0.,cos(angle-2.20)),12.));
        fan=max(fan,.60*pow(max(0.,cos(angle-2.65)),12.));
        // 2nd pass: glow only a disc-sized area, and the shafts follow what the march finds open: a pixel behind a cloud or
        // a crown sees blocked steps and stays dark, one beside it sees open sky and takes a bright shaft
        // 3rd pass ("strong rays", owner): r = light shafts (open steps toward the sun) plus a bright bloom where the sun
        // shows, g = dark shadow streaks (pixels whose line to the sun is PARTLY blocked: 4*f*(1-f), so a fully blocked
        // pixel, like open ground under a hill, stays plain), b = wide warm haze round the sun
        // 4th pass (too bright, blocky): r = shafts only (no glow in it any more), g = dark streaks, b = a SMALL bloom
        // (about 2 to 3 sun-disc widths) that is bright only where the march finds open sky toward the sun
        float f=clamp(sum/total,0.,1.);
        float energy=pow(f,1.3);
        float beams=energy*(.55+.45*fan)*range;
        gl_FragColor=vec4(beams,4.*f*(1.-f)*range*(.5+.5*fan),exp(-r*r/.045)*smoothstep(.1,.6,f),1.);
      }`});
  const duskQuad=new THREE.Mesh(quad.geometry,duskMaterial),duskScene=new THREE.Scene();
  duskQuad.frustumCulled=false;duskScene.add(duskQuad);
  // Uniform branches in the combined shader kept expensive inactive effects in
  // the GPU program. Compile/cache the same equations for the active feature set.
  // Source scene, depth, post target and canvas all stay at full device resolution.
  const shaderVariants=new Map();
  const paintedDusk=()=>uniforms.uPaintedDuskRays.value>.5&&uniforms.uSunVisible.value>.001;
  // Savanna 2 Night look colour amount: on only while it changes the picture (editor.js blends it in with the night)
  const nightGrade=()=>Math.abs(NIGHT_COLOUR.value-1)>.005;
  const features=()=>lite?[uniforms.uLines.value>.5&&uniforms.uLook.value>.5,false,uniforms.uRaysEnabled.value>.5&&uniforms.uSunVisible.value>.001,false,false,false,false,false,uniforms.uVolRays.value>.5&&uniforms.uSunVisible.value>.001,uniforms.uLook.value>.5,VALLEY_PAINT.value>.5,uniforms.uEdgeAA.value>.5,paintedDusk(),uniforms.uLens.value>.5,nightGrade()]:[   // lite (phone on Fast): god rays only
    uniforms.uLines.value>.5,uniforms.uBloom.value>.001,
    uniforms.uRaysEnabled.value>.5&&uniforms.uSunVisible.value>.001,
    uniforms.uSummerEnabled.value>.5,uniforms.uCinema.value>.001,uniforms.uDslr.value>.5,
    uniforms.uHazeOn.value>.5&&uniforms.uSunVisible.value>.001,
    uniforms.uGrade.value>.5,
    uniforms.uVolRays.value>.5&&uniforms.uSunVisible.value>.001,
    uniforms.uLook.value>.5,
    VALLEY_PAINT.value>.5,uniforms.uEdgeAA.value>.5,paintedDusk(),uniforms.uLens.value>.5,nightGrade(),
  ];
  const liteRays=()=>uniforms.uLens.value>.5||uniforms.uRaysEnabled.value>.5||uniforms.uVolRays.value>.5||uniforms.uLook.value>.5||VALLEY_PAINT.value>.5||uniforms.uEdgeAA.value>.5||paintedDusk()||nightGrade();
  const conditions=['uLines>0.5','uBloom>0.001','uRaysEnabled>.5 && uSunVisible>.001','uSummerEnabled>.5','uCinema>.001','uDslr>.5','uHazeOn>.5 && uSunVisible>.001','uGrade>.5','uVolRays>.5 && uSunVisible>.001','uLook>0.5','uPaint>.5','uEdgeAA>.5','uPaintedDuskRays>.5 && uSunVisible>.001','uLens>.5','uNightGradeOn>.5'];
  function shaderFor(flags){
    const key=flags.map(Number).join('');
    if(!shaderVariants.has(key)){
      let fragmentShader=material.fragmentShader;
      conditions.forEach((condition,i)=>{fragmentShader=fragmentShader.replaceAll('if('+condition+')',flags[i]?'if(true)':'if(false)');});
      const variant=new THREE.ShaderMaterial({uniforms,vertexShader:material.vertexShader,fragmentShader,depthTest:false,depthWrite:false});
      variant.name='Cinematic post '+key;shaderVariants.set(key,variant);
    }
    return shaderVariants.get(key);
  }
  async function prepareShaders(visibleOnly=false){
    const previous=renderer.getRenderTarget(),saved=quad.material;
    const flags=features(),pending=[];
    // Both sun visibility states are ready before play, so turning toward the sun
    // does not trigger a shader compile during the first flight.
    try{renderer.setRenderTarget(null);if(visibleOnly){quad.material=shaderFor(flags);pending.push(renderer.compileAsync(screen,screenCamera));}else for(const bloom of [false,true])for(const rays of [false,true]){
      const f=flags.slice();f[1]=bloom;f[2]=rays&&uniforms.uRaysEnabled.value>.5;f[6]=rays&&uniforms.uHazeOn.value>.5;f[8]=rays&&uniforms.uVolRays.value>.5;quad.material=shaderFor(f);pending.push(renderer.compileAsync(screen,screenCamera));
    }}finally{quad.material=saved;renderer.setRenderTarget(previous);}
    if(!visibleOnly||flags[1])pending.push(renderer.compileAsync(bloomScene,screenCamera));
    if(!visibleOnly||flags[2]||flags[6])pending.push(renderer.compileAsync(maskScene,screenCamera));
    if(!visibleOnly||flags[8])pending.push(renderer.compileAsync(volMaskScene,screenCamera));
    if(flags[12])pending.push(renderer.compileAsync(duskScene,screenCamera));
    if(flags[13])pending.push(renderer.compileAsync(lensScene,screenCamera));
    await Promise.all(pending);
  }
  let strength=.3,lite=false,scenePass=null,bands=null,gradedOn=false;const graded=createGradedRender(renderer,scene,camera);   // lite = phone on Fast: screen effect pass only for god rays, only while the sun is in view
  function setSize(w,h){const ratio=renderer.getPixelRatio();target.setSize(Math.round(w*ratio),Math.round(h*ratio));bloomTarget.setSize(Math.max(1,Math.ceil(target.width/2)),Math.max(1,Math.ceil(target.height/2)));maskTarget.setSize(target.width,target.height);volMaskTarget.setSize(Math.max(1,Math.ceil(target.width/2)),Math.max(1,Math.ceil(target.height/2)));duskTarget.setSize(Math.max(1,Math.ceil(target.width/4)),Math.max(1,Math.ceil(target.height/4)));lensTarget.setSize(Math.max(1,Math.ceil(target.width/2)),Math.max(1,Math.ceil(target.height/2)));uniforms.uPixel.value.set(1/target.width,1/target.height);uniforms.uLineW.value=Math.max(1,ratio*.9);uniforms.uDslrBlur.value=6*target.height/1080;uniforms.uAspect.value=target.width/target.height;}
  return {
    uniforms, prepareShaders, setRays(settings,sunUV,visible,sunColor){
      const vol=settings.rayStyle!=='tt';
      uniforms.uRaysEnabled.value=settings.godRays&&!vol?1:0;uniforms.uVolRays.value=settings.godRays&&vol?1:0;
      for(const [key,name] of Object.entries({volIntensity:'uVolIntensity',volGain:'uVolGain',volLength:'uVolLength',volFalloff:'uVolFalloff',volSamples:'uVolSamples',volThreshold:'uVolThreshold',volSoftness:'uVolSoftness',volReach:'uVolReach',volReachPow:'uVolReachPow',volTintMix:'uVolTintMix',volDust:'uVolDust',volDustScale:'uVolDustScale',volDustSpeed:'uVolDustSpeed'}))if(settings[key]!==undefined)uniforms[name].value=settings[key];
      uniforms.uVolSamples.value=Math.max(1,Math.min(64,Math.round(uniforms.uVolSamples.value)));if(settings.volTint)uniforms.uVolTint.value.set(settings.volTint);
      uniforms.uHazeOn.value=settings.hazeShafts?1:0;uniforms.uHazeStrength.value=settings.hazeStrength??.6;uniforms.uSummerEnabled.value=settings.summerFilter?1:0;uniforms.uSunScreenPos.value.copy(sunUV);uniforms.uSunVisible.value=visible;
      for(const [key,name] of Object.entries({godRayIntensity:"uIntensity",godRayDensity:"uDensity",godRayDecay:"uDecay",godRayWeight:"uWeight",lumMin:"uLumMin",lumMax:"uLumMax"}))uniforms[name].value=settings[key];
      uniforms.uRayColorInner.value.set(settings.rayColorInner);uniforms.uRayColorOuter.value.set(settings.rayColorOuter);
    }, setDuskTune(t){uniforms.uDuskRayStrength.value=t.rayStrength;uniforms.uDuskHazeAmount.value=t.hazeAmount;uniforms.uDuskHazeHeight.value=Math.max(1,t.hazeHeight);uniforms.uDuskHazeNear.value=t.hazeNear;uniforms.uDuskContrast.value=t.contrast??1;}, setPaintedDuskRays(on){uniforms.uPaintedDuskRays.value=on?1:0;if(on)uniforms.uVolRays.value=0;/* while the dusk shafts run, the older volumetric pass stays off (one ray system, not two) */}, setCinematic(p){
      uniforms.uCinema.value=p.cinematicLook==='natural'?0:p.cinematicStrength;
      uniforms.uCinemaContrast.value=p.cinematicContrast;uniforms.uCinemaSaturation.value=p.cinematicSaturation;
      uniforms.uCinemaWarmth.value=p.cinematicWarmth;uniforms.uCinemaVignette.value=p.cinematicVignette;
      uniforms.uCinemaGrain.value=p.cinematicGrain;uniforms.uCinemaBars.value=p.cinematicBars?1:0;uniforms.uDepthBlur.value=p.cinematicLook==='natural'?0:p.cinematicDepthBlur*p.cinematicStrength;uniforms.uFocus.value=p.cinematicFocus;uniforms.uFocusRange.value=p.cinematicFocusRange;
    }, setGrade(p,on){const u=uniforms;u.uGrade.value=on?1:0;u.uGradeMix.value=p.gradeMix;u.uGradeA.value.set(p.gradeExposure,p.gradeContrast,p.gradeSaturation,p.gradeHue);u.uGradeB.value.set(p.gradeWarmth,p.gradeTint,p.gradeShadowAmt,p.gradeHighAmt);u.uGradeShadow.value.set(p.gradeShadowColor);u.uGradeHigh.value.set(p.gradeHighColor);for(let i=0;i<6;i++)u.uGradeBand.value[i].set(p['gradeHue'+i],p['gradeSat'+i]);}, setDSLR(on){uniforms.uDslr.value=on?1:0;}, setDslrFocus(m){uniforms.uDslrFocus.value=Math.max(.5,m);},
    // Savanna soft focus: amount 0-100 (50 = about 12 px blur at 1080p for far things), taps = disc samples (phone fewer)
    setLens(on,amount=50,taps=32,maxPx=22,view=false,back=false,near=0){const u=uniforms,h=target.height/1080;u.uLens.value=on?1:0;u.uLensBack.value=back?1:0;u.uLensNear.value=near;u.uLensK.value=amount/100*24*h;u.uLensMax.value=Math.max(2,maxPx*h);u.uLensTaps.value=taps;u.uLensView.value=view?1:0;},
    setBandTint(v){graded.setTint(v);}, setBands(d1,d2){bands=d1>0&&isFinite(d1)?{d1,d2:Math.max(d2,d1+5)}:null;}, get bands(){return bands;},
    setLensFocus(m,depthPct=8){uniforms.uLensFocus.value=Math.max(.3,m);uniforms.uLensRange.value=Math.max(.4,m*depthPct/100);},
    setSize, setStrength(v){strength=v;uniforms.uStrength.value=v;},setLite(v){lite=!!v;uniforms.uDuskRaySamples.value=lite?DUSK_RAY_SAMPLES_LITE:DUSK_RAY_SAMPLES;},
    // where the scene is really drawn (shaders are compiled per target colour space, so warm-ups must use it)
    get target(){return lite?(liteRays()?target:null):(uniforms.uLens.value>.5||uniforms.uDslr.value>.5||uniforms.uHazeOn.value>.5||uniforms.uRaysEnabled.value>.5||uniforms.uVolRays.value>.5||uniforms.uSummerEnabled.value>.5||uniforms.uCinema.value>.001||uniforms.uGrade.value>.5||strength>.001||(scene.userData.waterBloom??0)*(scene.userData.bloomScale??1)>.001||TOON_LINES.value>.5||TOON_LOOK.value>.5||VALLEY_PAINT.value>.5||uniforms.uEdgeAA.value>.5||paintedDusk()||nightGrade()||!!scenePass)?target:null;},
    setEdgeSmoothing(on){uniforms.uEdgeAA.value=on?1:0;},
    setScenePass(draw){scenePass=draw;},
    setSamples(n){if(target.samples!==n){target.samples=n;target.dispose();}},
    render(dt=0,sampleDepth=null){
      uniforms.uFilmTime.value=(uniforms.uFilmTime.value+dt)%1000;
      uniforms.uBloom.value=(scene.userData.waterBloom??0)*(scene.userData.bloomScale??1);   // bloomScale: editor Bloom switch + strength
      if(!sampleDepth&&!scenePass&&(lite?!features().some(Boolean):uniforms.uLens.value<.5&&uniforms.uDslr.value<.5&&uniforms.uHazeOn.value<.5&&uniforms.uRaysEnabled.value<.5&&uniforms.uVolRays.value<.5&&uniforms.uSummerEnabled.value<.5&&uniforms.uCinema.value<=.001&&uniforms.uGrade.value<.5&&strength<=.001&&uniforms.uBloom.value<=.001&&TOON_LINES.value<.5&&TOON_LOOK.value<.5&&VALLEY_PAINT.value<.5&&uniforms.uEdgeAA.value<.5&&!paintedDusk())){renderer.setRenderTarget(null);renderer.render(scene,camera);return;}
      uniforms.uAltitude.value=Math.max(0,camera.position.y);
      uniforms.uNear.value=camera.near;uniforms.uFar.value=camera.far;
      uniforms.uViewScale.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
      if(paintedDusk()){const basis=camera.matrixWorld.elements;uniforms.uDuskUpView.value.set(basis[1],basis[5],basis[9]);}
      uniforms.uStart.value=scene.fog?.near||600;uniforms.uEnd.value=scene.fog?.far||3200;
      if(!scenePass?.(target)){
        // distance-graded resolution (graded-render.js): only while soft focus is on and the bands are set
        if(bands&&uniforms.uLens.value>.5){graded.draw(target,bands.d1,bands.d2);gradedOn=true;}
        else{if(gradedOn){graded.release();gradedOn=false;}renderer.setRenderTarget(target);renderer.render(scene,camera);}
      }
      if(!lite&&uniforms.uBloom.value>.001){renderer.setRenderTarget(bloomTarget);renderer.render(bloomScene,screenCamera);}
      const flags=features();
      if(flags[2]||flags[6]){renderer.setRenderTarget(maskTarget);renderer.render(maskScene,screenCamera);}
      if(flags[8]){renderer.setRenderTarget(volMaskTarget);renderer.render(volMaskScene,screenCamera);}
      if(flags[12]){renderer.setRenderTarget(duskTarget);renderer.render(duskScene,screenCamera);}
      if(flags[13]&&uniforms.uLensView.value<.5){renderer.setRenderTarget(lensTarget);renderer.render(lensScene,screenCamera);}
      quad.material=shaderFor(flags);
      renderer.setRenderTarget(null);renderer.render(screen,screenCamera);
      sampleDepth?.(depth);
    },
    dispose(){graded.dispose();lensTarget.dispose();lensMaterial.dispose();duskTarget.dispose();duskMaterial.dispose();bloomTarget.dispose();bloomMaterial.dispose();maskTarget.dispose();maskMaterial.dispose();volMaskTarget.dispose();volMaskMaterial.dispose();for(const variant of shaderVariants.values())variant.dispose();target.dispose();depth.dispose();quad.geometry.dispose();material.dispose();sourcePasses.godRaysPass.dispose();sourcePasses.summerPass.dispose();}
  };
}
