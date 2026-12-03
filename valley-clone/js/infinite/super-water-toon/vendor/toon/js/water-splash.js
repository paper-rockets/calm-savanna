// Realistic white-water spray for hulls and floats, drawn as lit camera-facing cards.
// Three kinds: CLUMP = dense spray sheets that tear into holes as they age, DROP = fine droplets
// streaked along their speed (like a camera shutter), MIST = the slow veil that hangs behind.
// Particles live in world space, so a fast hull runs out of its own spray (the V seen from above).
import * as THREE from 'three';
export const DROP = 0, CLUMP = 1, MIST = 2;
// air drag: sideways and up/down separately (a sheet keeps climbing; it mostly loses its sideways throw)
const GRAVITY = [9.81, 8, .35], DRAG = [.3, 1.7, 2.6], LIFT_DRAG = [0, .55, 1.5], GROW = [0, 1.8, 2.4];

export function createWaterSplash(scene, light, { cap = 8000 } = {}) {
  const pos = new Float32Array(cap*3), vel = new Float32Array(cap*3), data = new Float32Array(cap*4);
  const life = new Float32Array(cap), size0 = new Float32Array(cap), floor = new Float32Array(cap);
  let n = 0;
  const uStrength = { value: 1 };   // Toon editor 'Splash strength': scales how many particles each emit makes
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const attrs = [['iPos', pos, 3], ['iVel', vel, 3], ['iData', data, 4], ['iFloor', floor, 1]].map(([name, array, size]) => {
    const a = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a); return a;
  });
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uShutter: { value: 1/45 }, uSunDir: light.uSunDir, uSunColor: light.uSunColor, uAmbient: light.uAmbient,
      uTint: { value: new THREE.Color(.96, .98, 1) } },
    vertexShader: /* glsl */`
      attribute vec3 iPos, iVel; attribute vec4 iData; attribute float iFloor;
      uniform float uShutter;
      varying vec2 vUv; varying vec4 vData; varying float vFade, vUp, vAbove; varying vec3 vDir;
      void main() {
        vUv = position.xy; vData = iData;
        float type = iData.w, size = iData.y;
        vec4 c = viewMatrix*vec4(iPos, 1.);
        vec2 v = (viewMatrix*vec4(iVel, 0.)).xy;
        float sp = length(v);
        vec2 dir = sp > 1e-3 ? v/sp : vec2(0., 1.);
        // droplets streak along their path; sheets smear a little; mist turns at random
        float stretch = type < .5 ? sp*uShutter : (type < 1.5 ? sp*uShutter*.45 : 0.);
        if (type > 1.5) { float a = iData.z*6.2832 + iData.x*(iData.z - .5); dir = vec2(cos(a), sin(a)); }
        vec2 offset = vec2(dir.y, -dir.x)*position.x*size + dir*position.y*(size + stretch);   // (right, along): keeps the card facing the camera
        c.xy += offset;
        vUp = offset.y/(size + stretch);
        vAbove = iPos.y + (transpose(mat3(viewMatrix))*vec3(offset, 0.)).y - iFloor;   // this spot's height above the water it left
        vFade = smoothstep(.5, 4., -c.z);          // never a card right against the lens
        vDir = normalize(iPos - cameraPosition);
        gl_Position = projectionMatrix*c;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir, uSunColor, uAmbient, uTint;
      varying vec2 vUv; varying vec4 vData; varying float vFade, vUp, vAbove; varying vec3 vDir;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
      // Toon look: hard edges, flat white in 2-3 steps, one coarse noise octave, no soft alpha, no sun glow.
      void main() {
        float age = vData.x, seed = vData.z, type = vData.w, r = length(vUv);
        if (r > 1. || vFade < .5) discard;
        float a = 1., shade = 1.;
        if (type < .5) {
          if (r > .8*(1. - age*.5)) discard;                       // flat round dot
          shade = .9;
        } else if (type < 1.5) {
          vec2 cell = floor(vUv*3. + seed*31.);                    // coarse grid: chunky lumps
          float lump = hash(cell);
          float body = r + (lump - .5)*.5;
          float tear = hash(floor(vUv*4. + seed*13.));             // holes open with age
          if (body > .85 || tear < age*.9) discard;
          shade = vUp > .25 ? 1. : (vUp > -.35 ? .86 : .72);       // 3 flat steps
        } else {
          if (r > .85*smoothstep(0., .15, age)*(1. - age*.6)) discard;   // flat puff that shrinks away
          a = .45; shade = .92;
        }
        // big cards end where they reach the sea (hard cut, no soft fade)
        if (type > .5 && vAbove < (type > 1.5 ? .4 : .17)) discard;
        vec3 light = uAmbient*.6 + uSunColor*max(uSunDir.y, 0.)*.35 + .08;
        vec3 col = uTint*light*shade;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);

  // floorY = water height where it starts: drops and sheets end when they fall back in
  function emit(type, x, y, z, vx, vy, vz, size, lifeS, floorY = y - .05) {
    if (type === MIST) return;   // the big translucent round puffs were rejected: no mist cards
    for (let m = whole1(uStrength.value); m-- > 0;) put(type, x, y, z, vx, vy, vz, size, lifeS, floorY);
  }
  function put(type, x, y, z, vx, vy, vz, size, lifeS, floorY) {
    const i = n < cap ? n++ : (Math.random()*cap) | 0;
    pos[i*3] = x; pos[i*3 + 1] = y; pos[i*3 + 2] = z;
    vel[i*3] = vx; vel[i*3 + 1] = vy; vel[i*3 + 2] = vz;
    data[i*4] = 0; data[i*4 + 1] = size; data[i*4 + 2] = Math.random(); data[i*4 + 3] = type;
    life[i] = lifeS; size0[i] = size; floor[i] = floorY;
  }
  function whole1(x) { return Math.floor(x) + (Math.random() < x % 1 ? 1 : 0); }
  function kill(i) {
    const j = --n;
    if (i === j) return;
    for (let c = 0; c < 3; c++) { pos[i*3 + c] = pos[j*3 + c]; vel[i*3 + c] = vel[j*3 + c]; }
    for (let c = 0; c < 4; c++) data[i*4 + c] = data[j*4 + c];
    life[i] = life[j]; size0[i] = size0[j]; floor[i] = floor[j];
  }
  function update(dt) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, .05);
    for (let i = 0; i < n; i++) {
      const type = data[i*4 + 3], age = data[i*4] + dt/life[i];
      const y = pos[i*3 + 1];
      if (age >= 1 || (type !== MIST && y < floor[i] - size0[i]*.6 && vel[i*3 + 1] < 0)) { kill(i); i--; continue; }
      data[i*4] = age;
      const drag = Math.exp(-DRAG[type]*dt);
      vel[i*3] *= drag; vel[i*3 + 2] *= drag;
      vel[i*3 + 1] = vel[i*3 + 1]*Math.exp(-LIFT_DRAG[type]*dt) - GRAVITY[type]*dt;
      for (let c = 0; c < 3; c++) pos[i*3 + c] += vel[i*3 + c]*dt;
      if (type === MIST && pos[i*3 + 1] < floor[i] + size0[i]*.3) { pos[i*3 + 1] = floor[i] + size0[i]*.3; vel[i*3 + 1] = Math.max(0, vel[i*3 + 1]); }
      data[i*4 + 1] = size0[i]*(1 + GROW[type]*age);
    }
    for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n*a.itemSize); a.needsUpdate = true; }
    geometry.instanceCount = n;
  }
  function clear() { n = 0; geometry.instanceCount = 0; }
  return { mesh, emit, update, clear, uStrength, get count() { return n; } };
}

// A small random number in [a, b).
export const rand = (a, b) => a + (b - a)*Math.random();
// Whole count from a fractional rate (keeps low rates smooth across frames).
export const whole = x => Math.floor(x) + (Math.random() < x % 1 ? 1 : 0);

// Waves slapping a hull: where the water climbs the hull faster than `min` m/s, throw a splash
// up and out from that spot. contacts: [{ x, z, water, hull, ox, oz }] (ox/oz = outward, unit length).
export function createSlaps(splash, { min = .45, scale = 1 } = {}) {
  const previous = [];
  return function update(dt, contacts, gain = 1) {
    if (!(dt > 0)) return 0;
    let impact = 0;
    contacts.forEach((p, i) => {
      const rel = p.water - p.hull, rise = previous[i] === undefined ? 0 : (rel - previous[i])/dt;
      previous[i] = rel;
      const hit = (rise - min)*gain;
      if (hit <= 0) return;
      impact = Math.max(impact, Math.min(1, hit*.6));
      const k = Math.min(hit, 2.5)*scale;
      for (let c = whole(k*300*dt); c-- > 0;) {
        const out = rand(.4, 1.6)*k, up = rand(1.2, 3.4)*Math.sqrt(k), s = rand(-.5, .5);
        splash.emit(CLUMP, p.x + p.ox*.1 - p.oz*s, p.water + .05, p.z + p.oz*.1 + p.ox*s, p.ox*out - p.oz*s, up, p.oz*out + p.ox*s, rand(.12, .3)*scale, rand(.5, .8), p.water);
      }
      for (let c = whole(k*800*dt); c-- > 0;) {
        const out = rand(.6, 2.4)*k, up = rand(1.5, 4.5)*Math.sqrt(k), s = rand(-.6, .6);
        splash.emit(DROP, p.x + p.ox*.1 - p.oz*s, p.water + .05, p.z + p.oz*.1 + p.ox*s, p.ox*out - p.oz*s*2, up, p.oz*out + p.ox*s*2, rand(.012, .035)*scale, rand(.7, 1.1), p.water);
      }
    });
    return impact;
  };
}
