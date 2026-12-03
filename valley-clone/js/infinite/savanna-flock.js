// A small flock follows a world-space circuit. The local motion retains the alignment,
// separation and rolling waves from the owner's murmuration demo.
// Switches: &flock=0 off, &flockn=N bird count. Savanna audio reads the flock's info.
import * as THREE from 'three';
import { SAVANNA2_START_ANGLE } from './savanna2-land.js';

// ---- the murmuration sim (same numbers as the demo) ----------------------------------------------------------
const CELL = 4, GX = 40, GY = 20, GZ = 30, GXY = GX * GY, GN = GX * GY * GZ;
const GOX = -GX * CELL / 2, GOY = -8, GOZ = -GZ * CELL / 2;
const K_ALIGN = 1.4, K_COHESION = .7, K_SEPARATE = .18, K_WANDER = 1;
const K_PRESSURE = .002, DENSE_COUNT = 150;
const FCELL = 1.5, FGX = Math.ceil((GX + 1) * CELL / FCELL) + 3, FGY = Math.ceil((GY + 1) * CELL / FCELL) + 3, FGZ = Math.ceil((GZ + 1) * CELL / FCELL) + 3;
const FGXY = FGX * FGY;
const K_SPREAD = 15, SPREAD_MAX = 8;
const WAVES = [
  { length: 38, speed: 5, turn: .021, angle: 0, tilt: .25, swell: .23 },
  { length: 52, speed: 6.5, turn: -.016, angle: 2.2, tilt: -.2, swell: .17 },
  { length: 30, speed: 4, turn: .027, angle: 4.1, tilt: .35, swell: .29 },
];
const K_WAVE = 8, WAVE_SWELL = .6, WAVE_DEPTH = .8, WAVE_COUNT = WAVES.length;
const WAVE_STEPS = 4096, WAVE_TO_STEP = WAVE_STEPS / (2 * Math.PI), waveSine = new Float32Array(WAVE_STEPS);
for (let k = 0; k < WAVE_STEPS; ++k) waveSine[k] = Math.sin(k / WAVE_TO_STEP);
const K_ATTRACT = 26, ATTRACT_RADIUS = 8;
const K_FLOW = 1.2, FLOW_SPEED = 11, FLOW_SCALE = .07, FLOW_DRIFT = .15;
const SPEED_MIN = 8, SPEED_MAX = 13, SPEED_PANIC = 12;
const HAWK_RADIUS = 10, HAWK_BURST_RADIUS = 22, K_HAWK = 150;
const FAR_RADIUS = 60, FAR_SPEEDUP = .2;
const PANIC_DECAY = .94, PANIC_THRESHOLD = .12, PANIC_CATCH = .1, PANIC_REFRACTORY = 2, K_JINK = 6;
const MIN_WINGSPAN = .72, MAX_WINGSPAN = .9; // metres, for medium-sized savanna birds
const BIRD_FLAP_RATE = 24;
const FLOCK_SPREAD = .39, FLOCK_MID_HEIGHT = 30;
const ROUTE_SPEED = .11, ROUTE_DEPTH = 49, ROUTE_WIDTH = 46, ROUTE_LEAD = 10;
const FADE_START = 110, FADE_END = 155, RELOCATE_DISTANCE = 290;
const START_HEADING = SAVANNA2_START_ANGLE + .14;
const TAU = 2 * Math.PI;
const FLAP_STEPS = 256, flapTable = new Float32Array(FLAP_STEPS);
for (let k = 0; k < FLAP_STEPS; ++k) flapTable[k] = Math.cos(k / FLAP_STEPS * 2 * Math.PI);

function attractorPos(g, t) {
  return {
    x: 30 * Math.sin(t * .05 + g * 2.1) + 10 * Math.sin(t * .13 + g),
    y: 29 + 4 * Math.sin(t * .09 + g * 1.3),
    z: 18 * Math.sin(t * .07 + g * 3.7),
  };
}

// A small bird with swept, tapered wings, a faceted body, and a shallow tail fork.
// The wingtips reach ±0.5 across X and the beak points toward -Z.
function birdGeometry() {
  const positions = [
    0, 0, -.28,
    0, .066, -.045,
    -.07, 0, -.035,
    .07, 0, -.035,
    0, -.066, -.045,
    0, 0, .21,
    -.078, 0, .395,
    0, 0, .325,
    .078, 0, .395,
  ];
  const tint = [.68, .94, .83, .83, .94, .78, .59, .69, .59];
  const indices = [
    0, 1, 2, 0, 3, 1, 0, 4, 3, 0, 2, 4,
    5, 2, 1, 5, 1, 3, 5, 3, 4, 5, 4, 2,
    5, 6, 7, 5, 7, 8,
  ];
  const wing = [
    [.036, 0, -.10, .95],    // shoulder
    [.23, .09, -.13, 1],     // elbow, leading edge
    [.45, .27, -.04, .79],   // outer wing, leading edge
    [.5, .32, .036, .56],    // primary tip
    [.443, .27, .138, .62],  // outer wing, trailing edge
    [.236, .09, .174, .81],  // elbow, trailing edge
    [.037, 0, .108, .91],    // wing root, trailing edge
  ];
  const triangles = [0, 1, 6, 1, 5, 6, 1, 2, 5, 2, 3, 4, 2, 4, 5];
  for (const side of [-1, 1]) {
    const offset = tint.length;
    for (const [x, y, z, shade] of wing) {
      positions.push(x * side, y, z);
      tint.push(shade);
    }
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = triangles.slice(i, i + 3);
      indices.push(a + offset, (side < 0 ? c : b) + offset, (side < 0 ? b : c) + offset);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint.flatMap(shade => [shade, shade, shade]), 3));
  g.setIndex(indices);
  return g;
}

export function createSavannaFlock({ scene, getLand, phone = false }) {
  const params = new URLSearchParams(location.search);
  const N = Math.max(1, Math.min(20000, Math.floor(+params.get('flockn')) || (phone ? 36 : 54)));

  const bpx = new Float32Array(N), bpy = new Float32Array(N), bpz = new Float32Array(N);
  const bvx = new Float32Array(N), bvy = new Float32Array(N), bvz = new Float32Array(N);
  const bwingspan = new Float32Array(N), bphase = new Float32Array(N), bpanic = new Float32Array(N), bcool = new Float32Array(N);
  const bgroup = new Uint8Array(N), bcell = new Int32Array(N);
  const gridCount = new Float32Array(GN), gridPanic = new Float32Array(GN);
  const gridVX = new Float32Array(GN), gridVY = new Float32Array(GN), gridVZ = new Float32Array(GN);
  const gridPX = new Float32Array(GN), gridPY = new Float32Array(GN), gridPZ = new Float32Array(GN);
  const fineDensity = new Uint16Array(FGXY * FGZ);
  const cellAX = new Float32Array(GN), cellAY = new Float32Array(GN), cellAZ = new Float32Array(GN);
  const cellPanic = new Float32Array(GN), cellCohesion = new Float32Array(GN), cellSpread = new Float32Array(GN), cellFrame = new Int32Array(GN);
  const waveData = new Float64Array(WAVE_COUNT * 8);
  const usedCoarse = new Int32Array(N), usedFine = new Int32Array(N);
  let usedC = 0, usedF = 0;
  const flockCenter = { x: 0, y: 20, z: 0, radius: 0, panic: 0 };
  const hawk = { active: false, ex: 0, ey: 0, ez: 0, hx: 0, hy: 0, hz: 0, burst: 0, left: 0 };
  let simTime = 0, simFrame = 0, simSeed = 1;
  const simRandom = () => { simSeed ^= simSeed << 13; simSeed ^= simSeed >>> 17; simSeed ^= simSeed << 5; return (simSeed >>> 0) / 4294967296; };

  function spawnFlock(seed = 1) {
    let s = seed * 9301 + 49297;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; ++i) {
      const g = bgroup[i] = i & 1, a = attractorPos(g, simTime);
      const u = r() * 2 - 1, theta = r() * Math.PI * 2, rad = Math.cbrt(r()), ring = Math.sqrt(1 - u * u) * rad;
      bpx[i] = a.x + Math.cos(theta) * ring * 16; bpy[i] = a.y + u * rad * 6; bpz[i] = a.z + Math.sin(theta) * ring * 12;
      bvx[i] = 10 + (r() - .5) * 3; bvy[i] = (r() - .5) * 2; bvz[i] = 3 + (r() - .5) * 3;
      bwingspan[i] = MIN_WINGSPAN + r() * (MAX_WINGSPAN - MIN_WINGSPAN); bphase[i] = r() * 100;
      bpanic[i] = bcool[i] = 0;
    }
  }

  // one step of the demo's simStep (departure left out)
  function simStep(dt) {
    simTime += dt;
    // clear only the cells last step's birds filled (the demo cleared the whole grids: ~0.8 M numbers a step)
    for (let k = 0; k < usedC; k++) { const c = usedCoarse[k]; gridCount[c] = gridPanic[c] = gridVX[c] = gridVY[c] = gridVZ[c] = gridPX[c] = gridPY[c] = gridPZ[c] = 0; }
    for (let k = 0; k < usedF; k++) fineDensity[usedFine[k]] = 0;
    usedC = 0; usedF = 0;
    const cox = GOX - simRandom() * CELL, coy = GOY - simRandom() * CELL, coz = GOZ - simRandom() * CELL;
    const fox = GOX - CELL - simRandom() * FCELL, foy = GOY - CELL - simRandom() * FCELL, foz = GOZ - CELL - simRandom() * FCELL;
    let cx = 0, cy = 0, cz = 0, panicSum = 0;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; ++i) {
      const x = bpx[i], y = bpy[i], z = bpz[i];
      cx += x; cy += y; cz += z; panicSum += bpanic[i];
      minX = Math.min(minX, x); minY = Math.min(minY, y); minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); maxZ = Math.max(maxZ, z);
      let ix = Math.floor((x - cox) / CELL), iy = Math.floor((y - coy) / CELL), iz = Math.floor((z - coz) / CELL);
      if (ix < 0 || ix >= GX || iy < 0 || iy >= GY || iz < 0 || iz >= GZ) { bcell[i] = -1; continue; }
      ix = ix < 1 ? 1 : ix > GX - 2 ? GX - 2 : ix;
      iy = iy < 1 ? 1 : iy > GY - 2 ? GY - 2 : iy;
      iz = iz < 1 ? 1 : iz > GZ - 2 ? GZ - 2 : iz;
      const c = bcell[i] = ix + iy * GX + iz * GXY;
      if (gridCount[c] === 0) usedCoarse[usedC++] = c;
      gridCount[c]++;
      gridVX[c] += bvx[i]; gridVY[c] += bvy[i]; gridVZ[c] += bvz[i];
      gridPX[c] += bpx[i]; gridPY[c] += bpy[i]; gridPZ[c] += bpz[i];
      gridPanic[c] += bpanic[i];
      const jx = Math.min((bpx[i] - fox) / FCELL + .5 | 0, FGX - 1), jy = Math.min((bpy[i] - foy) / FCELL + .5 | 0, FGY - 1);
      const jz = Math.min((bpz[i] - foz) / FCELL + .5 | 0, FGZ - 1);
      const fi = jx + jy * FGX + jz * FGXY;
      if (fineDensity[fi] === 0) usedFine[usedF++] = fi;
      ++fineDensity[fi];
    }
    flockCenter.x = cx / N; flockCenter.y = cy / N; flockCenter.z = cz / N; flockCenter.panic = panicSum / N;
    flockCenter.radius = Math.hypot(
      Math.max(maxX - flockCenter.x, flockCenter.x - minX),
      Math.max(maxY - flockCenter.y, flockCenter.y - minY),
      Math.max(maxZ - flockCenter.z, flockCenter.z - minZ),
    );

    const a0 = attractorPos(0, simTime), a1 = attractorPos(1, simTime);
    for (let k = 0; k < WAVE_COUNT; ++k) {
      const w = WAVES[k], a = w.angle + simTime * w.turn, l = Math.hypot(1, w.tilt), n = 2 * Math.PI / w.length;
      const dx = Math.cos(a) / l, dy = w.tilt / l, dz = Math.sin(a) / l;
      const strength = 1 + WAVE_SWELL * Math.sin(simTime * w.swell + k * 2.4);
      waveData.set([dx, dy, dz, dx * n, dy * n, dz * n, n * w.speed * simTime + dx * n * flockCenter.x + dy * n * flockCenter.y + dz * n * flockCenter.z, strength], k * 8);
    }
    const flowPhaseX = simTime * FLOW_DRIFT, flowPhaseY = simTime * FLOW_DRIFT * .7 + 1, flowPhaseZ = simTime * FLOW_DRIFT * 1.3 + 2;
    const h = hawk;
    h.burst = Math.max(0, h.burst - dt * 1.2);
    const hawkR = HAWK_RADIUS + h.burst * HAWK_BURST_RADIUS, hawkR2 = hawkR * hawkR;
    let hux = h.hx - h.ex, huy = h.hy - h.ey, huz = h.hz - h.ez;
    const hul = Math.sqrt(hux * hux + huy * huy + huz * huz) || 1;
    hux /= hul; huy /= hul; huz /= hul;

    ++simFrame;
    for (let i = 0; i < N; ++i) {
      const c = bcell[i];
      const px = bpx[i], py = bpy[i], pz = bpz[i];
      let vx = bvx[i], vy = bvy[i], vz = bvz[i];
      if (c >= 0 && cellFrame[c] !== simFrame) {
        cellFrame[c] = simFrame;
        const c0 = c - 1, c1 = c + 1, c2 = c - GX, c3 = c + GX, c4 = c - GXY, c5 = c + GXY;
        const inv = 1 / (gridCount[c] + gridCount[c0] + gridCount[c1] + gridCount[c2] + gridCount[c3] + gridCount[c4] + gridCount[c5]);
        const avx = (gridVX[c] + gridVX[c0] + gridVX[c1] + gridVX[c2] + gridVX[c3] + gridVX[c4] + gridVX[c5]) * inv;
        const avy = (gridVY[c] + gridVY[c0] + gridVY[c1] + gridVY[c2] + gridVY[c3] + gridVY[c4] + gridVY[c5]) * inv;
        const avz = (gridVZ[c] + gridVZ[c0] + gridVZ[c1] + gridVZ[c2] + gridVZ[c3] + gridVZ[c4] + gridVZ[c5]) * inv;
        const apx = (gridPX[c] + gridPX[c0] + gridPX[c1] + gridPX[c2] + gridPX[c3] + gridPX[c4] + gridPX[c5]) * inv;
        const apy = (gridPY[c] + gridPY[c0] + gridPY[c1] + gridPY[c2] + gridPY[c3] + gridPY[c4] + gridPY[c5]) * inv;
        const apz = (gridPZ[c] + gridPZ[c0] + gridPZ[c1] + gridPZ[c2] + gridPZ[c3] + gridPZ[c4] + gridPZ[c5]) * inv;
        cellPanic[c] = (gridPanic[c] + gridPanic[c0] + gridPanic[c1] + gridPanic[c2] + gridPanic[c3] + gridPanic[c4] + gridPanic[c5]) * inv;
        const fx = apx * FLOW_SCALE + flowPhaseX, fy = apy * FLOW_SCALE * 1.5 + flowPhaseY, fz = apz * FLOW_SCALE + flowPhaseZ;
        const ux = Math.sin(fz) + .7 * Math.cos(fy), uy = .5 * (Math.sin(fx) + Math.cos(fz)), uz = .7 * Math.sin(fy) + Math.cos(fx);
        const coh = cellCohesion[c] = K_COHESION * Math.max(-1, 1 - 1 / (inv * 7 * DENSE_COUNT));
        const p0 = gridCount[c0] * gridCount[c0], p1 = gridCount[c1] * gridCount[c1], p2 = gridCount[c2] * gridCount[c2];
        const p3 = gridCount[c3] * gridCount[c3], p4 = gridCount[c4] * gridCount[c4], p5 = gridCount[c5] * gridCount[c5];
        let wx = 0, wy = 0, wz = 0, crest = 0;
        for (let k = 0; k < WAVE_COUNT * 8; k += 8) {
          const step = (apx * waveData[k + 3] + apy * waveData[k + 4] + apz * waveData[k + 5] - waveData[k + 6]) * WAVE_TO_STEP | 0;
          const g = waveSine[(step + WAVE_STEPS / 4) & (WAVE_STEPS - 1)] * waveData[k + 7] * K_WAVE;
          wx += waveData[k] * g; wy += waveData[k + 1] * g; wz += waveData[k + 2] * g;
          crest += waveSine[step & (WAVE_STEPS - 1)] * waveData[k + 7];
        }
        cellSpread[c] = K_SPREAD * Math.max(.1, 1 - WAVE_DEPTH * crest / WAVE_COUNT);
        cellAX[c] = avx * K_ALIGN + apx * coh - (gridCount[c1] - gridCount[c0]) * K_SEPARATE - (p1 - p0) * K_PRESSURE + ux * FLOW_SPEED * K_FLOW + wx;
        cellAY[c] = avy * K_ALIGN + apy * coh - (gridCount[c3] - gridCount[c2]) * K_SEPARATE - (p3 - p2) * K_PRESSURE + uy * FLOW_SPEED * .6 * K_FLOW + wy;
        cellAZ[c] = avz * K_ALIGN + apz * coh - (gridCount[c5] - gridCount[c4]) * K_SEPARATE - (p5 - p4) * K_PRESSURE + uz * FLOW_SPEED * K_FLOW + wz;
      }
      const damp = K_ALIGN + K_FLOW;
      let ax = 0, ay = 0, az = 0, avgPanic = 0;
      if (c >= 0) {
        const coh = cellCohesion[c];
        ax = cellAX[c] - vx * damp - px * coh;
        ay = cellAY[c] - vy * damp - py * coh;
        az = cellAZ[c] - vz * damp - pz * coh;
        avgPanic = cellPanic[c];
        const fx = (px - fox) / FCELL, fy = (py - foy) / FCELL, fz = (pz - foz) / FCELL;
        const jx = Math.min(fx | 0, FGX - 2), jy = Math.min(fy | 0, FGY - 2), jz = Math.min(fz | 0, FGZ - 2);
        const tx = fx - jx, ty = fy - jy, tz = fz - jz, sx = 1 - tx, sy = 1 - ty, sz = 1 - tz;
        const f = jx + jy * FGX + jz * FGXY;
        const d000 = fineDensity[f], d100 = fineDensity[f + 1];
        const d010 = fineDensity[f + FGX], d110 = fineDensity[f + FGX + 1];
        const d001 = fineDensity[f + FGXY], d101 = fineDensity[f + FGXY + 1];
        const d011 = fineDensity[f + FGXY + FGX], d111 = fineDensity[f + FGXY + FGX + 1];
        const gx = sy * sz * (d100 - d000) + ty * sz * (d110 - d010) + sy * tz * (d101 - d001) + ty * tz * (d111 - d011);
        const gy = sx * sz * (d010 - d000) + tx * sz * (d110 - d100) + sx * tz * (d011 - d001) + tx * tz * (d111 - d101);
        const gz = sx * sy * (d001 - d000) + tx * sy * (d101 - d100) + sx * ty * (d011 - d010) + tx * ty * (d111 - d110);
        const g2 = gx * gx + gy * gy + gz * gz, spread = cellSpread[c];
        const push = g2 * spread * spread > SPREAD_MAX * SPREAD_MAX ? SPREAD_MAX / Math.sqrt(g2) : spread;
        ax -= gx * push; ay -= gy * push; az -= gz * push;
      }
      const far = Math.sqrt(px * px + pz * pz) - FAR_RADIUS, farSpeed = far > 0 ? far * FAR_SPEEDUP : 0;
      ax += (simRandom() - .5) * K_WANDER; ay += (simRandom() - .5) * K_WANDER * .5; az += (simRandom() - .5) * K_WANDER;
      {
        const a = bgroup[i] ? a1 : a0;
        const dx = a.x - px, dy = a.y - py, dz = a.z - pz;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-3;
        if (d > ATTRACT_RADIUS) { const f = Math.min((d - ATTRACT_RADIUS) * .3, 1) * K_ATTRACT / d; ax += dx * f; ay += dy * f * .6; az += dz * f; }
        ay -= vy * .8;
        if (py < 20) ay += (20 - py) * .8;
        if (py > 46) ay -= (py - 46) * 2;
      }
      let panic = bpanic[i] * PANIC_DECAY, cool = bcool[i] - dt;
      if (cool <= 0 && avgPanic > PANIC_THRESHOLD && simRandom() < PANIC_CATCH) panic = 1, cool = PANIC_REFRACTORY;
      if (h.active) {
        const wx = px - h.ex, wy = py - h.ey, wz = pz - h.ez;
        const t = wx * hux + wy * huy + wz * huz;
        const ox = wx - hux * t, oy = wy - huy * t, oz = wz - huz * t;
        const o2 = ox * ox + oy * oy + oz * oz;
        if (o2 < hawkR2 && t > 0) {
          const o = Math.sqrt(o2) + 1e-3, f = K_HAWK * (1 - o / hawkR) / o;
          ax += ox * f; ay += oy * f; az += oz * f;
          panic = 1, cool = PANIC_REFRACTORY;
        }
      }
      bpanic[i] = panic; bcool[i] = cool;
      ay += panic * K_JINK;
      vx += ax * dt; vy += ay * dt; vz += az * dt;
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz) + 1e-3;
      const maxSpeed = SPEED_MAX + panic * SPEED_PANIC + farSpeed;
      const s = speed < SPEED_MIN ? SPEED_MIN / speed : speed > maxSpeed ? maxSpeed / speed : 1;
      vx *= s; vy *= s; vz *= s;
      bvx[i] = vx; bvy[i] = vy; bvz[i] = vz;
      bpx[i] = px + vx * dt; bpy[i] = py + vy * dt; bpz[i] = pz + vz * dt;
    }
  }

  // ---- drawing: one instanced mesh, each bird's matrix straight from its velocity (as in the demo) -------------
  const group = new THREE.Group();
  group.name = 'savanna-flock';
  const material = new THREE.MeshBasicMaterial({
    color: 0x46322b, vertexColors: true, side: THREE.DoubleSide,
    fog: true, transparent: true, depthWrite: false, forceSinglePass: true,
  });
  const mesh = new THREE.InstancedMesh(birdGeometry(), material, N);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // The moving flock is culled as a group below.
  group.add(mesh);
  scene.add(group);
  const m = mesh.instanceMatrix.array;

  function updateMatrices(spread, routeVX, routeVZ) {
    const flapTime = simTime * BIRD_FLAP_RATE, toStep = FLAP_STEPS / (2 * Math.PI);
    for (let i = 0; i < N; ++i) {
      const k = i * 16;
      let fx = bvx[i] * spread + routeVX, fy = bvy[i] * spread, fz = bvz[i] * spread + routeVZ;
      const fl = 1 / Math.sqrt(fx * fx + fy * fy + fz * fz + 1e-9);
      fx *= fl; fy *= fl; fz *= fl;
      let rx = -fz, rz = fx;
      const rl = 1 / Math.sqrt(rx * rx + rz * rz + 1e-9);
      rx *= rl; rz *= rl;
      const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
      const s = bwingspan[i];
      const phase = bphase[i] + flapTime * (.9 + (s - MIN_WINGSPAN) / (MAX_WINGSPAN - MIN_WINGSPAN) * .2);
      const flap = (.18 + .82 * flapTable[(phase * toStep | 0) & (FLAP_STEPS - 1)]) * s;
      m[k] = rx * s; m[k + 1] = 0; m[k + 2] = rz * s; m[k + 3] = 0;
      m[k + 4] = ux * flap; m[k + 5] = uy * flap; m[k + 6] = uz * flap; m[k + 7] = 0;
      m[k + 8] = -fx * s; m[k + 9] = -fy * s; m[k + 10] = -fz * s; m[k + 11] = 0;
      m[k + 12] = bpx[i] * spread;
      m[k + 13] = (bpy[i] - FLOCK_MID_HEIGHT) * spread;
      m[k + 14] = bpz[i] * spread; m[k + 15] = 1;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  const info = { x: 0, y: 0, z: 0, distance: Infinity, panic: 0, scare: 0, count: N };
  const tmpDir = new THREE.Vector3();
  const frustum = new THREE.Frustum(), projView = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  let siteX = 0, siteZ = 0, heading = START_HEADING, routePhase = -.22;
  let nextHawk = 25 + Math.random() * 20, visible = true, waited = 0;
  let groundHeight = null, heightAt = 0, reHeight = 0, duskBlend = null;

  mesh.visible = false;
  spawnFlock(7);
  for (let i = 0; i < 90; i++) simStep(1 / 30);

  function update(camera, dt, duskFactor = 0) {
    if (!visible) return;
    dt = Math.min(dt, .1);
    const cam = camera.position;
    // Move to a new circuit only once the old one is beyond draw range. The new
    // circuit starts behind the viewer and never depends on subsequent camera turns.
    if (Math.hypot(cam.x - siteX, cam.z - siteZ) > RELOCATE_DISTANCE) {
      siteX = cam.x; siteZ = cam.z;
      camera.getWorldDirection(tmpDir);
      heading = Math.hypot(tmpDir.x, tmpDir.z) > .01 ? Math.atan2(tmpDir.z, tmpDir.x) : START_HEADING;
      routePhase = Math.PI;
      groundHeight = null;
      reHeight = 0;
    }
    duskBlend = duskBlend === null ? duskFactor : THREE.MathUtils.damp(duskBlend, duskFactor, 2, dt);
    const spread = FLOCK_SPREAD * (1 - duskBlend * .14);
    const depth = ROUTE_DEPTH * (1 - duskBlend * .16);
    routePhase = (routePhase + ROUTE_SPEED * dt) % TAU;
    const cos = Math.cos(routePhase), sin = Math.sin(routePhase);
    const forwardX = Math.cos(heading), forwardZ = Math.sin(heading);
    const ahead = ROUTE_LEAD + depth * cos, across = ROUTE_WIDTH * sin;
    const center = group.position;
    center.x = siteX + ahead * forwardX - across * forwardZ;
    center.z = siteZ + ahead * forwardZ + across * forwardX;
    if ((reHeight -= dt) <= 0) {
      reHeight = .3;
      heightAt = getLand()?.height(center.x, center.z) ?? 0;
    }
    groundHeight = groundHeight === null ? heightAt : THREE.MathUtils.damp(groundHeight, heightAt, 3, dt);
    center.y = Math.max(groundHeight, heightAt - 6) + 17 - duskBlend * 4 + sin * 2;

    info.x = center.x + flockCenter.x * spread;
    info.y = center.y + (flockCenter.y - FLOCK_MID_HEIGHT) * spread;
    info.z = center.z + flockCenter.z * spread;
    info.distance = Math.hypot(info.x - cam.x, info.y - cam.y, info.z - cam.z);
    info.panic = flockCenter.panic || 0;

    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projView);
    sphere.center.set(info.x, info.y, info.z);
    sphere.radius = flockCenter.radius * spread + 2; // Pad for wings and movement until the next step.
    material.opacity = 1 - THREE.MathUtils.smoothstep(info.distance, FADE_START, FADE_END);
    const seen = material.opacity > 0 && frustum.intersectsSphere(sphere);
    mesh.visible = seen;
    // Keep the local movement ticking off screen and skip all matrix uploads.
    waited += dt;
    if (!seen && waited < 1 / 15) return;
    const stepTime = waited;
    waited = 0;

    // An occasional hawk startles the birds and sends a turn through the flock.
    nextHawk -= stepTime;
    if (nextHawk <= 0) {
      nextHawk = 25 + Math.random() * 20;
      const i = Math.floor(Math.random() * N), a = Math.random() * TAU;
      Object.assign(hawk, { active: true, left: 1.2, burst: 1, hx: bpx[i], hy: bpy[i], hz: bpz[i], ex: bpx[i] + Math.cos(a) * 60, ey: bpy[i] + 25, ez: bpz[i] + Math.sin(a) * 60 });
      info.scare++;
    }
    if (hawk.active && (hawk.left -= stepTime) <= 0) hawk.active = false;
    const steps = Math.ceil(stepTime / .05);
    for (let s = 0; s < steps; s++) simStep(stepTime / steps);
    if (seen) {
      const routeForward = -depth * sin * ROUTE_SPEED, routeAcross = ROUTE_WIDTH * cos * ROUTE_SPEED;
      updateMatrices(spread, routeForward * forwardX - routeAcross * forwardZ, routeForward * forwardZ + routeAcross * forwardX);
    }
  }

  return {
    group, mesh, info, update,
    setVisible(v) {
      visible = v;
      group.visible = v;
      if (!v) info.distance = Infinity;
    },
    stats: () => ({ birds: N, home: group.position.toArray().map(v => Math.round(v)), ...info }),
  };
}
