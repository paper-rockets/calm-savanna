// One rule for every road near water, in every world (village streets, the map's roads, the roads that join them):
// a road may CROSS a river, and gets one short bridge there, but it never runs along INSIDE the water.
// Where a road meets a river at a shallow angle, the points that would lie in the water are moved out to the
// nearer bank: the road follows the bank and then crosses in one short, nearly square hop.
//
// riverAt(x, z) -> null, or { px, pz, tx, tz, hw }: the nearest point on the nearest river, the river's
// direction there (unit vector) and its half width.

export const CROSS_SIN = 0.6;        // crossings flatter than about 37 degrees are moved to the bank

// pts: [[x, z], ...] (a copy is returned). halfW = half the road width, gap = dry margin between road and water.
export function keepOffRivers(pts, riverAt, halfW, gap = 1.5) {
  const n = pts.length;
  if (n < 2) return pts.map(p => [p[0], p[1]]);
  const out = pts.map(p => [p[0], p[1]]);
  let lastSide = 0;
  for (let i = 0; i < n; i++) {
    const x = pts[i][0], z = pts[i][1];
    const r = riverAt(x, z);
    if (!r) { lastSide = 0; continue; }
    const keep = r.hw + halfW + gap;
    const dx = x - r.px, dz = z - r.pz, d = Math.hypot(dx, dz);
    if (d >= keep) continue;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let ex = b[0] - a[0], ez = b[1] - a[1];
    const el = Math.hypot(ex, ez) || 1; ex /= el; ez /= el;
    if (Math.abs(ex * r.tz - ez * r.tx) >= CROSS_SIN) continue;       // a proper crossing: it is bridged as it is
    const nx = -r.tz, nz = r.tx;                                       // the river's left side
    let side = Math.sign(dx * nx + dz * nz);
    if (!side || d < 0.3) side = lastSide || 1;
    lastSide = side;
    out[i] = [r.px + nx * side * keep, r.pz + nz * side * keep];
  }
  return out;
}

// a road never ends in the water: drop end points that lie inside a river (plus a little margin)
export function trimWetEnds(pts, riverAt, margin = 0.5) {
  const wet = p => { const r = riverAt(p[0], p[1]); return !!r && Math.hypot(p[0] - r.px, p[1] - r.pz) < r.hw + margin; };
  let a = 0, b = pts.length - 1;
  while (a <= b && wet(pts[a])) a++;
  while (b >= a && wet(pts[b])) b--;
  return pts.slice(a, b + 1);
}

// riverAt for a list of { path, hw } rivers (geom.js Path, local metres)
export function riverAtPaths(rivers) {
  return (x, z) => {
    let best = null, bd = 1e9;
    for (const rv of rivers) {
      const q = rv.path.nearest(x, z);
      if (q.d - rv.hw < bd) { bd = q.d - rv.hw; best = { rv, q }; }
    }
    if (!best) return null;
    const t = best.rv.path.at(best.q.s);
    return { px: best.q.x, pz: best.q.z, tx: t.tx, tz: t.tz, hw: best.rv.hw };
  };
}
