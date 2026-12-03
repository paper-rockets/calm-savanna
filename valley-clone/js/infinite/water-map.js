// ONE water surface for a ground piece (rivers, lakes, junctions, river mouths), made from the land's single water rule
// (land.waterSource: surface height + "how far inside the water" at any point). It does not use the ground piece's
// own detail level, so the shore is a smooth curve at every distance: no stair steps, no square sheets, no overlapping
// ribbons. The ground piece is cut along the zero line of that value (like marching squares) and each wet cell is
// filled with flat triangles at the water height.

const lin = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.pow(v / 255, 2.2)); };
const DEEP = lin('#3a9cc0'), SHALLOW = lin('#78cfd2');
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// does this piece have a river or lake anywhere near? (cheap look on a 12 m grid before any real work)
function hasWater(land, x0, z0, size) {
  for (let z = z0; z <= z0 + size; z += 12) for (let x = x0; x <= x0 + size; x += 12) {
    if (land.rivers.near(x, z, 6)) return true;
    const lv = land.lakeLevelAt(x, z);
    if (lv === lv) return true;
  }
  return false;
}

// returns { pos, col, idx } or null. groundY = this piece's own ground; far (coarse) pieces lift the water above it
export function waterSurface(land, x0, z0, size, res, groundY, lift) {
  if (!hasWater(land, x0, z0, size)) return null;
  const n = res >= 64 ? 128 : res >= 32 ? 64 : 32, cell = size / n, n1 = n + 1;
  const coarse = res < 64;
  const G = new Float32Array(n1 * n1), LV = new Float32Array(n1 * n1), D = new Float32Array(n1 * n1), K = new Float32Array(n1 * n1);
  const FX=new Float32Array(n1*n1),FZ=new Float32Array(n1*n1);
  let any = false;
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
    const x = x0 + i * cell, z = z0 + j * cell, k = j * n1 + i;
    const s = land.waterSource(x, z);                     // the ground height is only worked out near water
    let g = s.g;
    // far pieces: a river is a band at least about one cell wide, measured from its line only (the coarse ground
    // does not follow the carved bed, so the depth test punched holes = the dashed rivers seen from the air)
    if (coarse) {
      const rv = land.rivers.near(x, z, 30);
      if (rv) { g = Math.max(g, Math.max(rv.hw, cell * 0.45) - rv.d + cell * 0.25); if (!(s.lv === s.lv)) {s.lv = rv.lv;s.kind=1;const len=Math.hypot(rv.b.x-rv.a.x,rv.b.z-rv.a.z)||1;s.flowX=(rv.b.x-rv.a.x)/len;s.flowZ=(rv.b.z-rv.a.z)/len;} }
    }
    if (s.h < -0.2) g = Math.min(g, -0.5);                // out over the open sea: the sea sheet is the water there
    G[k] = g; LV[k] = s.lv; D[k] = s.lv - s.h; K[k] = s.kind ?? 0;
    FX[k]=s.flowX??0;FZ[k]=s.flowZ??0;
    if (g > 0) any = true;
  }
  if (!any) return null;
  const P = [], C = [], I = [], A = [];
  // one corner of a wet cell: a grid point, or the point where the shore crosses a cell edge (depth 0, level between the two)
  const put = (x, z, lv, depth, kind, flowX, flowZ) => {
    let y = lv + 0.02;
    if (coarse) y = Math.max(y, groundY(Math.min(x0 + size - 1e-3, x), Math.min(z0 + size - 1e-3, z)) + lift);
    const t = sm(0, 1.4, depth);
    P.push(x, y, z);
    A.push(Math.max(0, depth), kind, flowX, flowZ);
    C.push(SHALLOW[0] + (DEEP[0] - SHALLOW[0]) * t, SHALLOW[1] + (DEEP[1] - SHALLOW[1]) * t, SHALLOW[2] + (DEEP[2] - SHALLOW[2]) * t);
    return P.length / 3 - 1;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const ks = [j * n1 + i, j * n1 + i + 1, (j + 1) * n1 + i + 1, (j + 1) * n1 + i];     // corners in order round the cell
    const gs = ks.map(k => G[k]);
    if (gs[0] <= 0 && gs[1] <= 0 && gs[2] <= 0 && gs[3] <= 0) continue;
    const cx = [x0 + i * cell, x0 + (i + 1) * cell, x0 + (i + 1) * cell, x0 + i * cell];
    const cz = [z0 + j * cell, z0 + j * cell, z0 + (j + 1) * cell, z0 + (j + 1) * cell];
    // a corner that is dry borrows the level of a wet neighbour of the cell (it only matters for the shore crossing)
    let fallback = NaN;
    for (let q = 0; q < 4; q++) if (gs[q] > 0 && LV[ks[q]] === LV[ks[q]]) { fallback = LV[ks[q]]; break; }
    const lvOf = q => (LV[ks[q]] === LV[ks[q]] ? LV[ks[q]] : fallback);
    const poly = [];
    for (let q = 0; q < 4; q++) {
      const a = q, b = (q + 1) % 4;
      if (gs[a] > 0) poly.push(put(cx[a], cz[a], lvOf(a), D[ks[a]], K[ks[a]], FX[ks[a]], FZ[ks[a]]));
      if ((gs[a] > 0) !== (gs[b] > 0)) {
        const t = gs[a] / (gs[a] - gs[b]);
        const wet = gs[a] > 0 ? a : b;
        poly.push(put(cx[a] + (cx[b] - cx[a]) * t, cz[a] + (cz[b] - cz[a]) * t, lvOf(wet), 0, K[ks[wet]],FX[ks[wet]],FZ[ks[wet]]));
      }
    }
    for (let q = 1; q + 1 < poly.length; q++) I.push(poly[0], poly[q + 1], poly[q]);   // wound so the top faces up
  }
  if (!I.length) return null;
  return { pos: new Float32Array(P), col: new Float32Array(C), idx: new Uint32Array(I), waterInfo: new Float32Array(A) };
}
