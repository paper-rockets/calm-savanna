// Savanna 2 small settlements (SAVANNA-MAP-PLAN.md, "Small settlements"): three hamlets and three lone spots, placed by
// hand. Only the buildings the owner circled. They are the ready-made Cozy buildings (assets/cozy, savanna set), drawn
// the same way as in a generated village (cozy-lod/village.js): picture far away, simple shape nearer, fuller shape close.
// 2026-11-22: first version. No ground flattening; each building sits on the ground as it is. The Foothill hamlet and
// the Herder kraal stand on the flattest ground near their planned spots (the plan's own spots, (-2000, 600) and
// (1700, -200), are on slopes of 14 and 23 m).
import { cozyStore } from '../cozy-lod/store.js';
import { CozyVillage } from '../cozy-lod/village.js';
import { bodyOf } from '../cozy-lod/catalog-map.js';

// at = centre on the map (x, z). ring = distance of the buildings from the centre (metres).
// Each building: [shape, angle round the centre in degrees, distance from the centre (x ring), turn in degrees added
// to "front faces the centre"].
// 2026-11-22 (owner: "we're not using big villages ... individual house huts here and there"): 14 lone spots, one
// building each, or a hut with its own granary or kraal. Same spots as SETTLEMENT_YARDS in savanna2-land.js.
export const SAVANNA2_SETTLEMENT_PLAN = [
  { name: 'Waterhole lodge', at: [-165, 445], ring: 0, face: [225, 370], buildings: [['stiltlodge-4217', 0, 0, 0]] },
  { name: 'River homestead', at: [965, 915], ring: 6, buildings: [['roundhut-4217', 30, 1, 0], ['granary-4217', 210, 1, 0]] },
  { name: 'Cattle post', at: [1370, 1210], ring: 9, buildings: [['cattleshed-4217', 0, 1, 0], ['kraal-4217', 180, 1, 0]] },
  { name: 'Twin huts', at: [340, -645], ring: 0, face: [0, 0], buildings: [['twinhut-4217', 0, 0, 0]] },
  { name: 'Shop', at: [730, -345], ring: 0, face: [225, 370], buildings: [['dukashop-4217', 0, 0, 0]] },
  { name: 'Rooftop house', at: [1110, -500], ring: 0, face: [0, 0], buildings: [['rooftophouse-4217', 0, 0, 0]] },
  { name: 'Herder kraal', at: [1480, -100], ring: 7, buildings: [['kraal-77', 0, 1, 0], ['roundhut-77', 180, 1, 0]] },
  { name: 'Painted house', at: [-1760, 455], ring: 0, face: [0, 0], buildings: [['paintedhouse-4217', 0, 0, 0]] },
  { name: 'Mud house', at: [-1080, -75], ring: 6, buildings: [['mudhouse-4217', 40, 1, 0], ['granary-77', 220, 1, 0]] },
  { name: 'Forge', at: [-955, 860], ring: 0, face: [0, 0], buildings: [['forgeshed-4217', 0, 0, 0]] },
  { name: 'Red house', at: [-490, 1355], ring: 0, face: [225, 370], buildings: [['clayoven-4217', 0, 0, 0]] },
  { name: 'River mouth lodge', at: [2165, 2785], ring: 0, face: [2065, 3227], buildings: [['stiltlodge-77', 0, 0, 0]] },
  { name: 'North hut', at: [350, -1560], ring: 0, face: [0, 0], buildings: [['roundhut-77', 0, 0, 0]] },
  { name: 'East hut', at: [2045, 890], ring: 0, face: [0, 0], buildings: [['roundhut-4217', 0, 0, 0]] },
];
const RAD = Math.PI / 180;
const SINK = 0.06;             // metres the base tile sits below the lowest ground under the building
const SHOW_WITHIN = 3000;      // metres: a settlement farther than this is not drawn at all

// where each building stands, worked out on the real ground
function layout(land, plan) {
  const out = [];
  for (const [si, s] of plan.entries()) for (const [bi, [key, deg, far, turn]] of s.buildings.entries()) {
    const info = cozyStore.info(key);
    if (!info) { console.warn('Settlement building missing from the list', key); continue; }
    const a = deg * RAD, r = s.ring * far;
    const x = s.at[0] + Math.sin(a) * r, z = s.at[1] + Math.cos(a) * r;
    // the front of a building is its +z side: turn it to the centre of the group (or to the view a lone one looks at)
    const tx = s.face ? s.face[0] : s.at[0], tz = s.face ? s.face[1] : s.at[1];
    const rot = (r > 0 || s.face ? Math.atan2(tx - x, tz - z) : 0) + turn * RAD;
    const w = info.max[0] - info.min[0], d = info.max[2] - info.min[2];
    // ground under the four corners and the middle: the building stands on their average (its own 0.3 m earth pad hides
    // small slopes); "drop" is how uneven the ground is there
    let sum = 0, lo = Infinity, hi = -Infinity;
    for (const [cx, cz] of [[0, 0], [-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) {
      const lx = cx * w, lz = cz * d;
      const h = land.height(x + Math.cos(rot) * lx + Math.sin(rot) * lz, z - Math.sin(rot) * lx + Math.cos(rot) * lz);
      sum += h; lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    // 2026-11-22 (map plan 'Bases' + seen in the game: every building showed its pale square base tile on the earth):
    // the building stands on the LOWEST of the five points, a touch lower still, so its base tile is under the ground
    const y = lo - SINK;
    out.push({ site: si, name: s.name, key, drop: hi - lo, water: Number.isFinite(land.waterAt(x, z)),
      b: { id: `sav2-${si}-${bi}`, x, z, rot, w, d, y, minH: y },
      pick: { key, info, scale: 1, body: bodyOf(info) } });
  }
  return out;
}

// res = the village resources of main.js (villages.res: toon gradient + detail textures)
export async function createSavannaSettlements({ scene, getLand, res, plan = SAVANNA2_SETTLEMENT_PLAN }) {
  await cozyStore.ready();
  const all = layout(getLand(), plan);
  const keys = [...new Set(all.map(it => it.key))];
  await Promise.all(keys.flatMap(k => [cozyStore.load(k, 'vl'), cozyStore.load(k, 'img')]));
  const sites = [];
  for (const [si, s] of plan.entries()) {
    const list = all.filter(it => it.site === si && cozyStore.get(it.key, 'vl'));
    if (!list.length) continue;
    const village = new CozyVillage(list, res);
    village.group.name = 'sav2_settlement_' + si;
    scene.add(village.group);
    sites.push({ name: s.name, at: s.at, village, list });
  }
  let shown = true;
  return {
    sites,
    // every building: where it stands and how uneven or wet the ground is (for checking the spots)
    report: () => all.map(it => ({ name: it.name, key: it.key, x: +it.b.x.toFixed(1), z: +it.b.z.toFixed(1), y: +it.b.y.toFixed(2), drop: +it.drop.toFixed(2), water: it.water })),
    setVisible(v) { shown = v; for (const s of sites) s.village.group.visible = v; },
    update(camera) {
      if (!shown) return;
      for (const s of sites) {
        const near = Math.hypot(camera.position.x - s.at[0], camera.position.z - s.at[1]) < SHOW_WITHIN;
        s.village.group.visible = near;
        if (near) s.village.update(camera);
      }
    },
  };
}
