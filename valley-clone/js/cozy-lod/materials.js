// Paint for the cozy buildings, shared by every village (never disposed with a village).
// Low / Very Low: v3's own toon building paint (same light, cloud shadows and painted bounce as the rest of the
// world), told where each batched building really stands, and dropping the back of one-sided surfaces.
// Image Low: the baked picture on v3's toon light, brightness matched by eye to Very Low (1.05, work/cozy-image-tone.cjs).
import * as THREE from 'three';
import { makeToon } from '../toon.js';

// Painted roof tiles for Very Low roofs (surface 6 marked 16 in store.js): rows follow the roof's height, each tile gets
// its own shade, with a darker overlap line. Fades to larger patches far away so it never flickers. Costs no triangles.
// From the sandbox (village-build.js TILE_SHADE / TILE_PATTERN); vStoryPosition -> vWPos, vStoryNormal -> vWNrm.
// Speed fallback (plan step 5): the two dark overlap-line rows of the sandbox pattern are left out (they made the PC slower).
const TILE_SHADE = `vec3 storyTileShade(float row, float col, float s) {
        float ri = floor(row / s), ci = floor(col / s + ri * 0.5);
        float h = fract(sin(dot(vec2(ci, ri) + s * 7.13, vec2(12.9898, 78.233))) * 43758.5453), h2 = fract(h * 17.31);
        return vec3(0.74 + 0.42 * h) * vec3(1.0 + (h2 - 0.5) * 0.16, 1.0 - (h2 - 0.5) * 0.04, 1.0 - (h2 - 0.5) * 0.16);
      }
`;
const TILE_PATTERN = `if (storyTiles > 0.5) {
        vec3 tn = normalize(vWNrm); vec2 down = tn.xz; float dl = length(down);
        vec2 along = dl > 0.05 ? vec2(-down.y, down.x) / dl : vec2(1.0, 0.0);
        float row = vWPos.y / 0.2, col = dot(vWPos.xz, along) / 0.3;
        // Far away the tiles become larger patches (2x, 4x, ...), blended, so small tiles never flicker.
        float w = max(fwidth(row), fwidth(col)), lv = clamp(log2(max(w, 1e-4) / 0.3), 0.0, 4.0), l0 = floor(lv);
        vec3 tile = mix(storyTileShade(row, col, exp2(l0)), storyTileShade(row, col, exp2(l0 + 1.0)), lv - l0);
        diffuseColor.rgb *= tile;
      }`;

let shared = null;
export function cozyMaterials(res) {
  if (shared && shared.res === res.detail) return shared;
  const vertex = makeToon(res.detail, res.gradient);
  const base = vertex.onBeforeCompile;
  vertex.side = THREE.DoubleSide;
  vertex.onBeforeCompile = (sh, r) => {
    base(sh, r);
    // world position / normal of a batched building include its own placement
    sh.vertexShader = sh.vertexShader
      .replace('vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;', '#ifdef USE_BATCHING\nvWPos = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif')
      .replace('vWNrm = normalize(mat3(modelMatrix) * objectNormal);', '#ifdef USE_BATCHING\nvWNrm = normalize(mat3(modelMatrix) * mat3(batchingMatrix) * objectNormal);\n#else\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);\n#endif')
      .replace('#include <common>', '#include <common>\nattribute float surfaceSides;\nvarying float vCozySides;\nattribute float surfaceId;\nvarying float vCozySurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCozySides = surfaceSides;\nvCozySurface = surfaceId;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCozySides;\nvarying float vCozySurface;\n' + TILE_SHADE)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (!gl_FrontFacing && vCozySides < 0.5) discard;')
      // after the game's own paint (toon.js) has run
      .replace('diffuseColor.rgb *= vgCloudShade(vWPos.xz);', 'diffuseColor.rgb *= vgCloudShade(vWPos.xz);\n      float storyTiles = step(9.5, vCozySurface);\n      ' + TILE_PATTERN);
  };
  vertex.customProgramCacheKey = () => 'cozy-toon-v3';
  vertex.userData.shared = true;
  vertex.name = 'cozy-vertex';
  shared = { res: res.detail, vertex, images: new Map(), gradient: res.gradient };
  return shared;
}

// one picture material per building family (its atlas)
export function cozyImageMaterial(mats, family, texture) {
  let m = mats.images.get(family);
  if (m) return m;
  m = new THREE.MeshToonMaterial({ map: texture, gradientMap: mats.gradient, color: new THREE.Color(1.05, 1.05, 1.05), side: THREE.DoubleSide });
  m.userData.shared = true;
  m.name = 'cozy-image-' + family;
  mats.images.set(family, m);
  return m;
}
