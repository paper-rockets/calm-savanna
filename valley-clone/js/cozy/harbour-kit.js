// Extra parts for the harbour-town houses (reference\harbour-houses-sheet.webp).
// Everything is geometry built with the shared architecture kit, same look as the rest.
import * as THREE from 'three';
import { P, shade, mix } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { flowerBox } from './details.js';

const { C, TILE, rounded, beam, wallFaces, quoins, plasterWear, paneWindow } = K;
export const IRON = '#3c4646';

// Painted wall colours taken from the reference sheet.
export const WALLS = {
  cream: ['#f2e4c8', '#efdfc0', '#f4e9d4'], pink: ['#e5978a', '#df8c7d', '#e9a395'],
  blue: ['#a8c3dc', '#9cbad6', '#b0c8de'], teal: ['#a3c8c1', '#97c0b9', '#abccc4'],
  yellow: ['#efd590', '#ebcf86', '#f1da9d'], green: ['#a5ceae', '#99c6a4'], white: ['#ece6da', '#e5dfd1']
};
export const SHUTTERS = { blue: ['#4a7fb0', '#3f74a6', '#5288b8'], green: ['#4f8a6e', '#467f63'], teal: ['#3f8486', '#3a7b80'] };
export const PLANKS = { blue: '#7fa3c6', green: '#7fae9b', white: '#e2dbcc', teal: '#79a9a6' };

// Coursed stone on one face, leaving real gaps where doors sit.
export function stoneFace(B, len, start, height, q, gaps = [], depth = .10) {
  const rows = Math.max(1, Math.ceil(height / .32)), rh = height / rows;
  for (let row = 0; row < rows; row++) {
    const y0 = start + row * rh, y1 = y0 + rh, size = .47 + q() * .12;
    const cut = gaps.filter(g => y1 > g.y0 + .03 && y0 < g.y1 - .03);
    for (let x = -len / 2 - (row % 2) * size * .5; x < len / 2; x += size) {
      let segs = [[Math.max(x, -len / 2), Math.min(x + size - .024, len / 2)]];
      for (const g of cut) {
        const a = g.x - g.w / 2, b = g.x + g.w / 2;
        segs = segs.flatMap(([l, r]) => r <= a || l >= b ? [[l, r]] : [[l, Math.min(r, a - .02)], [Math.max(l, b + .02), r]]);
      }
      for (const [l, r] of segs) if (r - l > .06)
        rounded(B, (l + r) / 2, (y0 + y1) / 2, depth / 2 + .008, r - l, rh - .024, depth, q.pick(C.stone), 'stone', (q() - .5) * .024);
    }
  }
}

// Rough worn patches on smooth render: clusters of chipped old plaster ('rough' bucket),
// paler than the paint, gathered low down and near the corners like the reference.
export function paintWear(B, len, height, color, q) {
  const pale = mix(color, '#efe3c8', .55);
  const clusters = 3 + Math.floor(q() * 3);
  for (let c = 0; c < clusters; c++) {
    const corner = q() < .6, side = q() < .5 ? -1 : 1;
    const cx = corner ? side * (len / 2 - .35 - q() * .6) : (q() - .5) * (len - 1.2);
    const cy = q() < .65 ? .5 + q() * 1.1 : 1.2 + q() * (height - 1.8);
    const blobs = 3 + Math.floor(q() * 4);
    for (let i = 0; i < blobs; i++)
      rounded(B, cx + (q() - .5) * .7, cy + (q() - .5) * .5, .014, .18 + q() * .38, .12 + q() * .26, .022,
        shade(pale, .95 + q() * .1), 'rough', (q() - .5) * .5);
    if (cy < 1.2 && q() < .5) for (let i = 0; i < 2; i++)
      rounded(B, cx + (q() - .5) * .4, cy + (q() - .5) * .25, .02, .2 + q() * .12, .12 + q() * .06, .03, q.pick(C.stone), 'stone');
  }
  for (let i = 0; i < 5; i++) {
    const x = (q() - .5) * (len - 1), y = .6 + q() * (height - 1);
    rounded(B, x, y, .01, .5 + q() * .8, .3 + q() * .5, .012, shade(color, q() < .5 ? .94 : 1.05), 'plaster');
  }
}

// Window with a plain painted frame and a plaster sill, like the reference (no stone blocks).
export function win(B, x, y, w, h, s, q, o = {}) {
  paneWindow(B, x, y, w, h, s, q, { ...o, stone: false });
  rounded(B, x, y - .1, .09, w + .3, .09, .2, shade(s.wall, 1.08), 'plaster');
}

// One storey volume: plaster (with stone plinth when it meets the ground) or solid stone.
export function block(B, w, d, base, top, s, q, { stone = false, color = s.wall, wear = true, quoin = stone, gaps = {}, x = 0, z = 0 } = {}) {
  B.push(x, 0, z);
  const plinth = base < .01;
  if (stone) {
    B.boxB(0, base - (plinth ? .035 : 0), 0, w, top - base + (plinth ? .035 : 0), d, C.mortar, { bucket: 'stone' });
    for (const f of wallFaces(w, d)) { B.push(f.x, 0, f.z, f.ry); stoneFace(B, f.len, base, top - base, q, gaps[f.id]); B.pop(); }
  } else {
    const p = plinth ? .37 : 0;
    if (plinth) B.boxB(0, -.035, 0, w + .025, .405, d + .025, C.mortar, { bucket: 'stone' });
    B.boxB(0, base + p, 0, w, top - base - p, d, color, { bucket: 'plaster' });
    for (const f of wallFaces(w, d)) {
      B.push(f.x, 0, f.z, f.ry);
      if (plinth) stoneFace(B, f.len, .08, .5, q, gaps[f.id], .14);
      B.pop();
      if (wear && top - base > 1.7) { B.push(f.x, base, f.z, f.ry); paintWear(B, f.len, top - base, color, q); B.pop(); }
    }
  }
  if (quoin) { B.push(0, base, 0); quoins(B, w, d, top - base, q); B.pop(); }
  B.pop();
}

// Vertical painted boards along one face, with top and bottom rails (face-local).
export function planks(B, len, base, top, col, q, x = 0) {
  const n = Math.max(1, Math.ceil(len / .3));
  for (let i = 0; i < n; i++) rounded(B, x - len / 2 + (i + .5) * len / n, (base + top) / 2, -.02,
    len / n - .012, top - base, .12, shade(col, .86 + q() * .24), 'wood');
  for (const yy of [base + .1, top - .1]) rounded(B, x, yy, .06, len + .12, .16, .1, C.timber, 'wood');
}

// A painted plank storey (boat sheds, net lofts).
export function plankBlock(B, w, d, base, top, col, q, { x = 0, z = 0 } = {}) {
  B.push(x, 0, z);
  B.boxB(0, base, 0, w - .1, top - base, d - .1, shade(col, .55), { bucket: 'wood' });
  for (const f of wallFaces(w, d)) { B.push(f.x, 0, f.z, f.ry); planks(B, f.len, base, top, col, q); B.pop(); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rounded(B, sx * w / 2, (base + top) / 2, sz * d / 2, .19, top - base, .19, C.timber, 'wood');
  B.pop();
}

// Joist ends and knee braces under an upper floor that sticks out over the wall below.
export function jetty(B, w, d, y, out, { sides = 0, x = 0 } = {}) {
  B.push(x, 0, 0);
  rounded(B, 0, y - .09, d / 2 + out - .05, w + sides * 2 + .1, .18, .16, C.timber, 'wood');
  for (let xx = -w / 2 + .2; xx < w / 2; xx += .5) rounded(B, xx, y - .09, d / 2 + out / 2, .12, .15, out + .25, C.timber, 'wood');
  for (const t of [-.4, 0, .4]) beam(B, [t * w, y - 1.0, d / 2 + .06], [t * w, y - .16, d / 2 + out - .1], .13, .13, C.timber);
  if (sides) for (const sd of [-1, 1]) {
    rounded(B, sd * (w / 2 + sides - .05), y - .09, out / 2, .16, .18, d + out, C.timber, 'wood');
    for (const t of [-.3, .3]) beam(B, [sd * (w / 2 + .06), y - .9, t * d], [sd * (w / 2 + sides - .1), y - .16, t * d], .12, .12, C.timber);
  }
  B.pop();
}

// Round porthole window with a ring of stones (face-local, wall at z=0).
export function porthole(B, x, y, r, q, { z = 0, ring = 'stone' } = {}) {
  B.cyl(x, y, z - .02, r, .1, '#355461', 12, { rx: Math.PI / 2, bucket: 'glass' });
  B.box(x - r * .3, y + r * .25, z + .085, .04, r * .7, .006, '#8babb1', { rz: -.5, bucket: 'glass' });
  B.box(x, y, z + .1, r * 2, .045, .035, C.frame, { bucket: 'wood' });
  B.box(x, y, z + .1, .045, r * 2, .035, C.frame, { bucket: 'wood' });
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n;
    rounded(B, x + Math.cos(a) * (r + .1), y + Math.sin(a) * (r + .1), z + .06, .2, (Math.PI * 2 * (r + .1)) / n - .025, .12,
      ring === 'wood' ? C.frame : q.pick(C.stone), ring === 'wood' ? 'wood' : 'stone', a);
  }
}

// Wide double cart door under a round stone arch (face-local).
export function cartDoor(B, x, base, w, h, col, q) {
  const r = w / 2, spring = base + h - r;
  B.box(x, base + (h - r) / 2, .03, w + .1, h - r + .1, .07, '#5d5446', { bucket: 'stone' });
  const count = Math.max(6, Math.round(w / .21)), pw = w / count;
  for (let i = 0; i < count; i++) {
    const u = -r + (i + .5) * pw, top = spring + Math.sqrt(Math.max(0, r * r - u * u));
    rounded(B, x + u, base + (top - base) / 2, .1, pw - .014, top - base, .09, shade(col, .88 + q() * .22), 'wood');
  }
  B.box(x, (base + spring + r) / 2, .15, .045, spring + r - base - .06, .02, '#4b4234', { bucket: 'wood' });
  for (const sd of [-1, 1]) {
    for (const yy of [base + .38, spring - .1]) rounded(B, x + sd * r / 2, yy, .16, r - .14, .12, .04, shade(col, .78), 'wood');
    beam(B, [x + sd * .1, base + .44, .17], [x + sd * (r - .12), spring - .17, .17], .1, .04, shade(col, .78));
    for (const yy of [base + .38, spring - .1]) rounded(B, x + sd * (r - .22), yy, .19, .36, .06, .025, '#5f6257', 'metal');
  }
  const n = 13, R = r + .3, dz = .15;
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI / n, b = (i + 1) * Math.PI / n - .016;
    const vs = [[x + r * Math.cos(a), spring + r * Math.sin(a), dz], [x + R * Math.cos(a), spring + R * Math.sin(a), dz],
      [x + R * Math.cos(b), spring + R * Math.sin(b), dz], [x + r * Math.cos(b), spring + r * Math.sin(b), dz]];
    B.quad(...vs, q.pick(C.stone), 'stone');
    B.quad(vs[0], vs[3], [vs[3][0], vs[3][1], .017], [vs[0][0], vs[0][1], .017], '#b9a98b', 'stone');
    B.quad(vs[1], [vs[1][0], vs[1][1], .017], [vs[2][0], vs[2][1], .017], vs[2], '#c5b799', 'stone');
  }
  const nSide = Math.max(1, Math.ceil((spring - base) / .33));
  for (const sd of [-1, 1]) for (let i = 0; i < nSide; i++)
    rounded(B, x + sd * (r + .15), base + (i + .5) * (spring - base) / nSide, .09, .29, (spring - base) / nSide - .021, .19, q.pick(C.stone), 'stone');
}
// The stone gap a cart door needs.
export const doorGap = (x, base, w, h) => ({ x, w: w + .66, y0: base - .1, y1: base + h + .34 });

// Wrought-iron balcony with a French window behind it (face-local).
export function ironBalcony(B, x, y, w, s, q, { depth = .6, door = true, flowers = true, shutters = true } = {}) {
  if (door) paneWindow(B, x, y + .02, Math.min(.92, w - .5), 1.75, s, q, { flowers: false, stone: false, shutters });
  rounded(B, x, y - .05, depth / 2 + .06, w + .1, .12, depth, '#cfc1a2', 'stone');
  for (const sd of [-1, 1]) beam(B, [x + sd * (w / 2 - .15), y - .45, .05], [x + sd * (w / 2 - .15), y - .1, depth - .05], .06, .06, IRON, 'metal');
  const top = y + .82, zf = depth;
  for (const yy of [top, y + .12]) {
    beam(B, [x - w / 2, yy, zf], [x + w / 2, yy, zf], .045, .045, IRON, 'metal');
    for (const sd of [-1, 1]) beam(B, [x + sd * w / 2, yy, .06], [x + sd * w / 2, yy, zf], .045, .045, IRON, 'metal');
  }
  const n = Math.max(4, Math.round(w / .13));
  for (let i = 0; i <= n; i++) { const xx = x - w / 2 + i * w / n; beam(B, [xx, y, zf], [xx, top, zf], .022, .022, IRON, 'metal'); }
  for (const sd of [-1, 1]) for (let i = 1; i < 4; i++) beam(B, [x + sd * w / 2, y, i * zf / 4], [x + sd * w / 2, top, i * zf / 4], .022, .022, IRON, 'metal');
  if (flowers) flowerBox(B, x + w * .18, top - .2, zf + .13, w * .42, q);
}

// Small tiled roof on brackets over a door or window (face-local).
export function canopy(B, x, y, w, depth, s, q, { pitch = .5, brackets = true } = {}) {
  const pal = s.blue ? C.slate : C.roof, bucket = s.blue ? 'slate' : 'tile';
  const slope = Math.hypot(depth, depth * pitch);
  B.push(x, y, .1, 0, Math.atan(pitch));
  B.box(0, -.05, slope / 2, w + .1, .1, slope, shade(pal[0], .8), { bucket });
  const nx = Math.ceil(w / .27), nz = Math.max(2, Math.ceil(slope / .34)), step = slope / nz;
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    B.role = iz === 0 || iz === nz - 1 || ix === 0 || ix === nx - 1 ? 'edgeTile' : 'roofTile';
    B.add(TILE, -w / 2 + (ix + .5) * w / nx, .015 + (nz - iz) * .003, (iz + .5) * step, w / nx - .008, 1, step * 1.22, q.pick(pal), 0, 0, 0, bucket);
    B.role = undefined;
  }
  rounded(B, 0, -.09, slope, w + .14, .16, .12, C.timber, 'wood');
  B.pop();
  rounded(B, x, y + .05, .08, w + .1, .1, .12, '#9b8d74', 'stone');
  if (brackets) for (const sd of [-1, 1]) {
    const bx = x + sd * (w / 2 - .18);
    beam(B, [bx, y - .8, .06], [bx, y - depth * .8 * pitch - .1, depth * .8], .1, .1, C.timber);
  }
}

// Outside stone stair climbing along a wall from x0 (ground) to x1 (height y1), face-local.
export function outsideStair(B, x0, x1, y1, q, { depth = 1.0, landing = 1.1, rail = true } = {}) {
  const n = Math.max(3, Math.ceil(y1 / .21)), rise = y1 / n, run = (x1 - x0) / n, dir = Math.sign(x1 - x0);
  for (let i = 0; i < n; i++) {
    const top = (i + 1) * rise, xc = x0 + (i + .5) * run;
    rounded(B, xc, top / 2, depth / 2 + .02, Math.abs(run) + .02, top, depth, q.pick(C.stone), 'stone');
    rounded(B, xc, top - .03, depth / 2 + .05, Math.abs(run) + .05, .07, depth + .06, '#d8cbb0', 'stone');
  }
  const lx = x1 + dir * landing / 2;
  rounded(B, lx, y1 / 2, depth / 2 + .02, landing, y1, depth, q.pick(C.stone), 'stone');
  rounded(B, lx, y1 - .03, depth / 2 + .05, landing + .05, .08, depth + .06, '#d8cbb0', 'stone');
  if (!rail) return;
  const zr = depth + .02;
  beam(B, [x0, rise + .85, zr], [x1, y1 + .85, zr], .045, .045, IRON, 'metal');
  beam(B, [x1, y1 + .85, zr], [x1 + dir * landing, y1 + .85, zr], .045, .045, IRON, 'metal');
  for (let i = 0; i <= n; i += 2) { const xx = x0 + i * run, yy = Math.max(rise, i * rise); beam(B, [xx, yy, zr], [xx, yy + .85, zr], .03, .03, IRON, 'metal'); }
  for (let t = .33; t < 1.01; t += .33) { const xx = x1 + dir * landing * t; beam(B, [xx, y1, zr], [xx, y1 + .85, zr], .03, .03, IRON, 'metal'); }
}

// Hoist beam with a pulley and a hook or a hanging fishing net (face-local).
export function hoist(B, x, y, reach, q, { net = false } = {}) {
  beam(B, [x, y, -.4], [x, y, reach], .2, .2, C.timber);
  beam(B, [x, y - 1.1, .05], [x, y - .08, reach * .62], .14, .14, C.timber);
  const zc = reach - .15;
  B.cyl(x - .05, y - .22, zc, .12, .1, '#6b604d', 12, { rz: Math.PI / 2, bucket: 'metal' });
  const bottom = y - (net ? 1.05 : .95);
  beam(B, [x, y - .15, zc], [x, bottom, zc], .025, .025, '#c1a475', 'solid');
  if (!net) {
    B.add(P.torus, x, bottom - .14, zc, .3, .32, .7, '#5d5a50', 0, Math.PI / 2, 0, 'metal');
    B.box(x, bottom, zc, .07, .1, .07, '#5d5a50', { bucket: 'metal' });
    return;
  }
  const rings = [.16, .27, .31, .26, .14], top = bottom, step = .26;
  for (let k = 0; k < rings.length; k++) B.add(P.torus, x, top - k * step, zc, rings[k] * 2, rings[k] * 2, 1.4, '#8d7d5e', Math.PI / 2, 0, 0, 'solid');
  for (let m = 0; m < 8; m++) {
    const a = m * Math.PI / 4;
    let prev = [x, top + .05, zc];
    for (let k = 0; k <= rings.length; k++) {
      const rr = k < rings.length ? rings[k] : 0, pt = [x + Math.cos(a) * rr, top - k * step, zc + Math.sin(a) * rr];
      beam(B, prev, pt, .014, .014, '#8d7d5e', 'solid'); prev = pt;
    }
  }
  for (const [dx, dy] of [[.2, -.3], [-.22, -.55], [.12, -.8]]) B.sphere(x + dx, top + dy, zc + .2, .07, .07, .07, '#d9a24a', { bucket: 'solid' });
}

// Windows across the side and back faces.
export function sideWins(B, w, d, ys, s, q, { width = .84, height = 1.15, faces = ['right', 'left', 'back'], shutters = true, z = 0 } = {}) {
  for (const f of wallFaces(w, d)) {
    if (!faces.includes(f.id)) continue;
    const n = Math.max(1, Math.min(3, Math.floor(f.len / 2.2)));
    B.push(f.x, 0, f.z + z * (f.id === 'front' ? 1 : 0), f.ry);
    for (const y of ys) for (let i = 0; i < n; i++)
      win(B, -f.len / 2 + (i + .5) * f.len / n, y, width, height, s, q, { flowers: false, lit: false, shutters });
    B.pop();
  }
}

// Stone string course between storeys.
export function band(B, w, d, y, x = 0, z = 0) { rounded(B, x, y, z, w + .14, .13, d + .15, '#c7b99a', 'stone'); }

// Cone of clay tiles over a rounded bay front. The back half sinks into the main roof, so no flat
// cut face is left standing above it.
export function halfCone(B, cx, cz, r, y, height, s, q, segs = 12, rows = 8) {
  const pal = s.blue ? C.slate : C.roof, bucket = s.blue ? 'slate' : 'tile';
  for (let row = 0; row < rows; row++) {
    const t0 = row / rows, t1 = (row + 1) / rows, ra = r * (1 - t0) + .04, rb = r * (1 - t1) + .02;
    for (let i = 0; i < segs * 2; i++) {
      const sh = (row % 2) * Math.PI / segs / 2, a = i * Math.PI / segs + sh, b = (i + 1) * Math.PI / segs + sh;
      const p = (rr, t, ang) => [cx + Math.cos(ang) * rr, y + height * t + .02, cz + Math.sin(ang) * rr];
      B.quad(p(ra, t0, a), p(ra, t0, b), p(rb, t1, b), p(rb, t1, a), q.pick(pal), bucket);
    }
  }
  for (let i = 0; i < segs; i++) {
    const a = i * Math.PI / segs, b = (i + 1) * Math.PI / segs;
    beam(B, [cx + Math.cos(a) * r, y - .05, cz + Math.sin(a) * r], [cx + Math.cos(b) * r, y - .05, cz + Math.sin(b) * r], .16, .2, C.timber);
  }
}
