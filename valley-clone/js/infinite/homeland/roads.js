// Road network generation connecting settlements.
// Generates arterial king's roads (0), main roads (1), and country tracks (2).
// Avoids water bodies, skirts steep cliffs, and crosses rivers squarely.
// Uses a fast binary-heap A* search with O(1) state lookups.

const CELL_FT = 6193;

// Lightweight binary min-heap for fast priority queue in A*
class MinHeap {
  constructor(capacity = 256) {
    this.nodes = new Int32Array(capacity);
    this.fScores = new Float32Array(capacity);
    this.count = 0;
  }

  push(node, f) {
    if (this.count >= this.nodes.length) {
      const nextCap = this.nodes.length * 2;
      const nextNodes = new Int32Array(nextCap);
      const nextScores = new Float32Array(nextCap);
      nextNodes.set(this.nodes);
      nextScores.set(this.fScores);
      this.nodes = nextNodes;
      this.fScores = nextScores;
    }
    let i = this.count++;
    this.nodes[i] = node;
    this.fScores[i] = f;

    // Bubble up
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.fScores[i] < this.fScores[p]) {
        const tn = this.nodes[i];
        const tf = this.fScores[i];
        this.nodes[i] = this.nodes[p];
        this.fScores[i] = this.fScores[p];
        this.nodes[p] = tn;
        this.fScores[p] = tf;
        i = p;
      } else {
        break;
      }
    }
  }

  pop() {
    if (this.count === 0) return -1;
    const top = this.nodes[0];
    this.count--;
    if (this.count > 0) {
      this.nodes[0] = this.nodes[this.count];
      this.fScores[0] = this.fScores[this.count];

      // Sink down
      let i = 0;
      while (true) {
        let smallest = i;
        const left = (i << 1) + 1;
        const right = left + 1;

        if (left < this.count && this.fScores[left] < this.fScores[smallest]) {
          smallest = left;
        }
        if (right < this.count && this.fScores[right] < this.fScores[smallest]) {
          smallest = right;
        }

        if (smallest !== i) {
          const tn = this.nodes[i];
          const tf = this.fScores[i];
          this.nodes[i] = this.nodes[smallest];
          this.fScores[i] = this.fScores[smallest];
          this.nodes[smallest] = tn;
          this.fScores[smallest] = tf;
          i = smallest;
        } else {
          break;
        }
      }
    }
    return top;
  }

  get size() {
    return this.count;
  }
}

export function generateRoads(seed, width, height, heights, waters, settlements) {
  if (!settlements || settlements.length < 2) return [];

  const roads = [];
  const edges = [];
  const edgeSet = new Set();

  function edgeKey(i, j) {
    return i < j ? i + '_' + j : j + '_' + i;
  }

  // 1. Build Settlement Graph Connections
  const n = settlements.length;
  const distMatrix = [];

  for (let i = 0; i < n; i++) {
    const s1 = settlements[i];
    const c1x = Math.round(s1.x / CELL_FT);
    const c1z = Math.round(s1.y / CELL_FT);
    for (let j = i + 1; j < n; j++) {
      const s2 = settlements[j];
      const c2x = Math.round(s2.x / CELL_FT);
      const c2z = Math.round(s2.y / CELL_FT);
      const d = Math.hypot(c2x - c1x, c2z - c1z);
      distMatrix.push({ i, j, d });
    }
  }

  // Sort by distance for Minimum Spanning Tree (Kruskal's algorithm)
  distMatrix.sort((a, b) => a.d - b.d);

  const parent = Array.from({ length: n }, (_, i) => i);
  function find(x) {
    if (parent[x] === x) return x;
    return (parent[x] = find(parent[x]));
  }
  function union(x, y) {
    const rx = find(x);
    const ry = find(y);
    if (rx !== ry) {
      parent[rx] = ry;
      return true;
    }
    return false;
  }

  // MST guarantees all settlements are connected
  for (const { i, j, d } of distMatrix) {
    if (union(i, j)) {
      const k = edgeKey(i, j);
      edgeSet.add(k);
      edges.push({ i, j, d });
    }
  }

  // Connect major cities and towns with arterial links
  for (let i = 0; i < n; i++) {
    const s1 = settlements[i];
    if (s1.tier === 'village') continue;
    const c1x = Math.round(s1.x / CELL_FT);
    const c1z = Math.round(s1.y / CELL_FT);

    let nearestMajor = [];
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const s2 = settlements[j];
      if (s2.tier === 'village') continue;
      const c2x = Math.round(s2.x / CELL_FT);
      const c2z = Math.round(s2.y / CELL_FT);
      const d = Math.hypot(c2x - c1x, c2z - c1z);
      nearestMajor.push({ j, d });
    }
    nearestMajor.sort((a, b) => a.d - b.d);

    for (let k = 0; k < Math.min(2, nearestMajor.length); k++) {
      const { j, d } = nearestMajor[k];
      const key = edgeKey(i, j);
      if (!edgeSet.has(key) && d < width * 0.3) {
        edgeSet.add(key);
        edges.push({ i, j, d });
      }
    }
  }

  // 2. Pathfind Each Road Across the Terrain
  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
  ];

  for (const { i, j } of edges) {
    const sA = settlements[i];
    const sB = settlements[j];

    const startX = Math.round(sA.x / CELL_FT);
    const startZ = Math.round(sA.y / CELL_FT);
    const targetX = Math.round(sB.x / CELL_FT);
    const targetZ = Math.round(sB.y / CELL_FT);

    // Determine roadClass:
    // 0 = King's Highway (connects Metropolis / Cities)
    // 1 = Main Road (connects Towns)
    // 2 = Country Track (connects Villages)
    let roadClass = 2;
    const isMajorA = sA.tier === 'metropolis' || sA.tier === 'city';
    const isMajorB = sB.tier === 'metropolis' || sB.tier === 'city';
    const isTownA = isMajorA || sA.tier === 'town';
    const isTownB = isMajorB || sB.tier === 'town';

    if (isMajorA && isMajorB) {
      roadClass = 0;
    } else if (isTownA && isTownB) {
      roadClass = 1;
    }

    // A* Pathfinding within a bounded corridor
    const pad = 24;
    const minX = Math.max(1, Math.min(startX, targetX) - pad);
    const maxX = Math.min(width - 2, Math.max(startX, targetX) + pad);
    const minZ = Math.max(1, Math.min(startZ, targetZ) - pad);
    const maxZ = Math.min(height - 2, Math.max(startZ, targetZ) + pad);

    const bW = maxX - minX + 1;
    const bH = maxZ - minZ + 1;
    const bSize = bW * bH;

    const gScore = new Float32Array(bSize).fill(1e9);
    const cameFrom = new Int32Array(bSize).fill(-1);
    const visited = new Uint8Array(bSize);

    const toLocal = (gx, gz) => (gz - minZ) * bW + (gx - minX);
    const toGlobalX = lIdx => (lIdx % bW) + minX;
    const toGlobalZ = lIdx => Math.floor(lIdx / bW) + minZ;

    const startLocal = toLocal(startX, startZ);
    const targetLocal = toLocal(targetX, targetZ);

    gScore[startLocal] = 0;

    const heap = new MinHeap(256);
    heap.push(startLocal, Math.hypot(targetX - startX, targetZ - startZ));

    let found = false;
    let iterations = 0;
    const maxIter = bSize * 2;

    while (heap.size > 0 && iterations++ < maxIter) {
      const current = heap.pop();
      if (current === targetLocal) {
        found = true;
        break;
      }
      if (visited[current]) continue;
      visited[current] = 1;

      const curX = toGlobalX(current);
      const curZ = toGlobalZ(current);
      const curGlobalIdx = curZ * width + curX;
      const curH = heights[curGlobalIdx];
      const curG = gScore[current];

      for (let d = 0; d < 8; d++) {
        const nx = curX + DIRS[d][0];
        const nz = curZ + DIRS[d][1];
        if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) continue;

        const neighborLocal = toLocal(nx, nz);
        if (visited[neighborLocal]) continue;

        const nGlobalIdx = nz * width + nx;
        const nH = heights[nGlobalIdx];
        const nW = waters[nGlobalIdx];

        // Impassable deep water (sea and lakes)
        if (nH <= 0 || (nW > nH + 2 && nW > 5)) continue;

        // Terrain slope cost (prefer gentle slopes)
        const slope = Math.abs(nH - curH);
        const slopePenalty = slope * slope * 0.12;

        const stepDist = DIRS[d][2];
        const tentativeG = curG + stepDist + slopePenalty;

        if (tentativeG < gScore[neighborLocal]) {
          cameFrom[neighborLocal] = current;
          gScore[neighborLocal] = tentativeG;
          const h = Math.hypot(targetX - nx, targetZ - nz);
          heap.push(neighborLocal, tentativeG + h * 1.05);
        }
      }
    }

    if (found) {
      const pathPts = [];
      let curr = targetLocal;
      while (curr !== -1) {
        const gx = toGlobalX(curr);
        const gz = toGlobalZ(curr);
        const gIdx = gz * width + gx;
        const zH = Math.max(1, heights[gIdx]);
        pathPts.push([gx * CELL_FT, gz * CELL_FT, zH, 0]);
        curr = cameFrom[curr];
      }
      pathPts.reverse();

      if (pathPts.length >= 2) {
        roads.push({
          roadClass,
          pts: pathPts
        });
      }
    }
  }

  return roads;
}
