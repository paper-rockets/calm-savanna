// Seamless ground edges. Neighbouring ground pieces can have different detail (64, 32, 16 or 8 squares a side).
// Along a shared edge the finer piece has extra points between the coarser piece's points, and those extra
// points used to sit at the true ground height while the coarser edge ran straight between its own points:
// a crack. Here, when a 1 km tile is joined, every extra edge point of a finer piece is moved onto the
// straight line of its coarser neighbour (height, light, colour and paint), so both pieces share exactly
// the same edge. The piece's short skirt (chunks-data.js) moves with it.
// Grids line up because every detail level halves the one before it and all pieces start at whole 256 m.

// edge s: 0 = low z, 1 = high z, 2 = low x, 3 = high x (same order as the skirt in chunks-data.js)
const EDGE = [(k, n1) => k, (k, n1, res) => res * n1 + k, (k, n1) => k * n1, (k, n1, res) => k * n1 + res];
export const SIDE = [[0, -1], [0, 1], [-1, 0], [1, 0]];

// out: joined geometry; base: first vertex of this piece in it; res: its detail; sideRes[s]: neighbour detail or 0
export function stitchPiece(out, base, res, sideRes) {
  const n1 = res + 1, names = Object.keys(out.attributes);
  const pos = out.attributes.position.array, nor = out.attributes.normal?.array;
  for (let s = 0; s < 4; s++) {
    const nr = sideRes[s];
    if (!nr || nr >= res) continue;
    const step = res / nr;
    for (let k = 0; k < n1; k++) {
      const t = (k % step) / step;
      if (t === 0) continue;
      const k0 = k - k % step, k1 = k0 + step;
      const v = base + EDGE[s](k, n1, res), a = base + EDGE[s](k0, n1, res), b = base + EDGE[s](k1, n1, res);
      const sk = base + n1 * n1 + s * n1 + k;           // this point's skirt copy
      const depth = pos[v * 3 + 1] - pos[sk * 3 + 1];
      for (const name of names) {
        const at = out.attributes[name], arr = at.array, n = at.itemSize;
        for (let c = 0; c < n; c++) {
          const val = arr[a * n + c] + (arr[b * n + c] - arr[a * n + c]) * t;
          arr[v * n + c] = val; arr[sk * n + c] = val;
        }
      }
      if (nor) {
        const l = Math.hypot(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]) || 1;
        for (let c = 0; c < 3; c++) { nor[v * 3 + c] /= l; nor[sk * 3 + c] = nor[v * 3 + c]; }
      }
      pos[sk * 3 + 1] = pos[v * 3 + 1] - depth;
    }
  }
}
