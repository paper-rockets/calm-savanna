// The village in groups (buildings, terrain, water, trees...): used by the Show switches and the 3D export.
import * as THREE from 'three';

export const SHOW_GROUPS = [
  ['buildings', 'Buildings'], ['terrain', 'Terrain'], ['water', 'Water'], ['trees', 'Trees'],
  ['rocks', 'Rocks'], ['fields', 'Fields'], ['fences', 'Fences'], ['props', 'Props'],
  ['harbour', 'Bridges, boats'], ['lights', 'Lights'], ['smoke', 'Smoke'], ['clouds', 'Clouds'],
];
const SECTION = { harbour_bridges_walls: 'harbour', fences_hedges: 'fences', props: 'props', fields: 'fields', trees_near: 'trees' };
const minus = (a, base) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v - (base[k] || 0)]));

// Copy directly from builder ranges: avoid making a giant temporary mesh and copying it again.
export function* splitBuilderByCategorySteps(builder, materials, parts) {
  const cats = new Map();
  for (const p of parts) {
    const cat = p.building !== undefined ? 'buildings' : SECTION[p.name] || 'props';
    if (!cats.has(cat)) cats.set(cat, { from: p.from, to: p.to, parts: [] });
    const c = cats.get(cat); c.to = p.to; c.parts.push(p);
  }
  const out = new THREE.Group(); out.name = 'village_parts';
  let complete = false, pending = null;
  try {
    for (const [cat, c] of cats) {
      const g = new THREE.Group(); g.name = cat; g.userData.cat = cat;
      g.userData.parts = c.parts.map(p => ({ ...p, from: minus(p.from, c.from), to: minus(p.to, c.from) }));
      out.add(g);
      for (const [name, bucket] of Object.entries(builder.buckets)) {
        const a = c.from[name] || 0, b = c.to[name] || 0;
        if (b <= a) continue;
        const geo = pending = new THREE.BufferGeometry();
        for (const [key, array, size] of [['position', bucket.p, 3], ['normal', bucket.n, 3], ['color', bucket.c, 3], ['texId', bucket.m, 1], ['uv', bucket.uv, 2]]) {
          geo.setAttribute(key, new THREE.BufferAttribute(array.slice(a * size, b * size), size));
          yield;
        }
        geo.computeBoundingSphere();
        const m = new THREE.Mesh(geo, materials[name] || materials.solid);
        m.name = name; m.castShadow = name !== 'glass' && name !== 'glassLit' && name !== 'glow'; m.receiveShadow = true;
        m.customDepthMaterial = m.material.userData.depthMat;
        g.add(m); pending = null;
        yield;
      }
      if (!g.children.length) out.remove(g);
    }
    complete = true;
    return out;
  } finally {
    if (!complete) { pending?.dispose(); out.traverse(o => o.geometry?.dispose()); }
  }
}

// cut the merged builder shape into one group per kind. Each group keeps a list of where every
// building sits inside it (userData.parts), so the export can still cut out single buildings.
export function splitByCategory(merged, parts) {
  const cats = new Map();
  for (const p of parts) {
    const cat = p.building !== undefined ? 'buildings' : SECTION[p.name] || 'props';
    if (!cats.has(cat)) cats.set(cat, { from: p.from, to: p.to, parts: [] });
    const c = cats.get(cat); c.to = p.to; c.parts.push(p);
  }
  const out = new THREE.Group(); out.name = 'village_parts';
  for (const [cat, c] of cats) {
    const g = new THREE.Group(); g.name = cat; g.userData.cat = cat;
    g.userData.parts = c.parts.map(p => ({ ...p, from: minus(p.from, c.from), to: minus(p.to, c.from) }));
    for (const src of merged.children) {
      const a = c.from[src.name] || 0, b = c.to[src.name] || 0;
      if (b <= a) continue;
      const geo = new THREE.BufferGeometry();
      for (const [k, at] of Object.entries(src.geometry.attributes)) geo.setAttribute(k, new THREE.BufferAttribute(at.array.slice(a * at.itemSize, b * at.itemSize), at.itemSize));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, src.material);
      m.name = src.name; m.castShadow = src.castShadow; m.receiveShadow = src.receiveShadow;
      m.customDepthMaterial = src.customDepthMaterial;
      g.add(m);
    }
    if (g.children.length) out.add(g);
  }
  merged.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  return out;
}

// which group a top-level piece of the 3D world belongs to
export function groupOf(o, W) {
  if (o.userData.cat) return o.userData.cat;
  if (o === W.glows || (W.beams || []).includes(o)) return 'lights';
  if (W.smoke && o === W.smoke.points) return 'smoke';
  if (o.name === 'ground') return 'terrain';
  if (o.material && o.material.userData && o.material.userData.uniforms && o.material.userData.uniforms.uDeep) return 'water';
  if (o.isInstancedMesh) return 'rocks';
  if (o.isGroup && o.children.some(c => c.isInstancedMesh)) return 'trees';
  if (o.isGroup) return 'terrain'; // the earth skirt around a single village
  return 'buildings'; // turning windmill sails and water wheels
}

// show / hide groups; 'lights' also hides the little lamp bulbs inside the other groups
export function applyShow(W, stage, show) {
  const on = k => show[k] !== false;
  for (const o of W.group.children) {
    if (o === W.merged) { for (const g of o.children) g.visible = on(g.userData.cat); continue; }
    o.visible = on(groupOf(o, W));
  }
  W.group.traverse(o => { if (o.isMesh && o.name === 'glow') o.visible = on('lights'); });
  const game = stage.cloudMode === 'game';
  stage.clouds.visible = on('clouds') && !game;
  if (stage.flightClouds) stage.flightClouds.setVisible(on('clouds') && game);
}
