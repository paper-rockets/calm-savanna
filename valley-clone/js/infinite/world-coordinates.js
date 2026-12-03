// Coordinate conversion utilities for endless world streaming
import { CHUNK, REGION_SIZE, REGION_CHUNKS } from './world-config.js';

export function worldToChunk(x, z) {
  return {
    cx: Math.floor(x / CHUNK),
    cz: Math.floor(z / CHUNK)
  };
}

export function chunkOrigin(cx, cz) {
  return {
    x: cx * CHUNK,
    z: cz * CHUNK
  };
}

export function worldToRegion(x, z) {
  return {
    rx: Math.floor(x / REGION_SIZE),
    rz: Math.floor(z / REGION_SIZE)
  };
}

export function regionOrigin(rx, rz) {
  return {
    x: rx * REGION_SIZE,
    z: rz * REGION_SIZE
  };
}

export function regionKey(rx, rz) {
  return `${rx},${rz}`;
}

export function parseRegionKey(key) {
  const parts = key.split(',');
  return { rx: parseInt(parts[0], 10), rz: parseInt(parts[1], 10) };
}

export function chunkToRegion(cx, cz) {
  return {
    rx: Math.floor(cx / REGION_CHUNKS),
    rz: Math.floor(cz / REGION_CHUNKS)
  };
}

export function regionBounds(rx, rz) {
  const x0 = rx * REGION_SIZE;
  const z0 = rz * REGION_SIZE;
  return {
    minX: x0,
    maxX: x0 + REGION_SIZE,
    minZ: z0,
    maxZ: z0 + REGION_SIZE
  };
}
