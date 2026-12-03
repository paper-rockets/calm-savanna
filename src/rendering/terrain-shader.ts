import * as THREE from 'three';
import { createStrokes } from './valley-strokes';
import { GRASS_U, GRASS_GLSL } from '../vegetation/valley-grass';

export interface TerrainMaterialOptions {
  vertexColors?: boolean;
  sunDirection?: THREE.Vector3;
  sunColor?: THREE.ColorRepresentation;
  sunIntensity?: number;
  skyColor?: THREE.ColorRepresentation;
  groundColor?: THREE.ColorRepresentation;
  ambientIntensity?: number;
  seaLevel?: number;
  fogColor?: THREE.ColorRepresentation;
  fogDensity?: number;
  fogNear?: number;
  fogFar?: number;
  cloudSpeed?: number;
  cloudScale?: number;
  cloudDensity?: number;
  cloudDarkness?: number;
  grassColor?: THREE.ColorRepresentation;
  slopeColor?: THREE.ColorRepresentation;
  meadowColor?: THREE.ColorRepresentation;
  beachColor?: THREE.ColorRepresentation;
  rockColor?: THREE.ColorRepresentation;
  snowColor?: THREE.ColorRepresentation;
  wireframe?: boolean;
}

export interface TerrainShaderUniforms {
  [uniform: string]: THREE.IUniform;
  uTime: { value: number };
  uSunDirection: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSunIntensity: { value: number };
  uSkyColor: { value: THREE.Color };
  uGroundColor: { value: THREE.Color };
  uAmbientIntensity: { value: number };
  uSeaLevel: { value: number };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uFogNear: { value: number };
  uFogFar: { value: number };
  uCloudSpeed: { value: number };
  uCloudScale: { value: number };
  uCloudDensity: { value: number };
  uCloudDarkness: { value: number };
  uGrassColor: { value: THREE.Color };
  uSlopeColor: { value: THREE.Color };
  uMeadowColor: { value: THREE.Color };
  uBeachColor: { value: THREE.Color };
  uRockColor: { value: THREE.Color };
  uSnowColor: { value: THREE.Color };
  uCameraPosition: { value: THREE.Vector3 };
  uMeadow: { value: THREE.Texture };
}

const vertexShader = `
precision highp float;

out vec3 vWorldPosition;
out vec3 vWorldNormal;
out vec2 vUv;
out float vElevation;
#ifdef USE_COLOR
out vec3 vVertexColor;
#endif

void main() {
  vUv = uv;
  #ifdef USE_COLOR
  vVertexColor = color;
  #endif

  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vElevation = worldPos.y;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const fragmentShader = `
precision highp float;

in vec3 vWorldPosition;
in vec3 vWorldNormal;
in vec2 vUv;
in float vElevation;
#ifdef USE_COLOR
in vec3 vVertexColor;
#endif

out vec4 fragColor;

// Lighting uniforms
uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform float uAmbientIntensity;
uniform float uSeaLevel;

// Atmospheric fog uniforms
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogNear;
uniform float uFogFar;

// Cloud shadow uniforms
uniform float uCloudSpeed;
uniform float uCloudScale;
uniform float uCloudDensity;
uniform float uCloudDarkness;

// Palette uniforms matching reference images
uniform vec3 uGrassColor;   // #62aa35 lush grass
uniform vec3 uSlopeColor;   // #a4c936 sun-warmed yellow-green slope
uniform vec3 uMeadowColor;  // #3a7d28 dark valley meadow
uniform vec3 uBeachColor;   // #d9c58b sandy coastline
uniform vec3 uRockColor;    // #827d70 soft cliff rock
uniform vec3 uSnowColor;    // #f0f4f8 mountain peak

// Camera uniform
uniform vec3 uCameraPosition;

// Smooth per-pixel shading from the ring's normal/height grid (set per ring by clipmap.ts)
uniform sampler2D uRingTex;
uniform sampler2D uParentTex;
uniform vec3 uRingInfo;    // world x, z of texel 0, spacing
uniform vec3 uParentInfo;
uniform vec3 uRingGrid;    // ring origin x, z, cells per side
uniform float uRingSize;
uniform float uHasParent;
uniform float uUseRing;

// Cubic B-spline read (4 bilinear taps): smooth everywhere, so no straight creases along triangle edges
vec4 ringSample(sampler2D tex, vec2 wp, vec3 info) {
  vec2 coord = (wp - info.xy) / info.z;
  vec2 i = floor(coord);
  vec2 f = coord - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 h0 = (i - 1.0 + w1 / g0 + 0.5) / uRingSize;
  vec2 h1 = (i + 1.0 + w3 / g1 + 0.5) / uRingSize;
  return g0.y * (g0.x * texture(tex, vec2(h0.x, h0.y)) + g1.x * texture(tex, vec2(h1.x, h0.y)))
       + g1.y * (g0.x * texture(tex, vec2(h0.x, h1.y)) + g1.x * texture(tex, vec2(h1.x, h1.y)));
}

// Painted meadow picture ported from valley-sandbox (js/painted-meadow.js)
uniform sampler2D uMeadow;
// valley-sandbox js/painted-meadow.js vgPaintMeadow (exact)
vec3 paintMeadow(vec3 base, vec2 wp, float camDist) {
  float green = step(base.b * 1.3, base.g) * step(base.r * .85, base.g);
  if (green < .5) return base;
  const vec3 LUM = vec3(.2126, .7152, .0722);
  const float MEAN = .335;
  float dist = max(length(uCameraPosition.xz - wp), abs(uCameraPosition.y) * .75);
  float nearK = 1.0 - smoothstep(35.0, 160.0, dist);
  mat2 R = mat2(.8, .6, -.6, .8);
  float broadTone = clamp(dot(texture(uMeadow, R * wp / 55.0 + .17, 5.0).rgb, LUM) / MEAN - 1.0, -.4, .4);
  vec3 grass = pow(vec3(.47, .65, .32), vec3(2.2));
  vec3 c = mix(base, grass, .32);
  float fineTone = 0.0; vec3 hue = vec3(1.0);
  if (nearK > 0.0) {
    vec3 fine = texture(uMeadow, wp / 1.25).rgb;
    fineTone = clamp(dot(fine, LUM) / MEAN - 1.0, -.55, .55);
    hue = clamp(fine / max(dot(fine, LUM), .01), vec3(.85), vec3(1.15));
  }
  c *= 1.0 + broadTone * .12 + fineTone * .15 * nearK;
  c *= mix(vec3(1.0), hue, .10 * nearK);
  return c;
}

// ---- valley-sandbox js/infinite/valley-ground.js (ported; world-space light instead of view-space) ----
uniform sampler2D tVgStrokes;
float hash21(vec2 p);
float vgVdNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  // same whole-number hash as the rest (the sandbox's sin() hash is not safe on phone chips)
  vec4 r = vec4(hash21(i), hash21(i + vec2(1.0, 0.0)), hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)));
  return mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y);
}
// hill light and shade: slope turned from the sun goes darker and bluer, turned to it brighter and warmer
vec3 vgValleyDepth(vec3 c, vec3 n, vec3 l) {
  vec3 up = vec3(0.0, 1.0, 0.0);
  float level = dot(up, l);
  vec3 across = l - up * level;
  float slope = dot(n, across) / max(length(across), 0.35);
  float strength = smoothstep(0.02, 0.26, level);
  float shade = smoothstep(0.008, 0.28, -slope) * strength;
  float sun = smoothstep(0.012, 0.32, slope) * strength;
  vec3 cool = c * vec3(0.46, 0.61, 0.77) + vec3(0.008, 0.014, 0.023);
  return mix(mix(c, cool, shade), c * vec3(1.27, 1.17, 0.91), sun);
}
// crisp wavy grass/rock edge
float vgValleyEdge(float w, vec3 wp) {
  float t = 0.5 + (vgVdNoise(wp.xz / 9.0 + 3.7) * 0.6 + vgVdNoise(wp.xz / 2.3 - 1.9) * 0.4 - 0.5) * 0.5;
  float soft = max(0.03, fwidth(w));
  return smoothstep(t - soft, t + soft, w);
}
// bare rock painted in flat dabs
vec3 vgValleyRock(vec3 c, vec3 wp, vec3 nw, float w) {
  if (w < 0.01) return c;
  float wob = vgVdNoise(wp.xz / 31.0) * 9.0;
  float s1 = vgVdNoise(vec2(wp.x / 21.0 + wp.z / 34.0, (wp.y + wob) / 6.5));
  float s2 = vgVdNoise(vec2(wp.z / 19.0 - wp.x / 37.0 + 5.1, (wp.y - wob) / 8.0 + 2.7));
  float stroke = mix(s1, s2, 0.5), blot = vgVdNoise(wp.xz / 47.0 + 11.3);
  float light = smoothstep(0.54, 0.57, stroke * 0.7 + blot * 0.3), dark = 1.0 - smoothstep(0.40, 0.43, stroke * 0.75 + blot * 0.25);
  float crack = 1.0 - smoothstep(0.012, 0.03, abs(vgVdNoise(vec2(wp.x / 9.0 - wp.z / 14.0 + 4.0, (wp.y + wob) / 3.4)) - 0.5));
  vec3 base = c * vec3(1.08, 1.02, 0.9);
  vec3 paint = mix(base, base * vec3(1.17, 1.13, 1.02), light);
  paint = mix(paint, base * vec3(0.74, 0.77, 0.84), dark);
  paint = mix(paint, base * vec3(0.5, 0.54, 0.64), crack * 0.5 * smoothstep(0.3, 0.6, 1.0 - nw.y));
  return mix(c, paint, w);
}
// dry-brush paint over the meadow: big sunlit / shaded patches, long brush marks, bristle tips close up
vec3 vgPaintGround(vec3 g, vec2 xz, float dist) {
  vec2 brush = mat2(0.94, -0.34, 0.34, 0.94) * xz;
  float landscape = vgVdNoise(brush / vec2(225.0, 150.0));
  float broad = texture(tVgStrokes, brush / vec2(460.0, 320.0)).r - 0.5;
  float tone = landscape + broad * 0.22;
  float sunlit = smoothstep(0.50, 0.84, tone);
  float shadow = 1.0 - smoothstep(0.18, 0.51, tone);
  float haze = 1.0 - smoothstep(1200.0, 4200.0, dist);
  g *= mix(vec3(1.0), vec3(1.23, 1.10, 0.88), sunlit * haze);
  g *= mix(vec3(1.0), vec3(0.73, 0.86, 0.98), shadow * haze);
  float middle = 1.0 - smoothstep(240.0, 700.0, dist);
  if (middle > 0.001) {
    float dab = texture(tVgStrokes, brush / vec2(48.0, 35.0) + 0.37).r - 0.5;
    g *= 1.0 + dab * vec3(0.58, 0.40, -0.18) * middle;
  }
  float detail = 1.0 - smoothstep(40.0, 145.0, dist);
  if (detail > 0.001) {
    vec2 tip = mat2(0.97, 0.24, -0.24, 0.97) * brush;
    float bristles = texture(tVgStrokes, tip / vec2(7.0, 5.5) + 0.11).r - 0.5;
    g *= 1.0 + bristles * vec3(0.69, 0.47, -0.12) * detail;
  }
  return g;
}
// ---- the 3D grass's ground (valley-sandbox valley-ground.js vgGrassGround): under the blades the ground takes
// the blades' own colour, and bare dirt patches show where the blades are cut short ----
${GRASS_GLSL}
uniform float uGrassOn, uGrassReach, uTintFloor, uBrightness, uPatchStrength, uPatchScale, uPatchBias;
uniform float uGndVarStrength, uGndVarScale, uGndGrainStrength, uGndGrainScale;
uniform vec3 uGrassBottom, uPatchLush, uPatchDry, uGndVarColor, uDirtColor;
vec3 gdisp(vec3 x) { return pow(max(x, vec3(0.0)), vec3(1.0 / 2.2)); }   // the grass colours are linear; this shader works in screen colours
vec3 vgGrassGround(vec3 c, vec2 xz, float dist) {
  if (uGrassOn < 0.5) return c;
  float near = (1.0 - smoothstep(uGrassReach * 0.7, uGrassReach, dist)) * uTintFloor;
  if (near > 0.001) {
    float pt = pow(clamp(_gmFbm(xz * uPatchScale), 0.0, 1.0), uPatchBias);
    vec3 under = mix(gdisp(uGrassBottom), mix(gdisp(uPatchLush), gdisp(uPatchDry), pt), uPatchStrength) * uBrightness;
    c = mix(c, under, near);
  }
  float dirtNear = 1.0 - smoothstep(uGrassReach, uGrassReach * 1.8, dist);
  if (dirtNear < 0.001) return c;
  float dirt = groundDirt(xz) * dirtNear;
  if (dirt < 0.001) return c;
  vec3 g = mix(c, gdisp(uDirtColor) * uBrightness, dirt);
  vec3 vc = gdisp(uGndVarColor) * uBrightness;
  g += (vc - g) * (_gmFbm(xz * uGndVarScale) - 0.5) * uGndVarStrength * dirt;
  g += (vc - g) * (_gmFbm(xz * uGndGrainScale) - 0.5) * uGndGrainStrength * dirt;
  return max(g, vec3(0.0));
}
// meadow paint plus sparse drifts of flower dabs close up
vec3 vgValleyGrass(vec3 c, vec2 xz, float w, float dist) {
  if (w < 0.01 || dist > 4200.0) return c;
  vec3 paint = vgPaintGround(c, xz, dist);
  float flowers = 1.0 - smoothstep(24.0, 72.0, dist);
  if (flowers > 0.01) {
    float drift = smoothstep(0.52, 0.71, vgVdNoise(xz / 28.0 + 77.0) * 0.68 + vgVdNoise(xz / 6.5 + 5.0) * 0.32);
    vec2 grid = xz / 0.86;
    vec2 cell = floor(grid);
    vec4 h = fract(sin(vec4(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(93.7, 67.3)), dot(cell, vec2(27.1, 53.9)))) * 43758.5453);
    vec2 offset = (fract(grid) - (0.31 + 0.38 * h.xy)) * vec2(1.0, 1.15);
    float radius = mix(0.16, 0.245, h.x);
    float aa = clamp(max(fwidth(grid.x), fwidth(grid.y)) * 0.28, 0.015, 0.095);
    float petal = min(length(offset), length(offset + vec2(0.07, -0.04)) + 0.025);
    float dab = (1.0 - smoothstep(radius - aa, radius + aa, petal)) * step(h.z, 0.58 * drift * flowers);
    vec3 col = h.w < 0.62 ? vec3(0.98, 0.94, 0.77) : (h.w < 0.94 ? vec3(0.99, 0.79, 0.21) : vec3(0.82, 0.49, 0.72));
    paint = mix(paint, pow(col, vec3(2.2)), dab * flowers * 0.93);
  }
  return mix(c, paint, w);
}

// Fast Procedural Noise for WebGL 2
// Whole-number hash: bit-exact on every graphics chip. The old float hash blew tiny rounding
// differences up into a different value, so on phone chips the four corners of a noise cell did not
// agree with the neighbouring cell and the noise showed straight steps along its grid lines.
float hash21(vec2 p) {
  uvec2 q = uvec2(ivec2(p));
  uint h = q.x * 0x9E3779B1u + q.y * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  return float(h >> 8) * (1.0 / 16777216.0);
}

float valueNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  // Quintic smooth interpolation curve
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2D(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise2D(p);
    p = rot * p * 2.05;
    a *= 0.5;
  }
  return v;
}

// Procedural animated cloud shadows across terrain using world-space noise
float getCloudShadow(vec2 worldXZ, float time) {
  vec2 windDir = normalize(vec2(0.85, 0.45));
  vec2 p = (worldXZ + windDir * time * uCloudSpeed) * uCloudScale;

  float n1 = valueNoise2D(p);
  float n2 = valueNoise2D(p * 2.15 + vec2(4.2, 8.7)) * 0.48;
  float cloudFbm = (n1 + n2) / 1.48;

  float cutoff = 1.0 - uCloudDensity;
  float softness = 0.14;
  float shadowMask = smoothstep(cutoff - softness, cutoff + softness, cloudFbm);

  return 1.0 - shadowMask * uCloudDarkness;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  float smoothH = vWorldPosition.y;
  if (uUseRing > 0.5) {
    vec4 r = ringSample(uRingTex, vWorldPosition.xz, uRingInfo);
    vec3 nr = vec3(r.x, sqrt(max(1.0 - r.x * r.x - r.y * r.y, 0.0)), r.y);
    float hr = r.z;
    if (uHasParent > 0.5) {
      // same blend as the geometry: fully the parent ring's values over the last 4 cells, blend over 8
      vec2 lc = (vWorldPosition.xz - uRingGrid.xy) / uRingInfo.z;
      float d = min(min(lc.x, uRingGrid.z - lc.x), min(lc.y, uRingGrid.z - lc.y));
      float t = clamp((8.0 - d) / 4.0, 0.0, 1.0);
      float w = t * t * (3.0 - 2.0 * t);
      if (w > 0.0) {
        vec4 pr = ringSample(uParentTex, vWorldPosition.xz, uParentInfo);
        vec3 np = vec3(pr.x, sqrt(max(1.0 - pr.x * pr.x - pr.y * pr.y, 0.0)), pr.y);
        nr = mix(nr, np, w);
        hr = mix(hr, pr.z, w);
      }
    }
    N = normalize(nr);
    smoothH = hr;
  }
  vec3 L = normalize(uSunDirection);
  vec3 V = normalize(uCameraPosition - vWorldPosition);

  // Slope: 0 = flat horizontal ground (N.y = 1), 1 = vertical cliff (N.y = 0)
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);

  // Noise break-up for organic transitions without artificial banding
  float macroNoise = fbm2D(vWorldPosition.xz * 0.008) - 0.5;
  float microNoise = valueNoise2D(vWorldPosition.xz * 0.14) - 0.5;

  // High-frequency turf streaks and blade texture up close (visible within 350m)
  float closeDistance = length(uCameraPosition - vWorldPosition);
  float closeBlend = 1.0 - smoothstep(15.0, 320.0, closeDistance);
  float fineGrass1 = valueNoise2D(vWorldPosition.xz * 1.6);
  float fineGrass2 = valueNoise2D(vWorldPosition.xz * 3.8 + vec2(1.7, 3.4));
  float turfStreak = (fineGrass1 * 0.6 + fineGrass2 * 0.4 - 0.5) * 0.16 * closeBlend;

  // 1. Rock Cliffs: steep slopes expose soft cliff rock (#827d70)
  float rockThreshold = 0.38 + macroNoise * 0.12;
  float rockFactor = smoothstep(rockThreshold - 0.08, rockThreshold + 0.18, slope);
  float rockStrata = sin(vWorldPosition.y * 0.45 + macroNoise * 4.0) * 0.08;
  vec3 rockColor = uRockColor * (1.0 + rockStrata);

  // 2. Sandy Coastline: low elevation near sea level (#d9c58b)
  float heightAboveSea = vWorldPosition.y - uSeaLevel;
  float beachHeightLimit = 3.5 + macroNoise * 2.2;
  float beachFactor = 1.0 - smoothstep(0.8, beachHeightLimit, heightAboveSea);
  beachFactor *= (1.0 - smoothstep(0.35, 0.60, slope));
  beachFactor = clamp(beachFactor, 0.0, 1.0);

  // 3. Valley Meadows (#3a7d28) in depressions and flat valley floors
  float valleyHeight = uSeaLevel + 35.0 + macroNoise * 14.0;
  float valleyFactor = 1.0 - smoothstep(uSeaLevel + 2.0, valleyHeight, smoothH);
  valleyFactor *= (1.0 - smoothstep(0.12, 0.35, slope));

  // 4. Sun-warmed yellow-green slopes (#a4c936)
  // Gentle rolling slopes oriented towards the sun
  vec2 horizNormal = normalize(N.xz + vec2(1e-5));
  vec2 horizSun = normalize(L.xz + vec2(1e-5));
  float sunFacing = clamp(dot(horizNormal, horizSun), 0.0, 1.0);
  float slopeAngleFactor = smoothstep(0.03, 0.42, slope);
  float warmSlopeFactor = sunFacing * slopeAngleFactor * 0.95;

  // Broad golden-green landscape field variation matching reference images
  float macroField = fbm2D(vWorldPosition.xz * 0.0028) * 0.5 + 0.5;
  vec3 grassBase = mix(uGrassColor, uSlopeColor, macroField * 0.42);
  grassBase = grassBase * (1.0 + microNoise * 0.12 + turfStreak);

  // Composite vegetated surface
  vec3 vegetatedColor = mix(grassBase, uMeadowColor, clamp(valleyFactor * 0.85, 0.0, 1.0));
  vegetatedColor = mix(vegetatedColor, uSlopeColor, clamp(warmSlopeFactor + macroNoise * 0.15, 0.0, 1.0));
  vegetatedColor = paintMeadow(vegetatedColor, vWorldPosition.xz, closeDistance);

  // Composite full procedural palette
  vec3 proceduralColor = mix(vegetatedColor, uBeachColor, beachFactor);
  proceduralColor = mix(proceduralColor, rockColor, rockFactor);

  // valley-sandbox ground paint, in the same order as there: paint, rock dabs, then hill light and shade
  float rockW = vgValleyEdge(rockFactor, vWorldPosition);
  float grassW = (1.0 - rockW) * (1.0 - beachFactor);
  proceduralColor = vgValleyGrass(proceduralColor, vWorldPosition.xz, grassW, closeDistance);
  proceduralColor = mix(proceduralColor, vgGrassGround(proceduralColor, vWorldPosition.xz, closeDistance), grassW);
  proceduralColor = vgValleyRock(proceduralColor, vWorldPosition, N, rockW);
  proceduralColor = vgValleyDepth(proceduralColor, N, L);

  vec3 surfaceColor = proceduralColor;

  // --- Lighting & Shadow Calculation ---
  // Animated drifting cloud shadows across terrain
  float cloudShadow = getCloudShadow(vWorldPosition.xz, uTime);

  // Smooth surface normal shading with Half-Lambert wrap for painterly illumination
  float NdotL = dot(N, L);
  float wrap = 0.28;
  float diffuse = clamp((NdotL + wrap) / (1.0 + wrap), 0.0, 1.0);
  diffuse = smoothstep(0.0, 1.0, diffuse);

  // Directional sunlight with warm highlights and cloud shadow occlusion
  vec3 directSun = uSunColor * (diffuse * uSunIntensity * cloudShadow);

  // In bright sunlight outside cloud shadows, add luminous golden-lime radiance matching reference
  float sunExposure = smoothstep(0.18, 0.95, cloudShadow * diffuse);
  vec3 responsiveSurface = mix(surfaceColor, uSlopeColor, sunExposure * 0.12 * (1.0 - rockFactor) * (1.0 - beachFactor));

  // Hemispheric ambient bounce: sky bounce from zenith, warm ground bounce from below
  float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 ambientLight = mix(uGroundColor, uSkyColor, hemi) * uAmbientIntensity;

  // Total illuminated surface color
  vec3 litColor = responsiveSurface * (ambientLight + directSun);

  // Subtle warm specular sheen on sunlit grass slopes
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float spec = pow(NdotH, 32.0) * 0.07 * cloudShadow * (1.0 - rockFactor);
  litColor += uSunColor * spec;

  // --- Atmospheric Distance Fog ---
  float dist = length(uCameraPosition - vWorldPosition);
  float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 1.25));
  fogFactor = clamp(fogFactor, 0.0, 1.0);

  // Forward solar inscattering halo in fog
  float sunInscatter = pow(max(dot(-V, L), 0.0), 4.0) * 0.35;
  vec3 atmosphericFogColor = mix(uFogColor, uSunColor * 1.05, sunInscatter);

  vec3 finalColor = mix(litColor, atmosphericFogColor, fogFactor);

  fragColor = vec4(finalColor, 1.0);
}
`;

// Painted grass picture (from valley-sandbox), mirrored so no seam can show
const MEADOW_TEX = new THREE.Texture();
MEADOW_TEX.wrapS = MEADOW_TEX.wrapT = THREE.MirroredRepeatWrapping;
MEADOW_TEX.colorSpace = THREE.SRGBColorSpace;
MEADOW_TEX.anisotropy = 8;
MEADOW_TEX.generateMipmaps = true;
MEADOW_TEX.minFilter = THREE.LinearMipmapLinearFilter;
new THREE.ImageLoader().load('/assets/toon-grass-painted-v2.jpg', (img) => {
  MEADOW_TEX.image = img;
  MEADOW_TEX.needsUpdate = true;
});

export class TerrainMaterial extends THREE.ShaderMaterial {
  declare uniforms: TerrainShaderUniforms;

  constructor(options: TerrainMaterialOptions = {}) {
    const grassColor = new THREE.Color(options.grassColor ?? '#62aa35');
    const slopeColor = new THREE.Color(options.slopeColor ?? '#a4c936');
    const meadowColor = new THREE.Color(options.meadowColor ?? '#3a7d28');
    const beachColor = new THREE.Color(options.beachColor ?? '#d9c58b');
    const rockColor = new THREE.Color(options.rockColor ?? '#827d70');
    const snowColor = new THREE.Color(options.snowColor ?? '#f0f4f8');

    const sunDir = options.sunDirection?.clone().normalize() ?? new THREE.Vector3(0.58, 0.68, 0.45).normalize();
    const sunColor = new THREE.Color(options.sunColor ?? '#fff5dd');
    const skyColor = new THREE.Color(options.skyColor ?? '#69a9ec');
    const groundColor = new THREE.Color(options.groundColor ?? '#2d5420');
    const fogColor = new THREE.Color(options.fogColor ?? '#c7e3fc');

    const uniforms: TerrainShaderUniforms = {
      uTime: { value: 0.0 },
      uSunDirection: { value: sunDir },
      uSunColor: { value: sunColor },
      uSunIntensity: { value: options.sunIntensity ?? 1.35 },
      uSkyColor: { value: skyColor },
      uGroundColor: { value: groundColor },
      uAmbientIntensity: { value: options.ambientIntensity ?? 0.42 },
      uSeaLevel: { value: options.seaLevel ?? 0.0 },
      uFogColor: { value: fogColor },
      uFogDensity: { value: options.fogDensity ?? 0.00038 },
      uFogNear: { value: options.fogNear ?? 100.0 },
      uFogFar: { value: options.fogFar ?? 3500.0 },
      uCloudSpeed: { value: options.cloudSpeed ?? 14.0 },
      uCloudScale: { value: options.cloudScale ?? 0.0014 },
      uCloudDensity: { value: options.cloudDensity ?? 0.52 },
      uCloudDarkness: { value: options.cloudDarkness ?? 0.62 },
      uGrassColor: { value: grassColor },
      uSlopeColor: { value: slopeColor },
      uMeadowColor: { value: meadowColor },
      uBeachColor: { value: beachColor },
      uRockColor: { value: rockColor },
      uSnowColor: { value: snowColor },
      uCameraPosition: { value: new THREE.Vector3() },
      ...GRASS_U,
      uMeadow: { value: MEADOW_TEX },
      tVgStrokes: { value: createStrokes() },
      uRingTex: { value: null },
      uParentTex: { value: null },
      uRingInfo: { value: new THREE.Vector3(0, 0, 1) },
      uParentInfo: { value: new THREE.Vector3(0, 0, 1) },
      uRingGrid: { value: new THREE.Vector3(0, 0, 64) },
      uRingSize: { value: 67 },
      uHasParent: { value: 0 },
      uUseRing: { value: 0 },
    } as any;

    super({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader,
      uniforms,
      vertexColors: options.vertexColors ?? true,
      wireframe: options.wireframe ?? false,
    });
  }

  public update(deltaTime: number, camera: THREE.Camera, sunDirection?: THREE.Vector3): void {
    this.uniforms.uTime.value += deltaTime;
    this.uniforms.uCameraPosition.value.copy(camera.position);

    if (sunDirection) {
      this.uniforms.uSunDirection.value.copy(sunDirection).normalize();
    }
  }

  public setSeaLevel(seaLevel: number): void {
    this.uniforms.uSeaLevel.value = seaLevel;
  }

  public setFogDensity(density: number): void {
    this.uniforms.uFogDensity.value = density;
  }

  public setSunDirection(dir: THREE.Vector3): void {
    this.uniforms.uSunDirection.value.copy(dir).normalize();
  }
}

export function createTerrainMaterial(options?: TerrainMaterialOptions): TerrainMaterial {
  return new TerrainMaterial(options);
}
