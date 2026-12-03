// Original village routing. No imported town-generator algorithms or source.
import { Path, Grid, resample, chaikin, obb, obbOverlap, circleObb, toWorld } from './geom.js';
const HOME = new Set(['house','cottage','townhouse','farmhouse','inn','hall','bakery','school','church','chapel']);
class Heap {
  a=[];
  push(v){let i=this.a.length;this.a.push(v);while(i){const p=(i-1)>>1;if(this.a[p].cost<=v.cost)break;this.a[i]=this.a[p];i=p;}this.a[i]=v;}
  pop(){const top=this.a[0],v=this.a.pop();if(this.a.length){let i=0;while(i*2+1<this.a.length){let c=i*2+1;if(c+1<this.a.length&&this.a[c+1].cost<this.a[c].cost)c++;if(this.a[c].cost>=v.cost)break;this.a[i]=this.a[c];i=c;}this.a[i]=v;}return top;}
}
export function dryPoint(L,x,z,margin=.6){
  if(Math.abs(x)>L.E-1||Math.abs(z)>L.E-1||(L.clipR&&Math.hypot(x,z)>L.clipR-1))return false;
  if(L.waterFn&&Number.isFinite(L.waterFn(x,z)))return false;
  if(L.lakeFn&&L.lakeFn(x,z))return false;
  if((L.coast||L.heightFn)&&L.h0(x,z)<1.05)return false;
  if((L.rivers||[L.river]).filter(Boolean).some(r=>r.path.nearest(x,z).d<r.hw+margin))return false;
  return !L.ponds.some(p=>Math.hypot(x-p.x,z-p.z)<p.r*1.35+margin);
}
export function gentleRoute(points,safe){
  let p=resample(points,1);
  // Remove grid stair steps only when the whole shortcut stays on usable land.
  const clean=[p[0]];let i=0;
  while(i<p.length-1){let j=Math.min(i+12,p.length-1);while(j>i+1&&!resample([p[i],p[j]],.35).every(q=>safe(...q)))j--;clean.push(p[j]);i=j;}
  p=clean;
  for(let k=0;k<3;k++){const next=chaikin(p,1);if(resample(next,.35).every(q=>safe(...q)))p=next;else break;}
  // A quiet bow keeps even short unobstructed door walks from becoming rulers.
  if(p.length===2){const [a,b]=p,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
    const bow=[a,[(a[0]+b[0])/2-dz/len*Math.min(.45,len*.08),(a[1]+b[1])/2+dx/len*Math.min(.45,len*.08)],b];
    const next=chaikin(bow,3);if(resample(next,.35).every(q=>safe(...q)))p=next;
  }
  return resample(p,.65);
}
export function connectHomes(L,S){
  const blocks=new Grid(16),network=new Grid(4);
  L.buildings.forEach(b=>blocks.insert(b,b.x,b.z,b.o.br+1));
  const addNetwork=(pts,ref,w)=>{for(const [x,z] of resample(pts,.7))network.insert({x,z,ref,w},x,z,w/2+.7);};
  L.roads.forEach(r=>addNetwork(r.path.pts,r.id,r.width));
  const near=(x,z,r=1)=>{let out=null;network.query(x,z,r+4,p=>{const d=Math.hypot(p.x-x,p.z-z);if(d<r+p.w/2&&(!out||d<out.d))out={...p,d};});return out;};
  L.paths=[];L.pathIssues=[];
  // Nearer homes establish shared walks; later walks stop at those shared trunks.
  const homes=L.buildings.filter(b=>HOME.has(b.kind)).map(b=>({b,q:L.roads.map(r=>({r,...r.path.nearest(b.x,b.z)})).sort((a,b)=>a.d-b.d)[0]})).filter(h=>h.q).sort((a,b)=>a.q.d-b.q.d||a.b.id-b.b.id);
  for(const {b,q} of homes){
    const ideal=Math.atan2(q.x-b.x,q.z-b.z);
    const o=obb(b.x,b.z,ideal,b.w/2,b.d/2);
    const fits=!L.buildings.some(other=>other!==b&&obbOverlap(o,other.o,.15))&&L.roads.every(r=>resample(r.path.pts,1).every(p=>!circleObb(...p,r.width/2+.25,o)));
    if(fits){Object.assign(b.o,o);b.rot=ideal;}
    b.road=q.r.id;
    const start=toWorld(b.o,b.doorX||0,b.o.hd+.2);
    const lead=toWorld(b.o,b.doorX||0,b.o.hd+1.15);
    const safe=(x,z)=>dryPoint(L,x,z,.75)&&!blocks.query(x,z,1,other=>other!==b&&circleObb(x,z,.8,other.o))&&!circleObb(x,z,.12,b.o);
    if(!safe(...lead)){L.pathIssues.push({house:b.id,reason:'Door approach obstructed'});continue;}
    const heap=new Heap(),seen=new Map(),cache=new Map(),step=.85;
    const key=(i,j)=>i+','+j;
    const at=(i,j)=>[lead[0]+i*step,lead[1]+j*step];
    const usable=(i,j)=>{const k=key(i,j);if(!cache.has(k)){const p=at(i,j);cache.set(k,safe(...p)?L.h0(...p):null);}return cache.get(k);};
    const first={i:0,j:0,cost:0,h:L.h0(...lead),parent:null};heap.push(first);seen.set('0,0',first);let end=null,join=null,visits=0;
    while(heap.a.length&&visits++<7000){const n=heap.pop();if(seen.get(key(n.i,n.j))!==n)continue;const p=at(n.i,n.j),hit=near(...p,.35);
      if(hit&&resample([p,[hit.x,hit.z]],.35).every(v=>safe(...v))){end=n;join=hit;break;}
      for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
        const i=n.i+di,j=n.j+dj;if(Math.abs(i)>100||Math.abs(j)>100)continue;const h=usable(i,j);if(h===null)continue;
        const dist=step*Math.hypot(di,dj),grade=Math.abs(h-n.h)/dist;if(grade>.55)continue;
        if(di&&dj&&(usable(n.i+di,n.j)===null||usable(n.i,n.j+dj)===null))continue;
        const cost=n.cost+dist*(1+grade*grade*24),k=key(i,j);if(seen.has(k)&&seen.get(k).cost<=cost)continue;
        const next={i,j,cost,h,parent:n};seen.set(k,next);heap.push(next);
      }
    }
    if(!end){L.pathIssues.push({house:b.id,reason:'No dry, gentle route found'});continue;}
    const pts=[];for(let n=end;n;n=n.parent)pts.push(at(n.i,n.j));pts.reverse();pts.push([join.x,join.z]);
    const curve=gentleRoute(pts,safe),all=[start,...curve];
    const p={a:start,b:all.at(-1),pts:all,w:b.kind==='church'?2:1.25,house:b.id,road:join.ref,shared:join.ref<0};
    L.paths.push(p);b.frontSpace=Math.max(1.2,Math.min(q.d-b.d/2,5));b.doorPath=L.paths.length-1;
    addNetwork(all,-L.paths.length,p.w);
  }
  // Replace reserved building bounds after turning; future gardens use the new fronts.
  S.rects=new Grid(16);L.buildings.forEach(b=>S.addRect(b.o,'building'));
  for(const y of L.yards)S.addRect(y.o,'yard');for(const c of L.churchyards)S.addRect(c.o,'churchyard');
  for(const p of L.paths)S.addPath(new Path(p.pts),p.w/2,'footpath',p);
}
