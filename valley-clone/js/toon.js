// Painted-style toon materials with packed color and height detail maps.
import * as THREE from 'three';
import { SAND_GLSL,SAND_UNIFORMS } from './sand-surface.js';
import { RELIEF_NORMAL_GLSL, APPLY_RELIEF_GLSL, BUILDING_WEATHER_GLSL, GROUND_WEATHER_GLSL } from './toon-relief.js';
import { ROOF_TILES_GLSL } from './roof-tiles.js';
import { PAINTED_STONE_GLSL } from './painted-stone.js';
import { PAINTED_LEAF_GLSL } from './painted-leaf.js';
import { PAINTED_MEADOW_GLSL, MEADOW_UNIFORM } from './painted-meadow.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from './cloud-shadow.js';
import { PAINTED_MASONRY_GLSL } from './painted-masonry.js';
import { addPaintedBounce } from './painted-bounce.js';
import { LOOKS, applyLookUniforms } from './toon-looks.js';
import { AGE_WARP_GLSL, AGE_FRAG_FUNCS_GLSL, AGE_SURFACE_GLSL } from './painted-age.js';

// how crooked buildings are (0 = perfectly straight); shared so a page could offer a switch
export const AGE_WARP = { value: 1 };

// trial switches (2026-11-10): ?crops=paint = Codex painted crop pictures on the fields (js/infinite/crop-paint.js);
// ?ground=pbr = softened photo pictures for wild grass, dry grass and forest floor (work/pbr-ground/make.py)
const _q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const CROP_PAINT = _q.get('crops') === 'paint';
export const GROUND_PBR = _q.get('ground') === 'pbr';
export const CROP_PICTURES = ['wheat', 'barley', 'plowed', 'pasture', 'hay', 'greens', 'rapeseed', 'sunflower', 'lavender', 'rice'].map(n => 'crop_' + n);
const PBR_GROUND = new Set(['wildgrass', 'drygrass', 'forest']);
// the crop layers are only loaded with the switch on (10 more pictures on the graphics card)
export const LAYERS = ['grass', 'snow', 'cobble', 'flagstone', 'brickpave', 'dirt', 'sand', 'forest', 'stonewall', 'brickwall', 'plaster', 'wood', 'thatch', 'wildgrass', 'bigrock', 'drygrass', 'leaf', 'roofslate', 'roofclay', 'roofshingle', 'cliff_limestone', 'cliff_sandstone', 'cliff_granite', 'cliff_slate', 'path', ...(CROP_PAINT ? CROP_PICTURES : [])];
export const LAYER = Object.fromEntries(LAYERS.map((n, i) => [n, i]));

function loadImg(url) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
}

// Shared by every material so grain, weathering, relief, and texture resolution update live.
export const DETAIL = { value: null };
export const GRAIN = { value: 1 };
export const RELIEF = { value: 1 };
export const WEATHERING = { value: 1 };
export const TOON_STYLE = { value: 0 }; // 0 = crisp cel, 1 = softer painted toon
// 1 = a look with outlines (Character toon, Ghibli toon, Bluey, Pencil sketch, comic): flat colours (the page lowers
// grain / wear / relief) and dark outlines (atmosphere-post.js reads TOON_LINES). Looks: toon-looks.js
export const TOON_LINES = { value: 0 };
let activeLook = LOOKS.cel;
const styleGradients = new Set();
// every look is listed in toon-looks.js; an unknown name falls back to Painted toon as before
export function setToonStyle(mode) {
  const name = LOOKS[mode] ? mode : 'painted';
  activeLook = applyLookUniforms(name);
  TOON_STYLE.value = activeLook.painted ? 1 : 0;
  TOON_LINES.value = activeLook.lines ? 1 : 0;
  for (const texture of styleGradients) updateStyleGradient(texture);
  return name;
}
function updateStyleGradient(texture) {
  activeLook.steps.forEach((v, i) => {
    texture.image.data[i * 4] = texture.image.data[i * 4 + 1] = texture.image.data[i * 4 + 2] = Math.round(v * 255);
    texture.image.data[i * 4 + 3] = 255;
  });
  texture.minFilter = texture.magFilter = activeLook.soft ? THREE.LinearFilter : THREE.NearestFilter;
  texture.needsUpdate = true;
}
export const TINT_MEAN = { value: LAYERS.map(() => new THREE.Vector3(0.22, 0.22, 0.22)) };

export async function loadDetailTextures(base = 'assets/tex/', S = 512) {
  const data = new Uint8Array(S * S * 4 * LAYERS.length).fill(128);
  const colorBase = new URL('../tex_color/', new URL(base, document.baseURI)).href;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  let ok = 0;
  // ?rocks=pbr : trial cliff pictures made from rock photos (work/pbr-rocks/make.py); without it the painted ones
  const trialRocks = new URLSearchParams(location.search).get('rocks') === 'pbr';
  const fileName = n => (trialRocks && n.startsWith('cliff_')) || (GROUND_PBR && PBR_GROUND.has(n)) ? n + '_pbr' : n;
  await Promise.all(LAYERS.map(async (_, i) => {
    try {
      const im = await loadImg(base + fileName(LAYERS[i]) + '.png?v=cozy-height-20261006');
      ctx.clearRect(0, 0, S, S); ctx.drawImage(im, 0, 0, S, S);
      const height = ctx.getImageData(0, 0, S, S).data;
      data.set(height, i * S * S * 4);
      // RGB is painted colour; alpha is physical height. A colour JPG must never replace height.
      const heights = new Uint8Array(S * S);
      for (let p = 0; p < heights.length; p++) {
        const j = p * 4;
        heights[p] = Math.round(height[j] * 0.299 + height[j + 1] * 0.587 + height[j + 2] * 0.114);
        data[i * S * S * 4 + j + 3] = heights[p];
      }
      const sums = [0, 0, 0]; let count = 0;
      let pixels = height;
      try {
        const colorName = (GROUND_PBR && PBR_GROUND.has(LAYERS[i]) ? null : ({forest:'field',flagstone:'cobble',brickpave:'brickwall'})[LAYERS[i]]) || fileName(LAYERS[i]);
        const tint = LAYERS[i] === 'snow' ? im : await loadImg(colorBase + colorName + '.jpg?v=cozy-height-20261006');
        ctx.clearRect(0, 0, S, S); ctx.drawImage(tint, 0, 0, S, S);
        pixels = ctx.getImageData(0, 0, S, S).data;
        data.set(pixels, i * S * S * 4);
      } catch {}
      for (let p = 0; p < heights.length; p++) data[i * S * S * 4 + p * 4 + 3] = heights[p];
      for (let y = 0; y < S; y += 16) for (let x = 0; x < S; x += 16) {
        const j = (y * S + x) * 4;
        for (let c = 0; c < 3; c++) sums[c] += Math.pow(pixels[j + c] / 255, 2.2);
        count++;
      }
      TINT_MEAN.value[i].set(...sums.map(v => v / count));
      ok++;
    } catch (e) { /* keep flat grey if a file is missing */ }
  }));
  const tex = new THREE.DataArrayTexture(data, S, S, LAYERS.length);
  tex.format = THREE.RGBAFormat;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.userData.loaded = ok;
  return tex;
}

export function toonGradient(steps) {
  const followStyle = steps === undefined;
  steps = steps || [0.54, 0.72, 0.88, 1.0];
  const d = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(v * 255); d[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(d, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  if (followStyle) {
    styleGradients.add(t); updateStyleGradient(t);
    t.addEventListener('dispose', () => styleGradients.delete(t));
  }
  return t;
}

const WORLD_VARY = `
uniform float uPainted;
varying vec3 vWPos;
varying vec3 vWNrm;
`;

// The leaf-card picture: many small oval leaves (grey, so the bush colour tints them) on see-through ground.
// A texel in the corner (0,0) is opaque: every vertex that is not a leaf card has picture coordinate (0,0).
let _leafTex = null;
function leafCardTexture() {
  if (_leafTex) return _leafTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  let seed = 31; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 52; i++) {
    const x = 20 + rnd() * 216, y = 20 + rnd() * 216, a = rnd() * Math.PI * 2, l = 30 + rnd() * 24, w = l * (0.42 + rnd() * 0.12);
    g.save(); g.translate(x, y); g.rotate(a);
    const k = Math.round(150 + rnd() * 105);
    g.fillStyle = `rgb(${k},${k},${k})`;
    g.beginPath(); g.ellipse(0, 0, l / 2, w / 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(70,70,70,0.9)'; g.lineWidth = 1.2;                    // a thin midrib
    g.beginPath(); g.moveTo(-l * 0.4, 0); g.lineTo(l * 0.4, 0); g.stroke();
    g.restore();
  }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2);
  _leafTex = new THREE.CanvasTexture(c);
  _leafTex.anisotropy = 4; _leafTex.premultiplyAlpha = false;
  return _leafTex;
}
let _leafDepth = null;
function leafDepthMaterial() {
  if (_leafDepth) return _leafDepth;
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = sh => {
    sh.uniforms.uLeafCard = { value: leafCardTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float texId;
varying float vTexId;
varying vec2 vLeafUV;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vTexId = texId;
vLeafUV = uv;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uLeafCard;
varying float vTexId;
varying vec2 vLeafUV;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vTexId > 6.5 && texture2D(uLeafCard, vLeafUV).a < 0.5) discard;`);
  };
  d.customProgramCacheKey = () => 'leaf-depth-v1';
  return (_leafDepth = d);
}

// building / prop material: triplanar grain chosen per vertex (texId)
export function makeToon(detail, gradient, opts = {}) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient, ...opts });
  m.shadowSide = THREE.DoubleSide;
  // texId -> [layer, metres per tile, strength]
  const table = [
    [0, 1, 0],
    [LAYER.stonewall, 2.2, 0.65],
    [LAYER.brickwall, 1.4, 0.65],
    [LAYER.wood, 2.4, 0.5],
    [LAYER.plaster, 3.0, 0.35],
    [LAYER.thatch, 1.6, 0.55],
    [LAYER.leaf, 1.8, 0.5],      // 6 = tree leaves (nature.js buildTree)
  ];
  // roof pictures by texId (1 slate, 2 clay, 3 shingle, 5 thatch): [layer, metres per picture]
  const roofPic = { 1: [LAYER.roofslate, 2.6], 2: [LAYER.roofclay, 2.0], 3: [LAYER.roofshingle, 2.0], 5: [LAYER.thatch, 2.0] };
  const roofRows = [0, 1, 2, 3, 4, 5, 6].map(i => roofPic[i] || [LAYER.thatch, 1]);
  m.onBeforeCompile = sh => {
    sh.uniforms.uPainted = TOON_STYLE;
    sh.uniforms.uFlat = TOON_LINES;
    sh.uniforms.uDetail = DETAIL;
    sh.uniforms.uGrain = GRAIN;
    sh.uniforms.uRelief = RELIEF;
    sh.uniforms.uWeather = WEATHERING;
    sh.uniforms.uLeafCard = { value: leafCardTexture() };
    sh.uniforms.uTintMean = { value: table.map(t => TINT_MEAN.value[t[0]]) };
    sh.uniforms.uLayer = { value: table.map(t => t[0]) };
    sh.uniforms.uScale = { value: table.map(t => t[1]) };
    sh.uniforms.uStr = { value: table.map(t => t[2]) };
    sh.uniforms.uRoofL = { value: roofRows.map(r => r[0]) };
    sh.uniforms.uRoofS = { value: roofRows.map(r => r[1]) };
    sh.uniforms.uRoofMean = { value: roofRows.map(r => TINT_MEAN.value[r[0]]) };
    sh.uniforms.uAgeWarp = AGE_WARP;
    Object.assign(sh.uniforms, CLOUD_SHADOW, SAND_UNIFORMS);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float texId;\nvarying float vTexId;\nvarying vec2 vLeafUV;\nuniform float uAgeWarp;' + WORLD_VARY + AGE_WARP_GLSL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 vgAW = modelMatrix * vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nvgAW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#endif\ntransformed += vgAgeWarp(vgAW.xyz) * uAgeWarp; }')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTexId = texId;\nvLeafUV = uv;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uDetail;\nuniform vec3 uTintMean[7];\nuniform float uLayer[7];\nuniform float uScale[7];\nuniform float uStr[7];\nuniform float uRoofL[7];\nuniform float uRoofS[7];\nuniform vec3 uRoofMean[7];\nuniform float uGrain, uRelief, uWeather, uFlat;\nuniform sampler2D uLeafCard;\nvarying vec2 vLeafUV;\nvarying float vTexId;\nfloat vgReliefHeight = 0.0;\nfloat vgReliefStrength = 0.0;\n' + RELIEF_NORMAL_GLSL + PAINTED_STONE_GLSL + PAINTED_LEAF_GLSL + PAINTED_MEADOW_GLSL + WORLD_VARY + AGE_FRAG_FUNCS_GLSL + CLOUD_SHADOW_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if(vTexId > 6.5) {
        vec4 vgLC = texture2D(uLeafCard, vLeafUV);
        if (vgLC.a < 0.5) discard;
        diffuseColor.rgb *= vgLC.rgb;
      } else if(vTexId > 5.5) {
        diffuseColor.rgb=vgPaintLeaves(diffuseColor.rgb,vWPos);
      } else if (vTexId > 0.5) {
        int id = int(vTexId + 0.5);
        float layer = uLayer[id], sc = uScale[id], st = uStr[id];
        vec3 bw = pow(abs(normalize(vWNrm)), vec3(4.0));
        bw /= (bw.x + bw.y + bw.z);
        vec3 p = vWPos / sc;
        vec4 tx = texture(uDetail, vec3(p.zy, layer)), ty = texture(uDetail, vec3(p.xz, layer)), tz = texture(uDetail, vec3(p.xy, layer));
        float d = dot(tx.rgb, vec3(0.299, 0.587, 0.114)) * bw.x + dot(ty.rgb, vec3(0.299, 0.587, 0.114)) * bw.y + dot(tz.rgb, vec3(0.299, 0.587, 0.114)) * bw.z;
        vec3 albedo = tx.rgb * bw.x + ty.rgb * bw.y + tz.rgb * bw.z;
        float vgDetailFade = 1.0 - smoothstep(90.0, 320.0, length(vViewPosition));
        vgReliefHeight = tx.a * bw.x + ty.a * bw.y + tz.a * bw.z;
        vgReliefStrength = st * uRelief * vgDetailFade * mix(0.3, 0.6, uPainted);
        vec3 vgBase = diffuseColor.rgb;
        // walls: the picture only adds a light painted grain (it used to stack three dirt layers)
        vec3 colorVariation = clamp(pow(albedo, vec3(2.2)) / max(uTintMean[id], vec3(0.01)), vec3(0.6), vec3(1.4));
        diffuseColor.rgb *= mix(vec3(1.0), colorVariation, min(1.0, uWeather * st * mix(0.42, 0.65, uPainted)));
        if (id != 6) {
        ${BUILDING_WEATHER_GLSL}
        }
        float vgPigmentMean = dot(uTintMean[id], vec3(0.2126, 0.7152, 0.0722));
        float vgGrain = clamp(dot(pow(albedo, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)) / max(vgPigmentMean, 0.01), 0.7, 1.35);
        diffuseColor.rgb *= mix(1.0, vgGrain, min(1.0, st * uGrain * mix(0.10, 0.22, uPainted)) * vgDetailFade);
        {
          // upright walls: big soft patches + faint rain streaks running down, so a wall is never one flat colour
          float vgWall = 1.0 - smoothstep(0.35, 0.6, abs(normalize(vWNrm).y));
          float vgH = vWPos.x * 0.7 + vWPos.z * 0.7;
          float blot = dot(texture(uDetail, vec3(vgH * 0.11, vWPos.y * 0.13, layer)).rgb, vec3(0.3333));
          float streak = dot(texture(uDetail, vec3(vgH * 0.8, vWPos.y * 0.035, layer)).rgb, vec3(0.3333));
          float vgPatch = (0.84 + 0.32 * smoothstep(0.3, 0.7, blot)) * (0.9 + 0.2 * smoothstep(0.35, 0.65, streak));
          diffuseColor.rgb *= mix(1.0, vgPatch, vgWall * min(1.0, uWeather) * (id == 6 ? 0.0 : 1.0));
        }
        ${PAINTED_MASONRY_GLSL}
        ${ROOF_TILES_GLSL}
        ${AGE_SURFACE_GLSL}
        // Dusty painted pigment, without changing the house's chosen theme hue.
        float vgLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(vgLum), mix(0.06, 0.12, uPainted));
        // Character toon: the house's own flat colour, keeping only a hint of the stone / tile picture (like the characters)
        diffuseColor.rgb = mix(diffuseColor.rgb, vgBase * mix(0.85, 1.15, d), uFlat * 0.8);
      }
      diffuseColor.rgb *= vgCloudShade(vWPos.xz);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + APPLY_RELIEF_GLSL);
    addPaintedBounce(sh);
  };
  m.customProgramCacheKey = () => 'toon-painted-pics-v6';
  m.userData.depthMat = leafDepthMaterial();   // meshes made from this material use it for their shadows, so leaf cards cast leaf-shaped shadows
  return m;
}

// the ground grain: which grain sits where, colour variation, weathering (shared with the export bake)
const GROUND_GRAIN_GLSL = `
      {
        vec3 sp = texture2D(uSplat, vMapUv).rgb;
        vec2 wp = vWPos.xz;
        float wb = clamp(1.0 - sp.r - sp.g - sp.b, 0.0, 1.0);
        vec4 baseA = texture(uDetail, vec3(wp / 3.2, uBase)), baseB = texture(uDetail, vec3(wp / 13.0 + 0.37, uBase));
        vec4 paveT = texture(uDetail, vec3(wp / 2.6, uPave)), dirtT = texture(uDetail, vec3(wp / 1.25, uDirt)), fieldT = texture(uDetail, vec3(wp / 5.5, uField));
        float base = dot(baseA.rgb, vec3(0.299,0.587,0.114)) * 0.6 + dot(baseB.rgb, vec3(0.299,0.587,0.114)) * 0.4;
        float paveH = dot(paveT.rgb, vec3(0.299,0.587,0.114)), dirtH = dot(dirtT.rgb, vec3(0.299,0.587,0.114)), fieldH = dot(fieldT.rgb, vec3(0.299,0.587,0.114));
        float d = base * wb + paveH * sp.r + dirtH * sp.g + fieldH * sp.b;
        float st = 0.24 * wb + 0.7 * sp.r + 0.16 * sp.g + 0.3 * sp.b;
        float vgGroundFade = mix(1.0, 1.0 - smoothstep(80.0, 300.0, length(cameraPosition - vWPos)), uDistanceFade);
        vgReliefHeight = (baseA.a * 0.6 + baseB.a * 0.4) * wb + paveT.a * sp.r + dirtT.a * sp.g + fieldT.a * sp.b;
        vgReliefStrength = st * uRelief * vgGroundFade * (1.0 - wb * 0.85);
        vgReliefStrength += wb * uRelief * 1.15 * (1.0 - smoothstep(40.0, 130.0, length(cameraPosition - vWPos)));
        vec3 colorLinear = (pow(baseA.rgb, vec3(2.2)) * 0.6 + pow(baseB.rgb, vec3(2.2)) * 0.4) * wb
          + pow(paveT.rgb, vec3(2.2)) * sp.r + pow(dirtT.rgb, vec3(2.2)) * sp.g + pow(fieldT.rgb, vec3(2.2)) * sp.b;
        vec3 means = uTintBase * wb + uTintPave * sp.r + uTintDirt * sp.g + uTintField * sp.b;
        vec3 colorVariation = clamp(colorLinear / max(means, vec3(0.01)), vec3(0.65), vec3(1.45));
        diffuseColor.rgb *= mix(vec3(1.0), colorVariation, min(1.0, uWeather * (0.4 - wb * 0.32 - sp.g * 0.24)) * vgGroundFade);
        ${GROUND_WEATHER_GLSL}
        float vgGroundGrain = clamp(dot(colorLinear, vec3(0.2126, 0.7152, 0.0722)) / max(dot(means, vec3(0.2126, 0.7152, 0.0722)), 0.01), 0.7, 1.4);
        diffuseColor.rgb *= mix(1.0, vgGroundGrain, min(1.0, st * uGrain * (1.0 - wb * 0.88)) * vgGroundFade);


        diffuseColor.rgb=mix(diffuseColor.rgb,vgPaintMeadow(diffuseColor.rgb,wp),wb);
        if(uPave > 1.5 && uPave < 3.5) {
          diffuseColor.rgb = mix(diffuseColor.rgb,vgPaintStone(wp),sp.r*0.88);
          vgReliefStrength *= 1.0-sp.r*0.8;
        }
      }
`;

// ground material: painted colour map + a "splat" map choosing which grain goes where
export function makeGroundMaterial(detail, gradient, map, splat, layers) {
  const m = new THREE.MeshToonMaterial({ map, gradientMap: gradient });
  m.splatTexture = splat;
  m.groundLayers = layers;
  m.onBeforeCompile = sh => {
    sh.uniforms.uDetail = DETAIL;
    sh.uniforms.uGrain = GRAIN;
    sh.uniforms.uRelief = RELIEF;
    sh.uniforms.uWeather = WEATHERING;
    sh.uniforms.uTintBase = { value: TINT_MEAN.value[layers.base] };
    sh.uniforms.uDistanceFade = { value: 1 };
    sh.uniforms.uTintPave = { value: TINT_MEAN.value[layers.pave] };
    sh.uniforms.uTintDirt = { value: TINT_MEAN.value[layers.dirt] };
    sh.uniforms.uTintSand = { value: TINT_MEAN.value[layers.sand] };
    sh.uniforms.uTintField = { value: TINT_MEAN.value[layers.field] };
    sh.uniforms.uSplat = { value: splat };
    sh.uniforms.uMeadow = MEADOW_UNIFORM;
    Object.assign(sh.uniforms, CLOUD_SHADOW, SAND_UNIFORMS);
    sh.uniforms.uBase = { value: layers.base };
    sh.uniforms.uPave = { value: layers.pave };
    sh.uniforms.uDirt = { value: layers.dirt };
    sh.uniforms.uSand = { value: layers.sand };
    sh.uniforms.uField = { value: layers.field };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + WORLD_VARY)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = vec3(0.0,1.0,0.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uDetail;\nuniform sampler2D uSplat;\nuniform float uBase, uPave, uDirt, uSand, uField, uGrain, uRelief, uWeather, uDistanceFade;\nuniform vec3 uTintBase, uTintPave, uTintDirt, uTintSand, uTintField;\nfloat vgReliefHeight = 0.0;\nfloat vgReliefStrength = 0.0;\n' + RELIEF_NORMAL_GLSL + PAINTED_STONE_GLSL + PAINTED_LEAF_GLSL + PAINTED_MEADOW_GLSL + CLOUD_SHADOW_GLSL + SAND_GLSL + WORLD_VARY)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + GROUND_GRAIN_GLSL + '\nfloat vgSandMask=step(.62,diffuseColor.r)*step(.46,diffuseColor.g)*step(diffuseColor.b,diffuseColor.r*.8);\ndiffuseColor.rgb=vgSandSurface(diffuseColor.rgb,vWPos,vWNrm,vgSandMask);\ndiffuseColor.rgb *= vgCloudShade(vWPos.xz);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + APPLY_RELIEF_GLSL);
  };
  m.customProgramCacheKey = () => 'toon-ground-painted-v2';
  return m;
}

// WATER — rolling waves (the surface really moves), colour by depth (turquoise shallows, deep blue),
// white foam on the shore and on wave crests, ripples that flow down rivers, and sun sparkles.
// Options: deep / shallow colours, wave (0 = flat, 1 = sea), flow (rivers), foam, opacity,
// depthTex + E (a small picture of how deep the water is everywhere, made in world.js).
export function makeWater(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0.0, transparent: true, envMapIntensity: 1.0 });
  const U = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color(o.deep || '#1f74b0') },
    uShallow: { value: new THREE.Color(o.shallow || '#57d0cc') },
    uWave: { value: o.wave ?? 1 },
    uFlow: { value: o.flow ?? 0 },
    uFoam: { value: o.foam ?? 1 },
    uOpacity: { value: o.opacity ?? 0.9 },
    uDepthTex: { value: o.depthTex || null },
    uHasDepth: { value: o.depthTex ? 1 : 0 },
    uE: { value: o.E || 1 },
    uMinWave: { value: o.minWave ?? 4 },
    uBands: { value: o.bands ?? 1 },
  };
  m.userData.time = U.uTime;
  m.userData.uniforms = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTime, uWave, uHasDepth, uE, uMinWave;
uniform sampler2D uDepthTex;
float vHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vHash(i), vHash(i + vec2(1.0, 0.0)), f.x), mix(vHash(i + vec2(0.0, 1.0)), vHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
attribute float flowV;
varying vec3 vWPos;
varying float vDepth, vCrest, vFlowV;
// one Gerstner wave: w = (direction x, direction z, steepness, wavelength in metres)
vec3 gw(vec4 w, vec2 p, float t, inout vec3 tg, inout vec3 bn) {
  float k = 6.2831853 / w.w;
  float c = sqrt(9.8 / k) * 0.55;
  vec2 d = normalize(w.xy);
  float f = k * (dot(d, p) - c * t);
  // waves too short for the water grid would draw as stripes (moire), so they fade out
  float s = w.z * smoothstep(uMinWave, uMinWave * 1.6, w.w), a = s / k;
  tg += vec3(-d.x * d.x * s * sin(f), d.x * s * cos(f), -d.x * d.y * s * sin(f));
  bn += vec3(-d.x * d.y * s * sin(f), d.y * s * cos(f), -d.y * d.y * s * sin(f));
  return vec3(d.x * a * cos(f), a * sin(f), d.y * a * cos(f));
}
float waterDepth(vec2 p) {
  if (uHasDepth < 0.5) return 6.0;
  return texture2D(uDepthTex, (p + uE) / (2.0 * uE)).r * 9.0 - 1.0;
}`)
      .replace('#include <beginnormal_vertex>', `
vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
vDepth = waterDepth(wp0.xz);
float damp = uWave * (0.2 + 0.8 * smoothstep(0.2, 4.0, vDepth));
// calm down toward the map edge so the detailed sea meets the far sea without a seam
if (uHasDepth > 0.5) damp *= 1.0 - smoothstep(uE * 0.8, uE * 0.99, max(abs(wp0.x), abs(wp0.z)));
// patches of calmer and rougher sea, drifting slowly, so no stretch of water looks like the next
float patchy = 0.45 + 1.1 * vNoise(wp0.xz * 0.006 + uTime * 0.01) * vNoise(wp0.xz * 0.013 - uTime * 0.013 + 7.0);
damp *= patchy;
vec3 tg = vec3(1.0, 0.0, 0.0), bn = vec3(0.0, 0.0, 1.0), disp = vec3(0.0);
// a main swell from one wind direction plus crossing waves at odd sizes and angles
disp += gw(vec4(1.0, 0.31, 0.07 * damp, 37.3), wp0.xz, uTime, tg, bn);
disp += gw(vec4(-0.35, 1.0, 0.07 * damp, 27.1), wp0.xz, uTime, tg, bn);
disp += gw(vec4(0.9, -0.62, 0.07 * damp, 19.7), wp0.xz, uTime, tg, bn);
disp += gw(vec4(-0.8, -0.45, 0.05 * damp, 14.3), wp0.xz, uTime, tg, bn);
disp += gw(vec4(0.21, -1.0, 0.05 * damp, 11.1), wp0.xz, uTime, tg, bn);
disp += gw(vec4(0.6, 0.8, 0.04 * damp, 8.3), wp0.xz, uTime, tg, bn);
disp += gw(vec4(-1.0, 0.13, 0.03 * damp, 6.1), wp0.xz, uTime, tg, bn);
vCrest = disp.y / max(uWave, 0.001);
vFlowV = flowV;
vec3 objectNormal = normalize(cross(bn, tg));`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += disp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime, uFlow, uFoam, uOpacity, uBands;
uniform vec3 uDeep, uShallow;
varying vec3 vWPos;
varying float vDepth, vCrest, vFlowV;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 wq = vWPos.xz;
float wn = wNoise(wq * 0.9 + vec2(uTime * 0.25, uTime * 0.15)) * 0.6 + wNoise(wq * 2.3 - uTime * 0.3) * 0.4;
vec3 wcol = mix(uShallow, uDeep, smoothstep(0.2, 7.0, vDepth));
wcol += vec3(0.04, 0.06, 0.06) * smoothstep(0.15, 0.6, vCrest);
// foam: a line hugging the shore, bands rolling in over the shallows, and caps on the biggest crests
float shore = step(0.5, (1.0 - smoothstep(0.0, 0.8, vDepth)) * (0.55 + wn));
float band = uBands * smoothstep(0.6, 0.78, fract(vDepth * 1.4 - uTime * 0.3 + wn * 0.5)) * (1.0 - smoothstep(0.1, 1.9, vDepth));
// whitecaps only on the highest crests inside scattered windy patches
float windy = smoothstep(0.62, 0.82, wNoise(wq * 0.045 + vec2(uTime * 0.02, -uTime * 0.015)) * 0.6 + wNoise(wq * 0.11 - uTime * 0.03) * 0.4);
float caps = smoothstep(0.38, 0.6, vCrest + (wn - 0.5) * 0.3) * windy;
float foam = clamp(shore + band * 0.85 + caps * 0.55, 0.0, 1.0) * uFoam;
diffuseColor.rgb = mix(wcol, vec3(1.0), foam * 0.92);
diffuseColor.a = max(mix(uOpacity * 0.5, uOpacity, smoothstep(0.0, 2.5, vDepth)), foam);
if (uOpacity >= 0.99 || vDepth > 5.0) diffuseColor.a = max(diffuseColor.a, smoothstep(5.0, 7.5, vDepth));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, foam);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
// small ripples from drifting noise (no straight lines), fading away with distance
float camD = length(cameraPosition - vWPos);
float near = 1.0 - smoothstep(40.0, 420.0, camD);
vec2 r1 = wq * 0.55 + vec2(uTime * 0.21, uTime * 0.13), r2 = wq * 1.35 + vec2(-uTime * 0.17, uTime * 0.29);
float e = 0.35;
float hx = (wNoise(r1 + vec2(e, 0.0)) - wNoise(r1 - vec2(e, 0.0))) + 0.5 * (wNoise(r2 + vec2(e, 0.0)) - wNoise(r2 - vec2(e, 0.0)));
float hz = (wNoise(r1 + vec2(0.0, e)) - wNoise(r1 - vec2(0.0, e))) + 0.5 * (wNoise(r2 + vec2(0.0, e)) - wNoise(r2 - vec2(0.0, e)));
vec3 rip = vec3(-hx, 0.0, -hz) * 0.18 * near;
if (uFlow > 0.0) rip += vec3(sin(vFlowV * 1.8 - uTime * 3.0 * uFlow + wq.x * 0.3) * 0.08, 0.0, cos(vFlowV * 2.6 - uTime * 3.4 * uFlow) * 0.08);
normal = normalize(normal + (viewMatrix * vec4(rip, 0.0)).xyz);
float sp = wNoise(wq * 1.1 + vec2(uTime * 0.6, -uTime * 0.2)) * wNoise(wq * 1.9 - vec2(uTime * 0.3, uTime * 0.5));
float sparkle = smoothstep(0.62, 0.8, sp) * near;
diffuseColor.rgb += sparkle * 0.14 * (1.0 - foam);`);
  };
  m.customProgramCacheKey = () => 'water2';
  return m;
}

// EXPORT: draws the ground picture with the grain and colour variation "baked in", flattened into the
// ground's own picture layout (uv), so other programs show the same ground without our shader.
export function bakeGroundTexture(renderer, groundMesh, size = 4096) {
  const gm = groundMesh.material, layers = gm.groundLayers;
  const bm = new THREE.MeshBasicMaterial({ map: gm.map });
  bm.onBeforeCompile = sh => {
    sh.uniforms.uDetail = DETAIL; sh.uniforms.uGrain = GRAIN; sh.uniforms.uRelief = RELIEF; sh.uniforms.uWeather = WEATHERING;
    sh.uniforms.uDistanceFade = { value: 0 }; // an export has no viewing distance
    sh.uniforms.uTintBase = { value: TINT_MEAN.value[layers.base] };
    sh.uniforms.uTintPave = { value: TINT_MEAN.value[layers.pave] };
    sh.uniforms.uTintDirt = { value: TINT_MEAN.value[layers.dirt] };
    sh.uniforms.uTintSand = { value: TINT_MEAN.value[layers.sand] };
    sh.uniforms.uTintField = { value: TINT_MEAN.value[layers.field] };
    sh.uniforms.uSplat = { value: gm.splatTexture };
    sh.uniforms.uMeadow = MEADOW_UNIFORM;
    sh.uniforms.uBase = { value: layers.base }; sh.uniforms.uPave = { value: layers.pave };
    sh.uniforms.uDirt = { value: layers.dirt }; sh.uniforms.uSand = { value: layers.sand }; sh.uniforms.uField = { value: layers.field };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + WORLD_VARY)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = vec3(0.0,1.0,0.0);\ngl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uDetail;\nuniform sampler2D uSplat;\nuniform float uBase, uPave, uDirt, uSand, uField, uGrain, uRelief, uWeather, uDistanceFade;\nuniform vec3 uTintBase, uTintPave, uTintDirt, uTintSand, uTintField;\nfloat vgReliefHeight = 0.0;\nfloat vgReliefStrength = 0.0;\n' + RELIEF_NORMAL_GLSL + PAINTED_STONE_GLSL + PAINTED_LEAF_GLSL + PAINTED_MEADOW_GLSL + WORLD_VARY)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + GROUND_GRAIN_GLSL);
  };
  bm.customProgramCacheKey = () => 'toon-ground-bake-painted-v1';
  const rt = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mesh = new THREE.Mesh(groundMesh.geometry, bm);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  groundMesh.updateWorldMatrix(true, false);
  mesh.matrix.copy(groundMesh.matrixWorld); mesh.matrixWorld.copy(groundMesh.matrixWorld);
  scene.add(mesh);
  const prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
  renderer.setRenderTarget(rt); renderer.autoClear = true; renderer.render(scene, cam);
  const px = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
  renderer.setRenderTarget(prevRT); renderer.autoClear = prevAuto;
  rt.dispose(); bm.dispose();
  // pixel rows come bottom-up; a canvas wants top-down
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.mimeType = 'image/jpeg';
  return tex;
}



