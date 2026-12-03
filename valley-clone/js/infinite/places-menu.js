// "Places" button at the top of the screen (Savanna 2 only): a list of spots from SAVANNA-MAP-PLAN.md to jump to.
// Each place: where the camera stands (cam x, z, metres above the ground) and what it looks at (look x, z).
// Ready scenes (2026-11-21): each view is framed on the planned herd there (homes read from savanna-animals.js
// generate() with seed 1), checked against the land: camera on open ground, clear sight line to the herd, and the
// highest far land (or the water) behind it where the place allows. main.js gathers the herds home and turns Water on.
export const SAVANNA2_PLACES = [
  { name: 'Start (home acacia)', cam: [0, 0, 1.5], look: [-41, -43] },   /* 2026-11-22: the same low camera as the opening view (was cam 8, 8, 6 m up, which looked down on everything) */               // acacia and the zebra herd 170 m out
  // (second pass 2026-11-21 after the coordinator looked at each one: every view now looks level-to-down at its subject,
  // subject in the middle of the frame, horizon in the upper third, open ground in front)
  { name: 'Zebra herd', cam: [-30, -154, 7], look: [-96, -130] },                   // zebras 70 m from the side, clear of the bush row
  { name: 'Waterhole (west bank)', cam: [125, 370, 10], look: [225, 370] },         // flamingos, hippos, looking east
  { name: 'Waterhole (elephants)', cam: [251, 510, 8], look: [238, 462] },          // elephants 50 m, the waterhole right behind them
  { name: 'River bend grove (giraffes)', cam: [328, 1005, 9], look: [328, 1072] },  // over the river (35 m) to the giraffes (67 m)
  { name: 'River bend grove (baboons)', cam: [517, 990, 16], look: [511, 1015] },    // baboons 26 m, looking down on them, river beyond
  { name: 'Baobab rise', cam: [-1299, -272, 10], look: [-1352, -262] },   /* 2026-11-22: the herd now stands west of this spot (was look -1257, -281, which faced away from it) */             // giraffes 60 m, looking west at the big range
  { name: 'Kopje rocks', cam: [1272, -688, 6], look: [1325, -674] },                // kopje 60 m, baboons at its west foot, east ridge behind
  { name: 'River pool (hippos)', cam: [1698, 2128, 30], look: [1742, 2140] },       // 2026-11-22 (owner: River pool hippos stood on dry grass): from the west bank, 45 m off and 30 m up, down onto the hippos wading in the river (seen in the game; at 5 and 13 m up the camera sat inside a riverside tree)
  { name: 'River mouth (flamingos)', cam: [2055, 3188, 4], look: [2065, 3227] },    // flamingo flock 40 m, open sea behind
  { name: 'North overlook', cam: [-400, -2800, 45], look: [0, -900] },               // the whole basin, herds as small shapes
  { name: 'Lion pride', cam: [322, -611, 5], look: [340, -645] },                    // 2026-11-22 (owner: "Yes, add lions"): the pride of four, 38 m off
  { name: 'Lion pride (west)', cam: [-1107, -102, 5], look: [-1080, -75] },          // the second pride, three lions
  // 2026-11-25 (owner: 'Place new animals'): the new groups from savanna-animals.js NEW_ANIMALS (homes read with seed 1)
  { name: 'Ostriches', cam: [-285, -332, 4], look: [-300, -350] },
  { name: 'Gazelles', cam: [-412, -470, 4], look: [-450, -500] },
  { name: 'Leopard', cam: [1176, -782, 5], look: [1150, -800] },
  { name: 'Big lion', cam: [-490, -806, 7], look: [-501, -834] },
  { name: 'Alligators (waterhole)', cam: [177, 335, 5], look: [169, 355] },
  { name: 'Alligators (north bank)', cam: [280, 292, 4], look: [264, 308] },
  { name: 'Rhino and baby', cam: [1010, -1260, 5], look: [1041, -1286] },
  // 2026-11-22 (owner: single huts and houses here and there): the 14 lone house spots of savanna-settlements.js, each
  // seen from about 38 m off on the side its front faces
  { name: 'House: waterhole lodge', cam: [-128, 438, 6], look: [-165, 445] },
  { name: 'House: river homestead', cam: [938, 888, 6], look: [965, 915] },
  { name: 'House: cattle post', cam: [1338, 1178, 7], look: [1370, 1210] },
  { name: 'House: twin huts', cam: [322, -611, 6], look: [340, -645] },
  { name: 'House: shop', cam: [748, -312, 6], look: [730, -345] },
  { name: 'House: rooftop house', cam: [1075, -484, 6], look: [1110, -500] },
  { name: 'House: herder kraal', cam: [1453, -127, 6], look: [1480, -100] },
  { name: 'House: painted house', cam: [-1723, 445, 6], look: [-1760, 455] },
  { name: 'House: mud house', cam: [-1107, -102, 6], look: [-1080, -75] },
  { name: 'House: forge', cam: [-927, 835, 6], look: [-955, 860] },
  { name: 'House: red house', cam: [-468, 1324, 6], look: [-490, 1355] },
  { name: 'House: river mouth lodge', cam: [2157, 2822, 6], look: [2165, 2785] },
  { name: 'House: north hut', cam: [342, -1523, 6], look: [350, -1560] },
  { name: 'House: east hut', cam: [2010, 875, 6], look: [2045, 890] },
];

// go(place) is given by main.js (it knows how to move the camera and build the land there)
export function createPlacesMenu({ places = SAVANNA2_PLACES, go }) {
  const css = document.createElement('style');
  css.textContent = `
    #places-btn{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:151;height:44px;padding:0 18px;border:0;border-radius:10px;
      background:#0f141c;color:#f1ead7;font:600 15px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
    #places-btn[aria-expanded="true"]{background:#e9b43c;color:#1b1b1b}
    #places-list{position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:151;display:flex;flex-direction:column;gap:4px;padding:6px;
      width:min(280px,calc(100vw - 20px));max-height:calc(100vh - 80px);overflow:auto;border-radius:10px;background:#0f141c;border:2px solid #3b5a68}
    #places-list[hidden]{display:none}
    #places-list button{min-height:44px;padding:0 12px;border:0;border-radius:8px;background:#294552;color:#f1ead7;font:500 15px system-ui,sans-serif;
      text-align:left;cursor:pointer;white-space:nowrap}
    #places-list button:active{background:#e9b43c;color:#1b1b1b}`;
  const btn = document.createElement('button'); btn.id = 'places-btn'; btn.textContent = 'Places'; btn.setAttribute('aria-expanded', 'false');
  const list = document.createElement('div'); list.id = 'places-list'; list.hidden = true;
  const open = on => { list.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
  btn.onclick = () => open(list.hidden);
  // PARKED 2026-11-22: the 'House: ...' places only show with &settlements=1 (the houses are hidden otherwise)
  const houses = new URLSearchParams(location.search).get('settlements') === '1';
  for (const p of places) {
    if (!houses && p.name.startsWith('House: ')) continue;
    const b = document.createElement('button'); b.textContent = p.name;
    b.onclick = () => { open(false); go(p); };
    list.append(b);
  }
  document.head.append(css); document.body.append(btn, list);
  return { setVisible(v) { btn.hidden = !v; if (!v) open(false); } };
}
