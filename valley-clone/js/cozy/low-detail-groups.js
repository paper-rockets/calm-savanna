// Coarser rows share the same source transforms, outline and pigment family.
import * as THREE from 'three';
import {architectureKit as K} from './building-proof.js';
import {describe} from './low-detail-shapes.js';
export function coarseParts(parts,level,mid=false){
 if(level<2)return parts;
 const rows=new Map(),rest=[];
 for(const d of parts){
  const e=d.e,roof=!mid&&e.pr===K.TILE,slat=e.role==='shutterSlat';if(!d.matrix||(!roof&&!slat)){rest.push(d);continue;}
  const axis=roof?0:1,u=roof?new THREE.Vector3().setFromMatrixColumn(d.matrix,0).normalize():new THREE.Vector3(0,1,0),a=new THREE.Vector3().setFromMatrixColumn(d.matrix,roof?1:0).normalize(),b=roof?new THREE.Vector3().setFromMatrixColumn(d.matrix,2).normalize():a.clone().cross(u).normalize();
  const key=[roof?'roof':'slat',e.bucket,...u.toArray().map(v=>v.toFixed(3)),d.center.dot(a).toFixed(3),d.center.dot(b).toFixed(3)].join('/');
  let row=rows.get(key);if(!row)rows.set(key,row={axis,u,items:[]});row.items.push(d);
 }
 for(const row of rows.values()){
  row.items.sort((a,b)=>a.center.dot(row.u)-b.center.dot(row.u));const stride=row.axis===0?(level>=4?3:2):(mid?Infinity:level>=4?4:level>=3?3:2);
  for(let i=0;i<row.items.length;i+=stride){const run=[row.items[i]];while(run.length<stride&&i+run.length<row.items.length){const a=run.at(-1),b=row.items[i+run.length];if(b.center.dot(row.u)-a.center.dot(row.u)>(a.dims[row.axis]+b.dims[row.axis])*(row.axis===0?.7:1.05))break;run.push(b);}
   i-=stride-run.length;
   if(run.length===1){rest.push(run[0]);continue;}
   const first=run[0],last=run.at(-1),low=first.center.dot(row.u)-first.dims[row.axis]/2,high=last.center.dot(row.u)+last.dims[row.axis]/2;
   const matrix=first.matrix.clone(),scale=(high-low)/first.dims[row.axis];for(let j=0;j<3;j++)matrix.elements[row.axis*4+j]*=scale;
   const center=first.center.clone().addScaledVector(row.u,(low+high)/2-first.center.dot(row.u));matrix.setPosition(new THREE.Vector3().setFromMatrixPosition(first.matrix).add(center.sub(first.center)));
   const color=[0,1,2].map(k=>run.reduce((s,d)=>s+[d.e.r,d.e.g,d.e.b][k],0)/run.length);
   const entry={...first.e,m:matrix.toArray(),r:color[0],g:color[1],b:color[2]};
   if(row.axis===0)entry.role=run.some(d=>d.e.role==='edgeTile')?'edgeTile':'roofTile';rest.push(describe(entry,first.index));
  }
 }
 return rest;
}
