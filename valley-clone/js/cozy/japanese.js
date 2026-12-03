// Japanese buildings from reference\japanese-sheet.webp (15) and japanese-sheet-b.webp (5 landmarks).
// Same Builder and look as the other families.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { makeRng, hash } from './rng.js';
import { architecturePlan } from './architecture-variation.js';
import { JAPANESE_A } from './japanese-a.js';
import { JAPANESE_B } from './japanese-b.js';
import { JAPANESE_C } from './japanese-c.js';
import { JAPANESE_D } from './japanese-d.js';

const builders = { ...JAPANESE_A, ...JAPANESE_B, ...JAPANESE_C, ...JAPANESE_D };
export const JAPANESE_KINDS = Object.keys(builders);

export function buildJapanese(kind, seed = 4217, materials, options = {}) {
  const canonical = String(kind).toLowerCase().replace(/[\s_-]+/g, '');
  if (!builders[canonical]) throw new Error(`Unknown Japanese building: ${kind}`);
  const r = makeRng(hash(seed, canonical, 'japanese-architecture'));
  const q = makeRng(hash(seed, canonical, 'japanese-details'));
  const B = new Builder(r); B.jit = .02;
  B.plan = architecturePlan(canonical, seed);
  B.log = options.record || options.log ? [] : null;
  const s = { wall: '#eee5d0', timber: '#5a3d26', plank: '#6b4a2e', door: '#6b4a2e', frame: '#5a3d26', shutter: '#6b4a2e', paint: '#f3ead2' };
  const scale = .97 + r() * .06;
  B.push(0, 0, 0, 0, 0, 0, scale);
  const spec = builders[canonical](B, s, r, q);
  B.pop();
  const group = B.finish(materials); group.name = `procedural-${canonical}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3, seed, kind, log: B.log,
    spec: { ...spec, architecture: B.plan, width: spec.width * scale, depth: spec.depth * scale, wall: spec.wall || 'cream plaster in a dark timber frame',
      shutter: s.plank, roof: spec.roof || 'blue-grey kawara tiles' },
    height: bounds.max.y, bounds };
}
