// Join adjacent thin masonry parts into an extruded wall with real openings.
import * as T from 'three';
function simplify(loop,tolerance){
 const b=new T.Box2().setFromPoints(loop),extreme=p=>p.x===b.min.x||p.x===b.max.x||p.y===b.min.y||p.y===b.max.y;
 while(loop.length>4){let best=-1,error=tolerance;for(let i=0;i<loop.length;i++){const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length],v=b.clone().sub(a),t=T.MathUtils.clamp(loop[i].clone().sub(a).dot(v)/v.lengthSq(),0,1),d=loop[i].distanceTo(a.clone().addScaledVector(v,t));if(extreme(loop[i])&&d>1e-7)continue;if(d<error){best=i;error=d;}}if(best<0)break;loop.splice(best,1);}return loop;
}
export function joinThinMasonry(parts){
 const groups=[];
 for(const d of parts){if((d.imageLock&&!d.coarse)||!d.m||!['stone','plaster','render'].includes(d.e.bucket)||d.dims[2]>1||d.dims[0]<.16||d.dims[1]<.16)continue;const n=new T.Vector3().setFromMatrixColumn(d.m,2).normalize();if(Math.abs(n.y)>.05)continue;const pr=d.coarse||d.e.pr,cap=[];let lo=Infinity,hi=-Infinity;
  for(let i=0;i<pr.p.length;i+=3){const p=new T.Vector3().fromArray(pr.p,i).applyMatrix4(d.m),z=p.dot(n);lo=Math.min(lo,z);hi=Math.max(hi,z);}
  for(let i=0;i<pr.p.length;i+=9)if(pr.n[i+2]>.99&&pr.n[i+5]>.99&&pr.n[i+8]>.99)cap.push([0,1,2].map(k=>new T.Vector3().fromArray(pr.p,i+k*3).applyMatrix4(d.m)));
  if(!cap.length)continue;const z=(lo+hi)/2;let g=groups.find(g=>g.n.dot(n)>.999&&Math.abs(g.z-z)<.18&&g.bucket===d.e.bucket);if(!g){g={n,z,bucket:d.e.bucket,parts:[],cap:[],lo,hi};groups.push(g);}g.parts.push(d);g.cap.push(...cap);g.lo=Math.min(g.lo,lo);g.hi=Math.max(g.hi,hi);
 }
 const removed=new Set(),added=[];
 for(const g of groups){if(g.parts.length<4||!g.parts.some(d=>d.coarse))continue;const u=new T.Vector3(0,1,0).cross(g.n).normalize(),v=new T.Vector3(0,1,0),tris=g.cap.map(t=>t.map(p=>new T.Vector2(p.dot(u),p.y))),b=new T.Box2().setFromPoints(tris.flat()),step=.1,min=b.min.clone().multiplyScalar(1/step).floor().multiplyScalar(step),size=b.max.clone().sub(min).multiplyScalar(1/step).ceil(),nx=size.x,ny=size.y,mask=new Uint8Array(nx*ny);
  for(const t of tris){const tb=new T.Box2().setFromPoints(t),[a,c,d]=t,den=(c.y-d.y)*(a.x-d.x)+(d.x-c.x)*(a.y-d.y);if(Math.abs(den)<1e-9)continue;for(let y=Math.max(0,Math.floor((tb.min.y-min.y)/step));y<Math.min(ny,Math.ceil((tb.max.y-min.y)/step));y++)for(let x=Math.max(0,Math.floor((tb.min.x-min.x)/step));x<Math.min(nx,Math.ceil((tb.max.x-min.x)/step));x++){const px=min.x+(x+.5)*step,py=min.y+(y+.5)*step,s=((c.y-d.y)*(px-d.x)+(d.x-c.x)*(py-d.y))/den,r=((d.y-a.y)*(px-d.x)+(a.x-d.x)*(py-d.y))/den;if(s>=-.03&&r>=-.03&&s+r<=1.03)mask[y*nx+x]=1;}}
  // Close course seams, without filling an arch or doorway.
  for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++)if(!mask[y*nx+x]&&((mask[y*nx+x-1]&&mask[y*nx+x+1])||(mask[(y-1)*nx+x]&&mask[(y+1)*nx+x])))mask[y*nx+x]=1;
  const occupied=(x,y)=>x>=0&&x<nx&&y>=0&&y<ny&&mask[y*nx+x],edges=new Map(),key=(x,y)=>x+'/'+y,add=(a,b)=>{const k=key(...a);if(!edges.has(k))edges.set(k,[]);edges.get(k).push(key(...b));};
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)if(occupied(x,y)){if(!occupied(x,y-1))add([x,y],[x+1,y]);if(!occupied(x+1,y))add([x+1,y],[x+1,y+1]);if(!occupied(x,y+1))add([x+1,y+1],[x,y+1]);if(!occupied(x-1,y))add([x,y+1],[x,y]);}
  if([...edges.values()].some(a=>a.length!==1))continue;const loops=[];while(edges.size){const start=edges.keys().next().value,loop=[];let k=start;do{loop.push(new T.Vector2(...k.split('/').map(Number)).multiplyScalar(step).add(min));const next=edges.get(k)?.[0];edges.delete(k);k=next;}while(k&&k!==start);if(k===start&&loop.length>3)loops.push(simplify(loop,.18));}
  const outer=loops.filter(l=>T.ShapeUtils.area(l)>0),holes=loops.filter(l=>T.ShapeUtils.area(l)<0),p=[],normal=[];
  for(const loop of outer){const shape=new T.Shape(loop);shape.closePath();const bounds=new T.Box2().setFromPoints(loop);for(const hole of holes)if(bounds.containsPoint(hole[0])){const h=new T.Path(hole);h.closePath();shape.holes.push(h);}const geo=new T.ExtrudeGeometry(shape,{depth:g.hi-g.lo,bevelEnabled:false,steps:1,curveSegments:6}),raw=geo.index?geo.toNonIndexed():geo;for(let i=0;i<raw.attributes.position.count;i++){const q=new T.Vector3().fromBufferAttribute(raw.attributes.position,i),n=new T.Vector3().fromBufferAttribute(raw.attributes.normal,i);p.push(...u.clone().multiplyScalar(q.x).addScaledVector(v,q.y).addScaledVector(g.n,g.lo+q.z).toArray());normal.push(...u.clone().multiplyScalar(n.x).addScaledVector(v,n.y).addScaledVector(g.n,n.z).toArray());}raw.dispose();geo.dispose();}
  if(!p.length)continue;g.parts.forEach(d=>removed.add(d));const pr={p,n:normal},box=new T.Box3();for(let i=0;i<p.length;i+=3)box.expandByPoint(new T.Vector3().fromArray(p,i));added.push({e:{pr,bucket:g.bucket,r:.7,g:.65,b:.55,m:new T.Matrix4().toArray()},m:new T.Matrix4(),dims:box.getSize(new T.Vector3()).toArray(),imageLock:false});
 }
 return [...parts.filter(d=>!removed.has(d)),...added];
}


