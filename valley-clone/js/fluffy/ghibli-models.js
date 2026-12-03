// ghibli-models.js - "Spruce 6": trees put together from the parts of one toon pine
// (village_generator_v3 pine_tree_06, read only, saved by tools/bake-ghibli-models.py):
//   top      the model's tip layer
//   sections the model's needle layers below it (each one a ring of branches round the trunk)
//   trunk    a plain tube, made here
// Every tree stacks resized copies of the sections up the trunk and puts the top on the tip. Only
// scale, turn and placement change, so every part keeps the model's own needles, picture and colours.
// No Three.js here, so the triangle check can use it too.
//
// Variety per tree (from its seed): height, slimmer or wider, how many layers, the gaps between them,
// which section each layer uses, each layer's size, flatness, turn and slight tilt, sometimes a missing
// side, and a slight lean of the trunk.
// Low triangles: near keeps a share of whole branch pieces (made a bit bigger), middle draws each kept
// branch as a bent card of 4 triangles, far as a flat card of 2 (each branch uses the whole picture).
import { BUDGET } from './species.js';
import { makeRng, norm } from './gen-util.js';
import { hasGlbPines, glbPinePlan, buildGlbPine } from './glb-pine.js';

const MODELS = {};
const LEAF_TARGET = [1900, 330, 80];    // most leaf triangles per detail level
const GROW_CAP = [1.4, 2.2, 3.0];        // how much a kept branch piece may be blown up
const PIECE_TRIS = [0, 4, 2];            // triangles per branch card at middle and far (near: the model's nearCards, 8 or 4)
const TRUNK = [[5, 3], [4, 1], [3, 1]];  // trunk sides and segments per level

// json = assets/ghibli-models/models.json, buffer = models.bin (an ArrayBuffer).
export function setGhibliModels(json, buffer) {
    for (const m of json.models) {
        const n = m.corners, o = m.offset || 0;
        const P = new Float32Array(buffer, o, n * 3), UV = new Float32Array(buffer, o + n * 12, n * 2), L = new Float32Array(buffer, o + n * 20, n);
        MODELS[m.name] = { ...m, ...findParts(P, UV, L, m.height, m.leafBox) };
    }
}
export const ghibliModel = (name) => MODELS[name];

// The model's own brightness by height (dark low down, pale at the top), used to recolour a part moved up or down.
const fade = (h) => { const t = Math.max(0, Math.min(1, (h - 0.12) / 0.83)); return 0.28 + 0.40 * t * t * (3 - 2 * t); };
// Brightness as the sandbox paints it: the model's brightness (0.28 low down to 0.68 at the top) squeezed hard,
// because the sun shadow of the upper layers already darkens the lower ones. Measured against the toon pine
// on screen: lower needles about (110,152,110), upper about (160,196,127).
const shadeOf = (b) => 0.86 + 0.2 * b;
// Colour turn: none. A bluer turn on the lower needles made whole forests look grey-teal from above (owner, 2026-11-11).
const coolOf = () => 0;

function findParts(P, UV, L, height, leafBox) {
    // Branch pieces: triangles that touch (corners at the same spot).
    const n = P.length / 3, parent = Array.from({ length: n }, (_, i) => i), spot = new Map();
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    for (let i = 0; i < n; i++) {
        const key = Math.round(P[i * 3] * 1e4) + ',' + Math.round(P[i * 3 + 1] * 1e4) + ',' + Math.round(P[i * 3 + 2] * 1e4);
        if (spot.has(key)) parent[find(i)] = find(spot.get(key)); else spot.set(key, i);
    }
    for (let i = 0; i < n; i += 3) { parent[find(i + 1)] = find(i); parent[find(i + 2)] = find(i); }
    const groups = new Map();
    for (let i = 0; i < n; i += 3) { const root = find(i); if (!groups.has(root)) groups.set(root, []); groups.get(root).push(i); }
    const pieces = [...groups.values()].map(starts => {
        const c = [0, 0, 0];
        let u = 0;
        for (const s of starts) for (let k = 0; k < 3; k++) { u += UV[(s + k) * 2] / (starts.length * 3); for (let a = 0; a < 3; a++) c[a] += P[(s + k) * 3 + a] / (starts.length * 3); }
        // where the branch meets the trunk: its corner nearest the trunk
        let inner = starts[0];
        for (const s of starts) for (let k = 0; k < 3; k++) { const i = s + k; if (Math.hypot(P[i * 3], P[i * 3 + 2]) < Math.hypot(P[inner * 3], P[inner * 3 + 2])) inner = i; }
        return { starts, c, u, joint: P[inner * 3 + 1] };
    }).filter(p => !leafBox || p.u >= leafBox[0]);      // wooden stems (bark part of the picture) are left out
    // Layers: pieces sorted by where they meet the trunk, cut where there is a gap.
    pieces.sort((a, b) => a.joint - b.joint);
    let layers = [[pieces[0]]];
    for (let i = 1; i < pieces.length; i++) {
        if (pieces[i].joint - pieces[i - 1].joint > height * 0.035) layers.push([]);
        layers.at(-1).push(pieces[i]);
    }
    // Tiny bits join the layer below them.
    for (let i = layers.length - 1; i > 0; i--) if (layers[i].length < 4 && i < layers.length - 1) { layers[i - 1].push(...layers[i]); layers.splice(i, 1); }
    // A pine with branches spread evenly up the trunk (no clear gaps): cut it into equal height bands instead.
    // Bits lying at the foot (not branches) are left out.
    if (layers.length < 4) {
        const real = pieces.filter(p => p.joint > height * 0.08), lo = real[0].joint, hi = real.at(-1).joint, BANDS = 7;
        layers = Array.from({ length: BANDS }, () => []);
        for (const p of real) layers[Math.min(BANDS - 1, Math.floor((p.joint - lo) / (hi - lo + 1e-6) * BANDS))].push(p);
        layers = layers.filter(l => l.length);
    }
    const r = makeRng(99);
    const parts = layers.map(list => {
        // Hub: the middle of the layer's branches, at the height where they meet the trunk.
        let hx = 0, hz = 0, jy = -1e9;
        for (const p of list) { jy = Math.max(jy, p.joint); hx += p.c[0] / list.length; hz += p.c[2] / list.length; }
        const at = (i) => [P[i * 3] - hx, P[i * 3 + 1] - jy, P[i * 3 + 2] - hz];
        const out = list.map(p => {
            const ids = p.starts.flatMap(s => [s, s + 1, s + 2]);
            const nearest = (u, v) => at(ids.reduce((b, i) => ((UV[i * 2] - u) ** 2 + (UV[i * 2 + 1] - v) ** 2 < (UV[b * 2] - u) ** 2 + (UV[b * 2 + 1] - v) ** 2 ? i : b), ids[0]));
            // The part of the picture this branch shows, and a 3 x 3 grid of its corners across it (for cards).
            let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
            for (const i of ids) { u0 = Math.min(u0, UV[i * 2]); u1 = Math.max(u1, UV[i * 2]); v0 = Math.min(v0, UV[i * 2 + 1]); v1 = Math.max(v1, UV[i * 2 + 1]); }
            return {
                tris: p.starts.map(s => [0, 1, 2].map(k => ({ p: at(s + k), uv: [UV[(s + k) * 2], UV[(s + k) * 2 + 1]], lum: L[s + k] / fade(P[(s + k) * 3 + 1] / height) }))),
                uvBox: [u0, u1, v0, v1],
                grid: [0, 0.5, 1].map(a => [0, 0.5, 1].map(b => nearest(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b))),
                c: [p.c[0] - hx, p.c[1] - jy, p.c[2] - hz]
            };
        });
        for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
        const ys = out.flatMap(q => q.tris.flatMap(t => t.map(c => c.p[1])));
        const reach = Math.max(...out.flatMap(q => q.tris.flatMap(t => t.map(c => Math.hypot(c.p[0], c.p[2])))));
        return { y: jy / height, pieces: out, radius: Math.max(...out.map(q => Math.hypot(q.c[0], q.c[2]))), reach, low: Math.min(...ys), high: Math.max(...ys), triCount: out.reduce((s, q) => s + q.tris.length, 0) };
    });
    return { top: parts.at(-1), sections: parts.slice(0, -1).length ? parts.slice(0, -1) : [parts[0]], layerCount: parts.length };
}

// The plan of one tree (all numbers from its seed).
export function ghibliModelPlan(sp, r, V, H) {
    // Spruce 6 is now the owner's two pine models drawn as they are (js/glb-pine.js, owner 2026-11-11).
    if (sp.glbPine && hasGlbPines()) return glbPinePlan(sp, r, V, H);
    const m = MODELS[sp.gmodel], k = 0.3 + V, size = H / m.height, secs = m.sections;
    // Target shape (owner's reference pine cluster, 2026-11-11): one steady narrow cone of many
    // overlapping drooping layers, needles from low on the trunk to the tip, no big gaps.
    // Width (in model units, like part.reach) at height h (part of H): grows fast below the tip, then slowly.
    const wide = 1 + (r() - 0.5) * 0.4 * k;                                  // slim or wide tree
    const baseReach = m.height * (0.27 + r() * 0.05) * wide;                 // half-width at the bottom layer
    const count = Math.max(7, Math.min(11, 9 + Math.round((r() - 0.5) * 3 * k)));   // how many layers
    const base = 0.30 + (r() - 0.5) * 0.06 * k;                               // where the lowest layer meets the trunk (part of the height)
    const highest = 0.91 + (r() - 0.5) * 0.02 * k;                            // where the highest layer meets it
    const reachAt = (h) => baseReach * Math.max(0.2, Math.pow(Math.max(0, (1 - h) / (1 - base)), 0.6));
    const lean = [(r() - 0.5) * 0.02 * k * H, (r() - 0.5) * 0.02 * k * H];
    const layers = [];
    // Top: at the tip, the model's own tip resized to this tree (a bit narrower, to fit the cone).
    const ts = size * (0.85 + r() * 0.15);
    const top = { part: m.top, s: ts * Math.sqrt(wide), sy: ts * (0.9 + r() * 0.2), turn: r() * 6.283, tilt: [0, 0] };
    // The top's branches all hang down from where they meet the trunk, so a small copy of it sits above
    // (the tip of the tree) and the trunk ends under it: no bare stick pokes out of the top.
    const crown = { part: m.top, s: top.s * (0.38 + r() * 0.08), sy: top.sy * (0.45 + r() * 0.1), turn: top.turn + 1.0 + r() * 1.5, tilt: [0, 0], y: H };
    top.y = H + m.top.low * top.sy * (0.28 + r() * 0.06);
    // Layers from the bottom up, wider apart low down and closer near the tip (like the reference),
    // with a little jitter. Each takes a section of about the wanted width (fuller sections more often)
    // and is resized to that width; its branches hang down over the layer below, so there are no gaps.
    const span = highest - base, step = (u) => u * 1.45 - 0.45 * u * u;
    for (let i = 0; i < count; i++) {
        const u = i / (count - 1), h = base + span * step(u) + (i > 0 && i < count - 1 ? (r() - 0.5) * 0.35 * span / count : 0);
        const want = reachAt(h) * (0.92 + r() * 0.16);
        const weights = secs.map(p => p.triCount * Math.exp(-(Math.log(p.reach / want) ** 2) / 0.12));
        let pick = r() * weights.reduce((a, b) => a + b, 0), part = secs[0];
        for (let j = 0; j < secs.length; j++) { pick -= weights[j]; if (pick <= 0) { part = secs[j]; break; } }
        const s = size * Math.max(0.3, Math.min(1.3, want / part.reach));
        const sy = s * (1.0 + r() * 0.25);                                   // branches droop (a little more or less)
        const y = Math.max(h * H, H * 0.06 - part.low * sy);                 // the lowest needles stay clear of the ground
        const side = r() < 0.12 * V && i < count - 1 ?{ a: r() * 6.283, w: 0.8 + r() * 1.0 } : null;   // a missing side
        layers.push({ part, s, sy, y, turn: r() * 6.283, tilt: [(r() - 0.5) * 0.12 * k, (r() - 0.5) * 0.12 * k], side });
    }
    layers.push(top, crown);
    const reach = Math.max(...layers.map(L => L.part.reach * L.s));
    return { name: sp.gmodel, H, tip: top.y, lean, layers, reach: reach + Math.hypot(lean[0], lean[1]), thick: m.trunkRadius * size * (m.trunkWidth || 1) * (0.8 + r() * 0.4) };
}

function gapAt(a, b) { let d = Math.abs(a - b) % 6.283185; return d > 3.141593 ? 6.283185 - d : d; }

// Same output as buildTree in treegen.js.
export function buildGhibliModel(spec, lod, between = false) {
    if (spec.gmodel.glbPine) return buildGlbPine(spec, lod, between);
    const plan = spec.gmodel, H = plan.H;
    const pos = [], nor = [], uvs = [], info = [], idx = [];
    const vertex = (p, n, u, v, kind, shade, hue = 0) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uvs.push(u, v); info.push(kind, shade, hue); return pos.length / 3 - 1; };
    const bend = (y) => { const f = (y / H) * (y / H); return [plan.lean[0] * f, plan.lean[1] * f]; };

    // Trunk: a tapering tube with a slight bend (kind 2 = trunk).
    const [sides, segs] = TRUNK[lod], rings = [];
    for (let j = 0; j <= segs; j++) {
        const y = plan.tip * j / segs, b = bend(y), rad = plan.thick * (1 - 0.85 * j / segs) * (j === 0 ? 1.25 : 1), ring = [];
        for (let k = 0; k < sides; k++) {
            const a = k / sides * 6.283, n = [Math.cos(a), 0, Math.sin(a)];
            ring.push(vertex([b[0] + n[0] * rad, y, b[1] + n[2] * rad], n, k / sides, j / segs, 2, 1));
        }
        rings.push(ring);
    }
    for (let j = 0; j < segs; j++) for (let k = 0; k < sides; k++) {
        const a = rings[j][k], b = rings[j][(k + 1) % sides], c = rings[j + 1][k], d = rings[j + 1][(k + 1) % sides];
        idx.push(a, c, b, b, c, d);
    }

    // Parts: every layer keeps the same share of its branch pieces; kept pieces grow to fill the space.
    // Near level: one bent card per branch (nearCards = 8 or 4 triangles), or the model's own triangles if it has no nearCards.
    const nearCards = MODELS[plan.name].nearCards || 0, ownTris = lod === 0 && !nearCards, per = lod === 0 ? nearCards : PIECE_TRIS[lod];
    const total = plan.layers.reduce((sum, L) => sum + (ownTris ? L.part.triCount : L.part.pieces.length * per), 0);
    const room = Math.min(LEAF_TARGET[lod], BUDGET[lod] - 2 - idx.length / 3);
    const keep = Math.min(1, room / total), grow = Math.min(GROW_CAP[lod], Math.sqrt(1 / keep));
    const middleY = H * 0.6;
    let used = 0;
    for (const L of plan.layers) {
        const cs = Math.cos(L.turn), sn = Math.sin(L.turn), b = bend(L.y);
        const place = (q) => {
            const x = (q[0] * cs - q[2] * sn) * L.s, z = (q[0] * sn + q[2] * cs) * L.s;
            return [b[0] + x, L.y + q[1] * L.sy + x * L.tilt[0] + z * L.tilt[1], b[1] + z];
        };
        const take = Math.min(L.part.pieces.length, Math.ceil(L.part.pieces.length * keep));
        for (let i = 0; i < take; i++) {
            const piece = L.part.pieces[i], cost = ownTris ? piece.tris.length : per;
            if (used + cost > room) break;
            if (L.side && gapAt(Math.atan2(piece.c[2], piece.c[0]) + L.turn, L.side.a) < L.side.w / 2) continue;
            const c = place(piece.c), out = norm([c[0] - b[0], (c[1] - middleY) * 0.7 + 0.08 * H, c[2] - b[1]]);
            const put = (q, u, v, lum) => {
                const p = place(q);
                return vertex([c[0] + (p[0] - c[0]) * grow, c[1] + (p[1] - c[1]) * grow, c[2] + (p[2] - c[2]) * grow], out, u, v, 0, shadeOf(lum * fade(p[1] / H)), coolOf(p[1] / H));
            };
            if (ownTris) for (const t of piece.tris) idx.push(...t.map(cn => put(cn.p, cn.uv[0], cn.uv[1], cn.lum)));
            else {
                // Card through the branch's corners, showing the branch's own part of the picture:
                // near bends both ways (8 triangles), middle bends once (4), far is flat (2).
                const k = piece.grid, B = piece.uvBox, lum = piece.tris[0][0].lum;
                const us = lod === 2 ? [0, 2] : [0, 1, 2], vs = lod === 0 && nearCards === 8 ? [0, 1, 2] : [0, 2];
                const ids = us.map(a => vs.map(z => put(k[a][z], B[0] + (B[1] - B[0]) * a / 2, B[2] + (B[3] - B[2]) * z / 2, lum)));
                for (let a = 0; a < us.length - 1; a++) for (let z = 0; z < vs.length - 1; z++)
                    idx.push(ids[a][z], ids[a + 1][z], ids[a][z + 1], ids[a][z + 1], ids[a + 1][z], ids[a + 1][z + 1]);
            }
            used += cost;
        }
    }
    return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uvs), info: new Float32Array(info), index: new Uint16Array(idx), triangles: idx.length / 3 };
}
