const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Work with whole connected cards so their UVs, planes and wind response stay intact.
function foliagePieces(position, info, indices) {
  const parent = new Int32Array(position.count).fill(-1);
  function find(vertex) {
    while (vertex !== parent[vertex]) {
      parent[vertex] = parent[parent[vertex]];
      vertex = parent[vertex];
    }
    return vertex;
  }

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (info.getX(a) >= 1.5 || info.getX(b) >= 1.5 || info.getX(c) >= 1.5) continue;
    for (const vertex of [a, b, c]) {
      if (parent[vertex] < 0) parent[vertex] = vertex;
    }
    const root = find(a);
    parent[find(b)] = root;
    parent[find(c)] = root;
  }

  const groups = new Map();
  for (let vertex = 0; vertex < parent.length; vertex++) {
    if (parent[vertex] < 0) continue;
    const root = find(vertex);
    if (!groups.has(root)) groups.set(root, { vertices: [], x: 0, y: 0, z: 0 });
    const piece = groups.get(root);
    piece.vertices.push(vertex);
    piece.x += position.getX(vertex);
    piece.y += position.getY(vertex);
    piece.z += position.getZ(vertex);
  }
  return Array.from(groups.values(), (piece) => {
    piece.x /= piece.vertices.length;
    piece.y /= piece.vertices.length;
    piece.z /= piece.vertices.length;
    return piece;
  });
}

function translate(piece, position, dx, dy, dz) {
  for (const vertex of piece.vertices) {
    position.setXYZ(vertex, position.getX(vertex) + dx, position.getY(vertex) + dy, position.getZ(vertex) + dz);
  }
}

function umbrella(pieces, position, woodTop) {
  const xs = pieces.map(({ x }) => x).sort((a, b) => a - b);
  const zs = pieces.map(({ z }) => z).sort((a, b) => a - b);
  const quantile = (values, fraction) => values[Math.round((values.length - 1) * fraction)];
  const centerX = (quantile(xs, 0.05) + quantile(xs, 0.95)) * 0.5;
  const centerZ = (quantile(zs, 0.05) + quantile(zs, 0.95)) * 0.5;
  const radiusX = Math.max(1, quantile(xs, 0.95) - centerX);
  const radiusZ = Math.max(1, quantile(zs, 0.95) - centerZ);
  const base = woodTop - 0.58;

  // One continuous asymmetric crest. Its underside stays near the existing branch tips.
  for (const piece of pieces) {
    const nx = (piece.x - centerX) / radiusX, nz = (piece.z - centerZ) / radiusZ;
    const above = piece.y - base;
    const crest = Math.exp(-((nx + 0.28) ** 2 * 2.1 + (nz - 0.09) ** 2 * 1.55));
    const ridge = 0.52 * crest * clamp(above / 1.25, 0, 1);
    const drop = above > 0 ? above * (0.18 + 0.16 * (1 - crest) + 0.08 * clamp(nx, -1, 1)) : above * 0.19;
    translate(piece, position, (piece.x - centerX) * 0.045, ridge - drop, 0);
  }
}

function crownClusters(pieces, position, wood, woodTop) {
  const distance = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 * 1.65 + (a.z - b.z) ** 2;
  const mean = { x: 0, y: 0, z: 0 };
  for (const p of pieces) {
    mean.x += p.x / pieces.length;
    mean.y += p.y / pieces.length;
    mean.z += p.z / pieces.length;
  }
  const reach = Math.max(...pieces.map((p) => Math.hypot(p.x - mean.x, p.z - mean.z)));
  const count = Math.min(pieces.length, clamp(Math.round(2 + reach * 0.77), 3, 9));
  const centers = [mean];
  while (centers.length < count) {
    let best = pieces[0], farthest = 0;
    for (const p of pieces) {
      const closest = Math.min(...centers.map((center) => distance(p, center)));
      if (closest > farthest) {
        best = p;
        farthest = closest;
      }
    }
    if (!farthest) break;
    centers.push({ x: best.x, y: best.y, z: best.z });
  }

  const groups = centers.map(() => []);
  for (let pass = 0; pass < 6; pass++) {
    for (const group of groups) group.length = 0;
    for (const piece of pieces) {
      let nearest = 0;
      for (let i = 1; i < centers.length; i++) {
        if (distance(piece, centers[i]) < distance(piece, centers[nearest])) nearest = i;
      }
      groups[nearest].push(piece);
    }
    for (let i = 0; i < centers.length; i++) {
      const group = groups[i];
      if (!group.length) continue;
      centers[i] = group.reduce((center, p) => {
        center.x += p.x / group.length;
        center.y += p.y / group.length;
        center.z += p.z / group.length;
        return center;
      }, { x: 0, y: 0, z: 0 });
    }
  }

  const limbs = wood.filter((point) => point.y > woodTop * 0.55);
  for (let i = 0; i < centers.length; i++) {
    const center = centers[i];
    let branch = center, closest = Infinity;
    for (const point of limbs) {
      const d = distance(center, point);
      if (d < closest) {
        branch = point;
        closest = d;
      }
    }
    // Draw the measured clusters slightly together around actual branches to open the gaps.
    // Limit each displacement so smaller branch ends remain covered.
    for (const piece of groups[i]) {
      const dx = clamp((center.x - piece.x) * 0.22 + (branch.x - center.x) * 0.17, -0.50, 0.50);
      const dy = clamp((center.y - piece.y) * 0.19 + (branch.y + 0.24 - center.y) * 0.21, -0.40, 0.40);
      const dz = clamp((center.z - piece.z) * 0.22 + (branch.z - center.z) * 0.17, -0.50, 0.50);
      translate(piece, position, dx, dy, dz);
    }
  }
}

// Pass an owned geometry. Only referenced leaf positions are mutated.
export function shapePaintedCanopy(geometry, species) {
  if (species !== 'acacia' && species !== 'baobab') return geometry;
  const position = geometry.getAttribute('position'), info = geometry.getAttribute('aInfo');
  const index = geometry.getIndex();
  if (!position || !info || !index) return geometry;

  const pieces = foliagePieces(position, info, index.array);
  if (!pieces.length) return geometry;

  const wood = [];
  let woodTop = -Infinity;
  for (const vertex of new Set(index.array)) {
    if (info.getX(vertex) < 1.5) continue;
    const y = position.getY(vertex);
    woodTop = Math.max(woodTop, y);
    if (species === 'baobab') wood.push({ x: position.getX(vertex), y, z: position.getZ(vertex) });
  }
  if (!Number.isFinite(woodTop)) return geometry;
  if (species === 'acacia') umbrella(pieces, position, woodTop);
  else crownClusters(pieces, position, wood, woodTop);
  position.needsUpdate = true;
  // Unreferenced vertices may remain after thinning. Conservative bounds keep
  // the wind-swept outline visible at the edge of the camera.
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

const PALETTES = {
  acacia: ['#2a292c', '#42451e', '#5c5e1b', '#80801c', '#988b29'],
  baobab: ['#353423', '#554d22', '#7a651e', '#9e7b26', '#bc942d'],
};

const installedMaterials = new WeakSet();
const COLORSPACE = '#include <colorspace_fragment>';

function linearColor(hex) {
  const channels = hex.slice(1).match(/../g).map((channel) => {
    const srgb = parseInt(channel, 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 'vec3(' + channels.map((channel) => channel.toFixed(5)).join(', ') + ')';
}

/**
 * Layer a painted foliage palette over a sandbox species' existing material.
 * Call after its regular paint and bark hooks. A zero strength keeps its regular color.
 */
export function installPaintedCanopyMaterial(material, { species, strength }) {
  if (installedMaterials.has(material)) return;
  const palette = PALETTES[species];
  if (!palette) throw new Error('Unknown painted canopy species: ' + species);
  installedMaterials.add(material);

  const [belly, shade, olive, lit, highlight] = palette.map(linearColor);
  const acacia = species === 'acacia';
  const patchFrequency = acacia ? '0.082' : '0.121';
  const shapeLight = acacia ? '0.49 * canopyHeight + 0.14 * canopyUp' : '0.36 * canopyHeight + 0.28 * canopyUp';

  const previous = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.uPaintedCanopyTrial = strength;
    shader.fragmentShader = 'uniform float uPaintedCanopyTrial;\n' + shader.fragmentShader.replace(COLORSPACE, `
      if (uPaintedCanopyTrial > 0.0 && vInfo.x < 1.5) {
        // The paint follows the connected canopy, rather than the UV of each card.
        vec2 canopyPlane = vec2(dot(vWorldPos.xz, vec2(0.87, 0.50)),
                               dot(vWorldPos.xz, vec2(-0.50, 0.87)));
        float canopyMass = texture2D(uNoiseMap,
            canopyPlane * ${patchFrequency} + vec2(vLocalY * 0.043, 0.33)).r;
        float canopyStroke = texture2D(uNoiseMap,
            canopyPlane * vec2(0.14, 0.37) + vec2(0.47, vLocalY * 0.108)).r;
        float fillBrush = 0.0;
        if (vInfo.x > 1.125) {
          float pigment = texture2D(uNoiseMap, canopyPlane * vec2(0.84, 1.39) + vLocalY * 0.12).r;
          fillBrush = 0.13 * (smoothstep(0.33, 0.69, pigment) - 0.5);
        }
        float canopyPaint = 0.57 * (canopyMass - 0.5) + 0.26 * (canopyStroke - 0.5) + fillBrush;
        float canopyHeight = clamp((vInfo.y - 0.42) / 0.68, 0.0, 1.0);
        float canopyUp = smoothstep(-0.75, 0.75, puffyDir.y);
        float canopySun = smoothstep(-0.4, 0.82, lightAlignment);
        float canopyTone = 0.08 + ${shapeLight} + 0.12 * canopySun + canopyPaint;
        vec3 paintedLeaves = mix(${belly}, ${shade}, smoothstep(0.23, 0.38, canopyTone));
        paintedLeaves = mix(paintedLeaves, ${olive}, smoothstep(0.37, 0.51, canopyTone));
        paintedLeaves = mix(paintedLeaves, ${lit}, smoothstep(0.53, 0.68, canopyTone));
        paintedLeaves = mix(paintedLeaves, ${highlight}, smoothstep(0.69, 0.85, canopyTone));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, paintedLeaves, uPaintedCanopyTrial);
      }
      ${COLORSPACE}`);
  };
  const previousKey = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => previousKey() + '-painted-canopy-trial-' + species;
  material.needsUpdate = true;
}

const ROOF_SEGMENTS = 24;
const BUSH_ROOF_SEGMENTS = 16;
// One center triangle and two triangles between the rings per sector.
export const BUSH_FILL_TRIANGLES = 3 * BUSH_ROOF_SEGMENTS;
const ROOF_RINGS = [0.25, 0.50, 0.75, 1];
const TAU = Math.PI * 2;

function pickPercentile(values, fraction) {
  values.sort((a, b) => a - b);
  return values[Math.round((values.length - 1) * fraction)];
}

function insetFootprint(cards, centerX, centerZ, radiusX, radiusZ, { moreCoverage = false, amount = 1, count = moreCoverage ? 32 : ROOF_SEGMENTS } = {}) {
  const sectors = Array.from({ length: count }, () => []);
  for (const card of cards) {
    card.nx = (card.x - centerX) / radiusX;
    card.nz = (card.z - centerZ) / radiusZ;
    const angle = (Math.atan2(card.nz, card.nx) + TAU) % TAU;
    const sector = Math.round(angle / TAU * count) % count;
    sectors[sector].push(Math.hypot(card.nx, card.nz));
  }
  return sectors.map((_, sector) => {
    const nearby = [-1, 0, 1].flatMap(offset => sectors[(sector + count + offset) % count]);
    // Keep the painted patch inside the leafy outline, including shallower lobes.
    if (moreCoverage) {
      const local = sectors[sector];
      const surrounding = nearby.length ? pickPercentile(nearby, 0.91) : 0.70;
      // Follow each shoulder in its own sector, with a little smoothing from its neighbors.
      // Pooling the extremes would span the notches between adjacent lobes.
      const extent = local.length >= 6
        ? Math.min(surrounding * 1.12, 0.90 * pickPercentile(local, 0.92) + 0.10 * surrounding)
        : surrounding * 0.79;
      return Math.min(1.14, extent * 0.99, extent * 0.95 * amount);
    }
    const extent = nearby.length ? pickPercentile(nearby, 0.88) : 0.78;
    return Math.min(0.94, extent * 0.78 * amount);
  });
}

function roofSample(cards, nx, nz, drop, isRim, raisedRing = null) {
  const nearby = cards.filter(card => (card.nx - nx) ** 2 + (card.nz - nz) ** 2 < 0.065);
  const local = nearby.length >= 8 ? nearby : [...cards].sort((a, b) =>
    (a.nx - nx) ** 2 + (a.nz - nz) ** 2 - (b.nx - nx) ** 2 - (b.nz - nz) ** 2).slice(0, 16);
  const heights = local.map(card => card.y);
  // The raised interior sits among the upper cards while its shoulder tapers
  // down into the leafy rim. Soft crowns and baobab pads keep the lower fit.
  const shoulder = raisedRing === null ? 0 : clamp((raisedRing - 0.57) / 0.43, 0, 1);
  const toneRank = raisedRing === null ? 0.66 : 0.77 - 0.13 * shoulder;
  const heightRank = raisedRing === null ? 0.63 : 0.79 - 0.32 * shoulder ** 1.4;
  const inset = raisedRing === null ? (isRim ? 1.45 : 1) : 0.4 + 0.95 * shoulder;
  const tone = pickPercentile(local.map(card => card.tone), toneRank);
  const variation = pickPercentile(local.map(card => card.variation), 0.50);
  const y = pickPercentile(heights, heightRank) - drop * inset;
  return { y, tone, variation };
}

function appendRoof(THREE, geometry, roof, roofIndices) {
  const newVertices = roof.getAttribute('position').count;
  const prevIndex = geometry.getIndex().array;
  const offset = geometry.getAttribute('position').count;
  const IndexType = offset + newVertices > 65535 ? Uint32Array : prevIndex.constructor;
  const indices = new IndexType(prevIndex.length + roofIndices.length);
  indices.set(prevIndex);
  indices.set(roofIndices.map(index => offset + index), prevIndex.length);

  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const values = new attr.array.constructor((offset + newVertices) * attr.itemSize);
    values.set(attr.array);
    const roofAttribute = roof.getAttribute(name);
    if (roofAttribute) {
      values.set(roofAttribute.array, attr.array.length);
    } else {
      // Current tree shaders use position, normal, uv and aInfo. Preserve any
      // auxiliary attributes and give their new vertices the usual zero value.
      values.fill(0, attr.array.length);
    }
    const result = new THREE.BufferAttribute(values, attr.itemSize, attr.normalized);
    result.name = attr.name;
    result.setUsage(attr.usage);
    result.gpuType = attr.gpuType;
    geometry.setAttribute(name, result);
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// The existing leaf cards draw the silhouette and underside of the filled crown.
export function addSoftCanopyFill(THREE, geometry, { moreCoverage = false, amount = 1, compact = false, foliage = geometry } = {}) {
  const coverage = clamp(amount, 0, 1.5);
  if (!(coverage > 0)) return geometry;
  const position = foliage.getAttribute('position');
  const info = foliage.getAttribute('aInfo');
  const indices = foliage.getIndex();
  if (!position || !info || !indices) return geometry;

  const cards = [];
  for (const vertex of new Set(indices.array)) {
    if (info.getX(vertex) >= 0.5) continue;
    cards.push({
      x: position.getX(vertex), y: position.getY(vertex), z: position.getZ(vertex),
      tone: info.getY(vertex), variation: info.getZ(vertex),
    });
  }
  if (cards.length < 36) return geometry;

  const xs = cards.map(card => card.x);
  const zs = cards.map(card => card.z);
  const left = pickPercentile(xs, 0.04), right = pickPercentile(xs, 0.96);
  const back = pickPercentile(zs, 0.04), front = pickPercentile(zs, 0.96);
  const centerX = (left + right) / 2, centerZ = (back + front) / 2;
  const radiusX = (right - left) / 2, radiusZ = (front - back) / 2;
  if (Math.min(radiusX, radiusZ) < 0.1) return geometry;

  const footprint = insetFootprint(cards, centerX, centerZ, radiusX, radiusZ,
    { moreCoverage, amount: coverage, count: compact ? BUSH_ROOF_SEGMENTS : undefined });
  const segments = footprint.length;
  const rings = compact ? [0.55, 1] : moreCoverage ? [0.38, 0.76, 1] : ROOF_RINGS;
  const drop = Math.min(radiusX, radiusZ) * 0.055;
  const roofPositions = [];
  const roofInfo = [];
  const roofUv = [];
  function addVertex(nx, nz, ring) {
    const sample = roofSample(cards, nx, nz, drop, ring === 1, moreCoverage ? ring : null);
    const y = sample.y - (compact ? drop * (0.55 + 0.3 * ring) : 0);
    roofPositions.push(centerX + nx * radiusX, y, centerZ + nz * radiusZ);
    roofInfo.push(moreCoverage ? 1.25 : 1, sample.tone, sample.variation);
    if (moreCoverage) roofUv.push(0.5 + nx * 0.29 + nz * 0.19, ring);
    else roofUv.push(nx * 0.4 + 0.5, nz * 0.4 + 0.5);
  }
  addVertex(0, 0, 0);
  for (const ring of rings) {
    for (let i = 0; i < segments; i++) {
      const angle = i / segments * TAU;
      const radius = ring * footprint[i];
      addVertex(Math.cos(angle) * radius, Math.sin(angle) * radius, ring);
    }
  }

  const roofIndices = [];
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    roofIndices.push(0, 1 + next, 1 + i);
    for (let ring = 0; ring < rings.length - 1; ring++) {
      const a = 1 + ring * segments, b = a + segments;
      roofIndices.push(a + i, a + next, b + i, a + next, b + next, b + i);
    }
  }

  if (moreCoverage && !compact) {
    appendAcaciaEdgePads({ position, info, indices },
      { centerX, centerZ, radiusX, radiusZ, footprint, coverage },
      { positions: roofPositions, info: roofInfo, uv: roofUv, indices: roofIndices });
  }

  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
  roof.setAttribute('uv', new THREE.Float32BufferAttribute(roofUv, 2));
  roof.setAttribute('aInfo', new THREE.Float32BufferAttribute(roofInfo, 3));
  roof.setIndex(roofIndices);
  roof.computeVertexNormals();
  return appendRoof(THREE, geometry, roof, roofIndices);
}

const SOFT_CANOPY_PALETTES = {
  acacia: ['#41462b', '#6b733d', '#929950', '#aaa767'],
  baobab: ['#4b4531', '#756b40', '#988650', '#af9a62'],
};

const softenedCanopyMaterials = new WeakSet();
const PAINTED_CANOPY_OUTPUT = 'gl_FragColor.rgb = mix(gl_FragColor.rgb, paintedLeaves, uPaintedCanopyTrial);';

export function softenPaintedCanopyMaterial(material, species) {
  if (softenedCanopyMaterials.has(material)) return;
  const palette = SOFT_CANOPY_PALETTES[species];
  if (!palette) throw new Error('Unknown soft canopy species: ' + species);

  const [shade, middle, light, sun] = palette.map(linearColor);
  const compile = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace('texture2D(uLeafMap, vAlphaMapUv)', 'texture2D(uLeafMap, vAlphaMapUv, 0.30)')
      .replace(PAINTED_CANOPY_OUTPUT, `
        float softCanopyTone = 0.16 + 0.47 * canopyHeight + 0.15 * canopyUp
          + 0.10 * canopySun + 0.32 * (canopyMass - 0.5) + 0.11 * (canopyStroke - 0.5) + 0.70 * fillBrush;
        vec3 softCanopyPaint = mix(${shade}, ${middle}, smoothstep(0.10, 0.61, softCanopyTone));
        softCanopyPaint = mix(softCanopyPaint, ${light}, smoothstep(0.46, 0.87, softCanopyTone));
        softCanopyPaint = mix(softCanopyPaint, ${sun}, smoothstep(0.68, 0.99, softCanopyTone));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, softCanopyPaint, uPaintedCanopyTrial);
      `);

  };
  material.customProgramCacheKey = () => previousKey() + '-soft-canopy-' + species;
  material.needsUpdate = true;
  softenedCanopyMaterials.add(material);
}

const BAOBAB_PAD_LIMIT = 7;
const BAOBAB_PAD_SIDES = 8;
const BAOBAB_PAD_INSET = 0.88;

function canopyPadCandidates(pieces, radius, seeds = pieces) {
  const radiusSquared = radius * radius;
  return seeds.map(seed => {
    const neighbors = [];
    let density = 0;
    for (const piece of pieces) {
      const dx = piece.x - seed.x, dy = piece.y - seed.y, dz = piece.z - seed.z;
      const distance = dx * dx + dz * dz + dy * dy * 1.6;
      if (distance > radiusSquared) continue;
      neighbors.push(piece);
      density += 1 - distance / radiusSquared;
    }
    return { seed, neighbors, density };
  }).sort((a, b) => b.density - a.density || b.seed.y - a.seed.y);
}

// A baobab has separate leaf clumps. Fill their interiors with small roofs
// instead of putting an umbrella over the branch gaps.
export function addBaobabCanopyFill(THREE, geometry, amount = 1) {
  const position = geometry.getAttribute('position');
  const info = geometry.getAttribute('aInfo');
  const index = geometry.getIndex();
  if (!position || !info || !index) return geometry;
  const pieces = foliagePieces(position, info, index.array)
    .filter(piece => info.getX(piece.vertices[0]) < 0.5);
  if (pieces.length < 10) return geometry;

  const xs = pieces.map(piece => piece.x), zs = pieces.map(piece => piece.z);
  const width = pickPercentile(xs, 0.94) - pickPercentile(xs, 0.06);
  const depth = pickPercentile(zs, 0.94) - pickPercentile(zs, 0.06);
  const radius = Math.sqrt(width * depth) * 0.19;
  if (radius < 0.13) return geometry;

  const candidates = canopyPadCandidates(pieces, radius);
  const padSpacingSquared = (radius * 2 * 0.94 * BAOBAB_PAD_INSET * 1.025) ** 2;
  const seeds = [], roofPositions = [], roofInfo = [], roofUv = [], roofIndices = [], surface = [];
  for (const { seed, neighbors } of candidates) {
    if (seeds.length === BAOBAB_PAD_LIMIT) break;
    if (neighbors.length < 10 || seeds.some(other =>
      (seed.x - other.x) ** 2 + (seed.z - other.z) ** 2 < padSpacingSquared
    )) continue;
    seeds.push(seed);

    const cards = neighbors.flatMap(piece => piece.vertices.map(vertex => ({
      x: position.getX(vertex), y: position.getY(vertex), z: position.getZ(vertex),
      tone: info.getY(vertex), variation: info.getZ(vertex),
    })));
    const footprint = insetFootprint(cards, seed.x, seed.z, radius, radius);
    const start = surface.length;
    const drop = radius * 0.08;
    function addPadVertex(nx, nz, ring) {
      const sample = roofSample(cards, nx, nz, drop, ring === 1, ring);
      surface.push(sample);
      roofPositions.push(seed.x + nx * radius, sample.y, seed.z + nz * radius);
      roofInfo.push(1.25, sample.tone, sample.variation);
      roofUv.push(0.5 + nx * 0.37 + nz * 0.21, ring);
    }
    addPadVertex(0, 0, 0);
    for (const ring of [0.5, 1]) {
      for (let side = 0; side < BAOBAB_PAD_SIDES; side++) {
        const angle = side / BAOBAB_PAD_SIDES * TAU;
        const sector = Math.round(side / BAOBAB_PAD_SIDES * footprint.length);
        const inset = ring * Math.min(0.94, footprint[sector] * amount) * BAOBAB_PAD_INSET;
        addPadVertex(Math.cos(angle) * inset, Math.sin(angle) * inset, ring);
      }
    }
    const inner = start + 1, outer = inner + BAOBAB_PAD_SIDES;
    for (let side = 0; side < BAOBAB_PAD_SIDES; side++) {
      const next = (side + 1) % BAOBAB_PAD_SIDES;
      roofIndices.push(start, inner + next, inner + side,
        inner + side, inner + next, outer + side,
        inner + next, outer + next, outer + side);
    }
  }
  if (!surface.length) return geometry;

  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
  roof.setAttribute('uv', new THREE.Float32BufferAttribute(roofUv, 2));
  roof.setAttribute('aInfo', new THREE.Float32BufferAttribute(roofInfo, 3));
  roof.setIndex(roofIndices);
  roof.computeVertexNormals();
  return appendRoof(THREE, geometry, roof, roofIndices);
}

const paintedBaobabMaterials = new WeakSet();

// Only the sandbox's Painted and Soft baobab materials get this finish.
export function installPaintedBaobabBark(material) {
  if (paintedBaobabMaterials.has(material)) return;
  paintedBaobabMaterials.add(material);

  const [deep, shade, russet, clay, ochre] = [
    '#372a24', '#574236', '#765240', '#9d6e50', '#bc906b',
  ].map(linearColor);
  const compile = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);

  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(COLORSPACE, `
      if (vInfo.x > 1.5) {
        // Short, overlapping brush marks, projected without the trunk's UV seams.
        vec3 barkPos = vWorldPos;
        vec3 barkWeights = abs(puffyDir);
        barkWeights *= barkWeights;
        float barkWarp = texture2D(uNoiseMap, vec2(barkPos.x - barkPos.z, barkPos.y) * 0.34).r - 0.5;
        vec2 barkFront = vec2(barkPos.x * 0.74 + barkPos.y * 0.18, barkPos.y * 0.36);
        vec2 barkSide = vec2(barkPos.z * 0.71 - barkPos.y * 0.14, barkPos.y * 0.39) + vec2(0.31, 0.67);
        vec2 barkTop = barkPos.xz * vec2(0.64, 0.59) + vec2(0.17, 0.36);
        vec2 warp = vec2(barkWarp * 0.15, -barkWarp * 0.09);
        barkFront += warp;
        barkSide -= warp;
        barkTop += warp;
        float barkBrush = dot(vec3(
          texture2D(uNoiseMap, barkSide).r,
          texture2D(uNoiseMap, barkTop).r,
          texture2D(uNoiseMap, barkFront).r
        ), barkWeights);
        float barkDabs = dot(vec3(
          texture2D(uNoiseMap, barkSide * vec2(2.1, 1.23) + vec2(0.36, 0.13)).r,
          texture2D(uNoiseMap, barkTop * 1.8 + vec2(0.51, 0.27)).r,
          texture2D(uNoiseMap, barkFront * vec2(2.1, 1.23) + vec2(0.12, 0.49)).r
        ), barkWeights);
        // Let broad, soft form lighting lead at the forks. Reduce the contrast
        // of direct shadows so joined limbs blend into the trunk.
        vec3 barkLuma = vec3(0.2126, 0.7152, 0.0722);
        float barkDirect = dot(reflectedLight.directDiffuse, barkLuma) /
          max(dot(diffuseColor.rgb, barkLuma), 0.016);
        float barkSun = smoothstep(-0.83, 0.87, lightAlignment);
        float barkShade = smoothstep(0.07, 0.58, barkDirect);
        float barkRoot = smoothstep(0.03, 1.90, vLocalY);
        float barkTone = 0.24 + 0.48 * barkSun + 0.08 * barkShade - 0.14 * (1.0 - barkRoot);
        barkTone += 0.16 * (smoothstep(0.31, 0.68, barkBrush) - 0.47);
        float barkNear = 1.0 - smoothstep(14.0, 58.0, camDist);
        float palePaint = smoothstep(0.53, 0.70, barkDabs) * smoothstep(0.37, 0.68, barkBrush);
        float darkPaint = (1.0 - smoothstep(0.25, 0.43, barkDabs)) * (1.0 - smoothstep(0.35, 0.64, barkBrush));
        barkTone += barkNear * (palePaint * 0.14 - darkPaint * 0.10);
        vec3 baobabPaint = mix(${deep}, ${shade}, smoothstep(0.03, 0.34, barkTone));
        baobabPaint = mix(baobabPaint, ${russet}, smoothstep(0.26, 0.54, barkTone));
        baobabPaint = mix(baobabPaint, ${clay}, smoothstep(0.49, 0.76, barkTone));
        baobabPaint = mix(baobabPaint, ${ochre}, smoothstep(0.73, 0.98, barkTone));
        gl_FragColor.rgb = baobabPaint;
      }
      ${COLORSPACE}`);
  };
  material.customProgramCacheKey = () => previousKey() + '-baobab-painted-bark-v2';
  material.needsUpdate = true;
}

const canopyFillEdgeCode = `
  if (vInfo.x > 1.125 && vInfo.x < 1.375 && vAlphaMapUv.y > 0.86) {
    float rimPigment = texture2D(uNoiseMap, vAlphaMapUv * vec2(18.0, 11.0)).r;
    if (vAlphaMapUv.y > mix(0.88, 0.99, rimPigment)) discard;
  }
`;

// Break up the last strip of the solid fill in both the visible mesh and its shadow.
export function installCanopyFillEdge(material, { bush = false } = {}) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    const pigment = bush ? `
      if (vInfo.x > 1.125 && vInfo.x < 1.375) {
        vec2 brushPlane = vWorldPos.xz + vLocalY * vec2(0.31, 0.56);
        float pigment = texture2D(uNoiseMap, brushPlane * vec2(1.03, 1.51)).r;
        float grain = texture2D(uNoiseMap, brushPlane * 3.0).r;
        gl_FragColor.rgb *= mix(0.76, 1.10, smoothstep(0.28, 0.74, pigment * 0.78 + grain * 0.22));
      }
    ` : '';
    shader.fragmentShader = shader.fragmentShader.replace(COLORSPACE, canopyFillEdgeCode + pigment + COLORSPACE);
  };
  material.customProgramCacheKey = () => key() + (bush ? '-canopy-fill-rim-bush' : '-canopy-fill-rim');

  const originalDepth = material.userData.fluffyDepth;
  if (!originalDepth) return;
  const depth = originalDepth.clone();
  depth.onBeforeCompile = function (shader, renderer) {
    originalDepth.onBeforeCompile.call(this, shader, renderer);
    shader.fragmentShader = 'uniform sampler2D uNoiseMap;\n' +
      shader.fragmentShader.replace('#include <alphatest_fragment>', canopyFillEdgeCode + '#include <alphatest_fragment>');
  };
  depth.customProgramCacheKey = () => originalDepth.customProgramCacheKey() + '-canopy-fill-rim';
  material.userData.fluffyDepth = depth;
}

// Put small patches inside dense lobes beyond the main fill's rim. Each patch
// has its own footprint, so the spaces between lobes stay open.
function appendAcaciaEdgePads(attributes, outline, roof) {
  const { position, info, indices } = attributes;
  const { centerX, centerZ, radiusX, radiusZ, footprint, coverage } = outline;
  const radius = Math.min(radiusX, radiusZ) * 0.24 * Math.min(1, coverage);
  const sides = 8;
  const maxPads = 6;
  if (radius < 0.3) return;

  function beyondMainFill(x, z) {
    const nx = (x - centerX) / radiusX, nz = (z - centerZ) / radiusZ;
    const at = (Math.atan2(nz, nx) / TAU + 1) * footprint.length;
    const slot = Math.floor(at);
    const a = footprint[slot % footprint.length];
    const b = footprint[(slot + 1) % footprint.length];
    return Math.hypot(nx, nz) > (a + (b - a) * (at - slot)) * 0.94;
  }

  const pieces = foliagePieces(position, info, indices.array)
    .filter(piece => info.getX(piece.vertices[0]) < 0.5);
  const seeds = pieces.filter(piece => beyondMainFill(piece.x, piece.z));
  const candidates = canopyPadCandidates(pieces, radius, seeds)
    .filter(candidate => candidate.neighbors.length >= 9);
  const selected = [];
  for (const { seed, neighbors } of candidates) {
    if (selected.length === maxPads) break;
    if (selected.some(other => Math.hypot(seed.x - other.x, seed.z - other.z) < radius * 1.52)) continue;
    if (neighbors.filter(leaf => beyondMainFill(leaf.x, leaf.z)).length < 5) continue;
    selected.push(seed);
    const cards = neighbors.flatMap(piece => piece.vertices.map(vertex => ({
      x: position.getX(vertex), y: position.getY(vertex), z: position.getZ(vertex),
      tone: info.getY(vertex), variation: info.getZ(vertex),
    })));
    const padOutline = insetFootprint(cards, seed.x, seed.z, radius, radius);
    const start = roof.positions.length / 3;
    const drop = radius * 0.14;
    function addPoint(nx, nz, radialFraction) {
      const sample = roofSample(cards, nx, nz, drop, radialFraction === 1, radialFraction);
      roof.positions.push(seed.x + nx * radius, sample.y, seed.z + nz * radius);
      roof.info.push(1.25, sample.tone, sample.variation);
      roof.uv.push(0.5 + nx * 0.37 + nz * 0.21, radialFraction);
    }
    addPoint(0, 0, 0);
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * TAU;
      const extent = padOutline[side * padOutline.length / sides] * 0.96;
      addPoint(Math.cos(angle) * extent, Math.sin(angle) * extent, 1);
      roof.indices.push(start, start + 1 + (side + 1) % sides, start + 1 + side);
    }
  }
}

// Shape whole cards around a high shoulder and a low, wind-swept wing.
// The lower cards move less so the original branch tips stay covered.
export function shapeWindSweptAcacia(geometry) {
  const position = geometry.getAttribute('position');
  const info = geometry.getAttribute('aInfo');
  const index = geometry.getIndex();
  const pieces = foliagePieces(position, info, index.array);
  if (!pieces.length) return;

  const xs = pieces.map(piece => piece.x), zs = pieces.map(piece => piece.z);
  const left = pickPercentile(xs, 0.05), right = pickPercentile(xs, 0.95);
  const back = pickPercentile(zs, 0.05), front = pickPercentile(zs, 0.95);
  const centerX = (left + right) * 0.5, centerZ = (back + front) * 0.5;
  const rx = Math.max(1, (right - left) * 0.5), rz = Math.max(1, (front - back) * 0.5);
  let woodTop = 0;
  for (const v of new Set(index.array)) {
    if (info.getX(v) >= 1.5) woodTop = Math.max(woodTop, position.getY(v));
  }

  const ramp = (from, to, n) => {
    const t = clamp((n - from) / (to - from), 0, 1);
    return t * t * (3 - 2 * t);
  };
  for (const piece of pieces) {
    const x = (piece.x - centerX) / rx, z = (piece.z - centerZ) / rz;
    const above = piece.y - (woodTop - 0.55);
    const upper = ramp(0.08, 1.45, above);
    const wing = ramp(-0.30, 1.08, x);
    const shoulder = Math.exp(-(((x + 0.61) / 0.42) ** 2 + ((z + 0.06) / 0.80) ** 2));
    const saddle = Math.exp(-(((x + 0.05) / 0.31) ** 2 + ((z - 0.03) / 0.74) ** 2));
    const drag = 0.42 + 0.58 * upper;
    const dx = rx * drag * (0.36 * wing + 0.10 * Math.max(0, -x) + 0.025);
    const branchClearance = 0.44 * (1 - upper) * Math.exp(-((x / 0.58) ** 2));
    const dy = branchClearance + Math.max(0, above) * (-0.44 + 0.14 * shoulder - 0.14 * wing)
      + upper * (1.55 * shoulder - 0.56 * saddle - 0.52 * wing);
    const dz = rz * drag * (-0.24 * z + 0.21 * wing - 0.07 * shoulder);
    translate(piece, position, dx, dy, dz);
  }
  position.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}
