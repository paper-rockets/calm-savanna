// Village planning without three.js, so it can run in a background worker (plan-worker.js) or on the main thread.
import { generateLayout } from '../layout.js';
import { scatterVillage } from '../cozy-scatter.js';
import { makeRng, hash } from '../rng.js';
import { obb, obbOverlap, Path } from '../geom.js';
import { extentFor, edgeMetric, edgeAt, wobbleSeed } from './village-plan.js';

// which way the sea lies from a coastal village, and how far the shore is (for its harbour)
function coastFor(land, spec) {
  let best = null;
  for (let a = 0; a < 24; a++) {
    const ang = a / 24 * Math.PI * 2, dx = Math.cos(ang), dz = Math.sin(ang);
    for (let d = 10; d < spec.E * 1.1; d += 6) {
      if (land.height(spec.x + dx * d, spec.z + dz * d) < 0.2) { if (!best || d < best.d) best = { d, ang }; break; }
    }
  }
  if (!best) return null;
  const c = Math.cos(best.ang), s = Math.sin(best.ang);
  return { cx: c, cz: s, tx: -s, tz: c, o: best.d };
}
// Villages that are not fishing villages but sit on the shore still get a few piers and moored boats.
// Local village coordinates (ground fn already offset). Own dice from the town seed, so the layout never changes.
function addShorePiers(L, land, spec, ground) {
  const coast = coastFor(land, spec);
  if (!coast || coast.o > spec.E * 0.8) return;
  const rp = makeRng(hash(spec.seed, 'shore-piers'));
  const want = spec.size === 'small' ? 1 : 2 + (rp.chance(0.5) ? 1 : 0);
  const { cx, cz, tx, tz } = coast;
  for (let k = 0, made = 0; k < want * 3 && made < want; k++) {
    const u = (k % 3 - 1) * 24 + rp.range(-8, 8) + (k >= 3 ? 12 : 0);
    let so = null;
    for (let o = Math.max(0, coast.o - 40); o < coast.o + 60; o += 1.5) {
      if (ground(tx * u + cx * o, tz * u + cz * o) < 0.3) { so = o; break; }
    }
    if (so === null || so > spec.E * 0.9 || so < 6) continue;
    const dry = ground(tx * u + cx * (so - 5), tz * u + cz * (so - 5));
    if (dry < 0.6) continue;                                // a marsh or shallow flat, not a landing place
    const da = Math.atan2(cz, cx) + rp.range(-0.15, 0.15), dx = Math.cos(da), dz = Math.sin(da);
    const len = rp.range(15, 24);
    const bx = tx * u + cx * (so - 1.5), bz = tz * u + cz * (so - 1.5);
    const o = obb(bx + dx * len / 2, bz + dz * len / 2, Math.atan2(dx, dz), 1.3, len / 2);
    if (L.buildings.some(b => obbOverlap(o, b.o, 1.5))) continue;
    if (L.piers.some(p => Math.hypot(p.x - o.x, p.z - o.z) < 14)) continue;
    if (ground(bx + dx * len, bz + dz * len) > -0.3) continue;   // must end in real water
    L.piers.push({ x: o.x, z: o.z, rot: Math.atan2(dx, dz), len, w: 2.6 }); made++;
    const side = rp.sign(), s = rp.range(0.9, 1.5), t = rp.range(0.25, 0.4) * len;
    L.boats.push({ x: o.x + dx * t + o.ux * side * (1.3 + 1.1 * s), z: o.z + dz * t + o.uz * side * (1.3 + 1.1 * s), rot: Math.atan2(dx, dz) + (rp.chance(0.5) ? Math.PI : 0), s, moored: true });
  }
}
// points every 1.5 m: the village cuts its channel as circles around each point, so the map's ~6 m spacing
// left humps between them and the water showed as a row of puddles
function dense(P, step = 1.5, V) {
  const out = [P[0]], lv = V ? [V[0]] : null;
  for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) {
      out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
      if (lv) lv.push(V[i - 1] + (V[i] - V[i - 1]) * k / n);
    }
  }
  return lv ? { pts: out, levels: lv } : out;
}
// the real rivers that cross the village square, in the village's own coordinates
function riversFor(land, spec, E) {
  if (!land.rivers) return [];
  const out = [];
  for (const L of land.rivers.lines) {
    let run = [];
    // the land owns the water: every point carries the land's own water level there (waterAt, else the line's level)
    const flush = () => {
      if (run.length > 3) {
        const lv = run.map(p => { const w = land.waterAt(p.x, p.z); return w === w ? w : p.lv; });
        const d = dense(run.map(p => [p.x - spec.x, p.z - spec.z]), 1.5, lv);
        out.push({ pts: d.pts, levels: d.levels, hw: Math.max(...run.map(p => p.hw)) });   // widest point: houses and trees keep clear of all of it
      }
      run = [];
    };
    for (const p of L) { if (Math.abs(p.x - spec.x) < E && Math.abs(p.z - spec.z) < E) run.push(p); else flush(); }
    flush();
  }
  return out;
}

// is there lake water here (world coordinates)? the map's lake level, and the ground sits at or under it
function lakeHere(land, ground, x, z) {
  if (!land.lakeLevelAt) return false;
  const lv = land.lakeLevelAt(x, z);
  return lv === lv && ground(x, z) < lv + 0.4;
}
// wet spots of the village square on a 16 m grid, as zones in the village's own coordinates
function lakeZones(land, ground, spec, E) {
  const out = [];
  if (!land.lakeLevelAt) return out;
  for (let z = -E; z <= E; z += 16) for (let x = -E; x <= E; x += 16) if (lakeHere(land, ground, spec.x + x, spec.z + z)) out.push({ x, z, r: 7 });
  return out;
}

// the five land-reading functions of a village's plan, in the village's own coordinates (rebuilt on the main thread after a worker plan)
export function cfgFunctions(land, spec) {
  const ox = spec.x, oz = spec.z, ground = land.villageHeight || land.height;
  return {
    heightFn: (x, z) => ground(ox + x, oz + z),
    surfaceFn: land.mode==='endless'?(x,z,h,slope)=>land.surface(ox+x,oz+z,h,slope):undefined,
    waterFn: (x, z) => land.waterAt(ox + x, oz + z),   // bridges reach dry bank (layout.js addBridge)
    carveFn: land.carveAt ? (x, z, h) => land.carveAt(ox + x, oz + z, h) : undefined,   // and its own channel shape (world.js)
    lakeFn: (x, z) => lakeHere(land, ground, ox + x, oz + z),
  };
}
export function planVillage(land, spec, style) {
    const ox = spec.x, oz = spec.z;
    const Eplan = spec.Eplan || extentFor(spec.size, spec.type);
    let type = spec.type, coast = null;
    if (type === 'fishing') { coast = coastFor(land, spec); if (!coast) type = 'street'; }
    const ground = land.villageHeight || land.height;
    let roadAngles = spec.roadAngles;
    const approaches=[];
    if (land.roads?.linesNear) {
      roadAngles=[];
      for(const line of land.roads.linesNear(ox,oz)) {
        for(const points of [line,line.slice().reverse()]) {
          if(land.mode==='endless') {
            // Detect actual inward boundary crossings, including roads passing
            // through a manually placed settlement rather than ending there.
            for(let k=1;k<points.length;k++) {
              const dist=p=>Math.hypot(p.x-ox,p.z-oz);
              if(dist(points[k-1])<=spec.E*1.05||dist(points[k])>spec.E*1.05)continue;
              let end=k;while(end+1<points.length&&dist(points[end+1])<=spec.E*1.05)end++;
              const local=points.slice(k-1,end+1).map(p=>[p.x-ox,p.z-oz]);
              if(!local.some(p=>Math.hypot(...p)<=spec.E*.84))continue;
              if(approaches.some(a=>Math.hypot(a.points[0][0]-local[0][0],a.points[0][1]-local[0][1])<1))continue;
              approaches.push({width:points[k].w,points:local});
              const p=local.find(p=>Math.hypot(...p)<spec.E*.9),a=Math.atan2(p[1],p[0]);
              if(!roadAngles.some(b=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<.5))roadAngles.push(a);
            }
          } else {
            if(!points.length||Math.hypot(points[0].x-ox,points[0].z-oz)>spec.E*.6)continue;
            const p=points.find(p=>Math.hypot(p.x-ox,p.z-oz)>spec.E*.8);
            if(p){const a=Math.atan2(p.z-oz,p.x-ox);if(!roadAngles.some(b=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<.5))roadAngles.push(a);}
          }
        }
      }
    }
    const cfg = {
      seed: spec.seed, size: spec.size, type, theme: (style && spec.id.startsWith('town_')) ? style : spec.theme, season: 'summer', time: 'noon',
      trees: 0.6, hills: 0.35, autoFeatures: true, features: {}, restyle: {},
      roadOrigin:[ox,oz],
      ...cfgFunctions(land, spec),   // heightFn, surfaceFn, waterFn, carveFn, lakeFn (functions cannot cross to the main thread)
      nature: false, edgeTrees:true, fieldDensity:.45, // small copses fill unused plots; countryside continues beyond them
      clipR: spec.E * 0.85,
      rivers: riversFor(land, spec, Eplan),           // the REAL rivers (also stops it inventing its own)
      riverWater: false,                              // the land's own water surface draws the river water through the village
      seaWater: false,                                // and the sea: the village's own sea square showed as a pale patch
      animateBoats: true,
      lakes: lakeZones(land, ground, spec, Eplan),
      roadAngles,
      regionalApproaches:land.mode==='endless'?approaches:undefined,
      coast: coast || undefined,
    };
    const L = generateLayout(cfg);
    if(land.mode==='endless')for(const rd of L.roads){
      if(rd.external||rd.kind==='quay'||rd.kind==='ring'||rd.path.pts.length<2)continue;
      let lo=0,hi=rd.path.len;
      for(const end of [0,1]){
        const p=rd.path.at(end?rd.path.len:0);
        if(Math.hypot(p.x,p.z)<spec.E*.7)continue;
        const a=Math.atan2(p.z,p.x);
        if(roadAngles?.some(b=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<.55))continue;
        const access=L.buildings.map(b=>rd.path.nearest(b.x,b.z)).filter((q,i)=>q.d<L.buildings[i].o.br+rd.width+6).map(q=>q.s);
        if(!access.length)continue;
        if(end)hi=Math.min(hi,Math.max(...access)+12);else lo=Math.max(lo,Math.min(...access)-12);
      }
      if(hi>lo+5 && (lo>0||hi<rd.path.len)){
        const pts=[[rd.path.at(lo).x,rd.path.at(lo).z]];
        rd.path.pts.forEach((p,i)=>{if(rd.path.cum[i]>lo && rd.path.cum[i]<hi)pts.push(p);});
        const p=rd.path.at(hi);pts.push([p.x,p.z]);rd.path=new Path(pts);
      }
    }
    if (type !== 'fishing') addShorePiers(L, land, spec, cfg.heightFn);
    // keep only fields that sit inside the village's own ground (the land's farm ring carries on outside)
    const s = wobbleSeed(spec.id);
    L.fields = L.fields.filter(f => [[f.o.hw, f.o.hd], [-f.o.hw, f.o.hd], [f.o.hw, -f.o.hd], [-f.o.hw, -f.o.hd]].every(([a, b]) => {
      const x = f.o.x + a * f.o.ux + b * f.o.vx, z = f.o.z + a * f.o.uz + b * f.o.vz;
      return edgeMetric(x, z, spec.E) < edgeAt(x, z, s) - 0.04;
    }));
    scatterVillage(L);
    return {L,cfg};
}
