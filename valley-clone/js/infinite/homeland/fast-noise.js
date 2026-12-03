// Fast deterministic random number generator and smooth 2D gradient noise.
// Designed for high performance, low memory overhead, and running in Web Workers.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const r = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + r() * (b - a);
  r.int = (a, b) => Math.floor(a + r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.shuffle = arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  return r;
}

export function hash2D(x, z, seed = 0) {
  let h = (seed ^ (x * 374761393) ^ (z * 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function makeNoise(seed) {
  const rng = makeRng(seed);
  const p = new Uint8Array(512);
  const perm = rng.shuffle([...Array(256).keys()]);
  for (let i = 0; i < 512; i++) {
    p[i] = perm[i & 255];
  }

  // 8 direction unit gradients
  const gx = new Float32Array([1, -1, 1, -1, 1.414, -1.414, 0, 0]);
  const gy = new Float32Array([1, 1, -1, -1, 0, 0, 1.414, -1.414]);

  function n2(x, y) {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const xf = x - X;
    const yf = y - Y;
    const xi = X & 255;
    const yi = Y & 255;

    // quintic fade curve
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);

    const g00 = p[p[xi] + yi] & 7;
    const g10 = p[p[xi + 1] + yi] & 7;
    const g01 = p[p[xi] + yi + 1] & 7;
    const g11 = p[p[xi + 1] + yi + 1] & 7;

    const d00 = gx[g00] * xf + gy[g00] * yf;
    const d10 = gx[g10] * (xf - 1) + gy[g10] * yf;
    const d01 = gx[g01] * xf + gy[g01] * (yf - 1);
    const d11 = gx[g11] * (xf - 1) + gy[g11] * (yf - 1);

    const x1 = d00 + (d10 - d00) * u;
    const x2 = d01 + (d11 - d01) * u;
    return x1 + (x2 - x1) * v;
  }

  function fbm(x, y, octaves = 4, persistence = 0.5, lacunarity = 2.0) {
    let total = 0;
    let amp = 1;
    let freq = 1;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
      total += n2(x * freq + i * 17.3, y * freq - i * 9.1) * amp;
      max += amp;
      amp *= persistence;
      freq *= lacunarity;
    }
    return total / max;
  }

  return { n2, fbm };
}
