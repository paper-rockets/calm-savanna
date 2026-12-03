// Seeded random numbers and smooth noise. Same seed = same village, every time.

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
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.weighted = obj => {
    let tot = 0;
    for (const k in obj) tot += obj[k];
    let x = r() * tot;
    for (const k in obj) { x -= obj[k]; if (x <= 0) return k; }
    return Object.keys(obj)[0];
  };
  r.shuffle = arr => {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  };
  return r;
}

function strHash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761);
  return h | 0;
}

export function hash(...vals) {
  let h = 2166136261 >>> 0;
  for (const v of vals) {
    const n = typeof v === 'string' ? strHash(v) : (v | 0);
    h ^= n; h = Math.imul(h, 16777619);
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  }
  return h >>> 0;
}

export function makeNoise(seed) {
  const r = makeRng(seed);
  const p = new Uint8Array(512);
  const base = r.shuffle([...Array(256).keys()]);
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  function n2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y);
    const xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255;
    const g = (i, j, dx, dy) => { const k = G[p[p[xi + i] + yi + j] & 7]; return k[0] * dx + k[1] * dy; };
    const u = fade(xf), v = fade(yf);
    const a = g(0, 0, xf, yf), b = g(1, 0, xf - 1, yf), c = g(0, 1, xf, yf - 1), d = g(1, 1, xf - 1, yf - 1);
    const top = a + (b - a) * u, bot = c + (d - c) * u;
    return top + (bot - top) * v;
  }
  function fbm(x, y, oct = 4) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * n2(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; }
    return s / n;
  }
  return { n2, fbm };
}
