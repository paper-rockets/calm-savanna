// Tall dry grass on the savanna island only (owner 2026-11-15: "grab the code for tall grass from fields chat",
// "Savanna island only", "keep but this one would need editor option from the sandbox"). Uses the fields chat's blade
// code (field-grass.js) unchanged; this file says where the grass grows and how it looks: gold-straw blades about
// 1-1.4 m tall with seed heads, in broad clumps with open gaps, no crop rows. Not on sand, rock, scree, steep ground,
// roads, villages, the river or the waterhole. Blades exist only near the camera (field-grass.js rings); farther out
// the ground paint carries the colour. Settings: the "Tall grass" panel (savanna-grass-panel.js), kept in this browser.
import * as THREE from 'three';
import { createFieldGrass } from './field-grass.js';
import { TUFT_DISTANCE, clampTuftDistance } from './savanna-grass-settings.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';
import { VALLEY_TREE_SHADE, VALLEY_TREE_SHADE_GLSL } from './valley-tree-shade.js';
import { SINK } from './chunks-data.js';
import { riverDistance, tarnDistance, tarnEdge, WATERHOLE } from './valley-shape.js';
import { screeAt } from './sandbox-land.js';
import { PAINTED_SAVANNA, PAINTED_GRASS } from './savanna-painted.js';
import { openGroundAt2, WATERHOLE_WOBBLE } from './savanna2-land.js';
import { VALLEY_GROUND } from './valley-ground.js';
import { SAV2_SWATHE, SAV2_SWATHE_GLSL, SAV2_CLOUD, sav2SwatheMid, PAINTED_SURFACE_PHASE, TREE_SOFT } from './savanna-lighting.js';

// Distant billboard grass on Savanna 2: reach in metres (the grass map round the camera ends at about 224 m), metres
// between cards, card width and height against a normal tuft, cover = the same number as SAV2_SPOT_COVER in valley-ground.js
const FAR_GRASS = { reach: 220, spacing: 2.4, wide: 3.2, tall: 1.9, cover: 1 };   // cover 1 = cards over the whole far plain (owner 2026-11-22 "all the distant grass should be those cards"); below 1 = only on the painted spots (0.5 = SAV2_SPOT_COVER)
const WATERHOLE_THIN = 0.5;   // Savanna 2: share of tall-grass blades left out where the waterhole's green ring is full (0 = none, 1 = all)
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// the field-grass sandbox's sliders (field-grass-sandbox.js) plus colours and clumps for wild grass
export const TALL_DEFAULTS = { quality: 'medium', soft: 0, treeSoft: 1, density: 1, height: 1.35, scale: 1, cover: 0.8, clumps: 0.45, wind: 0.7, gust: 0.8, base: '#6e5524', tip: '#dcc06a',
  // Tall grass editor extras (owner 2026-11-21 "all settings in there, like where tuft starts"): null = the Detail level's own value
  nearReach: null, tuftStart: null, tuftSize: 1, tuftSpacing: 1, bendMax: 50, bendCurve: 1, shadow: 0.5,
  // Far tufts (Savanna 2 distant grass, owner 2026-11-22 'add that in the grass editor'): reach in metres (0 = off, the
  // grass map ends near 224 m), metres between tufts, size against the built-in far tuft, cover (1 = everywhere, lower =
  // only on the painted grass spots)
  farReach: 220, farSpacing: 2.4, farSize: 1, farCover: 1,
  // Blade width (owner 2026-11-22: wider blades so fewer are needed, 'try it'): 1 = as before; with Painted tufts on
  bladeWidth: 1 };
const SAVE = 'savannaTallGrass';

// The locked view keeps individual blades in the foreground. From there the wide,
// low-poly blades overlap the combed ground paint, which carries the far field.
const SCENE_GRASS = {
  // near reach 30-36 m (was 20-24, owner 2026-11-18 "animals moving through grass crumple it"): staged animals walk at
  // 13-30 m, and only these live blades can bend; past them the grass is the still captured layer.
  low:    { near: { s: 0.30, r: 30, k: 4, seg: 3, tile: 8 }, far: { s: 1.35, r: 60, k: 4, seg: 2, w: 4.0, tile: 16 } },
  medium: { near: { s: 0.25, r: 34, k: 5, seg: 3, tile: 8 }, far: { s: 1.15, r: 68, k: 5, seg: 2, w: 3.8, tile: 16 } },
  high:   { near: { s: 0.21, r: 36, k: 5, seg: 4, tile: 8 }, far: { s: 1.0,  r: 72, k: 5, seg: 2, w: 3.6, tile: 16 } },
};

// Exploring: use individual tips near the camera, then world-aligned painted clumps.
const TUFT_GRASS = {
// fadeFrom (2026-11-21, owner from 35 m up: the tufts stopped almost on a line, then a band of lone tufts on bare
// ground): the tufts now start thinning and shortening at about 45 % of their reach (was about 67 %: 62 / 75 / 86), so
// they melt into the painted ground over a long way, in clumps (field-grass.js TUFT_VERT). Fewer tufts, not more.
  low: { near: { s: 0.27, r: 15, k: 2, seg: 3, tile: 8 }, far: { tuft: true, s: 1.06, r: TUFT_DISTANCE.low, k: 6, seg: 1, w: 1.20, enterAt: 6, fadeFrom: 43, tile: 16 } },
  medium: { near: { s: 0.23, r: 17, k: 3, seg: 3, tile: 8 }, far: { tuft: true, s: 0.92, r: TUFT_DISTANCE.medium, k: 7, seg: 1, w: 1.19, enterAt: 7, fadeFrom: 50, tile: 16 } },
  high: { near: { s: 0.18, r: 20, k: 3, seg: 4, tile: 8 }, far: { tuft: true, s: 0.82, r: TUFT_DISTANCE.high, k: 8, seg: 1, w: 1.12, enterAt: 8, fadeFrom: 58, tile: 16 } },
};

// Grass that gives way (owner 2026-11-15: "react ... like if animal walked through it it would move"): up to 16 push
// points (x, z, radius, strength). Live movers bend blades away round them; each mover also leaves a trail of points
// that start flat and spring back over about 4 s, so a path through the grass shows and then fills in.
// Movers: the camera when it is low over the grass, plus anything in globalThis.__grassMovers ([{x, z, r}], for
// animals or a walker later). Added to field-grass.js's own shader from here, so that file stays as it is.
const PUSH_N = 16, TRAIL_LIFE = 4, TRAIL_STEP = 0.8;
const PUSH_GLSL = `
  if (hgt > 0.0) { vec2 pv = vec2(0.0); float fl = 0.0;   // a blade with no height is not moved by pushes (pv * hgt = 0, flatten = 0): skipped for speed (2026-11-17)
    for (int i = 0; i < ${PUSH_N}; i++) {
      vec4 q = uPush[i]; if (q.w <= 0.0) continue;
      vec2 dd = xz - q.xy; float l = length(dd), k = (1.0 - smoothstep(q.z * 0.35, q.z, l)) * q.w;
      pv += dd / max(l, 0.05) * k; fl = max(fl, k);
    }
    float py = pow(position.y, 1.2);
    bladePos.xz += pv * hgt * 0.8 * py;
    bladePos.y -= fl * (bladePos.y - (m.r - modelMatrix[3].y - 0.04)) * 0.6;
  }
`;

// Cheap animal shadows (owner 2026-11-21 "make cheap shadows for the animals"): the real sun shadow lands on the ground
// under the tall grass, where nobody sees it. Instead each blade / tuft under an animal's body is darkened, more at its
// root than its tip, in an oval the size of the body. No extra draw, no shadow map. Strength: Tall grass editor.
const SHADE_N = 6;
export const REBUILD_KEYS = ['nearReach', 'tuftStart', 'tuftSize', 'tuftSpacing', 'farReach', 'farSpacing', 'farSize', 'farCover', 'bladeWidth'];
const SHADE_VERT = `
  vAnimalShade = 0.0;
  for (int i = 0; i < ${SHADE_N}; i++) {
    vec4 a = uAnimalShade[i]; if (a.z <= 0.0) continue;
    vec2 dd = xz - a.xy, fw = vec2(sin(a.w), cos(a.w));
    vec2 loc = vec2(dot(dd, fw) / a.z, (dd.x * fw.y - dd.y * fw.x) / (a.z * 0.42));
    vAnimalShade = max(vAnimalShade, 1.0 - smoothstep(0.45, 1.0, length(loc)));
  }
`;
const SHADE_FRAG = `
  outgoingLight *= 1.0 - uAnimalShadeAmt * vAnimalShade * mix(1.0, 0.45, vT);
`;

// &look=painted: dense wind-swept gold-orange strokes all leaning one way, lighter combed streaks, and weeds in the front corners
const PAINTED_VERTEX_TARGET = `  vec3 axis = normalize(vec3(-uWindDir.y, 0.0, uWindDir.x));
  mat3 R = vgRot(axis, bend) * vgRot(vec3(0.0, 1.0, 0.0), hs.w * 6.2831) * vgRot(vec3(1.0, 0.0, 0.0), (hs.y - 0.5) * 0.3 * position.y);
  p = R * p;`;

const PAINTED_VERTEX_GLSL = `  // Front corners check for dark green weeds (camera stands at (0,0) looking along -X)
  vec2 relCam = xz - cameraPosition.xz;
  float fwd = -relCam.x;
  float side = relCam.y;
  float inCorner = step(0.6, fwd) * (1.0 - step(5.5, fwd)) * step(0.38, abs(side) / max(fwd, 0.1));
  // weeds off (owner 2026-11-16 "we mixing up grass": they showed as dark green patches all round the free camera)
  float isWeed = 0.0 * inCorner * step(fract(hs.x * 19.17 + hs.y * 37.73), 0.35);
  vWeed = isWeed;

  // Lighter streaks where wind combs them (stretched 10:1 along wind direction)
  vec2 wDir = normalize(vec2(-0.85, -0.52));
  vec2 pDir = vec2(-wDir.y, wDir.x);
  float alongW = dot(xz, wDir);
  float acrossW = dot(xz, pDir);
  vec2 combUV = vec2(alongW * 0.003 + uTime * 0.02, acrossW * 0.035);
  float comb = smoothstep(0.40, 0.72, texture(uNoise, combUV).r);
  vComb = comb;

  // Dense wind-swept strokes all leaning one way:
  // Face towards camera like wide flat brush strokes
  vec2 diffCam = cameraPosition.xz - xz;
  float distCam = length(diffCam);
  vec2 toCam = distCam > 0.01 ? diffCam / distCam : vec2(0.0, 1.0);
  float viewYaw = atan(toCam.x, toCam.y);
  float yaw = viewYaw + (hs.w - 0.5) * 0.55;

  // Base lean (~34 deg tilt downwind/screen right) + wind wave sway + comb surge
  float baseLean = 0.60 * pow(position.y, 1.25);
  float dynLean = (wave * sway * 0.22 + comb * 0.16) * pow(position.y, 1.4);
  float totalLean = mix(baseLean + dynLean, 0.22 * pow(position.y, 1.2), isWeed);

  // Weeds: wider and shorter
  p.x *= mix(1.0, 1.45, isWeed);
  p.y *= mix(1.0, 0.65, isWeed);

  // Rotate blade: yaw facing camera, tilt around X (leans toward -Z = screen right)
  mat3 Rlean = vgRot(vec3(1.0, 0.0, 0.0), totalLean);
  mat3 Ryaw = vgRot(vec3(0.0, 1.0, 0.0), yaw);
  mat3 R = Rlean * Ryaw;
  p = R * p;`;

// the original blades (random turn, own sway, field-grass.js) with only the painted colour streaks added
const PAINTED_RANDOM_GLSL = PAINTED_VERTEX_TARGET + `
  vWeed = 0.0;
  vec2 cDir = vec2(-0.85, -0.52), cPer = vec2(-cDir.y, cDir.x);
  vComb = smoothstep(0.40, 0.72, texture(uNoise, vec2(dot(xz, cDir) * 0.003 + uTime * 0.02, dot(xz, cPer) * 0.035)).r);`;

const PAINTED_BLADE_GLSL = `
          { if (vWeed > 0.5) {
              vec3 weedRoot = vec3(0.14, 0.18, 0.05);
              vec3 weedTip  = vec3(0.30, 0.36, 0.10);
              diffuseColor.rgb = mix(weedRoot, weedTip, smoothstep(0.1, 0.85, vT));
            } else {
              #ifdef SAVANNA_PAINTED_STROKES
                // Painted swathes (2026-11-21, owner "the more painted look of grass"): the colour comes from the big
                // curved wind-blown swathe pattern at the blade's root (savanna-lighting.js sav2Swathe, the same pattern
                // as the ground paint), so clumps and swathes read instead of single spikes: light warm yellow crests,
                // deep orange troughs, a little red-brown deepest. Only a touch of colour between neighbours, and the
                // old straight comb streaks (vComb) kept very faint.
                // 2nd pass (owner 2026-11-21 "why is grass dark, is this shadows??"): the first pass darkened the blade
                // from the root most of the way up (x 0.62 / 0.40 / 0.30 fading out only at the tip), so seen from the
                // ground the whole field was burnt brown. Now the deep orange root is only the lowest fifth of the blade,
                // and the tips are lighter in the blade's own swathe colour (crests stay yellow, troughs orange, so the
                // swathes also show from above).
                float shade = clamp(0.5 + (vSwathe - 0.5) * 0.8 + (vShade - 0.5) * 0.16, 0.0, 1.0);
                vec3 body = mix(sav2SwatheColor(0.5), sav2SwatheColor(vSwathe), ${SAV2_SWATHE.strength.toFixed(2)}) * (0.97 + 0.06 * vShade);
                // lighter yellow tips only seen from near the ground; from the air and at the outer edge of the field
                // the blades keep the ground's own swathe colour (vMelt), so the field has no yellow band or lone bright
                // tufts where it stops (Opus 2026-11-22, h2-35m.png)
                vec3 tipC = body * mix(vec3(1.06, 1.16, 1.25), vec3(1.0), vMelt);
                diffuseColor.rgb = body * mix(vec3(0.72, 0.55, 0.45), vec3(1.0), smoothstep(0.0, 0.22, vT));
                diffuseColor.rgb = mix(diffuseColor.rgb, tipC, smoothstep(0.55, 1.0, vT));
                diffuseColor.rgb = mix(diffuseColor.rgb, body, uGrassSoft * 0.85);   // Softness: no dark root, no light tip
                diffuseColor.rgb += vComb * vT * vec3(0.012, 0.007, 0.002);
                // gust waves (field-grass.js) pass over as lighter waves, most on the crests, so the field feels alive
                diffuseColor.rgb += vGust * vT * tipC * 0.10 * (0.4 + 0.6 * vSwathe) * (1.0 - 0.7 * vMelt);
                // Savanna 2 waterhole's green ring (2026-11-21): this straw colour replaced field-grass.js's own colour,
                // which is where the green tint (vGreen) was, so the blades there stayed gold. Same light and dark, in green.
                vec3 greenBlade = mix(uGreenBase, uGreenTip, smoothstep(0.08, 0.92, mix(shade, vT, 0.6))) * mix(0.80, 1.0, smoothstep(0.04, 0.88, vT));
                diffuseColor.rgb = mix(diffuseColor.rgb, greenBlade + vComb * vT * vec3(0.02, 0.035, 0.008), vGreen);
                // Cloud shadows (owner 2026-11-21 "shadows cloud must move"): the blades take the same moving cloud
                // shadow map as the ground, trees and stones (cloud-shadow.js, the painted clouds' footprints), so one
                // shadow lies over blades and ground alike. Before this the blades had none. Softer at dusk, none at night.
                if (uPaintedSurfacePhase < 1.5) {
                  vec3 cloudW = cameraPosition - vViewPosition * mat3(viewMatrix);
                  diffuseColor.rgb *= mix(vec3(1.0), vgCloudShade(cloudW.xz), uPaintedSurfacePhase > 0.5 ? 0.6 : 1.0);
                }
              #else
              float band = floor(clamp(vShade, 0.0, 0.999) * 3.0);
              vec3 pa = vec3(0.90, 0.36, 0.03);
              vec3 pb = vec3(0.95, 0.48, 0.05);
              vec3 pc = vec3(0.98, 0.60, 0.10);
              vec3 pComb = vec3(0.99, 0.72, 0.22);
              vec3 pk = band < 0.5 ? pa : (band < 1.5 ? pb : pc);
              pk = mix(pk, pComb, vComb * 0.70);
              diffuseColor.rgb = mix(pk * 0.74, pk, smoothstep(0.08, 0.65, vT)) + vComb * vT * 0.08;
              diffuseColor.rgb *= vec3(1.0, 0.7, 0.7);   // less lemon, more Contemplation field gold, so the blades match the painted ground they stand on (owner 2026-11-16 "better blending")
              #endif
            }
          }`;

// Savanna 2 painted swathes, per blade (blades and tufts): the swathe value at the blade's root (one colour per blade, so
// neighbours in a clump match), and which side of its swathe it stands on as seen from the sun: + = the side facing the
// sun, - = the side away (the swathe a little further towards the sun is compared with this one). Small layers fade out
// with distance where the blades are wider apart. Skipped for blades with no height.
const SWATHE_VERT = /* glsl */`
  vSwathe = 0.5; vSunSide = 0.0; vMelt = 0.0;
  if (hgt > 0.0) {
    float coarse, camUp = cameraPosition.y - m.r;
    // 0 = seen from near the ground, well inside the field; 1 = seen from high up (about 30 m) or at the field's outer edge
    // (the edge part only on the outer tuft ring, the one with its own fadeFrom, so the near blades stay as they were)
    vMelt = max(smoothstep(6.0, 30.0, camUp), uRingBlend.y >= 0.0 ? 1.0 - smoothstep(0.0, 0.6, fadeOut) : 0.0);
    // as the ground paint sees it from here (softer far off and from high up), so blades and ground keep matching
    vSwathe = sav2SwatheView(xz, length(vec2(d, camUp)), camUp, 1.0 - smoothstep(110.0, 200.0, d), 1.0 - smoothstep(30.0, 70.0, d), coarse);
    vec2 sunH = uSunDirW.xz; float sunHL = length(sunH);
    if (sunHL > 0.02) vSunSide = clamp((coarse - sav2Swathe(xz + sunH / sunHL * 6.0, 0.0, 0.0)) * 3.5, -1.0, 1.0);
  }
`;

const DUSK_TIP_GLSL = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
    {
      // Sun on the swathes (2026-11-21, owner "the sun doesn't seem to have any impact on anything"): everything here
      // follows the real sun the game lights with at this moment (directionalLights[0], also when the sun is placed by
      // hand in Settings > Lighting), so the glow moves when the sun moves.
      vec3 sunV = directionalLights[0].direction;            // towards the sun, as the camera sees it
      vec3 upV = normalize(viewMatrix[1].xyz);               // world up, as the camera sees it
      vec3 toPt = normalize(-vViewPosition);                 // camera to this point
      vec3 sH = sunV - upV * dot(sunV, upV), pH = toPt - upV * dot(toPt, upV);
      float facing = dot(pH / max(length(pH), 1e-4), sH / max(length(sH), 1e-4));   // 1 = looking towards the sun, -1 = sun behind
      float sunUp = dot(sunV, upV);
      float lowSun = (1.0 - smoothstep(0.15, 0.65, sunUp)) * step(0.0, sunUp);    // low sun: long light across the field
      float dayK = uPaintedSurfacePhase > 1.5 ? 0.3 : 1.0;                         // night (moon): only faintly
      float crestK = smoothstep(0.30, 0.85, vSwathe);
      float edge = smoothstep(0.40, 1.0, vT) * (1.0 - 0.8 * uGrassSoft);   // Softness fades the tip glints
      float direct = dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722));
      float sunlit = mix(0.25, 1.0, smoothstep(0.04, 0.34, direct));
      vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 cloud = vgCloudShade(world.xz);
      // the trees' and bushes' ground shadows fall on the blades too (owner 2026-11-22: sunset "missing shadows", wants
      // streaks over the grass): the same mask the ground uses (valley-tree-shade.js), long and warm at a low sun
      outgoingLight = vgTreeGroundShade(outgoingLight, world.xz);
      // the side of each swathe facing the sun lighter, the side away from it darker (vSunSide, set per blade from the
      // swathe pattern's slope towards the sun); stronger with a low sun
      // (2nd pass: the dark side only a little darker, -3 to -6 %, so the field never looks shaded)
      outgoingLight *= 1.0 + vSunSide * (vSunSide > 0.0 ? mix(0.08, 0.15, lowSun) : mix(0.03, 0.06, lowSun)) * dayK * mix(0.6, 1.0, edge);
      if (uPaintedSurfacePhase > 1.5) {
        // Night (owner 2026-11-22 "still too bright, feels there's a source of light from unknown location"): the field
        // was one even olive, as if lit from the camera. sunV is the moon at night. Now the lower part of each blade
        // falls dark, and the tips catch the moon when you look towards it; looking away from it the field is dimmer.
        outgoingLight *= mix(mix(0.74, 0.92, uGrassSoft), 1.0, smoothstep(0.20, 1.0, vT)) * mix(1.0, 0.80, max(-facing, 0.0));   // was 0.50: each blade stood out (owner: night grass 'less painted')
        outgoingLight += outgoingLight * (pow(max(facing, 0.0), 1.5) * edge * edge * 0.28);
        // the day's big painted swathes, at night as lighter and darker blue (owner 'better but muddy': the night field was
        // one even grey-blue with only blade noise in it)
        outgoingLight *= mix(vec3(0.60, 0.58, 0.56), vec3(1.24, 1.22, 1.12), vSwathe);   // no blue cast now that the night grass is gold (target picture)   // wide apart: owner 'flat, no contrast'
      }
      // daytime: the crest tips seen against the sun catch a little light
      outgoingLight += outgoingLight * (pow(max(facing, 0.0), 2.0) * edge * edge * crestK * sunlit * mix(0.10, 0.22, lowSun) * dayK * step(uPaintedSurfacePhase, 0.5));
      if (uDuskTipLight > 0.0) {
        // owner 2026-11-22 "sunset should be warm, have sun rays kiss the tips of grass": with the sun 3 degrees up the
        // flat light on the blades (sunlit) is almost nothing, which hid the tip glow; at dusk it only dims it a little
        sunlit = mix(0.75, 1.0, sunlit);
        float tip = smoothstep(0.58, 1.0, vT) * (1.0 - 0.8 * uGrassSoft);
        float beam = smoothstep(0.06, 0.54, grassTransmission);
        outgoingLight += vec3(1.0, 0.56, 0.21) * cloud * (uDuskTipLight * tip * sunlit * mix(0.06, 0.28, beam));   // was 0.08 .. 0.42: the lit tips picked out every blade
        // dusk rim: the tops of the grass glow warm yellow-orange, strongest on the crests and on the side facing the
        // sun, and back-lit at the tips when looking towards the sun; the side away from it stays in the orange-red body
        float sunSide = clamp(0.5 + 0.5 * vSunSide, 0.0, 1.0);
        float rim = edge * edge * mix(0.30, 1.0, crestK) * sunlit * (0.08 + 0.22 * sunSide + 0.60 * pow(max(facing, 0.0), 2.0));
        outgoingLight += vec3(1.0, 0.62, 0.20) * cloud * (uDuskTipLight * ${SAV2_SWATHE.duskRim.toFixed(2)} * rim);
      }
    }
  #endif
`;

export function createSavannaGrass({ scene, getLand, phone, exploringGrass, tuftDistance }) {
  const S = { ...TALL_DEFAULTS, quality: phone ? 'low' : 'medium' };
  try { Object.assign(S, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch (e) {}
  if (PAINTED_SAVANNA) Object.assign(S, PAINTED_GRASS);   // &look=painted: the picture's orange-gold straw
  // 2026-11-22 (owner: 'can we have variations in grass setting for day dusk and night, so I fine tune and set'): three
  // sets of the Tall grass settings. Day is the old saved set. Sunset and Night follow Day (null) until a slider is moved
  // while that time is showing; from then on they keep their own set. Detail (quality) and Tuft distance stay shared.
  const PHASE_SAVE = [SAVE, SAVE + '.dusk', SAVE + '.night'], PHASE_NAMES = ['Day', 'Sunset', 'Night'];
  const SETS = [{ ...S }, null, null];
  for (const i of [1, 2]) { try { const o = JSON.parse(localStorage.getItem(PHASE_SAVE[i]) || 'null'); if (o) SETS[i] = { ...S, ...o }; } catch (e) {} }
  let phaseNow = 0;
  const saveSet = (i) => { try { if (SETS[i]) localStorage.setItem(PHASE_SAVE[i], JSON.stringify(SETS[i])); else localStorage.removeItem(PHASE_SAVE[i]); } catch (e) {} };
  function sample(x, z) {
    const L = getLand(), M = L.macro, cover = L.cover(x, z);
    const h = L.height(x, z) - cover * SINK;
    if (cover > 0 || h < 3 || !M) return { h, crop: 0, row: 0 };
    // slope from the cheap broad height (2 extra samples, only while the grass map is filled, spread over frames)
    const b = M.getBroadElevation(x, z), slope = Math.hypot(M.getBroadElevation(x + 2, z) - b, M.getBroadElevation(x, z + 2) - b) / 2;
    // the pond: no grass within 3 pond sizes left a wide bare ring round it; Savanna painted grows up to the wet shore (owner 2026-11-16 "fill them")
    const shore = tarnDistance(x, z);
    let coverage = 1, green = 0;
    if (L.mode === 'island-savanna2' && shore < 3) {
      // Savanna 2 waterhole (2026-11-21): no blades on the sand rim and the wet-mud ring; over the green ring the blades
      // turn green (colour only, field-grass.js vGreen) and grow thinner towards the water, fading into the full gold field
      // (ring widths: WATERHOLE in valley-shape.js). Out to 3 pond sizes: the old rule left the band from 1.5 to 3 pond
      // sizes bare, so the gold blades stopped on a hard line just past the green ring.
      const edge = tarnEdge(x, z);
      if (edge < WATERHOLE.mudEnd - 4) return { h, crop: 0, row: 0 };
      coverage = smooth(WATERHOLE.mudEnd - 4, WATERHOLE.mudEnd + 5, edge + M.nFine.n2(x / 4.6, z / 3.2) * 3.8);
      green = 1 - smooth(WATERHOLE.greenFull, WATERHOLE.greenEnd, edge + M.nFine.fbm(x / WATERHOLE_WOBBLE - 3, z / WATERHOLE_WOBBLE + 8, 2) * 14);   // same edge as the ground paint (savanna2-land.js waterholeColor)
    } else if (shore < (PAINTED_SAVANNA ? 1.15 : 3)) return { h, crop: 0, row: 0 };
    if (slope > 0.7 || riverDistance(x, z) < 14) return { h, crop: 0, row: 0 };
    // green areas (2026-11-22, savanna2-land.js greenAt): the blades turn green there like on the waterhole's ring
    if (L.mode === 'island-savanna2' && M.greenAt) green = Math.max(green, M.greenAt(x, z));
    const rock = Math.max(M.rockAt(x, z, h, slope), screeAt(M, x, z, h, slope));
    // broad clumps (about 60 m) with open ground between, thinning on the higher mountain sides
    const clump = M.nFine.fbm(x / 60 + 31, z / 60 - 12, 2) * 0.5 + 0.5 - smooth(250, 420, h) * 0.5 - smooth(0.4, 0.7, slope) * 0.4;
    // Savanna painted: the field is nearly unbroken, only small open patches (owner 2026-11-16 circled the bare bands)
    // Savanna 2 (2026-11-17, owner: "we don't need grass everywhere"): no tall grass in its open patches (short grass / bare earth)
    if (L.mode === 'island-savanna2' && openGroundAt2(x, z).open > 0.5) return { h, crop: 0, row: 0 };
    const crop = rock < 0.3 && clump > (PAINTED_SAVANNA ? S.clumps * 0.3 : S.clumps) ? 1 : 0;
    // thinner on the green ring: now blade by blade in field-grass.js (uGreenThin, set below). Leaving out whole 2 m
    // map points made square gaps, so the blades stood in hard-edged clumps (owner 2026-11-21).
    return { h, crop, row: green, coverage };   // row: how green the blades are here (savanna has no crop rows)
  }
  const paintedStrokes = getLand().mode === 'island-savanna2';
  let sceneMode = false;
  let useTufts = exploringGrass === 'tufts' && getLand().mode === 'island-savanna2';
  let tuftReach = clampTuftDistance(tuftDistance);
  const normalQuality = () => PAINTED_SAVANNA ? 'painted-' + S.quality : S.quality;
  const tuftProfile = () => TUFT_GRASS[S.quality] || TUFT_GRASS.medium;
  const getTuftDistance = () => tuftReach ?? tuftProfile().far.r;
  function currentQuality() {
    if (sceneMode) return SCENE_GRASS[S.quality] || SCENE_GRASS.medium;
    if (!useTufts) return normalQuality();
    const profile = tuftProfile(), far = profile.far, reach = tuftReach ?? far.r;
    const nearR = S.nearReach ?? profile.near.r;
    return {
      ...profile,
      near: { ...profile.near, r: nearR, k: Math.max(profile.near.k, Math.ceil(nearR / profile.near.tile)), w: (profile.near.w || 1) * (S.bladeWidth ?? 1) },
      far: { ...far, r: reach, k: Math.ceil(reach / far.tile), fadeFrom: reach * (far.fadeFrom / far.r),
        enterAt: S.tuftStart ?? far.enterAt, w: far.w * (S.tuftSize ?? 1), s: far.s * (S.tuftSpacing ?? 1) },
      // Distant billboard grass (owner 2026-11-22 "how about distant billboard grass?"): a third, sparse ring of bigger
      // grass cards from where the tufts thin out to FAR_GRASS.reach, standing only on the painted grass spots of the
      // ground (valley-ground.js), so the far plain has real standing clumps. Not on the phone's Low detail level.
      ...(paintedStrokes && S.quality !== 'low' && (S.farReach ?? FAR_GRASS.reach) > reach + 20 ? { xfar: { tuft: true, s: S.farSpacing ?? FAR_GRASS.spacing, r: Math.min(224, S.farReach ?? FAR_GRASS.reach),
        k: Math.ceil(Math.min(224, S.farReach ?? FAR_GRASS.reach) / 32), seg: 1, w: profile.far.w * FAR_GRASS.wide * (S.farSize ?? 1), tall: FAR_GRASS.tall * (S.farSize ?? 1), spots: S.farCover ?? FAR_GRASS.cover,
        enterAt: reach * 0.5, fadeFrom: Math.min(224, S.farReach ?? FAR_GRASS.reach) * 0.86 } } : {}),
    };
  }
  // what the editor shows for a setting (the Detail level's own value while the setting is left on automatic)
  function effective(key) {
    if (key === 'nearReach') return S.nearReach ?? tuftProfile().near.r;
    if (key === 'tuftStart') return S.tuftStart ?? tuftProfile().far.enterAt;
    if (key === 'tuftReach') return getTuftDistance();
    return S[key];
  }
  const grass = createFieldGrass({ scene, sample, quality: currentQuality(), mapRes: PAINTED_SAVANNA ? 256 : undefined });   // Savanna painted: 512 m grass map for the outer ring
  const U = grass.uniforms;
  // cheap animal shadows: up to SHADE_N animals as (x, z, half length, turn); the grass under each body is darkened
  const shade = { value: Array.from({ length: SHADE_N }, () => new THREE.Vector4()) };
  const stillShade = { value: shade.value.map(() => new THREE.Vector4()) };   // the captured Locked backdrop gets none
  const shadeAmt = { value: 0.5 };
  U.uRowPull.value = 0;                 // wild grass: no crop rows
  // Savanna 2: the map's row value turns blades green on the waterhole's green ring (sample above); colours = the green ring's
  U.uRowGreen.value = getLand().mode === 'island-savanna2' ? 1 : 0;
  if (U.uRowGreen.value) { U.uGreenBase.value.set('#3d5e1c'); U.uGreenTip.value.set(WATERHOLE.green); U.uGreenThin.value = WATERHOLE_THIN; }
  if (PAINTED_SAVANNA) { U.uFadeStart.value = 0.45; U.uFadeThin.value = 1; }   // Savanna painted: the far edge thins out slowly into the ground (owner 2026-11-16 "better blending")
  // Softness (owner 2026-11-22: 'grass feels sharp, can it be blurry'): 0 = every blade stands out, 1 = soft strokes.
  // Done in the blade paint, costs nothing: blades are lit as if they all faced up, lose their dark root and light tip,
  // and the bright tip glints fade. Each time of day has its own value (Tall grass editor).
  const softAmt = { value: 0 };
  function apply() {
    U.uHeightMul.value = S.height; U.uScale.value = S.scale; U.uCover.value = S.cover;
    U.uWind.value = S.wind; U.uGust.value = S.gust;
    U.uWheatBase.value.set(S.base); U.uWheatTip.value.set(S.tip);
    U.uBendMax.value = (S.bendMax ?? 50) * Math.PI / 180; U.uBendPow.value = S.bendCurve ?? 1;
    shadeAmt.value = S.shadow ?? 0.5;
    softAmt.value = S.soft ?? 0;
    TREE_SOFT.value = S.treeSoft ?? 0;   // the trees' own softness lives in this editor so it also has a value per time of day
    // the ground under the grass follows the blades' colour (a little past halfway from root to tip, as the eye sees it)
    VALLEY_GROUND.uSav2GrassTint.value.copy(U.uWheatBase.value).lerp(U.uWheatTip.value, 0.6);
    // Savanna 2 (2026-11-21, owner "why is grass dark"): its blades take their colour from the swathes, not from these
    // settings, so the ground under them takes the swathes' middle colour, and blades and ground match in brightness and hue
    if (paintedStrokes) VALLEY_GROUND.uSav2GrassTint.value.setRGB(...sav2SwatheMid());
  }
  apply();
  if (S.density !== 1) grass.setDensity(S.density, currentQuality());
  // push points, shared by every blade material (patched again whenever the blades are rebuilt)
  const push = { value: Array.from({ length: PUSH_N }, () => new THREE.Vector4()) };
  const stillPush = { value: push.value.map(() => new THREE.Vector4()) };
  const duskTipLight = { value: 0 };
  // Savanna 2: the sun's direction in the world (towards the sun), copied each frame from the scene's sun (the one
  // directional light, main.js) in update() below, so the swathes' sun side follows the sun, also when it is placed by hand
  const typeHidden = [false, false, false];   // Tall grass panel "Show" row (setTypeShown below)
  const sunDirW = { value: new THREE.Vector3(0.3, 0.5, 0.8).normalize() };
  let sunLight = null;
  // &cloudtint=old in the link: the shadow colour from before SAV2_CLOUD (the shared island tint .44 / .54 / .70), so the
  // owner can compare the two and pick (PLAN.md O3, 2026-11-22)
  const sav2CloudTint = new URLSearchParams(location.search).get('cloudtint') === 'old'
    ? new THREE.Vector3(0.44, 0.54, 0.70) : new THREE.Vector3(...SAV2_CLOUD.tint);
  const sunA = new THREE.Vector3(), sunB = new THREE.Vector3();
  function followSun() {
    if (!sunLight || !sunLight.parent) { sunLight = null; scene.traverse((o) => { if (!sunLight && o.isDirectionalLight) sunLight = o; }); }
    if (!sunLight) return;
    sunLight.getWorldPosition(sunA); sunLight.target.getWorldPosition(sunB);
    if (sunA.distanceToSquared(sunB) > 1e-8) sunDirW.value.copy(sunA).sub(sunB).normalize();
  }
  const patched = new WeakSet();
  function patch(group = grass.group, pushPoints = push, shadePoints = group === grass.group ? shade : stillShade) {
    group.traverse((o) => {
      const mat = o.material; if (!mat || patched.has(mat)) return;
      patched.add(mat);
      if (paintedStrokes) mat.defines = { ...mat.defines, SAVANNA_PAINTED_STROKES: 1 };
      const orig = mat.onBeforeCompile;
      mat.onBeforeCompile = (sh) => {
        orig(sh);
        Object.assign(sh.uniforms, { uAnimalShade: shadePoints, uAnimalShadeAmt: shadeAmt, uGrassSoft: softAmt });
        sh.vertexShader = `uniform vec4 uAnimalShade[${SHADE_N}];\nvarying float vAnimalShade;\n` + sh.vertexShader
          .replace('vec3 transformed = bladePos;', SHADE_VERT + 'vec3 transformed = bladePos;');
        sh.fragmentShader = 'uniform float uAnimalShadeAmt, uGrassSoft;\nvarying float vAnimalShade;\n' + sh.fragmentShader
          .replace('vec3 normal = normalize( vNormal );', 'vec3 normal = normalize(mix(normalize( vNormal ), normalize(viewMatrix[1].xyz), uGrassSoft * 0.9));')   // Softness: blades lit as if facing up
          .replace('#include <opaque_fragment>', SHADE_FRAG + '#include <opaque_fragment>');
        if (paintedStrokes) {
          Object.assign(sh.uniforms, CLOUD_SHADOW, VALLEY_TREE_SHADE, { uDuskTipLight: duskTipLight, uSunDirW: sunDirW });
          sh.fragmentShader = CLOUD_SHADOW_GLSL + VALLEY_TREE_SHADE_GLSL + SAV2_SWATHE_GLSL + 'uniform float uDuskTipLight;\nvarying float vSwathe, vSunSide, vMelt;\n' + sh.fragmentShader
            .replace('#include <opaque_fragment>', DUSK_TIP_GLSL + '#include <opaque_fragment>');
          sh.vertexShader = SAV2_SWATHE_GLSL + 'uniform vec3 uSunDirW;\nvarying float vSwathe, vSunSide, vMelt;\n' + sh.vertexShader
            .replace('vec3 transformed = bladePos;', SWATHE_VERT + 'vec3 transformed = bladePos;');
        }
        if (mat.userData.tuft) {
          if (PAINTED_SAVANNA) {
            sh.fragmentShader = 'varying float vComb, vWeed;\n' + sh.fragmentShader.replace('gusts show as lighter waves', 'gusts show as lighter waves\n' + PAINTED_BLADE_GLSL);
            sh.vertexShader = 'varying float vComb, vWeed;\n' + sh.vertexShader.replace('// tuft paint', PAINTED_RANDOM_GLSL.slice(PAINTED_VERTEX_TARGET.length));
          }
          return;
        }
        sh.uniforms.uPush = pushPoints;
        if (PAINTED_SAVANNA) {
          sh.fragmentShader = 'varying float vComb, vWeed;\n' + sh.fragmentShader.replace('gusts show as lighter waves', 'gusts show as lighter waves\n' + PAINTED_BLADE_GLSL);
          sh.vertexShader = `uniform vec4 uPush[${PUSH_N}];
varying float vComb, vWeed;
` + sh.vertexShader
              .replace(PAINTED_VERTEX_TARGET, PAINTED_RANDOM_GLSL)   // owner 2026-11-16 "grass is too identical" / "original grass sandbox is random and better": each blade its own random turn and sway again (the camera-facing PAINTED_VERTEX_GLSL is kept below, unused)
              .replace('vec3 transformed = bladePos;', PUSH_GLSL + 'vec3 transformed = bladePos;');
        } else {
          sh.vertexShader = `uniform vec4 uPush[${PUSH_N}];
` + sh.vertexShader.replace('vec3 transformed = bladePos;', PUSH_GLSL + 'vec3 transformed = bladePos;');
        }
      };
      mat.customProgramCacheKey = () => mat.userData.tuft ? 'savanna-tuft-cards' : PAINTED_SAVANNA ? 'savanna-grass-push-v2-painted' : 'savanna-grass-push-1';
      mat.needsUpdate = true;
    });
  }
  patch();
  function rebuildBlades() {
    grass.setDensity(S.density, currentQuality());
    patch();
  }
  const trail = [];   // {x, z, r, t}
  const last = new Map();   // mover id -> where its trail last dropped a point
  function movers(camera, elapsed) {
    const L = getLand(), list = [];
    const above = camera.position.y - L.height(camera.position.x, camera.position.z);
    if (above < 10) list.push({ id: 'camera', x: camera.position.x, z: camera.position.z, r: 1.2 + above * 0.35 });
    const extra = globalThis.__grassMovers;
    let si = 0;
    if (Array.isArray(extra)) for (const e of extra) {
      list.push({ id: e.id || e, x: e.x, z: e.z, r: e.r || 1.2 });
      // animals also cast the cheap shadow (half the body length, along the way it faces)
      if (si < SHADE_N && e.len) shade.value[si++].set(e.x, e.z, e.len * 0.5, e.yaw || 0);
    }
    for (; si < SHADE_N; si++) shade.value[si].z = 0;
    for (const mv of list) {   // each mover drops a trail point every TRAIL_STEP metres
      const q = last.get(mv.id);
      if (!q || Math.hypot(mv.x - q.x, mv.z - q.z) > TRAIL_STEP * Math.max(1, mv.r)) { trail.push({ x: mv.x, z: mv.z, r: mv.r, t: elapsed }); last.set(mv.id, { x: mv.x, z: mv.z }); }
    }
    if (last.size > 64) last.clear();
    while (trail.length && (elapsed - trail[0].t > TRAIL_LIFE || trail.length > PUSH_N - list.length)) trail.shift();
    let i = 0;
    for (const mv of list) { if (i >= PUSH_N) break; push.value[i++].set(mv.x, mv.z, mv.r, 1); }
    for (const p of trail) { if (i >= PUSH_N) break; const k = 1 - (elapsed - p.t) / TRAIL_LIFE; push.value[i++].set(p.x, p.z, p.r, k * k * 0.9); }
    for (; i < PUSH_N; i++) push.value[i].w = 0;
  }
  return {
    ...grass,
    update(camera, dt, elapsed) {
      // the time of day changed: take that time's own grass settings (only what differs is redone)
      const ph = Math.max(0, Math.min(2, Math.round(PAINTED_SURFACE_PHASE.value || 0)));
      if (ph !== phaseNow) {
        phaseNow = ph;
        const before = { ...S };
        Object.assign(S, SETS[ph] || SETS[0], { quality: before.quality });
        const differs = (k) => before[k] !== S[k];
        if (['density', ...REBUILD_KEYS].some(differs)) rebuildBlades();
        if (differs('clumps')) grass.refresh();
        apply();
        this.onPhase?.(ph);
      }
      movers(camera, elapsed);
      if (paintedStrokes) {
        followSun();
        // Savanna 2 cloud shadows: cooler, a little violet and about 30 % darker (savanna-lighting.js SAV2_CLOUD); the
        // shared island tint (cloud-shadow.js) is set again by the land setup, so it is set here each frame
        CLOUD_SHADOW.uCloudTint.value = sav2CloudTint;
        // fade out as the sun gets low (sun height 0.22 .. 0.12) instead of switching off at once (Opus 2026-11-22;
        // procedural-clouds.js keeps drawing them down to 0.1 on Savanna 2, minSunY set in main.js); gone by the dusk sun
        // (6.5 degrees = 0.113), as before
        CLOUD_SHADOW.uCloudK.value = 0.42 * SAV2_CLOUD.strength * THREE.MathUtils.smoothstep(sunDirW.value.y, 0.12, 0.22);
      }
      grass.update(camera, dt, sceneMode ? elapsed * 0.45 : elapsed);
      for (let i = 0; i < 3; i++) if (typeHidden[i]) { const m = grass.getRingMaterial(i); if (m && m.visible) m.visible = false; }
    },
    setDuskTipLight(strength) { duskTipLight.value = strength; },
    getTuftDistance,
    setTuftDistance(value) {
      tuftReach = clampTuftDistance(value);
      if (useTufts && !sceneMode) {
        const { far } = currentQuality();
        grass.setTuftReach(far.r, far.fadeFrom);
      }
    },
    setSceneMode(active) {
      const next = Boolean(active) && getLand().mode === 'island-savanna2';
      if (sceneMode === next) return;
      sceneMode = next;
      rebuildBlades();
    },
    setExploringGrass(profile) {
      const next = profile === 'tufts' && getLand().mode === 'island-savanna2';
      if (useTufts === next) return;
      useTufts = next;
      if (!sceneMode) rebuildBlades();
    },
    withSceneBackdrop(camera, elapsed, draw, enabled) {
      if (!sceneMode || camera.position.y >= 260) return draw();
      // A dense layer under the live blades fills the foreground and rises toward the middle distance.
      const nearReach = (SCENE_GRASS[S.quality] || SCENE_GRASS.medium).near.r;
      const captureGroup = grass.prepareBackdrop(normalQuality(), nearReach * 0.36, nearReach, 0.76);
      patch(captureGroup, stillPush);
      return grass.withBackdrop(camera, elapsed * 0.45, enabled, draw);
    },
    withSceneForeground(draw) {
      const wide = sceneMode && grass.getRingMaterial(1);
      if (!wide?.visible) return draw();
      wide.visible = false;
      try { return draw(); }
      finally { wide.visible = true; }
    },
    settings: S,
    effective,
    // Tall grass panel "Show" row: hide a grass type (0 blades, 1 tufts, 2 far tufts) to see what the others do; kept
    // through blade rebuilds by update() above, not saved
    setTypeShown(i, on) { typeHidden[i] = !on; const m = grass.getRingMaterial(i); if (m) m.visible = !!on; },
    onTuftDistance: null,   // main.js keeps its own "Tuft distance" menu row and saved value in step through this
    // key changed: live uniforms at once; quality / density / reach / tufts rebuild the blades; clumps redo the grass map
    set(key, v) {
      if (key === 'tuftReach') { this.setTuftDistance(v); this.onTuftDistance?.(getTuftDistance()); return; }
      S[key] = v;
      if (!SETS[phaseNow]) SETS[phaseNow] = { ...S };
      SETS[phaseNow][key] = v;
      if (key === 'quality') SETS.forEach((set, i) => { if (set) { set.quality = v; saveSet(i); } });   // Detail is one setting for all three times
      saveSet(phaseNow);
      if (key === 'quality' || key === 'density' || REBUILD_KEYS.includes(key)) rebuildBlades();
      else if (key === 'clumps') grass.refresh();
      else apply();
    },
    // Reset: Day goes back to the built-in values; Sunset or Night goes back to following Day
    reset() {
      if (phaseNow === 0) { Object.assign(S, TALL_DEFAULTS, { quality: phone ? 'low' : 'medium' }); SETS[0] = { ...S }; try { localStorage.removeItem(SAVE); } catch (e) {} }
      else { SETS[phaseNow] = null; saveSet(phaseNow); Object.assign(S, SETS[0]); }
      apply(); rebuildBlades(); grass.refresh();
    },
    // which time's set is showing: 0 day, 1 sunset, 2 night; own = that time has its own set (not following Day)
    phaseInfo: () => ({ phase: phaseNow, name: PHASE_NAMES[phaseNow], own: phaseNow === 0 || !!SETS[phaseNow] }),
    onPhase: null,   // the panel listens: the time of day changed, show that set's values
    // the settings showing now become the settings of all three times
    useForAllTimes() { for (const i of [0, 1, 2]) { SETS[i] = { ...S }; saveSet(i); } },
  };
}
