// VILLAGE PLANNER
// Pure data, no 3D here: it decides where the streets, squares, houses, fields, trees and props go.
// The flight game can later call generateLayout() with its own height function.
import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { keepOffRivers, trimWetEnds, riverAtPaths, CROSS_SIN } from './water-rules.js';

import { connectHomes } from './cozy-paths.js';
import { dressRoadEdges } from './cozy-roads.js';
import { applyPlotGrid, assignPlots, plotFor } from './cozy-plots.js';
import { shapeFields } from './cozy-fields.js';
import { scatterVillage } from './cozy-scatter.js';

import { placeVillageProps } from './layout-props.js';
import { placeVillageNature } from './layout-nature.js';
import { placeGroundLots } from './layout-ground-lots.js';
import { planVillageStreets } from './layout-streets.js';
import { Space } from './layout-space.js';
import { placeVillageHomes } from './layout-houses.js';
import { placeVillageLandmarks } from './layout-landmarks.js';
const TAU = Math.PI * 2;
const HOUSEY = new Set(['house', 'cottage', 'townhouse', 'farmhouse', 'inn', 'hall', 'bakery']);

function pickThemeFor(type, r) {
  if (type === 'fishing') return r.weighted({ seaside: 5, mediterranean: 3, nordic: 2, meadow: 1, dutch: 1, greek: 3, japan: 2 });
  if (type === 'hilltop') return r.weighted({ mediterranean: 3, meadow: 2, storybook: 2, alpine: 2, candy: 1, greek: 2, cotswold: 1, japan: 1 });
  if (type === 'hamlet') return r.weighted({ meadow: 3, alpine: 2, storybook: 2, nordic: 2, dutch: 1, candy: 1, cotswold: 2, japan: 1.5, desert: 1 });
  return r.weighted({ meadow: 3, seaside: 2, storybook: 2, alpine: 1.5, mediterranean: 2, nordic: 1.5, dutch: 1.5, candy: 1, japan: 1.5, greek: 1.5, desert: 1, cotswold: 1.5 });
}

function wander(rng, x, z, ang, length, curv = 0.25, step = 5) {
  const pts = [[x, z]];
  let a = ang, turn = 0;
  for (let d = 0; d < length; d += step) {
    turn = turn * 0.7 + (rng() - 0.5) * curv;
    a += turn;
    x += Math.cos(a) * step; z += Math.sin(a) * step;
    pts.push([x, z]);
  }
  return pts;
}
function throughRoad(rng, ang, len, curv, cx = 0, cz = 0) {
  const a = wander(rng, cx, cz, ang + Math.PI, len, curv);
  const b = wander(rng, cx, cz, ang, len, curv);
  return a.reverse().concat(b.slice(1));
}

export function generateLayout(cfg) {
  const seed = cfg.seed >>> 0;
  const rp = makeRng(hash(seed, 'plan'));
  const N = Math.round(cfg.size);
  const type = cfg.type === 'auto' ? typeForSize(N, rp) : cfg.type;
  const themeKey = cfg.theme === 'random' ? pickThemeFor(type, rp) : cfg.theme;
  const T = THEMES[themeKey];
  const feat = cfg.autoFeatures
    ? autoFeatures(type, themeKey, cfg.season, cfg.time, N, makeRng(hash(seed, 'feat', type)))
    : { ...cfg.features };
  if (type === 'fishing') feat.river = false;
  if (type === 'river') feat.river = true;
  if (type === 'cluster' && N <= 2) for (const k of ['church','windmill','tower','river','fields','market','walls','castle','ruins']) feat[k] = false;
  if(type==='farm')for(const k of ['church','tower','market','walls','castle','ruins','school'])feat[k]=false;
  const town = type === 'market' || N >= 60;

  const noise = makeNoise(hash(seed, 'noise'));
  let R = 24 + Math.sqrt(N) * 10.5;
  if (town) R *= 0.85;
  if (type === 'hamlet') R *= 1.3;
  const E = Math.round(R * 1.6 + 26);

  const L = {
    seed, type, themeKey, season: baseSeason(cfg.season), look: cfg.season, feat, N, R, E, town,
    name: villageName(themeKey, makeRng(hash(seed, 'name'))),
    roads: [], plazas: [], ponds: [], river: null, coast: null, hillH: 0,
    buildings: [], gardens: [], fields: [], yards: [], churchyards: [],
    trees: [], rocks: [], props: [], fences: [], piers: [], boats: [], bridges: [], walls: null, paths: [],
  };
  if (type === 'fishing') {
    const a = rp() * TAU;
    L.coast = cfg.coast || { cx: Math.cos(a), cz: Math.sin(a), tx: -Math.sin(a), tz: Math.cos(a), o: R * 0.3 };
  }
  L.heightFn = !!cfg.heightFn;
  L.surfaceFn=cfg.surfaceFn;L.roadOrigin=cfg.roadOrigin;
  L.clipR = cfg.clipR;
  L.waterFn = cfg.waterFn;
  L.lakeFn = cfg.lakeFn;
  const wigK = cfg.coastWig ?? 1;
  if (type === 'hilltop') L.hillH = 12 + cfg.hills * 14;
  // cfg.heightFn lets a big world (e.g. a whole island) supply its own ground height, in village-local metres
  const h0 = cfg.heightFn || makeBaseHeight({ hills: cfg.hills, hillH: L.hillH, coast: L.coast }, noise, R, E);
  L.h0 = h0; L.noise = noise;
  const S = new Space(L, h0, noise);
  const slopeLim = type === 'hilltop' ? 4.5 : 2.6 + cfg.hills * 1.2;
  // rivers that come with their own water level belong to the big world: it owns them (see step 1)
  const landWater = !!(cfg.rivers && cfg.rivers.some(rv => rv.levels));
  let landRiverAt = null;

  // ---------------- helpers ----------------
  function addRoad(pts, width, kind, surface, closed = false) {
    let sm = chaikin(pts, 2, closed);
    // a big world's own rivers: streets only cross them (one short bridge), never run along inside them or end in them
    if (landRiverAt) {
      sm = keepOffRivers(resample(sm, 1.5), landRiverAt, width / 2);
      if (!closed) sm = trimWetEnds(sm, landRiverAt);
      if (sm.length < 2) return null;
    }
    if (cfg.clipR || cfg.heightFn) {
      const ok = p => (!cfg.clipR || Math.hypot(p[0], p[1]) < cfg.clipR) && (!cfg.heightFn || h0(p[0], p[1]) > 0.8) && (!cfg.lakeFn || !cfg.lakeFn(p[0], p[1]));
      const pieces = []; let cur = [];
      for (const p of resample(sm, 1.5)) { if (ok(p)) cur.push(p); else { if (cur.length > 8) pieces.push(cur); cur = []; } }
      if (cur.length > 8) pieces.push(cur);
      if (!pieces.length) return null;
      if (pieces.length > 1 || pieces[0].length < resample(sm, 1.5).length) {
        // keep the piece that passes closest to the village centre, plus any other long piece
        const dmin = pc => Math.min(...pc.map(p => Math.hypot(p[0], p[1])));
        pieces.sort((x, y) => dmin(x) - dmin(y));
        let first = null;
        for (const pc of pieces) {
          if (pc !== pieces[0] && pc.length < 20) continue;
          const r0 = makeRoad(pc, width, kind, surface);
          if (!first) first = r0;
        }
        return first;
      }
    }
    return makeRoad(resample(sm, 1.5), width, kind, surface);
  }
  function makeRoad(pts, width, kind, surface) {
    const path = new Path(pts);
    const r = { id: L.roads.length, path, width, kind, surface: surface || (kind === 'track' ? 'dirt' : T.road), townSurface: null };
    if ((kind === 'main' || kind === 'ring' || kind === 'street') && (town || N >= 25)) r.townSurface = T.street;
    if (kind === 'quay') { r.surface = 'paving'; r.townSurface = 'paving'; }
    L.roads.push(r);
    S.addPath(path, width / 2, 'road', r);
    return r;
  }
  function closedRing(cx, cz, rad, n, jitter, rng) {
    const pts = [];
    const aspectX = 1 + (rng() - 0.5) * 0.45;
    const aspectZ = 1 + (rng() - 0.5) * 0.45;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rr = rad * (1 + (rng() - 0.5) * (jitter + 0.2));
      pts.push([cx + Math.cos(a) * rr * aspectX, cz + Math.sin(a) * rr * aspectZ]);
    }
    return pts;
  }
  function nearOtherRoad(x, z, r, except) {
    return S.circ.query(x, z, r + 4, c => c.tag === 'road' && c.ref !== except && Math.hypot(c.x - x, c.z - z) < c.r + r);
  }
  function branch(road, t0, t1, width, len, curv = 0.3, kind = 'lane', surface) {
    if (!road) return null;
    for (let tries = 0; tries < 12; tries++) {
      const s = road.path.len * rp.range(t0, t1);
      const p = road.path.at(s);
      if (Math.hypot(p.x, p.z) > R * 1.1) continue;
      const side = rp.sign();
      const ang = Math.atan2(p.nz * side, p.nx * side) + rp.range(-0.35, 0.35);
      const pts = wander(rp, p.x, p.z, ang, len, curv);
      const q = pts[Math.min(3, pts.length - 1)];
      if (nearOtherRoad(q[0], q[1], 6, road)) continue;
      const q2 = pts[Math.min(6, pts.length - 1)];
      if (nearOtherRoad(q2[0], q2[1], 5, road)) continue;
      return addRoad(pts, width, kind, surface);
    }
    return null;
  }
  function addPlaza(x, z, r, kind, rot = 0) {
    const p = { x, z, r, kind, rot, surface: kind === 'green' ? 'grass' : (kind === 'quay' ? 'paving' : T.square) };
    L.plazas.push(p);
    S.addZone(x, z, kind === 'green' ? r : r - 0.5, kind === 'green' ? 'green' : 'plaza');
    return p;
  }
  function addBuilding(kind, o, extra = {}) {
    const b = { id: L.buildings.length, kind, x: o.x, z: o.z, rot: o.rot, w: o.hw * 2, d: o.hd * 2, o, doorX: 0, ...extra };
    if (HOUSEY.has(kind) && b.doorX === 0 && !extra.doorFixed) {
      if (kind === 'cottage' || kind === 'house' || kind === 'farmhouse') {
        b.doorX = b.w > 6.5 ? rp.pick([-1, 0, 0, 1]) * (b.w / 2 - 1.6) : 0;
      } else if (kind === 'townhouse') b.doorX = rp.chance(0.5) ? 0 : rp.sign() * (b.w / 2 - 1.2);
    }
    if (T.savanna && HOUSEY.has(kind)) b.doorX = 0;
    L.buildings.push(b);
    S.addRect(o, 'building');
    return b;
  }
  function dimsFor(kind) {
    switch (kind) {
      case 'townhouse': return { w: rp.range(4.8, 6.6), d: rp.range(8, 10.5), setback: rp.range(0.5, 1.1), margin: 0.12, gap: town ? rp.range(0.15, 0.6) : rp.range(0.3, 2.5) };
      case 'house': return { w: rp.range(7, 9.6), d: rp.range(6, 8), setback: rp.range(1.8, 4.5), margin: 1.2, gap: town ? rp.range(0.8, 3) : rp.range(2, 6) };
      case 'cottage': return { w: rp.range(5.6, 7.4), d: rp.range(4.6, 5.8), setback: rp.range(2.5, 6), margin: 1.6, gap: rp.range(2.5, 8) };
      case 'farmhouse': return { w: rp.range(11, 14), d: rp.range(6.5, 8), setback: rp.range(5, 9), margin: 3, gap: rp.range(6, 14) };
      case 'inn': return { w: rp.range(11, 13), d: rp.range(8, 9.5), setback: rp.range(1.5, 3), margin: 1.2, gap: 2 };
      case 'hall': return { w: rp.range(13, 16), d: rp.range(9, 11), setback: 1.2, margin: 1, gap: 2 };
      default: return { w: 6, d: 6, setback: 2, margin: 1, gap: 2 };
    }
  }
  function pickKind(dc) {
    if (type === 'cluster') return 'cottage';
    if (type === 'hamlet') return rp.weighted({ cottage: 3, house: 2 });
    if (town) {
      if (dc < 0.55) return rp.chance(0.85) ? 'townhouse' : 'house';
      if (dc < 0.85) return rp.chance(0.4) ? 'townhouse' : 'house';
      return rp.weighted({ house: 2, cottage: 2, farmhouse: 1 });
    }
    if (dc < 0.35) return rp.weighted({ townhouse: N > 25 ? 3 : 1, house: 4 });
    if (dc < 0.7) return rp.weighted({ house: 3, cottage: 3 });
    return rp.weighted({ cottage: 3, house: 1, farmhouse: 1.2 });
  }
  // street houses are not set out with a ruler: a small turn and a varied distance from the road per house.
  // Own dice (rj), so the rest of the plan rolls the same; terraced town houses stay square to the street.
  const rj = makeRng(hash(seed, 'lot-jitter'));
  const LOT_TURN = { cottage: 0.2, farmhouse: 0.22, house: 0.11, inn: 0.05, hall: 0.03 };
  const LOT_BACK = { cottage: 2.5, farmhouse: 3, house: 1.6, inn: 0.6 };
  function lotAt(road, s, side, kind, dims, opt = {}) {
    const p = road.path.at(s);
    let turn = 0, extraBack = 0;
    if (opt.jitter) {
      const k = town ? 0.45 : 1;
      turn = (rj() * 2 - 1) * (LOT_TURN[kind] || 0) * k;
      extraBack = rj() * (LOT_BACK[kind] || 0) * k;
    }
    const setback = dims.setback + extraBack;
    const back = road.width / 2 + setback + dims.d / 2 + Math.abs(Math.sin(turn)) * dims.w / 2;   // turned corner stays off the road
    const cx = p.x + p.nx * side * back, cz = p.z + p.nz * side * back;
    const rot = Math.atan2(-p.nx * side, -p.nz * side) + turn;
    const o = obb(cx, cz, rot, dims.w / 2, dims.d / 2);
    if (L.plotMode==='grid' && HOUSEY.has(kind) && !plotFor(L,o)) return null;
    if (!S.rectFree(o, { margin: dims.margin, slope: opt.slope ?? slopeLim })) return null;
    return addBuilding(kind, o, { road: road.id, frontSpace: setback, ...opt.extra });
  }
  function houseCount() { return L.buildings.filter(b => HOUSEY.has(b.kind)).length; }
  function placeRing(pz, kinds, count = 999, extra = {}) {
    let a = rp() * TAU, placed = 0, walked = 0;
    const maxWalk = (pz.kind === 'green' || town) ? TAU * 0.6 : TAU * 0.45;
    while (walked < maxWalk && placed < count) {
      const kind = typeof kinds === 'function' ? kinds() : kinds;
      const dims = dimsFor(kind);
      const off = pz.kind === 'green' ? pz.r + 5.4 : pz.r;
      const rad = off + dims.setback + dims.d / 2;
      const o = obb(pz.x + Math.cos(a) * rad, pz.z + Math.sin(a) * rad, Math.atan2(-Math.cos(a), -Math.sin(a)), dims.w / 2, dims.d / 2);
      let step;
      if (S.rectFree(o, { margin: dims.margin, slope: slopeLim })) {
        addBuilding(kind, o, { plaza: L.plazas.indexOf(pz), frontSpace: dims.setback, ...extra });
        placed++;
        step = (dims.w + dims.gap) / (off + dims.setback);
      } else step = 2 / (off + dims.setback);
      a += step; walked += step;
    }
    return placed;
  }

  // ---------------- 1. river ----------------
  if (cfg.rivers || cfg.lakes) {
    feat.river = false;
    let near = null;
    const all = [];
    for (const rv of cfg.rivers || []) {
      const path = new Path(rv.pts);
      S.addPath(path, rv.hw + 2.5, 'river');
      const river = { path, hw: rv.hw, external: true };
      if (rv.levels) { river.levels = rv.levels.slice(); river.fixed = true; }   // the big world's own water level, point by point
      all.push(river);
      const d = path.nearest(0, 0).d;
      if (d < R * 1.2 && (!near || d < near.d)) near = { d, river };
    }
    if (near) L.river = near.river;
    // big world: EVERY river crossing the village is carved, kept clear and bridged (not only the nearest one)
    if (landWater) { L.rivers = all; landRiverAt = riverAtPaths(all); }
    for (const lk of cfg.lakes || []) S.addZone(lk.x, lk.z, lk.r * 1.3 + 4, 'lake');
  }
  if (type === 'river' && !L.river) feat.river = true;
  if (feat.river) {
    const ang = rp() * TAU;
    const off = type === 'river' ? 0 : (type === 'hilltop' ? 0.95 : rp.range(0.35, 0.6)) * R * rp.sign();
    const cx = -Math.sin(ang) * off, cz = Math.cos(ang) * off;
    const pts = throughRoad(rp, ang, E * 1.45, 0.16, cx, cz);
    const hw = type === 'river' ? rp.range(4.5, 6.5) : rp.range(3, 4.8);
    L.river = { path: new Path(resample(chaikin(pts, 3), 1.5)), hw };
    S.addPath(L.river.path, hw + 2.5, 'river');
  }

  const C={L, S, cfg, seed, rp, N, type, town, themeKey, T, feat, noise, R, E, h0, wigK, slopeLim, HOUSEY, addRoad, addBuilding, branch, closedRing, addPlaza, wander, throughRoad, lotAt, dimsFor, pickKind, houseCount, placeRing};
  planVillageStreets(C);
  applyPlotGrid(L, S);

  // Reserve actual regional entrances before any lots or fields are placed.
  // One owner: village ground inside .84E, regional ribbons outside 1.05E,
  // with the unchanged regional centreline spanning the short gap.
  if (cfg.regionalApproaches?.length) {
    const radius=cfg.clipR/.85;
    for(const road of L.roads){
      if(road.kind==='ring'||road.kind==='quay')continue;
      const pts=road.path.pts.filter(p=>Math.hypot(...p)<radius*.60);
      if(pts.length>=2)road.path=new Path(pts);
    }
    const streets=[...L.roads];L.entrances=[];
    for(const approach of cfg.regionalApproaches){
      const inside=approach.points.filter(p=>Math.hypot(...p)<=radius*.84);
      let best=null;
      for(let k=0;k<inside.length;k++)for(const street of streets){
        const q=street.path.nearest(...inside[k]);
        const link=resample([...inside.slice(0,k+1),[q.x,q.z]],1);
        if(link.some(p=>!S.onLand(...p,0)||L.buildings.some(b=>circleObb(...p,approach.width/2+.4,b.o))))continue;
        const score=q.d+k*.035;
        if(!best||score<best.score)best={k,q,score};
      }
      let pts;
      if(best){pts=inside.slice(0,best.k+1);pts.push([best.q.x,best.q.z]);}
      else if(inside.length){
        // Farm buildings already exist at this stage. Route around their padded
        // corners rather than abandoning an incoming road at the village edge.
        const start=inside[0],targets=streets.map(r=>r.path.nearest(...start));
        const nodes=[start,...targets.map(q=>[q.x,q.z])];
        for(const b of L.buildings){const pad=approach.width/2+1;nodes.push(...obbCorners(obb(b.o.x,b.o.z,b.o.rot,b.o.hw+pad,b.o.hd+pad)));}
        const safe=(a,b)=>resample([a,b],1).every(p=>S.onLand(...p,0)&&!L.buildings.some(b=>circleObb(...p,approach.width/2+.4,b.o)));
        const dist=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),done=new Set();dist[0]=0;
        let finish=-1;
        for(let n=0;n<nodes.length;n++){
          let at=-1;for(let k=0;k<nodes.length;k++)if(!done.has(k)&&(at<0||dist[k]<dist[at]))at=k;
          if(at<0||!Number.isFinite(dist[at]))break;
          if(at>0&&at<=targets.length){finish=at;break;}
          done.add(at);
          for(let k=1;k<nodes.length;k++)if(!done.has(k)){
            const d=dist[at]+Math.hypot(nodes[k][0]-nodes[at][0],nodes[k][1]-nodes[at][1]);
            if(d<dist[k]&&safe(nodes[at],nodes[k])){dist[k]=d;prev[k]=at;}
          }
        }
        if(finish>=0){pts=[];for(let k=finish;k>=0;k=prev[k])pts.unshift(nodes[k]);}
      }
      if(!pts||pts.length<2)continue;
      const rd=makeRoad(resample(pts,1.5),approach.width,'main','dirt');rd.external=true;rd.townSurface=null;
      L.entrances.push({width:approach.width,points:approach.points.slice(0,approach.points.indexOf(inside[0])+1)});
    }
    for(const rd of L.roads){rd.surface='dirt';rd.townSurface=null;rd.worldShoulder=true;}
    // Clear the old road reservations after shortening generated approaches.
    // Otherwise phantom corridors keep nearby fields and copses unnaturally bare.
    const keep=new Set();for(const items of S.circ.map.values())for(const c of items)if(c.tag!=='road')keep.add(c);
    S.circ=new Grid(8);for(const c of keep)S.circ.insert(c,c.x,c.z,c.r);
    for(const rd of L.roads)S.addPath(rd.path,rd.width/2,'road',rd);
  }

  // ---------------- 3. bridges ----------------
  // big world: one rule for every river and every street. A bridge only where the street really crosses
  // (dry bank on one side, dry bank on the other, at a decent angle), spanning bank to bank, never on top of another bridge.
  for (const rv of landWater ? L.rivers : (L.river ? [L.river] : [])) {
    for (const r of L.roads) {
      const P = r.path;
      let inRun = false, best = null, s0 = 0;
      for (let s = 0; s <= P.len; s += 1) {
        const p = P.at(s);
        const q = rv.path.nearest(p.x, p.z);
        if (q.d < rv.hw + 1.5) {
          if (!inRun) { inRun = true; best = null; s0 = s; }
          if (!best || q.d < best.q.d) best = { p, q, s };
        } else if (inRun) {
          inRun = false;
          if (best) addBridge(rv, r, best, s0, s);
        }
      }
      if (inRun && best) addBridge(rv, r, best, s0, P.len + 1);
    }
  }
  function addBridge(rv, r, { p, q }, s0, s1) {
    const rt = rv.path.at(q.s);
    const sin = Math.abs(p.tx * rt.tz - p.tz * rt.tx) || 1;
    if (landWater) {
      if (s0 <= 0 || s1 > r.path.len) return;                        // the street ends in the water: no bridge to nowhere
      const side = s => { const a = r.path.at(s), n = rv.path.nearest(a.x, a.z), t = rv.path.at(n.s); return Math.sign((a.x - n.x) * -t.tz + (a.z - n.z) * t.tx); };
      if (side(s0 - 1.5) === side(s1 + 1.5)) return;                  // dips into the water and back out on the same side
      if (sin < CROSS_SIN * 0.8) return;
    }
    // long enough to reach dry bank on both sides, also when the road crosses at a slant
    let len = Math.min(48, (rv.hw * 2 + 7) / Math.max(0.35, sin)), bx = p.x, bz = p.z;
    // a big world knows where its water really is (cfg.waterFn: level, or NaN when dry): reach dry bank on both sides
    if (cfg.waterFn) {
      const dry = (t) => { const w = cfg.waterFn(p.x + p.tx * t, p.z + p.tz * t); return w !== w; };
      let a = 0, b = 0;
      while (a < 70 && !dry(-a)) a += 0.5;
      while (b < 70 && !dry(b)) b += 0.5;
      if (a < 70 && b < 70) { len = Math.max(len * 0.5, a + b + 4); bx = p.x + p.tx * (b - a) / 2; bz = p.z + p.tz * (b - a) / 2; }
      if (landWater) len = Math.min(len, (rv.hw * 2 + 8) / sin + 4);
    }
    const br = { x: bx, z: bz, rot: Math.atan2(p.tx, p.tz), len, w: r.width + 0.8, road: r.id, kind: (themeKey === 'nordic' || themeKey === 'alpine' || r.kind === 'track' || r.kind === 'lane') ? 'wood' : 'stone' };
    if (landWater) {
      const o = obb(br.x, br.z, br.rot, br.w / 2, br.len / 2);
      if (L.bridges.some(b => obbOverlap(o, obb(b.x, b.z, b.rot, b.w / 2, b.len / 2), 1))) return;   // the earlier (bigger) street keeps its bridge
    }
    L.bridges.push(br);
  }

  // ---------------- 4. town walls (before houses so nothing is built on them) ----------------
  if (feat.walls && type !== 'fishing' && type !== 'hamlet') {
    const Rw = R * (type === 'hilltop' ? 0.62 : 0.74);
    const nv = rp.int(9, 13);
    const verts = [];
    for (let i = 0; i < nv; i++) {
      const a = (i / nv) * TAU + rp.range(-0.12, 0.12);
      const rr = Rw * rp.range(0.9, 1.1);
      verts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    const segs = [], towers = [], gates = [];
    for (let i = 0; i < nv; i++) {
      const a = verts[i], b = verts[(i + 1) % nv];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
      let runStart = null;
      const flush = (t) => { if (runStart !== null && t - runStart > 1.5) segs.push({ a: [a[0] + tx * runStart, a[1] + tz * runStart], b: [a[0] + tx * t, a[1] + tz * t] }); runStart = null; };
      for (let t = 0; t <= len; t += 0.5) {
        const x = a[0] + tx * t, z = a[1] + tz * t;
        let gap = false, road = null;
        S.circ.query(x, z, 8, c => {
          if ((c.tag === 'road' || c.tag === 'river') && Math.hypot(c.x - x, c.z - z) < c.r + 1.6) { gap = true; if (c.tag === 'road') road = c; return true; }
        });
        if (gap) {
          flush(t);
          if (road && road.ref && road.ref.kind !== 'quay' && !gates.some(g => Math.hypot(g.x - x, g.z - z) < 12)) {
            const p = road.ref.path.at(road.s);
            gates.push({ x: p.x, z: p.z, rot: Math.atan2(p.tx, p.tz), w: road.ref.width + 1.5 });
          }
        } else if (runStart === null) runStart = t;
      }
      flush(len);
      const v = verts[i];
      if (!S.circ.query(v[0], v[1], 8, c => (c.tag === 'road' || c.tag === 'river') && Math.hypot(c.x - v[0], c.z - v[1]) < c.r + 3.5)) towers.push(v);
    }
    L.walls = { segs, towers, gates, h: rp.range(5, 6.5) };
    for (const s of segs) {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      for (let t = 0; t <= len; t += 1.5) S.addCircle(s.a[0] + (s.b[0] - s.a[0]) * t / len, s.a[1] + (s.b[1] - s.a[1]) * t / len, 1.5, 'wall');
    }
    for (const t of towers) S.addCircle(t[0], t[1], 3.2, 'wall');
    for (const g of gates) { S.addCircle(g.x + Math.sin(g.rot + Math.PI / 2) * (g.w / 2 + 2), g.z + Math.cos(g.rot + Math.PI / 2) * (g.w / 2 + 2), 2.6, 'wall'); S.addCircle(g.x - Math.sin(g.rot + Math.PI / 2) * (g.w / 2 + 2), g.z - Math.cos(g.rot + Math.PI / 2) * (g.w / 2 + 2), 2.6, 'wall'); }
  }

  placeVillageLandmarks(C);
  placeVillageHomes(C);
  placeGroundLots(C);
  const natureHelpers=placeVillageNature(C);
  placeVillageProps(C, natureHelpers);
  assignPlots(L);
  dressRoadEdges(L, S);
  scatterVillage(L);
  return L;
}

// Strip the layout down to plain numbers for saving / loading into the game.
export function layoutToJSON(L, world) {
  const r2 = v => Math.round(v * 100) / 100;
  return {
    name: L.name, seed: L.seed, type: L.type, style: L.themeKey, season: L.season, features: L.feat,
    size: { houses: L.N, radius: r2(L.R), mapHalf: L.E },
    roads: L.roads.map(r => ({ kind: r.kind, width: r.width, surface: r.surface, points: r.path.pts.filter((_, i) => i % 2 === 0).map(p => [r2(p[0]), r2(p[1])]) })),
    plots: (L.plots||[]).map(p=>({id:p.id,owners:p.owners,points:p.pts.map(q=>q.map(r2))})),
    paths: L.paths.map(p=>({house:p.house,width:p.w,points:(p.pts||[p.a,p.b]).map(q=>q.map(r2))})),
    scatter: (L.scatter||[]).map(p=>({kind:p.kind,assetKey:p.assetKey,x:r2(p.x),z:r2(p.z),rotY:r2(p.rot),placeholder:p.placeholder})),
    squares: L.plazas.map(p => ({ kind: p.kind, x: r2(p.x), z: r2(p.z), r: r2(p.r) })),
    river: L.river ? { width: r2(L.river.hw * 2), points: L.river.path.pts.filter((_, i) => i % 3 === 0).map(p => [r2(p[0]), r2(p[1])]) } : null,
    buildings: L.buildings.map(b => ({ id: b.id, kind: b.kind, x: r2(b.x), y: r2(b.y ?? 0), z: r2(b.z), rotY: r2(b.rot), width: r2(b.w), depth: r2(b.d), shop: !!b.shop })),
    fields: L.fields.map(f => ({ crop: f.crop, points:f.pts?.map(q=>q.map(r2)), x: r2(f.o.x), z: r2(f.o.z), rotY: r2(f.o.rot), width: r2(f.o.hw * 2), depth: r2(f.o.hd * 2) })),
    trees: L.trees.map(t => ({ kind: t.kind, x: r2(t.x), y: r2(t.y ?? 0), z: r2(t.z), scale: r2(t.s) })),
    rocks: L.rocks.map(t => ({ x: r2(t.x), y: r2(t.y ?? 0), z: r2(t.z), scale: r2(t.s), rotY: r2(t.rot) })),
    props: L.props.map(p => ({ kind: p.kind, x: r2(p.x), y: r2(p.y ?? 0), z: r2(p.z), rotY: r2(p.rot || 0) })),
    bridges: L.bridges.map(b => ({ kind: b.kind, x: r2(b.x), z: r2(b.z), rotY: r2(b.rot), length: r2(b.len), width: r2(b.w) })),
    piers: L.piers.map(p => ({ x: r2(p.x), z: r2(p.z), rotY: r2(p.rot), length: r2(p.len) })),
    walls: L.walls ? { towers: L.walls.towers.map(t => [r2(t[0]), r2(t[1])]), gates: L.walls.gates.map(g => ({ x: r2(g.x), z: r2(g.z), rotY: r2(g.rot) })) } : null,
  };
}



