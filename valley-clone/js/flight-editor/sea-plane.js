// Seaplanes on the water, and spray under any plane that boosts low over water.
// Water states (flight.js landState): 'seaLanding' = flying to the nearest open water and gliding down,
// 'seaRun' = touched down, skimming and slowing, 'taxi' = engine low, driving to the nearest shore,
// 'beached' = stopped at the shore, 'afloat' = sitting on open water, 'seaTakeoff' = turn to open water,
// run along the surface and lift off.
// Spray = the Toon water's own particles (water-splash.js) with recipes adapted from Super Water Toon
// toon/js/plane-spray.js (touchdown crown, side sheets, bow whiskers, rooster tails, low-pass wash).
import * as THREE from 'three';
import { createWaterSplash, DROP, CLUMP, rand, whole } from '../infinite/super-water-toon/vendor/toon/js/water-splash.js';
import { getWorldHeight, getWorldSurface } from './world.js';

const WATER_STATES = new Set(['seaLanding', 'seaRun', 'taxi', 'beached', 'afloat', 'seaTakeoff']);
const ON_WATER = new Set(['seaRun', 'taxi', 'beached', 'afloat']);
let water = null, waterTime = 0, planeBoat = null;
const light = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) }, uAmbient: { value: new THREE.Color(.5, .6, .7) } };

// main.js, every frame: the water the boats ride on (Toon or Current) and its light (as super-water-toon/engine.js syncLight)
export function bindSeaWater(w, t, u) {
  water = w; waterTime = t;
  if (u?.uSunDir) {
    light.uSunDir.value.copy(u.uSunDir.value); light.uSunColor.value.copy(u.uSunCol.value).multiplyScalar(u.uSunK.value);
    light.uAmbient.value.setRGB(.5, .6, .7).multiplyScalar(Math.max(.2, u.uWaterLight.value));
  }
}
// the plane as a "boat" for the Toon water's wake while it touches or skims the sea (null otherwise)
export const seaPlaneBoat = () => planeBoat;

export const depthAt = (x, z) => getWorldSurface(x, z) - getWorldHeight(x, z);
// height of the water surface the plane floats on; NaN over dry land. Lakes and rivers are flat, the sea has waves.
export function waterLevel(x, z) {
  const s = getWorldSurface(x, z);
  if (s - getWorldHeight(x, z) < .25) return NaN;
  if (s > .3) return s;
  const h = water?.heightForBoat?.(x, z, waterTime, 0, false);
  if (Number.isFinite(h)) return s + h;
  const f = water?.fft?.height?.(x, z, waterTime);
  return s + (Number.isFinite(f) ? f*.8 : 0);
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const yawFor = (dx, dz) => Math.atan2(-dx, -dz);   // flight.js: forward = (-sin yaw, -cos yaw)
function clearRun(x, z, dx, dz, len, minDepth) { for (let s = 0; s <= len; s += 10) if (depthAt(x + dx*s, z + dz*s) < minDepth) return s; return len; }
// rings round (x, z), angles starting straight ahead and alternating left/right
function* ring(x, z, yaw, r0, r1, step) {
  for (let r = r0; r <= r1; r += step) {
    const n = Math.max(12, Math.round(r*Math.PI*2/Math.max(step, 25)));
    for (let k = 0; k < n; k++) {
      const a = yaw + (k % 2 ? 1 : -1)*Math.ceil(k/2)*Math.PI*2/n, dx = -Math.sin(a), dz = -Math.cos(a);
      yield [x + dx*r, z + dz*r, dx, dz, r];
    }
  }
}
// nearest open water with a clear straight run on from the way the plane arrives
export function findLandingWater(x, z, yaw) {
  for (const [px, pz, dx, dz] of ring(x, z, yaw, 220, 4000, 50))
    if (depthAt(px, pz) >= 3 && clearRun(px, pz, dx, dz, 200, 2) >= 200) return { x: px, z: pz };
  return null;
}
// nearest deep-enough water to sit on (start on the water)
export function findOpenWater(x, z, yaw) {
  for (const [px, pz] of ring(x, z, yaw, 0, 4000, 30)) if (depthAt(px, pz) >= 3) return { x: px, z: pz };
  return null;
}
// nearest shore (sand or bank) from the water
function findShore(x, z, yaw) {
  for (const [px, pz] of ring(x, z, yaw, 10, 1500, 15)) if (depthAt(px, pz) < .3) return { x: px, z: pz };
  return null;
}
// heading with the longest open water ahead, for taking off
function bestRun(x, z, yaw) {
  let best = yaw, bestLen = -1;
  for (let k = 0; k < 16; k++) {
    const h = yaw + (k % 2 ? 1 : -1)*Math.ceil(k/2)*Math.PI/8, len = clearRun(x, z, -Math.sin(h), -Math.cos(h), 500, 1.2);
    if (len > bestLen + 20) { best = h; bestLen = len; }
  }
  return best;
}

export function createSeaPlane(scene) {
  const splash = createWaterSplash(scene, light, { cap: 14000 })   // spray (boost walls, landing sheets): was 6000 and ran out in a boost;
  splash.mesh.name = 'Plane spray';
  // the game draws with no tone mapping and linear output (the Toon water converts to sRGB itself), so the
  // particles must too, else the white spray shows as dull grey; a little lift keeps it white in shade
  {
    const m = splash.mesh.material, fs = m.fragmentShader;
    if (!fs.includes('#include <colorspace_fragment>') || !fs.includes('vec3 col = uTint*light*shade;')) throw new Error('Plane spray: splash shader hooks missing');
    m.fragmentShader = fs.replace('vec3 col = uTint*light*shade;', 'vec3 col = uTint*min(light*1.35 + .12, vec3(1.))*shade;')
      .replace('#include <colorspace_fragment>', 'gl_FragColor = sRGBTransferOETF(gl_FragColor);');
    m.needsUpdate = true;
  }
  const S = { T: null, shore: null, heading: 0, sub: '', touch: 9, motion: 0, sink: 0, lift: 0 };
  const v = new THREE.Vector3();

  // ---- spray recipes (world space; the plane runs ahead of its own spray) ----
  // float contacts: two pontoons at +-18% of the span, from 30% ahead to 30% behind the middle
  function floatPoint(F, side, f, hW) {
    const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), rx = -fz, rz = fx, along = F.len*(.3 - .6*f), across = F.span*.18*side;
    return v.set(F.P.x + rx*across + fx*along, hW, F.P.z + rz*across + fz*along);
  }
  function burst(F, hW, sink) {
    const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), rx = -fz, rz = fx, U = F.velocity, k = F.k, g = (.6 + Math.min(sink, 3)/2.5)*k;
    for (const side of [-1, 1]) for (let f = 0; f <= 1.001; f += .125) {
      const p = floatPoint(F, side, f, hW), px = p.x, pz = p.z;
      for (const s of [side, -side*.5]) {
        const ox = rx*s, oz = rz*s;
        for (let c = whole((10 + 8*sink)*Math.abs(s)); c-- > 0;) {
          const o = rand(1.5, 6)*g, fw = rand(.15, .5)*U, u = rand(3, 7.5)*g;
          splash.emit(CLUMP, px, hW + .05, pz, fx*fw + ox*o, u, fz*fw + oz*o, rand(.3, .65)*g, rand(.7, 1.2), hW);
        }
        for (let c = whole((24 + 24*sink)*Math.abs(s)); c-- > 0;) {
          const o = rand(2, 9)*g, fw = rand(.1, .6)*U, u = rand(3, 9)*g;
          splash.emit(DROP, px, hW + .05, pz, fx*fw + ox*o, u, fz*fw + oz*o, rand(.03, .07)*k, rand(1, 1.6), hW);
        }
      }
    }
  }
  // planing: sheets thrown off the pontoon sides, bow whiskers, rooster tails off the sterns
  function skim(F, hW, dt) {
    const U = F.velocity; if (U < 1.5) return;
    const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), rx = -fz, rz = fx, k = F.k, grip = THREE.MathUtils.clamp(U/20, 0, 1);
    const q = U/30, qq = q*q, seg = U*dt;
    for (const side of [-1, 1]) {
      const root = floatPoint(F, side, .2 + .4*grip, hW), x0 = root.x + rx*side*.3*k, z0 = root.z + rz*side*.3*k;
      for (const [out, str] of [[side, 1], [-side, .3]]) {
        const ox = rx*out, oz = rz*out;
        for (let c = whole(700*qq*str*dt); c-- > 0;) {
          const b = rand(0, seg), f = rand(.05, .28)*U, o = rand(.14, .4)*U, u = Math.min(rand(.12, .3)*U, 9);
          splash.emit(CLUMP, x0 - fx*b, hW + .04, z0 - fz*b, fx*f + ox*o, u, fz*f + oz*o, rand(.25, .55)*(.6 + .5*q)*k, rand(.7, 1.2), hW);
        }
        for (let c = whole(2200*qq*str*dt); c-- > 0;) {
          const b = rand(0, seg), f = rand(0, .3)*U, o = rand(.15, .5)*U, u = Math.min(rand(.12, .36)*U, 11);
          splash.emit(DROP, x0 - fx*b, hW + .04, z0 - fz*b, fx*f + ox*o, u, fz*f + oz*o, rand(.03, .07)*k, rand(.9, 1.5), hW);
        }
        // bow whisker: strongest while the bow digs in (8-16 m/s)
        const s = THREE.MathUtils.smoothstep(U, 2, 6)*(.55 + .45*Math.exp(-(((U - 12)/7)**2)))*str;
        const gb = Math.min(U/12, 2), bow = floatPoint(F, side, rand(0, .3), hW), bx = bow.x + ox*.3*k, bz = bow.z + oz*.3*k;
        for (let c = whole(500*s*dt); c-- > 0;) {
          const f = rand(.6, .9)*U, o = rand(1.5, 4)*gb, u = rand(1.2, 3)*gb;
          splash.emit(CLUMP, bx, hW + .03, bz, fx*f + ox*o, u, fz*f + oz*o, rand(.22, .45)*(.7 + .3*gb)*k, rand(.5, .9), hW);
        }
        for (let c = whole(1200*s*dt); c-- > 0;) {
          const f = rand(.55, .9)*U, o = rand(2, 5)*gb, u = rand(1.5, 4)*gb;
          splash.emit(DROP, bx, hW + .03, bz, fx*f + ox*o, u, fz*f + oz*o, rand(.025, .055)*k, rand(.6, 1.1), hW);
        }
      }
      if (U > 5) {   // rooster tail
        const p = floatPoint(F, side, 1, hW), px = p.x, pz = p.z;
        for (let c = whole(200*qq*dt); c-- > 0;) {
          const b = rand(0, seg), f = rand(.25, .5)*U, o = rand(-.04, .1)*U*side, u = Math.min(rand(.18, .36)*U, 10);
          splash.emit(CLUMP, px - fx*b, hW + .05, pz - fz*b, fx*f + rx*o, u, fz*f + rz*o, rand(.3, .65)*k, rand(.8, 1.2), hW);
        }
        for (let c = whole(380*qq*dt); c-- > 0;) {
          const b = rand(0, seg), f = rand(.2, .55)*U, o = rand(-.06, .14)*U*side, u = Math.min(rand(.18, .38)*U, 11);
          splash.emit(DROP, px - fx*b, hW + .05, pz - fz*b, fx*f + rx*o, u, fz*f + rz*o, rand(.03, .06)*k, rand(.9, 1.4), hW);
        }
      }
    }
  }
  // low and fast over the water: propeller blast and downwash tear spray off the surface below
  function wash(F, hW, height, dt) {
    const U = F.velocity, span = F.span, s = (1 - THREE.MathUtils.smoothstep(height, span*.12, span*.9))*Math.min((U/30)**2, 4);
    if (s < .02) return;
    const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), rx = -fz, rz = fx, g = Math.sqrt(s), k = F.k;
    for (let c = whole(220*s*dt); c-- > 0;) {
      const a = rand(-.45, .45)*span, b = rand(0, U*dt) + rand(0, 3), side = Math.sign(a) || 1, o = rand(2, 6)*g*side, f = rand(.05, .2)*U;
      splash.emit(CLUMP, F.P.x + rx*a - fx*b, hW + .05, F.P.z + rz*a - fz*b, rx*o + fx*f, rand(1.5, 5)*g, rz*o + fz*f, rand(.25, .5)*k, rand(.6, 1), hW);
    }
    for (let c = whole(700*s*dt); c-- > 0;) {
      const a = rand(-.45, .45)*span, b = rand(0, U*dt) + rand(0, 3), side = Math.sign(a) || 1, o = rand(2, 8)*g*side, f = rand(.05, .25)*U;
      splash.emit(DROP, F.P.x + rx*a - fx*b, hW + .05, F.P.z + rz*a - fz*b, rx*o + fx*f, rand(2, 7)*g, rz*o + fz*f, rand(.03, .06)*k, rand(.8, 1.3), hW);
    }
  }
  // boost low over the water (every model): two white walls thrown out to the sides and a tall
  // plume up the middle, left behind along the track (Sonic running on water)
  function boostSpray(F, hW, height, dt) {
    const s = 1 - THREE.MathUtils.smoothstep(height, 2, 14);
    if (s < .02) return 0;
    const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), rx = -fz, rz = fx, U = F.velocity, g = Math.sqrt(s), k = Math.max(F.k, 1.1);   // small flyers (Kiki on her broom) get a full-size spray, not one scaled down to her tiny body
    const span = Math.max(F.span, 6);
    const rate = Math.min(U, 170)*s*dt*1.5, seg = U*dt, keep = Math.min(U, 60);   // spray per metre flown now matches the landing run (it was 5x thinner at boost speed)
    for (const side of [-1, 1]) {
      for (let c = whole(rate*9); c-- > 0;) {
        const b = rand(0, seg) + rand(0, 1.5), a = side*rand(.2, .9)*span*.5, o = rand(3, 9)*g*side, f = Math.min(rand(.2, .5)*U, 120);   // sheets keep some of the plane's speed: the wall follows the plane
        splash.emit(CLUMP, F.P.x + rx*a - fx*b, hW + .05, F.P.z + rz*a - fz*b, rx*o + fx*f, rand(4, 12)*g, rz*o + fz*f, rand(.55, 1.2)*k, rand(.9, 1.5), hW);
      }
      for (let c = whole(rate*22); c-- > 0;) {
        const b = rand(0, seg) + rand(0, 2), a = side*rand(.1, 1)*span*.5, o = rand(4, 12)*g*side, f = rand(.02, .15)*keep;
        splash.emit(DROP, F.P.x + rx*a - fx*b, hW + .05, F.P.z + rz*a - fz*b, rx*o + fx*f, rand(5, 14)*g, rz*o + fz*f, rand(.045, .1)*k, rand(1, 1.7), hW);
      }
    }
    for (let c = whole(rate*8); c-- > 0;) {   // plume up the middle
      const b = rand(0, seg) + rand(1, 4), a = rand(-.15, .15)*span, f = rand(.05, .2)*keep;
      splash.emit(CLUMP, F.P.x + rx*a - fx*b, hW + .05, F.P.z + rz*a - fz*b, rx*rand(-1, 1) + fx*f, rand(8, 18)*g, rz*rand(-1, 1) + fz*f, rand(.6, 1.3)*k, rand(1.1, 1.7), hW);
    }
    return s;
  }

  // ---- states ----
  function floatPose(F, dt, hW, lift) {
    const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), rx = -fz, rz = fx, L = F.len*.4, B = F.span*.18;
    const w = (x, z) => { const h = waterLevel(x, z); return Number.isFinite(h) ? h : hW; };
    const bow = w(F.P.x + fx*L, F.P.z + fz*L), stern = w(F.P.x - fx*L, F.P.z - fz*L), right = w(F.P.x + rx*B, F.P.z + rz*B), left = w(F.P.x - rx*B, F.P.z - rz*B);
    const immersion = THREE.MathUtils.clamp(F.len*.025, .03, .25), mid = (bow + stern + right + left)*.25;
    S.touch += dt;
    const recover = Math.exp(-S.touch*1.8), dip = -Math.sin(S.touch*8)*recover*immersion*.8*S.motion;
    const y = mid + F.gear - immersion + lift + dip;
    F.P.y += (y - F.P.y)*Math.min(1, dt*10);
    F.pitch = THREE.MathUtils.clamp(Math.atan2(bow - stern, L*2) + Math.sin(S.touch*7)*recover*.065*S.motion, -.18, .18);
    F.roll = THREE.MathUtils.clamp(Math.atan2(left - right, B*2) + Math.sin(S.touch*6.3)*Math.exp(-S.touch*.9)*.045*S.motion, -.12, .12);
  }
  function steer(F, target, rate, dt) {
    const err = wrap(target - F.yaw), d = THREE.MathUtils.clamp(err, -rate*dt, rate*dt);
    F.yaw += d; F.turn = d/Math.max(dt, 1e-4); return err;
  }
  function move(F, dt) { F.P.x += -Math.sin(F.yaw)*F.velocity*dt; F.P.z += -Math.cos(F.yaw)*F.velocity*dt; }
  const bank = F => (F.turn || 0)/.45*(Math.PI/7);

  function tick(dt, input, F) {
    F.k = THREE.MathUtils.clamp(F.len/8, .4, 1.5); F.turn = 0;
    const P = F.P, ground = getWorldHeight(P.x, P.z), hW = waterLevel(P.x, P.z), wet = Number.isFinite(hW);
    let prop = 1;
    if (F.state === 'seaLanding') {
      if (input.up) { F.state = 'air'; return; }   // W: pull up, land later
      const T = S.T, dx = T.x - P.x, dz = T.z - P.z, dist = Math.hypot(dx, dz);
      if (dist > 40 && !S.locked) steer(F, yawFor(dx, dz), .45, dt); else S.locked = true;
      const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), ahead = Math.max(0, dx*fx + dz*fz);
      const level = wet ? hW : Math.max(ground, 0), above = P.y - F.gear - level;
      F.velocity += ((dist > 300 ? 24 : 18) - F.velocity)*dt*.8;
      const yT = S.Tw + F.gear + (S.locked ? 0 : ahead*.105);
      const sink = above < 4 && wet ? Math.max(.5, above*.45) : Math.min(8, Math.max(0, P.y - yT)*1.5);
      P.y -= sink*dt; S.sink = sink;
      if (!wet || depthAt(P.x, P.z) < .8) P.y = Math.max(P.y, Math.max(ground, 0) + F.gear + 2);   // clear the land on the way
      F.pitch = above > 4 ? -Math.atan2(sink, F.velocity) : .06; F.roll = bank(F);
      move(F, dt);
      if (wet && depthAt(P.x, P.z) >= .8 && P.y <= hW + F.gear + .05) {   // touchdown
        F.state = 'seaRun'; S.touch = 0; S.motion = Math.min(1.6, .65 + S.sink*.35); burst(F, hW, S.sink);
      }
      if (above > 1) wash(F, wet ? hW : 0, above, dt);
    } else if (F.state === 'seaRun') {
      const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), shallow = depthAt(P.x + fx*15, P.z + fz*15) < 1.2 ? 3 : 1;
      F.velocity = Math.max(0, F.velocity - (.9 + .004*F.velocity*F.velocity)*shallow*1.2*dt);
      move(F, dt);
      if (wet) { floatPose(F, dt, hW, F.len*.02*THREE.MathUtils.clamp(F.velocity/20, 0, 1)); skim(F, hW, dt); }
      prop = .4 + .5*THREE.MathUtils.clamp(F.velocity/20, 0, 1);
      if (F.velocity < 5) { S.shore = findShore(P.x, P.z, F.yaw); F.state = S.shore ? 'taxi' : 'afloat'; }
    } else if (F.state === 'taxi') {
      const dx = S.shore.x - P.x, dz = S.shore.z - P.z, dist = Math.hypot(dx, dz);
      steer(F, yawFor(dx, dz), .35, dt);
      F.velocity += (THREE.MathUtils.clamp(dist*.05, 2, 9) - F.velocity)*Math.min(1, dt*.8);   // quicker across open water, slow near the shore
      move(F, dt);
      if (wet) { floatPose(F, dt, hW, 0); skim(F, hW, dt); }
      F.roll += bank(F)*.2; prop = .35;
      const fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw);
      if (depthAt(P.x + fx*F.len*.6, P.z + fz*F.len*.6) < .35 || dist < 2) F.state = 'beached';
      if (input.up) startTakeoff(F);
    } else if (F.state === 'beached' || F.state === 'afloat') {
      F.velocity += (0 - F.velocity)*Math.min(1, dt*1.5);
      move(F, dt);
      if (wet) floatPose(F, dt, hW, 0); else P.y += (ground + F.gear - P.y)*Math.min(1, dt*8);
      prop = .2;
      if (input.up) startTakeoff(F);
    } else if (F.state === 'seaTakeoff') {
      if (S.sub === 'turn') {
        steer(F, S.heading, .5, dt) ; F.velocity += (3 - F.velocity)*Math.min(1, dt);
        if (Math.abs(wrap(S.heading - F.yaw)) < .1) S.sub = 'run';
        prop = .5;
      } else {
        F.velocity += (34 - F.velocity)*dt*.35;
        const climb = F.velocity > 22 ? Math.min(8, (F.velocity - 22)*.9) : 0;
        S.lift += climb*dt; prop = 1;
      }
      move(F, dt);
      const base = (wet ? hW : Math.max(ground, 0)) + F.gear;
      if (S.lift < .5 && wet) { floatPose(F, dt, hW, F.len*.02*THREE.MathUtils.clamp(F.velocity/20, 0, 1)); skim(F, hW, dt); }
      else {
        P.y = Math.max(P.y + Math.min(8, Math.max(0, (F.velocity - 22)*.9))*dt, base);
        F.pitch = Math.atan2(Math.min(8, Math.max(0, (F.velocity - 22)*.9)), F.velocity); F.roll = 0;
        if (wet) wash(F, hW, P.y - F.gear - hW, dt);
        if (!wet || depthAt(P.x, P.z) < .8) P.y = Math.max(P.y, Math.max(ground, 0) + F.gear + 2);
      }
      if (P.y > getWorldSurface(P.x, P.z) + 35) { F.state = 'air'; S.lift = 0; }
    }
    window.__propSpeed = prop;
    planeBoat = wet && getWorldSurface(P.x, P.z) <= .3 && (ON_WATER.has(F.state) || F.state === 'seaTakeoff') && F.velocity > .5
      ? { x: P.x, z: P.z, yaw: F.yaw + Math.PI, speed: Math.min(F.velocity, 25), v: 'plane', sea: true } : null;
  }
  function startTakeoff(F) { S.heading = bestRun(F.P.x, F.P.z, F.yaw + Math.PI); S.sub = 'turn'; S.lift = 0; F.state = 'seaTakeoff'; }

  return {
    splash,
    handles: state => WATER_STATES.has(state),
    onWater: state => ON_WATER.has(state),
    tick,
    // Land button for seaplanes: pick the water and start the approach (false if no water near)
    land(F) {
      const T = findLandingWater(F.P.x, F.P.z, F.yaw);
      if (!T) return false;
      S.T = T; S.Tw = Math.max(0, getWorldSurface(T.x, T.z)); S.locked = false; F.state = 'seaLanding'; return true;
    },
    takeOff(F) { if (!ON_WATER.has(F.state)) return false; startTakeoff(F); return true; },
    // start mode: put the plane on the nearest open water, facing the longest run
    startOnWater(F) {
      const W = findOpenWater(F.P.x, F.P.z, F.yaw);
      if (!W) return false;
      F.P.x = W.x; F.P.z = W.z; F.yaw = bestRun(W.x, W.z, F.yaw);
      const hW = waterLevel(W.x, W.z); F.P.y = (Number.isFinite(hW) ? hW : 0) + F.gear;
      F.velocity = 0; F.state = 'afloat'; S.touch = 9; S.motion = 0; return true;
    },
    // every frame in normal flight: spray under a plane boosting low over water; returns the water level (NaN on land)
    air(dt, F, boosting) {
      F.k = THREE.MathUtils.clamp(F.len/8, .4, 1.5);
      window.__propSpeed = 1;
      const hW = waterLevel(F.P.x, F.P.z);
      planeBoat = null;
      if (!Number.isFinite(hW) || depthAt(F.P.x, F.P.z) < .5) return hW;
      const height = F.P.y - F.gear - hW;
      if (boosting && F.velocity > 22 && boostSpray(F, hW, height, dt) > .3 && getWorldSurface(F.P.x, F.P.z) <= .3)
        planeBoat = { x: F.P.x, z: F.P.z, yaw: F.yaw + Math.PI, speed: 25, v: 'plane', sea: true };
      return hW;
    },
    update(dt) { splash.update(dt); },
    clear() { splash.clear(); planeBoat = null; window.__propSpeed = 1; },
  };
}
