// Coastal colour continuity fixes applied to the imported Toon shader.
export function blendToonSurface(material){
 const old='if (depth < 5.0 && sd < 35.0){';
 if(!material.fragmentShader.includes(old))throw new Error('Toon transmission section missing');
 material.fragmentShader=material.fragmentShader.replace(old,'if (depth < 5.0){');
 const mix='col = mix(col, throughWater, clearK);';
 if(!material.fragmentShader.includes(mix))throw new Error('Toon transmission blend missing');
 material.fragmentShader=material.fragmentShader.replace(mix,`
    float vgTransmissionReach=1.0-smoothstep(20.0,90.0,sd);
    col = mix(col, throughWater, clearK*vgTransmissionReach);`);
}
