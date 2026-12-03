// Unified Endless Stream Land implementation providing continuous 3D land queries
import { MacroWorld } from './procedural/macro-world.js';
import { RegionCache } from './procedural/region-cache.js';
import { lakeShoreAt } from './procedural/watersheds.js';
import { makeLandUse } from './landuse.js';
import { sinkAt, wobbleSeed } from './village-plan.js';
import { worldToRegion } from './world-coordinates.js';

const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function distSeg(x, z, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz;
  let t = l2 > 1e-6 ? ((x - x1) * dx + (z - z1) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = x1 + t * dx, pz = z1 + t * dz;
  return { d: Math.hypot(x - px, z - pz), t, px, pz };
}

const LAKE_MUD=[0.25,0.22,0.14], LAKE_WET=[0.12,0.11,0.075];   // linear: lake shore mud/pebbles, and wet at the water
const CANOPY=[0.032,0.085,0.026], CANOPY_LIGHT=[0.075,0.16,0.04], CANOPY_WARM=[0.11,0.13,0.035];   // linear leaf greens: dark, fresh, autumn-olive
export function createStreamLand(seed = 1, macroOverride = null) {
  const s = seed >>> 0;
  const macro = macroOverride || new MacroWorld(s);
  const cache = new RegionCache(macro, s, 36);

  // Village flat spots
  const stamps = [];
  let stampsDirty = true;
  const stampsMap = new Map();
  const farmStampsMap = new Map();

  function rebuildStamps() {
    if (!stampsDirty) return;
    stampsMap.clear();
    farmStampsMap.clear();
    for (const p of stamps) {
      if (p.ws === undefined) p.ws = wobbleSeed(p.id);
      const bin = 256;
      const bz0 = Math.floor((p.z - p.E * 1.5) / bin), bz1 = Math.floor((p.z + p.E * 1.5) / bin);
      const bx0 = Math.floor((p.x - p.E * 1.5) / bin), bx1 = Math.floor((p.x + p.E * 1.5) / bin);
      for (let bz = bz0; bz <= bz1; bz++) {
        for (let bx = bx0; bx <= bx1; bx++) {
          const k = `${bx},${bz}`;
          let list = stampsMap.get(k);
          if (!list) { list = []; stampsMap.set(k, list); }
          list.push(p);
        }
      }
      for (let bz = Math.floor((p.z - p.E * 4) / 256); bz <= Math.floor((p.z + p.E * 4) / 256); bz++) {
        for (let bx = Math.floor((p.x - p.E * 4) / 256); bx <= Math.floor((p.x + p.E * 4) / 256); bx++) {
          const k = `${bx},${bz}`;
          if (!farmStampsMap.has(k)) farmStampsMap.set(k, []);
          farmStampsMap.get(k).push(p);
        }
      }
    }
    stampsDirty = false;
  }

  function stampsNear(x, z, r = 256) {
    rebuildStamps();
    const bin = 256;
    const bx = Math.floor(x / bin), bz = Math.floor(z / bin);
    return stampsMap.get(`${bx},${bz}`) || null;
  }

  function stampsNearFarm(x, z) {
    rebuildStamps();
    return farmStampsMap.get(`${Math.floor(x / 256)},${Math.floor(z / 256)}`) || null;
  }

  function stampsChanged() {
    stampsDirty = true;
  }

  function natural(x, z) {
    return macro.getBroadElevation(x, z);
  }

  // Index water once per neighbourhood rather than scanning all river segments
  // (and building road networks) for every terrain vertex.
  const waterIndexes = new Map(), WATER_BIN = 64;
  function waterIndex(x, z) {
    const {rx,rz}=worldToRegion(x,z), key=`${rx},${rz}`;
    if(waterIndexes.has(key))return waterIndexes.get(key);
    const rivers=new Map(), lakes=new Map();let li=0;
    const insert=(map,v,minX,maxX,minZ,maxZ)=>{
      for(let z=Math.floor(minZ/WATER_BIN);z<=Math.floor(maxZ/WATER_BIN);z++)for(let x=Math.floor(minX/WATER_BIN);x<=Math.floor(maxX/WATER_BIN);x++){
        const k=`${x},${z}`;if(!map.has(k))map.set(k,[]);map.get(k).push(v);
      }
    };
    // 5 x 5 regions: a river can run up to ~3.5 km from its spring, so one from two regions away can reach here
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
      const hydro=cache.getFeatures(rx+dx,rz+dz).hydro;
      for(const line of hydro.rivers){
        for(let k=1;k<line.length;k++){const a=line[k-1],b=line[k];insert(rivers,{a,b,line:li},Math.min(a.x,b.x),Math.max(a.x,b.x),Math.min(a.z,b.z),Math.max(a.z,b.z));}li++;
      }
      for(const lk of hydro.lakes){const R=lk.r+25;insert(lakes,lk,lk.x-R,lk.x+R,lk.z-R,lk.z+R);}
    }
    const index={rivers,lakes};waterIndexes.set(key,index);
    if(waterIndexes.size>16)waterIndexes.delete(waterIndexes.keys().next().value);
    return index;
  }

  // River and Lake spatial lookup
  function queryRiversNear(x, z, maxDist = 35) {
    const index=waterIndex(x,z);
    let best = null;
    const seen=new Set();
    for(let bz=Math.floor((z-maxDist)/WATER_BIN);bz<=Math.floor((z+maxDist)/WATER_BIN);bz++)for(let bx=Math.floor((x-maxDist)/WATER_BIN);bx<=Math.floor((x+maxDist)/WATER_BIN);bx++){
      for(const seg of index.rivers.get(`${bx},${bz}`)||[]){
            if(seen.has(seg))continue;seen.add(seg);
            const {a,b,line}=seg;
            const res = distSeg(x, z, a.x, a.z, b.x, b.z);
            if (res.d < maxDist && (!best || res.d < best.d)) {
              best = {
                line,
                a, b,
                d: res.d,
                t: res.t,
                lv: a.lv + (b.lv - a.lv) * res.t,
                hw: a.hw + (b.hw - a.hw) * res.t
              };
            }
      }
    }
    return best;
  }

  function lakeNear(x, z) {
    const index=waterIndex(x,z);
    for (const lk of index.lakes.get(`${Math.floor(x/WATER_BIN)},${Math.floor(z/WATER_BIN)}`)||[]) {
      // the shore follows the ground (lk.shore by direction); d is scaled so d = lk.r is the water's edge
      const dx = x - lk.x, dz = z - lk.z, raw = Math.hypot(dx, dz);
      if (raw > lk.r + 25) continue;
      const shore = lakeShoreAt(lk, Math.atan2(dz, dx));
      const d = raw * lk.r / shore, edgeDistance = raw - shore;
      if (edgeDistance < 25) return { lk, d, edgeDistance };
    }
    return null;
  }

  function lakeLevelAt(x, z) {
    const lk = lakeNear(x, z);
    return lk && lk.d <= lk.lk.r ? lk.lk.level : NaN;
  }

  // Riverbed carving
  function carve(h, rv) {
    const u = rv.d / rv.hw;
    const depth = 0.6 + rv.hw * 0.12;
    if (u < 1.35) {
      const target = rv.lv - (0.35 + depth) + (0.7 + depth) * sm(0.5, 1.2, u);
      const want = h > target || h < -0.4 ? Math.min(h, target) : target;
      h += (want - h) * (1 - sm(1.1, 1.35, u));
    }
    const reach = 1.35 + 5 / rv.hw;
    if (u > 0.8 && u < reach && h < rv.lv + 0.35 && h > -0.4) {
      h += (rv.lv + 0.35 - h) * sm(0.8, 1.05, u) * (1 - sm(1.35, reach, u));
    }
    return h;
  }

  function carveAt(x, z, h) {
    const rv = queryRiversNear(x, z, 30);
    return rv ? carve(h, rv) : h;
  }

  // Flattening for village stamps
  function flatten(x, z) {
    const near = stampsNear(x, z);
    if (!near) return { w: 0, H: 0 };
    let bestW = 0, bestH = 0;
    for (const p of near) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > p.E * 1.2 || Math.abs(dz) > p.E * 1.2) continue;
      const d = Math.hypot(dx, dz);
      let w = (1 - sm(p.E * 0.7, p.E * 1.15, d)) * sm(0.2, 2, natural(x, z));
      const lk = lakeNear(x, z);
      // Protect the carved basin even where the original terrain was a ridge.
      // Testing the uncarved height made a village raise those lake points into
      // a cliff, with an abrupt seam where the original height crossed the test.
      if (lk) w *= sm(0, 24, lk.edgeDistance);
      if (w > bestW) { bestW = w; bestH = p.H; }
    }
    return { w: bestW, H: bestH };
  }

  function villageHeight(x, z) {
    let h = natural(x, z);
    const lk = lakeNear(x, z);
    if (lk) h = lakeBed(h,lk);
    const f = flatten(x, z);
    return f.w > 0 ? h + (f.H - h) * f.w : h;
  }

  function height(x, z) {
    let h = natural(x, z);
    // Lake basin lowering
    const lk = lakeNear(x, z);
    if (lk) h = lakeBed(h,lk);
    const f = flatten(x, z);
    if (f.w > 0) h += (f.H - h) * f.w;
    const rv = queryRiversNear(x, z, 25);
    if (rv) h = carve(h, rv);
    return h;
  }

  // Continuous shallow shelf across the shoreline, instead of an instant 0.8 m drop.
  function lakeBed(h,near) {
    const e=near.edgeDistance, lv=near.lk.level;
    const target=lv+Math.max(e,0)*0.10-Math.min(5.3,Math.max(-e,0)*0.10);
    const base=e<0?Math.min(h,target):h;
    const shoreWeight=1-sm(4,24,Math.abs(e));
    return base+(target-base)*shoreWeight;
  }

  const ws = { lv: NaN, g: -1e3, h: NaN, kind: 0, flowX: 0, flowZ: 0 };
  function waterSource(x, z, h) {
    ws.lv = NaN; ws.g = -1e3; ws.h = NaN; ws.kind = 0; ws.flowX=ws.flowZ=0;
    if (h === undefined) h = height(x, z);
    ws.h = h;

    // 1. River water
    const rv = queryRiversNear(x, z, 30);
    if (rv) {
      const u = rv.d / rv.hw;
      if (u < 5) {
        ws.lv = rv.lv;
        ws.kind = 1;
        const len=Math.hypot(rv.b.x-rv.a.x,rv.b.z-rv.a.z)||1;
        ws.flowX=(rv.b.x-rv.a.x)/len;ws.flowZ=(rv.b.z-rv.a.z)/len;
        ws.g = (1 - u) * rv.hw;
        if (u < 1) ws.g = Math.min(rv.lv - h, ws.g);
      }
    }

    // 2. Lake water
    const lk = lakeNear(x, z);
    if (lk) {
      const lakeG = Math.min(lk.lk.level - h, -lk.edgeDistance);
      if (lakeG > ws.g) {
        ws.lv = lk.lk.level;
        ws.kind = 0;
        ws.flowX=ws.flowZ=0;
        ws.g = lakeG;
      }
    }

    // 3. Sea water
    if (h <= 0.05 && 0 - h > ws.g) {
      ws.lv = 0.0;
      ws.g = 0 - h;
    }

    return ws;
  }

  function waterAt(x, z, h) {
    waterSource(x, z, h);
    return ws.g > 0 ? ws.lv : NaN;
  }

  function nearWater(x, z, margin = 5) {
    if (natural(x, z) < margin) return true;
    const rv = queryRiversNear(x, z, margin + 12);
    if (rv && rv.d < rv.hw + margin) return true;
    const lk = lakeNear(x, z);
    if (lk && lk.edgeDistance < margin) return true;
    return false;
  }

  function cover(x, z) {
    const near = stampsNear(x, z);
    if (!near) return 0;
    let c = 0;
    for (const p of near) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) < p.E && Math.abs(dz) < p.E) {
        c = Math.max(c, sinkAt(dx, dz, p.E, p.ws));
      }
    }
    return c;
  }

  function levelAt(x, z, r = 30) {
    let s = 0, n = 0;
    for (let j = -r; j <= r; j += r / 2) {
      for (let i = -r; i <= r; i += r / 2) {
        s += natural(x + i, z + j);
        n++;
      }
    }
    return s / n;
  }

  function biomeAt(x, z, out = [8, 8, 0]) {
    const c = macro.getClimate(x, z);
    out[0] = c.biomeId;
    out[1] = c.biomeId;
    out[2] = 0;
    return out;
  }

  function surface(x, z, h, slope) {
    if (h === undefined) h = height(x, z);
    if (slope === undefined) slope = 0.1;
    const wet=waterAt(x,z,h),s=macro.getSurface(x,z,h,slope,wet);
    // lake shore: a ragged band of wet mud and pebbles just outside the water line (not a clean grass edge)
    if(!Number.isFinite(wet)){const lk=lakeNear(x,z);if(lk){
      const e=lk.edgeDistance+macro.nDetail.fbm(x/9+17,z/9-5,2)*4;
      if(e<20){const k=1-sm(4,20,e),wetK=1-sm(0,5,e),c0=LAKE_MUD[0]+(LAKE_WET[0]-LAKE_MUD[0])*wetK,c1=LAKE_MUD[1]+(LAKE_WET[1]-LAKE_MUD[1])*wetK,c2=LAKE_MUD[2]+(LAKE_WET[2]-LAKE_MUD[2])*wetK;
        s.r+=(c0-s.r)*k;s.g+=(c1-s.g)*k;s.b+=(c2-s.b)*k;if(k*.8>=(s.sand||0))s.sandCol=[c0,c1,c2];s.sand=Math.max(s.sand||0,k*.8);if(k>.4)return s;}}}
    if(Number.isFinite(wet) || h<3.2)return s;
    const steep=slope>.5;
    // Farm parcels used to remove trees without ever colouring their crops:
    // this left a bare halo around every village. Share the land-use result.
    if(!steep)use.styleSurface(s,x,z,h);
    const U=use.at(x,z,h,slope);
    // woods: the ground under them is the dark canopy colour, so forests read from the air too.
    // Steep wooded slopes too: skipping them left pale meadow corners that blurred into a misty halo
    // around every rock patch (corners are 4-16 m apart). Where there is rock, only the ground under it darkens.
    if(U.kind===2){
      // the canopy is patchy: darker hollows, fresher light-green stands, a few olive ones
      const a=macro.nDetail.fbm(x/70+3,z/70-8,2)*.5+.5,b=macro.nFine.fbm(x/260-4,z/260+9,2);
      const c0=CANOPY[0]+(CANOPY_LIGHT[0]-CANOPY[0])*a,c1=CANOPY[1]+(CANOPY_LIGHT[1]-CANOPY[1])*a,c2=CANOPY[2]+(CANOPY_LIGHT[2]-CANOPY[2])*a;
      const w=Math.max(0,Math.min(1,(b-.15)*3))*.6;
      const C0=c0+(CANOPY_WARM[0]-c0)*w,C1=c1+(CANOPY_WARM[1]-c1)*w,C2=c2+(CANOPY_WARM[2]-c2)*w;
      const k=(.55+.2*a)*Math.min(1,U.trees*52),rw=s.rock||0,R=s.rockCol;
      if(rw>.001&&R){
        if(rw<.999){const q=1/(1-rw),g0=(s.r-rw*R[0])*q,g1=(s.g-rw*R[1])*q,g2=(s.b-rw*R[2])*q;
          const n0=g0+(C0-g0)*k,n1=g1+(C1-g1)*k,n2=g2+(C2-g2)*k;
          s.r=n0+(R[0]-n0)*rw;s.g=n1+(R[1]-n1)*rw;s.b=n2+(R[2]-n2)*rw;s.groundCol=[n0,n1,n2];}
        return s;}
      s.r+=(C0-s.r)*k;s.g+=(C1-s.g)*k;s.b+=(C2-s.b)*k;return s;}
    if(steep)return s;
    if(U.crop && (U.kind===3 || U.kind===7)){
      const crop=U.crop.lin,k=U.kind===7?.45:.85;
      s.r+=(crop[0]-s.r)*k;s.g+=(crop[1]-s.g)*k;s.b+=(crop[2]-s.b)*k;
      s.rowC=U.rowC;s.rowS=U.rowS;s.rowK=U.rowK;s.edgeD=U.edgeD;
      // Grass painting must not erase pasture or crop colour at a distance.
      s.crop=1;
    }
    return s;
  }

  function colour(x, z, h, slope, wet) {
    const s = macro.getSurface(x, z, h, slope, wet);
    return [s.r, s.g, s.b, s.rock, s.sand];
  }

  // Spatial river and road interfaces matching continent-lines expectations
  const riversObj = {
    near: (x, z, r) => queryRiversNear(x, z, r || 25),
    get lines() {
      const list = [];
      for (const f of cache.features.values()) {
        for (const line of f.hydro.rivers) list.push(line);
      }
      return list;
    }
  };

  const roadIndexes = new Map();
  function roadIndex(x,z){
    const {rx,rz}=worldToRegion(x,z),key=`${rx},${rz}`;
    if(roadIndexes.has(key))return roadIndexes.get(key);
    const bins=new Map();
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)for(const rd of cache.getRegion(rx+dx,rz+dz).roads){
      const w=rd.roadClass===0?5.2:rd.roadClass===1?4.2:3.2;
      for(let k=1;k<rd.pts.length;k++){
        const p=rd.pts[k-1],q=rd.pts[k],seg={a:{x:p[0],z:p[1],w},b:{x:q[0],z:q[1],w},w};
        for(let bz=Math.floor(Math.min(p[1],q[1])/64);bz<=Math.floor(Math.max(p[1],q[1])/64);bz++)for(let bx=Math.floor(Math.min(p[0],q[0])/64);bx<=Math.floor(Math.max(p[0],q[0])/64);bx++){
          const key=`${bx},${bz}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(seg);
        }
      }
    }
    roadIndexes.set(key,bins);if(roadIndexes.size>16)roadIndexes.delete(roadIndexes.keys().next().value);
    return bins;
  }
  const roadsObj = {
    lines: [],
    linesNear: (x, z) => {
      const { rx, rz } = worldToRegion(x, z), lines = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        for (const rd of cache.getRegion(rx + dx, rz + dz).roads) {
          const w = rd.roadClass === 0 ? 5.2 : rd.roadClass === 1 ? 4.2 : 3.2;
          lines.push(rd.pts.map(p => ({ x: p[0], z: p[1], w, c: rd.roadClass })));
        }
      }
      return lines;
    },
    near: (x, z, r = 25) => {
      const bins=roadIndex(x,z),seen=new Set();let best=null;
      for(let bz=Math.floor((z-r)/64);bz<=Math.floor((z+r)/64);bz++)for(let bx=Math.floor((x-r)/64);bx<=Math.floor((x+r)/64);bx++)for(const seg of bins.get(`${bx},${bz}`)||[]){
        if(seen.has(seg))continue;seen.add(seg);
        const {a,b,w}=seg, res=distSeg(x,z,a.x,a.z,b.x,b.z);
        if(res.d<r && (!best||res.d<best.d))best={d:res.d,t:res.t,w,a,b};
      }
      return best;
    },
    piecesIn: (x0, z0, size) => {
      const cx = x0 + size / 2, cz = z0 + size / 2;
      cache.ensureAround(cx, cz);
      const { rx, rz } = worldToRegion(cx, cz);
      const currentLines = [];
      const got = new Map();

      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const reg = cache.getRegion(rx + dx, rz + dz);
          for (const rd of reg.roads) {
            if (!rd.pts || rd.pts.length < 2) continue;
            const w = rd.roadClass === 0 ? 5.2 : rd.roadClass === 1 ? 4.2 : 3.2;
            const c = rd.roadClass || 0;
            const line = rd.pts.map(p => ({ x: p[0], z: p[1], w, c }));
            const li = currentLines.length;
            currentLines.push(line);

            const ks = [];
            for (let k = 1; k < line.length; k++) {
              const mx = (line[k - 1].x + line[k].x) * 0.5;
              const mz = (line[k - 1].z + line[k].z) * 0.5;
              if (mx >= x0 && mx < x0 + size && mz >= z0 && mz < z0 + size) {
                ks.push(k);
              }
            }
            if (ks.length > 0) {
              got.set(li, ks);
            }
          }
        }
      }
      roadsObj.lines = currentLines;
      return got;
    }
  };

  const seaDist = (x, z) => Math.max(0, macro.coastAt(x, z));
  // Metres inland of the rock lip on both low shelves and tall headlands; 1e9 on sandy shores.
  // Called right after seaDist at the same point, so macro.coastAt reuses that height call.
  const cliffDist = (x, z) => { const d = macro.coastAt(x, z); return macro._cr > 0.22 ? d - macro.cliffLip(x, z) : 1e9; };
  const use = makeLandUse({
    seed: s,
    biomeAt,
    seaDist,
    cliffDist,
    rockAt: (x, z, h, slope) => macro.rockAt(x, z, h, slope),
    towns: { near: stampsNearFarm },
    roads: roadsObj,
    rivers: riversObj,
    nearWater
  });
  const setUseTune = use.setTune;
  use.tune.rivers = true;
  use.setTune = o => {
    if (o?.rivers != null && !!o.rivers !== cache.riversEnabled) {
      cache.riversEnabled = !!o.rivers;
      cache.cache.clear(); cache.features.clear(); cache.lru.length = 0;
      waterIndexes.clear(); roadIndexes.clear();
    }
    use.tune.rivers = cache.riversEnabled;
    setUseTune(o);
  };

  return {
    seed: s,
    mode: 'endless',
    macro,
    cache,
    stamps,
    stampsNear,
    stampsNearFarm,
    stampsChanged,
    natural,
    height,
    villageHeight,
    carveAt,
    waterSource,
    waterAt,
    nearWater,
    lakeLevelAt,
    lakeNear,
    levelAt,
    cover,
    biomeAt,
    surface,
    colour,
    rivers: riversObj,
    roads: roadsObj,
    use,
    settlementsIn: (minX, maxX, minZ, maxZ) => cache.getSettlementsIn(minX, maxX, minZ, maxZ),
    get villageSpecs() {
      // Return settlements in active 5x5 region area around (0,0)
      return cache.getSettlementsIn(-5000, 5000, -5000, 5000);
    }
  };
}
