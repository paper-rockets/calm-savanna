// Painted tuft reach in metres, shared by the slider and the grass renderer.
export const TUFT_DISTANCE = { min: 45, max: 160, low: 95, medium: 112, high: 128 };

export function clampTuftDistance(value) {
  return Number.isFinite(value)
    ? Math.min(TUFT_DISTANCE.max, Math.max(TUFT_DISTANCE.min, Math.round(value)))
    : null;
}
