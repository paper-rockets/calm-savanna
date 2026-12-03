// The island sandbox's look, brought into the main game: its day palette and fixed afternoon sun, hazy air and water colours,
// softer shadows, and broad round tree crowns. Clouds are NOT touched (the game keeps its own). Add ?look=classic to turn it off.
import * as THREE from 'three';

// the island sandbox page installs its own copy of all this, so it is left alone
export const ISLAND_LOOK = !/[?&]look=classic/.test(location.search) && !location.pathname.includes('/island_sandbox/');

export function installIslandLook(I) {
  if (!ISLAND_LOOK) return;
  // Sky, light, god rays and colour grade now come from the Trees Terrains look (flight-editor defaults), not this file (user, 2026-10-13).
  I.scene.userData.waterBloom = .035;
  I.light.hemi.groundColor.set('#687568');
  I.renderer.shadowMap.type = THREE.PCFShadowMap;
  I.light.sun.shadow.bias = -.00015; I.light.sun.shadow.normalBias = .025; I.light.sun.shadow.radius = 2.3;
  // Phones keep shadow depth less precisely: the small offsets above gave thin dashed dark lines ("shadow acne") on the
  // grass near the trees and across animals (owner 2026-11-20; gone with trees hidden). Larger offsets on phones only.
  if (matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent)) { I.light.sun.shadow.bias = -.0009; I.light.sun.shadow.normalBias = .09; }
  const water = I.superWater.uniforms;
  water.uDeep.value.set('#082a4a'); water.uMid.value.set('#17798a'); water.uShallow.value.set('#3fc2b4'); water.uReflMul.value = .75; water.uSpecMul.value = .9; water.uClarity.value = 1.05; water.uGust.value = .65; water.uShoreFoam.value = 1;
  // Day fog = the sky's horizon colour and no height haze, as Trees Terrains (the grey #afbec8 fog + haze override is gone, user 2026-10-13)
}
