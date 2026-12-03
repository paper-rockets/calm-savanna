# Brief: fix the thin dashed lines in the grass (Gemini Terrain, Savanna painted)

Written 2026-11-21 14:20 by Claude for another AI. Nothing in the code was changed while writing this.

## The problem in one paragraph

In the Savanna painted game, a thin dark dashed line sometimes runs across the tall grass, about 20 to 40 m from the camera. Enlarged, it is a row of tiny dark specks, each 2 to 4 pixels wide and 1 pixel tall, evenly spaced. The specks lie on a ring around the camera. On flat land, a ring seen from a low camera falls on one screen row, so it reads as a horizontal dashed line, and it only shows at low camera angles. It shows on PC and on the phone. The owner first reported it on 2026-11-18, and nobody could reproduce it until 2026-11-21.

## Rules for working in this folder (owner's rules)

- Folder: `E:\Z Current Projects\Gemini Terrain`. Work only in this folder.
- Read `HANDOFF.md` (NOW block) first, and update its NOW block after each step that works.
- **Ask the owner before you run any test or change any code.** The owner stopped the last chat's testing.
- On Windows, run commands with PowerShell, not Git Bash; Git Bash has frozen these chats.
- Run only ONE browser test at a time; several at once has frozen the PC. Run long jobs in the background.
- Another chat may be editing the same folder. Commit only your own files. Never stash, reset or switch branches. Do not kill test browsers another chat is using.
- Change only what the fix needs. Do not change the grass look, colours or density without asking.
- Plain words, no emojis.

## How to see it

Server: `python serve.py 8130`, run inside `valley-clone` (check first whether one is already running on 8130).

- PC: http://localhost:8130/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&dof=0&res=medium&quality=balanced
- Phone (same wifi): http://192.168.0.17:8130/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow&dof=0&res=medium&quality=balanced

To reproduce it exactly, use a window of 1920 x 911 at 85% resolution with soft focus off, then place the camera:

- position x 7.2, z -9.4, height 3.26 m above the ground
- tilt -0.9 degrees, turn 244 degrees

`tools/line-rings.mjs` does all of this headless (lines 7-17) and saves close-ups to `tools/shots/rings-*.png`.

Pictures that already exist:
- `tools/shots/lineo-off-crop.png`: the lines with soft focus off (owner's view).
- `tools/shots/shadow-a-zoom8.png`: 8x zoom showing the row of specks.
- `tools/shots/rings-a-all.png`, `rings-b-no-tufts.png`, `rings-c-no-blades.png`: see "Best lead" below.

## What is already ruled out

- **Not soft focus or the distance bands.** The lines show with soft focus fully off (`&dof=0`).
- **Not screen scaling.** The owner saw them at Windows 100% too.
- **Not sun shadows on the grass**, and the grass casts no shadows.
- **It is in the grass.** When the owner hid "Near blades" and "Mid-distance grass" in the Debug panel, the line went away.
- **Not squashed blades.** `valley-clone/js/infinite/field-grass.js` line 214 `wid = min(wid, hgt);` was added to stop near-zero-height blades becoming flat dashes. It made no difference: that line is in the blade code, not the tuft-card code below. It is harmless, but its comment (lines 212-213) overstates the cause.
- **Not the hard cut-off in the band code.** Removing it made no difference.

## Best lead: the specks come from the painted tuft cards

The start settings use **"Painted tufts"** for the exploring grass: `main.js` line 85 sets `tufts` by default on Savanna painted, and the Cozy preset is at line 1225. In that mode the grass is built from `valley-clone/js/infinite/savanna-grass.js` `TUFT_GRASS` (lines 36-38):

- a short **near ring of real blades**, out to 15-20 m
- a **far ring of tuft cards** (`tuft: true`): small crossed flat cards with a painted tuft picture. They come in from about 6-8 m (`enterAt`) and reach about 112 m (the Painted tufts distance setting).

So at 20 to 40 m, where the specks sit, the grass is almost all **tuft cards**.

`tools/line-rings.mjs` did finish (pictures dated 2026-11-21 04:16, even though the last report says it was stopped):
- `rings-a-all.png`: specks present (a row about 110 px down in the crop).
- `rings-b-no-tufts.png` (every material with `userData.tuft` hidden): the dense grass is gone, only the near blades remain, and **the specks in the grass are gone**.
- `rings-c-no-blades.png` (non-tuft grass materials hidden): looks the same as (a), **specks still there**.

Conclusion, not yet confirmed by a dedicated test: the specks are drawn by the **tuft-card material**. Before building on this, check that these pictures are still current; they predate the later commits of 2026-11-21. Note also that (b) shows some short light dashes along the bush line, which may be a separate problem in the bushes.

## Where the tuft-card code is

All in `valley-clone/js/infinite/field-grass.js`:
- `tuftTexture()` lines 81-125: builds a 512 x 128 atlas of 4 motifs (26 strands each), with mipmaps (`LinearMipmapLinearFilter`). Strands are darkest at the root: `light = tone * (0.83 + 0.2*t)` with t = 0 at the root.
- `TUFT_VERT` lines 249-270: places each card. Note `width` (line 254) does **not** shrink with fade, while `hgt` only drops to 0.68x. Line 269 builds `vTuftUv`, with a half-texel inset in x only, not in y.
- Fragment, lines 318-329: `texture(uTuftAtlas, vTuftUv)`, `if (tuftPaint.a < 0.22) discard;`, and colour `*= mix(0.76, 1.09, tuftPaint.r)`, which darkens where the paint is dark (the roots).
- Line 331: `paintedFieldLight(outgoingLight, smoothstep(0.25, 0.94, vT))`, which darkens the bottom of every blade and card (vT = 0 at the base).
- `savanna-grass.js` lines 228-250 add extra paint code (`PAINTED_RANDOM_GLSL`) to the tuft material (`customProgramCacheKey` = `savanna-tuft-cards`).
- Ring fade rules: `VERT_PLACE` lines 184-191 (fadeOut, fadeIn, `uRingBlend` = enterAt/fadeFrom, `uNearCut`).

## Ideas to test, cheapest first (ask the owner before each test)

1. **Confirm the tuft cards.** Hide only the tuft material, then only the near blades, in the owner's view at 8x zoom. `line-rings.mjs` already does this; re-run it once.
2. **Is it the card root row?** The bottom texel row of each card is the darkest part (dark root paint, then the `paintedFieldLight` base darkening, then the colour multiply). From far away, mipmapping can blend that row into a 1-pixel dark strip at each card's foot, which would make one speck per card. Quick test: clamp `vTuftUv.y` to at least about 2-3 texels (`max(uv.y, 2.5/128.0)`), or brighten the bottom few rows of the atlas, and see whether the specks go.
3. **Is it the alpha cut-off?** `discard` at 0.22 on a mipmapped atlas can leave lone dark fringe pixels. Try 0.35 or 0.5 (`line-rings.mjs` mentions this as test "d", which was never written), or turn on alpha-to-coverage if MSAA is on.
4. **Is it a ring edge?** The specks sit on one ring. Find which distance they are at (raycast the speck pixel, or colour the tuft cards by `fadeIn`, `fadeOut` and `cut` in the shader) and compare it with: the tuft ring's `enterAt` (6-8 m) and `fadeFrom`; the near-blade ring's outer edge (15-20 m); and the ground paint switch for tufts mode (`VALLEY_GROUND.uSav2SceneGrass = 2`, `main.js` line 146; ground code in `valley-ground.js`). Cards half-sunk into the ground at a fade edge would show only their dark root row.
5. **Far-grass cards from commit f985761** ("Cheaper far grass": the `x2far` band in `field-grass.js` lines 30-32, cards from 65-70 m). These are mostly further out than 20-40 m. Check them only if 1-4 point there.

## What counts as done

- In the owner's view above (PC 1920 x 911) and at phone size (375 x 812), an 8x zoom shows no row of dark specks.
- The grass looks the same otherwise: same colour, density and tuft look. Show before and after pictures side by side.
- FPS is not lower (compare in one page, because numbers swing when the PC is busy).
- No console errors. Run `node --check` on edited files.
- Update `HANDOFF.md` NOW block. Commit only your own files, and only if the owner says to.
