// Reduce a welded shell before adding texture seams. Preserve geometric error where possible.
import * as THREE from 'three';
import {MeshoptSimplifier} from './vendor/meshopt_simplifier.js';
export async function simplifyImageShell(source,limit=600){
 await MeshoptSimplifier.ready;
 const a=source.attributes.position,positions=[],indices=[],weld=new Map(),seen=new Set(),choices=[];
 const epsilon=.12,cell=p=>p.map(x=>Math.floor(x/epsilon)),vertex=i=>{
  const p=[a.getX(i),a.getY(i),a.getZ(i)],c=cell(p),critical=source.attributes.imageBucket.getX(i)===5;let j,nearest=(source.attributes.imageBucket.getX(i)===3?.12:.045)**2;
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)for(const k of weld.get([c[0]+x,c[1]+y,c[2]+z].join('/'))||[]){const distance=p.reduce((s,v,t)=>s+(v-positions[k*3+t])**2,0);if(distance>1e-10&&(critical||choices[k].some(v=>v.bucket===5)))continue;if(distance<nearest){j=k;nearest=distance;}}
  if(j===undefined){j=positions.length/3;positions.push(...p);choices[j]=[];const key=c.join('/');if(!weld.has(key))weld.set(key,[]);weld.get(key).push(j);}
  choices[j].push({normal:new THREE.Vector3().fromBufferAttribute(source.attributes.normal,i),bucket:source.attributes.imageBucket.getX(i)});return j;
 };
 for(let i=0;i<source.index.count;i+=3){const tri=[0,1,2].map(k=>vertex(source.index.getX(i+k))),key=tri.slice().sort((a,b)=>a-b).join('/');const pts=tri.map(j=>new THREE.Vector3().fromArray(positions,j*3)),area=pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).lengthSq();if(new Set(tri).size===3&&area>1e-12&&!seen.has(key)){seen.add(key);indices.push(...tri);}}
 const pos=new Float32Array(positions),original=new Uint32Array(indices);let result=original,error=0,method='weld';
 if(result.length>limit*3){for(const tolerance of [.005,.02,.05,.1,.2,.4]){const locks=new Uint8Array(pos.length/3);choices.forEach((c,i)=>{if(c.some(v=>v.bucket===4||v.bucket===5))locks[i]=1;});[result,error]=MeshoptSimplifier.simplifyWithAttributes(original,pos,3,new Float32Array(0),0,[],locks,limit*3,tolerance,['Permissive']);method='simplify';if(result.length<=limit*3)break;}
  if(result.length>limit*3){for(const tolerance of [.01,.03,.08,.2,.5,1]){[result,error]=MeshoptSimplifier.simplifySloppy(original,pos,3,null,limit*3,tolerance);method='sloppy';if(result.length<=limit*3)break;}}
 }
 if(!result.length||result.length>limit*3)throw Error(`Image shell could not meet ${limit} triangles: ${result.length/3}`);
 const faceBuckets=[];for(let i=0;i<result.length;i+=3){const ids=[result[i],result[i+1],result[i+2]],pts=ids.map(j=>new THREE.Vector3().fromArray(pos,j*3)),n=pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize(),b=ids.map(j=>choices[j].slice().sort((a,b)=>b.normal.dot(n)-a.normal.dot(n))[0].bucket);faceBuckets.push(b.sort((x,y)=>b.filter(v=>v===y).length-b.filter(v=>v===x).length)[0]);}
 const p=[];for(const i of result)p.push(pos[i*3],pos[i*3+1],pos[i*3+2]);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();g.userData={sourceTriangles:source.index.count/3,weldedTriangles:original.length/3,triangles:result.length/3,simplificationError:error,method,faceBuckets};return g;
}
