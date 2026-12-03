// Best-candidate spaced scatter, restricted to useful places rather than clumps.
import { Path, toWorld, circleObb } from './geom.js';
import { makeRng, hash } from './rng.js';
import { dryPoint } from './cozy-paths.js';
import { fieldAt } from './cozy-fields.js';
const RAD={pot:.25,basket:.35,chicken:.25,goat:.65,sheep:.65,gull:.25};
export function scatterVillage(L){
  L.fences=L.fences.filter(f=>!f.gullPerch);
  const r=makeRng(hash(L.seed,'cozy-spaced-scatter')),items=[],walks=L.paths.map(p=>new Path(p.pts||[p.a,p.b]));
  const allowed=(x,z,kind)=>{
    const radius=RAD[kind];if(!dryPoint(L,x,z,.45))return false;
    if(L.buildings.some(b=>circleObb(x,z,radius+.2,b.o)))return false;
    if(walks.some(p=>p.nearest(x,z).d<radius+.8))return false;
    if(L.roads.some(rd=>rd.path.nearest(x,z).d<rd.width/2+radius+.35))return false;
    return items.every(p=>Math.hypot(p.x-x,p.z-z)>p.radius+radius+.6);
  };
  const add=(kind,pick,count,extra={})=>{
    for(let k=0;k<count;k++){let best=null;
      for(let n=0;n<24;n++){const [x,z]=pick();if(!allowed(x,z,kind))continue;
        const distance=items.length?Math.min(...items.map(p=>Math.hypot(p.x-x,p.z-z))):100;
        if(!best||distance>best.distance)best={x,z,distance};}
      if(best)items.push({id:items.length,kind,x:best.x,z:best.z,rot:r()*6.28,radius:RAD[kind],assetKey:kind,placeholder:true,...extra});
    }
  };
  for(const b of L.buildings){
    if(!['house','cottage','townhouse','farmhouse','inn','bakery'].includes(b.kind))continue;
    if(r()<.8)add(r()<.5?'pot':'basket',()=>toWorld(b.o,(b.doorX||0)+r.sign()*r.range(1.2,2.2),b.o.hd+r.range(.7,1.7)),1,{owner:b.id});
    if(L.feat.animals&&['cottage','farmhouse'].includes(b.kind))add('chicken',()=>toWorld(b.o,r.range(-1,1)*(b.o.hw+2.8),b.o.hd+r.range(1.8,6)),2,{owner:b.id});
  }
  for(const y of L.feat.animals?L.yards:[])add('chicken',()=>toWorld(y.o,r.range(-.85,.85)*y.o.hw,r.range(-.85,.85)*y.o.hd),3);
  for(const f of L.fields)if(L.feat.animals&&f.crop==='pasture'){
    const kind=r()<.5?'goat':'sheep';add(kind,()=>fieldAt(f,r.range(.12,.88),r.range(.12,.88)),Math.min(7,Math.max(2,Math.round(f.o.hw*f.o.hd/70))),{field:f.id});
  }
  // Gull perches follow the dry quay/wall edge, with irregular spacing. Harbours
  // added later by the world planner can also supply their walls as perch slots.
  for(const road of L.feat.animals?L.roads.filter(rd=>rd.kind==='quay'):[])add('gull',()=>{const p=road.path.at(r.range(.08,.92)*road.path.len);return[p.x+p.nx*(road.width/2+.75),p.z+p.nz*(road.width/2+.75)];},Math.min(10,Math.round(road.path.len/15)),{perch:.8});
  for(const p of items.filter(p=>p.kind==='gull')){
    const road=L.roads.find(rd=>rd.kind==='quay'),q=road.path.at(road.path.nearest(p.x,p.z).s);
    L.fences.push({kind:'stone',pts:[[p.x-q.tx*1.1,p.z-q.tz*1.1],[p.x+q.tx*1.1,p.z+q.tz*1.1]],gullPerch:true});
  }
  L.scatter=items;
  // Replace the older random animals and door accessories in these same zones.
  L.props=L.props.filter(p=>!['chicken','sheep','cow','flowerpots'].includes(p.kind)&&!(['crates','barrels'].includes(p.kind)&&L.buildings.some(b=>Math.hypot(p.x-b.x,p.z-b.z)<b.o.br+3)));
}
