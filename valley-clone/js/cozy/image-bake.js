// Bake individual shell planes so roofs cannot project onto steps or lower walls.
import * as THREE from 'three';
export const IMAGE_TILE=384;
function groupsFor(geometry){
 const a=geometry.attributes.position,n=geometry.attributes.normal,groups=new Map();
 for(let i=0;i<a.count;i+=3){const normal=new THREE.Vector3().fromBufferAttribute(n,i),p=new THREE.Vector3().fromBufferAttribute(a,i),d=normal.dot(p),bucket=geometry.userData.faceBuckets[i/3],key=[...normal.toArray().map(x=>x.toFixed(3)),d.toFixed(2),bucket].join('/');
  let g=groups.get(key);if(!g){const ref=Math.abs(normal.y)>.95?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0),u=ref.cross(normal).normalize(),v=normal.clone().cross(u).normalize();g={normal,d,u,v,bucket,indices:[],min:new THREE.Vector2(Infinity,Infinity),max:new THREE.Vector2(-Infinity,-Infinity)};groups.set(key,g);}
  for(let j=0;j<3;j++){p.fromBufferAttribute(a,i+j);g.indices.push(i+j);const q=new THREE.Vector2(p.dot(g.u),p.dot(g.v));g.min.min(q);g.max.max(q);}
 }
 return [...groups.values()];
}
function pack(groups){
 const layout=scale=>{let x=0,y=0,row=0;const out=[];for(const g of groups){const width=Math.min(IMAGE_TILE,Math.max(6,Math.ceil((g.max.x-g.min.x)*scale)+4)),height=Math.min(IMAGE_TILE,Math.max(6,Math.ceil((g.max.y-g.min.y)*scale)+4));if(x+width>IMAGE_TILE){x=0;y+=row;row=0;}if(y+height>IMAGE_TILE)return null;out.push({g,x,y,width,height});x+=width;row=Math.max(row,height);}return out;};
 groups.sort((a,b)=>(b.max.y-b.min.y)-(a.max.y-a.min.y));let lo=0,hi=100,chosen=layout(0);if(!chosen)throw Error('Too many texture islands for an image shell');for(let i=0;i<16;i++){const mid=(lo+hi)/2,r=layout(mid);if(r){lo=mid;chosen=r;}else hi=mid;}return {rects:chosen,pixelsPerMetre:lo};
}
function cameraFor(g,high){
 const x=(g.min.x+g.max.x)/2,y=(g.min.y+g.max.y)/2,center=g.u.clone().multiplyScalar(x).addScaledVector(g.v,y).addScaledVector(g.normal,g.d),radius=high.bounds.getSize(new THREE.Vector3()).length()+5;
 const halfW=Math.max(.005,(g.max.x-g.min.x)/2),halfH=Math.max(.005,(g.max.y-g.min.y)/2),camera=new THREE.OrthographicCamera(-halfW,halfW,halfH,-halfH,.01,radius*3);camera.up.copy(g.v);camera.position.copy(center).addScaledVector(g.normal,radius);camera.lookAt(center);camera.updateMatrixWorld();return camera;
}
function gutters(ctx,image,x,y,w,h){
 ctx.drawImage(image,x+2,y+2);ctx.drawImage(image,0,0,w,1,x+2,y,w,2);ctx.drawImage(image,0,h-1,w,1,x+2,y+h+2,w,2);ctx.drawImage(image,0,0,1,h,x,y+2,2,h);ctx.drawImage(image,w-1,0,1,h,x+w+2,y+2,2,h);
 for(const dx of [0,1])for(const dy of [0,1])ctx.drawImage(image,dx*(w-1),dy*(h-1),1,1,x+dx*(w+2),y+dy*(h+2),2,2);
}
export function bakeShell(high,geometry,renderer,cache,slot){
 const {rects,pixelsPerMetre}=pack(groupsFor(geometry)),scene=new THREE.Scene();scene.background=new THREE.Color('#c8bfa9');const clone=high.group.clone(true);scene.add(clone);
 scene.add(new THREE.HemisphereLight('#d7e8f0','#dbba8c',1.65));const sun=new THREE.DirectionalLight('#fff0d5',2.85);sun.position.set(-8,14,9);scene.add(sun);const fill=new THREE.DirectionalLight('#dceaf2',.38);fill.position.set(5,6,-7);scene.add(fill);
 const target=new THREE.WebGLRenderTarget(16,16,{samples:4});target.texture.colorSpace=THREE.SRGBColorSpace;
 const old={target:renderer.getRenderTarget(),viewport:renderer.getViewport(new THREE.Vector4()),scissor:renderer.getScissor(new THREE.Vector4()),test:renderer.getScissorTest(),shadows:renderer.shadowMap.enabled,autoClear:renderer.autoClear,planes:renderer.clippingPlanes,local:renderer.localClippingEnabled};
 const image=document.createElement('canvas'),ctx=image.getContext('2d'),uv=new Float32Array(geometry.attributes.position.count*2),baseX=(slot%cache.columns)*IMAGE_TILE,baseY=Math.floor(slot/cache.columns)*IMAGE_TILE,size=cache.canvas.width,p=new THREE.Vector3();
 cache.ctx.fillStyle='#c8bfa9';cache.ctx.fillRect(baseX,baseY,IMAGE_TILE,IMAGE_TILE);
 try{
  renderer.shadowMap.enabled=false;renderer.autoClear=true;renderer.setScissorTest(false);renderer.localClippingEnabled=false;
  for(const r of rects){const {g}=r,w=r.width-4,h=r.height-4;image.width=w;image.height=h;const data=ctx.createImageData(w,h),pixels=new Uint8Array(w*h*4);target.setSize(w,h);
   const horizontal=Math.abs(g.normal.y)>.98,roof=g.bucket===1||(g.bucket===2&&g.normal.y>.15&&g.normal.y<.98),front=roof?.8:g.bucket===3?.8:horizontal?.09:.3,back=roof?.8:g.bucket===3?.8:horizontal?.09:.2;
   for(const mesh of clone.children)mesh.visible=!roof||['tile','slate','wood','cloth','metal'].includes(mesh.name);
   renderer.clippingPlanes=[new THREE.Plane(g.normal.clone().negate(),g.d+front),new THREE.Plane(g.normal.clone(),-g.d+back)];
   renderer.setRenderTarget(target);renderer.setViewport(0,0,w,h);renderer.render(scene,cameraFor(g,high));renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
   for(let y=0;y<h;y++)data.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);ctx.putImageData(data,0,0);gutters(cache.ctx,image,baseX+r.x,baseY+r.y,w,h);
   for(const i of g.indices){p.fromBufferAttribute(geometry.attributes.position,i);const u=(p.dot(g.u)-g.min.x)/Math.max(.00001,g.max.x-g.min.x),v=(p.dot(g.v)-g.min.y)/Math.max(.00001,g.max.y-g.min.y);uv[i*2]=(baseX+r.x+2+u*w)/size;uv[i*2+1]=1-(baseY+r.y+2+(1-v)*h)/size;}
  }
  cache.texture.needsUpdate=true;geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));geometry.userData.textureIslands=rects.length;geometry.userData.pixelsPerMetre=pixelsPerMetre;return geometry;
 }finally{target.dispose();renderer.clippingPlanes=old.planes;renderer.localClippingEnabled=old.local;renderer.setRenderTarget(old.target);renderer.setViewport(old.viewport);renderer.setScissor(old.scissor);renderer.setScissorTest(old.test);renderer.shadowMap.enabled=old.shadows;renderer.autoClear=old.autoClear;}
}
