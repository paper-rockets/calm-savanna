// Trade buildings for the procedural quality sandbox. All ornaments are geometry.
import * as THREE from 'three';
import { Builder, P, shade } from './builder.js';
import { makeRng, hash } from './rng.js';
import {architecturePlan} from './architecture-variation.js';
import { architectureKit as K } from './building-proof.js';
import { flowerBox, planter, vine, barrel, crate, lantern, bench } from './details.js';

const { C, TILE, proto, rounded, beam, wallFaces, stoneCourses, quoins, plasterWear,
  paneWindow, archedDoor, gableRoof, chimney, timberFrame, balcony, awning } = K;
export const TRADE_KINDS = ['seasidehouse', 'tavern', 'shopfront', 'apothecary',
  'workshop', 'smithy', 'warehouse', 'shed', 'barn'];
const stone = r => r.pick(C.stone);

function terrace(B, w, d, r, front = 1.6) {
  rounded(B, 0, -.15, front * .25, w + 2.3, .34, d + front + 1.0, '#d6c8ae', 'ground');
  const nx = Math.ceil((w + .8) / .65);
  for (let row = 0; row < 3; row++) for (let i = 0; i < nx; i++)
    rounded(B, -(w + .8) / 2 + (i + .5) * (w + .8) / nx, .013,
      d / 2 + .18 + row * .43, (w + .8) / nx - .025, .055, .40, stone(r), 'stone');
}

function room(B, w, d, h, s, r, { timber = false, base = .32 } = {}) {
  B.boxB(0, -.055, 0, w + .025, base+.055, d + .025, C.mortar, { bucket: 'stone' });
  B.boxB(0, base, 0, w, h - base, d, s.wall, { bucket: 'plaster' });
  for (const f of wallFaces(w, d)) {
    B.push(f.x, 0, f.z, f.ry);
    stoneCourses(B, f.len, .07, .58, r);
    plasterWear(B, f.len, h, r);
    B.pop();
  }
  quoins(B, w, d, h, r);
  if (timber) timberFrame(B, w, d, 3.03, h - 3.03, r);
}

function sideWindows(B, w, d, ys, s, r, width = .85) {
  for (const sd of [-1, 1]) {
    B.push(sd * w / 2, 0, 0, sd * Math.PI / 2);
    for (const y of ys) for (const x of [-d * .25, d * .25])
      paneWindow(B, x, y, width, 1.1, s, r, { flowers: false });
    B.pop();
  }
  B.push(0, 0, -d / 2, Math.PI);
  for (const y of ys) for (const x of [-w * .26, w * .26])
    paneWindow(B, x, y, .86, 1.1, s, r, { flowers: false });
  B.pop();
}

// Single tiled roof slope; the raised back fits lean-to sheds and open verandas.
function leanRoof(B, x, z, w, d, y, pitch, s, r) {
  const slope = Math.hypot(d, d * pitch), pal = s.blue ? C.slate : C.roof;
  const bucket = s.blue ? 'slate' : 'tile';
  B.push(x, y, z - d / 2, 0, Math.atan(pitch));
  B.box(0, -.06, slope / 2, w + .32, .12, slope + .10, shade(pal[0], .78), { bucket });
  const nx = Math.ceil((w + .32) / .29), nz = Math.ceil(slope / .34), step = slope / nz;
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++)
    B.add(TILE, -(w + .32) / 2 + (ix + .5) * (w + .32) / nx,
      .018 + (nz - iz) * .003, (iz + .5) * step, (w + .32) / nx - .008, 1,
      step * 1.22, r.pick(pal), 0, 0, 0, bucket);
  for (const xx of [-w / 2, w / 2]) rounded(B, xx, -.14, slope / 2, .13, .19, slope + .16, C.timber, 'wood');
  for (const zz of [0, slope]) rounded(B, 0, -.12, zz, w + .42, .19, .15, C.timber, 'wood');
  for (let xx = -w / 2 + .18; xx < w / 2; xx += .63)
    rounded(B, xx, -.17, slope / 2, .10, .13, slope, '#8b6848', 'wood');
  B.pop();
}

function arch(B, x, z, base, w, h, depth, r) {
  const radius = w / 2, spring = base + h - radius, n = 13;
  for(const side of [-1,1]){
    B.boxB(x+side*(radius+.145),base-.01,z,.26,spring-base+.03,depth-.035,C.mortar,{bucket:'stone'});
    rounded(B,x+side*(radius+.145),(.015+base)/2,z,.42,base+.005,depth+.13,'#c1b293','stone');
  }
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++)
    rounded(B, x + side * (radius + .145), base + (i + .5) * (h - radius) / 5, z,
      .29, (h - radius) / 5 - .021, depth, stone(r), 'stone');
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI / n + .009, b = (i + 1) * Math.PI / n - .009;
    const shape = new THREE.Shape();
    [[radius, a], [radius + .29, a], [radius + .29, b], [radius, b]].forEach(([rad, ang], j) => {
      const px = x + rad * Math.cos(ang), py = spring + rad * Math.sin(ang);
      j ? shape.lineTo(px, py) : shape.moveTo(px, py);
    });
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, bevelEnabled: false });
    B.add(proto(geo), 0, 0, z - depth / 2, 1, 1, 1, stone(r), 0, 0, 0, 'stone');
    geo.dispose();
  }
}

function tradeSign(B, x, y, z, kind) {
  const iron = '#625c4d', gold = '#e0b669';
  beam(B, [x, y + .38, z], [x + .93, y + .38, z], .055, .06, iron, 'metal');
  beam(B, [x, y - .06, z], [x + .51, y + .37, z], .034, .034, iron, 'metal');
  for (const xx of [.45, .77]) beam(B, [x + xx, y + .38, z], [x + xx, y + .16, z], .02, .02, iron, 'metal');
  rounded(B, x + .61, y - .19, z, .88, .69, .095, '#705137', 'wood');
  for (const yy of [y + .13, y - .51]) rounded(B, x + .61, yy, z + .06, .87, .04, .024, '#bd9257', 'metal');
  B.push(x + .61, y - .19, z + .061);
  if (kind === 'tavern') {
    B.cyl(0, -.19, .026, .14, .30, gold, 12, { bucket: 'metal' });
    B.cyl(0, .08, .026, .151, .045, '#efdcb0', 12, { bucket: 'solid' });
    B.add(P.torus, .17, -.06, .035, .21, .25, .18, gold, 0, 0, 0, 'metal');
  } else if (kind === 'apothecary') {
    B.sphere(0, -.095, .025, .14, .15, .044, '#719886', { proto: P.sph1, bucket: 'solid' });
    B.box(0, .075, .025, .074, .14, .065, gold, { bucket: 'metal' });
    B.box(0, .145, .025, .11, .036, .068, gold, { bucket: 'metal' });
    for (const sd of [-1, 1]) beam(B, [sd * .21, -.15, .029], [sd * .12, .13, .029], .027, .024, gold, 'metal');
  } else if (kind === 'smithy') {
    B.box(0, -.06, .025, .32, .10, .067, gold, { bucket: 'metal' });
    B.tri([-.15, -.01, .068], [-.15, -.11, .068], [-.29, -.035, .068], gold, 'metal');
    B.box(0, -.155, .025, .105, .15, .067, gold, { bucket: 'metal' });
    B.box(0, -.22, .025, .24, .045, .067, gold, { bucket: 'metal' });
  } else {
    for (let i = 0; i < 3; i++) rounded(B, (i - 1) * .17, -.02, .025, .13, .32, .07,
      ['#a0b58b', '#dda775', '#93abb6'][i], 'solid');
  }
  B.pop();
}

function bottle(B, x, y, z, color, size = 1) {
  B.push(x, y, z, 0, 0, 0, size);
  B.cyl(0, 0, 0, .07, .19, color, 8, { bucket: 'glass' });
  B.taper(0, .19, 0, .07, .025, .045, color, 8, { bucket: 'glass' });
  B.cyl(0, .235, 0, .025, .075, color, 8, { bucket: 'glass' });
  B.cyl(0, .31, 0, .03, .035, '#ac8a59', 8, { bucket: 'wood' });
  B.box(0, .10, .069, .085, .079, .004, '#e9d8b0', { bucket: 'solid' });
  B.pop();
}

function table(B, x, y, z, w = 1.4, d = .85) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    rounded(B, x + sx * w * .37, y + .39, z + sz * d * .31, .105, .78, .105, C.timber, 'wood');
  for (let i = 0; i < 4; i++) rounded(B, x, y + .83, z - d / 2 + (i + .5) * d / 4,
    w, .12, d / 4 - .011, '#ac8051', 'wood');
}

function ropeCoil(B, x, y, z, size = 1) {
  for (let i = 0; i < 4; i++) B.add(P.torus, x, y + .025, z,
    (.27 + i * .055) * size, (.27 + i * .055) * size, .13 * size,
    '#c5a26c', Math.PI / 2, 0, 0, 'solid');
}

function buildSeaside(B, s, r, q) {
  const w = 6.4*B.plan.width, d = 4.8*B.plan.depth, h = 5.7*B.plan.height;
  terrace(B, w + .3, d + 1.2, q, 2.0); room(B, w, d, h, s, q);
  sideWindows(B, w, d, [1.15, 3.95], s, q);
  B.push(0, 0, d / 2);
  archedDoor(B, -.1, .33, 1.12, 2.22, s, q);
  for (const xx of [-1.94, 1.94]) paneWindow(B, xx, 3.88, 1.03, 1.29, s, q, { flowers: false });
  for (const xx of [-2.17, 0, 2.17]) arch(B, xx, 1.33, .19, 1.65, 2.63, .30, q);
  // Open loggia supports a real deck; no ground-storey slab closes the arches.
  rounded(B, 0, 3.01, .69, w + .24, .20, 1.63, '#cabb9d', 'stone');
  for (let i = 0; i < 17; i++) rounded(B, -w / 2 + i * w / 16, 3.55, 1.46,
    .068, .92, .085, '#557d82', 'wood');
  for (const yy of [3.16, 3.99]) rounded(B, 0, yy, 1.46, w + .13, .12, .14, '#557d82', 'wood');
  for (const sd of [-1, 1]) rounded(B, sd * (w / 2 + .05), 3.99, .70, .12, .12, 1.54, '#557d82', 'wood');
  flowerBox(B, -1.93, 3.77, 1.57, .90, q);
  B.pop();
  const peak = gableRoof(B, w, d, h, .74, s, q, { attic: true, dormer: false });
  chimney(B, -w * .30, -d * .15, h - .08, peak - h + .72, q);
  // Dock-side props: fishing net, oars and a rope coil on a low landing.
  table(B, -w / 2 - .55, .05, .82, 1.08, .71);
  for (let i = 0; i < 9; i++) {
    const xx = -w / 2 - .99 + i * .11;
    beam(B, [xx, .90, .67], [xx + .08, .22, 1.39], .012, .012, '#a99b72', 'solid');
    beam(B, [-w / 2 - 1.0, .90 - i * .075, .67 + i * .08],
      [-w / 2 - .08, .90 - i * .075, .67 + i * .08], .012, .012, '#a99b72', 'solid');
  }
  for (const off of [0, .23]) {
    beam(B, [w / 2 + .32 + off, .11, -.2], [w / 2 + .05 + off, 2.60, -.15], .052, .052, '#b48952');
    rounded(B, w / 2 + .34 + off, .33, -.2, .18, .64, .045, '#ac8050', 'wood', .1);
  }
  barrel(B, -w / 2 - .67, .06, 1.78, .62); ropeCoil(B, w / 2 + .5, .06, 1.5, 1.45);
  planter(B, w / 2 + .58, .06, d / 2 + 1.65, .65, q);
  return { width: w, depth: d + 1.6, floors: 2, feature: 'blue-shuttered coastal house with three open stone loggia arches, sea-facing deck and fishing gear' };
}

function buildTavern(B, s, r, q) {
  const w = 8.2*B.plan.width, d = 5.5*B.plan.depth, h = 5.8*B.plan.height;
  terrace(B, w + 2.2, d + .8, q, 2.5); room(B, w, d, h, s, q, { timber: true });
  sideWindows(B, w, d, [1.03, 3.79], s, q, .88);
  B.push(0, 0, d / 2);
  archedDoor(B, -.95, .33, 1.23, 2.27, s, q);
  for (const xx of [-2.88, 1.87, 3.11]) paneWindow(B, xx, 1.1, .74, 1.18, s, q, { shutters: false });
  for (const xx of [-2.76, 0, 2.76]) paneWindow(B, xx, 3.77, 1.03, 1.30, s, q, { stone: false });
  balcony(B, 0, 3.12, .04, 3.15, q); tradeSign(B, -w / 2 + .19, 2.83, .29, 'tavern');
  lantern(B, 1.0, 2.29, .15, .82); B.pop();
  const peak = gableRoof(B, w, d, h, .82, s, q, { timber: true, attic: true, dormer: true });
  chimney(B, -w * .28, -d * .18, h, peak - h + .92, q);
  // Low kitchen wing adds a separate silhouette and a brick cooking flue.
  B.push(w / 2 + .99, 0, -.91);
  room(B, 2.00, 3.7, 2.84, { ...s, wall: '#dfccb0' }, q);
  B.push(1.0, 0, 0, Math.PI / 2); paneWindow(B, 0, 1.0, .76, 1.15, s, q, { shutters: false }); B.pop();
  gableRoof(B, 2.04, 3.75, 2.85, .61, s, q, { attic: false, ov: .24 });
  chimney(B, .15, -.7, 2.9, 2.25, q); B.pop();
  for (const x of [-2.8, 2.0]) {
    table(B, x, .04, d / 2 + 1.47, 1.4, .75);
    bench(B, x, .04, d / 2 + 2.13, 1.5);
    for (const dx of [-.28, .27]) {
      B.cyl(x + dx, .93, d / 2 + 1.45, .068, .14, '#b58e54', 8, { bucket: 'solid' });
      B.add(P.torus, x + dx + .072, 1.0, d / 2 + 1.45, .105, .105, .10, '#b58e54', 0, 0, 0, 'solid');
    }
  }
  barrel(B, -w / 2 - .57, .04, d / 2 - .19, .81); barrel(B, -w / 2 - .60, .04, d / 2 - 1.03, .68);
  vine(B, -w / 2 + .17, .20, d / 2 + .19, 2.50, q);
  return { width: w + 2.18, depth: d + 2.5, floors: 2, feature: 'timber tavern with balcony, dormer, kitchen wing, tankard sign and furnished beer terrace' };
}

function buildShop(B, s, r, q) {
  const w = 5.7*B.plan.width, d = 4.8*B.plan.depth, h = 5.7*B.plan.height;
  terrace(B, w, d, q, 2.2); room(B, w, d, h, s, q, { timber: true });
  B.push(0, 0, d / 2);
  archedDoor(B, -1.76, .33, .99, 2.13, s, q);
  paneWindow(B, .72, .79, 2.67, 1.82, s, q, { shop: true, shutters: false, stone: false });
  awning(B, .66, 2.99, .16, 3.56, s, q);
  for (const xx of [-1.52, 1.48]) paneWindow(B, xx, 3.81, .94, 1.28, s, q, { stone: false });
  tradeSign(B, -w / 2 + .18, 3.03, .36, 'shopfront'); B.pop();
  sideWindows(B, w, d, [1.12, 3.80], s, q);
  const peak = gableRoof(B, w, d, h, .86, s, q, { frontGable: true, timber: true });
  chimney(B, -w * .31, -d * .22, h - .04, peak - h + .56, q);
  table(B, .77, .06, d / 2 + 1.04, 2.53, .78);
  for (let i = 0; i < 3; i++) {
    const xx = -.04 + i * .77; crate(B, xx, .92, d / 2 + 1.02, .67);
    for (let j = 0; j < 5; j++) B.sphere(xx + (j % 3 - 1) * .115, 1.39 + Math.floor(j / 3) * .10,
      d / 2 + 1.05 + (j % 2 - .5) * .14, .09, .085, .083,
      i === 0 ? '#c98359' : i === 1 ? '#a2af61' : '#dfb761', { proto: P.sph1, bucket: 'solid' });
  }
  for (let i = 0; i < 3; i++) rounded(B, w / 2 + .40, .14 + i * .10, d / 2 - .67,
    .69, .09, .50, ['#638e98', '#ca8f6c', '#d8bd8b'][i], 'cloth');
  crate(B, -w / 2 - .51, .04, 1.42, .74); planter(B, w / 2 + .43, .04, d / 2 + 1.39, .62, q);
  return { width: w, depth: d + 1.7, floors: 2, feature: 'front-gabled merchant house with striped canopy, large glazed shop display, produce crates and folded fabric' };
}

function herbPot(B, x, y, z, r, size = .42) {
  B.taper(x, y, z, size * .20, size * .28, size * .40, '#b47c55', 8, { bucket: 'solid' });
  B.cyl(x, y + size * .39, z, size * .29, size * .07, '#cd956a', 8, { bucket: 'solid' });
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, end = [x + Math.sin(a) * size * .21, y + size * (.85 + r() * .26), z + Math.cos(a) * size * .20];
    beam(B, [x, y + size * .4, z], end, .012, .012, '#557347', 'leaf');
    for (const sd of [-1, 1]) B.sphere(end[0] + sd * .05, end[1] - .12, end[2], .075, .025, .035,
      sd === 1 ? '#839d62' : '#537447', { proto: P.sph0, ry: a, bucket: 'leaf' });
  }
}

function buildApothecary(B, s, r, q) {
  const w = 5.1*B.plan.width, d = 4.7*B.plan.depth, h = 5.8*B.plan.height;
  const side=B.plan.wingSide,gw=1.86*(.65+B.plan.wingDepth*.65),gd=3.27*B.plan.wingDepth/.72;
  terrace(B, w + gw+.4, d, q, 1.9); room(B, w, d, h, { ...s, wall: '#dce0c7' }, q, { timber: true });
  B.push(0, 0, d / 2);
  archedDoor(B, -1.52, .33, .97, 2.15, s, q);
  paneWindow(B, .73, .86, 2.13, 1.69, s, q, { shop: true, shutters: false });
  // Bottle silhouettes are raised over the glazed display, visible at street scale.
  for (let row = 0; row < 2; row++) {
    rounded(B, .73, 1.12 + row * .65, .24, 1.91, .064, .16, '#aa8255', 'wood');
    for (let i = 0; i < 6; i++) bottle(B, -.09 + i * .32, 1.16 + row * .65, .24,
      ['#688b71', '#78939b', '#ba9055', '#5e8273'][i % 4], .78);
  }
  for (const xx of [-1.32, 1.27]) paneWindow(B, xx, 3.88, .82, 1.24, s, q, { stone: false });
  tradeSign(B, -w / 2 + .06, 3.03, .36, 'apothecary'); B.pop();
  sideWindows(B, w, d, [3.87], s, q, .74);
  const peak = gableRoof(B, w, d, h, .94, s, q, { frontGable: true, timber: true });
  chimney(B, -w * .27, -d * .22, h - .03, peak - h + .61, q);
  // A small glazed herb conservatory, modeled with individual framed lights.
  B.push(0,0,0,side<0?Math.PI:0);
  const gx = w / 2 + gw/2+.015, gz = -.24*side, gh = 2.42;
  rounded(B, gx, .26, gz, gw, .49, gd, '#c8bfa6', 'stone');
  for (const f of wallFaces(gw, gd)) {
    if (f.id === 'left') continue;
    B.push(gx + f.x, 0, gz + f.z, f.ry);
    const n = Math.ceil(f.len / .55);
    const topAt=xx=>(f.id==='front'||f.id==='back')
      ? gh+.75*(.5-(f.id==='back'?-xx:xx)/gw) : gh;
    for (let i = 0; i < n; i++) {
      const xx = -f.len / 2 + (i + .5) * f.len / n;
      B.box(xx, 1.46, 0, f.len / n - .06, 1.86, .04, '#84a6a4', { bucket: 'glass' });
      for (const yy of [.53, 1.36, gh]) rounded(B, xx, yy, .046, f.len / n, .057, .06, '#62847a', 'wood');
      const postX=-f.len/2+i*f.len/n,postTop=topAt(postX);
      rounded(B,postX,(.49+postTop)/2,.04,.065,postTop-.49,.075,'#62847a','wood');
    }
    const endTop=topAt(f.len/2);
    rounded(B,f.len/2,(.49+endTop)/2,.04,.065,endTop-.49,.075,'#62847a','wood');B.pop();
  }
  // Glass roof rises toward the main house and has three structural crossbars.
  const roofHigh = gh + .75;
  B.quad([gx - gw / 2, roofHigh, gz - gd / 2], [gx + gw / 2, gh, gz - gd / 2],
    [gx + gw / 2, gh, gz + gd / 2], [gx - gw / 2, roofHigh, gz + gd / 2], '#8bafac', 'glass');
  for (let i = 0; i <= 6; i++) beam(B, [gx - gw / 2, roofHigh + .02, gz - gd / 2 + i * gd / 6],
    [gx + gw / 2, gh + .02, gz - gd / 2 + i * gd / 6], .06, .06, '#62847a');
  for (const sd of [-1, 1]) beam(B, [gx + sd * gw / 2, sd < 0 ? roofHigh : gh, gz - gd / 2],
    [gx + sd * gw / 2, sd < 0 ? roofHigh : gh, gz + gd / 2], .08, .08, '#62847a');
  for (const sd of [-1, 1]) {
    const zz = gz + sd * gd / 2;
    B.tri([gx - gw / 2, gh, zz], [gx + gw / 2, gh, zz], [gx - gw / 2, roofHigh, zz], '#8bafac', 'glass');
    beam(B,[gx-gw/2,gh,zz],[gx-gw/2,roofHigh,zz],.065,.075,'#62847a');
    beam(B,[gx-gw/2,gh,zz],[gx+gw/2,gh,zz],.065,.075,'#62847a');
    beam(B,[gx-gw/2,roofHigh,zz],[gx+gw/2,gh,zz],.065,.075,'#62847a');
  }
  B.pop();
  table(B, side*.69, .04, d / 2 + 1.0, 1.77, .64);
  for (let i = 0; i < 5; i++) herbPot(B,side*(.01+i*.34),.94,d/2+1.0,q);
  herbPot(B, side*(w / 2 + .84), .07, d / 2 + .59, q, 1.15);
  flowerBox(B, -1.3, 3.68, d / 2 + .35, .9, q);
  return { width: w + gw, depth: d + 1.5, floors: 2, feature: 'sage plaster apothecary with flask sign, stocked bottle display and a framed glass herb conservatory' };
}

function plankWall(B, len, base, h, r, color = '#a38157', thickness = .17) {
  const n = Math.ceil(len / .28);
  for (let i = 0; i < n; i++) rounded(B, -len / 2 + (i + .5) * len / n, base + h / 2,
    0, len / n - .01, h, thickness, shade(color, .90 + r() * .20), 'wood');
  for (const yy of [base + .10, base + h - .13]) rounded(B, 0, yy, .09, len + .10, .15, .14, C.timber, 'wood');
}

function openShell(B, w, d, h, s, r, { wood = false, color = '#a38157', frontWidth = w - .72 } = {}) {
  // Only the floor fills the footprint. Back/side walls are thin, leaving the bay empty.
  B.box(0,.105,0,w,.32,d,'#bcb095',{bucket:'stone'});
  for (const f of wallFaces(w, d)) {
    if (f.id === 'front') continue;
    B.push(f.x, 0, f.z, f.ry);
    if (wood) plankWall(B, f.len, .30, h - .30, r, color);
    else {
      B.boxB(0, .29, 0, f.len, h - .29, .24, s.wall, { bucket: 'plaster' });
      stoneCourses(B, f.len, .08, .65, r); plasterWear(B, f.len, h, r);
    }
    B.pop();
  }
  const pier = (w - frontWidth) / 2;
  for (const sd of [-1, 1]) {
    rounded(B, sd * (w / 2 - pier / 2), h / 2 + .15, d / 2, pier, h - .30, .28,
      wood ? color : s.wall, wood ? 'wood' : 'plaster');
    rounded(B, sd * (w / 2 - .11), h / 2, d / 2 + .08, .20, h, .24, C.timber, 'wood');
  }
  rounded(B, 0, h - .26, d / 2, w - .36, .25, .30, C.timber, 'wood');
  for (const x of [-w / 2 + .13, w / 2 - .13]) for (const z of [-d / 2 + .12, d / 2 - .12])
    rounded(B, x, (h-.26)/2, z, .21, h-.26, .21, C.timber, 'wood');
}

function openDoorLeaf(B, x, z, base, w, h, yaw, r, color = '#a38157') {
  // Hinged leaves are displaced from the portal, so neither leaf fills the bay.
  B.push(x, base, z, yaw); B.push(w / 2, 0, 0);
  plankWall(B, w, 0, h, r, color, .10);
  beam(B, [-w / 2 + .08, .22, .07], [w / 2 - .08, h - .23, .07], .12, .07, '#78583d');
  for (const yy of [.3, h - .36]) rounded(B, -w / 2 + .13, yy, .13, .35, .063, .025, '#5f6257', 'metal');
  B.pop(); B.pop();
}

function trusses(B, w, d, h, pitch) {
  pitch*=B.plan?.pitch??1;
  for (const z of [-d * .30, d * .30]) {
    beam(B, [-w / 2 + .14, h - .22, z], [w / 2 - .14, h - .22, z], .16, .18, C.timber);
    beam(B, [-w / 2 + .16, h-.19, z], [0, h + w * pitch / 2 - .23, z], .14, .16, C.timber);
    beam(B, [0, h + w * pitch / 2 - .23, z], [w / 2 - .16, h-.19, z], .14, .16, C.timber);
    beam(B, [0, h - .22, z], [0, h + w * pitch / 2 - .23, z], .14, .16, C.timber);
  }
}

function workbench(B, x, y, z, w, r) {
  table(B, x, y, z, w, .86);
  rounded(B, x + w * .28, y + .95, z + .42, .27, .17, .20, '#696c60', 'metal');
  rounded(B, x + w * .28, y + .95, z + .56, .34, .08, .14, '#858477', 'metal');
  beam(B, [x + w * .28, y + .75, z + .56], [x + w * .28, y + 1.13, z + .56], .045, .045, '#686c5c', 'metal');
  for (let i = 0; i < 4; i++) rounded(B, x - w * .23, y + .99 + i * .048, z,
    .81, .046, .16, '#c29b67', 'wood', (r() - .5) * .07);
  rounded(B, x - .22, y + .95, z + .26, .30, .073, .11, '#6d6557', 'metal');
  beam(B, [x - .16, y + .95, z + .26], [x + .20, y + .95, z + .10], .07, .07, '#ac8051');
}

function buildWorkshop(B, s, r, q) {
  const w = 7.0*B.plan.width, d = 5.2*B.plan.depth, h = 3.6*B.plan.height;
  terrace(B, w, d, q); openShell(B, w, d, h, s, q);
  rounded(B, -.30, h / 2, d / 2, .24, h, .28, C.timber, 'wood');
  for (const x of [-w / 2 + .14, -.30, w / 2 - .14]) for (const sd of [-1, 1])
    if (x + sd * .7 > -w / 2 && x + sd * .7 < w / 2)
      beam(B, [x, h - .81, d / 2], [x + sd * .67, h - .13, d / 2], .12, .14, C.timber);
  trusses(B, w, d, h, .77);
  gableRoof(B, w, d, h, .77, s, q, { frontGable: true, timber: true, attic: true });
  openDoorLeaf(B, -w / 2 + .36, d / 2, .29, 1.19, 2.74, -1.45, q);
  workbench(B, -1.76, .27, .42, 2.26, q);
  B.push(w / 2 - .72, 0, .55, -Math.PI / 2); workbench(B, 0, .27, 0, 2.3, q); B.pop();
  // Racks on the inside rear wall, with individual handles and metal heads.
  rounded(B, -1.45, 2.34, -d / 2 + .23, 2.41, .14, .10, '#ac8251', 'wood');
  for (let i = 0; i < 5; i++) {
    const xx = -2.45 + i * .47;
    beam(B, [xx, 1.73, -d / 2 + .28], [xx, 2.46, -d / 2 + .28], .049, .049, '#b99159');
    rounded(B, xx + .08, 2.42, -d / 2 + .28, .24, .10, .07, '#74776b', 'metal');
  }
  for (let i = 0; i < 6; i++) rounded(B, -.44 + i * .15, .27 + 1.28, -d / 2 + .44,
    .12, 2.57, .09, '#b08c59', 'wood', -.17);
  crate(B, 1.92, .27, -1.70, .78); crate(B, 1.94, 1.02, -1.70, .61);
  lantern(B, -.30, 2.45, d / 2 + .13, .73);
  barrel(B, w / 2 + .49, .04, d / 2 - .56, .64);
  // A saw horse and loose lumber extend the workshop out onto its apron.
  table(B, 1.77, .04, d / 2 + .79, 1.52, .55);
  for (let i = 0; i < 3; i++) rounded(B, 1.66, .98 + i * .06, d / 2 + .78, 2.12, .054, .17, '#c3a375', 'wood');
  return { width: w, depth: d + 1.6, floors: 1, feature: 'two real open joinery bays with exposed trusses, stocked workbenches, vice, tool rack and lumber' };
}

function anvil(B, x, y, z) {
  rounded(B, x, y + .25, z, .50, .50, .49, '#8b6a49', 'wood');
  rounded(B, x, y + .56, z, .53, .14, .33, '#626c68', 'metal');
  rounded(B, x, y + .72, z, .24, .22, .24, '#636c65', 'metal');
  rounded(B, x, y + .90, z, .74, .19, .29, '#7a8276', 'metal');
  const shape = new THREE.Shape(); shape.moveTo(.29, y + .94); shape.lineTo(.73, y + .98);
  shape.lineTo(.34, y + .81); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: .21, bevelEnabled: false, steps: 1 });
  B.add(proto(geo), x, 0, z - .105, 1, 1, 1, '#7a8276', 0, 0, 0, 'metal'); geo.dispose();
}

function buildSmithy(B, s, r, q) {
  const w = 6.7*B.plan.width, d = 5.0*B.plan.depth, h = 3.49*B.plan.height;
  terrace(B, w, d, q); openShell(B, w, d, h, { ...s, wall: '#cbbfa5' }, q);
  trusses(B, w, d, h, .70);
  gableRoof(B, w, d, h, .70, s, q, { frontGable: true, timber: true, attic: false });
  // Hearth is a built masonry hood with an open coal recess, never a painted hole.
  const fx = 1.59, fz = 1.03, fw = 2.13, fd = 1.50;
  rounded(B, fx, .50, fz, fw, .50, fd, '#b7a68a', 'stone');
  for (const sd of [-1, 1]) rounded(B, fx + sd * .89, 1.38, fz, .36, 1.48, fd, stone(q), 'stone');
  rounded(B, fx, 1.88, fz, fw, .28, fd, '#b6a58c', 'stone');
  rounded(B, fx, 1.14, fz - .64, 1.61, .86, .19, '#897c69', 'stone');
  B.box(fx, .81, fz + .07, 1.48, .066, .98, '#67534b', { bucket: 'stone' });
  for (let i = 0; i < 13; i++) B.sphere(fx + (q() - .5) * 1.21, .88 + q() * .07, fz + (q() - .5) * .74,
    .09, .059, .087, i % 3 === 0 ? '#d99147' : '#5d5248', { proto: P.sph0, bucket: i % 3 === 0 ? 'glassLit' : 'stone' });
  // Hood narrows to a separate stack that safely clears the roof.
  for (const f of wallFaces(fw, fd)) {
    const inset = f.id === 'front' || f.id === 'back' ? .31 : .51;
    B.push(fx + f.x, 0, fz + f.z, f.ry);
    B.quad([-f.len / 2, 2.02, 0], [f.len / 2, 2.02, 0], [f.len * .26, 2.98, -inset],
      [-f.len * .26, 2.98, -inset], '#ab9a80', 'stone'); B.pop();
  }
  chimney(B, fx, fz, 2.89, 3.37, q);
  anvil(B, -.99, .27, 1.35); workbench(B, -1.92, .27, -1.60, 1.69, q);
  // Bellows and quenching tub are distinct small volumetric props.
  B.sphere(.31, 1.13, fz, .28, .10, .54, '#8c6644', { proto: P.sph1, rz: -.15, bucket: 'wood' });
  beam(B, [.31, 1.13, fz + .44], [.31, 1.13, fz + .94], .065, .065, '#b5905d');
  beam(B, [.46, 1.13, fz], [.80, 1.13, fz], .075, .075, '#756e58', 'metal');
  B.cyl(-2.2, .28, 1.57, .46, .52, '#926b47', 12, { bucket: 'wood' });
  B.cyl(-2.2, .805, 1.57, .407, .008, '#557c81', 12, { bucket: 'glass' });
  B.add(P.torus, -2.2, .815, 1.57, .88, .88, .36, '#696d60', Math.PI / 2, 0, 0, 'metal');
  B.push(0, 0, d / 2); tradeSign(B, -w / 2 + .07, 2.93, .18, 'smithy'); lantern(B, w / 2 - .16, 2.57, .09, .72); B.pop();
  for (let i = 0; i < 5; i++) rounded(B, w / 2 + .45, .10 + i * .069, 1.16, .91, .054, .11, '#67746e', 'metal');
  return { width: w, depth: d, floors: 1, feature: 'open forge bay with masonry hearth recess, coal bed, tapered hood, tall chimney, anvil, bellows and quenching tub' };
}

function buildWarehouse(B, s, r, q) {
  const w = 8.4*B.plan.width, d = 6.2*B.plan.depth, h = 6.0*B.plan.height, opening = 2.84;
  terrace(B, w, d, q); openShell(B, w, d, h, s, q, { frontWidth: opening });
  // Ground portal and upper loading hatch are formed from separate wall pieces.
  const sideWidth = (w - opening) / 2;
  for (const sd of [-1, 1]) {
    B.push(sd * (opening / 2 + sideWidth / 2), 0, d / 2);
    stoneCourses(B, sideWidth, .06, .88, q);
    // These portal piers have depth, unlike the closed-room facade plane.
    // Seat the whole window reveal at their outer face so glass stays visible.
    B.push(0,0,.145);
    paneWindow(B, 0, 1.43, .73, 1.19, s, q, { shutters: false });
    paneWindow(B, 0, 4.35, .79, 1.13, s, q, { shutters: false, stone: false });B.pop();B.pop();
  }
  rounded(B, 0, 3.31, d / 2, opening, .44, .30, '#bba989', 'stone');
  rounded(B, 0, 3.84, d / 2, opening, .65, .22, s.wall, 'plaster');
  const hatchTop=Math.min(5.60,h-.24);
  rounded(B,0,(h+hatchTop)/2,d/2,opening,h-hatchTop,.22,s.wall,'plaster');
  for (const sd of [-1, 1]) rounded(B, sd * 1.13, 4.93, d / 2, .58, 1.39, .22, s.wall, 'plaster');
  for (const sd of [-1, 1]) rounded(B, sd * (opening / 2 + .03), 1.73, d / 2 + .10,
    .24, 3.05, .36, C.timber, 'wood');
  openDoorLeaf(B, -opening / 2, d / 2 + .10, .27, opening / 2, 2.81, -1.19, q, '#8f7350');
  openDoorLeaf(B, opening / 2, d / 2 + .10, .27, opening / 2, 2.81, Math.PI + 1.19, q, '#8f7350');
  for (const f of wallFaces(w, d)) {
    B.push(f.x, 0, f.z, f.ry);
    for (const yy of [3.57, h - .32]) rounded(B, 0, yy, .16, f.len + .13, .20, .18, C.timber, 'wood');
    for (let i = 0; i <= 4; i++) {
      const x = -f.len / 2 + i * f.len / 4;
      if (f.id === 'front' && Math.abs(x) < .86) continue;
      const bottom=3.575,top=h-.28;rounded(B,x,(bottom+top)/2,.14,.19,top-bottom,.18,C.timber,'wood');
    }
    B.pop();
  }
  rounded(B, 0, 3.72, -.25, w - .43, .18, d - .55, '#997951', 'wood');
  gableRoof(B, w, d, h, .72, s, q, { frontGable: true, timber: true, attic: false });
  trusses(B, w, d, h, .72);
  rounded(B, 0, 4.24, d / 2 + .34, 1.89, .15, .88, '#ac8454', 'wood');
  beam(B, [0, 6.53, d / 2 - .5], [0, 6.53, d / 2 + 1.24], .20, .20, C.timber);
  beam(B, [0, 5.73, d / 2 + .08], [0, 6.53, d / 2 + 1.17], .13, .13, C.timber);
  B.add(P.torus, 0, 6.34, d / 2 + 1.12, .27, .27, .28, '#766e58', 0, Math.PI / 2, 0, 'metal');
  beam(B, [0, 6.3, d / 2 + 1.12], [0, 3.10, d / 2 + 1.12], .025, .025, '#c1a475', 'solid');
  crate(B, 0, 2.50, d / 2 + 1.12, .90);
  for (const sd of [-1, 1]) beam(B, [sd * .31, 3.08, d / 2 + 1.12], [0, 3.44, d / 2 + 1.12], .022, .022, '#bfa170', 'solid');
  for (const [x, z, n] of [[-2.7, -1.7, 2], [2.6, .65, 3], [-2.5, .87, 1]])
    for (let i = 0; i < n; i++) crate(B, x, .28 + i * .74, z, .76);
  barrel(B, 2.76, .28, -1.72, .94); barrel(B, 1.77, .28, -1.72, .84);
  crate(B, w / 2 + .57, .06, 1.75, .81); ropeCoil(B, w / 2 + .59, .06, .61, 1.5);
  lantern(B, -opening / 2 - .49, 2.55, d / 2 + .18, .86);
  return { width: w, depth: d + 1.8, floors: 2, feature: 'stone and timber warehouse with open double portal, real loft hatch, loading platform, pulley hoist and stacked stores' };
}

function wheel(B, x, y, z, radius = .47, yaw = 0) {
  B.push(x, y, z, yaw);
  B.add(P.torus, 0, 0, 0, radius * 2, radius * 2, .74, '#7d6549', 0, 0, 0, 'wood');
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    beam(B, [0, 0, 0], [Math.cos(a) * radius, Math.sin(a) * radius, 0], .035, .04, '#b08c5a');
  }
  B.cyl(0, 0, -.085, .082, .18, '#876b48', 8, { rx: Math.PI / 2, bucket: 'wood' });
  B.pop();
}

function buildShed(B, s, r, q) {
  const w = 3.72*B.plan.width, d = 3.20*B.plan.depth, h = 2.65*B.plan.height, pitch = .26;
  terrace(B, w, d, q, 1.3); openShell(B, w, d, h, s, q, { wood: true, color: '#a6875b', frontWidth: 1.86 });
  // A shed roof, with thick triangular side infill under its rising back edge.
  leanRoof(B, 0, 0, w + .18, d + .52, h + (d + .52) * pitch, pitch, s, q);
  for (const sd of [-1, 1]) {
    B.push(sd * w / 2, 0, 0, sd * Math.PI / 2);
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-d / 2, h).lineTo(d / 2, h)
      .lineTo(d / 2, h + d * pitch).closePath(), { depth: .15, bevelEnabled: false });
    // Local side X maps to +/- world Z, so opposite side wedges reverse together.
    B.add(proto(geo), 0, 0, -.075, sd, 1, 1, '#9c7c54', 0, 0, 0, 'wood'); geo.dispose(); B.pop();
  }
  rounded(B, 0, h + d * pitch / 2, -d / 2, w, d * pitch, .17, '#a6875b', 'wood');
  openDoorLeaf(B, -.94, d / 2 + .10, .29, .92, 2.17, -1.48, q);
  openDoorLeaf(B, .94, d / 2 + .10, .29, .92, 2.17, Math.PI + 1.35, q);
  workbench(B, -.26, .26, -1.02, 1.91, q);
  crate(B, 1.01, .27, .40, .69); barrel(B, w / 2 + .49, .04, .58, .57);
  wheel(B, -w / 2 - .12, .54, .19, .45, Math.PI / 2);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) {
    const xx = w / 2 + .44 + (i - (2 - row) / 2) * .23;
    const logY=.118 + row * .19;
    B.cyl(xx, logY, -1.2, .105, .84, '#986b44', 8, { rx: Math.PI / 2, bucket: 'wood' });
    B.cyl(xx, logY, -.356, .087, .013, '#ceb07d', 8, { rx: Math.PI / 2, bucket: 'wood' });
  }
  herbPot(B, -w / 2 - .40, .03, d / 2 + .72, q, .98);
  return { width: w, depth: d, floors: 1, feature: 'weathered plank shed with a single tiled roof slope, open doors, potting bench, spare wagon wheel and stacked cut logs' };
}

function hay(B, x, y, z, w, d, h, r) {
  rounded(B, x, y + h / 2, z, w, h, d, '#bd9c50', 'solid');
  for (let i = 0; i < 26; i++) {
    const xx = x + (r() - .5) * w * .93, yy = y + .05 + r() * (h - .1);
    beam(B, [xx, yy, z + d / 2 + .012], [xx + .14, yy + .035, z + d / 2 + .012], .012, .008, '#d9ba6b', 'solid');
  }
  for (const sd of [-1, 1]) rounded(B, x + sd * w * .27, y + h / 2, z + d / 2 + .02, .028, h, .025, '#8e7447', 'solid');
}

function buildBarn(B, s, r, q) {
  const w = 7.4*B.plan.width, d = 7.0*B.plan.depth, h = 4.6*B.plan.height, opening = 3.45;
  terrace(B, w, d, q); openShell(B, w, d, h, s, q, { wood: true, color: '#aa7650', frontWidth: opening });
  const pw = (w - opening) / 2;
  for (const sd of [-1, 1]) {
    B.push(sd * (opening / 2 + pw / 2), 0, d / 2);
    plankWall(B, pw, .30, h - .30, q, '#aa7650'); stoneCourses(B, pw, .06, .48, q); B.pop();
  }
  B.push(0, 0, d / 2); plankWall(B, opening, 3.36, h - 3.36, q, '#aa7650'); B.pop();
  rounded(B, 0, 3.33, d / 2, opening + .25, .23, .29, C.timber, 'wood');
  for (const f of wallFaces(w, d)) {
    if (f.id === 'front') continue;
    B.push(f.x, 0, f.z, f.ry); stoneCourses(B, f.len, .04, .46, q);
    for (const xx of [-f.len * .32, 0, f.len * .32]) {
      rounded(B, xx, h / 2, .10, .17, h, .17, C.timber, 'wood');
      beam(B, [xx - .62, .72, .14], [xx + .62, 2.70, .14], .12, .10, C.timber);
    }
    B.pop();
  }
  trusses(B, w, d, h, .99);
  gableRoof(B, w, d, h, .99, s, q, { frontGable: true, timber: true, attic: true, ov: .47 });
  // The loft occupies the rear half; the front bay remains open to the rafters.
  rounded(B, 0, 3.34, -d * .23, w - .39, .17, d * .47, '#99794f', 'wood');
  openDoorLeaf(B, -opening / 2, d / 2 + .08, .28, opening / 2, 2.91, -1.30, q, '#a87a50');
  openDoorLeaf(B, opening / 2, d / 2 + .08, .28, opening / 2, 2.91, Math.PI + 1.30, q, '#a87a50');
  hay(B, 2.52, .28, -.47, 1.51, 1.19, .76, q); hay(B, 2.37, 1.04, -.69, 1.19, .97, .70, q);
  hay(B, -2.47, .28, -1.72, 1.34, 1.25, .82, q); hay(B, -1.49, 3.44, -2.10, 1.41, 1.2, .74, q);
  // Low cart parked in the left stall, with wheels, axle and open plank sides.
  const cx = -2.43, cz = 1.30;
  rounded(B, cx, .77, cz, 1.18, .14, 1.47, '#a98553', 'wood');
  for (const sd of [-1, 1]) {
    wheel(B, cx + sd * .73, .58, cz, .42, Math.PI / 2);
    for (let i = 0; i < 3; i++) rounded(B, cx + sd * .59, .93 + i * .15, cz, .075, .12, 1.44, '#b18b57', 'wood');
  }
  beam(B, [cx - .8, .58, cz], [cx + .8, .58, cz], .11, .11, '#73664c', 'metal');
  for (const sd of [-1, 1]) beam(B, [cx + sd * .4, .76, cz + .62], [cx + sd * .4, .63, cz + 1.56], .07, .08, '#a98553');
  barrel(B, w / 2 + .50, .04, 1.69, .75);
  beam(B, [w / 2 + .19, .10, d / 2 + .24], [w / 2 + .17, 2.12, d / 2 - .09], .055, .055, '#b29461');
  for (const dx of [-.10, 0, .10]) beam(B, [w / 2 + .17 + dx, 1.89, d / 2 - .055],
    [w / 2 + .17 + dx, 2.31, d / 2 - .14], .025, .025, '#707363', 'metal');
  lantern(B, opening / 2 + .47, 2.75, d / 2 + .11, .75);
  return { width: w, depth: d + 1.8, floors: 1, feature: 'tall ochre timber barn with open braced doors, exposed roof trusses, rear hayloft, tied hay bales, farm cart and pitchfork' };
}

const builders = { seasidehouse: buildSeaside, tavern: buildTavern, shopfront: buildShop,
  apothecary: buildApothecary, workshop: buildWorkshop, smithy: buildSmithy,
  warehouse: buildWarehouse, shed: buildShed, barn: buildBarn };
const aliases = { seaside: 'seasidehouse', coastalhouse: 'seasidehouse', shop: 'shopfront', blacksmith: 'smithy' };

export function buildTrade(kind, seed = 4217, materials, options = {}) {
  const normalized = String(kind).toLowerCase().replace(/[\s_-]+/g, '');
  const canonical = aliases[normalized] || normalized;
  if (!builders[canonical]) throw new Error(`Unknown trade building: ${kind}`);
  const r = makeRng(hash(seed, canonical, 'trade-architecture'));
  const q = makeRng(hash(seed, canonical, 'trade-details'));
  const B = new Builder(r); B.jit = .020;
  B.plan=architecturePlan(canonical,seed);
  if (options.record || options.log) B.log = [];
  const s = { wall: r.pick(C.wall), shutter: r.pick(C.shutter), door: r.pick(['#a57644', '#94663e', '#b18049']),
    blue: options.roof === 'blue' || (options.roof !== 'clay' && ['seasidehouse', 'apothecary', 'warehouse'].includes(canonical)),
    awning: r.pick(['#58868d', '#a87658', '#62816b']) };
  const scale = .97 + r() * .06;
  B.push(0, 0, 0, 0, 0, 0, scale);
  const spec = builders[canonical](B, s, r, q); B.pop();
  const group = B.finish(materials); group.name = `procedural-${canonical}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3, seed, kind, log: B.log,
    spec: { ...spec, architecture:B.plan, width: spec.width * scale, depth: spec.depth * scale, wall: canonical === 'apothecary' ? '#dce0c7' : s.wall,
      shutter: s.shutter, roof: s.blue ? 'blue slate' : 'terracotta pan tiles' },
    height: bounds.max.y, bounds };
}
