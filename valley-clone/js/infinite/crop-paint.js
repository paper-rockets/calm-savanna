// Painted crop pictures on the fields (owner 2026-11-10: Codex made 10 pictures, assets/tex_color/crop_*.jpg).
// Only with ?crops=paint in the address (toon.js CROP_PAINT); without it this adds nothing.
// Which crop a spot is: the ground carries the field's crop colour on its points (landuse.js CROPS, x 0.96-1.04),
// so the nearest crop colour names the picture. Where two fields or a hedge meet, the colour matches nothing well
// and the picture fades out, which gives a soft natural seam. The picture keeps the field's own colour (it only adds
// its light / dark and hue detail around that colour), turned so its rows run along the field's rows (aField).
// Also gentle bumps from the picture's height near the camera. Also used: GROUND_PBR (?ground=pbr) for the grass strength.
import * as THREE from 'three';
import { CROP_PAINT, GROUND_PBR, CROP_PICTURES, LAYER, TINT_MEAN } from '../toon.js';
import { CROPS } from './landuse.js';

// crop (landuse.js) -> picture; crops without their own picture borrow the nearest look
const PICTURE_OF = {
  wheat: 'wheat', millet: 'wheat', barley: 'barley', dates: 'barley', plowed: 'plowed', dryplowed: 'plowed', redplowed: 'plowed',
  pasture: 'pasture', drypasture: 'pasture', orchard: 'pasture', olives: 'pasture', copse: 'pasture', hay: 'hay',
  greens: 'greens', bananas: 'greens', rapeseed: 'rapeseed', sunflower: 'sunflower', lavender: 'lavender', rice: 'rice',
};
const names = Object.keys(CROPS).filter(k => PICTURE_OF[k]);
export const CROP_COUNT = names.length;
const pic = n => CROP_PICTURES.indexOf('crop_' + PICTURE_OF[n]);
export const CROP_PAINT_UNIFORMS = {
  uCropPaint: { value: CROP_PAINT ? 1 : 0 }, uGroundPbr: { value: GROUND_PBR ? 1 : 0 },
  uCrop0: { value: CROP_PAINT ? LAYER[CROP_PICTURES[0]] : 0 },
  // colour in xyz, picture number in w (was a separate float array: 19 more uniform slots; phones have a small limit)
  uCropCol: { value: names.map(n => new THREE.Vector4(...CROPS[n].lin, pic(n))) },
  uCropRows: { value: names.map(n => CROPS[n].rows) },
  // the picture means fill in once the pictures have loaded (same Vector3s, toon.js sets them in place)
  uCropMean: { value: CROP_PICTURES.map(n => CROP_PAINT ? TINT_MEAN.value[LAYER[n]] : new THREE.Vector3(.2, .2, .2)) },
  // metres per picture, in CROP_PICTURES order: rows about 1.5 m; cabbages and sunflowers about 0.6 m apart
  uCropTile: { value: [24, 24, 24, 24, 24, 9, 20, 9, 16, 22] },
};
export const CROP_PAINT_GLSL = `
uniform float uCropPaint, uGroundPbr, uCrop0;
uniform float uCropTile[${CROP_PICTURES.length}];
uniform vec4 uCropCol[${CROP_COUNT}];
uniform float uCropRows[${CROP_COUNT}];
uniform vec3 uCropMean[${CROP_PICTURES.length}];
// x = picture number, y = how sure (1 inside a field, 0 at seams and hedges). v = ground point colour, z = aField.z
// (-(0.001 + rows) inside a field, falling towards the edge): a row crop's picture also fades where z has fallen,
// which keeps it from leaking one ground step (4 m) past the fence.
vec2 vgCropPick(vec3 v, float z){
  float best = 1e9, k = 0.0, rows = 0.0;
  for (int i = 0; i < ${CROP_COUNT}; i++) {
    vec3 p = uCropCol[i].xyz;
    float pp = dot(p, p), s = clamp(dot(v, p) / pp, .9, 1.1);
    vec3 d = v - p * s;
    float e = dot(d, d) / pp;
    if (e < best) { best = e; k = uCropCol[i].w; rows = uCropRows[i]; }
  }
  float inField = rows > .05 ? smoothstep(.55, .9, abs(z) / (rows + .001)) : 1.0;
  return vec2(k, (1.0 - smoothstep(.0008, .003, best)) * inField);
}
// c = colour so far, f = aField (cos 2a, sin 2a, rows), pick = vgCropPick; returns the new colour, h = picture height
vec3 vgCropPaint(vec3 c, vec2 xz, vec3 f, vec2 pick, float dist, out float h){
  h = .5;
  float w = pick.y * (1.0 - smoothstep(1100.0, 2200.0, dist));
  if (w < .001) return c;
  float th = 0.5 * atan(f.y, f.x);
  vec2 across = vec2(-sin(th), cos(th)), along = vec2(cos(th), sin(th));
  int k = int(pick.x + .5);
  vec2 uv = vec2(dot(xz, across), dot(xz, along)) / uCropTile[k];
  vec4 t = texture(uDetail, vec3(uv, uCrop0 + pick.x));
  h = t.a;
  vec3 mean = uCropMean[k];
  vec3 v = clamp(pow(t.rgb, vec3(2.2)) / max(mean, vec3(.01)), vec3(.3), vec3(2.2));
  return mix(c, c * v, w);
}
// ?ground=pbr: the softened photo grass (layer uLg = wildgrass_pbr, dry patches from uLd) as light / dark and hue
// detail on the meadow, AFTER the painted meadow and air detail so it still shows from the plane. Two sizes
// (7 m and 31 m, turned against each other) so no repeat shows; fades out by 1.2 km. g = how much grass is here.
vec3 vgGroundPbr(vec3 c, vec2 xz, float dist, float g, float warm){
  float w = g * (1.0 - smoothstep(500.0, 1200.0, dist));
  if (w < .001) return c;
  mat2 R = mat2(.8, .6, -.6, .8);
  vec3 a = pow(texture(uDetail, vec3(xz / 7.0, uLg)).rgb, vec3(2.2)), b = pow(texture(uDetail, vec3(R * xz / 31.0 + .37, uLg)).rgb, vec3(2.2));
  vec3 m = uTintG;
  if (warm > .005) {
    vec3 d = pow(texture(uDetail, vec3(xz / 7.0, uLd)).rgb, vec3(2.2)) * .5 + pow(texture(uDetail, vec3(R * xz / 31.0 + .37, uLd)).rgb, vec3(2.2)) * .5;
    a = mix(a, d, warm); b = mix(b, d, warm); m = mix(m, uTintD, warm);
  }
  vec3 v = clamp((a * .5 + b * .5) / max(m, vec3(.01)), vec3(.55), vec3(1.6));
  // keep the meadow's own green: only half of the picture's hue, all of its light and dark
  float l = dot(v, vec3(.2126, .7152, .0722));
  v = mix(vec3(l), v, .5);
  return mix(c, c * v, w * .75);
}
`;
