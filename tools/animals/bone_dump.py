# Prints each file's skeleton: bone, parent, and where the bone starts in the animal's own box
# (x = left/right, y = front/back, z = up, each 0..1), so two animals' bones can be matched by place.
import bpy, sys
from mathutils import Vector

for path in sys.argv[sys.argv.index('--') + 1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    pts = [arm.matrix_world @ b.head_local for b in arm.data.bones] + [arm.matrix_world @ b.tail_local for b in arm.data.bones]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    sz = hi - lo
    print('SKEL', path.replace('\\', '/').split('/')[-1], 'bones', len(arm.data.bones), 'box', [round(v, 2) for v in sz], 'object rot', [round(v, 2) for v in arm.matrix_world.to_euler()], 'scale', [round(v, 3) for v in arm.matrix_world.to_scale()])
    def walk(b, d):
        h = arm.matrix_world @ b.head_local; t = arm.matrix_world @ b.tail_local
        n = lambda p: '%.2f,%.2f,%.2f' % ((p.x - lo.x) / (sz.x or 1), (p.y - lo.y) / (sz.y or 1), (p.z - lo.z) / (sz.z or 1))
        print('B %s%s | %s -> %s' % ('  ' * d, b.name, n(h), n(t)))
        for c in b.children: walk(c, d + 1)
    for b in arm.data.bones:
        if b.parent is None: walk(b, 0)
