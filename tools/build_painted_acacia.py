import struct, json, math
import numpy as np

# 1. Load source acaciatree.glb
src_path = r'C:\Users\macie\Downloads\acaciatree.glb'
with open(src_path, 'rb') as f:
    f.seek(12)
    chunk_len, _ = struct.unpack('<II', f.read(8))
    gltf = json.loads(f.read(chunk_len).decode('utf-8'))
    bin_len, _ = struct.unpack('<II', f.read(8))
    bin_data = f.read(bin_len)

def get_buffer(acc_idx):
    acc = gltf['accessors'][acc_idx]
    bv = gltf['bufferViews'][acc['bufferView']]
    offset = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    count = acc['count']
    type_map = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    comp_map = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
    shape = (count, type_map[acc['type']]) if type_map[acc['type']] > 1 else (count,)
    return np.frombuffer(bin_data, dtype=comp_map[acc['componentType']], count=count*type_map[acc['type']], offset=offset).reshape(shape)

# Combined matrix from nodes 0, 1, 3
m0 = np.array(gltf['nodes'][0]['matrix']).reshape(4, 4).T
m1 = np.array(gltf['nodes'][1]['matrix']).reshape(4, 4).T
m3 = np.array(gltf['nodes'][3]['matrix']).reshape(4, 4).T
M = m0 @ m1 @ m3

# Extract trunk mesh (mesh 1)
trunk_pos_raw = get_buffer(gltf['meshes'][1]['primitives'][0]['attributes']['POSITION'])
trunk_idx = get_buffer(gltf['meshes'][1]['primitives'][0]['indices'])
h1 = np.hstack([trunk_pos_raw, np.ones((len(trunk_pos_raw), 1))])
trunk_pos = (h1 @ M.T)[:, :3]

# Extract leaf positions (mesh 0)
leaf_pos_raw = get_buffer(gltf['meshes'][0]['primitives'][0]['attributes']['POSITION'])
h0 = np.hstack([leaf_pos_raw, np.ones((len(leaf_pos_raw), 1))])
leaf_pos = (h0 @ M.T)[:, :3]

# Desired height: 8.5m (canopy top at 8.5m, trunk base at 0)
raw_top_y = leaf_pos[:, 1].max()
scale_factor = 8.5 / raw_top_y
trunk_pos *= scale_factor
leaf_pos *= scale_factor

print(f"Scaled tree: height={leaf_pos[:, 1].max():.2f}m, trunk top={trunk_pos[:, 1].max():.2f}m")

# Trunk normals
def compute_normals(pos, idx):
    nor = np.zeros_like(pos)
    tri_normals = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]])
    for i in range(3):
        np.add.at(nor, idx[:, i], tri_normals)
    lengths = np.linalg.norm(nor, axis=1, keepdims=True)
    nor /= np.maximum(lengths, 1e-6)
    return nor

trunk_idx_tri = trunk_idx.reshape(-1, 3)
trunk_nor = compute_normals(trunk_pos, trunk_idx_tri)

# Trunk colors: forked red-brown trunk, darker underneath canopy
# Light direction from top-left (0.3, 0.8, 0.4)
light_dir = np.array([0.3, 0.8, 0.4])
light_dir /= np.linalg.norm(light_dir)

trunk_dot = np.clip(np.dot(trunk_nor, light_dir), -1, 1)
# Shading factor 0 to 1
trunk_shade = 0.5 + 0.5 * trunk_dot
# Also darken when y > 4.5m (underneath the canopy!)
under_canopy = np.clip((trunk_pos[:, 1] - 3.5) / 3.5, 0, 1)
trunk_shade *= (1.0 - 0.45 * under_canopy)

# Quantize / posterize to 4 toon bands
trunk_shade = np.floor(trunk_shade * 4 + 0.5) / 4.0

# Red-brown base palette (linear RGB):
# Lit: [0.35, 0.18, 0.10]
# Shadow: [0.12, 0.05, 0.02]
c_lit = np.array([0.38, 0.20, 0.11])
c_shd = np.array([0.10, 0.045, 0.02])

trunk_col = c_shd[None, :] + (c_lit - c_shd)[None, :] * trunk_shade[:, None]

# 2. Cluster leaves into K clumps
K = 8
np.random.seed(42)
centers = leaf_pos[np.random.choice(len(leaf_pos), K, replace=False)]

for _ in range(25):
    dists = np.linalg.norm(leaf_pos[:, None, :] - centers[None, :, :], axis=2)
    labels = np.argmin(dists, axis=1)
    new_centers = np.array([leaf_pos[labels == k].mean(axis=0) if (labels == k).sum() > 0 else centers[k] for k in range(K)])
    if np.allclose(centers, new_centers, atol=1e-3):
        break
    centers = new_centers

# Build an icosphere template
def make_icosphere(subdivisions=2):
    t = (1.0 + math.sqrt(5.0)) / 2.0
    verts = [
        [-1,  t,  0], [ 1,  t,  0], [-1, -t,  0], [ 1, -t,  0],
        [ 0, -1,  t], [ 0,  1,  t], [ 0, -1, -t], [ 0,  1, -t],
        [ t,  0, -1], [ t,  0,  1], [-t,  0, -1], [-t,  0,  1]
    ]
    verts = [v / np.linalg.norm(v) for v in np.array(verts, dtype=np.float32)]
    tris = [
        [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
        [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
        [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ]
    mid_cache = {}
    def get_mid(p1, p2):
        key = tuple(sorted([p1, p2]))
        if key in mid_cache:
            return mid_cache[key]
        m = (verts[p1] + verts[p2]) * 0.5
        m /= np.linalg.norm(m)
        idx = len(verts)
        verts.append(m)
        mid_cache[key] = idx
        return idx

    for _ in range(subdivisions):
        new_tris = []
        for tri in tris:
            a = get_mid(tri[0], tri[1])
            b = get_mid(tri[1], tri[2])
            c = get_mid(tri[2], tri[0])
            new_tris.extend([
                [tri[0], a, c],
                [tri[1], b, a],
                [tri[2], c, b],
                [a, b, c]
            ])
        tris = new_tris

    return np.array(verts, dtype=np.float32), np.array(tris, dtype=np.uint32)

ico_verts, ico_tris = make_icosphere(2) # 162 vertices, 320 triangles
print(f"Icosphere: {len(ico_verts)} verts, {len(ico_tris)} tris")

# Generate clumps
clump_pos_list = []
clump_nor_list = []
clump_col_list = []
clump_idx_list = []
vertex_offset = len(trunk_pos)

tree_center_y = leaf_pos[:, 1].mean()

for k in range(K):
    pts = leaf_pos[labels == k]
    if len(pts) < 100:
        continue
    c = centers[k]
    # Radii in X, Y, Z: flattened in Y
    rx = np.percentile(np.abs(pts[:, 0] - c[0]), 92) * 1.15
    ry = np.percentile(np.abs(pts[:, 1] - c[1]), 92) * 0.95
    rz = np.percentile(np.abs(pts[:, 2] - c[2]), 92) * 1.15

    # Scale vertices to make flat umbrella clump
    v = ico_verts.copy()
    # Flatten underneath: if y < 0, compress y more to make a flat bottom!
    bottom_mask = v[:, 1] < 0
    v[bottom_mask, 1] *= 0.55
    # Dome top: slightly swell upper dome
    top_mask = v[:, 1] >= 0
    v[top_mask, 1] *= 1.1

    # Sculpt organic wobbles (perlin-like spherical harmonics)
    phi = np.arctan2(v[:, 2], v[:, 0])
    theta = np.arccos(np.clip(v[:, 1], -1, 1))
    noise = (
        0.10 * np.sin(3 * phi) * np.sin(2 * theta) +
        0.06 * np.cos(5 * phi + k) * np.cos(3 * theta) +
        0.04 * np.sin(7 * phi) * np.cos(5 * theta)
    )
    v *= (1.0 + noise[:, None])

    # Scale to world clump size
    v[:, 0] = v[:, 0] * rx + c[0]
    v[:, 1] = v[:, 1] * ry + c[1]
    v[:, 2] = v[:, 2] * rz + c[2]

    # Normals: blend between local sphere normal and radial crown normal
    # Radial crown normal (from tree crown center) gives beautiful Ghibli soft shading!
    crown_dir = v - np.array([0, tree_center_y * 0.8, 0])
    crown_dir /= np.maximum(np.linalg.norm(crown_dir, axis=1, keepdims=True), 1e-6)

    local_nor = ico_verts.copy()
    local_nor[:, 1] *= 0.7
    local_nor /= np.maximum(np.linalg.norm(local_nor, axis=1, keepdims=True), 1e-6)

    nor = crown_dir * 0.65 + local_nor * 0.35
    nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-6)

    # Shading & Color:
    # Olive-green: lit [0.22, 0.25, 0.035], mid [0.09, 0.11, 0.015], shadow [0.026, 0.035, 0.003]
    dot = np.clip(np.dot(nor, light_dir), -1, 1)
    shade = 0.5 + 0.5 * dot
    # Darker underneath (lower Y of clump and facing down):
    under = np.clip((nor[:, 1] + 0.5) / 1.5, 0, 1)
    shade = shade * 0.65 + under * 0.35

    # Posterize to 4 toon bands
    shade = np.floor(shade * 4 + 0.5) / 4.0

    leaf_lit = np.array([0.22, 0.26, 0.038])   # bright golden-olive
    leaf_mid = np.array([0.095, 0.115, 0.016]) # mid olive-green
    leaf_shd = np.array([0.025, 0.034, 0.003]) # dark olive underneath

    # 3-tone interpolation
    col = np.zeros_like(v)
    for i in range(len(v)):
        s = shade[i]
        if s > 0.5:
            t = (s - 0.5) * 2.0
            col[i] = leaf_mid * (1 - t) + leaf_lit * t
        else:
            t = s * 2.0
            col[i] = leaf_shd * (1 - t) + leaf_mid * t

    clump_pos_list.append(v)
    clump_nor_list.append(nor)
    clump_col_list.append(col)
    clump_idx_list.append(ico_tris + vertex_offset)
    vertex_offset += len(v)

# Combine everything
all_pos = np.vstack([trunk_pos] + clump_pos_list)
all_nor = np.vstack([trunk_nor] + clump_nor_list)
all_col = np.vstack([trunk_col] + clump_col_list)
all_idx = np.vstack([trunk_idx_tri] + clump_idx_list).ravel()

print(f"Total Acacia Model: verts={len(all_pos)}, tris={len(all_idx)//3}")
print(f"Bounds: min={all_pos.min(0).round(2)}, max={all_pos.max(0).round(2)}")

# Export GLB function
def export_glb(pos, nor, col, idx, filepath):
    pos = np.ascontiguousarray(pos, dtype=np.float32)
    nor = np.ascontiguousarray(nor, dtype=np.float32)
    col = np.ascontiguousarray(col, dtype=np.float32)
    idx = np.ascontiguousarray(idx, dtype=np.uint32)

    pos_bytes = pos.tobytes()
    nor_bytes = nor.tobytes()
    col_bytes = col.tobytes()
    idx_bytes = idx.tobytes()

    def pad4(b):
        pad = (4 - len(b) % 4) % 4
        return b + b'\x00' * pad

    bv0 = pad4(pos_bytes)
    bv1 = pad4(nor_bytes)
    bv2 = pad4(col_bytes)
    bv3 = pad4(idx_bytes)

    bin_data = bv0 + bv1 + bv2 + bv3

    gltf = {
        "asset": {"version": "2.0", "generator": "GeminiPaintedAcacia"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": "acacia"}],
        "meshes": [{
            "name": "acacia",
            "primitives": [{
                "attributes": {
                    "POSITION": 0,
                    "NORMAL": 1,
                    "COLOR_0": 2
                },
                "indices": 3
            }]
        }],
        "accessors": [
            {
                "bufferView": 0, "byteOffset": 0, "componentType": 5126,
                "count": len(pos), "type": "VEC3",
                "min": pos.min(axis=0).tolist(), "max": pos.max(axis=0).tolist()
            },
            {
                "bufferView": 1, "byteOffset": 0, "componentType": 5126,
                "count": len(nor), "type": "VEC3",
                "min": nor.min(axis=0).tolist(), "max": nor.max(axis=0).tolist()
            },
            {
                "bufferView": 2, "byteOffset": 0, "componentType": 5126,
                "count": len(col), "type": "VEC3",
                "min": col.min(axis=0).tolist(), "max": col.max(axis=0).tolist()
            },
            {
                "bufferView": 3, "byteOffset": 0, "componentType": 5125,
                "count": len(idx), "type": "SCALAR",
                "min": [int(idx.min())], "max": [int(idx.max())]
            }
        ],
        "bufferViews": [
            {"buffer": 0, "byteOffset": 0, "byteLength": len(pos_bytes)},
            {"buffer": 0, "byteOffset": len(bv0), "byteLength": len(nor_bytes)},
            {"buffer": 0, "byteOffset": len(bv0) + len(bv1), "byteLength": len(col_bytes)},
            {"buffer": 0, "byteOffset": len(bv0) + len(bv1) + len(bv2), "byteLength": len(idx_bytes)}
        ],
        "buffers": [{"byteLength": len(bin_data)}]
    }

    json_bytes = json.dumps(gltf).encode('utf-8')
    json_pad = (4 - len(json_bytes) % 4) % 4
    json_bytes += b' ' * json_pad

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_data)

    with open(filepath, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total_len))
        f.write(struct.pack('<II', len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack('<II', len(bin_data), 0x004E4942))
        f.write(bin_data)

out_dir = 'valley-clone/assets/savanna/painted'
import os
os.makedirs(out_dir, exist_ok=True)
export_glb(all_pos, all_nor, all_col, all_idx, f'{out_dir}/acacia_1.glb')
print(f"Exported {out_dir}/acacia_1.glb")

# Also generate acacia_2 with slight rotation and variance
rot_y = 0.785 # 45 deg
cos_r, sin_r = math.cos(rot_y), math.sin(rot_y)
pos2 = all_pos.copy()
pos2[:, 0] = all_pos[:, 0] * cos_r - all_pos[:, 2] * sin_r
pos2[:, 2] = all_pos[:, 0] * sin_r + all_pos[:, 2] * cos_r
nor2 = all_nor.copy()
nor2[:, 0] = all_nor[:, 0] * cos_r - all_nor[:, 2] * sin_r
nor2[:, 2] = all_nor[:, 0] * sin_r + all_nor[:, 2] * cos_r
export_glb(pos2, nor2, all_col, all_idx, f'{out_dir}/acacia_2.glb')
print(f"Exported {out_dir}/acacia_2.glb")

# Also generate low versions (subdivision 1 icosphere = 42 verts, 80 tris per clump, trunk downsampled)
print("Building low versions...")
ico_verts_lo, ico_tris_lo = make_icosphere(1)
clump_pos_lo, clump_nor_lo, clump_col_lo, clump_idx_lo = [], [], [], []
v_offset_lo = len(trunk_pos)

for k in range(K):
    pts = leaf_pos[labels == k]
    if len(pts) < 100: continue
    c = centers[k]
    rx = np.percentile(np.abs(pts[:, 0] - c[0]), 92) * 1.15
    ry = np.percentile(np.abs(pts[:, 1] - c[1]), 92) * 0.95
    rz = np.percentile(np.abs(pts[:, 2] - c[2]), 92) * 1.15
    v = ico_verts_lo.copy()
    v[v[:, 1] < 0, 1] *= 0.55
    v[v[:, 1] >= 0, 1] *= 1.1
    v[:, 0] = v[:, 0] * rx + c[0]
    v[:, 1] = v[:, 1] * ry + c[1]
    v[:, 2] = v[:, 2] * rz + c[2]
    nor = v - c
    nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-6)
    dot = np.clip(np.dot(nor, light_dir), -1, 1)
    shade = np.floor((0.5 + 0.5 * dot) * 3 + 0.5) / 3.0
    col = leaf_shd[None, :] + (leaf_lit - leaf_shd)[None, :] * shade[:, None]
    clump_pos_lo.append(v)
    clump_nor_lo.append(nor)
    clump_col_lo.append(col)
    clump_idx_lo.append(ico_tris_lo + v_offset_lo)
    v_offset_lo += len(v)

all_pos_lo = np.vstack([trunk_pos] + clump_pos_lo)
all_nor_lo = np.vstack([trunk_nor] + clump_nor_lo)
all_col_lo = np.vstack([trunk_col] + clump_col_lo)
all_idx_lo = np.vstack([trunk_idx_tri] + clump_idx_lo).ravel()

os.makedirs(f'{out_dir}/low', exist_ok=True)
export_glb(all_pos_lo, all_nor_lo, all_col_lo, all_idx_lo, f'{out_dir}/low/acacia_1.glb')
pos2_lo = all_pos_lo.copy()
pos2_lo[:, 0] = all_pos_lo[:, 0] * cos_r - all_pos_lo[:, 2] * sin_r
pos2_lo[:, 2] = all_pos_lo[:, 0] * sin_r + all_pos_lo[:, 2] * cos_r
nor2_lo = all_nor_lo.copy()
nor2_lo[:, 0] = all_nor_lo[:, 0] * cos_r - all_nor_lo[:, 2] * sin_r
nor2_lo[:, 2] = all_nor_lo[:, 0] * sin_r + all_nor_lo[:, 2] * cos_r
export_glb(pos2_lo, nor2_lo, all_col_lo, all_idx_lo, f'{out_dir}/low/acacia_2.glb')
print("All painted acacia GLBs exported!")
