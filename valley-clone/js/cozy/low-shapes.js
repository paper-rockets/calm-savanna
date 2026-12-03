// Shape tests shared by every family, including custom dome and cone prototypes.
import * as THREE from 'three';
const cache=new WeakMap();
export function roundShape(pr){
 if(cache.has(pr))return cache.get(pr);
 const bounds=new THREE.Box3(),v=new THREE.Vector3();for(let i=0;i<pr.p.length;i+=3)bounds.expandByPoint(v.fromArray(pr.p,i));
 const d=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 if(pr.p.length<200||Math.abs(d.x-d.z)>.04||Math.abs(center.x)>.015||Math.abs(center.z)>.015||d.y<.25){cache.set(pr,null);return null;}
 let radius=0;for(let i=0;i<pr.p.length;i+=3)radius=Math.max(radius,Math.hypot(pr.p[i],pr.p[i+2]));
 if(radius>Math.max(d.x,d.z)*.525){cache.set(pr,null);return null;}
 const rings=new Map();for(let i=0;i<pr.p.length;i+=3){const y=Number(pr.p[i+1].toFixed(4)),r=Math.hypot(pr.p[i],pr.p[i+2]);rings.set(y,Math.max(rings.get(y)||0,r));}
 const all=[...rings].sort((a,b)=>a[0]-b[0]);
 // Irregular spheres/clumps are not roof shells or masonry drums.
 if(all.length>25||all.some((p,i)=>i>0&&p[1]>all[i-1][1]+.06&&p[0]>center.y)){cache.set(pr,null);return null;}
 const profile=all.length<=5?all:[0,.25,.5,.75,1].map(t=>all[Math.round(t*(all.length-1))]);
 const g=new THREE.LatheGeometry(profile.map(([y,r])=>new THREE.Vector2(r,y)),10),n=g.toNonIndexed();
 const out={pr:{p:n.attributes.position.array.slice(),n:n.attributes.normal.array.slice()},bounds};g.dispose();n.dispose();cache.set(pr,out);return out;
}
