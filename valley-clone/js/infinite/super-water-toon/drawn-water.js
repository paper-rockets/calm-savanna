// Streaming terrain callback; original wave/shallow/shore calculations are unchanged.
// Height of the water as the Toon water shader DRAWS it, for things that float near the island.
// The vertex shader (pro/js/ocean-material.js VERT) shrinks the FFT waves in shallow water
// (x0.15 at 0.5 m deep up to x1 at 14 m) and adds the shore waves (water-glsl.js shoreWave, Toon =
// no SMOOTH_SHORE, SAFE_HASH noise). ocean.surfaceAt alone is the open-sea height, so near the beach
// a floating thing rose and sank with waves about 5x bigger than the drawn ones.
// Ship wake height is not included.
export function createDrawnWater(ocean, terrain, mapSize, sampleTerrain) {
  const u = ocean.uniforms, data = terrain.data, res = terrain.res;
  const fract = v => v - Math.floor(v);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a)/(b - a))); return t*t*(3 - 2*t); };
  // safeHash from water-glsl.js
  function hash(x, y) {
    let a = fract(x*0.1031), b = fract(y*0.1031), c = fract(x*0.1031);
    const d = a*(b + 33.33) + b*(c + 33.33) + c*(a + 33.33);
    a += d; b += d; c += d;
    return fract((a + b)*c);
  }
  function noise(x, y) {
    const ix = Math.floor(x), iz = Math.floor(y);
    let fx = x - ix, fz = y - iz; fx = fx*fx*(3 - 2*fx); fz = fz*fz*(3 - 2*fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return (a + (b - a)*fx)*(1 - fz) + (c + (d - c)*fx)*fz;
  }
  // terrainAt: bilinear like the GPU texture, x = ground height, y = distance to the shore
  function terrainAt(x, z) {
    if (sampleTerrain) return sampleTerrain(x, z);
    const ux = x/mapSize + 0.5, uz = z/mapSize + 0.5;
    if (ux < 0 || uz < 0 || ux > 1 || uz > 1) return [-60, 1000];
    const px = Math.min(Math.max(ux*res - 0.5, 0), res - 1.001), pz = Math.min(Math.max(uz*res - 0.5, 0), res - 1.001);
    const ix = Math.floor(px), iz = Math.floor(pz), fx = px - ix, fz = pz - iz, out = [0, 0];
    for (let ch = 0; ch < 2; ch++) {
      const g = (i, j) => data[((iz + j)*res + ix + i)*4 + ch];
      out[ch] = (g(0, 0)*(1 - fx) + g(1, 0)*fx)*(1 - fz) + (g(0, 1)*(1 - fx) + g(1, 1)*fx)*fz;
    }
    const edge = smooth(0.45, 0.5, Math.max(Math.abs(ux - 0.5), Math.abs(uz - 0.5)));
    return [out[0] + (-60 - out[0])*edge, out[1] + (1000 - out[1])*edge];
  }
  function shoreHeight(x, z, gh, sd, t) {
    const amp = u.uShoreAmp.value, period = u.uShorePeriod.value, d = Math.max(-gh, 0);
    if (sd > 95 || sd < -1 || amp <= 0) return 0;
    const wob = (noise(x*0.015 + 2.3, z*0.015 + 2.3) - 0.5)*1.55;   // = Astra's single-noise shorePhase (water-glsl.js, 2026-10-13)
    const ph = t/period + 0.31*Math.sqrt(Math.max(sd, 0) + 1) + wob, f = fract(ph);
    const shape = Math.max(Math.exp(-f*4.5), Math.pow(smooth(0.78, 1, f), 2));
    const env = smooth(95, 45, sd);
    const nWave = noise(x*0.024 + ph*0.22 + t*0.015, z*0.024 - ph*0.15), sets = 0.45 + 0.55*nWave;   // one noise for sets + sections
    const shoal = Math.min(Math.max(Math.pow(4/Math.max(d, 0.8), 0.35), 1), 1.8)*(0.45 + 0.55*smooth(0.2, 1.4, d));
    const secs = smooth(0.28, 0.62, nWave);
    return amp*env*sets*shoal*(0.12 + 0.88*secs)*(shape - 0.18);
  }
  function heightAt(x, z, t) {
    const [gh, sd] = terrainAt(x, z);
    const shallow = 0.15 + 0.85*smooth(0.5, 14, -gh);
    return ocean.surfaceAt(x, z, t)*shallow + shoreHeight(x, z, gh, sd, t);
  }
  return { heightAt, terrainAt };
}
