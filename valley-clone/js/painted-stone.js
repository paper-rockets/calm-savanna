// Irregular paving cells at a readable physical scale, used by live ground and its export bake.
export const PAINTED_STONE_GLSL = `
vec3 vgPaintStone(vec2 wp) {
  vec2 p=wp/0.72, cell=floor(p), f=fract(p);
  float first=10.0,second=10.0; vec2 chosen=vec2(0.0);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
    vec2 c=cell+vec2(float(i),float(j));
    vec2 jitter=fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453);
    vec2 q=vec2(float(i),float(j))+0.5+(jitter-0.5)*0.48-f;
    float d=dot(q,q);
    if(d<first) { second=first;first=d;chosen=c; } else second=min(second,d);
  }
  float noise=fract(sin(dot(chosen,vec2(41.3,79.7)))*43758.5453);
  float gap=second-first,aa=max(fwidth(gap),0.006);
  float mortar=1.0-smoothstep(0.035-aa,0.035+aa,gap);
  vec3 stone=mix(vec3(0.42,0.34,0.25),vec3(0.66,0.55,0.40),noise);
  return mix(stone,vec3(0.29,0.27,0.23),mortar*0.58);
}
`;
