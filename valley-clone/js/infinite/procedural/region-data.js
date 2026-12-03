// Canonical region data record and spatial helper
import { REGION_SIZE } from '../world-config.js';
import { regionOrigin, regionBounds } from '../world-coordinates.js';

export class RegionData {
  constructor(rx, rz, rivers, lakes, settlements, roads) {
    this.rx = rx;
    this.rz = rz;
    this.origin = regionOrigin(rx, rz);
    this.bounds = regionBounds(rx, rz);
    this.rivers = rivers || [];
    this.lakes = lakes || [];
    this.settlements = settlements || [];
    this.roads = roads || [];
  }

  // Check if world point (x, z) is inside this region
  contains(x, z) {
    return x >= this.bounds.minX && x < this.bounds.maxX &&
           z >= this.bounds.minZ && z < this.bounds.maxZ;
  }
}
