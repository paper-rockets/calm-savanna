import * as THREE from 'three';
import { SAVANNA2_START_ANGLE } from './savanna2-land.js';
import { SAVANNA2_OPENING_LENS } from './savanna-painted.js';
import { fbm, smooth } from './valley-shape.js';

// Crest heights picked from the opening reference, in top-down screen coordinates.
// Each profile is built into a deep, folded slope at its own world distance.
// 2026-11-17 (plan step 2, measured on ref-6): three long LOW ranges, one broad soft peak in the back range a little
// left of centre; near range a thin dark blue-grey band, middle range lavender-grey, back range pale blue-lavender.
// Colours are picked so that after the game's colour grade they read as ref-6 (near ~100,127,148; middle ~145,163,190;
// back ~125,178,215); haze = the pale band at the foot of the middle and back ranges.
const RIDGES = [
  { distance: 3100, crest: [.553,.551,.549,.550,.553,.552,.549,.551,.554,.556,.555,.553,.556,.558,.559,.561,.562], base: '#6e8082', light: '#7d8f92', shade: '#647a82' },
  { distance: 4080, crest: [.535,.531,.527,.523,.522,.524,.521,.516,.513,.516,.522,.528,.532,.536,.539,.541,.543], base: '#97adbb', light: '#a8bcc8', shade: '#8aa4b8' },
  { distance: 5300, crest: [.505,.502,.497,.494,.492,.490,.488,.487,.487,.489,.494,.500,.507,.513,.518,.522,.526], base: '#80afd0', light: '#98bcd6', shade: '#78a2c9' },
];
const HAZE = '#b4c8cc';
const COLUMNS = 119, ROWS = 19;

function ridgeGeometry() {
  const positions = [], colors = [], indices = [];
  const lens = SAVANNA2_OPENING_LENS, heading = SAVANNA2_START_ANGLE + lens.desktopTurn;
  const fx = Math.cos(heading), fz = Math.sin(heading);
  const halfY = Math.tan(lens.desktop * Math.PI / 360), halfX = halfY * 2.14;
  const pitch = lens.pitch * Math.PI / 180;
  const haze = new THREE.Color(HAZE);
  for (const [i, ridge] of RIDGES.entries()) {
    const start = positions.length / 3;
    const base = new THREE.Color(ridge.base), light = new THREE.Color(ridge.light), shade = new THREE.Color(ridge.shade);
    const color = new THREE.Color();
    for (let row = 0; row < ROWS; row++) {
      const alongSlope = row / (ROWS - 1), lift = Math.pow(1 - Math.abs(alongSlope * 2 - 1), .84);
      for (let j = 0; j < COLUMNS; j++) {
        const across = j / (COLUMNS - 1) * 1.48 - .24;
        const endFade = smooth(-.24, -.035, across) * (1 - smooth(1.035, 1.24, across));
        const q = THREE.MathUtils.clamp(across, 0, 1) * (ridge.crest.length - 1);
        const k = Math.min(Math.floor(q), ridge.crest.length - 2);
        const crest = THREE.MathUtils.lerp(ridge.crest[k], ridge.crest[k + 1], smooth(0, 1, q - k));
        const crestHeight = 25 + ridge.distance * Math.tan(pitch + Math.atan((.5 - crest) * 2 * halfY));
        const broadFold = fbm(across * 15 + alongSlope * 1.5, i * 4 + alongSlope * 1.7, 2, 128);
        const channels = fbm(across * 25 + alongSlope * 3.5, i * 3 + alongSlope * 2.8, 2, 403);
        const bend = Math.sin(Math.PI * lift) * (broadFold - .52);
        const side = (across - .5) * 2 * halfX * ridge.distance + bend * 250;
        const depth = ridge.distance * (.77 + alongSlope * .46 + bend * .046);
        const y = -12 + lift * (crestHeight + 12) * endFade + bend * 65 * endFade;
        positions.push(fx * depth - fz * side, y, fz * depth + fx * side);

        // The tinted ridges and channels run diagonally down the slopes, so each face reads as land.
        const wash = fbm(across * 9 + alongSlope * 1.8, 1.1 + i + alongSlope * 4.3, 2, 557);
        const tone = .45 * wash + .55 * channels;
        color.copy(base).lerp(light, smooth(.46, .66, tone) * (.72 - i * .09));
        color.lerp(shade, (1 - smooth(.32, .53, tone)) * .68);
        if (i > 0) color.lerp(haze, (1 - smooth(0, .45, lift)) * .45);   // pale haze at the foot of the further ranges
        colors.push(color.r, color.g, color.b);
        if (row > 0 && j > 0) {
          const b = start + row * COLUMNS + j, a = b - COLUMNS;
          indices.push(a - 1, b - 1, a, a, b - 1, b);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

export function createSavannaRidges(scene) {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide, transparent: true, forceSinglePass: true });
  const mesh = new THREE.Mesh(ridgeGeometry(), material);
  mesh.name = 'Savanna distant ridges';
  mesh.renderOrder = -2;
  scene.add(mesh);
  return {
    update(camera, visible, night) {
      const { x, y, z } = camera.position;
      const fade = (1 - smooth(145, 480, y)) * (1 - smooth(950, 2200, Math.hypot(x, z)));
      mesh.visible = visible && fade > .01;
      material.opacity = fade;
      material.color.setScalar(1 - .84 * night);
    },
  };
}
