// Shell-only replay for the separate image level; existing levels are not changed.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
import {hiddenFaceTest} from './hidden-faces.js';
import {roundShape} from './low-shapes.js';
import {coarseExtrusion} from './image-extrusions.js';
import {removeCoveredRelief} from './image-covered-relief.js';
import {joinThinMasonry} from './image-thin-masonry.js';
import {exposedStoneTops} from './image-outline-details.js';
import {orphanTreeParts} from './image-foliage-prune.js';
import {roofFinial} from './image-finials.js';
import {masonryShell} from './image-masonry-shell.js';
import {CATALOG,familyForSource} from './catalog.js';
const materialCache=new WeakMap(),shapeCache=new WeakMap(),postCache=new WeakMap();
const proto=g=>{const n=g.index?g.toNonIndexed():g;const p={p:n.attributes.position.array.slice(),n:n.attributes.normal.array.slice()};n.dispose();if(n!==g)g.dispose();return p;};
const dome=proto(new THREE.SphereGeometry(.5,10,4,0,Math.PI*2,0,Math.PI/2));
const halfDome=proto(new THREE.SphereGeometry(.5,10,4,-Math.PI/2,Math.PI,0,Math.PI/2));
const torus=proto(new THREE.TorusGeometry(.5,.05,3,10));
const v=new THREE.Vector3(),m=new THREE.Matrix4(),nm=new THREE.Matrix3();
function familyOf(kind){return familyForSource(CATALOG.find(r=>r[0]===kind)?.[3]||'core');}
function lowMaterial(materials,family){
 let cache=materialCache.get(materials);if(!cache)materialCache.set(materials,cache=new Map());
 if(!cache.has(family))cache.set(family,new THREE.MeshStandardMaterial({name:`low-${family}`,vertexColors:true,roughness:.95,metalness:0,side:THREE.DoubleSide}));
 return cache.get(family);
}
function shape(pr){
 if(shapeCache.has(pr))return shapeCache.get(pr);
 const b=new THREE.Box3();for(let j=0;j<pr.p.length;j+=3)b.expandByPoint(v.fromArray(pr.p,j));
 const d=b.getSize(new THREE.Vector3());let radialMin=Infinity;for(let i=0;i<pr.p.length;i+=3)radialMin=Math.min(radialMin,Math.hypot(pr.p[i],pr.p[i+1]));const ring=Math.abs(d.x-d.y)<.06&&d.z<d.x*.25&&radialMin>d.x*.35;const out={b,d,ring};shapeCache.set(pr,out);return out;
}
function description(e,index){
 if(e.loose){const pts=[];for(let i=0;i<9;i+=3)pts.push(new THREE.Vector3().fromArray(e.loose,i));return {e,index,pts,n:new THREE.Vector3(...e.n),size:new THREE.Box3().setFromPoints(pts).getSize(new THREE.Vector3())};}
 const matrix=new THREE.Matrix4().fromArray(e.m),s=shape(e.pr),sc=[0,1,2].map(i=>new THREE.Vector3().setFromMatrixColumn(matrix,i).length());
 const dims=s.d.toArray().map((x,i)=>x*sc[i]);
 return {e,index,m:matrix,sc,dims,size:new THREE.Vector3(...dims),center:new THREE.Vector3().setFromMatrixPosition(matrix)};
}
function points(d,pr=d.e.pr){
 if(d.pts)return d.pts;const out=[];for(let i=0;i<pr.p.length;i+=3)out.push(new THREE.Vector3().fromArray(pr.p,i).applyMatrix4(d.m));return out;
}
function hull(pts){
 const sorted=[...new Map(pts.map(p=>[`${p[0].toFixed(4)},${p[1].toFixed(4)}`,p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(sorted.length<3)return [];
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);const lo=[],hi=[];
 for(const p of sorted){while(lo.length>1&&cross(lo.at(-2),lo.at(-1),p)<=.00001)lo.pop();lo.push(p);}
 for(const p of sorted.reverse()){while(hi.length>1&&cross(hi.at(-2),hi.at(-1),p)<=.00001)hi.pop();hi.push(p);}lo.pop();hi.pop();return [...lo,...hi];
}
function frame(n){const ref=Math.abs(n.y)>.95?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0);const u=ref.cross(n).normalize(),w=n.clone().cross(u).normalize();return {n,u,w};}
function polygon(d,n,pts,tag){
 const f=frame(n),q=pts.map(p=>[p.dot(f.u),p.dot(f.w)]),z=Math.max(...pts.map(p=>p.dot(n)));
 const bounds=[Math.min(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[0])),Math.max(...q.map(p=>p[1]))];
 return {...f,q,z,bounds,tag,bucket:d.e.bucket,d,worldPoints:pts,color:[d.e.r,d.e.g,d.e.b]};
}
function topPolygon(d){const n=new THREE.Vector3().setFromMatrixColumn(d.m,1).normalize();return polygon(d,n,points(d),'roof');}
function frontPolygon(d){
 if(d.pts){const p=polygon(d,d.n,points(d),'glass');p.bucket='window';return p;}
 const axis=d.e.pr===P.cyl6||d.e.pr===P.cyl8||d.e.pr===P.cyl12||d.e.pr===P.cyl16?1:2;
 const n=new THREE.Vector3().setFromMatrixColumn(d.m,axis).normalize();const p=polygon(d,n,points(d),['glass','glassLit'].includes(d.e.bucket)?'glass':'opening');if(p.tag==='glass')p.bucket='window';return p;
}
function mergePolygons(items,connected=false){
 const groups=[];
 for(const p of items){
  let g=groups.find(g=>g.tag===p.tag&&g.bucket===p.bucket&&g.n.dot(p.n)>.999&&Math.abs(g.z-p.z)<.12&&(!connected||overlap(g.bounds,p.bounds,.055)));
  if(!g){g={...p,q:[],sum:[0,0,0],weight:0,entries:[],bounds:p.bounds.slice()};groups.push(g);}
  const a=Math.max(.001,(p.bounds[2]-p.bounds[0])*(p.bounds[3]-p.bounds[1]));
  g.q.push(...p.worldPoints.map(v=>[v.dot(g.u),v.dot(g.w)]));for(let j=0;j<3;j++)g.sum[j]+=p.color[j]*a;g.weight+=a;g.entries.push(p.d.index);
  g.z=Math.max(g.z,...p.worldPoints.map(v=>v.dot(g.n)));g.bounds=[Math.min(g.bounds[0],p.bounds[0]),Math.min(g.bounds[1],p.bounds[1]),Math.max(g.bounds[2],p.bounds[2]),Math.max(g.bounds[3],p.bounds[3])];
 }
 // A pane backing may arrive after a reflection; join transitive neighbours too.
 if(connected)for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
  const a=groups[i],b=groups[j];if(a.tag!==b.tag||a.n.dot(b.n)<.999||Math.abs(a.z-b.z)>.12||!overlap(a.bounds,b.bounds,.055))continue;
  a.q.push(...b.q);a.entries.push(...b.entries);for(let k=0;k<3;k++)a.sum[k]+=b.sum[k];a.weight+=b.weight;a.z=Math.max(a.z,b.z);
  a.bounds=[Math.min(a.bounds[0],b.bounds[0]),Math.min(a.bounds[1],b.bounds[1]),Math.max(a.bounds[2],b.bounds[2]),Math.max(a.bounds[3],b.bounds[3])];groups.splice(j--,1);
 }
 return groups;
}
function mergeStonePanels(items){
 const groups=[];
 for(const p of items){
  const g=groups.find(g=>g.n.dot(p.n)>.999&&Math.abs(g.z-p.z)<.08&&overlap(g.bounds,p.bounds,.065)&&Math.max(g.bounds[2],p.bounds[2])-Math.min(g.bounds[0],p.bounds[0])<.85);
  if(!g){groups.push({...p,sum:p.color.slice(),weight:1});continue;}
  g.q.push(...p.q);for(let k=0;k<3;k++)g.sum[k]+=p.color[k];g.weight++;g.bounds=[Math.min(g.bounds[0],p.bounds[0]),Math.min(g.bounds[1],p.bounds[1]),Math.max(g.bounds[2],p.bounds[2]),Math.max(g.bounds[3],p.bounds[3])];
 }
 return groups;
}
function overlap(a,b,pad){return a[0]<=b[2]+pad&&a[2]+pad>=b[0]&&a[1]<=b[3]+pad&&a[3]+pad>=b[1];}
function reduce(d){
 const pr=d.e.pr;if(d.finial)return pr;if(d.coarse)return d.coarse;
 if(d.imageLock&&!d.bell&&!d.finial&&(d.outline||(d.dims[0]<.65&&d.dims[2]<.65))){
  if(postCache.has(pr))return postCache.get(pr);const {b}=shape(pr),c=b.getCenter(new THREE.Vector3()),p=[],n=[];
  for(const axis of [0,2]){const u=axis===0?2:0,corners=[[b.min.getComponent(u),b.min.y],[b.max.getComponent(u),b.min.y],[b.max.getComponent(u),b.max.y],[b.min.getComponent(u),b.max.y]].map(([x,y])=>{const a=c.toArray();a[u]=x;a[1]=y;return a;});for(const i of [0,1,2,0,2,3]){p.push(...corners[i]);const normal=[0,0,0];normal[axis]=1;n.push(...normal);}}
  const out={p,n};postCache.set(pr,out);return out;
 }
if(pr===K.ROUND)return P.box;
 if(pr===P.dome)return dome;if(pr===P.halfDome)return halfDome;
 if([P.sph0,P.sph1,P.sph2].includes(pr))return P.sph0;
 if(pr===P.torus)return torus;
 if([P.cyl6,P.cyl8,P.cyl12,P.cyl16].includes(pr))return P.cyl8;
 if(pr===P.cone4)return P.cone4;
 if([P.cone6,P.cone8,P.cone12].includes(pr))return P.cone8;
 // Builder's cached tapers/cones are recognisable by their two horizontal rings.
 const s=shape(pr),ys=new Set();for(let i=1;i<pr.p.length;i+=3)ys.add(pr.p[i].toFixed(4));
 if(ys.size===2&&s.b.min.y>=-.001&&s.b.max.y<=1.001&&s.d.x>.8&&s.d.z>.8&&pr.p.length>200){
  let bottom=0,top=0;for(let i=0;i<pr.p.length;i+=3){const r=Math.hypot(pr.p[i],pr.p[i+2]);if(pr.p[i+1]<.1)bottom=Math.max(bottom,r);else top=Math.max(top,r);}
  return proto(new THREE.CylinderGeometry(top,bottom,1,10,1,false).translate(0,.5,0));
 }
 return roundShape(pr)?.pr||pr;
}
export function buildImageProxy(high,materials){
 if(!high.log)throw Error('Low requires record:true.');
 const start=performance.now(),parts=high.log.map(description),keep=[],roofs=[],openings=[],boards=[],stonePanels=[];
 const exposed=exposedStoneTops(parts,high.height),finial=roofFinial(parts,high);
 const base=parts.filter(d=>d.m&&d.e.bucket==='ground'&&Math.min(d.dims[0],d.dims[2])>.5&&d.dims[1]<.5).sort((a,b)=>b.dims[0]*b.dims[2]-a.dims[0]*a.dims[2])[0];if(base)keep.push(base);
 const roundRoofs=parts.filter(d=>d.m&&['tile','slate'].includes(d.e.bucket)&&roundShape(d.e.pr)&&d.dims[0]>1&&d.dims[2]>1).map(d=>({...d,inverse:d.m.clone().invert(),pigment:[0,0,0],area:0}));
 const leaves=parts.filter(d=>d.m&&d.e.bucket==='leaf').map(d=>new THREE.Box3().setFromPoints(points(d)).expandByScalar(.12)),masses=parts.filter(d=>d.m&&['stone','plaster','render','wood'].includes(d.e.bucket)&&Math.min(...d.dims)>.5&&Math.max(...d.dims)>2).map(d=>new THREE.Box3().setFromPoints(points(d)).expandByScalar(.2));
 const facadeRelief=d=>d.m&&['wood','metal','stone','plaster','render'].includes(d.e.bucket)&&Math.min(...d.dims)<.3&&masses.some(b=>points(d).every(p=>b.containsPoint(p)));
 const treeParts=orphanTreeParts(parts,leaves,masses,points);
 const metalRoofBounds=parts.filter(d=>d.pts&&d.e.bucket==='metal'&&d.n.y>.2&&d.pts[1].clone().sub(d.pts[0]).cross(d.pts[2].clone().sub(d.pts[0])).length()>.16).map(d=>new THREE.Box3().setFromPoints(d.pts).expandByScalar(.65));
 const wheels=parts.filter(d=>d.m&&d.e.bucket==='wood'&&(d.e.pr===P.torus||shape(d.e.pr).ring)&&Math.max(...d.dims)>1).map(d=>({center:shape(d.e.pr).b.getCenter(new THREE.Vector3()).applyMatrix4(d.m),normal:new THREE.Vector3().setFromMatrixColumn(d.m,2).normalize(),radius:Math.max(...d.dims)/2}));
 const sails=new THREE.Box3();for(const d of parts)if(d.e.bucket==='cloth'&&d.e.surface!==-1&&d.size.length()>1)for(const p of points(d))sails.expandByPoint(p);sails.expandByScalar(.25);
 const landmarkBeam=d=>{if(d.e.bucket!=='wood'||Math.max(...d.dims)<.5)return false;const b=shape(d.e.pr).b,ends=[b.getCenter(new THREE.Vector3()).setY(b.min.y).applyMatrix4(d.m),b.getCenter(new THREE.Vector3()).setY(b.max.y).applyMatrix4(d.m)];return wheels.some(w=>ends.every(p=>Math.abs(p.clone().sub(w.center).dot(w.normal))<.25&&p.distanceTo(w.center)<w.radius*1.12)&&Math.min(...ends.map(p=>p.distanceTo(w.center)))<.3)||ends.every(p=>sails.containsPoint(p));};
 const hasWalls=parts.some(d=>d.m&&['plaster','render','stone','wood'].includes(d.e.bucket)&&Math.min(...d.dims)>.5&&d.dims[1]>1.5&&Math.max(...d.dims)>2);
 const clothBounds=parts.filter(d=>d.pts&&d.e.bucket==='cloth'&&d.e.surface!==-1).map(d=>new THREE.Box3().setFromPoints(d.pts).expandByScalar(.08));
 const flagPoles=new Set(parts.filter(d=>d.m&&['wood','metal'].includes(d.e.bucket)&&Math.max(d.dims[0],d.dims[2])<.16&&d.dims[1]>.5&&Math.abs(new THREE.Vector3().setFromMatrixColumn(d.m,1).normalize().y)>.85&&clothBounds.some(b=>b.intersectsBox(new THREE.Box3().setFromPoints(points(d))))).map(d=>d.index));
 const skipRoles=new Set(['veneer','shutterSlat','shutterRelief','shutterHardware','windowFrameRelief','trimStack','pavingInterior','pavingEdge']);
 for(const d of parts){
  const e=d.e,b=e.bucket||'solid';if(finial?.members.has(d.index)||e.surface===-1||(treeParts.has(d.index)&&!landmarkBeam(d)&&!flagPoles.has(d.index))||(facadeRelief(d)&&!flagPoles.has(d.index)))continue;if(['leaf','flower','glow','rough','ground'].includes(b)||skipRoles.has(e.role)||e.surface===4)continue;
  if(['glass','glassLit'].includes(b)){
   if(d.m&&d.dims[0]>1.5&&d.dims[1]>.4&&d.dims[2]>1.5){keep.push(d);continue;}
   openings.push(frontPolygon(d));continue;}
  if(d.pts){
   const area=d.pts[1].clone().sub(d.pts[0]).cross(d.pts[2].clone().sub(d.pts[0])).length()/2;
   if(area<.012)continue;
   if(['tile','slate'].includes(b)){
    const core=roundRoofs.find(c=>d.pts.every(p=>roundShape(c.e.pr).bounds.clone().expandByScalar(.15).containsPoint(p.clone().applyMatrix4(c.inverse))));
    if(core){for(let k=0;k<3;k++)core.pigment[k]+=[e.r,e.g,e.b][k]*area;core.area+=area;continue;}
   }
   if(b==='stone'&&Math.abs(d.n.y)<.05&&area>.025){keep.push(d);continue;}
   if(['tile','slate'].includes(b)||(['wood','metal'].includes(b)&&Math.abs(d.n.y)>.2&&area>.08)){
    if(d.n.y<.15)continue;
    roofs.push(polygon(d,d.n,points(d),'roof'));continue;
   }
   if(['wood','cloth'].includes(b)&&area<.06)continue;
   keep.push(d);continue;
  }
  const [x,y,z]=d.dims,sorted=[x,y,z].sort((a,b)=>a-b),max=sorted[2],mid=sorted[1];
  if(e.pr===K.TILE||e.role==='roofTile'||e.role==='edgeTile'){roofs.push(topPolygon(d));continue;}
  if(e.pr===K.CAP)continue;
  if(b==='metal'&&mid>=.14&&mid<.5&&max>=.45&&sorted[0]>.08&&sorted[0]<.4&&metalRoofBounds.some(box=>box.intersectsBox(new THREE.Box3().setFromPoints(points(d))))){d.imageLock=true;keep.push(d);continue;}
  if(['tile','slate'].includes(b)){
   if(mid>=.14&&mid<.5&&max>=.45&&sorted[0]>.08&&sorted[0]<.4){d.imageLock=true;keep.push(d);continue;}
   if(x>.5&&z>.5&&y<.35)roofs.push(topPolygon(d));
   else if((roundShape(e.pr)&&max>1.2&&mid>.5)||e.pr===P.dome||e.pr===P.halfDome||mid>.55||(max>.35&&max<.9&&mid>.12&&Math.abs(new THREE.Vector3().setFromMatrixColumn(d.m,1).normalize().y)>.3))keep.push(d);
   continue;
  }
  // Broad, thin facade backings include paper screens and dark Japanese lattice.
  if(['stone','plaster','render'].includes(b)&&x>.4&&y>.4&&z<.2&&e.surface===2)continue;
  if(b==='stone'&&y<.12&&x>.2&&z>.2&&d.center.y<.2)continue;
  const front=new THREE.Vector3().setFromMatrixColumn(d.m,2).normalize();
  if(['solid','render','plaster'].includes(b)&&[P.cyl6,P.cyl8,P.cyl12,P.cyl16].includes(e.pr)&&x>.3&&z>.3&&y<.065){openings.push(frontPolygon(d));continue;}
  if(['solid','render','plaster'].includes(b)&&x>.3&&y>.35&&z<.065&&Math.abs(front.y)<.08){openings.push(frontPolygon(d));continue;}
  // Adjacent boards become one flat patch or broad wall panel, not many planks.
  if(b==='wood'&&e.surface!==3&&x>.12&&x<.5&&x>z*1.2&&y>.9&&z<.17&&Math.abs(front.y)<.1&&Math.abs(new THREE.Vector3().setFromMatrixColumn(d.m,1).normalize().y)>.99){const p=frontPolygon(d);p.tag='boards';boards.push(p);continue;}
  if(b==='wood'&&d.sc[1]<.13&&x>.18&&z>.5&&new THREE.Vector3().setFromMatrixColumn(d.m,1).normalize().y>.2){roofs.push(topPolygon(d));continue;}
  const vertical=new THREE.Vector3().setFromMatrixColumn(d.m,1).normalize();
  const outline=exposed.has(d.index);
  const support=mid>=(hasWalls?(e.pr===K.ROUND?.095:.13):.075)&&y>=.55&&y>mid*1.5&&Math.abs(vertical.y)>.65;
  const beam=(mid>=(e.pr===K.ROUND?.095:.12)&&max>=1.2&&['wood','metal'].includes(b))||landmarkBeam(d);
  const cross=flagPoles.has(d.index)||(['metal','wood'].includes(b)&&max>=.18&&mid>=.015&&d.center.y>high.height-1.2);
  const wheel=e.pr===P.torus&&max>1;
  const bell=b==='metal'&&mid>.2&&y>.3&&roundShape(e.pr);
  if(b==='solid'&&max<1.1)continue;
  const structuralCurve=['stone','plaster','render'].includes(b)&&e.pr!==P.box&&e.pr!==K.ROUND&&max>.2&&mid>.15;
  if(structuralCurve){if(Math.max(x,y)>.9&&z<1&&!roundShape(e.pr)){d.coarse=coarseExtrusion(e.pr);d.imageLock=!!d.coarse;}d.imageLock=d.imageLock||support;keep.push(d);continue;}
  if((max<.5&&!bell&&!cross&&!outline)||(!support&&!beam&&!cross&&!wheel&&!bell&&!outline&&mid<.48))continue;
  if(b==='cloth'&&mid<.5)continue;
  d.outline=outline;d.bell=bell;d.imageLock=bell||outline||cross||(support&&mid<.65)||(b==='stone'&&[P.box,K.ROUND].includes(e.pr)&&((d.center.y>high.height*.7&&max>.4&&max<1.3&&mid>.25)));keep.push(d);
 }
 if(finial)keep.push(finial.part);
 const veneer=parts.filter(d=>d.m&&d.e.bucket==='stone'&&d.dims[0]>.2&&d.dims[1]<.6&&d.dims[2]<.25);
 const stoneColor=veneer.length?[0,1,2].map(k=>veneer.reduce((sum,d)=>sum+[d.e.r,d.e.g,d.e.b][k],0)/veneer.length):null;
 for(const d of keep){if(stoneColor&&d.m&&d.e.bucket==='stone'&&Math.max(...d.dims)>2&&Math.min(...d.dims)>.3)d.lowColor=stoneColor;const r=roundRoofs.find(r=>r.index===d.index);if(r?.area)d.lowColor=r.pigment.map(c=>c/r.area);}
 const glass=openings.filter(p=>p.tag==='glass');
 const facade=openings.filter(p=>p.tag==='glass'||!glass.some(g=>g.n.dot(p.n)>.999&&Math.abs(g.z-p.z)<.25&&overlap(g.bounds,p.bounds,0)));
 roofs.sort((a,b)=>(b.bounds[2]-b.bounds[0])*(b.bounds[3]-b.bounds[1])-(a.bounds[2]-a.bounds[0])*(a.bounds[3]-a.bounds[1]));
 facade.sort((a,b)=>(b.bounds[2]-b.bounds[0])*(b.bounds[3]-b.bounds[1])-(a.bounds[2]-a.bounds[0])*(a.bounds[3]-a.bounds[1]));
 const polys=[...mergePolygons(roofs),...mergePolygons(facade,true),...mergePolygons(boards,true)];
 const windowPatches=polys.filter(p=>p.tag==='glass'||p.tag==='opening'||(p.tag==='boards'&&p.bounds[2]-p.bounds[0]<3.5&&p.bounds[3]-p.bounds[1]<3.5));
 const covered=d=>windowPatches.some(p=>points(d).every(v=>Math.abs(v.dot(p.n)-p.z)<.35&&v.dot(p.u)>p.bounds[0]-.2&&v.dot(p.u)<p.bounds[2]+.2&&v.dot(p.w)>p.bounds[1]-.2&&v.dot(p.w)<p.bounds[3]+.2));
 for(let i=keep.length-1;i>=0;i--)if(['stone','wood','render','plaster','metal'].includes(keep[i].e.bucket)&&Math.max(...(keep[i].dims||keep[i].size.toArray()))<3.5&&covered(keep[i]))keep.splice(i,1);
 const shellParts=joinThinMasonry(removeCoveredRelief(keep));keep.splice(0,keep.length,...shellParts);
 const masonry=masonryShell(keep);if(masonry)for(let i=keep.length-1;i>=0;i--)if(masonry.parts.has(keep[i]))keep.splice(i,1);
 const selected=keep.map(d=>d.e),visibility=hiddenFaceTest(selected),pos=[],norm=[],colors=[],buckets=[],indices=[],weld=new Map();
 const put=(a,n,c,bucket)=>{const key=[...a.toArray(),...n.toArray(),...c,bucket].map(x=>x.toFixed(5)).join('/');let i=weld.get(key);if(i===undefined){i=pos.length/3;weld.set(key,i);pos.push(...a.toArray());norm.push(...n.toArray());colors.push(...c);buckets.push(bucket);}indices.push(i);};
 const tri=(a,b,c,n,color,index=-1,bucket=0)=>{
  if(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq()<1e-12)return;
  if(n.y<-.98)return; // undersides cannot be seen from a village camera above ground
  if(index>=0&&visibility.hidden(index,a,b,c))return;
  for(const p of [a,b,c])put(p,n,color,bucket);
 };
 for(let i=0;i<keep.length;i++){
  const d=keep[i],e=d.e,pr=d.pts?{p:e.loose,n:[...e.n,...e.n,...e.n]}:reduce(d);
  if(d.m)nm.getNormalMatrix(d.m);
  for(let j=0;j<pr.p.length;j+=9){
   const pts=[];for(let k=0;k<3;k++){const p=new THREE.Vector3().fromArray(pr.p,j+k*3);if(d.m)p.applyMatrix4(d.m);pts.push(p);}
   const n=pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize();
   tri(...pts,n,d.lowColor||[e.r,e.g,e.b],i,d.imageLock?5:['tile','slate'].includes(e.bucket)?1:e.bucket==='wood'?2:e.bucket==='cloth'?4:3);
  }
 }
 if(masonry)for(let j=0;j<masonry.pr.p.length;j+=9){const pts=[0,1,2].map(k=>new THREE.Vector3().fromArray(masonry.pr.p,j+k*3));tri(...pts,new THREE.Vector3().fromArray(masonry.pr.n,j),[.6,.55,.45],-1,3);}
 for(const g of polys){
  const h=hull(g.q);if(h.length<3||(g.tag==='boards'&&(g.bounds[2]-g.bounds[0]<.4||g.bounds[3]-g.bounds[1]<.4)))continue;
  const color=g.tag==='glass'?g.color:g.sum.map(c=>c/g.weight);
  const world=q=>g.u.clone().multiplyScalar(q[0]).addScaledVector(g.w,q[1]).addScaledVector(g.n,g.z+.003);
  const pts=h.map(world);for(let i=1;i<pts.length-1;i++)tri(pts[0],pts[i],pts[i+1],g.n,color,-1,['tile','slate'].includes(g.bucket)?1:g.bucket==='wood'?2:3);
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('imageBucket',new THREE.Float32BufferAttribute(buckets,1));geometry.setIndex(indices);geometry.computeBoundingBox();geometry.computeBoundingSphere();
 const group=new THREE.Group(),family=familyOf(high.kind),mesh=new THREE.Mesh(geometry,lowMaterial(materials,family));mesh.name=`low-${family}`;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);group.name=high.group.name+'-low';
 const triangles=indices.length/3,geometryKB=(Object.values(geometry.attributes).reduce((s,a)=>s+a.array.byteLength,0)+geometry.index.array.byteLength)/1024;
 const stats={triangles,drawCalls:1,geometryKB,textureMB:0,family,lockedParts:keep.filter(d=>d.imageLock).length,masonryBlocks:masonry?.blocks||0,masonryStep:masonry?.step||0,sourceParts:parts.length,retainedParts:keep.length,roofPlanes:polys.filter(p=>p.tag==='roof').length,openingPatches:polys.filter(p=>['opening','glass'].includes(p.tag)).length,hidden:visibility.stats,elapsedMs:performance.now()-start};
 return {...high,log:undefined,group,triangles,vertices:pos.length/3,stats,bounds:new THREE.Box3().setFromObject(group),dispose(){geometry.dispose();}};
}







