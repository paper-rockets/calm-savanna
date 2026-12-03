import * as THREE from 'three';
import { ITerrainWorld, QualitySettings } from '../types';
import { generateFoliageForCell, TreeInstanceData } from './foliage-generator';

interface CellCacheEntry {
  key: string;
  cx: number;
  cz: number;
  bounds: THREE.Box3;
  instances: TreeInstanceData[];
  lastUsedFrame: number;
}

/**
 * Creates low-poly stylized tree geometries for each LOD level.
 * Inlines vertex colors: trunk vertices are tinted brown, canopy vertices are white/greenish.
 */
function createLowPolyTreeGeometry(lod: 0 | 1 | 2, archetype: number = 0): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  let indexOffset = 0;

  function appendGeometry(
    geom: THREE.BufferGeometry,
    transformMatrix: THREE.Matrix4,
    colorR: number,
    colorG: number,
    colorB: number,
  ) {
    const posAttr = geom.getAttribute('position');
    const normAttr = geom.getAttribute('normal');
    const indexAttr = geom.getIndex();

    const normalMatrix = new THREE.Matrix3().getNormalMatrix(transformMatrix);

    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(transformMatrix);
      positions.push(v.x, v.y, v.z);

      if (normAttr) {
        n.fromBufferAttribute(normAttr, i).applyMatrix3(normalMatrix).normalize();
        normals.push(n.x, n.y, n.z);
      } else {
        normals.push(0, 1, 0);
      }

      colors.push(colorR, colorG, colorB);
    }

    if (indexAttr) {
      for (let i = 0; i < indexAttr.count; i++) {
        indices.push(indexAttr.getX(i) + indexOffset);
      }
    } else {
      for (let i = 0; i < posAttr.count; i++) {
        indices.push(i + indexOffset);
      }
    }

    indexOffset += posAttr.count;
  }

  // Trunk color: earthy bark brown
  const trunkR = 0.35, trunkG = 0.24, trunkB = 0.16;
  // Canopy base color: neutral light green tint
  const leafR = 0.85, leafG = 1.0, leafB = 0.82;

  const mat = new THREE.Matrix4();

  if (lod === 0) {
    // LOD 0: Detailed stylized low-poly model (~110 triangles)
    if (archetype === 1) {
      // Tall meadow tree
      const trunkGeom = new THREE.CylinderGeometry(0.12, 0.22, 1.8, 5);
      mat.makeTranslation(0, 0.9, 0);
      appendGeometry(trunkGeom, mat, trunkR, trunkG, trunkB);
      trunkGeom.dispose();

      const crownGeom1 = new THREE.IcosahedronGeometry(0.7, 0);
      mat.makeTranslation(0, 1.9, 0);
      appendGeometry(crownGeom1, mat, leafR, leafG, leafB);
      crownGeom1.dispose();

      const crownGeom2 = new THREE.IcosahedronGeometry(0.5, 0);
      mat.makeTranslation(0, 2.35, 0);
      appendGeometry(crownGeom2, mat, leafR * 1.05, leafG * 1.05, leafB * 1.05);
      crownGeom2.dispose();
    } else if (archetype === 2) {
      // Compact copse shrub
      const trunkGeom = new THREE.CylinderGeometry(0.1, 0.18, 0.8, 5);
      mat.makeTranslation(0, 0.4, 0);
      appendGeometry(trunkGeom, mat, trunkR, trunkG, trunkB);
      trunkGeom.dispose();

      const crownGeom = new THREE.DodecahedronGeometry(0.75, 0);
      mat.makeTranslation(0, 0.85, 0);
      appendGeometry(crownGeom, mat, leafR, leafG, leafB);
      crownGeom.dispose();
    } else {
      // Broad oak / deciduous (3-blob canopy)
      const trunkGeom = new THREE.CylinderGeometry(0.15, 0.26, 1.3, 5);
      mat.makeTranslation(0, 0.65, 0);
      appendGeometry(trunkGeom, mat, trunkR, trunkG, trunkB);
      trunkGeom.dispose();

      const crown1 = new THREE.IcosahedronGeometry(0.72, 0);
      mat.makeTranslation(0, 1.45, 0);
      appendGeometry(crown1, mat, leafR, leafG, leafB);
      crown1.dispose();

      const crown2 = new THREE.IcosahedronGeometry(0.55, 0);
      mat.makeTranslation(-0.25, 1.35, 0.15);
      appendGeometry(crown2, mat, leafR * 0.95, leafG * 0.95, leafB * 0.95);
      crown2.dispose();

      const crown3 = new THREE.IcosahedronGeometry(0.52, 0);
      mat.makeTranslation(0.22, 1.32, -0.18);
      appendGeometry(crown3, mat, leafR * 1.02, leafG * 1.02, leafB * 1.02);
      crown3.dispose();
    }
  } else if (lod === 1) {
    // LOD 1: Simplified mid-range model (~30 triangles)
    const trunkGeom = new THREE.CylinderGeometry(0.14, 0.22, 1.2, 4);
    mat.makeTranslation(0, 0.6, 0);
    appendGeometry(trunkGeom, mat, trunkR, trunkG, trunkB);
    trunkGeom.dispose();

    const crownGeom = new THREE.IcosahedronGeometry(0.8, 0);
    mat.makeTranslation(0, 1.4, 0);
    appendGeometry(crownGeom, mat, leafR, leafG, leafB);
    crownGeom.dispose();
  } else {
    // LOD 2: Ultra low-poly diamond / cone for distant hills (~14 triangles)
    const diamondGeom = new THREE.ConeGeometry(0.75, 2.0, 5);
    mat.makeTranslation(0, 1.0, 0);
    appendGeometry(diamondGeom, mat, leafR * 0.9, leafG * 0.9, leafB * 0.9);
    diamondGeom.dispose();
  }

  const mergedGeom = new THREE.BufferGeometry();
  mergedGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mergedGeom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  mergedGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mergedGeom.setIndex(indices);

  // Compute bounding sphere for culling
  mergedGeom.computeBoundingSphere();

  return mergedGeom;
}

export class InstancedFoliage {
  readonly group: THREE.Group;
  private world: ITerrainWorld;
  private quality: QualitySettings;

  // 3 InstancedMeshes: one for each LOD level across the entire scene
  private lodMeshes: THREE.InstancedMesh[] = [];
  private maxInstancesPerLod = [6000, 8000, 10000];

  // Matrices and color buffers
  private dummyMatrix = new THREE.Matrix4();
  private dummyEuler = new THREE.Euler();
  private dummyQuaternion = new THREE.Quaternion();
  private dummyScale = new THREE.Vector3();
  private dummyPosition = new THREE.Vector3();
  private dummyColor = new THREE.Color();

  // Cell cache: keyed by "cellX_cellZ_seed"
  private cellCache = new Map<string, CellCacheEntry>();
  private readonly cellSize = 64; // 64m grid cells
  private currentFrame = 0;
  private lastUpdatePos = new THREE.Vector3(Infinity, Infinity, Infinity);

  // Frustum culling
  private frustum = new THREE.Frustum();
  private projScreenMatrix = new THREE.Matrix4();

  // Stats
  private activeCountLOD = [0, 0, 0];
  private totalTriangles = 0;

  constructor(world: ITerrainWorld, quality?: QualitySettings) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'InstancedFoliage';

    this.quality = quality ?? {
      name: 'balanced',
      clipmapLevels: 5,
      chunkResolution: 64,
      viewDistance: 800,
      maxTriangles: 150000,
      vegetationDensityMultiplier: 1.0,
      shadowsEnabled: true,
      pixelRatio: 1.0,
    };

    this.initMeshes();
  }

  private initMeshes() {
    // Clean up existing meshes
    for (const mesh of this.lodMeshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.lodMeshes = [];

    // Shared stylized foliage material
    // Soft diffuse shading with vertex colors and subtle ambient light
    const createMaterial = () =>
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        reflectivity: 0.1,
        fog: true,
      });

    // Create 3 LOD InstancedMeshes
    for (let lod = 0; lod < 3; lod++) {
      const geom = createLowPolyTreeGeometry(lod as 0 | 1 | 2);
      const capacity = this.maxInstancesPerLod[lod];

      const instMesh = new THREE.InstancedMesh(geom, createMaterial(), capacity);
      instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      instMesh.count = 0;
      instMesh.castShadow = lod === 0 && this.quality.shadowsEnabled;
      instMesh.receiveShadow = false;
      instMesh.frustumCulled = false; // We perform our own chunk/cell level frustum culling

      // Initialize color attribute
      const colors = new Float32Array(capacity * 3);
      for (let i = 0; i < capacity * 3; i++) colors[i] = 1.0;
      instMesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
      instMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

      this.lodMeshes.push(instMesh);
      this.group.add(instMesh);
    }
  }

  public setQuality(quality: QualitySettings): void {
    const prevShadows = this.quality.shadowsEnabled;
    this.quality = quality;

    if (this.lodMeshes[0] && prevShadows !== quality.shadowsEnabled) {
      this.lodMeshes[0].castShadow = quality.shadowsEnabled;
    }

    this.clearCache();
  }

  public clearCache(): void {
    this.cellCache.clear();
    this.lastUpdatePos.set(Infinity, Infinity, Infinity);
    for (const mesh of this.lodMeshes) {
      mesh.count = 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.activeCountLOD = [0, 0, 0];
    this.totalTriangles = 0;
  }

  public clear(): void {
    this.clearCache();
  }

  private getOrGenerateCell(cx: number, cz: number): CellCacheEntry {
    const key = `${cx}_${cz}_${this.world.config.seed}`;
    let entry = this.cellCache.get(key);

    if (!entry) {
      const minX = cx * this.cellSize;
      const minZ = cz * this.cellSize;
      const instances = generateFoliageForCell(
        this.world,
        minX,
        minZ,
        this.cellSize,
        this.quality.vegetationDensityMultiplier,
      );

      // Compute bounding box
      let minY = 99999, maxY = -99999;
      if (instances.length === 0) {
        minY = 0;
        maxY = 50;
      } else {
        for (const inst of instances) {
          if (inst.y < minY) minY = inst.y;
          if (inst.y + inst.scaleY > maxY) maxY = inst.y + inst.scaleY;
        }
      }

      const bounds = new THREE.Box3(
        new THREE.Vector3(minX, minY - 1, minZ),
        new THREE.Vector3(minX + this.cellSize, maxY + 5, minZ + this.cellSize),
      );

      entry = {
        key,
        cx,
        cz,
        bounds,
        instances,
        lastUsedFrame: this.currentFrame,
      };

      this.cellCache.set(key, entry);
    } else {
      entry.lastUsedFrame = this.currentFrame;
    }

    return entry;
  }

  /**
   * Main per-frame update loop.
   * Performs camera-relative cell query, frustum culling, and LOD ring assignment.
   */
  public update(camera: THREE.Camera, forceUpdate: boolean = false): void {
    // 0 overhead when vegetation is disabled per owner directive (120 FPS target)
    const vegDensity = (this.world.config.vegetationDensity ?? 0) * (this.quality.vegetationDensityMultiplier ?? 1.0);
    if (vegDensity <= 0.001) {
      if (this.getVisibleTreeCount() > 0) {
        this.clear();
      }
      return;
    }

    this.currentFrame++;

    // Only recompute if camera has moved more than 3.5m or forced
    const camPos = camera.position;
    const distMoved = camPos.distanceTo(this.lastUpdatePos);
    if (!forceUpdate && distMoved < 3.5) {
      return;
    }
    this.lastUpdatePos.copy(camPos);

    // Update Frustum
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    // View distance thresholds based on quality
    const maxDist = Math.min(this.quality.viewDistance * 0.9, 1200);
    const lod0Dist = Math.min(180, maxDist * 0.25);
    const lod1Dist = Math.min(480, maxDist * 0.55);

    const cellRadius = Math.ceil(maxDist / this.cellSize);
    const centerCellX = Math.floor(camPos.x / this.cellSize);
    const centerCellZ = Math.floor(camPos.z / this.cellSize);

    // Counters for writing into instanced buffers
    const counts = [0, 0, 0];
    const limits = this.maxInstancesPerLod;

    // Collect cells around the camera
    for (let dx = -cellRadius; dx <= cellRadius; dx++) {
      for (let dz = -cellRadius; dz <= cellRadius; dz++) {
        const cx = centerCellX + dx;
        const cz = centerCellZ + dz;

        // Approximate cell distance
        const cellCenterX = (cx + 0.5) * this.cellSize;
        const cellCenterZ = (cz + 0.5) * this.cellSize;
        const distSq = (cellCenterX - camPos.x) ** 2 + (cellCenterZ - camPos.z) ** 2;

        if (distSq > maxDist * maxDist) continue;

        const cell = this.getOrGenerateCell(cx, cz);
        if (cell.instances.length === 0) continue;

        // Frustum culling
        if (!this.frustum.intersectsBox(cell.bounds)) {
          continue;
        }

        const dist = Math.sqrt(distSq);
        let lod = 2;
        if (dist < lod0Dist) lod = 0;
        else if (dist < lod1Dist) lod = 1;

        const targetMesh = this.lodMeshes[lod];
        let count = counts[lod];
        const limit = limits[lod];

        for (let i = 0; i < cell.instances.length; i++) {
          if (count >= limit) break;

          const tree = cell.instances[i];

          // Compute matrix
          this.dummyPosition.set(tree.x, tree.y, tree.z);
          this.dummyEuler.set(tree.rotX, tree.rotY, tree.rotZ, 'YXZ');
          this.dummyQuaternion.setFromEuler(this.dummyEuler);
          this.dummyScale.set(tree.scaleX, tree.scaleY, tree.scaleZ);

          this.dummyMatrix.compose(this.dummyPosition, this.dummyQuaternion, this.dummyScale);
          targetMesh.setMatrixAt(count, this.dummyMatrix);

          // Compute color tint
          this.dummyColor.setRGB(tree.r, tree.g, tree.b);
          targetMesh.setColorAt(count, this.dummyColor);

          count++;
        }

        counts[lod] = count;
      }
    }

    // Update GPU buffers
    for (let lod = 0; lod < 3; lod++) {
      const mesh = this.lodMeshes[lod];
      mesh.count = counts[lod];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.activeCountLOD[lod] = counts[lod];
    }

    // Triangle count calculation
    this.totalTriangles =
      counts[0] * 110 + counts[1] * 32 + counts[2] * 14;

    // Periodic cache eviction (keep cache under 1500 cells)
    if (this.currentFrame % 300 === 0 && this.cellCache.size > 1500) {
      for (const [key, entry] of this.cellCache.entries()) {
        if (this.currentFrame - entry.lastUsedFrame > 600) {
          this.cellCache.delete(key);
        }
      }
    }
  }

  public getVisibleTreeCount(): number {
    return this.activeCountLOD[0] + this.activeCountLOD[1] + this.activeCountLOD[2];
  }

  public getTriangleCount(): number {
    return this.totalTriangles;
  }

  public dispose(): void {
    for (const mesh of this.lodMeshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.lodMeshes = [];
    this.cellCache.clear();
  }
}
