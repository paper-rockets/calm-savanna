# Soft focus (depth of field): what was done, what works, what did not

Written 2026-11-21 04:38 by Claude. Folder: `E:\Z Current Projects\Gemini Terrain`

Game link on this computer: http://localhost:8130/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow
Game link on the phone (same wifi): http://192.168.0.17:8130/infinite.html?terrain=island-savanna2&shot=giraffes&mode=slow

## 1. Works and is saved (committed)

| What | Where you find it | Checked how |
|---|---|---|
| Soft focus: the thing in focus stays sharp, the rest goes soft like a camera lens (look taken from the Savanna DOF demo in `E:\Z REA\dof`, rewritten for this game) | Settings cog > **Soft focus (depth of field)** button, under Day / Dusk / Night | Pictures on PC and phone size, no errors |
| Soft focus panel: on switch, Animals + tap / Manual focus, Amount, Largest blur, Sharp zone depth, Focus view (green / red / blue), Reset | Opens from that button; right side on PC, bottom sheet on phone | Opened through the menu in a test; tap on a giraffe and on the ground moved the focus; settings were saved |
| Blur worked out on a half-size picture (cheaper) | Automatic | Picture looked the same as full size |
| "Backdrop only" (default) or "Front and back" | Panel, Blur section | Built; not looked at closely in a picture |
| "Sharp up to" slider (keeps everything near the camera sharp) | Panel, Blur section | Built; not looked at in a picture |

Speed measured once on a quiet PC (giraffe scene, first full-size version): off 20 FPS, on 17 FPS, strongest 15 FPS.

## 2. Built but NOT saved (not committed) and not confirmed by you

| What | State |
|---|---|
| **Lower detail far away** (your idea: lower resolution with distance, blur on top; only while soft focus is on). Near part full size, middle half size, far quarter size. Switch in the panel under Speed. | One good test: soft focus 22 FPS without it, 26 FPS with it, picture looked right. After that I changed it several times (animals no longer cut in half, bands start further away, shadow fix, window-size fix) and those changes were never seen running. |
| **Debug box** top left (tilt, turn, height, place, picture size, focus, band distances) | Works: your screenshots show it. Shows whenever soft focus is on. Meant to be temporary. |
| Band colours (green / blue) checkbox in the panel | Never seen running |
| **Performance preset** row (Cozy balanced / Full detail) and new start values (0.75 km, Balanced, Painted tufts 112 m) | Written, never tested: you said stop |
| One line in `field-grass.js` (a blade can not be wider than it is tall) | Did NOT fix the dashed lines. Harmless, but can be taken out. |

Files: `valley-clone/js/infinite/graded-render.js` (new), `atmosphere-post.js`, `main.js`, `soft-focus-panel.js`, `field-grass.js`, plus test tools in `tools/`.

## 3. Did not work

**The dashed lines in the grass are still there.**

What is known for sure:
- They show with **soft focus completely off**. Reproduced at your exact view: place x 7.2 z -9.4, tilt -0.9, turn 244, height 3.26, 85% res, Balanced, window 1920 x 911. Picture: `tools/shots/lineo-off-crop.png`.
- So they are **not** from soft focus or the distance bands. Your debug box also showed the bands starting at 200+ m while the lines sit 20 to 40 m away.
- You hid "Near blades" and "Mid-distance grass" in the Debug panel and the line went away. So it is in the grass.
- Enlarged, the line is a row of tiny dark specks, 2 to 4 pixels wide and 1 pixel tall, evenly spaced, lying on a ring around the camera (`tools/shots/shadow-a-zoom8.png`). On flat land a ring lands on one screen row, which is why it looks like a line and only at low angles.
- Not caused by: Windows screen scaling (you saw it at 100% too), sun shadows landing on the grass, grass throwing shadows (it throws none).

What I tried that failed:
- Removing a hard cut-off in the band code: no change (the lines were never from the bands).
- Making squashed grass blades vanish (`field-grass.js`): no change.
- An automatic "count the dashes while hiding each part" test: too crude to trust.

Not finished: the test that hides only the painted grass clumps, then only the blades, to say which of the two draws the specks (`tools/line-rings.mjs`). You stopped it before it ended.

Leads for whoever continues:
1. Run `node tools/line-rings.mjs` and look at `tools/shots/rings-a-all.png`, `rings-b-no-tufts.png`, `rings-c-no-blades.png`.
2. The other chat changed the far grass during this work (commit f985761, "painted cards in the far band"). Worth checking whether the specks are those cards.
3. This looks like the same problem you reported on 18 November (thin dashed lines in the giraffe view), which nobody could reproduce then. The view above reproduces it.

Also not done:
- Speed of soft focus on the real phone is unknown (the test tops out at 60).
- Speed of the half-size blur and of "Backdrop only" was never measured on a quiet PC.
- Tapping a tree focuses the ground behind it.
- The "render only half the tree" idea was discussed, not built (small gain, about 1 FPS).

## 4. What I would do next

1. Decide about the uncommitted work in section 2: keep and save it, or throw it away. Nothing there is confirmed by you.
2. Find the dashed lines with the finished test in section 3, then fix them in the grass.
3. Measure soft focus on a quiet PC and on the phone.
