// Ground look settings (World editor > Atmosphere tab > Painted ground), as Trees Terrains' "Painted Grass & Biome Colors":
// grass picture, its size and strength, cliff rock on/off, size, strength and steepness, surface depth (relief) strengths,
// and one ground colour set (brightness, colour variation, tint). Shared by the near ground (ground-material.js)
// and the far land (horizon-terrain.js), so a colour change never leaves a line where the two meet.
// Every default is "no change": the ground looks exactly as before until a slider moves.
import * as THREE from 'three';
import { LAYER, TINT_MEAN } from '../toon.js';

export const GROUND_LOOK = {
  uLg: { value: LAYER.wildgrass },                      // grass picture (a layer of the ground picture stack)
  uTintG: { value: TINT_MEAN.value[LAYER.wildgrass] },  // that picture's mean colour (keeps the grain neutral)
  uGlTex: { value: 1 }, uGlScale: { value: 1 }, uGlStrength: { value: 1 },
  uGlRock: { value: 1 }, uGlRockScale: { value: 1 }, uGlRockStr: { value: 1 }, uGlSlope: { value: 0 },
  uGlRelief: { value: 1 }, uGlGrassN: { value: 1 }, uGlRockN: { value: 1 },
  uGlBright: { value: 1 }, uGlVar: { value: 1 }, uGlTint: { value: new THREE.Color(1, 1, 1) }
};

// grass pictures the editor may pick: the green / dry ground layers of the picture stack
export const GRASS_PICTURES = { 'Wild grass (default)': 'wildgrass', 'Lawn grass': 'grass', 'Dry grass': 'drygrass', 'Forest floor': 'forest', 'Fallen leaves': 'leaf', 'Dirt': 'dirt' };
export function setGrassPicture(name) {
  const L = LAYER[name] ?? LAYER.wildgrass;
  GROUND_LOOK.uLg.value = L; GROUND_LOOK.uTintG.value = TINT_MEAN.value[L];
}

// brightness x tint, then colour variation: above 1 adds broad light / dark patches, below 1 calms the colours (less saturation)
export const GROUND_LOOK_GLSL = `
uniform float uGlBright, uGlVar;
uniform vec3 uGlTint;
float vgGlNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(i.xy, i.xy + 1.0);
  vec4 d = vec4(dot(h.xy, vec2(127.1, 311.7)), dot(h.zy, vec2(127.1, 311.7)), dot(h.xw, vec2(127.1, 311.7)), dot(h.zw, vec2(127.1, 311.7)));
  vec4 r = fract(sin(d) * 43758.5453);
  return mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y);
}
vec3 vgGroundLook(vec3 c, vec2 xz){
  c *= uGlBright * uGlTint;
  if (uGlVar > 1.001) c *= 1.0 + (uGlVar - 1.0) * .22 * (vgGlNoise(xz / 90.0) + vgGlNoise(xz / 31.0 + 5.3) * .6 - .8);
  else if (uGlVar < .999) c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, .45 + .55 * uGlVar);
  return max(c, vec3(0.0));
}
`;
