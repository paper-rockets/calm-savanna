// Deterministic LRU Region Cache for endless world features
import { regionKey, worldToRegion } from '../world-coordinates.js';
import { RegionData } from './region-data.js';
import { WatershedSystem } from './watersheds.js';
import { SettlementSiteGenerator } from './settlement-sites.js';
import { RoadNetworkGenerator } from './road-network.js';

export class RegionCache {
  constructor(macroWorld, seed = 1, maxRegions = 36) {
    this.macro = macroWorld;
    this.seed = seed >>> 0;
    this.maxRegions = maxRegions;
    this.cache = new Map(); // key -> RegionData
    this.lru = []; // array of keys, most recent at end
    this.features = new Map();
    this.riversEnabled = true;

    this.hydro = new WatershedSystem(this.macro, this.seed);
    this.settlementsGen = new SettlementSiteGenerator(this.macro, this.hydro, this.seed);
    this.roadsGen = new RoadNetworkGenerator(this.macro, this.seed);
  }

  getRegion(rx, rz) {
    const key = regionKey(rx, rz);
    if (this.cache.has(key)) {
      // Touch for LRU
      const idx = this.lru.indexOf(key);
      if (idx >= 0) this.lru.splice(idx, 1);
      this.lru.push(key);
      return this.cache.get(key);
    }

    // Generate deterministically
    const {hydro, settlements} = this.getFeatures(rx, rz);
    const neighbours = [[rx+1,rz],[rx,rz+1]].map(([x,z])=>this.getFeatures(x,z).settlements[0]).filter(Boolean);
    const lakes=[];
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)lakes.push(...this.getFeatures(rx+dx,rz+dz).hydro.lakes);
    const roads = this.roadsGen.generateRegionRoads(rx, rz, 2048, settlements, hydro.rivers, neighbours, lakes);

    const region = new RegionData(rx, rz, hydro.rivers, hydro.lakes, settlements, roads);
    this.cache.set(key, region);
    this.lru.push(key);

    // Evict old regions if over budget
    while (this.cache.size > this.maxRegions && this.lru.length > 0) {
      const oldestKey = this.lru.shift();
      this.cache.delete(oldestKey);
    }

    return region;
  }

  getFeatures(rx, rz) {
    const k=regionKey(rx,rz);
    let f=this.features.get(k);
    if(!f){const hydro=this.hydro.generateRegionHydrology(rx,rz,2048,this.riversEnabled);f={hydro,settlements:this.settlementsGen.generateRegionSettlements(rx,rz,2048,hydro)};this.features.set(k,f);}
    else {this.features.delete(k);this.features.set(k,f);}
    if(this.features.size>72)this.features.delete(this.features.keys().next().value);
    return f;
  }

  // Ensure 3x3 neighbourhood around a world point is loaded
  ensureAround(x, z) {
    const { rx, rz } = worldToRegion(x, z);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        this.getRegion(rx + dx, rz + dz);
      }
    }
  }

  // Get all settlements inside or overlapping bounding box
  getSettlementsIn(minX, maxX, minZ, maxZ) {
    const rMin = worldToRegion(minX, minZ);
    const rMax = worldToRegion(maxX, maxZ);
    const list = [];

    for (let rz = rMin.rz; rz <= rMax.rz; rz++) {
      for (let rx = rMin.rx; rx <= rMax.rx; rx++) {
        for (const s of this.getFeatures(rx, rz).settlements) {
          if (s.x + s.E >= minX && s.x - s.E <= maxX &&
              s.z + s.E >= minZ && s.z - s.E <= maxZ) {
            list.push(s);
          }
        }
      }
    }
    return list;
  }
}
