// NEAR GROUND PICTURE (pure data, runs in near-atlas-worker.js): the real ground colour at 1 m per dot near the
// camera, but only where it matters from the air: farm fields and lake shores. The ground pieces carry their colour
// on points 4-16 m apart, so field edges and the wet shore band came out blurred when seen from high up (user
// recording 2026-10-10). Made per 64 m block: an 8 m grid first; only 8 m cells whose corners differ (an edge,
// a shore) are worked out dot by dot, the rest are filled smoothly from their corners.
// Stored premultiplied linear colour like the far ground picture (aerial-look.js): rgb * cover, cover.
import { ROAD_LINEAR,ROAD_NEAR_COVER } from './road-palette.js';
import { tarnDistance } from './valley-shape.js';
export const NEAR_BLOCK = 64;

// one 64 m block with its corner at (bx, bz); step = metres per dot. Returns RGBA bytes (B x B) or null (nothing to draw)
export function nearBlock(land, bx, bz, step) {
  const BLOCK = NEAR_BLOCK, B = Math.round(BLOCK / step), C = Math.max(1, Math.round(8 / step)), G = B / C + 1;
  let want = !!land.stampsNearFarm?.(bx + BLOCK / 2, bz + BLOCK / 2)?.length;
  // lands with fields of their own away from any village (the valley island, sandbox-land.js)
  if (!want && land.fieldsNear) want = !!land.fieldsNear(bx + BLOCK / 2, bz + BLOCK / 2);
  // the lake index reaches 25 m past every shore, so 3 x 3 points per 64 m block find every shore band
  if (!want && land.lakeNear) for (let q = 0; q < 9 && !want; q++) want = !!land.lakeNear(bx + (q % 3) * 32, bz + Math.floor(q / 3) * 32);
  // Savanna painted: its soft shore cover (put below) reaches 1.38 pond sizes, past the lake index's 25 m, so a block
  // there could be left out while its neighbour was drawn, and the cover stopped on the block's straight edge
  // (owner 2026-11-21: straight seams round the waterhole). Any block within reach of that cover is drawn.
  if (!want && land.mode === 'island-savanna2') for (let q = 0; q < 9 && !want; q++) want = tarnDistance(bx + (q % 3) * 32, bz + Math.floor(q / 3) * 32) < 2.2;
  // sea coasts: the pale boulder band, sand pockets and rocks in the shallows need 1 m dots too (coast pictures 2026-10-10)
  if (!want && land.natural) {
    let lo = 1e9, hi = -1e9;
    for (let q = 0; q < 9; q++) { const h = land.natural(bx + (q % 3) * 32, bz + Math.floor(q / 3) * 32); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    want = (lo < 3 && hi > -8) || (hi - lo > 24 && hi > 8);
  }
  // roads and rivers keep the far picture's soft painted band (8 m soft, same colours and widths as horizon-data.js):
  // without it only the thin hard-edged road strip was left near the camera (user: "roads are too crisp")
  const road = land.roads?.near(bx + BLOCK / 2, bz + BLOCK / 2, 70), river = land.rivers?.near(bx + BLOCK / 2, bz + BLOCK / 2, 80);
  if (!want && !road && !river) return null;
  const px = new Uint8Array(B * B * 4), grid = new Float32Array(G * G * 6), out = [0, 0, 0, 0];
  const band = (road || river) ? new Float32Array(G * G * 2) : null;
  if (band) for (let gj = 0; gj < G; gj++) for (let gi = 0; gi < G; gi++) {
    const x = bx + gi * C * step + step / 2, z = bz + gj * C * step + step / 2, k = (gj * G + gi) * 2;
    if (road) { const rd = land.roads.near(x, z, 14); if (rd) band[k] = Math.min(1, Math.max(0, (rd.w * .5 + 4 - rd.d) / 8)) * ROAD_NEAR_COVER; }
    if (river) { const rv = land.rivers.near(x, z, 24); if (rv) band[k + 1] = Math.min(1, Math.max(0, (Math.max(rv.hw * 1.3, 5) + 3 - rv.d) / 6)); }
  }
  if (!want) {   // road / river only: just the soft band over the ground's own colour
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) paintBand(px, B, i, j, C, G, band, true);
    return px;
  }
  // ground colour as the ground pieces show it, fields framed by a darker hedge / wall line like the far picture
  const sample = (x, z, h, slope) => {
    const s = land.surface(x, z, h, slope);
    let r = s.r, g = s.g, b = s.b;
    if (s.crop) {
      const l = r * .2126 + g * .7152 + b * .0722, e = .74 + .26 * Math.min(1, Math.max(0, ((s.edgeD ?? 9) - .5) / 5));
      r = (r + (l - r) * .15) * e; g = (g + (l - g) * .15) * e; b = (b + (l - b) * .15) * e;
    }
    out[0] = r; out[1] = g; out[2] = b; out[3] = s.crop ? (s.edgeD ?? 99) : 99;   // [3] = metres to the field edge
    return out;
  };
  // Savanna painted (island-savanna2): the picture only covers the shore band and low wet ground, fading out softly
  // away from it; drawn over whole 64 m blocks, its plainer ground colour showed as a dark square round the pond
  // (owner 2026-11-16). Other lands: every dot fully covered, as before.
  const soft = land.mode === 'island-savanna2';
  const put = (i, j, r, g, b, h) => {
    const k = (j * B + i) * 4;
    let a = 1;
    if (soft) {
      const x = bx + (i + .5) * step, z = bz + (j + .5) * step, t = tarnDistance(x, z);
      const shore = 1 - Math.min(1, Math.max(0, (t - 1.08) / .3)), low = 1 - Math.min(1, Math.max(0, (h - 3) / 4));
      a = Math.max(shore, low); a = a * a * (3 - 2 * a);
    }
    px[k] = Math.max(0, Math.min(255, Math.round(r * a * 255))); px[k + 1] = Math.max(0, Math.min(255, Math.round(g * a * 255)));
    px[k + 2] = Math.max(0, Math.min(255, Math.round(b * a * 255))); px[k + 3] = Math.round(a * 255);   // premultiplied
  };
  // the 8 m grid: real heights and slopes; dots in between use heights blended from their cell's corners
  for (let gj = 0; gj < G; gj++) for (let gi = 0; gi < G; gi++) {
    const x = bx + gi * C * step + step / 2, z = bz + gj * C * step + step / 2;
    const h = land.height(x, z), slope = Math.hypot(land.height(x + 2, z) - h, land.height(x, z + 2) - h) / 2;
    const v = sample(x, z, h, slope), k = (gj * G + gi) * 6;
    grid[k] = v[0]; grid[k + 1] = v[1]; grid[k + 2] = v[2]; grid[k + 3] = v[3]; grid[k + 4] = h; grid[k + 5] = slope;
  }
  for (let cj = 0; cj < G - 1; cj++) for (let ci = 0; ci < G - 1; ci++) {
    const a = (cj * G + ci) * 6, b = a + 6, c = a + G * 6, d = c + 6;
    let diff = 0;
    for (let q = 0; q < 3; q++) diff = Math.max(diff, Math.max(grid[a + q], grid[b + q], grid[c + q], grid[d + q]) - Math.min(grid[a + q], grid[b + q], grid[c + q], grid[d + q]));
    const edge = Math.min(grid[a + 3], grid[b + 3], grid[c + 3], grid[d + 3]) < 9;
    const i0 = ci * C, j0 = cj * C, smooth = diff < .025 && !edge;
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
      const u = i / C, w = j / C, A = (1 - u) * (1 - w), Bw = u * (1 - w), Cw = (1 - u) * w, D = u * w;
      const mixq = q => grid[a + q] * A + grid[b + q] * Bw + grid[c + q] * Cw + grid[d + q] * D;
      if (smooth) put(i0 + i, j0 + j, mixq(0), mixq(1), mixq(2), mixq(4));
      else { const v = sample(bx + (i0 + i + .5) * step, bz + (j0 + j + .5) * step, mixq(4), mixq(5)); put(i0 + i, j0 + j, v[0], v[1], v[2], mixq(4)); }
    }
  }
  if (band) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) paintBand(px, B, i, j, C, G, band, false);
  return px;
}
const ROAD = ROAD_LINEAR, RIVER = [.075, .27, .34];
// paint the soft road / river band (blended from the 8 m grid) over dot (i, j); alone = nothing under it yet
function paintBand(px, B, i, j, C, G, band, alone) {
  const ci = Math.min(G - 2, Math.floor(i / C)), cj = Math.min(G - 2, Math.floor(j / C)), u = i / C - ci, w = j / C - cj;
  const a = (cj * G + ci) * 2, b = a + 2, c = a + G * 2, d = c + 2, A = (1 - u) * (1 - w), Bw = u * (1 - w), Cw = (1 - u) * w, D = u * w;
  const k = (j * B + i) * 4;
  let r = alone ? 0 : px[k] / 255, g = alone ? 0 : px[k + 1] / 255, bl = alone ? 0 : px[k + 2] / 255, al = alone ? 0 : px[k + 3] / 255;
  for (const [q, col] of [[0, ROAD], [1, RIVER]]) {
    const t = band[a + q] * A + band[b + q] * Bw + band[c + q] * Cw + band[d + q] * D;
    if (t <= 0) continue;
    r = col[0] * t + r * (1 - t); g = col[1] * t + g * (1 - t); bl = col[2] * t + bl * (1 - t); al = t + al * (1 - t);   // premultiplied "over"
  }
  px[k] = Math.round(r * 255); px[k + 1] = Math.round(g * 255); px[k + 2] = Math.round(bl * 255); px[k + 3] = Math.round(al * 255);
}
