# Turns a heavy realistic tree GLB into a light, flat-coloured painted GLB (run inside Blender, headless):
#   blender -b -P toon_tree.py -- in.glb out.glb height_m target_tris voxel_fraction [preview.png]
# Steps: join, read texture colours into vertex colours, voxel remesh (clean sculpted shell), decimate,
# copy colours back, posterize to a few flat tones, export with vertex colours only (no textures).
import bpy, bmesh, sys, math, colorsys
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, H, TRIS, VF = argv[0], argv[1], float(argv[2]), int(argv[3]), float(argv[4])
prev = argv[5] if len(argv) > 5 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects:
    o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
ob = bpy.context.active_object
ob.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data

# the glTF importer is Y-up converted to Blender Z-up already; height on Z, feet at z = 0, centred
vs = np.empty(len(me.vertices) * 3, dtype=np.float32)
me.vertices.foreach_get('co', vs)
vs = vs.reshape(-1, 3)
mn, mx = vs.min(0), vs.max(0)
s = H / max(1e-6, (mx[2] - mn[2]))
vs[:, 0] = (vs[:, 0] - (mn[0] + mx[0]) / 2) * s
vs[:, 1] = (vs[:, 1] - (mn[1] + mx[1]) / 2) * s
vs[:, 2] = (vs[:, 2] - mn[2]) * s
me.vertices.foreach_set('co', vs.ravel())
me.update()
print('source tris', len(me.polygons), 'verts', len(me.vertices), 'raw height', mx[2] - mn[2])


def mat_info(mat):
    img, col = None, (0.5, 0.5, 0.5, 1)
    if mat and mat.use_nodes:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf:
            col = tuple(bsdf.inputs['Base Color'].default_value)
            lk = bsdf.inputs['Base Color'].links
            if lk and lk[0].from_node.type == 'TEX_IMAGE':
                img = lk[0].from_node.image
    return img, col


infos = [mat_info(m) for m in me.materials] or [(None, (0.5, 0.5, 0.5, 1))]
pix = {}
for img, _ in infos:
    if img and img.name not in pix:
        a = np.empty(len(img.pixels), dtype=np.float32)
        img.pixels.foreach_get(a)
        pix[img.name] = (a.reshape(img.size[1], img.size[0], img.channels), img.size[0], img.size[1])

loops = len(me.loops)
poly_mat = np.empty(len(me.polygons), dtype=np.int32)
me.polygons.foreach_get('material_index', poly_mat)
loop_vert = np.empty(loops, dtype=np.int32)
me.loops.foreach_get('vertex_index', loop_vert)
lp = np.empty(loops, dtype=np.int32)
for p in me.polygons:
    lp[p.loop_start:p.loop_start + p.loop_total] = p.index
uvl = me.uv_layers.active
uv = np.empty(loops * 2, dtype=np.float32)
uvl.data.foreach_get('uv', uv)
uv = uv.reshape(-1, 2)
lcol = np.zeros((loops, 4), dtype=np.float32)
for mi, (img, col) in enumerate(infos):
    sel = poly_mat[lp] == mi
    if not sel.any():
        continue
    if img is None:
        lcol[sel] = col
    else:
        a, w, h = pix[img.name]
        x = (np.mod(uv[sel, 0], 1.0) * (w - 1)).astype(int)
        y = (np.mod(uv[sel, 1], 1.0) * (h - 1)).astype(int)
        px = a[y, x]
        lcol[sel, :3] = px[:, :3] * np.array(col[:3])
        lcol[sel, 3] = 1
vcol = np.zeros((len(me.vertices), 4), dtype=np.float32)
cnt = np.zeros(len(me.vertices), dtype=np.float32)
np.add.at(vcol, loop_vert, lcol)
np.add.at(cnt, loop_vert, 1)
vcol /= np.maximum(cnt, 1)[:, None]
for a in list(me.color_attributes):
    me.color_attributes.remove(a)
ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
ca.data.foreach_set('color', vcol.ravel())

src_ob = ob
src_ob.name = 'src'
work = src_ob.copy()
work.data = src_ob.data.copy()
work.name = 'work'
bpy.context.collection.objects.link(work)
bpy.context.view_layer.objects.active = work
for o in bpy.context.scene.objects:
    o.select_set(o == work)

rm = work.modifiers.new('rm', 'REMESH')
rm.mode = 'VOXEL'
rm.voxel_size = max(0.02, H * VF)
bpy.ops.object.modifier_apply(modifier='rm')
print('after remesh', len(work.data.polygons))
bm = bmesh.new()
bm.from_mesh(work.data)
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(work.data)
bm.free()
n = len(work.data.polygons)
if n > TRIS:
    dm = work.modifiers.new('dm', 'DECIMATE')
    dm.ratio = TRIS / n
    bpy.ops.object.modifier_apply(modifier='dm')
print('after decimate', len(work.data.polygons))

for a in list(work.data.color_attributes):
    work.data.color_attributes.remove(a)
work.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
dt = work.modifiers.new('dt', 'DATA_TRANSFER')
dt.object = src_ob
dt.use_vert_data = True
dt.data_types_verts = {'COLOR_VERTEX'}
dt.vert_mapping = 'NEAREST'
try:
    dt.layers_vcol_vert_select_src = 'ALL'
    dt.layers_vcol_vert_select_dst = 'NAME'
except Exception as e:
    print('dt layers', e)
bpy.ops.object.modifier_apply(modifier='dt')

wm = work.data
cc = wm.color_attributes[0]
arr = np.empty(len(wm.vertices) * 4, dtype=np.float32)
cc.data.foreach_get('color', arr)
arr = arr.reshape(-1, 4)
out = arr.copy()
for i in range(len(arr)):
    r, g, b = [min(1.0, max(0.0, float(c))) ** 0.45 for c in arr[i, :3]]
    h_, l_, s_ = colorsys.rgb_to_hls(r, g, b)
    l_ = math.floor(l_ * 5 + 0.5) / 5
    s_ = min(1.0, s_ * 1.25 + 0.05)
    rr, gg, bb = colorsys.hls_to_rgb(h_, l_, s_)
    out[i, :3] = (rr ** 2.2, gg ** 2.2, bb ** 2.2)
    out[i, 3] = 1
cc.data.foreach_set('color', out.ravel())
wm.materials.clear()
mat = bpy.data.materials.new('painted')
mat.use_nodes = True
wm.materials.append(mat)
for p in wm.polygons:
    p.use_smooth = False
bpy.data.objects.remove(src_ob)
for o in bpy.context.scene.objects:
    o.select_set(o == work)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_vertex_color='ACTIVE',
                          export_active_vertex_color_when_no_material=True, export_yup=True, export_image_format='NONE')
print('EXPORTED', dst, 'tris', len(wm.polygons), 'verts', len(wm.vertices))

if prev:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'VERTEX'
    cam = bpy.data.cameras.new('c')
    co = bpy.data.objects.new('c', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    co.location = (H * 1.9, -H * 1.9, H * 0.7)
    d = Vector((0, 0, H * 0.45)) - co.location
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x = 640
    sc.render.resolution_y = 480
    sc.render.filepath = prev
    sc.world = bpy.data.worlds.new('w')
    sc.world.color = (0.35, 0.65, 0.95)
    bpy.ops.render.render(write_still=True)
