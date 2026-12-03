# Savanna 2 look: one plan, three Claude models (Haiku, Opus, Sonnet)

Written 2026-11-22 by Claude (Look chat). Owner wants: cheapest model that can do each job, as little involvement
from him as possible, one paste per AI. Claude only (owner 2026-11-22). Order: 1 Haiku, 2 Opus, 3 Sonnet, 4 review in a Claude chat.

## Who runs it: Opus is the orchestrator (owner 2026-11-22). ONE paste, into an Opus chat.

Opus, you run the whole plan from your chat and the owner comes back only at the end:
1. Start ONE Haiku helper on "Part 1: Haiku". Give it this file's rules and Part 1 word for word, and tell it to read
   nothing else of HANDOFF.md than the first 12 lines. Wait for it. If it runs long, stop it after the pictures
   (H1 to H8) and start a fresh Haiku helper for the fixes (H9 to H11).
2. Read its report lines and look at its pictures. Redo yourself only what it clearly got wrong.
3. Do "Part 2: Opus" yourself.
4. Start ONE Sonnet helper on "Part 3: Sonnet". Wait for it, then check its work (git diff, the game loads, sliders move).
5. Write the final summary under "Report": what is done, what is not, what the owner must look at and decide
   (at least O3, the shadow colour). Update the NOW block in HANDOFF.md.
One helper at a time, never two (browser tests have frozen the PC; helpers must not edit the same files at once).
Helpers on Haiku and Sonnet only. You check every helper's result before calling it done: a report is not proof.

## Rules for all three

- Folder: E:\Z Current Projects\Gemini Terrain. Work only in this folder. PowerShell, never Git Bash.
- Do your whole part in one go, without stopping to ask. Write one report line per job at the bottom of this file.
- Change only what your job says. No tidying. No made-up functions: if you cannot find what a job names, write that.
- No git commit, push, stash, reset or branch. Other chats edit this folder too.
- After each code change: `node --check <file>` must pass, then load the game and check there are no errors.
- One browser test at a time. The game takes about 40 seconds to load.
- Plain words, no emojis.
- KEEP TOKEN USE SMALL (Haiku: stay under 100k). HANDOFF.md is very long: read ONLY its first 12 lines. Read only
  the parts of a code file you need (search for the name first). Take pictures at small size (about 800 wide).

Game: http://localhost:8130/infinite.html?terrain=island-savanna2&mode=fast
Server, only if the link does not answer: `python serve.py 8130` inside valley-clone, started in the background.
Top bar: the time button cycles Day > Dusk > Night; "Places" (top centre) jumps to ready views.
Pictures go in tools/shots/look-2026-11-22/.

## Part 1: Haiku (pictures, then three small sure fixes)

Never edit: savanna-grass.js, savanna-lighting.js, field-grass.js, valley-ground.js (Opus), tree-optimize-sandbox.html,
sandbox-painted-canopies.js, fluffy-acacia.js (Trees chat). If a job needs more than about 20 changed lines, stop it
and write "too big". That is a good result.

Pictures first, no code. One plain sentence each on what you see:
- H1 Day, start view from the ground: h1-ground.png. Is the near grass as bright as the sunlit ground?
- H2 Day, about 35 m up, looking down across the grass: h2-35m.png. Hard edge where the blades stop? Blotchy ground?
- H3 Day, a cloud shadow edge on the grass, two pictures 20 seconds apart: h3-a.png, h3-b.png. Did it move? How far?
- H4 A zebra herd from the side, Day and Dusk: h4-day.png, h4-dusk.png. Long dark lines on the grass behind them?
- H5 Places "Baobab rise", "Kopje rocks", "River pool", "River bend baboons": h5-<name>.png. Is the subject in the frame?
- H6 Night, start view: h6-night.png.
- H7 Same link with &mode=slow instead of &mode=fast: h7-slow.png. Herds there? Errors?
- H8 Window 375 x 812 (phone size), Day: h8-phone.png. Anything missing or covered?

Then the fixes, each only if its picture showed the problem:
- H9 Zebra dark lines (H4). In valley-clone/js/infinite/savanna-animals.js find `castShadow = true` (two places, near
  lines 228 and 422). Set both to false, reload, picture h9-after.png. Lines gone: keep it. Still there: undo it.
- H10 Cloud shadows too slow to notice (H3). In valley-clone/js/infinite/main.js find
  `atmosphere.cloudSpeed * (savanna2Sky ? .46 : 2)` and change .46 to .9. Two pictures again: h10-a.png, h10-b.png.
- H11 Places framing (H5). In valley-clone/js/infinite/places-menu.js, list SAVANNA2_PLACES (camera x, z, height above
  ground, look-at x, z): for each place whose subject is not in the frame, change its numbers until it is. Numbers
  only. One picture each: h11-<name>.png.

## Part 2: Opus (the look jobs that need judgement). Start after Haiku. Use Haiku's pictures, not your own.

You own savanna-grass.js, savanna-lighting.js, field-grass.js, valley-ground.js. Blades and ground share ONE swathe
pattern (sav2Swathe / sav2SwatheView in savanna-lighting.js): any change must keep them matching. Owner is the final
approver. Few own browser checks.
- O1 Grass from 35 m up: no hard edge or band of lone tufts where the blades stop; ground swathes read as wind-combed
  grass, not blotches; no crests showing through the blades. The near field must stay bright. Numbers: SAV2_SWATHE
  (savanna-lighting.js), TUFT_GRASS fadeFrom (savanna-grass.js), TUFT_VERT (field-grass.js). No more blades than before.
- O2 Cloud shadows: must glide, not hop (procedural-clouds.js shadowDrift + stamp; hook in main.js). Blades and
  ground must darken together by the same amount; valley-ground.js multiplies the cloud shade a second time where
  vgMatchW is strong: check it is not a double shadow. Make shadows fade out at low sun instead of switching off
  (`sunDir.y>.12`).
- O3 SAV2_CLOUD (savanna-lighting.js) changed the cloud shadow colour for everything on Savanna 2, and the owner said
  the old shadows were fine: make two pictures, old colour and new, for him to pick. Do not decide for him.
- O4 Dusk faults: water looks lavender, one baobab crown stays green, sky softer orange than the target
  (SAVANNA-MAP-PLAN.md, section "Dusk / sunset"), pale round dots on the waterhole's green ring while blades load.
- O5 Night colours against the target: royal blue sky, cream moon, olive ground you can read, green crowns,
  periwinkle animals.
- O6 Anything Haiku marked "too big".

## Part 3: Sonnet (wiring and checks). Start after Opus.

- S1 Sunset sliders in the Settings panel (owner asked; none are wired). Find how an existing slider there is wired
  end to end and copy that way. In this order: DUSK_RAY_STRENGTH (atmosphere-post.js, 1.6), DUSK_HAZE_AMOUNT (0.30),
  DUSK_HAZE_HEIGHT (38), DUSK_HAZE_NEAR (60), DUSK_SUN_ELEVATION (savanna-lighting.js, 2.8). Each must change the
  picture at Dusk, survive a reload, and fit the panel at 375 x 812 with no word breaking across lines.
- S2 Slow and locked viewing modes: herds, waterhole water and the new grass must look right there too (see h7-slow.png).
- S3 Phone: count the ground shader's uniforms (tools/uniform-count.mjs; the phone lost the ground at 275 slots)
  after the new grass and cloud code, and check the game at 375 x 812.

## Not in this plan (ask the owner first)

Settlements, hero spots 4 to 7, far ground and mountains (SAVANNA-MAP-PLAN.md build order steps 5 to 7). Trees belong
to the Trees chat.

## Report (one line per job: `H3 done - what I saw or changed - picture name`)

H1 done - Day start view: the near grass is as bright as the sunlit ground, both a matching gold-orange - h1-ground.png
H2 done - Day 35 m up: no hard edge where the blades stop, the blade field fades into the ground; ground is blotchy with large orange and yellow swathes - h2-35m.png
H3 done - Day, two pictures 20 s apart from the same spot: no clear cloud shadow edge found; the dark dots that moved were birds and the ground patches look the same in both, so no movement could be confirmed - h3-a.png, h3-b.png
H4 done - Zebra herd: no clear long dark lines behind the zebras at Day or at Dusk; the zebras are small at Dusk - h4-day.png, h4-dusk.png
H5 done - Baobab rise: no baobab clearly in frame, the big centre tree looks like an acacia; Kopje rocks: rocks and baboons in frame; River pool (hippos): hippos in frame, no water visible; River bend grove (baboons): baboons NOT in frame, open grass only - h5-baobab-rise.png, h5-kopje-rocks.png, h5-river-pool.png, h5-river-bend-baboons.png
H6 done - Night start view: moon, blue sky, olive grass readable, herds visible but small - h6-night.png
H7 done - Slow mode loaded with no console errors; picture is at Night because the time setting carried over, herds visible at left - h7-slow.png
H8 done - Phone 375 x 812, Day: top bar and Places button clear, nothing cut off; saved picture is 521 x 1127 (scaled emulation) - h8-phone.png
H9 skipped - H4 showed no dark lines behind zebras at Day or Dusk, so castShadow was left on - none
H10 done - Day, Zebra herd spot, two pictures 20 s apart: the top cloud moved about 20 px right in the frame; the ground patches stayed put, so no cloud shadow movement could be confirmed - h10-a.png, h10-b.png
H11 done - Baobab rise: look point moved to 42 m east, now a baobab stands in the centre of the frame. River bend grove (baboons): camera moved in to 15 m and look point moved onto the troop; baboons now in frame but small and grass fills most of the frame (2 tries) - h11-baobab-rise.png, h11-river-bend-baboons.png
O0 done (Opus) - checked Haiku's H9 to H11: Baobab rise fixed (baobab in centre); River bend baboons were buried in grass, so Opus moved the camera to [517, 990, 16]: baboons now clearly in frame - o-river-bend-baboons.jpg
O1 done, not yet seen from 35 m up - SAV2_SWATHE stretch 4.2 to 5.5, highFrom/highTo 8..140 to 4..60, farContrast 0.5 to 0.38 (softer, longer swathes from the air, nothing changes from the ground); blades seen from high up or at the tuft ring's outer edge drop their lighter yellow tips (new vMelt in savanna-grass.js) so there is no yellow band where the blades stop; same blade count. From the ground the near field is still bright (checked).
O2 done in code - shadows already glide between redraws (shadowDrift); valley-ground.js re-applies the cloud shade only where the grass colour replaced the shaded colour, so it is not a double shadow (at most about 3 percent extra in the blend band); shadows now fade out between sun height 0.14 and 0.04 instead of switching off at 0.12 (procedural-clouds.js minSunY, main.js, savanna-grass.js uCloudK). Gliding not confirmed by eye: no clear cloud shadow was found in any picture.
O3 for the owner - link switch &cloudtint=old shows the old shadow colour (.44 .54 .70) next to the new one (.70 .66 .84, default). Owner picks; not decided.
O4 partly done - owner asked for a warm sunset with sun on the grass tips: the dusk tip glow was hidden by the flat low-sun light; now only dimmed a little (savanna-grass.js) and duskRim 0.8 to 1.3: golden tips seen in the game - o4-dusk-tips.jpg. Not done: lavender water, green baobab crown, pale dots on the waterhole ring (not seen in this run).
O5 done - owner "night sky should be darker": WANDERLUST_NIGHT_PALETTE zenith/mid/horizon #1a2888/#2c3c9e/#4c54b4 to #0e165a/#1a2672/#363f92; deep navy, moon and olive ground still readable - o5-night-darker.jpg
S1 done (Sonnet) - five sliders (Sunset rays, Sunset haze, Sunset haze height, Sunset haze start, Sunset sun height) added to Settings > Scene > Advanced > Lighting > Sun & god rays, wired like the other sliders there (settings in defaults.js, saved with the editor save). They are NOT in the old World panel of infinite.html, because Savanna 2 hides it. Extreme values at Dusk moved the sun up and changed rays and haze; the values survived a reload; at 375 x 812 the labels stay on one line and nothing overflows - s1-dusk-default.png, s1-dusk-extreme.png, s1-phone-panel.png
S2 done (Sonnet) - &mode=slow and &mode=locked both load with no console errors; herds (zebra, hippos) show and the new grass fills the ground in both. At Places 'River pool' the hippos stand on dry grass and no waterhole water is visible, in slow and locked, same as in fast (H5): not fixed, the water may sit elsewhere or the camera misses it - s2-slow-start.png, s2-slow-river-pool.png, s2-slow-zebra.png, s2-locked-start.png, s2-locked-river-pool.png, s2-locked-zebra.png
S3 done (Sonnet) - ground shader uniform count is 208 slots (limit on phones is about 224 to 256; the ground was lost at 275), so it is under the limit; game at 375 x 812 shows ground, grass, tree and animals at Day and Dusk, no console errors - s3-phone-day.png, s3-phone-dusk.png
O6 (Opus, owner asks during the run) - Night look: Settings > Advanced > Lighting > Night look, 7 sliders (Night brightness, Night colour amount, Grass and ground, Far hills colour, Animal colour, Cloud brightness, Water brightness), darker calmer defaults, seen in the game - night-look-calmer.jpg. Dusk animals now lit by the real sun instead of a fixed viewer-side light (owner: "second opposite light"), not yet seen. Sun at dusk raised to 6.5 degrees and a bit bigger (owner: "bring the sun"); owner now tunes the sunset colours himself.

## Final summary (Opus, 2026-11-22 01:39)
Done: Part 1 (Haiku: pictures, cloud speed, two Places framings, River bend redone by Opus), Part 2 (Opus: grass from the air, cloud shadow fade, dusk grass tips, darker night, night sliders, dusk animal light), Part 3 (Sonnet: 5 sunset sliders, slow and locked modes load, ground uniforms 208 of about 275). All checked by Opus: game loads with no errors, sliders move the picture.
Not done: grass from 35 m up and cloud shadow gliding not seen by eye; River pool place shows hippos on dry grass with no water (all modes); dusk water lavender, green baobab crown, pale dots on the waterhole ring (owner now owns sunset colours).
Owner to decide: O3 cloud shadow colour (link with &cloudtint=old vs without); whether his own sunset and night settings (saved only in the browser) become the game's defaults.
Next: Painted canopies trees and bushes from tree-optimize-sandbox.html into the game (owner asked 2026-11-22).
