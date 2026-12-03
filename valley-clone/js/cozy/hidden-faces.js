// Exact visibility pruning: only triangles wholly inside another opaque,
// closed source box are discarded. No edge collapse or surface decimation.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';

const CELL=1.5;
const excluded=new Set(['leaf','flower','cloth','glow']);
export function hiddenFaceTest(log){
  const cells=new Map(),point=new THREE.Vector3(),corners=[-1,1],stats={occluders:0,trianglesRemoved:0};
  for(let index=0;index<log.length;index++){
    const e=log[index];if(!e.m||excluded.has(e.bucket)||!(e.pr===P.box||e.pr===K.ROUND))continue;
    const m=new THREE.Matrix4().fromArray(e.m),half=e.pr===P.box?.5:.425,bounds=new THREE.Box3(),inverse=m.clone().invert();
    for(const x of corners)for(const y of corners)for(const z of corners)bounds.expandByPoint(point.set(x*half,y*half,z*half).applyMatrix4(m));
    const volume={index,inverse,half:half-.0002};stats.occluders++;
    for(let x=Math.floor(bounds.min.x/CELL);x<=Math.floor(bounds.max.x/CELL);x++)for(let y=Math.floor(bounds.min.y/CELL);y<=Math.floor(bounds.max.y/CELL);y++)for(let z=Math.floor(bounds.min.z/CELL);z<=Math.floor(bounds.max.z/CELL);z++){
      const key=`${x},${y},${z}`;let list=cells.get(key);if(!list)cells.set(key,list=[]);list.push(volume);
    }
  }
  const contains=(o,v)=>{point.copy(v).applyMatrix4(o.inverse);return Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<o.half;};
  return {stats,hidden(index,a,b,c){
    const key=`${Math.floor((a.x+b.x+c.x)/(3*CELL))},${Math.floor((a.y+b.y+c.y)/(3*CELL))},${Math.floor((a.z+b.z+c.z)/(3*CELL))}`;
    for(const o of cells.get(key)||[])if(o.index!==index&&contains(o,a)&&contains(o,b)&&contains(o,c)){stats.trianglesRemoved++;return true;}
    return false;
  }};
}
