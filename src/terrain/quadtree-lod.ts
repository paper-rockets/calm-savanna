import * as THREE from 'three';

export interface LODChunkPlan {
  key: string;
  minX: number;
  minZ: number;
  size: number;
  lodLevel: number;
  chunkX: number;
  chunkZ: number;
  distance: number;
  vertexSpacing: number;
}

export interface QuadTreeLODConfig {
  minChunkSize?: number;
  maxLOD?: number;
  lodDistances?: number[];
  maxViewDistance?: number;
  frustumCulling?: boolean;
  frustumMargin?: number;
  nearKeepRadius?: number;
  estimatedMinHeight?: number;
  estimatedMaxHeight?: number;
  chunkResolution?: number;
}

const TEMP_BOX = new THREE.Box3();

/**
 * QuadTreeLOD dynamically partitions world space around the camera into
 * multi-resolution terrain chunk leaves.
 *
 * Implements camera-centered LOD, distance culling, frustum culling, and
 * altitude-adaptive resolution with exact 4-meter vertex spacing at LOD 0.
 */
export class QuadTreeLOD {
  public minChunkSize: number;
  public maxLOD: number;
  public lodDistances: number[];
  public maxViewDistance: number;
  public frustumCulling: boolean;
  public frustumMargin: number;
  public nearKeepRadius: number;
  public estimatedMinHeight: number;
  public estimatedMaxHeight: number;
  public chunkResolution: number;

  public readonly rootSize: number;

  constructor(config: QuadTreeLODConfig = {}) {
    // With minChunkSize = 128 and chunkResolution = 32:
    // Vertex spacing at LOD 0 is exactly 128 / 32 = 4.0 meters!
    this.minChunkSize = config.minChunkSize ?? 128;
    this.chunkResolution = config.chunkResolution ?? 32;
    this.maxLOD = config.maxLOD ?? 4;
    this.rootSize = this.minChunkSize * (1 << this.maxLOD); // 128 * 16 = 2048

    // Distance thresholds (in 3D space) to split down to higher detail
    // index 0: split LOD 1 -> LOD 0 (size 128m, 4m vertex spacing)
    // index 1: split LOD 2 -> LOD 1 (size 256m, 8m vertex spacing)
    // index 2: split LOD 3 -> LOD 2 (size 512m, 16m vertex spacing)
    // index 3: split LOD 4 -> LOD 3 (size 1024m, 32m vertex spacing)
    this.lodDistances = config.lodDistances ?? [
      260, // LOD 0 threshold (size 128m, 4m grid)
      600, // LOD 1 threshold (size 256m)
      1300, // LOD 2 threshold (size 512m)
      2600, // LOD 3 threshold (size 1024m)
    ];

    this.maxViewDistance = config.maxViewDistance ?? 3200;
    this.frustumCulling = config.frustumCulling ?? true;
    this.frustumMargin = config.frustumMargin ?? 50;
    this.nearKeepRadius = config.nearKeepRadius ?? 150;
    this.estimatedMinHeight = config.estimatedMinHeight ?? -35;
    this.estimatedMaxHeight = config.estimatedMaxHeight ?? 95;
  }

  /**
   * Computes 2D horizontal distance from camera to chunk bounding box.
   * Used for horizontal distance culling so high-altitude cameras can still
   * view the ground landscape without premature culling.
   */
  public computeHorizontalDistance(
    cam: THREE.Vector3,
    minX: number,
    minZ: number,
    size: number,
  ): number {
    const maxX = minX + size;
    const maxZ = minZ + size;
    const dx = Math.max(minX - cam.x, 0, cam.x - maxX);
    const dz = Math.max(minZ - cam.z, 0, cam.z - maxZ);
    return Math.hypot(dx, dz);
  }

  /**
   * Computes full 3D distance from camera to chunk bounding box.
   * Used for LOD selection so that high altitude cameras naturally view
   * coarser LODs rather than unnecessarily subdividing the ground below.
   */
  public compute3DDistance(
    cam: THREE.Vector3,
    minX: number,
    minZ: number,
    size: number,
  ): number {
    const maxX = minX + size;
    const maxZ = minZ + size;
    const dx = Math.max(minX - cam.x, 0, cam.x - maxX);
    const dz = Math.max(minZ - cam.z, 0, cam.z - maxZ);
    const dy = Math.max(
      this.estimatedMinHeight - cam.y,
      0,
      cam.y - this.estimatedMaxHeight,
    );
    return Math.hypot(dx, dy, dz);
  }

  /**
   * Evaluates if a node's bounding box is inside the camera frustum (with safety margin).
   */
  public isInFrustum(
    minX: number,
    minZ: number,
    size: number,
    frustum: THREE.Frustum,
  ): boolean {
    const margin = this.frustumMargin;
    TEMP_BOX.min.set(
      minX - margin,
      this.estimatedMinHeight - margin,
      minZ - margin,
    );
    TEMP_BOX.max.set(
      minX + size + margin,
      this.estimatedMaxHeight + margin,
      minZ + size + margin,
    );
    return frustum.intersectsBox(TEMP_BOX);
  }

  /**
   * Traverses the dynamic quadtree around camera position and determines
   * the exact set of active LOD chunk leaves needed for rendering.
   */
  public computeLOD(
    cameraPosition: THREE.Vector3,
    frustum?: THREE.Frustum,
  ): Map<string, LODChunkPlan> {
    const neededChunks = new Map<string, LODChunkPlan>();
    const R = this.rootSize;

    // Determine grid of root tiles covering the view distance around camera
    const minRootX = Math.floor((cameraPosition.x - this.maxViewDistance) / R) * R;
    const maxRootX = Math.floor((cameraPosition.x + this.maxViewDistance) / R) * R;
    const minRootZ = Math.floor((cameraPosition.z - this.maxViewDistance) / R) * R;
    const maxRootZ = Math.floor((cameraPosition.z + this.maxViewDistance) / R) * R;

    for (let rx = minRootX; rx <= maxRootX; rx += R) {
      for (let rz = minRootZ; rz <= maxRootZ; rz += R) {
        this.processNode(
          rx,
          rz,
          R,
          this.maxLOD,
          cameraPosition,
          frustum,
          neededChunks,
        );
      }
    }

    return neededChunks;
  }

  private processNode(
    minX: number,
    minZ: number,
    size: number,
    lodLevel: number,
    cameraPos: THREE.Vector3,
    frustum: THREE.Frustum | undefined,
    outMap: Map<string, LODChunkPlan>,
  ): void {
    const horizDist = this.computeHorizontalDistance(cameraPos, minX, minZ, size);
    const dist3D = this.compute3DDistance(cameraPos, minX, minZ, size);

    // 1. Distance culling (based on horizontal distance from camera)
    if (horizDist > this.maxViewDistance) {
      return;
    }

    // 2. Frustum culling (always preserve near-radius around camera for fast turns)
    if (
      this.frustumCulling &&
      frustum &&
      horizDist > this.nearKeepRadius &&
      !this.isInFrustum(minX, minZ, size, frustum)
    ) {
      return;
    }

    // 3. Subdivide check
    // Uses 3D distance so altitude (50m, 300m, 1km, 3km) seamlessly controls detail
    if (lodLevel > 0) {
      const splitDist = this.lodDistances[lodLevel - 1] ?? 0;
      if (dist3D < splitDist) {
        const halfSize = size / 2;
        const nextLod = lodLevel - 1;

        // Subdivide into 4 quadrants
        this.processNode(minX, minZ, halfSize, nextLod, cameraPos, frustum, outMap);
        this.processNode(minX + halfSize, minZ, halfSize, nextLod, cameraPos, frustum, outMap);
        this.processNode(minX, minZ + halfSize, halfSize, nextLod, cameraPos, frustum, outMap);
        this.processNode(minX + halfSize, minZ + halfSize, halfSize, nextLod, cameraPos, frustum, outMap);
        return;
      }
    }

    // 4. Leaf node reached
    const chunkX = Math.floor(minX / size);
    const chunkZ = Math.floor(minZ / size);
    const key = `${minX}_${minZ}_${size}_${lodLevel}`;
    const vertexSpacing = size / this.chunkResolution;

    outMap.set(key, {
      key,
      minX,
      minZ,
      size,
      lodLevel,
      chunkX,
      chunkZ,
      distance: dist3D,
      vertexSpacing,
    });
  }

  public setViewDistance(distance: number): void {
    this.maxViewDistance = distance;
    this.lodDistances[this.lodDistances.length - 1] = Math.min(2600, distance * 0.8);
  }

  public setHeightRange(minHeight: number, maxHeight: number): void {
    this.estimatedMinHeight = minHeight;
    this.estimatedMaxHeight = maxHeight;
  }
}
