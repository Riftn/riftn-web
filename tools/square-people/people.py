"""Turns the Rocketbox people and their recorded moves into plain numbers and pictures for pack.mjs.

    python3 people.py <folder with the downloads> <folder to write to>

Runs inside Blender's own Python module (pip install bpy numpy pillow scipy).
"""
import json, math, os, sys
import bpy, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy import ndimage as nd

SOURCE, OUT = sys.argv[1], sys.argv[2]
WOMEN = 'Female_Adult_01 Female_Adult_03 Female_Adult_04 Female_Adult_05 Female_Adult_06 Female_Adult_08 Female_Adult_12 Female_Adult_13 Female_Adult_15 Female_Adult_17 Female_Party_02 Business_Female_01'.split()
MEN = 'Male_Adult_01 Male_Adult_04 Male_Adult_05 Male_Adult_06 Male_Adult_09 Male_Adult_10 Male_Adult_12 Male_Adult_13 Male_Adult_16 Male_Adult_17 Male_Adult_18 Delivery_Male_01'.split()
# name: women's take, men's take, poses a second. A take is a file, and for a part of one the second it starts at and how long it lasts.
MOVES = {
    'stand': (['f_idle_neutral_01'], ['m_idle_neutral_01'], 8), 'listen': (['f_gestic_listen_neutral_03', 0, 18], ['m_gestic_listen_neutral_02', 0, 18], 9),
    # A hand on the hip or both in the pockets, folded arms or a hand at the chin, both hands on the hips.
    'ease': (['f_gestic_listen_self-assured_01', 4.8, 12], ['m_idle_neutral_08', 33.4, 9], 8), 'fold': (['f_gestic_thoughtful_01', 2.6, 3.6], ['m_idle_neutral_08', 22.6, 4.6], 8),
    'hips': (['f_idle_waiting_01', 19, 7], ['m_gestic_thoughtful_01', 3.2, 5], 8), 'talk': (['f_gestic_talk_excited_01', 1, 9], ['m_gestic_talk_excited_01', 3, 9], 12),
    'phone': (['f_cell_phone_textmessage', 0, 16], ['m_cell_phone_textmessage', 0, 16], 8), 'wave': (['f_wave_01'], ['m_wave_01'], 15),
    'clap': (['f_claphands_01', 0, 7], ['m_claphands_01', 0, 7], 20), 'cheer': (['f_cheer_04'], ['m_cheer_04'], 15), 'jump': (['f_cheer_05'], ['m_cheer_05'], 15),
    'laugh': (['f_gestic_laugh_low'], ['m_gestic_laugh_low'], 12), 'dance': (['f_dancing_cool', 0, 12], ['m_dancing_cool', 0, 12], 15),
    'walk': (['f_walk_neutral'], ['m_walk_neutral'], 30), 'run': (['f_run_slow_01'], ['m_run_slow_01'], 30),
    # On a bench: hands in the lap, and leaning back.
    'sit': (['f_sit_chair_idle_neutral_01', 17, 14], ['m_sit_chair_idle_neutral_01', 11, 14], 8), 'lean': (['f_sit_chair_idle_relaxed_01', 1.5, 14], ['m_sit_chair_idle_relaxed_01', 1.5, 9], 8),
}
SEAT = .42  # how far behind their own feet someone sits
SOFT = 24  # frames over which a take that was cut short is eased back into its start
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{side} {part}' for side in 'LR' for part in
        ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger2', 'Finger21', 'Thigh', 'Calf', 'Foot', 'Toe0')]
UP = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # Blender's axes to the page's

bare = lambda name: name.replace('Bip01 ', '')
def keeper(name):
    """The kept bone that carries this one."""
    name = bare(name)
    if name in KEEP: return name
    side, _, part = name.partition(' ')
    if part.startswith('Finger0'): return f'{side} Finger0'
    if part.startswith('Finger'): return f'{side} Finger2' if len(part) == 7 else f'{side} Finger21'
    return 'Head'

def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.fbx_import(filepath=path)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')

def rest(rig):
    return {bare(b.name): rig.matrix_world @ b.matrix_local for b in rig.data.bones}, {bare(b.name): b.parent and bare(b.parent.name) for b in rig.data.bones}
rot = lambda m: m.to_3x3().normalized()

def pose(rig):
    return {bare(b.name): rig.matrix_world @ b.matrix for b in rig.pose.bones}

def fit(turns, root, bones, parents, order):
    """Stands our own skeleton the way the recorded one stood: its directions, our lengths."""
    out = {}
    for name in order:
        r = turns[name]
        if name == 'Pelvis': at = root
        else:
            up = parents[name]; at = out[up][1] + out[up][0] @ (rot(bones[up]).inverted() @ (bones[name].translation - bones[up].translation))
        out[name] = (r, at)
    return out

def moves(women):
    model = load(f'{SOURCE}/{"Female_Adult_08" if women else "Male_Adult_12"}.fbx')
    bones, parents = rest(model); bones = {k: m.copy() for k, m in bones.items()}
    order = [n for n in bones]
    rows, span = [], {}
    for name, takes in MOVES.items():
        file, begin, long = (takes[0 if women else 1] + [0, 0])[:3]; fps = takes[2]; rig = load(f'{SOURCE}/{file}.max.fbx'); scene = bpy.context.scene
        take = max(bpy.data.actions, key=lambda a: a.frame_range[1]); rig.animation_data.action = take
        first, last = 2, int(take.frame_range[1]); cut = long and last - first - SOFT > long * 30
        if cut: first = max(first + SOFT, int(begin * 30)); last = first + int(long * 30)
        count = max(2, round((last - first) / 30 * fps)); frames = [first + (last - first) * i / count for i in range(count)]
        own, _ = rest(rig)
        if name not in ('sit', 'lean'): tall = bones['Pelvis'].translation.z / own['Pelvis'].translation.z  # those two rest sitting down
        def seen(f):
            scene.frame_set(int(f), subframe=f % 1); return pose(rig)
        got = [seen(f) for f in frames + [last]]
        if cut:
            for i, f in enumerate(frames):
                if f > last - SOFT:
                    before = seen(f - (last - first)); got[i] = {n: m.lerp(before[n], (f - last + SOFT) / SOFT) for n, m in got[i].items()}
        a, b = got[0]['Pelvis'].translation, got[-1]['Pelvis'].translation; drift = Vector((b.x - a.x, b.y - a.y, 0)) if name in ('walk', 'run') else Vector()
        start = len(rows); speed = drift.length / ((last - first) / 30)
        for i, p in enumerate(got[:-1]):
            root = p['Pelvis'].translation * tall - drift * tall * (i / count)
            if name in ('walk', 'run'): root = Vector((root.x, root.y - (a.y * tall), root.z))
            if name in ('sit', 'lean'): root.y += SEAT
            # Both skeletons call the same way "along the bone", so a bone points where theirs did.
            turns = {n: rot(p[n]) if n in p else None for n in order}
            for n in order:
                if turns[n] is None: turns[n] = turns[parents[n]] @ rot(bones[parents[n]]).inverted() @ rot(bones[n])
            stood = fit(turns, root, bones, parents, order)
            row = []
            for n in KEEP:
                r, at = stood[n]; m = (Matrix.Translation(at) @ r.to_4x4()) @ (Matrix.Translation(bones[n].translation) @ rot(bones[n]).to_4x4()).inverted()
                m = UP @ m @ UP.inverted(); q = m.to_quaternion().normalized()
                if rows and i:  # the short way round, so that halfway between two rows is a real pose
                    last_q = rows[-1][len(row):len(row) + 4]
                    if last_q[0] * q.x + last_q[1] * q.y + last_q[2] * q.z + last_q[3] * q.w < 0: q = -q
                row += [q.x, q.y, q.z, q.w, *m.translation, 0]
            rows.append(row)
        span[name] = [start, count, fps, round(speed * tall, 3)]
        print('move', 'f' if women else 'm', name, count, round(speed, 2), flush=True)
    return rows, span, bones

def shade(points, normals, tree):
    """How much open air each point sees, so arms darken the body they hang beside."""
    ga = math.pi * (3 - math.sqrt(5)); rays = [Vector((math.cos(i * ga) * math.sqrt(1 - ((i + .5) / 40) ** 2), math.sin(i * ga) * math.sqrt(1 - ((i + .5) / 40) ** 2), (i + .5) / 40)) for i in range(40)]
    out = np.ones(len(points))
    for i, (p, n) in enumerate(zip(points, normals)):
        n = Vector(n); q = Vector((0, 0, 1)).rotation_difference(n); from_ = Vector(p) + n * .004; seen = weight = 0
        for r in rays:
            w = r.z; hit = tree.ray_cast(from_, q @ r, .35); weight += w; seen += w * (1 if hit[0] is None else min(1, hit[3] / .35))
        out[i] = seen / weight
    return out

# How far each joint of the face moves for a smile with the mouth shut, in millimetres: outwards, back, up. The library only comes with a blank stare.
SMILE = {'MouthCorner': (6.5, 4.5, 8.5), 'Caninus': (3, -1, 5), 'Cheek': (1, -3, 5), 'Upperlip': (2, .8, 2.2), 'MouthBottom': (2, .8, 2.2), 'EyeBlinkBottom': (0, 0, 2.5), 'OuterEyebrow': (0, 0, 1.2)}
def smile(name, spots, held):
    """Everyone smiles a little, some more than others."""
    much = .45 + .55 * (sum(map(ord, name)) * 37 % 101) / 100
    for joint, (out, back, up) in SMILE.items():
        for side, way in (('R', -1), ('L', 1)):
            for i, w in held.get(side + joint, {}).items(): spots[i] = spots[i] + Vector((way * out, back, up)) * (w * much / 1000)
def lids(spots, held):
    """How far down each point of an eyelid goes when the eye shuts, in metres. The lower lid comes up a little to meet it."""
    way = {}
    for side in 'RL':
        top, low = held[side + 'EyeBlinkTop'], held[side + 'EyeBlinkBottom']; most, least = max(top.values()), max(low.values())
        rim = lambda points, all_: np.median([spots[i].z for i, w in points.items() if w > .85 * all_]); gap = rim(top, most) - rim(low, least)
        for i, w in top.items(): way[i] = way.get(i, 0) + w / most * gap * .84
        for i, w in low.items(): way[i] = way.get(i, 0) - w / least * gap * .2
        print('  eye', side, 'opens', round(gap * 1000, 1), 'mm', len(top), len(low))
    return way

# The picture of a head is mostly scalp and neck. The face gets the middle of the page, so it is sharp from close by, and one eye has a corner to itself.
ACROSS, DOWN = ((0, .34, .66, 1), (0, .22, .78, 1)), ((0, .2, .54, 1), (0, .16, .68, 1))
HEAD, EYE, IRIS = (640, 512), 72, .1
def warped(u, v): return float(np.interp(u, *ACROSS)), float(np.interp(v, *DOWN))
def warp(face, eye):
    out = Image.new('RGBA', HEAD); xs, ys = [[round(at * size) for at in to] for (_, to), size in ((ACROSS, HEAD[0]), (DOWN, HEAD[1]))]
    for i in range(3):
        for j in range(3):
            box = (ACROSS[0][i] * face.width, DOWN[0][j] * face.height, ACROSS[0][i + 1] * face.width, DOWN[0][j + 1] * face.height)
            out.paste(face.resize((xs[i + 1] - xs[i], ys[j + 1] - ys[j]), Image.LANCZOS, box=box), (xs[i], ys[j]))
    box = [(eye[k % 2] + (-.5 if k < 2 else .5) * IRIS) * face.size[k % 2] for k in range(4)]
    out.paste(face.resize((EYE, EYE), Image.LANCZOS, box=[min(max(v, 0), face.size[k % 2]) for k, v in enumerate(box)]), (0, HEAD[1] - EYE)); return out

def body(name, women, bones):
    rig = load(f'{SOURCE}/{name}.fbx'); own, _ = rest(rig)
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH'); data = mesh.data
    data.calc_loop_triangles(); world = mesh.matrix_world
    groups = [bare(g.name) for g in mesh.vertex_groups]
    place = lambda m: Matrix.Translation(m.translation) @ rot(m).to_4x4()
    # Everyone of a kind shares one skeleton, so each body is eased onto it.
    ease = {n: place(bones[n]) @ place(own[n]).inverted() for n in bones if n in own}
    spots, holds = [], []
    for v in data.vertices:
        p = world @ v.co; to = Vector(); sum_ = 0; mine = {}
        for g in v.groups:
            n = groups[g.group]
            if n not in ease or g.weight <= 0: continue
            to += g.weight * (ease[n] @ p); sum_ += g.weight; k = KEEP.index(keeper(n)); mine[k] = mine.get(k, 0) + g.weight
        spots.append(to / sum_ if sum_ else p); holds.append(sorted(mine.items(), key=lambda h: -h[1])[:4] or [(0, 1)])
    held = {}
    for v in data.vertices:
        for g in v.groups:
            if g.weight > .01: held.setdefault(groups[g.group], {})[v.index] = g.weight
    smile(name, spots, held); shut = lids(spots, held)
    balls = {i for side in 'RL' for i, w in held[side + 'Eye'].items() if w > .98 and i not in shut}
    uv = data.uv_layers.active.data; seen = lambda loop: (uv[loop].uv[0], 1 - uv[loop].uv[1])
    triangles, kinds = [], []
    for t in data.loop_triangles:
        k = data.materials[t.material_index].name.split('_')[-1].split('.')[0]; u, v = np.mean([seen(loop) for loop in t.loops], axis=0)
        if k == 'head' and all(i in balls for i in t.vertices): k = 'eye'
        elif k == 'head' and (u < .21 and v > .8 or u < .13 and v > .6): k = 'mouth'  # never opens, and is only kept to close the body for the far levels
        triangles.append(t); kinds.append(k)
    faces = [tuple(t.vertices) for t in triangles]
    front = [min((spots[i].y, seen(loop)) for t, k in zip(triangles, kinds) if k == 'eye' for loop, i in zip(t.loops, t.vertices) if way * spots[i].x > 0)[1] for way in (-1, 1)]
    eye = np.mean(front, axis=0)
    print('  iris', np.round(front, 3).tolist())
    solid = [f for f, k in zip(faces, kinds) if k != 'opacity']
    tree = BVHTree.FromPolygons(spots, solid)
    normals = np.zeros((len(spots), 3))
    for f, k in zip(faces, kinds):
        n = (spots[f[1]] - spots[f[0]]).cross(spots[f[2]] - spots[f[0]])
        for i in f: normals[i] += n
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
    # Vertices that share a place share a normal, or seams would show.
    where = {}
    for i, p in enumerate(spots): where.setdefault(tuple(round(c, 4) for c in p), []).append(i)
    for same in where.values():
        if len(same) > 1:
            n = normals[same].sum(0); l = np.linalg.norm(n)
            if l > .3: normals[same] = n / l
    open_ = shade(spots, normals, tree)
    # Hair cards stick out every way. They are lit as the round head they lie on.
    centre = bones['Head'].translation + Vector((0, 0, .09))
    corners, index, inside = {}, [], []
    for t, k in zip(triangles, kinds):
        for loop, i in zip(t.loops, t.vertices):
            u, v = uv[loop].uv; u, v = (u % 1 if u % 1 or not u else 1), 1 - (v % 1 if v % 1 or not v else 1)
            if k in ('head', 'mouth'): u, v = warped(u, v)
            if k == 'eye':
                a, b = [min(max((at - mid) / IRIS + .5, .02), .98) * EYE for at, mid in zip((u, v), eye)]; u, v = a / HEAD[0], 1 - (EYE - b) / HEAD[1]
            key = (i, round(u, 5), round(v, 5), k)
            if key not in corners: corners[key] = len(corners)
            (inside if k == 'mouth' else index).append(corners[key])
    out = {'position': [], 'normal': [], 'joint': [], 'weight': [], 'uv': [], 'kind': [], 'open': [], 'lid': []}
    for i, u, v, k in corners:
        p = spots[i]; n = Vector(normals[i])
        if k == 'opacity': n = (Vector(p) - centre).normalized()
        out['position'] += [p.x, p.z, -p.y]; out['normal'] += [n.x, n.z, -n.y]; h = holds[i] + [(0, 0)] * (4 - len(holds[i])); s = sum(w for _, w in h)
        out['joint'] += [j for j, _ in h]; out['weight'] += [w / s for _, w in h]; out['uv'] += [u, v]; out['lid'].append(shut.get(i, 0))
        out['kind'].append({'head': 1, 'mouth': 1, 'opacity': 2, 'eye': 5}.get(k, 0)); out['open'].append(float(open_[i]))
    out['index'], out['inside'] = index, inside
    json.dump(out, open(f'{OUT}/{name}.json', 'w'), default=float)
    return {m.name.split('_')[0] for m in data.materials}.pop(), len(index) // 3, eye

# Clothes as pale as skin: where on the picture skin can be at all, as rows from and to and how far in from the side.
BARE = {'Male_Adult_05': [], 'Female_Adult_05': [(0, 296, 325)], 'Male_Adult_01': [(262, 452, 512), (612, 1024, 512)]}
def bareness(clothes, face, name):
    """1 where the picture shows skin, 0 where it shows clothes. Shade, knees, nails and tattoos count as skin when they join on to it."""
    y, x = np.mgrid[0:1024, 0:1024]; side = np.minimum(x, 1023 - x); tone = lambda c: c[..., :2] / (c.sum(-1, keepdims=True) + 1)
    skin = np.median(face[70:130, 100:156].reshape(-1, 3), axis=0); apart = np.linalg.norm(tone(clothes) - tone(skin), axis=-1); lum = clothes.mean(-1) / max(skin.mean(), 1)
    can = np.ones(side.shape, bool) if name not in BARE else sum([(y >= a) & (y < b) & (side < c) for a, b, c in BARE[name]], np.zeros(side.shape, bool))
    sure = can & nd.binary_opening((apart < .036) & (lum > .55) & (lum < 1.6), iterations=3)
    near = can & nd.binary_opening((apart < .075) & (lum > .25) & (lum < 1.7) & (clothes[..., 0] - clothes[..., 2] > 14))
    parts, n = nd.label(near); ids = np.arange(n + 1)
    keep = (nd.mean(sure, parts, ids) > .35) & (nd.sum(near, parts, ids) > 7000); keep[0] = False
    # The hands are always in the same corners.
    hands = (side < 176) & (y < 264 - np.maximum(0, side - 90) * .6) if 'Female' in name else (side < 214) & (y > 866)
    like = sure | keep[parts] | hands & (clothes.max(-1) > 8)
    like = nd.binary_closing(np.pad(like, 20, mode='edge'), iterations=9)[20:-20, 20:-20]
    holes, n = nd.label(~like); small = nd.sum(~like, holes, np.arange(n + 1)) < 2500; small[0] = False
    return like | small[holes]

def printed(clothes):
    """One shirt came with somebody else's cartoon on it. The back of the same shirt covers it, and our own name goes on top."""
    for left, top, right, low, back in ((446, 536, 608, 700, 170), (546, 780, 628, 868, 330)):
        cover = np.zeros(clothes.shape[:2], np.float32); cover[top + 9:low - 9, left + 9:right - 9] = 1; cover = nd.gaussian_filter(cover, 4)[top:low, left:right, None]
        here, other = clothes[top:low, left:right].copy(), clothes[back:back + low - top, left:right]; rim = cover[..., 0] < .3
        clothes[top:low, left:right] = here * (1 - cover) + (other - np.median(other, axis=(0, 1)) + np.median(here[rim], axis=0)).clip(0, 255) * cover
    logo = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/brand-kit/brand/riftn-logo-white.png')).convert('RGBA'); wide = 136; logo = logo.resize((wide, wide * logo.height // logo.width), Image.LANCZOS)
    ink = np.asarray(logo).astype(np.float32)[..., 3:] / 255 * .86; y, x = 596, 512 - wide // 2; under = clothes[y:y + logo.height, x:x + wide]
    clothes[y:y + logo.height, x:x + wide] = under * (1 - ink) + (178 + under * .6) * ink
    return clothes

def picture(name, code, eye):
    """One tall picture: clothes on top, the head and loose hair below. Where alpha is low on the clothes, they can be dyed."""
    size = 1024; page = Image.new('RGBA', (size, size * 3 // 2), (0, 0, 0, 255))
    got = lambda part: Image.open(f'{SOURCE}/{code}_{part}_color.tga')
    clothes = np.asarray(got('body').convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32)
    if name == 'Male_Adult_09': clothes = printed(clothes)
    face = np.asarray(got('head').convert('RGB').resize((256, 256), Image.LANCZOS)).astype(np.float32)
    mask = Image.fromarray((bareness(clothes, face, name) * 255).astype(np.uint8)).filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(2))
    top = Image.fromarray(clothes.astype(np.uint8)).convert('RGBA'); top.putalpha(mask); page.paste(top, (0, 0))
    low = size // 2; wide = 640
    page.paste(warp(got('head').convert('RGBA'), eye), (0, size))
    if os.path.exists(f'{SOURCE}/{code}_opacity_color.tga'):
        hair = got('opacity').convert('RGBA'); flat = np.asarray(hair).astype(np.float32); a = flat[..., 3:] / 255
        # Spreads the hair's colour under its clear parts, or a pale edge shows round every strand.
        small = hair.resize((8, 8), Image.BOX); s = np.asarray(small).astype(np.float32); mean = (np.asarray(hair.convert('RGBa')).reshape(-1, 4)[:, :3].sum(0) / max(flat[..., 3].sum() / 255, 1))
        flat[..., :3] = flat[..., :3] * a + mean * (1 - a); page.paste(Image.fromarray(flat.clip(0, 255).astype(np.uint8), 'RGBA').resize((size - wide, low), Image.LANCZOS), (wide, size))
    page.save(f'{OUT}/{name}.png')

os.makedirs(OUT, exist_ok=True)
if len(sys.argv) > 3 and sys.argv[3] != 'moves':
    kept = json.load(open(f'{OUT}/moves.json'))['rest']
    for name in sys.argv[3:]:
        women = name in WOMEN; bones = {n: Matrix(m) for n, m in kept[0 if women else 1].items()}
        code, count, eye = body(name, women, bones); picture(name, code, eye); print('body', name, code, count, flush=True)
else:
    all_rows, spans, rests = [], [], []
    for women in (True, False):
        rows, span, bones = moves(women)
        for s in span.values(): s[0] += len(all_rows)
        all_rows += rows; spans.append(span); rests.append({n: [list(r) for r in m] for n, m in bones.items()})
    np.asarray(all_rows, np.float32).tofile(f'{OUT}/moves.f32')
    json.dump({'joints': len(KEEP), 'rows': len(all_rows), 'spans': spans, 'people': [*[[n, 0] for n in WOMEN], *[[n, 1] for n in MEN]], 'rest': rests}, open(f'{OUT}/moves.json', 'w'))
