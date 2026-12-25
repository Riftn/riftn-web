"""Builds the square in Blender, works out how the light falls, and writes it down as numbers for pack.mjs.

    python3 bake.py <folder with the downloads> <folder to write to> [hall] [ground] [look]
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector
from PIL import Image
from hall import hall
from grounds import *
from shapes import *

SOURCE, OUT, *JOBS = sys.argv[1:]; os.makedirs(OUT, exist_ok=True)
seed = [29]
def roll(): seed[0] = (seed[0] * 1664525 + 1013904223) % 4294967296; return seed[0] / 4294967296
there = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
spot = lambda x, y, z: Vector((x, -z, y))
WARM, GOLD, COOL = (1, .56, .25), (1, .66, .36), (.62, .86, 1)

bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; put = scene.collection.objects.link


def material(name, color, light=0, bright=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nodes, link = m.node_tree.nodes, m.node_tree.links.new; nodes.clear(); out = nodes.new('ShaderNodeOutputMaterial')
    if light: e = nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*color, 1); e.inputs[1].default_value = light; link(e.outputs[0], out.inputs[0]); return m
    d = nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*color, 1); link(d.outputs[0], out.inputs[0])
    if bright:  # shows its light undimmed to the camera, and passes on what a real one would
        mix, path = nodes.new('ShaderNodeMix'), nodes.new('ShaderNodeLightPath'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = (*color, 1); mix.inputs[7].default_value = (*bright, 1); link(path.outputs['Is Camera Ray'], mix.inputs[0]); link(mix.outputs[2], d.inputs[0])
    return m


def mesh(name, points, faces, mats, which=None, smooth=False):
    data = bpy.data.meshes.new(name); data.from_pydata(there(points).tolist(), [], faces.tolist())
    for m in mats: data.materials.append(m)
    if which is not None: data.polygons.foreach_set('material_index', which.astype(np.int32))
    o = bpy.data.objects.new(name, data); put(o); return o


def lamp(at, power, color, size=.15, to=None, wide=80, soft=.8):
    l = bpy.data.lights.new('l', 'SPOT' if to else 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = size; o = bpy.data.objects.new('l', l); o.location = spot(*at)
    if to: l.spot_size = math.radians(wide); l.spot_blend = soft; o.rotation_euler = (spot(*to) - spot(*at)).to_track_quat('-Z', 'Y').to_euler()
    put(o)


# ---------------------------------------------------------------- the shapes
kit = hall()
for i, (p, *rest) in enumerate(kit.parts): kit.parts[i] = (p + V(0, 0, HALL), *rest)
edges(kit); P, N, U, M, F = kit.merged()
# Nobody can walk behind the building, so whatever faces away from every place to stand is dropped.
eyes = np.array([(x, y, z) for a in np.arange(24) / 24 * math.tau for x, z in [ring(1.02, a)] for y in (.4, 9)] + [(0, 9, 10)]); C = P[F]; face = np.cross(C[:, 1] - C[:, 0], C[:, 2] - C[:, 0]); mid = C.mean(1)
seen = np.zeros(len(F), bool)
for e in eyes: seen |= ((e - mid) * face).sum(1) > 0
F = F[seen]; used = np.unique(F); back = np.zeros(len(P), int); back[used] = np.arange(len(used)); P, N, U, M, F = P[used], N[used], U[used], M[used], back[F]
print('stone', len(P), 'points', len(F), 'triangles', flush=True)
colors = [(.5, .43, .33), (.56, .5, .41), (.27, .26, .27), (.09, .1, .12), (.14, .3, .26), (.02, .02, .022), (1, .55, .2), (.12, .06, .03), (.28, .18, .07), (1, .7, .4), (.05, .09, .03)]
mats = [material(str(i), c, light=(2.2 if i == GLASS else 9 if i == BULB else 0)) for i, c in enumerate(colors)]
stone = mesh('stone', P, F, mats, M[F[:, 0]])
gp, gf = ground(); floor = mesh('floor', gp, gf, [material('floor', (.13, .13, .12), bright=(.8, .8, .8))])
green = material('green', (.05, .09, .03)); wood = trees(roll); json.dump(dict(trees=wood, lamps=[(round(x, 2), round(z, 2)) for x, z in LAMPS], benches=[[round(v, 3) for v in b] for b in BENCHES], pots=[[round(v, 3) for v in b] for b in POTS], field=FIELD, hall=HALL), open(f'{OUT}/plan.json', 'w'))
crowns = []
for x, y, z, s, _, near in wood:
    if not near: continue
    for dx, dy, dz, r in ((0, 6.6, 0, 2.3), (1.5, 5.4, .6, 1.7), (-1.4, 5.2, -.8, 1.8), (.2, 5.2, 1.6, 1.6)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r * s * .86, location=spot(x + dx * s, y + dy * s, z + dz * s)); bpy.context.object.data.materials.append(green); crowns.append(bpy.context.object)

# ---------------------------------------------------------------- the lights
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; nodes, link = world.node_tree.nodes, world.node_tree.links.new
sky = bpy.data.images.load(f'{SOURCE}/sky.exr'); env = nodes.new('ShaderNodeTexEnvironment'); env.image = sky; link(env.outputs[0], nodes['Background'].inputs[0]); way, turn = nodes.new('ShaderNodeTexCoord'), nodes.new('ShaderNodeMapping'); turn.inputs['Rotation'].default_value[2] = -math.pi / 2; link(way.outputs['Generated'], turn.inputs[0]); link(turn.outputs[0], env.inputs[0]); nodes['Background'].inputs[1].default_value = 1
for x, z in LAMPS: lamp((x, 3.95 + (0 if np.hypot(x / RX, (z - MIDDLE) / RZ) < 1.03 else float(rise(np.array(x), np.array(z)))), z), 760, GOLD, .16)
H = HALL
for x in (-8.1, -4.95, -1.8, 1.8, 4.95, 8.1): lamp((x, 2.12, H + 5.0), 260, WARM, .1, (x, 9, H + 4.05), 64); lamp((x, 2.12, H + .75), 130, WARM, .1, (x, 9, H), 90)
for x in (0, -5.2, 5.2): lamp((x, 9.6, H + 2.4), 170, GOLD, .3)
for x in (-14.6, -12.2, -10.5, 10.5, 12.2, 14.6): lamp((x, .5, H + 1.9), 620, WARM, .1, (x, 9.5, H), 76)
for s in (-1, 1):
    for x in (15.9, 18.9, 22.4, 25.3): lamp((s * x, .5, H - .5), 460, WARM, .1, (s * x, 8, H - 2.2), 80)
    lamp((s * 12.3, 3.1, H + 9), 160, GOLD, .15); lamp((s * 11.35, 2.3, H + 5.2), 220, GOLD, .12)
    lamp((s * 5.2, 13.3, H + 5.45), 330, WARM, .1, (s * 2.2, 16.2, H + 4.4), 120); lamp((s * 12, 13.3, H + .5), 45, WARM, .1, (s * 10, 16, H - 2), 110); lamp((s * 1.6, 13.3, H + 5.45), 200, WARM, .1, (s * .5, 16.5, H + 4.4), 120)
    for z in (-3.2,): lamp((s * 4.6, 13.8, H + z), 1100, WARM, .12, (s * 1.8, 22, H - 4.1), 62)
    lamp((s * 6.6, 14.2, H - 7.5), 700, WARM, .12, (s * 3.4, 21, H - 7.5), 70)
lamp((0, 16.8, H - 2.2), 520, WARM, .12, (0, 22, H - 4.2), 95)
top = 11.4 + 1.6 + 3.3 + 6.4 + 1.24
for i in range(8): a = (i + .5) / 8 * math.tau; lamp((math.sin(a) * 3.35, top + .35, H - 7.5 + math.cos(a) * 3.35), 170, GOLD, .08, (math.sin(a) * 2.6, top + 5, H - 7.5 + math.cos(a) * 2.6), 90); lamp((math.sin(a) * 3.7, top + 6.2, H - 7.5 + math.cos(a) * 3.7), 210, COOL, .08, (math.sin(a) * 1.4, top + 9, H - 7.5 + math.cos(a) * 1.4), 100)
for x, y, z, s, turn, near in wood:
    if not near: continue
    # One in the grass by each tree, shining up into it, with a little left over for the lawn.
    lx, lz = x + (math.cos(turn) + math.sin(turn)) * .5 * s, z + (math.cos(turn) - math.sin(turn)) * .5 * s
    lamp((lx, y + .35, lz), 170 * s * s, GOLD, .1, (x, y + 7 * s, z), 95); lamp((lx, y + .8, lz), 42 * s, GOLD, .12)

scene.render.engine = 'CYCLES'; c = scene.cycles; c.max_bounces = 4; c.diffuse_bounces = 3; c.caustics_reflective = c.caustics_refractive = False; scene.view_settings.view_transform = 'Standard'
if 'hall' in JOBS:
    c.samples = 160; c.use_denoising = False; o = stone; layer = o.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = layer
    # A point sees the light where it stands, facing the way it faces: smooth shading, split wherever two faces share a corner.
    o.data.normals_split_custom_set_from_vertices(there(N).tolist()); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    scene.render.bake.use_pass_color = False; scene.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); light = np.empty(len(P) * 4, np.float32); layer.data.foreach_get('color', light); light = light.reshape(-1, 4)[:, :3]
    for part, name in ((P, 'p'), (N, 'n'), (U, 'u'), (M, 'm'), (F, 'f'), (light, 'l')): np.asarray(part, np.float32 if name != 'f' else np.uint32).tofile(f'{OUT}/stone.{name}')
    print('light', np.percentile(light.mean(1), [5, 25, 50, 75, 95, 99.5]).round(3), flush=True)
if 'ground' in JOBS:
    for o in [stone, *crowns]: o.visible_camera = False
    west, east, far, near = FIELD; cam = bpy.data.cameras.new('top'); cam.type = 'ORTHO'; cam.ortho_scale = east - west; o = bpy.data.objects.new('top', cam); o.location = spot((west + east) / 2, 90, (far + near) / 2); put(o); scene.camera = o
    wide = int(os.environ.get('WIDE', 2048)); scene.render.resolution_x = wide; scene.render.resolution_y = round(wide * (near - far) / (east - west)); c.samples = 40; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    scene.render.image_settings.file_format = 'OPEN_EXR'; scene.render.image_settings.color_depth = '16'; scene.render.filepath = f'{OUT}/ground.exr'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f'{OUT}/ground.exr'); px = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]
    print('ground', np.percentile(px.mean(-1), [5, 50, 95, 99.9]).round(3)); Image.fromarray((np.sqrt(np.clip(px / 2, 0, 1)) * 255 + .5).astype(np.uint8)).save(f'{OUT}/ground.png'); np.asarray(gp, np.float32).tofile(f'{OUT}/floor.p'); np.asarray(gf, np.uint32).tofile(f'{OUT}/floor.f')
if 'look' in JOBS:
    cam = bpy.data.cameras.new('eye'); cam.angle = math.radians(80); o = bpy.data.objects.new('eye', cam); o.location = spot(1, 2.6, 12); o.rotation_euler = (spot(0, 9, HALL) - o.location).to_track_quat('-Z', 'Y').to_euler(); put(o); scene.camera = o
    scene.render.resolution_x, scene.render.resolution_y = 1200, 675; c.samples = 24; c.use_denoising = True; scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = .6; scene.render.filepath = f'{OUT}/look.png'; bpy.ops.render.render(write_still=True)
