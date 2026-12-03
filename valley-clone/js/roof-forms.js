// Additional roof silhouettes used by buildings.js. Geometry only: no dice or layout changes.
const SNOW = '#f5f8fb';
export const roofTextureId = mat => ({ slate: 1, tile: 2, shingle: 3, thatch: 5, turf: 1, copper: 1 }[mat] ?? 0);

function quad(B, a, b, c, d, color) {
  B.quad(a, b, c, d, color, 'solid', false);
}

export function mansardRoof(B, L, S, y0, r, s) {
  const ov = Math.min(0.45, r.ov || 0.25);
  const hx = L / 2 + ov, hz = S / 2 + ov;
  const kx = L * 0.43, kz = S * 0.38;
  const tx = L * 0.25, tz = S * 0.12;
  const ye = y0 - ov * 1.3;
  const yk = y0 + Math.min(2.35, Math.max(1.35, S * 0.52));
  const yr = yk + Math.min(0.9, Math.max(0.5, S * 0.2));
  const color = s.snow ? SNOW : r.color;
  const lower = [
    [[-hx, ye, hz], [hx, ye, hz], [kx, yk, kz], [-kx, yk, kz]],
    [[hx, ye, -hz], [-hx, ye, -hz], [-kx, yk, -kz], [kx, yk, -kz]],
    [[hx, ye, hz], [hx, ye, -hz], [kx, yk, -kz], [kx, yk, kz]],
    [[-hx, ye, -hz], [-hx, ye, hz], [-kx, yk, kz], [-kx, yk, -kz]],
  ];
  const upper = [
    [[-kx, yk, kz], [kx, yk, kz], [tx, yr, tz], [-tx, yr, tz]],
    [[kx, yk, -kz], [-kx, yk, -kz], [-tx, yr, -tz], [tx, yr, -tz]],
    [[kx, yk, kz], [kx, yk, -kz], [tx, yr, -tz], [tx, yr, tz]],
    [[-kx, yk, -kz], [-kx, yk, kz], [-tx, yr, tz], [-tx, yr, -tz]],
  ];
  const original = B.mat;
  B.mat = roofTextureId(r.mat);
  for (const face of lower) quad(B, ...face, color);
  for (const face of upper) quad(B, ...face, color);
  B.mat = original;
  B.box(0, yr + 0.06, 0, tx * 2 + 0.12, 0.14, tz * 2 + 0.12, s.snow ? SNOW : color);
  return { yr: yr + 0.14, ye, rise: yr - y0, hs: hz };
}
