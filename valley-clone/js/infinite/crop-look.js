// Crop fields seen from the air (owner 2026-11-10: fields were flat colour blocks).
// On by default since 2026-11-10 (owner); ?crops=old shows the old fields. Along each field's own row direction (aField, landuse.js) three things a real field shows from a plane:
// tractor tramlines (a pair of thin dark lines every 18 m), drill strips 6 m wide in slightly different shades, and
// broad patches of uneven growth. The 1.7 m crop rows (ground-material.js) still take over close up.
// There are no crop photos in E:\Z Tools\PBR, so this is painted in the shader, not taken from a picture.
export const CROPS_NEW = { value: new URLSearchParams(location.search).get('crops') === 'old' ? 0 : 1 };
export const CROP_UNIFORMS = { uCropsNew: CROPS_NEW };
export const CROP_GLSL = `
uniform float uCropsNew;
float vgCropHash(float n) { return fract(sin(n * 91.345) * 47453.21); }
// c = colour, xz = world, f = aField (cos 2a, sin 2a, rows), n = a smooth noise (0..1), dist = to the camera
vec3 vgCropLook(vec3 c, vec2 xz, vec3 f, float dist, float growth) {
  float rows = abs(f.z);
  float k = smoothstep(.04, .2, rows) * (1.0 - smoothstep(1400.0, 2600.0, dist));
  if (k < .001) return c;
  vec3 c0 = c;
  float th = 0.5 * atan(f.y, f.x);
  vec2 across = vec2(-sin(th), cos(th));
  float u = dot(xz, across);
  // drill strips: each 6 m pass a little lighter or darker
  float strip = vgCropHash(floor(u / 6.0) + 17.0) - .5;
  float stripAA = 1.0 - smoothstep(.6, 1.6, fwidth(u / 6.0));
  c *= 1.0 + strip * .16 * stripAA;
  // tramlines: two thin wheel lines 1.8 m apart, every 18 m
  float t = abs(fract(u / 18.0) - .5) * 18.0;                 // metres from the middle of the tramline pair
  float w = max(.22, fwidth(u) * .8);
  float line = (1.0 - smoothstep(w * .5, w, abs(t - .9)));
  float lineAA = 1.0 - smoothstep(.35, 1.0, fwidth(u) / .55);   // gone once a line is thinner than about half a pixel
  c *= 1.0 - line * .32 * lineAA * smoothstep(.15, .35, rows);
  // uneven growth: broad lighter and darker patches across the field
  c *= 1.0 + (growth - .5) * .22;
  return mix(c0, c, k);
}
`;
