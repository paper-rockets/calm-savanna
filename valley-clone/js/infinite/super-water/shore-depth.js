import * as THREE from 'three';
// Keep the completed map until the next one arrives, without blocking the UI.
// opts: which uniforms to fill and the map size (default: the 4 km, 8 m seabed map for surf and the near coastline)
export function createShoreDepth(uniforms, level, { tex = 'tShore', rect = 'uShoreRect', n = 512, step = 8, onSample = null } = {}) {
  const worker=new Worker(new URL('./shore-worker.js',import.meta.url),{type:'module'});
  const texture=new THREE.DataTexture(new Uint16Array([0,0,0,0]),1,1,THREE.RGBAFormat,THREE.HalfFloatType);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true; uniforms[tex].value=texture;
  const flowTexture=tex==='tShoreDetail'?new THREE.DataTexture(new Uint16Array([0,0,0,0]),1,1,THREE.RGBAFormat,THREE.HalfFloatType):null;
  if(flowTexture){flowTexture.minFilter=flowTexture.magFilter=THREE.LinearFilter;flowTexture.needsUpdate=true;uniforms.tShoreFlow.value=flowTexture;}
  let currentLand=null, busy=false, version=0, readyX=Infinity, readyZ=Infinity;
  worker.onmessage=({data:m})=>{
    busy=false;
    if(m.version!==version)return;
    texture.dispose();texture.image={data:m.bytes,width:m.n,height:m.n};texture.needsUpdate=true;
    if(flowTexture&&m.flow){flowTexture.dispose();flowTexture.image={data:m.flow,width:m.n,height:m.n};flowTexture.needsUpdate=true;}
    uniforms[rect].value.set(m.x,m.z,1/(m.n*m.step),1/(m.n*m.step));
    readyX=m.x;readyZ=m.z;
    onSample?.(m);
  };
  return {
    update(camera,land) {
      if(land!==currentLand) {
        currentLand=land;version++;readyX=readyZ=Infinity;
        uniforms[rect].value.set(0,0,0,0);
        onSample?.({segments:new Float32Array(0)});
        worker.postMessage({type:'init',seed:land.seed,mode:land.mode,continentData:land.t0||null,tune:land.use?.tune||null});
      }
      // Cover the streamed terrain, so an aerial view sees surf along the visible coast,
      // rather than one small illuminated pad underneath the camera.
      const snap=step*32,half=n*step/2;
      const x=Math.floor(camera.position.x/snap)*snap-half,z=Math.floor(camera.position.z/snap)*snap-half;
      if(busy || (Math.abs(x-readyX)<snap && Math.abs(z-readyZ)<snap))return;
      busy=true;worker.postMessage({type:'sample',x,z,n,step,level,version});
    },
    dispose(){worker.terminate();texture.dispose();flowTexture?.dispose();}
  };
}
