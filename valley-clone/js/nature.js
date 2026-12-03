// Trees, bushes and field crops. Trees are puffy and friendly, with thick roots.
import { P, shade, mix, col } from './builder.js';
import { toWorld } from './geom.js';
import { leafClump } from './leaf-clump.js';

const TAU = Math.PI * 2;
const BARK = ['#7a5a40', '#6e5038', '#85624a'];
const SNOW = '#f5f8fb';

// leaves get the painted leaf picture (texture channel 6 in toon.js), trunks and branches the wood grain (3)
export const TEX_LEAF = 6;
export function buildTree(B, t, SEAS, season, rng, near) {
  const keep = B.mat, taper = B.taper;
  B.mat = TEX_LEAF;
  B.taper = function (...a) { B.mat = 3; taper.apply(B, a); B.mat = TEX_LEAF; };
  try { buildTreeShape(B, t, SEAS, season, rng, near); } finally { delete B.taper; B.mat = keep; }
}
function buildTreeShape(B, t, SEAS, season, rng, near) {
  const s = t.s;
  const L = near ? P.lump : P.lumpLo;
  const lump = () => L[Math.floor(rng() * L.length)];
  let kind = t.kind;
  const winter = season === 'winter';
  const autumn = season === 'autumn';
  if (season === 'spring' && (kind === 'fruit' || (kind === 'round' && rng() < SEAS.blossomP * 0.4))) kind = 'blossom';
  if (winter && ['round', 'oak', 'fruit', 'blossom', 'poplar', 'willow', 'birch', 'lemon'].includes(kind)) kind = kind === 'birch' ? 'bareBirch' : 'bare';
  if (SEAS.blossomAll && ['round', 'oak', 'willow', 'poplar'].includes(kind) && rng() < SEAS.blossomAll) kind = 'blossom';
  if (SEAS.bareP && ['round', 'oak', 'fruit', 'poplar', 'birch'].includes(kind) && rng() < SEAS.bareP) kind = kind === 'birch' ? 'bareBirch' : 'bare';
  const fall = SEAS.leafCols || ['#f0a030', '#e2702e', '#f4c542', '#c9502e'];
  const canopy = SEAS.canopy[Math.floor(rng() * SEAS.canopy.length)];
  const bark = BARK[Math.floor(rng() * BARK.length)];
  B.push(t.x, t.y - 0.1, t.z, rng() * TAU, 0, 0, s);
  const puff = (x, y, z, rx, ry, rz, c) => B.sphere(x, y, z, rx, ry, rz, c, { proto: lump() });
  const roots = (r, n = 4) => {
    for (let i = 0; i < n; i++) B.taper(0, 0.3, 0, r, r * 0.25, 1.1 * r / 0.3, bark, 6, { rx: Math.PI / 2 + 0.28, ry: i * TAU / n + rng() * 0.6 });
  };
  const crown = (cy, R, n, c, spread = 1) => {
    const top = mix(c, '#fff4b0', 0.16), low = shade(c, 0.82);
    puff(0, cy, 0, R, R * 0.85, R, c);
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + rng() * 0.8, d = R * (0.55 + rng() * 0.3) * spread, rr = R * (0.55 + rng() * 0.2);
      const yy = cy + (rng() - 0.35) * R * 0.7;
      puff(Math.cos(a) * d, yy, Math.sin(a) * d, rr, rr * 0.9, rr, yy > cy ? top : low);
    }
    puff(0, cy + R * 0.62, 0, R * 0.62, R * 0.5, R * 0.62, top);
  };
  switch (kind) {
    case 'round': case 'fruit': case 'blossom': case 'lemon': {
      const small = kind === 'fruit' || kind === 'lemon';
      const h = small ? 1.5 : 2.3, R = small ? 1.25 : 1.75;
      B.taper(0, 0, 0, small ? 0.22 : 0.32, small ? 0.13 : 0.19, h + 0.6, bark, 8);
      roots(small ? 0.14 : 0.2);
      let c = canopy;
      if (kind === 'blossom') c = rng() < 0.6 ? '#f7b7cf' : '#fbe3ee';
      else if (autumn) c = fall[Math.floor(rng() * fall.length)];
      else if (kind === 'lemon') c = '#4f8a3a';
      crown(h + R * 0.7, R, near ? 5 : 3, c);
      if ((kind === 'fruit' && !autumn) || kind === 'lemon') {
        const fc = kind === 'lemon' ? '#ffd23f' : (rng() < 0.6 ? '#e63946' : '#ff9f1c');
        for (let i = 0; i < 9; i++) { const a = rng() * TAU, yy = h + R * (0.3 + rng() * 0.9); B.sphere(Math.cos(a) * R * 0.95, yy, Math.sin(a) * R * 0.95, 0.12, 0.12, 0.12, fc, { proto: P.sph0 }); }
      }
      break;
    }
    case 'oak': {
      B.taper(0, 0, 0, 0.5, 0.3, 2.6, bark, 8);
      roots(0.3, 5);
      for (const a of [0.4, 2.5, 4.4]) B.taper(0, 2.2, 0, 0.22, 0.1, 1.8, bark, 6, { rx: 0.8, ry: a });
      const c = autumn ? (SEAS.leafCols ? fall[Math.floor(rng() * fall.length)] : ['#e2702e', '#c9502e', '#d98a2b'][Math.floor(rng() * 3)]) : shade(canopy, 0.92);
      crown(3.9, 2.3, near ? 7 : 4, c, 1.25);
      break;
    }
    case 'cone': {
      B.taper(0, 0, 0, 0.26, 0.16, 1.4, bark, 6);
      const g = ['#2f6b45', '#356f48', '#2b5f3f', '#3b7a4e'][Math.floor(rng() * 4)];
      const layers = 4;
      for (let i = 0; i < layers; i++) {
        const r = 2.0 - i * 0.42, y = 0.9 + i * 1.25;
        B.cone(0, y, 0, r, 2.2, i % 2 ? shade(g, 1.08) : g, near ? 10 : 8);
        if (winter) B.cone(0, y + 0.65, 0, r * 0.72, 1.62, SNOW, 8);
      }
      break;
    }
    case 'birch': case 'bareBirch': {
      B.taper(0, 0, 0, 0.17, 0.09, 5.2, '#f2efe8', 8);
      for (let i = 0; i < 6; i++) B.box(0, 0.6 + i * 0.75, 0.13, 0.1, 0.05, 0.06, '#2e2a26', { ry: rng() * TAU });
      if (kind === 'bareBirch') { bareBranches(B, 4.6, '#e8e4dc', rng, winter); break; }
      const c = autumn ? '#f2c94c' : season === 'spring' ? '#a8d860' : '#8cc453';
      for (let i = 0; i < 4; i++) { const a = rng() * TAU; puff(Math.cos(a) * 0.6, 3.8 + i * 0.5, Math.sin(a) * 0.6, 0.9, 1.0, 0.9, i > 1 ? mix(c, '#fff4b0', 0.15) : c); }
      break;
    }
    case 'cypress': {
      B.taper(0, 0, 0, 0.18, 0.12, 1, bark, 6);
      puff(0, 3.3, 0, 0.95, 3.2, 0.95, '#3f6a3a');
      puff(0, 5.4, 0, 0.6, 1.3, 0.6, '#4a7a42');
      break;
    }
    case 'olive': {
      // two joined trunk pieces: the second starts exactly where the first ends (they used to drift apart)
      B.taper(0, -0.05, 0, 0.3, 0.2, 1.5, '#7d6e5e', 6, { rz: 0.2 });
      B.taper(-0.298, 1.4, 0, 0.2, 0.12, 1.2, '#7d6e5e', 6, { rz: -0.35 });
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + rng(); puff(Math.cos(a) * 1.0, 2.5 + rng() * 0.5, Math.sin(a) * 1.0, 1.0, 0.6, 1.0, rng() < 0.5 ? '#8aa26a' : '#9aae78'); }
      break;
    }
    case 'umbrella': {
      B.taper(0, 0, 0, 0.3, 0.18, 6.2, '#8a6a52', 6, { rz: (rng() - 0.5) * 0.2 });
      puff(0, 6.6, 0, 3.2, 1.0, 3.2, '#3f6a3a');
      puff(0.8, 7.1, 0.3, 2.0, 0.7, 2.0, '#4f7a45');
      break;
    }
    case 'poplar': {
      B.taper(0, 0, 0, 0.22, 0.14, 1.4, bark, 6);
      const c = autumn ? '#f2c94c' : canopy;
      puff(0, 4.2, 0, 1.2, 3.8, 1.2, c);
      puff(0, 6.8, 0, 0.8, 1.6, 0.8, mix(c, '#fff4b0', 0.15));
      break;
    }
    case 'willow': {
      B.taper(0, 0, 0, 0.42, 0.25, 2.6, bark, 8);
      roots(0.26, 5);
      const c = autumn ? '#d8c24a' : '#9cc45a';
      puff(0, 3.4, 0, 2.3, 1.4, 2.3, c);
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + rng() * 0.3; puff(Math.cos(a) * 1.9, 2.3, Math.sin(a) * 1.9, 0.75, 1.6, 0.75, shade(c, 0.9 + rng() * 0.15)); }
      break;
    }
    case 'palm': {
      // a gently leaning trunk in four pieces, then a crown of long leaves and a few coconuts
      let x = 0, y = 0, lean = 0;
      const dir = rng() * TAU, bend = 0.06 + rng() * 0.05, seg = 1.5;
      for (let i = 0; i < 4; i++) {
        lean += bend;
        B.taper(x, y, 0, 0.26 - i * 0.03, 0.23 - i * 0.03, seg + 0.1, i % 2 ? '#9a7a56' : '#8a6a4a', 7, { rz: -lean });
        x += Math.sin(lean) * seg; y += Math.cos(lean) * seg;
      }
      B.push(x, y, 0, dir);
      const g = winter ? '#5f8a50' : ['#4f9a3e', '#5aa646', '#468f36'][Math.floor(rng() * 3)];
      for (let i = 0; i < 9; i++) {
        const a = i * TAU / 9 + rng() * 0.3, long = 1.9 + rng() * 0.5;
        B.sphere(Math.cos(a) * long * 0.85, -0.25 - rng() * 0.2, Math.sin(a) * long * 0.85, long, 0.16, 0.42, i % 2 ? g : shade(g, 1.1), { proto: P.sph0, ry: -a, rz: -0.3 });
      }
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.4; B.sphere(Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9, 0.9, 0.16, 0.34, shade(g, 1.15), { proto: P.sph0, ry: -a }); }
      for (let i = 0; i < 3; i++) { const a = rng() * TAU; B.sphere(Math.cos(a) * 0.32, -0.35, Math.sin(a) * 0.32, 0.17, 0.17, 0.17, '#7a5a30', { proto: P.sph0 }); }
      B.pop();
      break;
    }
    case 'jpine': {
      // Japanese garden pine: a twisting trunk and flat cloud-like pads of needles
      B.taper(0, 0, 0, 0.32, 0.2, 2.2, '#6a5040', 7, { rz: 0.25 });
      B.taper(-0.5, 2.0, 0, 0.2, 0.12, 1.8, '#6a5040', 6, { rz: -0.45 });
      roots(0.18);
      const g = ['#3f6a45', '#46744a', '#365f3e'][Math.floor(rng() * 3)];
      const pads = [[0.4, 3.6, 0, 1.5], [-1.3, 2.6, 0.5, 1.2], [1.4, 2.2, -0.4, 1.1], [0.2, 4.4, 0.2, 0.9]];
      for (const [px, py, pz, r] of pads) {
        puff(px, py, pz, r, r * 0.38, r * 0.9, g);
        puff(px + 0.2, py + r * 0.2, pz, r * 0.7, r * 0.3, r * 0.6, shade(g, 1.12));
        if (winter) puff(px, py + r * 0.3, pz, r * 0.8, r * 0.18, r * 0.7, SNOW);
      }
      break;
    }
    case 'bamboo': {
      // a clump of tall green canes with leafy tops
      const n = 7 + Math.floor(rng() * 4);
      for (let i = 0; i < n; i++) {
        const a = rng() * TAU, d = rng() * 0.9, h = 5.5 + rng() * 2.5;
        const bx = Math.cos(a) * d, bz = Math.sin(a) * d, tilt = (rng() - 0.5) * 0.12;
        B.cyl(bx, 0, bz, 0.07, h, rng() < 0.5 ? '#7aa84a' : '#8ab85a', 6, { rz: tilt });
        for (let k = 1; k < 5; k++) B.cyl(bx - Math.sin(tilt) * h * k / 5, h * k / 5, bz, 0.085, 0.06, '#5f8a3a', 6);
        const tx = bx - Math.sin(tilt) * h;
        const lc = winter ? '#6f9a5a' : autumn ? '#a8b850' : '#8cc455';
        puff(tx, h - 0.6, bz, 0.7, 1.1, 0.7, lc);
        puff(tx + 0.3, h - 1.6, bz + 0.2, 0.6, 0.8, 0.6, shade(lc, 0.9));
      }
      break;
    }
    case 'bare': {
      B.taper(0, 0, 0, 0.3, 0.16, 3.2, bark, 8);
      roots(0.2);
      bareBranches(B, 2.6, bark, rng, winter);
      break;
    }
    case 'bush': case 'bushf': {
      const c = winter ? '#5a7a52' : autumn ? '#b0802e' : shade(canopy, 0.95);
      // small real leaves spread through the clump (same rule as the big world's bushes), not smooth puffs
      const seed = Math.round(t.x * 7.3 + t.z * 13.1) || 1;
      leafClump(B, 0, 0.56, 0, { rx: 0.88, ry: 0.72, rz: 0.82, leaves: near ? 56 : 22, leaf: near ? 0.62 : 0.8, color: c, seed });
      leafClump(B, 0.56, 0.36, 0.24, { rx: 0.5, ry: 0.44, rz: 0.5, leaves: near ? 18 : 7, leaf: near ? 0.48 : 0.6, color: shade(c, 1.08), seed: seed + 11 });
      if (kind === 'bushf' && !winter) for (let i = 0; i < 7; i++) { const a = rng() * TAU; B.sphere(Math.cos(a) * 0.65, 0.5 + rng() * 0.35, Math.sin(a) * 0.65, 0.1, 0.1, 0.1, ['#f7a1c4', '#ffffff', '#e63946', '#ffc94a'][Math.floor(rng() * 4)], { proto: P.sph0 }); }
      if (winter) puff(0, 0.85, 0, 0.6, 0.2, 0.6, SNOW);
      break;
    }
  }
  B.pop();
}

function bareBranches(B, y, c, rng, snow) {
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + rng() * 0.5, tilt = 0.5 + rng() * 0.4;
    B.taper(0, y - 0.4 + rng() * 0.8, 0, 0.1, 0.03, 1.8 + rng() * 0.8, c, 5, { rx: tilt, ry: a });
    if (snow && rng() < 0.6) B.box(Math.sin(a) * 0.6, y + 0.7, Math.cos(a) * 0.6, 0.35, 0.08, 0.2, SNOW, { ry: a });
  }
}

// ---------------------------------------------------------------- crops (3D layers that follow the ground)
function cropGrid(B, f, terrain, height, colorAt, inset = 0.5) {
  const o = f.o;
  const hw = o.hw - inset, hd = o.hd - inset;
  const nx = Math.max(2, Math.ceil(hw * 2 / 1.6)), nz = Math.max(2, Math.ceil(hd * 2 / 1.6));
  const H = [], C = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const lx = -hw + (i / nx) * hw * 2, lz = -hd + (j / nz) * hd * 2;
    const [x, z] = toWorld(o, lx, lz);
    H.push([x, terrain.sample(x, z) + height * (0.85 + Math.sin(lx * 1.3 + lz * 0.7) * 0.08), z]);
    C.push(colorAt(lx, lz));
  }
  const at = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = H[at(i, j)], b = H[at(i + 1, j)], c = H[at(i + 1, j + 1)], d = H[at(i, j + 1)];
    B.tri(a, d, c, C[at(i, j)], 'solid', false);
    B.tri(a, c, b, C[at(i, j)], 'solid', false);
  }
  // skirts down to the ground on the four sides
  const edge = (i0, j0, i1, j1) => {
    const a = H[at(i0, j0)], b = H[at(i1, j1)];
    const ag = [a[0], a[1] - height - 0.3, a[2]], bg = [b[0], b[1] - height - 0.3, b[2]];
    B.quad(ag, bg, b, a, shade(C[at(i0, j0)], 0.75), 'solid', true);
  };
  for (let i = 0; i < nx; i++) { edge(i, 0, i + 1, 0); edge(i, nz, i + 1, nz); }
  for (let j = 0; j < nz; j++) { edge(0, j, 0, j + 1); edge(nx, j, nx, j + 1); }
}

export function buildCrop(B, f, terrain, season, rng) {
  const winter = season === 'winter';
  if (winter) return;
  const o = f.o;
  const c = f.crop;
  if (c === 'wheat' || c === 'barley') {
    if (season === 'spring') { cropGrid(B, f, terrain, 0.35, (x, z) => shade('#8fcf5a', 0.92 + ((Math.floor(z / 1.1) % 2) ? 0.06 : 0))); return; }
    const base = c === 'wheat' ? (season === 'autumn' ? '#e8b64a' : '#f0c75a') : '#e6d27a';
    cropGrid(B, f, terrain, 0.75, (x, z) => shade(base, 0.9 + 0.1 * Math.sin(x * 0.4 + z * 0.2) + ((Math.floor(z / 1.2) % 2) ? 0.05 : 0)));
  } else if (c === 'tulips' && season !== 'autumn') {
    const cols = ['#e63946', '#ffd23f', '#f7a1c4', '#ffffff', '#ff8c42', '#9b5de5'];
    const k = Math.floor(rng() * cols.length);
    const band = 2.6 + rng() * 1.5;
    cropGrid(B, f, terrain, 0.3, (x, z) => season === 'spring' || season === 'summer' ? cols[(k + Math.floor((z + 100) / band)) % cols.length] : '#6fae45');
  } else if (c === 'sunflower' && season === 'summer') {
    cropGrid(B, f, terrain, 1.3, (x, z) => ((Math.floor((z + 100) / 1.2) % 2) ? '#ffcf33' : '#f2b21f'));
  } else if (c === 'lavender' || c === 'vineyard') {
    const lav = c === 'lavender';
    const colr = lav ? (season === 'summer' ? '#9b7fe0' : season === 'spring' ? '#8a9a78' : '#8a8aa0') : (season === 'autumn' ? '#c9892e' : '#5f9e3c');
    for (let lz = -o.hd + 1; lz < o.hd - 0.6; lz += lav ? 1.6 : 2.2) {
      for (let lx = -o.hw + 0.8; lx < o.hw - 0.8; lx += 2.4) {
        const [x, z] = toWorld(o, lx + 1.2, lz);
        const y = terrain.sample(x, z);
        B.push(x, y, z, o.rot);
        if (lav) B.sphere(0, 0.25, 0, 1.25, 0.42, 0.55, shade(colr, 0.9 + rng() * 0.2), { proto: P.lumpLo[Math.floor(rng() * 3)] });
        else {
          B.box(-1.2, 0.8, 0, 0.08, 1.6, 0.08, '#6a4a32');
          B.sphere(0, 1.1, 0, 1.25, 0.55, 0.45, shade(colr, 0.9 + rng() * 0.2), { proto: P.lumpLo[Math.floor(rng() * 3)] });
          if (season === 'summer' || season === 'autumn') for (let g = 0; g < 3; g++) B.sphere((rng() - 0.5) * 1.8, 0.75, 0.42 * (rng() < 0.5 ? 1 : -1), 0.13, 0.18, 0.13, '#6a3a7a', { proto: P.sph0 });
        }
        B.pop();
      }
    }
  } else if (c === 'rice') {
    // paddy: a low earth bank round the edge, then rows of shoots (young and sparse in spring, golden in autumn)
    const bank = '#8a7a5a';
    for (const [lx, lz, sx, sz] of [[0, o.hd - 0.25, o.hw * 2, 0.5], [0, -o.hd + 0.25, o.hw * 2, 0.5], [o.hw - 0.25, 0, 0.5, o.hd * 2], [-o.hw + 0.25, 0, 0.5, o.hd * 2]]) {
      const [x, z] = toWorld(o, lx, lz);
      B.push(x, terrain.sample(x, z), z, o.rot); B.boxB(0, -0.3, 0, sx, 0.55, sz, bank); B.pop();
    }
    if (season === 'spring') {
      for (let lz = -o.hd + 1; lz < o.hd - 0.7; lz += 0.9) for (let lx = -o.hw + 1; lx < o.hw - 0.7; lx += 0.9) {
        const [x, z] = toWorld(o, lx, lz);
        B.cone(x, terrain.sample(x, z) + 0.02, z, 0.12, 0.35, rng() < 0.5 ? '#8ad05a' : '#a2dc66', 6);
      }
    } else {
      const base = season === 'autumn' ? '#e0b848' : '#6cbb4c';
      cropGrid(B, f, terrain, season === 'autumn' ? 0.6 : 0.5, (x, z) => shade(base, 0.9 + 0.08 * Math.sin(x * 0.5) + ((Math.floor((z + 100) / 0.9) % 2) ? 0.07 : 0)), 0.7);
    }
  } else if (c === 'greens') {
    for (let lz = -o.hd + 1; lz < o.hd - 0.5; lz += 1.1) for (let lx = -o.hw + 0.8; lx < o.hw - 0.5; lx += 1.3) {
      if (rng() < 0.2) continue;
      const [x, z] = toWorld(o, lx, lz);
      B.sphere(x, terrain.sample(x, z) + 0.2, z, 0.35, 0.28, 0.35, rng() < 0.5 ? '#6fbf4a' : '#8ad05a', { proto: P.sph0 });
    }
  }
}

export function orchardTrees(f, rng) {
  // grid of fruit / olive trees inside an orchard field
  const out = [];
  const o = f.o, step = f.crop === 'olives' ? 7 : f.crop === 'dates' ? 6.5 : 5.5;
  for (let lz = -o.hd + step / 2; lz < o.hd; lz += step) for (let lx = -o.hw + step / 2; lx < o.hw; lx += step) {
    const [x, z] = toWorld(o, lx + (rng() - 0.5), lz + (rng() - 0.5));
    out.push({ x, z, kind: f.crop === 'olives' ? 'olive' : f.crop === 'dates' ? 'palm' : 'fruit', s: 0.75 + rng() * 0.2 });
  }
  return out;
}


