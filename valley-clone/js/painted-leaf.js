// Broad pigment islands instead of repeating photographic leaf flecks. Preserve snow/autumn hues.
export const PAINTED_LEAF_GLSL = `
vec3 vgPaintLeaves(vec3 base,vec3 wp) {
  float green=step(base.r*1.02,base.g)*step(base.b*1.05,base.g);
  float value=dot(base,vec3(0.2126,0.7152,0.0722));
  // same family as the Painted meadow: teal-green shadows, fresh green, sunny yellow-green lights (no olive)
  float vt=smoothstep(0.06,0.42,value);
  vec3 pigment=mix(mix(vec3(0.022,0.105,0.082),vec3(0.085,0.30,0.08),smoothstep(0.0,0.55,vt)),vec3(0.30,0.48,0.10),smoothstep(0.5,1.0,vt));
  pigment=mix(base,pigment,green*0.86);
  float islands=sin(wp.x*1.15+sin(wp.z*0.94))*sin(wp.y*1.37+sin(wp.z*0.8));
  float paint=0.9+0.13*smoothstep(-0.28,-0.18,islands)+0.1*smoothstep(0.38,0.48,islands);
  return pigment*paint;
}
`;
