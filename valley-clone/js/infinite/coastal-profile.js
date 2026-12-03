// Colour mask only. Terrain height and the grass/forest lip remain unchanged.
const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function coastalPaintWeight(M,x,z){
  if(!M)return 0;
  const d=M.coastAt(x,z);
  return M._cr*(1-sm(65,150,d))*sm(-2,1,d);
}
