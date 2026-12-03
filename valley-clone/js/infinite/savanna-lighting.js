import * as THREE from 'three';
import { updatePaintedDay } from '../painted-bounce.js';
import { SAND_SUN, SAND_LIGHT } from '../sand-surface.js';
import { setBlobSun } from './tree-blob.js';

const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const WANDERLUST_NIGHT = query.get('terrain') === 'island-savanna2';
export const PAINTED_SAVANNA = WANDERLUST_NIGHT ||
  (query.get('terrain') === 'island-savanna' && query.get('look') === 'painted');

// Dusk: the Savanna Parallax 3D sunset (its theme.js SUNSET: skyTop #cf3a2e, skyLow #fc7a18, band #ffb04a, glow #ffd860),
// a little deeper at the top because here the sky fills the whole turn-around view. horizon is also the fog colour, so
// the far hills sink into hot orange. ambient is warm (the old mauve ambient turned bushes and shade blue-purple).
export const PAINTED_DUSK = {
  zenith: '#b8222c', mid: '#e0431c', horizon: '#fa7418', horizonGlow: 0.14,
  sun: '#ffb066', sunIntensity: 2.45, ambient: '#eb9a52', ambientIntensity: 1.0,   // warm amber fill (was #d98a62 at .9, shaded sides read grey-brown)
  cloud: '#ffd24a',
};
// degrees above the horizon, Savanna 2 dusk; the Settings slider (settings.duskSunElevation) overrides it
export const DUSK_SUN_ELEVATION = 6.5;   // was 2.8, half hidden by the hills (owner 2026-11-22 "bring the sun")
export const PAINTED_NIGHT = {
  zenith: '#101b38', mid: '#223857', horizon: '#435873', horizonGlow: 0,
  sun: '#b4caee', sunIntensity: 0.62, ambient: '#96addb', ambientIntensity: 0.52,
  cloud: '#68809e',
};

// Savanna 2 night: the Savanna Parallax 3D night (night.js: a rich royal blue sky, lighter and more violet at the horizon,
// a blue-violet moonlight over an olive ground). The old Wanderlust-II midnight indigo (zenith #080d1e, mid #121e3d,
// horizon #14223d, sun #d8e8ff, ambient #485878) read as near black. horizon is also the fog colour, so the far hills
// sink into this periwinkle haze.
export const WANDERLUST_NIGHT_PALETTE = {
  // owner 2026-11-22 "night sky should be darker": the same royal blue, deeper (was #1a2888 / #2c3c9e / #4c54b4)
  // 2nd time, owner 2026-11-22 'night sky too bright', 'too bright overall': deeper again (was #0e165a / #1a2672 / #363f92, cloud #4654b4)
  // night target picture: navy, bluer and less violet, lighter blue toward the horizon (before: #080d3a / #10184e / #222a66, cloud #323d8a)
  zenith: '#050d2c', mid: '#0b1c4a', horizon: '#1c3c78', horizonGlow: 0,
  sun: '#c4ccf4', sunIntensity: 2, ambient: '#7c88d0', ambientIntensity: 1.05,
  cloud: '#22386e',
};
// Night ground and grass (Parallax night: the yellow plain under the blue multiply stays a muted olive-khaki): the root
// colour, the blade-tip colour (linear light, same as the other painted colours), and the share of the old
// lightness that still shows (so the ground keeps its soft patches).
// owner 2026-11-22 'night is like green, does not really make sense': moonlit blue-grey with a little straw left in the
// tips (was olive-khaki: root 0.102, 0.112, 0.025, tip 0.347, 0.352, 0.080)
// 2nd pass, owner 'better but muddy' (grey-blue, low colour): a cleaner, deeper blue, dark at the root and a clear
// moonlit blue at the tips (first blue try: root 0.060, 0.078, 0.120, tip 0.250, 0.285, 0.340)
// 3rd pass, owner's night target picture 2026-11-22 ('can we aim for this for the night colors'): the grass stays a deep
// moonlit gold (dark brown-gold foot, ochre tips) under a navy sky, the trees stay green. Blue try before this: root
// 0.026, 0.046, 0.115, tip 0.165, 0.255, 0.450.
// 2026-11-22 (owner sent a night picture: "make night grass"): dry pale straw under the moon, not gold. Was root
// vec3(0.200, 0.120, 0.017), tip vec3(0.780, 0.530, 0.095).
// 2026-12-02 (owner: 'night still terrible', said yes to blue moonlight all over): back to a clear moonlit blue. Straw was
// root vec3(0.150, 0.100, 0.060), tip vec3(0.950, 0.740, 0.470).
export const NIGHT_GROUND = { root: 'vec3(0.026, 0.046, 0.115)', tip: 'vec3(0.210, 0.320, 0.560)', relLow: 0.66, relHigh: 1.28 };   // rel: light and dark patches further apart (was 0.80 .. 1.14), owner 'flat, no contrast'

// These are shared by the paint materials. A new phase changes uniforms, not materials.
export const PAINTED_SURFACE_PHASE = { value: 0 };
// Tree softness, 0 to 1 (owner 2026-11-22: 'can softness be added to trees'): set from the Tall grass editor (its own
// value for day, sunset and night), read by the tree crown paint (fluffy-trees.js, fluffy-acacia.js).
export const TREE_SOFT = { value: 0 };
// Savanna 2 night look (owner 2026-11-22 "night too bright, too colourful", Settings > Night look sliders, editor.js):
// x = grass and ground brightness, y = far hills colour (1 = the blue range, 0 = they keep the plain's colour),
// z = animal colour (1 = periwinkle, 0 = grey), w = cloud brightness. 1, 1, 1, 1 = the old look. One vec4, so the
// ground shader gains a single uniform slot (the phone lost the ground at 275).
export const NIGHT_LOOK = { value: new THREE.Vector4(0.6, 0.45, 0.45, 0.6) };
// "Night colour amount" (1 = as painted, 0 = grey), used by the final screen pass (atmosphere-post.js) at night only
export const NIGHT_COLOUR = { value: 1 };
// Applied after lighting so the blade roots and combed ground agree under the same light.
export const PAINTED_FIELD_GLSL = `
uniform float uPaintedSurfacePhase;
uniform vec4 uNightLook;
vec3 paintedFieldLight(vec3 color, float tip) {
  if (uPaintedSurfacePhase < 0.5) return color;
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  if (uPaintedSurfacePhase > 1.5) {
    ${WANDERLUST_NIGHT ? `// Savanna 2 night (Savanna Parallax 3D night): muted olive-khaki, darker olive at the roots, paler at the blade tips
    float rel = mix(${NIGHT_GROUND.relLow.toFixed(2)}, ${NIGHT_GROUND.relHigh.toFixed(2)}, smoothstep(0.03, 0.35, luma));
    return mix(${NIGHT_GROUND.root}, ${NIGHT_GROUND.tip}, tip) * rel * uNightLook.x;` : `vec3 moonlit = vec3(luma) * mix(vec3(0.81, 0.93, 1.16), vec3(0.97, 0.99, 1.08), tip);
    return mix(color, moonlit, 0.81);`}
  }
  // dusk (Savanna Parallax 3D: ground deep orange-red, grass tips keep a warm glow): more of the lightness pushed to
  // orange-red than before, and the blade tips lifted warm
  // 2nd pass: much redder (target ground #c2401a far, #a82a08 mid, #701508 near = linear green about 0.1 of the red)
  vec3 copper = mix(color, luma * vec3(1.75, 0.30, 0.06), 0.82);
  copper += vec3(0.18, 0.072, 0.008) * tip * tip;   // was 0.30, 0.12, 0.014 (owner 2026-11-22: sunset grass 'less painted, you see each individual grass')
  // 3rd pass (owner 2026-11-22 "still too bright"): the field a step darker, roots most, so it sits under the sky as in
  // the target painting (was 0.52 .. 0.95)
  return copper * mix(0.62, 0.86, tip);   // root to tip closer together (was 0.45 .. 0.90): swathes of colour, not single blades   // eased back, owner "no too dark" (first try 0.36 .. 0.84)
}
`;

// Savanna 2 painted grass swathes (owner 2026-11-21 "the more painted look of grass", target paintings: the field in big
// sweeping, curved, wind-blown strokes, light warm yellow crests over deep orange troughs, a little red-brown deepest).
// One pattern in world metres, used by the blades (savanna-grass.js, colour per blade from its root point, so clumps and
// swathes read instead of single spikes) and by the ground paint (valley-ground.js vgSav2Paint), so near blades and the
// far ground read as one painted field. The crests are long along the wind and bent twice (domain warp), so they curve
// and fan; no straight lines.
//   size: metres across one crest cell (crests about 1 to 2 sizes apart); warp: how far the crests bend (m)
//   strength: blades (0 = one flat colour, 1 = full swathes); ground: the same on the ground paint
//   crest / trough / deep: colours (linear light); duskRim: warm glow on the grass tops at dusk (savanna-grass.js)
export const SAV2_SWATHE = { size: 36, warp: 64, strength: 1.0, ground: 0.85,
  // 2nd pass (owner "why is grass dark"): trough a rich orange, deepest a saturated orange-red, never brown (was 0.50, 0.11, 0.018)
  crest: [0.98, 0.60, 0.07], trough: [0.88, 0.31, 0.012], deep: [0.80, 0.19, 0.010], duskRim: 0.75,   // was 0.8 (owner: sun should kiss the grass tips)
  // 3rd pass (from the air): stretch = how much longer than wide the big crests are (along the wind); far off (softFrom ..
  // softTo m) or seen from high up (highFrom .. highTo m over the ground) the big shapes keep only farContrast of their
  // contrast, the fine strokes inside them stay
  // grain: the fine wind-combed blade grain on the ground paint (valley-ground.js), so the ground reads as grass
  // 4th pass (Opus 2026-11-22, h2-35m.png: from 35 m up still big orange blotches): longer crests (were 4.2 long), and
  // the softening from the air now mostly done by 35 m up (was 8 .. 140 m, only about 10 % at 35 m), a little flatter
  // (was 0.5); from the ground (under 4 m up, nearer than 60 m) nothing changes
  // 5th pass (owner 2026-11-22, phone pictures from the air: 'terrain needs a bit more work, too many lines'): from the air
  // the big shapes are flatter still (farContrast was 0.38) and the fine strokes inside them no longer get STRONGER far
  // off (farFine, was 1.5: it turned every band edge into a hard stippled line)
  stretch: 5.5, softFrom: 60, softTo: 700, highFrom: 4, highTo: 60, farContrast: 0.26, farFine: 0.55, grain: 0.18 };
// Savanna 2 cloud shadows (owner 2026-11-21 "I don't mind shadows on grass ... but shadows cloud must move"). The shadow
// shapes are the painted clouds' own footprints (cloud-shadow.js map, drawn by procedural-clouds.js from
// painted-cloud-mesh.js footprints), so they move exactly with the clouds in the sky. Used on Savanna 2 for the ground,
// trees, stones and now the tall grass too. tint = the colour a full shadow multiplies by (cool, a little violet,
// about 30 % darker; the shared island tint was .44 / .54 / .70, more than 45 % darker and blue).
export const SAV2_CLOUD = { tint: [0.70, 0.66, 0.84], strength: 1.0 };
// the swathe colour in the middle (the same sums as sav2SwatheColor(0.5) below): the field's average colour, which the
// ground under the blades takes (savanna-grass.js), so blades and ground match in brightness and hue
export function sav2SwatheMid() {
  const t = 0.5 / 0.46 - 0.30 / 0.46, k = t * t * (3 - 2 * t);
  return SAV2_SWATHE.trough.map((v, i) => v + (SAV2_SWATHE.crest[i] - v) * k);
}
const swV3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
export const SAV2_SWATHE_GLSL = `
float sav2SwNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 d = vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)));
  vec4 r = fract(sin(d) * 43758.5453);
  return mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y);
}
// 0 = trough .. 1 = crest. fineW / clumpW (0..1): how much of the small layers to add (faded out where they would be
// smaller than a pixel or than the blade spacing)
// coarse: the same without the fine strokes and clumps (the big shapes only)
float sav2Swathe(vec2 xz, float fineW, float clumpW, out float coarse){
  const float S = ${SAV2_SWATHE.size.toFixed(1)}, W = ${SAV2_SWATHE.warp.toFixed(1)};
  vec2 wd = vec2(0.916, 0.401), wa = vec2(-0.401, 0.916);   // along / across the wind (field-grass.js uWindDir)
  // two bends: a broad one so whole swathes curve and fan, a smaller one so each crest waves along its length
  vec2 q = xz + (vec2(sav2SwNoise(xz / (S * 4.0) + 2.3), sav2SwNoise(xz / (S * 4.0) - 6.1)) - 0.5) * W;
  q += (vec2(sav2SwNoise(q / (S * 1.2) + 9.2), sav2SwNoise(q / (S * 1.2) - 3.4)) - 0.5) * (W * 0.3);
  vec2 r = vec2(dot(q, wd), dot(q, wa));
  // 2nd pass (owner: from the air the ground swathes read as blotches): longer, more wind-combed shapes (were 3 : 1,
  // 3 : 1 and 3 : 1)
  float s = (sav2SwNoise(r / vec2(S * ${SAV2_SWATHE.stretch.toFixed(2)}, S) + 4.1) - 0.5) * 0.62   // big crests, longer than wide
          + (sav2SwNoise(r / vec2(S * 1.6, S * 0.36) - 7.3) - 0.5) * 0.30;                // middle strokes on them
  coarse = smoothstep(0.10, 0.90, 0.5 + s * 1.9);
  if (fineW > 0.0) s += (sav2SwNoise(r / vec2(S * 0.75, S * 0.12) + 1.9) - 0.5) * 0.16 * fineW;   // fine strokes
  if (clumpW > 0.0) s += (sav2SwNoise(xz / 1.9 + 5.5) - 0.5) * 0.10 * clumpW;                      // clumps of a few blades
  return smoothstep(0.10, 0.90, 0.5 + s * 1.9);
}
float sav2Swathe(vec2 xz, float fineW, float clumpW){ float coarse; return sav2Swathe(xz, fineW, clumpW, coarse); }
// The swathe as it should look from here (2nd pass, owner: from 35 m up the ground swathes were hard flat stains):
// far off or seen from high up the big shapes get softer and lower in contrast, the finer strokes inside them stay, and
// the deepest red goes. dist = metres from the camera, up = camera height over this point. Used by the blades and the
// ground alike, so the two keep matching. coarse = the big shapes only, unsoftened (as sav2Swathe gives it).
float sav2SwatheView(vec2 xz, float dist, float up, float fineW, float clumpW, out float coarse){
  float raw = sav2Swathe(xz, fineW, clumpW, coarse);
  float far = max(smoothstep(${SAV2_SWATHE.softFrom.toFixed(1)}, ${SAV2_SWATHE.softTo.toFixed(1)}, dist), smoothstep(${SAV2_SWATHE.highFrom.toFixed(1)}, ${SAV2_SWATHE.highTo.toFixed(1)}, up));
  float big = 0.5 + (coarse - 0.5) * mix(1.0, ${SAV2_SWATHE.farContrast.toFixed(2)}, far);
  float s = big + (raw - coarse) * mix(1.0, ${SAV2_SWATHE.farFine.toFixed(2)}, far);
  return clamp(s, 0.22 * far, 1.0);
}
// body colour for a swathe value: red-brown only in the deepest troughs, deep orange troughs, light warm yellow crests
vec3 sav2SwatheColor(float s){
  vec3 c = mix(${swV3(SAV2_SWATHE.deep)}, ${swV3(SAV2_SWATHE.trough)}, smoothstep(0.0, 0.18, s));
  return mix(c, ${swV3(SAV2_SWATHE.crest)}, smoothstep(0.30, 0.76, s));
}
`;

const dayLighting = new WeakMap();
const portraitOpening = query.get('terrain') === 'island-savanna2' && typeof innerWidth === 'number' && innerWidth < innerHeight;

export function paintedMoonDirection(settings, target) {
  // Bring the default moon into the open sector between the composed clouds.
  const azimuth = THREE.MathUtils.degToRad(settings.moonAzimuth + (WANDERLUST_NIGHT ? 0 : 37));
  return target.set(Math.cos(azimuth), settings.moonHeight * (WANDERLUST_NIGHT ? 1 : 0.56) / 20000, Math.sin(azimuth)).normalize();
}

export function updatePaintedSavannaLighting(light, settings, phase, lightingChanged) {
  if (!PAINTED_SAVANNA || !lightingChanged) return;
  PAINTED_SURFACE_PHASE.value = phase;
  const { sun, hemi, scene, timeNow } = light;
  if (phase === 0) {
    const old = dayLighting.get(light);
    if (!old) return;
    sun.shadow.radius = old.radius;
    dayLighting.delete(light);
    hemi.groundColor.set(timeNow.gnd);
    scene.environmentIntensity = timeNow.env;
    updatePaintedDay(timeNow);
    return;
  }

  if (!dayLighting.has(light)) dayLighting.set(light, { radius: sun.shadow.radius });
  const dusk = phase === 1;
  // night: always the moon, also with "Manual sun position" on (owner 2026-11-22 "why the moon and sun appear same time":
  // the manual sun stayed in the night sky as a second pale disc next to the moon); day and dusk keep the manual sun
  if ((!settings.manualSun || !dusk) && settings.skyPreset !== 'follow') {
    if (dusk) {
      // sun elevation 2.8 degrees (was 7.2): the disc sits on the horizon with its lower part behind the far range, as in the
      // Savanna Parallax 3D sunset (sun height 0.02). The ground and trees are lit at a grazing angle; ambient fills the rest.
      const az = THREE.MathUtils.degToRad(portraitOpening ? 241 : 230), el = THREE.MathUtils.degToRad(settings.duskSunElevation ?? DUSK_SUN_ELEVATION);
      light.sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    } else {
      paintedMoonDirection(settings, light.sunDir);
    }
  }
  light.place(true);
  sun.shadow.radius = dusk ? 3.4 : dayLighting.get(light).radius;
  // fill light (owner 2026-11-22, sunset and night: "still too bright, feels there's a source of light from unknown
  // location"): the light that comes from no direction (bounce from the ground, light from the surroundings) cut by
  // about half, so what the sun or moon does not reach goes dark. Was dusk #a8501e and x 0.55, night #2e3a78 and x 0.20.
  hemi.groundColor.set(dusk ? '#85401a' : WANDERLUST_NIGHT ? '#1a2148' : '#40516f');   // Savanna 2 night: blue-violet bounce
  scene.environmentIntensity = dusk ? (timeNow.env ?? 1) * 0.42 : (timeNow.env ?? 1) * (WANDERLUST_NIGHT ? 0.10 : 0.20);
  updatePaintedDay({ stars: dusk ? 0 : 1, sunI: dusk ? 1.26 : WANDERLUST_NIGHT ? 2 : 0.62 });
  setBlobSun(light.sunDir);
  SAND_SUN.value.copy(light.sunDir);
  SAND_LIGHT.value = dusk ? 0.68 : 0.12;
}
