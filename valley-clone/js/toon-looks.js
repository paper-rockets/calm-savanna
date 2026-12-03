// The looks in the Shading menu. Each look sets:
//   steps  - the light steps every toon surface uses (dark side .. sunlit side, 4 values)
//   soft   - steps blend into each other (painted) instead of hard cuts
//   painted- 1 = the painted-surface version of the pictures and water (old "Painted toon")
//   lines  - [width, linear colour, strength] of the dark outline drawn where the depth jumps; none = no outline
//   look   - which colour treatment the final screen pass adds (atmosphere-post.js): 0 none,
//            1 Ghibli toon, 2 Zelda, 3 Bluey 2D, 4 Studio Ghibli, 5 Pencil sketch, 6 Duo-tone comic
// The first three are the game's original looks and stay exactly as they were.
import * as THREE from 'three';

export const LOOKS = {
  painted: { label: 'Painted toon', steps: [0.66, 0.79, 0.91, 1], soft: true, painted: 1 },
  cel: { label: 'Cozy cel', steps: [0.63, 0.63, 0.84, 1] },
  toon: { label: 'Character toon', steps: [0.7, 0.7, 1, 1], lines: [1, [0.012, 0.008, 0.006], 0.85] },
  // three flat colours (shadow, middle, lit) + a thin dark line, cool shadows (fluffy tree sandbox "Ghibli toon")
  ghibli: { label: 'Ghibli toon', steps: [0.6, 0.6, 0.8, 1], lines: [1, [0.03, 0.04, 0.02], 0.5], look: 1 },
  // soft two-tone light with a warm sunlit rim on edges facing the sun
  zelda: { label: 'Zelda (BotW)', steps: [0.64, 0.74, 1, 1], soft: true, look: 2 },
  // one hard shadow step, bright flat colours, thick navy outline
  bluey: { label: 'Bluey 2D', steps: [0.8, 0.8, 1, 1], lines: [1.6, [0.012, 0.015, 0.05], 0.9], look: 3 },
  // soft painted light, blue-violet shadows, warm light, faint paper grain
  studio: { label: 'Studio Ghibli', steps: [0.62, 0.76, 0.9, 1], soft: true, painted: 1, look: 4 },
  // pencil hatching on paper, graphite outline
  sketch: { label: 'Pencil sketch', steps: [0.55, 0.75, 0.9, 1], lines: [1.1, [0.02, 0.02, 0.025], 0.8], look: 5 },
  // two inks: navy + cream, halftone dots in the middle tones, heavy black outline
  comic: { label: 'Duo-tone comic', steps: [0.5, 0.5, 1, 1], lines: [1.8, [0.004, 0.003, 0.008], 1], look: 6 },
};

export const TOON_LOOK = { value: 0 };
export const LINE_SCALE = { value: 1 };
export const LINE_COLOR = { value: new THREE.Color(0.012, 0.008, 0.006) };
export const LINE_STRENGTH = { value: 0.85 };

// sets the screen-pass values for a look; returns the look
export function applyLookUniforms(name) {
  const look = LOOKS[name] || LOOKS.cel;
  TOON_LOOK.value = look.look || 0;
  const [w, rgb, s] = look.lines || [1, [0, 0, 0], 0];
  LINE_SCALE.value = w; LINE_COLOR.value.setRGB(rgb[0], rgb[1], rgb[2]); LINE_STRENGTH.value = s;
  return look;
}
