// Village sizes and the soft edge of a village's own ground. Pure maths, shared by the page,
// the background workers and the village ground shader, so all three agree to the centimetre.

// same sums the planner uses (layout.js), so we know the village's square before building it
export function extentFor(size, type) {
  let R = 24 + Math.sqrt(size) * 10.5;
  if (type === 'market' || size >= 60) R *= 0.85;
  if (type === 'hamlet') R *= 1.3;
  return Math.round(R * 1.6 + 26);
}

// The village's ground is a square, but it is shown only inside a rounded, wobbly outline
// (no straight edges in the countryside). m < edge = village ground; outside = the open land.
// E = the village's radius in the world, s = a number from its seed (wobble pattern).
export function edgeMetric(dx, dz, E) {
  const ax = Math.abs(dx) / E, az = Math.abs(dz) / E;
  return Math.sqrt(Math.sqrt(ax * ax * ax * ax + az * az * az * az));
}
export function edgeAt(dx, dz, s) {
  const a = Math.atan2(dz, dx);
  return 0.92 + 0.025 * Math.sin(5 * a + s) + 0.015 * Math.sin(11 * a + 2 * s);
}
// how far the open land under the village sinks out of sight (1 = fully under the village ground)
export function sinkAt(dx, dz, E, s) {
  const m = edgeMetric(dx, dz, E), e = edgeAt(dx, dz, s);
  const t = Math.min(1, Math.max(0, (m - (e - 0.05)) / 0.04));
  return 1 - t * t * (3 - 2 * t);
}
export const wobbleSeed = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 997; return h * 0.37; };

// the same outline for the village ground shader (vWPos = world position; uVC = centre, uVE = radius, uVS = wobble seed)
export const EDGE_GLSL = `
  {
    vec2 dv = vWPos.xz - uVC;
    vec2 av = abs(dv) / uVE;
    float mv = sqrt(sqrt(av.x * av.x * av.x * av.x + av.y * av.y * av.y * av.y));
    float an = atan(dv.y, dv.x);
    float ev = 0.92 + 0.025 * sin(5.0 * an + uVS) + 0.015 * sin(11.0 * an + 2.0 * uVS);
    if (mv > ev) discard;
  }
`;
