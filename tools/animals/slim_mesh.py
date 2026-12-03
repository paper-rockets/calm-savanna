# Cuts the triangles of a rigged animal (Blender Decimate, which keeps the skin weights) and writes it back with all its moves.
# Run headless: blender -b --python slim_mesh.py -- <in.glb> <out.glb> <triangles wanted>
import bpy, sys
src, dst, want = sys.argv[sys.argv.index('--') + 1:][:3]
want = int(want)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
total = sum(tris(o) for o in meshes)
ratio = min(1.0, want / total)
print('triangles before', total, 'ratio', round(ratio, 3))
for o in meshes:
    if o.data.shape_keys: print('  note: shape keys on', o.name, '(decimate keeps them only if collapse can)')
    m = o.modifiers.new('slim', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = ratio
    m.use_collapse_triangulate = True
    # the armature modifier has to stay below (after) decimate
    bpy.context.view_layer.objects.active = o
    while o.modifiers.find('slim') > 0: bpy.ops.object.modifier_move_up(modifier='slim')
    bpy.ops.object.modifier_apply(modifier='slim')
print('triangles after', sum(tris(o) for o in meshes))
# every action back as its own NLA track, so each move is written as its own clip
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
ad = arm.animation_data or arm.animation_data_create()
acts = [a for a in bpy.data.actions]
ad.action = None
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for act in acts:
    tr = ad.nla_tracks.new(); tr.name = act.name
    st = tr.strips.new(act.name, int(act.frame_range[0]), act); st.name = act.name
    try:
        if hasattr(st, 'action_slot') and len(act.slots): st.action_slot = act.slots[0]
    except Exception as e: print('slot note', e)
print('clips', [a.name for a in acts])
bpy.ops.object.select_all(action='SELECT')
kw = dict(filepath=dst, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True, export_yup=True)
for extra in (dict(export_image_format='WEBP'), dict()):
    try:
        bpy.ops.export_scene.gltf(**kw, **extra); print('WROTE', dst, extra); break
    except Exception as e: print('export retry:', str(e)[:160])
