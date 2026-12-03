// Tree test page: numbered new trees so the user can pick favourites,
// drawn with the generator's own Stage, lighting and toon material. Shows triangles per tree.
import * as THREE from 'three';
import { Stage } from './scene.js';
import { Builder } from './builder.js';
import { buildTree } from './nature.js';
import { SEASONS } from './themes.js';
import { makeRng, hash } from './rng.js';
import { loadDetailTextures, toonGradient, makeToon, DETAIL } from './toon.js';
import { smoothTree } from './trees_lowpoly.js';
import { palm, saguaro, barrel, cypress } from './trees_more.js';
import { tieredPine, cloudPine } from './trees_pines.js';

const SEAS = SEASONS.summer;
const gradient = toonGradient();
const mats = {
  solid: makeToon(null, gradient),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true }),
  glassLit: new THREE.MeshStandardMaterial({ vertexColors: true }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  cloud: new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: toonGradient([0.78, 0.9, 1, 1]) }),
};
const stage = new Stage(document.getElementById('view'), mats);

const trees = [
  // label, x, z, build(B, rng). The numbers stay fixed so the user can refer to them.
  ['1 dome, short + full', -15, 40, (B, r) => smoothTree(B, r, { kind: 'dome', height: 0.7, capW: 1.3 })],
  ['2 dome, tall + sparse', -5, 40, (B, r) => smoothTree(B, r, { kind: 'dome', height: 1.6, depth: 1, twist: 1, leaf: '#4fa83a' })],
  ['3 dome, autumn', 5, 40, (B, r) => smoothTree(B, r, { kind: 'dome', spread: 1.3, twist: 0.3, leaf: '#e8962e', bark: '#7a5a48' })],
  ['4 dome, blossom tall', 15, 40, (B, r) => smoothTree(B, r, { kind: 'dome', height: 1.4, capW: 1.2, leaf: '#f4a6c4', bark: '#6a4a44' })],
  ['5 lump, short + full', -15, 30, (B, r) => smoothTree(B, r, { kind: 'lump', height: 0.7, branches: 5, crown: 1.1, leaf: '#4f9a3e', bark: '#9a5a3e' })],
  ['6 lump, tall + sparse', -5, 30, (B, r) => smoothTree(B, r, { kind: 'lump', height: 1.5, branches: 2, twist: 1, leaf: '#5cae45' })],
  ['7 lump', 5, 30, (B, r) => smoothTree(B, r, { kind: 'lump', spread: 1.2, leaf: '#6cbb4c', bark: '#8a5a40' })],
  ['8 lump, autumn', 15, 30, (B, r) => smoothTree(B, r, { kind: 'lump', leaf: '#d8702e', bark: '#8a5a40' })],
  ['9 balloon, short', -15, 20, (B, r) => smoothTree(B, r, { kind: 'balloon', height: 0.7, leaf: '#3fae4a', bark: '#6a4a36' })],
  ['10 balloon, tall', -5, 20, (B, r) => smoothTree(B, r, { kind: 'balloon', height: 1.6, leaf: '#5cb83a', bark: '#6a4a36' })],
  ['11 balloon, wide', 5, 20, (B, r) => smoothTree(B, r, { kind: 'balloon', spread: 1.4, leaf: '#8cc455', bark: '#7a5a40' })],
  ['12 balloon, autumn', 15, 20, (B, r) => smoothTree(B, r, { kind: 'balloon', leaf: '#f2c94c', bark: '#7a5a40' })],
  ['19 cypress', -15, 10, (B, r) => cypress(B, r)],
  ['20 cypress, short', -5, 10, (B, r) => cypress(B, r, { height: 0.6, leaf: '#4a8a4a' })],
  ['21 palm', 5, 10, (B, r) => palm(B, r)],
  ['22 palm, tall', 15, 10, (B, r) => palm(B, r, { height: 1.4 })],
  ['23 date palm', -15, 0, (B, r) => palm(B, r, { kind: 'date' })],
  ['27 olive', -5, 0, (B, r) => smoothTree(B, r, { kind: 'lump', height: 0.75, branches: 5, crown: 0.7, twist: 1, leaf: '#8aa26a', bark: '#7d6e5e' })],
  ['36 acacia', 5, 0, (B, r) => smoothTree(B, r, { kind: 'lump', height: 0.9, branches: 4, spread: 2.2, rise: 0.6, flat: 0.45, crown: 1.3, reach: 0.8, twist: 0.8, leaf: '#8aa83a', bark: '#6a5040' })],
  ['37 acacia, wider', 15, 0, (B, r) => smoothTree(B, r, { kind: 'lump', height: 1.1, branches: 5, spread: 2.6, rise: 0.5, flat: 0.4, crown: 1.15, reach: 0.9, twist: 1, leaf: '#9aac40', bark: '#5a4436' })],
  ['38 cactus', -15, -10, (B, r) => saguaro(B, r)],
  ['39 cactus, tall', -5, -10, (B, r) => saguaro(B, r, { height: 1.35, arms: 3 })],
  ['40 barrel cactus', 5, -10, (B, r) => barrel(B, r)],
  ['42 pine, tall + slim', 15, -10, (B, r) => tieredPine(B, r, { height: 1.35, width: 0.75, tiers: 6 })],
  ['45 spruce, deep lobes', -15, -20, (B, r) => tieredPine(B, r, { height: 1.3, tiers: 8, lobes: 6, notch: 0.6, droop: 0.5, tall: 0.5, bare: 0.18, width: 0.95, leaf: '#9ad050', dark: '#3c7a3c', bark: '#b8742e' })],
  ['46 spruce, tall + bare', -5, -20, (B, r) => tieredPine(B, r, { height: 1.55, tiers: 6, lobes: 6, notch: 0.6, droop: 0.5, tall: 0.5, bare: 0.45, width: 0.75, leaf: '#9ad050', dark: '#3c7a3c', bark: '#b8742e' })],
  ['48 cloud pine', 5, -20, (B, r) => cloudPine(B, r)],
  ['50 cloud pine, low + leaning', 15, -20, (B, r) => cloudPine(B, r, { height: 0.8, low: 0.3, branches: 6, bend: 1.4, reach: 1.3, leaf: '#4a7a46' })],
];

const group = new THREE.Group();
const ground = new THREE.Mesh(new THREE.CircleGeometry(160, 48).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: SEAS.grass, gradientMap: gradient }));
ground.receiveShadow = true;
group.add(ground);
const labels = [], shots = [];
// each tree's random variation is tied to its number, so a tree the user picked never changes.
// These pines were picked while they had other list places, so they keep the seed they had then.
const SEED = { 42: 24, 45: 27, 46: 28, 48: 30, 50: 32 };
trees.forEach(([name, x, z, build]) => {
  const num = parseInt(name);
  const B = new Builder(makeRng(hash(7, 'tree', SEED[num] ?? num - 1)));
  B.ao = 0;
  B.push(x, 0, z);
  build(B, B.rng);
  B.pop();
  const tris = B.vertexCount() / 3;
  const mesh = B.finish(mats);
  group.add(mesh);
  shots.push({ mesh, name, x, z, tris });
  const el = document.createElement('div');
  el.className = 'tag';
  el.textContent = `${name}  (${tris} triangles)`;
  document.body.append(el);
  labels.push({ el, p: new THREE.Vector3(x, -0.2, z + 3.5) });
});

const dummyGlow = { material: { uniforms: { uOpacity: { value: 0 }, uScale: { value: 1 } } } };
const world = { group, glows: dummyGlow, beams: [], spinners: [], waterMats: [], smoke: null, terrain: { sample: () => 0 } };
const L = { E: 200, R: 12 };
stage.makeClouds(L.E, makeRng(1));
stage.hour = 16.5;
stage.setWorld(world, L, false);
stage.controls.target.set(0, 2, 0);
stage.camera.position.set(0, 40, 85);
stage.controls.update();
window.__trees = { stage };

loadDetailTextures().then(t => { DETAIL.value = t; });

const _v = new THREE.Vector3();
(function place() {
  const w = innerWidth, h = innerHeight;
  for (const { el, p } of labels) {
    _v.copy(p).project(stage.camera);
    el.style.transform = `translate(-50%, 0) translate(${(_v.x * 0.5 + 0.5) * w}px, ${(-_v.y * 0.5 + 0.5) * h}px)`;
    el.style.display = _v.z < 1 ? '' : 'none';
  }
  requestAnimationFrame(place);
})();

// ?sheet: draw every tree on its own into one numbered picture grid (easier to compare and pick)
const sheetArg = new URLSearchParams(location.search).get('sheet');
if (sheetArg !== null) {
  if (sheetArg) { const from = +sheetArg; for (let i = shots.length - 1; i >= 0; i--) if (parseInt(shots[i].name) < from) { shots[i].mesh.visible = false; shots.splice(i, 1); } }
  for (const { el } of labels) el.remove();
  labels.length = 0;
  const S = 420, cols = 4, rows = Math.ceil(shots.length / cols);
  const sheet = document.createElement('canvas');
  sheet.width = cols * S; sheet.height = rows * S;
  const g = sheet.getContext('2d');
  const r = stage.renderer;
  r.setAnimationLoop(null);
  stage.resize = () => {};   // keep the picture size fixed while drawing
  stage.clouds.visible = false;
  stage.rayOpts.on = false; stage.rays.visible = false;
  const draw = () => shots.forEach((t, i) => {
    r.setPixelRatio(1); r.setSize(S, S, false);
    stage.camera.aspect = 1; stage.camera.updateProjectionMatrix();
    for (const o of shots) o.mesh.visible = o === t;
    // same distance for every tree, so heights compare fairly
    stage.controls.target.set(t.x, 4.8, t.z);
    stage.camera.position.set(t.x + 5, 7.5, t.z + 19);
    stage.controls.update(); stage.placeSun(true);
    r.render(stage.scene, stage.camera);
    const cx = (i % cols) * S, cy = Math.floor(i / cols) * S;
    g.drawImage(r.domElement, cx, cy);
    g.fillStyle = '#fffaf0'; g.fillRect(cx + 8, cy + 8, 260, 52);
    g.fillStyle = '#3b3226'; g.font = 'bold 20px system-ui';
    g.fillText(`${t.name}`, cx + 16, cy + 31);
    g.font = '14px system-ui'; g.fillText(`${t.tris} triangles`, cx + 16, cy + 51);
  });
  setTimeout(() => {
    draw();
    document.getElementById('view').replaceChildren(sheet);
    Object.assign(sheet.style, { width: '100%', height: 'auto', display: 'block' });
    document.body.style.overflow = 'auto';
    document.title = 'Tree Test sheet ready';
  }, 1500);
}
