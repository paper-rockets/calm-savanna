import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
import {describe} from './low-detail-shapes.js';
import {roundShape} from './low-shapes.js';
const axis=(d,i)=>new THREE.Vector3().setFromMatrixColumn(d.matrix,i).normalize();
const color=e=>[e.r,e.g,e.b];
const fallback={stone:1,wood:3,plaster:5,render:5,rough:5,tile:6,slate:6};
export const surface=e=>e.surface===-1?0:e.surface||fallback[e.bucket]||0;
function keep(d,level){
 const e=d.e,b=e.bucket,[x,y,z]=d.dims,max=Math.max(x,y,z),mid=[x,y,z].sort((a,b)=>a-b)[1];
 if(d.recognizableRib||d.rooflineSupport)return true;
 if(d.lowRail)return false;
 if(['leaf','flower','glow'].includes(b)||e.role==='shutterHardware')return false;
 if(level>=2&&!e.role&&e.surface!==3&&e.surface!==4){
  if(b==='wood'&&max<.85&&mid<.25&&!d.recognizableRib)return false;
  if(b==='metal'&&max<1.3&&mid<.09)return false;
 }
 if(e.surface===-1)return ['wood','metal','cloth'].includes(b)&&max>1.7&&mid>.09;
 if(e.role==='shutterSlat')return false;
 if(e.role==='shutterRelief')return x>y;
 if(e.role==='windowFrameRelief')return true;
 if(e.role==='veneer'&&max<.35&&mid<.22)return false;
 if(b==='rough')return max>.65&&mid>.18;
 if(['glass','glassLit'].includes(b))return max>.15&&mid>.05;
 if(e.loose){const a=new THREE.Vector3().fromArray(e.loose,3).sub(new THREE.Vector3().fromArray(e.loose)),c=new THREE.Vector3().fromArray(e.loose,6).sub(new THREE.Vector3().fromArray(e.loose));return a.cross(c).length()>.02;}
 if([K.TILE,K.CAP].includes(e.pr))return true;
 if(e.role)return max>.12&&mid>.026;
 if(['tile','slate'].includes(b)&&max<.14&&mid<.1)return false;
 if(['wood','metal','cloth'].includes(b))return max>=.3&&mid>=.045&&!(b==='wood'&&max<.6&&mid<.14&&e.surface!==3);
 if(b==='solid')return (max>.55&&mid>.1)||(x>.28&&y>.3&&z<.075);
 if(b==='ground')return max>1.5;
 return max>=.22&&mid>=.065;
}
function unionRun(run,a,u){
 if(run.length===1)return run[0];
 const first=run[0],last=run.at(-1),low=Math.min(...run.map(d=>d.center.dot(u)-d.dims[a]/2)),high=Math.max(...run.map(d=>d.center.dot(u)+d.dims[a]/2));
 const matrix=first.matrix.clone(),scale=(high-low)/first.dims[a];for(let j=0;j<3;j++)matrix.elements[a*4+j]*=scale;
 const center=first.center.clone().addScaledVector(u,(low+high)/2-first.center.dot(u));matrix.setPosition(new THREE.Vector3().setFromMatrixPosition(first.matrix).add(center.sub(first.center)));
 const rgb=[0,1,2].map(k=>run.reduce((s,d)=>s+color(d.e)[k],0)/run.length),e={...first.e,m:matrix.toArray(),r:rgb[0],g:rgb[1],b:rgb[2]};
 const d=describe(e,first.index);d.compactRole=first.compactRole;return d;
}
function quant(value,unit){return Math.round(value/unit)*unit;}
// Adjacent source pieces become broad relief courses; gaps still split a run.
function rows(parts,level){
 const groups=new Map(),rest=[];
 for(const d of parts){
  const e=d.e;if(!d.matrix){rest.push(d);continue;}
  const roof=e.pr===K.TILE,cap=e.pr===K.CAP,slat=e.role==='shutterSlat';
  const stone=e.bucket==='stone'&&d.dims[2]<.24&&d.dims[1]<.65&&d.dims[0]>.18&&Math.abs(axis(d,2).y)<.14;
  const plank=e.bucket==='wood'&&!e.role&&d.dims[0]<.5&&d.dims[0]>.12&&d.dims[1]>.65&&d.dims[2]<.17&&Math.abs(axis(d,1).y)>.98;
  const paving=e.role==='pavingInterior'||e.role==='pavingEdge';
  if(!roof&&!cap&&!slat&&!stone&&!plank&&!paving){rest.push(d);continue;}
  const a=slat?1:0,u=axis(d,a),v=axis(d,slat?0:1),w=axis(d,2);
  if(stone){u.y=0;u.normalize();v.set(0,1,0);w.y=0;w.normalize();}
  const label=roof?'roofRow':cap?'roofRidge':slat?'shutter':stone?'stoneCourse':plank?'plankCourse':'paving';
  // Stone placement has slight source jitter: quantise only its grouping coordinates.
  const tolerance=stone?.065:.015,key=[label,e.bucket,surface(e),...u.toArray().map(n=>quant(n,stone?.06:.003).toFixed(3)),quant(d.center.dot(v),tolerance).toFixed(3),quant(d.center.dot(w),tolerance).toFixed(3)].join('/');
  d.compactRole=label;let g=groups.get(key);if(!g)groups.set(key,g={items:[],a,u,label});g.items.push(d);
 }
 for(const g of groups.values()){
  g.items.sort((a,b)=>a.center.dot(g.u)-b.center.dot(g.u));
  const stride=g.label==='roofRow'?(level>=2?Infinity:level===1?8:5):g.label==='roofRidge'?Infinity:g.label==='shutter'?Infinity:g.label==='stoneCourse'?(level>=3?Infinity:level>=2?6:level===1?3:2):g.label==='plankCourse'?(level>=2?6:3):level>=1?Infinity:5;
  for(let i=0;i<g.items.length;){const run=[g.items[i++]];while(run.length<stride&&i<g.items.length){const a=run.at(-1),b=g.items[i],gap=b.center.dot(g.u)-a.center.dot(g.u);if(gap>(a.dims[g.a]+b.dims[g.a])*(g.label==='shutter'?1.1:.78))break;run.push(b);i++;}rest.push(unionRun(run,g.a,g.u));}
 }
 return rest;
}
function tallCourses(parts,level){
 if(level<2)return parts;
 const groups=new Map(),rest=[];
 for(const d of parts){
  const stone=d.compactRole==='stoneCourse',trim=d.e.role==='trimStack';
  if(!d.matrix||(!stone&&!trim)){rest.push(d);continue;}
  const u=new THREE.Vector3(0,1,0),v=axis(d,0).setY(0).normalize(),w=axis(d,2).setY(0).normalize();
  const key=[stone?'course':'trim',surface(d.e),...v.toArray().map(n=>quant(n,.01).toFixed(2)),quant(d.center.dot(v),stone?.12:.015).toFixed(3),quant(d.center.dot(w),.055).toFixed(3),quant(d.dims[0],stone?.2:.02).toFixed(3)].join('/');
  let g=groups.get(key);if(!g)groups.set(key,g={items:[],u,trim});g.items.push(d);
 }
 for(const g of groups.values()){
  g.items.sort((a,b)=>a.center.y-b.center.y);for(let i=0;i<g.items.length;){const run=[g.items[i++]];while(run.length<(g.trim?Infinity:level>=3?3:2)&&i<g.items.length){const a=run.at(-1),b=g.items[i];if(b.center.y-a.center.y>(a.dims[1]+b.dims[1])*.75)break;run.push(b);i++;}rest.push(unionRun(run,1,g.u));}
 }
 return rest;
}
function thatchRibs(parts){
 const shells=parts.filter(d=>d.matrix&&d.e.bucket==='wood'&&Math.min(d.dims[0],d.dims[2])>2&&d.dims[1]>.5&&roundShape(d.e.pr));
 const sectors=new Map();
 for(const d of parts){if(!d.matrix||d.e.bucket!=='wood'||Math.max(...d.dims)<1||[...d.dims].sort((a,b)=>a-b)[1]>.075)continue;
  const shell=shells.find(c=>{const q=d.center.clone().sub(c.center),r=Math.max(c.dims[0],c.dims[2])/2;return q.y>-c.dims[1]*.5&&q.y<c.dims[1]*.55&&Math.hypot(q.x,q.z)<r*1.12&&Math.abs(axis(d,1).y)>.25;});if(!shell)continue;
  const q=d.center.clone().sub(shell.center),sector=Math.floor((Math.atan2(q.x,q.z)+Math.PI)*12/(Math.PI*2)),key=shell.index+'/'+sector;
  if(!sectors.has(key)||Math.max(...d.dims)>Math.max(...sectors.get(key).dims))sectors.set(key,d);
 }
 for(const d of sectors.values())d.recognizableRib=true;
 return parts;
}
function slopedRibs(parts){
 const planes=[];
 for(const d of parts){if(!d.e.loose||d.e.bucket!=='wood'||d.e.n[1]<.25)continue;const v=[0,3,6].map(i=>new THREE.Vector3().fromArray(d.e.loose,i)),n=new THREE.Vector3(...d.e.n),z=v[0].dot(n),area=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).length()*.5;if(area<.15)continue;
  let g=planes.find(g=>g.n.dot(n)>.985&&Math.abs(g.z-z)<.28);if(!g){g={n,z,bounds:new THREE.Box3(),items:[]};planes.push(g);}for(const p of v)g.bounds.expandByPoint(p);
 }
 for(const d of parts){if(!d.matrix||d.e.bucket!=='wood'||d.e.surface===-1||Math.max(...d.dims)<1||[...d.dims].sort((a,b)=>a-b)[1]>.075)continue;
  const g=planes.find(g=>g.bounds.clone().expandByScalar(.15).containsPoint(d.center)&&Math.abs(d.center.dot(g.n)-g.z)<.28);if(g)g.items.push(d);
 }
 for(const g of planes){g.items.sort((a,b)=>Math.max(...b.dims)-Math.max(...a.dims));const selected=[];for(const d of g.items)if(selected.length<10&&!selected.some(p=>p.center.distanceTo(d.center)<.55)){d.recognizableRib=true;selected.push(d);}}
 return parts;
}
function rooflineSupports(parts){
 const thin=parts.filter(d=>d.matrix&&['wood','metal'].includes(d.e.bucket)&&d.e.surface!==-1&&Math.max(...d.dims)>.25&&Math.max(...d.dims)<1.3&&[...d.dims].sort((a,b)=>a-b)[1]>.018&&[...d.dims].sort((a,b)=>a-b)[1]<.1);
 for(const stem of thin){const a=stem.dims.indexOf(Math.max(...stem.dims)),u=axis(stem,a);if(Math.abs(u.y)<.9||stem.dims[a]<.5)continue;
  for(const bar of thin){if(stem===bar)continue;const b=bar.dims.indexOf(Math.max(...bar.dims)),v=axis(bar,b),q=bar.center.clone().sub(stem.center);if(Math.abs(v.y)<.2&&Math.hypot(q.x,q.z)<.12&&Math.abs(q.y)<stem.dims[a]*.5){stem.rooflineSupport=bar.rooflineSupport=true;}}
 }
 let highest=-Infinity;for(const d of parts)if(!['leaf','flower','ground'].includes(d.e.bucket))highest=Math.max(highest,d.center.y+d.dims[1]/2);
 for(const d of parts){if(!d.matrix||!['wood','metal'].includes(d.e.bucket)||d.e.surface===-1)continue;const sorted=[...d.dims].sort((a,b)=>a-b),u=axis(d,1);if(sorted[2]>.25&&sorted[1]>.018&&d.center.y+sorted[2]/2>highest-1.1&&Math.abs(u.y)>.4)d.rooflineSupport=true;}
 return parts;
}
function railingSupports(parts){
 const rails=[];
 for(const d of parts){if(!d.matrix||!['wood','metal'].includes(d.e.bucket)||d.e.surface===-1||d.e.role)continue;const a=d.dims.indexOf(Math.max(...d.dims)),u=axis(d,a),mid=[...d.dims].sort((a,b)=>a-b)[1];if(d.dims[a]>1.0&&Math.abs(u.y)<.16&&mid>.035&&mid<.2&&d.center.y>2)rails.push({d,u,length:d.dims[a]});
  else if(d.dims[a]>1.0&&Math.abs(u.y)<.16&&mid>.035&&mid<.14&&d.center.y<1.5)d.lowRail=true;}
 for(const d of parts){if(!d.matrix||!['wood','metal'].includes(d.e.bucket)||d.e.surface===-1)continue;const a=d.dims.indexOf(Math.max(...d.dims)),u=axis(d,a),mid=[...d.dims].sort((a,b)=>a-b)[1];if(d.dims[a]<.3||d.dims[a]>1.6||Math.abs(u.y)<.9||mid<.025||mid>.22)continue;
  const top=d.center.clone().addScaledVector(u,d.dims[a]/2),bottom=d.center.clone().addScaledVector(u,-d.dims[a]/2);
  if(rails.some(r=>{const q=(top.y>bottom.y?top:bottom).clone().sub(r.d.center),along=q.dot(r.u);return Math.abs(along)<r.length/2+.15&&q.clone().addScaledVector(r.u,-along).length()<.2;}))d.rooflineSupport=true;
 }
 return parts;
}
export function compactParts(parts,level){return {parts:tallCourses(rows(railingSupports(rooflineSupports(slopedRibs(thatchRibs(parts)))).filter(d=>keep(d,level)),level),level),glass:[]};}










