// Greek island buildings from reference\greek-sheet-a/b.webp. Same Builder and look as the other families.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { makeRng, hash } from './rng.js';
import { architecturePlan } from './architecture-variation.js';
import { GREEK_A } from './greek-a.js';
import { GREEK_B } from './greek-b.js';
import { GREEK_C } from './greek-c.js';
import { GREEK_D } from './greek-d.js';

const builders = { ...GREEK_A, ...GREEK_B, ...GREEK_C, ...GREEK_D };
export const GREEK_KINDS = Object.keys(builders);

export function buildGreek(kind, seed = 4217, materials, options = {}) {
  const canonical = String(kind).toLowerCase().replace(/[\s_-]+/g, '');
  if (!builders[canonical]) throw new Error(`Unknown Greek building: ${kind}`);
  const r = makeRng(hash(seed, canonical, 'greek-architecture'));
  const q = makeRng(hash(seed, canonical, 'greek-details'));
  const B = new Builder(r); B.jit = .02;
  B.plan = architecturePlan(canonical, seed);
  B.log = options.record || options.log ? [] : null;
  const s = { wall: '#f1ece1', shutter: '#2f63a8', door: '#2f63a8', frame: '#3a72b8', rail: '#2f63a8', blue: false, awning: '#2f63a8' };
  const scale = .97 + r() * .06;
  B.push(0, 0, 0, 0, 0, 0, scale);
  const spec = builders[canonical](B, s, r, q);
  B.pop();
  const group = B.finish(materials); group.name = `procedural-${canonical}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3, seed, kind, log: B.log,
    spec: { ...spec, architecture: B.plan, width: spec.width * scale, depth: spec.depth * scale, wall: 'whitewashed plaster over pale stone',
      shutter: s.shutter, roof: 'flat whitewashed roofs, blue domes, terracotta pan tiles' },
    height: bounds.max.y, bounds };
}
