// Roofless, hollow ruins and a usable curtain-wall module. All openings are
// modeled through the wall, and all geometry uses the shared Builder buckets.
import * as THREE from 'three';
import { Builder, P, shade } from './builder.js';
import { makeRng, hash } from './rng.js';
import {architecturePlan} from './architecture-variation.js';
import { architectureKit } from './building-proof.js';
import { barrel, lantern } from './details.js';

const { C, proto, rounded, beam } = architectureKit;
const TAU = Math.PI * 2;
export const RUIN_KINDS = ['ruinedtower', 'ruinedchapel', 'ruinedwall', 'castlewall'];
const stone = r => r.pick(C.stone);
const aliases = {
  ruinedtower: 'ruinedtower', ruinedchapel: 'ruinedchapel',
  ruinedwall: 'ruinedwall', ruinedwallfragment: 'ruinedwall',
  castlewall: 'castlewall', castlewallmodule: 'castlewall',
};

function extrude(B, shape, depth, color, bucket = 'stone') {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: false, steps: 1, curveSegments: 16,
  });
  const source = proto(g), p = [], n = [];
  // A sampled arc can repeat its exact adjoining endpoint after Float32
  // rounding. Remove only zero-area extrusion triangles before Builder sees
  // them; otherwise these slivers produce zero normals in the shared optimizer.
  for (let i = 0; i < source.p.length; i += 9) {
    const ax = source.p[i + 3] - source.p[i], ay = source.p[i + 4] - source.p[i + 1], az = source.p[i + 5] - source.p[i + 2];
    const bx = source.p[i + 6] - source.p[i], by = source.p[i + 7] - source.p[i + 1], bz = source.p[i + 8] - source.p[i + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    if (cx * cx + cy * cy + cz * cz <= 1e-16) continue;
    for (let j = 0; j < 9; j++) { p.push(source.p[i + j]); n.push(source.n[i + j]); }
  }
  B.add({ p: new Float32Array(p), n: new Float32Array(n) },
    0, 0, -depth / 2, 1, 1, 1, color, 0, 0, 0, bucket);
  g.dispose();
}

function archPath(o, path = new THREE.Path()) {
  const radius = o.width / 2, spring = o.base + o.height - radius;
  path.moveTo(o.x - radius, o.base);
  path.lineTo(o.x + radius, o.base);
  path.lineTo(o.x + radius, spring);
  path.absarc(o.x, spring, radius, 0, Math.PI, false);
  path.lineTo(o.x - radius, o.base);
  path.closePath();
  return path;
}

function profileY(profile, x) {
  for (let i = 1; i < profile.length; i++) {
    if (x <= profile[i][0]) {
      const a = profile[i - 1], b = profile[i];
      return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
  }
  return profile[profile.length - 1][1];
}

// Test the whole masonry block footprint, so a skin block cannot fill a portal.
function intersectsOpening(x0, x1, y0, y1, o) {
  if (o.circle) {
    const dx = Math.max(x0 - o.x, 0, o.x - x1);
    const dy = Math.max(y0 - o.y, 0, o.y - y1);
    return dx * dx + dy * dy < (o.radius + .045) ** 2;
  }
  const radius = o.width / 2 + .035;
  const spring = o.base + o.height - o.width / 2;
  if (x1 <= o.x - radius || x0 >= o.x + radius || y1 <= o.base || y0 >= spring + radius) return false;
  if (y0 < spring) return true;
  const dx = Math.max(x0 - o.x, 0, o.x - x1);
  const dy = Math.max(0, y0 - spring);
  return dx * dx + dy * dy < radius * radius;
}

// A thick wall with a variable, broken skyline, optionally with an open arch
// threshold, lancet holes or a circular oculus. There is no backing slab.
function wall(B, profile, depth, r, { base = -.015, portal = null, holes = [], skin = true, broken = true } = {}) {
  // Seeded damage changes the surviving skyline while retaining usable apertures.
  if(broken&&B.plan)profile=profile.map(([x,y])=>[x,y+Math.max(0,y-3.3)*(B.plan.breach-1)]);
  const left = profile[0][0], right = profile[profile.length - 1][0];
  const shape = new THREE.Shape();
  shape.moveTo(left, base);
  if (portal) {
    const radius = portal.width / 2, spring = base + portal.height - radius;
    shape.lineTo(portal.x - radius, base);
    shape.lineTo(portal.x - radius, spring);
    shape.absarc(portal.x, spring, radius, Math.PI, 0, true);
    shape.lineTo(portal.x + radius, base);
  }
  shape.lineTo(right, base);
  for (let i = profile.length - 1; i >= 0; i--) shape.lineTo(...profile[i]);
  shape.closePath();
  for (const opening of holes) {
    if (opening.circle) {
      const path = new THREE.Path();
      path.absarc(opening.x, opening.y, opening.radius, 0, TAU, true);
      shape.holes.push(path);
    } else shape.holes.push(archPath(opening));
  }
  extrude(B, shape, depth, '#bcb29b');
  const openings = [...holes, ...(portal ? [{ ...portal, base }] : [])];
  if (skin) {
    const rowHeight = .39, blockWidth = .64;
    const height = Math.max(...profile.map(p => p[1]));
    for (let row = 0; row * rowHeight + base < height; row++) {
      const y0 = base + row * rowHeight + .014, y1 = y0 + rowHeight - .027;
      for (let start = left - (row % 2) * blockWidth / 2; start < right; start += blockWidth) {
        const x0 = Math.max(left, start + .013), x1 = Math.min(right, start + blockWidth - .013);
        if (x1 - x0 < .065 || y1 > Math.min(profileY(profile, x0), profileY(profile, x1)) - .05) continue;
        if (openings.some(o => intersectsOpening(x0, x1, y0, y1, o))) continue;
        const color = stone(r);
        for (const face of [-1, 1]) B.box((x0 + x1) / 2, (y0 + y1) / 2,
          face * (depth / 2 + .026), x1 - x0, y1 - y0, .084, color,
          { bucket: 'stone', rz: (r() - .5) * .014 });
      }
    }
  }
  if (portal) archTrim(B, portal.x, base, portal.width, portal.height, depth + .13, r);
  for (const o of holes) {
    if (!o.circle) archTrim(B, o.x, o.base, o.width, o.height, depth + .12, r, .18);
  }
  if (broken) {
    for (let i = 0; i < profile.length; i++) {
      const [x, y] = profile[i];
      rounded(B, x + (r() - .5) * .10, y - .025, 0,
        .28 + r() * .16, .20 + r() * .10, depth + .055, stone(r), 'stone', (r() - .5) * .18);
    }
  }
}

function archTrim(B, x, base, width, height, depth, r, ring = .27, broken = false) {
  const radius = width / 2, spring = base + height - radius;
  const rows = Math.max(2, Math.ceil((spring - base) / .36));
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) rounded(B, x + side * (radius + ring / 2),
      base + (row + .5) * (spring - base) / rows, 0,
      ring, (spring - base) / rows - .022, depth, stone(r), 'stone');
    rounded(B, x + side * (radius + ring / 2), spring - .025, 0,
      ring + .13, .15, depth + .06, '#d3c3a3', 'stone');
  }
  const count = 15;
  for (let i = 0; i < count; i++) {
    if (broken && i > 10) continue;
    const a = i * Math.PI / count + .008, b = (i + 1) * Math.PI / count - .008;
    const shape = new THREE.Shape();
    const outer = radius + ring;
    [[radius * Math.cos(a), radius * Math.sin(a)],
      [outer * Math.cos(a), outer * Math.sin(a)],
      [outer * Math.cos(b), outer * Math.sin(b)],
      [radius * Math.cos(b), radius * Math.sin(b)]].forEach(([xx, yy], j) =>
        j ? shape.lineTo(x + xx, spring + yy) : shape.moveTo(x + xx, spring + yy));
    shape.closePath();
    extrude(B, shape, depth, stone(r));
  }
}

function rose(B, x, y, z, radius, depth, r) {
  B.push(x, y, z);
  for (let i = 0; i < 18; i++) {
    const a = i * TAU / 18 + .010, b = (i + 1) * TAU / 18 - .010;
    const outer = radius + .20;
    const shape = new THREE.Shape();
    [[radius * Math.cos(a), radius * Math.sin(a)], [outer * Math.cos(a), outer * Math.sin(a)],
      [outer * Math.cos(b), outer * Math.sin(b)], [radius * Math.cos(b), radius * Math.sin(b)]]
      .forEach((p, j) => j ? shape.lineTo(...p) : shape.moveTo(...p));
    shape.closePath(); extrude(B, shape, depth, stone(r));
  }
  // Partial tracery survives around the empty center; the missing spokes are
  // deliberate breaks rather than dark window paint.
  B.add(P.torus, 0, 0, .02, radius * .55, radius * .55, .32, '#d5c5a7', 0, 0, 0, 'stone');
  for (const i of [0, 1, 3, 4, 6]) {
    const a = i * TAU / 8;
    beam(B, [Math.cos(a) * radius * .25, Math.sin(a) * radius * .25, .02],
      [Math.cos(a) * radius * .99, Math.sin(a) * radius * .99, .02], .065, .075, '#d7c7ab', 'stone');
  }
  B.pop();
}

function paving(B, w, d, r, { broken = true } = {}) {
  rounded(B, 0, -.16, 0, w + .80, .30, d + .80, '#c4b498', 'ground');
  const nx = Math.ceil(w / .68), nz = Math.ceil(d / .68);
  B.pavingCells=[];
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    if (broken && r() < .15 && (ix === 0 || iz === 0 || ix === nx - 1 || iz === nz - 1)) continue;
    const x = -w / 2 + (ix + .5) * w / nx, z = -d / 2 + (iz + .5) * d / nz;
    const centerY=.012+r()*.007,paverW=w/nx-.032,paverD=d/nz-.032;
    B.pavingCells.push({x,z,top:centerY+.030,halfW:paverW/2,halfD:paverD/2});
    B.box(x, centerY, z, paverW, .060, paverD,
      r.pick(['#b7aa90', '#ccbea2', '#c3b596', '#a99f88']), { bucket: 'stone' });
  }
}

function rubble(B, x, z, spreadX, spreadZ, count, r) {
  for (let i = 0; i < count; i++) {
    const xx = x + (r() - .5) * spreadX, zz = z + (r() - .5) * spreadZ;
    const size = .17 + r() * .37, height = size * (.55 + r() * .40);
    const width=size*(1+r()*.6),color=stone(r),rx=(r()-.5)*.55,ry=r()*TAU,rz=(r()-.5)*.45;
    const rotation=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ'));
    rotation.scale(new THREE.Vector3(width,height,size));
    const point=new THREE.Vector3(),positions=architectureKit.ROUND.p;
    let centerY=-Infinity;
    // Seat the rotated stone itself on the remaining paving. Using half its
    // unrotated height leaves tilted stones visibly suspended over the slab.
    for(let k=0;k<positions.length;k+=3){
      point.set(positions[k],positions[k+1],positions[k+2]).applyMatrix4(rotation);
      const px=xx+point.x,pz=zz+point.z;
      let ground=-.012;
      for(const cell of B.pavingCells??[])if(Math.abs(px-cell.x)<=cell.halfW&&Math.abs(pz-cell.z)<=cell.halfD)ground=Math.max(ground,cell.top);
      centerY=Math.max(centerY,ground-point.y);
    }
    B.add(architectureKit.ROUND,xx,centerY-.003,zz,width,height,size,color,rx,ry,rz,'stone');
    if (i % 3 === 0) B.sphere(xx + .21, .09, zz + .12, .10, .055, .085,
      '#a89e88', { proto: P.sph0, bucket: 'stone' });
  }
}

function ivyLeaf(B, x, y, z, size, angle, r) {
  B.push(x, y, z, (r() - .5) * .55, (r() - .5) * .4, angle);
  const top = [0, size, 0], root = [0, -size * .35, 0], ridge = [0, size * .30, size * .12];
  const left = [-size * .6, size * .43, 0], right = [size * .6, size * .43, 0];
  const color = r.pick(['#597141', '#718346', '#859452', '#486c47']);
  B.tri(root, left, ridge, shade(color, .90), 'leaf');
  B.tri(left, top, ridge, color, 'leaf');
  B.tri(top, right, ridge, shade(color, 1.06), 'leaf');
  B.tri(right, root, ridge, color, 'leaf');
  B.pop();
}

function climber(B, x, y, z, height, r) {
  B.push(x, y, z);
  for (let branch = 0; branch < 2; branch++) {
    let previous = [0, 0, .02];
    const count = Math.max(5, Math.ceil(height / .22));
    for (let i = 1; i <= count; i++) {
      const t = i / count, xx = Math.sin(t * 5.2 + branch * 1.2) * .17 + (branch - .5) * .12;
      const yy = t * height * (branch ? .87 : 1.0), zz = .025 + Math.sin(t * 5) * .035;
      beam(B, previous, [xx, yy, zz], .014, .014, '#6c6b46', 'leaf');
      for (const side of [-1, 1]) ivyLeaf(B, xx + side * .08, yy - .025,
        zz + .03, .11 + r() * .07, side * (.5 + r() * .6), r);
      previous = [xx, yy, zz];
    }
  }
  B.pop();
}

function weeds(B, x, z, size, r) {
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.4, root = [x, .045, z];
    const reach = size * (.18 + r() * .18), height = size * (.55 + r() * .45);
    const mid = [x + Math.sin(angle) * reach, height * .58, z + Math.cos(angle) * reach];
    const tip = [x + Math.sin(angle) * reach * 1.45, height, z + Math.cos(angle) * reach * 1.45];
    const side = [mid[0] + Math.cos(angle) * size * .075, mid[1], mid[2] - Math.sin(angle) * size * .075];
    const color = r.pick(['#7d8947', '#647b44', '#9c9b59']);
    B.tri(root, side, mid, color, 'leaf'); B.tri(side, tip, mid, shade(color, 1.06), 'leaf');
  }
}

function wedge(B, inner, outer, a, b, y0, y1, color) {
  const p = (rad, theta, y) => [Math.sin(theta) * rad, y, Math.cos(theta) * rad];
  const o0 = p(outer, a, y0), o1 = p(outer, b, y0), o2 = p(outer, b, y1), o3 = p(outer, a, y1);
  const i0 = p(inner, a, y0), i1 = p(inner, b, y0), i2 = p(inner, b, y1), i3 = p(inner, a, y1);
  B.quad(o0, o1, o2, o3, color, 'stone', false);
  B.quad(i0, i3, i2, i1, shade(color, .94), 'stone', false);
  B.quad(o3, o2, i2, i3, shade(color, 1.02), 'stone', false);
  B.quad(o0, i0, i1, o1, shade(color, .88), 'stone', false);
  B.quad(o0, o3, i3, i0, color, 'stone', false);
  B.quad(o1, i1, i2, o2, color, 'stone', false);
}

function ruinedTower(B, s, r, q) {
  const radius = 2.58, thickness = .58, gateAngle = .48+B.plan.offset*.3;
  paving(B, 5.85, 5.85, q);
  // Individual curved masonry wedges form a genuinely hollow tower shell.
  // The front chord is built separately around a through arch.
  const span = TAU - gateAngle * 2, columns = 30, rowHeight = .37;
  for (let column = 0; column < columns; column++) {
    const a = gateAngle + column * span / columns;
    const b = gateAngle + (column + 1) * span / columns;
    const t = (column + .5) / columns;
    const top = 4.38 + 2.55 * B.plan.breach * Math.sin(t * Math.PI) + .65 * Math.sin(t * 4 * Math.PI) + r() * .35;
    const rows = Math.floor(top / rowHeight);
    for (let row = 0; row < rows; row++) {
      const jitter = row % 2 ? .021 : -.013;
      const aa = a + .005 + jitter, bb = b - .005 + jitter;
      const y0 = row===0?-.015:.035 + row * rowHeight, y1 = .035 + (row+1)*rowHeight - .019;
      // Two missing upper stones establish a visible split in the back rim.
      if (column >= 19 && column <= 20 && row > rows - 4) continue;
      wedge(B, radius - thickness, radius + (r() - .5) * .038,
        aa, bb, y0, y1, stone(r));
    }
  }
  const gateWidth = 2 * radius * Math.sin(gateAngle), gateZ = radius * Math.cos(gateAngle);
  B.push(0, 0, gateZ);
  wall(B, [[-gateWidth / 2, 4.14], [-.72, 4.56], [-.27, 4.11], [.30, 3.89], [gateWidth / 2, 4.36]],
    thickness, r, { portal: { x: 0, width: 1.66, height: 2.87 } });
  B.pop();
  // A surviving landing and wall sockets reveal the old interior storeys.
  for (let i = 0; i < 5; i++) B.box(-1.53 + i * .31, 3.17, -.74,
    .29, .13, 1.84 - i * .11, shade(C.wood, .9 + i * .025), { bucket: 'wood' });
  for (const x of [-1.50, -.65]) beam(B, [x, 2.34, -1.55], [x, 3.13, -.36], .14, .16, C.timber);
  for (let i = 0; i < 7; i++) {
    const a = .9 + i * .62;
    rounded(B, Math.sin(a) * (radius - thickness - .04), 3.0,
      Math.cos(a) * (radius - thickness - .04), .18, .18, .25, '#8b795c', 'wood');
  }
  // A short stair rises inside the shell, away from the open threshold.
  for (let i = 0; i < 7; i++) {
    const a = -.35 - i * .19;
    B.boxB(Math.sin(a) * 1.71, .10,
      Math.cos(a) * 1.71, .79, .26 + i * .155, .47, '#c3b59a', { ry: a, bucket: 'stone' });
  }
  B.push(-radius * .91, 0, .51, -Math.PI / 2); climber(B, 0, .10, .14, 3.28, q); B.pop();
  climber(B, gateWidth / 2 - .06, .12, gateZ + thickness / 2 + .1, 2.14, q);
  rubble(B, 2.19, .48, 1.95, 3.75, 29, q);
  rubble(B, .52, -.98, 2.23, 1.78, 17, q);
  for (const [x, z] of [[-2.70, 1.20], [2.75, -.89], [.58, -.81], [-.95, 1.04]]) weeds(B, x, z, .44, q);
  return { width: 5.16, depth: 5.16, floors: 2, feature: 'hollow curved masonry shell, jagged breached rim and real arched threshold' };
}

function ruinedChapel(B, s, r, q) {
  const w = 6.0, d = 7.6, thickness = .48;
  paving(B, w + .7, d + 1.55, q);
  B.push(0, 0, d / 2);
  wall(B, [[-3, 3.94], [-2.43, 4.37], [-1.91, 4.21], [-1.08, 5.44], [-.58, 5.82],
    [-.09, 5.63], [.50, 5.20], [1.01, 5.28], [1.52, 4.42], [2.28, 4.26], [3, 3.64]],
    thickness, r, { portal: { x: 0, width: 1.75, height: 2.76 },
      holes: [{ circle: true, x: -.1, y: 4.28, radius: .59 }] });
  rose(B, -.1, 4.28, 0, .59, thickness + .16, r);
  B.pop();
  B.push(-w / 2, 0, 0, -Math.PI / 2);
  wall(B, [[-d / 2, 3.81], [-3.0, 4.05], [-2.35, 3.85], [-1.60, 4.12], [-.82, 3.52],
    [.12, 3.81], [.81, 4.05], [1.62, 3.79], [2.45, 3.56], [d / 2, 3.93]], thickness, r,
    { holes: [{ x: -2.05, base: 1.12, width: .91, height: 2.08 }, { x: 1.19, base: 1.12, width: .91, height: 2.08 }] });
  B.pop();
  // The eastern wall has collapsed completely for one bay, opening the nave.
  B.push(w / 2, 0, 0, Math.PI / 2);
  wall(B, [[-d / 2, 3.62], [-3.15, 3.95], [-2.42, 3.59], [-1.83, 3.39], [-1.08, 2.31]],
    thickness, r, { holes: [{ x: -2.56, base: .99, width: .82, height: 1.96 }] });
  wall(B, [[1.20, 1.11], [1.80, 1.91], [2.48, 2.37], [3.04, 3.46], [d / 2, 3.68]], thickness, r);
  B.pop();
  // Smaller roofless chancel and its rear lancet are visible through the nave.
  B.push(0, 0, -d / 2 - .95, Math.PI);
  wall(B, [[-2.02, 2.71], [-1.47, 3.11], [-.63, 3.42], [.16, 3.72], [.88, 3.29], [2.02, 2.90]],
    thickness, r, { holes: [{ x: .04, base: .93, width: .93, height: 2.12 }] });
  B.pop();
  for (const side of [-1, 1]) {
    B.push(side * 2.02, 0, -d / 2 - .48, side * Math.PI / 2);
    wall(B, [[-.71, 2.69], [.02, 3.05], [.72, 2.76]], thickness, r); B.pop();
  }
  // Exterior buttresses have a full three-dimensional tapered profile.
  for (const side of [-1, 1]) for (const z of side < 0 ? [-3.12, -.28, 2.79] : [-2.84, .29, 3.50]) {
    const x = side * (w / 2 + .26);
    rounded(B, x, .30, z, .84, .55, .83, '#beb097', 'stone');
    rounded(B, x, 1.28, z, .56, 1.42, .56, '#c5b69c', 'stone');
    rounded(B, x, 2.26, z, .44, .55, .45, '#d0c0a3', 'stone');
  }
  rounded(B, 0, .37, -d / 2 - .11, 1.86, .65, .96, '#c5b697', 'stone');
  rounded(B, 0, .76, -d / 2 - .11, 2.05, .16, 1.11, '#ddccac', 'stone');
  for (const x of [-.57, .54]) {
    B.cyl(x, .85, -d / 2 - .12, .058, .14, '#968058', 8, { bucket: 'metal' });
    B.cyl(x, .99, -d / 2 - .12, .035, .22, '#e3d0a2', 8, { bucket: 'solid' });
  }
  // A broken pair of pews leaves the central aisle unobstructed.
  for (const x of [-1.40, 1.43]) {
    for (let i = 0; i < 3; i++) B.box(x, .48, -.95 + i * .15, 1.40 - i * .10, .08, .13,
      shade(C.wood, .91 + i * .025), { bucket: 'wood' });
    for (const side of [-1, 1]) rounded(B, x + side * .49, .26, -.82, .13, .45, .41, '#79583c', 'wood');
    beam(B, [x - .68, .71, -1.14], [x + .33, .92, -1.14], .15, .065, C.timber);
    // Surviving back boards have uprights seated on the same paving as the legs.
    beam(B,[x-.49,.035,-1.14],[x-.49,.75,-1.14],.105,.105,C.timber);
    beam(B,[x+.30,.035,-1.14],[x+.30,.914,-1.14],.105,.105,C.timber);
  }
  // Just one short roof remnant remains. The nave itself is fully open above.
  B.push(-2.52, 3.70, -2.65);
  for (let iz = 0; iz < 4; iz++) for (let ix = 0; ix < 4; ix++) {
    B.add(architectureKit.TILE, -.43 + ix * .28, .035 - iz * .065, -.60 + iz * .31,
      .275, 1, .40, r.pick(s.blue ? C.slate : C.roof), .22, 0, 0, s.blue ? 'slate' : 'tile');
  }
  beam(B, [-.58, -.17, -.70], [-.58, -.36, .61], .14, .14, C.timber);
  B.pop();
  B.push(-w / 2 - .30, 0, .57, -Math.PI / 2); climber(B, 0, .08, .02, 2.85, q); B.pop();
  climber(B, 2.04, .15, d / 2 + thickness / 2 + .12, 2.40, q);
  rubble(B, w / 2 + .12, .36, 2.55, 4.04, 32, q);
  rubble(B, -.89, -2.39, 3.25, 2.46, 19, q);
  for (const [x, z] of [[-3.55, 3.55], [3.40, 2.23], [2.75, .39], [-1.07, -2.33], [.86, -4.24]]) weeds(B, x, z, .38, q);
  return { width: w, depth: d + 1.19, floors: 1, feature: 'roofless nave, open portal and lancets, surviving broken rose tracery and collapsed side bay' };
}

function ruinedWall(B, s, r, q) {
  const length = 8.6, depth = .67;
  paving(B, 9.7, 4.4, q);
  wall(B, [[-4.30, .97], [-3.61, 1.29], [-2.93, 2.11], [-2.42, 3.34], [-1.79, 3.55],
    [-1.10, 3.78], [-.48, 3.65], [.30, 4.28], [.88, 4.73], [1.46, 4.56], [2.14, 4.18],
    [2.79, 3.61], [3.40, 2.37], [4.30, 1.19]], depth, r,
    { portal: { x: -1.00, width: 1.90, height: 2.80 } });
  // Perpendicular return and a broken buttress establish a volumetric fragment.
  B.push(2.88, 0, -1.38, Math.PI / 2);
  wall(B, [[-1.38, 1.34], [-.88, 1.83], [-.38, 2.47], [.21, 3.22], [.87, 3.44], [1.38, 3.54]],
    depth, r); B.pop();
  rounded(B, 1.28, .29, .61, 1.11, .55, 1.17, '#b6a88d', 'stone');
  rounded(B, 1.28, 1.02, .53, .80, .91, .81, '#c3b397', 'stone');
  rounded(B, 1.25, 1.75, .38, .64, .61, .63, '#ccbd9f', 'stone');
  for (const side of [-1, 1]) {
    B.push(side * 3.89, 0, 0);
    rounded(B, 0, .17, 0, .82, .31, depth + .20, '#baa98e', 'stone'); B.pop();
  }
  // A fallen voussoir still has the distinctive wedge shape of the arch stones.
  B.push(-2.07, .24, 1.46, .55, .22, -.25);
  const block = new THREE.Shape(); block.moveTo(-.27, -.18); block.lineTo(.24, -.21);
  block.lineTo(.20, .19); block.lineTo(-.18, .22); block.closePath(); extrude(B, block, .50, '#d0bfa0'); B.pop();
  rubble(B, -3.03, .18, 3.20, 2.80, 24, q);
  rubble(B, 3.58, -.79, 2.34, 3.64, 28, q);
  climber(B, 1.98, .10, depth / 2 + .14, 3.28, q);
  B.push(2.88 + depth / 2 + .10, 0, -1.21, Math.PI / 2); climber(B, 0, .11, 0, 1.91, q); B.pop();
  for (const [x, z] of [[-3.68, -.82], [3.98, 1.1], [1.61, -.95], [-.44, 1.03]]) weeds(B, x, z, .46, q);
  return { width: length, depth: 3.17, floors: 1, feature: 'jagged L-shaped masonry fragment, complete through arch and fallen voussoirs' };
}

function castleWall(B, s, r, q) {
  const length = 10.6, depth = 1.04, walk = 5.02;
  paving(B, length + .80, 5.30, q, { broken: false });
  wall(B, [[-length / 2, walk], [length / 2, walk]], depth, r,
    { portal: { x: 1.43, width: 1.65, height: 2.80 }, broken: false,
      holes: [{ x: -3.09, base: 2.43, width: .26, height: 1.22 }, { x: 3.78, base: 2.43, width: .26, height: 1.22 }] });
  // The wall walk is behind the parapet, with real crenel gaps above it.
  rounded(B, 0, walk + .06, -.43, length + .12, .23, 1.97, '#cbbb9d', 'stone');
  for (const z of [.63, -1.40]) {
    if (z > 0) rounded(B, 0, walk + .40, z, length + .14, .63, .34, '#c5b397', 'stone');
    else for (const side of [-1, 1]) rounded(B, side * (length / 4 + .34),
      walk + .40, z, length / 2 - .58, .63, .34, '#c5b397', 'stone');
    const count = 11, step = length / count;
    for (let i = 0; i < count; i++) {
      if (z < 0 && i === 5) continue;
      const x = -length / 2 + (i + .5) * step;
      rounded(B, x, walk + 1.01, z, step * .56, .70, .42, stone(r), 'stone');
      rounded(B, x, walk + 1.38, z, step * .59, .12, .47, '#d4c1a1', 'stone');
    }
  }
  // Corbels carry the projecting rear wall walk. The arch stays clear below.
  for (let i = 0; i < 10; i++) {
    const x = -length / 2 + (i + .5) * length / 10;
    rounded(B, x, walk - .19, -.95, .29, .52, .63, '#b6a88c', 'stone');
    beam(B, [x, walk - .72, -.60], [x, walk - .18, -1.30], .24, .27, '#bcad92', 'stone');
  }
  for (const x of [-4.83, 4.83]) {
    rounded(B, x, .28, .72, 1.09, .53, 1.04, '#b8a789', 'stone');
    rounded(B, x, 1.42, .68, .79, 1.83, .85, '#bfaf91', 'stone');
    rounded(B, x, 3.03, .53, .64, 1.45, .61, '#c6b697', 'stone');
    rounded(B, x, 4.12, .38, .50, .75, .43, '#cebd9e', 'stone');
  }
  // A broad, solid stair on the interior reaches the walk; it is safe to view
  // from either end and is not an isolated row of floating steps.
  const count = 16, start = -5.14, run = 5.0, rise = (walk + .18) / count;
  for (let i = 0; i < count; i++) {
    const h = (i + 1) * rise;
    B.boxB(start + (i + .5) * run / count, .07, -2.13,
      run / count + .005, h, 1.26, stone(r), { bucket: 'stone' });
    rounded(B, start + (i + .5) * run / count, h + .075, -2.13,
      run / count + .065, .08, 1.36, '#d0bfa1', 'stone');
  }
  rounded(B, -.02, walk + .10, -1.89, .54, .21, 1.71, '#d0bfa1', 'stone');
  // Timber rail follows the stair and meets the low rear parapet at the landing.
  for (let i = 1; i <= 5; i++) {
    const t = i / 5, x = start + run * t, y = .20 + (walk + .18) * t;
    beam(B, [x, y, -2.82], [x, y + .89, -2.82], .09, .09, C.timber);
  }
  beam(B, [start + .55, 1.73, -2.82], [start + run, walk + 1.10, -2.82], .10, .10, C.timber);
  barrel(B, 4.35, walk + .19, -.41, .45);
  B.push(0, 0, .76); lantern(B, 2.67, 2.51, 0, .66); B.pop();
  beam(B, [-4.68, walk + .54, -.31], [-4.68, walk + 2.08, -.31], .047, .047, '#9f8052', 'wood');
  B.quad([-4.66, walk + 1.98, -.31], [-3.58, walk + 1.88, -.25],
    [-3.77, walk + 1.32, -.12], [-4.66, walk + 1.44, -.31], '#ad6349', 'cloth');
  B.sphere(-4.68, walk + 2.10, -.31, .065, .074, .065, '#c3a468', { proto: P.sph0, bucket: 'metal' });
  climber(B, -.84, .10, depth / 2 + .14, 1.92, q);
  for (const [x, z] of [[-4.98, 1.11], [4.65, 1.43], [-.60, .97]]) weeds(B, x, z, .35, q);
  return { width: length, depth: 3.8, floors: 1,
    feature: 'crenellated curtain wall, real postern and arrow slits, full stair and accessible rear wall walk',
    connections: { left: [-length / 2, 0, 0], right: [length / 2, 0, 0] }, wallWalk: walk };
}

const builders = { ruinedtower: ruinedTower, ruinedchapel: ruinedChapel, ruinedwall: ruinedWall, castlewall: castleWall };

export function buildRuin(kind, seed = 4217, materials, options = {}) {
  const canonical = aliases[String(kind).toLowerCase().replace(/[\s_-]+/g, '')];
  if (!canonical) throw new Error(`Unknown ruined building: ${kind}`);
  const r = makeRng(hash(seed, canonical, 'ruin-architecture'));
  const q = makeRng(hash(seed, canonical, 'ruin-details'));
  const B = new Builder(r); B.jit = .022;
  B.plan=architecturePlan(canonical,seed);
  if (options.record || options.log) B.log = [];
  const s = { wall: r.pick(C.wall), blue: options.roof === 'blue' || (options.roof !== 'clay' && r() < .5) };
  B.stack.push(B.top().clone().scale(new THREE.Vector3(B.plan.width,B.plan.height,B.plan.depth)));
  const spec = builders[canonical](B, s, r, q);B.pop();
  const group = B.finish(materials); group.name = `procedural-${canonical}`;
  const bounds = new THREE.Box3().setFromObject(group);
  return { group, vertices: B.vertexCount(), triangles: B.vertexCount() / 3,
    seed, kind: canonical, spec: { ...spec, architecture:B.plan, wall: 'warm weathered limestone',
      roof: canonical === 'ruinedchapel' ? (s.blue ? 'surviving blue slate fragment' : 'surviving terracotta fragment') : 'open sky' },
    height: bounds.max.y, bounds, log: B.log };
}
