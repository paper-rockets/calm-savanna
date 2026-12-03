// 3D crop blades on the fields (owner 2026-11-15: fields were flat gold / olive paint; references in
// download/zephyr (rolling gust waves, clumps) and download/GrassSimulation (blade shapes, rows, seed heads)).
//
// Built to drop into the game:
// - Blades only grow near the camera, in two rings: a dense near ring and a thin far ring of wider blades.
//   Each ring is a set of square tiles that follow the camera in whole-tile steps, so blades never swim and the
//   renderer can skip tiles behind the camera. Past the far ring the ground paint carries the field colour.
// - The game gives one function, sample(x, z) -> { h, crop, row } (ground height, 0 none / 1 wheat / 2 green,
//   row direction in radians). It is asked a few thousand times, spread over frames (about 3 ms a frame), into a
//   small map round the camera; the blades read that map on the graphics card. Nothing is placed per blade on the CPU.
// - Same light as everything else: a MeshLambertMaterial (sun, sky light, shadows, fog, tone curve) with the blade
//   shape, wind and colour added in. Wind waves: Zephyr's gust bands; sway and turbulence from a small noise picture.
import * as THREE from 'three';
import { PAINTED_FIELD_GLSL, PAINTED_SURFACE_PHASE, NIGHT_LOOK } from './savanna-lighting.js';

export const GRASS_QUALITY = {
  // near: spacing (m) / reach (m) / tiles each side; far: same for the thin wide-blade ring
  low:    { near: { s: 0.25, r: 24, k: 2, seg: 4 }, far: { s: 0.8,  r: 64,  k: 2, seg: 2, w: 2.6 } },
  medium: { near: { s: 0.2,  r: 32, k: 2, seg: 5 }, far: { s: 0.64, r: 90,  k: 3, seg: 3, w: 2.4 } },
  high:   { near: { s: 0.16, r: 40, k: 3, seg: 6 }, far: { s: 0.5,  r: 110, k: 4, seg: 3, w: 2.2 } },
  // Savanna painted (ground-level game): the far ring reaches about twice as far (owner 2026-11-16 "need further grass");
  // plus a sparse outer ring out to 220-230 m so the grass reaches the trees; savanna-grass.js gives it a 512 m grass map
  // Graded bands (owner 2026-11-18, waterhole banks 50-90 m away looked like "cheap quality texture image"): blades widen
  // step by step with distance from the camera (1 -> ~1.5 -> ~2.6 -> ~3.2 wide) instead of jumping to wide strokes past the near ring.
  // &grassbands=0 = the previous three rings (for A/B).
  // Cheaper far grass (owner 2026-11-21 "fewer blades in the far rings + flat painted cards in the far distance"): the 2nd and
  // 3rd bands have about half the blades (wider apart, a little wider each), and the outermost band is painted grass cards
  // (two crossed flat cards with a painted tuft, as the 'Painted tufts' option) instead of blades. &grasscards=0 = the bands below as before.
  ...(new URLSearchParams(globalThis.location?.search || '').get('grasscards') !== '0' && new URLSearchParams(globalThis.location?.search || '').get('grassbands') !== '0' ? {
  'painted-low':    { near: { s: 0.25, r: 40, k: 3, seg: 4 }, far: { s: 0.6,  r: 85,  k: 3, seg: 2, w: 1.9 }, xfar: { s: 1.1, r: 140, k: 5, seg: 2, w: 3.4 }, x2far: { tuft: true, s: 2.4, r: 220, k: 7, seg: 1, w: 8, enterAt: 65, fadeFrom: 190 } },
  'painted-medium': { near: { s: 0.2,  r: 48, k: 3, seg: 5 }, far: { s: 0.5,  r: 95,  k: 3, seg: 3, w: 1.8 }, xfar: { s: 0.95, r: 150, k: 5, seg: 3, w: 3.1 }, x2far: { tuft: true, s: 2.2, r: 230, k: 7, seg: 1, w: 8, enterAt: 70, fadeFrom: 200 } },
  'painted-high':   { near: { s: 0.16, r: 56, k: 4, seg: 6 }, far: { s: 0.42, r: 100, k: 4, seg: 3, w: 1.7 }, xfar: { s: 0.8, r: 150, k: 5, seg: 3, w: 2.9 }, x2far: { tuft: true, s: 2.0, r: 230, k: 7, seg: 1, w: 8, enterAt: 70, fadeFrom: 200 } },
  } : new URLSearchParams(globalThis.location?.search || '').get('grassbands') === '0' ? {
  'painted-low':    { near: { s: 0.25, r: 40, k: 3, seg: 4 }, far: { s: 0.8,  r: 130, k: 4, seg: 2, w: 2.9 }, xfar: { s: 1.5, r: 220, k: 7, seg: 2, w: 3.4 } },
  'painted-medium': { near: { s: 0.2,  r: 48, k: 3, seg: 5 }, far: { s: 0.68, r: 140, k: 4, seg: 3, w: 2.6 }, xfar: { s: 1.3, r: 230, k: 7, seg: 2, w: 3.2 } },
  'painted-high':   { near: { s: 0.16, r: 56, k: 4, seg: 6 }, far: { s: 0.56, r: 140, k: 4, seg: 3, w: 2.4 }, xfar: { s: 1.1, r: 230, k: 7, seg: 2, w: 3.0 } },
  } : {
  'painted-low':    { near: { s: 0.25, r: 40, k: 3, seg: 4 }, far: { s: 0.45, r: 85,  k: 3, seg: 2, w: 1.6 }, xfar: { s: 0.8, r: 140, k: 5, seg: 2, w: 2.9 }, x2far: { s: 1.5, r: 220, k: 7, seg: 2, w: 3.4 } },
  'painted-medium': { near: { s: 0.2,  r: 48, k: 3, seg: 5 }, far: { s: 0.38, r: 95,  k: 3, seg: 3, w: 1.5 }, xfar: { s: 0.68, r: 150, k: 5, seg: 3, w: 2.6 }, x2far: { s: 1.3, r: 230, k: 7, seg: 2, w: 3.2 } },
  'painted-high':   { near: { s: 0.16, r: 56, k: 4, seg: 6 }, far: { s: 0.32, r: 100, k: 4, seg: 3, w: 1.4 }, xfar: { s: 0.56, r: 150, k: 5, seg: 3, w: 2.4 }, x2far: { s: 1.1, r: 230, k: 7, seg: 2, w: 3.0 } },
  }),
};
// Tile split (owner 2026-11-18 'anything I am not seeing should not render'): each 16 m / 32 m tile is cut into SPLIT x SPLIT
// smaller blocks (same blade grid, same hash, same look) so blocks fully off screen are culled. &gsplit=2 = blocks (A/B), default 1 = old big tiles.
const SPLIT = Math.max(1, Math.round(Number(new URLSearchParams(globalThis.location?.search || '').get('gsplit')) || 1));   // default 1: measured 2026-11-18, split 2 = 24% fewer triangles but 2x draw calls and no clear FPS gain
const NEAR_TILE = 16 / SPLIT, FAR_TILE = 32 / SPLIT;
const MAP_RES = 160, MAP_STEP = 2;              // 320 m map round the camera, a point every 2 m
const RECENTRE = 32;                            // m the camera may move before the map is redone

function bladeGeometry(seg) {
  // x = side (-1 / +1, 0 at the tip), y = 0..1 up the blade; the real width and height are set per blade on the card
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < seg; i++) { const t = i / seg; pos.push(-1, t, 0, 1, t, 0); uv.push(0, t, 1, t); }
  pos.push(0, 1, 0); uv.push(0.5, 1);
  for (let i = 0; i < seg - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  idx.push((seg - 1) * 2, (seg - 1) * 2 + 1, seg * 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap(() => [0, 0, 1]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Two vertical crossed planes share the same placement and wind, but use different painted silhouettes.
function tuftGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0,
    0, 0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1,
  ], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
    -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
  ], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]);
  return g;
}

const TUFT_SIZE = 128, TUFT_MOTIFS = 4;
function tuftTexture() {
  const size = TUFT_SIZE, width = size * TUFT_MOTIFS;
  const data = new Uint8Array(width * size * 4);
  let seed = 97;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let motif = 0; motif < TUFT_MOTIFS; motif++) {
    for (let strand = 0; strand < 26; strand++) {
      const root = 0.13 + 0.74 * strand / 25 + (random() - 0.5) * 0.045;
      const height = 0.39 + random() * 0.58;
      const lean = (random() - 0.5) * 0.34 + (0.5 - root) * 0.13;
      const thickness = 0.9 + random() * 1.45;
      const tone = 0.70 + random() * 0.29;
      for (let y = 0; y < height * size; y++) {
        const t = (y + 0.5) / (height * size);
        const center = (root + lean * t * t) * size;
        const halfWidth = Math.max(0, thickness * (1 - t * t) * 0.5);
        const light = Math.round(255 * Math.min(1, tone * (0.83 + 0.2 * t)));
        for (let x = Math.max(6, Math.floor(center - halfWidth - 1)); x <= Math.min(size - 7, Math.ceil(center + halfWidth + 1)); x++) {
          const cover = Math.min(1, Math.max(0, halfWidth + 0.7 - Math.abs(x + 0.5 - center)));
          const alpha = Math.round(255 * cover * Math.min(1, Math.max(0, (1 - t) * height * size)));
          const at = (y * width + motif * size + x) * 4;
          if (data[at] === 0) data[at] = light;
          if (alpha > data[at + 3]) {
            data[at] = light;
            data[at + 3] = alpha;
          }
        }
      }
    }
  }
  // Fill unused colour texels with a neutral tint so filtering preserves the thin edges.
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i]) data[i] = 220;
  }
  const t = new THREE.DataTexture(data, width, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Small repeating smooth-noise picture (two channels) for wind, made once.
function noiseTexture(size = 128, cells = 16) {
  const rnd = (i, j, s) => { const v = Math.sin(((i % cells + cells) % cells) * 127.1 + ((j % cells + cells) % cells) * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const sm = (t) => t * t * (3 - 2 * t);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * cells, v = y / size * cells, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j);
    for (let c = 0; c < 2; c++) {
      const a = rnd(i, j, c), b = rnd(i + 1, j, c), d = rnd(i, j + 1, c), e = rnd(i + 1, j + 1, c);
      data[(y * size + x) * 4 + c] = Math.round(255 * ((a * (1 - fu) + b * fu) * (1 - fv) + (d * (1 - fu) + e * fu) * fv));
    }
    data[(y * size + x) * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const VERT_PARS = /* glsl */`
attribute vec2 aCell;
uniform float uTime, uSpacing, uRIn, uROut, uWidthMul, uTile, uFadeStart, uFadeThin, uBendMax, uBendPow;
uniform vec3 uNearCut;
uniform vec2 uRingBlend;
uniform sampler2D uMap; uniform vec2 uMapOrigin; uniform float uMapStep, uMapRes;
uniform sampler2D uNoise;
uniform vec2 uWindDir; uniform float uWind, uGust, uRowSpacing, uRowPull, uHeightMul, uScale, uCover, uRowGreen, uGreenThin;
varying float vT, vKind, vGust, vShade, vGreen;
uint vgHashU(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v.x ^ v.y; }
vec4 vgHash4(vec2 cell) { uvec2 c = uvec2(ivec2(cell) + ivec2(1 << 20)); uint h = vgHashU(c); return vec4(float(h & 255u), float((h >> 8u) & 255u), float((h >> 16u) & 255u), float(h >> 24u)) / 255.0; }
vec4 vgMap(vec2 xz, out float inside) {
  vec2 p = (xz - uMapOrigin) / uMapStep; vec2 i = floor(p); vec2 f = p - i;
  inside = step(0.0, i.x) * step(0.0, i.y) * step(i.x, uMapRes - 2.0) * step(i.y, uMapRes - 2.0);
  ivec2 q = ivec2(clamp(i, vec2(0.0), vec2(uMapRes - 2.0)));
  vec4 a = texelFetch(uMap, q, 0), b = texelFetch(uMap, q + ivec2(1, 0), 0), c = texelFetch(uMap, q + ivec2(0, 1), 0), d = texelFetch(uMap, q + ivec2(1, 1), 0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
mat3 vgRot(vec3 ax, float an) { float c = cos(an), s = sin(an), t = 1.0 - c; return mat3(t*ax.x*ax.x+c, t*ax.x*ax.y+s*ax.z, t*ax.x*ax.z-s*ax.y, t*ax.x*ax.y-s*ax.z, t*ax.y*ax.y+c, t*ax.y*ax.z+s*ax.x, t*ax.x*ax.z+s*ax.y, t*ax.y*ax.z-s*ax.x, t*ax.z*ax.z+c); }
`;

// the ground paint's noise (valley-ground.js vgVdNoise), so the distant grass cards land on the painted grass spots
const SPOT_NOISE_GLSL = /* glsl */`
float fgSpotNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 d = vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)));
  vec4 r = fract(sin(d) * 43758.5453);
  return mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y);
}
`;

const VERT_PLACE = /* glsl */`
  vec2 tileO = modelMatrix[3].xz;
  vec2 xz = tileO + (aCell + 0.5) * uSpacing;
  vec4 hs = vgHash4(floor(xz / uSpacing + 0.5));
  xz += (hs.xy - 0.5) * uSpacing * 0.95;
  float inside; vec4 m = vgMap(xz, inside);
  // pull blades into crop rows along the field's row direction
  if (uRowPull != 0.0) {
    vec2 rd = vec2(cos(m.a), sin(m.a)), rp = vec2(-rd.y, rd.x);
    float across = dot(xz, rp) / uRowSpacing;
    xz -= rp * (fract(across) - 0.5) * uRowSpacing * uRowPull;
    m = vgMap(xz, inside);
  }
  float wheat = m.g, green = m.b, crop = max(wheat, green);
  vKind = step(green, wheat);                       // 1 wheat, 0 green
  // colour only: with no crop rows the map's row value can tint the blades toward the green colours (Savanna 2's
  // waterhole ring, savanna-grass.js; uRowGreen = 0 everywhere else, so nothing changes there)
  vGreen = uRowPull == 0.0 ? clamp(uRowGreen * m.a, 0.0, 1.0) : 0.0;
  vec4 nz = texture(uNoise, xz * 0.0125);
  float keep = inside * step(0.5 + (nz.r - 0.5) * 0.5, crop)    // ragged field edge
             * step(fract(hs.z * 7.13 + hs.w * 3.7), uCover)   // coverage: share of blades that grow
             * step(uGreenThin * vGreen, fract(hs.x * 31.7 + hs.y * 17.3 + hs.z * 5.1));   // Savanna 2: fewer blades on the waterhole's green ring, blade by blade (0 elsewhere)
  float d = length(xz - cameraPosition.xz);
  // outer edge: blades shrink from uFadeStart x the reach out to the reach; uFadeThin > 0 also thins them out there
  // (fewer and fewer, not a band of short stubble), so the grass melts into the painted ground (Savanna painted, 2026-11-16)
  float defaultFade = uROut * (uRIn > 0.0 ? uFadeStart : mix(uFadeStart, 0.35, uFadeThin));
  float fadeOut = 1.0 - smoothstep(uRingBlend.y >= 0.0 ? uRingBlend.y : defaultFade, uROut, d);
  float innerStart = uRingBlend.x >= 0.0 ? uRingBlend.x : uRIn * mix(0.6, 0.35, uFadeThin);
  float fadeIn = uRIn > innerStart ? smoothstep(innerStart, uRIn, d) : 1.0;
  float cut = uNearCut.y > 0.0 ? mix(uNearCut.z, 1.0, smoothstep(uNearCut.x, uNearCut.y, d)) : 1.0;
`;

const VERT_BODY = VERT_PLACE + /* glsl */`
  keep *= step(fract(hs.z * 13.7 + hs.y * 5.3), mix(1.0, fadeOut * 1.15, uFadeThin));
  float fade = mix(fadeOut, pow(fadeOut, 0.2), uFadeThin) * fadeIn * cut;
  float hgt = mix(0.55, 0.95, vKind) * (0.8 + 0.4 * hs.z) * (0.85 + 0.3 * nz.g) * uHeightMul * uScale * keep * fade;
#ifdef SAVANNA_PAINTED_STROKES
  hgt *= mix(.35, 1.0, smoothstep(.26,.95,crop));
#endif
  vT = position.y;
  // width along the blade: wheat gets a thicker ear near the top, green crop a plain leaf
  float taper = 1.0 - pow(position.y, 2.0);
  float ear = vKind * smoothstep(0.66, 0.74, position.y) * (1.0 - smoothstep(0.93, 1.0, position.y));
  #ifdef SAVANNA_PAINTED_STROKES
    // Leave the roots full and carry one continuous taper through the tip.
    taper = 1.13 * pow(max(0.0, 1.0 - position.y), 0.66);
    ear = 0.0;
  #endif
  float wid = mix(0.045, 0.028, vKind) * (0.75 + 0.5 * hs.w) * uWidthMul * uScale * mix(taper, 1.6, ear) * step(0.001, hgt)
            * (1.0 + uFadeThin * max(0.0, d - 20.0) / 22.0);   // Savanna painted: far blades widen so they still read as grass 100 m out (owner 2026-11-16 "need further grass")
  // Never wider than tall (owner 2026-11-21 "fix the lines"): at a ring's fading edge blades shrink to almost no height
  // but kept their full width, so each became a flat dark dash, and a ring of them round the camera read as a dashed line.
  wid = min(wid, hgt);
  vec3 p = vec3(position.x * wid * 0.5, pow(position.y, 0.8) * hgt, 0.0);
  // Speed (2026-11-17): a blade with no height is a single point whatever the wind does (every wind term below is
  // multiplied by hgt or by p, which is 0), so its wind work is skipped. Same picture, less work per blade.
  vec3 objectNormal = vec3(0.0, 1.0, 0.0);
  float gust = 0.0, wave = 0.0, sway = 0.0;
  vGust = 0.0;
  vShade = hs.z;
  if (hgt > 0.0) {
  // wind: slow gust bands (Zephyr) + local sway + tip turbulence
  vec2 wp = xz * 0.0025 + uWindDir * uTime * 0.015;
  gust = smoothstep(0.45, 0.75, texture(uNoise, wp + texture(uNoise, xz * 0.004).r * 0.06).r) * uGust;
  float local = texture(uNoise, xz * 0.0156 + uWindDir * uTime * 0.05).g;
  wave = (local * local * 0.7 + 0.3 + gust) * uWind;
  sway = sin(uTime * 2.0 + hs.x * 6.2831) * 0.4 + 0.6;
  #ifdef SAVANNA_PAINTED_STROKES
    sway = 0.82 + 0.17 * sin(uTime * 1.32 + dot(xz, uWindDir) * 0.19 + (hs.x - 0.5) * 0.82);
    // even curve (owner 2026-11-21 "hard angle ... not more, just curved"): the bend now grows evenly from root to tip
    // (was pow 1.45, which saved it all for the top piece and folded it over in a sharp corner) and tips lean at most
    // ~50 deg (was 64). Same number of pieces per blade, so the same cost.
    // uBendMax / uBendPow: Tall grass editor "Wind lean (max)" and "Bend shape" (defaults 0.88 rad and 1 = even curve)
    float bend = min(0.16 + wave * sway * 0.79, uBendMax) * pow(position.y, uBendPow);
  #else
    float bend = min(wave * sway * 0.9 * pow(position.y, 1.5), 1.3);
  #endif
  vGust = gust;
  vec3 axis = normalize(vec3(-uWindDir.y, 0.0, uWindDir.x));
  mat3 R = vgRot(axis, bend) * vgRot(vec3(0.0, 1.0, 0.0), hs.w * 6.2831) * vgRot(vec3(1.0, 0.0, 0.0), (hs.y - 0.5) * 0.3 * position.y);
  p = R * p;
  vec2 turb = (texture(uNoise, xz * 0.05 + uTime * 0.12).rg - 0.5) * 0.12 * uWind * smoothstep(0.7, 1.0, position.y) * hgt;
  #ifdef SAVANNA_PAINTED_STROKES
    turb *= 0.50;
  #endif
  p.xz += turb;
  objectNormal = normalize(mix(R * vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0), 0.55));
  }
  vec3 bladePos = vec3(xz.x - tileO.x, m.r - modelMatrix[3].y - 0.04, xz.y - tileO.y) + p;
`;

const TUFT_VERT = VERT_PLACE + /* glsl */`
  float fade = fadeIn * fadeOut * cut;
  // Let shorter tufts appear first, then thin them out at the outer edge.
  float thinR = fract(hs.x * 17.1 + hs.w * 3.7), shortMin = 0.68;
  #ifdef SAVANNA_PAINTED_STROKES
    // Savanna 2 (2026-11-21, owner from the air: a band of lone tufts on bare ground at the edge): the tufts thin out
    // in soft patches about 6 m across instead of one by one, so the edge breaks up into clumps, and the last ones are
    // much shorter, so the field sinks into the painted ground
    thinR = clamp(mix(thinR, (texture(uNoise, xz * 0.16 + 0.37).g - 0.5) * 1.6 + 0.5, 0.65), 0.0, 1.0);
    shortMin = 0.3;
  #endif
  keep *= step(0.03 + thinR * 0.87, fade);
  if (uSpots > 0.0 && uSpots < 0.99) {   // (1 = cards everywhere, no islands) the same islands as the ground's painted grass spots (valley-ground.js), a little inside their edge
    vec2 sq = xz + (vec2(fgSpotNoise(xz / 55.0 + 3.3), fgSpotNoise(xz / 55.0 - 8.1)) - 0.5) * 40.0;
    float isl = fgSpotNoise(sq / 38.0 + 11.7) * 0.65 + fgSpotNoise(sq / 13.0 - 4.2) * 0.35;
    keep *= step(mix(0.72, 0.42, uSpots) + 0.035 + 0.05 * hs.x, isl);
  }
  float hgt = mix(0.47, 0.70, vKind) * (0.75 + 0.5 * hs.z) * uHeightMul * uScale * uTuftTall * keep * mix(shortMin, 1.0, fade);
  float width = 0.25 * uWidthMul * uScale * (0.82 + 0.36 * hs.y) * step(0.001, hgt);
  float yaw = hs.w * 6.2831853;
  vec2 dir = vec2(cos(yaw), sin(yaw));
  vec2 side = vec2(-dir.y, dir.x);
  vec2 spread = width * (dir * position.x + side * position.z);
  float breeze = 0.15 + 0.10 * sin(dot(xz, uWindDir) * 0.072 - uTime * 1.15)
                      + 0.05 * sin(uTime * 1.75 + hs.z * 6.2831853);
  float gust = 0.5 + 0.5 * sin(dot(xz, uWindDir) * 0.025 - uTime * 0.48);
  // the distant billboard grass stands still (owner 2026-11-22 "distant grass should probably not move")
  if (uSpots <= 0.0) spread += uWindDir * (breeze + gust * uGust * 0.06) * uWind * hgt * position.y;
  vec3 bladePos = vec3(xz.x - tileO.x + spread.x, m.r - modelMatrix[3].y - 0.04 + hgt * position.y, xz.y - tileO.y + spread.y);

  // The up-facing normal keeps both painted planes lit like the grass they represent.
  vec3 objectNormal = vec3(0.0, 1.0, 0.0);
  float motif = mod(floor(hs.y * 255.0) + step(0.5, abs(normal.x)), ${TUFT_MOTIFS}.0);
  // Inset each motif by half a texel to keep its border between adjacent motifs.
  vTuftUv = vec2((motif + (uv.x * ${TUFT_SIZE - 1}.0 + 0.5) / ${TUFT_SIZE}.0) / ${TUFT_MOTIFS}.0, uv.y);
  vT = position.y;
  vShade = hs.z;
  vGust = uSpots > 0.0 ? 0.0 : gust * uGust * 0.25;   // no moving gust light on the distant cards either
  // tuft paint
`;

export function createFieldGrass({ scene, sample, quality = 'medium', sun = null, mapRes = MAP_RES }) {   // mapRes: grass map points per side (Savanna painted uses a bigger map for its outer ring)
  const noise = noiseTexture();
  let tufts = null;
  const shared = {
    uTime: { value: 0 }, uNoise: { value: noise },
    uWindDir: { value: new THREE.Vector2(0.8, 0.35).normalize() }, uWind: { value: 0.6 }, uGust: { value: 0.8 },
    uRowSpacing: { value: 0.5 }, uRowPull: { value: 0.7 }, uRowGreen: { value: 0 }, uGreenThin: { value: 0 }, uFadeStart: { value: 0.6 }, uFadeThin: { value: 0 }, uHeightMul: { value: 1 }, uScale: { value: 1 }, uCover: { value: 1 },
    uMapOrigin: { value: new THREE.Vector2(1e9, 1e9) }, uMapStep: { value: MAP_STEP }, uMapRes: { value: mapRes },
    uMap: { value: null },
    uWheatBase: { value: new THREE.Color('#7a5a1e') }, uWheatTip: { value: new THREE.Color('#ecc659') },
    uGreenBase: { value: new THREE.Color('#3f5a1a') }, uGreenTip: { value: new THREE.Color('#a9bd4e') },
    uTrans: { value: 0.6 },
    uBendMax: { value: 0.88 }, uBendPow: { value: 1 },
  };
  // two map pictures: one in use, one being filled
  const maps = [0, 1].map(() => { const t = new THREE.DataTexture(new Float32Array(mapRes * mapRes * 4), mapRes, mapRes, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; });
  let live = -1, job = null, mapCentre = null;
  shared.uMap.value = maps[0];

  function makeMaterial(ring) {
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.userData.tuft = !!ring.tuft;
    const own = { uSpacing: { value: ring.s }, uRIn: { value: ring.rIn }, uROut: { value: ring.r }, uWidthMul: { value: ring.w || 1 }, uTile: { value: ring.tile } };
    own.uRingBlend = { value: new THREE.Vector2(ring.enterAt ?? -1, ring.fadeFrom ?? -1) };
    if (ring.tuft) own.uTuftAtlas = { value: tufts ??= tuftTexture() };
    // distant billboard grass (savanna-grass.js xfar ring): tall = card height times this; spots > 0 = the cards stand only
    // on the painted grass spots of the ground (valley-ground.js vgSav2Paint, the same island pattern), 0 = everywhere
    own.uTuftTall = { value: ring.tall || 1 }; own.uSpots = { value: ring.spots || 0 };
    own.uNearCut = { value: new THREE.Vector3(ring.cutStart || 0, ring.cutEnd || 0, ring.cutFloor || 0) };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, own, { uPaintedSurfacePhase: PAINTED_SURFACE_PHASE, uNightLook: NIGHT_LOOK });
      sh.vertexShader = VERT_PARS + (ring.tuft ? 'varying vec2 vTuftUv;\nuniform float uTuftTall, uSpots;\n' + SPOT_NOISE_GLSL : '') + sh.vertexShader
        .replace('#include <beginnormal_vertex>', ring.tuft ? TUFT_VERT : VERT_BODY)
        .replace('#include <begin_vertex>', 'vec3 transformed = bladePos;');
      sh.fragmentShader = PAINTED_FIELD_GLSL + `uniform vec3 uWheatBase, uWheatTip, uGreenBase, uGreenTip; uniform float uTrans;\nvarying float vT, vKind, vGust, vShade, vGreen;\n` + sh.fragmentShader
        .replace('#include <color_fragment>', `
          vec3 cb = mix(uGreenBase, uWheatBase, vKind), ct = mix(uGreenTip, uWheatTip, vKind);
          cb = mix(cb, uGreenBase, vGreen); ct = mix(ct, uGreenTip, vGreen);
          diffuseColor.rgb = mix(cb, ct, smoothstep(0.0, 0.85, vT)) * (0.9 + 0.2 * vShade);
          diffuseColor.rgb *= mix(0.5, 1.0, vT);                       // darker low in the crop
          diffuseColor.rgb += vGust * vT * 0.10 * ct;                  // gusts show as lighter waves`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            float grassTransmission = pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0), 4.0) * vT * uTrans;
            reflectedLight.directDiffuse += grassTransmission * diffuseColor.rgb * directionalLights[0].color * 0.5;
          #endif`);
      if (ring.tuft) {
        sh.fragmentShader = 'uniform sampler2D uTuftAtlas; varying vec2 vTuftUv;\n' + sh.fragmentShader
          .replace('vec3 cb =', `vec4 tuftPaint = texture(uTuftAtlas, vTuftUv);
          if (tuftPaint.a < 0.22) discard;
          vec3 cb =`)
          .replace('gusts show as lighter waves', `gusts show as lighter waves
          #ifdef SAVANNA_PAINTED_STROKES
            diffuseColor.rgb *= mix(0.76, 1.09, tuftPaint.r);
          #else
            diffuseColor.rgb *= mix(0.60, 1.14, tuftPaint.r);
          #endif`);
      }
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
          outgoingLight = paintedFieldLight(outgoingLight, smoothstep(0.25, 0.94, vT));
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => ring.tuft ? 'field-grass-tuft-1' : 'field-grass-2';
    mat.userData.own = own;
    return mat;
  }

  const group = new THREE.Group(); group.name = 'field-grass'; scene.add(group);
  let rings = [];
  let backdrop = null;
  let density = 1;   // 1 = the quality's own spacing; 2 = twice as many blades
  function disposeRings(parent, list) {
    for (const r of list) { r.geo.dispose(); r.mat.dispose(); }
    parent.clear();
  }
  function sizeTilePool(parent, ring) {
    const count = (2 * ring.k + 1) ** 2;
    for (let i = ring.tiles.length; i < count; i++) {
      const mesh = new THREE.Mesh(ring.geo, ring.mat);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      parent.add(mesh);
      ring.tiles.push(mesh);
    }
    for (let i = count; i < ring.tiles.length; i++) ring.tiles[i].visible = false;
  }
  function buildRings(parent, qname, cutStart = 0, cutEnd = 0, cutFloor = 0) {
    const q = typeof qname === 'object' && qname ? qname : GRASS_QUALITY[qname] || GRASS_QUALITY.medium;
    const defs = [{ tile: NEAR_TILE, ...q.near, rIn: 0 }, { tile: FAR_TILE, ...q.far, rIn: q.near.r }];
    if (q.xfar) defs.push({ ...q.xfar, tile: FAR_TILE, rIn: q.far.r });   // optional third, sparser ring further out
    if (q.x2far) defs.push({ ...q.x2far, tile: FAR_TILE, rIn: q.xfar.r });   // optional fourth (painted savanna graded bands)
    return defs.map((d) => {
      d.k = Math.round(d.k * SPLIT);   // profile k counts 16 / 32 m tiles; blocks are smaller, so more of them each side
      const n = Math.max(4, Math.round(d.tile / (d.s / Math.sqrt(density)))); d.s = d.tile / n;   // whole number of blades per tile row
      const geo = d.tuft ? tuftGeometry() : bladeGeometry(d.seg), cells = new Float32Array(n * n * 2);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { cells[(j * n + i) * 2] = i; cells[(j * n + i) * 2 + 1] = j; }
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
      geo.instanceCount = n * n;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.tile / 2, 0, d.tile / 2), d.tile * 0.75 + 4);
      geo.boundingBox = new THREE.Box3(new THREE.Vector3(0, -4, 0), new THREE.Vector3(d.tile, 4, d.tile));
      const mat = makeMaterial({ ...d, cutStart, cutEnd, cutFloor });
      const ring = { ...d, cutStart: cutFloor ? 0 : cutStart, n, geo, mat, tiles: [], at: null, blades: n * n };
      sizeTilePool(parent, ring);
      return ring;
    });
  }
  function build(qname) {
    disposeRings(group, rings);
    if (backdrop) {
      disposeRings(backdrop.group, backdrop.rings);
      backdrop = null;
    }
    rings = buildRings(group, qname);
  }
  build(quality);

  // fill the next map round (cx, cz), a few rows at a time
  function startJob(cx, cz) {
    const k = live === 0 ? 1 : 0;
    job = { k, row: 0, ox: cx - (mapRes / 2) * MAP_STEP, oz: cz - (mapRes / 2) * MAP_STEP, cx, cz };
  }
  function runJob(budgetMs) {
    const t0 = performance.now(), data = maps[job.k].image.data;
    while (job.row < mapRes) {
      const z = job.oz + job.row * MAP_STEP;
      for (let i = 0; i < mapRes; i++) {
        const s = sample(job.ox + i * MAP_STEP, z), o = (job.row * mapRes + i) * 4;
        data[o] = s.h; data[o + 1] = s.crop === 1 ? s.coverage ?? 1 : 0; data[o + 2] = s.crop === 2 ? 1 : 0; data[o + 3] = s.row || 0;
      }
      job.row++;
      if (performance.now() - t0 > budgetMs) break;
    }
    if (job.row >= mapRes) {
      maps[job.k].needsUpdate = true; live = job.k; shared.uMap.value = maps[live];
      shared.uMapOrigin.value.set(job.ox, job.oz); mapCentre = [job.cx, job.cz]; job = null;
      stats.mapRevision++;
      for (const r of rings) r.at = null;   // re-seat tile heights from the new map
      if (backdrop) for (const r of backdrop.rings) r.at = null;
    }
  }

  const stats = { blades: 0, tiles: 0, mapRevision: 0 };
  function update(camera, dt, elapsed) {
    shared.uTime.value = elapsed;
    const cx = camera.position.x, cz = camera.position.z;
    if (!job && (!mapCentre || Math.hypot(cx - mapCentre[0], cz - mapCentre[1]) > RECENTRE)) {
      startJob(Math.round(cx / MAP_STEP) * MAP_STEP, Math.round(cz / MAP_STEP) * MAP_STEP);
    }
    if (job) runJob(live < 0 ? 1e9 : 3);   // first map at once, later ones spread over frames
    updateTiles(rings, cx, cz, stats);
  }
  function updateTiles(list, cx, cz, outStats) {
    let blades = 0, tiles = 0;
    // Speed (2026-11-17): tiles whose blades are ALL shrunk to nothing by the shader are not drawn. Checked every frame
    // (was: only on crossing a tile, with a whole tile of spare margin), so the picture is the same:
    //   past the reach (d >= uROut the blade height is 0), and, for the outer rings, the middle where the inner fade is 0
    //   (d <= uRIn * mix(0.6, 0.35, uFadeThin)). Blades sit up to ~half a spacing (+ row pull) outside their cell: margin.
    const thin = shared.uFadeThin.value, pull = shared.uRowSpacing.value * shared.uRowPull.value;
    for (const r of list) {
      const ti = Math.floor(cx / r.tile), tj = Math.floor(cz / r.tile), key = ti + ',' + tj, side = 2 * r.k + 1;
      if (r.at !== key) {
        r.at = key;
        for (let a = 0; a < side; a++) for (let b = 0; b < side; b++) {
          const m = r.tiles[a * side + b], x = (ti - r.k + a) * r.tile, z = (tj - r.k + b) * r.tile;
          m.position.set(x, sample(x + r.tile / 2, z + r.tile / 2).h, z); m.updateMatrix();
        }
      }
      const margin = r.s + pull + 0.5, rOut = r.r + margin;
      const innerStart = r.enterAt ?? r.rIn * (0.6 + (0.35 - 0.6) * thin);
      const rHole = Math.max(r.cutStart, innerStart < r.rIn ? innerStart : 0) - margin;
      for (let a = 0; a < side; a++) for (let b = 0; b < side; b++) {
        const m = r.tiles[a * side + b], x = (ti - r.k + a) * r.tile, z = (tj - r.k + b) * r.tile;
        const ex = Math.abs(x + r.tile / 2 - cx), ez = Math.abs(z + r.tile / 2 - cz), h = r.tile / 2;
        const near = Math.hypot(Math.max(0, ex - h), Math.max(0, ez - h)), far = Math.hypot(ex + h, ez + h);
        m.visible = near < rOut && far > rHole;
        if (m.visible) { tiles++; blades += r.blades; }
      }
    }
    if (outStats) { outStats.blades = blades; outStats.tiles = tiles; }
  }

  return {
    group, update, stats,
    uniforms: shared,
    setQuality(q) { build(q); },
    setDensity(v, q) { density = v; build(q); },
    getRingMaterial(i) { return rings[i]?.mat; },
    setTuftReach(reach, fadeFrom) {
      const ring = rings[1];
      if (!ring?.tuft || ring.r === reach) return;
      ring.r = reach;
      ring.mat.userData.own.uROut.value = reach;
      ring.mat.userData.own.uRingBlend.value.y = fadeFrom;
      // Reuse the same per-tile geometry and shader. Only the set of tiles changes.
      const radiusInTiles = Math.ceil(reach / ring.tile);
      if (ring.k !== radiusInTiles) {
        ring.k = radiusInTiles;
        ring.at = null;
        sizeTilePool(group, ring);
      }
    },
    prepareBackdrop(q, cutStart, cutEnd, cutFloor) {
      if (!backdrop) {
        const captureGroup = new THREE.Group();
        captureGroup.name = 'field-grass-backdrop';
        backdrop = { group: captureGroup, rings: buildRings(captureGroup, q, cutStart, cutEnd, cutFloor) };
      }
      return backdrop.group;
    },
    withBackdrop(camera, elapsed, enabled, draw) {
      if (!backdrop || live < 0) return draw();
      const { group: captureGroup, rings: captureRings } = backdrop;
      updateTiles(captureRings, camera.position.x, camera.position.z);
      captureRings.forEach((ring, i) => { ring.mat.visible = enabled?.[i] !== false; });
      const liveTime = shared.uTime.value;
      shared.uTime.value = elapsed;
      scene.add(captureGroup);
      try { return draw(); }
      finally { scene.remove(captureGroup); shared.uTime.value = liveTime; }
    },
    refresh() { mapCentre = null; job = null; for (const r of rings) r.at = null; },   // land changed: redo the map
    setVisible(v) { group.visible = v; },
  };
}
