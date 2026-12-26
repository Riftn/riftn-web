"""Build a Chartopia V2 parts kit (one GLB per style): KayKit Rig_Medium skeleton
re-proportioned to the style, every part skinned to it, KayKit CC0 clips."""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitlib as K
from kitlib import *
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.geometry import intersect_point_line

STYLE = sys.argv[sys.argv.index('--') + 1]
OUTF = sys.argv[sys.argv.index('--') + 2]
ANIM = os.environ.get('KAYKIT_ANIMS', 'game-models/library/animations/')  # KayKit Character Animations (CC0)
KEEP = {'Idle_A': 'idle', 'Walking_A': 'walk', 'Running_A': 'run', 'Waving': 'wave', 'Cheering': 'cheer',
        'Interact': 'interact', 'Jump_Full_Short': 'jump', 'Sit_Chair_Idle': 'sit', 'Idle_B': 'idle2', 'Hit_B': 'hit'}

HAIRS = {'toy': ['bob', 'puffs', 'spiky', 'crop', 'long', 'buzz', 'ponytail', 'none'],
         'anime': ['long', 'bob', 'spiky', 'crop', 'ponytail', 'puffs', 'buzz', 'none']}
TOPS = ['tee', 'hoodie', 'jacket']
BOTTOMS = ['joggers', 'shorts', 'skirt']
HATS = ['cap', 'beanie', 'phones']

SRC = {'toy': 'vinyl', 'anime': 'anime'}[STYLE]
S = dict(K.STYLES[SRC], tpose=True)
K.LOCKW[0] = {'vinyl': 1.0, 'anime': 1.3}[SRC]

K.reset()
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)
J = K.skeleton(S)

# ------------------------------------------------------------ armature
for f in ('Rig_Medium_General.glb', 'Rig_Medium_MovementBasic.glb', 'Rig_Medium_Simulation.glb'):
    bpy.ops.import_scene.gltf(filepath=ANIM + f)
arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
ARM = arms[0]
for o in list(bpy.data.objects):
    if o is not ARM:
        bpy.data.objects.remove(o, do_unlink=True)
for a in list(bpy.data.actions):
    base = a.name.split('.')[0].split('_Rig')[0]
    hit = [k for k in KEEP if a.name == k or a.name.startswith(k + '.') or a.name.startswith(k + '_')]
    if not hit or any(x.name == KEEP[hit[0]] for x in bpy.data.actions):
        bpy.data.actions.remove(a)
        continue
    a.name = KEEP[hit[0]]
    a.use_fake_user = True
print('ACTIONS', [a.name for a in bpy.data.actions])
ARM.name = 'Rig'

bpy.context.view_layer.objects.active = ARM
ARM.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = ARM.data.edit_bones
hz = J['hipL'].z
neck = J['neckB']
headTop = J['head'] + Vector((0, 0, S['headR'] * S['head_sz']))
def setb(n, h, t):
    b = eb[n]; b.head = h; b.tail = t
setb('root', Vector((0, 0, 0)), Vector((0, 0, hz * 0.75)))
setb('hips', Vector((0, 0, hz - 0.06 * (hz / 0.52))), J['waist'])
setb('spine', J['waist'], Vector((0, 0, J['chest'].z + 0.02)))
setb('chest', Vector((0, 0, J['chest'].z + 0.02)), Vector((0, 0, neck.z)))
setb('head', Vector((0, 0, neck.z + 0.01)), Vector((0, 0, headTop.z)))
for side, sx in (('l', 1), ('r', -1)):
    S_ = side.upper()
    sh, el, wr, hd = J['sh' + S_], J['elbow' + S_], J['wrist' + S_], J['hand' + S_]
    setb('upperarm.' + side, sh, el)
    setb('lowerarm.' + side, el, wr)
    w2 = wr + (hd - wr) * 0.35
    setb('wrist.' + side, wr, w2)
    setb('hand.' + side, w2, hd + Vector((sx * 0.01, 0, 0)))
    hs = eb['handslot.' + side]
    hs.head = hd + Vector((-sx * 0.01, 0, -0.02)); hs.tail = hs.head + Vector((0, -0.1, 0))
    h, k, a = J['hip' + S_], J['knee' + S_], J['ankle' + S_]
    setb('upperleg.' + side, h, k)
    setb('lowerleg.' + side, k, a)
    ball = Vector((a.x, a.y - 0.07, 0.03))
    toe = Vector((a.x, a.y - 0.15, 0.03))
    setb('foot.' + side, a, ball)
    setb('toes.' + side, ball, toe)
bpy.ops.object.mode_set(mode='OBJECT')
ARM.select_set(False)

BONES = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in ARM.data.bones}

# ------------------------------------------------------------ weights
def cands_for(piece, x):
    side = 'l' if x > 0 else 'r'
    if piece == 'torso':
        return ['hips', 'spine', 'chest', 'head'], {}
    if piece.startswith('arm'):
        s = piece[-1].lower()
        return ['chest', 'upperarm.' + s, 'lowerarm.' + s, 'wrist.' + s, 'hand.' + s], {'chest': 1.6}
    if piece.startswith('leg'):
        s = piece[-1].lower()
        return ['hips', 'upperleg.' + s, 'lowerleg.' + s, 'foot.' + s], {'hips': 1.4}
    if piece == 'shoe':
        return ['lowerleg.' + side, 'foot.' + side, 'toes.' + side], {'lowerleg.' + side: 1.6}
    if piece == 'skirt':
        return ['hips', 'upperleg.l', 'upperleg.r'], {'hips': 0.8}
    if piece == 'chest':
        return ['chest'], {}
    return ['head'], {}

def weight(obj, piece_of):
    """piece_of(vertex_co) -> piece name. Inverse-distance to bone segments, best 3."""
    me = obj.data
    groups = {}
    for v in me.vertices:
        p = v.co
        piece = piece_of(p)
        names, bias = cands_for(piece, p.x)
        ds = []
        for n in names:
            h, t = BONES[n]
            q, f = intersect_point_line(p, h, t)
            f = max(0.0, min(1.0, f))
            q = h + (t - h) * f
            d = (p - q).length * bias.get(n, 1.0)
            ds.append((d, n))
        ds.sort()
        ds = ds[:3]
        ws = [(1.0 / (d * d + 1e-5) ** 2, n) for d, n in ds]
        tot = sum(w for w, _ in ws)
        ws = [(w / tot, n) for w, n in ws]
        ws = [(w, n) for w, n in ws if w > 0.04]
        tot = sum(w for w, _ in ws)
        for w, n in ws:
            if n not in groups:
                groups[n] = obj.vertex_groups.new(name=n)
            groups[n].add([v.index], w / tot, 'REPLACE')

def rig(obj, piece_of):
    weight(obj, piece_of)
    obj.parent = ARM
    m = obj.modifiers.new('arm', 'ARMATURE'); m.object = ARM
    return obj

def rigid(obj, bone='head'):
    return rig(obj, lambda p: bone)

def decimate(obj, ratio):
    if ratio >= 1:
        return obj
    m = obj.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.remove(m)
    old = obj.data
    obj.data = me
    bpy.data.meshes.remove(old)
    return obj

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

def finish(objs, name, ratio=1.0):
    objs = [o for o in objs if o]
    o = K.join(objs, name) if len(objs) > 1 else objs[0]
    o.name = name
    for p in o.data.polygons:
        p.use_smooth = True
    return decimate(o, ratio)

PARTS = []
def body_piece_of(p):
    # which body piece a point belongs to (T-pose: arms are out along X)
    ax = abs(p.x)
    if ax > S['shW'] * 0.9 and p.z > J['chest'].z - S['r_chest'][0]:
        return 'armL' if p.x > 0 else 'armR'
    if p.z < J['hipL'].z - 0.02 and ax > 0.005:
        return 'legL' if p.x > 0 else 'legR'
    return 'torso'

# ------------------------------------------------------------ body + head
b = K.body(S, J)
b = finish([b], 'body', 0.55)
rig(b, body_piece_of)
PARTS.append(b)
hd = K.head(S, J)
h = finish(hd, 'head', 0.6)
rigid(h)
PARTS.append(h)
for o in list(bpy.data.objects):
    pass

def garment_piece_of(p):
    return body_piece_of(p)

for kind in TOPS:
    objs = K.top(S, J, kind)
    o = finish(objs, 'top_' + kind, 0.5)
    rig(o, lambda p: 'chest' if False else garment_piece_of(p))
    PARTS.append(o)
for kind in BOTTOMS:
    objs = K.bottom(S, J, kind)
    o = finish(objs, 'bottom_' + kind, 0.5)
    if kind == 'skirt':
        rig(o, lambda p: 'skirt')
    else:
        rig(o, garment_piece_of)
    PARTS.append(o)
o = finish(K.shoes(S, J), 'shoes', 0.5)
rig(o, lambda p: 'shoe')
PARTS.append(o)
HAIR_OBJS = []
for kind in HAIRS[STYLE]:
    if kind == 'none':
        continue
    if kind == 'ponytail':
        objs = K.hair(S, J, 'bob' if False else 'crop')
        c = J['head']; R = S['headR']
        tail = K.lock('pt', [c + K.ddir(180, 30) * R * 1.05, c + K.ddir(180, 10) * R * 1.35, c + K.ddir(180, -25) * R * 1.45 + Vector((0, 0.02, -R * 0.4)), c + K.ddir(180, -40) * R * 1.4 + Vector((0, 0.03, -R * 1.1))], R * 0.28, R * 0.04)
        tail = K.bake(tail, 'pt'); K.set_mat(tail, 'hair')
        band = K.uvsphere('band', R * 0.11, 16, 10, loc=c + K.ddir(180, 26) * R * 1.12)
        K.set_mat(band, 'trim')
        objs += [tail, band]
    else:
        objs = K.hair(S, J, kind)
    if not objs:
        continue
    o = finish(objs, 'hair_' + kind, 0.35 if kind not in ('buzz', 'puffs') else 0.6)
    HAIR_OBJS.append((kind, o))
hat_low = 1e9
for kind in HATS:
    o = finish(K.hat(S, J, kind), 'hat_' + kind, 0.6)
    if kind in ('cap', 'beanie'):
        hat_low = min(hat_low, min(v.co.z for v in o.data.vertices))
    rigid(o)
    PARTS.append(o)
# Under a cap or beanie the hair is cut at the hat's rim, so nothing pokes through.
zcut = hat_low + 0.012
for kind, o in HAIR_OBJS:
    if kind != 'buzz':
        h2 = o.copy(); h2.data = o.data.copy(); bpy.context.collection.objects.link(h2)
        h2.name = 'hair_' + kind + '_hat'
        bm = bmesh.new(); bm.from_mesh(h2.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector((0, 0, zcut)), plane_no=Vector((0, 0, 1)), clear_outer=True)
        bm.to_mesh(h2.data); bm.free()
        if len(h2.data.polygons) > 20:
            rigid(h2)
            PARTS.append(h2)
        else:
            bpy.data.objects.remove(h2, do_unlink=True)
    rigid(o)
    PARTS.append(o)
o = finish(K.chain(S, J), 'acc_chain', 0.5)
rigid(o, 'chest')
PARTS.append(o)
# glasses: two rings + bridge, rigid to head
c = J['head']; R = S['headR']
ey = {'vinyl': -0.16, 'anime': -0.10}[SRC]
gl = []
for sx in (-1, 1):
    cu = bpy.data.curves.new('ring', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = R * 0.022; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY')
    pts = []
    for k in range(25):
        a = k / 24 * math.pi * 2
        x = c.x + sx * R * 0.34 * S['head_sx'] + math.cos(a) * R * 0.2
        z = c.z + ey * R * S['head_sz'] + math.sin(a) * R * 0.17
        y = c.y - R * 0.98 * (0.96 if R < 0.2 else 0.92) - 0.004
        pts.append((x, y, z, 1))
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = p
    ob = K.link(bpy.data.objects.new('ring', cu)); ob = K.bake(ob, 'ring'); K.set_mat(ob, 'hat'); gl.append(ob)
br = K.skin('bridge', [Vector((-R * 0.14, c.y - R * 0.98 * (0.96 if R < 0.2 else 0.92) - 0.004, c.z + ey * R * S['head_sz'] + R * 0.05)), Vector((R * 0.14, c.y - R * 0.98 * (0.96 if R < 0.2 else 0.92) - 0.004, c.z + ey * R * S['head_sz'] + R * 0.05))], [(0, 1)], [R * 0.02, R * 0.02], subdiv=1)
K.set_mat(br, 'hat'); gl.append(br)
o = finish(gl, 'acc_glasses', 1.0)
rigid(o)
PARTS.append(o)

# ------------------------------------------------------------ report + export
total = {}
for o in PARTS:
    total[o.name] = tris(o)
print('TRIS', json.dumps(total))
for o in PARTS:
    if o.name != 'head':
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
zmax = max((o.matrix_world @ Vector(bb)).z for o in PARTS if o.name in ('head', 'body') for bb in o.bound_box)
ARM['kit'] = json.dumps({'style': STYLE, 'top': zmax, 'headY': J['head'].z, 'headR': S['headR']})
bpy.ops.object.select_all(action='DESELECT')
ARM.select_set(True)
for o in PARTS:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUTF, export_format='GLB', use_selection=True, export_apply=False,
                          export_animations=True, export_animation_mode='ACTIONS', export_skins=True,
                          export_extras=True, export_yup=True, export_materials='EXPORT',
                          export_image_format='NONE', export_force_sampling=True,
                          export_optimize_animation_size=True)
print('BUILT', OUTF, os.path.getsize(OUTF))
