// How far real trees are drawn, by flying height: low down the whole land keeps its trees (as before);
// the higher the camera, the sooner trees shrink away into the painted forest ground (aerial-look.js crowns).
// Shrinking happens in the tree shaders (each tree sinks to its own base, no hard ring); tree-tiles.js also
// hides whole 1 km tiles past the end, so far-away trees cost nothing.
export const TREE_FAR = { value: new Float32Array([1e6, 2e6]) };   // horizontal metres: [fade starts, gone]

// fade end: 1700 m up to 150 m above the ground (past the 1.5 km land edge = no change), 1000 m at 500 m up,
// never under 650 m. ?treefar=0 in the address = the old look (trees to the edge of the land at every height).
const OFF = typeof location !== 'undefined' && /[?&]treefar=0/.test(location.search);
export function setTreeFar(agl) {
  const end = OFF ? 1e6 : Math.min(1700, Math.max(650, 1700 - 2 * (agl - 150)));
  TREE_FAR.value[0] = end * 0.65; TREE_FAR.value[1] = end;
  return end;
}

const FADE_GLSL = `
#ifdef USE_INSTANCING
{ vec3 vgTreeAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  transformed *= 1.0 - smoothstep(uTreeFar.x, uTreeFar.y, length(vgTreeAt.xz - cameraPosition.xz)); }
#endif`;

// adds the shrink to a tree material (or a list of them) once, on top of its own shader changes
export function farFade(mat) {
  for (const m of Array.isArray(mat) ? mat : [mat]) {
    if (!m || m.userData.treeFarFade) continue;
    m.userData.treeFarFade = true;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uTreeFar = TREE_FAR;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uTreeFar;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>' + FADE_GLSL);
    };
    m.customProgramCacheKey = function () { return key.call(this) + '-treefar1'; };
  }
  return mat;
}
