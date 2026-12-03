// The Savanna uses the same measured and painted models as the animal sandbox.
// Explore streams seeded herds, while Locked and Cozy share one camera-aware pass.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SINK } from './chunks-data.js';
import { riverDistance, tarnDistance, tarnEdge, TARN } from './valley-shape.js';
import { PAINTED_SAVANNA } from './savanna-painted.js';
import { PAINTED_SURFACE_PHASE } from './savanna-lighting.js';
import { paintAnimal, varyCoat } from './savanna-animal-paint.js';
import { makeLook, stepLook, KINDS, measureAnimal, cloneAnimal, walkRate, roomNeeded } from './savanna-animal-model.js';
export { KINDS, CLIPS } from './savanna-animal-model.js';
import { createWildlifePass, includeCalf } from './savanna-wildlife-pass.js';
import { createWildlifeScenes } from './savanna-wildlife-scenes.js';

const DIR = 'assets/savanna-animals/';
const BUILD_R = 700, DROP_R = 900, FULL_R = 200, PUSH_R = 80, HOME_R = 220;

// Savanna 2 herd placement plan (see SAVANNA-MAP-PLAN.md): per kind, [x, z, radius] in world metres; herd i uses entry i. 'tarn' and 'river' are hippo spots at the water.
// An optional 4th number is the herd's roam radius (default HOME_R): the Places menu's ready scenes are framed on these
// herds, so they stay within that many metres of home instead of drifting 220 m out of the picture (2026-11-21).
const SAVANNA2_PLAN = {
  zebra: [[-150, -150, 60, 45], [350, 150, 80], [700, -900, 350], [1500, 300, 350], [-600, -1200, 350], [1900, 900, 300], [-1500, 800, 300], [200, -1900, 350], [-1900, -1300, 300], [1100, 1900, 300], [-300, 2000, 300], [900, -2000, 300]],
  elephant_b: [[300, 480, 80, 40], [420, 720, 200], [520, 820, 200], [1200, 1350, 200], [-2300, -900, 300], [1500, 2300, 200], [-2100, 300, 300], [-800, 900, 200]],
  // 2026-12-03: Giraffe B deleted (owner); its 4 spots (the last 4) now hold Giraffe A herds
  giraffe_motions: [[500, 1060, 180, 40], [-1500, -300, 200, 40], [-900, -2300, 300], [900, 1250, 150], [1700, -1200, 250], [620, 1000, 180], [-1000, -2400, 300], [-2400, 100, 300], [0, -2500, 300]],
  rhino_rebuilt: [[-1250, 1500, 300], [-1800, -600, 250], [600, 2100, 250], [1000, -1500, 250]],
  rhino_walk: [[-1100, 1700, 300], [-700, 300, 200], [-300, 1500, 250]],
  hippo_a: ['tarn', 'river'],
  hippo_b: ['tarn', 'river'],
  // kopje troop (2026-11-21): at the kopje's west foot, the rock pile at about (1330, -671); grove troop pinned near (510, 1015)
  baboon: [[1303, -678, 6, 18], [510, 1015, 10, 25], [1250, -620, 80], [1350, 1500, 100]],
};
const RIVER_WADE_AT = [1742, 2140], RIVER_WADE_R = 45;   // 2026-11-22, owner: River pool hippos stood on dry grass. Centre and radius of the river stretch they wade in.
const RIVER_POOL = [1705, 2160, 60];   // (no longer used for the hippos)   // river hippos: the low flat on the west bank beside the river's one wide shallow (measured 2026-11-21)
// future settlement spots that herds keep 150 m away from (Savanna 2 only)
const BANK = 1.3;   // planned Savanna 2 herds may come this close to the waterhole (1 = the shore, in waterhole radii)
// 2026-11-22, owner: "Yes, add lions": [340, -645] and [-1080, -75] were taken off this list (the two lion prides stand there). The prides are
// placed by hand and skip this list; PRIDE_SPOTS keeps every OTHER herd 150 m away from them exactly as before, so no zebra / giraffe place moves.
const PRIDE_SPOTS = [[340, -645, 4], [-1080, -75, 3]];   // x, z, adults. Lion prides, hand-placed (Pride A also has no cubs: the cub model has no walk and would slide)
// 2026-11-25, owner 'Place new animals' (addNewAnimals): wanted spot per group; the group takes the nearest good ground to it.
// n: [min, max] animals; gap: metres kept from other herds; roam: how far the group drifts from home; rest: lie-about like the
// lion prides; water: alligators on the waterhole bank ('tarn') or the river bank; pc: left out on phones.
const NEW_ANIMALS = [
  { kind: 'ostrich', at: [-300, -350], n: [3, 5] },
  { kind: 'ostrich', at: [900, -900], n: [3, 5], pc: true },
  { kind: 'gazelle', at: [-450, -500], n: [5, 9] },
  { kind: 'gazelle', at: [1000, 600], n: [5, 9] },
  { kind: 'gazelle', at: [-1200, -1700], n: [4, 7], pc: true },
  { kind: 'gazelle', at: [-2000, -200], n: [4, 7], pc: true },
  { kind: 'leopard', at: [1150, -800], n: [1, 1], roam: 40 },        // open ground west of the kopje (1430, -730 was inside the rock pile)
  { kind: 'leopard', at: [760, 1130], n: [1, 1], roam: 40, pc: true },   // past the river bend grove
  { kind: 'lion_cotw', at: [-500, -850], n: [1, 1], roam: 5, rest: 9 },   // a lone big male, lying about like the prides
  { kind: 'alligator_a', at: TARN.at, water: 'tarn', n: [2, 3], gap: 45, rest: 4 },
  { kind: 'alligator_b', at: [218, 430], water: 'tarn', n: [1, 2], gap: 45, rest: 4 },   // waterhole's south bank (the river bank by the hippo pool put them on the steep channel wall)
];
const SAVANNA2_SETTLEMENTS = [[-165, 445, 13], [965, 915, 16], [1370, 1210, 20], [730, -345, 12], [1110, -500, 12], [1480, -100, 16], [-1760, 455, 13], [-955, 860, 13], [-490, 1355, 12], [2165, 2785, 13], [350, -1560, 11], [2045, 890, 11]];   // 2026-11-22: same spots as savanna-settlements.js
const MOUTH = [1995, 3265];   // Savanna 2: where the river meets the sea (measured from land.waterAt / land.height)

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createSavannaAnimals({ scene, getLand, seed = 1, phone = false }) {
  const loader = new GLTFLoader(), assets = new Map(), models = new Map(), group = new THREE.Group();
  group.name = 'savanna-animals'; scene.add(group);
  const groundAt = (x, z) => { const L = getLand(); return L.height(x, z) - L.cover(x, z) * SINK; };
  // good open ground for an animal to stand on: dry land, not steep, not on a road / village, the river or the waterhole
  // tarnMin: how close to the waterhole is allowed, in waterhole radii (1 = the shore). Planned Savanna 2 herds may stand near the bank.
  function goodGround(x, z, tarnMin = 6) {
    const L = getLand(), M = L.macro;
    if (!M || L.cover(x, z) > 0 || riverDistance(x, z) < 25 || tarnDistance(x, z) < tarnMin) return false;
    const h = M.getBroadElevation(x, z);
    if (h < 4 || h > 320) return false;
    const s = Math.hypot(M.getBroadElevation(x + 3, z) - h, M.getBroadElevation(x, z + 3) - h) / 3;
    return s < 0.35;
  }

  // herds: fixed places from the seed, spread over the island
  const herds = [];
  let landRef, visible = true;
  const isSavanna2 = getLand().mode === 'island-savanna2' || (typeof location !== 'undefined' && /[?&]terrain=island-savanna2(&|$)/.test(location.search));
  function generate() {
    for (const herd of herds) drop(herd);
    pass.reset();
    featured.reset();
    herds.length = 0;
    landRef = getLand();
    const R = rng(seed * 7919 + 17);
    // Savanna 2 only: a spot for this herd inside its planned place (or at the water for hippos), or null
    function plannedSpot(kind, entry) {
      const hippo = kind.startsWith('hippo');
      const apart = hippo ? 40 : 120;
      const ok = (x, z) => goodGround(x, z, BANK)
        && !herds.some(h => h.home.distanceToSquared(homeTest.set(x, z)) < (hippo && h.kind.startsWith('hippo') ? apart : 120) ** 2)
        && !SAVANNA2_SETTLEMENTS.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 150)
        && !PRIDE_SPOTS.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 150);   // 2026-11-22: same keep-away as before for the lion prides' spots
      if (entry === 'river') {
        // 2026-11-22, owner: River pool hippos stood on dry grass. They now stand IN the river: the same wade-test idea as the
        // flamingos, but for hippo depth (0.5 to 1.3 m of water over the bed). Own numbers, so no other herd moves.
        const L = landRef, [cx, cz] = RIVER_WADE_AT;
        const depthOf = (x, z) => { const w = L.waterAt(x, z); return Number.isFinite(w) ? w - groundAt(x, z) : NaN; };
        const wet = [], deep = [];   // wet: depth in the hippo range; deep: any wet cell (for the fallback)
        for (let dx = -RIVER_WADE_R; dx <= RIVER_WADE_R; dx += 3) for (let dz = -RIVER_WADE_R; dz <= RIVER_WADE_R; dz += 3) {
          if (dx * dx + dz * dz > RIVER_WADE_R ** 2) continue;
          const x = cx + dx, z = cz + dz, d = depthOf(x, z);
          if (!(d > .05)) continue;
          deep.push([x, z, d]);
          if (d >= .5 && d <= 1.3) wet.push([x, z, d]);
        }
        let lo = .5, hi = 1.3, pool = wet;
        if (!pool.length) {   // fallback: the channel is not in the expected depth range, so use the shallowest wet cell and its neighbours
          if (!deep.length) return null;   // no water at all: the old ground search below is not used for the river, caller falls back to the random search
          const shallow = deep.reduce((a, b) => b[2] < a[2] ? b : a);
          lo = .05; hi = shallow[2] + .8; pool = deep.filter(c => c[2] <= hi);
          console.warn('savanna-animals: no 0.5 to 1.3 m deep river cells, using the shallowest wet cell', shallow);
        }
        const test = (x, z) => { const d = depthOf(x, z); return d >= lo && d <= hi && L.cover(x, z) === 0; };
        const far = c => !herds.some(h => h.kind.startsWith('hippo') && h.home.distanceToSquared(homeTest.set(c[0], c[1])) < 35 ** 2);
        let best = null, score = -1;
        for (const p of pool.filter(far)) {   // the cell with the most good cells within 12 m
          let n = 0;
          for (const q of pool) if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 144) n++;
          if (n > score) { score = n; best = p; }
        }
        if (!best) best = pool[0];   // every cell is within 35 m of the first herd: keep the herd placed anyway
        const spot = [best[0], best[1]];
        spot.wade = { test, reach: 14 };
        return spot;
      }
      if (entry === 'tarn') {
        // all passing spots near the water, closest to the water first (tarnDistance is in tarn radii, riverDistance in metres)
        const cands = [];
        if (entry === 'tarn') {
          const [cx, cz] = TARN.at;
          for (let r = 50; r <= 520; r += 10) for (let a = 0; a < 36; a++) {
            const x = cx + Math.cos(a * Math.PI / 18) * r, z = cz + Math.sin(a * Math.PI / 18) * r;
            if (goodGround(x, z, BANK)) cands.push([x, z, tarnDistance(x, z)]);
          }
        } else {
          const [px, pz, pr] = RIVER_POOL;   // was a 150 m circle round (1700, 2000): it picked spots up the steep bank, away from the water
          for (let dx = -pr; dx <= pr; dx += 10) for (let dz = -pr; dz <= pr; dz += 10) {
            if (dx * dx + dz * dz > pr * pr) continue;
            const x = px + dx, z = pz + dz;
            if (goodGround(x, z)) cands.push([x, z, riverDistance(x, z)]);
          }
        }
        cands.sort((a, b) => a[2] - b[2]);
        return cands.find(c => ok(c[0], c[1])) || null;
      }
      const [ax, az, ar] = entry;
      for (let tries = 0; tries < 80; tries++) {
        const a = R() * Math.PI * 2, d = ar * Math.sqrt(R());
        const x = ax + Math.cos(a) * d, z = az + Math.sin(a) * d;
        if (ok(x, z)) return [x, z];
      }
      return null;
    }
    const addHerd = (kind, k, x, z, tarnMin) => {
      const n = k.n[0] + Math.floor(R() * (k.n[1] - k.n[0] + 1));
      const members = Array(n).fill(kind);
      const calfRoll = R() < .58;   // still drawn for every herd, so no later herd place or size moves
      // 2026-11-22, owner: "we're missing baby elephant". Calves used to join only 58% of herds, so a herd of adults was common.
      // Now every elephant herd has one calf, two when it has 4 or more adults (no extra random draw).
      // 2026-11-22, owner: "Add the giraffe, adult and baby": the same for giraffes, every giraffe herd has a calf too.
      if (kind.startsWith('elephant_') || kind.startsWith('giraffe_')) { includeCalf(kind, members); if (n >= 4) includeCalf(kind, members); }
      else if (kind === 'hippo_a' || kind === 'rhino_rebuilt') members.push(kind === 'hippo_a' ? 'hippo_calf' : 'rhino_calf');   // 2026-11-25, owner 'Place new animals': every herd of these has one baby (no extra random draw)
      else if (calfRoll) includeCalf(kind, members);
      const home = new THREE.Vector2(x, z);
      herds.push({ kind, members, home, centre: home.clone(), goal: home.clone(), goalT: 0, animals: null, seed: Math.floor(R() * 1e9), tarnMin });
    };
    for (const [kind, k] of Object.entries(KINDS)) {
      const count = phone ? Math.ceil(k.herds / 2) : k.herds;
      const plan = isSavanna2 ? SAVANNA2_PLAN[kind] : null;
      for (let i = 0; i < count; i++) {
        const entry = plan && plan.length ? plan[i % plan.length] : null;
        const spot = entry ? plannedSpot(kind, entry) : null;
        if (spot) {
          addHerd(kind, k, spot[0], spot[1], BANK);
          const roam = entry === 'river' ? 30 : Array.isArray(entry) ? entry[3] : 0;   // ready-scene herds stay near home (see SAVANNA2_PLAN)
          if (roam) herds[herds.length - 1].roam = roam;
          if (spot.wade) {   // 2026-11-22, owner: River pool hippos stood on dry grass. Spread the herd inside the water, at least 6 m apart.
            const h = herds[herds.length - 1], rw = rng(seed * 31337 + herds.length), { test, reach } = spot.wade, pts = [];
            for (let t = 0; t < h.members.length * 120 && pts.length < h.members.length; t++) {
              const a = rw() * Math.PI * 2, d = reach * Math.sqrt(rw()), x = spot[0] + Math.cos(a) * d, z = spot[1] + Math.sin(a) * d;
              if (test(x, z) && !pts.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 36)) pts.push([x, z]);
            }
            if (!pts.length) pts.push([spot[0], spot[1]]);
            h.members.length = Math.min(h.members.length, pts.length);   // a short stretch of water holds fewer hippos
            const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
            h.home.set(mx, mz); h.centre.copy(h.home); h.goal.copy(h.home);
            h.formation = pts.map(p => new THREE.Vector2(p[0] - mx, p[1] - mz));
            h.yaw = rw() * Math.PI * 2; h.yawJitter = 2.2; h.initialState = 'idle';
            h.wade = { test, reach: reach + 4 };
          }
          continue;
        }
        // old random search (all other terrains, and any Savanna 2 herd whose planned place has no good ground)
        for (let tries = 0; tries < 80; tries++) {
          const x = (R() - 0.5) * 6400, z = (R() - 0.5) * 5600;
          if (!goodGround(x, z) || herds.some(h => h.home.distanceToSquared(homeTest.set(x, z)) < 210 ** 2)) continue;
          addHerd(kind, k, x, z);
          break;
        }
      }
    }
    if (isSavanna2) addFlamingoFlocks();
    if (isSavanna2) addLionPrides();
    if (isSavanna2) addStartElephants();
    if (isSavanna2) addNewAnimals();
  }

  // 2026-11-25, owner 'Place new animals': gazelles, leopards, alligators and the big lion, added after everything else
  // with their own random numbers, so no other herd moves. Each group asks for a spot (NEW_ANIMALS) and takes the nearest
  // good ground that keeps clear of the other herds and the houses. The baby hippo and baby rhino join their herds (addHerd).
  function addNewAnimals() {
    const L = landRef, ra = rng(seed * 2750159 + 3);
    const slope = (x, z) => { const M = L.macro, h = M.getBroadElevation(x, z); return Math.hypot(M.getBroadElevation(x + 3, z) - h, M.getBroadElevation(x, z + 3) - h) / 3; };
    const dry = (x, z) => { const w = L.waterAt(x, z); return !(Number.isFinite(w) && w > groundAt(x, z) - .05); };
    // alligators lie on the bank: dry, flat enough, open, close to the water (waterhole bank or 8 to 30 m from the river)
    const bank = water => (x, z) => L.cover(x, z) === 0 && dry(x, z) && slope(x, z) < .45
      && (water === 'tarn' ? tarnDistance(x, z) < 1.25 : riverDistance(x, z) > 8 && riverDistance(x, z) < 30);
    const clear = (x, z, gap) => !herds.some(h => h.home.distanceToSquared(homeTest.set(x, z)) < gap ** 2)
      && !SAVANNA2_SETTLEMENTS.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 120);
    function near(cx, cz, test, gap) {   // the good spot nearest to (cx, cz), searched outwards in 10 m rings up to 400 m
      for (let r = 0; r <= 400; r += 10) for (let a = 0, n = Math.max(1, Math.round(r / 5)); a < n; a++) {
        const x = cx + Math.cos(a / n * Math.PI * 2) * r, z = cz + Math.sin(a / n * Math.PI * 2) * r;
        if (test(x, z) && clear(x, z, gap)) return [x, z];
      }
      return null;
    }
    for (const g of NEW_ANIMALS) {
      if (phone && g.pc) continue;
      const test = g.water ? bank(g.water) : (x, z) => goodGround(x, z, BANK);
      const at = near(g.at[0], g.at[1], test, g.gap ?? 120);
      if (!at) { console.warn('savanna-animals: no ground for', g.kind, 'near', g.at); continue; }
      const n = g.n[0] + Math.floor(ra() * (g.n[1] - g.n[0] + 1)), home = new THREE.Vector2(at[0], at[1]);
      const h = { kind: g.kind, members: Array(n).fill(g.kind), home, centre: home.clone(), goal: home.clone(), goalT: 0,
        animals: null, seed: Math.floor(ra() * 1e9), tarnMin: BANK, roam: g.roam };
      if (g.rest) Object.assign(h, { rest: g.rest, initialState: 'idle' });
      if (g.water) {   // alligators never wander off the bank: they shuffle a few metres along it
        h.wade = { test, reach: 6 };
        const pts = [];
        for (let t = 0; t < 200 && pts.length < n; t++) {
          const a = ra() * Math.PI * 2, d = 6 * Math.sqrt(ra()), x = at[0] + Math.cos(a) * d, z = at[1] + Math.sin(a) * d;
          if (test(x, z) && !pts.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 9)) pts.push([x, z]);
        }
        if (!pts.length) pts.push(at);
        h.members.length = pts.length;
        h.formation = pts.map(p => new THREE.Vector2(p[0] - at[0], p[1] - at[1]));
        h.yaw = ra() * Math.PI * 2; h.yawJitter = 2.2; h.initialState = 'idle';
      }
      herds.push(h);
    }
  }

  // 2026-11-22, owner circled "Start (home acacia)" in the Places menu: "Here I want 1 baby and 1 adult", then "find the
  // Target image": the target picture (reference/savanna-painted/ref-6.png) has a grey elephant standing just right of the
  // home acacia and a little nearer than it. So: one adult elephant and one calf placed by hand there (the tree stands at
  // about -32, -71; this spot is about 60 m into the opening view and 26 m to its right). The pair stays within a few
  // metres (roam), the calf beside the adult (the calf rules below). Own random numbers, added after everything else, so
  // no other herd moves. (First tried as giraffes at -45, -77: a misreading, taken out.)
  // 3rd pass, same day: the owner then sent the target picture he meant (reference/savanna-painted/ref-7-giraffes.jpg): a
  // tall giraffe with its calf standing in the open grass LEFT of the acacia and much nearer than it, the giraffe taller in
  // the frame than the tree. So the pair is giraffes after all, about 22 m into the opening view and a little left of its
  // middle; the elephant pair tried in between (ref-6 has an elephant) is taken out. The function keeps its name.
  function addStartElephants() {
    // owner, same day: "closer to cam, further from tree", then pointed at E:\Z Current Projects\Savanna\Savanna Contemplation
    // as the reference: there a giraffe and calf stand side-on in the open, well left of the acacia, the calf 60 % of the adult
    // (owner's own screenshot, same day: at -6, -3 the giraffe stood almost under the real opening camera, only its head in the
    // bottom of the frame. The opening camera is at about 0, 0, not at the Places entry's 8, 8 I measured from.)
    // FINAL for now: the owner sent the picture again, 'must match'. The real opening camera is 1.5 m high at 0, 0 with a 42
    // degree lens (savanna-painted.js placeSavanna2Opening). In the picture the adult fills about half the frame's height in
    // its left third: that is about 13.5 m off and 3 m left of the view's middle, side-on, facing the acacia, the calf at
    // its legs on the far side.
    const START_PAIR = [-12, -7];   // where the adult stands (x, z)
    const rg = rng(seed * 15485863 + 5), home = new THREE.Vector2(START_PAIR[0], START_PAIR[1]);
    herds.push({ kind: 'giraffe_motions', members: ['giraffe_motions', 'giraffe_calf'], home, centre: home.clone(), goal: home.clone(), goalT: 0,
      animals: null, seed: Math.floor(rg() * 1e9), tarnMin: BANK, formation: [new THREE.Vector2(0, 0), new THREE.Vector2(0.2, -2.6)],
      // yaw 0.785: side-on to the opening camera, head towards the acacia (5.5 faced the camera, 2.2 faced away).
      // rest 2.5: they stand tall and still like the picture, stepping at most 2.5 m, never grazing (without it the adult
      // walked up to the camera and put its head down to graze, so only its head showed at the bottom of the frame).
      // (seen in the game: 0.785 faces the camera; -0.785 is side-on with the head towards the acacia)
      // (and -0.785 is side-on with the head pointing AWAY from the acacia; 2.356 points it at the acacia, as in the picture)
      yaw: 2.356, yawJitter: 0, initialState: 'idle', roam: 1.5, rest: 2.5 });
  }

  // 2026-11-22, owner: "Yes, add lions". Two resting prides placed by hand (PRIDE_SPOTS), after everything else and with their own
  // random numbers, so no other herd moves. They mostly lie about: herd.rest is how far (m) an adult may step from the pride's
  // middle, and the stream loop gives them long idle times and no 'eat'. No cubs: lion_baby has no walk clip and would slide.
  function addLionPrides() {
    const rl = rng(seed * 130363 + 11);
    for (const [x, z, n] of PRIDE_SPOTS) {
      const home = new THREE.Vector2(x, z), a0 = rl() * Math.PI * 2;
      const formation = Array.from({ length: n }, (_, i) => {
        const a = a0 + i / n * Math.PI * 2 + (rl() - .5) * .8, d = 3.5 + 2.5 * rl();   // 3.5 to 6 m from the middle
        return new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d);
      });
      herds.push({ kind: 'lion_walk', members: Array(n).fill('lion_walk'), home, centre: home.clone(), goal: home.clone(), goalT: 0,
        animals: null, seed: Math.floor(rl() * 1e9), tarnMin: BANK, formation, yaw: rl() * Math.PI * 2, yawJitter: 2.2, initialState: 'idle',
        roam: 5, rest: 9 });
    }
  }

  // Savanna 2 only: flamingo flocks standing and wading in the shallows (owner 2026-11-21: "add the flamingos").
  // They use their own random numbers (rs), so no other herd moves. Each flock has a wade test: its birds only ever pick
  // spots where the water over the bed is ankle to knee deep for a 1.36 m bird (0.03 to 0.38 m) or on the dry rim.
  function addFlamingoFlocks() {
    const L = landRef, rs = rng(seed * 104729 + 7), k = KINDS.flamingo;
    const depthAt = (x, z) => { const w = L.waterAt(x, z); return (Number.isFinite(w) ? w : 0) - groundAt(x, z); };   // the open sea is the flat sheet at 0 m
    const holeTest = (x, z) => {   // waterhole: 0 to 6.5 m inside the shore, plus a thin dry rim
      const e = tarnEdge(x, z);
      if (e < -6.5 || e > 1.5) return false;
      const w = L.waterAt(x, z);
      if (!Number.isFinite(w)) return true;
      const d = w - groundAt(x, z);
      return d >= .03 && d <= .38;
    };
    const mouthTest = (x, z) => { const d = depthAt(x, z); return d >= -.4 && d <= .38 && L.cover(x, z) === 0; };
    const count = n => phone ? Math.ceil(n / 2) : n;
    // n birds spaced at least 1.8 m apart inside the test, within reach of (cx, cz); null when the shallows are too small
    function formation(n, test, cx, cz, reach) {
      const pts = [];
      for (let t = 0; t < n * 80 && pts.length < n; t++) {
        const a = rs() * Math.PI * 2, d = reach * Math.sqrt(rs()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (test(x, z) && !pts.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 3.24)) pts.push([x, z]);
      }
      if (pts.length < Math.ceil(n * .6)) return null;
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      return { mx, mz, offsets: pts.map(p => new THREE.Vector2(p[0] - mx, p[1] - mz)) };
    }
    const hippos = herds.filter(h => h.kind.startsWith('hippo'));
    const flocks = [];
    function add(n, test, cx, cz, reach) {
      const f = formation(n, test, cx, cz, reach);
      if (!f) return null;
      const home = new THREE.Vector2(f.mx, f.mz);
      herds.push({ kind: 'flamingo', members: Array(f.offsets.length).fill('flamingo'), home, centre: home.clone(), goal: home.clone(), goalT: 0,
        animals: null, seed: Math.floor(rs() * 1e9), formation: f.offsets, yaw: rs() * Math.PI * 2, yawJitter: 2.2, initialState: 'idle',
        wade: { test, reach: reach + 4 } });
      flocks.push(home);
      return home;
    }
    // waterhole bank: first point walking out from the middle of the water that is 2.5 m inside the shore, at angle a
    const bankPoint = a => {
      for (let r = 0; r < 200; r++) {
        const x = TARN.at[0] + Math.cos(a) * r, z = TARN.at[1] + Math.sin(a) * r;
        if (tarnEdge(x, z) >= -2.5) return [x, z];
      }
      return null;
    };
    // the stretch of bank furthest from the hippos (and from earlier flocks); 3.86 rad is the shelf the Flamingo shallows view uses
    function bestBank(n) {
      let best = null, score = -1;
      for (let i = 0; i < 16; i++) {
        const a = 3.86 + i * Math.PI / 8, p = bankPoint(a);
        if (!p) continue;
        const near = Math.min(80, ...hippos.map(h => Math.hypot(h.home.x - p[0], h.home.y - p[1])), ...flocks.map(f => Math.hypot(f.x - p[0], f.y - p[1]) * 1.5));
        if (near > score && formation(n, holeTest, p[0], p[1], 18)) { score = near; best = p; }
      }
      return best;
    }
    const n1 = count(10 + Math.floor(rs() * 7)), n2 = count(8 + Math.floor(rs() * 5)), n3 = count(5 + Math.floor(rs() * 3));
    const b1 = bestBank(n1);
    if (b1) add(n1, holeTest, b1[0], b1[1], 18);   // about 36 m of bank
    const b3 = bestBank(n3);
    if (b3) add(n3, holeTest, b3[0], b3[1], 8);
    // River mouth: the busiest patch of shallows within 120 m of where the river reaches the sea. Measured 2026-11-21:
    // the old search centre (1930, 3070) is 15 m up the river, which there is a 2 m deep channel with steep banks, and
    // the sea shore (about (1995, 3265)) lay just outside its 200 m reach, so no flock was made. The only ankle-deep
    // water is the gently sloping sea beach either side of the mouth (sea at 0 m, a band about 6 m wide).
    // Made after the waterhole flocks, so their places stay exactly as before.
    const wet = [];
    for (let dx = -120; dx <= 120; dx += 4) for (let dz = -120; dz <= 120; dz += 4) {
      if (dx * dx + dz * dz > 120 * 120) continue;
      const x = MOUTH[0] + dx, z = MOUTH[1] + dz;
      if (mouthTest(x, z) && depthAt(x, z) > .03) wet.push([x, z]);
    }
    let mouth = null, most = 7;
    for (const p of wet) {
      let c = 0;
      for (const q of wet) if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 196) c++;
      if (c > most) { most = c; mouth = p; }
    }
    if (mouth) add(n2, mouthTest, mouth[0], mouth[1], 14);
  }

  // one model, measured once: scale to its real size, turned to face +Z (its head's side), feet on the ground
  function loadModel(kind) {
    const asset = KINDS[kind].asset || kind;
    if (!assets.has(asset)) assets.set(asset, loader.loadAsync(DIR + asset + '.glb').catch(error => {
      console.error('savanna animal', asset, error);
      assets.delete(asset);
      return null;
    }));
    if (!models.has(kind)) models.set(kind, assets.get(asset).then(g => {
      if (!g) { models.delete(kind); return null; }
      const model = measureAnimal({ scene: SkeletonUtils.clone(g.scene), animations: g.animations }, kind);
      model.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
      if (PAINTED_SAVANNA) paintAnimal(model.root, KINDS[kind].paint || asset);   // 2026-11-22: lion_walk wears lion_b's colours
      return model;
    }));
    return models.get(kind);
  }

  async function build(herd) {
    const list = herd.animals = [];
    const r = rng(herd.seed);
    const models = await Promise.all(herd.members.map(loadModel));
    if (herd.animals !== list) return;
    for (const [i, kind] of herd.members.entries()) {
      const m = models[i];
      if (!m) continue;
      const { body, inner } = cloneAnimal(m);
      if (PAINTED_SAVANNA && /^(giraffe|zebra)/.test(kind)) varyCoat(inner, r);   // 2026-12-03, owner: every giraffe its own spots, then 'zebra, if you could vary the coats'
      let off = herd.formation?.[i];
      if (!off) {
        const a = Math.PI * 2 * r(), d = 6 + 18 * r();
        off = new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d);
        // 2026-11-22: an elephant calf starts 3 to 5 m from an adult (the first adult built), not anywhere in the herd
        const mom = kind.endsWith('_calf') ? list.find(x => !x.kind.endsWith('_calf')) : null;   // giraffe calves too (2026-11-22)
        if (mom) off = new THREE.Vector2(mom.off.x + Math.cos(a) * (3 + d / 12), mom.off.y + Math.sin(a) * (3 + d / 12));
      }
      body.position.set(herd.centre.x + off.x, 0, herd.centre.y + off.y);
      body.position.y = groundAt(body.position.x, body.position.z);
      body.rotation.y = herd.formation ? herd.yaw + (herd.yawJitter ? herd.yawJitter * (r() - .5) : 0) : Math.PI * 2 * r();
      const mixer = new THREE.AnimationMixer(inner), acts = {};
      for (const [name, clip] of Object.entries(m.clips)) if (clip) acts[name] = mixer.clipAction(clip);
      if (m.restClip) acts.rest = mixer.clipAction(m.restClip);   // walk-only animals stand on this, feet down
      const animal = { kind, body, mixer, acts, m, state: 'idle', wait: r() * 6,
        off: off.clone(), now: null, acc: 0, far: false, speed: KINDS[kind].speed * (0.65 + 0.3 * r()) * .7, r };   // cozy: about 30% slower, wider spread so a herd never keeps one pace
      animal.state = herd.initialState ?? (herd.formation || m.single ? 'walk' : 'idle');
      if (herd.rest) animal.wait = 40 + 100 * r();   // 2026-11-22: lions rest 40 to 140 s before the first step
      play(animal, animal.state);
      if (animal.now) animal.now.time = animal.now.getClip().duration * ((.31 * i + .14 * r()) % 1);
      mixer.update(0);
      group.add(body); list.push(animal);
    }
  }
  function drop(herd) {
    if (herd.animals) for (const a of herd.animals) { a.mixer.stopAllAction(); group.remove(a.body); }
    herd.animals = null;
  }
  function play(a, name, speed = a.speed) {
    // 2026-12-03 (Gemini notes): animals with no eat clip froze mid-step on the walk clip when told to eat: they stand instead
    const act = a.acts[name] || (name === 'eat' && a.acts.idle) || (name !== 'walk' && a.acts.rest) || a.acts.walk;
    if (!act) return;
    if (a.now !== act) {
      act.reset().play();
      if (a.now) { act.fadeIn(.28); a.now.fadeOut(.28); }
      act.time = act === a.acts.rest ? a.m.restTime : name.startsWith('x:') ? 0 : act.getClip().duration * a.r() * .8;
      a.now = act;
    }
    a.gait ??= .9 + .2 * a.r();   // own tempo per animal (owner 2026-11-18: no mirrored movements): breathing and head never beat together
    // Walking legs follow the animal's own ground speed exactly (its speed already differs per animal), so feet don't slide.
    act.timeScale = act === a.acts.rest ? 0 : act === a.acts.walk
      ? name === 'walk' ? walkRate(a.m, a.kind, speed) : 0
      : (.85 + a.speed * .13) * a.gait * (KINDS[a.kind]?.calm ?? 1);   // calm: slower standing / eating clips for the kinds that set it (giraffes, 2026-11-22)
  }

  // The calm extra moves (savanna-animal-model.js extras): one step of the list at a time, then back to standing or eating.
  function nextExtra(a) {
    const step = a.seq?.shift();
    if (!step) { a.seq = null; a.extraT = 0; play(a, a.state); return; }
    const back = step.startsWith('-'), loop = step.endsWith('*'), name = 'x:' + step.replace(/^-|\*$/g, '');
    if (a.now && a.now === a.acts[name]) a.now.reset();   // same clip twice in a row (leopard lies down, then gets up): restart it, a finished clip stays paused
    play(a, name);
    const act = a.now, dur = act.getClip().duration;
    act.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); act.clampWhenFinished = !loop;
    if (back) { act.time = dur; act.timeScale = -act.timeScale; }
    a.extraT = loop ? 20 + 20 * a.r() : Math.max(.3, dur / Math.abs(act.timeScale || 1) - .05);
  }

  // Keep animals from walking through each other (owner 2026-11-20: two zebras merged into one). Each animal has a
  // body radius from its measured length; overlapping pairs are eased apart sideways. Staged groups and scenes
  // recompute positions from their route every frame, so they carry the push as a slowly fading offset (a.sep);
  // free-roaming herds keep their positions, so they are moved directly.
  function separate(list, dt, routed) {
    if (!list || list.length < 2) return;
    for (const a of list) {
      a.sep ??= new THREE.Vector2();
      if (routed) { a.body.position.x += a.sep.x; a.body.position.z += a.sep.y; }
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (!a.body.visible || !b.body.visible) continue;
      const pa = a.body.position, pb = b.body.position;
      let dx = pb.x - pa.x, dz = pb.z - pa.z, d = Math.hypot(dx, dz);
      if (d < 1e-3) { dx = Math.cos(i * 2.4 + j); dz = Math.sin(i * 2.4 + j); d = 1e-3; }
      const ux = dx / d, uz = dz / d, need = roomNeeded(a, b, ux, uz);
      if (d >= need) continue;
      const push = Math.min(need - d, 3 * dt) * .5;
      for (const [o, s] of [[a, -1], [b, 1]]) {
        if (routed) o.sep.set(o.sep.x + ux * push * s, o.sep.y + uz * push * s);
        o.body.position.x += ux * push * s; o.body.position.z += uz * push * s;
      }
    }
    for (const a of list) {
      if (routed) a.sep.multiplyScalar(Math.max(0, 1 - dt * .15));   // drift back onto the route slowly once clear
      a.body.position.y = groundAt(a.body.position.x, a.body.position.z);
    }
  }

  const tmp = new THREE.Vector2(), homeTest = new THREE.Vector2();
  const pass = createWildlifePass({ groundAt, goodGround, build, drop, play, rng, seed });
  const featured = createWildlifeScenes({ group, getLand, groundAt, build, drop, play });
  const encounter = () => featured.herd ?? pass.herd;
  let frame = 0, currentMode, lastCam = null;
  // Ready scenes (owner 2026-11-21): on Savanna 2 the planned herds and flamingo flocks now stream in every viewing
  // mode, not only Explore, so a place picked from the Places menu has its animals there in Cozy and Locked too.
  // The Cozy/Locked extras stay: a staged wildlife scene wins its spot (planned animals within STAGE_CLEAR m of its
  // animals are hidden while it runs), and the camera-aware passing family only starts when no planned herd is near.
  const STAGE_CLEAR = 30, PASS_CLEAR = 130;
  function update(camera, dt, mode = 'fast', shot = 'plain', waterVisible = true) {
    if (getLand() !== landRef) generate();
    if (!isSavanna2) mode = 'fast';
    if (mode !== currentMode) {
      if (mode === 'fast') { pass.reset(); featured.reset(); }
      currentMode = mode;
    }
    lastCam = camera.position;
    if (mode !== 'fast') {
      const herdNear = herds.some(h => h.animals?.length && Math.hypot(h.centre.x - camera.position.x, h.centre.y - camera.position.z) < PASS_CLEAR);
      if (!visible) {
        if (pass.herd) pass.reset();
        featured.reset();
      } else if (shot === 'plain') {
        featured.reset();
        if (pass.herd || !herdNear) pass.update(camera, dt);
      } else {
        if (pass.herd) pass.reset();
        featured.update(camera, dt, shot, waterVisible);
      }
      separate(encounter()?.animals, dt, true);
      const staged = featured.herd?.animals?.map(a => a.body.position) ?? [];
      const planned = streamHerds(camera, dt, p => staged.some(s => (s.x - p.x) ** 2 + (s.z - p.z) ** 2 < STAGE_CLEAR ** 2));
      globalThis.__grassMovers = (encounter()?.animals ?? []).slice(0, 6).map(a => ({   // up to 6: every animal of a staged scene pushes the grass (owner 2026-11-18)
        id: a, x: a.body.position.x, z: a.body.position.z, r: a.m.length * .35,
        len: a.m.length, yaw: a.body.rotation.y,   // for the cheap shadow on the grass (savanna-grass.js)
      })).concat(planned).slice(0, 6);
      return;
    }
    globalThis.__grassMovers = streamHerds(camera, dt, null).slice(0, 6);
  }
  // the planned / seeded herds near the camera: build, drift, animate. hidden(p): true where a staged scene owns the spot.
  // Returns the grass movers near the camera, nearest first.
  function streamHerds(camera, dt, hidden) {
    frame++;
    const cx = camera.position.x, cz = camera.position.z, movers = [];
    for (const h of herds) {
      const dist = Math.hypot(h.home.x - cx, h.home.y - cz);
      if (!visible || dist > DROP_R) { if (h.animals) drop(h); continue; }
      if (!h.animals) { if (dist < BUILD_R) build(h); continue; }
      // the herd drifts round its home ground
      h.goalT -= dt;
      if (h.goalT <= 0) {
        h.goalT = h.roam ? 14 + 16 * Math.random() : 30 + 40 * Math.random();   // the start view's herds move on sooner
        if (h.wade) { h.goalT = 25 + 25 * Math.random(); const a = Math.random() * Math.PI * 2, d = Math.random() * 3; h.goal.set(h.home.x + Math.cos(a) * d, h.home.y + Math.sin(a) * d); }   // flamingos stay on their patch of shallows
        else for (let t = 0; t < 8; t++) { const a = Math.random() * Math.PI * 2, d = Math.random() * (h.roam || HOME_R); tmp.set(h.home.x + Math.cos(a) * d, h.home.y + Math.sin(a) * d); if (goodGround(tmp.x, tmp.y, h.tarnMin)) { h.goal.copy(tmp); break; } }
      }
      const step = Math.min(1, dt * 0.08);
      h.centre.lerp(h.goal, step * 0.25);
      for (const a of h.animals) {
        const far = Math.hypot(a.body.position.x - cx, a.body.position.z - cz) > FULL_R;
        const p = a.body.position, tx = h.centre.x + a.off.x, tz = h.centre.y + a.off.y, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        // now and then a standing animal does one of its calm extra moves; long ones (lists: sleeping, drinking) are
        // rarer by day than at night
        if (a.state !== 'walk' && a.m.extras?.length) {
          if (a.seq) { if ((a.extraT -= dt) <= 0) nextExtra(a); }
          else if ((a.extraWait = (a.extraWait ?? 3 + 12 * a.r()) - dt) <= 0) {
            a.extraWait = 8 + 18 * a.r();
            const long = a.m.extras.filter((s) => s.length > 1), short = a.m.extras.filter((s) => s.length === 1);
            const night = PAINTED_SURFACE_PHASE.value > 1.5;
            const from = long.length && (!short.length || a.r() < (night ? .6 : .12)) ? long : short;
            a.seq = [...from[Math.floor(a.r() * from.length)]];
            nextExtra(a);
          }
        }
        if (a.seq) { /* stays put until the move is over */ }
        else if (a.state === 'walk' || a.m.single) {
          // The herd centre keeps drifting, so the exact spot is hard to reach; the longer an animal has walked, the
          // closer is close enough to stop and graze (Gemini review 2026-11-21: Explore zebras walked for 40 s non-stop).
          a.walkT = (a.walkT || 0) + dt;
          if (d < 1.5 + Math.min(4, a.walkT * .25) && !a.m.single) { a.state = a.r() < 0.5 && a.kind !== 'flamingo' && !h.rest ? 'eat' : 'idle'; a.wait = h.rest ? 60 + 120 * a.r() : (a.kind === 'flamingo' ? 18 : 8) + 22 * a.r(); a.walkT = 0; play(a, a.state); }   // 2026-11-22: resting lions never 'eat' and lie about 60 to 180 s
          else if (d > (a.now && a.now === a.acts.rest ? 1 : 0.3)) {   // a resting walk-only animal waits for a real gap before stepping again
            const want = Math.atan2(dx, dz); let turn = want - a.body.rotation.y;
            turn = Math.atan2(Math.sin(turn), Math.cos(turn));
            // walks round in a curve instead of spinning on the spot (owner 2026-12-02: 'zebra rotate on its axis to turn
            // around'): it keeps stepping, and turns no tighter than about 0.7 of its length (tighter only close to the spot,
            // so it can still reach it). Flamingos turn as before, so they stay in their shallows.
            const speed = Math.min(a.speed, d * 1.6) * Math.max(h.wade ? .2 : .65, Math.cos(turn));
            const rate = h.wade ? 1.2 : Math.min(1.2, speed / Math.max(.2, Math.min(a.m.length * .7, d * .45)));
            a.body.rotation.y += Math.max(-rate * dt, Math.min(rate * dt, turn));
            play(a, 'walk', speed);
            p.x += Math.sin(a.body.rotation.y) * speed * dt;
            p.z += Math.cos(a.body.rotation.y) * speed * dt;
            p.y = groundAt(p.x, p.z);
          } else if (a.m.single) {
            play(a, 'idle');
          }
        } else if (h.wade) {
          // a flamingo takes a few slow steps to another spot inside the shallows (the flock's wade test), else keeps standing
          a.wait -= dt;
          if (a.wait <= 0) {
            a.wait = 6 + 10 * a.r();
            for (let t = 0; t < 6; t++) {
              const ang = a.r() * Math.PI * 2, st = 1.5 + 3 * a.r();
              let ox = p.x - h.centre.x + Math.cos(ang) * st, oz = p.z - h.centre.y + Math.sin(ang) * st;
              const len = Math.hypot(ox, oz);
              if (len > h.wade.reach) { ox *= h.wade.reach / len; oz *= h.wade.reach / len; }
              if (h.wade.test(h.centre.x + ox, h.centre.y + oz)) { a.off.set(ox, oz); a.state = 'walk'; play(a, 'walk'); break; }
            }
          }
        } else {
          a.wait -= dt;
          if (a.wait <= 0 || d > 12) {
            // Grazers move on a few steps at a time (Gemini review 2026-11-21: a new spot anywhere in the herd meant a
            // 20-40 m walk at cozy pace, so the herd seemed to walk non-stop). If the herd has drifted away, close up.
            const ang = a.r() * Math.PI * 2, st = 2 + 5 * a.r();
            let ox = p.x - h.centre.x + Math.cos(ang) * st, oz = p.z - h.centre.y + Math.sin(ang) * st;
            const len = Math.hypot(ox, oz), max = d > 12 ? 10 : (h.rest || 23);   // 2026-11-22: resting lions stay within h.rest m of the pride's middle
            if (len > max) { ox *= max / len; oz *= max / len; }
            if (a.kind.endsWith('_calf')) {   // 2026-11-22: a calf (elephant or giraffe) grazes 3 to 6 m from an adult, so it stays close to the herd's adults
              const mom = h.animals.find(x => !x.kind.endsWith('_calf'));
              if (mom) { const cang = a.r() * Math.PI * 2, cd = 3 + 3 * a.r(); ox = mom.body.position.x - h.centre.x + Math.cos(cang) * cd; oz = mom.body.position.z - h.centre.y + Math.sin(cang) * cd; }
            }
            a.off.set(ox, oz);
            a.state = 'walk'; play(a, 'walk');
          }
        }
        // animation: every frame near the camera, a quarter of the frames farther out
        a.acc += dt;
        // head turns: less while walking, none while eating or in a calm move (lying, drinking)
        if (!far || (frame & 3) === 0) { stepLook(a.look ??= makeLook(a.body, a.kind), a.mixer, a.acc, a.seq || a.state === 'eat' ? 0 : a.state === 'walk' ? .35 : 1, undefined, !a.seq && a.state === 'eat' ? KINDS[a.kind]?.eatDip ?? 0 : 0); a.acc = 0; }
        if (far !== a.far) { a.far = far; a.body.traverse((o) => { if (o.isMesh) o.castShadow = !far; }); }
        a.body.visible = !hidden?.(p);
        const pd = Math.hypot(p.x - cx, p.z - cz);
        if (pd < PUSH_R && a.body.visible) movers.push({ id: a, x: p.x, z: p.z, r: a.m.length * 0.35, d: pd, len: a.m.length, yaw: a.body.rotation.y });
      }
      separate(h.animals, dt, false);
    }
    movers.sort((a, b) => a.d - b.d);
    return movers;
  }
  // Places menu (Savanna 2): herds whose home is within r m of (x, z) gather back at their home, so a picked place shows
  // its planned herd where the view was framed (a herd otherwise drifts up to HOME_R from home over time).
  function gather(x, z, r = 260) {
    for (const h of herds) {
      if (Math.hypot(h.home.x - x, h.home.y - z) > r || h.centre.distanceTo(h.home) < 40) continue;   // a herd still at home is left alone (no pop)
      drop(h);
      h.centre.copy(h.home); h.goal.copy(h.home); h.goalT = 30 + 20 * Math.random();
    }
  }

  return {
    group, herds, update, gather,
    get encounter() { return encounter(); },
    // Cozy / Locked: the staged or passing family, plus planned herds within 200 m (farther ones would keep the day sound
    // turned down the whole time, savanna-audio.js)
    get audibleHerds() {
      const active = encounter();
      if (currentMode === 'fast') return herds;
      const near = lastCam ? herds.filter(h => h.animals?.length && Math.hypot(h.centre.x - lastCam.x, h.centre.y - lastCam.z) < 200) : [];
      return active ? [active, ...near] : near;
    },
    setVisible(v) { visible = v; group.visible = v; if (!v) globalThis.__grassMovers = []; },
    stats() { let n = 0; for (const h of herds) if (h.animals) n += h.animals.length; return { herds: herds.length, scheduledAnimals: herds.reduce((sum,h) => sum + h.members.length, 0), animals: n + (encounter()?.animals?.length || 0), encounter: encounter()?.kind ?? null }; },
  };
}
