// Tileable, seeded brush marks for the valley ground. Red stores the tone (128 leaves the ground alone).
// Ported unchanged from E:\X Clones\valley-sandbox\js\infinite\valley-strokes.js
import * as THREE from 'three';

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createStrokes(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const random = mulberry(8128);
  g.fillStyle = 'rgb(128,0,0)';
  g.fillRect(0, 0, size, size);
  // A loaded brush leaves a solid body, an uneven edge, and a few separate bristle tips.
  const mark = (x: number, y: number, length: number, width: number, angle: number, tone: number, opacity: number) => {
    const edge = [
      [-0.52, -0.09], [-0.43, -0.35], [-0.17, -0.48], [0.12, -0.40],
      [0.34, -0.31], [0.48, -0.21], [0.33, -0.08], [0.53, -0.04],
      [0.42, 0.12], [0.29, 0.18], [0.45, 0.25], [0.15, 0.34],
      [-0.12, 0.46], [-0.43, 0.33],
    ].map(([u, v]) => [length * (u + (random() - 0.5) * 0.1), width * (v + (random() - 0.5) * 0.17)]);
    const tips = [-0.32, 0.05, 0.28].map(v => [
      length * (0.34 + random() * 0.25), width * v, length * (0.06 + random() * 0.19),
    ]);
    g.fillStyle = `rgba(${tone},0,0,${opacity})`;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox, py = y + oy;
        if (px < -length || px > size + length || py < -length || py > size + length) continue;
        g.save();
        g.translate(px, py);
        g.rotate(angle);
        g.beginPath();
        g.moveTo(edge[0][0], edge[0][1]);
        for (const point of edge.slice(1)) g.lineTo(point[0], point[1]);
        g.closePath();
        g.fill();
        for (const [tx, ty, tipLength] of tips) {
          g.beginPath();
          g.ellipse(tx, ty, tipLength * 0.5, Math.max(0.35, width * 0.045), -0.08, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }
    }
  };

  for (const [count, minLength, maxLength, opacity] of [
    [68, 52, 128, 0.42], [162, 22, 72, 0.69], [360, 6, 23, 0.68],
  ]) {
    for (let i = 0; i < count; i++) {
      const length = minLength + random() * (maxLength - minLength);
      const width = length * (0.15 + random() * 0.25);
      const tone = random() < 0.53 ? 35 + random() * 56 : 168 + random() * 76;
      mark(random() * size, random() * size, length, width, (random() - 0.5) * 0.68, Math.round(tone), opacity);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  return texture;
}
