// model-wood.js - the trunk and branches of the model trees (Oak, Birch, Silver Birch, Maple, Beech/Elm, Sapling).
// Owner 2026-11-12, pictures with the leaves hidden: "fix these horrific trunks and branches, i need to sell this asset".
// The birch model's own wood, cut down to fit the triangle limits, came out as flat fins and needle spikes, and the
// extra limbs (old model-limbs.js) ended in long points. This builds all the wood itself, as a real tree grows:
//   trunk     round, tapering, with a root flare at the foot, up into the crown
//   limbs     from the trunk, one for each group of nearby leaf clumps, leaving flatter and bending up
//   branches  where a limb forks, one into each of its clumps
//   twigs     from each branch end out towards the leaves at the edge of that clump
// Every piece is a tube that tapers smoothly and ends in a short rounded tip, never a long spike.
// The same skeleton is built for every level (near, between, middle), only with fewer sides and pieces further away,
// so nothing jumps when a tree switches level. No Three.js here.

// sides and length-steps per kind of piece, per level; twigs = how many twigs each branch gets.
const LEVELS = {
    near:    { trunk: [8, 7], limb: [5, 3], branch: [4, 2], twig: [3, 2], twigs: 2 },
    between: { trunk: [6, 5], limb: [4, 2], branch: [4, 1], twig: [3, 1], twigs: 1 },
    middle:  { trunk: [5, 4], limb: [3, 2], branch: [3, 1], twig: [3, 1], twigs: 0 },
};
const PAIR_ANGLE = 0.9;       // two clumps share one limb when they are this close round the trunk (radians) ...
const PAIR_HEIGHT = 0.22;     // ... and this close in height (share of the tree's height)
const SPLIT_AT = 0.5;         // a shared limb forks this share of the way out to its clumps
const BRANCH_REACH = 0.82;    // a branch ends this share of the way to its clump's middle (inside the leaves)
const TWIG_REACH = 0.8;       // a twig ends this share of the way from the branch end to a leaf at the clump's edge
const TIP = 0.0045;          // radius of the thinnest tip, share of the tree's height

// clumps: [{ c: [x,y,z], spots: [[x,y,z], ...] }] (model space). axisAt(y) -> { p: [x,y,z], r } on the trunk's middle line
// (r already thickened for the fat species). flare(a, y) -> extra trunk radius at the foot for angle a round it.
// topY: highest point the trunk may reach. Returns the number of triangles added.
export function addWood({ vertex, idx, level, clumps, axisAt, flare, topY, height, budget, shade, seed }) {
    const L = LEVELS[level];
    let s = (seed ^ 0x51ed27) >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const H = height, pieces = [];
    const tipR = H * TIP;

    // Trunk: up the middle line to just under the highest clump, so the leaves hide its end.
    const highest = clumps.reduce((m, c) => Math.max(m, c.c[1]), 0);
    const trunkTop = Math.min(topY, highest) * 0.9;
    const trunkYs = [0, 0.03, 0.08, 0.2, 0.36, 0.55, 0.78, 1].map(t => t * trunkTop);
    const trunkRings = trunkYs.map((y, i) => { const a = axisAt(y); return { p: a.p, r: i === trunkYs.length - 1 ? a.r * 0.35 : a.r, y }; });
    pieces.push({ kind: 'trunk', rings: trunkRings, flare, cap: true, rank: 0 });

    // Clumps right above the trunk's end are reached by the trunk itself (its end forks into them).
    const reach = clumps.reduce((m, c) => Math.max(m, Math.hypot(c.c[0] - axisAt(c.c[1]).p[0], c.c[2] - axisAt(c.c[1]).p[2])), 1e-6);
    const info = clumps.map(c => {
        const ax = axisAt(Math.min(trunkTop, c.c[1])), dx = c.c[0] - ax.p[0], dz = c.c[2] - ax.p[2];
        return { ...c, ang: Math.atan2(dz, dx), out: Math.hypot(dx, dz), crown: c.c[1] > trunkTop * 0.92 && Math.hypot(dx, dz) < reach * 0.4 };
    });
    // Group the other clumps in pairs that sit close round the trunk and in height: one limb each pair.
    const free = info.filter(c => !c.crown).sort((a, b) => a.c[1] - b.c[1]), groups = [], used = new Set();
    for (const a of free) {
        if (used.has(a)) continue;
        used.add(a);
        let best = null, bestD = Infinity;
        for (const b of free) {
            if (used.has(b)) continue;
            const da = Math.abs(Math.atan2(Math.sin(a.ang - b.ang), Math.cos(a.ang - b.ang))), dh = Math.abs(a.c[1] - b.c[1]) / H;
            if (da < PAIR_ANGLE && dh < PAIR_HEIGHT && da + dh * 3 < bestD) { bestD = da + dh * 3; best = b; }
        }
        if (best) used.add(best);
        groups.push(best ? [a, best] : [a]);
    }
    const crownGroup = info.filter(c => c.crown);

    const top = trunkRings[trunkRings.length - 1];
    const minY = trunkTop * 0.3;
    for (const g of groups) {
        const mid = avg(g.map(c => c.c)), out = Math.hypot(mid[0] - axisAt(mid[1]).p[0], mid[2] - axisAt(mid[1]).p[2]);
        // starts lower the further out its clumps are, so the limb climbs at about 45 degrees
        const startY = Math.min(trunkTop * 0.82, Math.max(minY, mid[1] - out * 0.85));
        const A = axisAt(startY);
        const r0 = Math.min(A.r * 0.7, H * 0.02);
        const E = g.length > 1 ? lerp(A.p, mid, SPLIT_AT + 0.1) : lerp(A.p, g[0].c, BRANCH_REACH);
        const rE = g.length > 1 ? r0 * 0.62 : r0 * 0.3;
        pieces.push(curved('limb', A.p, E, r0, rE, L.limb[1], rnd, 1));
        for (const c of g) {
            if (g.length > 1) branchTo(pieces, E, c, rE * 0.92, L, rnd);
            else twigsFrom(pieces, E, c, rE, L, rnd);
        }
    }
    // The trunk's end forks into the clumps right above it.
    for (const c of crownGroup) branchTo(pieces, lerp(top.p, trunkRings[trunkRings.length - 2].p, 0.25), c, top.r * 1.4, L, rnd);

    // Keep under the budget: twigs go first (from the last one), then branches.
    const cost = (pc) => { const [sides] = L[pc.kind]; return sides * (pc.rings.length - 1) * 2 + (pc.cap ? sides : 0); };
    let total = pieces.reduce((t, pc) => t + cost(pc), 0);
    for (const kind of ['twig', 'branch']) for (let i = pieces.length - 1; i >= 0 && total > budget; i--) {
        if (pieces[i].kind === kind) { total -= cost(pieces[i]); pieces.splice(i, 1); }
    }
    for (const pc of pieces) tube(vertex, idx, pc, L[pc.kind][0], shade, tipR);
    return total;
}

// A branch from point S into clump c, then its twigs.
function branchTo(pieces, S, c, r0, L, rnd) {
    const E = lerp(S, c.c, BRANCH_REACH);
    const rE = Math.max(r0 * 0.45, 1e-4);
    pieces.push(curved('branch', S, E, r0, rE, L.branch[1], rnd, 2));
    twigsFrom(pieces, E, c, rE, L, rnd);
}
// Twigs from point S out towards leaves at the edge of clump c, spread apart from each other.
function twigsFrom(pieces, S, c, r0, L, rnd) {
    const spots = c.spots;
    if (!L.twigs || !spots.length) return;
    // only leaves that lie on, out and up from where the twig starts (no twig turns back or hangs straight down);
    // first the farthest of those, then the one farthest from it
    const go = norm(sub(c.c, S)), ahead = spots.filter(p => { const v = norm(sub(p, S)); return dot(v, go) > 0.3 && v[1] > -0.35; });
    const pool = ahead.length ? ahead : [c.c];
    let a = pool[0];
    for (const p of pool) if (dist(p, S) > dist(a, S)) a = p;
    let b = pool[0];
    for (const p of pool) if (dist(p, a) > dist(b, a)) b = p;
    for (const target of [a, b].slice(0, L.twigs)) {
        const E = lerp(S, target, TWIG_REACH);
        if (dist(S, E) < 1e-3) continue;
        pieces.push(curved('twig', S, E, r0 * 0.9, 0, L.twig[1], rnd, 3));
    }
}

// A piece that leaves S, bends a little (flatter at first, then up), and reaches E; radius r0 -> r1 (0 = thinnest tip).
function curved(kind, S, E, r0, r1, steps, rnd, rank) {
    const d = sub(E, S), len = Math.hypot(...d);
    // control point: out along the way, held a bit low (branches leave flatter and turn up), with its own small wobble
    const M = [S[0] + d[0] * 0.55 + (rnd() - 0.5) * len * 0.12, S[1] + d[1] * 0.3, S[2] + d[2] * 0.55 + (rnd() - 0.5) * len * 0.12];
    const rings = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = [0, 1, 2].map(k => (1 - t) * (1 - t) * S[k] + 2 * (1 - t) * t * M[k] + t * t * E[k]);
        rings.push({ p, r: r0 + (r1 - r0) * Math.pow(t, 0.8) });
    }
    return { kind, rings, cap: true, rank };
}

// A tube through the rings, frames carried along so it never twists, closed with a short rounded tip.
// Ring radius never under the thinnest tip, so no piece ends in a hair.
function tube(vertex, idx, pc, sides, shade, tipR) {
    const { rings, flare } = pc;
    const dirAt = (i) => norm(sub(rings[Math.min(rings.length - 1, i + 1)].p, rings[Math.max(0, i - 1)].p));
    let d = dirAt(0), side = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    let along = 0;
    const ids = rings.map((ring, i) => {
        if (i) {
            along += dist(ring.p, rings[i - 1].p);
            d = dirAt(i);
            side = norm(sub(side, mul(d, dot(side, d))));   // carry the frame on: no twist
        }
        const up = cross(d, side), out = [];
        const r = Math.max(ring.r, tipR);
        for (let k = 0; k < sides; k++) {
            const a = k / sides * 6.283185, n = add(mul(side, Math.cos(a)), mul(up, Math.sin(a)));
            const rr = r + (flare ? flare(a, ring.y) : 0);
            out.push(vertex(add(ring.p, mul(n, rr)), n, Math.abs(2 * k / sides - 1), along, 2, shade));
        }
        return out;
    });
    for (let j = 0; j < ids.length - 1; j++) for (let k = 0; k < sides; k++) {
        const a = ids[j][k], b = ids[j][(k + 1) % sides], c = ids[j + 1][k], e = ids[j + 1][(k + 1) % sides];
        idx.push(a, c, b, b, c, e);
    }
    if (pc.cap) {
        const last = rings[rings.length - 1], dl = dirAt(rings.length - 1), r = Math.max(last.r, tipR);
        const tip = vertex(add(last.p, mul(dl, r * 1.2)), dl, 0.5, along + r, 2, shade), ring = ids[ids.length - 1];
        for (let k = 0; k < sides; k++) idx.push(ring[k], ring[(k + 1) % sides], tip);
    }
}

const avg = (ps) => [0, 1, 2].map(k => ps.reduce((t, p) => t + p[k], 0) / ps.length);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
