// Existing original village recipes, split for readable file sizes.
import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { connectHomes } from './cozy-paths.js';
import { shapeFields } from './cozy-fields.js';
const TAU=Math.PI*2;
export function planVillageStreets(C){
  const {L, S, cfg, seed, rp, N, type, town, themeKey, T, feat, noise, R, E, h0, wigK, slopeLim, HOUSEY, addRoad, addBuilding, branch, closedRing, addPlaza, wander, throughRoad}=C;
  // ---------------- 2. street plan per type ----------------
  const mainSurf = town || N >= 25 ? T.road : T.road;
  // a big world can say which way its real roads leave the village (cfg.roadAngles); the dice are thrown
  // either way, so villages without it come out exactly as before
  const RA = cfg.roadAngles || [];
  const roadAng = (i, fallback) => (RA[i] !== undefined ? RA[i] : fallback);
  if (type === 'street') {
    const a = roadAng(0, rp() * TAU);
    const main = addRoad(throughRoad(rp, a, E * 1.3, 0.2), 5.5, 'main', mainSurf);
    if (N > 14 || feat.market) addPlaza(0, 0, clamp(7 + N * 0.08, 8, 12), feat.market ? 'market' : 'square');
    const nl = rp.int(1, 2) + (N > 25 ? 1 : 0) + (N > 50 ? 1 : 0);
    for (let i = 0; i < nl; i++) branch(main, 0.25, 0.75, 3.8, R * rp.range(0.5, 0.95));
  } else if (type === 'crossroads') {
    const a0 = rp() * TAU, b0 = a0 + rp.range(1.2, 1.95);
    const a = roadAng(0, a0), b = roadAng(1, a + (b0 - a0));
    const m1 = addRoad(throughRoad(rp, a, E * 1.3, 0.12), 5.5, 'main', mainSurf);
    const m2 = branch(m1, .4, .6, 3.8, E, .14, 'lane', 'dirt');
    addPlaza(0, 0, clamp(9 + N * 0.07, 10, 17), feat.market ? 'market' : 'square', a);
    const nl = rp.int(0, 2) + (N > 30 ? 1 : 0) + (N > 60 ? 1 : 0);
    for (let i = 0; i < nl; i++) branch(rp.chance(0.5) ? m1 : m2, 0.2, 0.8, 3.8, R * rp.range(0.4, 0.8));
  } else if (type === 'green') {
    const rg = clamp(11 + N * 0.3, 13, 30);
    const g = addPlaza(0, 0, rg, 'green');
    addRoad(closedRing(0, 0, rg + 2.5, 36, 0.04, rp), 4.5, 'ring', mainSurf, true);
    const k = rp.int(2, N > 30 ? 4 : 3);
    const a0 = rp() * TAU;
    for (let i = 0; i < k; i++) {
      const a = a0 + (i / k) * TAU + rp.range(-0.3, 0.3);
      addRoad(wander(rp, Math.cos(a) * (rg + 2.5), Math.sin(a) * (rg + 2.5), a, E * 1.2, 0.2), i === 0 ? 5 : 3.5, i === 0 ? 'main' : 'lane', mainSurf);
    }
    if (rg >= 15 && rp.chance(0.75)) {
      const a = rp() * TAU, pr = rp.range(3, 5);
      const pond = { x: Math.cos(a) * rg * 0.45, z: Math.sin(a) * rg * 0.45, r: pr };
      L.ponds.push(pond); g.pond = pond;
    }
  } else if (type === 'market') {
    const a0 = rp() * TAU, b0 = a0 + rp.range(1.35, 1.8);
    const a = roadAng(0, a0), b = roadAng(1, a + (b0 - a0));
    const spine = addRoad(throughRoad(rp, a, E * 1.3, 0.1), 5.5, 'main', mainSurf);
    branch(spine, .35, .65, 3.8, E, .14, 'lane', 'dirt');
    const sq = addPlaza(0, 0, clamp(13 + N * 0.04, 14, 20), 'market', a);
    const rr = R * rp.range(0.45, 0.55);
    const ring = addRoad(closedRing(0, 0, rr, 28, 0.18, rp), 4.2, 'ring', mainSurf, true);
    const dirs = [a, a + Math.PI, b, b + Math.PI];
    const nr = rp.int(2, 4);
    for (let i = 0, made = 0; i < 16 && made < nr; i++) {
      const ang = rp() * TAU;
      if (dirs.some(d => Math.abs(Math.atan2(Math.sin(ang - d), Math.cos(ang - d))) < 0.55)) continue;
      const sx = Math.cos(ang) * (sq.r + 1), sz = Math.sin(ang) * (sq.r + 1);
      const pts = wander(rp, sx, sz, ang, rr - sq.r + 3, 0.08, 4);
      addRoad(pts, 3.6, 'street'); dirs.push(ang); made++;
    }
    const nl = rp.int(1, 3);
    for (let i = 0; i < nl; i++) branch(ring, 0, 1, 3.8, R * rp.range(0.4, 0.7), 0.25, 'lane');
  } else if (type === 'fishing') {
    const c = L.coast;
    const wig = u => noise.fbm(u / 60, 7.7, 2) * 12 * wigK;
    const coastPt = (u, off) => [c.tx * u + c.cx * (c.o + wig(u) + off), c.tz * u + c.cz * (c.o + wig(u) + off)];
    // with real island heights, find where the water actually starts along each line (reaching the real shore, however far out)
    const shoreAt = u => {
      if (!cfg.heightFn) return null;
      for (let o = -40; o < Math.max(80, c.o + 80); o += 1.5) { const x = c.tx * u + c.cx * o, z = c.tz * u + c.cz * o; if (h0(x, z) < 0.3) return o; }
      return null;
    };
    const pts = []; for (let u = -E * 1.3; u <= E * 1.3; u += 5) pts.push(coastPt(u, -11));
    const harbour = addRoad(pts, 5.5, 'main', mainSurf);
    const q = []; for (let u = -R * 0.8; u <= R * 0.8; u += 5) q.push(coastPt(u, -4.6));
    addRoad(q, 4.4, 'quay');
    { const qp = coastPt(rp.range(-0.15, 0.15) * R, -5.5); if (!cfg.heightFn || h0(qp[0], qp[1]) > 0.8) addPlaza(qp[0], qp[1], 8.5, 'quay'); }
    if (N > 18) { const up = []; for (let u = -R * 0.85; u <= R * 0.85; u += 5) up.push(coastPt(u, -35)); addRoad(up, 4, 'street'); }
    const ni = 2 + (N > 40 ? 1 : 0);
    for (let i = 0; i < ni; i++) {
      const u = lerp(-0.5, 0.5, (i + 0.5) / ni) * R + rp.range(-8, 8);
      const [sx, sz] = coastPt(u, -11);
      const ang = Math.atan2(-c.cz, -c.cx) + rp.range(-0.25, 0.25);
      addRoad(wander(rp, sx, sz, ang, R * 1.4, 0.22), 3.6, 'lane', 'dirt');
    }
    const np = rp.int(2, 4);
    for (let k = 0; k < np; k++) {
      const u = lerp(-0.62, 0.62, (k + 0.5) / np) * R + rp.range(-5, 5);
      let [bx, bz] = coastPt(u, -2.6);
      if (cfg.heightFn) { const so = shoreAt(u); if (so === null) continue; bx = c.tx * u + c.cx * (so - 1.5); bz = c.tz * u + c.cz * (so - 1.5); }
      const da = Math.atan2(c.cz, c.cx) + rp.range(-0.15, 0.15);
      const dx = Math.cos(da), dz = Math.sin(da);
      let len = rp.range(15, 27);
      // Real coast shelves can be very shallow. Reach water deep enough for a
      // hull, rather than mooring boats on the seabed beside a short pier.
      if (cfg.animateBoats && cfg.heightFn) while (len < 70 && cfg.heightFn(bx+dx*len,bz+dz*len)>-1.0) len+=2;
      const rot = Math.atan2(dx, dz);
      const o = obb(bx + dx * len / 2, bz + dz * len / 2, rot, 1.3, len / 2);
      L.piers.push({ x: o.x, z: o.z, rot, len, w: 2.6 }); S.addRect(o, 'pier');
      const nb = rp.int(1, 2);
      for (let j = 0; j < nb; j++) {
        const side = j === 0 ? rp.sign() : -1 * (L.boats.length % 2 ? 1 : -1);
        const t = rp.range(0.2, 0.42) * len * (rp.chance(0.5) ? 1 : 0.6);
        const s = rp.range(0.9, 1.6);
        let x=o.x+dx*t+o.ux*side*(1.3+1.1*s),z=o.z+dz*t+o.uz*side*(1.3+1.1*s);
        if (cfg.animateBoats && cfg.heightFn) {
          const safe = () => Math.max(cfg.heightFn(x,z),cfg.heightFn(x+dx*2*s,z+dz*2*s),cfg.heightFn(x-dx*2*s,z-dz*2*s))<-.45*s;
          for(let d=0;d<10&&!safe();d+=1){x+=dx;z+=dz;}
          if(!safe())continue;
        }
        L.boats.push({ x, z, rot: rot + (rp.chance(0.5) ? Math.PI : 0), s, moored: true });
      }
    }
    const na = rp.int(2, 5);
    for (let k = 0; k < na; k++) {
      const [x, z] = coastPt(rp.range(-0.8, 0.8) * R, rp.range(22, 50));
      if (cfg.heightFn && h0(x, z) > -1.5) continue;
      L.boats.push({ x, z, rot: rp() * TAU, s: rp.range(1, 2.2), moored: false });
    }
  } else if (type === 'hamlet') {
    const a = roadAng(0, rp() * TAU);
    const main = addRoad(throughRoad(rp, a, E * 1.3, 0.35), 4.2, 'main', T.road);
    const nt = rp.int(1, 2);
    for (let i = 0; i < nt; i++) branch(main, 0.2, 0.8, 3.2, R * rp.range(0.6, 1), 0.35, 'track', 'dirt');
  } else if (type === 'farm') {
    const a = roadAng(0, rp() * TAU);
    // Rotate the whole courtyard together. The old fixed world offsets rotated only
    // the buildings, causing them to overlap each other and the access track.
    let rot = Math.PI / 2 - a, yard = obb(0, 0, rot, 8, 7);
    // Site the whole farm together, including both principal footprints. A wet
    // or sloping default centre must not silently produce a barn without a home.
    for(let trial=0;trial<64;trial++){
      const d=trial?Math.min(R*.65,4*Math.sqrt(trial)):0,ang=trial*2.39996;
      const candidate=obb(Math.cos(ang)*d,Math.sin(ang)*d,rot,8,7);
      const fits=parts=>parts.every(([lx,lz,turn,hw,hd])=>{const [x,z]=toWorld(candidate,lx,lz);return S.rectFree(obb(x,z,rot+turn,hw,hd),{margin:.4,slope:slopeLim});});
      if(S.rectFree(candidate,{margin:0,slope:slopeLim}) && fits([[-12.4,0,Math.PI/2,5.5,3.8],[0,-12.4,0,6.5,4.8]])){yard=candidate;break;}
    }
    const [tx, tz] = toWorld(yard, 0, 7);
    addRoad(wander(rp, tx, tz, a, E * 1.2, 0.15), 3.4, 'track', 'dirt');
    if (S.rectFree(yard, { margin: 0, roadMargin: -1.8, slope: slopeLim })) {
      S.addRect(yard, 'yard'); L.yards.push({ o: yard });
    }
    const farmPart = (kind, lx, lz, turn, hw, hd, extra = {}) => {
      const [x, z] = toWorld(yard, lx, lz), o = obb(x, z, rot + turn, hw, hd);
      if (S.rectFree(o, { margin: 0.4, slope: slopeLim })) addBuilding(kind, o, { doorFixed: true, farm: true, ...extra });
    };
    farmPart('farmhouse', -12.4, 0, Math.PI / 2, 5.5, 3.8, { frontSpace: 3 });
    farmPart('barn', 0, -12.4, 0, 6.5, 4.8);
    if (rp.chance(0.8)) {
      farmPart('shed', 11, -1, -Math.PI / 2, 3.2, 2.4);
    }
  } else if (type === 'cluster') {
    const a = roadAng(0, rp() * TAU);
    const main = addRoad(throughRoad(rp, a, E * 1.0, 0.25), 3.8, 'track', 'dirt');
    if (N > 3) branch(main, 0.3, 0.7, 3.2, R * 0.7, 0.3, 'track', 'dirt');
  } else if (type === 'hilltop') {
    const top = addPlaza(0, 0, clamp(8 + N * 0.05, 9, 13), 'top');
    const th0 = rp() * TAU, dir = rp.sign();
    const turns = 1.05 + Math.min(0.9, N / 80);
    const rS = R * 1.05, rE = top.r + 0.5;
    const pts = [];
    const n = Math.round(turns * 44);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const rr = lerp(rS, rE, Math.pow(t, 0.9)) * (1 + noise.fbm(t * 6, 3.3, 2) * 0.08);
      const th = th0 + dir * t * turns * TAU;
      pts.push([Math.cos(th) * rr, Math.sin(th) * rr]);
    }
    const spiral = addRoad(pts, 4.5, 'main', mainSurf);
    addRoad(wander(rp, pts[0][0], pts[0][1], th0 + rp.range(-0.3, 0.3), E * 0.7, 0.2), 3.8, 'lane', 'dirt');
    branch(spiral, 0.2, 0.5, 3.6, R * 0.8, 0.25, 'lane');
    if (N > 40) branch(spiral, 0.5, 0.8, 3.6, R * 0.6, 0.25, 'lane');
  } else if (type === 'river') {
    const rv = L.river, sb = rp.sign();
    const along = (off, t0, t1) => {
      const out = [];
      for (let s = rv.path.len * t0; s <= rv.path.len * t1; s += 3) { const p = rv.path.at(s); out.push([p.x + p.nx * off, p.z + p.nz * off]); }
      return out;
    };
    addRoad(along(sb * (rv.hw + 10), 0.02, 0.98), 5, 'main', mainSurf);
    const p0 = rv.path.nearest(0, 0);
    const pa = rv.path.at(p0.s);
    const ang = Math.atan2(pa.nz, pa.nx) + rp.range(-0.2, 0.2);
    addRoad(throughRoad(rp, ang, E * 1.3, 0.12, p0.x, p0.z), 3.8, 'lane', 'dirt');
    if (N > 20) addRoad(along(-sb * (rv.hw + 9), 0.3, 0.7), 4, 'street');
    const pr = clamp(8 + N * 0.05, 8, 13);
    const dist = rv.hw + 5 + pr;
    addPlaza(p0.x + pa.nx * sb * dist, p0.z + pa.nz * sb * dist, pr, feat.market ? 'market' : 'square');
    if (N > 35) branch(L.roads[0], 0.25, 0.75, 3.8, R * 0.6);
  }

}
