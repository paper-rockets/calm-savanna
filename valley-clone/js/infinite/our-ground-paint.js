// The sandbox's ground paint for OUR clipmap ground (Gemini Terrain), worked out right here, per point, with no
// chunk pieces: the valley island's own colour rule (sandbox-land.js IslandWorld.getSurface: meadow greens, sand,
// rock on steep faces) and its field rule (sandbox-land.js farm(): gold / olive parcels with ragged grass strips).
// About 15-20 microseconds a point, against 2.5 ms for the sandbox's full land.surface() (towns, roads, rivers...).
// Left out for now: wet ground by rivers and the tarn, road and village ground (owner to say if missed).
import { coastalPaintWeight } from './coastal-profile.js';
import { paintDiffs, SINK } from './chunks-data.js';
import { toValley, fieldsAt, riverDistance, tarnDistance } from './valley-shape.js';

const ATTRS = [['color', 3], ['aMix', 3], ['aField', 3], ['aRockD', 3], ['aSandD', 3], ['aCoast', 1], ['aBeach', 1]];
const lin = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => (v / 255) ** 2.2); };
const GOLD = lin('#e5ba49'), OLIVE = lin('#99ae43');
const FIELD_L = 285, FIELD_W = 210; // sandbox-land.js fieldLength / fieldWidth

export function groundPaint(getLand) {
  const hAt = (x, z) => { const L = getLand(); return L.height(x, z) - L.cover(x, z) * (L.mode === 'endless' ? 0.08 : SINK); };
  // sandbox-land.js farm(), unchanged in meaning
  function farm(M, x, z, h, slope) {
    if (h < 4 || slope > 0.56 || fieldsAt(x, z) < 0.08 || riverDistance(x, z) < 45 || tarnDistance(x, z) < 2.4) return null;
    const [vu, vv] = toValley(x, z), u = vu + 0.22 * vv, v = vv - 0.12 * vu, i = Math.floor(u / FIELD_L), j = Math.floor(v / FIELD_W);
    const cu = ((i + 0.5) * FIELD_L - 0.22 * (j + 0.5) * FIELD_W) / 1.0264, cv = (j + 0.5) * FIELD_W + 0.12 * cu;
    if (fieldsAt(0.6 * cu - 0.8 * cv, 0.8 * cu + 0.6 * cv) < 0.48) return null;
    const a = u - i * FIELD_L, b = v - j * FIELD_W, edge = Math.min(a, FIELD_L - a, b, FIELD_W - b);
    // 2026-11-16: soft, wavy field edge (was a hard cut): the edge line wanders by several metres (slow waves) and the
    // field colour fades in over about 16 m instead of switching at once.
    const wave = M.nFine.n2(x / 24, z / 24) * 1.4 + M.nFine.n2(x / 61 + 9, z / 61 - 4) * 2 + M.nFine.n2(x / 7 - 3, z / 7 + 5) * 0.55
      + M.nFine.n2(x / 110 + 3, z / 110 - 7) * 6 + M.nFine.n2(x / 38 - 5, z / 38 + 2) * 3;
    const t = (edge - (6 + wave)) / 16 + 0.5;
    if (t <= 0) return null;
    const w = t >= 1 ? 1 : t * t * (3 - 2 * t);
    return { gold: ((i + j) % 3 + 3) % 3 !== 0, w };
  }
  const drk = new Float32Array(3), dsd = new Float32Array(3);
  return {
    heightAt: hAt,
    extra: {
      attrs: ATTRS,
      stride: 17,
      // Savanna 2 only: each ground ring's paint blends into the coarser ring's at their border (our-ground.js), so
      // they do not meet on a straight edge in two slightly different colours (owner 2026-11-21)
      blendParent: () => getLand()?.mode === 'island-savanna2',
      fill(x, z, h, out, slope) {
        const L = getLand(), M = L.macro;
        let s = M.getSurface(x, z, h, slope, NaN);
        let r = s.r, g = s.g, b = s.b, crop = false;
        const f = (s.rock || 0) < 0.25 && !String(L.mode).startsWith('island-savanna') ? farm(M, x, z, h, slope) : null;   // savanna island: no fields
        if (f) {
          const c0 = f.gold ? GOLD : OLIVE, w = f.w, c = [r + (c0[0] - r) * w, g + (c0[1] - g) * w, b + (c0[2] - b) * w];
          r = c[0]; g = c[1]; b = c[2]; crop = w > 0.5; s = { ...s, r, g, b, landCol: c, groundCol: c };   // a copy: the land may reuse its record
        }
        out[0] = r; out[1] = g; out[2] = b;
        const rock = s.rock || 0, sand = s.sand || 0;
        out[3] = Math.max(0, 1 - rock - sand); out[4] = rock; out[5] = sand;
        out[6] = crop ? 0.92 : 0; out[7] = crop ? 0.39 : 0; out[8] = crop ? -(0.001 + 0.7) : 0;
        drk.fill(0); dsd.fill(0);
        paintDiffs(s, r, g, b, drk, dsd, 0);
        out[9] = drk[0]; out[10] = drk[1]; out[11] = drk[2]; out[12] = dsd[0]; out[13] = dsd[1]; out[14] = dsd[2];
        out[15] = coastalPaintWeight(M, x, z);
        out[16] = s.beach || 0;
      },
    },
  };
}
