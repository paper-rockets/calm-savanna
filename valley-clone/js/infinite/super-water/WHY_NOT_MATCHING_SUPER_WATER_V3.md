# Why the game's sea did not match Super Water V3 (2026-10-13)

Reference: E:\Z Current Projects\Super Water V3 (read-only). This game's sea is a separate copy of that
shader (sea.js, shore-waves.js, shore-breakers.js) that was changed for the game. Three differences made it look different.

## 1. Water colour was flat
- Game (old): one fixed turquoise `turq` for every depth in `sea.js` (`mix(turq, deepBody, 1-exp(-depth/6))`), so the
  water stayed cyan far out. The island look also darkened "mid" and "deep" only a little.
- Reference: `js/water-shader.js` has a four-stop depth ramp: shallow (#3fc2b4) -> mid (teal) -> deep (navy) -> far,
  switched at about 0.2-2 m, 2-6 m and 6-12 m, and the water is almost clear at the waterline.
- Fix: new `uShallow` uniform and a ramp `shallow -> uMid -> uDeep` in `sea.js` (`rampBody`). The island look sets the
  colours (#3fc2b4, #17798a, #082a4a) in `js/infinite/island-look.js`.

## 2. Shore foam and waves were too weak
- `shore-waves.js` made the foam from `power = .03 + .97*sets`. `sets` swings between 0 and 1, so for half of every
  cycle there were no waves at all. The reference (`SHORE_GLSL` in `js/water-model.js`, `set = .38 + .62*...`) always has a base wave.
- The breaking zone (`zone`) only reached 1.25-3.6 m deep and 11-19 m from the shore, and the trailing lace faded after
  14-50% of each wave. The reference foam trail covers about 65% of each wave cycle.
- `island-look.js` also cut shore foam to 0.65 and the foam weights in `sea.js` (`cap`, `trail`, `wash`) were low.
- Fix: base power .4, zone to 2.2-6.5 m deep and 14-22 m out, trail to .2-.62 of the cycle, foam weights raised,
  shore foam back to 1.

## 3. Things that look similar but are different code
- The reference "Pro" page also refracts the sea floor and draws caustics through an extra scene pass. The game does not
  (too slow for the tablet); instead the sand is drawn under translucent water. This is why shallows look softer in the reference.
- Sand edge steps (pixel staircases at the waterline) come from the ground colour picture (near-atlas), not from the water.
  Still open.

## How to check
- `node work/shore-shot.cjs <tag> 150` and `... 40` (pictures `work/shore-<tag>-<alt>-1.png`). Server port 8155.
- Never edit the reference folder; copy ideas only.
