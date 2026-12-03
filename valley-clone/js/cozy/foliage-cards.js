// Geometry-derived alpha/normal cards for anchored individual plants.
// The source primitive log fixes every transform, shape, colour and flower head.
import * as THREE from 'three';

const CELL = 128, PAD = 3;
const _point = new THREE.Vector3(), _normal = new THREE.Vector3();
const _color = new THREE.Color();

function trianglesFromLog(log, start, span, localInverse = null) {
  const triangles = [];
  for (let i = start; i < start + span && i < log.length; i++) {
    const entry = log[i];
    if (entry.bucket !== 'leaf' && entry.bucket !== 'flower') continue;
    const color = [entry.r, entry.g, entry.b];
    if (entry.loose) {
      const vertices = [];
      for (let j = 0; j < 3; j++) {
        _point.fromArray(entry.loose, j * 3);
        if (localInverse) _point.applyMatrix4(localInverse);
        vertices.push(_point.toArray());
      }
      _normal.fromArray(entry.n);
      if (localInverse) _normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(localInverse)).normalize();
      triangles.push({ p: vertices, n: [_normal.toArray(), _normal.toArray(), _normal.toArray()], color });
    } else if (entry.pr && entry.m) {
      const m = new THREE.Matrix4().fromArray(entry.m);
      if (localInverse) m.premultiply(localInverse);
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(m);
      for (let j = 0; j < entry.pr.p.length; j += 9) {
        const p = [], n = [];
        for (let v = 0; v < 3; v++) {
          p.push(_point.fromArray(entry.pr.p, j + v * 3).applyMatrix4(m).toArray());
          n.push(_normal.fromArray(entry.pr.n, j + v * 3).applyMatrix3(normalMatrix).normalize().toArray());
        }
        triangles.push({ p, n, color });
      }
    }
  }
  return triangles;
}

function template(part) {
  const triangles = [], color = new THREE.Color(part.color), co = [color.r, color.g, color.b];
  const add = (a, b, c, factor = 1, override = null) => {
    const normal = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
      .cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize();
    if (normal.z < 0) normal.negate();
    triangles.push({ p: [a, b, c], n: [normal.toArray(), normal.toArray(), normal.toArray()], color: override || co.map(v => v * factor) });
  };
  let bounds;
  if (part.kind === 'leaf') {
    const l = part.length, w = part.width, root = [0, 0, 0], left = [-w / 2, l * .45, 0],
      right = [w / 2, l * .45, 0], tip = [0, l, -l * .08], ridge = [0, l * .46, l * .13];
    add(root, left, ridge, .91); add(left, tip, ridge); add(tip, right, ridge, 1.06); add(right, root, ridge);
    bounds = [-w / 2, w / 2, 0, l];
  } else if (part.kind === 'roundLeaf') {
    const r = part.radius, center = [0, r * .2, r * .22], rim = [];
    for (let k = 0; k < 14; k++) {
      const a = k * Math.PI * 2 / 14, radius = r * (k % 2 ? .82 : 1);
      rim.push([Math.cos(a) * radius, r * .2 + Math.sin(a) * radius, -r * .06]);
    }
    for (let k = 0; k < rim.length; k++) add(center, rim[k], rim[(k + 1) % rim.length], .94 + (k % 3) * .05);
    bounds = [-r, r, -.8 * r, 1.2 * r];
  } else {
    const size = part.size;
    for (let p = 0; p < 5; p++) {
      const a = p * Math.PI * 2 / 5, sin = Math.sin(a), cos = Math.cos(a);
      const rotate = ([x, y, z]) => [x * cos - y * sin, x * sin + y * cos, z];
      const root = rotate([0, size * .12, 0]), left = rotate([-size * .39, size * .64, 0]),
        tip = rotate([0, size, -size * .08]), right = rotate([size * .39, size * .64, 0]), ridge = rotate([0, size * .59, size * .16]);
      add(root, left, ridge); add(left, tip, ridge, 1.05); add(tip, right, ridge); add(right, root, ridge, .96);
    }
    const centerColor = new THREE.Color('#f5d79c');
    for (let p = 0; p < 12; p++) {
      const a = p * Math.PI * 2 / 12, b = (p + 1) * Math.PI * 2 / 12;
      add([0, 0, size * .20], [Math.cos(a) * size * .13, Math.sin(a) * size * .13, size * .17],
        [Math.cos(b) * size * .13, Math.sin(b) * size * .13, size * .17], 1, [centerColor.r, centerColor.g, centerColor.b]);
    }
    bounds = [-size, size, -size, size];
  }
  return { triangles, bounds };
}

function rasterize(triangles, bounds, side = false) {
  const rgba = new Uint8ClampedArray(CELL * CELL * 4), normals = new Uint8ClampedArray(CELL * CELL * 4), depth = new Float32Array(CELL * CELL);
  depth.fill(-Infinity);
  const [minX, maxX, minY, maxY] = bounds, width = Math.max(maxX - minX, 1e-6), height = Math.max(maxY - minY, 1e-6);
  const usable = CELL - PAD * 2 - 1;
  for (const triangle of triangles) {
    const projected = triangle.p.map(p => [PAD + (p[side ? 2 : 0] - minX) / width * usable,
      CELL - 1 - PAD - (p[1] - minY) / height * usable, side ? -p[0] : p[2]]);
    const [a, b, c] = projected;
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9) continue;
    const minPX = Math.max(PAD, Math.floor(Math.min(a[0], b[0], c[0]))), maxPX = Math.min(CELL - PAD - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minPY = Math.max(PAD, Math.floor(Math.min(a[1], b[1], c[1]))), maxPY = Math.min(CELL - PAD - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    _color.setRGB(...triangle.color).convertLinearToSRGB();
    const col = [_color.r * 255, _color.g * 255, _color.b * 255];
    for (let y = minPY; y <= maxPY; y++) for (let x = minPX; x <= maxPX; x++) {
      const wa = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den;
      const wb = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, wc = 1 - wa - wb;
      if (Math.min(wa, wb, wc) < -.0001) continue;
      const z = a[2] * wa + b[2] * wb + c[2] * wc, index = y * CELL + x;
      if (z < depth[index]) continue;
      depth[index] = z;
      const ni = [0, 0, 0];
      for (let axis = 0; axis < 3; axis++) ni[axis] = triangle.n[0][axis] * wa + triangle.n[1][axis] * wb + triangle.n[2][axis] * wc;
      let n = side ? [ni[2], ni[1], -ni[0]] : ni;
      if (n[2] < 0) n = n.map(v => -v);
      const len = Math.hypot(...n) || 1, out = index * 4;
      for (let axis = 0; axis < 3; axis++) { rgba[out + axis] = col[axis]; normals[out + axis] = (n[axis] / len * .5 + .5) * 255; }
      rgba[out + 3] = normals[out + 3] = 255;
    }
  }
  // Extend RGB into transparent neighbours to prevent dark mip fringes.
  for (let pass = 0; pass < 2; pass++) for (let y = 1; y < CELL - 1; y++) for (let x = 1; x < CELL - 1; x++) {
    const i = (y * CELL + x) * 4;
    if (rgba[i + 3]) continue;
    for (const delta of [-CELL * 4, CELL * 4, -4, 4]) if (rgba[i + delta + 3]) {
      for (let c = 0; c < 3; c++) { rgba[i + c] = rgba[i + delta + c]; normals[i + c] = normals[i + delta + c]; }
      break;
    }
  }
  return { rgba, normals };
}

function buildAtlas(tiles) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(tiles.length))), rows = Math.max(1, Math.ceil(tiles.length / cols));
  const make = () => { const canvas = document.createElement('canvas'); canvas.width = cols * CELL; canvas.height = rows * CELL; return canvas; };
  const canvas = make(), normalCanvas = make(), ctx = canvas.getContext('2d'), nctx = normalCanvas.getContext('2d');
  for (let i = 0; i < tiles.length; i++) {
    const x = i % cols * CELL, y = Math.floor(i / cols) * CELL;
    ctx.putImageData(new ImageData(tiles[i].rgba, CELL, CELL), x, y);
    nctx.putImageData(new ImageData(tiles[i].normals, CELL, CELL), x, y);
  }
  const map = new THREE.CanvasTexture(canvas), normalMap = new THREE.CanvasTexture(normalCanvas);
  map.colorSpace = THREE.SRGBColorSpace; normalMap.colorSpace = THREE.NoColorSpace;
  map.anisotropy = normalMap.anisotropy = 4;
  map.name = 'geometry-baked-foliage-colour'; normalMap.name = 'geometry-baked-foliage-normal';
  const uv = index => {
    const x = index % cols, y = Math.floor(index / cols);
    return [(x * CELL + PAD) / canvas.width, 1 - ((y + 1) * CELL - PAD) / canvas.height,
      ((x + 1) * CELL - PAD) / canvas.width, 1 - (y * CELL + PAD) / canvas.height];
  };
  return { map, normalMap, uv };
}

function clumpTiles(log, index, part) {
  const m = new THREE.Matrix4().fromArray(part.m), inverse = m.clone().invert();
  const triangles = trianglesFromLog(log, index, part.span, inverse), bounds = new THREE.Box3();
  for (const tri of triangles) for (const p of tri.p) bounds.expandByPoint(new THREE.Vector3(...p));
  if (bounds.isEmpty()) return [];
  const center = bounds.getCenter(new THREE.Vector3()), margin = part.size * .008;
  return [{ triangles, bounds: [bounds.min.x - margin, bounds.max.x + margin, bounds.min.y - margin, bounds.max.y + margin], side: false, plane: center.z },
    { triangles, bounds: [bounds.min.z - margin, bounds.max.z + margin, bounds.min.y - margin, bounds.max.y + margin], side: true, plane: center.x }];
}

export function makeFoliageCards(log, materials = {}) {
  if (!Array.isArray(log)) throw new Error('Foliage cards need the original primitive log.');
  const tiles = [], cache = new Map(), cards = [], consumedEntries = new Set();
  const stats = { leaves: 0, blossoms: 0, stems: 0, clumps: 0, fallbackTriangles: 0 };
  const addTile = (key, draw) => {
    if (cache.has(key)) return cache.get(key);
    const index = tiles.length; tiles.push(draw()); cache.set(key, index); return index;
  };
  const blank = addTile('stem', () => ({ rgba: new Uint8ClampedArray(CELL * CELL * 4).fill(255), normals: (() => {
    const a = new Uint8ClampedArray(CELL * CELL * 4); for (let i = 0; i < a.length; i += 4) { a[i] = a[i + 1] = 128; a[i + 2] = a[i + 3] = 255; } return a;
  })() }));
  for (let i = 0; i < log.length; i++) {
    const entry = log[i], part = entry.detailPart;
    if (!part || !['leaf', 'roundLeaf', 'blossom', 'stem', 'geranium', 'plantCluster'].includes(part.kind)) continue;
    for (let j = i; j < i + part.span; j++) consumedEntries.add(j);
    if (part.kind === 'geranium' || part.kind === 'plantCluster') {
      const projected = clumpTiles(log, i, part);
      for (const image of projected) {
        const tile = addTile(`clump-${i}-${image.side}`, () => rasterize(image.triangles, image.bounds, image.side));
        cards.push({ m: part.m, bounds: image.bounds, side: image.side, plane: image.plane, tile, color: [1, 1, 1] });
      }
      stats.clumps++;
    } else if (part.kind === 'stem') {
      cards.push({ m: part.m, bounds: [-.5, .5, 0, 1], side: false, plane: 0, tile: blank, color: part.color }); stats.stems++;
    } else {
      const data = template(part);
      // The normalized template retains all original outline and ridge triangles;
      // only a short aspect ratio key is needed for its tangent-space normal.
      const aspect = part.kind === 'leaf' ? Math.round(part.length / part.width * 10) : 1;
      const tile = addTile(`${part.kind}-${part.color}-${aspect}`, () => rasterize(data.triangles, data.bounds));
      cards.push({ m: part.m, bounds: data.bounds, side: false, plane: 0, tile, color: [1, 1, 1] });
      if (part.kind === 'blossom') stats.blossoms++; else stats.leaves++;
    }
    i += part.span - 1;
  }
  const atlas = buildAtlas(tiles), p = [], n = [], c = [], uv = [], index = [];
  for (const card of cards) {
    const matrix = new THREE.Matrix4().fromArray(card.m), normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const [x0, x1, y0, y1] = card.bounds, [u0, v0, u1, v1] = atlas.uv(card.tile), first = p.length / 3;
    const local = card.side ? [[card.plane, y0, x0], [card.plane, y0, x1], [card.plane, y1, x1], [card.plane, y1, x0]]
      : [[x0, y0, card.plane], [x1, y0, card.plane], [x1, y1, card.plane], [x0, y1, card.plane]];
    _normal.set(card.side ? -1 : 0, 0, card.side ? 0 : 1).applyMatrix3(normalMatrix).normalize();
    for (const point of local) { p.push(..._point.fromArray(point).applyMatrix4(matrix).toArray()); n.push(_normal.x, _normal.y, _normal.z); c.push(...card.color); }
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1); index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  // Unannotated foliage is uncommon but is preserved as actual source triangles.
  for (let i = 0; i < log.length; i++) {
    if (consumedEntries.has(i) || !['leaf', 'flower'].includes(log[i].bucket)) continue;
    for (const triangle of trianglesFromLog(log, i, 1)) {
      const first = p.length / 3;
      for (let v = 0; v < 3; v++) { p.push(...triangle.p[v]); n.push(...triangle.n[v]); c.push(...triangle.color); const [u0, v0] = atlas.uv(blank); uv.push(u0, v0); }
      index.push(first, first + 1, first + 2); stats.fallbackTriangles++;
    }
    consumedEntries.add(i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1,
    map: atlas.map, normalMap: atlas.normalMap, normalScale: new THREE.Vector2(.78, .78), alphaTest: .4, side: THREE.DoubleSide });
  material.name = 'geometry-baked-foliage';
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'foliageCards'; mesh.castShadow = mesh.receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.map, alphaTest: .4, side: THREE.DoubleSide });
  mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: atlas.map, alphaTest: .4, side: THREE.DoubleSide });
  const group = new THREE.Group(); group.name = 'geometry-baked-foliage'; group.add(mesh);
  stats.cards = cards.length; stats.triangles = index.length / 3; stats.atlasTiles = tiles.length;
  group.userData.foliageCards = stats;
  return { group, meshes: [mesh], triangles: index.length / 3, vertices: p.length / 3, stats, consumedEntries,
    map: atlas.map, normalMap: atlas.normalMap,
    dispose() { geometry.dispose(); material.dispose(); mesh.customDepthMaterial.dispose(); mesh.customDistanceMaterial.dispose(); atlas.map.dispose(); atlas.normalMap.dispose(); } };
}
