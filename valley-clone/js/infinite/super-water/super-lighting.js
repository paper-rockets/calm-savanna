// Super Water's own lighting (sun, sky, haze colours per time of day), offered as an option for the whole
// endless world. Looks and the hour table are copied from E:\X Water\Super Water\js\modes.js; superTime(hour)
// returns the same kind of object as the world's own time table, so the lighting code does not care which one it gets.
import * as THREE from 'three';
import { timeAt } from '../../scene.js';

const dirFrom = (az, el) => {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
};
// colours are sRGB triples. gloom = heavy cloud: grey sky, slate water, haze closing in, lightning
// glow = warm band low in the sky on the sun's side (linear-ish strength, 0 = none)
// Times of day run Dawn > Morning > Noon > Day > Golden > Sunset > Dusk > Night; Overcast is the weather look.
export const LOOKS = {
  dawn: {
    light: dirFrom(100, 6), lightColor: [1.0, 0.68, 0.52], lightInt: 2.0,
    hemiSky: [0.6, 0.64, 0.78], hemiGround: [0.6, 0.52, 0.46], hemiInt: 0.95,
    zenith: [0.24, 0.38, 0.68], horizon: [0.95, 0.76, 0.62],
    water: [0.72, 0.76, 0.84], sunOn: 1, moonOn: 0, stars: 0.1, exposure: 1.0, night: 0.45, spec: 0.9, bloom: 0.26,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 1800, cloudLight: 0.85, glow: [0.55, 0.3, 0.2],
  },
  morning: {
    light: dirFrom(145, 30), lightColor: [1.0, 0.92, 0.8], lightInt: 2.8,
    hemiSky: [0.62, 0.76, 0.98], hemiGround: [0.92, 0.86, 0.74], hemiInt: 1.1,
    zenith: [0.24, 0.5, 0.88], horizon: [0.74, 0.85, 0.95],
    water: [0.96, 0.97, 1], sunOn: 1, moonOn: 0, stars: 0, exposure: 0.88, night: 0, spec: 1, bloom: 0.2,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 1100, cloudLight: 1, glow: [0.08, 0.05, 0.02],
  },
  noon: {
    light: dirFrom(205, 72), lightColor: [1.0, 0.99, 0.95], lightInt: 3.2,
    hemiSky: [0.6, 0.78, 1.0], hemiGround: [0.96, 0.92, 0.82], hemiInt: 1.2,
    zenith: [0.13, 0.4, 0.85], horizon: [0.6, 0.79, 0.96],
    water: [1, 1, 1], sunOn: 1, moonOn: 0, stars: 0, exposure: 0.8, night: 0, spec: 1, bloom: 0.16,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 1100, cloudLight: 1, glow: [0, 0, 0],
  },
  day: {
    light: dirFrom(222, 46), lightColor: [1.0, 0.97, 0.9], lightInt: 3.0,
    hemiSky: [0.62, 0.78, 1.0], hemiGround: [0.95, 0.9, 0.78], hemiInt: 1.15,
    zenith: [0.2, 0.47, 0.88], horizon: [0.64, 0.81, 0.96],
    water: [1, 1, 1], sunOn: 1, moonOn: 0, stars: 0, exposure: 0.85, night: 0, spec: 1, bloom: 0.18,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 1100, cloudLight: 1, glow: [0, 0, 0],
  },
  golden: {
    light: dirFrom(228, 17), lightColor: [1.0, 0.72, 0.45], lightInt: 2.8,
    hemiSky: [0.8, 0.66, 0.66], hemiGround: [0.88, 0.62, 0.42], hemiInt: 1.0,
    zenith: [0.3, 0.5, 0.82], horizon: [0.98, 0.9, 0.78],
    water: [0.84, 0.86, 0.9], sunOn: 1, moonOn: 0, stars: 0, exposure: 0.95, night: 0.3, spec: 1, bloom: 0.26,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 1100, cloudLight: 0.95, glow: [0.12, 0.06, 0.02],
  },
  // (2026-10-08, user: "sunset is super muted") deeper orange sun, cool purple shadow light, stronger sky, thinner haze
  sunset: {
    light: dirFrom(234, 4), lightColor: [1.0, 0.62, 0.36], lightInt: 2.2,   // was [1,.47,.2] 2.4: everything went red
    hemiSky: [0.52, 0.48, 0.68], hemiGround: [0.6, 0.38, 0.3], hemiInt: 1.1,
    zenith: [0.13, 0.18, 0.46], horizon: [1.0, 0.56, 0.28],
    water: [0.88, 0.62, 0.52], sunOn: 1, moonOn: 0, stars: 0, exposure: 1.0, night: 0.5, spec: 1, bloom: 0.36,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 2000, cloudLight: 0.9, glow: [1.0, 0.34, 0.08],
  },
  // sun just gone: no disc, a fading warm band, first stars
  dusk: {
    light: dirFrom(240, 3), lightColor: [0.86, 0.62, 0.52], lightInt: 0.8,
    hemiSky: [0.4, 0.43, 0.56], hemiGround: [0.22, 0.2, 0.2], hemiInt: 0.75,
    zenith: [0.07, 0.11, 0.27], horizon: [0.6, 0.43, 0.38],
    water: [0.4, 0.43, 0.52], sunOn: 0, moonOn: 0, stars: 0.35, exposure: 1.2, night: 0.85, spec: 0.5, bloom: 0.3,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 1100, cloudLight: 0.45, glow: [0.4, 0.13, 0.07],
  },
  night: {
    light: dirFrom(214, 24), lightColor: [0.62, 0.72, 1.0], lightInt: 0.55,
    hemiSky: [0.22, 0.3, 0.55], hemiGround: [0.07, 0.08, 0.12], hemiInt: 0.55,
    zenith: [0.02, 0.04, 0.11], horizon: [0.09, 0.14, 0.27],
    water: [0.16, 0.22, 0.4], sunOn: 0, moonOn: 1, stars: 1, exposure: 1.35, night: 1, spec: 1.1, bloom: 0.3,
    gloom: 0, fogNear: 700, fogFar: 3400, haze: 1100, cloudLight: 0.16, glow: [0, 0, 0],
  },
  // heavy weather: no sun disc, flat grey light, haze closing in, lightning
  overcast: {
    light: dirFrom(220, 38), lightColor: [0.78, 0.82, 0.88], lightInt: 1.0,
    hemiSky: [0.6, 0.65, 0.72], hemiGround: [0.36, 0.38, 0.4], hemiInt: 1.0,
    zenith: [0.2, 0.23, 0.27], horizon: [0.43, 0.47, 0.5],
    water: [0.62, 0.7, 0.72], sunOn: 0, moonOn: 0, stars: 0, exposure: 1.0, night: 0.25, spec: 0.08, bloom: 0.3,
    gloom: 1, fogNear: 40, fogFar: 650, haze: 220, cloudLight: 0.7, glow: [0, 0, 0],
  },
};


export const TIMES = [
  [0, 'night'], [4.5, 'night'], [6, 'dawn'], [8.5, 'morning'], [12.5, 'noon'], [15.5, 'day'],
  [18, 'golden'], [19.25, 'sunset'], [20.25, 'dusk'], [21.5, 'night'], [24, 'night'],
];

function mix(a, b, f) {
  const out = {};
  for (const k in a) out[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * f) : a[k] + (b[k] - a[k]) * f;
  return out;
}
const hex = c => '#' + new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).getHexString();
const grey = v => hex([v, v, v]);

export function superTime(hour, weather = 'clear') {
  const h = ((hour % 24) + 24) % 24;
  let i = 0; while (i < TIMES.length - 2 && h >= TIMES[i + 1][0]) i++;
  const [h0, n0] = TIMES[i], [h1, n1] = TIMES[i + 1];
  const f = (h - h0) / (h1 - h0);
  let L = mix(LOOKS[n0], LOOKS[n1], f*f*(3 - 2*f));
  if (weather === 'rain' || weather === 'overcast') {
    const night = L.night;
    L = mix(L, LOOKS.overcast, weather === 'rain' ? 0.95 : 0.8);
    // Heavy weather still follows nightfall.
    const dark = 1 - night * 0.78;
    for (const key of ['zenith', 'horizon', 'hemiSky', 'hemiGround', 'water']) L[key] = L[key].map(v => v * dark);
  }
  const t = { ...timeAt(h) };
  t.sun = hex(L.lightColor); t.sunI = L.lightInt;
  t.sky = hex(L.hemiSky); t.gnd = hex(L.hemiGround); t.hemiI = L.hemiInt;
  t.top = hex(L.zenith); t.fog = hex(L.horizon);
  t.bot = hex(L.zenith.map((c, k) => c*0.25 + L.horizon[k]*0.75));
  t.cloud = grey(0.25 + 0.75*L.cloudLight);
  t.el = Math.asin(Math.min(1, Math.max(-1, L.light[1])))*180/Math.PI;
  t.az = Math.atan2(L.light[2], L.light[0])*180/Math.PI;
  t.superLook = L; t.exposure = L.exposure; t.bloom = L.bloom;
  t.env = 0.12 + (1 - L.night) * 0.28;
  return t;
}
