// Roads for one ground piece, as plain number lists (made in a background worker). Water is in water-map.js.
// Every piece of a line is built by the chunk that holds its middle, from the same shared line points,
// so neighbouring chunks join without gaps or overlaps.
import { roadWidth,roadTone } from '../road-wear.js';
import { ROAD_COLOR,ROAD_SHOULDER } from './road-palette.js';
import { sideAt } from './continent-lines.js';

const lin = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.pow(v / 255, 2.2)); };
const STONE = lin('#b4a890'), STONE_D = lin('#9a8e7a');
const ROAD = Array(3).fill(lin(ROAD_COLOR)), ROAD_EDGE = Array(3).fill(lin(ROAD_SHOULDER));

function strip(out) { return { pos: new Float32Array(out.p), col: new Float32Array(out.c), acr: new Float32Array(out.a), idx: new Uint32Array(out.i) }; }
// across the road: -1..1 = the old edge; the strip reaches out to OUTER so road-material.js can fray the edge
// (grass bites into it). Second number per corner = solid: bridge decks keep the straight edge between their parapets.
const OUTER = 1.5, COLS = [-OUTER, -0.8, 0.8, OUTER], BRIDGE_COLS = [-1, -0.85, 0.85, 1];

// roads: a strip lying on this piece's own ground; over a river it stays level above the water (a simple bridge).
// Roads stop at a village's edge — the village has its own streets, joined up when it is built.
export function roadRibbons(land, x0, z0, size, groundY, lift, stampsNear) {
  const out = { p: [], c: [], a: [], i: [] };
  const got = land.roads.piecesIn(x0, z0, size);
  const inTown = (x, z) => { const l = stampsNear(x, z); if (l) for (const s of l) if (Math.hypot(x - s.x, z - s.z) < s.E * 1.05) return true; return false; };
  const wet = (x, z) => { const w = land.waterAt(x, z); return w === w; };
  for (const [li, ks] of got) {
    const L = land.roads.lines[li];
    let prev = -1, A = null;
    // one cross-section of the road: 4 points, the deck level, and whether it is a bridge (river under or just beside it)
    const vert = k => {
      const p = L[k], [sx, sz] = sideAt(L, k), w = p.w / 2 * roadWidth(p.x,p.z), tx = sz, tz = -sx;
      const base = out.p.length / 3, ys = [];
      let bridge = false;
      for (const d of [-5, 0, 5]) if (wet(p.x + tx * d, p.z + tz * d)) bridge = true;
      const col = bridge ? BRIDGE_COLS : COLS;
      for (let q = 0; q < 4; q++) {
        const x = p.x + sx * w * col[q], z = p.z + sz * w * col[q];
        let y = groundY(x, z) + lift;
        const wl = land.waterAt(x, z);
        if (wl === wl) y = Math.max(y, wl + 0.9);
        ys.push(y);
      }
      if (bridge) { const m = Math.max(...ys); for (let q = 0; q < 4; q++) ys[q] = m; }     // a bridge deck is level across
      for (let q = 0; q < 4; q++) {
        out.p.push(p.x + sx * w * col[q], ys[q], p.z + sz * w * col[q]);
        out.c.push(...(bridge ? STONE : q === 0 || q === 3 ? ROAD_EDGE[p.c] : ROAD[p.c]).map(v=>v*(bridge?1:roadTone(p.x,p.z))));
        out.a.push(col[q], bridge ? 1 : 0);
      }
      return { base, ys, bridge, x: [p.x - sx * w, p.x + sx * w], z: [p.z - sz * w, p.z + sz * w] };
    };
    // parapet + deck edge: one wall per side from below the deck to above it
    const wall = (a, b, side) => {
      const i0 = out.p.length / 3;
      for (const v of [a, b]) for (const dy of [-0.9, 0.85]) { out.p.push(v.x[side], v.ys[side ? 3 : 0] + dy, v.z[side]); out.c.push(...STONE_D); }
      out.i.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    };
    for (const k of ks) {
      if (inTown(L[k].x, L[k].z) || inTown(L[k - 1].x, L[k - 1].z)) { prev = -1; continue; }
      if (prev !== k - 1) A = vert(k - 1);
      const a = A, B = vert(k);
      for (let c = 0; c < 3; c++) out.i.push(a.base + c, B.base + c, a.base + c + 1, a.base + c + 1, B.base + c, B.base + c + 1);
      if (a.bridge && B.bridge) { wall(a, B, 0); wall(a, B, 1); }
      A = B; prev = k;
    }
  }
  return out.i.length ? strip(out) : null;
}
