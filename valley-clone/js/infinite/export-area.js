// Save part of the infinite world as 3D files: every chunk is its own named piece (chunk_x_z),
// and the chunk numbers are the world position, so neighbouring saves line up exactly.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { chunkGeometry, CHUNK } from './chunks.js';
import { SEA } from './land.js';

function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

// colours as 8-bit numbers keep the file small
function slim(g) {
  g.deleteAttribute('aMix');
  g.deleteAttribute('aField');
  g.deleteAttribute('aRockD');
  g.deleteAttribute('aSandD');
  const c = g.attributes.color, q = new Uint8Array(c.count * 4);
  for (let i = 0; i < c.count; i++) { for (let j = 0; j < 3; j++) q[i * 4 + j] = Math.round(Math.min(1, Math.max(0, c.array[i * 3 + j])) * 255); q[i * 4 + 3] = 255; }
  g.setAttribute('color', new THREE.BufferAttribute(q, 4, true));
  return g;
}
const painted = new THREE.MeshStandardMaterial({ name: 'ground', vertexColors: true, roughness: 1, metalness: 0 });
const sea = new THREE.MeshStandardMaterial({ name: 'water', color: '#3fb0cc', roughness: 0.25, metalness: 0, transparent: true, opacity: 0.8 });

function seaPiece(cx, cz) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(CHUNK, CHUNK), sea);
  m.rotation.x = -Math.PI / 2; m.position.set((cx + 0.5) * CHUNK, SEA, (cz + 0.5) * CHUNK); m.name = `sea_${cx}_${cz}`;
  return m;
}
function chunkMesh(land, cx, cz, res) {
  const m = new THREE.Mesh(slim(chunkGeometry(land, cx, cz, res)), painted);
  m.name = `chunk_${cx}_${cz}`;
  return m;
}
async function toGLB(root) {
  try { return await new GLTFExporter().parseAsync(root, { binary: true }); }
  finally { root.traverse(o => { if (o.isMesh && o.geometry && !(o.geometry.type === 'PlaneGeometry')) o.geometry.dispose(); }); }
}

// area = how many chunks each way from the camera's chunk (1 = 3x3), res = squares per chunk side
export async function exportArea(land, cam, area, res, asZip) {
  const ccx = Math.floor(cam.x / CHUNK), ccz = Math.floor(cam.z / CHUNK);
  const name = `world_${land.seed}_${ccx}_${ccz}_r${area}`;
  const cells = [];
  for (let dz = -area; dz <= area; dz++) for (let dx = -area; dx <= area; dx++) cells.push([ccx + dx, ccz + dz]);
  if (!asZip) {
    const root = new THREE.Group(); root.name = name;
    const g = new THREE.Group(); g.name = 'terrain'; const w = new THREE.Group(); w.name = 'water';
    for (const [cx, cz] of cells) { g.add(chunkMesh(land, cx, cz, res)); w.add(seaPiece(cx, cz)); }
    root.add(g, w);
    const glb = await toGLB(root);
    download(new Blob([glb], { type: 'model/gltf-binary' }), name + '.glb');
    return `Saved ${cells.length} chunks (${(glb.byteLength / 1e6).toFixed(1)} MB, ${CHUNK * (2 * area + 1)} m wide)`;
  }
  const files = {};
  for (const [cx, cz] of cells) {
    const root = new THREE.Group(); root.name = `chunk_${cx}_${cz}`;
    root.add(chunkMesh(land, cx, cz, res), seaPiece(cx, cz));
    // each file is placed at its true world position, so dropping them all in one scene rebuilds the land
    files[`chunk_${cx}_${cz}.glb`] = new Uint8Array(await toGLB(root));
  }
  const { zipSync } = await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js');
  const zip = zipSync(files, { level: 6 });
  download(new Blob([zip], { type: 'application/zip' }), name + '_chunks.zip');
  return `Saved ${cells.length} chunk files (${(zip.byteLength / 1e6).toFixed(1)} MB zip)`;
}
