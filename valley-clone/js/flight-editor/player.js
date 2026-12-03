import * as THREE from 'three';
import { getWorldHeight } from './world.js';
import { applyRoystanShader } from './shaders/roystanToon.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { strawDetail, seatCat } from './kiki-craft.js';

// ==========================================
// PLAYER ENTITY & FLIGHT MODEL LOADING
// ==========================================

export function initPlayer(scene, worldLayout, gltfLoader, gradientMap, params) {
        // ==========================================
        // PLAYER ENTITY INITIALIZATION
        // ==========================================
        const playerGrp = new THREE.Group();
        const spawnX = worldLayout.spawnPosition.x;
        const spawnZ = worldLayout.spawnPosition.z;
        const spawnGroundY = getWorldHeight(spawnX, spawnZ);
        playerGrp.position.set(spawnX, spawnGroundY + 640, spawnZ);
        scene.add(playerGrp);
        window.playerGrp = playerGrp;
    
        const playerVisuals = new THREE.Group();
        playerGrp.add(playerVisuals);
    
        const proxyGeo = new THREE.BoxGeometry(1.5, 0.5, 3);
        const proxyMat = new THREE.MeshToonMaterial({ color: 0xcc4444, gradientMap });
        applyRoystanShader(proxyMat);
        const proxyMesh = new THREE.Mesh(proxyGeo, proxyMat);
        proxyMesh.castShadow = true;
        playerVisuals.add(proxyMesh);
    
        // Dedicated 5-Point Hero Lighting Rig for Player Flight Models
        // All lights have a short cutoff (3.5 - 5.0m) so they NEVER reach the landscape/hills/clouds
        const modelLightingParams = {
            brightness: 1.0,
            backPower: 2.2,
            bouncePower: 1.2,
            rimPower: 1.2,
            nightBoost: 1.0
        };
    
        // 1. Back/Fill Light: Sits directly behind the model facing the camera
        const modelBackLight = new THREE.PointLight(0xf4f8ff, 2.2, 5.0, 1.5);
        modelBackLight.position.set(0, 1.2, 3.2);
        playerVisuals.add(modelBackLight);
    
        // 2. Bounce Light: Shines upward from beneath the model to light belly, broom, and wing undersides
        const modelBounceLight = new THREE.PointLight(0xfff5e6, 1.2, 4.0, 1.6);
        modelBounceLight.position.set(0, -1.8, 0.4);
        playerVisuals.add(modelBounceLight);
    
        // 3. Front Key Light: Provides subtle front illumination
        const modelFrontLight = new THREE.PointLight(0xfffaec, 1.3, 4.5, 1.5);
        modelFrontLight.position.set(0, 1.5, -2.8);
        playerVisuals.add(modelFrontLight);
    
        // 4. Left Rim Light
        const modelLeftLight = new THREE.PointLight(0xf0f6ff, 1.0, 4.0, 1.6);
        modelLeftLight.position.set(-2.2, 0.6, 0.2);
        playerVisuals.add(modelLeftLight);
    
        // 5. Right Rim Light
        const modelRightLight = new THREE.PointLight(0xf0f6ff, 1.0, 4.0, 1.6);
        modelRightLight.position.set(2.2, 0.6, 0.2);
        playerVisuals.add(modelRightLight);
    
        // Compatibility aliases for GUI references
        const kikiLeftLight = modelLeftLight;
        const kikiRightLight = modelRightLight;
    
        // ─── Flight Model Manager ────────────────────────────────────────────────
        const FLIGHT_MODELS = [
            { id: 'kiki',          name: 'Kiki',      file: 'flight_models/kiki-draco.glb',                                    rotY: 180, scale: 1.3, anim: null },
            { id: 'whale',         name: 'Whale',     file: 'flight_models/Princess.glb',                                      rotY: 180, scale: 2.8, anim: null },
            { id: 'savoia',        name: 'Savoia',    file: 'flight_models/psx_saviola_s21.glb',                               rotY: 180, scale: 2.2, anim: 'Saviola flight', isPlane: true },
            { id: 'mitsubishi',    name: 'B2M2',      file: 'flight_models/mitsubishi_b2m2_-_game_art_1_stylized_plane.glb',   rotY: 180, scale: 2.2, anim: 'Flying', isPlane: true },
            { id: 'sopwith',       name: 'Sopwith',   file: 'flight_models/sopwith_pup_stylized_-_cupido.glb',                 rotY: 0,   scale: 2.2, anim: 'Take 001', isPlane: true },
            { id: 'sikorsky',      name: 'Sikorsky',  file: 'flight_models/sikorski_s-16__flying_circus_dae_assignment.glb',   rotY: 180, scale: 2.2, anim: 'Scene', isPlane: true },
            { id: 'robin',         name: 'Robin',     file: 'flight_models/american_robin_-_in_flight.glb',                   rotY: 180, scale: 0.7, anim: 'Wings Flapping' },
            { id: 'pewee',         name: 'Pewee',     file: 'flight_models/eastern_wood-pewee_-_in_flight.glb',                rotY: 180, scale: 0.7, anim: 'Wings Flapping' },
            { id: 'bittern',       name: 'Bittern',   file: 'flight_models/american_bittern_-_in_flight.glb',                 rotY: 180, scale: 0.8, anim: 'Wing Flapping' },
            { id: 'macaw',         name: 'Macaw',     file: 'flight_models/animated_parrot.glb',                              rotY: 180, scale: 0.8, anim: '02-flying' },
            { id: 'flock',         name: 'Flock',     file: 'flight_models/birds.glb',                                        rotY: 0,   scale: 0.9, anim: 'Scene' },
            { id: 'butterfly',     name: 'Morpho',    file: 'flight_models/borboleta_azul_-_butterfly.glb',                   rotY: 270, scale: 0.5, anim: 'ArmatureAction.001' },
            { id: 'monarch',       name: 'Monarch',   file: 'flight_models/idl_flight_on_spot.glb',                           rotY: 0,   scale: 0.5, anim: 'Take 001', offsetY: 2.5 },
            { id: 'charizard',     name: 'Charizard', file: 'flight_models/charizard_flying_animation.glb',                   rotY: 180, scale: 1.8, anim: 'Flying' },
            // Plane-sandbox crafts (numbers = the sandbox defaults, plane units, nose +Z): plane + added propeller + pilot, or rigged rider + cat
            { id: 'green_mono',    name: 'Green monoplane',    rotY: 180, scale: 2.2, isPlane: true, craft: { plane: 'flight_models/biplane512.glb',     yaw: 90, tilt: 11, propR: 0.11, pilot: [0, 0.21, 0.12], size: 0.12 } },
            { id: 'steam_sea',     name: 'Steampunk seaplane', rotY: 180, scale: 2.2, isPlane: true, seaplane: true, craft: { plane: 'flight_models/steampunk512.glb',   yaw: 0,  propR: 0.14, pilot: [0, 0.31, 0.13], size: 0.13 } },
            { id: 'steam_low',     name: 'Steampunk low',      rotY: 180, scale: 2.2, isPlane: true, craft: { plane: 'flight_models/steampunk_full.glb', yaw: 90, propR: 0.13, pilot: [0, 0.31, 0.13], size: 0.13 } },
            // Steampunk seaplane (new, 4k picture) with the numbers from plane_sandbox 'Show numbers' (2026-10-11): tilt levels the model, 4-blade prop at a fixed hub, straight-legged pilot
            { id: 'steam_sea_4k', name: 'Steampunk seaplane 4k', rotY: 180, scale: 2.2, isPlane: true, seaplane: true, craft: { plane: 'plane_sandbox/models/steampunk_seaplane_4k.glb', yaw: 90, tilt: 7.5, hub: [0, 0.225, 0.336], propR: 0.145, propPitch: 2.5, propFile: 'plane_sandbox/models/prop_4blade.glb', pilotFile: 'plane_sandbox/models/pilot_straight.glb', pilot: [0, 0.205, 0.07], size: 0.12 } },
            // Toon Water demo's action seaplane (Super Water Toon toon/js/action-aircraft.js): 4K body + its own wooden propeller and blur disc
            { id: 'toon_seaplane', name: 'Toon seaplane', rotY: 180, scale: 2.2, isPlane: true, seaplane: true, craft: { toonSea: true } },
            { id: 'kiki_rider',   name: 'Kiki rider',         rotY: 180, scale: 1.3, craft: { rig: 'flight_models/kiki_rider.glb', cat: [0, 0.175, 0.27], catSize: 0.09 } },
            // New Kiki from kiki_sandbox (rig_kiki2.py; 2k/4k have the 8k face), rigged cat seated on the handle, straw bristles
            { id: 'kiki_2k', name: 'Kiki 2k', rotY: 180, scale: 1.3, craft: { rig: 'kiki_sandbox/models/kiki_rig_2k.glb', catRig: { z: 0.3, size: 0.14, sink: 0.003, x: 0 }, straw: true } },
            { id: 'kiki_4k', name: 'Kiki 4k', rotY: 180, scale: 1.3, craft: { rig: 'kiki_sandbox/models/kiki_rig_4k.glb', catRig: { z: 0.3, size: 0.14, sink: 0.003, x: 0 }, straw: true } },
            { id: 'kiki_8k', name: 'Kiki 8k', rotY: 180, scale: 1.3, craft: { rig: 'kiki_sandbox/models/kiki_rig_8k.glb', catRig: { z: 0.3, size: 0.14, sink: 0.003, x: 0 }, straw: true } },
        ];
    
        let fmCurrentIndex = 0;
        let fmRequestedIndex = 0;
        let fmCurrentWrapper = null;
        let fmCurrentMixer = null;
        const fmCache = new Map(); // id → { wrapper, mixer }
        const fmPending = new Map(); // id → completion callbacks for one in-flight load
        let isModelVisible = true;
    
        function _fmNameBtn(el) {
            if (el) el.innerText = FLIGHT_MODELS[fmCurrentIndex].name;
        }
    
        function _fmLoadAndActivate(index, onDone) {
            // GLB files finish loading at different times. Record the latest choice immediately
            // so a slower earlier load can never overwrite a model the player has just selected.
            fmRequestedIndex = index;
            const cfg = FLIGHT_MODELS[index];
            if (fmCache.has(cfg.id)) {
                _fmActivate(index); if (onDone) onDone(); return;
            }
            const pending = fmPending.get(cfg.id);
            if (pending) {
                if (onDone) pending.push(onDone);
                return;
            }
            const callbacks = onDone ? [onDone] : [];
            fmPending.set(cfg.id, callbacks);
            const onFail = (err) => {
                fmPending.delete(cfg.id);
                console.warn(`[FlightModel] Failed: ${cfg.file || cfg.id}`, err);
                window.dispatchEvent(new CustomEvent('flight-model-error', { detail: cfg }));
            };
            const source = cfg.craft ? _fmBuildCraft(cfg.craft) : new Promise((ok, no) => gltfLoader.load(cfg.file, g => ok({ root: g.scene, animations: g.animations }), undefined, no));
            source.then(({ root, animations, craftExtras }) => {
    
                // Single pass: hide flat shadow-catcher meshes AND build clean bbox from the rest
                const rawBox = new THREE.Box3();
                root.traverse(c => {
                    if (!c.isMesh || c.userData.keepLook) return;   // keepLook: own shader (propeller blur disc)
                    const mb = new THREE.Box3().setFromObject(c);
                    const ms = new THREE.Vector3(); mb.getSize(ms);
                    const maxXZ = Math.max(ms.x, ms.z);
                    if (maxXZ > 0.3 && ms.y < 0.03 * maxXZ) {
                        c.visible = false; // shadow-catcher ground plane — exclude from sizing
                    } else {
                        rawBox.union(mb);
                        c.castShadow = true;
                        c.receiveShadow = false; // prevents low-res sun shadow map from casting dark patches on character
                        c.frustumCulled = false;
                        if (c.material) {
                            const mats = Array.isArray(c.material) ? c.material : [c.material];
                            mats.forEach(m => {
                                if (m) {
                                    applyRoystanShader(m);
                                    if (m.map && !m.emissiveMap) {
                                        m.emissiveMap = m.map;
                                        m.emissive = new THREE.Color(0xffffff);
                                        m.emissiveIntensity = 0.10;
                                    }
                                    m.needsUpdate = true;
                                }
                            });
                        }
                    }
                });
                if (rawBox.isEmpty()) rawBox.set(new THREE.Vector3(-1,-1,-1), new THREE.Vector3(1,1,1));
                const rawSize = new THREE.Vector3(); rawBox.getSize(rawSize);
                const rawCenter = new THREE.Vector3(); rawBox.getCenter(rawCenter);
                const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z);
                const baseScale = maxDim > 0 ? (2.0 / maxDim) : 1.0;
                const finalScale = baseScale * (cfg.scale || 1.0);
    
                const inner = new THREE.Group();
                root.position.set(-rawCenter.x, -rawCenter.y, -rawCenter.z);
                inner.rotation.y = (cfg.rotY || 0) * Math.PI / 180;
                inner.add(root);
    
                const wrapper = new THREE.Group();
                wrapper.add(inner);
                wrapper.scale.setScalar(finalScale);
                wrapper.position.y = cfg.offsetY || 0;
                wrapper.visible = false;
    
                let mixer = null;
                if (animations && animations.length > 0) {
                    mixer = new THREE.AnimationMixer(root);
                    const clip = cfg.anim ? (animations.find(a => a.name === cfg.anim) || animations[0]) : animations[0];
                    if (clip) mixer.clipAction(clip).play();
                }
    
                const extras = craftExtras || null;
                fmCache.set(cfg.id, { wrapper, mixer, extras });
                fmPending.delete(cfg.id);
                playerVisuals.add(wrapper);
                proxyMesh.visible = false;
                if (index === fmRequestedIndex) _fmActivate(index);
                for (const callback of callbacks) callback();
            }).catch(onFail);
        }

        // Builds a sandbox craft (plane_sandbox/index.html logic): plane shape + propeller at the nose + pilot,
        // or the rigged broom rider + cat. Returns the root group in plane units plus the parts that move.
        function _fmLoadGlb(url) { return new Promise((ok, no) => gltfLoader.load(url, ok, undefined, no)); }
        async function _fmBuildCraft(c) {
            const root = new THREE.Group();
            const extras = { prop: null, pilot: null, pilotBones: {}, rig: null, rigBones: {} };
            if (c.toonSea) {   // numbers measured in the Toon demo (model units, nose +Z)
                const [bg, pg] = await Promise.all([_fmLoadGlb('flight_models/toon_seaplane/landing-plane-body.glb'), _fmLoadGlb('flight_models/toon_seaplane/landing-propeller.glb')]);
                const TIP = 0.555, SCALE = 0.1715 / TIP;
                root.add(bg.scene);
                const pivot = new THREE.Group();   // the hub: spinning its z turns the propeller on its own shaft
                pivot.position.set(0, 0.2862, 0.4143 + 0.122 * SCALE);
                pivot.rotation.z = 0.087;
                const prop = pg.scene; prop.scale.setScalar(SCALE); prop.position.set(0, -0.5155 * SCALE, 0);
                pivot.add(prop);
                const disc = new THREE.Mesh(new THREE.CircleGeometry(TIP * SCALE, 48), new THREE.ShaderMaterial({   // see-through blur of the fast blades
                    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uBlur: { value: 0 } },
                    vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
                    fragmentShader: `uniform float uBlur;varying vec2 vP;void main(){float r=length(vP)/${(TIP * SCALE).toFixed(5)};if(r>1.||uBlur<.01)discard;
                        float blades=pow(.5+.5*cos(2.*(atan(vP.y,vP.x)+${(-Math.atan2(-.515, .2434)).toFixed(4)})),3.);
                        gl_FragColor=vec4(mix(vec3(.26,.14,.06),vec3(.55,.33,.15),blades),uBlur*(.14+.2*blades)*smoothstep(1.,.9,r)*smoothstep(.16,.3,r));}`,
                }));
                disc.position.z = (-0.06 + 0.01) * SCALE; disc.renderOrder = 4; disc.userData.keepLook = true;
                pivot.add(disc);
                bg.scene.add(pivot);
                extras.prop = pivot; extras.propDisc = disc;
                return { root, animations: [], craftExtras: extras };
            }
            if (c.rig) {
                const [rg, cg] = await Promise.all([_fmLoadGlb(c.rig), _fmLoadGlb(c.catRig ? 'kiki_sandbox/models/cat_rig.glb' : 'flight_models/cat2.glb')]);
                const rider = cloneSkinned(rg.scene);
                rider.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
                rider.traverse(n => { if (['Spine', 'Head', 'Hair', 'Brist1', 'Brist2'].includes(n.name)) { extras.rigBones[n.name] = n; extras.rigBones[n.name + 'Base'] = n.quaternion.clone(); } });
                if (c.straw) rider.traverse(o => { if (o.isMesh) strawDetail(o.material); });
                root.add(rider); extras.rig = rider;
                if (c.catRig) {   // rigged cat: seated on the handle, head looks around (extras loop)
                    const cat = cloneSkinned(cg.scene);
                    cat.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; if (o.name === 'Head') { extras.catHead = o; extras.catHeadBase = o.quaternion.clone(); } });
                    root.add(cat); extras.cat = cat;
                    seatCat(root, rider, cat, c.catRig);
                    return { root, animations: [], craftExtras: extras };
                }
                const cat = cg.scene;
                const bb = new THREE.Box3().setFromObject(cat);
                const k = c.catSize / Math.max(0.001, bb.max.y - bb.min.y);
                cat.scale.setScalar(k);
                cat.position.set(c.cat[0], c.cat[1] - bb.min.y * k, c.cat[2]);
                root.add(cat);
                return { root, animations: [], craftExtras: extras };
            }
            const [pg, pr, pi] = await Promise.all([_fmLoadGlb(c.plane), _fmLoadGlb(c.propFile || 'flight_models/prop_3blade.glb'), _fmLoadGlb(c.pilotFile || 'flight_models/pilot_bent.glb')]);
            pg.scene.updateMatrixWorld(true);
            let m = null; pg.scene.traverse(o => { if (o.isMesh && !m) m = o; });
            const geo = m.geometry.clone();
            geo.applyMatrix4(new THREE.Matrix4().makeRotationX((c.tilt || 0) * Math.PI / 180).multiply(new THREE.Matrix4().makeRotationY(c.yaw * Math.PI / 180)).multiply(m.matrixWorld));   // tilt = nose-up error of the model, levelled
            root.add(new THREE.Mesh(geo, m.material.clone()));
            // propeller hub: middle of the very front of the nose (middle strip only, so floats and wheels do not count)
            const p = geo.attributes.position; let zf = -9;
            for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.06) zf = Math.max(zf, p.getZ(i));
            let n = 0, sx = 0, sy = 0;
            for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.06 && p.getZ(i) > zf - 0.025) { n++; sx += p.getX(i); sy += p.getY(i); }
            const hub = new THREE.Group();   // spins about its own +Z
            const hubTilt = new THREE.Group();   // holds the hub and tips the propeller nose-up (c.propPitch degrees)
            if (c.hub) hubTilt.position.set(c.hub[0], c.hub[1], c.hub[2]);   // fixed spot from the sandbox (plane units)
            else hubTilt.position.set(sx / n, sy / n, zf + 0.006);
            hubTilt.rotation.x = -(c.propPitch || 0) * Math.PI / 180;
            const prop = pr.scene.clone(); prop.scale.setScalar(c.propR);
            hub.add(prop); hubTilt.add(hub); root.add(hubTilt); extras.prop = hub;
            const pilot = cloneSkinned(pi.scene);
            pilot.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
            pilot.traverse(nd => {
                const nm = (nd.name || '').replace(/[:_]/g, '');
                if (nm === 'mixamorigHead') extras.pilotBones.head = nd;
                if (nm === 'mixamorigNeck') extras.pilotBones.neck = nd;
                if (nm === 'mixamorigSpine1') extras.pilotBones.spine = nd;
            });
            for (const k of Object.keys(extras.pilotBones)) extras.pilotBones[k + 'Base'] = extras.pilotBones[k].quaternion.clone();
            let topY = 0;
            pilot.traverse(o => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); topY = Math.max(topY, o.geometry.boundingBox.max.y); } });
            pilot.position.set(c.pilot[0], c.pilot[1], c.pilot[2]);
            pilot.scale.setScalar(c.size * (topY > 0.001 ? 1 / topY : 1));
            root.add(pilot); extras.pilot = pilot;
            return { root, animations: [], craftExtras: extras };
        }
    
        function _fmActivate(index) {
            if (fmCurrentWrapper) fmCurrentWrapper.visible = false;
            fmCurrentIndex = index;
            const cfg = FLIGHT_MODELS[index];
            const { wrapper, mixer } = fmCache.get(cfg.id);
            fmCurrentWrapper = wrapper;
            fmCurrentMixer = mixer;
            // The main animation loop updates the active mixer through window. Keep that
            // reference synchronized whenever the player switches flight models.
            window.fmCurrentMixer = mixer || null;
            // wing-tip trails (flight-effects.js) read the id of the active model; only the new crafts set it
            window.activeFlightModelId = cfg.craft ? cfg.id : undefined;
            fmCurrentWrapper.visible = isModelVisible;
            _fmNameBtn(document.getElementById('char-name'));
            window.dispatchEvent(new CustomEvent('flight-model-changed', { detail: { index, config: cfg } }));
        }
    
        function fmNext() {
            const next = (fmRequestedIndex + 1) % FLIGHT_MODELS.length;
            _fmLoadAndActivate(next);
        }
        function fmPrev() {
            const prev = (fmRequestedIndex - 1 + FLIGHT_MODELS.length) % FLIGHT_MODELS.length;
            _fmLoadAndActivate(prev);
        }
    
        function setModelVisible(visible) {
            isModelVisible = !!visible;
            if (fmCurrentWrapper) fmCurrentWrapper.visible = isModelVisible;
            const btn = document.getElementById('invis-toggle');
            if (btn) btn.innerText = isModelVisible ? 'Model: VISIBLE' : 'Model: INVISIBLE';
            if (typeof params !== 'undefined') params.modelVisible = isModelVisible;
        }

        function updateModelVisibility(val) {
            if (typeof val === 'boolean') {
                setModelVisible(val);
            } else {
                setModelVisible(isModelVisible);
            }
        }
        window.setModelVisible = setModelVisible;
        window.updateModelVisibility = updateModelVisibility;

        document.getElementById('invis-toggle')?.addEventListener('click', () => {
            setModelVisible(!isModelVisible);
        });
        document.getElementById('char-next')?.addEventListener('click', fmNext);
        document.getElementById('char-prev')?.addEventListener('click', fmPrev);


        // Craft extras (same motion as plane_sandbox): propeller spin, pilot / rider leans and looks into turns,
        // leans forward on boost; the rider's hair and broom bristles gust in the wind.
        {
            const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qpi = new THREE.Quaternion(), _qf = new THREE.Quaternion();
            const _right = new THREE.Vector3(), _ax = new THREE.Vector3(), _ax2 = new THREE.Vector3();
            const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), SIDE = new THREE.Vector3(1, 0, 0);
            let _lastT = performance.now(), _bank = 0, _leanFwd = 0;
            const catGaze = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, next: 0 };   // cat glances at a new spot every 1-3.5 s
            // rotate a bone about axes given in `frame` space (the craft's own frame), from its rest pose
            function _boneRot(bone, base, frame, axis, ang, axis2, ang2) {
                if (!bone || !base) return;
                bone.parent.getWorldQuaternion(_qp); _qpi.copy(_qp).invert();
                frame.getWorldQuaternion(_qf);
                _ax.copy(axis).applyQuaternion(_qf); _qa.setFromAxisAngle(_ax, ang);
                if (axis2) { _ax2.copy(axis2).applyQuaternion(_qf); _qb.setFromAxisAngle(_ax2, ang2); _qa.premultiply(_qb); }
                bone.quaternion.copy(_qpi).multiply(_qa).multiply(_qp).multiply(base);
            }
            function _craftExtras(now) {
                const dt = Math.min(0.1, (now - _lastT) / 1000); _lastT = now;
                const e = fmCurrentWrapper && fmCache.get(FLIGHT_MODELS[fmCurrentIndex].id)?.extras;
                if (e && fmCurrentWrapper.visible) {
                    const boost = !!window.__flightBoosting;
                    // bank = roll of the plane, positive when the right wing is down (sandbox sign)
                    _right.set(1, 0, 0).applyQuaternion(playerGrp.quaternion);
                    const roll = -Math.asin(THREE.MathUtils.clamp(_right.y, -1, 1));
                    _bank += (THREE.MathUtils.clamp(roll, -0.9, 0.9) - _bank) * (1 - Math.exp(-dt * 6));
                    _leanFwd += ((boost ? 0.4 : 0) - _leanFwd) * (1 - Math.exp(-dt * 6));
                    const t = now / 1000;
                    const ps = window.__propSpeed ?? 1;   // seaplane on the water: engine low (sea-plane.js)
                    if (e.propDisc) {   // Toon seaplane: blades drawn at most 3 turns/s, the blur disc shows the real speed
                        e.prop.rotation.z += Math.PI * 2 * 3 * Math.min(1, ps * 1.5) * dt;
                        const blur = e.propDisc.material.uniforms.uBlur;
                        blur.value += ((boost ? 1 : 0.65) * ps - blur.value) * (1 - Math.exp(-dt * 3));
                    } else if (e.prop) e.prop.rotation.z += 30 * (boost ? 1.6 : 1) * ps * dt;
                    const pb = e.pilotBones;
                    if (e.pilot && pb.head) {
                        const idle = Math.sin(t * 0.9);
                        _boneRot(pb.spine, pb.spineBase, e.pilot, FWD, Math.sin(t * 0.7) * 0.15 - _bank * 0.4, SIDE, _leanFwd);
                        _boneRot(pb.neck, pb.neckBase, e.pilot, UP, idle * 0.4 - _bank * 0.5);
                        _boneRot(pb.head, pb.headBase, e.pilot, UP, idle * 0.3 - _bank * 0.4);
                    }
                    const rb = e.rigBones;
                    if (e.rig && rb.Spine) {
                        const gust = 1 + (boost ? 1.2 : 0) + Math.abs(_bank) * 1.5;
                        const n1 = Math.sin(t * 7.3) * 0.6 + Math.sin(t * 11.9 + 1.3) * 0.4, n2 = Math.sin(t * 5.1 + 2) * 0.6 + Math.sin(t * 13.7) * 0.4;
                        _boneRot(rb.Spine, rb.SpineBase, e.rig, SIDE, _leanFwd, FWD, Math.sin(t * 0.7) * 0.12 - _bank * 0.45);
                        _boneRot(rb.Head, rb.HeadBase, e.rig, UP, Math.sin(t * 0.9) * 0.45 - _bank * 0.5);
                        _boneRot(rb.Hair, rb.HairBase, e.rig, UP, n1 * 0.06 * gust, SIDE, n2 * 0.05 * gust);
                        _boneRot(rb.Brist1, rb.Brist1Base, e.rig, UP, n2 * 0.035 * gust, SIDE, n1 * 0.03 * gust);
                        _boneRot(rb.Brist2, rb.Brist2Base, e.rig, UP, n1 * 0.06 * gust, SIDE, n2 * 0.05 * gust);
                    }
                    if (e.catHead) {
                        if (t > catGaze.next) { catGaze.tYaw = (Math.random() * 2 - 1) * 0.8; catGaze.tPitch = -0.25 + Math.random() * 0.4; catGaze.next = t + 1 + Math.random() * 2.5; }
                        const gz = 1 - Math.exp(-dt * 4);
                        catGaze.yaw += (catGaze.tYaw - _bank * 0.9 - catGaze.yaw) * gz;
                        catGaze.pitch += (catGaze.tPitch - catGaze.pitch) * gz;
                        _boneRot(e.catHead, e.catHeadBase, e.cat, UP, catGaze.yaw, SIDE, catGaze.pitch);
                    }
                }
                requestAnimationFrame(_craftExtras);
            }
            requestAnimationFrame(_craftExtras);
        }

    return {
        playerGrp,
        playerVisuals,
        isModelReady:()=>!!fmCurrentWrapper && FLIGHT_MODELS[fmCurrentIndex].id===params.model,
        modelLightingParams,
        flightModels: FLIGHT_MODELS,
        _fmLoadAndActivate,
        updateModelVisibility,
        setModelVisible
    };
}

