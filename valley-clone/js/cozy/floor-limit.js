// "Most floors" choice (Any / 3 / 2). Houses that can be taller than this are built with fewer floors
// (today only three Harbour buildings are taller than 3). Kept in the browser so the app and the
// big village use the same value.
const KEY='cozy-max-floors';
export const floorLimit={max:99};
try{const v=Number(localStorage.getItem(KEY));if(v>=2&&v<99)floorLimit.max=v;}catch{}
export function setFloorLimit(n){floorLimit.max=n>=2&&n<99?n:99;try{localStorage.setItem(KEY,String(floorLimit.max));}catch{}}
export const capFloors=n=>Math.min(n,floorLimit.max);
