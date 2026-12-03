// Cyprus village buildings from reference\cyprus-sheet-a/b.webp. Same Builder and look as the other families.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { makeRng, hash } from './rng.js';
import { architecturePlan } from './architecture-variation.js';
import { CYPRUS_A } from './cyprus-a.js';
import { CYPRUS_B } from './cyprus-b.js';
import { CYPRUS_C } from './cyprus-c.js';
import { CYPRUS_D } from './cyprus-d.js';

const builders = { ...CYPRUS_A, ...CYPRUS_B, ...CYPRUS_C, ...CYPRUS_D };
export const CYPRUS_KINDS = Object.keys(builders);

export function buildCyprus(kind, seed = 4217, materials, options = {}) {
  const canonical = String(kind).toLowerCase().replace(/[\s_-]+/g, '');
  if (!builders[canonical]) throw new Error(`Unknown Cyprus building: ${kind}`);
  const r = makeRng(hash(seed, canonical, 'cyprus-architecture'));
  const q = makeRng(hash(seed, canonical, 'cyprus-details'));
  const B = new Builder(r); B.jit = .02;
  B.plan = architecturePlan(canonical, seed);
  B.log = options.record || options.log ? [] : null;
  const s = { wall: '#e4cd9a', shutter: '#4f7fae', door: '#8a6440', blue: false, awning: '#ece0c2' };
  const scale = .97 + r() * .06;
  B.push(0, 0, 0, 0, 0, 0, scale);
  const spec = builders[canonical](B, s, r, q);
  B.pop();
  const group = B.finish(materials); group.name = `procedural-${canonical}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3, seed, kind, log: B.log,
    spec: { ...spec, architecture: B.plan, width: spec.width * scale, depth: spec.depth * scale, wall: 'honey limestone',
      shutter: s.shutter, roof: 'terracotta pan tiles' },
    height: bounds.max.y, bounds };
}
