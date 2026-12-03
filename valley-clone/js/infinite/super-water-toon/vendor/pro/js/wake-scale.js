// Wake dimensions in metres, from the HULL waterline after the model's unit conversion.
// These are bounded visual defaults, not a force-based fluid simulation.
export function wakeScaleFor(length, beam) {
  if (!Number.isFinite(length) || !Number.isFinite(beam) || length <= 0 || beam <= 0)
    throw new RangeError('Wake hull length and beam must be positive metres');
  return {
    extent: Math.max(16*length, 32*beam),
    heightCap: Math.min(0.06*beam, 0.025*length),
    foamDistance: Math.max(1.75*length, 5*beam),
    spread: 0.06*beam/length,
    noiseScale: 4.8/beam,
    fadeTime: 14*Math.sqrt(length/9.81),
    pathStep: length/16,
  };
}
