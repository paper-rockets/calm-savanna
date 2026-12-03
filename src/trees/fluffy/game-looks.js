// Adapted from village_generator_v3/js/toon.js and work/pack-trees/viewer-looks.js.
// The same four-sample ramps and depth outline; no source game modules or network services.
import * as THREE from 'three';

export const gameRamp = new THREE.DataTexture(new Uint8Array(16), 4, 1, THREE.RGBAFormat);
gameRamp.generateMipmaps = false;
// ramp = which picture to fill (default: the shared one). The style compare view gives each style its own.
export function updateGameRamp(style, ramp = gameRamp) {
    const painted = style === 5;
    const steps = painted ? [0.66, 0.79, 0.91, 1] : style === 6 ? [0.7, 0.7, 1, 1] : [0.63, 0.63, 0.84, 1];
    steps.forEach((v, i) => { ramp.image.data.fill(Math.round(v * 255), i * 4, i * 4 + 3); ramp.image.data[i * 4 + 3] = 255; });
    ramp.minFilter = ramp.magFilter = painted ? THREE.LinearFilter : THREE.NearestFilter;
    ramp.needsUpdate = true;
}
export function makeGameRamp(style) {
    const ramp = new THREE.DataTexture(new Uint8Array(16), 4, 1, THREE.RGBAFormat);
    ramp.generateMipmaps = false;
    updateGameRamp(style, ramp);
    return ramp;
}
updateGameRamp(4);

export const GAME_LIGHT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
    'vec3 irradiance = dotNL * directLight.color;',
    `if (uStyle > 3.5) dotNL = texture2D(uGameRamp, vec2(dot(geometryNormal, directLight.direction) * 0.5 + 0.5, 0.5)).r;
     vec3 irradiance = dotNL * directLight.color;`
);

export function createLookRenderer() {
    let target = null;
    const post = new THREE.ShaderMaterial({
        uniforms: { tColor: { value: null }, tDepth: { value: null }, uPixel: { value: new THREE.Vector2() }, uNear: { value: .1 }, uFar: { value: 1000 } },
        vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `#include <packing>
            uniform sampler2D tColor,tDepth; uniform vec2 uPixel; uniform float uNear,uFar; varying vec2 vUv;
            float dist(vec2 uv){return -perspectiveDepthToViewZ(texture2D(tDepth,uv).x,uNear,uFar);}
            void main(){
                vec4 c=texture2D(tColor,vUv);float d=dist(vUv);vec2 o=uPixel;
                float lap=(dist(vUv+vec2(o.x,0.))+dist(vUv-vec2(o.x,0.))+dist(vUv+vec2(0.,o.y))+dist(vUv-vec2(0.,o.y))-4.*d)/max(d,1.);
                float edge=smoothstep(.04,.12,lap)*(1.-smoothstep(220.,700.,d));
                gl_FragColor=vec4(mix(c.rgb,vec3(.012,.008,.006),edge*.85),c.a);
                #include <colorspace_fragment>
            }`,
        depthTest: false, depthWrite: false, toneMapped: false
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post), scene = new THREE.Scene(); scene.add(quad);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const size = new THREE.Vector2();
    return {
        render(renderer, world, view, style) {
            if (style !== 6) { renderer.render(world, view); return; }
            renderer.getDrawingBufferSize(size);
            if (!target || target.width !== size.x || target.height !== size.y) {
                target?.dispose();
                target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y) });
            }
            renderer.setRenderTarget(target); renderer.render(world, view); renderer.setRenderTarget(null);
            post.uniforms.tColor.value = target.texture; post.uniforms.tDepth.value = target.depthTexture;
            post.uniforms.uPixel.value.set(1 / size.x, 1 / size.y); post.uniforms.uNear.value = view.near; post.uniforms.uFar.value = view.far;
            renderer.render(scene, camera);
        }
    };
}
