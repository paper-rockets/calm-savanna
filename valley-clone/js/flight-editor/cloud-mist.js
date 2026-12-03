import * as THREE from 'three';

// Cloud Immersion & Exit Mist, ported from Trees Terrains (weather.js initMist + main.js cloud check / exit puffs).
// Inside a low cumulus or cumulus tower: white screen fog (drifting blobs) + white edge haze. Leaving a cloud: haze fades out
// over "Exit haze duration", and a burst of soft puffs is left behind the plane.
// In Trees Terrains the two screen layers are hidden in the page (display:none), so there only the puffs ever showed;
// here they are real, but the whole system is off by default (p.cloudMistEffect = false), as in Trees Terrains.
const MIST_COUNT = 200, FOG_BLOB_COUNT = 8;

export function createCloudMist(scene, camera, p, clouds) {
  // exit puffs: one pool of camera-facing soft puffs (Trees Terrains: 7 overlapping round blobs on a 128 px canvas)
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.globalCompositeOperation = 'lighter';
  for (const [bx, by, br] of [[64, 64, 52], [42, 50, 38], [82, 55, 36], [58, 78, 32], [72, 40, 30], [48, 60, 34], [76, 72, 28]]) {
    const gr = g.createRadialGradient(bx, by, 0, bx, by, br);
    gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.35, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MIST_COUNT);
  inst.name = 'cloud_exit_puffs'; inst.frustumCulled = false; inst.visible = false;
  const col = new THREE.Color(0, 0, 0), dummy = new THREE.Object3D(), m4 = new THREE.Matrix4();
  for (let i = 0; i < MIST_COUNT; i++) inst.setColorAt(i, col);
  dummy.position.set(0, -9999, 0); dummy.scale.setScalar(.01); dummy.updateMatrix();
  for (let i = 0; i < MIST_COUNT; i++) inst.setMatrixAt(i, dummy.matrix);
  scene.add(inst);
  const pool = Array.from({ length: MIST_COUNT }, () => ({ pos: new THREE.Vector3(0, -9999, 0), vel: new THREE.Vector3(), life: 0, maxLife: 3, scale: .1, rot: 0 }));
  const nose = new THREE.Vector3(), wingR = new THREE.Vector3();
  const reducedMotion = matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let spawnIndex = 0, lastPuffAt = -Infinity, time = 0;

  // screen fog: drifting white blobs drawn at half size, plus a white edge haze
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = 128;
  { const s = sprite.getContext('2d'), gr = s.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1.0)'); gr.addColorStop(0.3, 'rgba(250,252,255,0.55)'); gr.addColorStop(0.65, 'rgba(245,250,255,0.15)'); gr.addColorStop(1, 'rgba(240,248,255,0)');
    s.fillStyle = gr; s.fillRect(0, 0, 128, 128); }
  const blobs = Array.from({ length: FOG_BLOB_COUNT }, () => ({ x: Math.random(), y: Math.random(), radius: .18 + Math.random() * .28, driftX: (Math.random() - .5) * .04, driftY: (Math.random() - .5) * .025, phase: Math.random() * Math.PI * 2, opacity: .25 + Math.random() * .35 }));
  const fogCanvas = document.createElement('canvas');
  fogCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;opacity:0';
  const edge = document.createElement('div');
  edge.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1;opacity:0;background:radial-gradient(ellipse at center,rgba(244,248,255,0) 35%,rgba(244,248,255,.55) 70%,rgba(244,248,255,.95) 100%)';
  for (const el of [fogCanvas, edge]) { el.setAttribute('aria-hidden', 'true'); el.dataset.cloudMist = el === edge ? 'edge' : 'fog'; }
  document.body.append(fogCanvas, edge);
  const fogCtx = fogCanvas.getContext('2d');
  const size = () => { fogCanvas.width = Math.ceil(innerWidth / 2); fogCanvas.height = Math.ceil(innerHeight / 2); };
  size(); addEventListener('resize', size);

  let immersion = 0, exitTimer = 0, wasInside = false, insideLastFrame = false;

  function inside(pos) {
    if (!p.showClouds) return false;
    const low = clouds.instClouds;
    if (p.cloudsLow && low?.visible) {
      // the whole puffy volume, as Trees Terrains (low layer drawn 2.25x its base radius; height squashed 1.8x)
      const r = 125 * (p.cloudsLowSize || 1) * 2.25, rr = r * r, n = low.count;
      for (let i = 0; i < n; i++) {
        low.getMatrixAt(i, m4); const e = m4.elements, dx = pos.x - e[12], dy = (pos.y - e[13]) * 1.8, dz = pos.z - e[14];
        if (dx * dx + dy * dy + dz * dz < rr) return true;
      }
    }
    if (p.cloudsHigh && clouds.instHighClouds?.visible) {
      const r = 160 * (p.cloudsHighSize || 1), rr = r * r;
      for (const mesh of clouds.highMeshes || []) {
        if (!mesh?.visible) continue;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m4); const e = m4.elements, dx = pos.x - e[12], dy = (pos.y - e[13]) * 1.2, dz = pos.z - e[14];
          if (dx * dx + dy * dy + dz * dz < rr) return true;
        }
      }
    }
    return false;
  }

  function spawnPuffs(pos, quat) {
    if (!p.cloudExitPuffs || time - lastPuffAt < .35) return;
    lastPuffAt = time;
    nose.set(0, 0, -1).applyQuaternion(quat).normalize(); wingR.set(1, 0, 0).applyQuaternion(quat).normalize();
    const want = Math.round(p.cloudExitPuffCount ?? 16), n = reducedMotion ? Math.min(7, want) : want;
    for (let i = 0; i < n; i++) {
      const q = pool[spawnIndex]; spawnIndex = (spawnIndex + 1) % MIST_COUNT;
      const lateral = (Math.random() - .5) * 2, vertical = (Math.random() - .35) * 2;
      q.pos.copy(pos).addScaledVector(nose, -3.5 - Math.random() * 8).addScaledVector(wingR, lateral * 8); q.pos.y += vertical * 5;
      q.vel.copy(nose).multiplyScalar(-4 - Math.random() * 5).addScaledVector(wingR, lateral * 3.5); q.vel.y = 2.5 + Math.random() * 4 + vertical;
      q.life = .0001; q.maxLife = (.82 + Math.random() * .3) * (p.cloudExitPuffLife ?? 1);
      q.scale = (13 + Math.random() * 13) * (p.cloudExitPuffScale ?? 1); q.rot = Math.random() * Math.PI * 2;
    }
  }

  function updatePuffs(dt) {
    inst.visible = !!p.cloudMistEffect && !!p.cloudExitPuffs;
    if (!inst.visible) return;
    let changed = false;
    for (let i = 0; i < MIST_COUNT; i++) {
      const q = pool[i]; if (q.life <= 0) continue;
      q.life += dt; changed = true;
      if (q.life >= q.maxLife) { q.life = 0; dummy.position.set(0, -9999, 0); dummy.quaternion.identity(); dummy.scale.setScalar(.01); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); inst.setColorAt(i, col.setRGB(0, 0, 0)); continue; }
      const k = q.life / q.maxLife, fade = Math.pow(1 - k, 1.7);
      q.pos.addScaledVector(q.vel, dt); q.vel.y += .75 * dt; q.rot += dt * .45;
      dummy.position.copy(q.pos); dummy.quaternion.copy(camera.quaternion); dummy.rotateZ(q.rot);
      const s = q.scale * (.72 + k * 1.35); dummy.scale.set(s, s, 1); dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix); inst.setColorAt(i, col.setRGB(fade, fade * .98, fade * .95));
    }
    if (changed) { inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true; }
  }

  // pos / quat: the plane while flying, the camera otherwise
  function update(dt, pos, quat) {
    time += dt;
    if (!p.cloudMistEffect) {
      immersion = 0; exitTimer = 0; wasInside = insideLastFrame = false;
      fogCanvas.style.opacity = '0'; edge.style.opacity = '0'; updatePuffs(dt); return;
    }
    const isInside = inside(pos);
    if (insideLastFrame && !isInside) spawnPuffs(pos, quat);
    insideLastFrame = isInside;
    if (isInside) { immersion = Math.min(1, immersion + dt * (p.cloudImmersionEnterSpeed ?? 3.5)); wasInside = true; exitTimer = p.cloudExitMistDuration ?? 4; }
    else {
      immersion = Math.max(0, immersion - dt * (p.cloudImmersionExitSpeed ?? 1.8));
      if (wasInside) { exitTimer -= dt; if (exitTimer <= 0) { exitTimer = 0; wasInside = false; } }
    }
    updatePuffs(dt);
    const dur = Math.max(.1, p.cloudExitMistDuration ?? 4), exitK = p.cloudExitHaze && exitTimer > 0 ? exitTimer / dur : 0;
    const fog = (p.cloudImmersionFog ? immersion * (p.cloudImmersionStrength ?? .85) : 0) + exitK * (p.cloudExitHazeStrength ?? .35);
    if (fog > .01) {
      fogCanvas.style.opacity = '1';
      const w = fogCanvas.width, h = fogCanvas.height; fogCtx.clearRect(0, 0, w, h);
      for (const b of blobs) {
        b.x += b.driftX * dt; b.y += b.driftY * dt; b.phase += dt * .5;
        if (b.x < -.35) b.x = 1.35; if (b.x > 1.35) b.x = -.35; if (b.y < -.35) b.y = 1.35; if (b.y > 1.35) b.y = -.35;
        const bx = (b.x + Math.sin(b.phase) * .025) * w, by = (b.y + Math.cos(b.phase * .7) * .018) * h, s = b.radius * Math.max(w, h) * 2;
        fogCtx.globalAlpha = Math.min(1, fog) * b.opacity; fogCtx.drawImage(sprite, bx - s / 2, by - s / 2, s, s);
      }
    } else fogCanvas.style.opacity = '0';
    const vig = (p.cloudImmersionFog ? immersion * (p.cloudImmersionVignette ?? .55) : 0) + exitK * (p.cloudExitVignetteStrength ?? .22);
    edge.style.opacity = Math.min(1, vig).toFixed(3);
  }

  return { update, isInside: inside, get immersion() { return immersion; } };
}
