// A shared vertex lattice, gently warped in village space. Each plot has four
// distinct shared corners; streets use those same edges instead of square lots.
import { Path, Grid, chaikin, resample, obbCorners } from './geom.js';
import { dryPoint } from './cozy-paths.js';
export function insideCell(pts,x,z){let sign=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],cross=(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0]);if(Math.abs(cross)<1e-7)continue;const s=Math.sign(cross);if(sign&&s!==sign)return false;sign=s;}return true;}
export function plotFor(L,o){return L.plots?.find(p=>obbCorners(o).every(q=>insideCell(p.pts,...q)));}
export function applyPlotGrid(L,S){
  // Preserve harbour, river crossings, spiral hill access and tiny farm courtyards.
  // Their frontage cells are derived from the actual reserved road edges below.
  if(['farm','fishing','river','hilltop','green'].includes(L.type)||L.N<4||L.river||L.rivers?.length){L.plotMode='frontage';return;}
  const old=L.roads.find(r=>r.kind==='main')||L.roads[0];if(!old)return;
  const nearest=old.path.nearest(0,0),t=old.path.at(nearest.s),tx=t.tx,tz=t.tz,nx=-tz,nz=tx;
  const spacing=23,n=Math.ceil(L.R*1.3/spacing),verts=new Map(),plots=[];
  const vertex=(i,j)=>{const key=i+','+j;if(!verts.has(key)){
    const u=i*spacing+L.noise.fbm(i*.38+7,j*.33,2)*2.5,v=j*spacing+L.noise.fbm(i*.35,j*.4-8,2)*2.5;
    // A broad bend in both directions keeps the road grid supple and handmade.
    const bow=Math.sin(v/(L.R*.45)+.7)*Math.min(13,L.R*.11);
    const bend=v+Math.sin(u/(L.R*.5)+.4)*Math.min(10,L.R*.09);
    verts.set(key,[nx*(u+bow)+tx*bend,nz*(u+bow)+tz*bend]);}return verts.get(key);};
  for(let j=-n;j<n;j++)for(let i=-n;i<n;i++){
    const pts=[vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1)];
    if(!resample([...pts,pts[0]],2).every(q=>dryPoint(L,...q,1)))continue;
    const x=pts.reduce((s,p)=>s+p[0],0)/4,z=pts.reduce((s,p)=>s+p[1],0)/4;
    if(!dryPoint(L,x,z,1))continue;plots.push({id:plots.length,i,j,pts,owners:[]});
  }
  if(plots.length<Math.max(6,L.N*.7)){L.plotMode='frontage';return;}
  L.plots=plots;L.plotMode='grid';L.plotVertices=[...verts.values()];
  // Rebuild only roads. Water, piers, plazas, and regional entry reservations keep
  // their existing owner and their existing crossing rules.
  L.roads=[];const keep=[];for(const bucket of S.circ.map.values())for(const c of bucket)if(c.tag!=='road')keep.push(c);
  S.circ=new Grid(8);for(const c of new Set(keep))S.circ.insert(c,c.x,c.z,c.r);
  const road=(pts,width,kind)=>{let run=[];const commit=()=>{if(run.length<3){run=[];return;}const path=new Path(resample(chaikin(run,2),1));const r={id:L.roads.length,path,width,kind,surface:'dirt',townSurface:null,cellEdge:true};L.roads.push(r);S.addPath(path,width/2,'road',r);run=[];};
    for(const p of resample(pts,1)){if(dryPoint(L,...p,width/2+.8))run.push(p);else commit();}commit();};
  road(Array.from({length:2*n+1},(_,k)=>vertex(0,k-n)),5,'main');
  // Lane spines sit on shared cell boundaries and branch from the main spine.
  for(const i of [-2,2])road(Array.from({length:2*n-1},(_,k)=>vertex(i,k-n+1)),3.2,'lane');
  for(const j of [-Math.max(1,Math.floor(n*.55)),0,Math.max(1,Math.floor(n*.55))])road(Array.from({length:7},(_,k)=>vertex(k-3,j)),3.2,'lane');
  let main=false;for(const r of L.roads)if(r.kind==='main'){if(main)r.kind='lane';main=true;}
}
function frontageCell(L,b){
  const nearest=L.roads.map(r=>({r,...r.path.nearest(b.x,b.z)})).sort((a,b)=>a.d-b.d)[0];
  if(!nearest)return null;
  const q=nearest,t=q.r.path.at(q.s),corners=obbCorners(b.o),side=Math.sign((b.x-q.x)*t.nx+(b.z-q.z)*t.nz)||1;
  const along=corners.map(p=>(p[0]-q.x)*t.tx+(p[1]-q.z)*t.tz);
  const back=Math.max(...corners.map(p=>((p[0]-q.x)*t.nx+(p[1]-q.z)*t.nz)*side))+1.4;
  for(let widen=1.3;widen<8;widen+=1.5){
    const lo=Math.max(0,q.s+Math.min(...along)-widen),hi=Math.min(q.r.path.len,q.s+Math.max(...along)+widen);
    const front=distance=>{const p=q.r.path.at(distance),off=q.r.width/2+.35;return[p.x+p.nx*side*off,p.z+p.nz*side*off];};
    const rear=distance=>[q.x+t.tx*(distance-q.s)+t.nx*side*back,q.z+t.tz*(distance-q.s)+t.nz*side*back];
    const pts=[front(lo),front(hi),rear(hi),rear(lo)];
    if(corners.every(p=>insideCell(pts,...p)))return {pts,road:q.r.id,frontEdge:Array.from({length:9},(_,i)=>front(lo+(hi-lo)*i/8)),frontage:true};
  }return null;
}
export function assignPlots(L){
  L.plots ||= [];
  let main=L.roads.find(r=>r.kind==='main')||L.roads[0];
  for(const r of L.roads){if(r===main){if(r.kind==='track')r.rural=true;r.kind='main';}else if(r.kind==='main')r.kind='lane';}
  for(const b of L.buildings){let cell=plotFor(L,b.o);
    if(!cell){
      // Special waterfront/courtyard lots follow their road frontage, with a
      // safely inset wobbly quadrilateral around their reserved building bounds.
      const roadside=frontageCell(L,b);
      if(roadside){cell={id:L.plots.length,owners:[],...roadside};L.plots.push(cell);cell.owners.push(b.id);b.plot=cell.id;continue;}
      const o=b.o,back=.9,front=1.8,wide=1.1;
      const local=[[-o.hw-wide,-o.hd-back],[o.hw+wide,-o.hd-back*.85],[o.hw+wide*.85,o.hd+front],[-o.hw-wide,o.hd+front*.9]];
      const pts=local.map(([x,z])=>[o.x+x*o.ux+z*o.vx,o.z+x*o.uz+z*o.vz]);
      cell={id:L.plots.length,pts,owners:[],frontage:true};L.plots.push(cell);
    }
    cell.owners.push(b.id);b.plot=cell.id;
  }
}
