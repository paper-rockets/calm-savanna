// Shared by all building detail levels and terrain preparation. No renderer dependency.
import { obb } from '../geom.js';
export function cozyPlacement(b, pick) {
  const s = pick.scale, info = pick.info;
  const lx = -(info.min[0] + info.max[0]) * 0.5 * s;
  const lz = b.d * 0.5 - info.max[2] * s;
  return { x: b.x + Math.cos(b.rot) * lx + Math.sin(b.rot) * lz,
    z: b.z - Math.sin(b.rot) * lx + Math.cos(b.rot) * lz };
}
export function cozyFootprint(b, pick) {
  const s = pick.scale, info = pick.info, p = cozyPlacement(b, pick);
  const lx = (info.min[0] + info.max[0]) * 0.5 * s;
  const lz = (info.min[2] + info.max[2]) * 0.5 * s;
  return obb(p.x + Math.cos(b.rot) * lx + Math.sin(b.rot) * lz,
    p.z - Math.sin(b.rot) * lx + Math.cos(b.rot) * lz,
    b.rot, (info.max[0] - info.min[0]) * s * 0.5, (info.max[2] - info.min[2]) * s * 0.5);
}
