import * as THREE from 'three';
import { ITerrainWorld, QualityPresetName, QualitySettings, BiomeSample } from '../types';
import { TerrainChunk } from './chunk';
import { ChunkPool } from './chunk-pool';
import { QuadTreeLOD, LODChunkPlan } from './quadtree-lod';

export interface TerrainSystemConfig {
  world: ITerrainWorld;
  chunkResolution?: number;
  minChunkSize?: number;
  maxLOD?: number;
  lodDistances?: number[];
  maxViewDistance?: number;
  maxGenerationsPerFrame?: number;
  material?: THREE.Material;
  receiveShadow?: boolean;
  castShadow?: boolean;
}

export interface TerrainStats {
  activeChunks: number;
  triangles: number;
  drawCalls: number;
  poolAllocated: number;
  poolFree: number;
  queuedGenerations: number;
  viewDistance: number;
}

/**
 * TerrainSystem is the core infinite terrain streaming and LOD controller.
 *
 * Coordinates camera-centered QuadTree LOD, seamless geometry chunk pooling,
 * frustum & distance culling, crack-free skirt coverage, and fast ground queries.
 */
export class TerrainSystem {
  public world: ITerrainWorld;
  public readonly group: THREE.Group;
  public readonly pool: ChunkPool;
  public readonly quadtree: QuadTreeLOD;

  private material: THREE.Material;
  private maxGenerationsPerFrame: number;

  private cameraPosition: THREE.Vector3 = new THREE.Vector3();
  private lastCameraEvalPos: THREE.Vector3 = new THREE.Vector3(Infinity, Infinity, Infinity);
  private frustum: THREE.Frustum = new THREE.Frustum();
  private projScreenMatrix: THREE.Matrix4 = new THREE.Matrix4();

  // Queue of chunks waiting to be built from the pool
  private pendingQueue: LODChunkPlan[] = [];

  // Currently rendered chunks map: key -> chunk
  private currentChunks: Map<string, TerrainChunk> = new Map();

  // Shadow flags
  private castShadow: boolean = true;
  private receiveShadow: boolean = true;

  constructor(config: TerrainSystemConfig) {
    this.world = config.world;
    this.group = new THREE.Group();
    this.group.name = 'TerrainSystem';

    const resolution = config.chunkResolution ?? 32;
    this.maxGenerationsPerFrame = config.maxGenerationsPerFrame ?? 4;
    this.castShadow = config.castShadow ?? true;
    this.receiveShadow = config.receiveShadow ?? true;

    this.material =
      config.material ??
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.05,
      });

    this.pool = new ChunkPool({
      resolution,
      material: this.material,
      initialCapacity: 32,
      maxCapacity: 350,
    });

    // 128m chunk with 32x32 grid = exactly 4.0m vertex grid resolution at LOD 0
    this.quadtree = new QuadTreeLOD({
      minChunkSize: config.minChunkSize ?? 128,
      chunkResolution: resolution,
      maxLOD: config.maxLOD ?? 4,
      lodDistances: config.lodDistances,
      maxViewDistance: config.maxViewDistance ?? 3200,
      frustumCulling: true,
      frustumMargin: 50,
    });
  }

  /**
   * Fast per-frame update method.
   * Updates camera frustum, recalculates LOD nodes, streams visible chunks in/out,
   * and processes chunk generation within a strict per-frame budget.
   */
  public update(camera: THREE.Camera, _deltaTime: number = 0): void {
    camera.getWorldPosition(this.cameraPosition);

    // Update camera frustum planes
    this.projScreenMatrix.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    // Recompute quadtree LOD plan
    const neededPlans = this.quadtree.computeLOD(this.cameraPosition, this.frustum);

    // 1. Release active chunks that are no longer needed
    for (const [key, chunk] of this.currentChunks.entries()) {
      if (!neededPlans.has(key)) {
        this.pool.release(key);
        this.currentChunks.delete(key);
      }
    }

    // 2. Identify newly needed chunks not yet active
    const newPlans: LODChunkPlan[] = [];
    for (const [key, plan] of neededPlans.entries()) {
      if (!this.currentChunks.has(key)) {
        newPlans.push(plan);
      }
    }

    // Prioritize chunks closest to the camera so immediate ground is generated first
    newPlans.sort((a, b) => a.distance - b.distance);
    this.pendingQueue = newPlans;

    // 3. Process budgeted chunk generations
    let generatedThisFrame = 0;
    while (
      this.pendingQueue.length > 0 &&
      generatedThisFrame < this.maxGenerationsPerFrame
    ) {
      const plan = this.pendingQueue.shift()!;
      if (!this.currentChunks.has(plan.key)) {
        const chunk = this.pool.acquire(
          plan.minX,
          plan.minZ,
          plan.size,
          plan.lodLevel,
          plan.chunkX,
          plan.chunkZ,
          this.world,
          this.group,
        );
        chunk.mesh.castShadow = this.castShadow;
        chunk.mesh.receiveShadow = this.receiveShadow;
        this.currentChunks.set(plan.key, chunk);
        generatedThisFrame++;
      }
    }

    this.lastCameraEvalPos.copy(this.cameraPosition);
  }

  /**
   * Synchronously forces generation of all currently visible chunks without waiting.
   * Useful on initial scene load, seed change, or camera teleport.
   */
  public forceUpdate(camera: THREE.Camera): void {
    camera.getWorldPosition(this.cameraPosition);
    this.projScreenMatrix.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    const neededPlans = this.quadtree.computeLOD(this.cameraPosition, this.frustum);

    // Release obsolete
    for (const [key] of this.currentChunks.entries()) {
      if (!neededPlans.has(key)) {
        this.pool.release(key);
        this.currentChunks.delete(key);
      }
    }

    // Generate all missing chunks immediately
    for (const plan of neededPlans.values()) {
      if (!this.currentChunks.has(plan.key)) {
        const chunk = this.pool.acquire(
          plan.minX,
          plan.minZ,
          plan.size,
          plan.lodLevel,
          plan.chunkX,
          plan.chunkZ,
          this.world,
          this.group,
        );
        chunk.mesh.castShadow = this.castShadow;
        chunk.mesh.receiveShadow = this.receiveShadow;
        this.currentChunks.set(plan.key, chunk);
      }
    }

    this.pendingQueue = [];
    this.lastCameraEvalPos.copy(this.cameraPosition);
  }

  /**
   * Sets a custom terrain shader or standard material across all chunks.
   */
  public setMaterial(material: THREE.Material): void {
    this.material = material;
    this.pool.setMaterial(material);
  }

  /**
   * Replaces the world generator and triggers full terrain recreation.
   */
  public setWorld(world: ITerrainWorld, camera?: THREE.Camera): void {
    this.world = world;
    this.currentChunks.clear();
    this.pool.releaseAll();
    this.pendingQueue = [];
    if (camera) {
      this.forceUpdate(camera);
    }
  }

  /**
   * Fast continuous height query delegating to the underlying ITerrainWorld.
   */
  public getHeightAt(x: number, z: number): number {
    return this.world.getHeightAt(x, z);
  }

  /**
   * Continuous normal query delegating to ITerrainWorld.
   */
  public getNormalAt(x: number, z: number, out?: THREE.Vector3): THREE.Vector3 {
    if (typeof this.world.getNormalAt === 'function') {
      return this.world.getNormalAt(x, z, out);
    }
    const eps = 0.5;
    const hL = this.world.getHeightAt(x - eps, z);
    const hR = this.world.getHeightAt(x + eps, z);
    const hD = this.world.getHeightAt(x, z - eps);
    const hU = this.world.getHeightAt(x, z + eps);
    const nx = -(hR - hL) / (2 * eps);
    const nz = -(hU - hD) / (2 * eps);
    const len = Math.hypot(nx, 1.0, nz);
    const result = out ?? new THREE.Vector3();
    return result.set(nx / len, 1.0 / len, nz / len);
  }

  /**
   * Continuous slope query (0 = flat, 1 = vertical cliff).
   */
  public getSlopeAt(x: number, z: number): number {
    if (typeof this.world.getSlopeAt === 'function') {
      return this.world.getSlopeAt(x, z);
    }
    const n = this.getNormalAt(x, z);
    return 1.0 - Math.max(0, Math.min(1, n.y));
  }

  /**
   * Biome sample query at continuous world coordinates.
   */
  public getBiomeAt(x: number, z: number): BiomeSample {
    if (typeof this.world.getBiomeAt === 'function') {
      return this.world.getBiomeAt(x, z);
    }
    const height = this.getHeightAt(x, z);
    const slope = this.getSlopeAt(x, z);
    return {
      type: height < 0 ? 'shallow_water' : slope > 0.45 ? 'rock_cliff' : 'rolling_grass',
      height,
      steepness: slope,
      moisture: 0.5,
      temperature: 0.5,
      vegetationSuitability: height > 1.0 && slope < 0.4 ? 1.0 : 0.0,
    };
  }

  /**
   * Fast analytical ground raycasting with bisection refinement.
   * Useful for physics, animal placement, click-to-move, and camera collision.
   */
  public raycast(
    ray: THREE.Ray,
    maxDistance = 2000,
    stepSize = 4.0,
  ): THREE.Vector3 | null {
    if (ray.direction.y >= 0 && ray.origin.y > this.getHeightAt(ray.origin.x, ray.origin.z)) {
      return null;
    }

    let t = 0;
    let prevT = 0;
    const origin = ray.origin;
    const dir = ray.direction;

    while (t < maxDistance) {
      const px = origin.x + dir.x * t;
      const py = origin.y + dir.y * t;
      const pz = origin.z + dir.z * t;
      const terrainY = this.getHeightAt(px, pz);

      if (py <= terrainY) {
        // Refine with bisection
        let tLow = prevT;
        let tHigh = t;
        for (let iter = 0; iter < 12; iter++) {
          const tMid = (tLow + tHigh) * 0.5;
          const mx = origin.x + dir.x * tMid;
          const my = origin.y + dir.y * tMid;
          const mz = origin.z + dir.z * tMid;
          const mY = this.getHeightAt(mx, mz);
          if (my <= mY) {
            tHigh = tMid;
          } else {
            tLow = tMid;
          }
        }
        const hitT = (tLow + tHigh) * 0.5;
        return new THREE.Vector3(
          origin.x + dir.x * hitT,
          origin.y + dir.y * hitT,
          origin.z + dir.z * hitT,
        );
      }

      prevT = t;
      t += stepSize;
    }

    return null;
  }

  /**
   * Applies quality preset or custom quality settings dynamically.
   */
  public setQuality(quality: QualitySettings | QualityPresetName): void {
    const preset = typeof quality === 'string' ? quality : quality.name;
    switch (preset) {
      case 'mobile':
        this.quadtree.setViewDistance(1200);
        this.maxGenerationsPerFrame = 2;
        break;
      case 'balanced':
        this.quadtree.setViewDistance(2400);
        this.maxGenerationsPerFrame = 4;
        break;
      case 'high':
        this.quadtree.setViewDistance(4000);
        this.maxGenerationsPerFrame = 6;
        break;
    }
  }

  /**
   * Refreshes all active chunks when world parameters or seeds change.
   */
  public refreshAll(): void {
    for (const key of Array.from(this.currentChunks.keys())) {
      this.pool.release(key);
    }
    this.currentChunks.clear();
    this.pendingQueue = [];
    this.lastCameraEvalPos.set(Infinity, Infinity, Infinity);
  }

  /**
   * Returns engine telemetry and performance statistics.
   */
  public getStats(): TerrainStats {
    return {
      activeChunks: this.currentChunks.size,
      triangles: this.pool.getTotalTriangles(),
      drawCalls: this.currentChunks.size,
      poolAllocated: this.pool.getTotalAllocated(),
      poolFree: this.pool.getFreeCount(),
      queuedGenerations: this.pendingQueue.length,
      viewDistance: this.quadtree.maxViewDistance,
    };
  }

  /**
   * Disposes all Three.js meshes, geometries, and materials.
   */
  public dispose(): void {
    this.currentChunks.clear();
    this.pool.dispose();
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
  }
}
