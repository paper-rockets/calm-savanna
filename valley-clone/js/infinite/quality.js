// Shared budgets: changing quality changes geometry and simulation, not just pixels.
// Detailed capped 2026-10-09 (work/quality-knobs.cjs: trees/land +5-11 ms, water +3-5 ms over Balanced):
// trees treeScale .85 -> .95, nearTrees 110 -> 90; waves keep 256 detail but step at Balanced rates (60/30 -> 30/15 Hz).
export const QUALITY = {
  fast: { cloudDetail:2, cloudShadowN:64, puffyClouds:24, stars:500, rainDrops:800, rainRipples:0.45, treeScale:1.5, nearTrees:35, coastNear:64, coastMid:32, coastFar:16, coastRange:2.5, oceanN:64, inlandN:32, oceanHz:15, inlandHz:10, seaSegments:96, reflectionN:256, reflectionHz:0, shadowHz:8, villageLoad:400, villageUnload:600 },
  balanced: { cloudDetail:3, cloudShadowN:128, puffyClouds:36, stars:1400, rainDrops:1800, rainRipples:1, treeScale:1.1, nearTrees:70, coastNear:64, coastMid:32, coastFar:16, coastRange:3.5, oceanN:128, inlandN:64, oceanHz:30, inlandHz:15, seaSegments:128, reflectionN:384, reflectionHz:8, shadowHz:15, villageLoad:600, villageUnload:850 },
  detailed: { cloudDetail:4, cloudShadowN:192, puffyClouds:48, stars:2800, rainDrops:3200, rainRipples:1, treeScale:0.95, nearTrees:90, coastNear:128, coastMid:64, coastFar:32, coastRange:5, oceanN:256, inlandN:64, oceanHz:30, inlandHz:15, seaSegments:192, reflectionN:512, reflectionHz:15, shadowHz:30, villageLoad:750, villageUnload:1050 },
};
export const qualityFor = mode => QUALITY[mode] || QUALITY.balanced;
