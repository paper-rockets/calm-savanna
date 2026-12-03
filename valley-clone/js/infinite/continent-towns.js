// The named Homeland towns as villages for the generator: where each one sits (the flattest spot
// near the map's town dot), how big it is, its style, and which way the map's roads leave it,
// so the village's own main streets line up with the real roads.
import { extentFor } from './village-plan.js';

const SIZE = { metropolis: 80, city: 48, town: 28, village: 14 };

// directions (angles) in which the map's roads leave a town, measured where they cross radius r
function roadAngles(roads, x, z, r) {
  const out = [];
  const addDir = (L, k0, step) => {
    for (let k = k0; k >= 0 && k < L.length; k += step) {
      const d = Math.hypot(L[k].x - x, L[k].z - z);
      if (d >= r) { out.push(Math.atan2(L[k].z - z, L[k].x - x)); return; }
    }
  };
  for (const L of roads.lines) {
    let best = 1e9, bk = -1;
    for (let k = 0; k < L.length; k++) { const d = Math.hypot(L[k].x - x, L[k].z - z); if (d < best) { best = d; bk = k; } }
    if (best > r * 0.6) continue;
    addDir(L, bk, 1); addDir(L, bk, -1);
  }
  // merge roads that leave in almost the same direction
  out.sort((a, b) => a - b);
  const merged = [];
  for (const a of out) if (!merged.some(m => Math.abs(Math.atan2(Math.sin(a - m), Math.cos(a - m))) < 0.5)) merged.push(a);
  return merged;
}

// a river within its half width + 30 m, or a lake cell within 50 m
function wetNear(land, x, z) {
  if (land.rivers) {
    const r = land.rivers.near(x, z, 40);
    if (r && r.d < r.a.hw + 30) return true;
  }
  if (land.lakeLevelAt) {
    const here = land.lakeLevelAt(x, z);
    if (here === here) return true;
    for (let a = 0; a < 8; a++) { const lv = land.lakeLevelAt(x + Math.cos(a * Math.PI / 4) * 50, z + Math.sin(a * Math.PI / 4) * 50); if (lv === lv) return true; }
  }
  return false;
}
// highest lake water inside the village square (NaN-safe), so the flat spot never sits under a lake
function lakeTop(land, x, z, E) {
  let top = -Infinity;
  if (!land.lakeLevelAt) return top;
  for (let dz = -E; dz <= E; dz += 24) for (let dx = -E; dx <= E; dx += 24) { const lv = land.lakeLevelAt(x + dx, z + dz); if (lv === lv && lv > top) top = lv; }
  return top;
}

// A river through the village's flat middle keeps its own level (continent-land.js riverAt), so the flat ground is
// set 0.6 to 2.5 m above that water: the river runs in a shallow channel through the village, never in a gorge or
// on a dyke. H = the height the village would pick on its own.
export function riverFit(land, x, z, E, H) {
  if (!land.rivers) return H;
  let hi = -Infinity, lo = Infinity;
  for (const L of land.rivers.lines) for (const p of L) {
    if (Math.abs(p.x - x) > E || Math.abs(p.z - z) > E || Math.hypot(p.x - x, p.z - z) > E * 0.7) continue;
    if (p.lv > hi) hi = p.lv;
    if (p.lv < lo) lo = p.lv;
  }
  if (hi === -Infinity) return H;
  return Math.max(hi + 0.6, Math.min(H, lo + 2.5));
}

export function makeVillageSpecs(land, t0) {
  const raw = t0.settlements.map(s => {
    const [rx, rz] = land.toWorld(s.x, s.y);
    // the flattest bench within 90 m of the town dot (mountain towns never land on a cliff)
    // dry first: not on a river (its half width + 30 m) and 50 m from any lake; widen the search to 180 m, and only
    // if nothing dry exists fall back to the old rule
    let bx = rx, bz = rz, minRough = 1e9;
    for (const [maxR, dry] of [[90, true], [180, true], [90, false]]) {
      if (minRough < 1e9) break;
      for (let r = 0; r <= maxR; r += 30) {
        const count = r === 0 ? 1 : 8;
        for (let a = 0; a < count; a++) {
          const cx = rx + Math.cos(a / count * Math.PI * 2) * r, cz = rz + Math.sin(a / count * Math.PI * 2) * r;
          if (dry && wetNear(land, cx, cz)) continue;
          let lo = Infinity, hi = -Infinity;
          for (let dz = -36; dz <= 36; dz += 24) for (let dx = -36; dx <= 36; dx += 24) { const h = land.natural(cx + dx, cz + dz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
          const rough = hi - lo + r * 0.12;
          if (rough < minRough && lo > 2) { minRough = rough; bx = cx; bz = cz; }
        }
      }
    }
    return { s, x: bx, z: bz };
  });
  return raw.map(({ s, x, z }) => {
    const size = SIZE[s.tier] || 24;
    const H0 = land.levelAt(x, z, 30);
    let theme = 'cotswold';
    if (s.coastal) theme = 'seaside';
    else if (s.kind === 'mining' || H0 > 140) theme = 'alpine';
    else if (s.kind === 'oasis') theme = 'desert';
    else if (s.kind === 'farming') theme = 'meadow';
    else if (s.river) theme = 'storybook';
    // neighbours closer than two village widths share the ground between them
    let nn = 1e9;
    for (const o of raw) if (o.s !== s) nn = Math.min(nn, Math.hypot(o.x - x, o.z - z));
    const plan = (type) => extentFor(size, type);
    let type = 'street';
    const dirs = roadAngles(land.roads, x, z, Math.min(plan('street'), nn * 0.5));
    const cross = dirs.length >= 2 && Math.abs(Math.atan2(Math.sin(dirs[1] - dirs[0]), Math.cos(dirs[1] - dirs[0]))) < 2.6;
    if (s.coastal) type = 'fishing';
    else if (s.kind === 'market' || s.tier === 'metropolis' || s.tier === 'city') type = 'market';
    else if (s.tier === 'village') type = 'hamlet';
    else if (H0 > 100) type = 'hilltop';
    else if (cross) type = 'crossroads';
    const Eplan = plan(type);
    const E = Math.round(Math.max(60, Math.min(Eplan, nn * 0.48)));
    const H = Math.max(riverFit(land, x, z, E, land.levelAt(x, z, E * 0.5)), lakeTop(land, x, z, E * 1.2) + 1.5);
    return {
      id: 'town_' + s.name.replace(/[^a-zA-Z0-9]/g, '_') + '_' + (s.seed % 10000),
      x, z, seed: s.seed % 99999, size, theme, type, E, Eplan, H: Math.max(H, 2.5), roadAngles: dirs,
      name: s.name, detail: s.detail || (s.tier + ' (' + s.kind + ')'), tier: s.tier, kind: s.kind, coastal: s.coastal, pop: s.pop,
    };
  });
}

