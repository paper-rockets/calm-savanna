import * as THREE from 'three';
import { ITerrainWorld } from '../types';
import { TerrainChunk } from './chunk';

export interface ChunkPoolOptions {
  resolution?: number;
  initialCapacity?: number;
  maxCapacity?: number;
  material?: THREE.Material;
}

/**
 * ChunkPool maintains an object pool of TerrainChunk meshes.
 * Prevents WebGL buffer re-allocations and eliminates runtime GC hitches.
 */
export class ChunkPool {
  public readonly resolution: number;
  public readonly maxCapacity: number;

  private activeChunks: Map<string, TerrainChunk> = new Map();
  private freePool: TerrainChunk[] = [];
  private material: THREE.Material;

  constructor(options: ChunkPoolOptions = {}) {
    this.resolution = options.resolution ?? 32;
    this.maxCapacity = options.maxCapacity ?? 300;

    this.material =
      options.material ??
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.05,
      });

    if (options.initialCapacity && options.initialCapacity > 0) {
      this.preallocate(options.initialCapacity);
    }
  }

  /**
   * Pre-allocates chunk instances into the pool to eliminate hitching on startup.
   */
  public preallocate(count: number, parentGroup?: THREE.Group): void {
    const toCreate = Math.min(count, this.maxCapacity - this.getTotalAllocated());
    for (let i = 0; i < toCreate; i++) {
      const chunk = new TerrainChunk(this.resolution, this.material);
      if (parentGroup) {
        parentGroup.add(chunk.mesh);
      }
      this.freePool.push(chunk);
    }
  }

  /**
   * Retrieves an already-active chunk by its unique key.
   */
  public get(key: string): TerrainChunk | undefined {
    return this.activeChunks.get(key);
  }

  /**
   * Returns true if a chunk with this key is currently active.
   */
  public has(key: string): boolean {
    return this.activeChunks.has(key);
  }

  /**
   * Acquires a chunk from the pool (or allocates if empty), builds its geometry,
   * marks it active, and adds its mesh to the parent group if provided.
   */
  public acquire(
    minX: number,
    minZ: number,
    size: number,
    lodLevel: number,
    chunkX: number,
    chunkZ: number,
    world: ITerrainWorld,
    parentGroup?: THREE.Group,
    skirtDepth?: number,
  ): TerrainChunk {
    const key = `${minX}_${minZ}_${size}_${lodLevel}`;
    const existing = this.activeChunks.get(key);
    if (existing) {
      existing.lastActiveTime = performance.now();
      return existing;
    }

    let chunk: TerrainChunk;
    if (this.freePool.length > 0) {
      chunk = this.freePool.pop()!;
    } else {
      chunk = new TerrainChunk(this.resolution, this.material);
      if (parentGroup) {
        parentGroup.add(chunk.mesh);
      }
    }

    // Ensure mesh is inside parent group
    if (parentGroup && chunk.mesh.parent !== parentGroup) {
      parentGroup.add(chunk.mesh);
    }

    chunk.build(world, minX, minZ, size, lodLevel, chunkX, chunkZ, skirtDepth);
    chunk.lastActiveTime = performance.now();

    this.activeChunks.set(key, chunk);
    return chunk;
  }

  /**
   * Releases an active chunk back into the reusable pool.
   */
  public release(key: string): boolean {
    const chunk = this.activeChunks.get(key);
    if (!chunk) return false;

    chunk.reset();
    this.activeChunks.delete(key);

    if (this.freePool.length < this.maxCapacity) {
      this.freePool.push(chunk);
    } else {
      // If pool exceeds max capacity, dispose resources
      if (chunk.mesh.parent) {
        chunk.mesh.parent.remove(chunk.mesh);
      }
      chunk.dispose();
    }
    return true;
  }

  /**
   * Releases an active chunk by instance.
   */
  public releaseChunk(chunk: TerrainChunk): void {
    if (chunk.key) {
      this.release(chunk.key);
    }
  }

  /**
   * Releases all active chunks into the pool.
   */
  public releaseAll(): void {
    for (const chunk of this.activeChunks.values()) {
      chunk.reset();
      if (this.freePool.length < this.maxCapacity) {
        this.freePool.push(chunk);
      } else {
        if (chunk.mesh.parent) {
          chunk.mesh.parent.remove(chunk.mesh);
        }
        chunk.dispose();
      }
    }
    this.activeChunks.clear();
  }

  /**
   * Sets the terrain shader material on all managed chunks.
   */
  public setMaterial(material: THREE.Material): void {
    this.material = material;
    for (const chunk of this.activeChunks.values()) {
      chunk.setMaterial(material);
    }
    for (const chunk of this.freePool) {
      chunk.setMaterial(material);
    }
  }

  public getActiveChunks(): IterableIterator<TerrainChunk> {
    return this.activeChunks.values();
  }

  public getActiveCount(): number {
    return this.activeChunks.size;
  }

  public getFreeCount(): number {
    return this.freePool.length;
  }

  public getTotalAllocated(): number {
    return this.activeChunks.size + this.freePool.length;
  }

  /**
   * Calculates total rendered triangle count of all active chunks.
   */
  public getTotalTriangles(): number {
    const N = this.resolution;
    const trisPerChunk = (N * N * 2) + (4 * N * 2);
    return this.activeChunks.size * trisPerChunk;
  }

  public dispose(): void {
    this.releaseAll();
    for (const chunk of this.freePool) {
      if (chunk.mesh.parent) {
        chunk.mesh.parent.remove(chunk.mesh);
      }
      chunk.dispose();
    }
    this.freePool = [];
    this.activeChunks.clear();
  }
}
