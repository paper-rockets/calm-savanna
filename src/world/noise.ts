/**
 * Deterministic Noise & Multi-fractal Library for Procedural World Generation
 * Includes:
 *  - Deterministic Mulberry32 PRNG
 *  - Fast 2D Simplex Noise
 *  - Fractional Brownian Motion (fBm)
 *  - Ridged Multifractal Noise (sharp mountain crests & arêtes)
 *  - Billow Noise (rolling foothills)
 *  - Iterative 2D Domain Warping (natural coastlines & fluid geological patterns)
 */

// Mulberry32 deterministic pseudo-random number generator
export function createRNG(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return function (): number {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 12 2D gradient vectors for Simplex noise
const GRAD2_X = new Float32Array([1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0]);
const GRAD2_Y = new Float32Array([1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1]);

// Skewing and unskewing factors for 2D Simplex
const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;

export class SimplexNoise {
  private perm: Uint8Array = new Uint8Array(512);
  private permMod12: Uint8Array = new Uint8Array(512);

  constructor(seed: number = 1337) {
    this.reseed(seed);
  }

  public reseed(seed: number): void {
    const rng = createRNG(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      p[i] = i;
    }
    // Fisher-Yates shuffle
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      const val = p[i & 255];
      this.perm[i] = val;
      this.permMod12[i] = val % 12;
    }
  }

  /**
   * Evaluates 2D Simplex noise at coordinates (x, y).
   * Return value is strictly in [-1, 1].
   */
  public noise2D(xin: number, yin: number): number {
    // Skew input space to determine which simplex cell we're in
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = xin - X0;
    const y0 = yin - Y0;

    // Determine which simplex triangle we are in (upper or lower)
    let i1 = 0;
    let j1 = 0;
    if (x0 > y0) {
      i1 = 1;
      j1 = 0;
    } else {
      i1 = 0;
      j1 = 1;
    }

    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1.0 + 2.0 * G2;
    const y2 = y0 - 1.0 + 2.0 * G2;

    const ii = i & 255;
    const jj = j & 255;
    const gi0 = this.permMod12[ii + this.perm[jj]];
    const gi1 = this.permMod12[ii + i1 + this.perm[jj + j1]];
    const gi2 = this.permMod12[ii + 1 + this.perm[jj + 1]];

    // Contributions from the three corners
    let n0 = 0.0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      t0 *= t0;
      n0 = t0 * t0 * (GRAD2_X[gi0] * x0 + GRAD2_Y[gi0] * y0);
    }

    let n1 = 0.0;
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      t1 *= t1;
      n1 = t1 * t1 * (GRAD2_X[gi1] * x1 + GRAD2_Y[gi1] * y1);
    }

    let n2 = 0.0;
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      t2 *= t2;
      n2 = t2 * t2 * (GRAD2_X[gi2] * x2 + GRAD2_Y[gi2] * y2);
    }

    // Scale result to stay within [-1, 1]
    return 70.0 * (n0 + n1 + n2);
  }
}

/**
 * Fractional Brownian Motion (fBm)
 * Normalizes output into [-1, 1].
 */
export function fbm2D(
  noise: SimplexNoise,
  x: number,
  y: number,
  octaves: number = 5,
  lacunarity: number = 2.0,
  persistence: number = 0.5
): number {
  let total = 0;
  let frequency = 1.0;
  let amplitude = 1.0;
  let maxAmp = 0;

  for (let i = 0; i < octaves; i++) {
    total += noise.noise2D(x * frequency, y * frequency) * amplitude;
    maxAmp += amplitude;
    frequency *= lacunarity;
    amplitude *= persistence;
  }

  return maxAmp > 0 ? total / maxAmp : 0;
}

/**
 * Ridged Multifractal Noise
 * Creates sharp, jagged mountain backbones, sharp knife-edge arêtes and peaks.
 * Returns value generally in [0, 1].
 */
export function ridged2D(
  noise: SimplexNoise,
  x: number,
  y: number,
  octaves: number = 5,
  lacunarity: number = 2.0,
  persistence: number = 0.5,
  offset: number = 1.0,
  gain: number = 2.0
): number {
  let result = 0;
  let frequency = 1.0;
  let amplitude = 0.5;
  let weight = 1.0;
  let maxAmp = 0;

  for (let i = 0; i < octaves; i++) {
    let signal = noise.noise2D(x * frequency, y * frequency);
    signal = Math.abs(signal);
    signal = offset - signal;
    signal *= signal; // sharp ridge inversion
    signal *= weight;
    weight = Math.min(1.0, Math.max(0.0, signal * gain));

    result += signal * amplitude;
    maxAmp += amplitude;
    frequency *= lacunarity;
    amplitude *= persistence;
  }

  return maxAmp > 0 ? Math.min(1.0, Math.max(0.0, result / maxAmp)) : 0;
}

/**
 * Billow Noise
 * Produces puffy, cloud/hill-like shapes. Returns [0, 1].
 */
export function billow2D(
  noise: SimplexNoise,
  x: number,
  y: number,
  octaves: number = 4,
  lacunarity: number = 2.0,
  persistence: number = 0.5
): number {
  let total = 0;
  let frequency = 1.0;
  let amplitude = 1.0;
  let maxAmp = 0;

  for (let i = 0; i < octaves; i++) {
    const signal = Math.abs(noise.noise2D(x * frequency, y * frequency));
    total += signal * amplitude;
    maxAmp += amplitude;
    frequency *= lacunarity;
    amplitude *= persistence;
  }

  return maxAmp > 0 ? total / maxAmp : 0;
}

/**
 * Domain Warping
 * Distorts coordinate space using secondary noise samples.
 * Breaks repetitive patterns and forms organic coastlines and serpentine valleys.
 */
export function domainWarp2D(
  noiseWarpX: SimplexNoise,
  noiseWarpY: SimplexNoise,
  x: number,
  y: number,
  frequency: number,
  strength: number
): { x: number; y: number } {
  const dx = noiseWarpX.noise2D(x * frequency, y * frequency) * strength;
  const dy = noiseWarpY.noise2D((x + 17.3) * frequency, (y + 31.7) * frequency) * strength;
  return { x: x + dx, y: y + dy };
}

/**
 * Two-stage Domain Warping
 * Highly organic geological distortion for continental boundaries and river networks.
 */
export function domainWarp2Stage(
  noise1: SimplexNoise,
  noise2: SimplexNoise,
  x: number,
  y: number,
  freq1: number,
  strength1: number,
  freq2: number,
  strength2: number
): { x: number; y: number } {
  // First warp stage
  const qx = noise1.noise2D(x * freq1, y * freq1) * strength1;
  const qy = noise2.noise2D((x + 5.2) * freq1, (y + 1.3) * freq1) * strength1;

  // Second warp stage sampled at p + q
  const rx = noise1.noise2D((x + qx + 1.7) * freq2, (y + qy + 9.2) * freq2) * strength2;
  const ry = noise2.noise2D((x + qx + 8.3) * freq2, (y + qy + 2.8) * freq2) * strength2;

  return { x: x + rx, y: y + ry };
}
