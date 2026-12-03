# For each file: plays its clip and prints, per half second, how much the body travels and how much the limbs move,
# so walking, standing and other parts of one long clip can be told apart.
import bpy, sys
from mathutils import Vector

for path in sys.argv[sys.argv.index('--') + 1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    name = path.replace('\\', '/').split('/')[-1]
    if arm is None or not arm.animation_data or not arm.animation_data.action:
        print('SCAN', name, 'no skeleton clip'); continue
    act = arm.animation_data.action
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    sc = bpy.context.scene; fps = sc.render.fps
    bones = arm.pose.bones
    # body = the bone with the most bones under it that is not the very root
    def under(b): return 1 + sum(under(c) for c in b.children)
    roots = [b for b in bones if b.parent is None]
    body = max(bones, key=lambda b: (under(b) if b.parent is not None else 0))
    size = max(arm.dimensions) or 1.0
    prev, rows, bucket = None, [], int(fps / 2)
    travel = limb = 0.0; start = None; n = 0
    for f in range(f0, f1 + 1):
        sc.frame_set(f)
        pts = [arm.matrix_world @ b.head for b in bones]
        bp = arm.matrix_world @ body.head
        if prev is not None:
            dbody = (bp - prev[1])
            travel += Vector((dbody.x, dbody.y, 0)).length
            limb += sum(((p - q) - dbody).length for p, q in zip(pts, prev[0])) / len(pts)
            n += 1
        if start is None: start = bp.copy()
        prev = (pts, bp)
        if n == bucket or f == f1:
            if n: rows.append((f / fps, travel / size / (n / fps), limb / size / (n / fps)))
            travel = limb = 0.0; n = 0
    net = (prev[1] - start); net.z = 0
    print('SCAN %s  %.1fs at %d fps, %d bones, body bone "%s", net travel over the clip %.2f body lengths' % (name, (f1 - f0) / fps, fps, len(bones), body.name, net.length / size))
    print('   time: travel/limb (body lengths per second) ' + ' '.join('%.1f:%.2f/%.2f' % r for r in rows))
