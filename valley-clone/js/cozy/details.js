// Geometry-only detail kit. All variation comes from the supplied seeded RNG.
// Buildings face +Z. All public coordinates are local to the current Builder stack.
import * as THREE from 'three';
import { P, shade } from './builder.js';

const TAU = Math.PI * 2;
const greens = ['#536b35', '#6f883f', '#7e9348', '#3f623e', '#8d9c4d'];
const blooms = ['#d85b6b', '#d95660', '#e77b87', '#efb184', '#dc7094'];
const wood = ['#98673c', '#a57445', '#b5834f', '#90603a'];
const pick = (a, r) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];

function recordPart(B, start, kind, matrix, dimensions) {
  if (!B.log || start === undefined || B.log.length <= start) return;
  // Nonvisual annotations on the existing primitive log let the low-detail builder
  // bake a whole leaf or blossom without drawing another random number.
  B.log[start].detailPart = { kind, span: B.log.length - start, m: matrix, ...dimensions };
}

function scope(B, x, y, z, scale, draw) {
  const mat = B.mat, surface=B.surface;
  B.mat = 0;
  B.surface=-1;
  B.push(x, y, z, 0, 0, 0, scale);
  try { draw(); } finally { B.pop(); B.mat = mat; B.surface=surface; }
}

function stem(B, a, b, radius, color = '#596035', bucket = 'leaf') {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const h = Math.hypot(dx, dy, dz);
  if (h < 0.00001) return;
  const start = B.log?.length;
  B.cyl(...a, radius, h, color, 6, {
    rx: Math.acos(Math.max(-1, Math.min(1, dy / h))), ry: Math.atan2(dx, dz), bucket,
  });
  if (bucket === 'leaf' && B.log && start !== undefined)
    recordPart(B, start, 'stem', B.log[start].m, { color: [B.log[start].r, B.log[start].g, B.log[start].b], unit: true });
}

function beam(B, a, b, width, color, depth = width, bucket = 'wood') {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const h = Math.hypot(dx, dy, dz);
  if (h < 0.00001) return;
  B.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2,
    width, h, depth, color, {
      rx: Math.acos(Math.max(-1, Math.min(1, dy / h))), ry: Math.atan2(dx, dz), bucket,
    });
}

function ring(B, x, y, z, radius, color, thickness = 1, horizontal = false, bucket = 'metal') {
  // P.torus has radius .5 and tube radius .05, with its ring in XY.
  B.add(P.torus, x, y, z, radius * 2, radius * 2, radius * 2 * thickness,
    color, horizontal ? Math.PI / 2 : 0, 0, 0, bucket);
}

function leaf(B, x, y, z, length, width, color, yaw, tilt, roll = 0) {
  B.push(x, y, z, yaw, tilt, roll);
  const start = B.log?.length, matrix = B.log ? B.top().elements.slice() : null;
  const root = [0, 0, 0], left = [-width * 0.5, length * 0.45, 0];
  const right = [width * 0.5, length * 0.45, 0], tip = [0, length, -length * 0.08];
  const ridge = [0, length * 0.46, length * 0.13];
  B.tri(root, left, ridge, shade(color, 0.91), 'leaf');
  B.tri(left, tip, ridge, color, 'leaf');
  B.tri(tip, right, ridge, shade(color, 1.06), 'leaf');
  B.tri(right, root, ridge, color, 'leaf');
  recordPart(B, start, 'leaf', matrix, { length, width, color });
  B.pop();
}

function roundLeaf(B, x, y, z, radius, color, yaw, tilt, roll) {
  // Broad, slightly cupped geranium leaves: seven soft lobes and an offset vein.
  // A ring of real leaf surfaces gives a full leafy silhouette without foliage balls.
  B.push(x, y, z, yaw, tilt, roll);
  const start = B.log?.length, matrix = B.log ? B.top().elements.slice() : null;
  const center = [0, radius * 0.2, radius * 0.22];
  const rim = [];
  for (let k = 0; k < 14; k++) {
    const a = k * TAU / 14;
    const r = radius * (k % 2 ? 0.82 : 1);
    rim.push([Math.cos(a) * r, radius * 0.2 + Math.sin(a) * r, -radius * 0.06]);
  }
  for (let k = 0; k < rim.length; k++)
    B.tri(center, rim[k], rim[(k + 1) % rim.length], shade(color, 0.94 + (k % 3) * 0.05), 'leaf');
  recordPart(B, start, 'roundLeaf', matrix, { radius, color });
  B.pop();
}

function blossom(B, x, y, z, size, color, r) {
  B.push(x, y, z, (r() - 0.5) * 0.9, (r() - 0.5) * 0.85, r() * TAU);
  const start = B.log?.length, matrix = B.log ? B.top().elements.slice() : null;
  for (let p = 0; p < 5; p++) {
    B.push(0, 0, 0, 0, 0, p * TAU / 5);
    const a = [0, size * 0.12, 0], b = [-size * 0.39, size * 0.64, 0];
    const c = [0, size, -size * 0.08], d = [size * 0.39, size * 0.64, 0];
    const m = [0, size * 0.59, size * 0.16];
    B.tri(a, b, m, color, 'flower'); B.tri(b, c, m, shade(color, 1.05), 'flower');
    B.tri(c, d, m, color, 'flower'); B.tri(d, a, m, shade(color, 0.96), 'flower');
    B.pop();
  }
  B.sphere(0, 0, size * 0.14, size * 0.13, size * 0.13, size * 0.06,
    '#f5d79c', { proto: P.sph0, bucket: 'flower' });
  recordPart(B, start, 'blossom', matrix, { size, color });
  B.pop();
}

function geranium(B, x, y, z, size, r, color = pick(blooms, r)) {
  const start=B.log?.length, matrix=B.log?B.top().clone().multiply(new THREE.Matrix4().makeTranslation(x,y,z)).elements.slice():null;
  const heads = 3 + Math.floor(r() * 3);
  for (let k = 0; k < heads; k++) {
    const a = k * TAU / heads + r() * 0.3;
    const hx = x + Math.cos(a) * size * 0.29, hz = z + Math.sin(a) * size * 0.27;
    const hy = y + size * (0.51 + r() * 0.23);
    stem(B, [x, y, z], [hx, hy, hz], size * 0.014);
    for (let f = 0; f < 6; f++) {
      const ang = f * TAU / 6, off = size * 0.15;
      blossom(B, hx + Math.cos(ang) * off, hy + Math.sin(ang) * off,
        hz + size * (0.12 + r() * 0.035), size * 0.123, color, r);
    }
  }
  for (let k = 0; k < 21; k++) {
    const a = k * 2.399963 + r() * 0.2;
    const rr = size * (0.12 + r() * 0.28), ly = y + size * (0.19 + r() * 0.26);
    const lx = x + Math.cos(a) * rr, lz = z + Math.sin(a) * rr;
    stem(B, [x, y, z], [lx, ly, lz], size * 0.009);
    roundLeaf(B, lx, ly, lz, size * (0.27 + r() * 0.13),
      pick(greens, r), a * 0.65, -0.45 + r() * 0.95, r() * TAU);
  }
  recordPart(B,start,'geranium',matrix,{size,color});
}

export function flowerBox(B, x, y, z, width, rng = B.rng) {
  scope(B, x, y, z, 1, () => {
    const h = 0.22, d = 0.28;
    B.box(0, -h * 0.48, 0, width, h * 0.85, d, '#976348', { bucket: 'wood' });
    B.box(0, -h * 0.4, d * 0.48, width + 0.06, h, 0.055, '#ae7752', { bucket: 'wood' });
    B.box(0, -0.015, 0, width * 0.94, 0.035, d * 0.86, '#574638', { bucket: 'ground' });
    for (const sx of [-1, 1]) {
      B.box(sx * width * 0.5, -h * 0.37, 0, 0.055, h, d + 0.04, '#b98459', { bucket: 'wood' });
      B.box(sx * width * 0.3, -h * 0.69, -d * 0.2, 0.06, 0.3, 0.07, '#705746', { bucket: 'metal' });
    }
    const plantStart=B.log?.length,plantMatrix=B.log?B.top().elements.slice():null;
    const n = Math.max(3, Math.round(width / 0.31));
    const flowerColor = pick(blooms, rng);
    for (let k = 0; k < n; k++) {
      geranium(B, -width * 0.42 + width * 0.84 * k / (n - 1), 0.015,
        (rng() - 0.5) * 0.08, 0.36 + rng() * 0.065, rng, flowerColor);
    }
    // A few longer shoots spill naturally over the box's front edge.
    for (let k = 0; k < Math.ceil(width * 5); k++) {
      const sx = (rng() - 0.5) * width * 0.86, reach = 0.22 + rng() * 0.26;
      stem(B, [sx, 0.06, 0.08], [sx + 0.06, -reach, 0.22], 0.007);
      for (let j = 0; j < 4; j++) roundLeaf(B, sx + 0.06 * j / 5, -reach * j / 5, 0.15 + j * 0.015,
        0.065 + rng() * 0.025, pick(greens, rng), (rng() - 0.5) * 0.7, -0.2, rng() * TAU);
    }
    recordPart(B,plantStart,'plantCluster',plantMatrix,{size:width});
  });
}

export function planter(B, x, y, z, size, rng = B.rng) {
  scope(B, x, y - 0.02 * size, z, size, () => {
    B.taper(0, 0.065, 0, 0.205, 0.32, 0.5, '#bc7854', 12, { bucket: 'solid' });
    B.cyl(0, 0.02, 0, 0.215, 0.085, '#a2664a', 12, { bucket: 'solid' });
    B.cyl(0, 0.49, 0, 0.338, 0.115, '#cb8b62', 12, { bucket: 'solid' });
    B.cyl(0, 0.584, 0, 0.291, 0.016, '#564133', 12, { bucket: 'ground' });
    ring(B, 0, 0.605, 0, 0.315, '#d5996f', 0.35, true, 'solid');
    geranium(B, 0, 0.59, 0, 0.76, rng);
    for (let k = 0; k < 9; k++) {
      const a = rng() * TAU;
      leaf(B, Math.cos(a) * 0.2, 0.63 + rng() * 0.15, Math.sin(a) * 0.2,
        0.28 + rng() * 0.15, 0.11, pick(greens, rng), a, 1.25, (rng() - 0.5) * 0.4);
    }
  });
}

export function vine(B, x, y, z, height, rng = B.rng) {
  scope(B, x, y, z, 1, () => {
    // `height` is the top of the whole plant including leaf tips, so it can never poke past an eave.
    const reach = Math.max(0.5, height - 0.36);
    const n = Math.max(9, Math.floor(height / 0.12));
    const branchCount = 3;
    for (let b = 0; b < branchCount; b++) {
      let previous = [0, 0, 0];
      let clusterStart=B.log?.length;
      const clusterMatrix=B.log?B.top().elements.slice():null;
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const px = Math.sin(t * 6.5 + b * 1.8) * (0.14 + t * 0.1) + (b - 1) * 0.075;
        const py = t * reach * (0.78 + b * 0.11), pz = 0.015 + Math.sin(t * 5 + b) * 0.04;
        const current = [px, py, pz];
        stem(B, previous, current, 0.009, '#777251');
        const leaves = 3 + Math.floor(rng() * 3);
        for (let j = 0; j < leaves; j++) {
          const side = j % 2 ? 1 : -1;
          const lx = px + side * (0.045 + rng() * 0.06), ly = py + (rng() - 0.5) * 0.12;
          stem(B, current, [lx, ly, pz + 0.04], 0.0035);
          leaf(B, lx, ly, pz + 0.055, 0.2 + rng() * 0.08, 0.16 + rng() * 0.06,
            pick(greens, rng), (rng() - 0.5) * 0.9, -0.2 + rng() * 0.4, side * (0.45 + rng() * 0.9));
          if (k > n * 0.28 && rng() < 0.12) {
            const flowerColor = pick(blooms, rng);
            for (let f = 0; f < 3; f++) blossom(B, lx + (f - 1) * 0.045, ly + 0.025 + (f % 2) * 0.045,
              pz + 0.13, 0.079, flowerColor, rng);
          }
        }
        previous = current;
        if(k%4===0||k===n){recordPart(B,clusterStart,'plantCluster',clusterMatrix,{size:.55});clusterStart=B.log?.length;}
      }
    }
  });
}

export function barrel(B, x, y, z, size = 1) {
  // callers give the paving height plus a little; the lowest stave rests there instead of hovering above it
  scope(B, x, y - 0.05 * size, z, size, () => {
    const rings = [0, 0.1, 0.27, 0.5, 0.72, 0.9, 1];
    const radii = [0.31, 0.34, 0.38, 0.395, 0.38, 0.34, 0.31];
    const n = 16;
    B.cyl(0, 0.06, 0, 0.305, 0.88, '#65492e', 16, { bucket: 'wood' });
    for (let k = 0; k < n; k++) {
      const a = k * TAU / n + 0.012, b = (k + 1) * TAU / n - 0.012;
      for (let j = 0; j < rings.length - 1; j++) {
        const pt = (angle, ri, yi) => [Math.cos(angle) * ri, yi, Math.sin(angle) * ri];
        B.quad(pt(a, radii[j], rings[j]), pt(a, radii[j + 1], rings[j + 1]),
          pt(b, radii[j + 1], rings[j + 1]), pt(b, radii[j], rings[j]),
          wood[k % wood.length], 'wood', false);
      }
    }
    for (const [h, r] of [[0.1, 0.35], [0.28, 0.389], [0.76, 0.383], [0.91, 0.35]]) {
      // Flat metal strips wrap the body, preserving the staves' bulged silhouette.
      for (let k = 0; k < 20; k++) {
        const a = k * TAU / 20, b = (k + 1) * TAU / 20;
        B.quad([Math.cos(a) * r, h - 0.03, Math.sin(a) * r], [Math.cos(a) * r, h + 0.03, Math.sin(a) * r],
          [Math.cos(b) * r, h + 0.03, Math.sin(b) * r], [Math.cos(b) * r, h - 0.03, Math.sin(b) * r],
          '#66675b', 'metal', false);
      }
      for (let k = 0; k < 4; k++) B.sphere(Math.cos(k * TAU / 4) * r, h, Math.sin(k * TAU / 4) * r,
        0.013, 0.013, 0.013, '#aca58d', { proto: P.sph0, bucket: 'metal' });
    }
    B.cyl(0, 0.976, 0, 0.301, 0.025, '#9c754a', 16, { bucket: 'wood' });
    for (let k = -2; k <= 2; k++) {
      const px = k * 0.1;
      const half = Math.sqrt(0.299 * 0.299 - px * px);
      B.box(px, 1.003, 0, 0.009, 0.006, half * 2, '#715439', { bucket: 'wood' });
    }
    B.cyl(0.08, 1.009, 0.03, 0.024, 0.009, '#745331', 8, { bucket: 'wood' });
  });
}

export function crate(B, x, y, z, size = 1) {
  scope(B, x, y, z, size, () => {
    B.box(0, 0.055, 0, 0.78, 0.09, 0.66, '#8e613a', { bucket: 'wood' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      B.box(sx * 0.35, 0.34, sz * 0.29, 0.095, 0.61, 0.095, '#bc8c54', { bucket: 'wood' });
    for (let k = 0; k < 4; k++) {
      for (const sz of [-1, 1]) B.box(0, 0.14 + k * 0.139, sz * 0.306,
        0.78, 0.117, 0.057, wood[k % wood.length], { bucket: 'wood' });
      for (const sx of [-1, 1]) B.box(sx * 0.367, 0.14 + k * 0.139, 0,
        0.057, 0.117, 0.57, wood[(k + 1) % wood.length], { bucket: 'wood' });
    }
    for (let k = 0; k < 5; k++) B.box((k - 2) * 0.148, 0.647, 0,
      0.14, 0.057, 0.68, wood[k % wood.length], { bucket: 'wood' });
    beam(B, [-0.29, 0.13, 0.348], [0.29, 0.575, 0.348], 0.075, '#c19560', 0.045);
    for (const sx of [-1, 1]) for (const hy of [0.14, 0.56])
      B.sphere(sx * 0.32, hy, 0.349, 0.011, 0.011, 0.005, '#675d4d', { proto: P.sph0, bucket: 'metal' });
  });
}

export function lantern(B, x, y, z, size = 1) {
  scope(B, x, y, z, size, () => {
    const iron = '#625d4d';
    B.box(0, 0.28, -0.018, 0.095, 0.28, 0.065, iron, { bucket: 'metal' });
    beam(B, [0, 0.35, 0], [0, 0.35, 0.34], 0.037, iron, 0.037, 'metal');
    beam(B, [0, 0.13, 0.015], [0, 0.35, 0.28], 0.026, iron, 0.026, 'metal');
    ring(B, 0, 0.29, 0.32, 0.051, iron, 0.9, false, 'metal');
    B.box(0, 0.115, 0.33, 0.18, 0.265, 0.15, '#ffce70', { bucket: 'glassLit' });
    B.cone(0, 0.254, 0.33, 0.158, 0.13, iron, 4, { bucket: 'metal' });
    B.box(0, -0.031, 0.33, 0.205, 0.049, 0.178, iron, { bucket: 'metal' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      B.box(sx * 0.094, 0.108, 0.33 + sz * 0.079, 0.019, 0.28, 0.019, iron, { bucket: 'metal' });
    B.sphere(0, 0.365, 0.33, 0.025, 0.025, 0.025, '#a19069', { proto: P.sph0, bucket: 'metal' });
    B.glow(0, 0.1, 0.4, 0.35, '#ffd17a');
  });
}

function tubeCurve(B, points, radius, color, bucket = 'solid') {
  for (let k = 1; k < points.length; k++) stem(B, points[k - 1], points[k], radius, color, bucket);
  for (let k = 1; k < points.length - 1; k++)
    B.sphere(...points[k], radius, radius, radius, color, { proto: P.sph0, bucket });
}

export function hangingSign(B, x, y, z, kind = 'bakery') {
  scope(B, x, y, z, 1, () => {
    const iron = '#625c4d';
    B.box(0, 0.23, -0.02, 0.14, 0.46, 0.08, iron, { bucket: 'metal' });
    beam(B, [0, 0.41, 0], [0.86, 0.41, 0], 0.045, iron, 0.045, 'metal');
    tubeCurve(B, [[0.01, 0.02, 0], [0.14, 0.23, 0], [0.32, 0.36, 0], [0.58, 0.4, 0]], 0.017, iron, 'metal');
    for (const sx of [0.45, 0.72]) ring(B, sx, 0.33, 0, 0.045, iron, 1, false, 'metal');
    B.cyl(0.585, -0.13, -0.052, 0.37, 0.105, '#6a5036', 16,
      { rx: Math.PI / 2, bucket: 'wood' });
    ring(B, 0.585, -0.13, 0.006, 0.346, '#c5a26a', 0.8, false, 'metal');
    if (kind === 'bakery') {
      // A single continuous gold pretzel line leaves three clear openings.
      const path = [[-0.20, -0.13], [-0.23, 0.005], [-0.17, 0.12], [-0.075, 0.15], [0.015, 0.095],
        [0.14, -0.13], [0.22, -0.1], [0.25, 0.015], [0.18, 0.13], [0.09, 0.15],
        [-0.015, 0.1], [-0.14, -0.14], [-0.07, -0.20], [0.085, -0.20], [0.20, -0.13]];
      tubeCurve(B, path.map(p => [0.585 + p[0], -0.13 + p[1], 0.035]), 0.03, '#edbf6b');
    } else {
      // Carved crescent, with a tiny star above it.
      const path = [];
      for (let k = 0; k <= 20; k++) {
        const a = -1.0 + k * 4.2 / 20;
        path.push([0.585 + Math.cos(a) * 0.17, -0.1 + Math.sin(a) * 0.17, 0.04]);
      }
      tubeCurve(B, path, 0.041, '#edbf6b');
      const c = [0.65, 0.045, 0.06];
      for (let k = 0; k < 5; k++) {
        const a = k * TAU / 5 + Math.PI / 2, b = a + TAU / 10;
        B.tri(c, [c[0] + Math.cos(a) * 0.056, c[1] + Math.sin(a) * 0.056, c[2]],
          [c[0] + Math.cos(b) * 0.024, c[1] + Math.sin(b) * 0.024, c[2]], '#edbf6b', 'solid');
      }
    }
  });
}

export function bench(B, x, y, z, width = 1.8) {
  scope(B, x, y, z, 1, () => {
    for (let k = 0; k < 3; k++) B.box(0, 0.46, -0.19 + k * 0.17,
      width, 0.075, 0.15, wood[k], { bucket: 'wood' });
    for (const sx of [-1, 1]) {
      B.box(sx * width * 0.36, 0.23, 0.01, 0.115, 0.46, 0.44, '#8f613d', { bucket: 'wood' });
      B.box(sx * width * 0.36, 0.75, -0.27, 0.075, 0.55, 0.065, '#976c45', { bucket: 'wood' });
    }
    for (let k = 0; k < 2; k++) B.box(0, 0.69 + k * 0.19, -0.28,
      width, 0.145, 0.065, wood[k + 1], { bucket: 'wood' });
  });
}
