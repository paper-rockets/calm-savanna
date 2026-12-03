# Procedural trees and biome plants

Original procedural shapes inspired by the supplied tree references. No source meshes, textures, or animations are reused. The seagull is outside this plant pack.

## Use the generator in Blender

1. Install `savanna_generator_addon.zip` using **Edit → Preferences → Add-ons → Install from Disk**, then enable **Savanna & Fantasy Plant Generator**. Tested in Blender 5.2.
2. In the 3D View, press **N** and open **Plants**.
3. Choose a preset, seed, height, canopy width, branching/density, mesh detail, and dry/wet season. Click **Generate plant**. Plants appear at the 3D cursor. Changing presets supplies a sensible default height.
4. For cotton candy, choose pink or lavender and set the fiber count. Zero gives a smooth candy tree; 500 is economical; 2,200 is the detailed sample. Each fiber adds 14 triangles.
5. For a patch, choose **Savanna**, **Jungle**, or **Mediterranean**, then set area width, tree count, and understory count and click **Generate biome**. Instances share prototype meshes. Generate again to replace the previous generated patch.
6. Select plants, set the GLB path, and click **Export selected GLB**.

`Replace generated plants` affects only objects in the `Generated_Plants` collection. Biome generation affects only `Generated_Biome`. Other scene objects and the original reference files are untouched. Meshes are baked at generation time; change settings and generate again to rebuild them. Seeded generation is repeatable with the same Blender version and settings.

Alternatively, keep `savanna_generator.py`, `jungle_geometry.py`, and `tropical_geometry.py` together, open `savanna_generator.py` in Blender's Text Editor and click **Run Script** once per session. Do not also run it when the add-on is enabled. The add-on ZIP already contains all three modules.

## Included assets

- 12 cartoon trees: cloud, tall, spreading, and clustered; three seeds each.
- 12 additional slim-trunk cartoon trees in `assets/slim_cartoon/`: teardrop, oval, cloud, and spreading crowns in forest green, lime, sage, cream, and blush. Choose **Slim teardrop**, **Slim oval**, **Slim cloud**, or **Slim spreading** in the generator, then select the cartoon palette and optional faceted crown. `slim_cartoon_trees.blend` and `slim_cartoon_gallery.glb` contain this additional set.
- 2 cotton-candy trees, with actual geometric fuzz that exports to GLB.
- 12 savanna plants: broad and slender baobabs, leafless baobabs, umbrella acacias, shrubs, dry grass clumps, and aloe rosettes.
- 18 jungle and Mediterranean plants in `assets/jungle_mediterranean/`: broadleaf jungle trees, emergent trees, strangler figs, banana plants, ferns, Mediterranean fan palms, clustered fan palms, Mediterranean cypresses, and coconut palms; two seeds each. Their 18 additional lower-detail variants are in that folder's `low/` directory.
- `assets/low/`: 14 lighter variants for the savanna and cotton assets. Savanna variants preserve the generated silhouette through decimation. Cotton low variants use a reduced crown budget and 500 fibers.
- `procedural_plant_gallery.glb`: all 26 sample assets in a gallery arrangement.
- `savanna_biome.glb`: 252 placements using 11 shared meshes, with no terrain or lights.
- `procedural_plants.blend`: sample gallery plus the savanna collection, initially hidden.
- `savanna_demo.blend`: the savanna scene with preview ground, camera, and lights.
- `jungle_mediterranean_plants.blend`: the additional plant gallery and hidden jungle/Mediterranean biome collections. `jungle_biome.glb` has 170 instances using 11 meshes; `mediterranean_biome.glb` has 145 instances using 11 meshes. Their demo scenes include preview ground, cameras, and lights.

The combined delivery contains **56 standard sample assets and 32 lighter variants**. `Slim_Cartoon_Trees.zip` and `Jungle_Mediterranean_Plants.zip` are smaller focused downloads.

Single assets have a ground-level origin and use meters. Blender uses Z-up; GLB exports use glTF Y-up. Preview boards normalize asset sizes for comparison, so the thumbnails do not show relative scale.

## Performance

| Asset | Standard triangles | Lighter sample triangles |
|---|---:|---:|
| Cartoon trees | 1,244–1,356 | Standard already lightweight |
| Slim cartoon trees | About 1,000 | Low detail available in generator |
| Broad/slender baobabs | 5,368–5,928 | 2,147–2,371 |
| Dry baobabs | 1,480 | 814 |
| Acacias | 4,448 | 1,779 |
| Shrubs | 954 | 524 |
| Grass | 480 | 264 |
| Aloe | 192 | 105 |
| Cotton candy | 32,044 | 7,632 |
| Jungle broadleaf | 2,772 | 1,100 |
| Jungle emergent | 3,508 | 1,512 |
| Strangler fig | 3,164 | 1,396 |
| Banana | 1,106 | 762 |
| Fern | 1,314 | 944 |
| Fan palm | 1,088 | 860 |
| Clustered fan palm | 3,264 | 2,580 |
| Cypress | 748 | 368 |
| Coconut palm | 3,808–3,888 | 2,460–2,540 |

All assets use one shared opaque material and vertex colors, with no texture images or alpha cards. GLB plants contain one mesh primitive each. Linked meshes are retained in the biome GLBs; runtime batching depends on your engine. Low folders are provided as separate models; configure distance-based switching or cross-fading in your engine. The additional jungle/palm lower-detail variants are independently generated from the same seed with fewer canopy segments, leaves, or branches, so use cross-fading when changing detail. No automatic LOD switching, wind animation, collision meshes, or terrain generation is included.

Cotton candy is a fantasy preset and is excluded from savanna scattering. Its fibers are for close views; use the lighter version or zero fibers for distance. Counts and file sizes are recorded in `asset_manifest.json` and `lod_manifest.json`.

Geometry and exports were checked for valid indices, finite positions/normals, vertex colors, material count, and preserved mesh sharing. Exported GLBs were reimported into Blender for preview rendering. See `validation_report.json` and `generator_checks.json`. Runtime FPS has not been benchmarked in a game engine.

## Rebuild the sample pack

Run Blender with:

```text
blender --background --python savanna_generator.py -- --build-pack
```

This rebuilds the original 26-asset sample pack beside the script. The additional slim/jungle/Mediterranean samples and lighter variants are already included in this delivery; use their recorded seeds and presets in the panel to reproduce them. **Low** mesh detail can generate additional economical plant variations. Height is a generation parameter; curved crowns and fronds can change the exact resulting bounds.

## Reference context

The additional trees are original procedural designs using general tropical and Mediterranean morphology. The linked third-party models and textures were not downloaded or reused. Some Sketchfab viewer images were inaccessible, so these assets are species/style interpretations rather than visual replicas. Reference pages: [Jungle Tree 1](https://sketchfab.com/3d-models/jungle-tree-be8dbe4d128b4c4089e39e9bfdab7962), [Jungle Tree 2](https://sketchfab.com/3d-models/jungle-tree-52b35ed5eb524c57aa6e2ea3f6923e21), [Poly Jungle large plants](https://sketchfab.com/3d-models/poly-jungle-large-plants-a5f970f34fd54adb95157129c507818b), [fan palm](https://sketchfab.com/3d-models/realistic-hd-mediterranean-fan-palm-1930-db1b8aa7f06b499f9de68460de1eea6b), [cypress](https://sketchfab.com/3d-models/mediterranean-cypress-e4e9daa6e0124fd181ea669402ac3252), and [coconut palm](https://sketchfab.com/3d-models/cocos-nucifera-asset-1-acd9e5bf966b424f9ad463bd14314fdc).
