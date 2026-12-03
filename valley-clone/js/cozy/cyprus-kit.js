// Walls, openings and roofs for the Cyprus village (reference\cyprus-sheet-a/b.webp):
// honey limestone laid in uneven courses, arched doors and gateways, hipped clay roofs.
import * as THREE from 'three';
import { P, shade } from './builder.js';
import { architectureKit as K } from './building-proof.js';
import { flowerBox, lantern } from './details.js';
import { IRON } from './harbour-kit.js';

const { C, TILE, CAP, proto, rounded, beam, wallFaces, paneWindow, gableRoof } = K;

export const HONEY = ['#dcc28c', '#e4cd9a', '#d2b47d', '#e9d7aa', '#cfb085', '#dfc58f', '#c9a874'];
export const MORTAR = '#cbb487', TRIM = '#ead9ae', SOFFIT = '#bfa577';
export const CY_SHUTTERS = { blue: ['#4f7fae', '#4777a6', '#5a89b6'], green: ['#4c7f68', '#56886e'], teal: ['#3f7f86', '#47868a'] };
export const CY_PLASTER = { pink: ['#e3a08e', '#dd9786'], cream: ['#ecdcb8', '#e7d4ab'], white: ['#ece4d2', '#e8dfca'] };
export const CY_DOORS = ['#4f7fae', '#5a89b6', '#4c7f68', '#8a6440', '#7b5636'];

// Half-width an opening takes out of the course between y0 and y1 (arched tops narrow).
function gapHalf(g, y0, y1) {
  if (y1 <= g.y0 + .03 || y0 >= g.y1 - .03) return 0;
  if (g.spring === undefined || y0 <= g.spring) return g.w / 2;
  const R = g.w / 2, dy = y0 - g.spring;
  return dy >= R ? 0 : Math.sqrt(R * R - dy * dy);
}

// Uneven courses of honey limestone on one face (face-local, wall plane at z=0).
// half(y0,y1) can narrow the face (gable triangles); gaps are left open for doors and windows.
export function honeyFace(B, len, start, height, q, gaps = [], { half = null, depth = .1, pal = HONEY } = {}) {
  const top = start + height;
  let y0 = start;
  while (y0 < top - .04) {
    let rh = .27 + q() * .13;
    if (top - (y0 + rh) < .17) rh = top - y0;
    const y1 = y0 + rh, lim = half ? half(y0, y1) : len / 2;
    if (lim > .08) for (let x = -lim - q() * .35; x < lim;) {
      const bw = .42 + q() * .42;
      let segs = [[Math.max(x, -lim), Math.min(x + bw - .026, lim)]];
      for (const g of gaps) {
        const h = gapHalf(g, y0, y1); if (h <= 0) continue;
        const a = g.x - h, b = g.x + h;
        segs = segs.flatMap(([l, r]) => r <= a || l >= b ? [[l, r]] : [[l, Math.min(r, a - .02)], [Math.max(l, b + .02), r]]);
      }
      for (const [l, r] of segs) if (r - l > .07) {
        const dd = depth * (.85 + q() * .3);
        B.role = l > -lim + .25 && r < lim - .25 ? 'veneer' : undefined;
        rounded(B, (l + r) / 2, (y0 + y1) / 2, dd / 2 + .008, r - l, rh - .026, dd, q() < .12 ? shade(q.pick(pal), .9) : q.pick(pal), 'stone', (q() - .5) * .03);
        B.role = undefined;
      }
      x += bw;
    }
    y0 = y1;
  }
}

// Big dressed corner stones, alternating long and short so the corners interlock.
export function cornerStones(B, w, d, base, top, q, pal = HONEY) {
  wallFaces(w, d).forEach((F, k) => {
    B.push(F.x, 0, F.z, F.ry);
    const n = Math.max(1, Math.round((top - base) / .42)), rh = (top - base) / n;
    for (let r = 0; r < n; r++) for (const sd of [-1, 1]) {
      const bw = (r + k) % 2 ? .38 : .62;
      rounded(B, sd * (F.len / 2 - bw / 2 + .03), base + (r + .5) * rh, .07, bw, rh - .03, .17, shade(q.pick(pal), 1.04), 'stone');
    }
    B.pop();
  });
}

// Gap each opening cuts in the stone, matching what drawOpening puts there.
export function gapFor(o) {
  if (o.kind === 'gap') return o;
  if (o.kind === 'door' || o.kind === 'cart') {
    const ring = o.kind === 'cart' ? .34 : .3;
    return o.arch === false ? { x: o.x, w: o.w + .62, y0: o.y - .4, y1: o.y + o.h + .32 }
      : { x: o.x, w: o.w + ring * 2, y0: o.y - .4, y1: o.y + o.h + ring, spring: o.y + o.h - o.w / 2 };
  }
  if (o.kind === 'archwin') return { x: o.x, w: o.w + .44, y0: o.y - .18, y1: o.y + o.h + .22, spring: o.y + o.h - o.w / 2 };
  return { x: o.x, w: o.w + .36, y0: o.y - .2, y1: o.y + o.h + .3 };
}

// Ring of arch stones in one face plane, with soffit and outer edge back to the wall.
export function archRing(B, x, spring, r, R, dz, q, { back = 0, n = 11, pal = HONEY, key = TRIM, soffit = SOFFIT, edge = '#c9ae80' } = {}) {
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI / n + .012, b = (i + 1) * Math.PI / n - .012;
    const p = (rr, t, z = dz) => [x + rr * Math.cos(t), spring + rr * Math.sin(t), z];
    B.quad(p(r, a), p(R, a), p(R, b), p(r, b), i === (n - 1) / 2 ? key : q.pick(pal), 'stone');
    B.quad(p(r, a), p(r, b), p(r, b, back), p(r, a, back), soffit, 'stone');
    B.quad(p(R, a), p(R, a, back), p(R, b, back), p(R, b), edge, 'stone');
  }
}
function jambs(B, x, base, top, r, dz, q, thick = .3) {
  const n = Math.max(1, Math.ceil((top - base) / .36));
  for (const sd of [-1, 1]) for (let i = 0; i < n; i++)
    rounded(B, x + sd * (r + thick / 2), base + (i + .5) * (top - base) / n, dz / 2, thick - .02, (top - base) / n - .024, dz + .02, q.pick(HONEY), 'stone');
}

// Painted plank shutters standing just proud of the wall.
export function shutterPair(B, x, y, w, h, s, q, z = .15) {
  const prev = B.surface; B.surface = 4;
  for (const sd of [-1, 1]) {
    const sw = w * .5;
    B.push(x + sd * (w / 2 + .2 + sw / 2), y + h / 2, z, sd * (.04 + q() * .06));
    rounded(B, 0, 0, 0, sw, h + .08, .07, shade(s.shutter, .85), 'wood');
    B.role = 'shutterSlat';
    for (let i = 0; i < 8; i++) B.box(0, -h / 2 + (i + .5) * h / 8, .042, sw - .06, h / 8 * .58, .03, shade(s.shutter, 1 + .06 * (q() - .5)), { rx: .12, bucket: 'wood' });
    B.role = 'shutterRelief';
    for (const xx of [-sw / 2 + .025, sw / 2 - .025]) B.box(xx, 0, .046, .05, h + .05, .04, s.shutter, { bucket: 'wood' });
    B.role = undefined;
    B.pop();
  }
  B.surface = prev;
}

// Plank door leaves, cropped to an arch when there is one.
export function doorLeaves(B, x, base, w, h, col, q, arch) {
  const r = w / 2, spring = base + h - r, count = Math.max(5, Math.round(w / .17)), pw = w / count;
  B.box(x, base + h / 2, .02, w + .1, h, .06, '#4d4232', { bucket: 'stone' });
  for (let i = 0; i < count; i++) {
    const u = -r + (i + .5) * pw, t = arch ? spring + Math.sqrt(Math.max(0, r * r - u * u)) : base + h;
    rounded(B, x + u, base + (t - base) / 2, .07, pw - .012, t - base, .08, shade(col, .88 + q() * .22), 'wood');
  }
  for (const yy of [base + .4, base + h * .62]) rounded(B, x, yy, .12, w * .86, .1, .03, shade(col, .75), 'wood');
  if (w > 1.3) B.box(x, base + h / 2, .12, .04, h - .1, .02, '#3d3428', { bucket: 'wood' });
  B.add(P.torus, x + w * .22, base + .95, .14, .14, .14, .14, '#8f7a4c', 0, 0, 0, 'metal');
}

// Draws one opening in a face (face-local). wz = how far the wall surface sits out.
export function drawOpening(B, o, s, q, wz) {
  const prev = B.surface;
  if (o.kind === 'win' || o.kind === 'small') {
    const small = o.kind === 'small';
    paneWindow(B, o.x, o.y, o.w, o.h, s, q, { shutters: false, stone: false, flowers: false, lit: !!o.lit });
    if (wz > .05) for (const sd of [-1, 1]) rounded(B, o.x + sd * (o.w / 2 + .11), o.y + o.h / 2, .05, .15, o.h + .14, .12, SOFFIT, 'stone');
    rounded(B, o.x, o.y + o.h + .17, wz * .6 + .02, o.w + (small ? .3 : .5), .25, .2, shade(TRIM, .97 + q() * .05), 'stone');
    rounded(B, o.x, o.y - .11, wz * .6 + .05, o.w + .34, .15, .26, TRIM, 'stone');
    if (!small && o.shutters !== false) shutterPair(B, o.x, o.y, o.w, o.h, s, q, wz + .04);
    if (o.flowers) flowerBox(B, o.x, o.y - .22, wz + .3, o.w + .1, q);
  } else if (o.kind === 'archwin') {
    const r = o.w / 2, spring = o.y + o.h - r;
    const sh = new THREE.Shape(); sh.moveTo(-r, 0); sh.lineTo(r, 0); sh.lineTo(r, o.h - r); sh.absarc(0, o.h - r, r, 0, Math.PI, false); sh.closePath();
    const g = new THREE.ShapeGeometry(sh, 8);
    B.add(proto(g), o.x, o.y, .04, 1, 1, 1, '#3f6170', 0, 0, 0, 'glass'); g.dispose();
    B.box(o.x, o.y + (o.h - r) / 2, .06, .05, o.h - r, .04, C.frame, { bucket: 'wood' });
    archRing(B, o.x, spring, r, r + .22, wz + .02, q, { n: 7 });
    jambs(B, o.x, o.y, spring, r, wz, q, .22);
    rounded(B, o.x, o.y - .1, wz * .6 + .05, o.w + .4, .14, .26, TRIM, 'stone');
  } else if (o.kind === 'door' || o.kind === 'cart') {
    const arch = o.arch !== false, r = o.w / 2, spring = o.y + o.h - r, ring = o.kind === 'cart' ? .34 : .3;
    if (o.open) {
      B.box(o.x, o.y + o.h / 2, .02, o.w + .1, o.h, .06, '#3a3128', { bucket: 'solid' });
      rounded(B, o.x, o.y - .02, .1, o.w + .1, .06, .2, TRIM, 'stone');
    } else doorLeaves(B, o.x, o.y, o.w, o.h, o.col || s.door, q, arch);
    if (arch) { archRing(B, o.x, spring, r, r + ring, wz + .03, q, { n: o.kind === 'cart' ? 13 : 9 }); jambs(B, o.x, o.y - .02, spring, r, wz, q, ring); }
    else { rounded(B, o.x, o.y + o.h + .16, wz * .6 + .03, o.w + .7, .3, .22, TRIM, 'stone'); jambs(B, o.x, o.y - .02, o.y + o.h, r, wz, q); }
    if (o.y > .05 && o.y < .6) rounded(B, o.x, o.y / 2 - .02, .38, o.w + .6, o.y + .04, .6, TRIM, 'stone');
    if (o.lamp) lantern(B, o.x - r - ring - .3, o.y + 1.9, wz, .8);
  }
  B.surface = prev;
}

// One storey: honey stone (default) or rough plaster, with its openings cut and drawn.
export function storey(B, w, d, base, top, s, q, open = {}, { x = 0, z = 0, corners = true, plaster = null, faces = null } = {}) {
  B.push(x, 0, z);
  const wz = plaster ? 0 : .11;
  if (plaster) {
    B.boxB(0, base, 0, w, top - base, d, plaster, { bucket: 'plaster' });
    if (base < .01) B.boxB(0, -.04, 0, w + .06, .34, d + .06, MORTAR, { bucket: 'stone' });
  } else B.boxB(0, base - (base < .01 ? .04 : 0), 0, w, top - base + (base < .01 ? .04 : 0), d, MORTAR, { bucket: 'stone' });
  for (const F of wallFaces(w, d)) {
    if (faces && !faces.includes(F.id)) continue;
    B.push(F.x, 0, F.z, F.ry);
    const list = open[F.id] || [];
    if (!plaster) honeyFace(B, F.len, base, top - base, q, list.map(gapFor));
    else if (base < .01) honeyFace(B, F.len, .0, .32, q, list.map(gapFor), { depth: .07 });
    for (const o of list) drawOpening(B, o, s, q, wz);
    if (plaster && top - base > 1.6) plasterPatches(B, F.len, base, top, q);
    B.pop();
  }
  if (corners && !plaster) cornerStones(B, w, d, base, top, q);
  B.pop();
}

// Where the plaster has fallen away the honey stone shows through, mostly low and at corners.
function plasterPatches(B, len, base, top, q) {
  for (let c = 0; c < 2 + Math.floor(q() * 2); c++) {
    const cx = (q() < .6 ? Math.sign(q() - .5) * (len / 2 - .5) : (q() - .5) * (len - 1.4)), cy = base + .5 + q() * (top - base - 1);
    for (let i = 0; i < 3 + Math.floor(q() * 3); i++)
      rounded(B, cx + (q() - .5) * .8, cy + (q() - .5) * .5, .02, .28 + q() * .2, .16 + q() * .08, .04, q.pick(HONEY), 'stone');
  }
}

// Evenly spaced windows for the plain faces.
export function wins(len, ys, { w = .78, h = 1.1, n = null, kind = 'win', skip = [] } = {}) {
  const count = n ?? Math.max(1, Math.min(3, Math.floor(len / 2.3)));
  const out = [];
  for (const y of ys) for (let i = 0; i < count; i++) {
    const x = -len / 2 + (i + .5) * len / count;
    if (!skip.some(([a, b, yy]) => x > a && x < b && (yy === undefined || yy === y))) out.push({ kind, x, y, w, h });
  }
  return out;
}

// Hipped clay-tile roof: four slopes, ridge caps along the ridge and every hip.
export function hipRoof(B, w, d, y, pitch, s, q, { ov = .45, cornice = true } = {}) {
  if (B.plan) pitch *= .88 + (B.plan.pitch - .78) * .4;
  const turn = d > w; if (turn) B.push(0, 0, 0, Math.PI / 2);
  const L = turn ? d : w, S = turn ? w : d, W = L + 2 * ov, D = S + 2 * ov, run = D / 2, ridge = Math.max(0, W - D);
  const lift = pitch * .19 + .035, peak = y + (S / 2) * pitch + lift, eave = peak - run * pitch;
  const slope = Math.hypot(run, run * pitch), angle = Math.atan(pitch);
  const pal = s.blue ? C.slate : C.roof, bucket = s.blue ? 'slate' : 'tile';
  if (cornice) {
    B.boxB(0, y - .06, 0, L + .22, lift - .02, S + .22, TRIM, { bucket: 'stone' });
    B.boxB(0, y - .2, 0, L + .1, .16, S + .1, shade(TRIM, .93), { bucket: 'stone' });
  }
  for (const f of [{ ry: 0, ox: 0, top: ridge / 2 }, { ry: Math.PI, ox: 0, top: ridge / 2 }, { ry: Math.PI / 2, ox: ridge / 2, top: 0 }, { ry: -Math.PI / 2, ox: -ridge / 2, top: 0 }]) {
    const hw = u => f.top + u / slope * run;
    B.push(f.ox, peak, 0, f.ry, angle);
    B.quad([-f.top, -.05, 0], [f.top, -.05, 0], [hw(slope), -.05, slope], [-hw(slope), -.05, slope], shade(pal[0], .85), bucket);
    const tw = .27, nz = Math.ceil(slope / (.46 * .77)), step = slope / nz;
    for (let iz = 0; iz < nz; iz++) {
      const lim = hw((iz + .5) * step) + .04, nx = Math.ceil(lim * 2 / tw) + 1;
      for (let ix = 0; ix <= nx; ix++) {
        let xx = -nx * tw / 2 + ix * tw - (iz % 2) * tw / 2;
        const l = Math.max(xx - tw / 2, -lim), r = Math.min(xx + tw / 2, lim);
        if (r - l < .05) continue;
        B.role = iz === nz - 1 || l <= -lim + .01 || r >= lim - .01 ? 'edgeTile' : 'roofTile';
        B.add(TILE, (l + r) / 2, .024 + (nz - iz) * .0005, (iz + .5) * step, r - l + .004, 1, step * 1.22, q.pick(pal), 0, 0, 0, bucket);
        B.role = undefined;
      }
    }
    rounded(B, 0, -.12, slope - .02, hw(slope) * 2 - .1, .2, .14, C.timber, 'wood');
    for (let xx = -hw(slope) + .4; xx < hw(slope) - .3; xx += .6) B.box(xx, -.2, slope - .14, .1, .15, .38, shade(C.timber, 1.15), { bucket: 'wood' });
    B.pop();
  }
  const nr = Math.ceil(ridge / .39);
  for (let i = 0; i < nr; i++) B.add(CAP, -ridge / 2 + (i + .5) * ridge / nr, peak + .01, 0, ridge / nr + .04, 1, 1, q.pick(pal), 0, 0, 0, bucket);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const a = [sx * ridge / 2, peak + .03, 0], b = [sx * W / 2, eave + .06, sz * D / 2], n = 6;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n + .02, lerp = t => a.map((v, k) => v + (b[k] - v) * Math.min(1, t));
      beam(B, lerp(t0), lerp(t1), .24, .16, q.pick(pal), bucket);
    }
  }
  if (ridge < .05) B.sphere(0, peak + .08, 0, .12, .1, .12, pal[0], { bucket });
  if (turn) B.pop();
  return peak;
}

// Gable roof whose gable ends are honey stone like the walls below.
export function stoneGable(B, w, d, h, pitch, s, q, o = {}) {
  const tri = B.tri;
  const mortar = o.mortar || MORTAR;
  B.tri = (a, b, c, col, bucket, two) => tri.call(B, a, b, c, bucket === 'plaster' ? mortar : col, bucket === 'plaster' ? 'stone' : bucket, two);
  const peak = gableRoof(B, w, d, h, pitch, { ...s, wall: mortar }, q, { attic: false, ...o });
  B.tri = tri;
  for (const F of wallFaces(w, d)) {
    if (o.frontGable ? F.id === 'left' || F.id === 'right' : F.id === 'front' || F.id === 'back') continue;
    B.push(F.x, 0, F.z, F.ry);
    honeyFace(B, F.len, h - .03, peak - h, q, o.gaps?.[F.id] || [], { pal: o.pal || HONEY, half:(y0, y1) => (F.len / 2) * Math.min(1, (peak - y1) / (peak - h - .2)) - .05 });
    B.pop();
  }
  return peak;
}

// Flat roof terrace: storey walls stop at y, then a stone (or plaster) parapet or an iron rail per face.
export function flatRoof(B, w, d, y, q, { parapet = .6, rail = [], plaster = null, spouts = true } = {}) {
  B.boxB(0, y, 0, w - .1, .04, d - .1, '#dccaa4', { bucket: 'ground' });
  for (const F of wallFaces(w, d)) {
    B.push(F.x, 0, F.z, F.ry);
    if (rail.includes(F.id)) {
      rounded(B, 0, y + .08, -.12, F.len + .06, .16, .3, TRIM, 'stone');
      for (const yy of [y + .2, y + 1.0]) beam(B, [-F.len / 2 + .1, yy, -.12], [F.len / 2 - .1, yy, -.12], .05, .05, IRON, 'metal');
      const n = Math.round(F.len / .14);
      for (let i = 0; i <= n; i++) beam(B, [-F.len / 2 + .1 + i * (F.len - .2) / n, y + .16, -.12], [-F.len / 2 + .1 + i * (F.len - .2) / n, y + 1.0, -.12], .022, .022, IRON, 'metal');
    } else {
      B.boxB(0, y, -.14, F.len, parapet, .28, plaster || MORTAR, { bucket: plaster ? 'plaster' : 'stone' });
      if (!plaster) honeyFace(B, F.len, y, parapet, q);
      rounded(B, 0, y + parapet + .05, -.13, F.len + .1, .13, .42, TRIM, 'stone');
    }
    if (spouts && F.id !== 'front') B.cyl(F.len * .3, y + .06, .25, .07, .5, '#b8673f', 8, { rx: Math.PI / 2, bucket: 'tile' });
    B.pop();
  }
}

// Honey stone chimney with a clay pot.
export function cyChimney(B, x, z, base, height, q) {
  B.boxB(x, base, z, .6, height, .6, MORTAR, { bucket: 'stone' });
  for (const F of wallFaces(.6, .6)) { B.push(x + F.x, 0, z + F.z, F.ry); honeyFace(B, F.len, base, height, q, [], { depth: .06 }); B.pop(); }
  rounded(B, x, base + height + .05, z, .82, .14, .82, TRIM, 'stone');
  B.cyl(x, base + height + .1, z, .13, .38, '#b45c40', 8, { bucket: 'tile' });
  B.cyl(x, base + height + .46, z, .16, .06, '#a34f37', 8, { bucket: 'tile' });
}
