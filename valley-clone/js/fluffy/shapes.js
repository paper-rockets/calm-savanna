// shapes.js - the plan of one tree for each "shape" in the species table. No Three.js here.
// Every function gets the same helper object "c" and returns the parts of the tree:
//   tubes  = trunk, stems and branches        blobs  = lumpy balls of leaves
//   skirts = flat drooping layers (conifers)  drapes = hanging curtains (willow)
// c.r() is the tree's own random number maker, c.V is Variation (0 tidy .. 1 wild),
// c.rv(range) picks from a species range (wider when Variation is high).
import { range, bezier, randomUnit } from './gen-util.js';

export function makeBlob(r, c, radii, lumpRange) {
    const lobes = [];
    for (let i = 0; i < 3; i++) lobes.push({ d: randomUnit(r), f: 1.5 + r() * 2.0, p: r() * 6.283 });
    return { c, r: radii, lump: range(r, lumpRange), lobes, u0: r(), v0: r(), shade: 1, hue: 0 };
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// One main ball with side balls around it. Willow adds hanging curtains.
function round(c) {
    const { sp, r, V, rv, H, lean } = c;
    const count = c.count(sp.blobs), m = H / 6;
    let sq = rv(sp.squash);
    if (r() < 0.15 * V) sq *= 0.7;                       // some trees are flat-topped
    const mainR = H * rv(sp.mainR) * c.wide, spread = rv(sp.spread);
    const main = [lean[0], H - mainR * sq, lean[2]];
    const blobs = [makeBlob(r, main, [mainR, mainR * sq, mainR], sp.lump)];
    // Some trees keep their side balls on one side only, so the crown is lopsided.
    const a0 = r() * 6.283, arc = r() < 0.15 + 0.3 * V ? 2.6 + r() * 1.4 : 6.283;
    const low = -0.65 + r() * 0.35, high = 0.05 + r() * 0.55;   // how far side balls may hang down or rise up
    for (let i = 1; i < count; i++) {
        const a = a0 + (i - 1) * arc / (count - 1) + (r() - 0.5) * 0.9;
        const dist = mainR * (0.60 + r() * 0.65) * spread;
        const br = mainR * (0.40 + r() * 0.50);
        const p = [main[0] + Math.cos(a) * dist, main[1] + mainR * (low + r() * (high - low)), main[2] + Math.sin(a) * dist];
        blobs.push(makeBlob(r, p, [br, br * sq, br], sp.lump));
    }
    const r0 = sp.trunkR * m * (0.75 + r() * 0.55) * c.thick, bend = 0.9 * m * (0.3 + V);
    const top = [main[0], main[1] - mainR * sq * 0.2, main[2]];
    const mid = [lean[0] * 0.15 + (r() - 0.5) * bend, top[1] * (0.45 + r() * 0.2), lean[2] * 0.15 + (r() - 0.5) * bend];
    const trunk = { p0: [0, 0, 0], p1: mid, p2: top, r0, r1: r0 * 0.45, level: 0, flare: true };
    const tubes = [trunk];
    for (let i = 1; i < Math.min(count, 4); i++) {
        const t = 0.5 + r() * 0.22, from = bezier(trunk.p0, mid, top, t), to = blobs[i].c;
        const ctrl = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.3 * m, (from[2] + to[2]) / 2];
        const rr = (r0 + (trunk.r1 - r0) * t) * 0.6;
        tubes.push({ p0: from, p1: ctrl, p2: to, r0: rr, r1: rr * 0.4, level: 1 });
    }
    const drapes = [];
    if (sp.hang) {
        const hang = rv(sp.hang);
        for (let i = 0; i < 40; i++) {
            const bi = Math.floor(r() * blobs.length), b = blobs[bi], a = r() * 6.283, L0 = H * hang * (0.6 + r() * 0.6), w = sp.card * (0.9 + r() * 0.6), sh = 0.88 + r() * 0.2;
            const out = [Math.cos(a), 0, Math.sin(a)];
            if (bi > 0 && out[0] * (b.c[0] - main[0]) + out[2] * (b.c[2] - main[2]) < 0) continue;   // not on the inside of the crown
            const p = [b.c[0] + out[0] * b.r[0] * 0.9, b.c[1] - b.r[1] * 0.1, b.c[2] + out[2] * b.r[2] * 0.9];
            drapes.push({ p, out, L: Math.min(p[1] - 0.3, L0), w, shade: sh });
        }
    }
    return { tubes, blobs, drapes };
}

// Balls stacked into a tall column (cypress, poplar).
function stack(c) {
    const { sp, r, rv, H, lean } = c;
    const count = c.count(sp.blobs), blobs = [];
    const baseR = H * rv(sp.baseR) * c.wide, yBase = H * rv(sp.baseY);
    const tier = rv(sp.tier), taper = rv(sp.taper), bulge = 0.5 + r() * 0.6;
    const d = (H - yBase) / (count - 0.5 + tier);
    for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0;
        const profile = (0.85 + 0.25 * Math.sin(Math.PI * Math.pow(t, bulge))) * (1 - taper * t * t);
        const br = baseR * profile * (0.85 + r() * 0.30);
        const y = yBase + d * (i + 0.5);
        const p = [lean[0] * y / H + (r() - 0.5) * br * 0.3, y, lean[2] * y / H + (r() - 0.5) * br * 0.3];
        blobs.push(makeBlob(r, p, [br, d * tier, br], sp.lump));
    }
    const r0 = sp.trunkR * (H / 6) * (0.85 + r() * 0.3) * c.thick;
    const top = [lean[0] * 0.8, H * 0.8, lean[2] * 0.8];
    return { blobs, tubes: [{ p0: [0, 0, 0], p1: [top[0] * 0.5, top[1] * 0.5, top[2] * 0.5], p2: top, r0, r1: r0 * 0.2, level: 0, flare: true }] };
}

// Flat layers that droop around the trunk (pine, spruce, tall pine). Nothing is evenly
// spaced: gaps, sizes and droop differ per layer, some layers are missing or one-sided.
function tiers(c) {
    const { sp, r, V, rv, H, lean } = c;
    const count = c.count(sp.tiers), spreadV = Math.min(1, V * 1.4);
    const baseR = H * rv(sp.baseR) * c.wide, yBase = H * Math.max(0.02, rv(sp.baseY));
    const taper = Math.min(0.96, rv(sp.taper)), droop = rv(sp.droop);
    const topY = H * 0.96;
    const r0 = sp.trunkR * (H / 6) * (0.85 + r() * 0.3) * c.thick;
    const bx = (r() - 0.5) * H * 0.04 * V, bz = (r() - 0.5) * H * 0.04 * V;
    const top = [lean[0], topY, lean[2]];
    // The trunk stops just under the top layer, so no bare stump pokes out of the tip.
    const trunk = { p0: [0, 0, 0], p1: [top[0] * 0.5 + bx, top[1] * 0.45, top[2] * 0.5 + bz], p2: [top[0], topY * 0.97, top[2]], r0, r1: r0 * 0.12, level: 0, flare: true };
    const gaps = [];
    let sum = 0;
    // Layers sit closer together towards the top, so the small top layers hide the trunk.
    for (let i = 0; i < count; i++) { const g = (1.3 - 0.7 * i / Math.max(1, count - 1)) * (1 + (r() - 0.5) * 0.6 * V); gaps.push(g); sum += g; }
    const lopA = r() * 6.283, lopAll = r() * 0.12 * V;   // the whole tree sticks out a little to one side
    const skirts = [];
    let y = yBase;
    for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0, span = (topY - yBase) * gaps[i] / sum;
        y += span;
        const R = baseR * (1 - taper * t) * (1 + (r() - 0.5) * 0.25 * V), skip = r() < 0.06 * V && i > 0 && i < count - 2;
        const s = {
            c: bezier(trunk.p0, trunk.p1, trunk.p2, Math.min(1, y / top[1])), R,
            drop: R * droop * (1 + (r() - 0.5) * 0.5 * V) + span * 0.6,
            tilt: [(r() - 0.5) * 0.15 * V, (r() - 0.5) * 0.15 * V],
            lopA: lopA + (r() - 0.5) * 1.0, lop: Math.min(0.2, lopAll + r() * 0.08 * V),
            gapA: r() * 6.283, gapW: r() < 0.2 * V ? 0.5 + r() * 0.6 : 0,
            n: clamp(Math.round(7 + R * 2.2), 7, 12),
            shade: 1 + ((t - 0.5) * 0.24 + (r() - 0.5) * 0.14) * spreadV,
            hue: r() < 0.2 ? (r() - 0.5) * 0.5 * V : 0,
            seed: (r() * 4294967296) >>> 0
        };
        if (!skip) skirts.push(s);                    // a missing layer shows the trunk
    }
    // A small pointed tip on top, close to the highest layer.
    const tipR = Math.max(0.18, baseR * 0.12);
    skirts.push({ c: [top[0], top[1] + H * 0.03, top[2]], R: tipR, drop: tipR * 3.0, tilt: [0, 0], lopA: 0, lop: 0, gapA: 0, gapW: 0, n: 6, shade: 1 + 0.12 * spreadV, hue: 0, seed: (r() * 4294967296) >>> 0, tip: true });
    return { tubes: [trunk], skirts };
}

// Thin stems, each with a few small balls of leaves near its top (birch, aspen).
function fork(c) {
    const { sp, r, V, rv, H, lean } = c;
    const stems = c.count(sp.stems), tubes = [], blobs = [];
    const mainR = H * rv(sp.mainR) * c.wide, sq = rv(sp.squash);
    const r0 = sp.trunkR * (H / 6) * (0.8 + r() * 0.4) * c.thick, a0 = r() * 6.283;
    for (let s = 0; s < stems; s++) {
        const a = a0 + s * 6.283 / stems + (r() - 0.5) * 0.8, k = s === 0 ? 1 : 0.72 + r() * 0.22;
        const d = stems > 1 ? H * rv(sp.forkSpread) * (0.6 + r() * 0.8) : H * 0.03 * r();
        const h = H * (s === 0 ? 1 : 0.70 + r() * 0.25);
        const top = [lean[0] + Math.cos(a) * d, h * 0.9, lean[2] + Math.sin(a) * d];
        const base = stems > 1 ? [Math.cos(a) * r0 * 0.6, 0, Math.sin(a) * r0 * 0.6] : [0, 0, 0];
        const mid = [base[0] + (top[0] - base[0]) * 0.25 + (r() - 0.5) * H * 0.08 * V, h * 0.5, base[2] + (top[2] - base[2]) * 0.25 + (r() - 0.5) * H * 0.08 * V];
        const tube = { p0: base, p1: mid, p2: top, r0: r0 * k, r1: r0 * k * 0.25, level: 0, flare: s === 0 };
        tubes.push(tube);
        // One tall oval crown per stem: a main ball round the top of the stem, the other balls
        // around it at mixed heights, overlapping, so the crown is lumpy but never a row of balls.
        const n = c.count(sp.perStem), R = mainR * k, cc = bezier(tube.p0, tube.p1, tube.p2, 0.82);
        blobs.push(makeBlob(r, cc, [R, R * sq, R], sp.lump));
        const oa0 = r() * 6.283;
        for (let j = 1; j < n; j++) {
            const oa = oa0 + j * 6.283 / (n - 1) + (r() - 0.5) * 0.9, br = R * (0.55 + r() * 0.25);
            const off = R * (0.50 + r() * 0.35), dy = R * sq * (-0.60 + r() * 0.95);
            blobs.push(makeBlob(r, [cc[0] + Math.cos(oa) * off, cc[1] + dy, cc[2] + Math.sin(oa) * off], [br, br * sq, br], sp.lump));
        }
    }
    return { tubes, blobs };
}

// Balls sitting on the ground (bush, shrub).
function bush(c) {
    const { sp, r, rv, H } = c;
    const count = c.count(sp.blobs), sq = rv(sp.squash), mainR = H / (1.75 * sq), spread = rv(sp.spread);
    const blobs = [makeBlob(r, [0, mainR * sq * 0.75, 0], [mainR, mainR * sq, mainR], sp.lump)];
    const a0 = r() * 6.283;
    for (let i = 1; i < count; i++) {
        const a = a0 + (i - 1) * 6.283 / (count - 1) + (r() - 0.5) * 0.9;
        const dist = mainR * (0.6 + r() * 0.4) * spread, br = mainR * (0.55 + r() * 0.3);
        blobs.push(makeBlob(r, [Math.cos(a) * dist, br * sq * 0.5, Math.sin(a) * dist], [br, br * sq, br], sp.lump));
    }
    return { blobs };
}

// Trunk and branches only (dead tree).
function bare(c) {
    const { sp, r, V, H, lean } = c;
    const r0 = sp.trunkR * (H / 6) * (0.8 + r() * 0.4) * c.thick, bend = H * 0.12 * (0.3 + V);
    const top = [lean[0], H, lean[2]];
    const trunk = { p0: [0, 0, 0], p1: [lean[0] * 0.3 + (r() - 0.5) * bend, H * 0.5, lean[2] * 0.3 + (r() - 0.5) * bend], p2: top, r0, r1: r0 * 0.2, level: 0, flare: true };
    const tubes = [trunk], n = c.count(sp.branches), a0 = r() * 6.283;
    for (let i = 0; i < n; i++) {
        const t = 0.35 + 0.6 * (i + r() * 0.8) / n, from = bezier(trunk.p0, trunk.p1, trunk.p2, t);
        const a = a0 + i * 2.4 + (r() - 0.5), L = H * (0.18 + r() * 0.25) * (1.15 - 0.6 * t), up = 0.3 + r() * 0.7;
        const to = [from[0] + Math.cos(a) * L, from[1] + L * up, from[2] + Math.sin(a) * L];
        const ctrl = [from[0] + Math.cos(a) * L * 0.6, from[1] + L * up * 0.15, from[2] + Math.sin(a) * L * 0.6];
        const rr = (r0 + (trunk.r1 - r0) * t) * 0.6, branch = { p0: from, p1: ctrl, p2: to, r0: rr, r1: rr * 0.2, level: 1, far: i < 4 };
        tubes.push(branch);
        const twigs = 1 + Math.floor(r() * 2);
        for (let j = 0; j < twigs; j++) {
            const f2 = bezier(from, ctrl, to, 0.45 + r() * 0.4), a2 = a + (r() - 0.5) * 2.2, L2 = L * (0.3 + r() * 0.3), up2 = L2 * (0.3 + r() * 0.6);
            const to2 = [f2[0] + Math.cos(a2) * L2, f2[1] + up2, f2[2] + Math.sin(a2) * L2];
            tubes.push({ p0: f2, p1: [(f2[0] + to2[0]) / 2, f2[1] + up2 * 0.2, (f2[2] + to2[2]) / 2], p2: to2, r0: rr * 0.4, r1: rr * 0.1, level: 2 });
        }
    }
    return { tubes };
}

export const SHAPES = { round, stack, tiers, fork, bush, bare };
