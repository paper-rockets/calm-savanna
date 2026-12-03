# Joins the leopard files (same model, one movement each) into ONE model that carries every movement.
# Run headless: blender -b --python merge_leopard.py -- <out.glb> <name=file.glb> ...
import bpy, sys, re

args = sys.argv[sys.argv.index('--') + 1:]
out, pairs = args[0], [a.split('=', 1) for a in args[1:]]
bpy.ops.wm.read_factory_settings(use_empty=True)

def import_one(path):
    before = set(bpy.data.objects)
    acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o not in before]
    acts = [a for a in bpy.data.actions if a not in acts_before]
    arm = next((o for o in objs if o.type == 'ARMATURE'), None)
    return objs, acts, arm

base_arm, base_bones, clips = None, None, []
for name, path in pairs:
    objs, acts, arm = import_one(path)
    if arm is None:
        print('NO ARMATURE in', name); continue
    # every bone name ends in a counter that differs from file to file (b_tail_01_071 / b_tail_01_072): drop it, so the
    # same bone has the same name in every file and each movement finds its bones
    for b in list(arm.data.bones):
        b.name = re.sub(r'_\d+$', '', b.name)
    bones = sorted(b.name for b in arm.data.bones)
    print('   bone names after tidy: %d different of %d' % (len(set(bones)), len(bones)))
    # the action that moves the skeleton (the one with the most curves on bones)
    act = arm.animation_data.action if arm.animation_data and arm.animation_data.action else (acts[0] if acts else None)
    if act is None:
        print('NO ACTION in', name); continue
    act.name = name
    act.use_fake_user = True
    fr = act.frame_range
    print('CLIP %-9s bones %d  actions in file %d  frames %.0f..%.0f' % (name, len(bones), len(acts), fr[0], fr[1]))
    if base_arm is None:
        base_arm, base_bones = arm, bones
        base_arm.animation_data.action = None
    else:
        same = bones == base_bones
        print('   same skeleton as the first file:', same, '' if same else ('missing %d, extra %d' % (len(set(base_bones) - set(bones)), len(set(bones) - set(base_bones)))))
        for o in objs:
            bpy.data.objects.remove(o, do_unlink=True)
    clips.append(act)

# one NLA track per movement on the kept skeleton; the exporter writes each track as its own clip
ad = base_arm.animation_data or base_arm.animation_data_create()
for o in bpy.data.objects:   # the importer leaves its own 'Take 001' track behind: clear it, ours follow
    if o.animation_data:
        for t0 in list(o.animation_data.nla_tracks): o.animation_data.nla_tracks.remove(t0)
        if o is not base_arm: o.animation_data.action = None
for act in clips:
    tr = ad.nla_tracks.new(); tr.name = act.name
    st = tr.strips.new(act.name, int(act.frame_range[0]), act)
    st.name = act.name
    try:
        if hasattr(st, 'action_slot') and len(act.slots): st.action_slot = act.slots[0]
    except Exception as e:
        print('   slot note for', act.name, e)
    tr.mute = False

for a in list(bpy.data.actions):
    if a not in clips:
        print('   dropped leftover action', a.name); bpy.data.actions.remove(a)
bpy.ops.object.select_all(action='SELECT')
kw = dict(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
          export_skins=True, export_yup=True, export_apply=False)
try:
    bpy.ops.export_scene.gltf(**kw, export_merge_animation='NLA_TRACK')
except TypeError:
    bpy.ops.export_scene.gltf(**kw)
print('WROTE', out, 'clips', [a.name for a in clips])
