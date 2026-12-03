// model-tree.js - trees made from a hand-made model instead of being built from balls.
// Used for the birches, and with brown bark for Oak, Beech/Elm and Autumn Maple: the model is the birch from
// the infinite-terrain app (assets/birch-model.glb).
// No Three.js here. In the model, the second picture position (uv1) tells leaves (y >= 0.5) from trunk;
// on the trunk the first picture position (uv) tells white bark (y < 0.5) from the black marks.
//
// The model is too detailed for the triangle limits, so:
//   near   the model's own leaf cards (as many as fit) and its trunk, simplified by merging corners that lie close together
//   middle square leaf cards (the whole leaf picture) sitting where the model's cards are, turned outwards,
//          plus a more simplified trunk. Blowing up the model's own thin cards instead gives smeared streaks.
//   far    fewer, bigger square cards and a plain trunk tube.
import { BUDGET } from './species.js';
import { makeRng, norm, cross, randomUnit } from './gen-util.js';
import { addWood } from './model-wood.js';

const MODELS = {};
// Most wood triangles per level (js/model-wood.js builds the wood; the model's own wood is no longer drawn).
// near: what the 606 leaf cards (1,212 triangles) leave of 1,960; between: what its 340 cards leave of 1,040.
const WOOD_BUDGET = { near: 746, between: 358, middle: 170 };
const SQUARE_COVER = [0, 1.02, 0.8];        // middle/far (far was 1.1: its crown came out wider than the middle level's): how much of the model's leaf area the square cards cover together
const CARD_TILT = 0.35;                    // middle/far: how far a square card may turn away from facing outwards (was 0.8: side-on slabs)

export function setModelData(name, raw) { MODELS[name] = prepare(raw); }
export const hasModel = (name) => !!MODELS[name];

// Sorts the model into trunk triangles and leaf cards (each card = the triangles that share corners).
function prepare(raw) {
    const { position: P, uv1, index: I } = raw, count = P.length / 3;
    const parent = Array.from({ length: count }, (_, i) => i);
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const trunk = [], leafTris = [];
    for (let t = 0; t < I.length; t += 3) {
        if (uv1[I[t] * 2 + 1] >= 0.5) { leafTris.push(t); parent[find(I[t + 1])] = find(I[t]); parent[find(I[t + 2])] = find(I[t]); }
        else trunk.push(t);
    }
    const groups = new Map();
    for (const t of leafTris) {
        const root = find(I[t]);
        if (!groups.has(root)) groups.set(root, { tris: [], verts: new Set() });
        const g = groups.get(root);
        g.tris.push(t); for (let k = 0; k < 3; k++) g.verts.add(I[t + k]);
    }
    let height = 0, reach = 0;
    for (let i = 0; i < count; i++) { height = Math.max(height, P[i * 3 + 1]); reach = Math.max(reach, Math.hypot(P[i * 3], P[i * 3 + 2])); }
    const leafCentre = [0, 0, 0];
    const cards = [...groups.values()].map(g => {
        const verts = [...g.verts], c = [0, 0, 0];
        for (const v of verts) for (let k = 0; k < 3; k++) c[k] += P[v * 3 + k] / verts.length;
        for (let k = 0; k < 3; k++) leafCentre[k] += c[k];
        return { tris: g.tris, verts, c };
    });
    for (let k = 0; k < 3; k++) leafCentre[k] /= Math.max(1, cards.length);
    balanceCards(cards, leafCentre);
    // The usual distance from a card to its nearest neighbour (middle value), for dropLoners.
    const near = cards.map(a => {
        let best = Infinity;
        for (const b of cards) { const d = Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]); if (d > 1e-6 && d < best) best = d; }
        return best;
    }).sort((x, y) => x - y);
    const gap = near[near.length >> 1];
    // Total leaf area of the model, used to size the square cards of the middle and far levels.
    let leafArea = 0;
    for (const t of leafTris) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
        const x = cross(u, v); leafArea += Math.hypot(x[0], x[1], x[2]) / 2;
    }
    // A fixed shuffle, so "the first N cards" are always spread over the whole crown.
    const r = makeRng(12345);
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    // How far out the crown reaches at each of 10 heights (for the dent of the bare patch).
    const rim = new Array(10).fill(0);
    for (const c of cards) { const b = Math.min(9, Math.floor(c.c[1] / height * 10)); rim[b] = Math.max(rim[b], Math.hypot(c.c[0] - leafCentre[0], c.c[2] - leafCentre[2])); }
    // Where the leaves begin (a tenth of the cards sit lower): above it the wood is mostly hidden (see trunkForLod).
    const crownBase = cards.map(c => c.c[1]).sort((a, b) => a - b)[Math.floor(cards.length * 0.1)];
    return { raw, trunk, cards, height, reach, leafCentre, leafArea, gap, rim, crownBase, spine: findSpine(P, I, trunk, height), trunkLods: [] };
}

// The birch model's crown is thin on one side (owner, 2026-11-11: holes in the front of the trees that are full from
// the other side): counted in 8 directions round the crown, the weakest has 27 cards and the fullest 126. Each
// direction below the average gets copies of cards from the fullest directions, turned round the crown's middle
// into it, so the crown is about equally full all round. A copy keeps its height; c is where it now sits,
// src and turn tell where its corners come from (see cornerOf).
const SECTORS = 8;
function balanceCards(cards, lc) {
    const sectorOf = (c) => Math.floor((Math.atan2(c[2] - lc[2], c[0] - lc[0]) + Math.PI) / (2 * Math.PI) * SECTORS) % SECTORS;
    const lists = Array.from({ length: SECTORS }, () => []);
    for (const card of cards) lists[sectorOf(card.c)].push(card);
    const average = cards.length / SECTORS, r = makeRng(777);
    const rich = [...lists.keys()].sort((a, b) => lists[b].length - lists[a].length);
    // How far out the crown reaches in one direction at one height (the model's own cards there).
    // A copy from a long branch on the full side would otherwise float in the air on the short side
    // (owner, 2026-11-11: loose leaves circled next to Maple, Oak and Birch crowns).
    const span = cards.reduce((h, c) => Math.max(h, c.c[1]), 0) * 0.08;
    const reachAt = (k, y) => {
        let out = 0;
        for (const c of lists[k]) if (Math.abs(c.c[1] - y) < span) out = Math.max(out, Math.hypot(c.c[0] - lc[0], c.c[2] - lc[2]));
        return out;
    };
    for (let k = 0; k < SECTORS; k++) {
        const need = Math.round(average - lists[k].length), used = new Set();
        for (let i = 0; i < need; i++) {
            const from = rich[i % 3];
            let src = lists[from][Math.floor(r() * lists[from].length)];
            for (let t = 0; t < 8 && used.has(src); t++) src = lists[from][Math.floor(r() * lists[from].length)];
            used.add(src);
            const turn = (k - from) * 2 * Math.PI / SECTORS, cs = Math.cos(turn), sn = Math.sin(turn);
            let dx = src.c[0] - lc[0], dz = src.c[2] - lc[2];
            const own = reachAt(k, src.c[1]) || Math.min(reachAt((k + 1) % SECTORS, src.c[1]), reachAt((k + SECTORS - 1) % SECTORS, src.c[1]));
            const far = Math.hypot(dx, dz), limit = own * 0.95;
            if (far > limit && far > 0) { dx *= limit / far; dz *= limit / far; }
            // turned by "turn" in x/z, the same way atan2(z, x) counts angles
            const c = [lc[0] + dx * cs - dz * sn, src.c[1], lc[2] + dx * sn + dz * cs];
            cards.push({ tris: src.tris, verts: src.verts, c, src: src.c, turn: [cs, sn] });
        }
    }
}
// Where corner v of a card sits, measured from the card's middle (turned for a copied card).
function cornerOf(card, P, v) {
    const d = [P[v * 3] - (card.src || card.c)[0], P[v * 3 + 1] - (card.src || card.c)[1], P[v * 3 + 2] - (card.src || card.c)[2]];
    if (!card.turn) return d;
    const [cs, sn] = card.turn;
    return [d[0] * cs - d[2] * sn, d[1], d[0] * sn + d[2] * cs];
}

// The main trunk as three points with a thickness, for the plain far-away trunk.
// Follows the trunk upwards, ignoring branches (only corners close to the last point count).
function findSpine(P, I, trunk, height) {
    const verts = new Set();
    for (const t of trunk) for (let k = 0; k < 3; k++) verts.add(I[t + k]);
    const band = height * 0.04, points = [];
    let prev = null;
    for (const Y of [0, height * 0.3, height * 0.58]) {
        let sx = 0, sz = 0, n = 0;
        for (const v of verts) {
            const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
            if (Math.abs(y - Y) > band || (prev && Math.hypot(x - prev[0], z - prev[2]) > height * 0.08)) continue;
            sx += x; sz += z; n++;
        }
        const p = n ? [sx / n, Y, sz / n] : [prev ? prev[0] : 0, Y, prev ? prev[2] : 0];
        let rad = 0, m = 0;
        for (const v of verts) {
            const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], d = Math.hypot(x - p[0], z - p[2]);
            if (Math.abs(y - Y) <= band && d < height * 0.08) { rad += d; m++; }
        }
        points.push({ p, r: m ? rad / m : height * 0.015 });
        prev = p;
    }
    return points;
}

// The highest point of the model's wood (the top of the trunk line, for the extra limbs).
function woodTop(m) {
    const { position: P, index: I } = m.raw;
    let best = [0, 0, 0];
    for (const t of m.trunk) for (let k = 0; k < 3; k++) { const v = I[t + k]; if (P[v * 3 + 1] > best[1]) best = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; }
    return best;
}

// The plan of one model tree: its size, how wide, and an optional bare patch in the crown.
export function modelPlan(sp, r, V, H) {
    const m = MODELS[sp.model];
    const sy = H / m.height, wide = (sp.slim || sp.wide || 1) * (1 + (r() - 0.5) * 0.3 * (0.3 + V));
    const bare = r() < 0.5 * V ? { a: r() * 6.283, w: 0.5 + r() * 0.7 } : null;
    const thin = 0.12 * V * r();          // a few more cards left out on sparse trees
    // Lumps: three waves round the crown push leaf cards in or out, so each crown has its own
    // bumpy outline instead of the model's smooth egg.
    const lobes = [0, 1, 2].map(() => ({ d: randomUnit(r), f: 1.5 + r() * 2.0, p: r() * 6.283 }));
    const lump = 0.10 + 0.16 * V * r();
    // marks: only the birches keep the model's black bark marks; other species get plain brown bark.
    // fat: Oak, Beech/Elm, Maple, Sapling get a thicker trunk and limbs than the birch model's own (owner, 2026-11-12,
    // Painted valley pictures: thick limbs climbing into the crown); the birches keep theirs.
    return { name: sp.model, marks: sp.bark === 2, fat: sp.bark === 2 ? 0 : (sp.trunkR || 0.3) / 0.3, sx: sy * wide, sy, bare, thin, lobes, lump, seed: (r() * 4294967296) >>> 0, reach: m.reach * sy * wide * (1 + lump * 0.5) };
}

// Far level trunk: a plain 4-sided tube through the spine points (16 triangles).
function addSpineTube(spine, vertex, idx, shade) {
    const sides = 4, rings = spine.map((s, j) => {
        const r = s.r * (j === spine.length - 1 ? 0.5 : 1), ring = [];
        for (let k = 0; k < sides; k++) {
            const a = k / sides * 6.283, n = [Math.cos(a), 0, Math.sin(a)];
            ring.push(vertex([s.p[0] + n[0] * r, s.p[1], s.p[2] + n[2] * r], n, 0, 0, 2, shade));
        }
        return ring;
    });
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < sides; k++) {
        const a = rings[j][k], b = rings[j][(k + 1) % sides], c = rings[j + 1][k], d = rings[j + 1][(k + 1) % sides];
        idx.push(a, c, b, b, c, d);
    }
}

// Leaves out cards that sit on their own, well away from every other card of this tree (after the lumps,
// the bare patch and the thinning), so no single leaf hangs in the air next to the crown.
// gap = the usual distance between neighbouring cards in the model.
function dropLoners(cards, place, gap) {
    const at = cards.map(c => place(c.c)), limit = gap * 2.6;
    return cards.filter((c, i) => {
        for (let j = 0; j < at.length; j++) {
            if (j === i) continue;
            const d = Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]);
            if (d > 1e-6 && d < limit) return true;
        }
        return false;
    });
}

// Painted look up close (owner, 2026-11-12: "like Painted valley"): the near level's cards are sorted into a few
// clumps (k-means on where they sit), so each clump can be lit as a ball of its own, with a bright top and a dark
// underside. Returns, per point, the number of its clump, and each clump's middle.
const NEAR_CARDS = 606;        // near level: as many leaf cards as before its wood got cheaper (the saved triangles are not spent)
// Between level (LOD 1, owner 2026-11-12: "something in between, like 1000 tris"): the near level's own leaf cards and
// lighting, but fewer of them (spread over the whole crown like the middle level, each a bit bigger so the crown
// stays closed), and the wood up in the crown merged coarser still. The trunk below the leaves is the near one.
const BETWEEN_CARDS = 340;     // leaf cards (2 triangles each)
const BETWEEN_WOOD = 200;      // wood triangles at the between level, plus about 150 for the extra limbs (340 cards = 680 more, under 1,040)
const BETWEEN_BUDGET = 1040;   // triangle limit (LEVEL_BUDGET[1] in species.js)
const CLUMP_PULL = 0.2;        // how far each card moves towards its clump's middle, so gaps open between clumps and the branches show
const MID_PULL = 0.5;          // the same for the middle level's big square cards (more, or they close into one ball)
const MID_WRAP = 0.8;          // middle level: how much a card faces out of its own clump (1) instead of out of the whole crown (0)
// Far level (LOD 3 in the app; owner, 2026-11-12: "improve lod 3 far, I don't love that it's a ball"): it gets clumps too,
// fewer and pulled in harder, so its 40 cards make a few lit lumps with gaps between them instead of one even ball.
const FAR_CLUMPS = [5, 7];     // how many clumps (least, most)
const FAR_PULL = 0.6;          // like MID_PULL (only when a tree has too few cards for clumps)
const FAR_OUT = 0.8;           // far: a card sits this share of its clump's radius out from the clump's middle
const FAR_SIZE = 1.35;        // far: half a card's side, as a share of its clump's radius
const FAR_WRAP = 0.9;          // like MID_WRAP
const FAR_DIM = [0.42, 0.66];  // far card shade = FAR_DIM[0] + FAR_DIM[1] x how open to the sky it sits (middle: 0.65 + 0.37 x)
const FAR_UNDER = 0.35;        // far: how much darker a card is under its clump's middle
function findClumps(points, count, rnd) {
    const centres = [points[Math.floor(rnd() * points.length)].slice()];
    while (centres.length < count) {          // each new middle as far as possible from the others: clumps spread over the crown
        let best = null, bestD = -1;
        for (let t = 0; t < 24; t++) {
            const p = points[Math.floor(rnd() * points.length)];
            let d = Infinity;
            for (const c of centres) d = Math.min(d, (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2);
            if (d > bestD) { bestD = d; best = p; }
        }
        centres.push(best.slice());
    }
    const owner = new Array(points.length).fill(0);
    for (let round = 0; round < 8; round++) {
        points.forEach((p, i) => {
            let d = Infinity;
            centres.forEach((c, k) => { const e = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (e < d) { d = e; owner[i] = k; } });
        });
        const sum = centres.map(() => [0, 0, 0, 0]);
        points.forEach((p, i) => { const s = sum[owner[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
        sum.forEach((s, k) => { if (s[3]) centres[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    }
    return { owner, centres };
}

// The clumps of one tree, worked out once from all its usable cards, so the near and the middle level light the
// same clumps the same way and nothing jumps at the switch. owner[k] = clump of usable card k. open(at) = how open
// to the sky a spot in the crown is (0 deep inside or underneath, 1 on the outside and the top).
function crownClumps(spots, lc, seed, range = [8, 12]) {
    const r = makeRng((seed ^ 0x9e3779b9) >>> 0);
    const { owner, centres } = spots.length > 12 ? findClumps(spots, range[0] + Math.floor(r() * (range[1] - range[0] + 1)), r) : { owner: spots.map(() => 0), centres: [lc] };
    let reach = 1e-6, top = lc[1], bottom = lc[1];
    for (const s of spots) { reach = Math.max(reach, Math.hypot(s[0] - lc[0], s[2] - lc[2])); top = Math.max(top, s[1]); bottom = Math.min(bottom, s[1]); }
    const half = Math.max(1e-6, (top - bottom) / 2), mid = (top + bottom) / 2;
    const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const open = (at) => {
        const out = Math.hypot((at[0] - lc[0]) / reach, (at[1] - mid) / half, (at[2] - lc[2]) / reach);
        return Math.min(1, (0.22 + 0.78 * smooth(out, 0.4, 0.95)) * (0.55 + 0.45 * smooth((at[1] - mid) / half, -0.9, 0.2)));
    };
    return { owner, centres, open };
}
// Light direction of a spot p in clump cc: mostly out from the clump's middle (a bit flattened), partly out from the crown.
function ballLight(p, cc, whole, k = 0.75) {
    const b = norm([p[0] - cc[0], (p[1] - cc[1]) * 0.85, p[2] - cc[2]]);
    return norm([b[0] * k + whole[0] * (1 - k), b[1] * k + whole[1] * (1 - k), b[2] * k + whole[2] * (1 - k)]);
}

// Near and middle level: only the outer shell of the crown (owner, 2026-11-12: "dont need that many inner layers").
// Cards deep inside the crown were seen through the gaps as layer behind layer, and each one cost drawing time.
// Measured per direction from the crown's middle (crowns are not round): a card goes only when other cards sit
// much further out in the same direction, so it is covered; the outer cards of every side stay.
// OFF (0 = keep every card): at 0.75 the crowns went thin and hollow (owner, 2026-11-12: "i feel theres regression").
const INNER_DROP = 0;               // keep cards at least this share of the way out to the outermost card in their direction
const SHELL_AZ = 12, SHELL_EL = 6;  // direction bins round and up-down
function shellOnly(cards, place, lc, lod) {
    if (lod > 1 || cards.length < 24) return cards;
    const spots = cards.map(c => place(c.c));
    let top = -1e9, bottom = 1e9;
    for (const s of spots) { top = Math.max(top, s[1]); bottom = Math.min(bottom, s[1]); }
    const mid = (top + bottom) / 2;
    const bin = new Int32Array(spots.length), dist = new Float32Array(spots.length), far = new Float32Array(SHELL_AZ * SHELL_EL);
    spots.forEach((s, k) => {
        const dx = s[0] - lc[0], dy = s[1] - mid, dz = s[2] - lc[2], d = Math.hypot(dx, dy, dz);
        const az = Math.floor((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI) * SHELL_AZ) % SHELL_AZ;
        const el = Math.min(SHELL_EL - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, dy / Math.max(d, 1e-6)))) / Math.PI + 0.5) * SHELL_EL));
        bin[k] = az * SHELL_EL + el; dist[k] = d; far[bin[k]] = Math.max(far[bin[k]], d);
    });
    return cards.filter((c, k) => dist[k] >= far[bin[k]] * INNER_DROP);
}

// Middle and far level keep only a share of the model's cards (Birch: 168 of 712 at the middle level). Taken in
// sector order, the first cards of each sector came from the same few branches, so one side of the crown was left
// with a gap that showed the dark inside as a hole (owner, 2026-11-12: "always have the visible hole in the front").
// Now each next card is the one farthest from every card already taken, so the kept cards spread over the whole
// crown. The cards not taken follow after, so the clump finder still sees them all.
function spreadOut(cards, place, count) {
    if (count >= cards.length) return cards;
    const at = cards.map(c => place(c.c)), n = cards.length, mid = [0, 0, 0];
    for (const a of at) for (let k = 0; k < 3; k++) mid[k] += a[k] / n;
    const best = new Float64Array(n).fill(Infinity), used = new Uint8Array(n), out = [];
    let pick = 0, far = -1;
    at.forEach((a, k) => { const d = (a[0] - mid[0]) ** 2 + (a[1] - mid[1]) ** 2 + (a[2] - mid[2]) ** 2; if (d > far) { far = d; pick = k; } });
    for (let i = 0; i < count; i++) {
        used[pick] = 1; out.push(cards[pick]);
        const p = at[pick]; let next = -1, nd = -1;
        for (let j = 0; j < n; j++) {
            if (used[j]) continue;
            const d = (at[j][0] - p[0]) ** 2 + (at[j][1] - p[1]) ** 2 + (at[j][2] - p[2]) ** 2;
            if (d < best[j]) best[j] = d;
            if (best[j] > nd) { nd = best[j]; next = j; }
        }
        pick = next;
    }
    cards.forEach((c, k) => { if (!used[k]) out.push(c); });
    return out;
}

function angleGap(a, b) { let d = Math.abs(a - b) % 6.283185; return d > 3.141593 ? 6.283185 - d : d; }

// Same output as buildTree in treegen.js: arrays ready for the forest.
// between = the between level (LOD 1 in the app): built as the near level (lod 0) with fewer, bigger cards.
export function buildModelTree(spec, lod, between = false) {
    const plan = spec.model, m = MODELS[plan.name], { position: P, uv } = m.raw;
    const sx = plan.sx, sy = plan.sy, rnd = makeRng(plan.seed), lc = m.leafCentre;
    const pos = [], nor = [], uvs = [], info = [], idx = [];
    const vertex = (p, n, u, v, kind, shade) => { pos.push(p[0] * sx, p[1] * sy, p[2] * sx); nor.push(n[0], n[1], n[2]); uvs.push(u, v); info.push(kind, shade, 0); return pos.length / 3 - 1; };

    // Trunk: white bark, black marks (a very dark shade tells the material it is a mark).
    // Thicker main trunk (plan.fat), more at its foot. Corners are pushed out from the trunk's middle line by an amount
    // that depends only on where they are, so corners at the same spot always move together and the trunk pieces
    // cannot split apart (moving each corner along its own direction left thin slivers, owner 2026-11-12).
    // Branches further out are left as they are. The same at every level so nothing jumps at a switch.
    const fatter = (y) => (plan.fat || 0) * m.height * (0.004 + 0.009 * Math.max(0, 1 - y / (m.height * 0.45)));
    const spineAt = (y) => {
        const s = m.spine, k = y <= s[1].p[1] ? 0 : 1, t = Math.min(1, Math.max(0, (y - s[k].p[1]) / (s[k + 1].p[1] - s[k].p[1])));
        return { x: s[k].p[0] + (s[k + 1].p[0] - s[k].p[0]) * t, z: s[k].p[2] + (s[k + 1].p[2] - s[k].p[2]) * t, r: s[k].r + (s[k + 1].r - s[k].r) * t };
    };
    // Root flare (owner, 2026-11-12: "trunks all look average"; as in Painted valley): the foot spreads into a few
    // lumpy roots, and the trunk above is never quite round. Depends only on height and direction round the trunk.
    // The birches get a smaller flare (they had none, and stood on the ground like poles).
    const flare = (a, yy) => {
        const s = spineAt(Math.min(yy, m.spine[2].p[1])), ph = (plan.seed % 1000) / 159.2, y = yy / m.height, fat = plan.fat || 0;
        const root = s.r * Math.max(fat * 1.5, 0.7) * Math.exp(-y / 0.05) * (0.55 + 0.45 * Math.sin(a * 5 + ph) * Math.sin(a * 2 + 1 + ph));
        return root + s.r * 0.12 * Math.max(fat, 0.4) * Math.sin(a * 3 + y * 9 + ph) * Math.max(0, 1 - y / 0.5);
    };

    // Where a card sits after the lumps push it in or out from the middle of the crown (see modelPlan).
    const lumped = (c) => {
        const d = [c[0] - lc[0], c[1] - lc[1], c[2] - lc[2]], dn = norm(d);
        let s = 0;
        for (const l of plan.lobes) s += Math.sin(l.f * (dn[0] * l.d[0] + dn[1] * l.d[1] + dn[2] * l.d[2]) * Math.PI + l.p);
        const k = 1 + plan.lump * s / 3;
        return [lc[0] + d[0] * k, lc[1] + d[1] * k, lc[2] + d[2] * k];
    };
    // Leaves: the cards that are not in the bare patch, as many as the limit allows.
    const kept = m.cards.filter(c => {
        if (rnd() < plan.thin) return false;
        if (!plan.bare || c.c[1] >= m.height * 0.85) return true;
        const off = angleGap(Math.atan2(c.c[2] - lc[2], c.c[0] - lc[0]), plan.bare.a) / (plan.bare.w / 2);
        if (off >= 1) return true;
        // The bare patch is a dent (owner, 2026-11-11, option 2): only the outer cards in that direction go,
        // deepest in the middle of the patch, so you never see through the crown to the trunk.
        const band = Math.min(m.rim.length - 1, Math.floor(c.c[1] / m.height * m.rim.length));
        return Math.hypot(c.c[0] - lc[0], c.c[2] - lc[2]) < m.rim[band] * (0.55 + 0.4 * off);
    });
    // Taken one direction round the crown at a time, so however many cards fit, every side gets its share.
    const bySector = Array.from({ length: SECTORS }, () => []);
    for (const c of kept) bySector[Math.floor((Math.atan2(c.c[2] - lc[2], c.c[0] - lc[0]) + Math.PI) / (2 * Math.PI) * SECTORS) % SECTORS].push(c);
    const ordered = [];
    for (let i = 0; ordered.length < kept.length; i++) for (const list of bySector) if (i < list.length) ordered.push(list[i]);
    const whole = dropLoners(ordered, lumped, m.gap), shell = shellOnly(whole, lumped, lc, lod);
    if (lod < 2) {
        // Trunk and branches built here (js/model-wood.js), the same skeleton at every level: one limb for each group
        // of leaf clumps, a branch into each clump, twigs out to its leaves. The clumps are the ones the near level lights.
        const top = m.woodTop || (m.woodTop = woodTop(m)), s2 = m.spine[2];
        const axisAt = (y) => {
            if (y <= s2.p[1]) { const s = spineAt(y); return { p: [s.x, y, s.z], r: s.r + fatter(y) }; }
            const t = Math.min(1, (y - s2.p[1]) / Math.max(1e-6, top[1] - s2.p[1]));
            return { p: [s2.p[0] + (top[0] - s2.p[0]) * t, y, s2.p[2] + (top[2] - s2.p[2]) * t], r: s2.r * (1 - 0.7 * t) };
        };
        const spotsAll = shell.map(c => lumped(c.c)), cl = crownClumps(spotsAll, lc, plan.seed);
        const clumps = cl.centres.map((c, k) => ({ c, spots: spotsAll.filter((_, i) => cl.owner[i] === k) })).filter(c => c.spots.length);
        const level = between ? 'between' : lod === 0 ? 'near' : 'middle';
        addWood({ vertex, idx, level, clumps, axisAt, flare, topY: top[1], height: m.height, budget: WOOD_BUDGET[level], shade: spec.bark, seed: plan.seed });
    } else addSpineTube(m.spine.map(s => ({ p: s.p, r: s.r + fatter(s.p[1]) })), vertex, idx, spec.bark);
    const room = Math.min(between ? BETWEEN_CARDS : lod === 0 ? NEAR_CARDS : Infinity, Math.floor(((between ? BETWEEN_BUDGET : BUDGET[lod]) - 2 - idx.length / 3) / 2)), take = Math.max(0, Math.min(shell.length, room));
    const usable = lod > 0 || between ? spreadOut(shell, lumped, take) : shell;
    // The "puffy" direction for colour: out from the middle of the crown (a bit flattened), like the other trees.
    const puffy = (p) => norm([p[0] - lc[0], (p[1] - lc[1]) * 0.7, p[2] - lc[2]]);
    const shadeAt = (y) => 0.88 + 0.22 * y / m.height + (rnd() - 0.5) * 0.08;
    // Painted look (near and middle level): clumps, each lit as a ball; cards deep inside or under the crown darker,
    // cards on the outside and the top lighter, as a painter does it. Shared by both levels (crownClumps).
    const spots = lod < 3 ? usable.map(c => lumped(c.c)) : null;
    let crown = lod < 3 ? crownClumps(between ? shell.map(c => lumped(c.c)) : spots, lc, plan.seed, lod === 2 ? FAR_CLUMPS : undefined) : null;
    if (between) {   // clumps worked out on the near level's card order, so both levels light the same clumps
        const at = new Map(shell.map((c, i) => [c, i]));
        crown = { ...crown, owner: usable.map(c => crown.owner[at.get(c)]) };
    }
    if (lod === 0) {
        const grow = Math.min(1.4, Math.sqrt(usable.length / Math.max(1, take)));
        for (let k = 0; k < take; k++) {
            const card = usable[k], map = new Map(), cc = crown.centres[crown.owner[k]];
            const at = [0, 1, 2].map(a => spots[k][a] + (cc[a] - spots[k][a]) * CLUMP_PULL);
            const shade = shadeAt(card.c[1]) * (0.66 + 0.38 * crown.open(at));
            for (const v of card.verts) {
                const d = cornerOf(card, P, v), p = [0, 1, 2].map(a => at[a] + d[a] * grow);
                map.set(v, vertex(p, ballLight(p, cc, puffy(p)), uv[v * 2], uv[v * 2 + 1], 0, shade));
            }
            for (const tri of card.tris) for (let j = 0; j < 3; j++) idx.push(map.get(m.raw.index[tri + j]));
        }
    } else {
        // Square cards with the whole leaf picture, where the model's cards are, turned outwards with a random tilt.
        // Cards face mostly outwards (small tilt), so none is seen side-on as a flat slab. Each card gets its
        // own shade and partly its own light direction, and cards deep in the crown are darker, so the crown
        // reads as clumps of leaves instead of one smooth pale egg.
        // sized by the whole crown (before the inner cards were dropped), so the outer cards still close the crown
        const side = Math.sqrt(m.leafArea * SQUARE_COVER[lod] * (whole.length / m.cards.length) / Math.max(1, take));
        let depthMax = 1e-6;
        for (let k = 0; k < take; k++) { const c = usable[k].c; depthMax = Math.max(depthMax, Math.hypot(c[0] - lc[0], (c[1] - lc[1]) * 0.7, c[2] - lc[2])); }
        // Far level: each clump becomes one puff, its cards sitting round the clump's middle and sized by that clump
        // (radius = how far its leaves reach on average), so the crown reads as a few lumps, not one ball.
        const clumpR = lod === 2 && crown ? crown.centres.map(() => [0, 0]) : null;
        if (clumpR) spots.forEach((s, k) => { const cc = crown.centres[crown.owner[k]], r = clumpR[crown.owner[k]]; r[0] += Math.hypot(s[0] - cc[0], s[1] - cc[1], s[2] - cc[2]); r[1]++; });
        for (let k = 0; k < take; k++) {
            // Middle level: the same clumps as the near level. Its big cards are gathered well into their clump and
            // turned to wrap the clump instead of the whole crown, so the crown reads as a few leafy lumps like the near
            // level and not as one smooth ball (owner, 2026-11-12: "make middle ones look less a ball").
            const cc = crown ? crown.centres[crown.owner[k]] : null, c0 = lumped(usable[k].c);
            const pull = lod === 2 ? FAR_PULL : MID_PULL, wrap = lod === 2 ? FAR_WRAP : MID_WRAP;
            const R = clumpR ? clumpR[crown.owner[k]][0] / Math.max(1, clumpR[crown.owner[k]][1]) : 0;
            const c = R ? [0, 1, 2].map(a => cc[a] + norm([c0[0] - cc[0], c0[1] - cc[1], c0[2] - cc[2]])[a] * R * FAR_OUT) : cc ? [0, 1, 2].map(a => c0[a] + (cc[a] - c0[a]) * pull) : c0;
            const outAll = puffy(c), outClump = cc ? norm([c[0] - cc[0], (c[1] - cc[1]) * 0.85, c[2] - cc[2]]) : outAll;
            const out = cc ? norm([0, 1, 2].map(a => outAll[a] * (1 - wrap) + outClump[a] * wrap)) : outAll, tilt = randomUnit(rnd), roll = rnd() * 6.283, h = (R ? R * FAR_SIZE : side * 0.5) * (0.85 + rnd() * 0.3);
            const n = norm([out[0] + tilt[0] * CARD_TILT, out[1] + tilt[1] * CARD_TILT, out[2] + tilt[2] * CARD_TILT]);
            const depth = Math.hypot(c[0] - lc[0], (c[1] - lc[1]) * 0.7, c[2] - lc[2]) / depthMax;
            // Far level: it casts no sun shadow on itself (for speed), which is where the middle level's dark clump
            // undersides come from, so the dark is painted in: cards under their clump's middle and deep in the crown darker.
            const below = R ? Math.min(1, Math.max(0, (cc[1] - c[1]) / (R * FAR_OUT))) : 0;
            const own = (rnd() - 0.5) * 0.30, dim = crown ? (lod === 2 ? (FAR_DIM[0] + FAR_DIM[1] * crown.open(c)) * (1 - FAR_UNDER * below) : (0.66 + 0.38 * crown.open(c)) / 1.02) : 0.80 + 0.20 * Math.min(1, depth * 1.25);
            const light = crown ? (p) => ballLight(p, cc, puffy(p), 0.7)
                : (p) => { const q = puffy(p); return norm([q[0] + n[0] * 0.6 + tilt[0] * 0.35, q[1] + n[1] * 0.6 + tilt[1] * 0.35, q[2] + n[2] * 0.6 + tilt[2] * 0.35]); };
            const t0 = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b0 = cross(n, t0);
            const cs = Math.cos(roll) * h, sn = Math.sin(roll) * h;
            const t = [0, 1, 2].map(a => t0[a] * cs + b0[a] * sn), u = [0, 1, 2].map(a => -t0[a] * sn + b0[a] * cs);
            const centre = R ? c : [0, 1, 2].map(a => c[a] + out[a] * side * 0.12), shade = (shadeAt(c[1]) + own) * dim;
            const ids = [[-1, -1, 0, 0], [1, -1, 1, 0], [-1, 1, 0, 1], [1, 1, 1, 1]].map(([i, j, cu, cv]) => {
                const p = [0, 1, 2].map(a => centre[a] + t[a] * i + u[a] * j);
                return vertex(p, light(p), cu, cv, 0, shade);
            });
            idx.push(ids[0], ids[1], ids[2], ids[2], ids[1], ids[3]);
        }
    }
    return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uvs), info: new Float32Array(info), index: new Uint16Array(idx), triangles: idx.length / 3 };
}
