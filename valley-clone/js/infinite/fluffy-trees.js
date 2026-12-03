// Every tree, bush, hedge and small plant in the game = the leaf-card trees from E:\X Clones\fluffytree-sandbox
// (owner 2026-11-11: "remove all trees and bushes in game, replace with these").
// The sandbox code is copied UNCHANGED into js/fluffy/ (MIT, see js/fluffy/LICENSE); this file only joins it to the game:
// loads the sandbox's models and leaf pictures, builds one tree at the sandbox's five detail levels, scaled to the
// height the game asks for, and gives each species the sandbox's own material in the chosen tree style (its own
// light steps, not the game's Shading menu), lit by the game's sun, with the game's per-tree tint, cloud shadows
// and far fade (forests.js adds the fade). Re-copied from the sandbox 2026-11-12 (newer trees, 5 levels, 6 styles).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeTreeSpec, buildTree } from '../fluffy/treegen.js';
import { SPECIES } from '../fluffy/species.js';
import { createTreeMaterials, sharedUniforms, setTreeStyle } from '../fluffy/tree-material.js';
import { loadLeafTextures } from '../fluffy/leaf-textures.js';
import { setModelData } from '../fluffy/model-tree.js';
import { readGlbMesh } from '../fluffy/glb-read.js';
import { setGhibliModels } from '../fluffy/ghibli-models.js';
import { GLB_PINES, addGlbPine } from '../fluffy/glb-pine.js';
import { GLB_PALMS, addGlbPalms } from '../fluffy/glb-palm.js';
import { setModelColours } from '../fluffy/palettes.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';
import { PAINTED_SURFACE_PHASE, TREE_SOFT } from './savanna-lighting.js';

// The tree look is the sandbox's own Style switch, separate from the game's Shading menu (owner 2026-11-12:
// "all 6 shaders, that we can change, independent of game shader"). The sandbox's 7th look (Character toon) is left out.
// Settings > Tree style picks one; saved in this browser. Default 4 = Cozy cel (the look the game had before).
export const TREE_STYLES = ['Fluffy', 'Birch soft', 'Ghibli toon', 'Game', 'Cozy cel', 'Painted toon'];
const STYLE_KEY = 'treeStyle';
let style = 4;
try { const s = +localStorage.getItem(STYLE_KEY); if (localStorage.getItem(STYLE_KEY) !== null && s >= 0 && s < TREE_STYLES.length) style = s; } catch {}
export const fluffyStyle = () => style;
// switch every tree to look i; nothing is rebuilt (shared values and leaf pictures only)
export function setFluffyStyle(i) {
  style = Math.max(0, Math.min(TREE_STYLES.length - 1, i | 0));
  try { localStorage.setItem(STYLE_KEY, String(style)); } catch {}
  if (textures) setTreeStyle(style, styleEntries, textures);
}
const styleEntries = {};   // species name -> { uniforms, leaf }, for setTreeStyle

// These species use the sandbox's levels 1-4 only: close up they show the "between" level, never the full near level
// (owner 2026-11-12: Oak, Birch, Silver Birch, Beech/Elm, Palm "will only use from LOD 1 to LOD 4").
const NO_NEAR = new Set(['Oak', 'Birch', 'Silver Birch/Aspen', 'Beech/Elm', 'Palm']);

let textures = null, loading = null;
// the sandbox's models and pictures, read once (paths are from infinite.html, as in the sandbox)
export function loadFluffy() {
  return loading ||= (async () => {
    const get = f => fetch(f).then(r => { if (!r.ok) throw Error(f + ' ' + r.status); return r; });
    const birch = get('assets/fluffy/birch-model.glb').then(r => r.arrayBuffer()).then(b => setModelData('birch', readGlbMesh(b, 'tree')));
    const ghibli = Promise.all([get('assets/ghibli-models/models.json').then(r => r.json()), get('assets/ghibli-models/models.bin').then(r => r.arrayBuffer())])
      .then(([json, bin]) => { setGhibliModels(json, bin); setModelColours(json.models); return Object.fromEntries(json.models.filter(m => m.leafPicture).map(m => [m.name, m.leafPicture])); });
    const pines = Promise.all(GLB_PINES.map(f => get(f).then(r => r.arrayBuffer()))).then(b => b.forEach(addGlbPine));
    const palms = get(GLB_PALMS).then(r => r.arrayBuffer()).then(addGlbPalms);
    // the sandbox's "Fluffy" leaf picture, taken out of its 11 MB ground file (TreeLeaves03b, glTF colour picture)
    const fluffyLeaf = new Promise((ok, bad) => new THREE.TextureLoader().load('assets/fluffy/fluffy-leaves.png', ok, undefined, bad))
      .then(t => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; });
    const [leaves, , , , fluffy] = await Promise.all([ghibli, birch, pines, palms, fluffyLeaf]);
    textures = await loadLeafTextures(fluffy, leaves);
    setTreeStyle(style, styleEntries, textures);
  })();
}

// sun direction and clock for the sandbox material, read from the game each time three draws
let sun = null;
export function setFluffySun(light) { sun = light; }
const _dir = new THREE.Vector3(0, 1, 0);
Object.defineProperty(sharedUniforms.uLightDirection, 'value', {
  get() { if (sun) _dir.copy(sun.position).sub(sun.target ? sun.target.position : _dir.set(0, 0, 0)).normalize(); return _dir; },
  set() {},
});
Object.defineProperty(sharedUniforms.uTime, 'value', { get: () => performance.now() / 1000, set() {} });

// one detail level of one tree as a geometry standing at 0,0,0
function toGeometry(d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('aInfo', new THREE.BufferAttribute(d.info, 3));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  return g;
}

// the five sandbox levels (0 near, 1 between, 2 middle, 3 far, 4 horizon) of one tree, scaled so the closest level
// is `height` metres tall; wide = extra width (acacia-like crowns). NO_NEAR species: level 0 is their level 1.
export function fluffyTree(name, seed, height, wide = 1) {
  const spec = makeTreeSpec(name, seed);
  const built = [0, 1, 2, 3, 4].map(lod => (NO_NEAR.has(name) && lod === 0) ? null : toGeometry(buildTree(spec, lod)));
  const levels = built.map((g, lod) => g || built[lod + 1]);
  levels[0].computeBoundingBox();
  const s = height / Math.max(0.1, levels[0].boundingBox.max.y);
  for (const g of new Set(levels)) {
    g.scale(s * wide, s, s * wide);
    g.computeBoundingBox(); g.computeBoundingSphere();
    g.userData.fluffy = name; g.userData.shared = true;
  }
  return levels;
}

// a 4 m hedge piece along +x: small Beech/Elm side by side, squeezed into a row (field edges, forests.js);
// only the 5 species are used in the game (owner 2026-11-12), so no Shrub any more
export const HEDGE_SPECIES = 'Beech/Elm';
export function fluffyHedgePiece() {
  const parts = [-1.35, 0, 1.35].map((x, i) => {
    const g = fluffyTree(HEDGE_SPECIES, 71 + i, 1.15)[3].clone();   // the far level (about 96 triangles)
    g.computeBoundingBox();
    const b = g.boundingBox, w = Math.max(0.1, b.max.x - b.min.x);
    return g.scale(1.75 / w, 1, 0.9).translate(x, 0, 0);
  });
  const g = mergeGeometries(parts, false);
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.fluffy = HEDGE_SPECIES; g.userData.shared = true;
  return g;
}

// the sandbox has a per-tree colour turn (aTree: hue, richness, brightness, level share) and a card grow number
// (aGrow, for its smooth level switch); the game has neither, so: aTree from where the tree stands, inside the
// species' own spread, and aGrow "never shrinks". Plus the game's per-tree tint (instanceColor) and cloud shadow.
const range = (v, d) => Array.isArray(v) ? v : [d, d];
function patchVertex(sh, sp, colour) {
  const hue = (sp.hue ?? 0.15).toFixed(3), [s0, s1] = range(sp.sat, 1).map(v => v.toFixed(3)), [b0, b1] = range(sp.bright, 1).map(v => v.toFixed(3));
  sh.vertexShader = sh.vertexShader
    .replace('attribute vec4 aTree;', 'vec4 aTree;')
    .replace('attribute vec4 aGrow;', 'const vec4 aGrow = vec4(0.0, 0.0, 0.0, -1.0);')
    .replace('void main() {', `${colour ? 'varying vec3 vFluffyTint;\nvarying vec2 vFluffyCw;' : ''}
void main() {
  #ifdef USE_INSTANCING
    vec2 fluffyAt = instanceMatrix[3].xz;
  #else
    vec2 fluffyAt = vec2(0.0);
  #endif
  vec3 fluffyHash = fract(sin(vec3(dot(fluffyAt, vec2(12.9898, 78.233)), dot(fluffyAt, vec2(39.35, 11.13)), dot(fluffyAt, vec2(73.17, 27.91)))) * 43758.5453);
  aTree = vec4((fluffyHash.x - 0.5) * 2.0 * ${hue}, mix(${s0}, ${s1}, fluffyHash.y), mix(${b0}, ${b1}, fluffyHash.z), 1.0);
  ${colour ? `vFluffyTint = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
    vFluffyTint = instanceColor;
  #endif
  #ifdef USE_INSTANCING
    vFluffyCw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;
  #else
    vFluffyCw = (modelMatrix * vec4(position, 1.0)).xz;
  #endif` : ''}`);
}

// the game's per-tree tint and cloud shadow on a species' colour material (extra = more shader changes after these)
export const VALLEY_TREE_LIGHT = { value: 0 };
export const PAINTED_TREE_RAYS = { value: 0 };
export const TREE_RIM_HOOK = '// Foliage rim light';

// Savanna 2 dusk: the low sun catches the top and the sun side of every crown (golden #ffb04a at the edge to #ffd860 at the
// brightest, linear values below), a few leaf clumps deep, fading into the dark maroon body; the underside and the far side
// stay dark. Looking toward the sun the crown reads back-lit (dark body, glowing edge). The trunk gets a thin, subtler
// warm edge on its sun side. All of it is gated by uPaintedTreeRays (1 only in Savanna 2 dusk, 0 everywhere else).
// DUSK_TREE_RIM = strength of the crown glow; DUSK_TRUNK_RIM = strength of the trunk edge.
const DUSK_TREE_RIM = 1.7, DUSK_TRUNK_RIM = 0.45;
const DUSK_RIM_FADE = [35, 90];   // metres from the camera: the glow is full up to the first, gone by the second
const TREE_RIM_GLSL = `
  if (uPaintedTreeRays > 0.001 && vInfo.x < 0.5) {
    // The puffy normal follows the crown rather than each flat leaf card.
    float crownTop = smoothstep(-0.05, 0.62, puffyDir.y);
    float sunSide = smoothstep(-0.15, 0.55, dot(puffyDir, uLightDirection));
    vec3 toEye = (cameraPosition - vWorldPos) / max(camDist, 0.001);
    float crownEdge = 1.0 - smoothstep(0.18, 0.83, dot(puffyDir, toEye));
    float through = smoothstep(-0.30, 0.78, -dot(toEye, uLightDirection));   // 1 when looking toward the sun
    // (owner 2026-11-22 "theres light where there shouldnt be light": the crown tops glowed whenever you looked toward
    // the sun, also with the sun behind the tree. Now only the side facing the sun glows, its top most, plus a thin edge
    // round the outline when the sun is behind the crown; was clamp(crownTop * 0.75 + sunSide * 0.85) * edge * through)
    float rim = clamp(sunSide * mix(0.55, 1.0, crownTop) * mix(0.35, 1.0, crownEdge) + crownEdge * crownEdge * through * 0.30, 0.0, 1.0);   // edge-against-the-sun part was 0.45
    rim = rim * rim;   // narrower: only the brightest clumps glow
    // (owner 2026-11-22 "at distance, rays make the sheets visible": further off the crowns and bushes are drawn as a
    // few flat sheets, and the glow lit each whole sheet bright yellow. The glow now ends where those begin, so far
    // trees and bushes stay dark shapes against the sun; was 160 .. 520 m)
    rim *= fluffyCloudShade.r * (1.0 - smoothstep(${DUSK_RIM_FADE[0].toFixed(1)}, ${DUSK_RIM_FADE[1].toFixed(1)}, camDist));
    // tree tops further off (owner 2026-11-22 "sun rays hitting the ... treetops"): past the near glow, only the very
    // top of a crown on its sun side keeps a thin warm light out to 600 m; the body and the flat lower pieces stay dark
    float farTop = smoothstep(0.70, 1.0, vInfo.y) * sunSide * smoothstep(${DUSK_RIM_FADE[0].toFixed(1)}, ${DUSK_RIM_FADE[1].toFixed(1)}, camDist) * (1.0 - smoothstep(350.0, 600.0, camDist));
    rim = max(rim, farTop * 0.45 * fluffyCloudShade.r);
    // and close by, the whole side of the crown that faces the sun is lit, its top most (seen with the sun behind you
    // the crowns were plain dark maroon, as if the sun did not reach them)
    rim = max(rim, sunSide * sunSide * mix(0.22, 0.55, crownTop) * fluffyCloudShade.r * (1.0 - smoothstep(${DUSK_RIM_FADE[0].toFixed(1)}, ${DUSK_RIM_FADE[1].toFixed(1)}, camDist)));
    // (owner 2026-11-22 "the edges of trees sheets look bad in sun": against the sun whole leaf cards at the crown's
    // edge lit up as flat pale sheets. The glow is now broken into leaf-clump sized dabs by a paint noise that does not
    // follow the cards, so a card is never lit from edge to edge, and it stays a deep gold instead of going pale)
    float rimDab = texture2D(uNoiseMap, vWorldPos.xz * 0.23 + vec2(vWorldPos.y * 0.19, 0.53)).r * 0.6
                 + texture2D(uNoiseMap, vWorldPos.xz * 0.61 + vec2(0.17, vWorldPos.y * 0.47)).r * 0.4;
    rim = min(rim * smoothstep(0.34, 0.60, rimDab), 0.62);
    vec3 warm = mix(vec3(1.0, 0.434, 0.069), vec3(1.0, 0.69, 0.117), smoothstep(0.45, 1.0, rim));
    gl_FragColor.rgb += warm * (uPaintedTreeRays * rim * ${DUSK_TREE_RIM.toFixed(2)});
  }
  if (uPaintedTreeRays > 0.001 && vInfo.x > 1.5) {
    vec3 toEyeT = (cameraPosition - vWorldPos) / max(camDist, 0.001);
    float trunkRim = smoothstep(0.15, 0.80, dot(puffyDir, uLightDirection)) * (1.0 - smoothstep(0.15, 0.85, dot(puffyDir, toEyeT)));
    trunkRim *= 1.0 - smoothstep(${DUSK_RIM_FADE[0].toFixed(1)}, ${DUSK_RIM_FADE[1].toFixed(1)}, camDist);
    gl_FragColor.rgb += vec3(1.0, 0.434, 0.069) * (uPaintedTreeRays * trunkRim * ${DUSK_TRUNK_RIM.toFixed(2)});
  }
`;

// Savanna 2 dusk for the species that have no painted crown of their own (the bushes are small oak / beech): dark warm
// brown-maroon like the acacia crown (Savanna Parallax 3D sunset, theme.js standing #3c0f08); the foliage rim below adds
// the thin orange edge. Only runs while PAINTED_SURFACE_PHASE is 1 (Savanna 2 dusk), so every other look is unchanged.
const DUSK_BUSH_GLSL = `
  if (uPaintedSurfacePhase > 0.5 && uPaintedSurfacePhase < 1.5 && vInfo.x < 1.5) {
    float duskL = dot(gl_FragColor.rgb, vec3(0.3333));
    vec3 duskBody = mix(vec3(0.026, 0.007, 0.005), vec3(0.090, 0.032, 0.014), clamp(duskL * 2.4, 0.0, 1.0));
    // follows the real sun (uLightDirection): warm and brighter on the sun side, darker on the far side
    duskBody *= mix(vec3(0.60, 0.45, 0.50), vec3(1.65, 1.10, 0.62), smoothstep(-0.25, 0.75, lightAlignment));
    gl_FragColor.rgb = duskBody;
  } else if (uPaintedSurfacePhase > 1.5 && vInfo.x < 1.5) {
    // Savanna 2 night (owner 2026-11-22 "feels there's a source of light from unknown location"): the bushes follow the
    // real moon like the acacia crown (fluffy-acacia.js): moonlit on the side facing it, a dark shape on the side away
    // (owner 2026-11-22 circled a baobab at night, still bright day green: these crowns had no night colour of their own.
    // They now take the acacia's night crown colours, dark to moonlit blue-green by their own light and dark)
    float nightL = dot(gl_FragColor.rgb, vec3(0.3333));
    gl_FragColor.rgb = mix(vec3(0.0052, 0.0176, 0.0273), vec3(0.0284, 0.0931, 0.1170), clamp(nightL * 2.2, 0.0, 1.0));   // #143524 to #4a8046, as the acacia (night target picture)
    gl_FragColor.rgb *= mix(vec3(0.55, 0.62, 0.80), vec3(1.05, 1.08, 1.02), smoothstep(-0.25, 0.75, lightAlignment));
  } else if (uPaintedSurfacePhase > 1.5) {
    gl_FragColor.rgb *= vec3(0.30, 0.26, 0.34);   // trunks of the same trees: dark at night (the baobab trunk stayed day tan)
  }
`;

function gameLook(material, sp, extra, duskBush = false) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, CLOUD_SHADOW, { uValleyTreeLight: VALLEY_TREE_LIGHT, uPaintedTreeRays: PAINTED_TREE_RAYS, uPaintedSurfacePhase: PAINTED_SURFACE_PHASE, uTreeSoft: TREE_SOFT });
    patchVertex(sh, sp, true);
    sh.fragmentShader = sh.fragmentShader
      // Softness (savanna-lighting.js TREE_SOFT): the crown paint of fluffy/tree-material.js with softer brush steps and
      // without each card's and each leaf's own light or dark dab. If that file's lines change these do nothing.
      .replace('tone += ((cardTone - 0.5) * 0.36 + (sprayTone - 0.75) * 0.5) * fine -', 'tone += ((cardTone - 0.5) * 0.36 + (sprayTone - 0.75) * 0.5) * fine * (1.0 - 0.85 * uTreeSoft) -')
      .replace('* (0.72 + 0.5 * cardTone) * (0.85 + 0.3 * dab);', '* mix((0.72 + 0.5 * cardTone) * (0.85 + 0.3 * dab), 0.97, uTreeSoft);')
      .replace('smoothstep(0.30, 0.42, tone)', 'smoothstep(0.30 - 0.10 * uTreeSoft, 0.42 + 0.10 * uTreeSoft, tone)')
      .replace('smoothstep(0.56, 0.68, tone)', 'smoothstep(0.56 - 0.10 * uTreeSoft, 0.68 + 0.10 * uTreeSoft, tone)')
      .replace('smoothstep(0.84, 0.92, tone)', 'smoothstep(0.84 - 0.10 * uTreeSoft, 0.92 + 0.08 * uTreeSoft, tone)')
      // and the leaf cut-outs read from a blurrier copy of the leaf picture: rounder, softer card edges
      .replace('texture2D(uLeafMap, vAlphaMapUv)', 'texture2D(uLeafMap, vAlphaMapUv, 2.0 * uTreeSoft)')
      .replace('void main() {', `varying vec3 vFluffyTint;\nvarying vec2 vFluffyCw;\nuniform float uValleyTreeLight, uPaintedTreeRays, uTreeSoft;\n${duskBush ? 'uniform float uPaintedSurfacePhase;\n' : ''}${CLOUD_SHADOW_GLSL}\nvoid main() {`)
      .replace('#include <emissivemap_fragment>', `
        if (uValleyTreeLight > 0.5 && uStyle > 2.5 && vInfo.x < 1.5) {
          // Crown normals follow the volume of the foliage, including on the flat horizon cards.
          float daylight = smoothstep(0.02, 0.32, uLightDirection.y);
          float canopySun = dot(puffyDir, uLightDirection);
          float litSide = smoothstep(0.08, 0.84, canopySun);
          vec3 shade = vec3(0.65, 0.80, 0.98);
          vec3 sunlit = vec3(1.70, 1.48, 1.04);
          diffuseColor.rgb *= mix(vec3(1.0), mix(shade, sunlit, litSide), daylight);
        }
        vec3 fluffyCloudShade = vgCloudShade(vFluffyCw);
        diffuseColor.rgb *= vFluffyTint * fluffyCloudShade;
        #include <emissivemap_fragment>`)
      .replace('#include <colorspace_fragment>', `${duskBush ? DUSK_BUSH_GLSL : ''}${TREE_RIM_HOOK}\n${TREE_RIM_GLSL}\n#include <colorspace_fragment>`);
    extra?.(sh);
  };
}

const pairs = new Map();
// colour material + leaf-shaped shadow material of one species (one pair per species, shared by every tree of it)
function pairFor(name) {
  if (pairs.has(name)) return pairs.get(name);
  const sp = SPECIES[name];
  const { material, depth, uniforms, leaf } = createTreeMaterials(name, sp, textures, style);
  styleEntries[name] = { uniforms, leaf };
  gameLook(material, sp, undefined, name !== 'Umbrella Acacia');   // the acacia has its own dusk paint (fluffy-acacia.js)
  material.customProgramCacheKey = () => 'fluffy-tree-v7-' + name;
  const prevDepth = depth.onBeforeCompile;
  depth.onBeforeCompile = function (sh, r) { prevDepth.call(this, sh, r); patchVertex(sh, sp, false); };
  depth.customProgramCacheKey = () => 'fluffy-depth-v3-' + name;
  material.userData.shared = depth.userData.shared = true;
  material.userData.fluffyDepth = depth;
  const pair = { material, depth };
  pairs.set(name, pair);
  return pair;
}
export const fluffyMaterial = name => pairFor(name).material;

// leaf-shaped shadow for tree-shadows.js: the species' depth material plus that file's own distance fade
const shadowDepths = new Map();
export function fluffyShadowDepth(name, addFade) {
  if (shadowDepths.has(name)) return shadowDepths.get(name);
  const base = pairFor(name).depth, d = base.clone();
  d.onBeforeCompile = function (sh, r) { base.onBeforeCompile.call(this, sh, r); addFade(sh); };
  d.customProgramCacheKey = () => 'fluffy-shadow-depth-v2-' + name;
  d.userData.shared = true;
  shadowDepths.set(name, d);
  return d;
}

// the far woods' own copy of a species' material (horizon-trees.js): same look and Tree style, with that file's
// distance fade (grow in where the near trees shrink away) instead of the near trees' shrink
const farMats = new Map();
export function fluffyFarMaterial(name, addFade) {
  if (farMats.has(name)) return farMats.get(name);
  const sp = SPECIES[name];
  const { material, depth, uniforms, leaf } = createTreeMaterials(name, sp, textures, style);
  depth.dispose();
  styleEntries[name + ' far woods'] = { uniforms, leaf };   // the Tree style switch updates it with the rest
  gameLook(material, sp, addFade, true);   // far woods: dark warm at Savanna 2 dusk, whatever the species
  material.customProgramCacheKey = () => 'fluffy-far-woods-v3-' + name;
  material.userData.shared = true;
  farMats.set(name, material);
  return material;
}
