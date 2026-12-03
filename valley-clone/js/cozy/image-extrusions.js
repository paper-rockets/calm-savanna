// Reduce extruded wall outlines before the global reduction, preserving holes and corners.
import * as THREE from 'three';
const cache=new WeakMap();
export function coarseExtrusion(pr,tolerance=.12){
 let saved=cache.get(pr);if(saved)return saved;
 const vertices=new Map(),edges=new Map();
 for(let i=0;i<pr.p.length;i+=9){if(pr.n[i+2]<.99||pr.n[i+5]<.99||pr.n[i+8]<.99)continue;const ids=[];
  for(let k=0;k<3;k++){const x=pr.p[i+k*3],y=pr.p[i+k*3+1],key=x.toFixed(5)+'/'+y.toFixed(5);if(!vertices.has(key))vertices.set(key,new THREE.Vector2(x,y));ids.push(key);}
  for(let k=0;k<3;k++){const pair=[ids[k],ids[(k+1)%3]].sort(),key=pair.join('|');if(!edges.has(key))edges.set(key,{pair,count:0});edges.get(key).count++;}
 }
 const links=new Map();for(const e of edges.values())if(e.count===1)for(let i=0;i<2;i++){if(!links.has(e.pair[i]))links.set(e.pair[i],[]);links.get(e.pair[i]).push(e.pair[1-i]);}
 if(links.size<3||[...links.values()].some(a=>a.length!==2)){cache.set(pr,null);return null;}
 const visited=new Set(),loops=[];
 for(const start of links.keys()){if(visited.has(start))continue;const loop=[];let key=start,previous=null;do{if(visited.has(key)&&key!==start)return null;visited.add(key);loop.push(vertices.get(key).clone());const next=links.get(key).find(k=>k!==previous);previous=key;key=next;}while(key!==start&&loop.length<=links.size);loops.push(loop);}
 for(const loop of loops){const bounds=new THREE.Box2().setFromPoints(loop),keep=p=>p.x===bounds.min.x||p.x===bounds.max.x||p.y===bounds.min.y||p.y===bounds.max.y;
  while(loop.length>4){let best=-1,error=tolerance;for(let i=0;i<loop.length;i++){if(keep(loop[i]))continue;const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length],v=b.clone().sub(a),t=THREE.MathUtils.clamp(loop[i].clone().sub(a).dot(v)/v.lengthSq(),0,1),d=loop[i].distanceTo(a.clone().addScaledVector(v,t));if(d<error){best=i;error=d;}}if(best<0)break;loop.splice(best,1);}
 }
 const area=loop=>Math.abs(THREE.ShapeUtils.area(loop));loops.sort((a,b)=>area(b)-area(a));const shape=new THREE.Shape(loops[0]);shape.closePath();for(const loop of loops.slice(1)){const hole=new THREE.Path(loop);hole.closePath();shape.holes.push(hole);}
 let minZ=Infinity,maxZ=-Infinity;for(let i=2;i<pr.p.length;i+=3){minZ=Math.min(minZ,pr.p[i]);maxZ=Math.max(maxZ,pr.p[i]);}
 const g=new THREE.ExtrudeGeometry(shape,{depth:maxZ-minZ,bevelEnabled:false,steps:1,curveSegments:8}).translate(0,0,minZ),n=g.index?g.toNonIndexed():g,out={p:n.attributes.position.array.slice(),n:n.attributes.normal.array.slice()};if(n!==g)n.dispose();g.dispose();cache.set(pr,out);return out;
}

