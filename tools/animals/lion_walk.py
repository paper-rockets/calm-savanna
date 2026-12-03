# Copies the leopard's Walk onto the lion (owner 2026-11-22: "since they're rigged, can you do something about it in
# Blender?" -> "Yeah"). Both are big cats but their skeletons differ (84 bones / 46 bones), so each lion bone takes the
# TURN its matching leopard bone makes away from the leopard's standing pose, applied on top of the lion's own standing
# pose. The lion's feet are separate bones (its old leg-reach helpers), so they are carried along with the lower legs.
# Run headless: blender -b --python lion_walk.py -- <lion.glb> <leopard.glb> <out.glb> <shots folder>
import bpy, sys, math, os
from mathutils import Matrix, Vector, Quaternion

lion_path, leo_path, out_path, shots = sys.argv[sys.argv.index('--') + 1:][:4]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o not in before]
    return next(o for o in objs if o.type == 'ARMATURE'), objs

lion, lion_objs = load(lion_path)
lion_idle = lion.animation_data.action if lion.animation_data else None
leo, leo_objs = load(leo_path)

def bone(arm, name):   # the leopard file mixes Leg / leg in its names
    low = {b.name.lower(): b for b in arm.pose.bones}
    return low.get(name.lower())

def leo_action(name):
    a = bpy.data.actions.get(name)
    ad = leo.animation_data
    for t in ad.nla_tracks: t.mute = True
    ad.action = a
    try:
        if len(a.slots): ad.action_slot = a.slots[0]
    except Exception as e: print('slot note', e)
    return a

# lion bone <- leopard bone
PAIRS = [
    ('Body_36', 'b_spine_bn_skn_01'), ('Torso_14', 'b_spine_bn_skn_03'), ('Torso2_13', 'b_spine_bn_skn_04'), ('Torso3_6', 'b_spine_bn_skn_05'),
    ('Neck1_5', 'b_neck_bn_skn_01'), ('Neck2_4', 'b_neck_bn_skn_03'), ('Neck3_3', 'b_neck_bn_skn_05'), ('Head_0', 'b_head'),
    ('FrontShoulder.L_9', 'b_L_scapula'), ('FrontUpperLeg.L_8', 'b_L_F_Leg_01'), ('FrontLowerLeg.L_7', 'b_L_F_Leg_02'),
    ('FrontShoulder.R_12', 'b_R_scapula'), ('FrontUpperLeg.R_11', 'b_R_F_Leg_01'), ('FrontLowerLeg.R_10', 'b_R_F_Leg_02'),
    ('BackLeg.L_17', 'b_L_B_Leg_01'), ('BackUpperLeg.L_16', 'b_L_B_Leg_02'), ('BackLowerLeg.L_15', 'b_L_B_Leg_03'),
    ('BackLeg.R_21', 'b_R_B_Leg_01'), ('BackUpperLeg.R_20', 'b_R_B_Leg_02'), ('BackLowerLeg.R_19', 'b_R_B_Leg_03'),
    ('Tail1_30', 'b_tail_01'), ('Tail2_29', 'b_tail_02'), ('Tail3_28', 'b_tail_03'), ('Tail4_27', 'b_tail_05'),
    ('Tail5_26', 'b_tail_06'), ('Tail6_25', 'b_tail_07'), ('Tail7_24', 'b_tail_08'), ('Tail8_23', 'b_tail_09'),
]
# lion foot bone <- (the lion leg bone it rides on, the leopard bone whose extra turn it takes)
FEET = [('IKFrontLeg.L_40', 'FrontLowerLeg.L_7', 'b_L_F_Leg_03'), ('IKFrontLeg.R_44', 'FrontLowerLeg.R_10', 'b_R_F_Leg_03'),
        ('IKBackLeg.L_38', 'BackLowerLeg.L_15', 'b_L_B_paw'), ('IKBackLeg.R_42', 'BackLowerLeg.R_19', 'b_R_B_paw')]

LW = lion.matrix_world
def wq(arm, pb): return (arm.matrix_world @ pb.matrix).to_quaternion()
def wp(arm, pb): return arm.matrix_world @ pb.matrix.to_translation()

# ---- the leopard's standing pose = its rest pose (legs straight down; the file stores it nose-up, so its "up" and
# "forward" are measured from the four paws and the body, not assumed)
leo_action('Walk'); scene.frame_set(0)
leo.data.pose_position = 'REST'; bpy.context.view_layer.update()
leo_ref = {b.name: wq(leo, b) for b in leo.pose.bones}
pF = (wp(leo, bone(leo, 'b_L_F_paw')) + wp(leo, bone(leo, 'b_R_F_paw'))) / 2
pB = (wp(leo, bone(leo, 'b_L_B_paw')) + wp(leo, bone(leo, 'b_R_B_paw'))) / 2
pL = (wp(leo, bone(leo, 'b_L_F_paw')) + wp(leo, bone(leo, 'b_L_B_paw'))) / 2
pR = (wp(leo, bone(leo, 'b_R_F_paw')) + wp(leo, bone(leo, 'b_R_B_paw'))) / 2
ground = (pF + pB) / 2
pel, nk = wp(leo, bone(leo, 'b_spine_bn_skn_01')), wp(leo, bone(leo, 'b_neck_bn_skn_01'))
up_p = (pF - pB).cross(pL - pR).normalized()
if up_p.dot((pel + nk) / 2 - ground) < 0: up_p = -up_p
fwd_p = (nk - pel); fwd_p = (fwd_p - up_p * fwd_p.dot(up_p)).normalized()
leo_hip_h = (pel - ground).dot(up_p)
left_p = (wp(leo, bone(leo, 'b_L_scapula')) - wp(leo, bone(leo, 'b_R_scapula'))).normalized()
leo.data.pose_position = 'POSE'; bpy.context.view_layer.update()

# ---- the lion's standing pose (its rest pose) and which way it faces
lion.animation_data.action = None
for pb in lion.pose.bones:
    pb.rotation_mode = 'QUATERNION'; pb.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
L = {pb.name: pb for pb in lion.pose.bones}
lion_ref = {n: wq(lion, pb) for n, pb in L.items()}
lion_ref_m = {n: (LW @ pb.matrix).copy() for n, pb in L.items()}
up_l = Vector((0, 0, 1))
fwd_l = wp(lion, L['Torso3_6']) - wp(lion, L['Tail1_30']); fwd_l.z = 0; fwd_l.normalize()
lion_ground = min(wp(lion, L[n]).z for n in ('IKFrontLeg.L_40', 'IKBackLeg.L_38'))
lion_hip_h = wp(lion, L['Back_31']).z - lion_ground
left_l = (wp(lion, L['FrontShoulder.L_9']) - wp(lion, L['FrontShoulder.R_12'])).normalized()

def frame(f, u): return Matrix((f, u.cross(f), u)).transposed()   # columns: forward, side, up
A = (frame(fwd_l, up_l) @ frame(fwd_p, up_p).inverted()).to_quaternion()   # leopard world -> lion world
side_match = (A @ left_p).dot(left_l)
print('ALIGN leopard up %s fwd %s | lion fwd %s | left sides agree: %.2f | hip heights leopard %.1f lion %.2f' % (
    [round(v, 2) for v in up_p], [round(v, 2) for v in fwd_p], [round(v, 2) for v in fwd_l], side_match, leo_hip_h, lion_hip_h))
if side_match < 0:   # the two files call opposite sides "left": swap
    sw = lambda n: n.replace('b_L_', 'b_#_').replace('b_R_', 'b_L_').replace('b_#_', 'b_R_')
    PAIRS = [(a, sw(b)) for a, b in PAIRS]; FEET = [(a, b, sw(c)) for a, b, c in FEET]
    print('   sides swapped')
size_k = lion_hip_h / leo_hip_h

# the foot bones ride on the lower legs: where each sits relative to its leg bone in the standing pose
foot_rel = {f: lion_ref_m[leg].inverted() @ lion_ref_m[f] for f, leg, _ in FEET}
missing = [b for _, b in PAIRS if bone(leo, b) is None] + [c for _, _, c in FEET if bone(leo, c) is None] + [a for a, _ in PAIRS if a not in L]
print('MISSING bones:', missing)

# ---- bake the walk
walk = leo_action('Walk')
f0, f1 = int(walk.frame_range[0]), int(walk.frame_range[1])
new = bpy.data.actions.new('LionWalkNew'); new.use_fake_user = True
lion.animation_data.action = new
order = [pb for pb in lion.pose.bones]   # parents come before children in Blender's list
body_rest = wp(lion, L['Body_36']).copy()
pel_track, pel_turns = [], []
pelb = bone(leo, 'b_spine_bn_skn_01')
for f in range(f0, f1 + 1):
    scene.frame_set(f); bpy.context.view_layer.update()
    pel_track.append(wp(leo, pelb).copy())
    q = A @ wq(leo, pelb) @ leo_ref[pelb.name].inverted() @ A.inverted()
    if pel_turns and q.dot(pel_turns[0]) < 0: q = -q
    pel_turns.append(q)
# The walk plays with the whole animal turned another way than its rest pose (the file stores the rest pose nose-up).
# G = the hips' average turn over the walk: taken out of every bone, so the lion's body stays level as it stands.
G = Quaternion((sum(q.w for q in pel_turns), sum(q.x for q in pel_turns), sum(q.y for q in pel_turns), sum(q.z for q in pel_turns))).normalized()
Gi = G.inverted()
print('WHOLE-BODY turn taken out: %.0f degrees' % math.degrees(G.angle))
pel_mean = sum(pel_track, Vector()) / len(pel_track)
for i, f in enumerate(range(f0, f1 + 1)):
    scene.frame_set(f); bpy.context.view_layer.update()
    turn = {}
    for lb, pbn in PAIRS:
        pb = bone(leo, pbn)
        if pb is None: continue
        turn[lb] = Gi @ A @ wq(leo, pb) @ leo_ref[pb.name].inverted() @ A.inverted()
    foot_turn = {fb: Gi @ A @ wq(leo, bone(leo, pn)) @ leo_ref[bone(leo, pn).name].inverted() @ A.inverted() for fb, _, pn in FEET if bone(leo, pn)}
    # body bob and sway from the leopard's hips (its forward travel is left out: the lion walks on the spot)
    d = Gi @ (A @ (pel_track[i] - pel_mean))
    d = d - fwd_l * d.dot(fwd_l)
    for pb in order:
        n = pb.name
        if n in turn:
            q = turn[n] @ lion_ref[n]
            pos = (body_rest + d * size_k) if n == 'Body_36' else (LW @ pb.matrix.to_translation())
            pb.matrix = LW.inverted() @ (Matrix.Translation(pos) @ q.to_matrix().to_4x4())
            bpy.context.view_layer.update()
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if n == 'Body_36': pb.keyframe_insert('location', frame=f)
    for fb, leg, _ in FEET:
        pb = L[fb]
        m = (LW @ L[leg].matrix) @ foot_rel[fb]
        # the foot keeps flatter than the shin: only half of the shin's turn, plus half the leopard foot's own turn
        base_q = lion_ref[fb].slerp(m.to_quaternion(), 0.5)
        q = foot_turn.get(fb, Quaternion()).slerp(Quaternion(), 0.5) @ base_q
        pb.matrix = LW.inverted() @ (Matrix.Translation(m.to_translation()) @ q.to_matrix().to_4x4())
        bpy.context.view_layer.update()
        pb.keyframe_insert('rotation_quaternion', frame=f); pb.keyframe_insert('location', frame=f)
print('BAKED Walk frames %d..%d, size factor %.4f' % (f0, f1, size_k))

# how far each foot travels and how low it goes (should touch the ground, not sink far below it)
for fb, _, _ in FEET:
    zs, ys = [], []
    for f in range(f0, f1 + 1):
        scene.frame_set(f); bpy.context.view_layer.update()
        p = wp(lion, L[fb]); zs.append(p.z); ys.append(p.dot(fwd_l))
    print('FOOT %-16s lowest %.3f highest %.3f (standing %.3f) | reach front to back %.3f' % (fb, min(zs), max(zs), lion_ref_m[fb].to_translation().z, max(ys) - min(ys)))

# ---- pictures of the walk from the side (4 moments), to look at
for o in leo_objs: o.hide_render = True; o.hide_viewport = True
try:
    os.makedirs(shots, exist_ok=True)
    cam_d = bpy.data.cameras.new('c'); cam_d.type = 'ORTHO'; cam = bpy.data.objects.new('c', cam_d); scene.collection.objects.link(cam)
    side = fwd_l.cross(up_l).normalized()
    centre = body_rest + up_l * (lion_hip_h * 0.15)
    cam.location = centre + side * 30
    cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam_d.ortho_scale = lion_hip_h * 4.6
    scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.render.resolution_x = 640; scene.render.resolution_y = 420
    scene.display.shading.color_type = 'TEXTURE'
    n = f1 - f0
    for k, f in enumerate([f0, f0 + n // 4, f0 + n // 2, f0 + 3 * n // 4]):
        scene.frame_set(f); scene.render.filepath = os.path.join(shots, 'lion-walk-%d.png' % k)
        bpy.ops.render.render(write_still=True)
    print('SHOTS written to', shots)
except Exception as e:
    print('SHOTS failed:', e)

# ---- write the lion with both clips: its own Idle and the new Walk
for o in leo_objs: bpy.data.objects.remove(o, do_unlink=True)
for o in [o for o in bpy.data.objects if o.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(o, do_unlink=True)
ad = lion.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
ad.action = None
# clean clip names (the leopard's own 'Walk' and 'Idle' are gone now, so the names are free), and no stray clips
for a in list(bpy.data.actions):
    if a not in (lion_idle, new): bpy.data.actions.remove(a)
for o in bpy.data.objects:
    if o is not lion and o.animation_data: o.animation_data_clear()
if lion_idle: lion_idle.name = 'Idle'
new.name = 'Walk'
for act in [a for a in (lion_idle, new) if a]:
    tr = ad.nla_tracks.new(); tr.name = act.name
    st = tr.strips.new(act.name, int(act.frame_range[0]), act); st.name = act.name
    try:
        if hasattr(st, 'action_slot') and len(act.slots): st.action_slot = act.slots[0]
    except Exception as e: print('slot note', e)
bpy.ops.object.select_all(action='SELECT')
kw = dict(filepath=out_path, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True, export_yup=True)
for extra in (dict(export_image_format='WEBP'), dict()):
    try:
        bpy.ops.export_scene.gltf(**kw, **extra); print('WROTE', out_path, extra); break
    except Exception as e: print('export retry:', str(e)[:120])
