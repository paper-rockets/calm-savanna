// horizon-level.js - the 4th detail level (LOD 3), for trees far away.
// It is made from the tree's own far level (LOD 2), so it works the same for every species
// (ball-built trees, birch-model trees, pines, palms):
//   - the trunk becomes two crossed flat strips (4 triangles), from the trunk's foot to its top;
//   - the crown becomes four cards as big as the crown: two upright and crossed, two lying flat at
//     two heights, turned 45 degrees to each other (8 triangles). Together: 12 triangles, against 96 for the far level.

const SHRINK = 0.85;   // the cards stay a little inside the far level's outline (its cards stick out)
const FLAT = 1.1;      // size of the flat cards against the crown's width

// fronds = true for palms: the crown becomes a star of 4 drooping fronds from the trunk top instead.
export function buildHorizon(data, fronds = false) {
    const P = data.position, N = data.normal, UV = data.uv, INFO = data.info, I = data.index;
    const count = P.length / 3;

    // Cards = groups of triangles that share corners.
    const parent = new Int32Array(count);
    for (let i = 0; i < count; i++) parent[i] = i;
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    for (let t = 0; t < I.length; t += 3) { const a = find(I[t]); parent[find(I[t + 1])] = a; parent[find(I[t + 2])] = a; }
    const groups = new Map();
    for (let t = 0; t < I.length; t += 3) {
        const r = find(I[t]);
        let g = groups.get(r);
        if (!g) { g = { tris: [], kind: Math.round(INFO[I[t] * 3]), area: 0, c: [0, 0, 0], n: 0, verts: new Set() }; groups.set(r, g); }
        g.tris.push(t);
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        g.area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        for (let k = 0; k < 3; k++) g.verts.add(I[t + k]);
    }
    for (const g of groups.values()) {
        for (const v of g.verts) { g.c[0] += P[v * 3]; g.c[1] += P[v * 3 + 1]; g.c[2] += P[v * 3 + 2]; }
        g.c = g.c.map(x => x / g.verts.size);
    }

    const pos = [], nor = [], uv = [], info = [], idx = [];
    const vertex = (p, n, u, v, i3) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(u, v); info.push(i3[0], i3[1], i3[2]); return pos.length / 3 - 1; };

    // ---- trunk: two crossed strips ----
    let yMin = Infinity, yMax = -Infinity, trunkShade = null;
    for (let v = 0; v < count; v++) if (INFO[v * 3] > 1.5) {
        const y = P[v * 3 + 1];
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
        if (!trunkShade) trunkShade = [INFO[v * 3], INFO[v * 3 + 1], INFO[v * 3 + 2]];
    }
    if (trunkShade) {
        const foot = [0, 0, 0], top = [0, 0, 0];
        let nf = 0, nt = 0, radius = 0.05;
        const h = yMax - yMin, footLimit = yMin + h * 0.05, topLimit = yMax - h * 0.05;
        for (let v = 0; v < count; v++) if (INFO[v * 3] > 1.5) {
            const y = P[v * 3 + 1];
            if (y <= footLimit) { foot[0] += P[v * 3]; foot[1] += y; foot[2] += P[v * 3 + 2]; nf++; }
            if (y >= topLimit) { top[0] += P[v * 3]; top[1] += y; top[2] += P[v * 3 + 2]; nt++; }
        }
        for (let k = 0; k < 3; k++) { foot[k] /= nf; top[k] /= nt; }
        // The trunk stops a quarter of the way into the crown, so it does not poke through the few big cards.
        let leafMin = Infinity, leafMax = -Infinity;
        for (let v = 0; v < count; v++) if (INFO[v * 3] < 0.5) { const y = P[v * 3 + 1]; leafMin = Math.min(leafMin, y); leafMax = Math.max(leafMax, y); }
        const stop = leafMin + (leafMax - leafMin) * 0.25;
        if (!fronds && leafMin < Infinity && stop < top[1] && stop > foot[1]) {
            const t = (stop - foot[1]) / (top[1] - foot[1]);
            for (let k = 0; k < 3; k++) top[k] = foot[k] + (top[k] - foot[k]) * t;
        }
        for (let v = 0; v < count; v++) if (INFO[v * 3] > 1.5 && P[v * 3 + 1] <= footLimit) radius = Math.max(radius, Math.hypot(P[v * 3] - foot[0], P[v * 3 + 2] - foot[2]));
        const r0 = radius * 0.8, r1 = radius * 0.5, h2 = top[1] - foot[1];
        for (const a of [0, Math.PI / 2]) {
            const sx = Math.cos(a), sz = Math.sin(a), n = [-sz, 0, sx];
            const ids = [
                vertex([foot[0] - sx * r0, foot[1], foot[2] - sz * r0], n, 0, 0, trunkShade),
                vertex([foot[0] + sx * r0, foot[1], foot[2] + sz * r0], n, 1, 0, trunkShade),
                vertex([top[0] - sx * r1, top[1], top[2] - sz * r1], n, 0, h2, trunkShade),
                vertex([top[0] + sx * r1, top[1], top[2] + sz * r1], n, 1, h2, trunkShade)
            ];
            idx.push(ids[0], ids[1], ids[2], ids[2], ids[1], ids[3]);
        }
    }

    // ---- leaves: four cards that fill the whole crown ----
    // Two upright cards crossed like a plus, and two lying flat (those are what the plane sees from above).
    // Each shows the leaf picture of the tree's biggest far card, so colours and pictures match the other levels.
    let cards = [...groups.values()].filter(g => g.kind === 0);
    if (!cards.length) cards = [...groups.values()].filter(g => g.kind === 1);   // no leaf cards: use the solid filler
    if (cards.length) {
        const kind = cards[0].kind;
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, shade = 0, hue = 0, n = 0;
        for (const g of cards) for (const v of g.verts) {
            const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
            x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
            shade += INFO[v * 3 + 1]; hue += INFO[v * 3 + 2]; n++;
        }
        shade /= n; hue /= n;
        const C = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
        const rx = (x1 - x0) / 2 * SHRINK, rz = (z1 - z0) / 2 * SHRINK, ry = (y1 - y0) / 2 * SHRINK;
        // How pointed the crown is: widest reach in the top 30% against the widest reach below it.
        let rTop = 0, rLow = 0.01;
        for (const g of cards) for (const v of g.verts) {
            const r = Math.hypot(P[v * 3] - C[0], P[v * 3 + 2] - C[2]), up = (P[v * 3 + 1] - y0) / ((y1 - y0) || 1);
            if (up > 0.7) rTop = Math.max(rTop, r); else rLow = Math.max(rLow, r);
        }
        const taper = Math.max(0.15, Math.min(1, rTop / rLow));
        // The picture: the corners of the biggest card's picture.
        const big = cards.reduce((a, b) => (b.area > a.area ? b : a));
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (const v of big.verts) { u0 = Math.min(u0, UV[v * 2]); u1 = Math.max(u1, UV[v * 2]); v0 = Math.min(v0, UV[v * 2 + 1]); v1 = Math.max(v1, UV[v * 2 + 1]); }
        const i3 = [kind, shade, hue];
        const puff = (p) => { const d = [(p[0] - C[0]) / (rx || 1), (p[1] - C[1]) / (ry || 1) + 0.5, (p[2] - C[2]) / (rz || 1)], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
        const card = (corners) => {
            const ids = corners.map((p, k) => vertex(p, puff(p), k % 2 ? u1 : u0, k < 2 ? v0 : v1, i3));
            idx.push(ids[0], ids[1], ids[2], ids[2], ids[1], ids[3]);
        };
        if (fronds) {
            // Palm: 4 fronds lying out from the trunk top, tips hanging down (the frond picture runs along v).
            const base = [C[0], y1 - (y1 - y0) * 0.15, C[2]], L = (rx + rz) / 2 / SHRINK, W = L * 0.45;
            for (let k = 0; k < 4; k++) {
                const a = k * Math.PI / 2 + 0.4, d = [Math.cos(a), Math.sin(a)], side = [-d[1] * W / 2, d[0] * W / 2];
                const tip = [base[0] + d[0] * L, base[1] - L * 0.35, base[2] + d[1] * L];
                card([[base[0] - side[0], base[1], base[2] - side[1]], [base[0] + side[0], base[1], base[2] + side[1]],
                      [tip[0] - side[0], tip[1], tip[2] - side[1]], [tip[0] + side[0], tip[1], tip[2] + side[1]]]);
            }
            return finish();
        }
        const yb = C[1] - ry, yt = C[1] + ry;
        // upright cards: narrower at the top for pointed crowns (pines, cypress, poplar)
        card([[C[0] - rx, yb, C[2]], [C[0] + rx, yb, C[2]], [C[0] - rx * taper, yt, C[2]], [C[0] + rx * taper, yt, C[2]]]);
        card([[C[0], yb, C[2] - rz], [C[0], yb, C[2] + rz], [C[0], yt, C[2] - rz * taper], [C[0], yt, C[2] + rz * taper]]);
        // flat cards: in a round crown one above the middle and one higher and smaller; in a pointed crown
        // one low (where it is widest) and one in the middle, smaller by the taper. The second is turned 45 degrees.
        const flat = (yf, k, turn) => {
            const fx = rx * FLAT * k, fz = rz * FLAT * k, c = Math.cos(turn), s = Math.sin(turn);
            const at = (a, b) => [C[0] + a * c - b * s, yf, C[2] + a * s + b * c];
            card([at(-fx, fz), at(fx, fz), at(-fx, -fz), at(fx, -fz)]);
        };
        const pointed = taper < 0.6;
        flat(C[1] + ry * (pointed ? -0.45 : 0.1), 1, 0);
        flat(C[1] + ry * (pointed ? 0.1 : 0.55), pointed ? 0.4 + 0.5 * taper : 0.8, Math.PI / 4);
    }

    return finish();

    function finish() { return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uv), info: new Float32Array(info), index: new Uint16Array(idx), triangles: idx.length / 3, allShrink: true };
    }
}
