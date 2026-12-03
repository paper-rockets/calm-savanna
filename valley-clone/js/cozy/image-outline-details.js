// Preserve exposed stone tops that affect the silhouette, including small battlements.
import * as T from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';
export function exposedStoneTops(parts,height){
 const blocks=parts.filter(d=>d.m&&['stone','plaster','render'].includes(d.e.bucket)&&[P.box,K.ROUND].includes(d.e.pr)).map(d=>{const box=new T.Box3();for(let i=0;i<d.e.pr.p.length;i+=3)box.expandByPoint(new T.Vector3().fromArray(d.e.pr.p,i).applyMatrix4(d.m));return {d,box};}),keep=new Set();
 for(const {d,box}of blocks){const s=box.getSize(new T.Vector3()),c=box.getCenter(new T.Vector3()),dims=[s.x,s.y,s.z].sort((a,b)=>a-b);if(dims[2]<.18||dims[2]>1.3||dims[1]<.15||s.y<.06||c.y<height*.45)continue;const y=box.max.y+.035;if(blocks.some(b=>b.d!==d&&b.box.min.y<y+.22&&b.box.max.y>y&&b.box.min.x<c.x+.015&&b.box.max.x>c.x-.015&&b.box.min.z<c.z+.015&&b.box.max.z>c.z-.015))continue;keep.add(d.index);for(const lower of blocks){const lc=lower.box.getCenter(new T.Vector3()),ls=lower.box.getSize(new T.Vector3());if(lower.d===d||Math.max(ls.x,ls.y,ls.z)>1.3||Math.abs(lc.x-c.x)>.1||Math.abs(lc.z-c.z)>.1||lower.box.max.y<box.min.y-.06||lower.box.min.y<box.max.y-.65||lower.box.max.y>box.min.y+.06)continue;keep.add(lower.d.index);}}
 for(const {d,box}of blocks){if(!keep.has(d.index))continue;const c=box.getCenter(new T.Vector3());for(const support of blocks){if(support.d===d||support.box.max.y<box.min.y-.08||support.box.max.y>box.min.y+.08||support.box.min.y<box.min.y-.7||!support.box.clone().expandByScalar(.035).containsPoint(new T.Vector3(c.x,support.box.getCenter(new T.Vector3()).y,c.z)))continue;keep.add(support.d.index);}}return keep;
}

