// Savanna 2 (painted savanna) animals drawn like Savanna Contemplation's (E:\Z Current Projects\Savanna\Savanna Contemplation,
// js/animals.js flatMaterial, owner 2026-11-16 "bring over what works"): flat illustration colours, three painted tones
// (sunlit, middle, shade) decided by how much each part faces the sun, borders broken by brush-sized blotches fixed on the body,
// a coloured shade side and a gold glow from the field on the belly. Copied from there; the numbers are its own.
// Left out: its live colour editor (lookColor) and "far legs in shade" (it needs the side-on camera of that scene).
import * as THREE from 'three';
import { PAINTED_SURFACE_PHASE, WANDERLUST_NIGHT, NIGHT_LOOK } from './savanna-lighting.js';

function steps(ramp) {
  const t = new THREE.DataTexture(new Uint8Array(ramp), ramp.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const SOFT_RAMP = [176, 178, 182, 190, 202, 216, 230, 242, 250, 255, 255, 255, 255, 255, 255, 255];
const FLAT_STEPS = steps(SOFT_RAMP);
// The reference page runs with ColorManagement off and no tone mapping, so its hex numbers are shown as they are.
// The game has ColorManagement on (hex -> linear), so every colour constant is read raw, as the reference does.
const raw = (c) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
const AS_PAINTED = new THREE.Color(0.94, 1.01, 1.19);

// Contemplation's MODELS.<animal>.flat numbers
// 2026-11-25, owner on the sharper leopard: '100% better, can we do that with other animals too?': blur 3 -> 1 here and in
// SOURCE_PAINT (blur 3 read each animal's picture 8 times coarser, so close up the markings melted into blobs).
// Giraffes and zebras already use 0.
const ELEPHANT = { one: '#a28c7c', vary: 0.12, blur: 1, shade: [0.58, 0.52, 0.66], shadeAt: [0.70, 0.80], bounce: [1.22, 0.98, 0.6, 0.55],
  paint: { bySun: true, at: [0.58, 0.88], softness: 0.10, wobble: 0.10, dab: 0.065, strokes: 7, sun: [1.06, 1.03, 0.94] },
  ramp: [190, 190, 190, 190, 190, 190, 190, 205, 238, 255, 255, 255, 255, 255, 255, 255] };
// 2026-11-23, owner: 'boost giraffe colors' (reference: vivid orange patches on warm gold). Was patches #a56339 on #c6a574, shadow #6a3a1f.
const GIRAFFE = { two: ['#cc5f18', '#f2c57c'], split: 0.58, blur: 0, shade: [0.7, 0.62, 1.05], shadeAt: [0.70, 0.80],
  paint: { bySun: true, at: [0.28, 0.72], softness: 0.075, wobble: 0.12, dab: 0.06, strokes: 8, sun: [1.05, 1.02, 0.96], shadeCol: '#7d3010', shadeFlat: 0.8 },
  ramp: [205, 205, 205, 205, 205, 205, 205, 215, 240, 255, 255, 255, 255, 255, 255, 255] };
const SOURCE_PAINT = { one: '#ffffff', blur: 1, shade: [0.67, 0.62, 0.67], bounce: [1.10, 1.02, 0.82, 0.18],
  paint: { bySun: true, at: [0.22, 0.72], softness: 0.10, wobble: 0.08, dab: 0.045, strokes: 7, sun: [1.04, 1.02, 0.96] } };
const ZEBRA = { ...SOURCE_PAINT, shade: ELEPHANT.shade, paint: { ...SOURCE_PAINT.paint, at: [0.28, 0.72], softness: 0.075 }, blur: 0, two: ['#1c1815', '#f2e6d2'], split: 0.40 };
const DEPTH = { sun: 1.15, shade: 0.62, at: [0.5, 0.76], vary: 0.35 };   // see the note above rawMaps
// 2026-11-25, owner: 'flamingo, rhino, hippo, bit more': these take DEEPER (another x1.08 sun, x.75 shade, shade higher up)
const DEEPER = { sun: 1.24, shade: 0.465, at: [0.62, 0.86], vary: 0.55 };
const HEAVY = { ...ELEPHANT, deep: DEEPER };   // rhinos and hippos (calves too): ELEPHANT with more depth
const LION_B = ['#6a3f1a', '#a86a30', '#d08a3c', '#e8b66e'];
const GATOR = { ...SOURCE_PAINT, one: '#52733a', vary: 0.6, blur: 1.5, shade: [0.40, 0.48, 0.46], bounce: [1.5, 1.4, 0.85, 0.75],
  paint: { ...SOURCE_PAINT.paint, at: [0.38, 0.78], softness: 0.12, sun: [1.2, 1.14, 0.96] } };
// our model file (assets/savanna-animals/<name>.glb) -> its look in Contemplation
export const ANIMAL_PAINT = {
  elephant_b: ELEPHANT, rhino_rebuilt: HEAVY, rhino_walk: HEAVY,
  giraffe_motions: GIRAFFE,
  zebra: ZEBRA,
  // 2026-11-25, owner on the sharper lion: 'lion no, he looks dirty': lions keep the old soft blur 3
  lion_b: { ...SOURCE_PAINT, blur: 3, palette: LION_B },
  // 2026-11-23, owner: 'make leopard nicer' (it was flat tan, the same gold as the ground): warm orange coat, cream belly, brown-black spots
  // 2026-11-25, owner: 'leopard looses details too close'. The shared texture blur (3 = the picture read 8 times coarser)
  // melted the rosettes and face into flat blobs; blur 1 keeps rosettes, eyes and muzzle close up and stays calm far off.
  leopard: { ...SOURCE_PAINT, palette: ['#24170c', '#c27c30', '#e6a64e', '#f7ecd2'] },
  lion_cotw: { ...SOURCE_PAINT, blur: 3, palette: LION_B },
  // 2026-11-23, owner: 'aligators are too dark'. Every step lifted (was '#10200e', '#2c5a24', '#4f8a38', '#9cb86a').
  // 2026-11-25, owner: 'aligator is average', 'they have no depth'. The four-colour palette turned the dark scale texture into
  // one flat green. Now one olive green times the texture's own light and dark (the scales show), a stronger lit back and a
  // darker shade side, and a warm pale belly (bounce). Same look for both alligators.
  alligator_a: GATOR,
  alligator_b: GATOR,
  lion_baby: { ...SOURCE_PAINT, blur: 3, palette: ['#1b140f', '#7b5d3f', '#98714a', '#a88b69'] },
  // owner's models 2026-11-17: palettes = the four main colours measured from each model's own texture (k-means on its
  // raw bytes), slightly warmed; flamingos have no texture, so they get one flat pink (tint)
  gazelle: { ...SOURCE_PAINT, palette: ['#2b1e16', '#a8683a', '#cf9060', '#f2e2cc'] },
  ostrich: { ...SOURCE_PAINT, palette: ['#141313', '#2e2b2a', '#5a504a', '#a8988f'] },
  hippo_a: HEAVY, hippo_b: HEAVY,
  baboon: { ...SOURCE_PAINT, palette: ['#3f3a36', '#6a5648', '#a07858', '#e0a8a0'] },
  // 2026-11-23, owner: 'flamingo should be more flamingo pink' (was #f09a98, a pale salmon)
  flamingo: { ...SOURCE_PAINT, tint: '#fa6f9c', deep: DEEPER }, flamingo_b: { ...SOURCE_PAINT, tint: '#fa6f9c', deep: DEEPER },
};

const FLAT_MAP = /* glsl */`
#ifdef USE_MAP
  vec4 tex = texture2D( map, vMapUv, flatBlur );
  float lum = dot( tex.rgb, vec3( 0.3, 0.59, 0.11 ) );
  vec3 col;
  if ( flatPaletteMode > 0.5 ) {
    float best = 100.0, second = 100.0;
    vec3 firstColour = flatPalette[0], secondColour = flatPalette[0];
    for (int i = 0; i < 4; i++) {
      float d = dot(tex.rgb - flatPalette[i], tex.rgb - flatPalette[i]);
      if (d < best) { second = best;secondColour = firstColour;best = d;firstColour = flatPalette[i]; }
      else if (d < second) { second = d;secondColour = flatPalette[i]; }
    }
    float edge = max(0.00001, lookSoftness * 0.006);
    col = mix(secondColour, firstColour, 0.5 + 0.5 * smoothstep(0.0, edge, second - best));
  } else if ( flatSplit > 0.0 ) {
    // each giraffe its own coat (owner 2026-12-03 'shift and shade spots', varyCoat below): the patch / line border moves up or
    // down (bigger or smaller patches), wobbles with a noise fixed on the body (no texture seams), colours a bit darker or lighter
    float sp = flatSplit + coatVary.y + ( vnoise( vObj * paintScale * 1.6 + coatVary.x ) - 0.5 ) * coatVary.z;
    vec3 dk = flatDark * coatTone.x, lt = flatLight * coatTone.y;
    float edge = max( fwidth( lum ), 0.02 * lookSoftness );
    col = mix( dk, lt, smoothstep( sp - edge, sp + edge, lum ) );
    vec2 texels = fwidth( vMapUv ) * vec2( textureSize( map, 0 ) );
    float tooFine = smoothstep( 12.0, 26.0, max( texels.x, texels.y ) );
    col = mix( col, mix( dk, lt, smoothstep( sp - 0.35, sp + 0.35, lum ) ), tooFine );
  } else {
    float mean = dot( texture2D( map, vMapUv, 15.0 ).rgb, vec3( 0.3, 0.59, 0.11 ) );
    col = flatLight * clamp( mix( 1.0, lum / max( mean, 0.01 ), flatVary ), 0.6, 1.3 );
  }
  diffuseColor *= vec4( col, tex.a );
#endif
`;
const PAINT = /* glsl */`
#include <opaque_fragment>
{
  float lit = dot( outgoingLight, vec3( 0.3, 0.59, 0.11 ) ) / max( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), 0.01 );
  float duskEdge = 0.0;
#if NUM_DIR_LIGHTS > 0
  // light from the viewer's side, upper left, exactly as Contemplation's animal sandbox (its sun sits at -1, 2, 3 in front of
  // the camera): with the game's own sun the side you look at was often all shade tone (dark purple elephant, owner 2026-11-16)
  if ( paintBySun > 0.5 ) lit = dot( normal, normalize( vec3( -1.0, 2.0, 3.0 ) ) );
  // Savanna 2 dusk (owner 2026-11-22 "theres like a second opposite source of light"): the viewer-side light above put the
  // warm rim on the side facing the camera while the low sun was in front; at dusk the animals take the real sun
  // (directionalLights[0], view space like normal), so the side you see is the dark silhouette and the edge facing the
  // sun catches the light
  if ( uPaintedSurfacePhase > 0.5 && uPaintedSurfacePhase < 1.5 ) {
    vec3 sunV = directionalLights[ 0 ].direction;
    lit = dot( normal, sunV );
    vec2 sideN = normal.xy / max( length( normal.xy ), 1e-4 ), sideS = sunV.xy / max( length( sunV.xy ), 1e-4 );
    duskEdge = pow( 1.0 - clamp( normal.z, 0.0, 1.0 ), 3.0 ) * smoothstep( 0.2, 0.9, dot( sideN, sideS ) );
  }
#endif
  vec3 p = vObj * paintScale;
  float n = vnoise( p ) * 0.65 + vnoise( p * 2.7 ) * 0.35 - 0.5;
  float l = lit + n * paintWobble;
  vec3 base = diffuseColor.rgb / vec3( 0.94, 1.01, 1.19 );
  float e = clamp( max(paintSoftness * lookSoftness, fwidth(l) * 1.25), 0.001, 0.5 );   // fwidth can be huge or broken at edges on phones
  vec3 c = mix( base * paintSun, base, 1.0 - smoothstep( paintAt.y - e, paintAt.y + e, l ) );
  vec3 shadeTone = mix( base * flatShade, paintShadeCol.rgb, paintShadeCol.a );
  c = mix( c, shadeTone, 1.0 - smoothstep( paintAt.x - e, paintAt.x + e, l ) );
  c *= 1.0 + ( vnoise( p * 4.3 + 7.0 ) - 0.5 ) * paintDab;
  float down = smoothstep( 0.05, 0.85, -normal.y );
  c = mix( c, c * flatBounce.rgb, down * flatBounce.a );
  c = clamp( c, 0.0, 1.0 );
  vec3 lin = mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( vec3( 0.04045 ), c ) );   // raw number -> linear, so the screen's sRGB step gives it back unchanged
  if ( paInvert > 0.5 ) {   // drawn into the post-effects buffer: the screen pass will tone-map it, so pre-undo that curve
    vec3 x = lin;
    for ( int i = 0; i < 8; i++ ) x = clamp( x + ( lin - paTone( x ) ) * 0.9, 0.0, 8.0 );
    lin = x;
  }
  // always a normal-range colour: on the owner's phone (lower-precision GPU) some pixels came out broken and showed as
  // solid white blobs and white edges on the elephants; a broken value falls back to the plain base colour
  vec3 safeBase = clamp( base, 0.0, 1.0 ); safeBase = safeBase * safeBase;
  if ( !( lin.r >= 0.0 && lin.r <= 1.0 && lin.g >= 0.0 && lin.g <= 1.0 && lin.b >= 0.0 && lin.b <= 1.0 ) ) lin = clamp( lin, 0.0, 1.0 );
  if ( !( lin.r == lin.r && lin.g == lin.g && lin.b == lin.b ) ) lin = safeBase;
  if ( !( safeBase.r == safeBase.r ) ) lin = vec3( 0.33, 0.30, 0.31 );
  if ( uPaintedSurfacePhase > 1.5 ) {
    float detail = dot( lin, vec3( 0.2126, 0.7152, 0.0722 ) );
    ${WANDERLUST_NIGHT
      // Savanna 2 night (Savanna Parallax 3D night: animals are soft periwinkle-blue and lavender shapes, the elephants a pale
      // blue-grey): a lifted blue base plus the animal's own lightness pushed to periwinkle, so every animal reads
      // Night look slider "Animal colour" (uNightLook.z, savanna-lighting.js): 1 = this periwinkle, 0 = a dim grey of the same lightness
      ? 'lin = vec3(0.006, 0.010, 0.028) + lin * vec3(0.20, 0.24, 0.38); lin = mix( vec3( dot( lin, vec3( 0.2126, 0.7152, 0.0722 ) ) ), lin, clamp( 0.5 + uNightLook.z, 0.0, 1.0 ) );'   // own colours under blue moonlight (owner 2026-12-02: the lavender repaint with white nets looked weird)
      : 'lin = vec3(0.015, 0.023, 0.037) + mix( vec3(detail), lin, 0.20 ) * vec3(0.15, 0.21, 0.31);'}
  } else if ( uPaintedSurfacePhase > 0.5 ) {
    float detail = dot( lin, vec3( 0.2126, 0.7152, 0.0722 ) );
    float rim = max( smoothstep(0.78, 1.00, l), duskEdge );   // + the outline edge on the sun's side (sun behind the animal)
    // Savanna Parallax 3D sunset: dark brown-maroon body, a thin warm orange rim where the light catches the edge
    lin = vec3(0.024, 0.009, 0.006) + mix( vec3(detail), lin, 0.42 ) * mix(mix(vec3(0.15, 0.065, 0.042), vec3(0.42, 0.19, 0.10), smoothstep(0.30, 0.85, l)), vec3(0.95, 0.52, 0.12), rim);   // rim = the sun-facing lit side only, golden
  }
  gl_FragColor.rgb = min( lin, vec3( 0.85 ) );
}`;
const NOISE = /* glsl */`
varying vec3 vObj;
uniform float paInvert, paExposure, uPaintedSurfacePhase;
uniform vec4 uNightLook;
vec3 paRRT( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
vec3 paTone( vec3 c ) {   // same curve as main.js: ACES filmic, then 15 % more colour
  const mat3 inM = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );
  const mat3 outM = mat3( vec3( 1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ), vec3( -0.07367, -0.00605, 1.07602 ) );
  c *= paExposure / 0.6;
  c = clamp( outM * paRRT( inM * c ), 0.0, 1.0 );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  return clamp( mix( vec3( l ), c, 1.15 ), 0.0, 1.0 );
}
float hash3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float vnoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( hash3( i ), hash3( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 0 ) ), hash3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( hash3( i + vec3( 0, 0, 1 ) ), hash3( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 1 ) ), hash3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
`;

// 2026-11-25, owner on the alligators' new depth: 'wow can you do that to all'. Every other animal: sunlit side 15 % brighter,
// shade side darker (x .62), the shade starts higher up the body (paint.at at least .5 / .76), and the textured grey
// animals (elephants, rhinos, hippos) show more of their skin's own light and dark (vary at least .35). GATOR has its own.
// (DEPTH and DEEPER are defined above ANIMAL_PAINT)
const rawMaps = new WeakMap();
function paintMaterial(src, f, strokesScale) {
  if (src.map && !rawMaps.has(src.map)) {
    const map = src.map.clone();
    map.colorSpace = THREE.NoColorSpace; // Thresholds use the texture's raw numbers.
    rawMaps.set(src.map, map);
  }
  const m = new THREE.MeshToonMaterial({ map: rawMaps.get(src.map) ?? null, alphaMap: src.alphaMap, alphaTest: Math.max(src.alphaTest ?? 0, src.transparent ? 0.04 : 0), side: src.side, transparent: !!src.transparent, opacity: src.opacity, depthWrite: true, gradientMap: f.ramp ? steps(f.ramp) : FLAT_STEPS });
  const two = f.two ?? [f.one, f.one], pt = f.paint, d = f === GATOR ? null : f.deep ?? DEPTH;
  const u = {
    lookSoftness: { value: 1 },
    flatPaletteMode: { value: f.palette ? 1 : 0 },
    flatPalette: { value: Array.from({ length: 4 }, (_, i) => raw(f.palette?.[i] ?? f.palette?.[0] ?? '#ffffff')) },
    flatBlur: { value: f.blur ?? 0 }, flatSplit: { value: f.split ?? 0 }, flatVary: { value: d && f.vary ? Math.max(f.vary, d.vary) : f.vary ?? 0 },
    flatDark: { value: raw(two[0]) }, flatLight: { value: raw(two[1]) },
    flatShade: { value: new THREE.Vector3(...f.shade).multiplyScalar(d ? d.shade : 1) }, flatBounce: { value: new THREE.Vector4(...(f.bounce ?? [1, 1, 1, 0])) },
    paintAt: { value: new THREE.Vector2(...pt.at).max(new THREE.Vector2(...(d ? d.at : [0, 0]))) }, paintWobble: { value: pt.wobble }, paintDab: { value: pt.dab },
    paintSun: { value: new THREE.Vector3(...pt.sun).multiplyScalar(d ? d.sun : 1) }, paintScale: { value: strokesScale }, paintSoftness: { value: pt.softness ?? 0.06 },
    paintShadeCol: { value: new THREE.Vector4(...raw(pt.shadeCol ?? '#000').toArray(), pt.shadeCol ? pt.shadeFlat : 0) },
    paintBySun: { value: pt.bySun ? 1 : 0 },
    paInvert: { value: 0 }, paExposure: { value: 0.9 },
    coatVary: { value: new THREE.Vector4(0, 0, 0, 0) }, coatTone: { value: new THREE.Vector2(1, 1) },   // varyCoat: (seed, split shift, wobble), (dark x, light x)
  };
  m.userData.flat = u;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, { uPaintedSurfacePhase: PAINTED_SURFACE_PHASE, uNightLook: NIGHT_LOOK });
    shader.fragmentShader = 'uniform float lookSoftness;\nuniform vec3 flatPalette[4];\nuniform float flatPaletteMode, flatBlur, flatSplit, flatVary;\nuniform vec3 flatDark, flatLight, flatShade;\nuniform vec4 flatBounce;\n'
      + 'uniform vec2 paintAt;\nuniform float paintWobble, paintDab, paintScale, paintSoftness, paintBySun;\nuniform vec3 paintSun;\nuniform vec4 paintShadeCol;\nuniform vec4 coatVary;\nuniform vec2 coatTone;\n' + NOISE
      + shader.fragmentShader.replace('#include <map_fragment>', FLAT_MAP).replace('#include <opaque_fragment>', PAINT);
    shader.vertexShader = 'varying vec3 vObj;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vObj = position;');
  };
  m.customProgramCacheKey = () => 'savanna-animal-paint-v12';
  m.userData.remake = () => paintMaterial(src, f, strokesScale);   // a fresh copy with its own numbers (varyCoat)
  m.toneMapped = false;   // the reference page has no tone mapping; the colours are written exactly
  // tone-curve pre-inverse switched OFF (2026-11-16): it wrote very bright values for the animal pixels, and on the owner's
  // phone the glow pass spread them into a white-out of the far ground. Exact colour match comes later (owner: "fix elephant later").
  m.onBeforeRender = () => { u.paInvert.value = 0; };
  m.color.copy(!src.map && src.color ? src.color : new THREE.Color(1, 1, 1)).multiply(AS_PAINTED);
  m.vertexColors = !!src.vertexColors;
  if (f.tint) { m.color.copy(raw(f.tint)).multiply(AS_PAINTED); m.vertexColors = false; }   // one flat colour (untextured models)
  return m;
}

// Give one cloned animal its own coat (owner 2026-12-03, giraffes: 'shift and shade spots'). r = a 0..1 random function.
// Patches up to about 7 % bigger or smaller, their borders wobbled differently, patch colour 80-115 % and line colour 92-106 %.
// The clone gets its own copies of the painted materials (same shader, so no extra compile).
export function varyCoat(root, r) {
  const seed = 200 * r(), shift = (r() - .5) * .14, wobble = .1 + .14 * r(), dark = .8 + .35 * r(), light = .92 + .14 * r();
  const made = new Map();
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material.userData.remake || !(o.material.userData.flat.flatSplit.value > 0)) return;
    if (!made.has(o.material)) {
      const m = o.material.userData.remake(), u = m.userData.flat;
      u.coatVary.value.set(seed, shift, wobble, 0); u.coatTone.value.set(dark, light);
      made.set(o.material, m);
    }
    o.material = made.get(o.material);
  });
}

// swap every mesh of one loaded model (before it is cloned; clones share the materials) to the painted look
export function paintAnimal(root, kind) {
  const f = ANIMAL_PAINT[kind];
  if (!f) return;
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const size = o.geometry.boundingBox.getSize(new THREE.Vector3());
    const scale = f.paint.strokes / Math.max(size.x, size.y, size.z, 1e-6);   // about `strokes` blotches across the body
    o.material = Array.isArray(o.material) ? o.material.map((x) => paintMaterial(x, f, scale)) : paintMaterial(o.material, f, scale);
  });
}
