// Savanna buildings from reference\savanna-sheet-a/b.webp. Same Builder and look as the other families.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { makeRng, hash } from './rng.js';
import { architecturePlan } from './architecture-variation.js';
import { SAVANNA_A } from './savanna-a.js';
import { SAVANNA_B } from './savanna-b.js';
import { SAVANNA_C } from './savanna-c.js';
import { SAVANNA_D } from './savanna-d.js';

const builders = { ...SAVANNA_A, ...SAVANNA_B, ...SAVANNA_C, ...SAVANNA_D };
export const SAVANNA_KINDS = Object.keys(builders);

export function buildSavanna(kind, seed = 4217, materials, options = {}) {
  const canonical = String(kind).toLowerCase().replace(/[\s_-]+/g, '');
  if (!builders[canonical]) throw new Error(`Unknown Savanna building: ${kind}`);
  const r = makeRng(hash(seed, canonical, 'savanna-architecture'));
  const q = makeRng(hash(seed, canonical, 'savanna-details'));
  const B = new Builder(r); B.jit = .02;
  B.plan = architecturePlan(canonical, seed);
  B.log = options.record || options.log ? [] : null;
  const s = { wall: '#c97a4a', shutter: '#7a5634', door: '#7a5634', frame: '#6b4a2f', paint: '#efe2c6', awning: '#b8462f', blue: false };
  const scale = .97 + r() * .06;
  B.push(0, 0, 0, 0, 0, 0, scale);
  const spec = builders[canonical](B, s, r, q);
  B.pop();
  const group = B.finish(materials); group.name = `procedural-${canonical}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3, seed, kind, log: B.log,
    spec: { ...spec, architecture: B.plan, width: spec.width * scale, depth: spec.depth * scale, wall: spec.wall || 'orange mud plaster on a rough stone footing',
      shutter: s.shutter, roof: spec.roof || 'straw thatch and corrugated tin' },
    height: bounds.max.y, bounds };
}
