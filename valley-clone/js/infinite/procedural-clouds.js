import * as THREE from 'three';
import { AERIAL_NOISE } from './aerial-look.js';
import { CLOUD_SHADOW, stampCloudShadows } from '../cloud-shadow.js';
import { qualityFor } from './quality.js';

// The plane, ocean reflection and CPU shadow atlas use the same density field.
export const CLOUD_LOOK = {
  tCloudNoise:AERIAL_NOISE, uCloudParams:{value:new THREE.Vector4(1000,8000,.3,3)},
  uCloudShift:{value:new THREE.Vector2()},uCloudColor:{value:new THREE.Color('white')},
};
export const CLOUD_DENSITY_GLSL=`
uniform sampler2D tCloudNoise;
uniform vec4 uCloudParams;
uniform vec2 uCloudShift;
uniform vec3 uCloudColor;
float vgCloudDensity(vec2 wp){
  vec2 q=(wp+uCloudShift)/uCloudParams.y;
  float n=texture2D(tCloudNoise,q).g*0.7+texture2D(tCloudNoise,q*1.73+0.31).r*0.3;
  if(uCloudParams.w>2.5)n=n*0.88+texture2D(tCloudNoise,q*3.1+0.67).r*0.12;
  if(uCloudParams.w>3.5)n=n*0.94+texture2D(tCloudNoise,q*6.2+0.13).r*0.06;
  float threshold=0.67-uCloudParams.z*0.4;
  return smoothstep(threshold,threshold+0.14,n)*step(0.001,uCloudParams.z);
}
vec4 vgCloudRay(vec3 origin,vec3 direction){
  if(abs(direction.y)<0.0001)return vec4(0.0);
  float distance=(uCloudParams.x-origin.y)/direction.y;
  if(distance<=0.0)return vec4(0.0);
  vec2 wp=origin.xz+direction.xz*distance;
  float cover=vgCloudDensity(wp)*(1.0-smoothstep(9000.0,24000.0,length(wp-origin.xz)));
  return vec4(uCloudColor,cover*0.92);
}
`;

const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const noiseImage=AERIAL_NOISE.value.image,noiseBytes=noiseImage.data,noiseSize=noiseImage.width;
function noiseAt(u,v,channel){
  const n=noiseSize,xx=((u%1+1)%1)*n-.5,yy=((v%1+1)%1)*n-.5,i=Math.floor(xx),j=Math.floor(yy),fx=xx-i,fy=yy-j;
  const a=(i+n)%n,b=(i+1+n)%n,row0=((j+n)%n)*n,row1=((j+1+n)%n)*n;
  return ((noiseBytes[(row0+a)*4+channel]*(1-fx)+noiseBytes[(row0+b)*4+channel]*fx)*(1-fy)+(noiseBytes[(row1+a)*4+channel]*(1-fx)+noiseBytes[(row1+b)*4+channel]*fx)*fy)/255;
}
export class ProceduralClouds {
  constructor(scene){
    this.scene=scene;this.quality=qualityFor('balanced');this.speed=12;this.dirty=true;
    const material=new THREE.ShaderMaterial({uniforms:CLOUD_LOOK,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false,
      vertexShader:`varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.0);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`varying vec3 vWorld;${CLOUD_DENSITY_GLSL}
        void main(){
          float density=vgCloudDensity(vWorld.xz);
          float fade=1.0-smoothstep(9000.0,24000.0,length(vWorld.xz-cameraPosition.xz));
          float alpha=density*fade*0.92;
          if(alpha<0.003)discard;
          vec3 color=uCloudColor*mix(0.72,1.0,smoothstep(0.25,0.9,density));
          color*=cameraPosition.y>uCloudParams.x?1.0:0.86;
          gl_FragColor=vec4(color,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    this.mesh=new THREE.Mesh(new THREE.PlaneGeometry(60000,60000).rotateX(-Math.PI/2),material);
    this.mesh.name='procedural_cloud_layer';this.mesh.renderOrder=3;this.mesh.frustumCulled=false;scene.add(this.mesh);
    this.originalShadow=CLOUD_SHADOW.uCloudMap.value;this.setQuality('balanced');
  }
  setQuality(mode){
    this.quality=qualityFor(mode);CLOUD_LOOK.uCloudParams.value.w=this.quality.cloudDetail;this.sizeShadowMap();
  }
  sizeShadowMap(){
    // Valley: 512 across 16 km (31 m a dot): at 128 the crisp shadow edges showed as big steps on the grass (owner 2026-11-15
    // 'grass feels pixelated'). Elsewhere the flat cloud layer's noise fills every dot, so it keeps the quality size.
    const n=this.valleyShadows?512:this.quality.cloudShadowN;
    if(this.shadowTexture?.image.width===n)return;
    this.shadowTexture?.dispose();this.shadowPixels=new Uint8Array(n*n);
    this.shadowTexture=new THREE.DataTexture(this.shadowPixels,n,n,THREE.RedFormat,THREE.UnsignedByteType);
    this.shadowTexture.minFilter=this.shadowTexture.magFilter=THREE.LinearFilter;this.shadowTexture.needsUpdate=true;this.dirty=true;
  }
  configure(cover,size,speed){
    const p=CLOUD_LOOK.uCloudParams.value;
    if(p.z!==cover||p.y!==8000*size)this.dirty=true;
    p.z=cover;p.y=8000*size;this.speed=speed;
  }
  setValleyShadows(enabled){
    if(this.valleyShadows===enabled)return;
    this.valleyShadows=enabled;this.dirty=true;if(this.quality)this.sizeShadowMap();
  }
  setColor(color){CLOUD_LOOK.uCloudColor.value.set(color);}
  hide(){this.mesh.visible=false;CLOUD_SHADOW.uCloudMap.value=this.originalShadow;CLOUD_SHADOW.uCloudN.value=0;}
  density(x,z,width){
    const p=CLOUD_LOOK.uCloudParams.value,shift=CLOUD_LOOK.uCloudShift.value,qx=(x+shift.x)/p.y,qz=(z+shift.y)/p.y;
    let noise=noiseAt(qx,qz,1)*.7+noiseAt(qx*1.73+.31,qz*1.73+.31,0)*.3;
    if(p.w>2.5)noise=noise*.88+noiseAt(qx*3.1+.67,qz*3.1+.67,0)*.12;
    if(p.w>3.5)noise=noise*.94+noiseAt(qx*6.2+.13,qz*6.2+.13,0)*.06;
    const threshold=.67-p.z*.4;
    return p.z>.001?smooth(threshold,threshold+width,noise):0;
  }
  update(dt,camera,sunDir){
    const p=CLOUD_LOOK.uCloudParams.value;
    this.mesh.visible=p.z>.001;
    this.mesh.position.set(Math.round(camera.position.x/512)*512,p.x,Math.round(camera.position.z/512)*512);
    CLOUD_LOOK.uCloudShift.value.x+=this.speed*dt;CLOUD_LOOK.uCloudShift.value.y+=this.speed*dt*.22;
    // this.extraShadows(sunDir): ground ellipses of the big 3D clouds (cloud-footprints.js), drawn into the same map
    const sunUp=sunDir&&sunDir.y>(this.minSunY??.12),shade=sunUp;   // minSunY: lower on Savanna 2, where the shadows fade out instead (savanna-grass.js)   // always while the sun is up: the painted clouds build late, and a first empty list must not switch the ground shade off for good (owner 2026-11-15: no cloud shadows)
    CLOUD_SHADOW.uCloudMap.value=this.shadowTexture;CLOUD_SHADOW.uCloudN.value=shade?1:0;
    this.shadowTime=(this.shadowTime||0)+dt;
    if(!shade)return;
    const cx=camera.position.x,cz=camera.position.z;
    // Between two redraws (every half second) the shadows slide with the clouds' own wind, so they glide over the ground
    // instead of standing still and hopping (owner 2026-11-21 "cloud shadows must move"). this.shadowDrift() = how far
    // the wind has carried the 3D clouds (main.js); only when the map holds just their footprints (no flat cloud layer,
    // which drifts at its own speed).
    const drift=!this.mesh.visible&&this.shadowDrift?this.shadowDrift():null;
    if(!this.dirty&&this.shadowTime<.5&&Math.hypot(cx-(this.shadowX??Infinity),cz-(this.shadowZ??Infinity))<128){
      if(drift&&this.stamp)CLOUD_SHADOW.uCloudRect.value.set(this.stamp.x0+drift.x-this.stamp.wx,this.stamp.z0+drift.z-this.stamp.wz,1/this.stamp.span,1/this.stamp.span);
      return;
    }
    const span=16000,n=   // was 9000: cloud shadows stopped 4.5 km away, so a view across the valley had none (owner 2026-11-15)
this.shadowTexture.image.width,x0=Math.floor((cx-span/2)/64)*64,z0=Math.floor((cz-span/2)/64)*64;
    // Ground point -> cloud along the light direction (same projection as puffy clouds).
    const dx=sunDir.x*(p.x-20)/sunDir.y,dz=sunDir.z*(p.x-20)/sunDir.y;
    if(this.mesh.visible){
      const step=span/n, width=this.valleyShadows?.21:.14;
      for(let j=0;j<n;j++)for(let i=0;i<n;i++)this.shadowPixels[j*n+i]=Math.round(255*this.density(x0+(i+.5)*step+dx,z0+(j+.5)*step+dz,width));
    }
    else this.shadowPixels.fill(0);
    const extra=this.extraShadows?this.extraShadows(sunDir):[];this.extraN=extra.length;
    stampCloudShadows(this.shadowPixels,n,x0,z0,span,extra,this.valleyShadows?.86:.45,.95);
    CLOUD_SHADOW.uCloudRect.value.set(x0,z0,1/span,1/span);this.shadowTexture.needsUpdate=true;
    this.stamp=drift?{x0,z0,span,wx:drift.x,wz:drift.z}:null;
    this.shadowTime=0;this.shadowX=cx;this.shadowZ=cz;this.dirty=false;
  }
  dispose(){this.hide();this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.shadowTexture.dispose();}
}
