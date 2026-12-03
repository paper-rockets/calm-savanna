import * as THREE from 'three';

// ==========================================
// PROCEDURAL SKY DOME & ENVIRONMENT PRESETS
// ==========================================

export const envConfigs = [
    {bg: 0x3a88d6, skyMid: 0x72b2e8, skyHorizon: 0xb8daf2, horizonGlow: 0.15, amb: 0xd8eefa, dir: 0xfffbf0, ambI: 1.25, dirI: 2.50, starOp: 0, sunY: 10000, moonY: -8000, glintCol: 0xfff0d0, cloudCol: 0xfffcf5, crystalGlowMult: 0.0, waterColor: 0x1a4075}, // Day (Wanderlust-II)
    {bg: 0x2a5090, skyMid: 0xc85078, skyHorizon: 0xffa07a, horizonGlow: 0.45, amb: 0xffffff, dir: 0xf09e9e, ambI: 1.833, dirI: 4.92, starOp: 0, sunY: 160, moonY: 200, glintCol: 0xffaa00, cloudCol: 0xfffaec, crystalGlowMult: 0.45, waterColor: 0x1a4075}, // Dusk: blue-violet top, rose middle, warm orange horizon, pink clouds (old plum/coral was all red, then peach/gold was too yellow)
    {bg: 0x080d1e, skyMid: 0x121e3d, skyHorizon: 0x14223d, horizonGlow: 0.10, amb: 0x7f95c8, dir: 0xd8e8ff, ambI: 2.0, dirI: 2.8, starOp: 1.0, sunY: -8000, moonY: 9000, glintCol: 0x88b0e8, cloudCol: 0x162238, crystalGlowMult: 1.0, waterColor: 0x1a4075}, // Night (Wanderlust-II Twilight: midnight indigo, silver moonlight, lifted ambient 2026-10-13: the Wanderlust values were nearly black here)
];

export function createCloudNoiseTexture(size = 256) {
    const data = new Uint8Array(size * size * 4);
    const p = new Uint8Array(512);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = p[i]; p[i] = p[j]; p[j] = temp;
    }
    for (let i = 0; i < 256; i++) p[256 + i] = p[i];

    function hash2(x, y) {
        return p[p[x & 255] + (y & 255)] / 255.0;
    }

    function tileableNoise(x, y, period) {
        const px = ((x % period) + period) % period;
        const py = ((y % period) + period) % period;
        const x0 = Math.floor(px);
        const y0 = Math.floor(py);
        const x1 = (x0 + 1) % period;
        const y1 = (y0 + 1) % period;
        const fx = px - x0;
        const fy = py - y0;
        const u = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0);
        const v = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0);
        const v00 = hash2(x0, y0);
        const v10 = hash2(x1, y0);
        const v01 = hash2(x0, y1);
        const v11 = hash2(x1, y1);
        return (v00 * (1.0 - u) + v10 * u) * (1.0 - v) + (v01 * (1.0 - u) + v11 * u) * v;
    }

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = x / size;
            const v = y / size;
            const idx = (y * size + x) * 4;
            data[idx + 0] = Math.floor(tileableNoise(u * 4, v * 4, 4) * 255);
            data[idx + 1] = Math.floor(tileableNoise(u * 8, v * 8, 8) * 255);
            data[idx + 2] = Math.floor(tileableNoise(u * 16, v * 16, 16) * 255);
            data[idx + 3] = Math.floor(tileableNoise(u * 32, v * 32, 32) * 255);
        }
    }

    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
}

export function initSky(scene, params) {
    const cloudNoiseTex = createCloudNoiseTexture(256);

    const skyUniforms = {
        uZenith: { value: new THREE.Color(envConfigs[1].bg) },
        uMid: { value: new THREE.Color(envConfigs[1].skyMid) },
        uHorizon: { value: new THREE.Color(envConfigs[1].skyHorizon) },
        uHorizonGlow: { value: envConfigs[1].horizonGlow },
        uGradientPower: { value: 0.7 },
        uGradientMidOffset: { value: 0.025 },
        uGradientSkyEnabled: { value: 1.0 },

        uTime: { value: 0.0 },
        uSunDiscScale: {value:1.8},
        uSunPosition: { value: new THREE.Vector3(0.0, 0.5, -0.866).normalize() },
        uSunColor: { value: new THREE.Color(0xffaa00) },
        uNoiseTex: { value: cloudNoiseTex },
        uCloudColor: { value: new THREE.Color(0xfffaec) },
        uCloudShadowColor: { value: new THREE.Color(0x8ca4c8) },
        uCloudCoverage: { value: params.domeCloudCoverage || 0.45 },
        uCloudEdge: { value: params.domeCloudEdge || 0.08 },
        uCloudSpeed: { value: params.domeCloudSpeed || 0.015 },
        uCloudOpacity: { value: params.domeCloudOpacity || 0.95 },
        uEnableProceduralClouds: { value: params.domeClouds ? 1.0 : 0.0 },
        uPaintedLook: { value: 0 },
        uWanderlustNight: { value: 0 },
        uDuskFactor: { value: 1.0 },
        uNightFactor: { value: 0.0 },
        // Night sky from Wanderlust-II: procedural stars + Milky Way band (all behind uNightFactor)
        uStarDensity: { value: params.starDensity ?? 0.055 }, uStarBrightness: { value: params.starBrightness ?? 1.35 }, uStarTwinkle: { value: params.starTwinkle ?? 0.45 },
        uMilkyWay: { value: params.milkyWay ?? 0.1 }, uMilkyDust: { value: params.milkyDust ?? 0.85 },
        uMilkyArmColor: { value: new THREE.Color(0.55, 0.68, 1.15) }, uMilkyCoreColor: { value: new THREE.Color(1.35, 1.10, 0.85) },
        uNightSkyLift: { value: params.nightSkyLift ?? 1.0 }, uNightColor: { value: new THREE.Color(0.008, 0.012, 0.025) },
    };

    const skyMaterial = new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: `
            varying vec3 vDir;
            void main() {
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vDir = wp.xyz - cameraPosition;
                gl_Position = projectionMatrix * viewMatrix * wp;
                gl_Position.z = gl_Position.w;   // on the far plane: drawn last, only where nothing else covers it
            }`,
        fragmentShader: `
            uniform vec3 uZenith, uMid, uHorizon;
            uniform float uHorizonGlow, uGradientPower, uGradientMidOffset, uGradientSkyEnabled;
            uniform float uTime;
            uniform float uSunDiscScale;
            uniform vec3 uSunPosition;
            uniform vec3 uSunColor;
            uniform sampler2D uNoiseTex;
            uniform vec3 uCloudColor;
            uniform vec3 uCloudShadowColor;
            uniform float uCloudCoverage;
            uniform float uCloudEdge;
            uniform float uCloudSpeed;
            uniform float uCloudOpacity;
            uniform float uEnableProceduralClouds;
            uniform float uDuskFactor, uPaintedLook, uWanderlustNight;
            uniform float uNightFactor;
            uniform float uStarDensity, uStarBrightness, uStarTwinkle, uMilkyWay, uMilkyDust, uNightSkyLift;
            uniform vec3 uMilkyArmColor, uMilkyCoreColor, uNightColor;

            float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453123);}
            float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453123);}
            float vn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1,0)),u.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),u.x),u.y);}
            float fbm3(vec2 p){float f=0.0;f+=vn(p)*0.5;p*=2.02;f+=vn(p)*0.25;p*=2.03;f+=vn(p)*0.125;return f/0.875*0.9375;}
            // One layer of stars: a cell lights up if its hash clears the density; jittered point, magnitude and slow twinkle per star.
            float starLayer(vec3 dir,float density,float twinkleAmt,float cellScale){
                vec3 p=dir*cellScale,cell=floor(p),f=p-cell;
                float isStar=step(1.0-density,h3(cell));
                vec3 jit=vec3(h3(cell+vec3(1.7,9.2,3.3)),h3(cell+vec3(4.1,2.8,7.6)),h3(cell+vec3(8.3,5.5,1.9)));
                float core=smoothstep(0.14,0.0,length(f-jit));
                float mag=pow(h3(cell+vec3(6.4,1.1,8.8)),2.2)*0.85+0.15;
                float ph=h3(cell+vec3(3.9,7.1,2.2))*6.2831;
                float tw=(sin(uTime*1.4+ph)*0.5+0.5)*twinkleAmt+(1.0-twinkleAmt);
                return core*isStar*mag*tw;
            }

            // Dome cloud density: big heaps (low octaves) with smaller billows eating the edges.
            float domeDensity(vec2 uv){vec4 a=texture2D(uNoiseTex,uv*0.11),b=texture2D(uNoiseTex,uv*0.31+vec2(0.37,0.11));return a.r*0.55+a.g*0.30+a.b*0.15-(1.0-(b.g*0.5+b.b*0.3+b.a*0.2))*0.22;}

            varying vec3 vDir;

            void main() {
                vec3 dir = normalize(vDir);
                vec3 sunDir = normalize(uSunPosition);
                float sunDot = dot(dir, sunDir);

                // Vertical altitude angle: 0.0 at horizon, 1.0 overhead
                float alt = clamp((dir.y - 0.003) / 0.997, 0.0, 1.0); // Thin horizon veil, not the old 3-degree flat stripe.

                // 3-stop gradient: horizon -> mid (up to Mid-Height Offset) -> zenith
                float tLower = smoothstep(0.0, max(uGradientMidOffset, 0.01), alt);
                float tUpper = smoothstep(uGradientMidOffset, 1.0, alt);
                vec3 lowerSky = mix(uHorizon, uMid, pow(tLower, uGradientPower));
                vec3 gradientSky = mix(lowerSky, uZenith, pow(tUpper, uGradientPower));

                // Simple 2-stop fallback when the gradient curve is disabled
                vec3 twoStopSky = mix(uHorizon, uZenith, pow(clamp(alt * 1.5, 0.0, 1.0), 0.6));
                vec3 baseAtmosphere = mix(twoStopSky, gradientSky, uGradientSkyEnabled);

                // Sun disc and forward atmospheric corona glow (from Wanderlust proceduralSky.js)
                vec3 sunDisc = smoothstep(1.0 - 0.0015 * uSunDiscScale, 1.0 - 0.0003 * uSunDiscScale, sunDot) * uSunColor * 1.5;
                vec3 sunCorona = pow(clamp(sunDot, 0.0, 1.0), 96.0) * uSunColor * 0.35;
                vec3 sunHaze = pow(clamp(sunDot, 0.0, 1.0), 32.0) * uHorizon * 0.04;

                if (uPaintedLook > 0.5 && uDuskFactor > 0.001) {
                    // A broad gold disc sits just above the real ridgeline. Keep the sun's soft halo
                    // outside the disc so its interior stays pale gold instead of blowing out.
                    // Savanna Parallax 3D sunset: a big pale-yellow disc (theme.js sun #fee37a, glow #ffd860) with a wide soft
                    // yellow halo, and a fan of broad soft rays rising from it (godrays.js: the rays are noise over the angle
                    // round the sun, fading out with distance; here done in the sky itself, so it costs no extra pass)
                    // 2nd pass: disc half the first size (about 2.7 degrees radius), yellow glow only a disc-sized area round it
                    // (the first halo burnt the whole sky lemon yellow), the sky itself stays saturated orange to red
                    // owner 2026-11-22 "bring the sun": a little bigger again (was 0.31, about 2.7 degrees radius; now about 3.3)
                    float scale = uSunDiscScale / 1.8 * 0.46;
                    float disc = smoothstep(1.0 - 0.0036 * scale, 1.0 - 0.0034 * scale, sunDot);
                    float sd = clamp(sunDot, 0.0, 1.0);
                    vec3 corona = pow(sd, 260.0) * vec3(0.34, 0.17, 0.03) + pow(sd, 45.0) * vec3(0.075, 0.032, 0.005);
                    vec3 haze = vec3(0.0);
                    vec3 fan = vec3(0.0);
                    if (sunDot > 0.05) {
                        vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir) + vec3(1e-5, 0.0, 0.0));
                        vec3 ut = cross(sunDir, rt);
                        vec2 q = vec2(dot(dir, rt), dot(dir, ut));
                        float rr = length(q), ang = atan(q.y, q.x + 1e-5);
                        float sn = vn(vec2(ang * 3.4 + 2.0, uTime * 0.02)) * 0.6 + vn(vec2(ang * 8.0 + 11.0, uTime * 0.03 + 5.0)) * 0.4;
                        float strands = 0.25 + 0.95 * smoothstep(0.30, 0.78, sn);
                        float reach = pow(clamp(1.0 - rr / 1.3, 0.0, 1.0), 1.5) * smoothstep(0.04, 0.22, rr) * smoothstep(0.0, 0.05, dir.y);
                        fan = vec3(1.0, 0.52, 0.13) * strands * reach * 0.20;
                    }
                    baseAtmosphere = mix(baseAtmosphere, mix(baseAtmosphere + corona + haze + fan, vec3(1.15, 1.0, 0.56), disc), uDuskFactor);
                    sunDisc *= 1.0 - uDuskFactor;
                    sunCorona *= 1.0 - uDuskFactor;
                    sunHaze *= 1.0 - uDuskFactor;
                }

                // Horizon warm rim glow
                float horizonBand = exp(-max(dir.y, 0.0) / max(uGradientMidOffset, 0.01)) * smoothstep(-0.003, 0.003, dir.y);
                // Strong only on the sun's side of the horizon; the old all-round glow burnt a ring of light (2026-10-13).
                float sunSide = dot(normalize(dir.xz + 1e-5), normalize(sunDir.xz + 1e-5)) * 0.5 + 0.5;
                horizonBand *= mix(0.15, 1.0, sunSide * sunSide);
                vec3 duskGlow = horizonBand * uHorizon * uHorizonGlow * mix(1.0, 1.8, uDuskFactor);

                // Composite atmospheric sky
                vec3 sky = baseAtmosphere + sunCorona + sunHaze + sunDisc + duskGlow;

                // NIGHT SKY (Wanderlust-II): the whole block sits behind a uniform branch, so day and dusk never run it.
                if (uNightFactor > 0.001) {
                    vec3 bandAxis=normalize(vec3(0.45,0.62,-0.64));
                    vec3 t1=normalize(cross(bandAxis,vec3(0.0,1.0,0.0))),t2=cross(bandAxis,t1);
                    float across=dot(dir,bandAxis);
                    vec2 inPlane=vec2(dot(dir,t1),dot(dir,t2));
                    float a2=across*across;
                    float bandCore=exp(-28.0*a2),bandWide=exp(-4.5*a2);
                    float large=fbm3(inPlane*2.1),fila=fbm3(inPlane*7.5+across*5.0),fine=fbm3(inPlane*18.0+across*9.0);
                    float glow=bandWide*(large*1.1+0.40)+bandCore*(fila*1.2+0.60);
                    float dust=fbm3(inPlane*3.4+vec2(31.7,11.3));
                    glow*=1.0-smoothstep(0.40,0.66,dust)*bandCore*uMilkyDust*0.8;
                    glow*=fine*0.55+0.72;
                    vec3 coreDir=normalize(vec3(0.78,0.30,0.55));
                    float coreProx=pow(clamp(dot(dir,coreDir),0.0,1.0),6.0);
                    vec3 milkyCol=mix(uMilkyArmColor,uMilkyCoreColor,clamp(coreProx*1.3,0.0,1.0));
                    float hFade=smoothstep(-0.02,0.30,dir.y);
                    vec3 milky=(glow+coreProx*bandWide*2.6)*hFade*uMilkyWay*milkyCol;
                    float boost=1.0+bandWide*2.5*uMilkyWay;
                    float stars=(starLayer(dir,clamp(uStarDensity*boost,0.0,0.6),uStarTwinkle,140.0)+starLayer(dir,clamp(uStarDensity*0.7*boost,0.0,0.6),uStarTwinkle*0.6,340.0)*0.45)*hFade*uStarBrightness;
                    vec3 starTint=mix(vec3(0.86,0.91,1.0),milkyCol*1.6+0.55,bandWide*0.5);

                    // Savanna 2 (uWanderlustNight = 1): the Savanna Parallax 3D night, the palette's own royal blue gradient (lighter
                    // and more violet at the horizon) with small white stars, no Milky Way. Other terrains keep the dark night.
                    vec3 nightBase = mix(mix(uNightColor, baseAtmosphere, uPaintedLook * 0.70), baseAtmosphere, uWanderlustNight);
                    sky = mix(sky, nightBase*uNightSkyLift + starTint*stars + milky * (1.0 - uWanderlustNight), uNightFactor);
                }

                // PROCEDURAL DOME CLOUDS (our own, 2026-11-13): a flat cloud layer high overhead, seen in perspective,
                // so clouds shrink toward the horizon. Shapes from the tiling noise picture: big round heaps whose edges
                // are eaten by smaller billows. Lit side faces the sun, blue shade away from it, bright rim near the sun,
                // warm at dusk, and the far ones melt into the horizon haze. Alpha = open sky for the god-ray mask.
                float clearSky = 1.0;
                if (uEnableProceduralClouds > 0.01 && dir.y > 0.0) {
                    vec2 wind = vec2(uTime * uCloudSpeed * 0.9, uTime * uCloudSpeed * 0.35);
                    vec2 uv = dir.xz / (dir.y + 0.035) * 1.6 + wind;
                    vec2 toSun = normalize(sunDir.xz + 1e-5);
                    float lo = 0.56 - uCloudCoverage * 0.36;
                    float d = domeDensity(uv);
                    float cloud = smoothstep(lo, lo + max(uCloudEdge, 0.02), d);
                    if (cloud > 0.002) {
                        float thick = smoothstep(lo, lo + 0.22, d);                                // 0 thin edge .. 1 deep inside
                        float sunward = domeDensity(uv + toSun * 0.18) - d;                         // more cloud toward the sun = shaded
                        float light = clamp(0.62 - sunward * 3.2 - thick * 0.35, 0.0, 1.0);
                        light = mix(light, 1.0, smoothstep(0.75, 0.0, dir.y) * 0.25);             // far clouds: flatter, lighter
                        float sun01 = clamp(sunDot, 0.0, 1.0);
                        vec3 litCol = mix(uCloudColor, uSunColor * 1.15 + 0.08, uDuskFactor * 0.55);
                        vec3 shadeCol = mix(mix(uCloudShadowColor, mix(vec3(0.60, 0.68, 0.84), vec3(0.58, 0.52, 0.74), uDuskFactor), 0.45 + uDuskFactor * 0.3), uZenith, 0.18);
                        vec3 col = mix(shadeCol, litCol, smoothstep(0.08, 0.92, light));
                        col += uSunColor * pow(sun01, 10.0) * (1.0 - thick) * 0.9;                   // silver rim round the sun
                        col = mix(col, uHorizon, (1.0 - smoothstep(0.02, 0.32, dir.y)) * 0.55);     // horizon haze
                        col = mix(col, vec3(0.04, 0.05, 0.10), uNightFactor * 0.85);
                        float a = cloud * smoothstep(0.012, 0.10, dir.y) * uCloudOpacity * uEnableProceduralClouds;
                        sky = mix(sky, col, a);
                        clearSky = 1.0 - clamp(a, 0.0, 1.0);
                    }
                }

                gl_FragColor = vec4(sky, clearSky);
                #include <colorspace_fragment>
            }`,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
    });

    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(25000, 32, 16), skyMaterial);
    // Drawn after every solid thing (and before see-through ones): the costly sky shader then runs only on
    // the sky you can see, not on the whole screen (1080p: 1.15 -> 0.15 ms flying low). Same picture.
    skyDome.renderOrder = 1e6;
    skyDome.frustumCulled = false;
    scene.add(skyDome);

    const _skyCol = new THREE.Color();
    const _scratchSkyPos = new THREE.Vector3();
    const _scratchSunDir = new THREE.Vector3();
    const _scratchCloudCol = new THREE.Color();
    const _scratchCloudShadowCol = new THREE.Color();

    function updateSky(dt, timePhase, dirLight, playerGrp, camera) {
        const target = envConfigs[timePhase];
        skyDome.position.copy(camera.getWorldPosition(_scratchSkyPos));
        skyUniforms.uZenith.value.lerp(_skyCol.set(target.bg), dt * 2);
        skyUniforms.uMid.value.lerp(_skyCol.set(target.skyMid), dt * 2);
        skyUniforms.uHorizon.value.lerp(_skyCol.set(target.skyHorizon), dt * 2);
        skyUniforms.uHorizonGlow.value += (target.horizonGlow - skyUniforms.uHorizonGlow.value) * dt * 2;

        skyUniforms.uTime.value += dt;
        if (dirLight && playerGrp) {
            _scratchSunDir.copy(dirLight.position).sub(playerGrp.position).normalize();
            skyUniforms.uSunPosition.value.copy(_scratchSunDir);
            skyUniforms.uSunColor.value.copy(dirLight.color);
        }
        const targetDusk = (timePhase === 1) ? 1.0 : 0.0;
        skyUniforms.uDuskFactor.value += (targetDusk - skyUniforms.uDuskFactor.value) * dt * 2.0;
        if (skyUniforms.uPaintedLook.value > 0.5) {
            const dusk = skyUniforms.uDuskFactor.value > 0.001 ? skyUniforms.uDuskFactor.value : 0;
            skyUniforms.uGradientMidOffset.value = params.gradientMidOffset + dusk * 0.19;
            skyUniforms.uGradientPower.value = params.gradientPower - dusk * 0.18;
        }
        const targetNight = (timePhase === 2) ? 1.0 : 0.0;
        skyUniforms.uNightFactor.value += (targetNight - skyUniforms.uNightFactor.value) * dt * 2.0;
        if (target.cloudCol) {
            skyUniforms.uCloudColor.value.lerp(_scratchCloudCol.set(target.cloudCol), dt * 2.0);
        }
        if (target.skyMid) {
            skyUniforms.uCloudShadowColor.value.lerp(_scratchCloudShadowCol.set(target.skyMid), dt * 2.0);
        }
    }

    return {
        envConfigs,
        skyUniforms,
        skyMaterial,
        skyDome,
        updateSky
    };
}
