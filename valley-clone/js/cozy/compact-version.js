// Fourth, compact near-village quality: source silhouette, openings and coarse relief.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
import {hiddenFaceTest} from './hidden-faces.js';
import {CATALOG,familyForSource} from './catalog.js';
import {describe,reduced,shapeInfo} from './low-detail-shapes.js';
import {compactParts,surface} from './compact-parts.js';
import {lowMaterial} from './low-material.js';
const familyOf=kind=>familyForSource(CATALOG.find(r=>r[0]===kind)?.[3]||'core');
const proto=g=>{const flat=g.index?g.toNonIndexed():g,out={p:flat.attributes.position.array.slice(),n:flat.attributes.normal.array.slice()};flat.dispose();if(flat!==g)g.dispose();return out;};
const dome=proto(new THREE.SphereGeometry(.5,10,4,0,Math.PI*2,0,Math.PI/2)),halfDome=proto(new THREE.SphereGeometry(.5,10,4,-Math.PI/2,Math.PI,0,Math.PI/2)),torus=proto(new THREE.TorusGeometry(.5,.05,3,10));
const panels=new Map();
const poleSource=proto(new THREE.CylinderGeometry(.5,.5,1,4,1,false).rotateY(Math.PI/4).translate(0,.5,0)),pole={p:[],n:[]};for(let i=0;i<poleSource.p.length;i+=9)if(Math.abs(poleSource.n[i+1])<.2){pole.p.push(...poleSource.p.slice(i,i+9));pole.n.push(...poleSource.n.slice(i,i+9));}
function panel(face='front',top=false){
 const key=face+'/'+top;if(panels.has(key))return panels.get(key);const p=[],n=[];
 for(let i=0;i<P.box.p.length;i+=9)if(((face==='front'&&P.box.n[i+2]>.9)||(face==='both'&&Math.abs(P.box.n[i+2])>.9))||(face==='side'&&P.box.n[i]>.9)||(face==='top'&&P.box.n[i+1]>.9)||(top&&P.box.n[i+1]>.9)){p.push(...P.box.p.slice(i,i+9));n.push(...P.box.n.slice(i,i+9));}
 const out={p,n};panels.set(key,out);return out;
}
const clothCache=new WeakMap();
function clothPanel(pr){
 if(clothCache.has(pr))return clothCache.get(pr);const info=shapeInfo(pr),a=info.size.toArray().indexOf(Math.min(...info.size.toArray()));
 if(info.size.getComponent(a)>.0001||pr.p.length<90){clothCache.set(pr,pr);return pr;}
 const axes=[0,1,2].filter(i=>i!==a),points=[...new Map(Array.from({length:pr.p.length/3},(_,i)=>{const q=[pr.p[i*3+axes[0]],pr.p[i*3+axes[1]]];return [q.map(v=>v.toFixed(5)).join('/'),q];})).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),lo=[],hi=[];
 for(const q of points){while(lo.length>1&&cross(lo.at(-2),lo.at(-1),q)<=1e-7)lo.pop();lo.push(q);}for(const q of points.slice().reverse()){while(hi.length>1&&cross(hi.at(-2),hi.at(-1),q)<=1e-7)hi.pop();hi.push(q);}lo.pop();hi.pop();const hull=[...lo,...hi];
 while(hull.length>6){let best=Infinity,remove=-1;for(let i=0;i<hull.length;i++){const c=Math.abs(cross(hull[(i+hull.length-1)%hull.length],hull[i],hull[(i+1)%hull.length]));if(c<best){best=c;remove=i;}}hull.splice(remove,1);}
 const p=[],n=[],normal=new THREE.Vector3().fromArray(pr.n).normalize(),vertex=q=>{const v=[0,0,0];v[a]=info.box.min.getComponent(a);v[axes[0]]=q[0];v[axes[1]]=q[1];return v;};
 for(let i=1;i<hull.length-1;i++){const q=[vertex(hull[0]),vertex(hull[i]),vertex(hull[i+1])],geometric=new THREE.Vector3(...q[1]).sub(new THREE.Vector3(...q[0])).cross(new THREE.Vector3(...q[2]).sub(new THREE.Vector3(...q[0])));if(geometric.dot(normal)<0)q.reverse();for(const v of q){p.push(...v);n.push(...normal.toArray());}}
 const original=p.length;for(let j=0;j<original;j+=9)for(const k of [2,1,0]){p.push(...p.slice(j+k*3,j+k*3+3));n.push(...n.slice(j+k*3,j+k*3+3).map(x=>-x));}
 const out={p,n};clothCache.set(pr,out);return out;
}
export function compactPrimitive(d,level){
 const e=d.e,pr=e.pr;
 if(e.bucket==='cloth'&&!e.loose)return clothPanel(pr);
 if(pr===P.dome)return dome;if(pr===P.halfDome)return halfDome;
 if(pr===P.torus)return torus;
 if([P.cyl6,P.cyl8,P.cyl12,P.cyl16].includes(pr))return level>=2&&Math.max(d.dims[0],d.dims[2])<.22&&d.dims[1]>.3?pole:P.cyl8;
 if(pr===P.cone4)return P.cone4;
 if([P.cone6,P.cone8,P.cone12].includes(pr))return P.cone8;
 if(e.role==='pavingInterior'||e.role==='pavingEdge')return panel('top');
 if(['glass','glassLit'].includes(e.bucket)&&pr===P.box){const a=d.dims.indexOf(Math.min(...d.dims));return panel(a===0?'side':a===1?'top':'front');}
 if((pr===K.ROUND||pr===P.box)&&d.matrix){
  const thin=d.dims[2]<.28,vertical=Math.abs(new THREE.Vector3().setFromMatrixColumn(d.matrix,2).normalize().y)<.14;
  if(level>=2&&vertical&&e.bucket==='stone'&&Math.max(...d.dims)<.95&&Math.min(...d.dims)<.5)return panel('front');
  if(thin&&vertical&&['wood','stone','plaster','render','rough'].includes(e.bucket))return panel(e.bucket==='wood'&&e.role!=='windowFrameRelief'&&e.role!=='shutterRelief'&&d.dims[0]>.14&&d.dims[1]>.5?'both':'front',level===0&&['wood','stone'].includes(e.bucket));
  if(['tile','slate'].includes(e.bucket)&&Math.min(...d.dims)<.14&&Math.max(...d.dims)>1){
   const choice=[0,1,2].sort((a,b)=>new THREE.Vector3().setFromMatrixColumn(d.matrix,b).normalize().y-new THREE.Vector3().setFromMatrixColumn(d.matrix,a).normalize().y)[0];
   return panel(choice===0?'side':choice===1?'top':'front');
  }
  return P.box;
 }
 return reduced(d,3);
}
function geometry(parts,level){
 const selected=compactParts(parts,level),log=selected.parts.map(d=>d.e.pr===K.ROUND?{...d.e,pr:P.box}:d.e),visibility=hiddenFaceTest(log),detailTriangles={};
 const p=[],n=[],c=[],s=[],ix=[],weld=new Map(),seen=new Set(),normalMatrix=new THREE.Matrix3();
 const put=(v,normal,color,surfaceId)=>{
  const key=[v.x,v.y,v.z,normal.x,normal.y,normal.z,...color,surfaceId].map(x=>x.toFixed(5)).join('/');let i=weld.get(key);
  if(i===undefined){i=p.length/3;weld.set(key,i);p.push(v.x,v.y,v.z);n.push(normal.x,normal.y,normal.z);c.push(...color);s.push(surfaceId);}ix.push(i);
 };
 const tri=(v,normal,color,surfaceId,index=-1,bothSides=false)=>{
  const geometric=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));if(geometric.lengthSq()<1e-12||geometric.normalize().y<-.98)return;
  if(index>=0&&visibility.hidden(index,...v))return;
  // Downward sides of loose roof skins face the interior or the ground.
  if(index>=0&&selected.parts[index].e.loose&&['tile','slate','wood','metal'].includes(selected.parts[index].e.bucket)&&geometric.y<-.15)return;
  const signature=v.map(p=>p.toArray().map(x=>x.toFixed(5)).join('/')).sort().join('|')+'/'+color.map(x=>x.toFixed(4)).join('/')+'/'+geometric.toArray().map(x=>x.toFixed(4)).join('/');if(seen.has(signature))return;seen.add(signature);
  for(let k=0;k<3;k++)put(v[k],normal[k],color,surfaceId);
 };
 for(let index=0;index<selected.parts.length;index++){
  const d=selected.parts[index],e=d.e,pr=compactPrimitive(d,level),before=ix.length;
  if(d.matrix)normalMatrix.getNormalMatrix(d.matrix);
  for(let j=0;j<pr.p.length;j+=9){
   const vertices=[],normals=[];for(let k=0;k<3;k++){const v=new THREE.Vector3().fromArray(pr.p,j+k*3),normal=new THREE.Vector3().fromArray(pr.n,j+k*3);if(d.matrix){v.applyMatrix4(d.matrix);normal.applyMatrix3(normalMatrix).normalize();}vertices.push(v);normals.push(normal);}
   tri(vertices,normals,[e.r,e.g,e.b],surface(e),index,e.bucket==='cloth');
  }
  const key=e.bucket+'/'+(d.compactRole||e.role||'body');detailTriangles[key]=(detailTriangles[key]||0)+(ix.length-before)/3;
 }
 for(const g of selected.glass){
  const world=(u,v)=>g.u.clone().multiplyScalar(u).addScaledVector(g.v,v).addScaledVector(g.n,g.z+.001),q=[world(g.bounds[0],g.bounds[1]),world(g.bounds[2],g.bounds[1]),world(g.bounds[2],g.bounds[3]),world(g.bounds[0],g.bounds[3])],normal=[g.n,g.n,g.n];
  tri([q[0],q[1],q[2]],normal,g.color,0);tri([q[0],q[2],q[3]],normal,g.color,0);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('surfaceId',new THREE.Float32BufferAttribute(s,1));g.setIndex(ix);g.computeBoundingBox();g.computeBoundingSphere();
 return {geometry:g,triangles:ix.length/3,retainedParts:selected.parts.length,openingPatches:selected.glass.length,hidden:visibility.stats,detailTriangles};
}
export function buildCompact(high,materials,options={}){
 if(!high.log)throw Error('Very Low requires record:true.');
 const start=performance.now(),parts=high.log.filter(e=>!e.loose||!['leaf','flower'].includes(e.bucket)).map(describe);
 const label=CATALOG.find(r=>r[0]===high.kind)?.[1]||'',landmark=/castle|church|cathedral|temple|pagoda|mosque|fortified|chapel|gate|hall|library|bathhouse/i.test(label)||(/tower/i.test(label)&&!/house/i.test(label)),reference=options.lowTriangles;
 const budget=Math.min(landmark?8000:2500,reference?Math.floor(reference*.82):Infinity);
 let level=0,result=geometry(parts,level);
 while(result.triangles>budget&&level<3){result.geometry.dispose();result=geometry(parts,++level);}
 const family=familyOf(high.kind),group=new THREE.Group(),mesh=new THREE.Mesh(result.geometry,lowMaterial(materials,family));mesh.name=`very-low-${family}`;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);group.name=high.group.name+'-very-low';
 const g=result.geometry,geometryKB=(Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)+g.index.array.byteLength)/1024;
 const stats={triangles:result.triangles,drawCalls:1,geometryKB,textureMB:0,family,sourceParts:high.log.length,retainedParts:result.retainedParts,detailTriangles:result.detailTriangles,openingPatches:result.openingPatches,hidden:result.hidden,detailLevel:level,budget,referenceTriangles:reference??null,landmark,elapsedMs:performance.now()-start};
 return {...high,log:undefined,group,triangles:result.triangles,vertices:g.attributes.position.count,stats,bounds:new THREE.Box3().setFromObject(group),dispose(){g.dispose();}};
}











