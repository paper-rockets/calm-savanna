import * as THREE from 'three';
import { TARN } from './valley-shape.js';
import { BANK, shorePoint } from './savanna-wildlife-views.js';
import { SAVANNA2_START_ANGLE } from './savanna2-land.js';
import { updateFootfalls } from './savanna-animal-model.js';

const TAU = 2 * Math.PI;
const DRINK_TIP = 'proboscis09_end_049';
const FOOT_NAMES = ['Feet_01_L_024', 'Feet_01_R_030'];   // flamingo_b's feet (2026-12-03: replaced the old flamingo, whose were footl_037_47 / footr_043_53)
const ease = x => x * x * (3 - 2 * x);

function birdRoute(lake, i) {
  const angle = BANK + (i - 2) * .038;
  // Small, separate circuits along the contours of the existing shallow shelf.
  const curve = Array.from({ length: 33 }, (_, j) => {
    const a = j / 32 * TAU;
    const p = shorePoint(lake, angle + .017 * Math.cos(a), -2.5 + .63 * Math.sin(a) + (i % 2 ? -.7 : .45));
    return new THREE.Vector3(p.x, 0, p.y);
  });
  return { curve: new THREE.CatmullRomCurve3(curve.slice(0, -1), true), progress: i * .173 };
}

function elephantRoute(lake, i) {
  const angle = BANK + (i - 1) * .14;
  const drink = shorePoint(lake, angle, -1.25);
  return {
    start: shorePoint(lake, angle - .055, 8.5 + 2.5 * i),
    drink,
    bankYaw: Math.atan2(lake.x - drink.x, lake.z - drink.y),
  };
}

// The calf walks to the water at the middle adult's side, out on the open side so it shows beside the herd.
function calfRoute(mother) {
  const d = mother.drink.clone().sub(mother.start).normalize(), side = new THREE.Vector2(-d.y, d.x).multiplyScalar(7.6);
  const back = d.clone().multiplyScalar(1.2);
  return {
    start: mother.start.clone().add(side).add(back),
    drink: mother.drink.clone().add(side).addScaledVector(d, -.35),
    bankYaw: mother.bankYaw,
    calf: true,
  };
}

function setup(land, shot) {
  if (shot === 'giraffes') {
    const routes = [giraffeRoute(0), giraffeRoute(1)];
    return { shot, kind: 'giraffe_motions', routes, centre: new THREE.Vector2(),
      formation: routes.map(route => new THREE.Vector2(route.origin.x, route.origin.z)),
      members: ['giraffe_motions', 'giraffe_calf'], yaw: routes[0].yaw, seed: 21721, initialState: 'idle', animals: null };
  }
  const lake = land.lakeNear(...TARN.at)?.lk;
  if (!lake) return null;
  const birds = shot === 'flamingos', kind = birds ? 'flamingo' : 'elephant_b';
  const routes = Array.from({ length: birds ? 5 : 3 }, (_, i) => birds ? birdRoute(lake, i) : elephantRoute(lake, i));
  if (!birds) routes.push(calfRoute(routes[1]));
  const centre = new THREE.Vector2(lake.x, lake.z);
  const formation = routes.map(route => {
    const p = birds ? route.curve.getPointAt(route.progress) : route.start;
    return new THREE.Vector2(p.x - centre.x, (birds ? p.z : p.y) - centre.y);
  });
  return { shot, lake, kind, routes, centre, formation, members: routes.map((_, i) => !birds && i === 3 ? 'elephant_calf' : kind),
    yaw: 0, seed: 517428, animals: null };
}

function giraffeRoute(i) {
  const fx = Math.cos(SAVANNA2_START_ANGLE), fz = Math.sin(SAVANNA2_START_ANGLE);
  const depth = i ? 16.6 : 15.2, across = i ? 1.55 : -1.55;
  const origin = new THREE.Vector3(fx * depth - fz * across, 0, fz * depth + fx * across);
  const points = Array.from({ length: 32 }, (_, j) => {
    const a = j / 32 * TAU, along = 1.28 * (1 - Math.cos(a));
    const side = Math.sin(a) * (i ? .78 : 1.05);
    return new THREE.Vector3(origin.x + fx * along - fz * side, 0, origin.z + fz * along + fx * side);
  });
  return { origin, yaw: Math.atan2(-fz, fx), curve: new THREE.CatmullRomCurve3(points, true), progress: 0 };
}

function makeRipples(group) {
  const geometry = new THREE.RingGeometry(.83, 1, 40).rotateX(-Math.PI / 2);
  const pool = Array.from({ length: 10 }, () => {
    const material = new THREE.MeshBasicMaterial({
      color: '#c0eadf', transparent: true, depthWrite: false, opacity: 0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 2;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, age: 0, size: 0 };
  });
  let next = 0;
  return {
    start(x, y, z, size) {
      const ring = pool[next++ % pool.length];
      ring.age = 0; ring.size = size;
      ring.mesh.position.set(x, y, z);
      ring.mesh.scale.setScalar(size * .2);
      ring.mesh.material.opacity = .55;
      ring.mesh.visible = true;
    },
    update(dt, visible) {
      for (const ring of pool) {
        const { mesh } = ring;
        if (!mesh.visible) continue;
        const t = (ring.age += dt) / 1.65;
        if (!visible || t >= 1) { mesh.visible = false; continue; }
        mesh.scale.setScalar(ring.size * (.2 + 1.1 * t));
        mesh.material.opacity = .55 * (1 - t) ** 2;
      }
    },
  };
}

// Two small casts use the same animation mixer, ground placement and audio as the regular wildlife.
export function createWildlifeScenes({ group, getLand, groundAt, build, drop, play }) {
  const pathPoint = new THREE.Vector3(), tangent = new THREE.Vector3();
  const contact = new THREE.Vector3(), otherFoot = new THREE.Vector3();
  let herd = null, ripples;

  function reset() {
    if (herd) drop(herd);
    herd = null;
    ripples?.update(0, false);
  }

  function follow(a, route, walk, speed, dt, idleRate = 1) {
    const p = a.body.position;
    if (walk) route.progress = (route.progress + speed * dt / route.curve.getLength()) % 1;
    route.curve.getPointAt(route.progress, pathPoint);
    route.curve.getTangentAt(route.progress, tangent);
    p.set(pathPoint.x, groundAt(pathPoint.x, pathPoint.z), pathPoint.z);
    a.body.rotation.y = Math.atan2(tangent.x, tangent.z);
    a.state = walk ? 'walk' : 'idle';
    play(a, a.state, speed);
    if (!walk && a.now) a.now.timeScale *= idleRate;
    a.mixer.update(dt);
  }

  // Cozy pace (owner 2026-11-18): slower stride (legs follow the ground speed), longer unhurried walks, calmer idle.
  function giraffe(a, route, i, dt) {
    // Calm and out of step (owner 2026-11-18 "move slow, no sync movements"): each giraffe has its own walk length, rest and speed.
    const motion = a.scenicMotion ??= { time: i ? 11.3 : 3.9 };
    motion.time += dt;
    follow(a, route, motion.time % (22 + i * 5.5) < 5 + i * 1.3, .29 + i * .045, dt, .55);
  }

  function bird(a, route, i, dt, waterVisible) {
    const motion = a.scenicMotion ??= { time: i * 5.3, feet: FOOT_NAMES.map(n => a.body.getObjectByName(n)) };
    motion.time += dt;
    const period = 14 + 2.6 * i, walk = motion.time % period < period * (.34 + .05 * (i % 3));   // each bird: own rhythm, mostly standing
    follow(a, route, walk, .19 + i * .026, dt, .6);
    if (waterVisible) updateFootfalls(a, walk ? a.acts.walk : null, () => {
      const [left, right] = motion.feet;
      if (!left || !right) return;
      left.getWorldPosition(contact); right.getWorldPosition(otherFoot);
      if (otherFoot.y < contact.y) contact.copy(otherFoot);
      ripples.start(contact.x, herd.lake.level + .06, contact.z, .48);
    });
  }

  function elephant(a, route, i, dt, waterVisible) {
    const calf = !!route.calf;   // keeps pace and timing with the middle adult; stands while it drinks (no drinking clip)
    if (calf) i = 1;
    const motion = a.scenicMotion ??= {
      time: -i * 5.2, tip: a.body.getObjectByName(DRINK_TIP), inWater: false,   // staggered arrival, so they never walk or drink in step
    };
    const speed = (calf ? herd.animals[1].speed : a.speed) * (.5 + .035 * i), travel = route.start.distanceTo(route.drink) / speed;
    const turn = 5 + .8 * i, drink = 13.5 + 3.7 * i, rest = 4 + 3.3 * i, period = 2 * (travel + turn) + drink + rest;
    motion.time = motion.time >= 0 ? (motion.time + dt) % period : motion.time + dt;
    let t = motion.time;
    const inYaw = Math.atan2(route.drink.x - route.start.x, route.drink.y - route.start.y);
    let progress = 0, yaw = inYaw, state = 'idle', drinkTime = 0;
    if (t >= 0 && t < travel) {
      progress = t / travel;
      yaw = inYaw + (route.bankYaw - inYaw) * THREE.MathUtils.smoothstep(progress, .65, 1);
      state = 'walk';
    } else if (t >= travel) {
      progress = 1;
      yaw = route.bankYaw;
      t -= travel;
      if (t < drink) {
        state = 'eat';
        drinkTime = t;
      } else if ((t -= drink) < turn) {
        yaw = route.bankYaw + (inYaw + Math.PI - route.bankYaw) * ease(t / turn);
        state = 'walk';
      } else if ((t -= turn) < travel) {
        yaw = inYaw + Math.PI;
        progress = 1 - t / travel;
        state = 'walk';
      } else if ((t -= travel) < turn) {
        progress = 0;
        yaw = inYaw + Math.PI * (1 + ease(t / turn));
        state = 'walk';
      } else {
        progress = 0;
      }
    }

    const p = a.body.position;
    p.x = THREE.MathUtils.lerp(route.start.x, route.drink.x, progress);
    p.z = THREE.MathUtils.lerp(route.start.y, route.drink.y, progress);
    p.y = groundAt(p.x, p.z);
    a.body.rotation.y = yaw;
    if (calf && state === 'eat') state = 'idle';
    a.state = state;
    const turning = state === 'walk' && (progress === 0 || progress === 1);
    play(a, state, turning ? speed * .65 : speed);
    if (state === 'eat') {
      // Use the authored reach and curl, lingering with the trunk down before lifting it.
      const act = a.acts.eat, duration = act.getClip().duration;
      const hold = 1.2, secondsToWater = (.975 - .755) * duration / .85;
      const time = drinkTime % (duration / .85 + hold);
      const sample = time < secondsToWater ? time : Math.max(secondsToWater, time - hold);
      act.timeScale = 0;
      act.time = (.755 * duration + sample * .85) % duration;
    }
    a.mixer.update(dt);
    let wet = false;
    if (state === 'eat' && waterVisible && motion.tip) {
      motion.tip.getWorldPosition(contact);
      wet = contact.y <= herd.lake.level + .03 && Number.isFinite(getLand().waterAt(contact.x, contact.z));
      if (wet && !motion.inWater) ripples.start(contact.x, herd.lake.level + .06, contact.z, 1.05);
    }
    motion.inWater = wet;
  }

  function update(camera, dt, shot, waterVisible) {
    if (herd && herd.shot !== shot) reset();
    const [x, z] = shot === 'giraffes' ? [0, 0] : TARN.at;
    if (Math.hypot(camera.position.x - x, camera.position.z - z) > 135 || camera.position.y > 100) {
      reset();
      return;
    }
    if (!herd) {
      herd = setup(getLand(), shot);
      if (!herd) return;
      if (herd.lake) ripples ??= makeRipples(group);
      build(herd);
      return;
    }
    ripples?.update(dt, waterVisible);
    const animate = shot === 'giraffes' ? giraffe : shot === 'flamingos' ? bird : elephant;
    herd.animals?.forEach((animal, i) => animate(animal, herd.routes[i], i, dt, waterVisible));
  }

  return { reset, update, get herd() { return herd; } };
}
