import { createStreamLand } from './stream-land.js';
import { horizonData } from './horizon-data.js';
import { createSandboxLand } from './sandbox-land.js';
import { createSavannaLand } from './savanna-land.js';
import { createSavanna2Land } from './savanna2-land.js';
import { horizonTrees } from './horizon-trees-data.js';
let land;
onmessage=({data:m})=>{
  if (!land || land.seed !== m.seed || land.reqMode !== m.mode) {
    land = m.mode === 'island-sandbox' ? createSandboxLand(m.seed) : m.mode === 'island-savanna' ? createSavannaLand(m.seed) : m.mode === 'island-savanna2' ? createSavanna2Land(m.seed) : createStreamLand(m.seed);
    land.reqMode = m.mode;   // Savanna 2 reports land.mode 'island-savanna', so compare the asked-for name
  }
  if(m.tune)land.use.setTune(m.tune);
  land.use.setStyle(m.style||null);
  land.stamps.length=0;land.stamps.push(...(m.stamps||[]));land.stampsChanged();
  // Geometry is cheap; the field/water atlas needs regional hydrology.
  // Show current ridges immediately instead of waiting for that atlas.
  const d=horizonData(land,m.N,m.step,m.x,m.z,geometry=>{
    postMessage({ver:m.ver,stage:'geometry',d:geometry});
  });
  postMessage({ver:m.ver,stage:'atlas',d:{crops:d.crops,cropN:d.cropN,cropRect:d.cropRect}},[d.crops.buffer]);
  // the valley's far woods (horizon-trees-data.js): after the land and its picture, so they never hold up the far land
  if(m.mode==='island-sandbox'&&m.woods){
    const trees=horizonTrees(land,m.x,m.z,m.woods.reach,m.woods.grid,d.heightAt);
    postMessage({ver:m.ver,stage:'trees',d:{x:m.x,z:m.z,trees}},trees.flatMap(t=>[t.m.buffer,t.c.buffer]));
  }
};
