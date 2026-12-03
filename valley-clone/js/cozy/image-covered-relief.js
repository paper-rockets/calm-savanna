// Remove source relief volumes already represented by an extruded shell wall.
import * as THREE from 'three';
export function removeCoveredRelief(parts){
 const walls=parts.filter(d=>d.coarse).map(d=>({d,inverse:d.m.clone().invert(),cap:[],bounds:new THREE.Box3()}));
 for(const w of walls){const pr=w.d.coarse;for(let i=0;i<pr.p.length;i+=3)w.bounds.expandByPoint(new THREE.Vector3().fromArray(pr.p,i));for(let i=0;i<pr.p.length;i+=9)if(pr.n[i+2]>.99&&pr.n[i+5]>.99&&pr.n[i+8]>.99)w.cap.push([0,1,2].map(k=>new THREE.Vector2(pr.p[i+k*3],pr.p[i+k*3+1])));}
 const inside=(p,tri)=>{const [a,b,c]=tri,cross=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x),s=[cross(a,b,p),cross(b,c,p),cross(c,a,p)];if(s.every(x=>x>=-1e-7)||s.every(x=>x<=1e-7))return true;return tri.some((a,i)=>{const b=tri[(i+1)%3],v=b.clone().sub(a),t=THREE.MathUtils.clamp(p.clone().sub(a).dot(v)/v.lengthSq(),0,1);return p.distanceTo(a.clone().addScaledVector(v,t))<.09;});};
 return parts.filter(d=>{if(!d.m||d.coarse||!['stone','plaster','render'].includes(d.e.bucket)||Math.max(...d.dims)>2.5)return true;return !walls.some(w=>{if(w.d===d)return false;const transform=w.inverse.clone().multiply(d.m),pr=d.e.pr;for(let i=0;i<pr.p.length;i+=3){const p=new THREE.Vector3().fromArray(pr.p,i).applyMatrix4(transform);if(p.z<w.bounds.min.z-.09||p.z>w.bounds.max.z+.09||!w.cap.some(t=>inside(new THREE.Vector2(p.x,p.y),t)))return false;}return true;});});
}
