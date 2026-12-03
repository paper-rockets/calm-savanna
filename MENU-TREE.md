# Savanna 2 menu tree

Read from the running game on 2026-11-22 03:25 (the real menu as built, not from the code). Bold = a folder you open.
Regenerate after menu changes: this file is a snapshot, the game is the truth.

## Scene tab
- buttons: Day | Dusk | Night
- Soft focus (depth of field) (button, opens the Soft focus panel)
- Tall grass editor (button, opens the Tall grass panel)
- Viewing mode (choice)
- Wildlife scene (choice)
- Camera height (m) (slider)
- **Picture**
  - Brightness (stops), Contrast, Saturation, Hue shift (degrees), Warmth (cool to warm), Tint (green to pink) (sliders)
- **Sunset**
  - Sun height, Rays, Contrast, Haze, Haze height, Haze start (sliders)
  - **Sky and light colours**
    - Zenith, Mid-sky, Horizon and haze (colours), Horizon glow (slider), Sunlight, Ambient light (colours),
      Sun intensity, Ambient intensity (sliders), Cloud light (colour)
- **Night**
  - Brightness, Colour amount, Grass and ground, Far hills colour, Animal colour, Cloud brightness, Water brightness (sliders)
  - **Sky and light colours**
    - same nine rows as under Sunset, for the night
  - **Stars and sky**
    - Star density, Star brightness, Star twinkle, Night sky lift, Milky Way band strength, Milky Way dust lanes (sliders)
  - **Moon**
    - Show moon (switch), Size, Brightness, Glow, Glow radius, Direction (degrees), Height in the sky, Spin speed (sliders),
      Moon colour, Glow colour (colours)
- **Performance**
  - Preset, View distance (choices), Distance softness (%) (slider), Render quality, Resolution, Exploring edge smoothing,
    Exploring grass (choices), Tuft distance (m) (slider)
  - **Bloom & shadows**
    - Bloom (switch), Bloom strength (slider), Shadows, Tree shadows (switches), Shadow distance (choice)
- **Music and wildlife**
  - Music, Wildlife (switches), Animal sandbox (button)
- **Nature sounds**
  - Sounds on (switch), Volume, Wind, Grass, Animals, Background (sliders)
- **Tools**
  - Debug, Trees (buttons, each opens a side panel)
- **Weather**
  - Weather (choice), Painted clouds (switch)
- **Advanced**
  - **Lighting**
    - **Sky & Gradients**
      - Horizon haze thickness (slider), Procedural sky, Gradient curve (switches), Gradient power, Mid-sky height (sliders)
      - **Day colors**
        - the same nine sky and light rows, for the day
    - **Night sky**
      - **Milky Way photo**: Opacity, Brightness, Contrast, Saturation, Hue shift, Tip up / down, Spin left / right, Roll (sliders)
      - **Aurora**: Opacity, Intensity, Speed, Altitude (sliders)
    - **Sun & god rays**
      - Custom hour (slider), Manual sun position (switch), Sun elevation (slider), Lock sun to player (switch),
        Normalize sun (switch), Sun azimuth, Sun disc size (sliders), God rays (switch), Ray style (choice)
      - Ray intensity, Ray strength boost, Ray length, Ray falloff, Ray samples (quality), Light threshold,
        Threshold softness, Ray reach, Reach curve (sliders), Ray tint (colour), Tint amount, Dust beams, Dust beam count,
        Dust drift (sliders)
      - Sunlit haze (light shafts) (switch), Haze strength (slider), Inner ray color, Outer ray color (colours),
        Summer color filter (switch)
    - **Fog**
      - Fog (switch), Fog look (choice), Fog start (m), Fog end (m) (sliders), Ground mist (switch),
        Mist opacity (fog density), Mist height (m), Mist layers, Haze density (sliders)
  - **Cinematic look**
    - Look (choice), Effect strength, Contrast, Saturation, Warmth, Vignette, Film grain (sliders), Wide framing (switch),
      Depth blur, Focus distance (m), Focus transition (m) (sliders), DSLR lens (switch)
  - **Colour grade (vibe)**
    - Look (choice), Look strength (slider)
    - **Shadow and highlight colour**: Shadow colour, Shadow amount, Highlight colour, Highlight amount
    - **Colour by colour**: Reds, Oranges and yellows, Greens, Cyans and teals, Blues, Purples and pinks
      (each: Hue shift, Saturation)
  - **Painted ground**
    - **Ground texture**: Grass picture (choice), Picture size, Texture strength (sliders)
    - **Cliff rock & steep slopes**: Cliff rock (switch), Rock size, Rock strength, Cliff threshold (sliders)
    - **Surface depth**: Surface depth (switch), Grass depth, Rock depth (sliders)
    - **Ground colour**: Brightness, Colour variation (sliders), Ground tint (colour), Reset ground colour (button)
    - **New looks (reloads the game)**: Softer photo grass (switch)
  - **Inspection**
    - Wireframe, World axes, Render statistics (switches)

## Flight tab
- **Flight controls**
  - Free camera, Glide physics, Seaplanes start on the water, Flight bob, Vapor trails, Speed streaks, Wind turbulence,
    Show flight model, Smooth moving shadows (switches), Model brightness (slider)
- **Sound**
  - Plane engine audio (switch), Engine volume, Music volume (sliders), Music track (choice)
- **Model illumination**
  - Overall brightness, Back / fill light, Ground bounce, Side and front rim, Night clarity (sliders)

## World tab
- **Settings files**
  - Export settings, Import settings (buttons)
- (the world map, Satellite view and Terrain card sit on this tab too; they are not part of the folder list)

## Side panel: Tall grass (buttons: Copy, Reset, Close)
- **Blades**: Detail, Density, Blade width, Height, Scale, Coverage, Open ground between clumps
- **Reach (metres)**: Blades reach to, Tufts start at, Tufts reach to
- **Tufts**: Tuft size, Tuft spacing
- **Far tufts**: Far tufts reach to (0 off), Far tuft spacing (metres), Far tuft size, Far tuft cover (1 all)
- **Blade shape**: Wind lean, most (degrees), Bend shape (1 curve, 2 tip)
- **Colour**: Colour bottom, Colour top
- **Wind**: Wind, Gusts
- **Animals**: Shadow on the grass

## Side panel: Soft focus (button: Close)
- Soft focus on
- **Focus**: Animals + tap, Manual
- **Blur**: Backdrop only, Front and back
- **Speed**: Lower detail far away (faster)
- **Check**: Focus view (green sharp, red in front, blue behind), Reset to default

## Not read into this map
- The Debug and Trees side panels (opened from Tools).

## Things that look untidy (for the next menu pass)
- Three different "Contrast" sliders: Picture, Sunset, and Advanced > Cinematic look.
- "Exploring grass" and "Tuft distance (m)" sit under Performance, while everything else about grass is in the Tall grass panel.
- Advanced > Lighting > Sun & god rays has about 28 rows in one list. On Savanna 2 most of the ray rows do nothing at
  sunset (the Sunset "Rays" slider drives the sunset rays) and nothing at night.
- "Day colors" is still deep under Advanced > Lighting > Sky & Gradients, while the Sunset and Night colours are now on
  the main page. There is no "Day" folder to match "Sunset" and "Night".
- Advanced > Lighting > Night sky now holds only Milky Way photo and Aurora.
- "Day colors" is spelled the American way; the rest of the menu says "colour".
