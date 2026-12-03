// treegen.js - builds a fluffy tree from a seed number.
// Same species + same seed always gives the same tree. No Three.js needed here,
// so the triangle counts can also be checked from the command line.
//
// A tree is made of three kinds of parts (stored per corner in "info"):
//   0 = leaf card (a flat square with the leaf picture on it)
//   1 = solid filler inside the leaves, so far-away trees have no holes
//   2 = trunk and branches
// Besides the kind, every corner stores a brightness and a small colour turn.
//
// The species table is in js/species.js, the shapes in js/shapes.js, the flat leaf strips in js/ribbons.js.

import { BUDGET, LEVEL_BUDGET, LEVEL_KIND, LEVELS, SPECIES, SPECIES_NAMES, DEFAULT_VARIATION } from './species.js';
import { makeRng, hashText, range, sub, add, mul, len, norm, cross, dot, randomUnit, bezier, ellipsoidArea } from './gen-util.js';
import { SHAPES } from './shapes.js';
import { addSkirts, addDrapes } from './ribbons.js';
import { modelPlan, buildModelTree } from './model-tree.js';
import { ghibliModelPlan, buildGhibliModel } from './ghibli-models.js';
import { glbPalmPlan, buildGlbPalm } from './glb-palm.js';
import { buildHorizon } from './horizon-level.js';
export { BUDGET, LEVEL_BUDGET, LEVELS, SPECIES, SPECIES_NAMES, DEFAULT_VARIATION };

// Trees whose shapes are built elsewhere register here: shape name -> { info(seed) -> { height, reach }, build(seed, lod) -> data }.
// js/valley-oak.js registers 'valley' (the Valley Oak); it must be imported before such trees are built.
const BUILDERS = {};
export function setTreeBuilder(shape, builder) { BUILDERS[shape] = builder; }

// ---- 1. the plan of one tree ------------------------------------------------
// How far the lumpy outline sticks out in one direction (1 = perfectly round).
function lumpAt(blob, d) {
    let s = 0;
    for (const l of blob.lobes) s += Math.sin(l.f * dot(d, l.d) * Math.PI + l.p);
    return 1 + blob.lump * s / 3;
}

// variation: 0 = tidy (every tree close to the usual shape), 1 = wild.
export function makeTreeSpec(speciesName, seed, variation = DEFAULT_VARIATION) {
    const sp = SPECIES[speciesName] || SPECIES['Oak'];
    const V = Math.max(0, Math.min(1, variation)), k = 0.3 + V, spreadV = Math.min(1, V * 1.4);
    const r = makeRng((hashText(speciesName) ^ Math.imul(seed | 0, 2654435761)) >>> 0);
    const rv = (a) => (a[0] + a[1]) / 2 + (r() - 0.5) * (a[1] - a[0]) * k;
    // Age: young trees are small and thin, old trees are big, wide and a bit bare.
    const ageRoll = r(), agePick = r();
    const age = sp.noAge ? 0 : ageRoll < 0.22 * V ? -1 : ageRoll > 1 - 0.18 * V ? 1 : 0;
    const H = rv(sp.height) * (age < 0 ? 0.5 + 0.2 * agePick : age > 0 ? 1.1 + 0.2 * agePick : 1);
    // Crown width and trunk thickness: at Variation 0.7 trunks go from about half to almost twice the usual.
    const wide = (age > 0 ? 1.2 : age < 0 ? 0.9 : 1) * (1 + (r() - 0.5) * 0.7 * V);
    const thick = (age > 0 ? 1.3 : age < 0 ? 0.75 : 1) * (1 + (r() - 0.5) * 1.0 * V);
    const count = (a) => { const x = age < 0 ? r() * 0.5 : r(); return Math.min(a[1], a[0] + Math.floor(x * (a[1] - a[0] + 1))); };
    const leanAngle = r() * 6.283, leanAmount = H * sp.lean * r() * k;
    const lean = [Math.cos(leanAngle) * leanAmount, 0, Math.sin(leanAngle) * leanAmount];

    // shape 'model': the tree comes from a hand-made model (see js/model-tree.js).
    const context = { sp, r, V, rv, H, age, wide, thick, lean, count };
    if (sp.built && !BUILDERS[sp.built]) throw new Error(speciesName + ': its builder is not loaded (import js/valley-oak.js first)');
    const built = sp.built ? BUILDERS[sp.built].info(seed) : null;
    const plan = built ? {} : sp.shape === 'glbPalm' ? { gmodel: glbPalmPlan(sp, r, V, H) } : sp.shape === 'gmodel' ? { gmodel: ghibliModelPlan(sp, r, V, H) } : sp.shape === 'model' ? { model: modelPlan(sp, r, V, H) } : SHAPES[sp.shape](context);
    const blobs = plan.blobs || [], tubes = plan.tubes || [], skirts = plan.skirts || [], drapes = plan.drapes || [], fronds = plan.fronds || [];

    // Middle of all the leaves (the colour fades from here towards the sun) and how far the tree reaches.
    let centre = [0, 0, 0], total = 0, reach = 0.3, yMin = 1e9, yMax = -1e9;
    for (const b of blobs) {
        const w = b.r[0] * b.r[1] * b.r[2];
        centre = add(centre, mul(b.c, w)); total += w;
        reach = Math.max(reach, Math.hypot(b.c[0], b.c[2]) + b.r[0]);
        yMin = Math.min(yMin, b.c[1]); yMax = Math.max(yMax, b.c[1]);
    }
    for (const s of skirts) {
        const w = s.R * s.R;
        centre = add(centre, mul([s.c[0], s.c[1] - s.drop * 0.5, s.c[2]], w)); total += w;
        reach = Math.max(reach, Math.hypot(s.c[0], s.c[2]) + s.R * (1 + s.lop));
    }
    for (const t of tubes) reach = Math.max(reach, Math.hypot(t.p2[0], t.p2[2]));
    for (const f of fronds) reach = Math.max(reach, Math.hypot(f.p[0], f.p[2]) + f.L);
    if (plan.model) reach = plan.model.reach;
    if (plan.gmodel) reach = plan.gmodel.reach;
    if (built) reach = built.reach;
    centre = total > 0 ? mul(centre, 1 / total) : [lean[0] * 0.6, H * 0.6, lean[2] * 0.6];

    // Colour inside one tree: lower balls a bit darker, top a bit lighter, a few clumps another shade.
    for (const b of blobs) {
        const t = yMax > yMin ? (b.c[1] - yMin) / (yMax - yMin) : 0.5;
        b.shade = 1 + ((t - 0.5) * 0.22 + (r() - 0.5) * 0.14) * spreadV;
        b.hue = r() < 0.22 ? (r() - 0.5) * 0.5 * V : 0;
    }
    // Bare patches: a few places where the leaves are missing.
    const holes = [];
    if (blobs.length && r() < 0.5 * V) {
        const n = r() < 0.3 ? 2 : 1;
        for (let i = 0; i < n; i++) { const d = randomUnit(r); d[1] = Math.min(d[1], 0.3); holes.push({ bi: Math.floor(r() * blobs.length), d: norm(d), cos: 0.75 - 0.25 * r() }); }
    }

    // Colour shift per tree: [turn on the colour wheel, richness, brightness].
    const tint = [(r() * 2 - 1) * sp.hue * k, rv(sp.sat), rv(sp.bright)];
    const odd = r();
    if (odd < 0.06 * V) { if (!sp.warm) tint[0] -= 0.45; tint[2] *= 1.08; }                // a yellowing tree
    else if (odd < 0.13 * V) { tint[1] *= 0.85; tint[2] *= 0.66; }           // a clearly darker tree

    return {
        species: speciesName, seed, variation: V, age, height: built ? built.height : H, radius: reach, built: sp.built || null, blobs, tubes, skirts, drapes, fronds, holes, centre, tint, model: plan.model || null, gmodel: plan.gmodel || null,
        bark: 0.85 + r() * 0.3, cardSize: sp.card, density: (sp.density || 1) * (age > 0 ? 0.8 : 1), core: sp.core || 0.62, leafyCore: !!sp.leafyCore, cardSeed: (r() * 4294967296) >>> 0
    };
}

// ---- 2. turning the plan into triangles -------------------------------------
function makeWriter() {
    const pos = [], nor = [], uv = [], info = [], idx = [];
    return {
        vertex(p, n, u, v, kind, shade, hue = 0) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(u, v); info.push(kind, shade, hue); return pos.length / 3 - 1; },
        tri(a, b, c) { idx.push(a, b, c); },
        tris() { return idx.length / 3; },
        finish() {
            return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uv), info: new Float32Array(info), index: new Uint16Array(idx), triangles: idx.length / 3 };
        }
    };
}

// The "puffy" direction used for colour: half from the middle of the whole tree,
// half from the middle of this blob. This is what gives the soft anime shading.
function puffy(spec, blob, p) {
    const a = norm(sub(p, spec.centre)), b = norm(sub(p, blob.c));
    return norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
}

// A round tube along a curve. The picture position stored for the bark is
// (around the tube, metres along it), which the birch marks use.
function addTube(w, path, sides, segments, shade) {
    const rings = [], length = len(sub(path.p1, path.p0)) + len(sub(path.p2, path.p1));
    for (let s = 0; s <= segments; s++) {
        const t = s / segments, p = bezier(path.p0, path.p1, path.p2, t);
        const tangent = norm(sub(bezier(path.p0, path.p1, path.p2, Math.min(1, t + 0.01)), bezier(path.p0, path.p1, path.p2, Math.max(0, t - 0.01))));
        const side = norm(cross(tangent, Math.abs(tangent[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0])), up = cross(tangent, side);
        const radius = path.r0 + (path.r1 - path.r0) * t + (path.flare ? path.r0 * 0.5 * Math.pow(1 - t, 6) : 0);
        const ring = [];
        for (let k = 0; k < sides; k++) {
            const a = k / sides * 6.283, n = add(mul(side, Math.cos(a)), mul(up, Math.sin(a)));
            ring.push(w.vertex(add(p, mul(n, radius)), n, Math.abs(2 * k / sides - 1), t * length, 2, shade));
        }
        rings.push(ring);
    }
    for (let s = 0; s < segments; s++) for (let k = 0; k < sides; k++) {
        const a = rings[s][k], b = rings[s][(k + 1) % sides], c = rings[s + 1][k], d = rings[s + 1][(k + 1) % sides];
        w.tri(a, c, b); w.tri(b, c, d);
    }
}

// level 0 = trunk and stems (always drawn), 1 = branches (near and middle), 2 = twigs (near only).
// Branches marked "far" are also kept on the far level (the dead tree needs them).
function addTubes(w, spec, lod) {
    for (const t of spec.tubes) {
        if (t.level === 0) addTube(w, t, [6, 5, 3][lod], [5, 3, 2][lod], spec.bark);
        else if (lod === 2) { if (t.far) addTube(w, t, 3, 1, spec.bark); }
        else if (t.level === 1 || lod === 0) addTube(w, t, lod === 0 ? 4 : 3, lod === 0 ? 2 : 1, spec.bark);
    }
}

const T = (1 + Math.sqrt(5)) / 2;
const ICO_V = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]].map(norm);
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
const OCT_V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const OCT_F = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
const CORE_SHADE = 0.9;

// Near and middle levels: one small solid shape inside every blob.
// Smaller (core 0.62, was 0.72) and darker (CORE_DIM) than before: where it shows between the cards it reads
// as shade inside the crown, not as a smooth green ball (owner, 2026-11-11, circled on a Bush).
const CORE_DIM = 0.6;
function addCores(w, spec, lod) {
    const V = lod === 0 ? ICO_V : OCT_V, F = lod === 0 ? ICO_F : OCT_F;
    for (const b of spec.blobs) {
        const ids = V.map(d => {
            const k = lumpAt(b, d) * spec.core, p = [b.c[0] + d[0] * b.r[0] * k, b.c[1] + d[1] * b.r[1] * k, b.c[2] + d[2] * b.r[2] * k];
            return w.vertex(p, puffy(spec, b, p), 0.5, 0.5, 1, CORE_SHADE * CORE_DIM * b.shade, b.hue);
        });
        for (const f of F) w.tri(ids[f[0]], ids[f[1]], ids[f[2]]);
    }
}

// Far level: one solid shape wrapped around all the blobs together.
// It is small (16 triangles, so more leaf cards fit) and darker, so where it shows between the cards it
// reads as shade inside the crown, not as a smooth blob.
const HULL_SHADE = 0.62;
function addHull(w, spec) {
    const sides = 4, lats = [-0.55, 0.55], o = spec.centre;
    const point = (d) => {
        let best = 0.3, owner = spec.blobs[0];
        for (const b of spec.blobs) {
            const q = [(o[0] - b.c[0]) / b.r[0], (o[1] - b.c[1]) / b.r[1], (o[2] - b.c[2]) / b.r[2]];
            const e = [d[0] / b.r[0], d[1] / b.r[1], d[2] / b.r[2]];
            const A = dot(e, e), B = 2 * dot(q, e), C = dot(q, q) - 1, disc = B * B - 4 * A * C;
            if (disc < 0) continue;
            const t = (-B + Math.sqrt(disc)) / (2 * A);
            if (t > best) { best = t; owner = b; }
        }
        const p = add(o, mul(d, best * 0.62));    // kept well inside the leaves: the far leaf cards make the outline and hide it
        return w.vertex(p, puffy(spec, owner, p), 0.5, 0.5, 1, CORE_SHADE * HULL_SHADE * owner.shade, owner.hue);
    };
    const top = point([0, 1, 0]), bottom = point([0, -1, 0]);
    const rings = lats.map((lat, j) => {
        const ring = [];
        for (let k = 0; k < sides; k++) { const a = (k + j * 0.5) / sides * 6.283; ring.push(point([Math.cos(lat) * Math.cos(a), Math.sin(lat), Math.cos(lat) * Math.sin(a)])); }
        return ring;
    });
    for (let k = 0; k < sides; k++) {
        const n = (k + 1) % sides;
        const last = rings.length - 1;
        w.tri(bottom, rings[0][k], rings[0][n]);
        w.tri(top, rings[last][n], rings[last][k]);
        for (let j = 0; j < last; j++) { w.tri(rings[j][k], rings[j + 1][k], rings[j][n]); w.tri(rings[j][n], rings[j + 1][k], rings[j + 1][n]); }
    }
}

// Far level of a layered conifer: one solid cone inside the layers.
function addConeHull(w, spec) {
    const S = spec.skirts, sides = 5, pick = [S[0], S[Math.floor((S.length - 1) / 2)], S[S.length - 1]];
    const point = (s, p, n) => w.vertex(p, n, 0.5, 0.5, 1, CORE_SHADE * s.shade * 0.85, s.hue);
    const rings = pick.map((s, j) => {
        const ring = [];
        for (let k = 0; k < sides; k++) {
            const a = (k + j * 0.5) / sides * 6.283, n = [Math.cos(a), 0, Math.sin(a)];
            ring.push(point(s, [s.c[0] + n[0] * s.R * 0.38, s.c[1] - s.drop * 0.5, s.c[2] + n[2] * s.R * 0.38], norm([n[0], 0.6, n[2]])));
        }
        return ring;
    });
    const first = pick[0], last = pick[2];
    const bottom = point(first, [first.c[0], first.c[1] - first.drop, first.c[2]], [0, -1, 0]);
    const top = point(last, [last.c[0], last.c[1] + last.R * 0.3, last.c[2]], [0, 1, 0]);
    for (let k = 0; k < sides; k++) {
        const n = (k + 1) % sides;
        w.tri(bottom, rings[0][k], rings[0][n]);
        w.tri(top, rings[2][n], rings[2][k]);
        for (let j = 0; j < 2; j++) { w.tri(rings[j][k], rings[j + 1][k], rings[j][n]); w.tri(rings[j][n], rings[j + 1][k], rings[j + 1][n]); }
    }
}

// All the places a leaf card could go, spread evenly over every blob.
// The list is ordered so that "the first N" is always an even spread too:
// that is how the lower detail levels keep the same shape with fewer cards.
function getCards(spec) {
    if (spec._cards) return spec._cards;
    const r = makeRng(spec.cardSeed), areas = spec.blobs.map(b => ellipsoidArea(b.r));
    const areaSum = areas.reduce((a, b) => a + b, 0);
    const lists = [];
    let total = 0, visibleArea = 0;
    spec.blobs.forEach((b, bi) => {
        const want = Math.ceil(areas[bi] / areaSum * 2400), list = [];
        for (let i = 0; i < want; i++) {
            const u = (b.u0 + i * 0.7548776662) % 1, v = (b.v0 + i * 0.5698402910) % 1;
            const z = 1 - 2 * u, s = Math.sqrt(1 - z * z), d = [s * Math.cos(6.283 * v), z, s * Math.sin(6.283 * v)];
            const k = lumpAt(b, d) * (0.88 + r() * 0.14);
            const p = [b.c[0] + d[0] * b.r[0] * k, b.c[1] + d[1] * b.r[1] * k, b.c[2] + d[2] * b.r[2] * k];
            const tilt = randomUnit(r), roll = r() * 6.283, size = 0.85 + r() * 0.3;
            const shade = b.shade * (0.95 + r() * 0.1);
            if (p[1] < 0.12) continue;
            if (spec.holes.some(h => h.bi === bi && dot(h.d, d) > h.cos)) continue;   // a bare patch
            let hidden = false;
            for (let j = 0; j < spec.blobs.length && !hidden; j++) {
                if (j === bi) continue;
                const o = spec.blobs[j], q = [(p[0] - o.c[0]) / o.r[0], (p[1] - o.c[1]) / o.r[1], (p[2] - o.c[2]) / o.r[2]];
                hidden = dot(q, q) < 0.72;
            }
            if (hidden) continue;
            list.push({ p, n: norm([d[0] + tilt[0] * 0.9, d[1] + tilt[1] * 0.9, d[2] + tilt[2] * 0.9]), roll, size, shade });
        }
        lists.push(list); total += list.length; visibleArea += areas[bi] * list.length / want;
    });
    spec._cards = { lists, total, visibleArea };
    return spec._cards;
}

// between: fewer near cards (as many as the between budget allows), each grown more so the crown stays closed.
function addCards(w, spec, lod, budget, between = false) {
    const cards = getCards(spec), s0 = spec.cardSize;
    if (!cards.total || budget < 1) return 0;
    let placed = 0;
    const full = Math.min(cards.total, Math.round(6 * cards.visibleArea / (s0 * s0) * spec.density));
    let count, size;
    if (lod === 0) { count = Math.min(budget, full); size = s0 * Math.min(between ? 1.8 : 1.3, Math.sqrt(full / count)); }
    else if (lod === 1) { count = Math.min(budget, Math.round(full * 0.25)); size = s0 * Math.min(2.3, Math.sqrt(0.8 * full / count)); }
    else { count = Math.min(budget, Math.max(6, Math.round(full * 0.3))); size = s0 * Math.min(3.0, Math.sqrt(0.5 * full / count)); }
    spec.blobs.forEach((b, bi) => {
        const list = cards.lists[bi], take = Math.min(list.length, Math.floor(count * list.length / cards.total));
        // Bigger cards sit a little deeper, so the outline stays the same, but never as deep as the far core (0.62).
        const pull = Math.max(0.86, 1 - 0.35 * (size - s0) / ((b.r[0] + b.r[1] + b.r[2]) / 3));
        for (let i = 0; i < take; i++) {
            const c = list[i], p = add(b.c, mul(sub(c.p, b.c), pull)), h = size * c.size * 0.5;
            const t0 = norm(cross(c.n, Math.abs(c.n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b0 = cross(c.n, t0);
            const cs = Math.cos(c.roll) * h, sn = Math.sin(c.roll) * h;
            const t = add(mul(t0, cs), mul(b0, sn)), u = add(mul(t0, -sn), mul(b0, cs));
            const corners = [sub(sub(p, t), u), sub(add(p, t), u), add(sub(p, t), u), add(add(p, t), u)];
            const uvs = [[0, 0], [1, 0], [0, 1], [1, 1]];
            const ids = corners.map((q, k) => w.vertex(q, puffy(spec, b, q), uvs[k][0], uvs[k][1], 0, c.shade, b.hue));
            w.tri(ids[0], ids[1], ids[2]); w.tri(ids[2], ids[1], ids[3]);
        }
        placed += take;
    });
    return placed;
}

// leafyCore species (Cypress): instead of the solid filler, a darker layer of leaf cards deep in each clump, so what
// shows through the gaps is shaded leaves, not one smooth dark column (owner 2026-11-12, circled on a Cypress).
// The cards come from the end of each clump's list, so they face other ways than the outer cards in front of them.
const INNER_DEPTH = 0.55, INNER_SIZE = 1.25, INNER_DIM = 0.5;
function addInnerCards(w, spec, count) {
    const cards = getCards(spec), s0 = spec.cardSize;
    if (!cards.total || count < 1) return;
    spec.blobs.forEach((b, bi) => {
        const list = cards.lists[bi], take = Math.min(list.length, Math.floor(count * list.length / cards.total));
        for (let i = 0; i < take; i++) {
            const c = list[list.length - 1 - i], p = add(b.c, mul(sub(c.p, b.c), INNER_DEPTH)), h = s0 * INNER_SIZE * c.size * 0.5;
            const t0 = norm(cross(c.n, Math.abs(c.n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b0 = cross(c.n, t0);
            const cs = Math.cos(c.roll) * h, sn = Math.sin(c.roll) * h;
            const t = add(mul(t0, cs), mul(b0, sn)), u = add(mul(t0, -sn), mul(b0, cs));
            const corners = [sub(sub(p, t), u), sub(add(p, t), u), add(sub(p, t), u), add(add(p, t), u)];
            const uvs = [[0, 0], [1, 0], [0, 1], [1, 1]];
            const ids = corners.map((q, k) => w.vertex(q, puffy(spec, b, q), uvs[k][0], uvs[k][1], 0, c.shade * INNER_DIM, b.hue));
            w.tri(ids[0], ids[1], ids[2]); w.tri(ids[2], ids[1], ids[3]);
        }
    });
}

// Builds one detail level of one tree, as the app counts them: 0 near, 1 between, 2 middle, 3 far, 4 horizon
// (see LEVELS in species.js). The between level (1) is each builder's near level with fewer triangles (between = true).
// A builder may still answer with its near shape marked same: 0; the forest then draws the near level there.
export function buildTree(spec, level) {
    return level === 1 ? buildKind(spec, 0, true) : buildKind(spec, LEVEL_KIND[level]);
}

// The builders' own levels: 0 = near, 1 = middle, 2 = far, 3 = horizon (made from the far level).
// between: the near level cut down to LEVEL_BUDGET[1] (about 1,000 triangles).
function buildKind(spec, lod, between = false) {
    if (lod === 3) return buildHorizon(buildKind(spec, 2), !!spec.gmodel?.glbPalm);
    if (spec.built) return BUILDERS[spec.built].build(spec.seed, lod, between);
    if (spec.gmodel?.glbPalm) return buildGlbPalm(spec, lod, between);
    if (spec.gmodel) return buildGhibliModel(spec, lod, between);
    if (spec.model) return buildModelTree(spec, lod, between);
    const w = makeWriter();
    addTubes(w, spec, lod);
    const leafy = spec.leafyCore && lod === 0;   // near and between: inner leaf cards instead of the solid filler
    if (lod === 2) { if (spec.blobs.length) addHull(w, spec); else if (spec.skirts.length) addConeHull(w, spec); }
    else if (!leafy) addCores(w, spec, lod);
    addSkirts(w, spec, lod);
    addDrapes(w, spec, lod);
    if (spec.blobs.length) {
        const room = Math.floor(((between ? LEVEL_BUDGET[1] : BUDGET[lod]) - 2 - w.tris()) / 2);
        // between: a fifth of the room goes to the inner cards; near: whatever the outer cards leave, up to 35% of them
        const inner = leafy && between ? Math.round(room * 0.2) : 0;
        const outer = addCards(w, spec, lod, room - inner, between);
        if (leafy) addInnerCards(w, spec, between ? inner : Math.min(room - outer, Math.round(outer * 0.35)));
    }
    return w.finish();
}

// Triangle counts for one tree at every detail level.
export function countTriangles(speciesName, seed, variation) {
    const spec = makeTreeSpec(speciesName, seed, variation);
    return Array.from({ length: LEVELS }, (_, level) => buildTree(spec, level).triangles);
}
