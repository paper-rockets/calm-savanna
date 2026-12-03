// Join dense structural stone courses into one closed shell before decimation.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
export function masonryShell(parts){
 const loose=parts.filter(d=>d.pts&&d.e.bucket==='stone');if(loose.length<96)return null;
 const parent=loose.map((_,i)=>i),root=i=>parent[i]===i?i:(parent[i]=root(parent[i])),vertexOwner=new Map(),keys=loose.map(d=>d.pts.map(p=>p.toArray().map(x=>x.toFixed(5)).join('/')));
 keys.forEach((points,i)=>points.forEach(key=>{if(vertexOwner.has(key))parent[root(i)]=root(vertexOwner.get(key));else vertexOwner.set(key,i);}));
 const components=new Map();loose.forEach((d,i)=>{const r=root(i);if(!components.has(r))components.set(r,[]);components.get(r).push(i);});
 const closed=[];for(const ids of components.values()){const edges=new Map();for(const i of ids)for(let k=0;k<3;k++){const key=[keys[i][k],keys[i][(k+1)%3]].sort().join('|');edges.set(key,(edges.get(key)||0)+1);}if(edges.size&&[...edges.values()].every(n=>n===2))closed.push(ids);}
 if(closed.length<48)return null;
 const blocks=closed.flat().map(i=>loose[i]),bounds=new THREE.Box3();blocks.forEach(d=>d.pts.forEach(p=>bounds.expandByPoint(p)));
 const step=.3,min=bounds.min.clone().multiplyScalar(1/step).floor().multiplyScalar(step),size=bounds.max.clone().sub(min).multiplyScalar(1/step).ceil().toArray(),[nx,ny,nz]=size,filled=new Uint8Array(nx*ny*nz),id=(x,y,z)=>(z*ny+y)*nx+x;
 const triangles=blocks.map(d=>{const [a,b,c]=d.pts,den=(b.y-c.y)*(a.z-c.z)+(c.z-b.z)*(a.y-c.y),normal=b.clone().sub(a).cross(c.clone().sub(a));return {a,b,c,den,sign:normal.x<0?1:-1,minY:Math.min(a.y,b.y,c.y),maxY:Math.max(a.y,b.y,c.y),minZ:Math.min(a.z,b.z,c.z),maxZ:Math.max(a.z,b.z,c.z)};}).filter(t=>Math.abs(t.den)>1e-8);
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(const offset of [-.075,0,.075]){
  const yy=min.y+(y+.5)*step+offset,zz=min.z+(z+.5)*step+.00031,events=[];
  for(const t of triangles){if(yy<t.minY||yy>t.maxY||zz<t.minZ||zz>t.maxZ)continue;const u=((t.b.y-t.c.y)*(zz-t.c.z)+(t.c.z-t.b.z)*(yy-t.c.y))/t.den,v=((t.c.y-t.a.y)*(zz-t.c.z)+(t.a.z-t.c.z)*(yy-t.c.y))/t.den;if(u<-.00001||v<-.00001||u+v>1.00001)continue;events.push({x:u*t.a.x+v*t.b.x+(1-u-v)*t.c.x,sign:t.sign});}
  events.sort((a,b)=>a.x-b.x);let winding=0,start;
  for(const e of events){const before=winding;winding+=e.sign;if(before===0&&winding!==0)start=e.x;if(before!==0&&winding===0){const lo=Math.max(0,Math.floor((start-min.x-.055)/step)),hi=Math.min(nx,Math.ceil((e.x-min.x+.055)/step));for(let x=lo;x<hi;x++)filled[id(x,y,z)]=1;}}
 }
 const occupied=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<nx&&y<ny&&z<nz&&filled[id(x,y,z)],p=[],n=[];
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const u=(axis+1)%3,v=(axis+2)%3,nu=size[u],nv=size[v];
  for(let layer=0;layer<size[axis];layer++){
   const mask=new Uint8Array(nu*nv);for(let b=0;b<nv;b++)for(let a=0;a<nu;a++){const c=[0,0,0];c[axis]=layer;c[u]=a;c[v]=b;const other=c.slice();other[axis]+=sign;if(occupied(...c)&&!occupied(...other))mask[b*nu+a]=1;}
   for(let b=0;b<nv;b++)for(let a=0;a<nu;a++)if(mask[b*nu+a]){
    let w=1,h=1;while(a+w<nu&&mask[b*nu+a+w])w++;outer:while(b+h<nv){for(let k=0;k<w;k++)if(!mask[(b+h)*nu+a+k])break outer;h++;}
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[(b+y)*nu+a+x]=0;
    const corners=[[a,b],[a+w,b],[a+w,b+h],[a,b+h]].map(q=>{const c=[0,0,0];c[axis]=layer+(sign>0?1:0);c[u]=q[0];c[v]=q[1];return new THREE.Vector3(...c).multiplyScalar(step).add(min);});
    if(sign<0)corners.reverse();const normal=[0,0,0];normal[axis]=sign;for(const i of [0,1,2,0,2,3]){p.push(...corners[i].toArray());n.push(...normal);}
   }
  }
 }
 return {parts:new Set(blocks),pr:{p,n},blocks:closed.length,step};
}
