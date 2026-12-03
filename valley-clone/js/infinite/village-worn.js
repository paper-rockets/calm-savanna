// Ragged village edge (owner 2026-11-10: the village sat on a hard round disc).
// The village's own ground paints its fields and grass brighter than the open land around it, and it stopped at a
// hard rounded outline, so from the air a coloured disc sat on the countryside. Now (default since 2026-11-10; ?edges=old = before) the village ground
// instead breaks up into ragged patches over its last 10-30 m (world-space blobs, like a road's frayed edge) and the
// open land shows between them. The land under a village is only 8 cm lower (chunks-data.js), so it is there to see.
import { AERIAL_NOISE } from './aerial-look.js';

export const EDGES_NEW = { value: new URLSearchParams(location.search).get('edges') === 'old' ? 0 : 1 };
export const WORN_UNIFORMS = { uWornOn: EDGES_NEW, uWornNoise: AERIAL_NOISE };

export const WORN_GLSL = `
uniform float uWornOn, uEdgeSat, uEdgeDim;
uniform sampler2D uWornNoise;
`;
// runs right after the village outline (village-plan.js EDGE_GLSL), in the village ground's shader
export const RAGGED_EDGE_GLSL = `
  if (uWornOn > .5) {
    vec2 dv = vWPos.xz - uVC; vec2 av = abs(dv) / uVE;
    float mv = sqrt(sqrt(av.x * av.x * av.x * av.x + av.y * av.y * av.y * av.y));
    float an = atan(dv.y, dv.x);
    float ev = 0.92 + 0.025 * sin(5.0 * an + uVS) + 0.015 * sin(11.0 * an + 2.0 * uVS);
    float inside = (ev - mv) * uVE;                                        // metres inside the outline
    float band = (10.0 + 20.0 * texture(uWornNoise, vWPos.xz / 170.0 + .41).g) * min(1.0, uVE / 110.0);
    if (inside < band) {
      // the small bites only close up: from far away they would be a pixel wide and crawl while flying
      float camD = length(cameraPosition - vWPos);
      float fineK = 1.0 - smoothstep(60.0, 160.0, camD);
      float n = texture(uWornNoise, vWPos.xz / 70.0 + .13).r * .72 + (texture(uWornNoise, vWPos.xz / 21.0 + .77).r - .5) * .4 * fineK + .14;
      if (n < 1.0 - inside / band) discard;
    }
  }
`;
// The village ground draws the same fields and grass as the land but much brighter and more vivid (measured from the
// air: the same orange field (184,124,0) inside vs (125,101,22) outside). Over its last 60 m it calms towards the
// land's look, so both sides agree where they meet; the village centre keeps its own colours.
export const EDGE_COLOUR_GLSL = `
  if (uWornOn > .5) {
    vec2 dv = vWPos.xz - uVC; vec2 av = abs(dv) / uVE;
    float mv = sqrt(sqrt(av.x * av.x * av.x * av.x + av.y * av.y * av.y * av.y));
    float an = atan(dv.y, dv.x);
    float ev = 0.92 + 0.025 * sin(5.0 * an + uVS) + 0.015 * sin(11.0 * an + 2.0 * uVS);
    float k = 1.0 - smoothstep(0.0, 60.0 * min(1.0, uVE / 110.0), (ev - mv) * uVE);
    vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.2126, .7152, .0722));
    diffuseColor.rgb = mix(c, mix(vec3(l), c, uEdgeSat) * uEdgeDim, k);
  }
`;
export const EDGE_MATCH = { uEdgeSat: { value: .55 }, uEdgeDim: { value: .70 } };
Object.assign(WORN_UNIFORMS, EDGE_MATCH);
// for the check scripts (work/pbr-paths)
if (typeof window !== 'undefined') window.__worn = { EDGES_NEW, EDGE_MATCH };
