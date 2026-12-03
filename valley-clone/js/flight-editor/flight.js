import * as THREE from 'three';
import { getWorldHeight, getWorldSurface } from './world.js';
import { createSeaPlane } from './sea-plane.js';

// ==========================================
// FLIGHT CONTROLS, CAMERA RIG & PHYSICS
// ==========================================

export function initFlight(scene, camera, renderer, playerGrp, playerVisuals, starField, params) {
    let velocity = 15.0;
    let pitch = 0, yaw = 0, roll = 0;
    const BASE_FOV = 60;

    // --- Camera Rig Hierarchy ---
    const cameraBase = new THREE.Group();
    scene.add(cameraBase);

    const cameraPivot = new THREE.Group();
    cameraPivot.rotation.order = 'YXZ';
    cameraBase.add(cameraPivot);

    camera.position.set(0, 4, 12);
    cameraPivot.add(camera);

    // --- Pan Event Listeners (Handles Mouse & Mobile Touch Screen) ---
    let isDragging = false;
    let previousPointerPos = { x: 0, y: 0 };

    const onPointerDown = (event) => {
        if (!params.flightActive || event.pointerType === 'touch') return;
        // Prevent camera drag on left click if placing or interacting with models
        if ((window.isModelPlacing || window.selectedModel) && event.button === 0) return;
        isDragging = true;
        previousPointerPos = { x: event.clientX, y: event.clientY };
    };

    const onPointerMove = (event) => {
        if (!isDragging) return;
        const deltaX = event.clientX - previousPointerPos.x;
        const deltaY = event.clientY - previousPointerPos.y;

        // Orbit the pivot
        cameraPivot.rotation.y -= deltaX * 0.004;
        cameraPivot.rotation.x -= deltaY * 0.004;

        // Clamp vertical look to prevent the camera from flipping upside down
        cameraPivot.rotation.x = Math.max(-1.5, Math.min(Math.PI / 6, cameraPivot.rotation.x));

        previousPointerPos = { x: event.clientX, y: event.clientY };
    };

    // two-finger vertical drag on a phone tilts the view (up to straight down = satellite view)
    window.nudgeFlightCameraPitch = (dy) => { cameraPivot.rotation.x = Math.max(-1.5, Math.min(Math.PI / 6, cameraPivot.rotation.x + dy * 0.006)); };
    window.nudgeFlightCameraYaw = (dx) => { cameraPivot.rotation.y -= dx * 0.006; };
    const onPointerUp = () => isDragging = false;

    // Target the render canvas wrapper to parse inputs properly
    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerUp);

    // --- Movement Variables ---
    const moveSpeed = 18;
    const turnAcceleration = 0.55;
    const maxTurnSpeed = 0.45;
    const maxBankAngle = Math.PI / 7;
    const maxPitchAngle = Math.PI / 4;

    let currentYaw = 0;
    let currentPitch = 0;
    let currentRoll = 0;
    let turnVelocity = 0;
    let isFlightPaused = false;
    let cameraZoomDist = window.cameraZoomDist || 14.0;
    window.cameraZoomDist = cameraZoomDist;

    function setFlightHeading(y) {
        currentYaw = y;
        turnVelocity = 0;
        if (playerGrp) playerGrp.rotation.set(0, y, 0, 'YXZ');
        if (cameraBase) cameraBase.quaternion.setFromEuler(new THREE.Euler(0, y, 0, 'YXZ'));
        window.currentYaw = currentYaw;
    }
    window.setFlightHeading = setFlightHeading;

    // Pause toggle UI hook
    const pauseToggleBtn = document.getElementById('pause-toggle');
    function updatePauseUI() {
        if (pauseToggleBtn) {
            pauseToggleBtn.innerHTML = isFlightPaused
                ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>'
                : '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="4" height="16" rx="1"/><rect x="15" y="4" width="4" height="16" rx="1"/></svg>';
        }
    }

    if (pauseToggleBtn) {
        pauseToggleBtn.addEventListener('click', () => {
            isFlightPaused = !isFlightPaused;
            updatePauseUI();
        });
    }

    window.setFlightPaused = (p) => {
        isFlightPaused = !!p;
        updatePauseUI();
    };

    // Wheel zoom
    window.addEventListener('wheel', (e) => {
        if (!params.flightActive || e.target !== renderer.domElement) return;
        cameraZoomDist += Math.sign(e.deltaY) * 4.0;
        cameraZoomDist = Math.max(0.5, Math.min(300.0, cameraZoomDist));
        window.cameraZoomDist = cameraZoomDist;
    }, { passive: true });

    const targetQuaternion = new THREE.Quaternion();
    const eulerRotation = new THREE.Euler(0, 0, 0, 'YXZ');
    const baseTargetQuat = new THREE.Quaternion();

    // Pre-allocated scratch variables for zero-GC render and physics loops
    const _scratchMovementDirection = new THREE.Vector3();
    const _scratchZeroQuat = new THREE.Quaternion();
    const _scratchIdealCamPos = new THREE.Vector3();
    const _scratchPlayerPos = new THREE.Vector3();
    const _scratchDirToCam = new THREE.Vector3();

    function tickMovement(delta, inputState, character, globalVelocity, isWindOn) {
        // Steering
        if (inputState.left) {
            turnVelocity += turnAcceleration * delta;
        } else if (inputState.right) {
            turnVelocity -= turnAcceleration * delta;
        } else {
            turnVelocity = THREE.MathUtils.lerp(turnVelocity, 0, 3.5 * delta);
        }

        turnVelocity = Math.max(-maxTurnSpeed, Math.min(maxTurnSpeed, turnVelocity));
        currentYaw += turnVelocity * delta;
        window.currentYaw = currentYaw;

        // Banking
        let targetRoll = (turnVelocity / maxTurnSpeed) * maxBankAngle;
        if (isWindOn) {
            const t = performance.now() * 0.001;
            targetRoll += Math.sin(t * 0.7) * 0.045 + Math.sin(t * 1.3 + 1.2) * 0.025;
        }
        currentRoll = THREE.MathUtils.lerp(currentRoll, targetRoll, 1.5 * delta);

        // Altitude Control
        let targetPitch = 0; // Default (level flight)
        if (inputState.up) {
            targetPitch = maxPitchAngle;
        } else if (inputState.down) {
            targetPitch = -maxPitchAngle;
        }
        currentPitch = THREE.MathUtils.lerp(currentPitch, targetPitch, 1.5 * delta);

        // Apply Rotations
        eulerRotation.set(currentPitch, currentYaw, currentRoll, 'YXZ');
        targetQuaternion.setFromEuler(eulerRotation);

        // Soft camera auto-leveling
        if (!inputState.left && !inputState.right && !inputState.up && !inputState.down) {
            character.quaternion.slerp(targetQuaternion, 1.2 * delta);
        } else {
            character.quaternion.slerp(targetQuaternion, 5.0 * delta);
        }

        // Forward Flight & Speed Boost
        _scratchMovementDirection.set(0, 0, -1);
        _scratchMovementDirection.applyQuaternion(character.quaternion);

        let activeSpeed = globalVelocity;
        character.position.addScaledVector(_scratchMovementDirection, activeSpeed * delta);

        const capyTarget = window.capyFlyTarget;
        if (capyTarget && capyTarget.placed) {
            const cp = capyTarget.mesh.position;
            const orbitRadius = 25;
            const orbitHeight = cp.y + 15;
            const dx = cp.x - character.position.x;
            const dz = cp.z - character.position.z;
            const distToCapy = Math.hypot(dx, dz);
            if (distToCapy > orbitRadius) {
                const flySpeed = Math.min(activeSpeed * 0.35, 20);
                character.position.x += (dx / distToCapy) * flySpeed * delta;
                character.position.z += (dz / distToCapy) * flySpeed * delta;
                character.position.y += (orbitHeight - character.position.y) * 2 * delta;
            } else {
                const orbitAngle = Math.atan2(character.position.z - cp.z, character.position.x - cp.x);
                const orbitSpeed = 0.3;
                const newAngle = orbitAngle + orbitSpeed * delta;
                character.position.x = cp.x + Math.cos(newAngle) * orbitRadius;
                character.position.z = cp.z + Math.sin(newAngle) * orbitRadius;
                character.position.y += (orbitHeight - character.position.y) * 2 * delta;
                character.lookAt(cp.x, cp.y + 5, cp.z);
            }
            if (inputState.up || inputState.down || inputState.left || inputState.right) {
                window.capyFlyTarget = null;
            }
        }

        // Anti-Clipping Floor Constraint (Metric calculation)
        const minimumFlightHeight = airFloor;   // 18 m, or just above the waves over water (updateFlight)
        if (character.position.y < minimumFlightHeight) {
            character.position.y = minimumFlightHeight;
        }

        // Camera Base Tracking
        cameraBase.position.copy(character.position);

        eulerRotation.set(0, currentYaw, 0, 'YXZ');
        baseTargetQuat.setFromEuler(eulerRotation);

        cameraBase.quaternion.slerp(baseTargetQuat, 2.8 * delta);

        // Auto-leveling for camera tilt
        camera.quaternion.slerp(_scratchZeroQuat, 2.0 * delta);
    }

    // --- Landing: glide down ahead, touch down, roll to a stop; take off again from the ground ---
    // 'air' = normal flight, 'landing' = gliding down, 'rolling' = on the ground slowing down,
    // 'landed' = standing still, 'takeoff' = speeding up and climbing back to normal flight
    let landState = 'air';
    let gearHeight = 1;                    // plane origin above its lowest point (wheels), measured level
    let planeSpan = 8, planeLen = 8;       // model width / length, measured level (sea spray placement)
    const sea = createSeaPlane(scene);
    const F = { P: playerGrp.position, yaw: 0, velocity: 0, pitch: 0, roll: 0, turn: 0, state: 'air', gear: 1, span: 8, len: 8 };
    let gearTimer = 0, airFloor = 18;
    const APPROACH_SPEED = 14, TAKEOFF_SPEED = 22, LIFT_SPEED = 12;
    const _gearBox = new THREE.Box3(), _partBox = new THREE.Box3(), _savedQuat = new THREE.Quaternion();
    function measureGear() {
        _savedQuat.copy(playerGrp.quaternion);
        playerGrp.quaternion.identity();
        playerGrp.updateMatrixWorld(true);
        _gearBox.makeEmpty();
        playerVisuals.traverseVisible(o => {
            if (!o.isMesh || !o.geometry) return;
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
            _gearBox.union(_partBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
        });
        gearHeight = _gearBox.isEmpty() ? 1 : Math.max(0.2, playerGrp.position.y - _gearBox.min.y);
        if (!_gearBox.isEmpty()) { planeSpan = Math.max(1, _gearBox.max.x - _gearBox.min.x); planeLen = Math.max(1, _gearBox.max.z - _gearBox.min.z); }
        playerGrp.quaternion.copy(_savedQuat);
        playerGrp.updateMatrixWorld(true);
    }
    function land() { if (landState !== 'air') return false; measureGear(); landState = 'landing'; window.capyFlyTarget = null; return true; }
    function takeOff() {
        if (sea.onWater(landState)) { syncF(); const ok = sea.takeOff(F); landState = F.state; return ok; }
        if (landState !== 'landed' && landState !== 'rolling') return false; landState = 'takeoff'; return true;
    }
    function resetLanding() { landState = 'air'; measureGear(); sea.clear(); }
    // seaplanes: land on the nearest open water / start sitting on the water
    function syncF() { F.yaw = currentYaw; F.velocity = velocity; F.pitch = currentPitch; F.roll = currentRoll; F.state = landState; F.gear = gearHeight; F.span = planeSpan; F.len = planeLen; }
    function landOnWater() { if (landState !== 'air') return false; measureGear(); syncF(); if (!sea.land(F)) return false; landState = F.state; window.capyFlyTarget = null; return true; }
    function startOnWater() {
        measureGear(); syncF();
        if (!sea.startOnWater(F)) return false;
        landState = F.state; velocity = 0; currentPitch = 0; currentRoll = 0; turnVelocity = 0; setFlightHeading(F.yaw);
        cameraBase.position.copy(playerGrp.position);
        return true;
    }
    function tickSea(dt, input) {
        syncF();
        sea.tick(dt, input, F);
        landState = F.state; currentYaw = F.yaw; velocity = F.velocity; turnVelocity = F.turn || 0; window.currentYaw = currentYaw;
        currentPitch = THREE.MathUtils.lerp(currentPitch, F.pitch, Math.min(1, 3 * dt));
        currentRoll = THREE.MathUtils.lerp(currentRoll, F.roll, Math.min(1, 2 * dt));
        playerGrp.rotation.set(currentPitch, currentYaw, currentRoll, 'YXZ');
        cameraBase.position.copy(playerGrp.position);
        eulerRotation.set(0, currentYaw, 0, 'YXZ');
        baseTargetQuat.setFromEuler(eulerRotation);
        cameraBase.quaternion.slerp(baseTargetQuat, 2.8 * dt);
        camera.quaternion.slerp(_scratchZeroQuat, 2.0 * dt);
    }

    function tickLanding(dt, input) {
        const P = playerGrp.position;
        const inAir = landState === 'landing' || landState === 'takeoff';
        // steering: A/D still turn while in the air
        if (inAir && input.left) turnVelocity += turnAcceleration * dt;
        else if (inAir && input.right) turnVelocity -= turnAcceleration * dt;
        else turnVelocity = THREE.MathUtils.lerp(turnVelocity, 0, 3.5 * dt);
        turnVelocity = Math.max(-maxTurnSpeed, Math.min(maxTurnSpeed, turnVelocity));
        currentYaw += turnVelocity * dt;
        window.currentYaw = currentYaw;

        const fx = -Math.sin(currentYaw), fz = -Math.cos(currentYaw);
        const ground = getWorldSurface(P.x, P.z) + gearHeight;
        const slope = Math.atan2(getWorldSurface(P.x + fx * 2, P.z + fz * 2) - getWorldSurface(P.x - fx * 2, P.z - fz * 2), 4);
        let targetPitch = 0, targetRoll = 0;
        if (landState === 'landing') {
            if (input.up) { landState = 'air'; return tickMovement(dt, input, playerGrp, velocity, false); }   // W: pull up, land later
            const h = P.y - ground;
            velocity += (APPROACH_SPEED + Math.min(26, h * 0.1) - velocity) * dt * 0.8;   // faster and steeper while still high up
            const sink = h > 8 ? Math.min(30, Math.max(2.5, h * 0.25)) : Math.max(0.5, h * 0.45);   // steady glide, then a soft flare
            // come down towards the ground under the plane (rising ground ahead no longer keeps it hovering);
            // over a sudden drop it never falls faster than 30 m/s
            const fall = Math.max(0, -Math.tan(slope) * velocity);   // ground falling away ahead: come down with it too
            const target = ground + Math.max(0, h - (sink + fall) * dt);
            P.y = target > P.y ? THREE.MathUtils.lerp(P.y, target, Math.min(1, dt * 8)) : Math.max(target, P.y - 30 * dt);
            targetPitch = h > 4 ? -Math.atan2(sink, velocity) : 0.06;
            targetRoll = (turnVelocity / maxTurnSpeed) * maxBankAngle;
            if (P.y <= ground + 0.05) { P.y = ground; landState = 'rolling'; turnVelocity = 0; }
        } else if (landState === 'rolling' || landState === 'landed') {
            velocity = Math.max(0, velocity - 4 * dt);
            if (velocity === 0) landState = 'landed';
            P.y = ground;
            targetPitch = slope;
            if (input.up) landState = 'takeoff';
        } else if (landState === 'takeoff') {
            velocity += (TAKEOFF_SPEED - velocity) * dt * 0.6;
            const climb = velocity > LIFT_SPEED ? Math.min(8, (velocity - LIFT_SPEED) * 0.8) : 0;
            P.y = Math.max(P.y + climb * dt, ground);
            targetPitch = climb > 0 ? Math.atan2(climb, velocity) : slope;
            targetRoll = (turnVelocity / maxTurnSpeed) * maxBankAngle;
            if (P.y > getWorldSurface(P.x, P.z) + 55) { landState = 'air'; currentPitch = 0; }
        }
        if (P.y < ground) P.y = THREE.MathUtils.lerp(P.y, ground, Math.min(1, dt * 8));   // the ground rises ahead: follow it
        P.x += fx * velocity * dt;
        P.z += fz * velocity * dt;
        currentPitch = THREE.MathUtils.lerp(currentPitch, targetPitch, Math.min(1, 3 * dt));
        currentRoll = THREE.MathUtils.lerp(currentRoll, targetRoll, Math.min(1, 2 * dt));
        playerGrp.rotation.set(currentPitch, currentYaw, currentRoll, 'YXZ');

        cameraBase.position.copy(P);
        eulerRotation.set(0, currentYaw, 0, 'YXZ');
        baseTargetQuat.setFromEuler(eulerRotation);
        cameraBase.quaternion.slerp(baseTargetQuat, 2.8 * dt);
        camera.quaternion.slerp(_scratchZeroQuat, 2.0 * dt);
    }

    function updateFlight(dt, inputState, isWindOn, isBoosting, isBraking) {
        let baseCruiseSpeed = 18.0;
        if (params.enableGlidePhysics !== false) {
            if (currentPitch < 0) {
                // Diving: gravity pulls plane faster (up to +20 m/s at max dive)
                baseCruiseSpeed += (-currentPitch / (Math.PI / 4)) * 20.0;
            } else if (currentPitch > 0) {
                // Climbing: gravity sheds speed (down to ~13.5 m/s)
                baseCruiseSpeed -= (currentPitch / (Math.PI / 4)) * 4.5;
            }
        }
        const targetSpeed = isBraking ? 0.0 : (isBoosting ? 250.0 : baseCruiseSpeed);
        if (landState === 'air') velocity += (targetSpeed - velocity) * dt * (isBraking ? 3.0 : (isBoosting ? 1.5 : (currentPitch < 0 ? 1.8 : 1.0)));

        if (!isFlightPaused) {
            if (landState === 'air') tickMovement(dt, inputState, playerGrp, velocity, isWindOn);
            else if (sea.handles(landState)) tickSea(dt, inputState);
            else tickLanding(dt, inputState);
        }
        const flying = landState === 'air';   // the height limits and the pull-up near the ground are for normal flight only

        const groundY = getWorldHeight(playerGrp.position.x, playerGrp.position.z);
        // over water a plane may fly down to just above the waves (boost there = spray); over land the old limits
        let waterY = NaN;
        if (flying) {
            if ((gearTimer -= dt) < 0) { gearTimer = 3; measureGear(); }
            syncF(); waterY = sea.air(dt, F, !!isBoosting && !isFlightPaused);
        }
        const lowWater = flying && Number.isFinite(waterY) && getWorldSurface(playerGrp.position.x, playerGrp.position.z) - groundY > 1.5;
        airFloor = lowWater ? waterY + gearHeight + 1.2 : 18;
        // skim assist: boosting over deep water within 30 m of the waves, the plane eases down to ~2 m above them
        // (full spray) by itself; pulling up (W / stick up) takes over, and it only works while boost is held
        if (lowWater && isBoosting && !isFlightPaused && !inputState.up && window.params?.skimAssist !== false) {
            const h = playerGrp.position.y - gearHeight - waterY;
            if (h > 2.0 && h < 30) playerGrp.position.y += (waterY + gearHeight + 2.0 - playerGrp.position.y) * Math.min(1, dt * 2.2);
        }
        if (lowWater) playerGrp.position.y = Math.min(Math.max(playerGrp.position.y, waterY + gearHeight + 1.2), 3500);
        else if (flying) {
            if (playerGrp.position.y < 18) playerGrp.position.y += (18 - playerGrp.position.y) * Math.min(1, dt * 3);   // back over land: rise smoothly
            playerGrp.position.y = Math.min(playerGrp.position.y, 3500);
        }
        sea.update(isFlightPaused ? 0 : dt);
        cameraBase.position.lerp(playerGrp.position, dt * 7.0);

        // Smooth camera zoom & distance
        if (window.cameraZoomDist !== undefined) cameraZoomDist = window.cameraZoomDist;
        camera.position.z = THREE.MathUtils.lerp(camera.position.z, cameraZoomDist, dt * 5.0);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, cameraZoomDist * 0.33, dt * 5.0);

        if (starField) starField.position.copy(playerGrp.position);

        const targetMinY = groundY + 55;
        if (flying && !lowWater && playerGrp.position.y < targetMinY) {
            const depth = targetMinY - playerGrp.position.y;
            const swoopPitch = Math.min(Math.PI / 4, depth / 40.0);
            currentPitch = THREE.MathUtils.lerp(currentPitch, swoopPitch, dt * 3.0);
            playerGrp.rotation.set(currentPitch, currentYaw, 0, 'YXZ');

            if (playerGrp.position.y < groundY + 15) {
                playerGrp.position.y += (groundY + 15 - playerGrp.position.y) * dt * 5.0;
            }
        }

        if (flying) playerGrp.position.y = Math.min(playerGrp.position.y, 3500);
        cameraBase.position.lerp(playerGrp.position, dt * 7.0);
        if (starField) starField.position.copy(playerGrp.position);

        // Procedural Character Breathing, Floating Bob, & Turn Leaning
        if (playerVisuals) {
            const flightTime = performance.now() * 0.001;
            const onGround = landState === 'rolling' || landState === 'landed' || sea.onWater(landState) || landState === 'seaTakeoff';
            const activeBob = (params.enableFlightBob !== false && !isFlightPaused && !onGround) ? 1.0 : 0.0;

            // 1. Natural floating vertical bob (gentle air wave)
            const bobY = Math.sin(flightTime * 2.2) * 0.09 * activeBob;
            playerVisuals.position.y = THREE.MathUtils.lerp(playerVisuals.position.y, bobY, dt * 4.0);

            // 2. Breathing roll sway & banking anticipation (lean into turn)
            const swayRoll = Math.sin(flightTime * 1.5 + 0.8) * 0.025 * activeBob;
            const bankLean = (-turnVelocity * 0.22) * activeBob;
            playerVisuals.rotation.z = THREE.MathUtils.lerp(playerVisuals.rotation.z, swayRoll + bankLean, dt * 4.0);

            // 3. Pitch response (diving tucks model forward-down slightly)
            const diveNoseTuck = (currentPitch * 0.08) * activeBob;
            playerVisuals.rotation.x = THREE.MathUtils.lerp(playerVisuals.rotation.x, diveNoseTuck, dt * 5.0);

            // 4. High-speed micro-vibration when diving or boosting
            if (velocity > 26.0 && activeBob > 0) {
                const vib = (Math.sin(flightTime * 38.0) * 0.006) * Math.min(1.0, (velocity - 26.0) / 15.0);
                playerVisuals.position.x = vib;
            } else {
                playerVisuals.position.x = THREE.MathUtils.lerp(playerVisuals.position.x, 0, dt * 8.0);
            }
        }

        const speedFovBoost = (velocity > 18.0 && !isBoosting) ? Math.min(6.0, (velocity - 18.0) * 0.28) : 0.0;
        camera.fov = THREE.MathUtils.lerp(camera.fov, isBoosting ? BASE_FOV + 12 : (BASE_FOV + speedFovBoost), dt * 5.0);
        if (!window.isPhotoMode) {
            camera.up.set(0, 1, 0);
            camera.rotation.z = 0;
        }
        camera.updateProjectionMatrix();

        return {
            velocity,
            turnVelocity,
            currentYaw,
            currentPitch,
            currentRoll,
            isFlightPaused,
            landState
        };
    }

    return {
        cameraBase,
        cameraPivot,
        tickMovement,
        updateFlight,
        setFlightHeading,
        getVelocity: () => velocity,
        getCurrentYaw: () => currentYaw,
        isPaused: () => isFlightPaused,
        land, takeOff, resetLanding, landOnWater, startOnWater, clearSpray: () => sea.clear(), sprayCount: () => sea.splash.count,
        getLandState: () => landState
    };
}
