// Compact an indexed detail level without changing its triangles, normals, colours
// or material groups. Simplifying only the index otherwise uploads the full tree.
import * as THREE from 'three';

export function compactTreeGeometry(source) {
  if (!source.index) return source;
  const oldIndex = source.index.array, remap = new Map(), used = [];
  for (const old of oldIndex) if (!remap.has(old)) {
    remap.set(old, used.length); used.push(old);
  }
  if (used.length === source.attributes.position.count) return source;
  const geometry = new THREE.BufferGeometry();
  const index = used.length <= 65535 ? new Uint16Array(oldIndex.length) : new Uint32Array(oldIndex.length);
  for (let i = 0; i < oldIndex.length; i++) index[i] = remap.get(oldIndex[i]);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const original = attribute.isInterleavedBufferAttribute ? attribute.data.array : attribute.array;
    const values = new original.constructor(used.length * attribute.itemSize);
    for (let i = 0; i < used.length; i++) {
      const offset = attribute.isInterleavedBufferAttribute
        ? used[i] * attribute.data.stride + attribute.offset : used[i] * attribute.itemSize;
      for (let c = 0; c < attribute.itemSize; c++) values[i * attribute.itemSize + c] = original[offset + c];
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize, attribute.normalized));
  }
  for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
  geometry.userData = { ...source.userData, shared: true };
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

const smooth = (a, b, value) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Same painted-leaf palette as the close shader. At far distance its small
// pigment islands are baked into the surviving vertices once, rather than
// evaluating five sine functions and bark textures for every covered pixel.
export function bakeFarTreePalette(source) {
  const geometry = new THREE.BufferGeometry();
  geometry.index = source.index;
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
  geometry.boundingBox = source.boundingBox; geometry.boundingSphere = source.boundingSphere;
  geometry.userData = { ...source.userData, shared: true, farCanopy: true };
  const position = source.attributes.position, color = source.attributes.color, wood = source.attributes.wood;
  const values = new Float32Array(color.count * 3);
  for (let i = 0; i < color.count; i++) {
    const base = [color.getX(i), color.getY(i), color.getZ(i)];
    if (wood?.getX(i) < .5) {
      const green = base[1] >= base[0] * 1.02 && base[1] >= base[2] * 1.05 ? .86 : 0;
      const value = base[0] * .2126 + base[1] * .7152 + base[2] * .0722;
      const vt = smooth(.06, .42, value), low = smooth(0, .55, vt), high = smooth(.5, 1, vt);
      const dark = [.022, .105, .082], middle = [.085, .30, .08], light = [.30, .48, .10];
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const islands = Math.sin(x * 1.15 + Math.sin(z * .94)) * Math.sin(y * 1.37 + Math.sin(z * .8));
      const paint = .9 + .13 * smooth(-.28, -.18, islands) + .1 * smooth(.38, .48, islands);
      for (let c = 0; c < 3; c++) {
        const pigment = (dark[c] + (middle[c] - dark[c]) * low) * (1 - high) + light[c] * high;
        base[c] = (base[c] + (pigment - base[c]) * green) * paint;
      }
    }
    values.set(base, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return geometry;
}
