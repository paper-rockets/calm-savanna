// 3D grass blades for the valley sandbox (valley-grass.js places them). Blade shape, wind, colour gradient,
// lush/dry patches, bare dirt and translucency are the stylized-meadow app's (E:\Z A\stylized-meadow
// src/components/grassField: materials/bladeMaterial.ts, shaders/grassBlade.ts), in metres, with each blade's
// foot, turn, size and lean coming from per-blade attributes instead of an instance matrix.
// A MeshLambertMaterial, so the blades get the scene's sun, sky light, shadows and fog.
import * as THREE from 'three';
import { GRASS_U, GRASS_GLSL } from './valley-grass-look.js';
import { VALLEY_TREE_SHADE, VALLEY_TREE_SHADE_GLSL } from './valley-tree-shade.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';

// one blade, unit size (base width 1, height 1), flat in XY; seg rows and one tip vertex (2*seg-1 triangles)
export function bladeShape(seg) {
  const pos = new Float32Array((seg * 2 + 1) * 3), nor = new Float32Array((seg * 2 + 1) * 3);
  for (let i = 0; i < seg; i++) {
    const t = i / seg, w = 0.5 * Math.pow(1 - t, 1.2);
    pos[i * 6] = -w; pos[i * 6 + 1] = t; pos[i * 6 + 3] = w; pos[i * 6 + 4] = t;
  }
  pos[seg * 6 + 1] = 1;
  for (let i = 2; i < nor.length; i += 3) nor[i] = 1;
  const idx = [];
  for (let i = 0; i < seg - 1; i++) { const l = i * 2; idx.push(l, l + 2, l + 1, l + 1, l + 2, l + 3); }
  const l = (seg - 1) * 2; idx.push(l, seg * 2, l + 1);
  return { pos: new THREE.BufferAttribute(pos, 3), nor: new THREE.BufferAttribute(nor, 3), idx: new THREE.BufferAttribute(new Uint16Array(idx), 1) };
}

const VERT_HEAD = /* glsl */`
  attribute vec4 aBase;   // foot x, y, z (metres), turn (radians)
  attribute vec4 aShape;  // width, height (metres), lean (radians), grass amount 0..1
  uniform float uGrassTime, uGrassReach, uWindStrength, uWindSpeed, uWindFreq, uWindTurb, uWindLean, uWidthMul;
  uniform float uPatchScale, uDirtCut;
  uniform vec3 uGrassCam;
  uniform vec2 uWindDir;
  varying float vBH;
  varying float vDirt;
  varying float vPatch;
  varying vec3 vGWorld;
  varying vec3 vBladeN;
  ${GRASS_GLSL}
`;
const VERT_BODY = /* glsl */`
  vec2 gFoot = aBase.xz;
  // blades thin out to nothing towards the edge of the ring, so it has no hard line
  float gFade = 1.0 - smoothstep(uGrassReach * 0.7, uGrassReach, distance(gFoot, uGrassCam.xz));
  vDirt = groundDirt(gFoot);
  vPatch = _gmFbm(gFoot * uPatchScale);
  float gShrink = (1.0 - uDirtCut * vDirt) * aShape.w * gFade;
  float gY = position.y;
  vBH = gY * gShrink;
  float gH = aShape.y * gShrink, gMask = vBH * vBH;
  vec2 gSide = vec2(cos(aBase.w), sin(aBase.w)), gFace = vec2(-gSide.y, gSide.x);
  vec3 transformed = vec3(gFoot.x, aBase.y, gFoot.y);
  transformed.xz += gSide * position.x * aShape.x * uWidthMul;
  // the app's random tilt, leaning the blade over its face
  transformed.y += gY * gH * cos(aShape.z);
  transformed.xz += gFace * gY * gH * sin(aShape.z);
  // wind: the app's three waves, a world direction for every blade so the field leans together
  float gA = dot(gFoot, uWindDir) * uWindFreq;
  float gPri = sin(gA + uGrassTime * uWindSpeed);
  float gSec = sin(gA * 2.6 + uGrassTime * uWindSpeed * 1.8 + 1.3) * 0.35;
  float gTur = sin(dot(gFoot, vec2(-uWindDir.y, uWindDir.x)) * uWindFreq * 1.9 + uGrassTime * uWindSpeed * 0.7 + 2.6) * uWindTurb;
  transformed.xz += uWindDir * ((gPri + gSec + gTur) * uWindStrength + uWindLean) * gMask;
  vGWorld = transformed;
  vBladeN = vec3(gFace.x, 0.0, gFace.y);
`;
const FRAG_HEAD = /* glsl */`
  varying float vBH;
  varying float vDirt;
  varying float vPatch;
  varying vec3 vGWorld;
  varying vec3 vBladeN;
  uniform vec3 uGrassBottom, uGrassTop, uDirtColor, uPatchLush, uPatchDry, uSunDir, uSunColor, uTransColor;
  uniform float uBrightness, uGradStart, uGradEnd, uGradPower, uDirtBlend, uPatchStrength, uPatchBias;
  uniform float uTransStrength, uTransPower, uTransTip;
`;
const FRAG_COLOUR = /* glsl */`
  float _gT = clamp((vBH - uGradStart) / max(uGradEnd - uGradStart, 0.001), 0.0, 1.0);
  _gT = pow(_gT, uGradPower);
  vec3 _bladeCol = mix(uGrassBottom, uGrassTop, _gT);
  float _pt = pow(clamp(vPatch, 0.0, 1.0), uPatchBias);
  _bladeCol = mix(_bladeCol, mix(uPatchLush, uPatchDry, _pt), uPatchStrength);
  _bladeCol = mix(_bladeCol, uDirtColor, vDirt * uDirtBlend);
  vec3 _cloudShade = vgCloudShade(vGWorld.xz);   // cloud shadows on the grass too (owner 2026-11-15: 'theres no shades')
  vec4 diffuseColor = vec4(vgTreeGroundShade(_bladeCol * uBrightness, vGWorld.xz) * _cloudShade, opacity);
`;
const FRAG_TRANS = /* glsl */`
  #include <opaque_fragment>
  {
    vec3 _L = normalize(uSunDir), _V = normalize(cameraPosition - vGWorld);
    float _back = pow(max(dot(_V, -_L), 0.0), uTransPower);
    float _thin = mix(1.0, vBH, uTransTip);
    float _edge = 1.0 - abs(dot(normalize(vBladeN), _L));
    float _sunLeft = smoothstep(0.62, 1.0, _cloudShade.r);   // no sun glow through blades inside a cloud shadow
    gl_FragColor.rgb += uTransColor * uSunColor * uTransStrength * _back * _thin * _edge * _sunLeft;
  }
`;

// widthMul: wider blades on the thinner far sets, so the ground still reads as covered (app detail levels)
export function makeGrassMaterial(widthMul) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, GRASS_U, VALLEY_TREE_SHADE, CLOUD_SHADOW, { uWidthMul: { value: widthMul } });
    mat.userData.shader = sh;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace('#include <begin_vertex>', VERT_BODY)
      // every blade lit as if it faced straight up, so turned blades do not flicker light/dark (app)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  transformedNormal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));');
    sh.fragmentShader = FRAG_HEAD + VALLEY_TREE_SHADE_GLSL + CLOUD_SHADOW_GLSL + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', FRAG_COLOUR)
      .replace('#include <opaque_fragment>', FRAG_TRANS);
  };
  return mat;
}
