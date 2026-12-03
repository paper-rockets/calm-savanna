import { makeContinent } from './index.js';

self.onmessage = ({ data }) => {
  try {
    const continent = makeContinent(data.seed, { cells: data.cells });
    self.postMessage({ continent }, [continent.heights.buffer, continent.waters.buffer, continent.biomes.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message || String(error) });
  }
};
