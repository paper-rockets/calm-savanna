// Original surface treatment. Shares the existing FFT geometry, wake and shoreline field.
// Cellular detail is baked once, rather than searching neighbours at every screen pixel.
import * as THREE from 'three';
export const WATER_STYLES = ['realistic', 'toon'];
export function createToonMask(size = 256) {
  const cells = 8, points = [], data = new Uint8Array(size * size * 4);
  let state = 17491;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < cells * cells; i++) points.push([random(), random()]);
  const wrap = x => (x % cells + cells) % cells;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x / size * cells, py = y / size * cells, ix = Math.floor(px), iy = Math.floor(py);
    let first = Infinity, second = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const point = points[wrap(iy + dy) * cells + wrap(ix + dx)];
      const a = ix + dx + point[0] - px, b = iy + dy + point[1] - py, distance = a * a + b * b;
      if (distance < first) { second = first; first = distance; } else if (distance < second) second = distance;
    }
    const i = (y * size + x) * 4;
    data[i] = Math.round(Math.min(1, (Math.sqrt(second) - Math.sqrt(first)) * 2.4) * 255);
    data[i + 1] = Math.round(Math.min(1, Math.sqrt(first)) * 255);
    data[i + 2] = 128; data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true; texture.needsUpdate = true;
  return texture;
}
