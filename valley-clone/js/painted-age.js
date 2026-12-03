// Lived-in, imperfect buildings (Painted look), as general rules for every building and prop on the toon material:
//  - AGE_WARP_GLSL (vertex): a gentle bend over all shapes, so walls lean a little and ridges sag.
//    It depends only on world position, so pieces that touch move together and never open gaps.
//  - AGE_SURFACE_GLSL (fragment): plaster worn off in patches (stone blocks underneath, darker painted rim,
//    yellowed stains), faded patches on boards, soot/damp on brick and stone, moss + uneven fading on roofs.
// No extra geometry, draw calls or textures.

const NOISE = `
float vgAgeHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vgAgeNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vgAgeHash(i), vgAgeHash(i + vec3(1,0,0)), f.x), mix(vgAgeHash(i + vec3(0,1,0)), vgAgeHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vgAgeHash(i + vec3(0,0,1)), vgAgeHash(i + vec3(1,0,1)), f.x), mix(vgAgeHash(i + vec3(0,1,1)), vgAgeHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float vgAgeFbm(vec3 x) { return vgAgeNoise(x) * 0.55 + vgAgeNoise(x * 2.1 + 7.3) * 0.3 + vgAgeNoise(x * 4.3 + 1.7) * 0.15; }
`;

export const AGE_WARP_GLSL = NOISE + `
vec3 vgAgeWarp(vec3 wp) {
  // long, slow waves: a 7-9 m house leans by a hand's width at the top; short waves make lines hand-drawn
  vec3 q = wp * vec3(1.0 / 15.0, 1.0 / 11.0, 1.0 / 15.0);
  vec3 o = vec3(vgAgeNoise(q) - 0.5, 0.0, vgAgeNoise(q + 31.7) - 0.5) * 0.55;
  o.y = (vgAgeNoise(wp / 6.5 + 11.3) - 0.5) * 0.22;                 // sagging ridges and eaves
  o += (vec3(vgAgeNoise(wp / 2.6 + 3.1), vgAgeNoise(wp / 2.6 + 9.4), vgAgeNoise(wp / 2.6 + 5.9)) - 0.5) * 0.06;
  return o;
}`;

export const AGE_FRAG_FUNCS_GLSL = NOISE;

export const AGE_SURFACE_GLSL = `
{
  vec3 vgN = normalize(vWNrm);
  float vgUpright = 1.0 - smoothstep(0.3, 0.55, abs(vgN.y));
  float vgNear = 1.0 - smoothstep(120.0, 380.0, length(vViewPosition));
  vec2 vgQ = vec2(abs(vgN.x) > abs(vgN.z) ? vWPos.z : vWPos.x, vWPos.y);
  if (vgUpright > 0.01 && id == 4) {
    // plaster worn off in patches: stone blocks underneath, a darker painted rim, yellowed stains
    float n = vgAgeFbm(vec3(vgQ / 1.7, vWPos.x * 0.13 - vWPos.z * 0.11)) + (vgAgeNoise(vec3(vgQ * 3.1, 2.0)) - 0.5) * 0.16;
    float hole = smoothstep(0.70, 0.74, n) * 0.7;          // few, soft patches: the plaster picture has its own worn spots
    float rim = smoothstep(0.65, 0.70, n) * (1.0 - hole);
    // bare stone under the plaster: soft irregular colour, never a regular block grid
    float dice = vgAgeFbm(vec3(vgQ / 0.55, 9.0));
    vec3 stone = mix(pow(vec3(0.60, 0.53, 0.43), vec3(2.2)), pow(vec3(0.70, 0.64, 0.52), vec3(2.2)), dice);
    float stain = smoothstep(0.45, 0.75, vgAgeFbm(vec3(vgQ / 3.6, 4.0)));
    vec3 c = diffuseColor.rgb * mix(vec3(1.0), vec3(0.93, 0.86, 0.68), stain * 0.55);
    c *= 1.0 - rim * 0.28;
    c = mix(c, stone, hole);
    diffuseColor.rgb = mix(diffuseColor.rgb, c, vgUpright * mix(0.55, 1.0, vgNear));
    vgReliefStrength *= 1.0 - hole * 0.5;
  } else if (vgUpright > 0.01 && id == 3) {
    // boards: paint faded and worn in streaky patches
    float n = vgAgeFbm(vec3(vgQ.x / 1.4, vgQ.y / 3.2, 1.5));
    float fade = smoothstep(0.5, 0.72, n);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3333))) * 1.25, 0.6), fade * 0.6 * vgUpright);
  } else if (vgUpright > 0.01 && (id == 1 || id == 2)) {
    // brick and stone: soot and damp patches, a hint of green in the dampest
    float n = vgAgeFbm(vec3(vgQ / 2.4, 7.0));
    float damp = smoothstep(0.55, 0.78, n);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.78, 0.66), damp * 0.7 * vgUpright);
  }
  // roofs: moss in ragged patches (more on the north side) and tiles faded unevenly
  bool vgRoofId = (id == 1 || id == 2 || id == 3 || id == 5);
  float vgSlope = smoothstep(0.25, 0.45, vgN.y) * (1.0 - smoothstep(0.96, 0.995, vgN.y));
  if (vgRoofId && vgSlope > 0.01) {
    vec3 rp = vWPos;
    float fadeN = vgAgeFbm(rp / 1.3 + 2.0);
    vec3 c = diffuseColor.rgb * (0.86 + 0.28 * fadeN);
    c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), smoothstep(0.55, 0.8, fadeN) * 0.3);
    float north = clamp(-vgN.z * 1.5, 0.0, 1.0);
    // no moss (it read as mold): only the uneven fading above; the roof pictures carry their own wear
    diffuseColor.rgb = mix(diffuseColor.rgb, c, vgSlope);
  }
}
`;
