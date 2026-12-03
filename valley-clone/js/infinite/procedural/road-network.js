// Procedural road network generator connecting settlements and regions
import { resample } from '../../geom.js';
import { lakeEdgeDist } from './watersheds.js';

// Small binary heap keeps routing out of the frame loop and avoids an O(n) open-set sort.
class MinHeap {
  constructor() { this.items = []; }
  push(v) { const a=this.items; let i=a.length; a.push(v); while(i){const p=(i-1)>>1;if(a[p].f<=v.f)break;a[i]=a[p];i=p;}a[i]=v; }
  pop() { const a=this.items, first=a[0], v=a.pop(); if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].f<a[c].f)c++;if(a[c].f>=v.f)break;a[i]=a[c];i=c;}a[i]=v;}return first; }
}

export class RoadNetworkGenerator {
  constructor(macroWorld, seed = 1) {
    this.macro = macroWorld;
    this.seed = seed >>> 0;
    this.heights = new Map();
  }

  generateRegionRoads(rx, rz, regionSize = 2048, settlements = [], rivers = [], neighbours = [], lakes = []) {
    const roads = [];
    if (!settlements || settlements.length === 0) return roads;


    // 1. Internal connections between settlements in the region
    if (settlements.length >= 2) {
      for (let i = 0; i < settlements.length - 1; i++) {
        const sA = settlements[i];
        const sB = settlements[i + 1];
        const roadPts = this.routeRoad(sA.x, sA.z, sB.x, sB.z, rivers, lakes);
        if (roadPts && roadPts.length >= 2) {
          const roadClass = (sA.size > 25 || sB.size > 25) ? 0 : (sA.size > 8 || sB.size > 8) ? 1 : 2;
          roads.push({ roadClass, pts: roadPts });
        }
      }
    }

    // Each east/south connection has one owner and real settlements at both ends.
    // Border targets used to strand roads on snowy mountains with no destination.
    const mainSettlement = settlements[0];
    if (mainSettlement) {
      for (const target of neighbours) {
        const roadPts = this.routeRoad(mainSettlement.x, mainSettlement.z, target.x, target.z, rivers, lakes);
        if (roadPts && roadPts.length >= 3) {
          roads.push({ roadClass: mainSettlement.size > 25 || target.size > 25 ? 0 : 1, pts: roadPts });
        }
      }
    }

    return roads;
  }

  // Routes a road following natural gentle contours and avoiding steep drops
  routeRoad(x1, z1, x2, z2, rivers, lakes = []) {
    const totalDist = Math.hypot(x2 - x1, z2 - z1);
    if (totalDist < 10) return null;
    const height = (x,z) => {
      const k=`${x.toFixed(3)},${z.toFixed(3)}`;
      if(!this.heights.has(k)) { if(this.heights.size>60000)this.heights.clear();this.heights.set(k,this.macro.getBroadElevation(x,z)); }
      return this.heights.get(k);
    };
    const cost = (a,b) => {
      const d=Math.hypot(b[0]-a[0],b[1]-a[1]), n=Math.max(1,Math.ceil(d/12));
      let h=height(...a), climb=0;
      // 1.15 m, not 1: the ground is only measured every 12 m, and bends between measured points dipped onto the beach
      if(h<1.15 || lakes.some(lk=>lakeEdgeDist(lk,a[0],a[1])<8))return Infinity;
      for(let k=1;k<=n;k++){
        const x=a[0]+(b[0]-a[0])*k/n,z=a[1]+(b[1]-a[1])*k/n, nh=height(x,z);
        if(nh<1.15 || Math.abs(nh-h)/(d/n)>.28 || lakes.some(lk=>lakeEdgeDist(lk,x,z)<8))return Infinity;
        climb+=Math.abs(nh-h);h=nh;
      }
      return d+climb*6;
    };
    const start=[x1,z1], end=[x2,z2];
    let route;
    if(Number.isFinite(cost(start,end))) route=[start,end];
    else {
      const step=48, sx=Math.round(x1/step),sz=Math.round(z1/step),ex=Math.round(x2/step),ez=Math.round(z2/step);
      const minX=Math.min(sx,ex)-16,maxX=Math.max(sx,ex)+16,minZ=Math.min(sz,ez)-16,maxZ=Math.max(sz,ez)+16;
      const key=(x,z)=>`${x},${z}`, open=new MinHeap(), nodes=new Map();
      const s={x:sx,z:sz,g:0,f:totalDist,p:null};nodes.set(key(sx,sz),s);open.push(s);
      let finish=null;
      for(let visits=0;open.items.length&&visits<10000;visits++){
        const cur=open.pop();if(cur.closed || nodes.get(key(cur.x,cur.z))!==cur)continue;cur.closed=true;
        if(cur.x===ex&&cur.z===ez){finish=cur;break;}
        const cp=cur.p===null?start:[cur.x*step,cur.z*step];
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
          if(!dx&&!dz)continue;const x=cur.x+dx,z=cur.z+dz;
          if(x<minX||x>maxX||z<minZ||z>maxZ)continue;
          const k=key(x,z),old=nodes.get(k);if(old?.closed)continue;
          const p=x===ex&&z===ez?end:[x*step,z*step], c=cost(cp,p);if(!Number.isFinite(c))continue;
          const g=cur.g+c;if(old&&old.g<=g)continue;
          const n={x,z,g,f:g+Math.hypot(x*step-x2,z*step-z2),p:cur};nodes.set(k,n);open.push(n);
        }
      }
      if(!finish || finish.p===null)return null;
      route=[];for(let n=finish;n;n=n.p)route.push(n.p?[n.x*step,n.z*step]:start);
      route.reverse();route[route.length-1]=end;
      // Remove grid stair steps only when the shortcut is dry and gentle.
      const simple=[route[0]];let at=0;
      while(at<route.length-1){let next=at+1;for(let j=at+2;j<route.length&&j<at+9;j++)if(Number.isFinite(cost(route[at],route[j])))next=j;simple.push(route[next]);at=next;}
      route=simple;
    }
    // Round each bend independently. Rejecting one unsafe bend used to revert
    // the WHOLE route to sharp corners, even where the rest could be smooth.
    const smooth=[route[0]];
    for(let i=1;i<route.length-1;i++){
      const a=route[i-1],b=route[i],c=route[i+1];
      const ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]);
      let trim=Math.min(100,ab*.3,bc*.3), bend=null;
      for(let trial=0;trial<6;trial++,trim*=.5){
        const p=[b[0]+(a[0]-b[0])*trim/ab,b[1]+(a[1]-b[1])*trim/ab];
        const q=[b[0]+(c[0]-b[0])*trim/bc,b[1]+(c[1]-b[1])*trim/bc];
        const arc=Array.from({length:13},(_,j)=>{const t=j/12,u=1-t;return [u*u*p[0]+2*u*t*b[0]+t*t*q[0],u*u*p[1]+2*u*t*b[1]+t*t*q[1]];});
        if(arc.every((p,j)=>!j||Number.isFinite(cost(arc[j-1],p)))){bend=arc;break;}
      }
      smooth.push(...(bend||[b]));
    }
    smooth.push(route[route.length-1]);
    // Long safe runs take broad bends, rather than ruler-straight chords.
    // Endpoint position/tangent stay fixed, so village ownership and joins agree.
    const curved=[smooth[0]];
    for(let i=1;i<smooth.length;i++){
      const a=smooth[i-1],b=smooth[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(len<180){curved.push(b);continue;}
      const nx=-(b[1]-a[1])/len,nz=(b[0]-a[0])/len;
      const phase=Math.sin((a[0]+b[0])*.0017+(a[1]+b[1])*.0023+this.seed*1.37);
      let amp=Math.min(95,len*.075)*(phase<0?-1:1),arc=null;
      const steps=Math.ceil(len/16);
      for(let trial=0;trial<5;trial++,amp*=.5){
        const pts=Array.from({length:steps+1},(_,j)=>{
          const t=j/steps,offset=amp*Math.sin(Math.PI*t)**2*Math.cos(Math.PI*t+phase*.6);
          return [a[0]+(b[0]-a[0])*t+nx*offset,a[1]+(b[1]-a[1])*t+nz*offset];
        });
        if(pts.every((p,j)=>!j||Number.isFinite(cost(pts[j-1],p)))){arc=pts;break;}
      }
      curved.push(...(arc?arc.slice(1):[b]));
    }
    const pts=resample(curved,4);
    return pts.map(([x,z])=>[x,z,height(x,z),0]);
  }
}
