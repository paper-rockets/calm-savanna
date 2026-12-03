# Gazelle walk made with Blender IK (owner 2026-11-23: "pretty bad, use blender", after the hand-keyed joint version in
# gazelle_walk.py bent the back legs the wrong way). Each hoof gets an IK target that is planted on the ground while the leg
# carries the body and lifted in an arc while it swings forward; Blender's IK bends knees and hocks in each leg's own rest bend
# (front joints forward, hocks backward). The result is baked into plain bone keys, the IK is removed, and the GLB written.
# Run headless: blender -b --python gazelle_walk_ik.py -- <gazelle_original.glb> <out.glb> <shots folder>
import bpy, sys, math, os
from mathutils import Vector

src, out_path, shots = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Icosphere')]:
    bpy.data.objects.remove(o, do_unlink=True)
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
scene.render.fps = 30
CYCLE = 30                                    # frames per walk cycle (1.0 s)
S = float(os.environ.get('GZ_STRIDE', 3.6))   # model units the body travels per cycle (0.266 m per unit -> about 0.96 m)
DUTY = 0.62                                   # share of the cycle a hoof is on the ground
LIFT = {'Front': 0.45, 'Back': 0.32}          # hoof lift in the swing (units)
PHASE = {'Back.L': 0.0, 'Front.L': 0.25, 'Back.R': 0.5, 'Front.R': 0.75}   # four-beat walk
LEGS = {  # side: (upper bone, lower bone)
    'Front.R': ('FrontUpLeg.R_2', 'FrontLowLeg.R_1'), 'Front.L': ('FrontUpLeg.L_8', 'FrontLowLeg.L_7'),
    'Back.R': ('BackUpLeg.R_5', 'BackLowLeg.R_4'), 'Back.L': ('BackUpLeg.L_11', 'BackLowLeg.L_10'),
}
# 2026-11-25: the four hoof bones were loose helpers under the root (old IK handles), so the parts of each hoof skinned to
# them stayed behind while the leg moved. Each now hangs from its own lower leg bone (rest pose unchanged).
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
for foot_start, low_name in (('FrontFoot.L', LEGS['Front.L'][1]), ('FrontFoot.R', LEGS['Front.R'][1]),
                             ('BackFoot.L', LEGS['Back.L'][1]), ('BackFoot.R', LEGS['Back.R'][1])):
    foot = next((b for b in eb if b.name.startswith(foot_start)), None)
    if foot is None: raise SystemExit('hoof bone not found: %s in %s' % (foot_start, [b.name for b in eb]))
    foot.use_connect = False; foot.parent = eb[low_name]
    print('hoof', foot.name, '->', low_name)
bpy.ops.object.mode_set(mode='OBJECT')
bones = arm.data.bones
pb = arm.pose.bones
def smooth(s): return s * s * (3 - 2 * s)

# 2026-11-23, owner video: 'front legs now bend like jelly'. With two equal front bones, IK buckles the middle joint whenever the
# body dips a little. Front legs are now driven directly (no IK): straight like a post while planted, the joint folds only while
# the hoof is in the air. Back legs keep the IK (their hock bend looked right).
from mathutils import Quaternion
A_FRONT = math.radians(float(os.environ.get('GZ_A_FRONT', 19)))     # half swing of the front leg at the shoulder
FOLD_FRONT = math.radians(float(os.environ.get('GZ_FOLD_FRONT', 42)))   # middle-joint fold while the front hoof is in the air
def turn_x(b, ang):
    b.rotation_mode = 'QUATERNION'
    ax = (b.bone.matrix_local.to_quaternion().inverted() @ Vector((1, 0, 0))).normalized()
    b.rotation_quaternion = Quaternion(ax, ang)
# 2026-11-23, owner: 'back legs and front legs feel they move diff speed'. The fixed 19 degree swing moved the front hooves about
# 8 % less far than the body travels (back hooves follow it exactly) and at an uneven pace. Now the front hoof follows the SAME
# straight path as the back hooves (-R..+R under the shoulder, R = S * DUTY / 2), and the shoulder angle is worked out from it.
FRONT_GEO = {}
for _side in ('Front.L', 'Front.R'):
    # 2026-11-25: measured to the real hoof bone (the lower leg bone's tail is not on the hoof, so the front hooves stepped short)
    _top = bones[LEGS[_side][0]].head_local
    _hoof = next(b for b in bones if b.name.startswith(_side.replace('Front', 'FrontFoot'))).head_local
    FRONT_GEO[_side] = ((_hoof - _top).length, math.atan2(_hoof.y - _top.y, _top.z - _hoof.z))   # leg length, rest lean (+ = hoof back)
def front_pose(u, side):
    """u 0..1 of the leg's own cycle -> (shoulder turn, joint fold). +turn swings the hoof back (+Y)."""
    u %= 1.0
    L, lean = FRONT_GEO[side]
    R = S * DUTY / 2
    if u < DUTY:
        y = -R + 2 * R * u / DUTY                          # planted: straight leg, hoof moves back at the body's speed
        return math.asin(max(-1, min(1, y / L))) - lean, 0.0
    s = (u - DUTY) / (1 - DUTY)
    y = R - 2 * R * smooth(s)                              # swing forward on the same curve as the back hooves
    return math.asin(max(-1, min(1, y / L))) - lean, FOLD_FRONT * math.sin(math.pi * s)

# ---- IK targets (empties in the armature's own space), one per BACK hoof
targets = {}
for side, (up, low) in LEGS.items():
    if side.startswith('Front'): continue
    e = bpy.data.objects.new('ik_' + side, None); scene.collection.objects.link(e)
    e.parent = arm
    hoof = bones[low].tail_local.copy()
    hip = bones[up].head_local.copy()
    # hind hooves stand a little back of the hip in the file; centre their step under the hip so the leg can reach both ends
    centre_y = hip.y + 0.15 if side.startswith('Back') else hoof.y
    targets[side] = (e, Vector((hoof.x, centre_y, hoof.z)))
    c = pb[low].constraints.new('IK'); c.target = e; c.chain_count = 2; c.use_tail = True; c.use_stretch = False

def hoof_at(side, t):
    base = targets[side][1]
    u = (t - PHASE[side]) % 1.0
    R = S * DUTY / 2                           # the hoof slides back R..+R under the body while it is planted
    if u < DUTY:                               # planted: forward is -Y, so the hoof moves towards +Y
        return Vector((base.x, base.y - R + 2 * R * u / DUTY, base.z))
    s = (u - DUTY) / (1 - DUTY)               # swinging forward in an arc
    lift = LIFT['Back' if side.startswith('Back') else 'Front']
    return Vector((base.x, base.y + R - 2 * R * smooth(s), base.z + lift * math.sin(math.pi * s)))

# ---- key the targets and the body, then bake
walk = bpy.data.actions.new('Walk'); arm.animation_data_create(); arm.animation_data.action = walk
body = pb['Body_25']; body.rotation_mode = 'QUATERNION'
body_rest = bones['Body_25'].matrix_local.to_quaternion()
for f in range(0, CYCLE + 1):
    t = (f % CYCLE) / CYCLE
    for side in targets:
        e = targets[side][0]; e.location = hoof_at(side, t); e.keyframe_insert('location', frame=f)
    for side in ('Front.L', 'Front.R'):
        up, low = LEGS[side]
        turn, fold = front_pose(t - PHASE[side], side)
        turn_x(pb[up], turn); turn_x(pb[low], fold)
        pb[up].keyframe_insert('rotation_quaternion', frame=f); pb[low].keyframe_insert('rotation_quaternion', frame=f)
    body.location = body_rest.inverted() @ Vector((0, 0, 0.04 * math.sin(4 * math.pi * t + 0.6) - 0.02))
    body.keyframe_insert('location', frame=f)
for e, _ in targets.values():
    if e.animation_data and e.animation_data.action:
        for fc in getattr(e.animation_data.action, 'fcurves', []):
            for k in fc.keyframe_points: k.interpolation = 'LINEAR'

bpy.context.view_layer.objects.active = arm
for o in bpy.data.objects: o.select_set(o is arm)
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.select_all(action='SELECT')
bpy.ops.nla.bake(frame_start=0, frame_end=CYCLE, only_selected=True, visual_keying=True, clear_constraints=True,
                 use_current_action=True, bake_types={'POSE'})
bpy.ops.object.mode_set(mode='OBJECT')
walk = arm.animation_data.action; walk.name = 'Walk'; walk.use_fake_user = True
for e, _ in targets.values(): bpy.data.objects.remove(e, do_unlink=True)

# ---- head and neck on top of the baked walk
# 2026-11-23, owner: 'head and neck dont move much' (was a 3 degree nod once per cycle). Now: the neck dips with each front
# step (twice per cycle, as walking hoofed animals do), sways a little side to side once per cycle, and the head half-counters
# the dip so the face stays calmer than the neck.
neck = pb['Neck_16']; neck.rotation_mode = 'QUATERNION'
head = pb['Head_14']; head.rotation_mode = 'QUATERNION'
def q_world(b, axis, ang):
    return Quaternion((b.bone.matrix_local.to_quaternion().inverted() @ Vector(axis)).normalized(), ang)
# 2026-11-23, owner: 'gazelle head moves too fast now'. The neck dip is now ONCE per cycle (was twice), 5 degrees (was 8),
# sway 3 degrees (was 4), and the head counters 70 % of the dip (was 45 %) so the face moves slowly and steadily.
NOD = math.radians(float(os.environ.get('GZ_NOD', 5)))
SWAY = math.radians(float(os.environ.get('GZ_SWAY', 3)))
HEAD_HOLD = float(os.environ.get('GZ_HEAD_HOLD', 0.7))
for f in range(0, CYCLE + 1):
    t = (f % CYCLE) / CYCLE
    dip = math.sin(2 * math.pi * (t - 0.25) + 0.5)           # one slow dip per cycle
    neck.rotation_quaternion = q_world(neck, (1, 0, 0), NOD * dip) @ q_world(neck, (0, 0, 1), SWAY * math.sin(2 * math.pi * t))
    head.rotation_quaternion = q_world(head, (1, 0, 0), -HEAD_HOLD * NOD * dip)
    neck.keyframe_insert('rotation_quaternion', frame=f); head.keyframe_insert('rotation_quaternion', frame=f)

# ---- Idle, 6 s: breathing, the head turns to look to one side, back, a little down, and up again
idle = bpy.data.actions.new('Idle'); arm.animation_data.action = idle
for b in pb:
    b.rotation_mode = 'QUATERNION'; b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0)
N_IDLE = 180
def ease_bump(t, a, b):
    """0 outside a..b, smooth rise to 1 and fall back inside it."""
    if t <= a or t >= b: return 0.0
    return math.sin(math.pi * (t - a) / (b - a)) ** 2
for f in range(0, N_IDLE + 1):
    t = f / N_IDLE
    body.location = body_rest.inverted() @ Vector((0, 0, 0.025 * math.sin(2 * math.pi * t * 3)))
    look = math.radians(28) * ease_bump(t, 0.05, 0.5)                 # turn the head to the side and back
    down = math.radians(10) * ease_bump(t, 0.55, 0.95)                # a small dip, as if sniffing the grass
    neck.rotation_quaternion = q_world(neck, (0, 0, 1), look) @ q_world(neck, (1, 0, 0), down + math.radians(2) * math.sin(2 * math.pi * t * 3))
    head.rotation_quaternion = q_world(head, (0, 0, 1), 0.5 * look) @ q_world(head, (1, 0, 0), 0.6 * down)
    for b in pb:
        b.keyframe_insert('rotation_quaternion', frame=f); b.keyframe_insert('location', frame=f)
idle.use_fake_user = True

# ---- pictures: 6 moments of the walk, from the side
arm.animation_data.action = walk
try:
    os.makedirs(shots, exist_ok=True)
    cam_d = bpy.data.cameras.new('c'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = 7.5
    cam = bpy.data.objects.new('c', cam_d); scene.collection.objects.link(cam)
    cam.location = (14, 0.0, 2.3); cam.rotation_euler = (math.radians(90), 0, math.radians(90)); scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.render.resolution_x = 520; scene.render.resolution_y = 360
    scene.display.shading.color_type = 'TEXTURE'
    for k, f in enumerate([0, 5, 10, 15, 20, 25]):
        scene.frame_set(f); scene.render.filepath = os.path.join(shots, 'gzik-%d.png' % k)
        bpy.ops.render.render(write_still=True)
    print('SHOTS written')
except Exception as e:
    print('SHOTS failed:', e)
for o in [o for o in bpy.data.objects if o.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(o, do_unlink=True)

# ---- write
ad = arm.animation_data; ad.action = None
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for act in (walk, idle):
    tr = ad.nla_tracks.new(); tr.name = act.name
    st = tr.strips.new(act.name, 0, act); st.name = act.name
    try:
        if hasattr(st, 'action_slot') and len(act.slots): st.action_slot = act.slots[0]
    except Exception as e: print('slot note', e)
bpy.ops.object.select_all(action='SELECT')
kw = dict(filepath=out_path, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True, export_yup=True)
for extra in (dict(export_image_format='WEBP'), dict()):
    try:
        bpy.ops.export_scene.gltf(**kw, **extra); print('WROTE', out_path, extra); break
    except Exception as e: print('export retry:', str(e)[:160])
