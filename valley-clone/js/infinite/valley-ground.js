// Depth for the valley island's ground (terrain=island-sandbox, switched on by valley-look.js; 0 = the game's
// ground exactly as before). Painted valley's land reads deep because (1) a slope turned from the sun goes clearly
// darker and bluer and a slope turned to it brighter and warmer, and (2) far land goes paler and bluer.
// The game's toon steps keep even a slope in full shade at 54 % of the sun, so its hills melt into one green.
// Used by the near ground (ground-material.js) and the far land (horizon-terrain.js), so the two always match.
import { Vector4, Color } from 'three';
import { createStrokes } from './valley-strokes.js';
import { VALLEY_TREE_SHADE, VALLEY_TREE_SHADE_GLSL } from './valley-tree-shade.js';
import { GRASS_U, GRASS_GLSL } from './valley-grass-look.js';
import { WATER_TIME } from './painted-water.js';
import { PAINTED_FIELD_GLSL, PAINTED_SURFACE_PHASE, NIGHT_LOOK, SAV2_SWATHE, SAV2_SWATHE_GLSL } from './savanna-lighting.js';
import { WATERHOLE } from './valley-shape.js';
// Savanna 2 waterhole numbers and colours for the shader (same as the ground paint in savanna2-land.js)
const WH = Object.fromEntries(Object.entries(WATERHOLE).map(([k, v]) => [k, typeof v === 'number' ? v.toFixed(2)
  : 'vec3(' + [1, 3, 5].map((i) => (parseInt(v.slice(i, i + 2), 16) / 255) ** 2.2).map((c) => c.toFixed(4)).join(', ') + ')']));
// Painted valley's paint filter over the whole picture (atmosphere-post.js vgPainted); 1 = on (valley-look.js)
export const VALLEY_PAINT = { value: 0 };
// Shore radii packed 4 per vec4 (owner 2026-11-20, phone showed no ground): 64 single floats took 64 uniform slots, and
// the ground shader went over the phone's limit (275 vs Snapdragon's usual 256), so it failed to build and the land vanished.
export const SAVANNA_BANK = { uSavannaLake: { value: new Vector4() }, uSavannaBankRadii: { value: Array.from({ length: 16 }, () => new Vector4()) } };
export function setSavannaBankRadii(shore) {
  const v = SAVANNA_BANK.uSavannaBankRadii.value;
  for (let i = 0; i < 16; i++) v[i].set(shore[i * 4] ?? 0, shore[i * 4 + 1] ?? 0, shore[i * 4 + 2] ?? 0, shore[i * 4 + 3] ?? 0);
}
export const VALLEY_GROUND = { uValleyDepth: { value: 0 }, tVgStrokes: { value: null }, uSav2Paint: { value: 0 }, uSav2SceneGrass: { value: 0 },
  // Savanna painted: ground under the tall grass takes the grass's own colour (savanna-grass.js keeps it in step with
  // the grass colour settings), so gaps between blades and the field past their reach match (owner 2026-11-18).
  uSav2GrassTint: { value: new Color('#e8901f') }, uSav2GrassMatch: { value: 0.85 } };

const GLSL = GRASS_GLSL + VALLEY_TREE_SHADE_GLSL + PAINTED_FIELD_GLSL + SAV2_SWATHE_GLSL + `
uniform float uValleyDepth;
// c = ground paint, n = the ground's direction and l = the sun's (both as the camera sees them), dist = metres away
vec3 vgValleyDepth(vec3 c, vec3 n, vec3 l, float crop){
  if (uValleyDepth < 0.001) return c;
  vec3 up = viewMatrix[1].xyz;
  float level = dot(up, l);
  // Remove the sun's vertical component so the side facing it stays readable from above.
  vec3 across = l - up * level;
  float slope = dot(n, across) / max(length(across), 0.35);
  float strength = smoothstep(0.02, 0.26, level) * uValleyDepth * mix(1.0, 0.68, clamp(crop, 0.0, 1.0));
  float shade = smoothstep(0.008, 0.28, -slope) * strength;
  float sun = smoothstep(0.012, 0.32, slope) * strength;
  vec3 cool = c * vec3(0.46, 0.61, 0.77) + vec3(0.008, 0.014, 0.023);
  return mix(mix(c, cool, shade), c * vec3(1.27, 1.17, 0.91), sun);
}
// is this dot of the sharp near ground picture a crop field (1) or grass (0)? -1 = not the valley island.
// The valley's crops (gold, olive) are clearly warmer than its meadow greens.
float vgValleyField(vec3 c){
  if (uValleyDepth < 0.001) return -1.0;
  return smoothstep(0.58, 0.70, c.r / max(c.g, 0.001));
}
float vgRockPx = 0.0;   // how much of this point is bare rock or bare ground (set by the ground paint before the light)
float vgVdNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 d = vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)));
  vec4 r = fract(sin(d) * 43758.5453);
  return mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y);
}
// Grass meets rock along a crisp, wavy painted edge instead of a blurry fade (w = rock weight 0..1).
float vgValleyEdge(float w, vec3 wp){
  if (uValleyDepth < 0.001) return w;
  float t = 0.5 + (vgVdNoise(wp.xz / 9.0 + 3.7) * 0.6 + vgVdNoise(wp.xz / 2.3 - 1.9) * 0.4 - 0.5) * 0.5;
  float soft = max(0.03, fwidth(w));
  // crisp ragged edge only for real faces; half-rocky ground (scree, rocky tops) stays a soft blend, otherwise it
  // broke into hard rock blotches that read as red / blue camouflage (owner 2026-11-15; test view &gpaint=1)
  return mix(w, smoothstep(t - soft, t + soft, w), smoothstep(0.55, 0.85, w));
}
// Bare rock and bare ground painted in flat dabs (owner 2026-11-12: "painted pls"): three tones of the rock's own
// colour laid in long strokes that lie along the hillside, with a soft edge between dabs, and cool cracks.
// c = ground paint, wp = world point, nw = world normal, w = how much of this point is rock or bare ground (0..1)
vec3 vgValleyRock(vec3 c, vec3 wp, vec3 nw, float w){
  if (uValleyDepth < 0.001 || w < 0.01) return c;
  // broad dabs, long across the face and short up it; world axes only (a turning stroke direction gave swirls)
  float wob = vgVdNoise(wp.xz / 31.0) * 9.0;
  float s1 = vgVdNoise(vec2(wp.x / 21.0 + wp.z / 34.0, (wp.y + wob) / 6.5));
  float s2 = vgVdNoise(vec2(wp.z / 19.0 - wp.x / 37.0 + 5.1, (wp.y - wob) / 8.0 + 2.7));
  float stroke = mix(s1, s2, 0.5), blot = vgVdNoise(wp.xz / 47.0 + 11.3);
  // owner 2026-11-15 ("we cannot have this": hills in red / blue / green camouflage): the dabs were hard-edged and
  // tinted warm (red-brown) or cool (blue); now they are soft and only lighter or darker in the stone's own colour
  float light = smoothstep(0.50, 0.62, stroke * 0.7 + blot * 0.3), dark = 1.0 - smoothstep(0.36, 0.48, stroke * 0.75 + blot * 0.25);
  float crack = 1.0 - smoothstep(0.012, 0.03, abs(vgVdNoise(vec2(wp.x / 9.0 - wp.z / 14.0 + 4.0, (wp.y + wob) / 3.4)) - 0.5));
  vec3 base = c;
  vec3 paint = mix(base, base * 1.08, light);
  paint = mix(paint, base * 0.88, dark);
  paint = mix(paint, base * 0.72, crack * 0.4 * smoothstep(0.3, 0.6, 1.0 - nw.y));
  return mix(c, paint, w * uValleyDepth);
}
float vgFarCrop = 0.0;
float vgGrassPx = 0.0;   // how much of this point is open grass (set by the ground paint before the light)
uniform sampler2D tVgStrokes; // Seeded, repeating dry-brush marks. Red is tone; 0.5 leaves the ground alone.
uniform float uSav2Paint;      // 1 = Savanna 2 (savanna-painted.js); its own strokes come from vgSav2Paint below
vec3 vgPaintGround(vec3 g, vec2 xz, float dist){
  // Savanna 2 (2026-11-21, owner: "too many straight lines"): these marks all lie one way (fixed turn), so there they
  // are kept faint; vgSav2Paint adds short strokes in several directions instead
  float oneWay = uSav2Paint > 0.5 ? 0.3 : 1.0;
  // World-fixed directions keep the paint on the ground as the camera turns.
  vec2 brush = mat2(0.94, -0.34, 0.34, 0.94) * xz;
  // Savanna 2: the whole paint is bent by a slow wobble, so its big light / shade shapes are round and uneven and the
  // marks turn a little from place to place instead of all lying exactly one way (no straight edges in the far plain
  // and on the mountains)
  if (uSav2Paint > 0.5) brush += (vec2(vgVdNoise(xz / 300.0 + 1.3), vgVdNoise(xz / 300.0 - 7.7)) - 0.5) * 160.0;
  float landscape = vgVdNoise(brush / vec2(225.0, 150.0));
  float broad = texture(tVgStrokes, brush / vec2(460.0, 320.0)).r - 0.5;
  float tone = landscape + broad * 0.22 * (uSav2Paint > 0.5 ? 0.5 : 1.0);
  float sunlit = smoothstep(0.50, 0.84, tone);
  float shadow = 1.0 - smoothstep(0.18, 0.51, tone);
  float haze = 1.0 - smoothstep(1200.0, 4200.0, dist);
  g *= mix(vec3(1.0), vec3(1.23, 1.10, 0.88), sunlit * haze);
  g *= mix(vec3(1.0), vec3(0.73, 0.86, 0.98), shadow * haze);

  // Long overlapping brush marks through the meadow, and smaller broken tips close up.
  float middle = 1.0 - smoothstep(240.0, 700.0, dist);
  if (middle > 0.001) {
    float dab = texture(tVgStrokes, brush / vec2(48.0, 35.0) + 0.37).r - 0.5;
    g *= 1.0 + dab * vec3(0.58, 0.40, -0.18) * middle * oneWay;
  }
  float detail = 1.0 - smoothstep(40.0, 145.0, dist);
  if (detail > 0.001) {
    vec2 tip = mat2(0.97, 0.24, -0.24, 0.97) * brush;
    float bristles = texture(tVgStrokes, tip / vec2(7.0, 5.5) + 0.11).r - 0.5;
    g *= 1.0 + bristles * vec3(0.69, 0.47, -0.12) * detail * oneWay;
  }
  return g;
}

// Field paint uses the same dry-brush texture, stretched along the planted parcels.
vec3 vgValleyCrop(vec3 c, vec2 xz, float crop, float dist){
  if (uValleyDepth < 0.001 || crop < 0.01 || dist > 3900.0) return c;
  const vec2 row = vec2(0.6, 0.8);
  vec2 field = vec2(dot(xz, row), dot(xz, vec2(-row.y, row.x)));
  float paint = texture(tVgStrokes, field / vec2(158.0, 115.0) + 0.31).r - 0.5;
  float wash = vgVdNoise(field / vec2(62.0, 34.0) + 13.7) - 0.5;
  float strength = crop * (1.0 - smoothstep(1300.0, 3900.0, dist));
  return c * (1.0 + (paint * 0.25 + wash * 0.10) * strength);
}

// Savanna 2 waterhole (savanna-locked-lake.js sets these; uSavannaLake.w = 0 on every other land, so nothing changes there)
uniform vec4 uSavannaLake;
uniform vec4 uSavannaBankRadii[16];
float vgBankR(int i) { i = i % 64; vec4 q = uSavannaBankRadii[i / 4]; int j = i - (i / 4) * 4; return j == 0 ? q.x : j == 1 ? q.y : j == 2 ? q.z : q.w; }
// Same cubic shore curve as lakeShoreAt, with a dry bank that breaks into the grass.
float vgTarnEdge(vec2 delta, float r) {
  float t = fract(atan(delta.y, delta.x) / 6.2831853) * 64.0;
  int k = int(floor(t));
  float f = fract(t);
  float p0 = vgBankR(k+63), p1 = vgBankR(k);
  float p2 = vgBankR(k+1), p3 = vgBankR(k+2);
  float edge = .5*(2.0*p1+f*(p2-p0+f*(2.0*p0-5.0*p1+4.0*p2-p3+f*(3.0*p1-p0-3.0*p2+p3))));
  return r-clamp(edge,min(p1,p2),max(p1,p2));
}
// 0..1: the green grass ring round the waterhole (2026-11-21). The ground paint already carries the green (savanna2-land.js);
// this only keeps the gold grass-colour tints (vgGrassGround, vgSav2Paint) from painting over it close to the camera.
float vgTarnGreen(vec2 xz) {
  if (uSavannaLake.w <= 0.0) return 0.0;
  vec2 delta = xz - uSavannaLake.xy;
  float r = length(delta);
  if (r > uSavannaLake.w + ${WH.greenEnd} + 4.0) return 0.0;
  float edge = r < .2 ? -uSavannaLake.w : vgTarnEdge(delta, r);
  return 1.0 - smoothstep(${WH.greenFull}, ${WH.greenEnd}, edge);
}

// The 3D grass's ground (valley-grass-look.js, the stylized-meadow app's ground material): under the blades
// the ground takes the blades' own colour, and bare dirt patches show where the blades are cut short.
uniform float uGrassOn, uGrassReach, uTintFloor, uBrightness, uPatchStrength, uPatchScale, uPatchBias;
uniform float uGndVarStrength, uGndVarScale, uGndGrainStrength, uGndGrainScale;
uniform vec3 uGrassBottom, uPatchLush, uPatchDry, uGndVarColor;
vec3 vgGrassGround(vec3 c, vec2 xz, float dist){
  if (uGrassOn < 0.5) return c;
  float near = (1.0 - smoothstep(uGrassReach * 0.7, uGrassReach, dist)) * uTintFloor;
  if (near > 0.001) {
    float pt = pow(clamp(_gmFbm(xz * uPatchScale), 0.0, 1.0), uPatchBias);
    c = mix(c, mix(uGrassBottom, mix(uPatchLush, uPatchDry, pt), uPatchStrength) * uBrightness, near);
  }
  // bare dirt only where the blades are (it belongs to the cut-short grass); owner 2026-11-13: from the air the
  // patches covered every meadow and wood floor in brown
  float dirtNear = 1.0 - smoothstep(uGrassReach, uGrassReach * 1.8, dist);
  if (dirtNear < 0.001) return c;
  float dirt = groundDirt(xz) * dirtNear;
  if (dirt < 0.001) return c;
  vec3 g = mix(c, uDirtColor * uBrightness, dirt);
  vec3 vc = uGndVarColor * uBrightness;
  g += (vc - g) * (_gmFbm(xz * uGndVarScale) - 0.5) * uGndVarStrength * dirt;
  g += (vc - g) * (_gmFbm(xz * uGndGrainScale) - 0.5) * uGndGrainStrength * dirt;
  return max(g, vec3(0.0));
}
vec3 vgValleyGrass(vec3 c, vec2 xz, float w, float dist){
  if (uValleyDepth < 0.001 || w < 0.01 || dist > 4200.0) return c;
  vec3 paint = vgPaintGround(c, xz, dist);
  // Sparse drifts of rounded paint dabs. Their size keeps them visible through the screen paint filter.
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
  paint = mix(vgGrassGround(paint, xz, dist), paint, vgTarnGreen(xz));   // Savanna 2: the waterhole's green ring keeps its green
  return mix(c, paint, w * uValleyDepth);
}
// Savanna painted only (owner 2026-11-17: "land could be more nice", circled the plain past the tall grass, which was
// one flat gold): soft uneven patches of pale sunlit gold and deeper orange, with short painted strokes nearer
// (2026-11-21: no long straight bands any more, see below). Strokes fade out where they would be thinner than a pixel,
// so far off they do not flicker.
uniform float uSav2SceneGrass, uSav2WindTime, uSav2GrassMatch;   // (uSav2Paint is declared above vgPaintGround)
uniform vec3 uSav2GrassTint;
// Savanna 2 ground paint sizes (2026-11-21): patch size and bend in metres, stroke strength (1 = as strong as the patches' edges)
#define SAV2_PATCH_SIZE 150.0
#define SAV2_PATCH_WARP 130.0
#define SAV2_STROKE 0.42   // was 0.6 (owner 2026-11-22 'too many lines')
#define SAV2_SPOT_FROM 75.0
#define SAV2_SPOT_COVER 0.5
#define SAV2_SPOT_STRENGTH 0.85
float vgSav2Up = 0.0;   // camera height over this point (set just before vgSav2Paint is called)
float vgMatchW = 0.0;   // how much this point took the grass colour; its relief is lit almost flat (ridge crests showed as thin dark lines)
vec3 vgSav2Paint(vec3 c, vec2 xz, float w, float dist){
  if (uSav2Paint < 0.5 || w < 0.01 || dist > 3200.0) return c;
  // the ground under the tall grass takes the grass colour, keeping only a little of its own light and dark
  float lum0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float lumT = dot(uSav2GrassTint, vec3(0.2126, 0.7152, 0.0722));
  vec3 matched = uSav2GrassTint * mix(1.0, clamp(lum0 / max(lumT, 1e-4), 0.75, 1.2), 0.35);
  // green areas (owner 2026-11-22 'can we add more green areas'; savanna2-land.js greenAt paints them greener than red):
  // there the ground keeps its own green, with no gold grass colour and no gold swathes laid over it
  float vgGreenArea = smoothstep(0.0, 0.10, c.g - c.r);
  float match = uSav2GrassMatch * w * (1.0 - smoothstep(250.0, 600.0, dist)) * (1.0 - vgGreenArea);   // only round the grass, not the far hills
  match *= 1.0 - vgTarnGreen(xz);   // not on the waterhole's green ring (its blades are green there, savanna-grass.js)
  c = mix(c, matched, match);
  vgMatchW = match;
  // Painted grass swathes (2026-11-21, owner "the more painted look of grass"): the same curved wind-blown crests and
  // troughs as the tall-grass blades (savanna-lighting.js sav2Swathe), so blades and ground read as one field. Light and
  // colour taken from the swathe colours relative to their middle, so the grass colour settings still set the overall tint.
  float swPx = length(fwidth(xz));
  float swK = ${SAV2_SWATHE.ground.toFixed(2)} * w * (1.0 - vgTarnGreen(xz)) * (1.0 - 0.75 * vgGreenArea) * mix(1.0, 0.6, smoothstep(300.0, 1500.0, dist)) * (1.0 - smoothstep(1800.0, 3200.0, dist));
  // 2nd pass (owner, from 35 m up: "blotchy", read as stains): sav2SwatheView softens the big shapes far off and from
  // high up (the blades use the same, so they keep matching), and a fine wind-combed grain, bent so it never runs
  // straight, makes the ground under and past the blades read as more grass instead of flat paint.
  float swFar = max(smoothstep(${SAV2_SWATHE.softFrom.toFixed(1)}, ${SAV2_SWATHE.softTo.toFixed(1)}, dist), smoothstep(${SAV2_SWATHE.highFrom.toFixed(1)}, ${SAV2_SWATHE.highTo.toFixed(1)}, vgSav2Up));
  if (swK > 0.001) {
    float swCoarse;
    float sw = sav2SwatheView(xz, dist, vgSav2Up, 1.0 - smoothstep(0.3, 0.9, swPx / 4.3), 1.0 - smoothstep(0.3, 0.9, swPx / 1.9), swCoarse);
    c *= mix(vec3(1.0), clamp(sav2SwatheColor(sw) / sav2SwatheColor(0.5), vec3(0.25), vec3(1.8)), swK);
    vec2 gd = vec2(0.916, 0.401);
    vec2 qg = xz + (vec2(sav2SwNoise(xz / 7.0 + 3.1), sav2SwNoise(xz / 7.0 - 2.2)) - 0.5) * 2.5;
    vec2 rg = vec2(dot(qg, gd), dot(qg, vec2(-gd.y, gd.x)));
    float grain = (sav2SwNoise(rg / vec2(1.5, 0.22) + 0.7) - 0.5) * (1.0 - smoothstep(0.25, 0.8, swPx / 0.22))
                + (sav2SwNoise(rg / vec2(5.0, 0.8) - 2.9) - 0.5) * 0.7 * (1.0 - smoothstep(0.25, 0.8, swPx / 0.8));
    c *= 1.0 + grain * ${SAV2_SWATHE.grain.toFixed(2)} * swK * vec3(1.0, 1.25, 1.4);
  }
  // 2026-11-21 (owner: "there are far too many straight lines"): the old bands were noise stretched 560 m along a
  // fixed 45 degree line and only 48 m across, and the strokes were the brush picture stretched 17-19 times along
  // that same line, so the plain (and the far mountains) showed long parallel stripes and a fine straight hatch.
  // Now: soft uneven patches from bent (domain-warped) round noise with no direction, and short strokes at three
  // different angles whose picture is gently bent too, so each stroke curves and their direction wanders.
  vec2 wq = xz + (vec2(vgVdNoise(xz / 210.0 + 5.3), vgVdNoise(xz / 210.0 - 8.1)) - 0.5) * SAV2_PATCH_WARP;
  float bands = (vgVdNoise(wq / SAV2_PATCH_SIZE + 3.7) * 0.65 + vgVdNoise(wq / (SAV2_PATCH_SIZE * 0.41) - 1.3) * 0.35 - 0.5) * 1.9;
  vec2 q = mat2(0.91, 0.42, -0.42, 0.91) * xz;   // middle strokes, about 25 degrees off the world axes
  q += (vec2(vgVdNoise(xz / 19.0 + 2.1), vgVdNoise(xz / 19.0 + 7.4)) - 0.5) * 8.0;
  vec2 qf = mat2(0.57, -0.82, 0.82, 0.57) * xz;   // fine strokes, about 55 degrees the other way
  qf += (vec2(vgVdNoise(xz / 6.5 - 4.2), vgVdNoise(xz / 6.5 + 3.3)) - 0.5) * 2.6;
  float streak = texture(tVgStrokes, q / vec2(30.0, 20.0) + 0.21).r - 0.5;
  float fine = texture(tVgStrokes, qf / vec2(9.0, 6.5) + 0.63).r - 0.5;
  float px = length(fwidth(xz));
  float aaS = 1.0 - smoothstep(0.3, 0.9, px / 20.0);
  float aaF = 1.0 - smoothstep(0.3, 0.9, px / 6.5);
  float tone = bands * 1.3 * mix(1.0, 0.85, swFar)   /* was 0.6: from the air the big patches nearly vanished (owner "too uniform") */ + (streak * aaS + fine * 0.75 * aaF) * SAV2_STROKE;   // big patches softer far off / from high up (2nd swathe pass)
  if (uSav2SceneGrass > 1.5) {
    vec2 qb = mat2(0.34, 0.94, -0.94, 0.34) * xz;   // small brush tips, about 70 degrees, bent like the others
    qb += (vec2(vgVdNoise(xz / 2.4 + 1.7), vgVdNoise(xz / 2.4 - 6.6)) - 0.5) * 1.0;
    float brush = texture(tVgStrokes, qb / vec2(3.4, 2.5) + 0.41).r - 0.5;
    tone += brush * 0.8 * SAV2_STROKE * (1.0 - smoothstep(0.3, 0.85, px / 2.5));
  }
  // (owner 2026-11-22 'too many lines': the light and dark patches met on a narrow edge, 0.04 .. 0.32; now a wide soft one)
  vec3 m = mix(vec3(1.0), vec3(1.24, 1.14, 0.80), smoothstep(0.0, 0.55, tone))
         * mix(vec3(1.0), vec3(0.97, 0.74, 0.50), smoothstep(0.0, -0.55, tone));
  float nearPaint = smoothstep(25.0, 80.0, dist);
  if (uSav2SceneGrass > 0.5) {
    // Bring the same world-space strokes up under the wide blades. Only their
    // highlights shift, so the ground pattern stays planted as gusts move over it.
    nearPaint = uSav2SceneGrass > 1.5 ? smoothstep(4.0, 30.0, dist) : smoothstep(7.0, 50.0, dist);
    float windView = (1.0 - smoothstep(170.0, 420.0, dist)) * nearPaint;
    float wind = sin(dot(wq, vec2(0.046, 0.052)) + vgVdNoise(xz / 90.0 + 4.4) * 3.0 - uSav2WindTime * 0.18);   // bent gust waves, not straight
    m *= 1.0 + wind * windView * (streak * aaS + 0.18) * 0.075;
  }
  // under the matched grass colour the combed streaks stay, but softer (their dark bands read as stripes through the blades)
  float k = w * nearPaint * (1.0 - smoothstep(1800.0, 3200.0, dist)) * (1.0 - 0.35 * match);   // was 0.55 (owner 2026-11-22 "too uniform")
  c *= mix(vec3(1.0), m, k);
  // Far grass spots (owner 2026-11-22 circled the bare plain past the blades: "can we add some grass spots, far"): real
  // blades that far out would cost too much, so clumps of tall grass are painted on the ground from where the blades
  // thin out: islands 15 to 60 m across with bent edges, a lighter tufted top and a darker foot round the edge, so
  // they read as standing grass. SAV2_SPOTS: x = how much of the plain they cover (0 none .. 1 most), y = strength.
  float spotFar = smoothstep(SAV2_SPOT_FROM, SAV2_SPOT_FROM + 90.0, dist) * (1.0 - smoothstep(1500.0, 2400.0, dist)) * w * (1.0 - vgTarnGreen(xz));
  if (spotFar > 0.001) {
    vec2 sq = xz + (vec2(vgVdNoise(xz / 55.0 + 3.3), vgVdNoise(xz / 55.0 - 8.1)) - 0.5) * 40.0;
    float isl = vgVdNoise(sq / 38.0 + 11.7) * 0.65 + vgVdNoise(sq / 13.0 - 4.2) * 0.35;
    float edge0 = mix(0.72, 0.42, SAV2_SPOT_COVER);
    // (owner 2026-11-22 'too many lines': from the air every island had a thin dark outline, its 'foot'. The edge is now
    // wide and soft, the foot only a little darker, and from high up the islands fade to half)
    float spot = smoothstep(edge0, edge0 + 0.20, isl), core = smoothstep(edge0 + 0.02, edge0 + 0.24, isl);
    float tuft = (vgVdNoise(xz / 1.7 + 2.0) - 0.5) * (1.0 - smoothstep(0.3, 0.9, px / 1.7));
    vec3 top = c * vec3(1.20, 1.13, 0.84) * (1.0 + tuft * 0.30);
    vec3 foot = c * vec3(0.93, 0.88, 0.84);
    c = mix(c, mix(foot, top, core), spot * spotFar * SAV2_SPOT_STRENGTH * mix(1.0, 0.5, smoothstep(60.0, 300.0, vgSav2Up)));
  }
  return c;
}

float vgBankBlend = 0.0;
vec3 vgTarnBank(vec3 c, vec3 pos, float viewDist) {
  if (uSavannaLake.w<=0.0 || viewDist>600.0) return c;
  vec2 delta = pos.xz-uSavannaLake.xy;
  float r = length(delta);
  if (r>uSavannaLake.w+14.0) return c;
  float edge = r < .2 ? -uSavannaLake.w : vgTarnEdge(delta,r);
  if (edge>${WH.mudEnd}+5.0) return c;
  float brush=vgVdNoise(pos.xz/vec2(3.7,2.3)), patches=vgVdNoise(pos.xz*.23+6.3);
  // waterhole rings (2026-11-21, owner: the old dark brown bank and bed read as a mud stain): a sandy bed under the
  // water, a pale sand rim at the water line, a slightly darker wet-mud ring, which then breaks into the green grass
  // (WATERHOLE in valley-shape.js; the ground paint in savanna2-land.js has the same rings for the far view)
  vgBankBlend=1.0-smoothstep(${WH.mudEnd}-1.5,${WH.mudEnd}+3.5,edge+2.2*(patches-.5)+1.3*(brush-.5));
  float e=edge+1.1*(brush-.5);
  float toSand=smoothstep(-1.2,-.1,e), toMud=smoothstep(${WH.sandEnd}-.5,${WH.sandEnd}+.5,e+.9*(patches-.5));
  float damp=1.0-toMud;   // the sand rim and bed: tide lines here, pebbles and clay on the mud
  vec3 bed=mix(${WH.bed},${WH.bedDeep},smoothstep(0.0,25.0,-edge));
  vec3 sand=${WH.sand}*mix(.95,1.03,brush);
  vec3 mud=${WH.mud}*mix(.86,1.08,brush*.65+patches*.35);
  float grain=vgVdNoise(pos.xz*6.4)-.5;
  float aa=1.0-smoothstep(.65,1.8,length(fwidth(pos.xz))*6.4);
  vec3 earth=mix(mix(bed,sand,toSand),mud,toMud)*(1.0+grain*.12*aa);
  // Painted detail (owner 2026-11-18: the bank looked "non textured"). Everything follows the shore (edge distance),
  // so it reads as a real bank: water lines left in the mud, brush streaks, pebbles, short dry tufts at the grass.
  float px=length(fwidth(pos.xz));
  float along=dot(pos.xz,vec2(.6,.8))/26.0;
  float wob=edge+.55*(vgVdNoise(pos.xz/vec2(9.0,6.0))-.5);
  // tide lines: thin darker/lighter rings in the damp band, broken up along the shore
  float tide=texture(tVgStrokes,vec2(along,wob/.55)).r-.5;
  float tideAA=1.0-smoothstep(.25,.7,px/.55);
  float tideZone=(1.0-smoothstep(.4,4.6,edge))*smoothstep(-1.2,.0,edge);
  earth*=1.0+tide*.22*tideAA*tideZone;
  // brush streaks running with the bank, coarse and fine
  float s1=texture(tVgStrokes,vec2(along*1.7+.37,wob/1.6)).r-.5;
  float s2=texture(tVgStrokes,vec2(along*5.0+.11,wob/.45)).r-.5;
  earth*=1.0+s1*.13*(1.0-smoothstep(.4,1.2,px/1.6))+s2*.05*(1.0-smoothstep(.2,.6,px/.45));
  // broad soft clay and silt patches, so the bank reads as painted earth, not a combed texture
  float clay=vgVdNoise(pos.xz*.9+17.0)-.5, silt=vgVdNoise(pos.xz*.31+41.0)-.5;
  earth=mix(earth,earth*vec3(1.18,1.08,.92),smoothstep(-.1,.3,clay)*.55*(1.0-damp));
  earth*=1.0+silt*.14;
  // pebbles: small round dabs, lighter on top, mostly on the dry bank
  vec2 pg=pos.xz/.55; vec2 pc=floor(pg);
  vec3 ph=fract(sin(vec3(dot(pc,vec2(127.1,311.7)),dot(pc,vec2(269.5,183.3)),dot(pc,vec2(419.2,371.9))))*43758.5453);
  vec2 po=fract(pg)-(.25+.5*ph.xy);
  float prad=mix(.05,.12,ph.z);
  float pebAA=clamp(px/.55*.9,.02,.2);
  float peb=(1.0-smoothstep(prad-pebAA,prad+pebAA,length(po)))*step(ph.z*ph.x,.05)*toMud*(1.0-smoothstep(.6,1.0,px/.55));   // on the mud only (dark dots on the pale sand looked dirty)
  vec3 pebCol=mix(vec3(.30,.22,.15),vec3(.50,.40,.29),smoothstep(-.1,.12,-po.y))*mix(.75,1.0,damp<.5?1.0:.0);
  earth=mix(earth,pebCol*mix(1.0,.6,damp),peb*.6);
  // short green tufts where the mud meets the green ring
  float tuftN=texture(tVgStrokes,vec2(dot(pos.xz,vec2(.8,-.6))/1.3,dot(pos.xz,vec2(.6,.8))/.18)).r;
  float tuftZone=smoothstep(${WH.mudEnd}-3.5,${WH.mudEnd}+1.0,edge+2.5*(patches-.5));
  earth=mix(earth,mix(${WH.greenDeep},${WH.green},brush),smoothstep(.55,.75,tuftN)*tuftZone*.7*(1.0-smoothstep(.3,.8,px/.18)));
  return mix(c,earth,vgBankBlend);
}
`;
// adds the depth to a toon ground material's shader (call inside its onBeforeCompile, after its own changes)
// rock = also paint the bare rock (needs the ground material's vWpos / vWnor)
export function valleyGroundDepth(sh, rock = false) {
  sh.uniforms.uValleyDepth = VALLEY_GROUND.uValleyDepth;
  sh.uniforms.uPaintedSurfacePhase = PAINTED_SURFACE_PHASE;
  sh.uniforms.uNightLook = NIGHT_LOOK;   // Savanna 2 night look sliders (savanna-lighting.js)
  sh.uniforms.uSav2Paint = VALLEY_GROUND.uSav2Paint;
  sh.uniforms.uSav2SceneGrass = VALLEY_GROUND.uSav2SceneGrass;
  sh.uniforms.uSav2GrassTint = VALLEY_GROUND.uSav2GrassTint;
  sh.uniforms.uSav2GrassMatch = VALLEY_GROUND.uSav2GrassMatch;
  sh.uniforms.uSav2WindTime = WATER_TIME;
  Object.assign(sh.uniforms, VALLEY_TREE_SHADE, SAVANNA_BANK);
  if (!VALLEY_GROUND.tVgStrokes.value) VALLEY_GROUND.tVgStrokes.value = createStrokes();
  sh.uniforms.tVgStrokes = VALLEY_GROUND.tVgStrokes;
  for (const k of ['uGrassOn', 'uGrassReach', 'uTintFloor', 'uBrightness', 'uPatchStrength', 'uPatchScale', 'uPatchBias', 'uGndVarStrength', 'uGndVarScale', 'uGndGrainStrength', 'uGndGrainScale', 'uGrassBottom', 'uPatchLush', 'uPatchDry', 'uGndVarColor', 'uDirtColor', 'uDirtScale', 'uDirtCoverage', 'uDirtSoftness', 'uDirtWarp']) sh.uniforms[k] = GRASS_U[k];
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + GLSL)
    .replace('#include <lights_toon_fragment>', `
      /*vgValleyDepth*/
      ${rock ? 'diffuseColor.rgb = vgValleyRock(diffuseColor.rgb, vWpos, normalize(vWnor), vgRockPx);\n      diffuseColor.rgb = vgValleyGrass(diffuseColor.rgb, vWpos.xz, vgGrassPx, length(vViewPosition));\n      vgSav2Up = cameraPosition.y - vWpos.y;\n      diffuseColor.rgb = vgSav2Paint(diffuseColor.rgb, vWpos.xz, max(vgGrassPx, vgCropPx * (1.0 - vgRockPx)), length(vViewPosition));\n      if (uSav2Paint > 0.5) diffuseColor.rgb *= mix(vec3(1.0), vgCloudShade(vWpos.xz), vgMatchW);   // Savanna 2: the grass-colour match had wiped out the cloud shadows round the tall grass; put them back (the blades take the same, savanna-grass.js)\n      diffuseColor.rgb = vgValleyCrop(diffuseColor.rgb, vWpos.xz, vgCropPx, length(vViewPosition));' : ''}
      ${rock ? 'diffuseColor.rgb = vgTarnBank(diffuseColor.rgb, vWpos, length(vViewPosition));' : ''}
      #if NUM_DIR_LIGHTS > 0
      diffuseColor.rgb = vgValleyDepth(diffuseColor.rgb, ${rock ? 'normalize(mat3(viewMatrix) * mix(normalize(vWnor), vec3(0.0, 1.0, 0.0), vgMatchW * 0.8))' : 'normal'}, directionalLights[0].direction, ${rock ? 'vgCropPx' : 'vgFarCrop'});
      #endif
      if (uValleyDepth > 0.001) diffuseColor.rgb = vgTreeGroundShade(diffuseColor.rgb, ${rock ? 'vWpos.xz' : 'vFarW.xz'});
      ${rock ? 'if (vgMatchW > 0.001) normal = normalize(mix(normal, normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)), vgMatchW * 0.8));' : ''}
      #include <lights_toon_fragment>`);
  if (rock) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      if (uSav2Paint > 0.5 && uPaintedSurfacePhase > 0.5) {
        float paintedGrass = max(vgGrassPx, vgCropPx * (1.0 - vgRockPx));
        vec3 vgPf = paintedFieldLight(outgoingLight, 0.50);
        // sunset (owner 2026-11-22 "too uniform" from the air): the copper step keeps only light and dark, so every patch
        // came out the same orange. A share of each patch's own colour is kept: redder earth stays redder and darker,
        // yellow crests stay yellower and lighter. Ground only; the blades are not touched.
        if (uPaintedSurfacePhase < 1.5) {
          float vgWarm = clamp((outgoingLight.g / max(outgoingLight.r, 1e-3)) / 0.47, 0.72, 1.35);
          vgPf *= vec3(mix(1.0, vgWarm, 0.45), vgWarm, 1.0);
        }
        outgoingLight = mix(outgoingLight, vgPf, paintedGrass * (1.0 - vgBankBlend));
      }
      if (uSav2Paint > 0.5 && uPaintedSurfacePhase > 0.5 && uPaintedSurfacePhase < 1.5) {
        // Dusk far mountains (Savanna Parallax 3D: layers of low warm purple-pink silhouettes, paler with distance): the
        // far range goes warm purple-pink before the fog; the fog then lifts the farther layers towards the orange haze
        float duskD = length(vViewPosition);
        float duskFar = smoothstep(1800.0, 3600.0, duskD) * mix(0.5, 1.0, 1.0 - smoothstep(0.80, 0.98, normalize(vWnor).y));
        vec3 duskMtn = mix(vec3(0.30, 0.055, 0.10), vec3(0.50, 0.17, 0.22), smoothstep(2200.0, 6500.0, duskD));
        outgoingLight = mix(outgoingLight, duskMtn, duskFar * 0.85);
      }
      if (uSav2Paint > 0.5 && uPaintedSurfacePhase > 1.5) {
        // Night (Savanna Parallax 3D night: an olive plain under a blue sky, layers of mid blue and periwinkle mountains
        // lighter than the sky): the far flat plain keeps the olive of the grass, the far steep range goes mid blue and
        // paler with distance; the fog then lifts the farther layers towards the periwinkle haze
        float nightD = length(vViewPosition);
        float nightUp = normalize(vWnor).y;
        float nightPlain = smoothstep(500.0, 1500.0, nightD) * smoothstep(0.80, 0.95, nightUp) * (1.0 - vgBankBlend);
        outgoingLight = mix(outgoingLight, paintedFieldLight(outgoingLight, 0.35), nightPlain);
        float nightFar = smoothstep(1800.0, 3600.0, nightD) * mix(0.15, 1.0, 1.0 - smoothstep(0.80, 0.98, nightUp));
        vec3 nightMtn = mix(vec3(0.016, 0.046, 0.160), vec3(0.034, 0.095, 0.290), smoothstep(2200.0, 6500.0, nightD));   // night target picture: dark blue hills (was periwinkle 0.133, 0.168, 0.565 to 0.275, 0.323, 0.760)
        outgoingLight = mix(outgoingLight, nightMtn, nightFar * 0.85 * uNightLook.y);   // Night look slider "Far hills colour"
      }
      #include <opaque_fragment>`);
  }
}
