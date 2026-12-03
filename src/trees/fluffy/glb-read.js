// glb-read.js - reads one mesh out of a .glb file (no Three.js, so it also runs from the command line).
// Returns plain arrays: position, normal, uv, uv1 (second picture position) and index.

const TYPES = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readGlbMesh(arrayBuffer, nodeName) {
    const view = new DataView(arrayBuffer);
    const jsonLength = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(arrayBuffer, 20, jsonLength)));
    const binStart = 20 + jsonLength + 8;
    const read = (i) => {
        const a = json.accessors[i], bv = json.bufferViews[a.bufferView], Type = TYPES[a.componentType];
        const n = a.count * SIZES[a.type], start = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
        return new Type(arrayBuffer.slice(start, start + n * Type.BYTES_PER_ELEMENT));
    };
    const node = json.nodes.find(n => n.name === nodeName && n.mesh !== undefined);
    if (!node) throw new Error('No mesh called ' + nodeName + ' in the model file');
    const p = json.meshes[node.mesh].primitives[0], at = p.attributes;
    return { position: read(at.POSITION), normal: read(at.NORMAL), uv: read(at.TEXCOORD_0), uv1: read(at.TEXCOORD_1), index: read(p.indices) };
}
