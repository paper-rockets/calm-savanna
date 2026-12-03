// One small shared shadow atlas replaces a per-pixel loop over every cloud.
import * as THREE from 'three';
export const CLOUD_MAX=96;
// Drawn with plain maths into bytes (not a 2D canvas): uploading a GPU canvas forced the graphics card to stop
// and wait 6 times a second (measured 50-150 ms frames while flying).
const N=512,pixels=new Uint8Array(N*N);
const texture=new THREE.DataTexture(pixels,N,N,THREE.RedFormat,THREE.UnsignedByteType);
texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;
texture.needsUpdate=true;
const DEFAULT_TINT = new THREE.Vector3(.64, .69, .77);
// owner 2026-11-15: clear cloud shadows like the reference picture: darker tint, crisp edge (village_generator_v3 uses .62/.66/.70)
// owner 2026-11-15 'still dont see shadows': darker again (was .58/.68/.78)
const VALLEY_TINT = new THREE.Vector3(.44, .54, .70);
export const CLOUD_SHADOW={
  uCloudS:{value:Array.from({length:CLOUD_MAX},()=>new THREE.Vector4(0,0,1,1))},
  uCloudN:{value:0},uCloudK:{value:.42},uCloudTint:{value:DEFAULT_TINT},uCloudMap:{value:texture},uCloudRect:{value:new THREE.Vector4(0,0,1,1)}
};
export function setValleyCloudShadows(enabled) {
  CLOUD_SHADOW.uCloudTint.value = enabled ? VALLEY_TINT : DEFAULT_TINT;
}
// each shadow = ellipse with a crisp edge: full inside 88 % of its radius, short fade to the edge; overlaps keep the darker
export function updateCloudShadowMap(shadows,cx,cz,span){
  const x0=Math.floor((cx-span/2)/32)*32,z0=Math.floor((cz-span/2)/32)*32;
  CLOUD_SHADOW.uCloudRect.value.set(x0,z0,1/span,1/span);
  pixels.fill(0);
  stampCloudShadows(pixels,N,x0,z0,span,shadows,CLOUD_SHADOW.uCloudTint.value === VALLEY_TINT ? .86 : .88);
  texture.needsUpdate=true;
}
// draw shadow ellipses [x,z,rx,rz] (metres) into an n x n byte map that covers span metres from x0,z0;
// full inside `hard` of the radius, fading to nothing at the edge; overlaps keep the darker
export function stampCloudShadows(px8,n,x0,z0,span,shadows,hard=.88,strength=1){
  const k=n/span,fade=1-hard;
  for(const [x,z,rx,rz]of shadows){
    const px=(x-x0)*k,pz=(z-z0)*k,ax=rx*k,az=rz*k;
    const i0=Math.max(0,Math.floor(px-ax)),i1=Math.min(n-1,Math.ceil(px+ax)),j0=Math.max(0,Math.floor(pz-az)),j1=Math.min(n-1,Math.ceil(pz+az));
    for(let j=j0;j<=j1;j++){const v=(j+.5-pz)/az,vv=v*v;if(vv>=1)continue;
      for(let i=i0;i<=i1;i++){const u=(i+.5-px)/ax,r2=u*u+vv;if(r2>=1)continue;
        const r=Math.sqrt(r2),val=Math.round((r<hard?255:255*(1-r)/fade)*strength),o=j*n+i;if(val>px8[o])px8[o]=val;}}
  }
}
export const CLOUD_SHADOW_GLSL=`
uniform sampler2D uCloudMap;
uniform vec4 uCloudRect;
uniform int uCloudN;
uniform float uCloudK;
uniform vec3 uCloudTint;
vec3 vgCloudShade(vec2 wp){
  if(uCloudN==0)return vec3(1.0);
  vec2 uv=(wp-uCloudRect.xy)*uCloudRect.zw;
  if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return vec3(1.0);
  float s=texture2D(uCloudMap,uv).r;
  return mix(vec3(1.0),uCloudTint,s*uCloudK/.42);
}
`;
