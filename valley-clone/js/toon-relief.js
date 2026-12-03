// Small bump-map perturbation for the greyscale material textures.
// The existing detail images supply height; this only changes lit normals.
export const RELIEF_NORMAL_GLSL = `
vec3 vgPerturbNormal(vec3 surfPos, vec3 surfNormal, vec2 heightSlope, float faceDirection) {
  vec3 sigmaX = dFdx(surfPos);
  vec3 sigmaY = dFdy(surfPos);
  vec3 r1 = cross(sigmaY, surfNormal);
  vec3 r2 = cross(surfNormal, sigmaX);
  float det = dot(sigmaX, r1) * faceDirection;
  if (abs(det) < 0.00001) return surfNormal;
  vec3 grad = sign(det) * (heightSlope.x * r1 + heightSlope.y * r2);
  return normalize(abs(det) * surfNormal - grad);
}
`;

export const APPLY_RELIEF_GLSL = `
vec2 heightSlope = vec2(dFdx(vgReliefHeight), dFdy(vgReliefHeight));
if (vgReliefStrength > 0.001) {
  normal = vgPerturbNormal(-vViewPosition, normal, heightSlope * vgReliefStrength * 0.045, faceDirection);
}
`;

// Per-pixel pigment variation from the same grayscale tile. Tint pairs are
// multipliers, so each house keeps its existing theme colour underneath.
export const BUILDING_WEATHER_GLSL = `
// Pigment and physical relief have separate sources; dark paint need not be a depression.
float vgPigment = smoothstep(0.455, 0.545, d);
vec3 vgWearDark = vec3(0.62, 0.49, 0.34);
vec3 vgWearLight = vec3(1.06, 0.98, 0.86);
if (id == 1) { vgWearDark = vec3(0.54, 0.42, 0.28); vgWearLight = vec3(1.08, 1.00, 0.88); }
if (id == 2) { vgWearDark = vec3(0.52, 0.34, 0.24); vgWearLight = vec3(1.10, 0.91, 0.76); }
if (id == 3) { vgWearDark = vec3(0.48, 0.31, 0.18); vgWearLight = vec3(1.08, 0.91, 0.69); }
if (id == 4) { vgWearDark = vec3(0.71, 0.61, 0.46); vgWearLight = vec3(1.04, 1.00, 0.92); }
if (id == 5) { vgWearDark = vec3(0.55, 0.38, 0.19); vgWearLight = vec3(1.08, 0.92, 0.63); }
vec3 vgPigmentTint = mix(vgWearDark, vgWearLight, vgPigment);
diffuseColor.rgb *= mix(vec3(1.0), vgPigmentTint, min(1.0, uWeather * st * 0.45));
`;

export const GROUND_WEATHER_GLSL = `
float vgGroundPigment = smoothstep(0.455, 0.545, d);
vec3 vgSoilTint = mix(vec3(0.68, 0.48, 0.29), vec3(1.02, 0.91, 0.70), vgGroundPigment);
float vgGroundWear = min(1.0, uWeather * (0.025 * wb + 0.12 * sp.r + 0.20 * sp.g + 0.10 * sp.b));
diffuseColor.rgb *= mix(vec3(1.0), vgSoilTint, vgGroundWear);
`;

// soft dirt blotches on up-facing roof surfaces (slate/tile/shingle/thatch ids, and flat plaster decks); no geometry
export const ROOF_DIRT_GLSL = `
{
  vec3 vgN = normalize(vWNrm);
  float vgUp = (id == 4) ? smoothstep(0.85, 0.97, vgN.y) : ((id == 1 || id == 2 || id == 3 || id == 5) ? smoothstep(0.22, 0.6, vgN.y) : 0.0);
  if (vgUp > 0.0) {
    vec3 q = vec3(vWPos.x * 0.21 + vWPos.y * 0.13, vWPos.z * 0.21 - vWPos.y * 0.09, 0.0);
    float n1 = dot(texture(uDetail, vec3(q.xy, layer)).rgb, vec3(0.3333));
    float n2 = dot(texture(uDetail, vec3(q.xy * 2.7 + 0.37, layer)).rgb, vec3(0.3333));
    float blot = smoothstep(0.44, 0.58, n1 * 0.7 + n2 * 0.3 + 0.0);
    float moss = smoothstep(0.52, 0.64, n2) * (1.0 - blot);
    vec3 vgSoot = (id == 4) ? vec3(0.80, 0.76, 0.68) : vec3(0.50, 0.45, 0.38);
    diffuseColor.rgb *= mix(vec3(1.0), vgSoot, blot * vgUp * min(1.0, uWeather));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.92, 0.58), moss * vgUp * 0.8 * min(1.0, uWeather));
  }
}
`;
