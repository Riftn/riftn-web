"""Chartopia V2 avatar shapes (headless Blender via bpy), used by kit.py.

Builds bodies, heads, clothes and hair with named materials:
skin, face, hair, top, trim, bottom, shoe, sole, hat, metal, eye.
Blender is Z-up, front is -Y; glTF export turns that into Y-up facing +Z.
"""
import bpy, bmesh, math, json, sys, os
from mathutils import Vector, Matrix

OUT=os.environ.get('KIT_OUT', 'out')
LOOKS=[]

# ---------------------------------------------------------------- styles
STYLES = {
    # A: vinyl toy (big head, short body, chunky)
    'vinyl': dict(H=1.0, headR=0.29, head_sx=1.0, head_sz=0.94, jaw=0.10, hip=0.50, torso=0.40, neck=0.05,
                  shW=0.165, hipW=0.085, armU=0.20, armL=0.19, hand=0.075,
                  r_thigh=0.085, r_knee=0.068, r_calf=0.066, r_ankle=0.05, r_pelvis=(0.15, 0.12), r_waist=(0.14, 0.11),
                  r_chest=(0.16, 0.12), r_neck=0.05, r_shoulder=0.07, r_elbow=0.055, r_wrist=0.047, arm_out=0.20,
                  fingers=False, nose=0.0, ears=0.055),
    # B: hero (stylised real proportions, a little heroic)
    'hero': dict(H=1.0, headR=0.138, head_sx=0.88, head_sz=1.06, jaw=0.24, hip=0.92, torso=0.56, neck=0.055,
                 shW=0.19, hipW=0.095, armU=0.30, armL=0.27, hand=0.09,
                 r_thigh=0.088, r_knee=0.058, r_calf=0.062, r_ankle=0.038, r_pelvis=(0.165, 0.115), r_waist=(0.145, 0.10),
                 r_chest=(0.2, 0.13), r_neck=0.055, r_shoulder=0.064, r_elbow=0.048, r_wrist=0.038, arm_out=0.12,
                 fingers=False, drop=0.75, nose=0.013, ears=0.028),
    # C: anime (slender, big eyes, cel shaded)
    'anime': dict(H=1.0, headR=0.15, head_sx=0.92, head_sz=1.0, jaw=0.30, hip=0.86, torso=0.48, neck=0.10,
                  shW=0.17, hipW=0.085, armU=0.27, armL=0.25, hand=0.08,
                  r_thigh=0.085, r_knee=0.056, r_calf=0.062, r_ankle=0.036, r_pelvis=(0.16, 0.115), r_waist=(0.13, 0.095),
                  r_chest=(0.16, 0.11), r_neck=0.042, r_shoulder=0.056, r_elbow=0.042, r_wrist=0.032, arm_out=0.10,
                  fingers=False, drop=0.75, nose=0.008, ears=0.03),
}

MATS = {}
def mat(name):
    m = MATS.get(name)
    if m is None:
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        MATS[name] = m
    return m

def reset():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for c in list(bpy.data.curves):
        bpy.data.curves.remove(c)

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj

def bake(obj, name):
    """Apply all modifiers / convert to a plain mesh object."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    me.transform(obj.matrix_world)
    new = bpy.data.objects.new(name, me)
    link(new)
    bpy.data.objects.remove(obj, do_unlink=True)
    return new

def set_mat(obj, name, smooth=True):
    obj.data.materials.clear()
    obj.data.materials.append(mat(name))
    for p in obj.data.polygons:
        p.use_smooth = smooth
        p.material_index = 0
    return obj

def skin(name, verts, edges, radii, subdiv=2, root=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], edges, [])
    obj = link(bpy.data.objects.new(name, me))
    mod = obj.modifiers.new('skin', 'SKIN')
    mod.branch_smoothing = 0.6
    mod.use_smooth_shade = True
    if not me.skin_vertices:
        me.skin_vertices.new()
    sv = me.skin_vertices[0].data
    for i, r in enumerate(radii):
        if isinstance(r, (int, float)):
            r = (r, r)
        sv[i].radius = r
        sv[i].use_root = (i == root)
    sub = obj.modifiers.new('sub', 'SUBSURF')
    sub.levels = subdiv
    sub.render_levels = subdiv
    return bake(obj, name)

def uvsphere(name, r, seg=32, rings=20, loc=(0, 0, 0), scale=(1, 1, 1)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(loc)
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new(name, me))

def join(objs, name):
    objs = [o for o in objs if o]
    if not objs:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o

def ddir(az, el):
    az, el = math.radians(az), math.radians(el)
    return Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))

# ---------------------------------------------------------------- skeleton
def skeleton(S):
    j = {}
    hip = S['hip']
    j['pelvis'] = Vector((0, 0, hip + 0.02))
    j['waist'] = Vector((0, 0.0, hip + S['torso'] * 0.38))
    j['chest'] = Vector((0, -0.005, hip + S['torso'] * 0.72))
    j['neckB'] = Vector((0, 0.0, hip + S['torso']))
    j['neckT'] = j['neckB'] + Vector((0, -0.005, S['neck']))
    j['head'] = j['neckT'] + Vector((0, -0.01, S['headR'] * S['head_sz'] * 0.78))
    ank = 0.075 if S['headR'] < 0.2 else 0.07
    for side, sx in (('L', 1), ('R', -1)):
        j['hip' + side] = Vector((sx * S['hipW'], 0, hip - 0.02))
        j['knee' + side] = Vector((sx * S['hipW'] * 0.92, -0.012, ank + (hip - ank) * 0.48))
        j['ankle' + side] = Vector((sx * S['hipW'] * 0.86, 0.01, ank))
        j['clav' + side] = Vector((sx * S['shW'] * 0.45, 0.0, j['neckB'].z - 0.012))
        sh = Vector((sx * S['shW'], 0.005, j['neckB'].z - S['r_shoulder'] * S.get('drop', 0.55)))
        j['sh' + side] = sh
        if S.get('tpose'):
            sh = Vector((sx * S['shW'], 0.0, j['neckB'].z - S['r_shoulder'] * 0.9))
            j['sh' + side] = sh
            el = sh + Vector((sx * S['armU'], 0.0, 0.0))
            wr = el + Vector((sx * S['armL'], 0.0, 0.0))
            j['elbow' + side] = el
            j['wrist' + side] = wr
            j['hand' + side] = wr + Vector((sx * S['hand'], 0.0, 0.0))
        else:
            a = S['arm_out']
            el = sh + Vector((sx * math.sin(a) * S['armU'], 0.01, -math.cos(a) * S['armU']))
            wr = el + Vector((sx * math.sin(a * 0.6) * S['armL'], -0.035, -math.cos(a * 0.6) * S['armL']))
            j['elbow' + side] = el
            j['wrist' + side] = wr
            j['hand' + side] = wr + Vector((sx * 0.006, -0.01, -S['hand']))
        j['ball' + side] = Vector((j['ankle' + side].x, -0.09 * S.get('footk', 1), 0.03))
        j['toe' + side] = Vector((j['ankle' + side].x, -0.16 * S.get('footk', 1), 0.03))
    return j

# ---------------------------------------------------------------- body
def body(S, J, sleeveless_skin=True):
    parts = []
    # torso + neck (skin, gets hidden by tops mostly)
    v = [J['pelvis'], J['waist'], J['chest'], J['neckB'], J['neckT']]
    r = [S['r_pelvis'], S['r_waist'], S['r_chest'], (S['r_neck'] * 1.7, S['r_neck'] * 1.35), S['r_neck']]
    parts.append(skin('torso', v, [(0, 1), (1, 2), (2, 3), (3, 4)], r))
    for side in 'LR':
        sx = 1 if side == 'L' else -1
        arm_v = [J['clav' + side], J['sh' + side], J['elbow' + side], J['wrist' + side], J['hand' + side]]
        arm_r = [S['r_shoulder'] * 0.9, S['r_shoulder'], S['r_elbow'], S['r_wrist'], (S['r_wrist'] * 1.25, S['r_wrist'] * 0.7)]
        e = [(0, 1), (1, 2), (2, 3), (3, 4)]
        if S['fingers']:
            wr, hd = J['wrist' + side], J['hand' + side]
            base = wr + (hd - wr) * 0.55
            # thumb
            tb = wr + Vector((0, -S['r_wrist'] * 0.9, -S['hand'] * 0.15))
            tt = tb + Vector((0, -S['hand'] * 0.25, -S['hand'] * 0.4))
            arm_v += [tb, tt]
            arm_r += [S['r_wrist'] * 0.42, S['r_wrist'] * 0.3]
            e += [(3, 5), (5, 6)]
            # fingers as a soft mitten edge: 2 thin branches
            for k, off in enumerate((-0.32, 0.32)):
                fb = hd + Vector((0, off * S['r_wrist'] * 1.6, 0.01))
                ft = fb + Vector((sx * 0.004, -0.004, -S['hand'] * 0.45))
                arm_v += [fb, ft]
                n = len(arm_v)
                arm_r += [S['r_wrist'] * 0.42, S['r_wrist'] * 0.32]
                e += [(4, n - 2), (n - 2, n - 1)]
        else:
            if S.get('tpose'):
                tb = J['wrist' + side] + Vector((sx * S['hand'] * 0.25, -S['r_wrist'] * 0.9, 0.0))
                tt = tb + Vector((sx * S['hand'] * 0.3, -S['hand'] * 0.3, 0.0))
            else:
                tb = J['wrist' + side] + Vector((0, -S['r_wrist'] * 0.9, -S['hand'] * 0.25))
                tt = tb + Vector((0, -S['hand'] * 0.3, -S['hand'] * 0.3))
            arm_v += [tb, tt]
            arm_r += [S['r_wrist'] * 0.5, S['r_wrist'] * 0.4]
            e += [(3, 5), (5, 6)]
            arm_r[4] = (S['r_wrist'] * 1.35, S['r_wrist'] * 0.95)
        parts.append(skin('arm' + side, arm_v, e, arm_r))
        PIECES['arm' + side] = parts[-1].data.copy()
        h, k, a = J['hip' + side], J['knee' + side], J['ankle' + side]
        leg_v = [h, h + (k - h) * 0.45, k, k + (a - k) * 0.3, a]
        leg_r = [S['r_thigh'], S['r_thigh'] * 0.9, S['r_knee'], S['r_calf'], S['r_ankle']]
        parts.append(skin('leg' + side, leg_v, [(0, 1), (1, 2), (2, 3), (3, 4)], leg_r))
        PIECES['leg' + side] = parts[-1].data.copy()
    PIECES['torso'] = parts[0].data.copy()
    for p in parts:
        set_mat(p, 'skin')
    return join(parts, 'body')

PIECES = {}
def garment(name, pieces, matname, off, thick=0.006):
    """pieces: [(piece, [(point, normal), ...])]; keeps the side opposite each normal."""
    objs = []
    for piece, cuts in pieces:
        me = PIECES[piece].copy()
        bm = bmesh.new(); bm.from_mesh(me)
        for co, no in cuts:
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True)
        bm.normal_update()
        for v in bm.verts:
            o = off(v.co) if callable(off) else off
            v.co = v.co + v.normal * o
        bm.to_mesh(me); bm.free()
        ob = link(bpy.data.objects.new(name, me))
        sol = ob.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = thick; sol.offset = -1
        ob = bake(ob, name)
        set_mat(ob, matname)
        objs.append(ob)
    return objs


def head(S, J):
    R = S['headR']
    c = J['head']
    o = uvsphere('head', R, 48, 32, scale=(S['head_sx'], 0.96 if S['headR'] < 0.2 else 0.92, S['head_sz']))
    me = o.data
    for v in me.vertices:
        p = v.co
        t = max(0.0, -p.z / (R * S['head_sz']))          # 0 at middle, 1 at chin
        k = 1 - S['jaw'] * (t ** 1.6)
        p.x *= k
        p.y *= (1 - S['jaw'] * 0.5 * (t ** 1.6))
        if p.z < 0:
            p.y -= S['jaw'] * 0.18 * R * t * t          # chin forward a touch
        # cheeks fuller on the toy look
        if S['headR'] > 0.2 and p.y < 0 and -0.6 < p.z / R < 0.1:
            p.x *= 1.04
        v.co = p + c
    o = set_mat(o, 'face')
    # front projection UV for the face texture; back half reads corner pixel
    me = o.data
    uv = me.uv_layers.new(name='UVMap')
    W = R * S['head_sx'] * 1.0
    Hh = R * S['head_sz'] * 1.0
    for poly in me.polygons:
        front = poly.center.y < c.y - 0.12 * R
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            p = me.vertices[vi].co - c
            if front:
                uv.data[li].uv = (0.5 + p.x / (2 * W), 0.5 + p.z / (2 * Hh))
            else:
                uv.data[li].uv = (0.004, 0.004)
    extra = []
    if S['ears']:
        for sx in (1, -1):
            e = uvsphere('ear', S['ears'], 16, 10, loc=(c.x + sx * R * S['head_sx'] * 0.93, c.y + R * 0.05, c.z - R * 0.08), scale=(0.45, 0.8, 1.0))
            set_mat(e, 'skin')
            extra.append(e)
    if S['nose']:
        n = uvsphere('nose', S['nose'], 16, 10, loc=(c.x, c.y - R * 0.9, c.z - R * 0.2), scale=(0.75, 0.9, 1.5))
        set_mat(n, 'skin')
        extra.append(n)
    return [o] + extra

# ---------------------------------------------------------------- face texture
def face_texture(style, look, path):
    from PIL import Image, ImageDraw, ImageFilter
    N = 1024
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    iris = tuple(int(look.get('eye', '#4a3426')[i:i + 2], 16) for i in (1, 3, 5))
    brow = tuple(int(look.get('hairC', '#2a1d15')[i:i + 2], 16) for i in (1, 3, 5))
    def P(u, v):  # u,v in head-relative -1..1 (x right, z up) -> px
        return (N * (0.5 + u / 2), N * (0.5 - v / 2))
    ink = (24, 16, 14, 255)
    if style == 'vinyl':
        ey, ex, ew, eh = -0.16, 0.34, 0.15, 0.19
    elif style == 'hero':
        ey, ex, ew, eh = -0.04, 0.37, 0.175, 0.105
    else:
        ey, ex, ew, eh = -0.10, 0.36, 0.15, 0.21
    for sx in (-1, 1):
        cx, cy = P(sx * ex, ey)
        w, h = ew * N / 2, eh * N / 2
        layer = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        # sclera
        ld.ellipse([cx - w, cy - h, cx + w, cy + h], fill=(250, 248, 246, 255))
        # iris with gradient rings
        ir = h * (0.92 if style != 'hero' else 1.05)
        irw = ir * (0.86 if style == 'anime' else 0.95)
        icx = cx - sx * w * 0.06
        for k in range(24):
            t = k / 23
            col = tuple(int(iris[i] * (0.45 + 0.75 * t)) if i < 3 else 255 for i in range(4))
            col = tuple(min(255, c) for c in col)
            rr = 1 - t * 0.55
            ld.ellipse([icx - irw * rr, cy - ir * rr + h * 0.05, icx + irw * rr, cy + ir * rr + h * 0.05], fill=col)
        # pupil
        pr = ir * 0.42
        ld.ellipse([icx - pr * 0.9, cy - pr + h * 0.05, icx + pr * 0.9, cy + pr + h * 0.05], fill=(12, 8, 8, 255))
        # catchlights
        ld.ellipse([icx + irw * 0.1, cy - ir * 0.55, icx + irw * 0.55, cy - ir * 0.1], fill=(255, 255, 255, 255))
        ld.ellipse([icx - irw * 0.45, cy + ir * 0.35, icx - irw * 0.22, cy + ir * 0.58], fill=(255, 255, 255, 220))
        # clip to sclera shape
        mask = Image.new('L', (N, N), 0)
        ImageDraw.Draw(mask).ellipse([cx - w, cy - h, cx + w, cy + h], fill=255)
        layer.putalpha(Image.composite(layer.getchannel('A'), Image.new('L', (N, N), 0), mask))
        # upper lid shadow
        sh = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        ImageDraw.Draw(sh).ellipse([cx - w, cy - h * 1.05, cx + w, cy + h * 0.2], fill=(40, 20, 20, 70))
        sh.putalpha(Image.composite(sh.getchannel('A'), Image.new('L', (N, N), 0), mask))
        img.alpha_composite(layer)
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)))
        # lash line (upper) thick, lower thin
        lw = int(N * (0.016 if style != 'hero' else 0.009))
        d.arc([cx - w * 1.04, cy - h * 1.04, cx + w * 1.04, cy + h * 1.04], 190, 350, fill=ink, width=lw)
        if style != 'hero':
            # outer flick
            ox = cx + sx * w * 0.98
            d.line([(ox, cy - h * 0.25), (ox + sx * w * 0.28, cy - h * 0.6)], fill=ink, width=int(lw * 0.8))
        d.arc([cx - w * 0.9, cy - h * 0.95, cx + w * 0.9, cy + h * 0.98], 30, 150, fill=(60, 35, 30, 150), width=max(2, lw // 4))
        # brow
        bw = int(N * (0.018 if style == 'hero' else 0.013))
        by = cy - h - N * (0.05 if style != 'hero' else 0.035)
        d.line([(cx - sx * w * 0.9, by + N * 0.008), (cx, by - N * 0.008), (cx + sx * w * 0.95, by + N * 0.004)],
               fill=brow + (255,), width=bw, joint='curve')
    # blush
    if style != 'hero':
        bl = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        bd = ImageDraw.Draw(bl)
        for sx in (-1, 1):
            cx, cy = P(sx * 0.48, ey - eh - 0.12)
            bd.ellipse([cx - 60, cy - 30, cx + 60, cy + 30], fill=(255, 110, 110, 70))
        img.alpha_composite(bl.filter(ImageFilter.GaussianBlur(18)))
    # mouth
    mz = {'vinyl': -0.55, 'hero': -0.52, 'anime': -0.52}[style]
    mw = {'vinyl': 0.11, 'hero': 0.15, 'anime': 0.07}[style]
    cx, cy = P(0, mz)
    if style == 'vinyl':
        d.chord([cx - mw * N / 2, cy - N * 0.045, cx + mw * N / 2, cy + N * 0.04], 0, 180, fill=(110, 40, 45, 255))
        d.chord([cx - mw * N / 4, cy + N * 0.005, cx + mw * N / 4, cy + N * 0.035], 0, 180, fill=(235, 120, 125, 255))
    else:
        d.arc([cx - mw * N / 2, cy - N * 0.03, cx + mw * N / 2, cy + N * 0.02], 20, 160, fill=(120, 55, 55, 255), width=int(N * 0.007))
        if style == 'hero':
            # lower lip hint + nose shadow
            lip = Image.new('RGBA', (N, N), (0, 0, 0, 0))
            ImageDraw.Draw(lip).ellipse([cx - 30, cy + 8, cx + 30, cy + 26], fill=(150, 70, 70, 60))
            img.alpha_composite(lip.filter(ImageFilter.GaussianBlur(5)))
    img.save(path)

# ---------------------------------------------------------------- clothes
def grow(r, k=1.12, a=0.012):
    if isinstance(r, tuple):
        return (r[0] * k + a, r[1] * k + a)
    return r * k + a

def top(S, J, kind):
    parts = []
    Z = Vector((0, 0, 1))
    off = {'tee': 0.011, 'jacket': 0.017, 'hoodie': 0.028}[kind]
    hemz = J['pelvis'].z + (0.03 if kind == 'tee' else -0.035)
    neck = (J['neckB'] + Vector((0, 0, -0.012 if kind == 'tee' else 0.004)), Z)
    pcs = [('torso', [neck, (Vector((0, 0, hemz)), -Z)])]
    for side in 'LR':
        sh, el, wr = J['sh' + side], J['elbow' + side], J['wrist' + side]
        if kind == 'tee':
            p = sh + (el - sh) * 0.55; n = (el - sh).normalized()
        else:
            p = el + (wr - el) * 0.86; n = (wr - el).normalized()
        pcs.append(('arm' + side, [(p, n)]))
    def offs(co):
        # looser low on the body for hoodies, a little drape
        return off * (1.0 + (0.35 if kind == 'hoodie' and co.z < J['waist'].z else 0))
    parts += garment('top', pcs, 'top', offs)
    nr = (S['r_neck'] * 1.5, S['r_neck'] * 1.3)
    if kind == 'tee':
        cl = skin('collar', [J['neckB'] + Vector((0, 0, -0.016)), J['neckB'] + Vector((0, 0, -0.004))], [(0, 1)], [grow(nr, 1.1, 0.01), grow(nr, 1.0, 0.008)], subdiv=2)
        set_mat(cl, 'trim'); parts.append(cl)
    else:
        for side in 'LR':
            el, wr = J['elbow' + side], J['wrist' + side]
            cf = skin('cuff', [el + (wr - el) * 0.8, el + (wr - el) * 0.93], [(0, 1)], [grow(S['r_wrist'], 1.25, off * 0.9), grow(S['r_wrist'], 1.15, off * 0.7)], subdiv=2)
            set_mat(cf, 'trim'); parts.append(cf)
        hb = skin('hem', [J['pelvis'] + Vector((0, 0, -0.05 if kind == 'hoodie' else -0.045)), J['pelvis'] + Vector((0, 0, -0.012))], [(0, 1)],
                  [grow(S['r_pelvis'], 1.0, off * 1.1), grow(S['r_pelvis'], 1.0, off * 1.2)], subdiv=2)
        set_mat(hb, 'trim'); parts.append(hb)
    if kind == 'hoodie':
        R = S['headR']
        hood = uvsphere('hood', 1, 32, 16, loc=(0, 0, 0))
        bm = bmesh.new(); bm.from_mesh(hood.data)
        bmesh.ops.delete(bm, geom=[v_ for v_ in bm.verts if v_.co.y < -0.15 or v_.co.z > 0.55], context='VERTS')
        bm.to_mesh(hood.data); bm.free()
        k = S['r_chest'][0]
        hood.scale = (k * 0.85, k * 0.7, k * 0.55)
        hood.location = J['neckB'] + Vector((0, k * 0.35, k * 0.12))
        hood.rotation_euler = (math.radians(-25), 0, 0)
        sol = hood.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = 0.12; sol.offset = 0
        sub = hood.modifiers.new('sub', 'SUBSURF'); sub.levels = 1
        hood = bake(hood, 'hood')
        set_mat(hood, 'top')
        parts.append(hood)
        # pocket
        pk = uvsphere('pocket', 1, 24, 12)
        pk.scale = (S['r_waist'][0] * 0.75, 0.02, S['torso'] * 0.12)
        pk.location = J['pelvis'] + Vector((0, -S['r_waist'][1] - off * 1.3 - 0.006, S['torso'] * 0.12))
        pk = bake(pk, 'pocket'); set_mat(pk, 'trim'); parts.append(pk)
        # drawstrings
        for sx in (-1, 1):
            ds = skin('string', [J['neckB'] + Vector((sx * 0.025, -S['r_chest'][1] * 1.05, -0.02)),
                                 J['neckB'] + Vector((sx * 0.03, -S['r_chest'][1] * 1.18, -S['torso'] * 0.28))], [(0, 1)], [0.006, 0.006], subdiv=1)
            set_mat(ds, 'sole'); parts.append(ds)
    if kind == 'jacket':
        # collar ring + zip line
        col = skin('collar', [J['neckB'] + Vector((0, 0.0, -0.005)), J['neckB'] + Vector((0, 0.004, 0.045))], [(0, 1)],
                   [grow(nr, 1.12, 0.012), grow((S['r_neck'], S['r_neck']), 1.25, 0.01)], subdiv=2)
        set_mat(col, 'trim'); parts.append(col)
        zp = skin('zip', [J['pelvis'] + Vector((0, -S['r_pelvis'][1] - off - 0.004, -0.02)), J['waist'] + Vector((0, -S['r_waist'][1] - off - 0.006, 0)), J['chest'] + Vector((0, -S['r_chest'][1] - off - 0.005, 0.0)), J['neckB'] + Vector((0, -S['r_neck'] * 1.35 - off - 0.004, 0.0))], [(0, 1), (1, 2), (2, 3)], [0.005] * 4, subdiv=1)
        set_mat(zp, 'metal'); parts.append(zp)
    return parts

def bottom(S, J, kind):
    parts = []
    if kind == 'skirt':
        sk = bpy.data.meshes.new('skirt')
        bm = bmesh.new()
        top_r = grow(S['r_waist'], 1.08)
        bmesh.ops.create_cone(bm, cap_ends=False, segments=32, radius1=S['r_pelvis'][0] * 1.9, radius2=top_r[0], depth=S['hip'] * 0.42)
        bm.to_mesh(sk); bm.free()
        o = link(bpy.data.objects.new('skirt', sk))
        o.scale = (1, top_r[1] / top_r[0] * 1.15, 1)
        o.location = J['pelvis'] + Vector((0, 0, -S['hip'] * 0.12))
        sol = o.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = 0.008
        sub = o.modifiers.new('sub', 'SUBSURF'); sub.levels = 2
        o = bake(o, 'skirt'); set_mat(o, 'bottom'); parts.append(o)
        return parts
    Z = Vector((0, 0, 1))
    pcs = [('torso', [(J['waist'] + Vector((0, 0, -0.02)), Z)])]
    for side in 'LR':
        h, k, a = J['hip' + side], J['knee' + side], J['ankle' + side]
        if kind == 'shorts':
            pcs.append(('leg' + side, [(h + (k - h) * 0.8, (k - h).normalized())]))
        else:
            pcs.append(('leg' + side, [(a + Vector((0, 0, 0.035)), -Z)]))
    def offs(co):
        if co.z > J['pelvis'].z + 0.01:
            return 0.008
        if kind == 'shorts':
            return 0.02 + max(0, (J['pelvis'].z - co.z)) * 0.12
        # joggers: roomy thigh, tapering to the cuff
        return 0.012 + max(0.0, min(1.0, (co.z - J['ankleL'].z) / (J['hipL'].z - J['ankleL'].z))) * 0.012
    parts += garment('bottom', pcs, 'bottom', offs)
    if kind != 'shorts':
        for side in 'LR':
            a = J['ankle' + side]
            cf = skin('pcuff', [a + Vector((0, 0, 0.012)), a + Vector((0, 0, 0.045))], [(0, 1)], [grow(S['r_ankle'], 1.2, 0.016), grow(S['r_ankle'], 1.15, 0.016)], subdiv=2)
            set_mat(cf, 'trim'); parts.append(cf)
    # waistband
    wb = skin('band', [J['waist'] + Vector((0, 0, -0.045)), J['waist'] + Vector((0, 0, -0.005))], [(0, 1)],
              [grow(S['r_waist'], 1.08, 0.016), grow(S['r_waist'], 1.06, 0.016)], subdiv=2)
    set_mat(wb, 'trim'); parts.append(wb)
    return parts

def shoes(S, J):
    parts = []
    toy = S['headR'] > 0.2
    L = 0.19 if toy else 0.24
    rr = S['r_ankle'] * (1.9 if toy else 1.75)
    for side in 'LR':
        a = J['ankle' + side]
        heel = Vector((a.x, a.y + rr * 0.55, rr * 0.75))
        ball = Vector((a.x, a.y - L * 0.45, rr * 0.7))
        toe = Vector((a.x, a.y - L * 0.72, rr * 0.62))
        col = Vector((a.x, a.y + 0.005, a.z + rr * 0.55))
        s = skin('shoe', [col, Vector((a.x, a.y, rr * 0.95)), heel, ball, toe], [(0, 1), (1, 2), (1, 3), (3, 4)],
                 [(rr * 0.85, rr * 0.85), (rr * 1.0, rr * 1.0), (rr * 0.8, rr * 0.75), (rr * 0.95, rr * 0.65), (rr * 0.7, rr * 0.5)])
        set_mat(s, 'shoe'); parts.append(s)
        # sole: a rounded slab under it
        sole = skin('sole', [Vector((a.x, a.y + rr * 0.35, 0.03)), Vector((a.x, a.y - L * 0.62, 0.03))], [(0, 1)],
                    [(rr * 1.05, 0.03), (rr * 0.95, 0.03)], subdiv=2)
        set_mat(sole, 'sole'); parts.append(sole)
    return parts

# ---------------------------------------------------------------- hair
LOCKW = [1.0]
def lock(name, pts, w0, w1=0.0, res=4, both=False):
    w0 *= LOCKW[0]; w1 *= LOCKW[0]
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.resolution_u = res
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 1
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    n = len(pts)
    for i, p in enumerate(pts):
        bp = sp.bezier_points[i]
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
        t = i / (n - 1)
        bp.radius = (w0 * math.sin(math.pi * (0.12 + 0.8 * t)) ** 0.7) if both else (w0 * (1 - t) ** 0.9 + w1 * t)
    o = link(bpy.data.objects.new(name, cu))
    return o

def surface_path(c, R, a0, e0, a1, e1, lift0=1.02, lift1=1.1, n=5, sag=0.0):
    pts = []
    for i in range(n):
        t = i / (n - 1)
        az = a0 + (a1 - a0) * t
        el = e0 + (e1 - e0) * t
        rr = R * (lift0 + (lift1 - lift0) * t + math.sin(t * math.pi) * 0.06)
        p = c + ddir(az, el) * rr
        p.z -= sag * t * t
        pts.append(p)
    return pts

def scalp(S, J, front_el, back_el, scale=1.03, bump=None):
    c = J['head']; R = S['headR']
    o = uvsphere('scalp', R * scale, 48, 32, scale=(S['head_sx'] * 1.0, 0.96 if R < 0.2 else 0.93, S['head_sz']))
    bm = bmesh.new(); bm.from_mesh(o.data)
    kill = []
    for v in bm.verts:
        L = v.co.length
        d = v.co.normalized()
        az = math.degrees(math.atan2(d.x, -d.y))
        el = math.degrees(math.asin(max(-1, min(1, d.z))))
        lim = front_el + (back_el - front_el) * (1 - math.cos(math.radians(az))) / 2
        if el < lim - 12:
            kill.append(v)
        elif el < lim:
            nd = ddir(az, lim)
            v.co = Vector((nd.x * v.co.length, nd.y * v.co.length, nd.z * v.co.length))
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    if bump:
        for v in bm.verts:
            v.co = v.co * bump(v.co.normalized())
    bm.to_mesh(o.data); bm.free()
    for v in o.data.vertices:
        v.co = v.co + c
    sol = o.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = R * 0.03; sol.offset = 1
    o = bake(o, 'scalp')
    return set_mat(o, 'hair')

def arc_path(c, R, d0, d1, lift0=1.02, lift1=1.1, n=6, bulge=0.06):
    pts = []
    d0 = d0.normalized(); d1 = d1.normalized()
    ang = d0.angle(d1)
    for i in range(n):
        t = i / (n - 1)
        if ang < 1e-4:
            d = d0
        else:
            d = (d0 * math.sin((1 - t) * ang) + d1 * math.sin(t * ang)) / math.sin(ang)
        rr = R * (lift0 + (lift1 - lift0) * t + math.sin(t * math.pi) * bulge)
        pts.append(c + d * rr)
    return pts

def hair(S, J, kind):
    c = J['head'] + Vector((0, 0.0, 0.0)); R = S['headR'] * (S['head_sz'] + S['head_sx']) / 2
    parts = []
    toy = S['headR'] > 0.2
    if kind == 'none':
        return parts
    if kind == 'buzz':
        parts.append(scalp(S, J, 32, -35, 1.012))
        return parts
    if kind == 'quiff':
        parts.append(scalp(S, J, 26, -34, 1.03))
        for row, el in enumerate((40, 55, 70)):
            for i in range(-3, 4):
                d0 = ddir(180 + i * 16, 30 + row * 8)
                d1 = ddir(i * 9 + 6, 42 + row * 4)
                pts = arc_path(c, R, d0, d1, 1.02, 1.2 + 0.04 * (2 - row), 7, 0.08 + row * 0.03)
                pts.append(pts[-1] + Vector((R * 0.03, -R * 0.06, R * 0.1)))
                parts.append(lock('q', pts, R * 0.13, R * 0.0, both=True))
        for sx in (-1, 1):
            for i in range(5):
                az = sx * (55 + i * 22)
                pts = arc_path(c, R, ddir(az * 0.8, 46), ddir(az + sx * 28, 6), 1.04, 1.04, 5, 0.02)
                parts.append(lock('s', pts, R * 0.07, R * 0.01, both=True))
    elif kind == 'bob':
        parts.append(scalp(S, J, 34, -50, 1.03))
        # bangs
        for i in range(9):
            az = -48 + i * 12
            pts = surface_path(c, R, az * 0.3, 85, az, 18 if abs(az) < 30 else 6, 1.02, 1.1, 5)
            parts.append(lock('b', pts, R * 0.17, R * 0.04))
        # sides + back, curling under at the jaw
        for i in range(16):
            az = 60 + i * 15.0
            pts = surface_path(c, R, az * 0.5, 80, az, -42, 1.03, 1.16, 6, sag=0.0)
            end = pts[-1]
            pts.append(end + (c - end).normalized() * R * 0.12 + Vector((0, 0, -R * 0.04)))
            parts.append(lock('s', pts, R * 0.2, R * 0.05))
            pts2 = surface_path(c, R, -az * 0.5, 80, -az, -42, 1.03, 1.16, 6)
            end = pts2[-1]
            pts2.append(end + (c - end).normalized() * R * 0.12 + Vector((0, 0, -R * 0.04)))
            parts.append(lock('s', pts2, R * 0.2, R * 0.05))
    elif kind == 'crop':
        fwd = ddir(0, 50)
        parts.append(scalp(S, J, 24, -36, 1.03, lambda d: 1.0 + 0.16 * max(0.0, d.dot(fwd)) ** 2))
        import random
        rnd = random.Random(7)
        for i in range(26):
            az = rnd.uniform(-60, 60) if i < 14 else rnd.uniform(-150, 150)
            el = rnd.uniform(48, 80) if i < 14 else rnd.uniform(30, 70)
            d0 = ddir(az, el - 14)
            d1 = ddir(az * 0.8, el + 6)
            pts = arc_path(c, R, d0, d1, 1.03, 1.2 + (0.06 if i < 14 else 0), 4, 0.05)
            parts.append(lock('c', pts, R * 0.09, 0.0, both=True))
    elif kind == 'spiky':
        parts.append(scalp(S, J, 30, -40, 1.03))
        for i in range(7):
            az = -45 + i * 15
            pts = surface_path(c, R, az * 0.4, 80, az * 1.1, 8, 1.03, 1.12, 5)
            parts.append(lock('b', pts, R * 0.16, R * 0.0))
        import random
        rnd = random.Random(4)
        for i in range(22):
            az = 50 + i * (260 / 21)
            el0 = 75
            el1 = rnd.uniform(-10, 25)
            pts = surface_path(c, R, az * 0.7, el0, az, el1, 1.04, 1.3, 5)
            parts.append(lock('s', pts, R * 0.2, 0.0))
        for i in range(6):
            az = i * 60
            pts = [c + ddir(az, 60) * R * 1.0, c + ddir(az + 10, 75) * R * 1.25, c + ddir(az + 20, 70) * R * 1.45]
            parts.append(lock('t', pts, R * 0.18, 0.0))
    elif kind == 'long':
        parts.append(scalp(S, J, 34, -50, 1.03))
        for i in range(9):
            az = -48 + i * 12
            pts = surface_path(c, R, az * 0.3, 85, az, 14 if abs(az) < 30 else 2, 1.02, 1.1, 5)
            parts.append(lock('b', pts, R * 0.15, R * 0.02))
        drop = S['torso'] * 0.8
        for sx in (-1, 1):
            for k, az in enumerate((62, 74)):
                pts = surface_path(c, R, sx * az * 0.5, 82, sx * az, -10, 1.03, 1.12, 4)
                end = pts[-1]
                pts.append(end + Vector((sx * R * 0.05, -R * 0.05, -R * 0.6)))
                pts.append(end + Vector((sx * R * 0.08, -R * 0.02, -R * 1.2 - k * R * 0.2)))
                parts.append(lock('f', pts, R * 0.17, R * 0.02))
        for i in range(16):
            az = 95 + i * (170 / 15)
            pts = surface_path(c, R, az * 0.6, 80, az, -30, 1.03, 1.14, 5)
            end = pts[-1]
            out = Vector((end.x - c.x, end.y - c.y, 0)).normalized()
            pts.append(end + out * R * 0.12 + Vector((0, 0, -drop * 0.5)))
            pts.append(end + out * R * 0.1 + Vector((0, 0.02, -drop)))
            parts.append(lock('l', pts, R * 0.22, R * 0.03))
    elif kind == 'puffs':
        parts.append(scalp(S, J, 30, -45, 1.04))
        for sx in (-1, 1):
            p = uvsphere('puff', R * 0.42, 24, 16, loc=c + Vector((sx * R * 0.72, R * 0.15, R * 0.78)))
            dm = p.modifiers.new('disp', 'DISPLACE')
            tex = bpy.data.textures.new('cl', 'CLOUDS'); tex.noise_scale = 0.05
            dm.texture = tex; dm.strength = R * 0.06
            p = bake(p, 'puff'); set_mat(p, 'hair'); parts.append(p)
    for i, p in enumerate(parts):
        if p.type == 'CURVE':
            parts[i] = bake(p, 'lock')
            set_mat(parts[i], 'hair')
    return parts

def hat(S, J, kind):
    c = J['head']; R = S['headR']
    parts = []
    if kind == 'cap':
        d = uvsphere('cap', R * 1.07, 40, 24, scale=(S['head_sx'] * 1.0, 0.97, S['head_sz'] * 0.95))
        bm = bmesh.new(); bm.from_mesh(d.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < R * 0.12], context='VERTS')
        bm.to_mesh(d.data); bm.free()
        d.location = c + Vector((0, 0.0, 0.0)); d.rotation_euler = (math.radians(-8), 0, 0)
        sol = d.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = R * 0.04
        d = bake(d, 'cap'); set_mat(d, 'hat'); parts.append(d)
        b = uvsphere('brim', 1, 32, 8)
        bm = bmesh.new(); bm.from_mesh(b.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > 0.1], context='VERTS')
        bm.to_mesh(b.data); bm.free()
        b.scale = (R * 0.82, R * 0.95, R * 0.05)
        b.location = c + Vector((0, -R * 0.62, R * 0.2)); b.rotation_euler = (math.radians(-10), 0, 0)
        sub = b.modifiers.new('sub', 'SUBSURF'); sub.levels = 1
        b = bake(b, 'brim'); set_mat(b, 'hat'); parts.append(b)
        btn = uvsphere('btn', R * 0.08, 12, 8, loc=c + Vector((0, R * 0.08, R * 1.02)), scale=(1, 1, 0.5))
        set_mat(btn, 'trim'); parts.append(btn)
    elif kind == 'beanie':
        d = uvsphere('beanie', R * 1.1, 40, 24, scale=(S['head_sx'], 0.98, S['head_sz'] * 1.08))
        bm = bmesh.new(); bm.from_mesh(d.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < R * 0.05], context='VERTS')
        bm.to_mesh(d.data); bm.free()
        d.location = c + Vector((0, R * 0.04, R * 0.02)); d.rotation_euler = (math.radians(-12), 0, 0)
        sol = d.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = R * 0.05
        d = bake(d, 'beanie'); set_mat(d, 'hat'); parts.append(d)
        rot = Matrix.Rotation(math.radians(-12), 3, 'X')
        cuff = skin('cuff', [c + rot @ Vector((0, R * 0.04, R * 0.04)), c + rot @ Vector((0, R * 0.04, R * 0.3))], [(0, 1)],
                    [(R * S['head_sx'] * 1.1, R * 1.0), (R * S['head_sx'] * 1.08, R * 0.98)], subdiv=2)
        set_mat(cuff, 'trim'); parts.append(cuff)
    elif kind == 'phones':
        band = bpy.data.meshes.new('band')
        bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=False, segments=48, radius=R * 1.12)
        bm.to_mesh(band); bm.free()
        o = link(bpy.data.objects.new('band', band))
        o.rotation_euler = (0, math.radians(90), 0)
        o.location = c + Vector((0, R * 0.05, 0.0))
        bm = bmesh.new(); bm.from_mesh(band)
        bm.to_mesh(band); bm.free()
        o.data.vertices.foreach_set
        cu = bpy.data.curves.new('bandc', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = R * 0.05; cu.bevel_resolution = 3
        sp = cu.splines.new('POLY')
        pts = [c + Vector((math.cos(a) * R * S['head_sx'] * 1.12, R * 0.04, math.sin(a) * R * S['head_sz'] * 1.12)) for a in [math.radians(x) for x in range(-5, 186, 8)]]
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (p.x, p.y, p.z, 1)
        bpy.data.objects.remove(o, do_unlink=True)
        bo = link(bpy.data.objects.new('bandc', cu)); bo = bake(bo, 'band'); set_mat(bo, 'hat'); parts.append(bo)
        for sx in (-1, 1):
            cup = skin('cup', [c + Vector((sx * R * S['head_sx'] * 0.98, R * 0.04, -R * 0.08)), c + Vector((sx * R * S['head_sx'] * 1.16, R * 0.04, -R * 0.08))], [(0, 1)],
                       [(R * 0.34, R * 0.34), (R * 0.3, R * 0.3)], subdiv=2)
            set_mat(cup, 'hat'); parts.append(cup)
            ring = skin('ring', [c + Vector((sx * R * S['head_sx'] * 1.16, R * 0.04, -R * 0.08)), c + Vector((sx * R * S['head_sx'] * 1.2, R * 0.04, -R * 0.08))], [(0, 1)],
                        [(R * 0.2, R * 0.2), (R * 0.18, R * 0.18)], subdiv=2)
            set_mat(ring, 'trim'); parts.append(ring)
    return parts

def chain(S, J):
    cu = bpy.data.curves.new('chain', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.006; cu.bevel_resolution = 2
    sp = cu.splines.new('NURBS')
    rx, ry = grow(S['r_chest'], 1.0, 0.03)
    pts = []
    for k in range(17):
        a = math.radians(-180 + k * (360 / 16))
        x = math.sin(a) * rx * 0.55
        y = -math.cos(a) * ry * 0.85
        z = J['neckB'].z - 0.015 - max(0, math.cos(a)) * S['torso'] * 0.18
        pts.append((x, y, z))
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
    sp.use_cyclic_u = True; sp.order_u = 3
    o = link(bpy.data.objects.new('chain', cu))
    o = bake(o, 'chain'); set_mat(o, 'metal')
    return [o]

def build(look):
    reset()
    MATS.clear()
    S = STYLES[look['style']]
    LOCKW[0] = {'vinyl': 1.0, 'hero': 1.75, 'anime': 1.3}[look['style']]
    J = skeleton(S)
    objs = [body(S, J)] + head(S, J)
    objs += top(S, J, look.get('top', 'tee'))
    objs += bottom(S, J, look.get('bottom', 'joggers'))
    objs += shoes(S, J)
    objs += hair(S, J, look.get('hair', 'bob'))
    if look.get('hat'):
        objs += hat(S, J, look['hat'])
    if look.get('chain'):
        objs += chain(S, J)
    # scale so the figure stands ~1.75 tall
    zmax = max((o.matrix_world @ Vector(b)).z for o in objs if o for b in o.bound_box)
    k = look.get('height', 1.75) / zmax
    for o in objs:
        if o:
            o.data.transform(Matrix.Scale(k, 4))
    face_texture(look['style'], look, os.path.join(OUT, look['id'] + '-face.png'))
    bpy.ops.object.select_all(action='SELECT')
    path = os.path.join(OUT, look['id'] + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_materials='EXPORT', export_image_format='NONE', export_yup=True)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o and o.type == 'MESH')
    print('BUILT', look['id'], 'tris', tris, 'bytes', os.path.getsize(path))

