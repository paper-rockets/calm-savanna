// Plain worker-safe pack data. Legacy tree and imported kinds retain their numbers.
export const SAVANNA_FIRST_KIND = 11;
export const PACK_FIRST_KIND = SAVANNA_FIRST_KIND;
export const PACK_TREES = [
  {"kind": 11, "key": "savannaAcacia", "label": "Umbrella acacia", "files": ["acacia_1385", "acacia_1422"], "lowFiles": ["low/acacia_1385", "low/acacia_1422"], "height": 7.73, "radius": 5.271, "span": 8.983},
  {"kind": 12, "key": "baobab", "label": "Baobab", "files": ["baobab_1200", "baobab_1237"], "lowFiles": ["low/baobab_1200", "low/baobab_1237"], "height": 9.956, "radius": 5.501, "span": 9.938},
  {"kind": 13, "key": "slenderBaobab", "label": "Slender baobab", "files": ["slender_1274", "slender_1274"], "lowFiles": ["low/slender_1274", "low/slender_1274"], "height": 11.723, "radius": 4.703, "span": 8.107},
  {"kind": 16, "key": "jungleBroad", "label": "Jungle broadleaf", "files": ["jungle_mediterranean/jungle_broad_3101", "jungle_mediterranean/jungle_broad_3120"], "lowFiles": ["jungle_mediterranean/low/jungle_broad_3101", "jungle_mediterranean/low/jungle_broad_3120"], "height": 13.333, "radius": 6.279, "span": 11.207},
  {"kind": 17, "key": "jungleEmergent", "label": "Jungle emergent", "files": ["jungle_mediterranean/jungle_emergent_3201", "jungle_mediterranean/jungle_emergent_3220"], "lowFiles": ["jungle_mediterranean/low/jungle_emergent_3201", "jungle_mediterranean/low/jungle_emergent_3220"], "height": 18.715, "radius": 7.442, "span": 12.518},
  {"kind": 18, "key": "stranglerFig", "label": "Strangler fig", "files": ["jungle_mediterranean/strangler_fig_3301", "jungle_mediterranean/strangler_fig_3320"], "lowFiles": ["jungle_mediterranean/low/strangler_fig_3301", "jungle_mediterranean/low/strangler_fig_3320"], "height": 14.361, "radius": 6.281, "span": 11.827},
  {"kind": 19, "key": "banana", "label": "Banana plant", "files": ["jungle_mediterranean/banana_3401", "jungle_mediterranean/banana_3420"], "lowFiles": ["jungle_mediterranean/low/banana_3401", "jungle_mediterranean/low/banana_3420"], "height": 3.153, "radius": 2.244, "span": 4.0},
  {"kind": 20, "key": "fern", "label": "Jungle fern", "files": ["jungle_mediterranean/fern_3501", "jungle_mediterranean/fern_3520"], "lowFiles": ["jungle_mediterranean/low/fern_3501", "jungle_mediterranean/low/fern_3520"], "height": 0.976, "radius": 1.558, "span": 2.814, "small": true, "nearOnly": true},
  {"kind": 21, "key": "fanPalm", "label": "Mediterranean fan palm", "files": ["jungle_mediterranean/fan_palm_3601", "jungle_mediterranean/fan_palm_3620"], "lowFiles": ["jungle_mediterranean/low/fan_palm_3601", "jungle_mediterranean/low/fan_palm_3620"], "height": 2.4, "radius": 1.613, "span": 2.609},
  {"kind": 22, "key": "fanPalmCluster", "label": "Clustered fan palms", "files": ["jungle_mediterranean/fan_palm_cluster_3701", "jungle_mediterranean/fan_palm_cluster_3720"], "lowFiles": ["jungle_mediterranean/low/fan_palm_cluster_3701", "jungle_mediterranean/low/fan_palm_cluster_3720"], "height": 2.442, "radius": 1.552, "span": 2.902},
  {"kind": 23, "key": "packCypress", "label": "Mediterranean cypress", "files": ["jungle_mediterranean/cypress_3801", "jungle_mediterranean/cypress_3820"], "lowFiles": ["jungle_mediterranean/low/cypress_3801", "jungle_mediterranean/low/cypress_3820"], "height": 7.705, "radius": 0.838, "span": 1.551},
  {"kind": 36, "key": "slimOvalBlush", "label": "Slim oval tree (blush)", "files": ["slim_cartoon/slim_oval_2135_blush", "slim_cartoon/slim_oval_2135_blush"], "lowFiles": [null, null], "height": 4.563, "radius": 0.764, "span": 1.406},
  {"kind": 37, "key": "slimCloud", "label": "Slim cloud tree", "files": ["slim_cartoon/slim_cloud_2201_forest", "slim_cartoon/slim_cloud_2218_lime"], "lowFiles": [null, null], "height": 4.187, "radius": 1.498, "span": 2.302},
  {"kind": 38, "key": "slimCloudCream", "label": "Slim cloud tree (cream)", "files": ["slim_cartoon/slim_cloud_2235_cream", "slim_cartoon/slim_cloud_2235_cream"], "lowFiles": [null, null], "height": 4.334, "radius": 1.462, "span": 2.419},
  {"kind": 39, "key": "slimWide", "label": "Slim spreading tree", "files": ["slim_cartoon/slim_wide_2301_forest", "slim_cartoon/slim_wide_2318_sage"], "lowFiles": [null, null], "height": 3.842, "radius": 1.835, "span": 2.948},
  {"kind": 40, "key": "slimWideBlush", "label": "Slim spreading tree (blush)", "files": ["slim_cartoon/slim_wide_2335_blush", "slim_cartoon/slim_wide_2335_blush"], "lowFiles": [null, null], "height": 3.97, "radius": 1.635, "span": 2.941},
  {"kind": 41, "key": "cotton", "label": "Cotton candy tree", "files": ["cotton_901", "cotton_902"], "lowFiles": ["low/cotton_901", "low/cotton_902"], "height": 4.086, "radius": 1.03, "span": 1.983, "useLowClose": true},
  {"kind": 42, "key": "dryGrass", "label": "Dry grass clump", "files": ["grass_1533", "grass_1570"], "lowFiles": ["low/grass_1533", "low/grass_1570"], "height": 0.87, "radius": 0.638, "span": 1.139, "small": true, "nearOnly": true},
  {"kind": 43, "key": "aloe", "label": "Aloe rosette", "files": ["aloe_1607", "aloe_1607"], "lowFiles": ["low/aloe_1607", "low/aloe_1607"], "height": 0.781, "radius": 0.538, "span": 0.894, "small": true, "nearOnly": true},
];
export const SAVANNA_TREES = PACK_TREES;
export const PACK_KIND_BY_KEY = Object.fromEntries(PACK_TREES.map(t => [t.key, t.kind]));
export const SAVANNA_KIND_BY_KEY = PACK_KIND_BY_KEY;
export const PACK_BY_KIND = Object.fromEntries(PACK_TREES.map(t => [t.kind, t]));
export const PACK_TREE_KINDS = Math.max(...PACK_TREES.map(t => t.kind)) + 1;
export const SAVANNA_MIX = [[11, .60], [12, .18], [13, .08]];
