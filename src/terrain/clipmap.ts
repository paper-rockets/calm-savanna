import * as THREE from 'three';
import { ITerrainWorld } from '../types';

export interface ClipmapConfig {
  world: ITerrainWorld;
  levels?: number; // Default 7 (levels 0 to 6)
  gridSize?: number; // Vertices per ring dimension, default 64
  baseSpacing?: number; // Level 0 vertex spacing in meters, default 4.0m
  material?: THREE.Material;
  // Extra per-point ground data (valley-clone: the sandbox's ground paint). fill() writes `stride` numbers per
  // point into out, in the order of attrs; an attr named 'color' goes into the colour attribute.
  extra?: { attrs: [string, number][]; stride: number; fill: (x: number, z: number, h: number, out: Float32Array, slope: number) => void;
    // true: blend each ring's paint into the coarser ring's across the border band, like the heights (Savanna 2)
    blendParent?: () => boolean };
  receiveShadow?: boolean;
  polygonOffsetFactor?: number; // Slope-based depth offset per level of overlap.
}

/**
 * Creates static index buffer for Level 0 central square grid.
 * Overlaps seamlessly with outer rings; no skirts needed.
 */
function createCenterGridGeometry(gridSize: number, spacing: number): THREE.BufferGeometry {
  const N = gridSize;
  const totalVerts = (N + 1) * (N + 1);

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);

  const numSurfaceTris = N * N * 2;
  const indices = new Uint16Array(numSurfaceTris * 3);

  let ptr = 0;
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const i0 = iz * (N + 1) + ix;
      const i1 = i0 + 1;
      const i2 = (iz + 1) * (N + 1) + ix;
      const i3 = i2 + 1;

      indices[ptr++] = i0;
      indices[ptr++] = i2;
      indices[ptr++] = i1;

      indices[ptr++] = i1;
      indices[ptr++] = i2;
      indices[ptr++] = i3;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

/**
 * Creates a hollow square ring BufferGeometry with an overlapping inner boundary.
 * The hole is smaller than the inner level's extent by 2 outer quads (4 inner quads),
 * guaranteeing a continuous 12m-384m overlap under any camera movement.
 * Zero seams, zero gaps, zero popping.
 */
function createRingGeometry(gridSize: number): THREE.BufferGeometry {
  const N = gridSize;
  // Overlap by 2 quads ensures zero gaps under relative LOD shifts
  const holeMin = Math.floor(N / 4) + 1; // 17 for N=64
  const holeMax = Math.floor((3 * N) / 4) - 1; // 47 for N=64

  // Surface vertices: grid excluding strictly interior hole vertices
  const isHole = (ix: number, iz: number) => {
    return ix > holeMin && ix < holeMax && iz > holeMin && iz < holeMax;
  };

  const isHoleQuad = (ix: number, iz: number) => {
    return ix >= holeMin && ix < holeMax && iz >= holeMin && iz < holeMax;
  };

  // We assign a vertex index to every non-hole vertex
  const gridMap: number[][] = [];
  let vertCount = 0;

  for (let iz = 0; iz <= N; iz++) {
    gridMap[iz] = [];
    for (let ix = 0; ix <= N; ix++) {
      if (!isHole(ix, iz)) {
        gridMap[iz][ix] = vertCount++;
      } else {
        gridMap[iz][ix] = -1;
      }
    }
  }

  // Quads
  const indexList: number[] = [];
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      if (isHoleQuad(ix, iz)) continue;

      const i0 = gridMap[iz][ix];
      const i1 = gridMap[iz][ix + 1];
      const i2 = gridMap[iz + 1][ix];
      const i3 = gridMap[iz + 1][ix + 1];

      if (i0 !== -1 && i1 !== -1 && i2 !== -1 && i3 !== -1) {
        indexList.push(i0, i2, i1);
        indexList.push(i1, i2, i3);
      }
    }
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const indices = new Uint16Array(indexList);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.userData = { gridMap, vertCount, gridSize: N };
  return geo;
}

/**
 * Shading normals come from ONE world-space scale on every ring (NORMAL_EPS metres), so the
 * shading is the same function of position at every level of detail and cannot change at ring borders.
 */
const NORMAL_EPS = 32;
const NORMAL_PAD = 10; // cache border in cells: 32 m / 4 m = 8, plus the extra border row of the shading texture

export interface ClipmapLevel {
  level: number;
  spacing: number;
  extent: number;
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  lastSnapX: number;
  lastSnapZ: number;
}

/**
 * GPU Geometry Clipmap
 * Concentric multi-resolution rings locked to camera position.
 * Fixed triangle count (< 50k), fixed draw calls (<= 7), locks 120 FPS.
 */
export class GeometryClipmap {
  public readonly group: THREE.Group;
  public world: ITerrainWorld;
  public readonly levels: ClipmapLevel[] = [];
  public readonly numLevels: number;
  private readonly polygonOffsetFactor: number;
  public readonly gridSize: number;
  public readonly baseSpacing: number;

  private material: THREE.Material;
  private extra: ClipmapConfig['extra'] | null;
  private receiveShadow: boolean;
  private extraCache = new Map<number, Float32Array>();
  private extraTmp = new Float32Array(32);
  private tempVec = new THREE.Vector3();
  private tempColor = new THREE.Color();

  constructor(config: ClipmapConfig) {
    this.world = config.world;
    this.group = new THREE.Group();
    this.group.name = 'GeometryClipmap';

    this.numLevels = config.levels ?? 7; // Levels 0 through 6
    this.polygonOffsetFactor = config.polygonOffsetFactor ?? -0.5;
    this.gridSize = config.gridSize ?? 64;
    this.baseSpacing = config.baseSpacing ?? 4.0; // Level 0: 4m vertex resolution

    this.extra = config.extra ?? null;
    this.receiveShadow = !!config.receiveShadow;
    this.material =
      config.material ??
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.05,
      });

    this.initLevels();
  }

  // Per-ring smooth shading data (normal + height per grid point, read per pixel with a smooth
  // B-spline in the terrain shader, so big coarse triangles never show straight shading creases)
  private ringTex: THREE.DataTexture[] = [];
  private ringData: Uint16Array[] = [];
  private ringInfo: { value: THREE.Vector3 }[] = [];
  private ringGrid: { value: THREE.Vector3 }[] = [];

  private initLevels(): void {
    const N = this.gridSize;
    const T = N + 3;
    for (let l = 0; l < this.numLevels; l++) {
      const data = new Uint16Array(T * T * 4);
      const tex = new THREE.DataTexture(data, T, T, THREE.RGBAFormat, THREE.HalfFloatType);
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      this.ringTex.push(tex);
      this.ringData.push(data);
      this.ringInfo.push({ value: new THREE.Vector3(0, 0, this.baseSpacing * Math.pow(2, l)) });
      this.ringGrid.push({ value: new THREE.Vector3(0, 0, N) });
    }

    // Shared hollow ring geometry template with overlapping inner margin
    const sharedRingGeo = createRingGeometry(N);

    for (let l = 0; l < this.numLevels; l++) {
      const spacing = this.baseSpacing * Math.pow(2, l);
      const extent = N * spacing;

      let geo: THREE.BufferGeometry;
      if (l === 0) {
        geo = createCenterGridGeometry(N, spacing);
      } else {
        // Clone attributes structure from shared template
        geo = sharedRingGeo.clone();
        geo.userData = sharedRingGeo.userData;
      }

      if (this.extra) {
        const count = geo.attributes.position.count;
        for (const [name, size] of this.extra.attrs) if (name !== 'color') geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
      }

      // Give inner levels priority where the terrain rings overlap. A fixed depth offset
      // is enough for coincident surfaces. Callers can disable the slope-dependent part.
      const levelMat = this.cloneMaterial(this.material);
      if ('uniforms' in this.material && 'uniforms' in levelMat) {
        (levelMat as any).uniforms = this.levelUniforms(((this.material as any).uniforms), l);
      }
      levelMat.polygonOffset = true;
      levelMat.polygonOffsetFactor = this.polygonOffsetFactor * (this.numLevels - l);
      levelMat.polygonOffsetUnits = -1.0 * (this.numLevels - l);

      const mesh = new THREE.Mesh(geo, levelMat);
      mesh.frustumCulled = false; // concentric rings stay centered on camera
      mesh.castShadow = false;
      mesh.receiveShadow = this.receiveShadow;
      mesh.renderOrder = l;
      this.group.add(mesh);

      this.levels.push({
        level: l,
        spacing,
        extent,
        mesh,
        geometry: geo,
        lastSnapX: Infinity,
        lastSnapZ: Infinity,
      });
    }
  }

  /**
   * Fast per-frame camera update.
   * Snaps rings to integer grid multiples and only updates dirty rings.
   */
  public update(camera: THREE.Camera): void {
    camera.getWorldPosition(this.tempVec);
    const camX = this.tempVec.x;
    const camZ = this.tempVec.z;

    const snaps: { x: number; z: number }[] = [];
    let anyDirty = false;

    for (let l = 0; l < this.numLevels; l++) {
      const lvl = this.levels[l];
      const s = lvl.spacing;
      const halfExtent = (this.gridSize * s) / 2;

      const snapX = Math.floor(camX / s) * s - halfExtent;
      const snapZ = Math.floor(camZ / s) * s - halfExtent;
      snaps.push({ x: snapX, z: snapZ });

      if (snapX !== lvl.lastSnapX || snapZ !== lvl.lastSnapZ) {
        anyDirty = true;
      }
    }

    if (!anyDirty) return;

    // Update rings: parent origins are needed by child levels to compute seamless geomorphing
    for (let l = this.numLevels - 1; l >= 0; l--) {
      const lvl = this.levels[l];
      const snap = snaps[l];
      const parentSnap = l < this.numLevels - 1 ? snaps[l + 1] : null;

      if (
        snap.x !== lvl.lastSnapX ||
        snap.z !== lvl.lastSnapZ ||
        (parentSnap && (parentSnap.x !== this.levels[l + 1].lastSnapX || parentSnap.z !== this.levels[l + 1].lastSnapZ))
      ) {
        this.updateLevelGeometry(
          lvl,
          snap.x,
          snap.z,
          parentSnap ? parentSnap.x : 0,
          parentSnap ? parentSnap.z : 0
        );
        lvl.lastSnapX = snap.x;
        lvl.lastSnapZ = snap.z;
      }
    }
  }

  // Clone a material but keep its shader patch and its shared userData (three's copy() turns userData into JSON,
  // which breaks materials that keep uniforms there, like the sandbox's ground)
  private cloneMaterial(m: THREE.Material): THREE.Material {
    const ud = m.userData;
    m.userData = {};
    const c = m.clone();
    m.userData = ud;
    c.userData = ud;
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    return c;
  }

  private levelUniforms(shared: Record<string, unknown>, l: number) {
    const hasParent = l < this.numLevels - 1;
    const p = hasParent ? l + 1 : l;
    return Object.assign({}, shared, {
      uRingTex: { value: this.ringTex[l] },
      uRingInfo: this.ringInfo[l],
      uRingGrid: this.ringGrid[l],
      uRingSize: { value: this.gridSize + 3 },
      uParentTex: { value: this.ringTex[p] },
      uParentInfo: this.ringInfo[p],
      uHasParent: { value: hasParent ? 1.0 : 0.0 },
      uUseRing: { value: 1.0 },
    });
  }

  private heightCaches = new Map<number, { originX: number; originZ: number; data: Float32Array; nx: Float32Array; nz: Float32Array; tmp: Float32Array; valid: boolean }>();

  private getHeightCache(lvl: ClipmapLevel) {
    let c = this.heightCaches.get(lvl.level);
    if (!c) {
      const W = this.gridSize + 1 + 2 * NORMAL_PAD;
      c = { originX: 0, originZ: 0, data: new Float32Array(W * W).fill(NaN), nx: new Float32Array(W * W).fill(NaN), nz: new Float32Array(W * W).fill(NaN), tmp: new Float32Array(W * W), valid: false };
      this.heightCaches.set(lvl.level, c);
    }
    return c;
  }

  private updateLevelGeometry(
    lvl: ClipmapLevel,
    originX: number,
    originZ: number,
    parentOriginX: number,
    parentOriginZ: number
  ): void {
    const geo = lvl.geometry;
    const N = this.gridSize;
    const s = lvl.spacing;
    const world = this.world;
    const isOutermost = lvl.level === this.numLevels - 1;

    const parentSpacing = s * 2;
    const W = N + 1 + 2 * NORMAL_PAD;

    const pos = geo.attributes.position.array as Float32Array;
    const norm = geo.attributes.normal.array as Float32Array;
    const cols = geo.attributes.color.array as Float32Array;

    // One height sample per grid point (lazy), shared by heights and normals.
    // This replaces ~70 noise evaluations per vertex with ~1.
    const cache = this.getHeightCache(lvl);
    // Scrolling: the grid moved by whole cells, so keep every sample that is still in range
    // and only compute the new strips (instead of the whole grid again).
    const shiftX = Math.round((originX - cache.originX) / s);
    const shiftZ = Math.round((originZ - cache.originZ) / s);
    if (cache.valid && Math.abs(shiftX) < W && Math.abs(shiftZ) < W) {
      if (shiftX !== 0 || shiftZ !== 0) {
        for (const arr of [cache.data, cache.nx, cache.nz]) {
          const tmp = cache.tmp;
          tmp.fill(NaN);
          for (let r = 0; r < W; r++) {
            const sr = r + shiftZ;
            if (sr < 0 || sr >= W) continue;
            for (let c = 0; c < W; c++) {
              const sc = c + shiftX;
              if (sc >= 0 && sc < W) tmp[r * W + c] = arr[sr * W + sc];
            }
          }
          arr.set(tmp);
        }
      }
    } else {
      cache.data.fill(NaN);
      cache.nx.fill(NaN);
      cache.nz.fill(NaN);
    }
    cache.originX = originX;
    cache.originZ = originZ;
    cache.valid = true;
    const fineData = cache.data;
    const fineH = (ix: number, iz: number): number => {
      const k = (iz + NORMAL_PAD) * W + (ix + NORMAL_PAD);
      let h = fineData[k];
      if (h !== h) {
        h = world.getHeightAt(originX + ix * s, originZ + iz * s);
        fineData[k] = h;
      }
      return h;
    };

    // Parent ring height cache (coarser grid, already up to date: rings are built outer to inner)
    const parentLvl = lvl.level < this.numLevels - 1 ? this.levels[lvl.level + 1] : null;
    const pc = parentLvl ? this.getHeightCache(parentLvl) : null;
    const parentH = (jx: number, jz: number): number => {
      const k = (jz + NORMAL_PAD) * W + (jx + NORMAL_PAD);
      let h = pc!.data[k];
      if (h !== h) {
        h = world.getHeightAt(parentOriginX + jx * parentSpacing, parentOriginZ + jz * parentSpacing);
        pc!.data[k] = h;
      }
      return h;
    };

    // Unit normal at a grid point of a ring: central difference over NORMAL_EPS metres
    const makeNormal = (
      sp: number,
      hfn: (ix: number, iz: number) => number,
      ox: number,
      oz: number,
      nc: { nx: Float32Array; nz: Float32Array }
    ) => {
      const k = Math.round(NORMAL_EPS / sp);
      const exact = k >= 1 && k * sp === NORMAL_EPS;
      return (ix: number, iz: number, out: THREE.Vector3 | number[]) => {
        let nx: number, nz: number;
        if (exact) {
          const hl = hfn(ix - k, iz), hr = hfn(ix + k, iz), hd = hfn(ix, iz - k), hu = hfn(ix, iz + k);
          nx = -(hr - hl) / (2 * NORMAL_EPS);
          nz = -(hu - hd) / (2 * NORMAL_EPS);
        } else {
          // coarse rings: evaluate once per grid point and remember it
          const ci = (iz + NORMAL_PAD) * W + (ix + NORMAL_PAD);
          nx = nc.nx[ci];
          if (nx !== nx) {
            const wx = ox + ix * sp, wz = oz + iz * sp;
            nx = -(world.getHeightAt(wx + NORMAL_EPS, wz) - world.getHeightAt(wx - NORMAL_EPS, wz)) / (2 * NORMAL_EPS);
            nz = -(world.getHeightAt(wx, wz + NORMAL_EPS) - world.getHeightAt(wx, wz - NORMAL_EPS)) / (2 * NORMAL_EPS);
            nc.nx[ci] = nx;
            nc.nz[ci] = nz;
          } else {
            nz = nc.nz[ci];
          }
        }
        const l = Math.hypot(nx, 1.0, nz);
        if (Array.isArray(out)) { out[0] = nx / l; out[1] = 1.0 / l; out[2] = nz / l; }
        else out.set(nx / l, 1.0 / l, nz / l);
      };
    };
    const fineNormal = makeNormal(s, fineH, originX, originZ, cache);
    const parentNormal = makeNormal(parentSpacing, parentH, parentOriginX, parentOriginZ, pc ?? cache);

    const ex = this.extra;
    const exCache = this.extraCache;
    if (ex && exCache.size > 400000) exCache.clear();
    const tempNorm = new THREE.Vector3();
    const nA = [0, 0, 0], nB = [0, 0, 0], nC = [0, 0, 0];

    // Geomorph margin width in quads along outer perimeter
    const morphMargin = 8;
    const fullMorph = 4;

    // Savanna 2 (extra.blendParent, 2026-11-21, owner: straight seams and blocks of a slightly different colour):
    // the paint is blended into the coarser ring's paint across the same border band as the heights, so two rings
    // no longer meet on a straight square edge with different colours. Other lands: unchanged.
    const blendPaint = !!(ex && parentLvl && ex.blendParent?.());
    const pGeo = blendPaint && parentLvl ? parentLvl.geometry : null, pMap: number[][] | null = pGeo ? pGeo.userData.gridMap : null;
    const pA = new Float32Array(32), pB = new Float32Array(32), pC = new Float32Array(32), pMix = new Float32Array(32), pN = [0, 0, 0];
    let pw = 0, pax = 0, paz = 0, pbx = 0, pbz = 0, pcx = 0, pcz = 0, pw0 = 0, pw1 = 0, pw2 = 0;
    // the coarser ring's paint at its grid point (jx, jz): what it shows there, or a fresh sample where it has no point
    const parentPaint = (jx: number, jz: number, out: Float32Array) => {
      if (!ex) return;
      const v = pMap && jx >= 0 && jz >= 0 && jx <= N && jz <= N ? pMap[jz][jx] : -1;
      if (v >= 0 && pGeo) {
        let o = 0;
        for (const [name, size] of ex.attrs) {
          const arr = (name === 'color' ? pGeo.attributes.color.array : pGeo.attributes[name].array) as Float32Array;
          for (let q = 0; q < size; q++) out[o + q] = arr[v * size + q];
          o += size;
        }
        return;
      }
      const px = parentOriginX + jx * parentSpacing, pz = parentOriginZ + jz * parentSpacing;
      const key = (Math.round(px / 2) + 1048576) * 2097152 + (Math.round(pz / 2) + 1048576);
      let rec = exCache.get(key);
      if (!rec) {
        parentNormal(jx, jz, pN);
        const ny = Math.max(1e-4, pN[1]);
        ex.fill(px, pz, parentH(jx, jz), this.extraTmp, Math.sqrt(Math.max(0, 1 / (ny * ny) - 1)));
        rec = this.extraTmp.slice(0, ex.stride);
        exCache.set(key, rec);
      }
      for (let q = 0; q < ex.stride; q++) out[q] = rec[q];
    };

    const computeVertex = (ix: number, iz: number, p3: number) => {
      const wx = originX + ix * s;
      const wz = originZ + iz * s;
      const h = fineH(ix, iz);
      fineNormal(ix, iz, tempNorm);
      pw = 0;

      let finalH = h;
      let finalNormX = tempNorm.x;
      let finalNormY = tempNorm.y;
      let finalNormZ = tempNorm.z;

      if (parentLvl) {
        const dEdge = Math.min(ix, N - ix, iz, N - iz);
        if (dEdge < morphMargin) {
          // Morph outer vertices toward parent level's exact triangle plane
          const S = parentSpacing;
          const jx0 = Math.floor((wx - parentOriginX) / S);
          const jz0 = Math.floor((wz - parentOriginZ) / S);
          const fx = (wx - (parentOriginX + jx0 * S)) / S;
          const fz = (wz - (parentOriginZ + jz0 * S)) / S;

          const h00 = parentH(jx0, jz0);
          const h10 = parentH(jx0 + 1, jz0);
          const h01 = parentH(jx0, jz0 + 1);
          const h11 = parentH(jx0 + 1, jz0 + 1);

          let coarseH: number;
          if (fx + fz <= 1.0) {
            coarseH = h00 + fx * (h10 - h00) + fz * (h01 - h00);
          } else {
            coarseH = h11 + (1.0 - fx) * (h01 - h11) + (1.0 - fz) * (h10 - h11);
          }

          // Coarse normal: exactly what the parent ring renders here, i.e. barycentric
          // interpolation of the parent's unit vertex normals over the same triangle.
          const vn = parentNormal;
          let w0: number, w1: number, w2: number;
          let ax = jx0, az = jz0, bx = jx0 + 1, bz = jz0, ex = jx0, ez = jz0 + 1;
          if (fx + fz <= 1.0) {
            w1 = fx; w2 = fz; w0 = 1.0 - fx - fz;
          } else {
            ax = jx0 + 1; az = jz0 + 1; bx = jx0; bz = jz0 + 1; ex = jx0 + 1; ez = jz0;
            w1 = 1.0 - fx; w2 = 1.0 - fz; w0 = 1.0 - w1 - w2;
          }
          vn(ax, az, nA); vn(bx, bz, nB); vn(ex, ez, nC);
          const cnx = w0 * nA[0] + w1 * nB[0] + w2 * nC[0];
          const cny = w0 * nA[1] + w1 * nB[1] + w2 * nC[1];
          const cnz = w0 * nA[2] + w1 * nB[2] + w2 * nC[2];
          const clen = Math.hypot(cnx, cny, cnz) || 1.0;

          // Fully on the parent surface across the overlap band (dEdge <= fullMorph), so the
          // coarse ring's hidden border can never poke through; smooth blend inside.
          const t = Math.min(1.0, (morphMargin - dEdge) / (morphMargin - fullMorph));
          const w = t * t * (3.0 - 2.0 * t); // smooth cubic Hermite blend
          if (blendPaint) { pw = w; pax = ax; paz = az; pbx = bx; pbz = bz; pcx = ex; pcz = ez; pw0 = w0; pw1 = w1; pw2 = w2; }

          finalH = (1.0 - w) * h + w * coarseH;
          finalNormX = (1.0 - w) * tempNorm.x + w * (cnx / clen);
          finalNormY = (1.0 - w) * tempNorm.y + w * (cny / clen);
          finalNormZ = (1.0 - w) * tempNorm.z + w * (cnz / clen);
          const nlen = Math.hypot(finalNormX, finalNormY, finalNormZ) || 1.0;
          finalNormX /= nlen;
          finalNormY /= nlen;
          finalNormZ /= nlen;
        }
      }

      pos[p3] = wx;
      pos[p3 + 1] = finalH;
      pos[p3 + 2] = wz;

      norm[p3] = finalNormX;
      norm[p3 + 1] = finalNormY;
      norm[p3 + 2] = finalNormZ;

      cols[p3] = 0.38;
      cols[p3 + 1] = 0.67;
      cols[p3 + 2] = 0.21;
      if (ex) {
        // one record per world point, kept while it stays in view (the rings scroll by whole cells)
        const key = (Math.round(wx / 2) + 1048576) * 2097152 + (Math.round(wz / 2) + 1048576);
        let rec = exCache.get(key);
        if (!rec) {
          // slope = rise per metre, from this point's own normal (the clipmap already has it)
          const ny = Math.max(1e-4, tempNorm.y);
          ex.fill(wx, wz, h, this.extraTmp, Math.sqrt(Math.max(0, 1 / (ny * ny) - 1)));
          rec = this.extraTmp.slice(0, ex.stride);
          exCache.set(key, rec);
        }
        if (pw > 0) {
          parentPaint(pax, paz, pA); parentPaint(pbx, pbz, pB); parentPaint(pcx, pcz, pC);
          for (let q = 0; q < ex.stride; q++) pMix[q] = (1 - pw) * rec[q] + pw * (pw0 * pA[q] + pw1 * pB[q] + pw2 * pC[q]);
          rec = pMix;
        }
        const v = p3 / 3;
        let o = 0;
        for (const [name, size] of ex.attrs) {
          const arr = (name === 'color' ? cols : (geo.attributes[name].array as Float32Array));
          for (let q = 0; q < size; q++) arr[v * size + q] = rec[o + q];
          o += size;
        }
      }
    };

    if (lvl.level === 0) {
      // Level 0: full square grid
      let vIdx = 0;
      for (let iz = 0; iz <= N; iz++) {
        for (let ix = 0; ix <= N; ix++) {
          computeVertex(ix, iz, vIdx * 3);
          vIdx++;
        }
      }
    } else {
      // Hollow rings with overlapping inner border
      const { gridMap } = geo.userData;
      for (let iz = 0; iz <= N; iz++) {
        for (let ix = 0; ix <= N; ix++) {
          const vIdx = gridMap[iz][ix];
          if (vIdx === -1) continue;
          computeVertex(ix, iz, vIdx * 3);
        }
      }
    }

    if (ex) this.smoothPaint(lvl);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    if (ex) for (const [name] of ex.attrs) if (name !== 'color') geo.attributes[name].needsUpdate = true;

    // Smooth shading data for this ring: texel (tx, tz) = grid point (tx - 1, tz - 1)
    const T = N + 3;
    const data = this.ringData[lvl.level];
    const toHalf = THREE.DataUtils.toHalfFloat;
    for (let tz = 0; tz < T; tz++) {
      for (let tx = 0; tx < T; tx++) {
        const ix = tx - 1, iz = tz - 1;
        fineNormal(ix, iz, tempNorm);
        const o = (tz * T + tx) * 4;
        data[o] = toHalf(tempNorm.x);
        data[o + 1] = toHalf(tempNorm.z);
        data[o + 2] = toHalf(fineH(ix, iz));
        data[o + 3] = 0;
      }
    }
    this.ringTex[lvl.level].needsUpdate = true;
    this.ringInfo[lvl.level].value.set(originX - s, originZ - s, s);
    this.ringGrid[lvl.level].value.set(originX, originZ, N);
  }

  /**
   * Forces complete regeneration of all levels on next update
   * (e.g. after seed, preset, or terrain parameter changes).
   */
  /** Extra ground data changed (valley-clone: new sandbox ground pieces arrived): rebuild every ring's extra data
   *  and colours, keeping the cached heights. */
  public repaint(): void {
    // only the extra numbers and colours are written again, at the points the rings already have
    // (heights, normals and the smooth-shading textures stay as they are)
    this.extraCache.clear();
    const ex = this.extra;
    if (!ex) return;
    const tmp = this.extraTmp;
    for (const lvl of this.levels) {
      const geo = lvl.geometry, pos = geo.attributes.position.array as Float32Array, cols = geo.attributes.color.array as Float32Array;
      const arrs = ex.attrs.map(([name, size]) => [name === 'color' ? cols : (geo.attributes[name].array as Float32Array), size] as [Float32Array, number]);
      const count = geo.attributes.position.count;
      const nor = geo.attributes.normal.array as Float32Array;
      for (let v = 0; v < count; v++) {
        const ny = Math.max(1e-4, nor[v * 3 + 1]);
        ex.fill(pos[v * 3], pos[v * 3 + 2], pos[v * 3 + 1], tmp, Math.sqrt(Math.max(0, 1 / (ny * ny) - 1)));
        let o = 0;
        for (const [arr, size] of arrs) { for (let q = 0; q < size; q++) arr[v * size + q] = tmp[o + q]; o += size; }
      }
      this.smoothPaint(lvl);
      geo.attributes.color.needsUpdate = true;
      for (const [name] of ex.attrs) if (name !== 'color') geo.attributes[name].needsUpdate = true;
    }
  }

  // (2026-11-15) Paint is one value per grid point and the shader blends it across each triangle, so on the coarse
  // rings (16 m and more) a lone rock or dark-grass point became a triangle-shaped patch. Blend each point's paint
  // with its 4 grid neighbours on the same ring (each ring smoothed at its own spacing, like a mipmap), from the
  // values already there: no extra land samples. The near rings (4 m, 8 m) stay exactly as they were.
  private paintNeighbours = new Map<number, Int32Array>();
  private paintTmp: Float32Array | null = null;
  private smoothPaint(lvl: ClipmapLevel): void {
    if (!this.extra) return;
    // (2026-11-16) the two near rings (4 m, 8 m) are smoothed LIGHTLY (own value counts 6 of 10): before they were not
    // smoothed at all while the rings beyond were, which left a faint square tone step at every ring border.
    const selfW = lvl.level < 2 ? 6 : 2;
    const geo = lvl.geometry, N = this.gridSize, count = geo.attributes.position.count;
    let nb = this.paintNeighbours.get(lvl.level);
    if (!nb) {
      nb = new Int32Array(count * 4).fill(-1);
      const gridMap: number[][] | undefined = geo.userData.gridMap;
      const at = (ix: number, iz: number) => (ix < 0 || iz < 0 || ix > N || iz > N ? -1 : gridMap ? gridMap[iz][ix] : iz * (N + 1) + ix);
      for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) {
        const v = at(ix, iz);
        if (v < 0) continue;
        nb[v * 4] = at(ix - 1, iz); nb[v * 4 + 1] = at(ix + 1, iz); nb[v * 4 + 2] = at(ix, iz - 1); nb[v * 4 + 3] = at(ix, iz + 1);
      }
      this.paintNeighbours.set(lvl.level, nb);
    }
    for (const [name, size] of this.extra.attrs) {
      const arr = geo.attributes[name].array as Float32Array;
      if (!this.paintTmp || this.paintTmp.length < arr.length) this.paintTmp = new Float32Array(arr.length);
      const src = this.paintTmp;
      src.set(arr);
      for (let v = 0; v < count; v++) {
        for (let q = 0; q < size; q++) {
          let sum = selfW * src[v * size + q], w = selfW;
          for (let k = 0; k < 4; k++) { const u = nb[v * 4 + k]; if (u >= 0) { sum += src[u * size + q]; w++; } }
          arr[v * size + q] = sum / w;
        }
      }
    }
  }

  public refresh(): void {
    this.extraCache.clear();
    for (const c of this.heightCaches.values()) c.valid = false;
    for (const lvl of this.levels) {
      lvl.lastSnapX = Infinity;
      lvl.lastSnapZ = Infinity;
    }
  }

  public setMaterial(material: THREE.Material): void {
    this.material = material;
    for (const lvl of this.levels) {
      const levelMat = this.cloneMaterial(material);
      if ('uniforms' in material && 'uniforms' in levelMat) {
        (levelMat as any).uniforms = this.levelUniforms(((material as any).uniforms), lvl.level);
      }
      levelMat.polygonOffset = true;
      levelMat.polygonOffsetFactor = this.polygonOffsetFactor * (this.numLevels - lvl.level);
      levelMat.polygonOffsetUnits = -1.0 * (this.numLevels - lvl.level);
      lvl.mesh.material = levelMat;
    }
  }

  public getTotalTriangles(): number {
    let tris = 0;
    for (const lvl of this.levels) {
      if (lvl.geometry.index) {
        tris += lvl.geometry.index.count / 3;
      }
    }
    return tris;
  }

  public dispose(): void {
    for (const lvl of this.levels) {
      lvl.geometry.dispose();
      this.group.remove(lvl.mesh);
    }
    this.levels.length = 0;
  }
}
