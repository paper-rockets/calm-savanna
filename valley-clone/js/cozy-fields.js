// Original field patches. Geometry, painting, crops, gates and fences all use
// the same perimeter; the old rectangle remains a conservative reserve for trees.
import { toWorld, resample } from './geom.js';
import { makeRng, hash } from './rng.js';
import { dryPoint } from './cozy-paths.js';
export function fieldAt(f,u,v){
  if(!f.corners)return toWorld(f.o,(u*2-1)*f.o.hw,(v*2-1)*f.o.hd);
  const [a,b,c,d]=f.corners;
  const x=a[0]*(1-u)*(1-v)+b[0]*u*(1-v)+c[0]*u*v+d[0]*(1-u)*v;
  const z=a[1]*(1-u)*(1-v)+b[1]*u*(1-v)+c[1]*u*v+d[1]*(1-u)*v;
  const w1=Math.sin(u*Math.PI*2.3+f.phase)*Math.sin(Math.PI*u)*.5;
  const w2=Math.sin(v*Math.PI*2.1+f.phase)*Math.sin(Math.PI*v)*.5;
  return [x+f.o.ux*w2+f.o.vx*w1,z+f.o.uz*w2+f.o.vz*w1];
}
export function shapeFields(L){
  const r=makeRng(hash(L.seed,'patchwork-corners'));
  for(const f of L.fields){
    const o=f.o;f.phase=r()*6.28;
    f.corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sz])=>toWorld(o,sx*(o.hw-r.range(.8,2.4)),sz*(o.hd-r.range(.8,2.4))));
    f.pts=[];for(let i=0;i<4;i++)for(let j=0;j<8;j++){const t=j/8;f.pts.push(fieldAt(f,i===0?t:i===1?1:i===2?1-t:0,i===0?0:i===1?t:i===2?1:1-t));}
    if(!resample([...f.pts,f.pts[0]],1).every(p=>dryPoint(L,...p,.5))){f.corners=null;f.pts=null;continue;}
    // Neighbour fields deliberately vary in pigment, crop, and edge material.
    f.tint=r.range(.94,1.06);if(f.edge==='none')f.edge=r.pick(['hedge','stone','fence']);
  }
}
export function fieldEdges(f){
  if(!f.pts)return null;
  const edges=[];for(let side=0;side<4;side++){
    const pts=Array.from({length:9},(_,j)=>f.pts[(side*8+j)%32]);
    if(side!==f.gate)edges.push(pts);else{edges.push(pts.slice(0,4),pts.slice(5));}
  }return edges;
}
