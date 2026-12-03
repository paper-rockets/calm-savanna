import * as THREE from 'three';
import { TARN } from './valley-shape.js';
import { CHUNK } from './chunks-data.js';
import { SAVANNA_BANK, setSavannaBankRadii } from './valley-ground.js';

export function setSavannaLakeLook(water, land) {
  const tarn = land.mode === 'island-savanna2' && land.lakeNear(...TARN.at)?.lk;
  water.uniforms.uSavannaLake.value.set(tarn?.x ?? 0, tarn?.z ?? 0, tarn?.level ?? 0, tarn ? tarn.r + 3 : 0);
  SAVANNA_BANK.uSavannaLake.value.copy(water.uniforms.uSavannaLake.value);
  if (tarn) setSavannaBankRadii(tarn.shore);
}

// Reuse the streamed water geometry in the live pass. The translucent surface
// must draw over the animals and their submerged legs after the cached land.
export function createLockedLake(scene, terrain) {
  const group = new THREE.Group();
  group.name = 'Live locked waterhole';
  group.visible = false;
  scene.add(group);
  let revision = -1, surface = [];

  function clear() {
    group.clear();
    surface = [];
    revision = -1;
  }
  function sync(land) {
    if (terrain.valleyShadeRevision === revision) return;
    clear();
    revision = terrain.valleyShadeRevision;
    const tarn = land.lakeNear(...TARN.at)?.lk;
    if (!tarn) return;
    for (const { cx, cz, mesh } of terrain.chunks.values()) {
      const dx = Math.max(0, Math.abs((cx + .5) * CHUNK - tarn.x) - CHUNK * .5);
      const dz = Math.max(0, Math.abs((cz + .5) * CHUNK - tarn.z) - CHUNK * .5);
      if (Math.hypot(dx, dz) > tarn.r + 3) continue;
      for (const child of mesh.children) {
        if (child.name !== 'lake' && child.name !== 'river') continue;
        surface.push(child);
        const live = child.clone(false);
        live.visible = true;
        group.add(live);
      }
    }
  }
  return {
    sync, clear,
    capture(draw) {
      const visible = surface.filter(o => o.visible);
      for (const o of visible) o.visible = false;
      try { draw(); } finally { for (const o of visible) o.visible = true; }
    },
    draw(draw) {
      group.visible = true;
      try { draw(); } finally { group.visible = false; }
    },
  };
}
