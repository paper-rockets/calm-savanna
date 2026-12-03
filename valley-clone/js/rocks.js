// Procedural rocks: smooth, lumpy granite boulders (the shape and colours from Super Water, E:\X Water\Super Water).
// No models or pictures are loaded. 11 plain rocks + 5 mossy rocks + 3 mossy groups = 19 kinds, same as before.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
function fbm3(x, y, z, oct = 4) {
  let a = 0.5, s = 0, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}

// Cool painted greys keep the soft boulders in step with the cliff palette.
const STONES = ['#858b8e','#9a9d9e','#747b7f','#a6a8a7','#8e9496','#7d8586'];

function boulder(seed, o) {
  let g = new THREE.IcosahedronGeometry(1, 3);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const base = new THREE.Color(o.stone);
  const moss = new THREE.Color(o.moss), c = new THREE.Color();
  const s = seed * 7.3 + 1;
  const bottom = -0.3 * o.sy;
  // pass 1: shape
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const big = fbm3(x * 0.9 + s, y * 0.9, z * 0.9 - s, 3);
    const fine = noise3(x * 6 + s, y * 6, z * 6);
    const r = 0.78 + big * 0.45 + fine * 0.05;
    p.setXYZ(i, x * r * o.sx, Math.max(y * r * o.sy, bottom), z * r * o.sz);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  // pass 2: colour (darker pits and underside, restrained moss patches on top)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const big = fbm3(x * 0.9 + s, y * 0.9, z * 0.9 - s, 3);
    const pit = noise3(x * 11 - s, y * 11, z * 11 + s);
    const shade = (0.82 + big * 0.3) * (pit > 0.72 ? 0.78 : 1) * (0.9 + 0.1 * (n.getY(i) * 0.5 + 0.5));
    c.copy(base).multiplyScalar(shade);
    const top = THREE.MathUtils.smoothstep(n.getY(i) + 0.25 * (noise3(x * 4 + s, 3, z * 4) - 0.5), 0.3, 0.65);
    const mossPatch = THREE.MathUtils.smoothstep(big, 0.48, 0.78);
    c.lerp(moss, top * mossPatch * (o.mossy ? 0.34 : 0.11));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// one soft grey boulder (indexed, with colours), for the big world's loose rocks (infinite/tree-shapes.js)
export function rockShape(i) { return plain(i); }
function plain(i) {
  return boulder(i + 1, { sx: 1 + (i % 4) * 0.12, sy: 0.6 + (i % 5) * 0.1, sz: 1 - (i % 3) * 0.1, mossy: i % 4 === 1, stone: STONES[i % STONES.length], moss: '#77846b' });
}
function mossy(i) {
  return boulder(100 + i, { sx: 1.05, sy: 0.7 + (i % 3) * 0.1, sz: 0.95, mossy: true, stone: STONES[(i + 2) % STONES.length], moss: ['#77846b', '#829078', '#6c7a62'][i % 3] });
}
function group(i) {
  const parts = [];
  const rr = (k) => Math.sin((i + 1) * 12.9898 + k * 78.233) * 0.5 + 0.5;
  for (let k = 0; k < 3; k++) {
    const g = mossy(k + i * 3);
    const s = k === 0 ? 1 : 0.45 + 0.25 * rr(k);
    g.scale(s, s, s);
    if (k) g.translate((rr(k + 5) - 0.5) * 2.6, 0, (rr(k + 9) - 0.5) * 2.6);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

export function makeRocks(gradient) {
  const geos = [];
  for (let i = 0; i < 11; i++) geos.push(plain(i));
  for (let i = 0; i < 5; i++) geos.push(mossy(i));
  for (let i = 0; i < 3; i++) geos.push(group(i));
  return geos.map(geo => {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    geo.translate(-(bb.min.x + bb.max.x) / 2, 0, -(bb.min.z + bb.max.z) / 2);
    geo.computeBoundingBox();
    const size = Math.max(geo.boundingBox.max.x - geo.boundingBox.min.x, geo.boundingBox.max.z - geo.boundingBox.min.z) || 1;
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient });
    const matSnow = new THREE.MeshToonMaterial({ vertexColors: true, color: '#ffffff', gradientMap: gradient, emissive: '#3a4450' });
    mat.userData.shared = matSnow.userData.shared = true;
    return { geo, mat, matSnow, size, base: geo.boundingBox.min.y };
  });
}
