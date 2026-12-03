# Full Super Water Toon integration

Source: E:\Z Current Projects\Super Water Toon (read-only).

Open the existing Water editor and choose Water system > Super Water Toon (complete system). Choose Current water to return. The system selection and each editor keep their settings on this device.

## Original engine

The vendor directory contains the original FFT engine, ocean mesh and material, complete Toon fragment/vertex code, shore-wave and swash maths, terrain baker, original appearance editor, net texture, wave presets, wake and splash engines. SOURCE.json lists the source paths and hashes. These 18 files are unchanged copies. THIRD_PARTY_NOTICES.md is included.

This is the complete reference ocean system. The village lakes and rivers keep their existing water, levels and reflection system. The world camera, models, terrain shapes and sky renderer are retained.

## Integration files

- engine.js: creates the native ocean/material, extends its horizon to the world view, connects light, native clock, village boats, wake and splash. Source Neutral/sRGB water output is applied inside its water material, without changing the world renderer.
- terrain.js / terrain-worker.js: use the original baker for native R/G/B/A maps (height / shore distance / flood height / smoothed shore distance). Near 1024 m at 2 m resolution, medium 4096 m at 16 m resolution, broad 32768 m at 256 m resolution. Ground and prepared coastal rock surfaces are stamped; maps follow the camera and rebuild on seed changes.
- worker-bake.js: original terrain baker with its Three import adapted for a browser worker. All baking calculations are preserved.
- drawn-water.js: original CPU wave/shallow/shore-height calculation, with the streamed terrain sampler added.
- ground-wash.js: ports the original Toon beach wash onto existing ground. Each water system compiles its own wash, respecting the 16-texture device limit.
- editor.js / editor-adapter.js: full water/scene controls and the original appearance controller, plus export/import and world connections. Scene presets, wind, wavelength, swell, shore waves, foam, colour, surface patterns, wave tuning, speed, quality, pixel density, boat wake and splash are connected.
- wake-adapter.js: original wake code plus clearing its path when the nearest village boat changes.

The main world calls only the selected ocean simulation. Existing inland simulations remain independent. Moored and moving sea boats use the same drawn Toon height, including shallow shrink and shore waves.

## Verification

Run one browser check at a time:

    node work/second-water/check.cjs
    node work/second-water/confirm.cjs

Reports and captures are in work/second-water. Final main check: 17 passed, 0 browser errors. Targeted final check: 3 passed, 0 browser errors. The check compiles visible shaders before captures. Physical phone and performance parity are unmeasured.

Reuse the single village server on port 8155.

On this computer: http://localhost:8155/infinite.html?seed=108858&view=6&terrain=endless&shader=cel
On your phone (same wifi): http://192.168.0.26:8155/infinite.html?seed=108858&view=6&terrain=endless&shader=cel
