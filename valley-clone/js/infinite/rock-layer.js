// Rock layer for OUR ground (clipmap): the village_generator_v3 rock shapes (stepped cliffs, ledges, boulders) laid over the
// steep ground, built square by square in a worker round the camera. The game's own copy does this per ground piece
// (chunks-data.js chunkRock); our ground has no pieces, so this makes the squares itself.
// Near squares (within NEAR_R) use 2 m cells and boulders, the next ring 8 m cells, further none.
import * as THREE from 'three';
import { rockGroup } from './rock-mesh.js';

const T = 256, NEAR_R = 420, FAR_R = 1100, KEEP_R = 1500;

// the boulder shapes are shared between squares: only the square's own rock skin and instance lists are freed
function free(obj) { obj.traverse(o => { if (o.name === 'rockSkin') o.geometry.dispose(); else if (o.isInstancedMesh) o.dispose(); }); }

export function createRockLayer({ scene, mode, seed, ramp, tune }) {
  const group = new THREE.Group(); group.name = 'rock_layer'; scene.add(group);
  const worker = new Worker(new URL('./rock-layer-worker.js', import.meta.url), { type: 'module' });
  const tiles = new Map();   // key -> { cell, obj, empty }
  let busy = null, nextId = 1, on = true, lastX = 1e9, lastZ = 1e9;
  worker.onerror = (e) => console.error('rock layer worker', e.message);
  worker.onmessage = ({ data: m }) => {
    if (!busy || busy.id !== m.id) return;
    const t = busy; busy = null;
    const old = tiles.get(t.key);
    if (old && old.obj) { group.remove(old.obj); free(old.obj); }
    let obj = null;
    if (m.d) { try { obj = rockGroup(m.d, ramp); } catch (e) { console.error('rock layer', e); } }
    if (obj) group.add(obj);
    tiles.set(t.key, { cell: m.cell, obj, empty: !obj });
  };
  function update(camera) {
    group.visible = on;
    if (!on) return;
    const cx = camera.position.x, cz = camera.position.z;
    if (!busy) {
      // nearest square that is missing or built with the wrong detail
      const ax = Math.floor((cx - FAR_R) / T), bx = Math.floor((cx + FAR_R) / T), az = Math.floor((cz - FAR_R) / T), bz = Math.floor((cz + FAR_R) / T);
      let best = null;
      for (let tz = az; tz <= bz; tz++) for (let tx = ax; tx <= bx; tx++) {
        const d = Math.hypot((tx + 0.5) * T - cx, (tz + 0.5) * T - cz);
        if (d > FAR_R) continue;
        const cell = d < NEAR_R ? 2 : 8, key = tx + ',' + tz, t = tiles.get(key);
        if (t && t.cell === cell) continue;
        if (t && t.cell === 2 && cell === 8 && d < NEAR_R + 120) continue;   // a little hysteresis, no flip-flopping
        if (!best || d < best.d) best = { d, tx, tz, key, cell };
      }
      if (best) {
        busy = { id: nextId++, key: best.key };
        worker.postMessage({ id: busy.id, key: best.key, mode, seed, tune, x0: best.tx * T, z0: best.tz * T, size: T, cell: best.cell });
      }
    }
    if (Math.hypot(cx - lastX, cz - lastZ) > 200) {
      lastX = cx; lastZ = cz;
      for (const [key, t] of tiles) {
        const [tx, tz] = key.split(',').map(Number);
        if (Math.hypot((tx + 0.5) * T - cx, (tz + 0.5) * T - cz) > KEEP_R) { if (t.obj) { group.remove(t.obj); free(t.obj); } tiles.delete(key); }
      }
    }
  }
  return { group, update, tiles, setOn: v => { on = v; }, stats: () => ({ tiles: tiles.size, withRock: [...tiles.values()].filter(t => t.obj).length, busy: !!busy }) };
}
