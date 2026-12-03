// glb-pine.js - "Spruce 6" drawn straight from the owner's pine models, as they are (owner, 2026-11-11):
//   assets/pines/pine-05.glb  (pine_tree_05_27920.glb)  1,627 needle + 28 trunk triangles
//   assets/pines/pine-06.glb  (pine_tree_06_26340.glb)  1,860 needle + 28 trunk triangles
// Each tree picks one of the two and is only resized (and a little wider or slimmer); the forest gives
// every tree its own turn. Colours come from the species colours (changeable in Settings); the model's own
// corner colours only give the brightness (dark low down, pale at the top).
// Near: each branch piece becomes one card bent twice (8 triangles; 4 if that does not fit), at most NEAR_CAP
// triangles (owner, 2026-11-11: less detailed; tried single sided, back to two-sided). Middle and far (fewer triangles): each branch piece becomes one
// card through its corners (middle 4 triangles, far 2), as many as fit, kept ones made a bit bigger.
// No Three.js here, so the triangle check can use it too.
import { BUDGET, LEVEL_BUDGET } from './species.js';
import { makeRng, norm } from './gen-util.js';

export const GLB_PINES = ['assets/pines/pine-05.glb', 'assets/pines/pine-06.glb'];
const MODELS = [];
const GROW_CAP = [1.4, 2.0, 2.8];
// Near (owner, 2026-11-11: "way too many tris ... make it less detailed, single sided"): every branch piece as one
// card bent twice (8 triangles), or bent once (4) when that does not fit, all under NEAR_CAP.
const NEAR_CAP = 1300;
// Card shapes: which picture columns and rows of the piece are used (0, 1, 2 = start, middle, end).
const CARD = { 8: [[0, 1, 2], [0, 1, 2]], 4: [[0, 1, 2], [0, 2]], 2: [[0, 2], [0, 2]] };

export const hasGlbPines = () => MODELS.length > 0;

// Reads one .glb (an ArrayBuffer): the mesh of the node named like *Trunk and the one named like *Leaves.
function readGlb(buffer) {
    const view = new DataView(buffer), jsonLength = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength))), bin = 20 + jsonLength + 8;
    const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, BYTES = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 };
    const read = (i) => {
        const a = json.accessors[i], bv = json.bufferViews[a.bufferView], k = SIZE[a.type], c = a.componentType;
        const start = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), step = bv.byteStride || k * BYTES[c], out = new Float32Array(a.count * k);
        for (let n = 0; n < a.count; n++) for (let j = 0; j < k; j++) {
            const at = start + n * step + j * BYTES[c];
            out[n * k + j] = c === 5126 ? view.getFloat32(at, true) : c === 5125 ? view.getUint32(at, true) : c === 5123 ? view.getUint16(at, true) / (a.normalized ? 65535 : 1) : view.getUint8(at) / (a.normalized ? 255 : 1);
        }
        return out;
    };
    const mesh = (word) => {
        const node = json.nodes.find(n => n.mesh !== undefined && n.name.toLowerCase().includes(word));
        const p = json.meshes[node.mesh].primitives[0], P = read(p.attributes.POSITION);
        const t = node.translation || [0, 0, 0], s = node.scale || [1, 1, 1];
        for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] = P[i + k] * s[k] + t[k];
        return { P, N: read(p.attributes.NORMAL), UV: p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null,
            C: p.attributes.COLOR_0 !== undefined ? read(p.attributes.COLOR_0) : null, csize: p.attributes.COLOR_0 !== undefined ? SIZE[json.accessors[p.attributes.COLOR_0].type] : 0,
            I: p.indices !== undefined ? read(p.indices) : Float32Array.from({ length: P.length / 3 }, (_, i) => i) };
    };
    return { trunk: mesh('trunk'), leaves: mesh('lea') };
}

// pine_tree_05 is a HALF tree (made to face the camera in the owner's game): its trunk stands at one edge and
// almost all branches grow out to one side. Such a model is centred on its trunk and gets a copy of its
// branches turned half way round the trunk, so it is a full tree from every side (owner, 2026-11-11).
function makeWhole(trunk, leaves) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < trunk.P.length; i += 3) if (trunk.P[i + 1] < 0.5) { x0 = Math.min(x0, trunk.P[i]); x1 = Math.max(x1, trunk.P[i]); z0 = Math.min(z0, trunk.P[i + 2]); z1 = Math.max(z1, trunk.P[i + 2]); }
    const bx = (x0 + x1) / 2, bz = (z0 + z1) / 2;
    for (const m of [trunk, leaves]) for (let i = 0; i < m.P.length; i += 3) { m.P[i] -= bx; m.P[i + 2] -= bz; }
    const { P, I } = leaves, n = P.length / 3;
    let cx = 0, cz = 0, reach = 0;
    for (let i = 0; i < n; i++) { cx += P[i * 3] / n; cz += P[i * 3 + 2] / n; reach = Math.max(reach, Math.hypot(P[i * 3], P[i * 3 + 2])); }
    if (Math.hypot(cx, cz) < reach * 0.1) return false;          // already a full tree (pine_tree_06: about 0.02; pine_tree_05: 0.19)
    const twice = (A, k, flip) => { const out = new Float32Array(A.length * 2); out.set(A); for (let i = 0; i < A.length; i++) out[A.length + i] = flip && (i % k === 0 || i % k === 2) ? -A[i] : A[i]; return out; };
    leaves.P = twice(P, 3, true); leaves.N = twice(leaves.N, 3, true); leaves.UV = twice(leaves.UV, 2, false);
    if (leaves.C) leaves.C = twice(leaves.C, leaves.csize, false);
    const J = new Float32Array(I.length * 2); J.set(I); for (let i = 0; i < I.length; i++) J[I.length + i] = I[i] + n;
    leaves.I = J;
    return true;
}

export function addGlbPine(buffer) {
    const { trunk, leaves } = readGlb(buffer);
    makeWhole(trunk, leaves);
    const { P, UV, C, I, csize } = leaves;
    let height = 0, reach = 0;
    for (let i = 0; i < P.length; i += 3) { height = Math.max(height, P[i + 1]); reach = Math.max(reach, Math.hypot(P[i], P[i + 2])); }
    const lum = (i) => C ? (C[i * csize] * 0.3 + C[i * csize + 1] * 0.55 + C[i * csize + 2] * 0.15) : 0.5;
    // Branch pieces: triangles that share a corner position.
    const n = P.length / 3, parent = Array.from({ length: n }, (_, i) => i), spot = new Map();
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    for (let i = 0; i < n; i++) {
        const key = Math.round(P[i * 3] * 1e4) + ',' + Math.round(P[i * 3 + 1] * 1e4) + ',' + Math.round(P[i * 3 + 2] * 1e4);
        if (spot.has(key)) parent[find(i)] = find(spot.get(key)); else spot.set(key, i);
    }
    for (let t = 0; t < I.length; t += 3) { parent[find(I[t + 1])] = find(I[t]); parent[find(I[t + 2])] = find(I[t]); }
    const groups = new Map(), triLists = new Map();
    for (let t = 0; t < I.length; t += 3) {
        const r = find(I[t]);
        if (!groups.has(r)) { groups.set(r, new Set()); triLists.set(r, []); }
        for (let k = 0; k < 3; k++) groups.get(r).add(I[t + k]);
        triLists.get(r).push(I[t], I[t + 1], I[t + 2]);
    }
    // Each piece as a card: the corners nearest the four corners of its part of the picture.
    const pieces = [...groups.entries()].map(([root, set]) => {
        const ids = [...set];
        let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, l = 0;
        for (const i of ids) { u0 = Math.min(u0, UV[i * 2]); u1 = Math.max(u1, UV[i * 2]); v0 = Math.min(v0, UV[i * 2 + 1]); v1 = Math.max(v1, UV[i * 2 + 1]); l += lum(i) / ids.length; }
        const nearest = (u, v) => ids.reduce((b, i) => ((UV[i * 2] - u) ** 2 + (UV[i * 2 + 1] - v) ** 2 < (UV[b * 2] - u) ** 2 + (UV[b * 2 + 1] - v) ** 2 ? i : b), ids[0]);
        const grid = [0, 0.5, 1].map(a => [0, 0.5, 1].map(b => { const i = nearest(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b); return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; }));
        const c = [0, 1, 2].map(k => ids.reduce((s, i) => s + P[i * 3 + k], 0) / ids.length);
        return { grid, box: [u0, u1, v0, v1], lum: l, c };
    });
    const r = makeRng(4242);
    for (let i = pieces.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pieces[i], pieces[j]] = [pieces[j], pieces[i]]; }
    let trunkR = 0;
    for (let i = 0; i < trunk.P.length; i += 3) if (trunk.P[i + 1] < 0.5) trunkR = Math.max(trunkR, Math.hypot(trunk.P[i], trunk.P[i + 2]));
    let trunkTop = 0;
    for (let i = 0; i < trunk.P.length; i += 3) trunkTop = Math.max(trunkTop, trunk.P[i + 1]);
    MODELS.push({ trunk, leaves, lum, pieces, height, reach, trunkR, trunkTop });
}

// The plan of one tree (all numbers from its seed).
export function glbPinePlan(sp, r, V, H) {
    const src = Math.floor(r() * MODELS.length) % MODELS.length, m = MODELS[src];
    const sy = H / m.height, sx = sy * (1 + (r() - 0.5) * 0.2 * (0.3 + V));
    return { glbPine: true, src, H, sx, sy, reach: m.reach * sx };
}

// The model's brightness squeezed like the old Spruce 6 (sun shadows already darken the lower needles).
const shadeOf = (b) => 0.86 + 0.2 * b;
// Depth inside the crown (owner, 2026-11-11: pines were "all blended", one flat green): needles near the trunk
// and low down are darker, branch tips and the top lighter, so every pine has shape and stands out from the next.
const INNER = 0.62, OUTER = 1.12, LOW = 0.86, HIGH = 1.08;
function depthShade(p, m) {
    // How far out towards the crown's edge at this height (a pine is about a cone: narrower higher up).
    const up = Math.max(0, Math.min(1, p[1] / (m.height || 1))), edge = (m.reach || 1) * Math.max(0.15, 1.05 - up);
    const out = Math.min(1, Math.hypot(p[0], p[2]) / edge);
    return (INNER + (OUTER - INNER) * Math.sqrt(out)) * (LOW + (HIGH - LOW) * up);
}

// Same output as buildTree in treegen.js.
// between: the near level held under LEVEL_BUDGET[1] (fewer branch cards, each grown more).
export function buildGlbPine(spec, lod, between = false) {
    const plan = spec.gmodel, m = MODELS[plan.src], { sx, sy } = plan, middleY = plan.H * 0.6;
    const pos = [], nor = [], uvs = [], info = [], idx = [];
    const vertex = (p, n, u, v, kind, shade) => { pos.push(p[0] * sx, p[1] * sy, p[2] * sx); nor.push(n[0], n[1], n[2]); uvs.push(u, v); info.push(kind, shade, 0); return pos.length / 3 - 1; };
    const out = (p) => norm([p[0], (p[1] * sy - middleY) / sx * 0.7 + 0.08 * plan.H / sx, p[2]]);

    // Trunk: the model's own (28 triangles) near and middle; far: 3 sides, 6 triangles, thinner.
    if (lod < 2) {
        const T = m.trunk, map = new Map();
        for (const i of T.I) {
            if (!map.has(i)) map.set(i, vertex([T.P[i * 3], T.P[i * 3 + 1], T.P[i * 3 + 2]], [T.N[i * 3], T.N[i * 3 + 1], T.N[i * 3 + 2]], 0, 0, 2, 1));
            idx.push(map.get(i));
        }
    } else {
        const ring = (y, rad) => [0, 1, 2].map(k => { const a = k / 3 * 6.283; return vertex([Math.cos(a) * rad, y, Math.sin(a) * rad], [Math.cos(a), 0, Math.sin(a)], 0, 0, 2, 1); });
        // Thinner and ending inside the crown, so from above the far trunk does not show as a long streak.
        const lo = ring(0, m.trunkR * 0.6), hi = ring(m.trunkTop * 0.7, m.trunkR * 0.2);
        for (let k = 0; k < 3; k++) { const a = lo[k], b = lo[(k + 1) % 3], c = hi[k], d = hi[(k + 1) % 3]; idx.push(a, c, b, b, c, d); }
    }

    // Branch pieces as cards through the piece's own corners, carrying its part of the needle picture (flipped:
    // the page loads pictures with flipY on). As many as fit; the kept ones are made bigger to fill the gaps.
    const room = (between ? LEVEL_BUDGET[1] : lod === 0 ? NEAR_CAP : BUDGET[lod]) - 2 - idx.length / 3, n = m.pieces.length;
    const per = lod === 0 ? (n * 8 <= room ? 8 : 4) : lod === 1 ? 4 : 2, [cols, rows] = CARD[per];
    const take = Math.min(n, Math.floor(room / per)), grow = Math.min(between ? 1.7 : GROW_CAP[lod], Math.sqrt(n / Math.max(1, take)));
    for (let s = 0; s < take; s++) {
        const pc = m.pieces[s], B = pc.box, shade = shadeOf(pc.lum);
        const ids = cols.map(a => rows.map(b => {
            const q = pc.grid[a][b], p = [0, 1, 2].map(k => pc.c[k] + (q[k] - pc.c[k]) * grow);
            return vertex(p, out(p), B[0] + (B[1] - B[0]) * a / 2, 1 - (B[2] + (B[3] - B[2]) * b / 2), 0, shade * depthShade(p, m));
        }));
        // Every card faces up and out from the trunk (kept from the one-sided try of 2026-11-11; trees are two-sided again).
        const want = [pc.c[0], m.reach * 0.5, pc.c[2]];
        const tri = (i, j, k) => {
            const at = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], A = at(i), e = at(j).map((x, q) => x - A[q]), f = at(k).map((x, q) => x - A[q]);
            const d = (e[1] * f[2] - e[2] * f[1]) * want[0] * sy + (e[2] * f[0] - e[0] * f[2]) * want[1] * sx + (e[0] * f[1] - e[1] * f[0]) * want[2] * sy;
            idx.push(...(d >= 0 ? [i, j, k] : [i, k, j]));
        };
        for (let a = 0; a < cols.length - 1; a++) for (let b = 0; b < rows.length - 1; b++) {
            tri(ids[a][b], ids[a + 1][b], ids[a][b + 1]); tri(ids[a][b + 1], ids[a + 1][b], ids[a + 1][b + 1]);
        }
    }
    return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uvs), info: new Float32Array(info), index: new Uint16Array(idx), triangles: idx.length / 3 };
}
