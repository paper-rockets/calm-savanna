// Painted valley's daylight for the valley island (terrain=island-sandbox): its sky colours, its strong warm sun
// against a cooler sky light, and a longer view. Numbers from E:\Z Current Projects\painted-valley
// src/valley/sky.js (the sun-50-degrees key, linear colours turned to screen colours). Only the Day palette is
// changed, and it is NOT saved: the owner's own saved palettes stay as they are.
import { VALLEY_GROUND, VALLEY_PAINT } from './valley-ground.js';
import { createValleyGrass } from './valley-grass.js';
import { createGrassPanel } from './valley-grass-panel.js';
import { setValleyCloudShadows } from '../cloud-shadow.js';
import { VALLEY_TREE_LIGHT } from './fluffy-trees.js';
export const VALLEY_DAY = {
  zenith: '#3589ce', mid: '#50a8dd', horizon: '#a6daec', cloud: '#fffdf8',
  sun: '#fff9e9', sunIntensity: 3.1,          // Painted valley: sun 2.7 against sky 0.3-0.8 (game was 2.5 / 1.25)
  ambient: '#a6c4f4', ambientIntensity: 1.03, // blue skylight fills the shade under the warm sun
};
// Keep the foreground clear and let distant hills blend into the sky, even in high views.
export const VALLEY_FOG = { near: 1000, far: 3920 };

// The game copies "Trees Terrains": raw light values straight to the screen (flight-editor/editor.js), which shows
// every middle tone darker and more saturated. Painted valley turns its light values into screen colours (sRGB);
// so does the valley look, so Painted valley's numbers come out as they do there.
export function setValleyShadows(enabled, light, clouds) {
  setValleyCloudShadows(enabled);
  clouds.procedural.setValleyShadows(enabled);
  VALLEY_TREE_LIGHT.value = enabled ? 1 : 0;
  light.sun.shadow.intensity = enabled ? 0.78 : 1;
  light.sun.shadow.radius = enabled ? 2.7 : light.defaultShadowRadius;
}
export function applyValleyLook(editor, renderer, THREE, world) {
  // 3D grass blades round the camera (valley-grass.js); &grass=0 turns them off
  // Savanna 2 has its own gold blades (savanna-grass.js, "Tall grass"), so this grass only paints the ground under them
  // there: no blades and no Grass button (owner 2026-11-16 "we mixing up grass"); &grass=1 brings the blades back to compare
  const q = new URLSearchParams(location.search), oneGrass = q.get('terrain') === 'island-savanna2' && q.get('grass') !== '1';
  if (world && !window.valleyGrass) { window.valleyGrass = createValleyGrass({ ...world, bladesOff: oneGrass }); if (!oneGrass) createGrassPanel(window.valleyGrass); }
  VALLEY_GROUND.uValleyDepth.value = 1;   // hill light and shade + far haze (valley-ground.js)
  // Painted valley's paint filter over the picture; &paint=0 in the address turns it off (to compare)
  // Savanna painted (island-savanna2): off unless &paint=1, it smeared the grass blades into blotches (owner 2026-11-16 "the grass is rather blurry")
  VALLEY_PAINT.value = q.get('paint') === '0' ? 0 : q.get('paint') === '1' ? 1 : q.get('terrain') === 'island-savanna2' ? 0 : 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  Object.assign(editor.palettes[0], VALLEY_DAY);
  editor.settings.fogNearDist = VALLEY_FOG.near;
  editor.settings.fogFarDist = VALLEY_FOG.far;
  editor.apply();
}
