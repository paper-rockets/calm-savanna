// Background worker for the rock layer (rock-layer.js): builds one square of rock skin + boulders at a time
// from the land's own height, the same rock maker the village_generator_v3 game uses (rock-skin.js, rock-stones.js).
import { makeLand } from './land.js';
import { buildRockSquare } from './rock-skin.js';
import { placeStones } from './rock-stones.js';
let land = null, key = '';
onmessage = ({ data: m }) => {
  const k = m.mode + '|' + m.seed;
  if (!land || k !== key) { land = makeLand(m.seed, m.mode); key = k; }
  if (m.tune && land.use && land.use.setTune) land.use.setTune(m.tune);
  const skin = buildRockSquare(land, m.x0, m.z0, m.size, m.cell);
  const stones = m.cell <= 2 ? placeStones(land, m.x0, m.z0, m.size, 5) : [];
  if (!skin && !stones.length) { postMessage({ id: m.id, key: m.key, cell: m.cell, d: null }); return; }
  const cx = m.x0 + m.size / 2, cz = m.z0 + m.size / 2;
  let g = { r: 0.2, g: 0.4, b: 0.08 };
  try { if (land.surface) g = land.surface(cx, cz, Math.max(6, land.height(cx, cz)), 0); } catch (e) {}
  const d = { ...(skin || { x0: m.x0, z0: m.z0 }), grass: [g.r, g.g, g.b], stones: stones.length ? new Float32Array(stones) : null };
  const tr = []; for (const a of [d.positions, d.normals, d.shade, d.index, d.stones]) if (a && a.buffer) tr.push(a.buffer);
  postMessage({ id: m.id, key: m.key, cell: m.cell, d }, tr);
};
