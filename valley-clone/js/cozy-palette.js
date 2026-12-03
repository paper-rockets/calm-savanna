// One related pigment family across architectural styles; arrays retain their length and dice.
const walls=['#efe2c2','#dfc99c','#d2b883','#b9c8c5','#e9dcc0'];
const brick=['#b87858','#be8969','#aa7155'];
const stone=['#c4b79d','#d3c7ae','#b6aa93'];
const clay=['#c9794f','#d89a64','#a8654a','#c4906e','#b5533f','#dba67a','#9c6a50','#c7835f'];
const slate=['#62818b','#7d8f95','#4f6b78','#8c7284','#5f7a68','#8a8f94','#6a6f8c','#7a6b66'];
const spread=(list,palette)=>(list||[]).map((_,i)=>palette[i%palette.length]);
export function cozyTheme(T,key) {
  const colors={...T.colors};
  for(const k of ['plaster','timberFill']) if(colors[k]) colors[k]=spread(colors[k],walls);
  if(colors.brick) colors.brick=spread(colors.brick,brick);
  if(colors.stone) colors.stone=spread(colors.stone,stone);
  // Cycladic white and Japanese timber remain characteristic of their architecture.
  if(key==='greek' && colors.plaster) colors.plaster=colors.plaster.map(()=> '#f2ead8');
  const roofColors={...T.roofColors};
  if(roofColors.tile) roofColors.tile=spread(roofColors.tile,clay);
  if(roofColors.slate) roofColors.slate=spread(roofColors.slate,slate);
  const result={...T,colors,roofColors,plinth:'#9d917a',trim:(T.trim||['#eee6d2']).map(()=> '#eee6d2'),
    flowers:spread(T.flowers,['#d9958c','#e4c56b','#efe6ce','#a894b3']),
    climbers:spread(T.climbers,['#c58e91','#e3cc86','#eae2c9']),
    street:'paving',square:'paving',
    church:{...T.church,kind:'stone',walls:'#cfc1a6',roof:'#5c8286'},
    barn:T.barn?{...T.barn,...(T.barn.walls?{walls:spread(T.barn.walls,brick)}:{}),...(T.barn.roofs?{roofs:spread(T.barn.roofs,clay)}:{})}:T.barn};
  if(T.castle) result.castle={...T.castle,wall:'#c9bda4',roof:'#627f86'};
  return result;
}
