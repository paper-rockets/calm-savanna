// Drop connected trunk/branch segments when this image level removes their foliage.
import * as T from 'three';
export function orphanTreeParts(parts,leaves,masses,points){
 const roofTriangles=parts.filter(d=>d.pts&&['wood','metal','tile','slate'].includes(d.e.bucket)&&d.n.y>.2).map(d=>new T.Triangle(...d.pts)).filter(t=>t.getArea()>.08);
 const roofBoards=parts.filter(d=>d.m&&d.e.bucket==='wood'&&d.dims[1]<.25&&Math.max(d.dims[0],d.dims[2])>.5&&Math.abs(new T.Vector3().setFromMatrixColumn(d.m,1).normalize().y)>.95).map(d=>new T.Box3().setFromPoints(points(d)));
 const roofSupport=c=>{if(c.d.dims[1]<.5||Math.abs(new T.Vector3().setFromMatrixColumn(c.d.m,1).normalize().y)<.95)return false;const top=c.box.getCenter(new T.Vector3()).setY(c.box.max.y),near=new T.Vector3();return roofTriangles.some(t=>t.closestPointToPoint(top,near).distanceTo(top)<.4)||roofBoards.some(b=>b.distanceToPoint(top)<.4);};
 const candidates=parts.filter(d=>{if(!d.m||d.e.bucket!=='wood')return false;const s=d.dims.slice().sort((a,b)=>a-b);return s[1]<.4&&s[2]>.18&&s[2]<3;}).map(d=>({d,box:new T.Box3().setFromPoints(points(d))})).filter(c=>!roofSupport(c)&&!masses.some(b=>b.containsPoint(c.box.getCenter(new T.Vector3()))));
 const removed=new Set(),queue=candidates.filter(c=>leaves.some(b=>b.intersectsBox(c.box)));
 for(const c of queue)removed.add(c.d.index);
 for(let i=0;i<queue.length;i++){const touch=queue[i].box.clone().expandByScalar(.06);for(const c of candidates)if(!removed.has(c.d.index)&&touch.intersectsBox(c.box)){removed.add(c.d.index);queue.push(c);}}
 return removed;
}
