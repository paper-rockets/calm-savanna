// Far trees drawn per 1 km TILE instead of per 256 m chunk: every tree shape (kind x look x detail level) is one
// InstancedMesh per tile, filled from the tiles' chunks. About 600 tree meshes -> about 100, and a tile that is
// off-screen is still skipped as a whole. Near trees (detail level 0: whole picked trees, shadows) stay per chunk.
import * as THREE from 'three';
import { CHUNK } from './chunks-data.js';
import { shapeFor, kindMaterial, shell, freeShell } from './forests.js';
import { TREE_SHAPES } from './tree-data.js';

export const TILE = 4;                                   // chunks per tile side
// Collapse only genuinely identical geometry/material pairs (including supplied
// third-seed looks using the same source). Keep every instance colour/transform.
const shapeBatch = (k, lod) => {
  const geometry = shapeFor(k, lod), material = kindMaterial(k, lod);
  const materials = Array.isArray(material) ? material : [material];
  const key = geometry.id + '|' + materials.map(m => m.id).join(',') + '|' + ((k >> 1) === 5 ? 1 : 0);
  return { key, geometry, material, k, lod };
};

export class TreeTiles {
  constructor(parent) {
    this.group = new THREE.Group(); this.group.name = 'tree_tiles'; this.group.matrixAutoUpdate = false;
    parent.add(this.group);
    this.tiles = new Map();                              // "tx,tz" -> { chunks: Map(key -> {trees, lod}), meshes: Map(shapeKey -> InstancedMesh), dirty }
    this.where = new Map();                              // chunk key -> tile key
  }
  // trees = the worker's list [{k, m, c}], lod = detail level 1-3
  set(key, cx, cz, trees, lod) {
    this.remove(key);
    if (!trees || !trees.length) return;
    const tx = Math.floor(cx / TILE), tz = Math.floor(cz / TILE), tk = tx + ',' + tz;
    let t = this.tiles.get(tk);
    if (!t) { t = { tx, tz, chunks: new Map(), meshes: new Map(), dirty: true }; this.tiles.set(tk, t); }
    t.chunks.set(key, { trees, lod }); t.dirty = true;
    this.where.set(key, tk);
  }
  remove(key) {
    const tk = this.where.get(key); if (tk === undefined) return;
    this.where.delete(key);
    const t = this.tiles.get(tk); if (!t) return;
    t.chunks.delete(key); t.dirty = true;
  }
  // rebuild changed tiles, nearest first, within a time budget
  flush(cam, budgetMs = 3) {
    const dirty = [];
    for (const t of this.tiles.values()) if (t.dirty) dirty.push(t);
    if (!dirty.length) return;
    const S = TILE * CHUNK;
    dirty.sort((a, b) => Math.hypot((a.tx + .5) * S - cam.x, (a.tz + .5) * S - cam.z) - Math.hypot((b.tx + .5) * S - cam.x, (b.tz + .5) * S - cam.z));
    const t0 = performance.now();
    for (const t of dirty) { this._build(t); if (performance.now() - t0 > budgetMs) break; }
  }
  _build(t) {
    t.dirty = false;
    // count instances per shape + level
    const need = new Map(), batches = new Map();
    const batch = (k, lod) => {
      const label = k + '|' + lod;
      if (!batches.has(label)) batches.set(label, shapeBatch(k, lod));
      return batches.get(label);
    };
    for (const { trees, lod } of t.chunks.values()) for (const tr of trees) {
      if (tr.k >= TREE_SHAPES) continue;
      const n = tr.c.length / 3; if (!n) continue;
      const b = batch(tr.k, lod);
      if (!need.has(b.key)) need.set(b.key, { ...b, n: 0 });
      need.get(b.key).n += n;
    }
    // drop meshes no longer needed
    for (const [sk, im] of t.meshes) if (!need.has(sk)) { this._drop(im); t.meshes.delete(sk); }
    if (!t.chunks.size) { this.tiles.delete(t.tx + ',' + t.tz); return; }
    const S = TILE * CHUNK, sphere = new THREE.Sphere(new THREE.Vector3((t.tx + .5) * S, 150, (t.tz + .5) * S), S * 0.71 + 420);
    const fill = new Map();
    for (const [sk, { n, geometry, material, k }] of need) {
      let im = t.meshes.get(sk);
      if (im && im.instanceMatrix.count < n) { this._drop(im); im = null; }
      if (!im) {
        const cap = Math.ceil(n * 1.3) + 8;
        im = new THREE.InstancedMesh(shell(geometry), material, cap);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        im.matrixAutoUpdate = false; im.castShadow = false; im.receiveShadow = true;
        im.userData.bush = (k >> 1) === 5; im.name = 'tile_trees';
        this.group.add(im); t.meshes.set(sk, im);
      }
      im.boundingSphere = sphere;
      fill.set(sk, { im, at: 0 });
    }
    for (const { trees, lod } of t.chunks.values()) for (const tr of trees) {
      if (tr.k >= TREE_SHAPES) continue;
      const n = tr.c.length / 3; if (!n) continue;
      const f = fill.get(batch(tr.k, lod).key);
      f.im.instanceMatrix.array.set(tr.m, f.at * 16); f.im.instanceColor.array.set(tr.c, f.at * 3); f.at += n;
    }
    for (const { im, at } of fill.values()) {
      im.count = at; im.visible = at > 0;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, at * 16); im.instanceMatrix.needsUpdate = true;
      im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, at * 3); im.instanceColor.needsUpdate = true;
    }
  }
  // hide whole tiles that lie entirely past the tree distance (tree-far-fade.js shrinks the ones inside it)
  cull(cam, end) {
    const S = TILE * CHUNK;
    for (const t of this.tiles.values()) {
      const dx = Math.max(0, Math.abs((t.tx + .5) * S - cam.x) - S / 2), dz = Math.max(0, Math.abs((t.tz + .5) * S - cam.z) - S / 2);
      const show = Math.hypot(dx, dz) < end;
      for (const im of t.meshes.values()) im.visible = show && im.count > 0;
    }
  }
  _drop(im) { this.group.remove(im); im.dispose(); freeShell(im.geometry); }
  clear() {
    for (const t of this.tiles.values()) for (const im of t.meshes.values()) this._drop(im);
    this.tiles.clear(); this.where.clear();
  }
  get meshCount() { let n = 0; for (const t of this.tiles.values()) n += t.meshes.size; return n; }
}
