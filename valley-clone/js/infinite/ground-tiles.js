import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stitchPiece, SIDE } from './ground-stitch.js';

// Join the pieces of one tile into one shape. Same result as three's mergeGeometries, but it copies whole number
// blocks at once instead of one corner number at a time (on the S25 Ultra the old join was 1.7 s of every 40 s
// flown, in bursts of 10-40 ms: visible stutter; measured 2026-11-10). Falls back to the old join if pieces differ.
function joinPieces(list) {
  const first = list[0], names = Object.keys(first.attributes), indexed = first.index !== null;
  let verts = 0, corners = 0;
  for (const g of list) {
    if ((g.index !== null) !== indexed || Object.keys(g.attributes).length !== names.length) return mergeGeometries(list, false);
    for (const n of names) { const a = g.attributes[n], b = first.attributes[n]; if (!a || a.isInterleavedBufferAttribute || a.itemSize !== b.itemSize || a.array.constructor !== b.array.constructor || a.normalized !== b.normalized) return mergeGeometries(list, false); }
    verts += g.attributes.position.count; if (indexed) corners += g.index.count;
  }
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const b = first.attributes[n], array = new b.array.constructor(verts * b.itemSize); let at = 0;
    for (const g of list) { const a = g.attributes[n]; array.set(a.array.length === a.count * a.itemSize ? a.array : a.array.subarray(0, a.count * a.itemSize), at); at += a.count * a.itemSize; }
    out.setAttribute(n, new THREE.BufferAttribute(array, b.itemSize, b.normalized));
  }
  if (indexed) {
    const index = verts > 65535 ? new Uint32Array(corners) : new Uint16Array(corners); let at = 0, base = 0;
    for (const g of list) { const src = g.index.array, n = g.index.count; for (let i = 0; i < n; i++) index[at + i] = src[i] + base; at += n; base += g.attributes.position.count; }
    out.setIndex(new THREE.BufferAttribute(index, 1));
  }
  return out;
}

// Keep independent worker/LOD chunks, but draw each 1 km ground tile once.
// Source geometry stays CPU-only on Group roots. Changes rebuild just their tile.
export class GroundTiles {
  constructor(parent, material) { this.parent=parent; this.material=material; this.tiles=new Map(); this.where=new Map(); this.rendered=new Map(); this.res=new Map(); }
  set(key,cx,cz,geometry,res=0) {
    this.remove(key);
    const tx=Math.floor(cx/4),tz=Math.floor(cz/4),tk=`${tx},${tz}`;
    let t=this.tiles.get(tk);
    if(!t){t={tx,tz,chunks:new Map(),mesh:null,dirty:true};this.tiles.set(tk,t);}
    geometry.userData.cx=cx;geometry.userData.cz=cz;
    t.chunks.set(key,geometry);this._touch(t);this.where.set(key,tk);this.res.set(key,res);
    this._touchSides(cx,cz,tk);
  }
  remove(key) {
    const tk=this.where.get(key);if(tk===undefined)return;
    this.where.delete(key);this.res.delete(key);const t=this.tiles.get(tk);t.chunks.delete(key);this._touch(t);
    const [cx,cz]=key.split(',').map(Number);this._touchSides(cx,cz,tk);
  }
  // a piece on a tile's border changed detail: the tile next door bends its edge to match, so rebuild it too
  _touchSides(cx,cz,tk){
    for(const [dx,dz] of SIDE){const nk=this.where.get(`${cx+dx},${cz+dz}`);if(nk!==undefined&&nk!==tk)this._touch(this.tiles.get(nk));}
  }
  _join(list){
    const out=joinPieces(list);let base=0;
    for(const g of list){
      const {cx,cz}=g.userData,res=this.res.get(`${cx},${cz}`);
      if(res)stitchPiece(out,base,res,SIDE.map(([dx,dz])=>this.res.get(`${cx+dx},${cz+dz}`)||0));
      base+=g.attributes.position.count;
    }
    return out;
  }
  // pieces of one tile arrive one after another: remember when it first/last changed so it can be rebuilt once, not 16 times
  _touch(t){const now=performance.now();if(!t.dirty)t.since=now;t.dirty=true;t.stamp=now;}
  flush(cam,budget=3) {
    const dirty=[...this.tiles.values()].filter(t=>t.dirty).sort((a,b)=>Math.hypot((a.tx+.5)*1024-cam.x,(a.tz+.5)*1024-cam.z)-Math.hypot((b.tx+.5)*1024-cam.x,(b.tz+.5)*1024-cam.z));
    const start=performance.now(); let changed=false;
    for(const t of dirty){
      // a tile that already shows ground waits until it stops changing (200 ms) or has waited 700 ms; an empty tile shows its first piece at once
      if(t.mesh&&t.chunks.size&&start-t.stamp<200&&start-t.since<700)continue;
      t.dirty=false; changed=true;
      for(const key of t.shown || []) this.rendered.delete(key);
      t.shown=[...t.chunks.keys()];
      for(const key of t.shown){const [cx,cz]=key.split(',').map(Number);this.rendered.set(key,{cx,cz});}
      if(!t.chunks.size){if(t.mesh){this.parent.remove(t.mesh);t.mesh.geometry.dispose();}this.tiles.delete(`${t.tx},${t.tz}`);}
      else {
        const g=this._join([...t.chunks.values()]);g.computeBoundingSphere();
        if(t.mesh){t.mesh.geometry.dispose();t.mesh.geometry=g;}
        else {t.mesh=new THREE.Mesh(g,this.material);t.mesh.name='terrain_tile';t.mesh.visible=!globalThis.__ourGround;t.mesh.renderOrder=1;/* after trees, houses etc. (0): the costly ground shader skips what they hide */t.mesh.receiveShadow=true;t.mesh.matrixAutoUpdate=false;this.parent.add(t.mesh);}
      }
      if(performance.now()-start>budget)break;
    }
    return changed;
  }
  clear(){for(const t of this.tiles.values())if(t.mesh){this.parent.remove(t.mesh);t.mesh.geometry.dispose();}this.tiles.clear();this.where.clear();this.rendered.clear();}
}
