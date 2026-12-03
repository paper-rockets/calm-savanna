// Civic buildings: every arch, roof, clock, dome and market stall is geometry.
import * as THREE from 'three';
import { Builder, P, shade } from './builder.js';
import { makeRng, hash } from './rng.js';
import {architecturePlan} from './architecture-variation.js';
import { architectureKit } from './building-proof.js';
import { planter, barrel, crate, lantern, bench, hangingSign } from './details.js';

const { C, proto, rounded, beam, wallFaces, stoneCourses, quoins, plasterWear,
  paneWindow, archedDoor, gableRoof, chimney, timberFrame, balcony, awning, patio } = architectureKit;

export const CIVIC_KINDS = ['school', 'townhall', 'guildhall', 'clockhall', 'library', 'bathhouse', 'markethall', 'marketstallhall'];
const stone = r => r.pick(C.stone);
const DOME_CORE = proto(new THREE.SphereGeometry(.5, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2));

function extruded(B, points, depth, color, bucket = 'stone') {
  const outline=points.filter((p,i)=>!i||Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1])>1e-8);
  if(outline.length>2&&Math.hypot(outline[0][0]-outline.at(-1)[0],outline[0][1]-outline.at(-1)[1])<1e-8)outline.pop();
  // Stepped decorative gables contain adjoining coplanar runs. Removing their
  // duplicate/collinear knots avoids extrusion slivers after Float32 storage.
  let changed=true;
  while(changed&&outline.length>3){
    changed=false;
    for(let i=0;i<outline.length;i++){
      const a=outline[(i+outline.length-1)%outline.length],b=outline[i],c=outline[(i+1)%outline.length];
      const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1];
      if(Math.abs(ux*vy-uy*vx)<1e-9&&ux*vx+uy*vy>=0){outline.splice(i,1);changed=true;break;}
    }
  }
  const shape = new THREE.Shape();
  outline.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10, steps: 1 });
  B.add(proto(g), 0, 0, -depth / 2, 1, 1, 1, color, 0, 0, 0, bucket);
  g.dispose();
}

// A masonry opening with no slab, door or painted dark rectangle behind it.
function archBay(B, x, z, base, width, height, depth, r, top = height + .34) {
  const radius = width / 2, spring = base + height - radius;
  B.push(x, 0, z);
  for (const side of [-1, 1]) {
    const n = Math.ceil((height - radius) / .36), rh = (height - radius) / n;
    // Recessed mortar carries every course; the small joints are shallow seams,
    // never holes all the way through a load-bearing arcade or belfry pier.
    B.boxB(side * (radius + .17), base - .012, 0, .305, spring - base + .045,
      depth - .045, C.mortar, { bucket: 'stone' });
    for (let i = 0; i < n; i++) rounded(B, side * (radius + .17), base + (i + .5) * rh, 0,
      .34, rh - .02, depth, stone(r), 'stone');
    rounded(B, side * (radius + .17), (base-.03)/2, 0, .48, base+.03, depth + .13, '#c1b293', 'stone');
    rounded(B, side * (radius + .17), spring - .025, 0, .45, .14, depth + .08, '#d8c7a6', 'stone');
  }
  const segments = 13, outer = radius + .29;
  for (let i = 0; i < segments; i++) {
    const a = i * Math.PI / segments + .009, b = (i + 1) * Math.PI / segments - .009;
    const poly = [[radius * Math.cos(a), spring + radius * Math.sin(a)],
      [outer * Math.cos(a), spring + outer * Math.sin(a)],
      [outer * Math.cos(b), spring + outer * Math.sin(b)],
      [radius * Math.cos(b), spring + radius * Math.sin(b)]];
    extruded(B, poly, depth + .04, stone(r));
  }
  // Fill only the space above the curve, leaving the opening genuinely empty.
  const shape = new THREE.Shape();
  shape.moveTo(-radius - .34, base + top);
  shape.lineTo(radius + .34, base + top);
  shape.lineTo(radius + .34, spring);
  shape.lineTo(radius, spring);
  shape.absarc(0, spring, radius, 0, Math.PI, false);
  shape.lineTo(-radius - .34, spring);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - .055, bevelEnabled: false, curveSegments: 13, steps: 1 });
  B.add(proto(g), 0, 0, -(depth - .055) / 2, 1, 1, 1, '#d5c6a8', 0, 0, 0, 'stone');
  g.dispose();
  B.pop();
}

function volume(B, w, d, height, s, r, { base = .34, x = 0, z = 0, wear = true } = {}) {
  B.push(x, 0, z);
  B.boxB(0, base, 0, w, height - base, d, s.wall, { bucket: 'plaster' });
  B.boxB(0, -.055, 0, w, .405, d, C.mortar, { bucket: 'stone' });
  for (const f of wallFaces(w, d)) {
    B.push(f.x, 0, f.z, f.ry);
    stoneCourses(B, f.len, .10, .52, r);
    if (wear) plasterWear(B, f.len, height, r);
    B.pop();
  }
  quoins(B, w, d, height, r);
  rounded(B, 0, height - .22, 0, w + .14, .15, d + .14, '#caba98', 'stone');
  B.pop();
}

function frontWindows(B, w, z, ys, s, r, count = 3, { center = true, width = .91, height = 1.24, shutters = true } = {}) {
  if(B.plan?.kind==='school')count=B.plan.bays===2?3:5;
  B.push(0, 0, z, z < 0 ? Math.PI : 0);
  for (const y of ys) for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * (w / count);
    if (!center && Math.abs(x) < .15) continue;
    paneWindow(B, x, y, width, height, s, r, { shutters, flowers: false });
  }
  B.pop();
}

function sideWindows(B, w, d, ys, s, r, count = 2) {
  for (const side of [-1, 1]) {
    B.push(side * w / 2, 0, 0, side * Math.PI / 2);
    for (const y of ys) for (let i = 0; i < count; i++) paneWindow(B,
      (i - (count - 1) / 2) * d / count, y, .81, 1.19, s, r, { flowers: false });
    B.pop();
  }
}

function clock(B, x, y, z, radius, r) {
  B.cyl(x, y, z + .018, radius + .13, .10, '#937955', 16, { rx: Math.PI / 2, bucket: 'metal' });
  B.cyl(x, y, z + .12, radius, .025, '#f3dfaf', 16, { rx: Math.PI / 2, bucket: 'solid' });
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const a0 = radius * .77, a1 = radius * (i % 3 === 0 ? .94 : .88);
    beam(B, [x + Math.sin(a) * a0, y + Math.cos(a) * a0, z + .17],
      [x + Math.sin(a) * a1, y + Math.cos(a) * a1, z + .17], .031, .024, '#514a3c', 'metal');
  }
  const hour = (9 + r() * 2) * Math.PI / 6, minute = (.7 + r() * .6) * Math.PI;
  beam(B, [x, y, z + .19], [x + Math.sin(hour) * radius * .48, y + Math.cos(hour) * radius * .48, z + .19], .047, .031, '#51483d', 'metal');
  beam(B, [x, y, z + .20], [x + Math.sin(minute) * radius * .72, y + Math.cos(minute) * radius * .72, z + .20], .036, .025, '#51483d', 'metal');
  B.sphere(x, y, z + .21, .066, .066, .032, '#9c743d', { bucket: 'metal' });
}

function pyramidRoof(B, x, z, y, w, d, height, s, r) {
  const palette = s.blue ? C.slate : C.roof, bucket = s.blue ? 'slate' : 'tile';
  const rows = Math.max(5, Math.ceil(height / .26));
  for (const f of wallFaces(w + .35, d + .35)) {
    B.push(x + f.x, 0, z + f.z, f.ry);
    const deep = (f.id === 'front' || f.id === 'back' ? d : w) / 2 + .175;
    for (let row = 0; row < rows; row++) {
      const t0 = row / rows, t1 = (row + 1) / rows;
      const cols = Math.max(1, Math.ceil(f.len * t1 / .27));
      for (let col = 0; col < cols; col++) {
        const u0 = col / cols - .5, u1 = (col + 1) / cols - .5;
        B.quad([u0 * f.len * t0, y + height * (1 - t0), -deep * (1 - t0)],
          [u1 * f.len * t0, y + height * (1 - t0), -deep * (1 - t0)],
          [u1 * f.len * t1, y + height * (1 - t1), -deep * (1 - t1)],
          [u0 * f.len * t1, y + height * (1 - t1), -deep * (1 - t1)], r.pick(palette), bucket);
      }
    }
    beam(B, [-f.len / 2, y, 0], [f.len / 2, y, 0], .14, .17, C.timber);
    B.pop();
  }
}

function flag(B, x, y, z, color = '#b95d45') {
  beam(B, [x, y, z], [x, y + 1.0, z], .032, .032, '#8a7754', 'metal');
  B.quad([x, y + .91, z], [x + .74, y + .84, z + .06], [x + .56, y + .66, z + .04], [x, y + .64, z], color, 'cloth');
  B.sphere(x, y + 1.0, z, .042, .042, .042, '#c9a566', { bucket: 'metal' });
}

function belfry(B, x, z, y, width, s, r, height = 1.50) {
  // A saddle fills the space between the ridge and the cupola's broad base.
  const roofY=B.roofRidge??(y-.12),saddle=Math.max(.12,y-roofY+width*.65);
  B.boxB(x,y-saddle,z,width*.87,saddle+.05,width*.87,s.wall,{bucket:'plaster'});
  rounded(B, x, y + .06, z, width + .25, .17, width + .25, '#c9b997', 'stone');
  for (const f of wallFaces(width, width)) {
    B.push(x + f.x, y + .13, z + f.z, f.ry);
    archBay(B, 0, 0, 0, width - .67, height - .17, .23, r, height);
    B.pop();
  }
  beam(B, [x - (width / 2 - .15), y + height - .27, z], [x + (width / 2 - .15), y + height - .27, z], .12, .12, C.timber);
  const bellScale=Math.min(1,(height-.37)/.98);
  beam(B,[x,y+.96*bellScale,z],[x,y+height-.27,z],.045,.045,'#665d49','metal');
  B.cyl(x, y + .52*bellScale, z, .23, .45*bellScale, '#a68143', 12, { bucket: 'metal' });
  B.taper(x, y + .35*bellScale, z, .33, .23, .19*bellScale, '#b39050', 12, { bucket: 'metal' });
  B.sphere(x, y + .36*bellScale, z, .075, .08*bellScale, .075, '#574c37', { bucket: 'metal' });
  pyramidRoof(B, x, z, y + height + .12, width, width, .78, s, r);
  flag(B, x, y + height + .92, z);
}

function steppedFront(B, w, z, y, peak, r, { cap = true } = {}) {
  const half = w / 2, rise = peak - y, step = half / 4;
  const points = [[-half, y], [half, y], [half, y + rise * .17]];
  for (let i = 0; i < 4; i++) {
    points.push([half - i * step, y + rise * (i + 1) / 4]);
    points.push([half - (i + 1) * step, y + rise * (i + 1) / 4]);
  }
  for (let i = 3; i >= 0; i--) {
    points.push([-half + (i + 1) * step, y + rise * (i + 1) / 4]);
    points.push([-half + i * step, y + rise * (i + 1) / 4]);
  }
  B.push(0, 0, z); extruded(B, points, .32, '#e4cfab', 'plaster'); B.pop();
  if (cap) for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    const xx = side * (half - (i + .5) * step), yy = y + rise * (i + 1) / 4;
    rounded(B, xx, yy + .02, z, step + .055, .15, .48, '#cdbb96', 'stone');
    rounded(B, side * (half - i * step), yy - rise / 8, z + .045, .22, rise / 4, .40, stone(r), 'stone');
  }
}

function shield(B, x, y, z, width, color = '#376e88', icon = 'star') {
  B.push(x, y, z);
  extruded(B, [[-width / 2, .64], [width / 2, .64], [width / 2, -.15], [0, -.58], [-width / 2, -.15]], .06, color, 'cloth');
  for (const side of [-1, 1]) beam(B, [side * width / 2, .59, .045], [side * width / 2, -.16, .045], .045, .025, '#d7af61', 'metal');
  beam(B, [-width / 2, .62, .045], [width / 2, .62, .045], .045, .025, '#d7af61', 'metal');
  if (icon === 'book') {
    B.quad([-.25, -.18, .065], [0, -.10, .095], [0, .33, .095], [-.25, .40, .065], '#e9d59e', 'solid');
    B.quad([0, -.10, .095], [.25, -.18, .065], [.25, .40, .065], [0, .33, .095], '#e9d59e', 'solid');
    beam(B, [0, -.10, .10], [0, .35, .10], .028, .02, '#a47842', 'wood');
  } else {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      B.tri([0, .10, .07], [Math.sin(a) * .31, .10 + Math.cos(a) * .31, .07],
        [Math.sin(a + .60) * .13, .10 + Math.cos(a + .60) * .13, .07], '#dfb768', 'metal');
    }
  }
  B.pop();
}

function terrace(B, w, d, r) {
  patio(B, w, d, r);
  for (const side of [-1, 1]) planter(B, side * (w / 2 + .43), .07, d / 2 + .70, .57, r);
}

function buildSchool(B, s, r, q) {
  const w = 10.7*B.plan.width, d = 5.6*B.plan.depth, h = 5.63*B.plan.height;
  terrace(B, w, d, q); volume(B, w, d, h, s, r);
  frontWindows(B, w, d / 2, [.88, 3.62], s, r, 5, { center: false, width: .91 });
  sideWindows(B, w, d, [.88, 3.62], s, r);
  frontWindows(B, w, -d / 2, [.88, 3.62], s, r, 5);
  B.push(0, 0, d / 2); archedDoor(B, 0, .34, 1.47, 2.42, s, r); paneWindow(B, 0, 3.56, .90, 1.31, s, r, { shutters: false }); B.pop();
  const peak = gableRoof(B, w, d, h, .71, s, r, { attic: true, ov: .36 });
  B.push(0, 0, d / 2 + .16);
  B.boxB(0, h - .18, -.32, 3.14, .62, .85, s.wall, { bucket: 'plaster' });
  gableRoof(B, 3.25, 1.21, h + .40, .97, s, r, { frontGable: true, attic: false, ov: .20 });
  // The clock is on the front gable plane, ahead of the infill and roof.
  clock(B, 0, h + 1.04, .60, .38, r); B.pop();
  belfry(B, 0, -.20, peak + .15, 1.59, s, r, 1.54);
  chimney(B, -w * .35, -.58, h, peak - h + .66, r);
  chimney(B, w * .35, -.58, h, peak - h + .53, r);
  bench(B, w * .28, .06, d / 2 + 1.28, 2.3);
  return { width: w, depth: d, floors: 2, feature: 'symmetrical school, clock gable and open bell cupola' };
}

function arcade(B, w, d, bays, r, { y = .23, height = 2.95, back = false } = {}) {
  const bayW = w / bays - .44;
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + (i + .5) * w / bays;
    archBay(B, x, d / 2, y, bayW, height, .53, r, height + .38);
    if (back) { B.push(0, 0, 0, Math.PI); archBay(B, x, d / 2, y, bayW, height, .53, r, height + .38); B.pop(); }
  }
  rounded(B, 0, y + height + .42, 0, w + .22, .22, d + .25, '#c3b392', 'stone');
}

function buildTownHall(B, s, r, q) {
  const w = 9.0*B.plan.width, d = 5.15*B.plan.depth, arcadeH = 3.18, h = 6.19*B.plan.height;
  terrace(B, w, d, q); arcade(B, w, d, 3, r, { height: arcadeH });
  // Public loggia opens onto a recessed entrance and side passages.
  volume(B, w - .64, d - 1.26, h, s, r, { base: .34, z: -.34, wear: false });
  B.push(0, 0, d / 2 - .98); archedDoor(B, 0, .34, 1.23, 2.50, s, r); B.pop();
  B.boxB(0, arcadeH + .50, 0, w, h - arcadeH - .50, d, s.wall, { bucket: 'plaster' });
  frontWindows(B, w, d / 2, [4.35], s, r, 3, { width: 1.10, height: 1.23 });
  sideWindows(B, w, d, [4.35], s, r);
  const peak = gableRoof(B, w, d, h, .68, s, r, { attic: false, ov: .31 });
  steppedFront(B, 4.4, d / 2 + .12, h - .10, peak + 1.02, r);
  B.push(0, 0, d / 2 + .26); paneWindow(B, 0, h + .64, .71, 1.12, s, r, { shutters: false }); B.pop();
  shield(B, 0, 4.40, d / 2 + .35, .87, '#376b87');
  for (const side of [-1, 1]) { lantern(B, side * 3.08, 2.66, d / 2 + .36, .70); shield(B, side * 3.9, 4.42, d / 2 + .23, .65, '#ae5d43'); }
  chimney(B, -3.18, -.65, h, 2.28, r); chimney(B, 3.2, -.69, h, 2.00, r);
  flag(B, 0, peak + 1.18, d / 2 + .12, '#376b87');
  return { width: w, depth: d, floors: 2, feature: 'stepped civic facade above an open three-bay loggia' };
}

function buildGuildHall(B, s, r, q) {
  const w = 10.5*B.plan.width, d = 5.2*B.plan.depth, h = 5.77*B.plan.height, center = 3.75;
  terrace(B, w, d, q); volume(B, w, d, h, s, r);
  for (const side of [-1, 1]) {
    B.push(side * 3.62, 0, d / 2); paneWindow(B, 0, 1.02, 1.28, 1.69, s, r, { shutters: false }); paneWindow(B, 0, 3.80, 1.21, 1.19, s, r); B.pop();
  }
  sideWindows(B, w, d, [1.03, 3.80], s, r);
  B.push(0, 0, d / 2 + .27);
  B.boxB(0, .34, -.11, center, h + .36, .57, s.wall, { bucket: 'plaster' });
  B.push(0,0,.20);archedDoor(B, 0, .34, 1.67, 2.70, s, r);B.pop();
  shield(B, 0, 4.19, .32, 1.26, '#a24e3a'); B.pop();
  const peak = gableRoof(B, w, d, h, .71, s, r, { attic: false, ov: .29 });
  steppedFront(B, center, d / 2 + .52, h - .06, peak + 1.0, r);
  B.push(0, 0, d / 2 + .72); paneWindow(B, 0, h + .48, .65, .99, s, r, { shutters: false }); B.pop();
  for (const side of [-1, 1]) {
    B.push(side * 3.86, 0, 0); steppedFront(B, 2.38, d / 2 + .11, h, peak - .15, r); B.pop();
    shield(B, side * 4.76, 3.89, d / 2 + .22, .65, '#a24e3a');
  }
  // Side guild porch has a long bench for work and conversation.
  B.push(w * .28, 0, d / 2 + .55);
  for (const side of [-1, 1]) rounded(B, side * 1.36, 1.39, 1.07, .16, 2.62, .16, C.timber, 'wood');
  B.push(0, 0, .21); gableRoof(B, 3.10, 2.0, 2.91, .42, s, r, { attic: false, ov: .15 }); B.pop();
  bench(B, 0, .07, .65, 2.18); B.pop();
  chimney(B, -3.96, -.6, h, 2.7, r);
  return { width: w, depth: d, floors: 2, feature: 'guild crest, central stepped stone portal and meeting porch' };
}

function buildClockHall(B, s, r, q) {
  const w = 10.8*B.plan.width, d = 4.6*B.plan.depth, lower = 3.18, tw = 2.64;
  terrace(B, w, d, q); arcade(B, w, d, 5, r, { height: 2.74, back: true });
  // Roofed wings meet a tall clock tower; the arcade is open from both sides.
  gableRoof(B, w, d, lower + .36, .61, s, r, { attic: false, timber: true, ov: .28 });
  volume(B, tw, 3.12, 7.72, s, r, { z: -.55 });
  B.push(0, 0, 1.01); archedDoor(B, 0, .34, 1.25, 2.29, s, r); paneWindow(B, 0, 3.64, .72, 1.10, s, r, { shutters: false }); B.pop();
  for (const f of wallFaces(tw, 3.12)) {
    B.push(f.x, 0, f.z - .55, f.ry); clock(B, 0, 6.52, 0, .68, r); B.pop();
  }
  belfry(B, 0, -.55, 7.84, 2.51, s, r, 1.83);
  for (const side of [-1, 1]) shield(B, side * 4.43, 2.77, d / 2 + .40, .71);
  bench(B, -3.50, .05, 0, 2.05); bench(B, 3.50, .05, 0, 2.05);
  return { width: w, depth: d, floors: 1, feature: 'open arcade wings surrounding a tall working clock and bell tower' };
}

function bookSign(B, x, y, z) {
  beam(B, [x, y + .52, z], [x - 1.04, y + .52, z], .064, .072, '#625441', 'metal');
  beam(B, [x, y + .03, z], [x - .77, y + .52, z], .045, .048, '#625441', 'metal');
  for (const xx of [x - .89, x - .42]) beam(B, [xx, y + .52, z], [xx, y + .26, z], .022, .025, '#625441', 'metal');
  shield(B, x - .66, y - .35, z, .90, '#836843', 'book');
}

function buildLibrary(B, s, r, q) {
  const w = 8.7*B.plan.width, d = 5.12*B.plan.depth, h = 5.58*B.plan.height, ww = 3.23;
  terrace(B, w, d, q);
  volume(B, w - ww, d, h, s, r, { x: -ww / 2 });
  B.push(-ww / 2, 0, 0);
  timberFrame(B, w - ww, d, 3.06, h - 3.06, r);
  frontWindows(B, w - ww, d / 2, [1.0, 3.73], s, r, 2, { width: 1.10, shutters: false });
  sideWindows(B, w - ww, d, [1.0, 3.73], s, r);
  gableRoof(B, w - ww, d, h, .84, s, r, { frontGable: true, timber: true, attic: true, ov: .33 }); B.pop();
  const wx = (w - ww) / 2, wh = 6.83;
  volume(B, ww, d + .46, wh, s, r, { x: wx, z: .15 });
  B.push(wx, 0, .15); const peak = gableRoof(B, ww, d + .46, wh, .77, s, r, { frontGable: true, attic: false, ov: .26 });
  steppedFront(B, ww + .22, (d + .46) / 2 + .16, wh - .1, peak + .45, r);
  B.push(0, 0, (d + .46) / 2); archedDoor(B, 0, .34, 1.29, 2.42, s, r); paneWindow(B, 0, 3.45, .91, 1.74, s, r, { shutters: false }); paneWindow(B, 0, 6.02, .66, .89, s, r, { shutters: false }); B.pop();
  shield(B, 0, 5.48, (d + .46) / 2 + .37, .70, '#836843', 'book');
  bookSign(B, ww / 2 + .07, 3.1, (d + .46) / 2 + .50); B.pop();
  chimney(B, -2.55, -.57, h, 2.42, r); chimney(B, wx, -.67, wh, 2.04, r);
  bench(B, -2.05, .06, d / 2 + 1.25, 2.12);
  return { width: w, depth: d, floors: 2, feature: 'timber reading wing, tall stepped book portal and hanging book sign' };
}

function tiledDome(B, x, z, base, radius, height, s, r) {
  const pal = s.blue ? C.slate : C.roof, bucket = s.blue ? 'slate' : 'tile';
  B.add(DOME_CORE, x, base, z, radius * 2, height * 2, radius * 2, shade(pal[0], .92), 0, 0, 0, bucket);
  // A closed skirt sits inside the cornice and beneath every tile foot.
  B.cyl(x, base - .065, z, radius + .022, .11, shade(pal[0], .89), 16, { bucket });
  const rows = 9;
  const point = (theta, a) => [x + Math.sin(theta) * Math.cos(a) * (radius + .035), base + Math.cos(theta) * height + .018, z + Math.sin(theta) * Math.sin(a) * (radius + .035)];
  for (let row = 0; row < rows; row++) {
    const t0 = row / rows * Math.PI / 2, t1 = (row + 1) / rows * Math.PI / 2;
    const cols = Math.max(6, Math.ceil(Math.sin(t1) * radius * Math.PI * 2 / .29));
    for (let k = 0; k < cols; k++) {
      const a = (k + (row % 2) * .5) / cols * Math.PI * 2, b = a + Math.PI * 2 / cols - .013;
      B.quad(point(t0 + .009, a), point(t0 + .009, b), point(t1, b), point(t1, a), r.pick(pal), bucket);
    }
  }
  B.sphere(x, base + height + .065, z, .075, .10, .075, '#b79959', { bucket: 'metal' });
}

function buildBathhouse(B, s, r, q) {
  const w = 10.2*B.plan.width, d = 6.0*B.plan.depth, h = 3.7*B.plan.height, radius = 2.17;
  terrace(B, w, d + 1.4, q); volume(B, w, d, h, s, r);
  // Rounded drum rises through the low wings; the dome is laid in tile courses.
  B.cyl(0, h - .12, -.45, radius, 2.12, s.wall, 16, { bucket: 'plaster' });
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    B.push(Math.sin(a) * (radius + .017), 0, -.45 + Math.cos(a) * (radius + .017), a);
    paneWindow(B, 0, h + .55, .48, .86, s, r, { shutters: false, stone: true }); B.pop();
  }
  B.cyl(0, h + 1.96, -.45, radius + .16, .23, '#cdbb99', 16, { bucket: 'stone' });
  tiledDome(B, 0, -.45, h + 2.15, radius + .12, 1.62, s, r);
  for (const side of [-1, 1]) {
    const xx = side * 3.55;
    pyramidRoof(B, xx, -.16, h + .09, 3.0, d - .10, .98, s, r);
    B.push(xx, 0, d / 2); paneWindow(B, 0, 1.13, 1.04, 1.49, s, r, { shutters: false }); B.pop();
    chimney(B, xx, -.68, h, 2.00, r);
  }
  // Freestanding colonnade, with an unobstructed shaded porch behind it.
  const porchZ = d / 2 + 1.54, porchTop = 3.10;
  for (let i = 0; i < 6; i++) {
    const xx = (i - 2.5) * 1.56;
    B.cyl(xx, .24, porchZ, .13, 2.55, '#d1c1a2', 12, { bucket: 'stone' });
    rounded(B, xx, .25, porchZ, .42, .28, .42, '#c2b397', 'stone');
    rounded(B, xx, 2.84, porchZ, .42, .18, .42, '#ddc9a5', 'stone');
  }
  rounded(B, 0, 3.02, porchZ, 8.34, .26, .37, '#c9b693', 'stone');
  B.push(0, 0, d / 2 + .72); gableRoof(B, 8.26, 2.11, porchTop, .27, s, r, { attic: false, ov: .17 }); B.pop();
  B.push(0, 0, d / 2); archedDoor(B, 0, .34, 1.35, 2.45, s, r); B.pop();
  for (const side of [-1, 1]) bench(B, side * 2.48, .08, d / 2 + .70, 1.56);
  return { width: w, depth: d + 1.8, floors: 1, feature: 'tiled bathing dome, high window drum, low hip wings and freestanding colonnade' };
}

function goods(B, x, y, z, width, r, type = 0) {
  rounded(B, x, y + .54, z, width, 1.08, .80, '#946a43', 'wood');
  rounded(B, x, y + 1.13, z, width + .18, .16, .95, '#b08a55', 'wood');
  for (let i = 0; i < 8; i++) rounded(B, x - width / 2 + (i + .5) * width / 8, y + .545, z + .43, width / 8 - .022, 1.09, .07, shade('#a67b49', .86 + r() * .22), 'wood');
  for (let k = 0; k < 16; k++) {
    const xx = x + (r() - .5) * (width - .26), zz = z + (r() - .5) * .63;
    if (type === 2) B.cyl(xx, y + 1.20, zz, .065, .15 + r() * .18, r.pick(['#a6764b', '#b98553', '#947451']), 8, { bucket: 'solid' });
    else B.sphere(xx, y + 1.25 + r() * .05, zz, .095, type ? .083 : .11, .094,
      r.pick(type ? ['#bf5941', '#d89946', '#7a883f'] : ['#cfa259', '#deb675', '#bd9050']), { proto: P.sph1, bucket: 'solid' });
  }
}

function buildMarketHall(B, s, r, q) {
  const w = 10.3*B.plan.width, d = 6.14*B.plan.depth, floor = 3.50, h = 5.61*B.plan.height;
  const bays=B.plan.bays+1,sideBays=B.plan.roofAxis?2:3;B.plan.facadeBays=bays;
  terrace(B, w, d, q); arcade(B, w, d, bays, r, { height: 2.87, back: true });
  // Side bays make a complete covered, walk-through masonry market.
  for (const side of [-1, 1]) {
    B.push(side * w / 2, 0, 0, side * Math.PI / 2);
    for(let i=0;i<sideBays;i++)archBay(B,-d/2+(i+.5)*d/sideBays,0,.23,d/sideBays-.49,2.87,.53,r,3.26);
    B.pop();
  }
  B.boxB(0, floor, 0, w, h - floor, d, s.wall, { bucket: 'plaster' });
  timberFrame(B, w, d, floor, h - floor, r);
  frontWindows(B, w, d / 2, [4.02], s, r, bays, { width: .77, height: 1.03, shutters: false });
  frontWindows(B, w, -d / 2, [4.02], s, r, bays, { width: .77, height: 1.03, shutters: false });
  const peak = gableRoof(B, w, d, h, .67, s, r, { timber: true, attic: true, ov: .42 });
  belfry(B, 0, 0, peak + .08, 1.65, s, r, 1.21);
  for(let i=0;i<bays;i++){
    const xx=-w/2+(i+.5)*w/bays,stallW=Math.min(1.80,w/bays-.74);
    goods(B,xx,-.012,.23,stallW,r,i%3);
    if(i===0||i===bays-1){B.push(xx,0,d/2);awning(B,0,2.80,0,stallW+.10,{...s,awning:i===0?'#b76d51':'#4e8493'},r);B.pop();}
  }
  for (const side of [-1, 1]) shield(B, side * (w/2-.27), 2.49, d / 2 + .37, .66);
  barrel(B, -w / 2 + .86, -.012, -d / 2 + .87, .57); crate(B, w / 2 - .78, -.018, -d / 2 + .86, .63);
  return { width: w, depth: d, floors: 2, feature: 'walk-through masonry arcades beneath an enclosed timber trading storey' };
}

function buildMarketStallHall(B, s, r, q) {
  const w = 10.7*B.plan.width, d = 5.9*B.plan.depth, h = 3.39*B.plan.height;
  terrace(B, w, d, q);
  // The pavilion has no building-sized wall box: views pass through all sides.
  for (const zz of [-d / 2, d / 2]) for (let i = 0; i < 5; i++) {
    const xx = (i - 2) * w / 4;
    rounded(B, xx, .37, zz, .51, .71, .53, stone(r), 'stone');
    rounded(B, xx, h / 2 + .29, zz, .22, h - .37, .23, C.timber, 'wood');
    rounded(B, xx, h - .13, zz, .37, .16, .35, '#956d44', 'wood');
    for (const side of [-1, 1]) if (i + side >= 0 && i + side <= 4) beam(B,
      [xx, h - .76, zz], [xx + side * .72, h - .14, zz], .13, .15, C.timber);
  }
  for (const xx of [-w / 2, 0, w / 2]) {
    beam(B, [xx, h, -d / 2], [xx, h, d / 2], .17, .19, C.timber);
    beam(B, [xx, h, -d / 2], [xx, h + d * .34, 0], .17, .19, C.timber);
    beam(B, [xx, h + d * .34, 0], [xx, h, d / 2], .17, .19, C.timber);
    beam(B, [xx, h + .03, 0], [xx, h + d * .34, 0], .14, .16, C.timber);
  }
  const peak = gableRoof(B, w, d, h + .08, .68, s, r, { timber: true, attic: false, ov: .42 });
  belfry(B, 0, 0, peak + .08, 1.53, s, r, 1.08);
  for (let i = 0; i < 3; i++) {
    const xx = (i - 1) * 3.30;
    goods(B, xx, -.012, d / 2 - .62, 2.06, r, i);
    const stripe = ['#c66b51', '#4e7f94', '#d3a04c'][i];
    awning(B, xx, 2.58, d / 2 - .57, 2.21, { ...s, awning: stripe }, r);
  }
  for (const side of [-1, 1]) {
    bench(B, side * 3.33, .08, -d / 2 + .88, 1.85);
    lantern(B, side * w / 2, 2.53, d / 2 + .15, .75);
  }
  barrel(B, -w / 2 + .50, -.012, -.82, .57); crate(B, w / 2 - .50, -.018, -.72, .60);
  return { width: w, depth: d, floors: 1, feature: 'open timber pavilion, braced trusses and three striped merchant stalls with goods' };
}

const builders = {
  school: buildSchool, townhall: buildTownHall, guildhall: buildGuildHall,
  clockhall: buildClockHall, library: buildLibrary, bathhouse: buildBathhouse,
  markethall: buildMarketHall, marketstallhall: buildMarketStallHall,
};

export function buildCivic(kind, seed = 4217, materials, options = {}) {
  if (!builders[kind]) throw new Error(`Unknown civic building: ${kind}`);
  const r = makeRng(hash(seed, kind, 'civic-architecture'));
  const q = makeRng(hash(seed, kind, 'civic-details'));
  const B = new Builder(r); B.jit = .020; B.log=options.record?[]:null;
  B.plan=architecturePlan(kind,seed);
  const s = { wall: r.pick(C.wall), shutter: r.pick(C.shutter), door: r.pick(['#9d6e41', '#a77644', '#8b623f']),
    blue: options.roof === 'blue' || (options.roof !== 'clay' && (kind === 'library' || kind === 'clockhall' || kind === 'school')),
    awning: '#4e8192' };
  const scale = .97 + r() * .06;
  B.push(0, 0, 0, 0, 0, 0, scale);
  const spec = builders[kind](B, s, r, q); B.pop();
  const group = B.finish(materials); group.name = `procedural-${kind}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3, seed, kind, log:B.log,
    spec: { ...spec, architecture:B.plan, width: spec.width * scale, depth: spec.depth * scale,
      wall: s.wall, shutter: s.shutter, roof: s.blue ? 'blue slate' : 'terracotta pan tiles' },
    height: bounds.max.y, bounds };
}
