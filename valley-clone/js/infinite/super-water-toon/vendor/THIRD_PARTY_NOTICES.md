# Third-party notices

## Three.js 0.170.0

The runtime imports Three.js; examples fetch it from jsDelivr. Three.js and its example utilities use the MIT license. Source: https://github.com/mrdoob/three.js/tree/r170

The license is reproduced in `docs/THREE-LICENSE.txt`. Preserve it when bundling Three.js. Three.js is a peer dependency; its node_modules are not included in the release.

## Development tools

glslang/glslang-validator-prebuilt are used locally for verification. Executables, headers, libraries and archives are excluded from the customer package; their licenses apply if separately redistributed.

## References and procedural assets

Competitor screenshots/user recordings are excluded. Do not use those reference images in the listing. The new coral/fish helper uses code-generated geometry with no downloaded models/textures. The seller must review provenance/ownership of the remaining existing source before commercial launch.


## Pro demo: Dutch Ship Medium

The galleon in `pro/models/ship.glb` is the Poly Haven **Dutch Ship Medium** asset.
`pro/models/ship-small.glb` is a compressed derivative (smaller textures and quantized geometry).
Source: https://polyhaven.com/a/dutch_ship_medium
License: CC0; https://polyhaven.com/license
Authors listed by Poly Haven: James Ray Cock, Nicolo Zubbini, Rico Cilliers.
This model is a third-party demo asset, not an original Super Water model. The original GLB is
byte-identical to `models/dutch_ship_medium_2k.glb` in the Water Pro reference installation.

## Pro procedural noise helper

`pro/js/water-glsl.js` SAFE_HASH_GLSL uses the public David Hoskins **hash12 / Hash without Sine**
formula. It is used by the Pro water, wake and procedural sky, and is not an original invention
of this project. Attribution source: https://www.shadertoy.com/view/4djSRW
A published port also records its attribution: https://gist.github.com/davidar/5f9677a0ccfbd63d7a8657ad9af3a856
The local files did not include the helper's original license notice; confirm and preserve the
applicable notice before distributing a paid package. This is separate from Water Pro/Sky Pro.

## Local Water Pro source comparison, 2026-10-11

The read-only reference was `E:/Z ALL/threejs-water-pro`. Comparison evidence and file manifests
are in `pro/tools/source-audit/local-comparison.json`, outside the runtime import graph.
The reference is a deployed minified/obfuscated bundle, not original authored modules. Exact
file hashes, lexical scans (also with normalized identifiers), embedded shader scans and manual
architecture inspection found no substantial authored-code match. This supports independent
implementation but is not proof of complete historical provenance or absence of translated code.
The matching galleon asset is documented above. Three.js and standard mathematical techniques
are not exclusive Super Water inventions. Audit reference snapshots must not enter a release.
