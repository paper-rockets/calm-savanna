# Gives the gazelle a real four-beat walk (owner 2026-11-23: "rig in blender") and a breathing idle.
# Its own clip only swings the legs ~6 degrees. Here every leg is keyed by hand: upper leg swings, lower leg folds when the foot lifts.
# Run headless: blender -b --python gz_walk.py -- <gazelle.glb> <out.glb> <shots folder>
import bpy, sys, math, os
from mathutils import Vector, Quaternion

src, out_path, shots = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Icosphere')]:
    bpy.data.objects.remove(o, do_unlink=True)          # bone-shape helper the importer adds, not part of the model
scene.render.fps = 30
FPS = 30
CYCLE = 30                                               # frames per walk cycle (1.0 s)
A = math.radians(float(os.environ.get('GZ_A', 22)))      # half swing of the upper leg
KNEE = math.radians(float(os.environ.get('GZ_KNEE', 38)))  # fold of the front lower leg while the foot is off the ground
# 2026-11-23, owner: 'back legs lift too much' (were 38 like the front): the hocks fold much less
KNEE_BACK = math.radians(float(os.environ.get('GZ_KNEE_BACK', 30)))
HOCK_FOLLOW = float(os.environ.get('GZ_HOCK_FOLLOW', 0.7))   # share of the hip swing the hock undoes
DUTY = 0.6                                               # share of the cycle a foot is on the ground
PHASE = {'Back.L': 0.0, 'Front.L': 0.25, 'Back.R': 0.5, 'Front.R': 0.75}   # four-beat lateral walk

pb = arm.pose.bones
def bone(n): return pb[n]
def axis_local(b, world_axis):
    return (b.bone.matrix_local.to_quaternion().inverted() @ Vector(world_axis)).normalized()
def rot_x(b, ang):
    """Turn bone b about the world X axis (side to side axis) by ang (radians), in its own rest frame. +ang swings the foot BACK (+Y)."""
    b.rotation_mode = 'QUATERNION'
    b.rotation_quaternion = Quaternion(axis_local(b, (1, 0, 0)), ang)
def move_world(b, v):
    b.location = b.bone.matrix_local.to_quaternion().inverted() @ Vector(v)
def smooth(s): return s * s * (3 - 2 * s)

LEGS = {  # side: (upper leg, lower leg)
    'Front.R': ('FrontUpLeg.R_2', 'FrontLowLeg.R_1'), 'Front.L': ('FrontUpLeg.L_8', 'FrontLowLeg.L_7'),
    'Back.R': ('BackUpLeg.R_5', 'BackLowLeg.R_4'), 'Back.L': ('BackUpLeg.L_11', 'BackLowLeg.L_10'),
}
def leg_pose(u):
    """u 0..1 of the leg's own cycle -> (foot forward angle, knee fold). Stance: foot slides back; swing: it comes forward, knee folded."""
    u %= 1.0
    if u < DUTY:
        return A * (1 - 2 * u / DUTY), 0.0
    s = (u - DUTY) / (1 - DUTY)
    return -A + 2 * A * smooth(s), math.sin(math.pi * s)

def reset_all():
    for b in pb:
        b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0); b.scale = (1, 1, 1)

def key(frame):
    for b in pb:
        b.keyframe_insert('rotation_quaternion', frame=frame)
        b.keyframe_insert('location', frame=frame)

def new_action(name):
    act = bpy.data.actions.new(name)
    arm.animation_data_create(); arm.animation_data.action = act
    return act

# ---------------------------------------------------------------- Walk
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
walk = new_action('Walk')
for f in range(0, CYCLE + 1):
    t = (f % CYCLE) / CYCLE
    reset_all()
    for side, (up, low) in LEGS.items():
        fwd, fold = leg_pose(t - PHASE[side])
        sgn = -1                                        # foot forward = -Y = negative turn about +X
        rot_x(bone(up), sgn * fwd)
        # the lower leg folds so the foot goes back and up (both knees and hocks)
        if side.startswith('Back'):
            # 2026-11-23, owner video: 'back legs dont bend' (they swung from the hip as straight sticks). The hock now
            # turns against the hip swing (cannon bone stays more upright, so the leg zig-zags like a real hind leg) and folds on the lift.
            rot_x(bone(low), -HOCK_FOLLOW * sgn * fwd + fold * KNEE_BACK)
        else:
            rot_x(bone(low), fold * KNEE)
    # body: two small bounces per cycle, a little pitch with the diagonal legs, head nods once per cycle
    move_world(bone('Body_25'), (0, 0, 0.10 * math.sin(4 * math.pi * t + 0.6) - 0.02))
    rot_x(bone('Body_25'), math.radians(1.5) * math.sin(4 * math.pi * t))
    rot_x(bone('Neck_16'), math.radians(4) * math.sin(2 * math.pi * t + 1.2))
    rot_x(bone('Shoulders_17'), math.radians(-2) * math.sin(2 * math.pi * t + 1.2))
    key(f)
walk.use_fake_user = True

# ---------------------------------------------------------------- Idle: breathing, 3 s
idle = new_action('Idle')
N = 90
for f in range(0, N + 1):
    t = (f % N) / N
    reset_all()
    move_world(bone('Body_25'), (0, 0, 0.025 * math.sin(2 * math.pi * t * 1.5)))
    rot_x(bone('Neck_16'), math.radians(2.5) * math.sin(2 * math.pi * t))
    key(f)
idle.use_fake_user = True

# ---------------------------------------------------------------- pictures: 4 moments of the walk, from the side
arm.animation_data.action = walk
try:
    os.makedirs(shots, exist_ok=True)
    cam_d = bpy.data.cameras.new('c'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = 7.5
    cam = bpy.data.objects.new('c', cam_d); scene.collection.objects.link(cam)
    cam.location = (14, 0.0, 2.3); cam.rotation_euler = (math.radians(90), 0, math.radians(90)); scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.render.resolution_x = 640; scene.render.resolution_y = 420
    scene.display.shading.color_type = 'TEXTURE'
    for k, f in enumerate([0, 7, 15, 22]):
        scene.frame_set(f); scene.render.filepath = os.path.join(shots, 'gazelle-walk-%d.png' % k)
        bpy.ops.render.render(write_still=True)
    print('SHOTS written to', shots)
except Exception as e:
    print('SHOTS failed:', e)
for o in [o for o in bpy.data.objects if o.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(o, do_unlink=True)

# ---------------------------------------------------------------- write
ad = arm.animation_data
ad.action = None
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
    except Exception as e: print('export retry:', str(e)[:120])
