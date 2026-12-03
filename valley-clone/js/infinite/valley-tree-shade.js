// A ground-aligned shadow mask for the Valley's streamed trees. It follows the
// rendered tree positions and adds no draw calls or depth pass.
import * as THREE from 'three';
import { CHUNK } from './chunks-data.js';
import { shapeFor } from './forests.js';
import { stampCloudShadows } from '../cloud-shadow.js';
import { TREE_FAR } from './tree-far-fade.js';

const SIZE = 768, SPAN = 1536, STEP = 96;
const pixels = new Uint8Array(SIZE * SIZE);
const texture = new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RedFormat);
texture.minFilter = texture.magFilter = THREE.LinearFilter;

export const VALLEY_TREE_SHADE = {
  uValleyTreeShade: { value: texture },
  uValleyShadeRect: { value: new THREE.Vector4() },   // x0, z0, 1 / span (0 = off), low sun 0..1 (long warm shadows)
  uValleyTreeFade: TREE_FAR,
};

let previous = null;
export function updateValleyTreeShade(terrain, camera, sun) {
  const rect = VALLEY_TREE_SHADE.uValleyShadeRect.value;
  if (!String(terrain.land.mode).startsWith('island-') || !terrain.treesVisible ||
      terrain.treeShadows === false || terrain.treeBlobsOn === false || sun.y < .03) {   // was .15: off at sunset, exactly when long shadows are wanted (owner 2026-11-22 "missing shadows")
    rect.z = 0;
    return;
  }

  const cx = Math.round(camera.x / STEP) * STEP, cz = Math.round(camera.z / STEP) * STEP;
  const last = previous;
  const moved = !last || Math.abs(camera.x - last.cx) > STEP || Math.abs(camera.z - last.cz) > STEP;
  const sunChanged = !last || sun.dot(last.sun) < .9995;
  const now = performance.now();
  if (moved || sunChanged || last.terrain !== terrain || last.land !== terrain.land ||
      (last.revision !== terrain.valleyShadeRevision && now - last.time > 240)) {
    const x0 = cx - SPAN / 2, z0 = cz - SPAN / 2;
    // low sun (owner 2026-11-22: sunset has no shadows, wants streaks over grass and ground): shadows up to 7 tree
    // heights long (was 2.3), drawn as a row of overlapping rounds so they read as one long streak, and darker
    const low = 1 - Math.min(1, Math.max(0, (sun.y - .12) / .23));   // 1 at sunset, 0 from about 20 degrees up
    const cast = Math.min(2.3 + 4.7 * low, 1 / sun.y);
    const shadows = [];
    for (const chunk of terrain.chunks.values()) {
      if (Math.abs((chunk.cx + .5) * CHUNK - cx) > SPAN / 2 + CHUNK ||
          Math.abs((chunk.cz + .5) * CHUNK - cz) > SPAN / 2 + CHUNK) continue;
      for (const { k, m } of chunk.valleyShadeTrees || []) {
        if ((k >> 1) === 10) continue;  // rocks
        const box = shapeFor(k, 3).boundingBox;
        if (!box || box.max.y < (low > .05 ? 1.2 : 2.5)) continue;   // at a low sun the bushes throw shadows too
        const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * .44;
        for (let i = 0; i < m.length; i += 16) {
          const x = m[i + 12], z = m[i + 14];
          if (x < x0 - 110 || x > x0 + SPAN + 110 || z < z0 - 110 || z > z0 + SPAN + 110) continue;
          const scale = Math.hypot(m[i], m[i + 2]), r = Math.max(1.8, radius * scale * 1.14);
          const reach = box.max.y * m[i + 5] * .68 * cast;
          const dx = -sun.x * reach, dz = -sun.z * reach;
          if (low < .05) shadows.push([x + dx, z + dz, r, r], [x + dx * .42, z + dz * .42, r * .64, r * .64]);
          else {
            const n = Math.min(12, Math.max(3, Math.ceil(reach / (r * .6))));
            for (let s = 1; s <= n; s++) { const t = s / n, rr = r * (.55 + .45 * t); shadows.push([x + dx * t, z + dz * t, rr, rr]); }
          }
        }
      }
    }
    pixels.fill(0);
    stampCloudShadows(pixels, SIZE, x0, z0, SPAN, shadows, .30, low > .05 ? .8 : 1);   // low sun: soft-edged rounds at 80 percent, they overlap into a streak
    texture.needsUpdate = true;
    previous = { cx, cz, x0, z0, sun: sun.clone(), low, terrain, land: terrain.land, revision: terrain.valleyShadeRevision, time: now };
  }
  rect.set(previous.x0, previous.z0, 1 / SPAN, previous.low);
}

export const VALLEY_TREE_SHADE_GLSL = `
uniform sampler2D uValleyTreeShade;
uniform vec4 uValleyShadeRect;
uniform vec2 uValleyTreeFade;
vec3 vgTreeGroundShade(vec3 color, vec2 point) {
  if (uValleyShadeRect.z <= 0.0) return color;
  vec2 uv = (point - uValleyShadeRect.xy) * uValleyShadeRect.z;
  vec2 rim = min(uv, 1.0 - uv);
  float inside = min(rim.x, rim.y);
  if (inside <= 0.0) return color;
  float fade = smoothstep(0.0, 0.12, inside);
  float dist = length(point - cameraPosition.xz);
  fade *= 1.0 - smoothstep(uValleyTreeFade.x, uValleyTreeFade.y, dist);
  float shadow = texture2D(uValleyTreeShade, uv).r * fade;
  // day: cool blue shade; low sun: a darker warm maroon, as in the sunset target painting
  return mix(color, color * mix(vec3(0.36, 0.50, 0.68), vec3(0.20, 0.13, 0.15), uValleyShadeRect.w), shadow);
}
`;
