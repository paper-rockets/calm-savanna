// World-space wear shared by baked streets and streamed ribbons. Width stays
// inside the reserved footprint; matching points keep the same shape at joins.
export function roadWidth(x,z){return .92+.045*Math.sin(x*.071+z*.043)+.025*Math.sin(x*.31-z*.20);}
export function roadTone(x,z){return .98+.10*Math.sin(x*.057+z*.039)*Math.sin(z*.083-x*.021);}
export function wornRoadHex(hex,x,z){const n=parseInt(hex.slice(1),16),f=Math.pow(roadTone(x,z),1/2.2);return '#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.min(255,Math.round(v*f)).toString(16).padStart(2,'0')).join('');}
