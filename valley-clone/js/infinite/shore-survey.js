// Pure shoreline classification shared by terrain demand and its geometry worker.
// Keeping this survey off the UI thread avoids cold region-generation pauses.
export function surveyShore(land, cx, cz, chunk = 256) {
  let lo = Infinity, hi = -Infinity, wet = false;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
    const x = (cx + i / 4) * chunk, z = (cz + j / 4) * chunk;
    const h = land.height(x, z);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
    // Reuse the height instead of repeating its lake/river lookup in waterAt.
    const w = land.waterAt(x, z, h);
    if (w === w) wet = true;
  }
  return {coast: lo < 5 && hi > -5, wet};
}

export function shoreResolution(res, shore, distance, quality) {
  if (shore && (shore.coast || shore.wet) && distance < 8) {
    return Math.max(res, distance < 1.5 ? quality.coastNear :
      distance < quality.coastRange ? quality.coastMid : quality.coastFar);
  }
  return res;
}
