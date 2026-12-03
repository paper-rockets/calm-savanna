// One shared material for all solid parts of an Optimized house.
// Every source material (stone, wood, plaster, tile, metal, glass ...) keeps its
// own settings; they travel as one small number per vertex ("bucketId") that
// picks a row of settings, and the six paint textures sit in one layered
// texture. The picture stays the same, but a house needs one draw, not twelve.
import * as THREE from 'three';

const caches = new WeakMap();
const PALETTE = new Set(['stone', 'wood', 'plaster', 'render', 'tile', 'slate']);
export const MERGED_BUCKETS = ['solid', 'plaster', 'render', 'stone', 'wood', 'tile', 'slate', 'cloth', 'metal', 'glass', 'glassLit', 'ground', 'leaf', 'flower'];
export const TWO_SIDED = new Set(['cloth', 'leaf', 'flower']);
const RELIEF_STRENGTH = .8;

function layered(maps) {
  const size = maps[0].image.width, data = new Uint8Array(size * size * 4 * maps.length);
  maps.forEach((map, layer) => {
    const pixels = map.image.getContext('2d').getImageData(0, 0, size, size).data, row = size * 4;
    // Canvas textures are stored upside down by Three.js; keep the same texel layout.
    for (let y = 0; y < size; y++) data.set(pixels.subarray((size - 1 - y) * row, (size - y) * row), layer * size * row + y * row);
  });
  const texture = new THREE.DataArrayTexture(data, size, size, maps.length);
  texture.format = THREE.RGBAFormat; texture.type = THREE.UnsignedByteType; texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true; texture.anisotropy = 8; texture.name = 'procedural-pigment-layers'; texture.needsUpdate = true;
  return texture;
}

// Row number for a source material; relief rows use the shared six-face block relief.
export function bucketRow(merged, bucket, relief = false) {
  const index = merged.userData.rows.get(bucket) ?? merged.userData.rows.get('solid');
  return index * 2 + (relief && merged.userData.reliefBuckets.has(bucket) ? 1 : 0);
}
export const usesPalette = bucket => PALETTE.has(bucket);

export function mergedMaterial(materials, reliefTexture) {
  if (caches.has(materials)) return caches.get(materials);
  const maps = [], rows = new Map(), A = [], B = [];
  for (const bucket of MERGED_BUCKETS) {
    const source = materials[bucket] || materials.solid, u = source.userData?.storyUniforms, map = source.userData?.proceduralTexture;
    let layer = -1;
    if (u && map?.image?.getContext) { layer = maps.indexOf(map); if (layer < 0) layer = maps.push(map) - 1; }
    rows.set(bucket, A.length);
    A.push(new THREE.Vector4(layer, u ? u.storyScale.value : 1, u && layer >= 0 ? u.storyAmount.value : 0, u ? u.storyWarmth.value : 0));
    B.push(new THREE.Vector4(u && layer >= 0 ? u.storyPatch.value : 0, source.roughness ?? 1, source.metalness ?? 0, source.emissiveIntensity && source.emissive?.getHex() ? 1 : 0));
  }
  const lit = materials.glassLit, emissive = lit?.emissive ? lit.emissive.clone().multiplyScalar(lit.emissiveIntensity) : new THREE.Color(0, 0, 0);
  const toon = { value: materials.stone?.userData?.storyUniforms?.storyToon.value || 0 };
  const palette = materials.stone?.userData?.paletteUniforms || { storyPalette: { value: Array.from({ length: 7 }, () => new THREE.Vector3()) }, storyPaletteEnabled: { value: Array(7).fill(0) } };
  const uniforms = { storyPigments: { value: maps.length ? layered(maps) : null }, storyToon: toon, storyEmissive: { value: emissive }, storyA: { value: A }, storyB: { value: B }, ...palette };
  const material = new THREE.MeshStandardMaterial({ name: 'storybook-merged', color: '#ffffff', vertexColors: true, roughness: 1, metalness: 0, normalMap: reliefTexture, normalScale: new THREE.Vector2(1, 1) });
  material.userData = { rows, reliefBuckets: new Set(['stone', 'plaster', 'render', 'ground', 'solid', 'metal']), storyUniforms: { storyToon: toon }, pigments: uniforms.storyPigments.value };
  const count = A.length;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float bucketId; attribute float surfaceId;
      uniform vec4 storyA[${count}]; uniform vec4 storyB[${count}];
      varying vec3 vStoryPosition; varying vec3 vStoryNormal; varying vec4 vStoryA; varying vec4 vStoryB; varying float vStoryRelief; varying float vSurfaceId;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      int storyRow = int(floor(bucketId * 0.5 + 0.01));
      vStoryA = storyA[storyRow]; vStoryB = storyB[storyRow]; vStoryRelief = bucketId - float(storyRow) * 2.0; vSurfaceId = surfaceId;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vStoryPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vStoryNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vStoryPosition; varying vec3 vStoryNormal; varying vec4 vStoryA; varying vec4 vStoryB; varying float vStoryRelief; varying float vSurfaceId;
      uniform highp sampler2DArray storyPigments; uniform float storyToon; uniform vec3 storyEmissive;
      uniform vec3 storyPalette[7]; uniform float storyPaletteEnabled[7];
      vec3 storySurface(vec3 p, vec3 n) {
        vec3 w = pow(abs(n), vec3(5.0));
        w /= max(w.x + w.y + w.z, 0.0001);
        float layer = max(0.0, floor(vStoryA.x + 0.5));
        vec3 sx = texture(storyPigments, vec3(p.zy * vStoryA.y, layer)).rgb;
        vec3 sy = texture(storyPigments, vec3(p.xz * vStoryA.y, layer)).rgb;
        vec3 sz = texture(storyPigments, vec3(p.xy * vStoryA.y, layer)).rgb;
        return sx * w.x + sy * w.y + sz * w.z;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      int category = int(floor(vSurfaceId + 0.5));
      if (category > 0 && category < 7 && storyPaletteEnabled[category] > 0.5) {
        vec3 base = diffuseColor.rgb;
        float luminance = dot(base, vec3(0.2126, 0.7152, 0.0722));
        float reference = category == 1 ? 0.49 : category == 2 ? 0.58 : category == 3 ? 0.22 : category == 4 ? 0.19 : category == 5 ? 0.76 : 0.28;
        vec3 pigmentColour = storyPalette[category] * clamp(luminance / reference, 0.28, 1.8);
        diffuseColor.rgb = max(vec3(0.0), pigmentColour + (base - vec3(luminance)) * 0.10);
      }
      float storyAmount = vStoryA.z, storyWarmth = vStoryA.w, storyPatch = vStoryB.x;
      vec3 pigment = storySurface(vStoryPosition, normalize(vStoryNormal));
      float wash = (pigment.r - 0.5) * storyAmount;
      float stroke = (pigment.g - 0.5) * storyAmount * 0.32;
      float aggregate = (pigment.b - 0.5) * storyAmount * 0.12;
      diffuseColor.rgb *= 1.0 + wash + stroke + aggregate;
      diffuseColor.rgb *= vec3(1.0 + wash * storyWarmth, 1.0, 1.0 - wash * storyWarmth * 1.6);
      float limeChip = smoothstep(0.574, 0.616, pigment.g);
      float underwash = smoothstep(0.51, 0.67, pigment.r) * 0.12;
      vec3 agedUndercoat = diffuseColor.rgb * vec3(0.83, 0.69, 0.48);
      diffuseColor.rgb = mix(diffuseColor.rgb, agedUndercoat, (limeChip * 0.83 + underwash) * storyPatch);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStoryB.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStoryB.z;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += storyEmissive * vStoryB.w;')
      .replace('#include <normal_fragment_maps>', `vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
      mapN.xy *= normalScale * (vStoryRelief * ${RELIEF_STRENGTH.toFixed(2)});
      normal = normalize( tbn * mapN );`)
      .replace('#include <opaque_fragment>', `
      float storyLuminance = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      float storyBand = (floor(storyLuminance * 6.0) + 0.5) / 6.0;
      float storyRatio = clamp(storyBand / max(storyLuminance, 0.09), 0.82, 1.13);
      outgoingLight *= mix(1.0, storyRatio, storyToon * step(-0.5, vStoryA.x));
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'storybook-merged-v1-' + count;
  caches.set(materials, material);
  return material;
}
// Shadow pass for the shared mesh: glass panes cast no shadow, exactly as before the merge.
const shadowCaches = new WeakMap();
export function mergedShadowMaterial(materials, reliefTexture) {
  if (shadowCaches.has(materials)) return shadowCaches.get(materials);
  const merged = mergedMaterial(materials, reliefTexture), glass = merged.userData.rows.get('glass'), lit = merged.userData.rows.get('glassLit');
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float bucketId;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      float storyRow = floor(bucketId * 0.5 + 0.01);
      if (abs(storyRow - ${glass}.0) < 0.5 || abs(storyRow - ${lit}.0) < 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`);
  };
  material.customProgramCacheKey = () => 'storybook-merged-shadow-v1';
  shadowCaches.set(materials, material);
  return material;
}
export function setMergedStyle(materials, style = 'painted') {
  const material = caches.get(materials); if (material) material.userData.storyUniforms.storyToon.value = style === 'toon' ? 0.72 : 0;
}
