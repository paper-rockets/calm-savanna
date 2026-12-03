// Coconut palm from Super Water (E:\X Water\Super Water\js\palm.js): curved ringed trunk, leaf-card fronds,
// coconuts and a crown base. Here it is one welded shape per detail level so palms can be drawn thousands of
// times in one go (instancing): group 0 = trunk + nuts (vertex colours), group 1 = fronds with the frond picture,
// group 2 = plain fronds for far palms (thin picture leaves vanish far away). The fronds sway gently in the shader.
import * as THREE from 'three';
import { toonGradient } from './toon.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from './cloud-shadow.js';

// Super Water's js/shared.js makeRng, so the frond picture and shapes come out identical
function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let frondTex = null;
function frondTexture() {
  if (frondTex) return frondTex;
  const W = 256, H = 1024;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rng = makeRng(9);
  const n = 64;
  for (let i = 0; i < n; i++) {
    const v = i / n;                       // 0 = base, 1 = tip
    if (v < 0.06) continue;
    const y = H * (1 - v);
    for (const side of [-1, 1]) {
      const len = W * 0.5 - 4;
      const ex = W / 2 + side * len, ey = y - 70 - rng() * 30;
      const hue = 88 + rng() * 22, light = 34 + rng() * 12;
      g.fillStyle = `hsl(${hue},${58 + rng() * 10}%,${light}%)`;
      g.beginPath();
      g.moveTo(W / 2, y - 5);
      g.quadraticCurveTo(W / 2 + side * len * 0.5, y - 30, ex, ey);
      g.quadraticCurveTo(W / 2 + side * len * 0.5, y - 18, W / 2, y + 5);
      g.closePath(); g.fill();
    }
  }
  g.strokeStyle = 'hsl(70,45%,55%)'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 0); g.stroke();
  frondTex = new THREE.CanvasTexture(c);
  frondTex.colorSpace = THREE.SRGBColorSpace;
  frondTex.anisotropy = 4;
  return frondTex;
}

// A frond ribbon along +x: droops with length, edges folded down.
function frondGeometry(len, width, rise, droop, fold, NL = 18, NU = 4) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NL; i++) {
    const s = i / NL;
    const L = len * s;
    const x = L, y = L * rise - droop * L * L;
    const w = width * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 0.98 + 0.02)), 0.7);
    for (let j = 0; j <= NU; j++) {
      const u = j / NU, off = (u - 0.5) * 2;
      pos.push(x, y - Math.abs(off) * w * fold, off * w);
      uv.push(u, s);
    }
  }
  for (let i = 0; i < NL; i++) for (let j = 0; j < NU; j++) {
    const a = i * (NU + 1) + j, b = a + NU + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function trunkGeometry(curve, r0, NS = 60, NR = 12) {
  const frames = curve.computeFrenetFrames(NS, false);
  const pos = [], col = [], idx = [];
  const light = new THREE.Color().setRGB(0.62, 0.52, 0.4, THREE.SRGBColorSpace);
  const dark = new THREE.Color().setRGB(0.4, 0.32, 0.24, THREE.SRGBColorSpace);
  const c = new THREE.Color();
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    const P = curve.getPointAt(t);
    const ring = Math.pow(Math.abs(Math.sin(t * Math.PI * 34)), 5);
    const r = r0 * (1 - 0.42 * t) + r0 * 0.7 * Math.pow(1 - t, 8) + ring * 0.012;
    c.copy(light).lerp(dark, ring * 0.7 + t * 0.15);
    for (let j = 0; j <= NR; j++) {
      const a = j / NR * Math.PI * 2;
      const nx = Math.cos(a), ny = Math.sin(a);
      const N = frames.normals[i], B = frames.binormals[i];
      pos.push(P.x + (N.x * nx + B.x * ny) * r, P.y + (N.y * nx + B.y * ny) * r, P.z + (N.z * nx + B.z * ny) * r);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const a = i * (NR + 1) + j, b = a + NR + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// detail levels: full = Super Water's own numbers; near/mid/far = lighter copies of the same palm
export const PALM_DETAIL = {
  full: { NS: 60, NR: 12, NL: 18, NU: 4, nut: [12, 10], fronds: 12, plain: false },
  near: { NS: 18, NR: 8, NL: 8, NU: 2, nut: [6, 4], fronds: 12, plain: false },
  mid: { NS: 6, NR: 6, NL: 4, NU: 2, nut: null, fronds: 12, plain: false },
  far: { NS: 3, NR: 4, NL: 3, NU: 1, nut: null, fronds: 8, plain: true },
};
const FROND_PLAIN = new THREE.Color().setHSL(99 / 360, 0.6, 0.36, THREE.SRGBColorSpace);

// One palm standing at 0,0,0 (same recipe as Super Water's createPalm), as a single shape with material groups.
export function palmGeometry({ height = 6, lean = [1, 0], bend = 0.45, seed = 1, detail = 'full' } = {}) {
  const D = PALM_DETAIL[detail] || PALM_DETAIL.full;
  const rng = makeRng(seed);
  const ld = new THREE.Vector2(lean[0], lean[1]).normalize();
  const pts = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const side = height * bend * Math.pow(t, 1.7);
    pts.push(new THREE.Vector3(ld.x * side, height * t * (1 - 0.12 * t * bend), ld.y * side));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const solid = [], leaves = [];
  solid.push({ g: trunkGeometry(curve, 0.2 * height / 6, D.NS, D.NR), m: new THREE.Matrix4() });
  const top = curve.getPointAt(1), crown = new THREE.Matrix4().makeTranslation(top.x, top.y, top.z);
  // 12 spreading fronds only: the 3 upright young centre fronds read as spikes (user, 2026-10-07)
  const N = 12, step = N / D.fronds;
  for (let i = 0; i < N; i++) {
    const len = (3.1 + rng() * 0.7) * height / 6;
    const rise = 0.35 + rng() * 0.25, droop = (0.16 + rng() * 0.08) * 6 / height;
    const turn = (i / 12) * Math.PI * 2 + rng() * 0.35, tilt = -0.05 + rng() * 0.25;
    rng();                                                       // Super Water's sway phase, kept so later numbers match
    if (i % step >= 1) continue;
    const g = frondGeometry(len, 1.25 * height / 6, rise, droop, 0.35, D.NL, D.NU);
    const m = crown.clone().multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationZ(tilt));
    leaves.push({ g, m });
  }
  const s = height / 6;
  if (D.nut) for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2;
    solid.push({ g: new THREE.SphereGeometry(0.13 * s, D.nut[0], D.nut[1]), m: crown.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.2 * s, (-0.22 + (k % 2) * 0.08) * s, Math.sin(a) * 0.2 * s)), c: '#6b5226' });
  }
  const bootSeg = D.nut || [6, 4];
  solid.push({ g: new THREE.SphereGeometry(0.2 * s, bootSeg[0], bootSeg[1]), m: crown.clone().multiply(new THREE.Matrix4().makeScale(1, 1.3, 1)), c: '#5d4a2e' });
  return weld([{ parts: solid, mat: 0 }, { parts: leaves, mat: D.plain ? 2 : 1, color: D.plain ? FROND_PLAIN : null }]);
}

// join the parts into one indexed shape: position, normal, colour, uv, and one group per material
function weld(groups) {
  let nv = 0, ni = 0;
  for (const G of groups) for (const p of G.parts) { nv += p.g.attributes.position.count; ni += p.g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  const out = new THREE.BufferGeometry(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color();
  let ov = 0, oi = 0;
  for (const G of groups) {
    const start = oi;
    for (const p of G.parts) {
      const P = p.g.attributes.position, Nn = p.g.attributes.normal, C = p.g.attributes.color, U = p.g.attributes.uv;
      nm.getNormalMatrix(p.m);
      if (p.c) c.set(p.c); else if (G.color) c.copy(G.color); else c.setRGB(1, 1, 1);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(p.m); pos.set([v.x, v.y, v.z], (ov + i) * 3);
        v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (ov + i) * 3);
        if (C && !p.c && !G.color) col.set([C.getX(i), C.getY(i), C.getZ(i)], (ov + i) * 3); else col.set([c.r, c.g, c.b], (ov + i) * 3);
        if (U && G.mat === 1) uv.set([U.getX(i), U.getY(i)], (ov + i) * 2);
      }
      const I = p.g.index.array;
      for (let i = 0; i < I.length; i++) idx[oi + i] = I[i] + ov;
      ov += P.count; oi += I.length;
      p.g.dispose();
    }
    if (oi > start) out.addGroup(start, oi - start, G.mat);
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  out.userData.shared = true;   // one copy for every palm: removing a village must not free it
  return out;
}

// time for the frond sway, read by the shader each frame (no per-frame code needed anywhere)
const PALM_TIME = { get value() { return performance.now() / 1000; } };
// cloud shadows like the other trees, a gentle frond sway, and fronds that stay full far away
function finish(mat, key, sway) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, CLOUD_SHADOW);
    sh.uniforms.uPalmTime = PALM_TIME;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPalmW;\nuniform float uPalmTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec4 pw = modelMatrix * vec4(position, 1.0);
#ifdef USE_INSTANCING
  pw = modelMatrix * instanceMatrix * vec4(position, 1.0);
#endif
  vPalmW = pw.xz;
${sway ? `  // sway: frond tips move most (uv.y = along the frond), every palm on its own beat
  float ph = dot(pw.xz, vec2(0.071, 0.113));
  float s = uv.y * uv.y;
  transformed.y += s * (sin(uPalmTime * 1.4 + ph) * 0.11 + sin(uPalmTime * 2.7 + ph * 2.0) * 0.04);
  transformed.xz += s * vec2(sin(uPalmTime * 1.1 + ph * 1.7), cos(uPalmTime * 0.9 + ph)) * 0.08;` : ''}
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vPalmW;\n${CLOUD_SHADOW_GLSL}`)
      .replace('#include <alphatest_fragment>', `${sway ? `{ // keep thin leaflets solid when the picture is shrunk far away
  vec2 tex = vMapUv * vec2(256.0, 1024.0);
  float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tex), dFdx(tex)), dot(dFdy(tex), dFdy(tex)))));
  diffuseColor.a *= 1.0 + lod * 0.28;
}` : ''}
#include <alphatest_fragment>`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vgCloudShade(vPalmW);');
  };
  mat.customProgramCacheKey = () => 'super-palm-v1-' + key;
  mat.userData.shared = true;   // used by every palm: removing a village must not free it
  return mat;
}

let mats = null;
// [trunk + coconuts, picture fronds, plain far fronds]; toon shading follows the page's shading switch
export function palmMaterials() {
  if (mats) return mats;
  const grad = toonGradient();
  mats = [
    finish(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad }), 'trunk', false),
    finish(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, map: frondTexture(), alphaTest: 0.5, side: THREE.DoubleSide,
      emissive: new THREE.Color('#2a4a10'), emissiveIntensity: 0.25 }), 'frond', true),
    finish(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, side: THREE.DoubleSide,
      emissive: new THREE.Color('#2a4a10'), emissiveIntensity: 0.25 }), 'plain', false),
  ];
  return mats;
}

// Super Water's palm variants (its inland groves): [height, bend, seed]
export const PALM_LOOKS = [[6.6, 0.4, 83], [8.2, 0.22, 97], [5.2, 0.3, 71]];
const shapeCache = new Map();
export function palmShape(look = 0, detail = 'full') {
  const key = look + ':' + detail;
  if (!shapeCache.has(key)) {
    const [height, bend, seed] = PALM_LOOKS[look % PALM_LOOKS.length];
    shapeCache.set(key, palmGeometry({ height, bend, seed, detail }));
  }
  return shapeCache.get(key);
}
