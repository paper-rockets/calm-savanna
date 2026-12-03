// Dirt trails use the same restrained earth colour at every distance.
export const ROAD_COLOR='#a5967e', ROAD_SHOULDER='#899177';
const linear=hex=>{const n=parseInt(hex.slice(1),16);return [n>>16&255,n>>8&255,n&255].map(v=>Math.pow(v/255,2.2));};
export const ROAD_LINEAR=linear(ROAD_COLOR);
export const ROAD_NEAR_COVER=.24, ROAD_FAR_COVER=.10;
