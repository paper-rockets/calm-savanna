// Savanna audio starts on interaction. The scene and sandbox share the shipped sound catalogue.
import { CALLS, SOUND_DIR, SOUND_FILES, soundGroup as group, soundTakes as takes, animalFootsteps, isolateFootfall } from './savanna-sound-bank.js';
import { updateFootfalls } from './savanna-animal-model.js';
const DIR = SOUND_DIR;
const KEY = 'savannaAudio';
const take = (arr) => arr[Math.floor(Math.random() * arr.length)];

// seconds between calls for one herd (min, extra random)
const GAP = { zebra: [8, 20], elephant: [14, 30], giraffe: [14, 30], rhino: [12, 25], lion: [20, 40], cub: [6, 14], gazelle: [8, 18], hippo: [12, 25], ostrich: [18, 35], flamingo: [30, 30], baboon: [10, 20], leopard: [25, 45], alligator: [30, 50] };   // 2026-11-25: leopard and alligator added (no calls of their own yet; without a gap entry the sound loop crashed every frame)

export function createSavannaAudio({ camera, getLand, getHerds, getMode, editor, phone = false }) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { saved = {}; }
  const set = { on: saved.on ?? true, volume: saved.volume ?? 0.8, wind: saved.wind ?? 0.8, grass: saved.grass ?? 0.8, animals: saved.animals ?? 1, background: saved.background ?? 0.6 };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* private mode */ } };

  let ctx = null, master = null, buses = {}, files = SOUND_FILES, buffers = new Map(), started = false;
  const loops = {};   // name -> { src, gain }

  // ---- files -------------------------------------------------------------------------------------------------
  function load(name) {
    if (!buffers.has(name)) buffers.set(name, fetch(DIR + name + '.mp3').then((r) => r.ok ? r.arrayBuffer() : null)
      .then((b) => b && new Promise((res) => ctx.decodeAudioData(b, res, () => res(null)))).catch(() => null));
    return buffers.get(name);
  }

  // ---- loops -------------------------------------------------------------------------------------------------
  async function startLoop(base, bus, panner = null) {
    const list = takes(base);
    if (!list.length || loops[base]) return loops[base] || null;
    const L = loops[base] = { gain: ctx.createGain(), src: null, panner };
    L.gain.gain.value = 0;
    if (panner) { L.gain.connect(panner); panner.connect(bus); } else L.gain.connect(bus);
    const buf = await load(take(list));
    if (!buf) return L;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.connect(L.gain); src.start(0, Math.random() * buf.duration);   // each loop starts at a random point
    L.src = src;
    return L;
  }
  function level(base, v, time = 0.6) { const L = loops[base]; if (L) L.gain.gain.setTargetAtTime(v, ctx.currentTime, time); }

  // ---- one-shots ---------------------------------------------------------------------------------------------
  function makePanner(ref) {
    const p = ctx.createPanner();
    p.panningModel = phone ? 'equalpower' : 'HRTF';
    p.distanceModel = 'inverse'; p.refDistance = ref; p.maxDistance = 2000; p.rolloffFactor = 1.1;
    return p;
  }
  async function shot(base, bus, vol = 1, at = null, ref = 10, rate = 1, footfall = false) {
    const list = takes(base);
    if (!list.length) return;
    const buf = await load(take(list));
    if (!buf || !started || !set.on || (at && !footfall && at.active && !at.active())) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = footfall ? isolateFootfall(ctx, buf) : buf; src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);   // small pitch change, no two calls alike
    g.gain.value = vol;
    src.connect(g);
    if (at) { const p = makePanner(ref); p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; g.connect(p); p.connect(bus); }
    else g.connect(bus);
    src.start();
    recent.push(base); if (recent.length > 12) recent.shift();
  }
  const recent = [];   // last sounds played (for checks: __savannaAudio.stats())

  // ---- start (first click / tap) -----------------------------------------------------------------------------
  async function start() {
    if (started || !set.on) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    started = true;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    for (const b of ['wind', 'grass', 'animals', 'background']) { buses[b] = ctx.createGain(); buses[b].gain.value = set[b]; buses[b].connect(master); }
    master.gain.setTargetAtTime(set.volume, ctx.currentTime + 0.2, 1.2);   // fade in
    for (const b of ['wind_soft_loop', 'wind_gusty_loop', 'wind_high_loop']) startLoop(b, buses.wind);
    startLoop('grass_rustle_loop', buses.grass);
    startLoop('savanna_day_loop', buses.background);
    startLoop('cicadas_loop', buses.background);
    for (const species of ['elephant', 'giraffe', 'zebra', 'rhino']) for (const name of takes(animalFootsteps(species))) load(name);
  }
  const kick = () => { if (set.on) { if (!started) start(); else if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); } };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, kick, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (set.on) ctx.resume(); });

  function applyOn() {
    btn?.setAttribute('aria-pressed', String(set.on));
    if (btn) btn.style.opacity = set.on ? '1' : '0.65';
    if (!ctx) return;
    if (set.on) { ctx.resume(); master.gain.setTargetAtTime(set.volume, ctx.currentTime, 0.3); }
    else { master.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => { if (!set.on) ctx.suspend(); }, 800); }
  }
  function applyLevels() {
    if (!ctx) return;
    if (set.on) master.gain.setTargetAtTime(set.volume, ctx.currentTime, 0.2);
    for (const b of Object.keys(buses)) buses[b].gain.setTargetAtTime(set[b], ctx.currentTime, 0.2);
  }

  // ---- menu: speaker button next to the music button, and a Sounds folder in the Life tab ------------------------
  let btn = null;
  const music = document.getElementById('top-music-btn');
  const settings = document.getElementById('settings-button');
  const nav = music?.parentElement || settings?.parentElement;
  const inSceneMenu = document.body.classList.contains('painted-savanna-menu');
  if (nav && !inSceneMenu) {
    btn = document.createElement('button');
    btn.id = 'top-nature-btn'; btn.title = 'Savanna sounds on or off'; btn.setAttribute('aria-label', 'Savanna sounds');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
    nav.insertBefore(btn, music ? music.nextSibling : settings);
    btn.addEventListener('click', () => { set.on = !set.on; save(); if (set.on && !started) start(); applyOn(); });
    applyOn();
  }
  const gui = inSceneMenu ? editor?.guis?.sky : editor?.guis?.life;
  if (gui) {
    const f = gui.addFolder(inSceneMenu ? 'Nature sounds' : 'Sounds');
    if (inSceneMenu) {
      f.close();
      const tools = gui.folders.find(folder => folder._title === 'Tools');
      if (tools) tools.domElement.before(f.domElement);
    }
    f.add(set, 'on').name('Sounds on').onChange(() => { save(); if (set.on && !started) start(); applyOn(); }).listen();
    for (const [k, label] of [['volume', 'Volume'], ['wind', 'Wind'], ['grass', 'Grass'], ['animals', 'Animals'], ['background', 'Background']])
      f.add(set, k, 0, 1, 0.01).name(label).onChange(() => { applyLevels(); save(); });
  }

  // ---- every frame --------------------------------------------------------------------------------------------
  const last = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
  let t = 0, speed = 0, nextGust = 6 + Math.random() * 10, nextBird = 90 + Math.random() * 45, nextBrush = 0;
  const herdT = new WeakMap();
  let nextFlock = 22 + Math.random() * 25, lastWildlifeCall = -25;
  const tmpF = { x: 0, y: 0, z: 0 };
  function update(dt, animalsOn = true) {
    if (!started || !set.on || !ctx || ctx.state !== 'running') return;
    dt = Math.min(dt, 0.1); t += dt;
    const p = camera.position, L = getLand?.();
    const ground = L?.height ? L.height(p.x, p.z) : 0;
    const above = Math.max(0, p.y - ground);
    const v = Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) / Math.max(dt, 1e-3);
    speed += (Math.min(v, 60) - speed) * Math.min(1, dt * 3);
    last.x = p.x; last.y = p.y; last.z = p.z;

    // listener follows the camera
    const Ls = ctx.listener, fw = camera.getWorldDirection ? camera.getWorldDirection(tmpVec) : null;
    if (Ls.positionX) { Ls.positionX.value = p.x; Ls.positionY.value = p.y; Ls.positionZ.value = p.z; }
    else Ls.setPosition(p.x, p.y, p.z);
    if (fw) {
      tmpF.x = fw.x; tmpF.y = fw.y; tmpF.z = fw.z;
      if (Ls.forwardX) { Ls.forwardX.value = fw.x; Ls.forwardY.value = fw.y; Ls.forwardZ.value = fw.z; Ls.upX.value = 0; Ls.upY.value = 1; Ls.upZ.value = 0; }
      else Ls.setOrientation(fw.x, fw.y, fw.z, 0, 1, 0);
    }

    // wind: a slow gust value (0..1) and height (0 on the ground .. 1 from ~150 m up)
    const gust = Math.max(0, Math.min(1, 0.5 + 0.3 * Math.sin(t * 0.13) + 0.2 * Math.sin(t * 0.31 + 1.7) + 0.1 * Math.sin(t * 0.77 + 0.4)));
    const high = Math.max(0, Math.min(1, (above - 10) / 140));
    level('wind_soft_loop', (1 - gust) * (1 - high) * 0.7 + 0.15);
    level('wind_gusty_loop', gust * (1 - high * 0.6) * 0.8);
    level('wind_high_loop', high * (0.6 + 0.4 * gust));
    nextGust -= dt;
    if (nextGust <= 0) { nextGust = 8 + Math.random() * 18 * (1.2 - gust); shot(gust > 0.55 || above > 20 ? 'wind_gust' : 'grass_wave', above > 20 ? buses.wind : buses.grass, 0.5 + 0.4 * gust); }

    // grass: loud when the camera is down in it (under ~4 m), fades out by ~25 m up, louder when moving
    const low = Math.max(0, Math.min(1, (25 - above) / 21));
    level('grass_rustle_loop', low * (0.35 + 0.35 * gust + Math.min(0.4, speed / 15)), 0.3);
    nextBrush -= dt;
    if (above < 4 && speed > 1.2 && nextBrush <= 0) { nextBrush = Math.max(0.35, 2.2 / speed); shot('grass_brush', buses.grass, Math.min(1, 0.3 + speed / 10)); }

    const herds = animalsOn ? (getHerds?.() || []) : [];
    const cozy = getMode?.() !== 'fast';
    const aHerdIsPassing = cozy && herds.some(herd => herd.animals?.length);
    level('savanna_day_loop', (aHerdIsPassing ? .08 : .24) * (1 - high * .5), 1.5);
    level('cicadas_loop', 0.45 * low, 1.5);
    nextBird -= dt;
    if (nextBird <= 0) { nextBird = 100 + Math.random() * 90; if (animalsOn && getMode?.() === 'fast') shot('birds_far', buses.background, .11); }

    // Prioritize the closest walker for positional footfalls.
    let walker = null, walkDistance = 60;
    for (const h of herds) {
      const animals = h.animals?.filter(a => a.body.visible);
      if (!animals?.length) continue;
      const a0 = animals[0].body.position, d = a0.distanceTo(p);
      if (d > 600) continue;
      const g = group(h.kind);
      for (const a of animals) {
        if (a.state !== 'walk' || !a.m.footfalls?.length || !animalFootsteps(a.kind)) continue;
        const distance = a.body.position.distanceTo(p);
        if (distance < walkDistance) { walker = a; walkDistance = distance; }
      }
      // calls: one herd member at a time, random gaps; far herds only use the calls that carry
      let left = herdT.get(h);
      if (left === undefined) left = cozy ? 5 + Math.random() * 7 : 8 + Math.random() * GAP[g][1];
      left -= dt;
      if (left <= 0 && t - lastWildlifeCall > (cozy ? 18 : 12)) {
        const who = take(animals), wg = group(who.kind);
        const calls = (CALLS[wg] || []).filter(c => takes(c[0]).length && d < Math.min(cozy ? 55 : 155, c[2] * 6) && (!c[0].includes('browse') || who.state === 'eat'));
        if (calls.length) { const c = take(calls), q = who.body.position; shot(c[0], buses.animals, c[1] * .65, { x: q.x, y: q.y + 1.5, z: q.z, active: () => who.body.visible && who.body.parent?.visible }, c[2]); lastWildlifeCall = t; }
        const gp = GAP[wg] || GAP[g];
        left = gp[0] + Math.random() * gp[1];
      }
      herdT.set(h, left);
    }
    if (walker) {
      const at = walker.body.position;
      updateFootfalls(walker, walker.acts.walk, () => {
        shot(animalFootsteps(walker.kind), buses.animals, .32, { x: at.x, y: at.y, z: at.z }, 17, walker.kind.endsWith('_calf') ? 1.2 : 1, true);
      });
    }

    // A visible flock gets one quiet sound on a close pass, with a long cooldown.
    nextFlock -= dt;
    const flock = animalsOn ? globalThis.__savannaFlock : null;
    if (nextFlock <= 0 && t - lastWildlifeCall > 18 && (!cozy || herds.length === 0) &&
        flock?.group.visible && flock.mesh.visible && flock.info.distance < 95) {
      const at = flock.info;
      shot('flock_call', buses.animals, .16, { x: at.x, y: at.y, z: at.z }, 29);
      nextFlock = 96 + Math.random() * 60;
      lastWildlifeCall = t;
    }
  }
  const tmpVec = new camera.position.constructor();

  return {
    update, settings: set, get started() { return started; }, get context() { return ctx; },
    files: () => [...files], stats: () => ({ started, state: ctx?.state, files: files.size, decoded: [...buffers.keys()].length, recent: [...recent], loops: Object.fromEntries(Object.entries(loops).map(([k, L]) => [k, +L.gain.gain.value.toFixed(2)])) }),
  };
}
