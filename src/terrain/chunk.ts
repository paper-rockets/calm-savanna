import * as THREE from 'three';
import { ITerrainWorld } from '../types';

/**
 * Shared index cache across chunks sharing the same grid resolution.
 * Avoids duplicating index buffers in GPU memory and eliminates GC churn.
 */
class ChunkIndexCache {
  private static cache = new Map<number, THREE.BufferAttribute>();

  public static get(resolution: number): THREE.BufferAttribute {
    const cached = this.cache.get(resolution);
    if (cached) return cached;

    const N = resolution;
    const surfaceVerts = (N + 1) * (N + 1);
    const numSurfaceTris = N * N * 2;
    const numSkirtTris = 4 * N * 2;
    const totalIndices = (numSurfaceTris + numSkirtTris) * 3;

    // Uint16Array supports up to 65535 vertices, easily handling N <= 128
    const indices = new Uint16Array(totalIndices);
    let ptr = 0;

    // 1. Surface grid triangles (CCW winding, normal pointing +Y)
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const i0 = iz * (N + 1) + ix;
        const i1 = i0 + 1;
        const i2 = (iz + 1) * (N + 1) + ix;
        const i3 = i2 + 1;

        // Triangle 1
        indices[ptr++] = i0;
        indices[ptr++] = i2;
        indices[ptr++] = i1;

        // Triangle 2
        indices[ptr++] = i1;
        indices[ptr++] = i2;
        indices[ptr++] = i3;
      }
    }

    // 2. Skirt triangles (4 edges connecting surface perimeter to downward skirt vertices)
    const skirtStart = surfaceVerts;
    const edgeLength = N + 1;

    // South edge (iz = 0, ix from 0 to N). Facing -Z.
    const southSkirtOffset = skirtStart;
    for (let ix = 0; ix < N; ix++) {
      const s0 = 0 * edgeLength + ix;
      const s1 = 0 * edgeLength + (ix + 1);
      const k0 = southSkirtOffset + ix;
      const k1 = southSkirtOffset + (ix + 1);

      indices[ptr++] = s0;
      indices[ptr++] = s1;
      indices[ptr++] = k0;

      indices[ptr++] = s1;
      indices[ptr++] = k1;
      indices[ptr++] = k0;
    }

    // North edge (iz = N, ix from 0 to N). Facing +Z.
    const northSkirtOffset = southSkirtOffset + edgeLength;
    for (let ix = 0; ix < N; ix++) {
      const s0 = N * edgeLength + ix;
      const s1 = N * edgeLength + (ix + 1);
      const k0 = northSkirtOffset + ix;
      const k1 = northSkirtOffset + (ix + 1);

      indices[ptr++] = s0;
      indices[ptr++] = k0;
      indices[ptr++] = s1;

      indices[ptr++] = s1;
      indices[ptr++] = k0;
      indices[ptr++] = k1;
    }

    // West edge (ix = 0, iz from 0 to N). Facing -X.
    const westSkirtOffset = northSkirtOffset + edgeLength;
    for (let iz = 0; iz < N; iz++) {
      const s0 = iz * edgeLength + 0;
      const s1 = (iz + 1) * edgeLength + 0;
      const k0 = westSkirtOffset + iz;
      const k1 = westSkirtOffset + (iz + 1);

      indices[ptr++] = s0;
      indices[ptr++] = k0;
      indices[ptr++] = s1;

      indices[ptr++] = s1;
      indices[ptr++] = k0;
      indices[ptr++] = k1;
    }

    // East edge (ix = N, iz from 0 to N). Facing +X.
    const eastSkirtOffset = westSkirtOffset + edgeLength;
    for (let iz = 0; iz < N; iz++) {
      const s0 = iz * edgeLength + N;
      const s1 = (iz + 1) * edgeLength + N;
      const k0 = eastSkirtOffset + iz;
      const k1 = eastSkirtOffset + (iz + 1);

      indices[ptr++] = s0;
      indices[ptr++] = s1;
      indices[ptr++] = k0;

      indices[ptr++] = s1;
      indices[ptr++] = k1;
      indices[ptr++] = k0;
    }

    const attribute = new THREE.BufferAttribute(indices, 1);
    this.cache.set(resolution, attribute);
    return attribute;
  }
}

// Pre-defined palette colors matching visual design and biome specification
const COLOR_LUSH_GRASS = new THREE.Color('#62aa35');
const COLOR_WARM_SLOPE = new THREE.Color('#a4c936');
const COLOR_VALLEY_MEADOW = new THREE.Color('#3a7d28');
const COLOR_BEACH_SAND = new THREE.Color('#d9c58b');
const COLOR_ROCK_CLIFF = new THREE.Color('#827d70');
const COLOR_SNOW_PEAK = new THREE.Color('#f0f4f8');
const COLOR_SHALLOW_WATER = new THREE.Color('#4ea8a1');

const TEMP_VEC3 = new THREE.Vector3();
const TEMP_COLOR = new THREE.Color();

export interface ChunkBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  minHeight: number;
  maxHeight: number;
  center: THREE.Vector3;
  radius: number;
}

/**
 * TerrainChunk represents an individual LOD grid mesh.
 * Geometries and attribute buffers are allocated once and updated in-place
 * when recycled from the ChunkPool.
 */
export class TerrainChunk {
  public key: string = '';
  public chunkX: number = 0;
  public chunkZ: number = 0;
  public minX: number = 0;
  public minZ: number = 0;
  public size: number = 64;
  public lodLevel: number = 0;
  public resolution: number = 32;
  public skirtDepth: number = 15;

  public inUse: boolean = false;
  public isGenerated: boolean = false;
  public lastActiveTime: number = 0;

  public readonly mesh: THREE.Mesh;
  public readonly geometry: THREE.BufferGeometry;
  public readonly boundingBox: THREE.Box3;
  public readonly boundingSphere: THREE.Sphere;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly normAttr: THREE.BufferAttribute;
  private readonly uvAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;

  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly uvs: Float32Array;
  private readonly colors: Float32Array;

  public minHeight: number = 0;
  public maxHeight: number = 0;

  constructor(resolution = 32, material?: THREE.Material) {
    this.resolution = resolution;
    const N = resolution;
    const surfaceVerts = (N + 1) * (N + 1);
    const skirtVerts = 4 * (N + 1);
    const totalVerts = surfaceVerts + skirtVerts;

    this.positions = new Float32Array(totalVerts * 3);
    this.normals = new Float32Array(totalVerts * 3);
    this.uvs = new Float32Array(totalVerts * 2);
    this.colors = new Float32Array(totalVerts * 3);

    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.normAttr = new THREE.BufferAttribute(this.normals, 3);
    this.uvAttr = new THREE.BufferAttribute(this.uvs, 2);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('normal', this.normAttr);
    this.geometry.setAttribute('uv', this.uvAttr);
    this.geometry.setAttribute('color', this.colAttr);

    // Attach shared static index buffer
    this.geometry.setIndex(ChunkIndexCache.get(resolution));

    this.boundingBox = new THREE.Box3();
    this.boundingSphere = new THREE.Sphere();

    const mat =
      material ??
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.05,
        flatShading: false,
      });

    this.mesh = new THREE.Mesh(this.geometry, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = true;
    this.mesh.visible = false;
  }

  /**
   * Builds or updates the geometry data for the chunk using the provided ITerrainWorld.
   * Completely reusable without memory re-allocation.
   */
  public build(
    world: ITerrainWorld,
    minX: number,
    minZ: number,
    size: number,
    lodLevel: number,
    chunkX: number,
    chunkZ: number,
    skirtDepth?: number,
  ): void {
    this.minX = minX;
    this.minZ = minZ;
    this.size = size;
    this.lodLevel = lodLevel;
    this.chunkX = chunkX;
    this.chunkZ = chunkZ;
    this.key = `${minX}_${minZ}_${size}_${lodLevel}`;
    this.skirtDepth = skirtDepth ?? Math.max(16.0, size * 0.15);

    const N = this.resolution;
    const step = size / N;
    let minH = Infinity;
    let maxH = -Infinity;

    const positions = this.positions;
    const normals = this.normals;
    const uvs = this.uvs;
    const colors = this.colors;

    // Helper: evaluate continuous normal using world.getNormalAt or central differences
    const evalNormal = (wx: number, wz: number, out: THREE.Vector3) => {
      if (typeof world.getNormalAt === 'function') {
        world.getNormalAt(wx, wz, out);
        return;
      }
      const eps = 0.5;
      const hL = world.getHeightAt(wx - eps, wz);
      const hR = world.getHeightAt(wx + eps, wz);
      const hD = world.getHeightAt(wx, wz - eps);
      const hU = world.getHeightAt(wx, wz + eps);
      const nx = -(hR - hL) / (2 * eps);
      const nz = -(hU - hD) / (2 * eps);
      const len = Math.hypot(nx, 1.0, nz);
      out.set(nx / len, 1.0 / len, nz / len);
    };

    // Helper: evaluate vertex color based on biome or height/slope
    const evalColor = (wx: number, wz: number, height: number, slope: number, out: THREE.Color) => {
      if (typeof world.getBiomeAt === 'function') {
        const sample = world.getBiomeAt(wx, wz);
        switch (sample.type) {
          case 'deep_ocean':
          case 'ocean':
          case 'shallow_water':
            out.copy(COLOR_SHALLOW_WATER);
            break;
          case 'beach':
            out.copy(COLOR_BEACH_SAND);
            break;
          case 'lowland_meadow':
            out.copy(COLOR_VALLEY_MEADOW);
            break;
          case 'rolling_grass':
            out.copy(COLOR_LUSH_GRASS);
            break;
          case 'forest':
            out.copy(COLOR_VALLEY_MEADOW).lerp(COLOR_LUSH_GRASS, 0.4);
            break;
          case 'highland':
            out.copy(COLOR_WARM_SLOPE);
            break;
          case 'rock_cliff':
            out.copy(COLOR_ROCK_CLIFF);
            break;
          case 'mountain_peak':
            out.copy(COLOR_SNOW_PEAK);
            break;
          default:
            out.copy(COLOR_LUSH_GRASS);
        }
        return;
      }

      // Fallback procedural shading if biome system not passed
      const seaLevel = world.config?.seaLevel ?? 0;
      if (height < seaLevel + 1.2) {
        out.copy(COLOR_BEACH_SAND);
      } else if (slope > 0.45) {
        out.copy(COLOR_ROCK_CLIFF);
      } else if (height > 65) {
        out.copy(COLOR_SNOW_PEAK);
      } else if (height > 35) {
        out.copy(COLOR_WARM_SLOPE);
      } else if (height < seaLevel + 6) {
        out.copy(COLOR_VALLEY_MEADOW);
      } else {
        out.copy(COLOR_LUSH_GRASS);
      }
    };

    // 1. Populate Surface Grid Vertices
    let vertIdx = 0;
    for (let iz = 0; iz <= N; iz++) {
      const wz = minZ + iz * step;
      const v = iz / N;

      for (let ix = 0; ix <= N; ix++) {
        const wx = minX + ix * step;
        const u = ix / N;

        const wy = world.getHeightAt(wx, wz);
        if (wy < minH) minH = wy;
        if (wy > maxH) maxH = wy;

        const p3 = vertIdx * 3;
        positions[p3] = wx;
        positions[p3 + 1] = wy;
        positions[p3 + 2] = wz;

        evalNormal(wx, wz, TEMP_VEC3);
        normals[p3] = TEMP_VEC3.x;
        normals[p3 + 1] = TEMP_VEC3.y;
        normals[p3 + 2] = TEMP_VEC3.z;

        const slope = 1.0 - Math.max(0, Math.min(1, TEMP_VEC3.y));
        evalColor(wx, wz, wy, slope, TEMP_COLOR);
        colors[p3] = TEMP_COLOR.r;
        colors[p3 + 1] = TEMP_COLOR.g;
        colors[p3 + 2] = TEMP_COLOR.b;

        const p2 = vertIdx * 2;
        uvs[p2] = u;
        uvs[p2 + 1] = v;

        vertIdx++;
      }
    }

    // 2. Populate Perimeter Skirt Vertices
    // Skirts extend vertically downwards by skirtDepth to eliminate any T-junction crack.
    const edgeLen = N + 1;
    const skirtDrop = this.skirtDepth;

    // Helper to emit skirt vertex from surface vertex index
    const emitSkirtVertex = (surfIdx: number, normalModX = 0, normalModZ = 0) => {
      const srcP3 = surfIdx * 3;
      const dstP3 = vertIdx * 3;

      positions[dstP3] = positions[srcP3];
      positions[dstP3 + 1] = positions[srcP3 + 1] - skirtDrop;
      positions[dstP3 + 2] = positions[srcP3 + 2];

      // Normals: blend surface normal with outward edge normal
      normals[dstP3] = normals[srcP3] * 0.7 + normalModX * 0.3;
      normals[dstP3 + 1] = Math.min(0.2, normals[srcP3 + 1]);
      normals[dstP3 + 2] = normals[srcP3 + 2] * 0.7 + normalModZ * 0.3;

      // Darken skirt color slightly for natural crevice shading
      colors[dstP3] = colors[srcP3] * 0.8;
      colors[dstP3 + 1] = colors[srcP3 + 1] * 0.8;
      colors[dstP3 + 2] = colors[srcP3 + 2] * 0.8;

      const srcP2 = surfIdx * 2;
      const dstP2 = vertIdx * 2;
      uvs[dstP2] = uvs[srcP2];
      uvs[dstP2 + 1] = uvs[srcP2 + 1];

      vertIdx++;
    };

    // South edge (iz = 0, ix from 0 to N) -> faces -Z
    for (let ix = 0; ix <= N; ix++) {
      const sIdx = 0 * edgeLen + ix;
      emitSkirtVertex(sIdx, 0, -1);
    }

    // North edge (iz = N, ix from 0 to N) -> faces +Z
    for (let ix = 0; ix <= N; ix++) {
      const sIdx = N * edgeLen + ix;
      emitSkirtVertex(sIdx, 0, 1);
    }

    // West edge (ix = 0, iz from 0 to N) -> faces -X
    for (let iz = 0; iz <= N; iz++) {
      const sIdx = iz * edgeLen + 0;
      emitSkirtVertex(sIdx, -1, 0);
    }

    // East edge (ix = N, iz from 0 to N) -> faces +X
    for (let iz = 0; iz <= N; iz++) {
      const sIdx = iz * edgeLen + N;
      emitSkirtVertex(sIdx, 1, 0);
    }

    this.minHeight = minH;
    this.maxHeight = maxH;

    // Update Three.js BufferAttributes
    this.posAttr.needsUpdate = true;
    this.normAttr.needsUpdate = true;
    this.uvAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;

    // Update Bounding Boxes & Spheres
    this.boundingBox.min.set(minX, minH - skirtDrop, minZ);
    this.boundingBox.max.set(minX + size, maxH + 1.0, minZ + size);
    this.geometry.boundingBox = this.boundingBox;

    this.boundingBox.getBoundingSphere(this.boundingSphere);
    this.geometry.boundingSphere = this.boundingSphere;

    this.isGenerated = true;
    this.inUse = true;
    this.mesh.visible = true;
  }

  public setMaterial(mat: THREE.Material): void {
    this.mesh.material = mat;
  }

  public setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }

  public reset(): void {
    this.inUse = false;
    this.mesh.visible = false;
    this.key = '';
  }

  public getBounds(): ChunkBounds {
    return {
      minX: this.minX,
      minZ: this.minZ,
      maxX: this.minX + this.size,
      maxZ: this.minZ + this.size,
      minHeight: this.minHeight,
      maxHeight: this.maxHeight,
      center: this.boundingSphere.center,
      radius: this.boundingSphere.radius,
    };
  }

  public dispose(): void {
    this.geometry.dispose();
    if (Array.isArray(this.mesh.material)) {
      this.mesh.material.forEach((m) => m.dispose());
    } else {
      this.mesh.material.dispose();
    }
  }
}
