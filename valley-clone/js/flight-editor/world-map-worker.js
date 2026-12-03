// Exact world-map pixels are prepared away from the animation thread.
import { makeLand } from '../infinite/land.js';

export function sampleWorldMap(land, centerX, centerZ, span, size = 256) {
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const wx = centerX + (x / (size - 1) - .5) * span;
    const wz = centerZ + (z / (size - 1) - .5) * span;
    const h = land.height(wx, wz), i = (z * size + x) * 4;
    const color = h < 0 ? [25, Math.max(63, 123 + h * .25), Math.max(94, 163 + h * .25)] :
      h > 360 ? [221, 225, 216] : h > 160 ? [125, 143, 105] :
      h > 3 ? [111 + Math.sin(wx * .003) * 12, 156 + Math.cos(wz * .003) * 12, 76] : [218, 204, 156];
    pixels[i] = color[0]; pixels[i + 1] = color[1]; pixels[i + 2] = color[2]; pixels[i + 3] = 255;
  }
  return pixels;
}

export function createMapSampler() {
  let land = null, worldKey = '';
  return request => {
    const m = request;
    const nextWorldKey = `${m.worldVersion}:${m.seed}:${m.mode}`;
    if (!land || nextWorldKey !== worldKey) {
      land = makeLand(m.seed, m.mode, m.continentData);
      worldKey = nextWorldKey;
    }
    land.use?.setTune(m.tune);
    land.use?.setStyle(m.style || null);
    land.stamps.length = 0;
    land.stamps.push(...m.stamps);
    land.stampsChanged?.();
    return {id:m.id, key:m.key, centerX:m.centerX, centerZ:m.centerZ, span:m.span,
      pixels:sampleWorldMap(land, m.centerX, m.centerZ, m.span)};
  };
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof document === 'undefined') {
  const sample = createMapSampler();
  self.onmessage = ({data:m}) => {
    try { const result = sample(m); self.postMessage(result, [result.pixels.buffer]); }
    catch (error) { self.postMessage({id:m.id, key:m.key, error:String(error)}); }
  };
}
