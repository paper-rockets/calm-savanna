// Core water maths as plain GLSL chunks (portable to Godot's shader language / Unity HLSL).
// Nothing here knows about Three.js objects: only uniforms and textures.
//   TERRAIN_GLSL  ground height + distance to the shoreline, from the baked terrain map
//   SHORE_GLSL    waves that roll in, break and wash up the beach (height, foam, swash)
//   NOISE_GLSL    small value noise
// Rule from Super Water: loops use a count the shader compiler cannot know (uTime<-1e9?0:N), and
// each heavy function is called from ONE place, so Windows' compiler does not copy it many times.

// Phone-safe hash (Pro sets SAFE_HASH): the classic fract(sin(big)) hash needs sin() of huge numbers,
// which phone GPUs work out roughly, so it shows as hard blocks and straight lines there.
// This one (sine-free, small numbers only) gives the same answer on every device. (The first phone
// fix mixed whole-number bits: right on phones too, but it made Windows' shader translator take
// ~3 s longer before the first picture.)
// Public hash12-style formula by David Hoskins (Hash without Sine); see THIRD_PARTY_NOTICES.md.
export const SAFE_HASH_GLSL = /* glsl */`
#if defined(SAFE_HASH) && !defined(SAFE_HASH_FN)
#define SAFE_HASH_FN
float safeHash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx)*0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y)*p3.z);
}
#endif`;

export const NOISE_GLSL = /* glsl */`${SAFE_HASH_GLSL}
#ifdef SAFE_HASH
float wHash(vec2 p){ return safeHash(p); }
#else
float wHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
#endif
float wNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
}`;

export const TERRAIN_GLSL = /* glsl */`
uniform sampler2D tTerrain; uniform float uMapSize;
// x = ground height (m), y = distance to the shoreline (m, + in water, - on land)
// SMOOTH_SHORE (Pro): y = the map's smoothed distance (alpha), so shore wave crests are round out
// at sea instead of cornered; Toon keeps the true distance
#ifdef SMOOTH_SHORE
#define TER_SWZ xw
#define TER_SWZ3 xwz
#else
#define TER_SWZ xy
#define TER_SWZ3 xyz
#endif
vec2 terrainAt(vec2 p){
  vec2 uv = p/uMapSize + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(-60.0, 1000.0);
  vec2 t = texture2D(tTerrain, uv).TER_SWZ;
  // beyond the edge of the map the sea is just deep: blend there over the last 5 %
  float edge = smoothstep(0.45, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  return mix(t, vec2(-60.0, 1000.0), edge);
}
// same plus z = flood height (how high the sea must rise to reach this spot from the open sea)
vec3 terrainAt3(vec2 p){
  vec2 uv = p/uMapSize + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(-60.0, 1000.0, -60.0);
  vec3 t = texture2D(tTerrain, uv).TER_SWZ3;
  float edge = smoothstep(0.45, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  return mix(t, vec3(-60.0, 1000.0, -60.0), edge);
}`;

// Shore waves. Crests travel toward the shore (phase grows with distance from the shore, like a
// wave slowing down in shallow water: arrival time ~ sqrt(distance)), get taller as the water gets
// shallow, break into foam, then run up the sand and slide back.
export const SHORE_GLSL = /* glsl */`
uniform float uShoreAmp, uShorePeriod, uShoreFoam;
// phase (in waves) at a point; whole numbers = a crest (single noise lookup for speed)
float shorePhase(vec2 p, float sd, float t){
  float wob = (wNoise(p*0.015 + 2.3) - 0.5)*1.55;
  return t/uShorePeriod + 0.31*sqrt(max(sd, 0.0) + 1.0) + wob;
}
// Analytic wave height, foam, and radial slope (dh/dsd) in a single pass without finite-difference loops
vec3 shoreWaveFull(vec2 p, vec2 ter, float t){
  float sd = ter.y, d = max(-ter.x, 0.0);
#ifdef SMOOTH_SHORE
  if (sd > 40.0 || sd < -1.0 || uShoreAmp <= 0.0) return vec3(0.0);
  float env = smoothstep(40.0, 15.0, sd);
  const float secMin = 0.0;
#else
  if (sd > 95.0 || sd < -1.0 || uShoreAmp <= 0.0) return vec3(0.0);
  float env = smoothstep(95.0, 45.0, sd);
  const float secMin = 0.12;
#endif
  float ph = shorePhase(p, sd, t), f = fract(ph);
  float eTerm = exp(-f*4.5);
  float u = clamp((f - 0.78)*4.54545, 0.0, 1.0);
  float sm = u*u*(3.0 - 2.0*u);
  float fTerm = sm*sm;
  float shape = max(eTerm, fTerm);
  float dShape = fTerm > eTerm ? 27.2727*u*(1.0 - u)*sm : -4.5*eTerm;
  float nWave = wNoise(p*0.024 + vec2(ph*0.22 + t*0.015, -ph*0.15));
  float sets = 0.45 + 0.55*nWave;
  float secs = smoothstep(0.28, 0.62, nWave);
  float shoal = clamp(pow(4.0/max(d, 0.8), 0.35), 1.0, 1.8) * mix(0.45, 1.0, smoothstep(0.2, 1.4, d));
  float A = uShoreAmp*env*sets*shoal*mix(secMin, 1.0, secs);
  float h = A*(shape - 0.18);
  float dh_dsd = A*dShape*(0.155*inversesqrt(max(sd, 0.0) + 1.0));
  float B = max(uShoreAmp, 0.3);
  if (d >= max(7.3*B, 0.7) || uShoreFoam <= 0.001) return vec3(h, 0.0, dh_dsd);
  float fl = floor(ph + 0.5);
  float nCrest = wNoise(p*0.06 + vec2(fl*2.9, 1.7));
  float nFine = wNoise(p*0.26 - t*0.05);
  float pieces = smoothstep(0.25, 0.7, nCrest);
#ifdef SMOOTH_SHORE
  float pMin = 0.0, tMin = 0.08, edgeGap = smoothstep(0.3, 0.62, nCrest);
#else
  float pMin = 0.35, tMin = 0.3, edgeGap = 1.0;
#endif
  float thick = nCrest*0.7 + nFine*0.3;
  float surf = smoothstep(4.0*B + 0.1, 0.9*B, d)*env;
  float c = (f > 0.5 ? f - 1.0 : f) - (nFine - 0.5)*0.09;
  float lip = (c < 0.0 ? smoothstep(-0.24, -0.01, c) : exp(-c*14.0))*smoothstep(5.6*B, 1.8*B, d)*env*sets*mix(pMin, 1.0, pieces)*1.3;
  float trail = exp(-f*mix(5.0, 2.2, thick))*surf*mix(tMin, 1.0, pieces)*mix(0.55, 1.15, thick);
  float old = exp(-f*1.2)*smoothstep(7.3*B, 1.35*B, d)*env*0.42*smoothstep(0.25, 0.65, nCrest);
  float froth = surf*0.22*smoothstep(0.35, 0.8, nFine);
  float edge = smoothstep(0.7, 0.0, d)*0.4*nFine*edgeGap;
  float foam = clamp(max(lip, max(trail*0.85 + froth, old))*mix(secMin*1.25, 1.0, secs) + edge, 0.0, 0.85)*uShoreFoam;
  return vec3(h, foam, dh_dsd);
}
// in the water: x = height (m), y = foam 0..1
vec2 shoreWave(vec2 p, vec2 ter, float t){
  return shoreWaveFull(p, ter, t).xy;
}
// how far up the wash has run (0..1) at wave phase u: rushes up fast (first 30 % of the wave),
// slides back slower, then dry until the next one
float swashRun(float u){ return u < 0.3 ? sin(u/0.3*1.5708) : max(cos((u - 0.3)/0.55*1.5708), 0.0); }
// The wash on the sand, for ANY shore: it climbs to a HEIGHT (set by the wave size), so on a flat beach
// it runs far and on a steep one only a little, with nothing to tune per beach.
vec4 shoreSwashH(vec2 p, vec3 ter, vec2 g, float t){
  float sd = ter.y;
  if (sd > 40.0 || sd < -150.0 || uShoreAmp <= 0.0) return vec4(0.0);
  float y = max(ter.x, ter.z);
#ifdef SMOOTH_SHORE
  float slope = max(length(g), 0.01 + 0.05*smoothstep(0.0, 0.15, ter.z - ter.x));
#else
  float slope = max(length(g), 0.01);
#endif
  float ph = shorePhase(p, 0.0, t), u = fract(ph), r = swashRun(u);
  float nA = wNoise(p*0.03 + vec2(ph*0.29, -ph*0.19));
  float nB = wNoise(p*0.08 + vec2(floor(ph)*3.7, 2.0));
  float nC = wNoise(p*0.22 + t*0.12);
  float sets = 0.45 + 0.55*nA;
  float top = 0.15 + 0.7*uShoreAmp;
  float tongue = min(nB, nA);
  float secs = smoothstep(0.28, 0.62, nA);
  float frontH = top*sets*r*mix(0.45, 1.3, smoothstep(0.1, 0.7, tongue))*mix(0.3, 1.0, secs);
  float behind = (frontH - y)/slope + (nC - 0.5)*0.6;
  float inReach = 1.0;
#ifdef SMOOTH_SHORE
  float reach = (8.0 + 14.0*uShoreAmp)*(0.6 + 0.8*nB);
  inReach = smoothstep(-reach, -reach*0.6, sd);
#endif
  float cover = smoothstep(-0.3, 0.5, behind)*smoothstep(40.0, 25.0, sd)*inReach;
  float moving = smoothstep(0.0, 0.05, u)*(1.0 - smoothstep(0.65, 0.9, u));
  float edgeLine = smoothstep(-0.25, 0.1, behind)*smoothstep(0.9, 0.2, behind)*moving*smoothstep(0.2, 0.5, nC)*secs*inReach;
  float net = cover*mix(0.42, 0.7, exp(-max(behind, 0.0)/6.0))*smoothstep(0.0, 0.04, u)*(1.0 - smoothstep(0.5, 0.9, u));
  float foam = clamp(edgeLine*0.95 + net, 0.0, 1.0)*uShoreFoam;
  float wet = smoothstep(top*0.95*(0.7 + 0.75*nA), top*0.3, y);
#ifdef SMOOTH_SHORE
  wet *= smoothstep(-reach*1.6, -reach*0.9, sd);
#endif
  float m1 = (y - top*(1.0 + 0.2*nA))/slope, m2 = (y - top*(1.35 + 0.3*nB))/slope;
  float marks = (exp(-m1*m1*6.0) + exp(-m2*m2*8.0)*0.7)*smoothstep(0.5, 0.7, nB)*smoothstep(0.3, 0.6, nC);
  return vec4(cover, foam, wet, marks);
}
// older call (Toon page): works out the slope itself
vec3 shoreSwash(vec2 p, vec2 ter, float t){
  vec2 g = vec2(terrainAt(p + vec2(0.8, 0.0)).x - ter.x, terrainAt(p + vec2(0.0, 0.8)).x - ter.x)/0.8;
  return shoreSwashH(p, vec3(ter, ter.x), g, t).xyz;
}`;

// Foam picture lookup: soft bubbly cells; amount 0..1 eats into the picture from its brightest parts
export const FOAM_GLSL = /* glsl */`
uniform sampler2D tFoam;
float foamPattern(vec2 p, float amount){
  if (amount < 0.005) return 0.0;
  float a = texture2D(tFoam, p*0.11).r, b = texture2D(tFoam, p*0.37 + 0.3).r;
  float pat = a*0.75 + b*0.25;
  return smoothstep(1.0 - amount, 1.0 - amount + 0.16, pat)*min(amount*1.6, 1.0);
}
float foamSoftAlpha(float pat, float amount){
  float t0 = 1.0 - amount;
  float lace = smoothstep(t0 - 0.08, t0 + 0.3, pat);
  float core = smoothstep(t0 + 0.12, t0 + 0.5, pat);
  return lace*mix(0.35, 0.9, core)*min(amount*1.6, 1.0);
}
float foamPatternSoft(vec2 p, float amount){
  if (amount < 0.005) return 0.0;
  float a = texture2D(tFoam, p*0.11).r, b = texture2D(tFoam, p*0.37 + 0.3).r;
  return foamSoftAlpha(a*0.75 + b*0.25, amount);
}
// Surf foam combed into threads along dir using 2 texture reads instead of 5
float foamPatternStreak(vec2 p, vec2 dir, float amount){
  if (amount < 0.005) return 0.0;
  vec2 along = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x)));
  float a = texture2D(tFoam, vec2(along.x*0.055, along.y*0.11)).r;
  float b = texture2D(tFoam, p*0.37 + 0.3).r;
  return foamSoftAlpha(clamp(0.5 + (a*0.75 + b*0.25 - 0.5)*1.5, 0.0, 1.0), amount);
}`;

