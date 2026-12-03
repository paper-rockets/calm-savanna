// One sand colour shared by generated ground and coastal shader blending.
export const BEACH_HEX='#eee2bf';
const n=parseInt(BEACH_HEX.slice(1),16);
export const BEACH_SAND=[n>>16&255,n>>8&255,n&255].map(v=>Math.pow(v/255,2.2));
