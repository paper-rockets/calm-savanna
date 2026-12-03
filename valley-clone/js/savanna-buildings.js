// Low earthen buildings and shaded shelters, within the planner's existing lots.
// Near meshes and streaming proxies share the same body and roof dimensions.
import { P, shade } from './builder.js';

const SNOW = '#f5f8fb';
const SHADE = '#382b21';
const TAU = Math.PI * 2;

export function savannaMassing(b, s) {
  const base = s.plinth, top = base + s.floorH;
  const roofW = b.w * .98, roofD = b.d * .98;
  const rise = s.roof.type === 'flat' ? .42 : Math.min(b.w, b.d) * s.roof.pitch * .48;
  const veranda = !!s.shadedPorch || b.kind === 'markethall';
  return { base, top, roofW, roofD, rise, veranda,
    wallW: b.w * .82, wallD: b.d * (veranda ? .66 : .82),
    wallZ: veranda ? -b.d * .08 : 0,
    height: top + rise };
}

function roof(B, b, s, m, detail) {
  const { roofW: W, roofD: D, top, rise } = m;
  const color = s.snow ? SNOW : s.roof.color;
  B.mat = detail && !s.snow && s.roof.mat === 'thatch' ? 5 : 0;
  if (s.roof.type === 'cone') {
    // Three bands make a slightly curved straw silhouette, with a substantial eave.
    const bands = detail ? [[1, 0], [.72, .28], [.37, .66], [0, 1]] : [[1, 0], [0, 1]];
    for (let band = 1; band < bands.length; band++) {
      const [a, ya] = bands[band - 1], [c, yc] = bands[band];
      for (let k = 0; k < 16; k++) {
        const p = k * TAU / 16, q = (k + 1) * TAU / 16;
        const point = (angle, r, y) => [Math.sin(angle) * W * r / 2, top + y * rise, Math.cos(angle) * D * r / 2];
        B.quad(point(p, a, ya), point(q, a, ya), point(q, c, yc), point(p, c, yc), shade(color, 1 - (band - 1) * .035), 'solid', false);
      }
    }
    if (detail) {
      B.add(P.cyl16, 0, top - .14, 0, W, .16, D, shade(color, .86));
      B.mat = 3;
      B.cyl(0, top + rise - .03, 0, .09, .19, s.timber, 6);
    }
  } else if (s.roof.type === 'flat') {
    B.box(0, top + .11, 0, W, .22, D, color);
    const lip = .22;
    for (const x of [-1, 1]) B.box(x * (W / 2 - lip / 2), top + .3, 0, lip, .25, D, color);
    for (const z of [-1, 1]) B.box(0, top + .3, z * (D / 2 - lip / 2), W, .25, lip, color);
    if (detail) {
      B.mat = 3;
      for (let x = -W / 2 + .7; x < W / 2; x += 1.3) B.box(x, top - .02, D / 2 - .09, .16, .15, .2, s.timber);
    }
  } else {
    const x = W / 2, z = D / 2, ridge = Math.max(0, (W - D) / 2);
    const a = [-x, top, -z], c = [x, top, -z], d = [x, top, z], e = [-x, top, z];
    const l = [-ridge, top + rise, 0], r = [ridge, top + rise, 0];
    B.quad(a, l, r, c, color, 'solid', false);
    B.quad(e, d, r, l, color, 'solid', false);
    B.tri(a, e, l, shade(color, .96));
    B.tri(c, r, d, shade(color, .96));
    if (detail) {
      B.box(0, top - .10, -z + .09, W, .2, .18, shade(color, .88));
      B.box(0, top - .10, z - .09, W, .2, .18, shade(color, .88));
    }
  }
  B.mat = 0;
}

function body(B, b, s, m, detail) {
  const wall = s.wallCols[0], H = s.floorH;
  B.mat = detail ? 4 : 0;
  if (s.form === 'round') B.add(P.cyl16, 0, m.base, 0, m.wallW, H, m.wallD, wall);
  else if (b.kind !== 'markethall') B.boxB(0, m.base, m.wallZ, m.wallW, H, m.wallD, wall);
  B.mat = detail ? 3 : 0;
  if (m.veranda || b.kind === 'markethall') {
    const count = Math.max(2, Math.ceil(b.w / 4));
    const zs = b.kind === 'markethall' ? [-b.d * .4, b.d * .4] : [b.d * .4];
    for (const z of zs) for (let k = 0; k < count; k++) {
      const x = -b.w * .4 + k * b.w * .8 / (count - 1);
      B.cyl(x, m.base, z, .11, H, s.timber, 8);
    }
    for (const z of zs) B.box(0, m.top - .12, z, b.w * .88, .2, .17, s.timber);
  }
  B.mat = 0;
}

export function buildSavannaProxy(B, b, s) {
  const m = savannaMassing(b, s);
  if (b.kind === 'ruins') {
    for (const side of [-1, 1]) B.boxB(side * b.w * .36, m.base, 0, .45, s.floorH * .6, b.d * .8, s.wallCols[0]);
    B.boxB(0, m.base, -b.d * .36, b.w * .8, s.floorH * .4, .45, s.wallCols[0]);
    return { yr: m.base + s.floorH * .6 };
  }
  body(B, b, s, m, false);
  roof(B, b, s, m, false);
  return { yr: m.height };
}

function opening(B, x, z, angle, y, w, h, s, door = false) {
  B.push(x, 0, z, angle);
  B.mat = 0;
  B.box(0, y + h / 2, .025, w + .14, h + .14, .09, shade(s.wallCols[0], .83));
  B.box(0, y + h / 2, .078, w, h, .035, door ? shade(s.door, .66) : SHADE);
  B.mat = 3;
  if (door) {
    for (let k = 0; k < 5; k++) B.box((k - 2) * w / 5, y + h / 2, .104, .027, h * .94, .025, shade(s.door, 1.15));
    B.box(w * .3, y + h * .48, .14, .12, .07, .05, s.trim);
  } else {
    for (const u of [-1, 1]) B.box(u * w * .27, y + h / 2, .105, .055, h, .06, s.timber);
  }
  B.box(0, y + h + .08, .10, w + .3, .13, .15, s.timber);
  B.mat = 0;
  B.pop();
}

export function buildSavannaBuilding(B, b, s, ctx, T, rng) {
  const m = savannaMassing(b, s), wall = s.wallCols[0];
  // The floor extends to the planned entrance; walls sit back under the eaves.
  B.mat = 4;
  if (s.form === 'round') B.add(P.cyl16, 0, -ctx.drop, 0, b.w * .94, ctx.drop + m.base, b.d * .94, s.plinthCol);
  else B.boxB(0, -ctx.drop, 0, b.w * .96, ctx.drop + m.base, b.d * .96, s.plinthCol);
  B.mat = 0;
  if (b.kind === 'ruins') {
    for (const side of [-1, 1]) {
      B.mat = 4;
      B.boxB(side * b.w * .36, m.base, 0, .45, s.floorH * .6, b.d * .8, wall);
    }
    B.boxB(0, m.base, -b.d * .36, b.w * .8, s.floorH * .4, .45, shade(wall, .94));
    B.mat = 0;
    return { yr: m.base + s.floorH * .6 };
  }
  body(B, b, s, m, true);
  if (s.form === 'round') {
    const rx = m.wallW / 2, rz = m.wallD / 2;
    B.mat = 4;
    B.add(P.cyl16, 0, m.base, 0, m.wallW + .025, .32, m.wallD + .025, shade(wall, .78));
    B.mat = 0;
    opening(B, 0, rz, 0, m.base, 1.05, 1.98, s, true);
    for (const a of [-1.2, 1.2, Math.PI]) {
      const x = rx * Math.sin(a), z = rz * Math.cos(a), angle = Math.atan2(x / (rx * rx), z / (rz * rz));
      opening(B, x, z, angle, m.base + 1.25, s.winW, s.winH, s);
    }
    B.box(0, m.base - .055, (rz + b.d * .49) / 2, 1.45, .11, b.d * .49 - rz, s.plinthCol);
  } else if (b.kind === 'markethall') {
    // Open market shelter with reed screens and shaded counters, without an upper storey.
    B.mat = 3;
    B.box(0, m.base + .72, -b.d * .29, b.w * .72, .14, .8, s.timber);
    for (let x = -b.w * .32; x <= b.w * .32; x += .33) B.cyl(x, m.base, -b.d * .4, .038, s.floorH * .64, shade(s.timber, 1.25), 6);
    B.mat = 0;
  } else {
    const z = m.wallZ + m.wallD / 2;
    const doorX = Math.max(-m.wallW * .3, Math.min(m.wallW * .3, b.doorX || 0));
    opening(B, doorX, z, 0, m.base, 1.1, 2.0, s, true);
    for (const x of [-m.wallW * .29, m.wallW * .29]) if (Math.abs(x - doorX) > 1.2) opening(B, x, z, 0, m.base + 1.18, s.winW, s.winH, s);
    for (const side of [-1, 1]) for (let k = 0; k < Math.max(1, Math.floor(m.wallD / 3)); k++) {
      const zp = m.wallZ - m.wallD * .3 + k * m.wallD * .6 / Math.max(1, Math.floor(m.wallD / 3) - 1);
      opening(B, side * m.wallW / 2, zp, side * Math.PI / 2, m.base + 1.18, s.winW, s.winH, s);
    }
    if (m.veranda) {
      // A low shaded sitting bench; every part remains inside the original lot.
      B.mat = 4;
      B.boxB(-b.w * .28, m.base, b.d * .3, b.w * .25, .42, .48, shade(wall, .9));
      B.mat = 0;
    }
  }
  roof(B, b, s, m, true);
  // Small earthen water/storage jars under the eaves.
  if (b.kind !== 'shed' && rng() < .65) {
    const x = b.w * .28, z = b.d * .36;
    B.sphere(x, m.base + .28, z, .21, .3, .21, rng.pick(T.colors.brick));
    B.cyl(x, m.base + .48, z, .105, .12, shade(wall, .84), 8);
  }
  B.mat = 0;
  return { yr: m.height };
}
