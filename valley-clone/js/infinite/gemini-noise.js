// High-performance 2D Simplex Noise & Procedural Terrain Generator
// Fast, seedable, zero dependencies.

class SimplexNoise {
  constructor(seed = 1337) {
    this.p = new Uint8Array(256);
    this.perm = new Uint8Array(512);
    this.permMod12 = new Uint8Array(512);
    this.reseed(seed);
  }

  reseed(seed) {
    let s = (seed ^ 0x6a09e667) >>> 0;
    const lcg = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < 256; i++) {
      this.p[i] = i;
    }
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(lcg() * (i + 1));
      const tmp = this.p[i];
      this.p[i] = this.p[j];
      this.p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      this.perm[i] = this.p[i & 255];
      this.permMod12[i] = this.perm[i] % 12;
    }
  }

  noise2D(xin, yin) {
    const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
    const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;

    let n0 = 0, n1 = 0, n2 = 0;

    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = xin - X0;
    const y0 = yin - Y0;

    let i1, j1;
    if (x0 > y0) {
      i1 = 1; j1 = 0;
    } else {
      i1 = 0; j1 = 1;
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

    const grad3 = [
      [1, 1], [-1, 1], [1, -1], [-1, -1],
      [1, 0], [-1, 0], [1, 0], [-1, 0],
      [0, 1], [0, -1], [0, 1], [0, -1]
    ];

    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      t0 *= t0;
      const g = grad3[gi0];
      n0 = t0 * t0 * (g[0] * x0 + g[1] * y0);
    }

    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      t1 *= t1;
      const g = grad3[gi1];
      n1 = t1 * t1 * (g[0] * x1 + g[1] * y1);
    }

    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      t2 *= t2;
      const g = grad3[gi2];
      n2 = t2 * t2 * (g[0] * x2 + g[1] * y2);
    }

    return 70.0 * (n0 + n1 + n2);
  }
}

export class WorldGenerator {
  constructor(seed = 570528) {
    this.seed = seed;
    this.simplex = new SimplexNoise(seed);
    this.mountainNoise = new SimplexNoise(seed + 101);
    this.detailNoise = new SimplexNoise(seed + 202);
    this.riverNoise = new SimplexNoise(seed + 303);
    this.waterHeight = 0;
  }

  setSeed(seed) {
    this.seed = seed;
    this.simplex.reseed(seed);
    this.mountainNoise.reseed(seed + 101);
    this.detailNoise.reseed(seed + 202);
    this.riverNoise.reseed(seed + 303);
  }

  fbm(x, z, octaves = 5, lacunarity = 2.0, gain = 0.5) {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.simplex.noise2D(x * freq, z * freq) * amp;
      max += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / max;
  }

  // Soft, continuous mountain ridge noise
  ridgedFbm(x, z, octaves = 4, lacunarity = 2.0, gain = 0.5) {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
      let n = this.mountainNoise.noise2D(x * freq, z * freq);
      // Continuous smooth ridge curve
      n = 1.0 - Math.abs(n);
      n = n * n;
      sum += n * amp;
      max += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / max;
  }

  getElevation(wx, wz) {
    // 1. Continental landmass scale (smooth 1600m wavelength)
    const cont = this.fbm(wx * 0.00062, wz * 0.00062, 4, 2.0, 0.5);

    // 2. Rolling hills (smooth 420m wavelength)
    const hills = this.fbm(wx * 0.0024, wz * 0.0024, 4, 2.0, 0.48);

    // 3. Mountain ridges (700m wavelength)
    const ridges = this.ridgedFbm(wx * 0.0014, wz * 0.0014, 4, 2.0, 0.5);

    let elevation = 0;

    if (cont < 0) {
      // Gentle slope down into water and shallow seabed
      elevation = cont * 30.0 + hills * 8.0;
    } else {
      // Smooth transition from coastal lowlands to highlands and mountains
      const mountainWeight = Math.max(0.0, Math.min(1.0, (cont - 0.06) / 0.42));
      const mCurve = mountainWeight * mountainWeight * (3.0 - 2.0 * mountainWeight); // Smoothstep

      const plains = cont * 28.0 + hills * 20.0;
      const alpine = ridges * 185.0 * mCurve;
      elevation = plains + alpine;
    }

    // 4. Smooth river valleys: gentle U-shape carving towards sea level
    const river = Math.abs(this.riverNoise.noise2D(wx * 0.0011, wz * 0.0011));
    const riverWidth = 0.075;
    if (river < riverWidth) {
      const t = river / riverWidth;
      const carveFactor = (1.0 - t * t * (3.0 - 2.0 * t)); // Smoothstep
      const targetWater = Math.max(elevation, -3.0);
      elevation -= (targetWater - (-3.0)) * carveFactor * 0.72;
    }

    return elevation;
  }

  getNormal(wx, wz, eps = 2.5) {
    const hL = this.getElevation(wx - eps, wz);
    const hR = this.getElevation(wx + eps, wz);
    const hD = this.getElevation(wx, wz - eps);
    const hU = this.getElevation(wx, wz + eps);

    const nx = hL - hR;
    const ny = 2.0 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz);
    return {
      x: nx / len,
      y: ny / len,
      z: nz / len,
      slope: 1.0 - (ny / len)
    };
  }
}
