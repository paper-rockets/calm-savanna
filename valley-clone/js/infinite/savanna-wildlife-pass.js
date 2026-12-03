import * as THREE from 'three';

// One family or small group crosses the view, then leaves the scene empty for a while.
const PASSES = [
  ['giraffe_motions', 2], ['elephant_b', 3], ['zebra', 4],
  ['rhino_rebuilt', 2], ['baboon', 3], ['hippo_a', 2],
];

export function includeCalf(kind, members) {
  if (kind.startsWith('giraffe_')) members.push('giraffe_calf');
  if (kind.startsWith('elephant_')) members.push('elephant_calf');
}

export function createWildlifePass({ groundAt, goodGround, build, drop, play, rng, seed }) {
  const r = rng(seed + 283), forward = new THREE.Vector3(), viewPoint = new THREE.Vector3();
  let encounter = null, index = 0, wait = 2.5;
  const up = new THREE.Vector3(0, 1, 0), localUp = new THREE.Vector3();
  const parentRotation = new THREE.Quaternion(), glanceRotation = new THREE.Quaternion();
  const heads = { giraffe_motions: 'Giraffe_Neck_TopSHJnt_021',
    giraffe_calf: 'Giraffe_Neck_TopSHJnt_021', zebra: 'Bip01_Head_025', elephant_b: 'head1_head_014' };

  function reset() {
    // drop the herd (was drop(encounter), which removed nothing: a group cut short, e.g. by moving the camera, stayed
    // on screen frozen mid-step for good; owner 2026-11-20 "giraffes don't move")
    if (encounter) drop(encounter.herd);
    encounter = null;
    wait = 2.5;
  }

  function plan(camera) {
    const cam = camera.position;
    const height = cam.y - groundAt(cam.x, cam.z);
    camera.getWorldDirection(forward);
    const horizontal = Math.hypot(forward.x, forward.z);
    if (height > 36 || horizontal < .5 || forward.y > .48) return null;
    const fx = forward.x / horizontal, fz = forward.z / horizontal;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanH = tanV * camera.aspect;
    const [kind, count] = globalThis.__passPick ?? PASSES[index % PASSES.length];   // __passPick: animal sandbox behaviour test ([kind, count])
    const members = Array(count).fill(kind);
    includeCalf(kind, members);
    const sign = index % 2 ? -1 : 1;
    const across = new THREE.Vector2(-fz * sign, fx * sign);
    for (const depth of [22, 31, 43, 56]) {
      if (depth * tanH > 53) continue;
      const center = new THREE.Vector2(cam.x + fx * depth, cam.z + fz * depth);
      viewPoint.set(center.x, groundAt(center.x, center.y) + 1.2, center.y).project(camera);
      if (Math.abs(viewPoint.y) > .88 || viewPoint.z >= 1) continue;
      // Room for each member to begin and end just beyond the frame edge.
      const width = Math.max(8, depth * tanH) + 9;
      const start = center.clone().addScaledVector(across, -width);
      const finish = center.clone().addScaledVector(across, width);
      const terrainSamples = [start, start.clone().lerp(center, .5), center, center.clone().lerp(finish, .5), finish];
      if (!terrainSamples.every(p => goodGround(p.x, p.y))) continue;
      const spacing = kind.startsWith('elephant') ? 3.7 : 2.8;
      const formation = members.map((_, i) => {
        const trail = i * spacing + r() * .9;
        const lane = (i % 2 ? 1 : -1) * (.8 + r() * 2.1);
        return new THREE.Vector2(-across.x * trail + fx * lane, -across.y * trail + fz * lane);
      });
      const herd = { kind, members, home: start, centre: start.clone(), formation,
        animals: null, yaw: Math.atan2(across.x, across.y), seed: Math.floor(r() * 1e9) };
      return { herd, start, across, width, origin: cam.clone() };
    }
    return null;
  }

  function update(camera, dt) {
    if (!encounter) {
      if ((wait -= dt) > 0) return;
      encounter = plan(camera);
      if (encounter) { index++; build(encounter.herd); }
      else wait = 2;
      return;
    }
    const { herd, start, across, width, origin } = encounter;
    if (camera.position.distanceToSquared(origin) > 55 ** 2) { reset(); return; }
    if (!herd.animals?.length) {
      encounter.loadTime = (encounter.loadTime ?? 0) + dt;
      if (encounter.loadTime > 12) reset();
      return;
    }
    let allExited = true;
    for (const [i, a] of herd.animals.entries()) {
      // Each animal decides when to stop, including where it is relative to the edge of the shot.
      const trail = -a.off.dot(across);
      const pass = a.pass ??= { distance: 0, pauseAt: width * (.82 + a.r() * .37) + trail,
        pause: 2.5 + a.r() * 4.5, baseSpeed: Math.min(1.18, a.speed) * .72 * (.82 + a.r() * .3),   // cozy: slower, each animal its own pace and pause
        head: heads[a.kind] ? a.body.getObjectByName(heads[a.kind]) : null,
        gaze: 0, beforeGaze: null };
      if (i >= 2 && herd.kind === 'zebra') pass.pause = 0;
      const done = pass.distance - trail > width * 2 + 5;
      a.body.visible = !done;
      if (done) continue;
      allExited = false;

      // Curious (owner 2026-11-18): one animal in about half the groups, not the leader, wanders over to the camera,
      // stands about 9 m away looking into it for a while, then turns back and rejoins the walk.
      if (pass.curious === undefined) {
        pass.curious = i > 0 && !herd.animals.some(o => o.pass?.curious) && (r() < .55 || globalThis.__forceCurious);   // __forceCurious: test hook (tools/cozy-check.mjs)
        pass.near = 0;
        if (pass.curious) pass.pause = 15 + r() * 8;
      }
      const looking = pass.pause > 0 && pass.distance >= pass.pauseAt;
      if (looking && (!pass.curious || pass.near >= 1)) pass.pause -= dt;   // the curious one's look starts once it has arrived
      const leader = herd.animals[i - 1]?.pass;
      const extra = leader ? THREE.MathUtils.clamp((leader.distance - pass.distance) * .22, -.16 * pass.baseSpeed, .18 * pass.baseSpeed) : 0;
      const speed = looking ? 0 : Math.max(.3, pass.baseSpeed + extra);
      pass.distance += speed * dt;
      const p = a.body.position;
      p.x = start.x + across.x * pass.distance + a.off.x;
      p.z = start.y + across.y * pass.distance + a.off.y;
      let facing = herd.yaw, drifting = false;
      if (pass.curious) {
        const want = looking ? 1 : 0, prev = pass.near, dx = camera.position.x - p.x, dz = camera.position.z - p.z, d = Math.hypot(dx, dz);
        // Walk over and back at walking pace (Gemini review 2026-11-21: a fixed 7 s glide over ~18 m peaked near 4 m/s
        // with the legs at a slow walk, so the feet skated): the eased path's top speed is 1.5 x span / time, so
        // time = 1.25 x span keeps it at about 1.2 m/s.
        const T = Math.max(7, 1.25 * (pass.span || 0));
        pass.near = want > prev ? Math.min(want, prev + dt / T) : Math.max(want, prev - dt / T);
        drifting = pass.near !== want;
        if (pass.near > 0) {
          // stops 11 m ahead of the lens, a little to the side it came from, so it is always inside the picture
          camera.getWorldDirection(forward);
          const hz = Math.hypot(forward.x, forward.z) || 1, fx = forward.x / hz, fz = forward.z / hz;
          const side = Math.sign(dx * fz - dz * fx) || 1;   // which side of the view axis the animal is on
          // Stop at the nearest spot where the whole animal, hooves to head, is inside the picture (owner 2026-11-20:
          // on a tall phone screen the old fixed 11 m stop put it below the bottom edge with only its head showing).
          let stop = 30, tx = 0, tz = 0;
          const tall = (a.m.height || 3) * 1.05;
          for (let s = 9; s <= 30; s += 1) {
            const x = camera.position.x + fx * s - fz * side * s * .12, z = camera.position.z + fz * s + fx * side * s * .12, g = groundAt(x, z);
            const feet = viewPoint.set(x, g, z).project(camera).y, top = viewPoint.set(x, g + tall, z).project(camera).y;
            stop = s; tx = x; tz = z;
            if (feet > -.82 && top < .8) break;
          }
          pass.span = Math.hypot(tx - p.x, tz - p.z);
          const e = pass.near * pass.near * (3 - 2 * pass.near);
          p.x += (tx - p.x) * e; p.z += (tz - p.z) * e;
        }
        const toCam = Math.atan2(dx, dz), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
        let aim = herd.yaw + wrap(toCam - herd.yaw) * pass.near;
        // while walking over or back it faces the way it is going (Gemini review 2026-11-21: on the way back it slid
        // sideways and backwards, still facing the group's direction), and turns smoothly
        const mx = p.x - (pass.px ?? p.x), mz = p.z - (pass.pz ?? p.z);
        if (drifting && dt > 0 && Math.hypot(mx, mz) / dt > .15) aim = Math.atan2(mx, mz);
        pass.yaw ??= herd.yaw;
        pass.yaw += wrap(aim - pass.yaw) * (1 - Math.exp(-dt * 3));
        facing = pass.yaw;
      }
      a.body.rotation.y = facing;
      p.y = groundAt(p.x, p.z);
      a.state = looking && !drifting ? 'idle' : 'walk';
      // legs follow how fast the body really moves (route plus the curious detour)
      const moved = pass.px === undefined || dt <= 0 ? speed : Math.hypot(p.x - pass.px, p.z - pass.pz) / dt;
      pass.px = p.x; pass.pz = p.z;
      play(a, a.state, drifting ? Math.min(moved, 3) : speed);
      const { head } = pass;
      if (head && pass.beforeGaze) head.quaternion.copy(pass.beforeGaze);
      a.mixer.update(dt);
      if (head) {
        const angle = Math.atan2(camera.position.x - p.x, camera.position.z - p.z) - a.body.rotation.y;
        const gaze = looking ? THREE.MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -.27, .27) : 0;
        pass.gaze = THREE.MathUtils.damp(pass.gaze, gaze, 4, dt);
        if (Math.abs(pass.gaze) > .001) {
          pass.beforeGaze ??= new THREE.Quaternion();
          pass.beforeGaze.copy(head.quaternion);
          head.parent.getWorldQuaternion(parentRotation).invert();
          localUp.copy(up).applyQuaternion(parentRotation);
          head.quaternion.premultiply(glanceRotation.setFromAxisAngle(localUp, pass.gaze));
        } else pass.beforeGaze = null;
      }
    }
    if (globalThis.__forceCurious) globalThis.__passDebug = herd.animals.map(a => a.pass && { c: a.pass.curious, n: +a.pass.near?.toFixed(2), d: +a.pass.distance.toFixed(1), at: +a.pass.pauseAt.toFixed(1), z: +a.pass.pause.toFixed(1), cam: +Math.hypot(camera.position.x - a.body.position.x, camera.position.z - a.body.position.z).toFixed(1), vis: a.body.visible });
    if (allExited) {
      reset();
      wait = 13 + r() * 15;
    }
  }

  return { reset, update, get herd() { return encounter?.herd ?? null; } };
}
