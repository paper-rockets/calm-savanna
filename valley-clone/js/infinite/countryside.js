// Joins the map's roads to a built village: the land's 3D roads stop just outside every village, and here
// each one is led on a smooth curve into the nearest of the village's own streets.
import * as THREE from 'three';
import { roadWidth,wornRoadHex } from '../road-wear.js';
import { roadMaterial, ROAD_COLOR, ROAD_SHOULDER } from './road-material.js';
import { Path, chaikin, resample } from '../geom.js';
import { Builder } from '../builder.js';
import { makeRng, hash } from '../rng.js';
import { keepOffRivers } from '../water-rules.js';
import { riverAtLines } from './continent-lines.js';

const COL = Array(3).fill(ROAD_COLOR), EDGE = Array(3).fill(ROAD_SHOULDER);
// across the road, same as the land's roads (ribbons-data.js): past +-1 so road-material.js can fray the edge
const ACROSS = [-1.5, -0.8, 0.8, 1.5];
// Builder.quad (two-sided) writes a,b,c a,c,b a,c,d a,d,c: [across, solid] for each of those 12 corners
function quadAcross(out, a, b, c, d) { for (const v of [a, b, c, a, c, b, a, c, d, a, d, c]) out.push(v[0], v[1]); }

// where the village's streets reach the edge of its own ground (pulled a little inside, so the join overlaps)
function streetEnds(L, spec) {
  const out = [], r = spec.E * 0.82;
  for (const rd of L.roads) {
    if (rd.kind === 'quay' || rd.kind === 'ring') continue;
    const P = rd.path.pts;
    for (const [a, b] of [[0, 1], [P.length - 1, P.length - 2]]) {
      if (Math.hypot(P[a][0], P[a][1]) < r * 0.9) continue;
      // walk in from the end until we are inside radius r
      let k = a; const step = a === 0 ? 1 : -1;
      while (k + step >= 0 && k + step < P.length && Math.hypot(P[k][0], P[k][1]) > r) k += step;
      const n = P[Math.max(0, Math.min(P.length - 1, k - step))];
      const dx = n[0] - P[k][0], dz = n[1] - P[k][1], l = Math.hypot(dx, dz) || 1;
      out.push({ x: spec.x + P[k][0], z: spec.z + P[k][1], dx: dx / l, dz: dz / l });
    }
  }
  return out;
}
// where the land's roads stop outside this village (the first point beyond 1.05 x its radius)
function roadEnds(land, spec) {
  const out = [], r = spec.E * 1.05;
  if (!land.roads) return out;
  const lines = land.roads.linesNear ? land.roads.linesNear(spec.x, spec.z) : land.roads.lines;
  for (const L of lines) {
    for (let k = 1; k < L.length; k++) {
      const a = L[k - 1], b = L[k];
      const da = Math.hypot(a.x - spec.x, a.z - spec.z), db = Math.hypot(b.x - spec.x, b.z - spec.z);
      if ((da < r) === (db < r)) continue;
      const o = da < r ? b : a, i = da < r ? a : b;          // o = outside point, i = inside neighbour
      const dx = i.x - o.x, dz = i.z - o.z, l = Math.hypot(dx, dz) || 1;
      out.push({ x: o.x, z: o.z, dx: dx / l, dz: dz / l, w: o.w, c: o.c });
    }
  }
  return out;
}

export function villageConnectors(spec, Lay, land, res) {
  const reserved=land.mode==='endless' && Lay.entrances;
  const ends = reserved ? reserved.map(e=>({x:spec.x+e.points[0][0],z:spec.z+e.points[0][1],w:e.width,c:1,points:e.points.map(p=>[p[0]+spec.x,p[1]+spec.z])})) : roadEnds(land, spec), streets = reserved ? ends : streetEnds(Lay, spec);
  if (!ends.length || !streets.length) return null;
  const B = new Builder(makeRng(hash(spec.seed, 'links'))), acr = [];
  const y = (x, z) => {
    let h = Math.max(land.height(x, z), land.villageHeight ? land.villageHeight(x, z) + 0.05 : -1e9) + 0.1;
    const wl = land.waterAt(x, z);
    if (wl === wl) h = Math.max(h, wl + 0.9);
    return h;
  };
  for (const e of ends) {
    let line;
    if(e.points)line=resample(e.points,2);
    else {
    // the street end that best faces this road
    let best = null, bs = -1e9;
    for (const s of streets) {
      const d = Math.hypot(s.x - e.x, s.z - e.z), face = -(s.dx * e.dx + s.dz * e.dz);
      const score = face * 30 - d;
      if (score > bs) { bs = score; best = s; }
    }
    const d = Math.hypot(best.x - e.x, best.z - e.z), hl = Math.min(60, d * 0.4);
    // starts exactly where the land's 3D road stops
    const pts = [];
    const N = Math.max(8, Math.ceil(d / 3));
    for (let i = 0; i <= N; i++) {
      const t = i / N, it = 1 - t;
      const p1 = [e.x + e.dx * hl, e.z + e.dz * hl], p2 = [best.x - best.dx * -hl, best.z - best.dz * -hl];
      pts.push([it * it * it * e.x + 3 * it * it * t * p1[0] + 3 * it * t * t * p2[0] + t * t * t * best.x,
        it * it * it * e.z + 3 * it * it * t * p1[1] + 3 * it * t * t * p2[1] + t * t * t * best.z]);
    }
    line = resample(chaikin(pts, 2, false), 2);
    }
    if (!e.points && land.rivers) line = keepOffRivers(line, riverAtLines(land.rivers), (e.w || 4.2) / 2);   // never runs along inside a river
    const path = new Path(line);
    const hw = (e.w || 4.2) / 2;
    let prev = null;
    for (let step=0;step<=Math.ceil(path.len/2);step++) {
      const p = path.at(Math.min(step*2, path.len)), nx = p.nx, nz = p.nz;
      let bridge = false;
      for (const d of [-hw, 0, hw]) { const w = land.waterAt(p.x - nz * d, p.z + nx * d); if (w === w) bridge = true; }
      const ks = bridge ? [-1, -0.85, 0.85, 1] : ACROSS;
      const row = ks.map(k => { const x = p.x + nx * hw * roadWidth(p.x,p.z) * k, z = p.z + nz * hw * roadWidth(p.x,p.z) * k; return [x, y(x, z), z]; });
      if (bridge) { const m = Math.max(...row.map(q => q[1])); for (const q of row) q[1] = m; }    // a bridge deck is level across
      row.bridge = bridge; row.k = ks.map(k => [k, bridge ? 1 : 0]);
      if (prev) for (let c = 0; c < 3; c++) {
        B.quad(prev[c], prev[c + 1], row[c + 1], row[c], bridge && prev.bridge ? '#b4a890' : wornRoadHex(c === 1 ? COL[e.c ?? 1] : EDGE[e.c ?? 1],p.x,p.z), 'solid', true);
        quadAcross(acr, prev.k[c], prev.k[c + 1], row.k[c + 1], row.k[c]);
      }
      if (prev && bridge && prev.bridge) for (const [i, j] of [[0, 0], [3, 3]]) {
        const a = prev[i], b = row[j], dn = q => [q[0], q[1] - 0.9, q[2]], up = q => [q[0], q[1] + 0.85, q[2]];
        B.quad(dn(a), up(a), up(b), dn(b), '#9a8e7a', 'solid', true);
        quadAcross(acr, [0, 1], [0, 1], [0, 1], [0, 1]);
      }
      prev = row;
    }
  }
  const g = B.finish({...res.mats,solid:roadMaterial()});
  g.name = 'road_links';
  const solid = g.children.find(m => m.name === 'solid');
  if (solid && solid.geometry.attributes.position.count * 2 === acr.length) solid.geometry.setAttribute('aRoadAcross', new THREE.BufferAttribute(new Float32Array(acr), 2));
  return g;
}
