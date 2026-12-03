// Collects thousands of little boxes/cones/spheres into a handful of big meshes (one per material),
// so a whole town draws in a few calls. Colours live in the vertices.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _s = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _M = new THREE.Matrix4(), _N = new THREE.Matrix3();

function proto(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  return { p: g.attributes.position.array, n: g.attributes.normal.array };
}
function bumpy(detail, amount, seed) {
  // lumpy sphere for tree crowns; the lump depends on the direction only, so there are no cracks
  const g = new THREE.IcosahedronGeometry(0.5, detail);
  const pos = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).normalize();
    const k = Math.sin(_v.x * 7.1 + seed) * Math.sin(_v.y * 6.3 + seed * 2) * Math.sin(_v.z * 5.7 + seed * 3);
    const r = 0.5 * (1 + amount * k);
    pos.setXYZ(i, _v.x * r, _v.y * r, _v.z * r);
    nor.setXYZ(i, _v.x, _v.y, _v.z);
  }
  return g;
}
const halfDisc = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false, -Math.PI / 2, Math.PI);

export const P = {
  box: proto(new THREE.BoxGeometry(1, 1, 1)),
  cyl6: proto(new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0)),
  cyl8: proto(new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0)),
  cyl12: proto(new THREE.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0)),
  cyl16: proto(new THREE.CylinderGeometry(0.5, 0.5, 1, 16).translate(0, 0.5, 0)),
  cone4: proto(new THREE.ConeGeometry(0.5, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0)),
  cone6: proto(new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0)),
  cone8: proto(new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0)),
  cone12: proto(new THREE.ConeGeometry(0.5, 1, 12).translate(0, 0.5, 0)),
  sph0: proto(new THREE.IcosahedronGeometry(0.5, 0)),
  sph1: proto(new THREE.IcosahedronGeometry(0.5, 1)),
  sph2: proto(new THREE.IcosahedronGeometry(0.5, 2)),
  lump: [0, 1, 2, 3].map(i => proto(bumpy(2, 0.16, i * 1.7 + 0.3))),
  lumpLo: [0, 1, 2].map(i => proto(bumpy(1, 0.14, i * 2.3 + 0.9))),
  halfCyl: proto(halfDisc.translate(0, 0.5, 0)),
  halfDome: proto(new THREE.SphereGeometry(0.5, 12, 6, -Math.PI / 2, Math.PI, 0, Math.PI / 2)),
  dome: proto(new THREE.SphereGeometry(0.5, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2)),
  torus: proto(new THREE.TorusGeometry(0.5, 0.05, 4, 20)),
};
const taperCache = new Map();
function taper(ratio, seg) {
  const k = seg + ':' + ratio.toFixed(2);
  let t = taperCache.get(k);
  if (!t) { t = proto(new THREE.CylinderGeometry(0.5 * ratio, 0.5, 1, seg).translate(0, 0.5, 0)); taperCache.set(k, t); }
  return t;
}

const colorCache = new Map();
const cleanCache=new WeakMap();
function cleanPrimitive(pr){
  if(cleanCache.has(pr))return cleanCache.get(pr);
  const p=[],n=[];
  for(let i=0;i<pr.p.length;i+=9){
    const a=[pr.p[i+3]-pr.p[i],pr.p[i+4]-pr.p[i+1],pr.p[i+5]-pr.p[i+2]];
    const b=[pr.p[i+6]-pr.p[i],pr.p[i+7]-pr.p[i+1],pr.p[i+8]-pr.p[i+2]];
    const cross=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    if(cross.reduce((s,v)=>s+v*v,0)<=1e-14)continue;
    for(let j=0;j<9;j++){p.push(pr.p[i+j]);n.push(pr.n[i+j]);}
  }
  const out=p.length===pr.p.length?pr:{p:new Float32Array(p),n:new Float32Array(n)};cleanCache.set(pr,out);return out;
}
export function col(c) {
  if (c instanceof THREE.Color) return c;
  let k = colorCache.get(c);
  if (!k) { k = new THREE.Color(c); colorCache.set(c, k); }
  return k;
}
export function shade(c, f) { const k = col(c).clone(); k.multiplyScalar(f); return k; }
export function mix(a, b, t) { return col(a).clone().lerp(col(b), t); }

export class Builder {
  constructor(rng = Math.random) {
    this.buckets = {};
    this.stack = [new THREE.Matrix4()];
    this.ao = null;          // ground height for the soft darkening near the ground
    this.aoH = 1.8;
    this.jit = 0.035;        // tiny colour wobble so repeated parts don't look pasted
    this.rng = rng;
    this.glows = [];         // lamp / window glow sprites (world positions)
    this.smoke = [];         // chimney tops
    this.log = null;         // when an array: every add() is also written down (shape, placement, colour) for the 3D export
    this.mat = 0;            // texture channel written with each vertex (0 = plain paint)
    this.surface = 0;        // semantic colour channel; zero leaves original colour intact
    this.cu = 0; this.cv = 0; // picture coordinate written with each vertex (only leaf cards use it)
  }
  top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
    this.stack.push(this.top().clone().multiply(_m));
  }
  pop() { this.stack.pop(); }
  curvedFace(radiusAtY,reference,draw){
    const previous=this.curve,frame=this.top().clone();
    this.curve={frame,inverse:frame.clone().invert(),radiusAtY,reference};
    try{draw();}finally{this.curve=previous;}
  }
  _seat(point){
    if(!this.curve)return point;
    const c=this.curve,local=point.clone().applyMatrix4(c.inverse),radius=c.radiusAtY(local.y);
    local.z+=Math.sqrt(Math.max(.001,radius*radius-local.x*local.x))-c.reference;
    return point.copy(local.applyMatrix4(c.frame));
  }
  // growable typed arrays: far less memory than plain lists when a whole island is built
  bucket(name) {
    return this.buckets[name] || (this.buckets[name] = { p: new Float32Array(3 * 4096), n: new Float32Array(3 * 4096), c: new Float32Array(3 * 4096), m: new Float32Array(4096), surface: new Float32Array(4096), uv: new Float32Array(2 * 4096), len: 0 });
  }
  _grow(B, add) {
    const need = B.len + add;
    if (need <= B.m.length) return;
    let cap = B.m.length; while (cap < need) cap *= 2;
    const g = (arr, k) => { const t = new Float32Array(cap * k); t.set(arr); return t; };
    B.p = g(B.p, 3); B.n = g(B.n, 3); B.c = g(B.c, 3); B.m = g(B.m, 1); B.surface = g(B.surface, 1); B.uv = g(B.uv, 2);
  }
  _put(B, px, py, pz, nx, ny, nz, r, g, b) {
    const i = B.len, i3 = i * 3;
    B.p[i3] = px; B.p[i3 + 1] = py; B.p[i3 + 2] = pz;
    B.n[i3] = nx; B.n[i3 + 1] = ny; B.n[i3 + 2] = nz;
    let f = 1;
    if (this.ao !== null) { const t = (py - this.ao) / this.aoH; f = 0.62 + 0.38 * (t < 0 ? 0 : t > 1 ? 1 : t); }
    B.c[i3] = r * f; B.c[i3 + 1] = g * f; B.c[i3 + 2] = b * f;
    B.m[i] = this.mat;
    B.surface[i] = this.surface;
    B.uv[i * 2] = this.cu; B.uv[i * 2 + 1] = this.cv;
    B.len = i + 1;
  }
  add(pr, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0, bucket = 'solid', jit = this.jit) {
    pr=cleanPrimitive(pr);
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _M.multiplyMatrices(this.top(), _m);
    if(this.curve){
      const center=new THREE.Vector3().setFromMatrixPosition(_M),seated=this._seat(center.clone());
      _M.elements[12]+=seated.x-center.x;_M.elements[13]+=seated.y-center.y;_M.elements[14]+=seated.z-center.z;
    }
    _N.getNormalMatrix(_M);
    const B = this.bucket(bucket);
    const k = col(color);
    const j = 1 + (this.rng() - 0.5) * 2 * jit;
    const r = k.r * j, g = k.g * j, b = k.b * j;
    const arr = pr.p, nrm = pr.n;
    if (this.log) this.log.push({ pr, m: _M.elements.slice(), r, g, b, surface:this.surface, role:this.role, bucket: bucket || 'solid' });
    this._grow(B, arr.length / 3);
    for (let i = 0; i < arr.length; i += 3) {
      _v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(_M);
      _n.set(nrm[i], nrm[i + 1], nrm[i + 2]).applyMatrix3(_N).normalize();
      this._put(B, _v.x, _v.y, _v.z, _n.x, _n.y, _n.z, r, g, b);
    }
  }
  // centred box
  box(x, y, z, sx, sy, sz, color, o = {}) { this.add(P.box, x, y, z, sx, sy, sz, color, o.rx || 0, o.ry || 0, o.rz || 0, o.bucket, o.jit); }
  // box standing on y
  boxB(x, y, z, sx, sy, sz, color, o = {}) { this.add(P.box, x, y + sy / 2, z, sx, sy, sz, color, o.rx || 0, o.ry || 0, o.rz || 0, o.bucket, o.jit); }
  cyl(x, y, z, r, h, color, seg = 8, o = {}) { this.add(P['cyl' + seg] || P.cyl8, x, y, z, r * 2, h, (o.rz2 ?? r) * 2, color, o.rx || 0, o.ry || 0, o.rz || 0, o.bucket, o.jit); }
  taper(x, y, z, rBot, rTop, h, color, seg = 8, o = {}) { this.add(taper(rTop / rBot, seg), x, y, z, rBot * 2, h, rBot * 2, color, o.rx || 0, o.ry || 0, o.rz || 0, o.bucket, o.jit); }
  cone(x, y, z, r, h, color, seg = 8, o = {}) { this.add(P['cone' + seg] || P.cone8, x, y, z, r * 2, h, r * 2, color, o.rx || 0, o.ry || 0, o.rz || 0, o.bucket, o.jit); }
  sphere(x, y, z, rx, ry, rz, color, o = {}) { this.add(o.proto || P.sph1, x, y, z, rx * 2, ry * 2, rz * 2, color, o.rx || 0, o.ry || 0, o.rz || 0, o.bucket, o.jit); }
  // flat triangle, both faces (so it also throws a shadow from either side)
  tri(a, b, c, color, bucket = 'solid', twoSided = true) {
    const B = this.bucket(bucket);
    const M = this.top();
    const A = this._seat(new THREE.Vector3(...a).applyMatrix4(M)), Bv = this._seat(new THREE.Vector3(...b).applyMatrix4(M)), C = this._seat(new THREE.Vector3(...c).applyMatrix4(M));
    const n = new THREE.Vector3().subVectors(Bv, A).cross(new THREE.Vector3().subVectors(C, A));
    const k = col(color), j = 1 + (this.rng() - 0.5) * 2 * this.jit;
    // Consume the same seeded pigment draw, but never emit collapsed apex or
    // duplicate contour triangles (pyramid tips and sampled extruded arches).
    if(n.lengthSq()<=1e-14)return;
    n.normalize();
    const put = (P1, P2, P3, nn) => {
      this._grow(B, 3);
      if (this.log) this.log.push({ loose: [P1.x, P1.y, P1.z, P2.x, P2.y, P2.z, P3.x, P3.y, P3.z], n: [nn.x, nn.y, nn.z], r: k.r * j, g: k.g * j, b: k.b * j, surface:this.surface, bucket });
      for (const v of [P1, P2, P3]) this._put(B, v.x, v.y, v.z, nn.x, nn.y, nn.z, k.r * j, k.g * j, k.b * j);
    };
    put(A, Bv, C, n);
    if (twoSided) put(A, C, Bv, n.clone().negate());
  }
  quad(a, b, c, d, color, bucket, twoSided = true) { this.tri(a, b, c, color, bucket, twoSided); this.tri(a, c, d, color, bucket, twoSided); }
  // flat triangle with the normal you hand it (instead of its own face normal), one face only:
  // lets a pile of small leaves shade as one soft volume rather than as separate flat sheets
  triN(a, b, c, n, color, bucket = 'solid') {
    const B = this.bucket(bucket);
    const M = this.top();
    _N.getNormalMatrix(M);
    const nn = new THREE.Vector3(n.x, n.y, n.z).applyMatrix3(_N).normalize();
    const k = col(color), j = 1 + (this.rng() - 0.5) * 2 * this.jit;
    const cr = k.r * j, cg = k.g * j, cb = k.b * j;
    const pts = [a, b, c].map(p => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(M));
    if(pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).lengthSq()<=1e-14)return;
    this._grow(B, 3);
    if (this.log) this.log.push({ loose: [pts[0].x, pts[0].y, pts[0].z, pts[1].x, pts[1].y, pts[1].z, pts[2].x, pts[2].y, pts[2].z], n: [nn.x, nn.y, nn.z], r: cr, g: cg, b: cb, surface:this.surface, bucket });
    for (const v of pts) this._put(B, v.x, v.y, v.z, nn.x, nn.y, nn.z, cr, cg, cb);
  }
  // a leaf card: one square that carries a picture of many leaves with see-through gaps (texId 7, the shader
  // cuts the gaps out). pts = 4 corners going round, nrm = one shading normal per corner (pointing out of the
  // whole bush, so the clump shades as one soft ball). Written facing both ways, so it shows from any side.
  card(pts, nrm, color, bucket = 'solid') {
    const B = this.bucket(bucket), M = this.top();
    _N.getNormalMatrix(M);
    const k = col(color), j = 1 + (this.rng() - 0.5) * 2 * this.jit;
    const cr = k.r * j, cg = k.g * j, cb = k.b * j;
    const P4 = pts.map(p => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(M));
    const N4 = nrm.map(n => new THREE.Vector3(n[0], n[1], n[2]).applyMatrix3(_N).normalize());
    const UV = [[0, 0], [1, 0], [1, 1], [0, 1]], keepMat = this.mat;
    this.mat = 7;
    for (const tris of [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]]) {
      this._grow(B, 6);
      for (const i of tris) { this.cu = UV[i][0]; this.cv = UV[i][1]; this._put(B, P4[i].x, P4[i].y, P4[i].z, N4[i].x, N4[i].y, N4[i].z, cr, cg, cb); }
    }
    this.cu = 0; this.cv = 0; this.mat = keepMat;
  }
  glow(x, y, z, size, color = '#ffd27a') {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.top());
    this.glows.push({ x: v.x, y: v.y, z: v.z, size, color });
  }
  smokeAt(x, y, z) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.top());
    this.smoke.push([v.x, v.y, v.z]);
  }
  vertexCount() { let n = 0; for (const k in this.buckets) n += this.buckets[k].len; return n; }
  // turn every bucket into a mesh
  finish(materials, opts = {}) {
    const group = new THREE.Group();
    for (const name in this.buckets) {
      const B = this.buckets[name];
      if (!B.len) continue;
      const g = new THREE.BufferGeometry();
      const n = B.len;
      g.setAttribute('position', new THREE.BufferAttribute(B.p.slice(0, n * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(B.n.slice(0, n * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(B.c.slice(0, n * 3), 3));
      g.setAttribute('texId', new THREE.BufferAttribute(B.m.slice(0, n), 1));
      const fallback={stone:1,wood:3,plaster:5,render:5,tile:6,slate:6}[name]||0;
      g.setAttribute('surfaceId', new THREE.Float32BufferAttribute(B.surface.slice(0,n).map(v=>v||fallback),1));
      g.setAttribute('uv', new THREE.BufferAttribute(B.uv.slice(0, n * 2), 2));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, materials[name] || materials.solid);
      mesh.name = name;
      mesh.castShadow = opts.castShadow ?? (name !== 'glass' && name !== 'glassLit' && name !== 'glow');
      mesh.receiveShadow = true;
      if (mesh.material.userData && mesh.material.userData.depthMat) mesh.customDepthMaterial = mesh.material.userData.depthMat;
      group.add(mesh);
    }
    return group;
  }
}
