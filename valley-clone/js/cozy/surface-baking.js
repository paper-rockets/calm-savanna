// Component-aware orthographic baking from the exact high-quality primitive log.
// Only explicitly marked surface decorations are replaced. Eaves, ridge caps,
// window surrounds, quoins, structural timber and all glass remain geometry.
import * as THREE from 'three';

const ROLES = new Set(['roofTile', 'edgeTile', 'veneer', 'shutterSlat', 'pavingInterior', 'trimStack', 'shutterRelief', 'shutterHardware', 'windowFrameRelief']);
const PAD = 4, DENSITY = 100;
const point = new THREE.Vector3(), normal = new THREE.Vector3(), color = new THREE.Color();

function frame(entry) {
  const m = new THREE.Matrix4().fromArray(entry.m), top = ['roofTile', 'edgeTile', 'pavingInterior'].includes(entry.role);
  const u = new THREE.Vector3().setFromMatrixColumn(m, 0).normalize();
  const v = new THREE.Vector3().setFromMatrixColumn(m, top ? 2 : 1).normalize();
  if (top) v.negate();
  const n = u.clone().cross(v).normalize();
  return {u, v, n};
}

function sourceTriangles(entry, f) {
  const m = new THREE.Matrix4().fromArray(entry.m), nm = new THREE.Matrix3().getNormalMatrix(m), result = [];
  for (let i = 0; i < entry.pr.p.length; i += 9) {
    const p = [], n = [];
    for (let j = 0; j < 3; j++) {
      point.fromArray(entry.pr.p, i + j * 3).applyMatrix4(m);
      normal.fromArray(entry.pr.n, i + j * 3).applyMatrix3(nm).normalize();
      p.push([point.dot(f.u), point.dot(f.v), point.dot(f.n)]);
      n.push([normal.dot(f.u), normal.dot(f.v), normal.dot(f.n)]);
    }
    // Back faces contribute neither pigment nor the relief normal.
    if (n[0][2] + n[1][2] + n[2][2] <= 0.025) continue;
    result.push({p, n, color:[entry.r, entry.g, entry.b]});
  }
  return result;
}

function bake(g) {
  const spanX = Math.max(.02,g.x1-g.x0), spanY = Math.max(.02,g.y1-g.y0);
  const w = Math.min(1024,Math.max(32,Math.ceil(spanX*DENSITY)+PAD*2));
  const h = Math.min(1024,Math.max(32,Math.ceil(spanY*DENSITY)+PAD*2));
  const rgba = new Uint8ClampedArray(w*h*4), normals = new Uint8ClampedArray(w*h*4), depth = new Float32Array(w*h);
  depth.fill(-Infinity);
  for(const t of g.triangles){
    const p=t.p.map(p=>[PAD+(p[0]-g.x0)/spanX*(w-PAD*2-1),h-1-PAD-(p[1]-g.y0)/spanY*(h-PAD*2-1),p[2]]);
    const [a,b,c]=p,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if(Math.abs(den)<1e-8)continue;
    const x0=Math.max(PAD,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-PAD-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const y0=Math.max(PAD,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-PAD-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    color.setRGB(...t.color).convertLinearToSRGB();const rgb=[color.r*255,color.g*255,color.b*255];
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const wa=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den;
      const wb=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den,wc=1-wa-wb;
      if(Math.min(wa,wb,wc)<-.001)continue;
      const d=a[2]*wa+b[2]*wb+c[2]*wc,index=y*w+x;if(d<depth[index])continue;
      depth[index]=d;const k=index*4,nn=[0,0,0];
      for(let axis=0;axis<3;axis++)nn[axis]=t.n[0][axis]*wa+t.n[1][axis]*wb+t.n[2][axis]*wc;
      const length=Math.hypot(...nn)||1;
      for(let axis=0;axis<3;axis++){rgba[k+axis]=rgb[axis];normals[k+axis]=(nn[axis]/length*.5+.5)*255;}
      rgba[k+3]=normals[k+3]=255;
    }
  }
  // Small cavities in the actual source depth supply nondirectional occlusion.
  // Dynamic scene lighting/shadows still shade the retained relief geometry.
  if(['roofTile','edgeTile','trimStack'].includes(g.role)){
    const stepX=spanX/(w-PAD*2),stepY=spanY/(h-PAD*2);
    for(let y=PAD;y<h-PAD;y++)for(let x=PAD;x<w-PAD;x++){
      const q=y*w+x;if(!rgba[q*4+3])continue;let occlusion=0;
      for(const distance of [2,4])for(const [dx,dy] of [[distance,0],[-distance,0],[0,distance],[0,-distance]]){
        const nx=x+dx,ny=y+dy;if(nx<0||nx>=w||ny<0||ny>=h)continue;const other=depth[ny*w+nx];if(!Number.isFinite(other))continue;
        occlusion=Math.max(occlusion,(other-depth[q]-Math.hypot(dx*stepX,dy*stepY)*.55)*5);
      }
      const factor=1-Math.min(.12,Math.max(0,occlusion));for(let c=0;c<3;c++)rgba[q*4+c]*=factor;
    }
  }
  // RGB gutters prevent dark filtering edges; alpha keeps every original gap.
  let filled=Uint8Array.from(depth,d=>Number.isFinite(d)?1:0);
  for(let pass=0;pass<PAD;pass++){const next=filled.slice();for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const q=y*w+x,i=q*4;if(filled[q])continue;
    for(const d of [-w,w,-1,1])if(filled[q+d]){for(let k=0;k<3;k++){rgba[i+k]=rgba[i+d*4+k];normals[i+k]=normals[i+d*4+k];}next[q]=1;break;}
  }filled=next;}
  return {w,h,rgba,normals};
}

function atlas(groups) {
  const width=2048,placements=[];let x=0,y=0,row=0;
  for(const g of groups){const t=g.image;if(x+t.w>width){x=0;y+=row;row=0;}placements.push({x,y});x+=t.w;row=Math.max(row,t.h);}
  const height=Math.max(32,y+row);
  const make=()=>{const c=document.createElement('canvas');c.width=width;c.height=height;return c;};
  const c=make(),n=make(),ctx=c.getContext('2d'),nctx=n.getContext('2d');
  groups.forEach((g,i)=>{const t=g.image,o=placements[i];ctx.putImageData(new ImageData(t.rgba,t.w,t.h),o.x,o.y);nctx.putImageData(new ImageData(t.normals,t.w,t.h),o.x,o.y);});
  const map=new THREE.CanvasTexture(c),normalMap=new THREE.CanvasTexture(n);
  map.colorSpace=THREE.SRGBColorSpace;normalMap.colorSpace=THREE.NoColorSpace;
  map.anisotropy=normalMap.anisotropy=8;
  map.name='source-baked-pigment';normalMap.name='source-baked-relief';
  return {map,normalMap,width,height,uv:(i)=>{const o=placements[i],t=groups[i].image;return [(o.x+PAD)/width,1-(o.y+t.h-PAD)/height,(o.x+t.w-PAD)/width,1-(o.y+PAD)/height];}};
}

export function bakeSurfaces(log,materials){
  const byKey=new Map(),consumedEntries=new Set();let run=0,previousRole,trimCount=0;
  for(let i=0;i<log.length;i++){
    const e=log[i];if(e.role!==previousRole){run++;trimCount=0;}previousRole=e.role;
    if(!e.pr||!e.m||!ROLES.has(e.role))continue;
    const f=frame(e),center=new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(e.m));
    const localGroup=e.role==='trimStack'?Math.floor(trimCount++/3):0;
    const key=['shutterSlat','shutterRelief','shutterHardware','windowFrameRelief','trimStack'].includes(e.role)?`${e.bucket}/${e.surface}/${e.role}/${run}/${localGroup}`:
      `${e.bucket}/${e.surface}/${e.role}/${f.n.toArray().map(v=>Math.round(v*24)).join(',')}/${Math.round(center.dot(f.n)*25)}`;
    let g=byKey.get(key);
    if(!g){g={...f,bucket:e.bucket,surface:e.surface||({stone:1,wood:3,tile:6,slate:6}[e.bucket]||0),role:e.role,triangles:[],entries:[],indices:[],planes:[],x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,minDepth:Infinity};byKey.set(key,g);}
    const tris=sourceTriangles(e,g);if(!tris.length)continue;
    let max=-Infinity;
    for(const t of tris)for(const p of t.p){g.x0=Math.min(g.x0,p[0]);g.x1=Math.max(g.x1,p[0]);g.y0=Math.min(g.y0,p[1]);g.y1=Math.max(g.y1,p[1]);max=Math.max(max,p[2]);}
    for(let j=0;j<e.pr.p.length;j+=3){point.fromArray(e.pr.p,j).applyMatrix4(new THREE.Matrix4().fromArray(e.m));g.minDepth=Math.min(g.minDepth,point.dot(g.n));}
    g.triangles.push(...tris);g.entries.push(e);g.indices.push(i);g.planes.push(max);
  }
  const groups=[...byKey.values()].filter(g=>g.indices.length>0),byBucket=new Map(),root=new THREE.Group(),owned=[];
  for(const g of groups){g.image=bake(g);g.planes.sort((a,b)=>a-b);g.plane=g.planes[Math.floor(g.planes.length/2)]-(g.role==='roofTile'?.036:0);for(const i of g.indices)consumedEntries.add(i);let list=byBucket.get(g.bucket);if(!list)byBucket.set(g.bucket,list=[]);list.push(g);}
  const stats={groups:groups.length,components:consumedEntries.size,triangles:0,roles:{},atlases:[]};
  for(const g of groups)stats.roles[g.role]=(stats.roles[g.role]||0)+g.indices.length;
  for(const [bucket,list] of byBucket){
    const a=atlas(list),p=[],n=[],uv=[],surface=[],index=[];
    list.forEach((g,i)=>{
      const [u0,v0,u1,v1]=a.uv(i);
      const put=(world,normal=g.n)=>{const first=p.length/3;p.push(...world.toArray());n.push(...normal.toArray());surface.push(g.surface);
        uv.push(u0+(world.dot(g.u)-g.x0)/(g.x1-g.x0)*(u1-u0),v0+(world.dot(g.v)-g.y0)/(g.y1-g.y0)*(v1-v0));return first;};
      const quad=(corners,n=g.n)=>{const first=p.length/3;for(const q of corners)put(q,n);index.push(first,first+1,first+2,first,first+2,first+3);};
      const world=(x,y,z=g.plane)=>g.u.clone().multiplyScalar(x).addScaledVector(g.v,y).addScaledVector(g.n,z);
      if(['roofTile','edgeTile'].includes(g.role)){
        // Two curved spans per pan retain actual raised cross-sections and row
        // overlap, so sheets never turn the terracotta roof into flat patchwork.
        for(const e of g.entries){const m=new THREE.Matrix4().fromArray(e.m);
          const q=(x,t)=>new THREE.Vector3((x-.5)*(.95+.05*t),.07*Math.sin(x*Math.PI)+.018*t*t,t-.5).applyMatrix4(m);
          for(let x=0;x<2;x++)quad([q(x/2,0),q(x/2,1),q((x+1)/2,1),q((x+1)/2,0)]);
          const lower=q(.5,1).dot(g.v);
          if(g.role==='edgeTile'&&lower<g.y0+.055){
            // The bottom lip carries the scalloped eave and casts a real shadow.
            for(let x=0;x<2;x++){const a=q(x/2,1),b=q((x+1)/2,1),c=new THREE.Vector3(((x+1)/2-.5),-.024,.5).applyMatrix4(m),d=new THREE.Vector3((x/2-.5),-.024,.5).applyMatrix4(m);quad([a,b,c,d]);}
          }
        }
      }else{
        quad([[g.x0,g.y0],[g.x1,g.y0],[g.x1,g.y1],[g.x0,g.y1]].map(([x,y])=>world(x,y)));
        if(g.role==='trimStack'){
          // A connected stone jamb keeps its full side thickness. Pigment and
          // normal grooves come from every one of the original three blocks.
          for(const [x0,y0,x1,y1] of [[g.x0,g.y0,g.x0,g.y1],[g.x1,g.y1,g.x1,g.y0],[g.x1,g.y0,g.x0,g.y0],[g.x0,g.y1,g.x1,g.y1]]){
            const q=[world(x0,y0,g.minDepth),world(x1,y1,g.minDepth),world(x1,y1),world(x0,y0)];
            const nn=q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize();
            // Sample the front's midline for side pigment without alpha gaps.
            const first=p.length/3;for(const v of q){p.push(...v.toArray());n.push(...nn.toArray());surface.push(g.surface);uv.push((u0+u1)/2,(v0+v1)/2);}index.push(first,first+1,first+2,first,first+2,first+3);
          }
        }
      }
    });
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('surfaceId',new THREE.Float32BufferAttribute(surface,1));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(1),3));geometry.setAttribute('texId',new THREE.Float32BufferAttribute(new Float32Array(p.length/3),1));geometry.setIndex(index);geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const material=materials[bucket].clone();material.onBeforeCompile=materials[bucket].onBeforeCompile;material.customProgramCacheKey=materials[bucket].customProgramCacheKey;
    material.map=a.map;material.normalMap=a.normalMap;const roof=['tile','slate'].includes(bucket);material.normalScale=new THREE.Vector2(roof?.58:1,roof?.58:1);material.alphaTest=roof?.12:.45;material.side=THREE.DoubleSide;material.needsUpdate=true;
    const mesh=new THREE.Mesh(geometry,material);mesh.name=`baked-${bucket}`;mesh.castShadow=mesh.receiveShadow=true;stats.triangles+=index.length/3;
    mesh.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:a.map,alphaTest:material.alphaTest,side:THREE.DoubleSide});mesh.customDistanceMaterial=new THREE.MeshDistanceMaterial({map:a.map,alphaTest:material.alphaTest,side:THREE.DoubleSide});root.add(mesh);owned.push({geometry,material,map:a.map,normalMap:a.normalMap,depth:mesh.customDepthMaterial,distance:mesh.customDistanceMaterial});stats.atlases.push({bucket,width:a.width,height:a.height});
  }
  root.name='source-baked-surfaces';
  return {group:root,consumedEntries,stats,dispose(){for(const o of owned)for(const item of Object.values(o))item.dispose();}};
}
