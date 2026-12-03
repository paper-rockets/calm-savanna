// Builds painted cloud meshes away from the game's main thread (painted-cloud-shape.js buildCloudMesh).
import { billowData, buildCloudMesh } from './painted-cloud-shape.js';

const data = billowData();
// the main thread needs the billows too (the mist test); it gets a copy instead of making them itself (~1 s)
self.postMessage({ billows: data.slice() });
self.onmessage = (e) => {
  const { job, cloud, sun, cells } = e.data;
  const t0 = performance.now();
  const m = buildCloudMesh(cloud, data, sun, cells);
  m.ms = performance.now() - t0;
  self.postMessage({ job, mesh: m }, [m.position.buffer, m.normal.buffer, m.ns.buffer, m.bake.buffer, m.index.buffer]);
};
