// Sand surface adapted from the user's Wanderlust-II generated-noise/glint approach.
// One shared 256px noise map, no extra terrain geometry or rendering pass.
import * as THREE from 'three';
const N=256,data=new Uint8Array(N*N*4);let seed=71329;
for(let i=0;i<data.length;i+=4){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const v=seed>>>24;data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;}
const texture=new THREE.DataTexture(data,N,N,THREE.RGBAFormat);
texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
texture.generateMipmaps=true;texture.needsUpdate=true;
export const SAND_SHIMMER={value:1};
export const SAND_SUN={value:new THREE.Vector3(.3,.8,.5).normalize()};
export const SAND_LIGHT={value:1};
export const SAND_UNIFORMS={uSandNoise:{value:texture},uSandShimmer:SAND_SHIMMER,uSandSun:SAND_SUN,uSandLight:SAND_LIGHT};
export const SAND_GLSL=`
uniform sampler2D uSandNoise;
uniform float uSandShimmer,uSandLight;
uniform vec3 uSandSun;
vec3 vgSandSurface(vec3 base,vec3 wp,vec3 worldNormal,float weight){
  float d=length(cameraPosition-wp);
  if(weight<.02||wp.y<.12||d>240.0||uSandShimmer<.001)return base;
  float grain=texture2D(uSandNoise,wp.xz*.07).r;
  float fade=1.0-smoothstep(40.0,240.0,d);
  float footprint=max(length(dFdx(wp.xz)),length(dFdy(wp.xz)));
  float resolved=1.0-smoothstep(.025,.12,footprint);
  vec3 V=normalize(cameraPosition-wp),N=normalize(worldNormal);
  vec3 H=normalize(uSandSun+V);
  float rim=1.0-clamp(dot(N,V),0.0,1.0);
  float glitter=pow(clamp(grain*1.2,0.0,1.0),2.2);
  float spec=pow(max(dot(N,H),0.0),24.0)*1.5+pow(rim,2.8)*1.5;
  vec3 c=base*(1.0+(grain-.5)*.12*fade);
  c+=vec3(1.0,.82,.55)*spec*glitter*fade*resolved*.12*uSandShimmer*uSandLight;
  c+=vec3(1.0,.72,.38)*pow(rim,4.5)*.025*uSandLight*fade;
  return mix(base,c,weight);
}
`;
