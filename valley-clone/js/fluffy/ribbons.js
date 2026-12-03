// ribbons.js - flat strips of leaf: conifer layers and willow curtains.
// They are all "leaf card" parts (kind 0), so the leaf picture and the wind apply to them.
import { makeRng, add, sub, mul, norm, bezier } from './gen-util.js';

const UP = [0, 1, 0];

// A strip through the points "pts", "widths" wide, with the leaf picture running along it.
function ribbon(w, pts, side, widths, n, vs, shades, hue) {
    let prev = null;
    for (let i = 0; i < pts.length; i++) {
        const h = widths[i] / 2;
        const a = w.vertex(sub(pts[i], mul(side, h)), n, 0, vs[i], 0, shades[i], hue);
        const b = w.vertex(add(pts[i], mul(side, h)), n, 1, vs[i], 0, shades[i], hue);
        if (prev) { w.tri(prev[0], prev[1], a); w.tri(a, prev[1], b); }
        prev = [a, b];
    }
}

function angleGap(a, b) {
    let d = (a - b) % 6.283185;
    if (d > 3.141593) d -= 6.283185;
    if (d < -3.141593) d += 6.283185;
    return Math.abs(d);
}

// Conifer layers. Near: three rings of bent cards per layer. Middle: two rings.
// Far: at most four layers with five wide cards each.
export function addSkirts(w, spec, lod) {
    const all = spec.skirts;
    if (!all.length) return;
    let use = all;
    if (lod === 2 && all.length > 4) use = [0, 1, 2, 3].map(i => all[Math.round(i * (all.length - 1) / 3)]);
    const stretch = Math.min(2, all.length / use.length);
    for (const s of use) {
        const r = makeRng(s.seed), a0 = r() * 6.283;
        const n = lod === 0 ? s.n : lod === 1 ? Math.max(5, Math.round(s.n * 0.6)) : 5;
        const rings = s.tip ? 1 : [3, 2, 1][lod];
        for (let ring = 0; ring < rings; ring++) for (let k = 0; k < n; k++) {
            const a = a0 + (k + ring * 0.5 + (r() - 0.5) * 0.5) / n * 6.283, j1 = r(), j2 = r();
            if (s.gapW > 0 && angleGap(a, s.gapA) < s.gapW / 2) continue;      // a bare patch in this layer
            const dir = [Math.cos(a), 0, Math.sin(a)], side = [-dir[2], 0, dir[0]];
            const R = s.R * (1 + s.lop * Math.cos(a - s.lopA)) * (0.90 + 0.20 * j1) * [1, 0.72, 0.45][ring];
            const drop = s.drop * (0.8 + 0.4 * j2) * [1, 0.6, 0.3][ring] * stretch;
            const tilt = (s.tilt[0] * dir[0] + s.tilt[1] * dir[2]) * R, lift = ring * R * 0.10;
            const inner = [s.c[0] + dir[0] * R * 0.06, s.c[1] + R * 0.10 + lift, s.c[2] + dir[2] * R * 0.06];
            const outer = [s.c[0] + dir[0] * R, s.c[1] - drop + tilt + lift, s.c[2] + dir[2] * R];
            const width = Math.max(R * 0.55, R * 6.283 / n * (lod === 0 ? 1.5 : 1.9));
            const nrm = norm([dir[0] * 0.75, 0.65, dir[2] * 0.75]);
            if (lod === 0) {
                const mid = [(inner[0] + outer[0]) / 2, inner[1] + (outer[1] - inner[1]) * 0.35, (inner[2] + outer[2]) / 2];
                ribbon(w, [inner, mid, outer], side, [width * 0.35, width * 0.8, width], nrm, [1, 0.5, 0], [0.62 * s.shade, 0.85 * s.shade, s.shade], s.hue);
            } else {
                ribbon(w, [inner, outer], side, [width * 0.35, width], nrm, [1, 0], [0.62 * s.shade, s.shade], s.hue);
            }
        }
    }
}

// Willow curtains hanging from the edge of the crown.
export function addDrapes(w, spec, lod) {
    const step = [1, 3, 7][lod], grow = [1, 1.7, 2.4][lod];
    for (let i = 0; i < spec.drapes.length; i += step) {
        const d = spec.drapes[i], side = [-d.out[2], 0, d.out[0]], width = d.w * grow, nrm = norm([d.out[0], 0.6, d.out[2]]);
        const top = [d.p[0], d.p[1] + 0.15, d.p[2]];
        const bottom = [d.p[0] + d.out[0] * 0.05, d.p[1] - d.L, d.p[2] + d.out[2] * 0.05];
        if (lod === 0) {
            const mid = [d.p[0] + d.out[0] * d.L * 0.08, d.p[1] - d.L * 0.5, d.p[2] + d.out[2] * d.L * 0.08];
            ribbon(w, [top, mid, bottom], side, [width, width, width * 0.7], nrm, [1, 0.5, 0], [d.shade, d.shade * 0.95, d.shade * 0.85], 0);
        } else {
            ribbon(w, [top, bottom], side, [width, width * 0.8], nrm, [1, 0], [d.shade, d.shade * 0.85], 0);
        }
    }
}
