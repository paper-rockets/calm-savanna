// Harbour-town houses from reference\harbour-houses-sheet.webp. Same Builder, kit and look as the other families.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { makeRng, hash } from './rng.js';
import { architecturePlan } from './architecture-variation.js';
import { HARBOUR_A } from './harbour-a.js';
import { HARBOUR_B } from './harbour-b.js';
import { HARBOUR_C } from './harbour-c.js';
import { HARBOUR_D } from './harbour-d.js';

const builders = { ...HARBOUR_A, ...HARBOUR_B, ...HARBOUR_C, ...HARBOUR_D };
export const HARBOUR_KINDS = Object.keys(builders);

export function buildHarbour(kind, seed = 4217, materials, options = {}) {
  const canonical = String(kind).toLowerCase().replace(/[\s_-]+/g, '');
  if (!builders[canonical]) throw new Error(`Unknown harbour building: ${kind}`);
  const r = makeRng(hash(seed, canonical, 'harbour-architecture'));
  const q = makeRng(hash(seed, canonical, 'harbour-details'));
  const B = new Builder(r); B.jit = .02;
  B.plan = architecturePlan(canonical, seed);
  B.log = options.record || options.log ? [] : null;
  // Harbour walls are smooth render: every 'plaster' part (walls, gables, dormers) uses the
  // smooth 'render' material, and only parts asked for as 'rough' get the chipped old plaster.
  const remap = n => n === 'plaster' ? 'render' : n === 'rough' ? 'plaster' : n;
  const add = B.add.bind(B), tri = B.tri.bind(B), triN = B.triN.bind(B);
  B.add = (pr, x, y, z, sx, sy, sz, color, rx, ry, rz, bucket, jit) => add(pr, x, y, z, sx, sy, sz, color, rx, ry, rz, remap(bucket), jit);
  B.tri = (a, b, c, color, bucket, twoSided) => tri(a, b, c, color, remap(bucket), twoSided);
  B.triN = (a, b, c, n, color, bucket) => triN(a, b, c, n, color, remap(bucket));
  const s = { wall: '#f2e4c8', shutter: '#4a7fb0', door: '#9a6c42', blue: options.roof === 'blue', awning: '#5b8bb5' };
  const scale = .97 + r() * .06;
  B.push(0, 0, 0, 0, 0, 0, scale);
  const spec = builders[canonical](B, s, r, q);
  B.pop();
  const group = B.finish(materials); group.name = `procedural-${canonical}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3, seed, kind, log: B.log,
    spec: { ...spec, architecture: B.plan, width: spec.width * scale, depth: spec.depth * scale, wall: s.wall,
      shutter: s.shutter, roof: s.blue ? 'blue slate' : 'terracotta pan tiles' },
    height: bounds.max.y, bounds };
}
