// Slims the owner's baobab models (C:/Users/macie/Downloads, 2026-11-16: "take the real baobabs, decimate so that
// they're lighter and not the same type of foliage") into small files the game reads:
//   valley-clone/assets/savanna/baobab-model/<name>.json
// Kept: the wood (bark + twigs) as 4 lighter copies (meshoptimizer), and where the leaves grow (points only; the game
// puts its own baobab leaf clumps there). The model's own leaves are dropped. Height normalised to 1 (the game scales),
// trunk foot at 0,0,0.
//   node tools/slim-baobab.mjs
import fs from 'node:fs';
const { MeshoptSimplifier: S } = await import('file:///E:/Z%20Current%20Projects/Gemini%20Terrain/valley-clone/js/vendor/meshopt_simplifier.js');
await S.ready;

const SRC = 'C:/Users/macie/Downloads/';
const MODELS = {
  'baobab-a': 'realistic_hd_african_continental_baobab_320.glb',
  'baobab-b': 'realistic_hd_african_continental_baobab_1420.glb',
  'baobab-c': 'realistic_hd_african_continental_baobab_1820.glb',
  'baobab-d': 'realistic_baobab_tree.glb',
};
const LEVELS = [6000, 2400, 900, 260];
const OUT = 'valley-clone/assets/savanna/baobab-model/';
fs.mkdirSync(OUT, { recursive: true });

const mat4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
function trs(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
function readGlb(file) {
  const buf = fs.readFileSync(file), jl = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + jl).toString());
  const bin = buf.subarray(20 + jl + 8);
  const acc = (i) => {
    const a = g.accessors[i], bv = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], stride = bv.byteStride || n * size, off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const out = new Float64Array(a.count * n);
    for (let i2 = 0; i2 < a.count; i2++) for (let k = 0; k < n; k++) {
      const p = off + i2 * stride + k * size;
      out[i2 * n + k] = a.componentType === 5126 ? bin.readFloatLE(p) : a.componentType === 5125 ? bin.readUInt32LE(p) : a.componentType === 5123 ? bin.readUInt16LE(p) : bin.readUInt8(p);
    }
    return out;
  };
  return { g, acc };
}

for (const [name, file] of Object.entries(MODELS)) {
  const { g, acc } = readGlb(SRC + file);
  const wood = { p: [], n: [], uv: [], i: [], twig: [] }, leaves = [];
  const visit = (ni, parent) => {
    const node = g.nodes[ni], M = mul(parent, trs(node));
    if (node.mesh !== undefined) for (const prim of g.meshes[node.mesh].primitives) {
      const matName = (g.materials?.[prim.material]?.name || '') + ' ' + (g.meshes[node.mesh].name || '');
      const P = acc(prim.attributes.POSITION), N = prim.attributes.NORMAL !== undefined ? acc(prim.attributes.NORMAL) : null;
      const U = prim.attributes.TEXCOORD_0 !== undefined ? acc(prim.attributes.TEXCOORD_0) : null;
      const I = prim.indices !== undefined ? acc(prim.indices) : Float64Array.from({ length: P.length / 3 }, (_, k) => k);
      const tp = (k) => [M[0] * P[k * 3] + M[4] * P[k * 3 + 1] + M[8] * P[k * 3 + 2] + M[12], M[1] * P[k * 3] + M[5] * P[k * 3 + 1] + M[9] * P[k * 3 + 2] + M[13], M[2] * P[k * 3] + M[6] * P[k * 3 + 1] + M[10] * P[k * 3 + 2] + M[14]];
      if (/leaf (0|stalk)|leaves|leaf_0|leaf 0/i.test(matName) && !/bark|twig/i.test(matName)) {
        if (/stalk/i.test(matName)) continue;
        for (let t = 0; t < I.length; t += 3 * 6) {   // every 6th leaf triangle: plenty of points
          const a = tp(I[t]), b = tp(I[t + 1]), c = tp(I[t + 2]);
          leaves.push([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
        }
      } else {
        const base = wood.p.length / 3;
        for (let k = 0; k < P.length / 3; k++) {
          wood.p.push(...tp(k));
          if (N) { const x = N[k * 3], y = N[k * 3 + 1], z = N[k * 3 + 2]; const nx = M[0] * x + M[4] * y + M[8] * z, ny = M[1] * x + M[5] * y + M[9] * z, nz = M[2] * x + M[6] * y + M[10] * z, l = Math.hypot(nx, ny, nz) || 1; wood.n.push(nx / l, ny / l, nz / l); } else wood.n.push(0, 1, 0);
          wood.uv.push(U ? U[k * 2] : 0, U ? U[k * 2 + 1] : 0);
        }
        const into = /twig/i.test(matName) ? wood.twig : wood.i;   // trunk and big branches vs small twigs: slimmed separately
        for (const v of I) into.push(v + base);
      }
    }
    for (const c of node.children || []) visit(c, M);
  };
  for (const r of g.scenes[g.scene || 0].nodes) visit(r, mat4());
  // normalise: foot at 0,0,0, height 1 (top of wood and leaves), Y up
  let lo = 1e9, hi = -1e9;
  for (let k = 1; k < wood.p.length; k += 3) { lo = Math.min(lo, wood.p[k]); hi = Math.max(hi, wood.p[k]); }
  for (const l of leaves) hi = Math.max(hi, l[1]);
  const H = hi - lo; let cx = 0, cz = 0, cn = 0;
  for (let k = 0; k < wood.p.length; k += 3) if (wood.p[k + 1] < lo + H * 0.05) { cx += wood.p[k]; cz += wood.p[k + 2]; cn++; }
  cx /= cn; cz /= cn;
  const pos = new Float32Array(wood.p.length);
  for (let k = 0; k < wood.p.length; k += 3) { pos[k] = (wood.p[k] - cx) / H; pos[k + 1] = (wood.p[k + 1] - lo) / H; pos[k + 2] = (wood.p[k + 2] - cz) / H; }
  const idx = Uint32Array.from(wood.i), tidx = Uint32Array.from(wood.twig);
  // Each lighter copy may only drift a set small share of the tree's height from the real shape (owner 2026-11-16:
  // far copies came out as plain cones, "I don't want a shit LOD like this"), however many triangles that takes:
  // trunk shape, branches and root flare stay. Trunk and big branches are never pruned; small twigs may be at the far copies.
  const slimTo = (ix, err, prune, cap, floor) => {
    if (!ix.length) return new Uint32Array(0);
    if (ix.length / 3 <= floor) return ix;
    let [o] = S.simplify(ix, pos, 3, 3, err, prune ? ['Prune'] : []);
    if (o.length / 3 < floor) [o] = S.simplify(ix, pos, 3, floor * 3, 1, prune ? ['Prune'] : []);   // smooth models: keep enough for round shading
    if (o.length / 3 > cap) { const [o2] = S.simplify(ix, pos, 3, cap * 3, prune ? 1 : err * 2, prune ? ['Prune'] : []); o = o2; }   // twigs (prune): separate small pieces, dropping some is fine   // over the cap: at most twice the drift, never more (a free cap squashed a trunk into a line)
    return o;
  };
  const BARK_ERR = [0.0025, 0.006, 0.012, 0.022], TWIG_ERR = [0.003, 0.006, 0.02, 0.04];
  const BARK_CAP = [12000, 6000, 2600, 1100], BARK_MIN = [8000, 3500, 1200, 400], TWIG_CAP = [6000, 4500, 1500, 600];   // the twigs carry the leaf clumps: too few left them floating at middle distance (owner: "disconnected")
  const levels = BARK_ERR.map((e, k) => {
    const a = slimTo(idx, e, false, BARK_CAP[k], BARK_MIN[k]), b = slimTo(tidx, TWIG_ERR[k], true, TWIG_CAP[k], 0);
    if (process.env.SLIMDEBUG) console.log('  level', k, 'trunk', a.length / 3, 'of', idx.length / 3, 'twigs', b.length / 3, 'of', tidx.length / 3);
    const o = new Uint32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o;
  });
  const used = new Map(), P2 = [], N2 = [], U2 = [];
  const remap = (v) => { if (!used.has(v)) { used.set(v, used.size); P2.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N2.push(wood.n[v * 3], wood.n[v * 3 + 1], wood.n[v * 3 + 2]); U2.push(wood.uv[v * 2], wood.uv[v * 2 + 1]); } return used.get(v); };
  const lv = levels.map(l => Array.from(l, remap));
  const L = [];
  const stride = Math.max(1, Math.floor(leaves.length / 5000));
  for (let k = 0; k < leaves.length; k += stride) { const l = leaves[k]; L.push(+((l[0] - cx) / H).toFixed(4), +((l[1] - lo) / H).toFixed(4), +((l[2] - cz) / H).toFixed(4)); }
  const r4 = (a) => Array.from(a, v => +v.toFixed(4));
  const out = { name, from: file, sourceHeight: +H.toFixed(3), pos: r4(P2), nor: r4(N2), uv: r4(U2), levels: lv, leaves: L };
  fs.writeFileSync(OUT + name + '.json', JSON.stringify(out));
  console.log(name, 'wood tris', wood.i.length / 3, '->', lv.map(l => l.length / 3).join('/'), 'verts', P2.length / 3, 'leaf points', L.length / 3, 'KB', Math.round(fs.statSync(OUT + name + '.json').size / 1024));
}
