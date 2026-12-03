// Roofs use the painted roof pictures directly (slate, clay tile, shingle, thatch), laid along the roof slope:
// rows run level, tiles follow the slope. The house's own roof colour is kept in part (picture light/dark and
// stains tint it) and the picture's own colour is mixed in. uRoofL / uRoofS = picture layer / metres per picture.
export const ROOF_TILES_GLSL = `
{
  vec3 vgN=normalize(vWNrm);
  bool roofId=(id==1 || id==2 || id==3 || id==5);
  float roof=roofId?smoothstep(0.2,0.34,vgN.y)*(1.0-smoothstep(0.95,0.985,vgN.y)):0.0;
  if(roof>0.0) {
    vec2 down=normalize(vgN.xz+vec2(1e-5));
    float along=vWPos.y/sqrt(max(0.02,1.0-vgN.y*vgN.y));
    float across=dot(vWPos.xz,vec2(-down.y,down.x));
    vec4 rt=texture(uDetail,vec3(vec2(across,along)/uRoofS[id],uRoofL[id]));
    vec3 pic=pow(rt.rgb,vec3(2.2));
    vec3 rel=clamp(pic/max(uRoofMean[id],vec3(0.01)),0.4,2.0);
    // how much of the picture's own colour: little for saturated roofs (green copper, turf) and for tile/slate, so each
    // house keeps its own roof colour and the village shows a mix of roof colours
    float vgMx=max(vgBase.r,max(vgBase.g,vgBase.b)), vgMn=min(vgBase.r,min(vgBase.g,vgBase.b));
    float vgSat=(vgMx-vgMn)/max(vgMx,1e-3);
    float vgK=id==5?0.45:0.3;
    if(id==1) vgK=mix(0.3,0.08,smoothstep(0.4,0.6,vgSat));
    vec3 painted=mix(vgBase*rel,pic,vgK);
    float fade=1.0-smoothstep(90.0,320.0,length(vViewPosition));
    diffuseColor.rgb=mix(diffuseColor.rgb,painted,roof*mix(0.75,1.0,fade));
    vgReliefHeight=mix(vgReliefHeight,rt.a,roof);
    vgReliefStrength=mix(vgReliefStrength,0.6*uRelief*fade,roof);
  }
}
`;
