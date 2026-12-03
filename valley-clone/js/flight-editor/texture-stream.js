import * as THREE from 'three';

// Sends a big picture (2k-8k) to the graphics card in strips, a few per frame, instead of all at once
// (one 8k upload = ~0.8-3.5 s freeze). The smaller blur levels (mipmaps) are shrunk by the browser in the
// background (createImageBitmap resize) and sent in strips too, so no generateMipmap stall either.
// When done, three.js is told the picture is already on the card and simply uses it.
// Works for plain RGBA ImageBitmap pictures (what GLTFLoader gives in Chrome/Edge/Firefox/Safari 17+);
// anything else is left for three.js to upload the normal way.

const PIXELS_PER_FRAME = 1 << 20;   // ~4 MB per frame
const WRAP = { [THREE.RepeatWrapping]: 0x2901, [THREE.ClampToEdgeWrapping]: 0x812F, [THREE.MirroredRepeatWrapping]: 0x8370 };
const nextFrame = () => new Promise(r => requestAnimationFrame(r));

export function canStream(tex) {
    const img = tex && tex.image;
    return !!img && typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap &&
        tex.format === THREE.RGBAFormat && tex.type === THREE.UnsignedByteType && !tex.flipY &&
        tex.isRenderTargetTexture !== true && !tex.isCompressedTexture;
}

export async function streamTexture(renderer, tex) {
    if (!canStream(tex)) return false;
    const gl = renderer.getContext();
    const img = tex.image, w = img.width, h = img.height;
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    const srgb = THREE.ColorManagement.getTransfer(tex.colorSpace) === THREE.SRGBTransfer;
    const glTex = gl.createTexture();
    const bind = () => renderer.state.bindTexture(gl.TEXTURE_2D, glTex);
    bind();
    gl.texStorage2D(gl.TEXTURE_2D, levels, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h);
    for (let lv = 0; lv < levels; lv++) {
        const lw = Math.max(1, w >> lv), lh = Math.max(1, h >> lv);
        const src = lv === 0 ? img : await createImageBitmap(img, { resizeWidth: lw, resizeHeight: lh, resizeQuality: 'high', premultiplyAlpha: 'none' });
        const rows = Math.max(1, Math.floor(PIXELS_PER_FRAME / lw));
        for (let y = 0; y < lh; y += rows) {
            const sh = Math.min(rows, lh - y);
            const strip = (y === 0 && sh === lh) ? src : await createImageBitmap(src, 0, y, lw, sh, { premultiplyAlpha: 'none' });
            await nextFrame();
            bind();
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
            gl.texSubImage2D(gl.TEXTURE_2D, lv, 0, y, lw, sh, gl.RGBA, gl.UNSIGNED_BYTE, strip);
            if (strip !== src) strip.close();
        }
        if (src !== img) src.close();
    }
    bind();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, WRAP[tex.wrapS] ?? gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, WRAP[tex.wrapT] ?? gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, tex.magFilter === THREE.NearestFilter ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso && tex.anisotropy > 1) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(tex.anisotropy, renderer.capabilities.getMaxAnisotropy()));
    // hand it to three.js: same version = "already uploaded", so it just binds this texture
    const props = renderer.properties.get(tex);
    props.__webglTexture = glTex;
    props.__version = tex.version;
    return true;
}

// all big pictures of a loaded model, one after another
export async function streamModelTextures(renderer, root, minSide = 2048) {
    const done = new Set();
    const list = [];
    root.traverse(o => {
        if (!o.isMesh) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (!m) continue;
            for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
                const t = m[k];
                if (t && !done.has(t) && t.image && Math.max(t.image.width, t.image.height) >= minSide) { done.add(t); list.push(t); }
            }
        }
    });
    for (const t of list) {
        // only colour pictures are sRGB; data maps keep their own colour space (handled by streamTexture)
        await streamTexture(renderer, t);
    }
    return list.length;
}
