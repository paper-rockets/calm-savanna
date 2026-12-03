import { PAINTED_DAY } from '../painted-bounce.js';
import { BEACH_SAND } from './coastal-colours.js';
export const COAST_PAINT_UNIFORMS={uCoastDay:PAINTED_DAY,uCoastSand:{value:BEACH_SAND}};
export const COAST_PAINT_GLSL=`
uniform float uCoastDay;
uniform vec3 uCoastSand;
// Plain shared stone finish. The rejected gray speckle is removed everywhere
// this paint is used: ground, cliff clusters, inland boulders and water rocks.
vec3 vgCoastPaint(vec3 p){
 return vec3(.51);
}
vec3 vgCoastLight(vec3 lit,vec3 base,float weight){
 vec3 lum=vec3(.2126,.7152,.0722);
 float level=dot(lit,lum)/max(dot(base,lum),.01);
 float day=smoothstep(.25,.8,level);
 float soft=mix(level,clamp(1.+(level-1.)*.22,.72,1.24),day);
 vec3 tint=clamp(lit/max(base*max(level,.01),vec3(.01)),vec3(.86),vec3(1.12));
 float daylight=smoothstep(.05,.35,uCoastDay);
 return mix(lit,base*soft*mix(vec3(1.),tint,.35),clamp(weight,0.,1.)*daylight);
}
`;
