// Priority flood: start at real water and visit the lowest available rim first.
// Every dry cell receives an acyclic route to water. Small depressions are filled
// to their spill level, instead of excavating a river through the next hillside.
export function drainage(width, height, heights, waters) {
  const size = width * height;
  const downstream = new Int32Array(size).fill(-1);
  const levels = new Float32Array(size);
  const seen = new Uint8Array(size);
  const heap = [];
  const less = (a, b) => levels[a] < levels[b] || (levels[a] === levels[b] && a < b);
  function push(cell) {
    let i = heap.length;
    heap.push(cell);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!less(cell, heap[p])) break;
      heap[i] = heap[p]; i = p;
    }
    heap[i] = cell;
  }
  function pop() {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let c = i * 2 + 1;
        if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++;
        if (!less(heap[c], last)) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
    }
    return top;
  }
  const wet = i => heights[i] <= 0 || (waters[i] > heights[i] + 2 && waters[i] > 5);
  for (let i = 0; i < size; i++) {
    if (wet(i)) { seen[i] = 1; levels[i] = heights[i] <= 0 ? 0 : waters[i]; }
  }
  const visit = (i, x, z) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!(dx || dz) || x + dx < 0 || x + dx >= width || z + dz < 0 || z + dz >= height) continue;
      const next = i + dz * width + dx;
      if (seen[next]) continue;
      seen[next] = 1; downstream[next] = i;
      levels[next] = Math.max(heights[next], levels[i] + 0.05);
      push(next);
    }
  };
  // Only water next to land belongs in the heap; the open sea needs no work.
  for (let i = 0; i < size; i++) {
    if (!wet(i)) continue;
    const x = i % width, z = (i - x) / width;
    let edge = false;
    for (let dz = -1; dz <= 1 && !edge; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && x + dx < width && z + dz >= 0 && z + dz < height && !seen[i + dz * width + dx]) { edge = true; break; }
    }
    if (edge) push(i);
  }
  while (heap.length) {
    const i = pop(), x = i % width;
    visit(i, x, (i - x) / width);
  }
  for (let i = 0; i < size; i++) {
    if (!wet(i) && levels[i] > heights[i]) heights[i] = levels[i];
  }
  return { downstream, levels };
}
