# Savanna 2 map plan: trees, bushes, herds, hero spots, small settlements

Made 2026-11-21 by Claude (Map chat) from the owner's four screenshots and the real island numbers.
This is a PLAN only. No game code was changed. Positions are in game metres (x = east, z = south, start = 0,0).

## The island as it is now (measured)

- Size: about 7 km wide (x -4000 to 3200) and 8 km tall (z -4400 to 3600).
- A ring of high ground round a wide basin: the big western range (x -3600 to -2800, top 349 m at -3200,-2000),
  a northern range (z -4000 to -3200), a thinner eastern ridge (x 2000 to 2400), a hill in the far south (-800, 2800).
- The basin floor is the gold plain (25 to 60 m high). The lowest, flattest part runs from the middle to the south-east.
- Waterhole: at (219, 355), about 80 m across the middle, 400 m from the start.
- River: starts at (-630, 670), runs east past (320, 1040) and (1100, 1180), then south to the sea at (1930, 3070).
- Start: (0, 0), looking north-west at the western range.
- Trees now: scattered almost evenly, very thin. Herds now: dropped at random anywhere on good ground.

## The idea in one line

Water decides everything. Green and trees follow the water, grazers stay on the open grass near it, browsers stay in the
trees, people settle on the bank above it. Empty plain between these is on purpose: it makes each spot feel like a find.

## What is wrong in the screenshots (visual fixes, most important first)

1. Ground stripes. From the air the plain is long parallel light and dark bands, like a ploughed field. Break them into
   soft uneven patches, or fade them out when the camera is high.
2. The waterhole reads as a grey-brown mud stain (picture 2) or a dull dark patch (pictures 1 and 4). It needs clear
   blue water, a pale sandy rim, a darker wet-mud ring, then a ring of green grass. It should be the brightest, most
   inviting thing in view, not the dullest.
3. The bush row behind the start acacia looks like a dark green worm from the air. It was built for the locked start
   view only. Break it into 5 to 7 separate clumps with gaps, or show the solid row only in the locked view.
4. Trees are lonely and even. One tree every few hundred metres with nothing around it reads as "placed by a computer".
   Trees should come in families (see the tree rules below).
5. Rocks are tiny pale-blue pebbles sprinkled evenly. They read as litter. Gather them into a few real outcrops, warm
   grey-brown, and remove the loose sprinkle from the open plain.
6. Tree shadows are soft dark blobs that sit apart from the trunk in places. They should touch the trunk base.
7. The far ground has muddy olive-green smears and the mountains are one flat blue-grey wall with vertical streaks.
   Give the far plain a clean gold-to-pale-gold fade and the mountains two or three flat toon bands.
8. The horizon has a bright cyan strip under the blue sky in the high views. Blend it.
9. No green anywhere near water. A green belt along the river and round the waterhole is the cheapest way to make the
   map read as alive.

## Tree and bush rules

- Families, not singles: one big tree, one or two smaller ones within 15 to 25 m, and 3 to 6 bushes at their feet.
- River belt: a broken line of trees 20 to 60 m from both banks along the whole river, thickest on the outside of bends.
  Gaps every 150 to 300 m so animals (and the camera) can reach the water.
- Waterhole: a crescent of 8 to 12 trees on the north and east side only. The south and west bank stays open mud and
  grass so herds can stand there and you can see them from the start side.
- Foothill woodland: a band of denser trees along the foot of every range (ground 60 to 140 m high). It frames every
  long view and hides the hard join between plain and mountain.
- Herd lawns: the open plain between spots stays almost empty of trees on purpose (one family per 400 to 600 m).
- Baobabs: never in groups of more than three, always on a slight rise, always with clear grass round them.
- Bushes: in dips and dry gullies, round rock outcrops, at the edge of every grove. Never evenly sprinkled.
- Sizes: mix them. In each family one tree is clearly the biggest (1.3x), the others smaller (0.7 to 0.9x).
- From any place you stand: one tree close, two or three groups in the middle distance, a tree line far away.

## Hero spots (the cozy views)

Each is a small composed scene 600 to 1500 m from the next, with a landmark you can see from the one before.

1. Home acacia (0, 0), looking north-west. Already built. Add: a zebra herd grazing 150 to 250 m out, and break the
   bush row into clumps.
2. The waterhole (219, 355). The heart of the map. Tree crescent on the far side, open near bank, elephants drinking,
   hippos in the water, zebra waiting their turn. Best seen from the west bank looking east in warm light.
3. River bend grove (500, 1060). The thickest trees on the map, green grass, giraffes browsing, baboons in the shade.
   The river curls round it.
4. Baobab rise (-1500, -300). Three huge baobabs on a low rise on the west plain with the big range right behind them.
   The "poster" view. A rhino or two in the bush below.
5. Kopje rocks (1300, -700). One big warm rock outcrop at the foot of the east ridge with a single tree growing from
   it. Baboons on the rocks. Looking west from here you see the whole plain and the sunset side.
6. River mouth (1900, 3000). Where the river meets the sea: sand, shallow water, a few trees, one raised thatch lodge.
   Flamingos here if they are switched back on.
7. North overlook (-400, -2800). Up the foothill of the northern range, looking south over the whole basin: you see the
   waterhole, the river line and the smoke of the hamlets. The "map in one look" view.

## Ready scenes for viewing (owner 2026-11-21: "some ready scenes for viewing")

Each hero spot also becomes a ready-made scene you can jump to: the camera goes to a chosen place and angle, the
animals for that scene are already standing or walking in the right spots, and it looks composed the moment it loads.
The game already has this for the waterhole (savanna-wildlife-views.js and savanna-wildlife-scenes.js: locked and cozy
views with a herd walking in to drink). Build the new scenes the same way, one per hero spot:
1. Home acacia: zebra herd grazing in the middle distance.
2. Waterhole: elephants drinking, hippos in the water (exists, improve the look).
3. River bend grove: giraffes browsing at the tree line, baboons in the shade.
4. Baobab rise: the three baobabs against the big range, a rhino pair below.
5. Kopje rocks: baboons on the rocks, the plain and far range behind.
6. River mouth: the lodge on the beach, hippos in the pool upriver.
7. North overlook: the whole basin, no close animals, herds as small shapes on the plain.
A small scene picker (list of names) lets you jump between them.

## Herds (where and why)

- Zebra (the big herds): on the open herd lawns. Main ones near (700, -900), (1500, 300) and (-600, -1200), plus one
  that visits the waterhole. Always in the open, never in the trees.
- Elephants: a family on the path between the waterhole and the river (200 to 600, 400 to 1000), a second in the
  western foothill woodland.
- Giraffes: only where there are trees: the river bend grove, the baobab rise, the northern foothills.
- Rhinos: alone or in pairs in bush patches, west plain and south plain near (-1200, 1500).
- Hippos: only in water: the waterhole and one deep river pool near (1700, 2000).
- Baboons: the kopje rocks and the river trees.
- Rules: no herd inside 150 m of a hamlet (cattle shed and kraal cover that), no two big herds inside 400 m of each
  other, at least one herd in sight from every hero spot.

## Small settlements (owner: no big villages, no big buildings)

Only the buildings the owner circled in the Cozy Buildings page (http://localhost:8170/, Savanna set):
round mud hut, twin round huts, thatched mud house, painted mud house, small red house with thatch lean-to,
rooftop pergola house, forge and workshop, shop with the striped awning, raised thatch lodge, stilt granary,
stick kraal, cattle shed.
NOT used: mosque, tin roof school, colonial veranda house, white stone tower house, water tower, lookout tower,
open pavilion.

- River hamlet (950, 900), on the dry bank about 250 m north of the river. 5 or 6 buildings in a loose circle round a
  bare earth yard: two round mud huts, twin round huts, stilt granary, stick kraal, cattle shed. One big shade tree in
  the middle.
- Foothill hamlet (-2000, 600), at the foot of the western range. 4 or 5 buildings: painted mud house, thatched mud
  house, forge and workshop, small red house with lean-to, stilt granary.
- Crossing (700, -300), three buildings where the paths to the waterhole and the east plain meet: the shop with the
  awning, the rooftop pergola house, one round mud hut.
- Lone buildings: a raised thatch lodge 250 m west of the waterhole looking over it (the safari camp view), a second
  raised thatch lodge at the river mouth, a herder's kraal with one round hut on the east plain near (1700, -200).
- Bases (owner note 2026-11-21, picture of the open pavilion): some buildings stand on a stone slab or plinth. In the
  game that slab has to be removed (or sunk into the ground) so the building sits on bare earth, not on a paving
  tile. Check every building used for a base before placing it.
- Rules: never more than 6 buildings together, always on flat dry ground 150 m or more from water, each with one or
  two shade trees and bare earth round it, none inside the locked start view.

## Build order (each step can be checked on its own)

1. Visual fixes 1 to 3 (stripes, waterhole look, bush row). Biggest change for the least work.
2. Tree rules: river belt, waterhole crescent, foothill band, families. (Trees chat owns the tree code.)
3. Rock outcrops in place of the pebble sprinkle, including the kopje.
4. Herds moved from random spots to the places above. (Animals chat owns that code.)
5. Hero spots 4 to 7 dressed by hand.
6. Settlements, from the Cozy Buildings models. Needs a check first on how those models load into the game.
7. The remaining visual fixes (shadows, far ground, mountains, horizon).

## Dusk / sunset (owner 2026-11-22: "important", "current one is bad")

Target: the sunset in E:\Z Completed Projects\Savanna Parallax 3D (owner's picture, localhost:8291/?sun=0.02): a big
pale-yellow sun sitting on the horizon, wide soft sun rays fanning up, sky from hot orange at the sun to deep red
above, flat yellow toon clouds lit from below, mountains as warm purple-pink silhouettes, the whole ground in deep
orange-red, animals and trees as dark warm silhouettes with a thin light rim. See whether that project's sunset code
(sky, sun disc, rays, colour grade) can be reused for the game's Dusk button (top bar, data-time-of-day="dusk").
The game's current Dusk (owner's second picture) against that target: sky is a dull salmon-orange, not hot orange to
deep red; clouds are heavy mauve-purple blobs, not flat bright yellow lit from below; sun rays are one narrow faint
streak, not a wide fan; the sun is a plain disc partly behind cloud; the far hills are a flat olive-brown band, not
warm purple-pink layers; the bush thickets and the tree turn dark blue-purple and read as flat stains on the ground;
rocks stay pale blue-green; the grass turns grey-brown and loses its glow; no warm rim light on animals or trees.
God rays (owner 2026-11-21): the rays should ideally shine AROUND clouds and trees: clouds and tree crowns block the
light and cast dark gaps in the fan, with bright shafts coming through the openings between them and past their
edges. Not one even fan painted over everything.
Strong rays (owner 2026-11-21, reference picture of a figure on orange hills against a hazy sun): the shafts must be
strong and readable at a glance: long light shafts and dark shadow streaks fanning out from the sun past whatever
blocks it (trees, clouds, hills, animals), thick warm haze near the sun, a bright yellow-white glow on the ground
where the light pours through a gap. One strength number to turn it up or down, strong by default.
Other usable things seen in that folder (file names only): frontgrass.js and grassfield.js (grass), about ten
rocks-and-bushes models, acacia and baobab models, a low-poly lion.

## Codex target paintings (owner 2026-11-21: "codex used the Location screenshots")

15 pictures in C:\Users\macie\.codex\generated_images\01a20163-6ce2-7b90-883b-4beda945effd\ (exec-*.png, 1825 x 862):
Codex repainted the game's location screenshots as the look to aim for. What they show that the game does not have yet:
- Grass: big sweeping, curved, wind-blown brush strokes, with flowing light yellow crests and deep orange troughs.
  Not flat colour and not straight bands.
- Trees: smooth umbrella crowns built from a few flat, rounded tone layers (light top, mid, dark underside), warm
  red-brown trunks with visible branches, soft long violet shadows on the grass. No spiky leaf noise.
- More trees and in groups: a grove of many acacias (picture 9), big trees framing the view from the foreground (7),
  a huge baobab as the subject (3).
- Water: brighter turquoise-blue, paler at the shallow edge, a clean sandy rim, the green bank grass also in strokes.
- Mountains: layered blues with soft violet strokes, lighter with distance.
- Dusk (picture 10): purple-violet sky above, pink clouds, orange-yellow at the horizon, a small sun on the horizon,
  red-orange grass with long dark shadows from the trees.
- Clouds: flat, clean, white with a pale blue underside.

## Not known yet

- How the Cozy Buildings models are exported and whether the game can load them as they are.
- Whether flamingos are meant to be switched off for good (their herd count is 0 now).
- The exact ground height at each spot was read from a 400 m grid, so each spot may shift up to 200 m to find its rise
  or flat when it is built.
