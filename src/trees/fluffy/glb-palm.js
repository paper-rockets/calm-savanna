// glb-palm.js - "Palm" drawn straight from the owner's palm model, as it is (owner, 2026-11-11: "use the palm"):
//   assets/palms/palm-trees.glb  (palm_trees.glb from Downloads; Sketchfab "Palm Trees" by Erroratten, CC-BY-4.0)
// The file holds 4 palms (591, 563, 563 and 1,140 triangles; the 4th is a double palm). Each tree picks one,
// is only resized (and a little wider or slimmer), and the forest gives every tree its own turn.
// Leaves: the model's 3 leaf pictures side by side in assets/palms/palm-leaves.png (tools/bake-palm-leaves.py).
// Each leaf of the model is a short stem (10 triangles) and a leaf folded along its middle rib in 5 bands
// (rows of left edge / rib / right edge, 4 triangles per band).
// Near: every triangle of the model. Middle and far (fewer triangles): the trunk becomes a plain tube that
// follows the model trunk's own curve, and each leaf keeps fewer of its rows (stem left out), as many as fit.
// No Three.js here, so the triangle check can use it too.
import { BUDGET, LEVEL_BUDGET } from './species.js';
import { norm } from './gen-util.js';

export const GLB_PALMS = 'assets/palms/palm-trees.glb';
const U0 = 0.28, U1 = 0.72;              // the part of each leaf picture kept in palm-leaves.png (same as the bake tool)
const TRUNK = [null, [5, 6], [3, 2]];    // trunk tube sides and segments at middle and far
const LEAF_TRIS = [2, 4, 8, 12, 20, 30]; // a leaf at fewer triangles: 2 = flat card base to tip, 4/8/12/20 = 1/2/3/5 folded bands, 30 = as is
const MODELS = [];

export const hasGlbPalms = () => MODELS.length > 0;

// 4x4 matrices as glTF stores them (by columns).
const mat = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function localMatrix(n) {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [a, b, c] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0,
        2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0,
        2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, tx, ty, tz, 1];
}
const apply = (m, p) => [0, 1, 2].map(k => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]);

// Reads the .glb: one entry per palm (a node named like Bark_* with meshes below it), each a list of
// triangles with world positions, picture positions and whether it is leaf or bark.
function readPalms(buffer) {
    const view = new DataView(buffer), jsonLength = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength))), bin = 20 + jsonLength + 8;
    const read = (i) => {
        const a = json.accessors[i], bv = json.bufferViews[a.bufferView], k = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], c = a.componentType;
        const bytes = c === 5126 || c === 5125 ? 4 : c === 5123 ? 2 : 1, start = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), step = bv.byteStride || k * bytes, out = [];
        for (let n = 0; n < a.count; n++) for (let j = 0; j < k; j++) {
            const at = start + n * step + j * bytes;
            out.push(c === 5126 ? view.getFloat32(at, true) : c === 5125 ? view.getUint32(at, true) : c === 5123 ? view.getUint16(at, true) : view.getUint8(at));
        }
        return out;
    };
    const leafMaterials = json.materials.map((m, i) => m.alphaMode === 'BLEND' ? i : -1).filter(i => i >= 0);
    const palms = [];
    const walk = (index, parent, palm) => {
        const node = json.nodes[index], world = mat(parent, localMatrix(node));
        if (!palm && /bark/i.test(node.name || '') && node.children) { palm = { trunk: [], leaves: [] }; palms.push(palm); }
        if (palm && node.mesh !== undefined) for (const p of json.meshes[node.mesh].primitives) {
            const P = read(p.attributes.POSITION), UV = read(p.attributes.TEXCOORD_0), I = p.indices !== undefined ? read(p.indices) : P.map((_, i) => i).slice(0, P.length / 3);
            const column = leafMaterials.indexOf(p.material), list = column >= 0 ? palm.leaves : palm.trunk;
            const corner = (i) => ({ p: apply(world, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), uv: [UV[i * 2], UV[i * 2 + 1]], column, id: i });
            const part = { tris: [] };
            for (let t = 0; t < I.length; t += 3) part.tris.push([corner(I[t]), corner(I[t + 1]), corner(I[t + 2])]);
            list.push(part);
        }
        for (const child of node.children || []) walk(child, world, palm);
    };
    const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (const root of json.scenes[json.scene || 0].nodes) walk(root, ID, null);
    return palms;
}

// Splits triangles into pieces that share a corner position (one leaf, or one trunk).
function pieces(tris) {
    const key = (c) => c.p.map(v => Math.round(v * 1e4)).join(), parent = new Map(), find = (x) => { while (parent.get(x) !== x) x = parent.get(x); return x; };
    for (const t of tris) for (const c of t) if (!parent.has(key(c))) parent.set(key(c), key(c));
    for (const t of tris) for (let k = 1; k < 3; k++) { const a = find(key(t[0])), b = find(key(t[k])); if (a !== b) parent.set(b, a); }
    const groups = new Map();
    for (const t of tris) { const r = find(key(t[0])); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
    return [...groups.values()];
}

// One leaf: its rows (left edge, rib, right edge) from base to tip, found by the leaf picture's length position.
function leafRows(tris) {
    const seen = new Map();
    for (const t of tris) for (const c of t) if (c.uv[1] > 0.27) seen.set(c.p.map(v => Math.round(v * 1e4)).join(), c);
    const list = [...seen.values()].sort((a, b) => a.uv[1] - b.uv[1]);
    if (list.length < 6 || list.length % 3) return null;          // not the usual leaf: drawn as it is at every level
    const rows = [];
    for (let i = 0; i < list.length; i += 3) rows.push(list.slice(i, i + 3).sort((a, b) => a.uv[0] - b.uv[0]));
    return rows;
}

// One trunk: its middle line from foot to top, by height slices (every palm trunk rises all the way; the picture
// position along the trunk can not be used, because it wraps round at a seam). Radius: the middle distance from the
// line in a slice, made smaller where the trunk leans (a level slice through a leaning trunk is wider than the trunk).
const SLICES = 12;
function trunkLine(tris) {
    let y0 = Infinity, y1 = -Infinity;
    for (const t of tris) for (const c of t) { y0 = Math.min(y0, c.p[1]); y1 = Math.max(y1, c.p[1]); }
    const bins = Array.from({ length: SLICES }, () => new Map());
    for (const t of tris) for (const c of t) bins[Math.min(SLICES - 1, Math.floor((c.p[1] - y0) / (y1 - y0) * SLICES))].set(c.p.join(), c.p);
    const line = bins.filter(b => b.size >= 3).map(b => {
        const ps = [...b.values()], c = [0, 1, 2].map(k => ps.reduce((s, p) => s + p[k], 0) / ps.length);
        const d = ps.map(p => Math.hypot(p[0] - c[0], p[2] - c[2])).sort((a, b) => a - b);
        return { c, r: d[Math.floor(d.length / 2)] };
    });
    line[0].c[1] = y0; line[line.length - 1].c[1] = y1;            // reach the ground and the crown
    line.forEach((L, i) => {                                       // lean correction
        const A = line[Math.max(0, i - 1)].c, B = line[Math.min(line.length - 1, i + 1)].c;
        L.r *= (B[1] - A[1]) / Math.max(1e-6, Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]));
    });
    return line;
}

export function addGlbPalms(buffer) {
    for (const palm of readPalms(buffer)) {
        const trunkTris = palm.trunk.flatMap(p => p.tris), leafTris = palm.leaves.flatMap(p => p.tris);
        // Stand it at the middle of the trunk foot(s), on the ground.
        let y0 = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const t of trunkTris) for (const c of t) y0 = Math.min(y0, c.p[1]);
        for (const t of trunkTris) for (const c of t) if (c.p[1] < y0 + 0.05) { x0 = Math.min(x0, c.p[0]); x1 = Math.max(x1, c.p[0]); z0 = Math.min(z0, c.p[2]); z1 = Math.max(z1, c.p[2]); }
        const shift = [(x0 + x1) / 2, y0, (z0 + z1) / 2];
        for (const t of [...trunkTris, ...leafTris]) for (const c of t) if (!c.moved) { c.p = c.p.map((v, k) => v - shift[k]); c.moved = true; }
        const trunks = pieces(trunkTris), leaves = pieces(leafTris).map(tris => ({ tris, rows: leafRows(tris) }));
        // Where each leaf's stem meets a trunk top (its corner closest to one). Middle and far leave the stem out,
        // so they pull the leaf's first row in to this point; otherwise the leaves float round a bare trunk tip.
        const tops = trunks.map(tris => tris.reduce((best, t) => t.reduce((b, c) => c.p[1] > b[1] ? c.p : b, best), [0, -Infinity, 0]));
        for (const L of leaves) {
            if (!L.rows) continue;
            let bd = Infinity;
            for (const t of L.tris) for (const c of t) for (const tp of tops) {
                const d = Math.hypot(c.p[0] - tp[0], c.p[1] - tp[1], c.p[2] - tp[2]);
                if (d < bd) { bd = d; L.base = c.p; }
            }
        }
        let height = 0, reach = 0, crownY = 0;
        for (const t of leafTris) for (const c of t) { height = Math.max(height, c.p[1]); reach = Math.max(reach, Math.hypot(c.p[0], c.p[2])); }
        for (const t of trunkTris) for (const c of t) crownY = Math.max(crownY, c.p[1]);
        MODELS.push({ trunkTris, trunks: trunks.map(trunkLine), leaves, height, reach, crownY });
    }
}

// The plan of one tree (all numbers from its seed).
export function glbPalmPlan(sp, r, V, H) {
    const src = Math.floor(r() * MODELS.length) % MODELS.length, m = MODELS[src];
    const sy = H / m.height, sx = sy * (1 + (r() - 0.5) * 0.2 * (0.3 + V));
    return { glbPalm: true, src, H, sx, sy, reach: m.reach * sx };
}

// Same output as buildTree in treegen.js.
// between: the near trunk, and the leaves cut down as at the middle level until they fit LEVEL_BUDGET[1].
export function buildGlbPalm(spec, lod, between = false) {
    const plan = spec.gmodel, m = MODELS[plan.src], { sx, sy } = plan;
    const pos = [], nor = [], uvs = [], info = [], idx = [];
    const vertex = (p, n, u, v, kind, shade) => { pos.push(p[0] * sx, p[1] * sy, p[2] * sx); nor.push(n[0], n[1], n[2]); uvs.push(u, v); info.push(kind, shade, 0); return pos.length / 3 - 1; };
    // Leaves face out of the crown and up; lower leaves a little darker.
    const out = (p) => norm([p[0], p[1] - m.crownY + m.reach * 0.6, p[2]]);
    const shade = (p) => 0.86 + 0.18 * Math.max(0, Math.min(1, p[1] / m.height));
    // Picture position in palm-leaves.png (flipped: the page loads pictures with flipY on).
    const leafUv = (c) => [(c.column + (c.uv[0] - U0) / (U1 - U0)) / 3, 1 - c.uv[1]];
    const leafCorner = (c) => { const [u, v] = leafUv(c); return vertex(c.p, out(c.p), u, v, 0, shade(c.p)); };

    // Trunk: the model's own near; a tube along its middle line at middle and far.
    if (lod === 0) {
        for (const t of m.trunkTris) {
            const a = t[0].p, b = t[1].p, c = t[2].p, n = norm([(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]);
            idx.push(...t.map(k => vertex(k.p, n, 0, 0, 2, 1)));
        }
    } else {
        const [sides, segs] = TRUNK[lod];
        for (const line of m.trunks) {
            let prev = null;
            for (let j = 0; j <= segs; j++) {
                const f = j / segs * (line.length - 1), i = Math.min(line.length - 2, Math.floor(f)), t = f - i, A = line[i], B = line[i + 1];
                const c = [0, 1, 2].map(k => A.c[k] + (B.c[k] - A.c[k]) * t), rad = (A.r + (B.r - A.r) * t) * (lod === 2 ? 0.8 : 1);
                const ring = [];
                for (let s = 0; s < sides; s++) { const a = s / sides * 6.283; ring.push(vertex([c[0] + Math.cos(a) * rad, c[1], c[2] + Math.sin(a) * rad], [Math.cos(a), 0, Math.sin(a)], 0, 0, 2, 1)); }
                if (prev) for (let s = 0; s < sides; s++) { const a = prev[s], b = prev[(s + 1) % sides], c2 = ring[s], d = ring[(s + 1) % sides]; idx.push(a, c2, b, b, c2, d); }
                prev = ring;
            }
        }
    }

    // Leaves: near as they are; middle and far each at the most triangles that fit (shared out over all leaves).
    const asIs = (tris) => { for (const t of tris) idx.push(...t.map(leafCorner)); };
    if (lod === 0 && !between) { for (const L of m.leaves) asIs(L.tris); }
    else {
        const room = (between ? LEVEL_BUDGET[1] : BUDGET[lod]) - 2 - idx.length / 3, n = m.leaves.length;
        const pick = m.leaves.map(L => L.rows ? 0 : -1);
        let used = m.leaves.reduce((s, L) => s + (L.rows ? LEAF_TRIS[0] : L.tris.length), 0);
        for (let grew = true; grew;) {                                     // grow every leaf one step at a time while it fits
            grew = false;
            for (let i = 0; i < n; i++) {
                if (pick[i] < 0 || pick[i] >= LEAF_TRIS.length - 1 || (lod === 2 && pick[i] >= 2)) continue;
                const extra = LEAF_TRIS[pick[i] + 1] - LEAF_TRIS[pick[i]];
                if (used + extra <= room) { pick[i]++; used += extra; grew = true; }
            }
        }
        m.leaves.forEach((L, i) => {
            if (pick[i] < 0 || LEAF_TRIS[pick[i]] === 30) { asIs(L.tris); return; }
            const rows = L.rows, bands = [0, 1, 2, 3, 5][pick[i]] || 1, flat = pick[i] === 0;
            const take = [...new Set(Array.from({ length: bands + 1 }, (_, k) => Math.round(k * (rows.length - 1) / bands)))];
            // The first row starts at the stem's foot on the trunk (narrowed), so the leaf grows out of the trunk top.
            const r0 = rows[take[0]], mid = [0, 1, 2].map(k => (r0[0].p[k] + r0[1].p[k] + r0[2].p[k]) / 3);
            const atTrunk = (c) => ({ ...c, p: [0, 1, 2].map(k => L.base[k] + (c.p[k] - mid[k]) * 0.35) });
            let prev = null;
            for (const ri of take) {
                const row = flat ? [rows[ri][0], rows[ri][2]] : rows[ri];
                const ids = (ri === take[0] && L.base ? row.map(atTrunk) : row).map(leafCorner);
                if (prev) for (let k = 0; k < ids.length - 1; k++) idx.push(prev[k], ids[k], prev[k + 1], prev[k + 1], ids[k], ids[k + 1]);
                prev = ids;
            }
        });
    }
    return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uvs), info: new Float32Array(info), index: new Uint16Array(idx), triangles: idx.length / 3 };
}
