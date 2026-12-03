// Boats: one curved hull recipe (bow rises higher than the stern, paint above a dark waterline band,
// open or decked), then the fittings for a rowboat, a little sailboat or a fishing boat.
// The bow points to +z, the stern to -z. The fishing boat lives in boats_fishing.js.
import { shade } from './builder.js';
import { buildFishingBoat } from './boats_fishing.js';

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// o: length, beam (half width), depth (gunwale height at the middle), bowRise, sternRise,
//    transom (flat square stern), decked, paint, boot (below the waterline), trim, wood
export function hull(B, o) {
  const n = 14, half = o.length / 2, m = 0.45;
  const st = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, bow = t > m, u = bow ? (t - m) / (1 - m) : (m - t) / m;
    const mn = bow ? 0.03 : (o.transom ? 0.72 : 0.04);
    const e = bow ? 2.1 : (o.transom ? 4 : 2.4);
    const w = o.beam * (mn + (1 - mn) * Math.pow(Math.max(0, 1 - Math.pow(u, e)), 0.6));
    const top = o.depth + (bow ? o.bowRise : o.sternRise) * u * u;
    const lift = bow ? Math.pow(u, 3) * 0.3 : (o.transom ? 0 : Math.pow(u, 3) * 0.22);
    st.push({ z: -half + t * o.length, w, top, chine: -0.1 + lift, keel: -0.34 + lift });
  }
  const P = {
    rim: (p, s) => [s * p.w, p.top, p.z],
    chine: (p, s) => [s * p.w * 0.72, p.chine, p.z],
    keel: (p, s) => [s * 0.04, p.keel, p.z],
    inner: (p, s) => [s * Math.max(0.015, p.w - 0.07), p.top - 0.01, p.z],
  };
  // a point on the side at height y (between rim and chine)
  const at = (p, s, y) => lerp(P.rim(p, s), P.chine(p, s), Math.min(1, Math.max(0, (p.top - y) / (p.top - p.chine))));
  const deckY = o.depth - 0.2;
  for (let i = 0; i < n; i++) {
    const a = st[i], b = st[i + 1];
    for (const s of [-1, 1]) {
      const band = (y0, y1, c) => B.quad(at(a, s, y0), at(b, s, y0), at(b, s, y1), at(a, s, y1), c);
      const ya = Math.min(a.top, b.top);
      band(10, ya - 0.07, o.trim);                               // painted sheer strake under the rail
      band(ya - 0.07, 0.06, shade(o.paint, i % 2 ? 0.97 : 1.03));
      band(0.06, -10, o.boot);                                   // waterline band and bottom
      B.quad(P.chine(a, s), P.chine(b, s), P.keel(b, s), P.keel(a, s), shade(o.boot, 0.8));
      B.quad(P.rim(a, s), P.inner(a, s), P.inner(b, s), P.rim(b, s), o.trim);   // rail cap
      if (o.decked) {
        const dk = p => [s * Math.max(0.015, p.w - 0.07), Math.min(deckY, p.top - 0.05), p.z];
        B.quad(P.inner(a, s), dk(a), dk(b), P.inner(b, s), shade(o.paint, 1.25));
      } else {
        const fl = p => [s * p.w * 0.62, 0.02, p.z];
        B.quad(P.inner(a, s), fl(a), fl(b), P.inner(b, s), shade(o.wood, 0.82));
      }
    }
    const y = o.decked ? deckY : 0.025, k = o.decked ? 0.94 : 0.62;
    B.quad([-a.w * k, Math.min(y, a.top - 0.05), a.z], [a.w * k, Math.min(y, a.top - 0.05), a.z],
      [b.w * k, Math.min(y, b.top - 0.05), b.z], [-b.w * k, Math.min(y, b.top - 0.05), b.z], shade(o.wood, i % 2 ? 1.04 : 0.93));
  }
  if (o.transom) {
    // flat square stern
    const p = st[0];
    B.quad(P.rim(p, -1), P.rim(p, 1), at(p, 1, 0.06), at(p, -1, 0.06), shade(o.paint, 0.92));
    B.quad(at(p, -1, 0.06), at(p, 1, 0.06), P.chine(p, 1), P.chine(p, -1), o.boot);
    B.quad(P.chine(p, -1), P.chine(p, 1), P.keel(p, 1), P.keel(p, -1), o.boot);
    B.box(0, p.top - 0.03, p.z, p.w * 2 + 0.04, 0.07, 0.07, o.trim);
  }
  // stem post at the bow
  const bw = st[n];
  B.box(0, bw.top - 0.15, bw.z + 0.02, 0.08, 0.4, 0.08, o.trim, { rx: 0.15 });
  return { st, deckY, at: z => st[Math.max(0, Math.min(n, Math.round((z + half) / o.length * n)))] };
}

export function buildDetailedBoat(B, bt, colors, rng, waterY = 0) {
  const paint = rng.pick(colors), wood = '#9b744d', trim = '#f3e9d2';
  const fishing = bt.s > 1.3, sail = !fishing && rng() < 0.4;
  B.push(bt.x, waterY + (bt.river ? 0.05 : 0), bt.z, bt.rot, 0, rng.range(-0.025, 0.025), bt.s);
  if (fishing) {
    buildFishingBoat(B, rng, { paint, wood, trim, hull });
    B.pop();
    return;
  }
  const boot = rng.pick(['#7a2f2a', '#2f3a44', '#3f4f3a']);
  const H = hull(B, { length: 3.8, beam: 0.68, depth: 0.42, bowRise: 0.28, sternRise: 0.12, transom: false, decked: false, paint, boot, trim, wood });
  // ribs and broad wooden seats keep the hollow shape readable
  for (const p of H.st.filter((_, i) => i > 1 && i < 13 && i % 2 === 0)) {
    for (const side of [-1, 1]) B.box(side * p.w * 0.8, 0.2, p.z, 0.055, 0.34, 0.055, shade(wood, 0.7), { rz: side * 0.35 });
  }
  for (const z of [-0.85, 0.25, 1.05]) B.box(0, 0.32, z, H.at(z).w * 1.78, 0.075, 0.23, shade(wood, 1.12));
  if (sail) {
    const mastZ = 0.25;
    B.cyl(0, 0.3, mastZ, 0.035, 2.7, wood, 6);
    B.box(0, 0.8, -0.38, 0.045, 0.045, 1.3, wood);
    const cloth = rng.pick(['#fff4d9', '#f7d6a0', '#e8eadf']);
    const top = [0, 2.95, mastZ], foot = [0, 0.82, -1.03], tack = [0, 0.82, mastZ], belly = [0.16, 1.45, -0.15];
    B.tri(top, foot, belly, cloth); B.tri(foot, tack, belly, shade(cloth, 0.94)); B.tri(tack, top, belly, shade(cloth, 1.02));
    B.tri([0, 2.7, mastZ + 0.04], [0, 0.9, 1.6], [0.13, 1.35, 0.7], shade(cloth, 0.96));
    B.tri([0, 3.0, mastZ], [0, 2.84, mastZ], [0, 2.92, mastZ + 0.42], paint);
  } else {
    // a pair of oars resting on the seats
    for (const side of [-1, 1]) {
      B.push(side * 0.32, 0.39, 0, side * 0.18);
      B.box(0, 0, 0, 0.045, 0.045, 2.9, wood);
      B.box(0, 0, 1.28, 0.15, 0.035, 0.5, shade(wood, 1.15));
      B.pop();
    }
    B.boxB(0, 0.04, -1.15, 0.3, 0.22, 0.3, '#bd9b69');
  }
  B.pop();
}
