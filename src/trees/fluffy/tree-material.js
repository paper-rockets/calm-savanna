// tree-material.js - how the trees are painted. Made to work with shared (instanced) trees.
// Based on Fluffy Tree - Three.js, MIT License, Copyright (c) 2025 Leonardo Soares Goncalves (see LICENSE).
//
// One material per species. Every tree of that species uses the same one, and it also draws the
// trunk and the solid filler, so a tree is one draw call.
// The look is a switch inside the material (uStyle), so changing it rebuilds nothing:
//   0 Fluffy       the soft anime look (as before)
//   1 Birch soft   the same shading plus a light rim round the crown, a gentler leaf wiggle and
//                  a sharper, speckled leaf edge (borrowed from the birch in the infinite-terrain app)
//   2 Ghibli toon  two or three flat colour steps with a thin dark line on the leaf edges
// In every look: birch bark for the species that ask for it, and leaf cards that shrink or grow
// one by one when a tree changes detail level.
import * as THREE from 'three';
import { NOISE } from './wind-noise.js';
import { PALETTE, toonSet } from './palettes.js';
import { leafFor } from './leaf-textures.js';
import { gameRamp, updateGameRamp, makeGameRamp, GAME_LIGHT } from './game-looks.js';
import { LEVEL_KIND } from './species.js';

export const STYLE_NAMES = ['Fluffy', 'Birch soft', 'Ghibli toon', 'Game', 'Cozy cel', 'Painted toon', 'Character toon'];

// Values shared by every tree material. Change them here and all trees follow.
export const sharedUniforms = {
    uTime: { value: 0 },
    uStyle: { value: 0 },
    uGameRamp: { value: gameRamp },
    uLightDirection: { value: new THREE.Vector3(0, 1, 0) },
    uGradientStart: { value: -1.0 },
    uGradientEnd: { value: 2.7 },
    uWindStrength: { value: 0 },          // wind off (owner, 2026-11-11); the Leaf wind slider can turn it back on (it was 0.05)
    uWindFrequency: { value: 5.0 },
    uWindSpeed: { value: 0.4 },
    uNoiseMap: { value: null },
    uSprayMap: { value: null },           // small separate leaves for the painted look (leaf-textures.js drawSpray)
    uWiggle: { value: new THREE.Vector4(0.53, 0.17, 0.56, 0.35) },   // speed, size in the world, size on the leaf, mix of the two
    uRimPower: { value: 1.83 },
    uAlphaCut: { value: 0.5 },
    uTrunkLift: { value: 0.45 },          // Fluffy/Birch soft: steady light on the trunks, which sit in the crown's shadow (owner, 2026-11-11: "trunks look too dark")
    uEdgeWidth: { value: 0.16 },
    uShowLod: { value: 0 },               // 1 = every tree tinted by the detail level it is drawn at (js/lod-colours.js, owner 2026-11-12)
    uHideLeaves: { value: 0 },           // 1 = leaf cards and filler are not drawn, only the trunk and branches (owner 2026-11-12: "option to hide leaves, to reveal trunk")
    uPaint: { value: 1 },                 // painted look up close, like Painted valley (owner, 2026-11-12); 0 = off
    uPaintRange: { value: new THREE.Vector2(45, 70) },   // full until x metres, gone by y metres: near AND middle level (owner, 2026-11-12: "middle too"; middle ends near 60 m)
    uToonSteps: { value: new THREE.Vector2(0.05, 0.62) }               // where shadow turns to mid, and mid to lit
};

const VERTEX_HEAD = `
    attribute vec3 aInfo;   // x: 0 leaf card, 1 solid filler, 2 trunk.  y: brightness.  z: small colour turn.
    attribute vec4 aGrow;   // xyz: the middle of this corner's leaf card.  w: the card's turn number (0..1), -1 = never shrinks
    #ifndef USE_BATCHING
        attribute vec4 aTree;   // per tree: colour turn, richness, brightness, share of this level shown
    #endif
    varying vec3 vInfo;
    varying vec4 vTree;
    uniform float uTime;
    uniform float uStyle;
    uniform float uWindStrength;
    uniform float uWindFrequency;
    uniform float uWindSpeed;
    uniform sampler2D uNoiseMap;
    uniform vec4 uWiggle;
    uniform float uSway;    // 1 = moves in the wind, 0 = stands still (Spruce 6)
    uniform float uHideLeaves;
    ${NOISE}
`;

// Wind: leaves flutter, the filler moves a little, the trunk stays stiff.
// Fluffy uses the old maths noise; the other looks read a small noise picture (cheaper, less "jelly").
const VERTEX_WIND = `
    #include <begin_vertex>
    // Smooth switch between detail levels (see Forest.update): the tree's 4th number says how much of
    // this level shows (plus = coming in, minus = going out). Each leaf card grows from, or shrinks
    // into, its own middle point when its turn comes, so cards come and go one by one. No dots.
    vTree = treeData();
    // Far thinning (Forest.update): above 1 the 4th number also carries how much bigger the tree is drawn.
    float thinGrow = 1.0;
    if (vTree.w > 1.0001) {
        float g = floor((vTree.w - 0.0001) / 2.0);
        vTree.w -= 2.0 * g;
        thinGrow = 1.0 + g / 100.0;
    }
    if (aGrow.w >= 0.0) {
        float levelShare = vTree.w < 0.0 ? 1.0 + vTree.w : vTree.w;
        float cardSize = clamp((levelShare - aGrow.w * 0.6) / 0.4, 0.0, 1.0);
        transformed = aGrow.xyz + (transformed - aGrow.xyz) * cardSize;
    }
    transformed *= thinGrow;
    #if defined( USE_BATCHING )
        mat4 fluffyInstance = batchingMatrix;
    #elif defined( USE_INSTANCING )
        mat4 fluffyInstance = instanceMatrix;
    #else
        mat4 fluffyInstance = mat4(1.0);
    #endif
    vec3 fluffyWorld = (modelMatrix * fluffyInstance * vec4(position, 1.0)).xyz;
    float fluffySway = (aInfo.x < 0.5 ? (0.6 + position.y / 10.0) : (aInfo.x < 1.5 ? 0.3 : 0.0)) * uSway;
    if (uStyle < 0.5) {
        float fluffyNoise = cnoise(vec3((fluffyWorld.x + fluffyWorld.z * 0.6) * uWindFrequency, fluffyWorld.y * uWindFrequency, uTime * uWindSpeed));
        transformed.xyz += normalize(vec3(1.0, 0.0, 1.0)) * fluffyNoise * uWindStrength * fluffySway;
    } else {
        float wiggleTime = uTime * uWiggle.x * uWindSpeed * 2.5;
        float wiggleWorld = texture2D(uNoiseMap, fluffyWorld.xz * uWiggle.y + vec2(wiggleTime, wiggleTime * 0.73)).r * 2.0 - 1.0;
        float wiggleLeaf = texture2D(uNoiseMap, uv * uWiggle.z + vec2(-wiggleTime * 0.41, wiggleTime * 0.29)).r * 2.0 - 1.0;
        transformed.xyz += normal * mix(wiggleWorld, wiggleLeaf, uWiggle.w) * uWindStrength * 1.8 * fluffySway;
    }
    vInfo = aInfo;
    // Hide leaves: every leaf card and filler corner goes to one point, so nothing of them is drawn (shadow too).
    if (uHideLeaves > 0.5 && aInfo.x < 1.5) transformed = vec3(0.0);
`;

// The four per-tree numbers above. A batched forest (one BatchedMesh per species and detail level)
// cannot carry them as an attribute, so it keeps them in a small data picture, one pixel per tree,
// found by the tree's number in the batch. Placed after Three.js's own batching code.
const TREE_DATA = `
    #include <batching_pars_vertex>
    #ifdef USE_BATCHING
        uniform highp sampler2D uTreeData;
        vec4 treeData() {
            int treeIndex = int(getIndirectIndex(gl_DrawID));
            int size = textureSize(uTreeData, 0).x;
            return texelFetch(uTreeData, ivec2(treeIndex % size, treeIndex / size), 0);
        }
    #else
        vec4 treeData() { return aTree; }
    #endif
`;

const LEAF_CUTOUT = `
    vec4 leafSample = texture2D(uLeafMap, vAlphaMapUv);
    float leafAlpha = uSourceLeaf > 0.5 ? leafSample.a : leafSample.g;
    if (vInfo.x < 0.5 && leafAlpha < uAlphaCut) discard;   // filler and trunk ignore the leaf picture
`;

const FRAGMENT_HEAD = `
    varying vec3 vPuffy;
    varying vec3 vWorldPos;
    varying vec3 vInfo;
    varying vec4 vTree;
    varying float vLocalY;
    uniform float uStyle;
    uniform sampler2D uGameRamp;
    uniform vec3 uGameLeaf;
    uniform float uSourceLeaf, uSourceColor;
    uniform vec3 uLightDirection;
    uniform float uGradientStart; uniform float uGradientEnd;
    uniform vec3 uLitColor; uniform vec3 uShadowColor;
    uniform vec3 uHighlightColor; uniform float uHighlightStart; uniform float uHighlightEnd;
    uniform float uLeafShadowDarkness;
    uniform vec3 uBarkColor; uniform float uBirchBark;
    uniform sampler2D uLeafMap; uniform sampler2D uNoiseMap; uniform sampler2D uSprayMap;
    uniform float uAlphaCut; uniform float uEdgeWidth; uniform float uTrunkLift;
    uniform vec3 uRimColor; uniform float uRimStrength; uniform float uRimPower;
    uniform vec3 uToonLit; uniform vec3 uToonMid; uniform vec3 uToonShadow; uniform vec3 uToonEdge; uniform vec3 uToonTrunk;
    uniform vec2 uToonSteps;
    uniform float uPaint, uPaintOk; uniform vec2 uPaintRange;
    uniform float uLevel;   // detail level this material draws (0 near, 1 middle, 2-3 far)
    vec3 toonColor = vec3(0.0);
    // Per-tree colour shift: turn on the colour wheel, richness, brightness.
    vec3 treeTint(vec3 c, float turn, float rich, float bright) {
        const vec3 greyAxis = vec3(0.57735);
        float turnCos = cos(turn), turnSin = sin(turn);
        c = c * turnCos + cross(greyAxis, c) * turnSin + greyAxis * dot(greyAxis, c) * (1.0 - turnCos);
        c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, rich);
        return max(c, vec3(0.0)) * bright;
    }
`;

const FRAGMENT_COLOR = `
    #include <color_fragment>
    vec4 leafSample = texture2D(uLeafMap, vAlphaMapUv);
    float leafAlpha = uSourceLeaf > 0.5 ? leafSample.a : leafSample.g;
    vec3 puffyDir = normalize(vPuffy);
    float lightAlignment = dot(puffyDir, uLightDirection);
    // Painted look (Fluffy and Birch soft only): full up close, gone by the end of the near level.
    // Trunks of every species get it (owner, 2026-11-12: flat pine, palm and birch trunks); leaves only on leaf trees.
    float camDist = distance(cameraPosition, vWorldPos);
    float paintAll = uStyle < 1.5 ? uPaint * (1.0 - smoothstep(uPaintRange.x, uPaintRange.y, camDist)) : 0.0;
    float paintFine = 1.0 - smoothstep(20.0, 45.0, camDist);   // leaf dabs and bark strokes only up close; further out a crown is its clumps
    // Leaf colours stay painted at every distance, so far trees match near ones (owner, 2026-11-12: "Far tree colours");
    // only the trunk detail (paintAll) and the fine dabs (paintFine) fade out.
    float paint = (uStyle < 1.5 ? uPaint : 0.0) * uPaintOk;
    // Painted leaves (owner, 2026-11-12, Painted valley pictures: "match the close tree too"): the crown is cut into many
    // small separate leaves, each a shade of its own, instead of the card's own smeared picture. The small-leaf picture
    // is laid out by world position (on the side the card faces), so leaves are the same size on every card, never
    // stretched into streaks. Far off the cut loosens so the crown stays whole.
    float sprayTone = 0.75;
    if (vInfo.x < 0.5) {
        // Past the middle level a leaf is smaller than a pixel: there the card's own picture cuts the crown again
        // (as before, and cheaper: solid far cards cost a lot of speed).
        // Near AND middle level (owner, 2026-11-12, circled smooth shiny middle crowns: "Bring leaves back to MED";
        // before that the middle level kept its cards' own solid shape for speed). The far level keeps its solid cards.
        // Fades out by 30 m (was 35-80 m): further away the small leaves were a pixel or two and showed as dots
        // (owner, 2026-11-12: "why pixelated" -> "Fade it out sooner").
        float sprayFar = uLevel > 1.5 ? 1.0 : smoothstep(18.0, 30.0, camDist);
        if (paint > 0.5 && sprayFar < 1.0) {
            vec3 face = abs(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
            vec2 sprayUv = face.y > max(face.x, face.z) ? vWorldPos.xz : face.x > face.z ? vWorldPos.zy : vWorldPos.xy;
            vec4 spray = texture2D(uSprayMap, sprayUv * 0.8 + vTree.x * 3.7);
            if (leafAlpha < mix(0.12, uAlphaCut, sprayFar) || spray.g < 0.5 * (1.0 - sprayFar)) discard;
            sprayTone = mix(spray.r / max(spray.g, 0.05), 0.75, sprayFar);
        } else if (leafAlpha < uAlphaCut) discard;   // filler and trunk ignore the leaf picture
    }
    if (vInfo.x > 1.5) {
        // Trunk and branches.
        vec3 bark = uStyle > 1.5 && uStyle < 2.5 ? uToonTrunk : uBarkColor;
        float trunkLift = uTrunkLift;
        paint = paintAll;
        if (paint > 0.0) {
            // Bark in long up-and-down strokes, moss in patches where it faces up or away from the sun,
            // and a clear lit side and shaded side instead of the even lift.
            float stroke = texture2D(uNoiseMap, vec2((vWorldPos.x + vWorldPos.z) * 1.3, vWorldPos.y * 0.16)).r;
            float patchy = texture2D(uNoiseMap, vec2((vWorldPos.x - vWorldPos.z) * 1.6 + 0.37, vWorldPos.y * 0.45 + 0.21)).r;
            float patchy2 = texture2D(uNoiseMap, vec2((vWorldPos.x + vWorldPos.z) * 1.1 + 0.71, vWorldPos.y * 0.3 + 0.53)).r;
            if (uBirchBark < 0.5) {
                // greyer bark than the plain colour, in strokes, with dark and pale patches and moss (a painted trunk)
                bark = mix(bark, vec3(0.30, 0.28, 0.22) * (dot(bark, vec3(0.333)) / 0.3), 0.4 * paint);
                bark *= mix(1.0, mix(0.72, 1.22, smoothstep(0.3, 0.7, stroke)), paint);
                // Long bark strokes that run round the trunk (by the direction the bark faces), coarse and fine,
                // so each trunk has its own grain (owner, 2026-11-12: "trunks all look average").
                float ang = atan(puffyDir.z, puffyDir.x);
                float grain = texture2D(uNoiseMap, vec2(ang * 0.9 + vTree.x * 3.0, vWorldPos.y * 0.22)).r * 0.6
                            + texture2D(uNoiseMap, vec2(ang * 2.7 + vTree.x * 5.0, vWorldPos.y * 0.7)).r * 0.4;
                bark *= mix(1.0, mix(0.6, 1.28, smoothstep(0.28, 0.72, grain)), paint * paintFine);
                bark *= mix(1.0, mix(0.82, 1.12, smoothstep(0.35, 0.65, patchy2)), paint);
                // only a little moss, on the shaded side (the first try looked like army camouflage, owner 2026-11-12)
                float moss = smoothstep(0.62, 0.8, patchy * 0.75 + puffyDir.y * 0.3 - lightAlignment * 0.2) * 0.35 * paint;
                bark = mix(bark, vec3(0.22, 0.30, 0.12) * (0.75 + 0.5 * stroke), moss);
            }
            trunkLift *= mix(1.0, mix(0.3, 1.15, smoothstep(-0.5, 0.6, lightAlignment)), paint);
            // darker at the foot, where the trunk meets the ground
            float foot = mix(0.55, 1.0, smoothstep(0.0, 0.5, vLocalY));
            bark *= mix(1.0, foot, paint);
            trunkLift *= mix(1.0, foot, paint);
        }
        if (uBirchBark > 0.5) {
            // White bark with dark marks, placed differently on every tree.
            float spot = fract(vTree.x * 7.31 + vTree.z * 3.17);
            // Small dashes across the trunk (short along it, wider around it), not full rings.
            float marks = texture2D(uNoiseMap, vec2(vAlphaMapUv.x * 0.45 + spot, vAlphaMapUv.y * 1.10 + spot * 2.0)).r;
            vec3 white = uStyle > 1.5 && uStyle < 2.5 ? uToonTrunk : vec3(0.90, 0.88, 0.82);
            bark = mix(white, vec3(0.10, 0.095, 0.09), step(0.66, marks));
        }
        if (paint > 0.0) {
            // Painted light on every trunk: warm on the sun side, cool blue-grey on the shade side, and spots of sun
            // that come through the crown on the lit side.
            vec3 tint = mix(vec3(0.82, 0.9, 1.06), vec3(1.07, 1.0, 0.9), smoothstep(-0.3, 0.5, lightAlignment));
            bark *= mix(vec3(1.0), tint, paint);
            float sunSpot = smoothstep(0.6, 0.7, texture2D(uNoiseMap, vec2(atan(puffyDir.z, puffyDir.x) * 0.7 + vTree.z * 4.0, vWorldPos.y * 0.5 + 0.3)).r);
            trunkLift += sunSpot * 0.45 * smoothstep(0.0, 0.5, lightAlignment) * paint * paintFine;
        }
        diffuseColor.rgb = bark * vInfo.y;
        if (uStyle < 1.5) totalEmissiveRadiance += diffuseColor.rgb * trunkLift;
        // A very dark shade is a black bark mark painted in a model (the birch): keep it dark in the toon look too.
        toonColor = bark * (vInfo.y < 0.3 ? vInfo.y : 1.0) * (lightAlignment > -0.15 ? 1.0 : 0.72);
    } else {
        float shadow = 1.0;
        #if ( NUM_DIR_LIGHT_SHADOWS > 0 )
            shadow = getShadow(
                directionalShadowMap[ 0 ],
                directionalLightShadows[ 0 ].shadowMapSize,
                directionalLightShadows[ 0 ].shadowIntensity,
                directionalLightShadows[ 0 ].shadowBias,
                directionalLightShadows[ 0 ].shadowRadius,
                vDirectionalShadowCoord[ 0 ]
            );
        #endif
        float turn = vTree.x + vInfo.z;
        if (uStyle > 2.5) {
            vec3 base = uSourceColor > 0.5 ? leafSample.rgb : uGameLeaf;
            diffuseColor.rgb = treeTint(base, turn, vTree.y, vTree.z * (uStyle > 5.5 ? 1.0 : vInfo.y));
        } else if (uStyle < 1.5) {
            // Colour fades from the shadow colour to the lit colour, depending on how much
            // this bit of the tree points towards the sun. Then a brighter highlight on top.
            float baseGradientFactor = smoothstep(uGradientStart, uGradientEnd, lightAlignment);
            vec3 gradientColor = mix(uShadowColor, uLitColor, baseGradientFactor);
            float highlightFactor = smoothstep(uHighlightStart, uHighlightEnd, lightAlignment);
            gradientColor = mix(gradientColor, uHighlightColor, highlightFactor);
            if (uStyle > 0.5 && vInfo.x < 0.5) {
                // Rim light on the leaves: brighter where the crown turns away from the camera.
                float facing = clamp(dot(puffyDir, normalize(cameraPosition - vWorldPos)), 0.0, 1.0);
                gradientColor = mix(gradientColor, uRimColor, clamp(pow(1.0 - facing, uRimPower) * uRimStrength, 0.0, 1.0));
            }
            float bright = vInfo.y, darkness = uLeafShadowDarkness;
            if (paint > 0.0 && vInfo.x < 0.5) {
                // Painted like Painted valley: each clump lit as a ball, in a few clear tones (deep blue-green,
                // shade, lit, sunlit), each card and each patch of leaves a shade of its own like brush dabs;
                // cards inside and under the crown (low vInfo.y) sit lower, sun shadow drops a tone.
                // dabs placed by where the leaf is in the world (by its picture position the long willow strips came out striped)
                float cardTone = fract(vInfo.y * 91.7);
                // Seen from below the crown must not turn into one black shape (owner, 2026-11-12): the underside
                // keeps a floor of shade tone, takes sky light, and glows where the sun shines through the leaves.
                float tone = (lightAlignment * 0.42 + 0.52) * mix(0.72, 1.0, clamp((vInfo.y - 0.55) / 0.5, 0.0, 1.0));
                // each card a shade of its own and each leaf a shade of its own; far off the brush gets broader
                float fine = mix(1.0, 0.25, smoothstep(14.0, 90.0, camDist));
                float dab = fract(cardTone * 7.3 + vTree.x * 3.1);
                tone += ((cardTone - 0.5) * 0.36 + (sprayTone - 0.75) * 0.5) * fine - (1.0 - shadow) * 0.12;
                float through = pow(max(dot(normalize(vWorldPos - cameraPosition), uLightDirection), 0.0), 2.0);
                tone += through * (0.06 + 0.12 * cardTone);
                // Four tones from the species' own colours, pulled towards Painted valley's cooler blue-greens:
                // the deep tone is teal, not black; most of the crown sits in the two middle tones; sunlit specks only.
                // Built from this spot's normal Fluffy colour, so every species keeps its own brightness (the pale
                // Willow and Bush came out nearly white when the tones were made from the lit colour alone).
                // The dark end is lifted towards the lit colour first: the Oak's own shadow colour is almost black, and
                // the underside seen from below went black again (owner, 2026-11-12, second time).
                vec3 base = mix(gradientColor, uLitColor, 0.25 * (1.0 - smoothstep(0.0, 0.6, lightAlignment * 0.5 + 0.5)));
                // Far level: its few big cards nearly all face the sun, so the whole crown went pale highlight colour.
                // Past the middle level the pale highlight is taken back out and the tone sits a little lower.
                float farPaint = smoothstep(45.0, 75.0, camDist);
                base = mix(base, mix(uShadowColor, uLitColor, baseGradientFactor), farPaint * 0.8);
                tone -= farPaint * 0.1;
                vec3 deep = max(mix(base * 0.6, vec3(0.05, 0.21, 0.17), 0.5), vec3(0.04, 0.14, 0.12)) * (0.72 + 0.5 * cardTone) * (0.85 + 0.3 * dab);
                vec3 shade = max(base * 0.66, vec3(0.05, 0.19, 0.13)) * vec3(0.72, 1.0, 0.88);   // deep green-teal, not grey-blue
                vec3 lit = base * vec3(0.92, 1.0, 1.0);
                vec3 sun = mix(base, uHighlightColor, 0.35) * 1.08;
                vec3 painted = mix(deep, shade, smoothstep(0.30, 0.42, tone));
                painted = mix(painted, lit, smoothstep(0.56, 0.68, tone));
                painted = mix(painted, sun, smoothstep(0.84, 0.92, tone));
                gradientColor = mix(gradientColor, painted, paint);
                bright = mix(bright, 1.0, paint);
                darkness = mix(darkness, 1.0, paint * 0.6);
            }
            gradientColor = treeTint(gradientColor, turn, vTree.y, vTree.z * bright);
            diffuseColor.rgb = mix(gradientColor * darkness, gradientColor, shadow);
        } else {
            // Flat steps: lit, mid, shadow. Darker parts of the tree and shaded leaves drop one step.
            float amount = lightAlignment + (vInfo.y - 1.0) * 2.2;
            float level = step(uToonSteps.x, amount) + step(uToonSteps.y, amount);
            if (shadow < 0.5) level = max(level - 1.0, 0.0);
            vec3 toonFlat = level > 1.5 ? uToonLit : (level > 0.5 ? uToonMid : uToonShadow);
            // Thin dark line on the leaf edge, only up close: further away each leaf is a few pixels and the
            // lines turn the crown into dark noise (owner, 2026-11-11), so they thin out from 12 m and are gone by 30 m.
            float edgeNear = 1.0 - smoothstep(12.0, 30.0, distance(cameraPosition, vWorldPos));
            if (vInfo.x < 0.5 && leafAlpha < uAlphaCut + uEdgeWidth * edgeNear) toonFlat = uToonEdge;
            toonColor = treeTint(toonFlat, turn, vTree.y, vTree.z);
        }
    }
`;

function ownUniforms(name, sp, textures, style, preset) {
    const p = PALETTE[name], c = p.fluffy, toon = toonSet(name, preset);
    return {
        uGameLeaf: { value: new THREE.Color(p.game || toon[1]) },
        uSourceLeaf: { value: sp.gleaf === 'card' || sp.leaf === 'palm' ? 1 : 0 },   // model leaf pictures keep the leaf shape in their alpha
        uSway: { value: sp.gmodel ? 0 : 1 },                      // Spruce 6 stands still (owner, 2026-11-11)
        uPaintOk: { value: sp.gmodel || sp.leaf === 'palm' ? 0 : 1 },   // painted look up close: leaf trees and bushes, not pines or palms
        uSourceColor: { value: sp.sourceColor ? 1 : 0 },
        uLeafMap: { value: leafFor(textures, sp.leaf, style) },
        uLitColor: { value: new THREE.Color(c.litColor) },
        uShadowColor: { value: new THREE.Color(c.shadowColor) },
        uHighlightColor: { value: new THREE.Color(c.highlightColor) },
        uHighlightStart: { value: c.highlightStart },
        uHighlightEnd: { value: c.highlightEnd },
        uLeafShadowDarkness: { value: c.leafShadowDarkness },
        uBarkColor: { value: new THREE.Color(p.bark) },
        uBirchBark: { value: sp.bark === 1 || sp.bark === 2 ? 1 : 0 },   // 2 = model birches: marks now painted here (model-wood.js has no mark corners)
        uRimColor: { value: new THREE.Color(p.rim) },
        uRimStrength: { value: 0.25 },
        uToonLit: { value: new THREE.Color(toon[0]) },
        uToonMid: { value: new THREE.Color(toon[1]) },
        uToonShadow: { value: new THREE.Color(toon[2]) },
        uToonEdge: { value: new THREE.Color(toon[3]) },
        uToonTrunk: { value: new THREE.Color(toon[4]) }
    };
}
export const TOON_UNIFORMS = ['uToonLit', 'uToonMid', 'uToonShadow', 'uToonEdge', 'uToonTrunk'];

// Returns the colour material and the shadow material of one species.
// lodPair() makes another pair that reads the per-tree numbers from a data picture, set in its
// treeData.value (used by the batched forest, one pair per detail level); everything else is shared.
// fixed = true: this copy keeps its own style (the style compare view shows several styles at once,
// owner 2026-11-12), so the Style setting does not change it.
export function createTreeMaterials(name, sp, textures, style = 0, preset = 'Summer', fixed = false) {
    sharedUniforms.uNoiseMap.value = textures.noise;
    sharedUniforms.uSprayMap.value = textures.spray;
    const own = ownUniforms(name, sp, textures, style, preset);
    if (fixed) Object.assign(own, { uStyle: { value: style }, uAlphaCut: { value: style === 1 ? 0.62 : 0.5 }, uGameRamp: { value: makeGameRamp(style) } });
    // All trees two-sided (Spruce 6 was tried one-sided on 2026-11-11 and the owner went back to two-sided).
    const side = THREE.DoubleSide;
    const pair = buildPair(own, textures, null, side, 0);
    // levelPairs[lod]: one pair per detail level for the instanced forest (made once, shared by every variant)
    // LEVEL_KIND: the between level (1) is drawn like the near level, the rest as their builders' levels.
    const levelPairs = [pair, ...LEVEL_KIND.slice(1).map((kind, i) => buildPair(own, textures, null, side, kind, i + 1))];
    return { ...pair, levelPairs, uniforms: own, leaf: sp.leaf, lodPair: (lod = 0) => { const treeData = { value: null }; return { ...buildPair(own, textures, treeData, side, LEVEL_KIND[lod], lod), treeData }; } };
}

// Colours of the five detail levels when 'Show LOD colours' is on (same order as LOD_COLOURS in js/lod-colours.js).
const LOD_TINT = `
    vec3 lodTint(float l) {
        if (l < 0.5) return vec3(0.90, 0.20, 0.18);
        if (l < 1.5) return vec3(1.00, 0.60, 0.05);
        if (l < 2.5) return vec3(0.15, 0.50, 0.95);
        if (l < 3.5) return vec3(0.62, 0.25, 0.80);
        return vec3(0.92, 0.92, 0.92);
    }`;

// appLod = the app's detail level (0 near ... 4 horizon) this material draws, for the LOD colours.
function buildPair(own, textures, treeData, side = THREE.DoubleSide, level = 0, appLod = 0) {
    // alphaMap is only set so that Three.js hands the picture position to the shader; the picture
    // actually used is uLeafMap, which the Style switch can swap without rebuilding anything.
    const material = new THREE.MeshLambertMaterial({ alphaMap: textures.fluffy || textures.leafy, side, depthWrite: true });
    material.userData.uniforms = own;
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, sharedUniforms, own);
        shader.uniforms.uLevel = { value: level };
        shader.uniforms.uAppLod = { value: appLod };
        if (treeData) shader.uniforms.uTreeData = treeData;
        shader.vertexShader = `
            varying vec3 vPuffy;
            varying vec3 vWorldPos;
            varying float vLocalY;
            ${VERTEX_HEAD}
            ${shader.vertexShader}
        `.replace('#include <batching_pars_vertex>', TREE_DATA).replace('#include <begin_vertex>', `
            ${VERTEX_WIND}
            // The "puffy" direction was worked out when the tree was built: it gives the soft shading.
            vPuffy = normalize(mat3(modelMatrix) * mat3(fluffyInstance) * normal);
            vWorldPos = fluffyWorld;
            vLocalY = position.y;   // height in the tree, for the darker foot of the trunk
        `);
        shader.fragmentShader = `uniform float uShowLod, uAppLod;\n${LOD_TINT}\n${FRAGMENT_HEAD}${shader.fragmentShader}`
            // LOD colours: keep the light and dark of the tree, take the hue of its level
            .replace('#include <dithering_fragment>', `
                #include <dithering_fragment>
                if (uShowLod > 0.5) gl_FragColor.rgb = lodTint(uAppLod) * (0.35 + 0.9 * dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)));
            `)
            .replace('#include <lights_lambert_pars_fragment>', GAME_LIGHT)
            .replace('#include <alphamap_fragment>', '')
            // Newer Three.js also lights Lambert materials with the sky picture; the trees never had that.
            .replace('#include <lights_fragment_maps>', '')
            .replace('#include <color_fragment>', FRAGMENT_COLOR)
            .replace('#include <normal_fragment_begin>', `
                #include <normal_fragment_begin>
                // Foliage trick: every leaf is lit as if it faces up, so the flat cards
                // never look dark and thin from the side. The trunk keeps its real shading.
                if (vInfo.x < 1.5 && uStyle < 2.5) normal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));
                if (vInfo.x < 1.5 && uStyle > 2.5) normal = normalize(mat3(viewMatrix) * normalize(vPuffy));
            `)
            // The toon look skips the scene lighting and the film-style tone curve,
            // so its flat colours come out exactly as picked.
            .replace('#include <opaque_fragment>', `
                #include <opaque_fragment>
                if (uStyle > 1.5 && uStyle < 2.5) gl_FragColor.rgb = toonColor;
            `)
            .replace('#include <tonemapping_fragment>', `
                if (uStyle < 1.5) {
                    #include <tonemapping_fragment>
                }
            `);
    };

    // Used for shadows, so the shadow has the leaf shapes and moves with the wind too.
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: textures.fluffy || textures.leafy });
    depth.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, sharedUniforms, { uLeafMap: own.uLeafMap, uSourceLeaf: own.uSourceLeaf, uSway: own.uSway }, own.uAlphaCut ? { uAlphaCut: own.uAlphaCut } : {});
        if (treeData) shader.uniforms.uTreeData = treeData;
        shader.vertexShader = `${VERTEX_HEAD}${shader.vertexShader}`.replace('#include <batching_pars_vertex>', TREE_DATA).replace('#include <begin_vertex>', VERTEX_WIND);
        shader.fragmentShader = `varying vec3 vInfo;\nvarying vec4 vTree;\nuniform sampler2D uLeafMap;\nuniform float uAlphaCut, uSourceLeaf;\n${shader.fragmentShader}`.replace('#include <alphamap_fragment>', LEAF_CUTOUT);
    };
    return { material, depth };
}

// Switches the look of every species. Nothing is rebuilt: only shared values and the leaf picture change.
export function setTreeStyle(style, entries, textures) {
    sharedUniforms.uStyle.value = style;
    updateGameRamp(style);
    sharedUniforms.uAlphaCut.value = style === 1 ? 0.62 : 0.5;
    for (const e of Object.values(entries)) e.uniforms.uLeafMap.value = leafFor(textures, e.leaf, style);
}

// Puts the five toon colours of one species in place.
export function setToonColors(entry, set) {
    TOON_UNIFORMS.forEach((key, i) => entry.uniforms[key].value.set(set[i]));
}
