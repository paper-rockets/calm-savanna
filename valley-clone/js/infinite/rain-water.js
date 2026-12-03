import * as THREE from 'three';

// Stop rain streaks at ocean/lake surfaces. Lake masks use the same 32-direction
// shoreline curve as the terrain, rather than cutting every drop at one plane.
export function bindRainWater(rain, seaLevel) {
  const mat=rain.lines.material;
  const data=new Uint16Array(32*4),centers=Array.from({length:4},()=>new THREE.Vector4());
  const texture=new THREE.DataTexture(data,32,4,THREE.RedFormat,THREE.HalfFloatType);
  texture.minFilter=texture.magFilter=THREE.NearestFilter;texture.needsUpdate=true;
  Object.assign(mat.uniforms,{uRainSea:{value:seaLevel},uRainLakeCount:{value:0},uRainLakeCenters:{value:centers},tRainLakeShore:{value:texture}});
  mat.vertexShader='varying vec3 vRainWorld;\n'+mat.vertexShader.replace('vDistance=','vRainWorld=w;\n  vDistance=');
  mat.fragmentShader=`varying vec3 vRainWorld;
uniform float uRainSea,uRainLakeCount;
uniform vec4 uRainLakeCenters[4];
uniform sampler2D tRainLakeShore;
float rainShore(float direction,float row){
  float t=mod(direction*32.0/6.28318530718+32.0,32.0),j=floor(t),f=fract(t);
  float p0=texture2D(tRainLakeShore,vec2((mod(j+31.0,32.0)+0.5)/32.0,row)).r;
  float p1=texture2D(tRainLakeShore,vec2((j+0.5)/32.0,row)).r;
  float p2=texture2D(tRainLakeShore,vec2((mod(j+1.0,32.0)+0.5)/32.0,row)).r;
  float p3=texture2D(tRainLakeShore,vec2((mod(j+2.0,32.0)+0.5)/32.0,row)).r;
  return max(4.0,0.5*(2.0*p1+(p2-p0)*f+(2.0*p0-5.0*p1+4.0*p2-p3)*f*f+(3.0*p1-p0-3.0*p2+p3)*f*f*f));
}
`+mat.fragmentShader.replace('float fade=',`float level=uRainSea;
  for(int i=0;i<4;i++){
    if(float(i)>=uRainLakeCount)break;
    vec4 lake=uRainLakeCenters[i];vec2 delta=vRainWorld.xz-lake.xy;
    float d=length(delta);
    if(d<lake.w+25.0 && d<rainShore(atan(delta.y,delta.x),(float(i)+0.5)/4.0))level=max(level,lake.z);
  }
  if(vRainWorld.y<level+0.06)discard;
  float fade=`);
  mat.needsUpdate=true;
  let previousLand=null,key=null;
  return {
    update(camera,land){
      const x=camera.position.x,z=camera.position.z,next=`${Math.floor(x/128)},${Math.floor(z/128)}`;
      if(previousLand===land && key===next)return;
      previousLand=land;key=next;
      const nearby=[];
      if(land.cache?.getFeatures)for(let rz=Math.floor((z-650)/2048);rz<=Math.floor((z+650)/2048);rz++)for(let rx=Math.floor((x-650)/2048);rx<=Math.floor((x+650)/2048);rx++){
        for(const lk of land.cache.getFeatures(rx,rz).hydro.lakes)if(Math.hypot(lk.x-x,lk.z-z)<lk.r+300)nearby.push(lk);
      }
      nearby.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
      const lakes=nearby.slice(0,4);mat.uniforms.uRainLakeCount.value=lakes.length;
      data.fill(0);
      lakes.forEach((lk,i)=>{centers[i].set(lk.x,lk.z,lk.level,lk.r);for(let j=0;j<32;j++)data[i*32+j]=THREE.DataUtils.toHalfFloat(lk.shore?.[j]??lk.r)});
      texture.needsUpdate=true;
    },
    dispose(){texture.dispose();},
  };
}
