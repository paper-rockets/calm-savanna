// Same quality steps as Pro (FFT size, sea mesh detail, rain drops).
export const QUALITY = {
  low: { fft: 64, seg: 128, rain: 3000, aniso: 2 },
  medium: { fft: 128, seg: 192, rain: 6000, aniso: 4 },
  high: { fft: 256, seg: 256, rain: 9000, aniso: 8 },
  ultra: { fft: 256, seg: 360, rain: 12000, aniso: 8 },
};
