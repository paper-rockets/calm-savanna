// Upright walls use the painted wall pictures directly (not a code-drawn block grid, which read as cinder blocks):
// stone id 1 = fieldstone picture, brick id 2 = brick picture, plaster id 4 = worn plaster picture.
// The house's own colour is kept (picture light/dark and stains tint it), and the picture's own colour is mixed in.
export const PAINTED_MASONRY_GLSL = `
{
  vec3 vgWN = normalize(vWNrm);
  // glass, doors and dark trim keep their own colour: only wall-coloured surfaces take the picture
  float vgBaseL = dot(vgBase, vec3(0.2126, 0.7152, 0.0722));
  float vgIsWall = smoothstep(0.03, 0.09, vgBaseL) * (1.0 - smoothstep(0.0, 0.05, vgBase.b - max(vgBase.r, vgBase.g)));
  if((id==1 || id==2 || id==4) && abs(vgWN.y)<0.3 && vgIsWall > 0.01) {
    vec2 wall=abs(vgWN.x)>abs(vgWN.z)?vWPos.zy:vWPos.xy;
    float sc = id==1 ? 1.9 : id==2 ? 1.5 : 2.6;            // metres per picture (stones about 0.6 m, bricks about 0.26 m)
    float k  = id==1 ? 0.55 : id==2 ? 0.5 : 0.4;           // how much of the picture's own colour shows
    vec4 wt = texture(uDetail, vec3(wall / sc, uLayer[id]));
    vec3 pic = pow(wt.rgb, vec3(2.2));
    vec3 rel = clamp(pic / max(uTintMean[id], vec3(0.01)), 0.4, 1.9);
    vec3 painted = mix(vgBase * rel, pic, k);
    float fade = 1.0 - smoothstep(60.0, 260.0, length(vViewPosition));
    diffuseColor.rgb = mix(diffuseColor.rgb, painted, mix(0.7, 1.0, fade) * vgIsWall);
    vgReliefHeight = wt.a;
    vgReliefStrength = (id==1 ? 0.7 : 0.5) * uRelief * fade * vgIsWall;
  }
}
`;
