"""Works out how the light falls inside the town hall, and writes it down as numbers for pack.mjs.

    python3 bakerooms.py <folder with the downloads> <folder to write to> [samples]
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector
from rooms import *

SOURCE, OUT = sys.argv[1:3]; SAMPLES = int((sys.argv[3:] or [128])[0]); os.makedirs(OUT, exist_ok=True)
there = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
spot = lambda x, y, z: Vector((x, -z, y))
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; put = scene.collection.objects.link
COLORS = {WALL: (.58, .47, .34), PLASTER: (.74, .67, .56), MARBLE: (.66, .59, .48), DARK: (.06, .07, .07), CHECK: (.36, .31, .26), CARPET: (.26, .02, .025), GOLD: (.62, .4, .15), CLOTH: (.03, .14, .13), WALNUT: (.2, .1, .05), LEATHER: (.3, .14, .07), PARQUET: (.34, .2, .11), IRON: (.05, .045, .04), LEAF: (.05, .14, .04), WARM: (.6, .48, .35), BLACK: (.02, .02, .02), BOOKS: (.25, .13, .08)}
LIGHTS = {BULB: (1, .66, .33, 5), STRIP: (1, .6, .28, 5), SCREEN: (.34, .26, .8, 1.1), PANE: (.5, .28, .5, .8), EMBER: (1, .34, .08, 4)}


def material(i):
    m = bpy.data.materials.new(str(i)); m.use_nodes = True; nodes, link = m.node_tree.nodes, m.node_tree.links.new; nodes.clear(); out = nodes.new('ShaderNodeOutputMaterial')
    if i in LIGHTS: e = nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*LIGHTS[i][:3], 1); e.inputs[1].default_value = LIGHTS[i][3]; link(e.outputs[0], out.inputs[0])
    else: d = nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*COLORS[i], 1); link(d.outputs[0], out.inputs[0])
    return m


k, lamps = rooms(); P, N, U, M, F = k.merged(); print(len(P), 'points', len(F), 'triangles', len(lamps), 'lamps', flush=True)
data = bpy.data.meshes.new('rooms'); data.from_pydata(there(P).tolist(), [], F.tolist())
for i in range(21): data.materials.append(material(i))
data.polygons.foreach_set('material_index', M[F[:, 0]].astype(np.int32)); stone = bpy.data.objects.new('rooms', data); put(stone)

world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; nodes, link = world.node_tree.nodes, world.node_tree.links.new
env = nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(f'{SOURCE}/sky.exr'); link(env.outputs[0], nodes['Background'].inputs[0]); nodes['Background'].inputs[1].default_value = 2.2


def point(x, y, z, power, r, color=(1, .71, .43)):
    l = bpy.data.lights.new('l', 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = r; o = bpy.data.objects.new('l', l); o.location = spot(x, y, z); put(o)


def sheet(at, to, size, power, color):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = color; l.size = size; o = bpy.data.objects.new('a', l); o.location = spot(*at); o.rotation_euler = (spot(*to) - spot(*at)).to_track_quat('-Z', 'Y').to_euler(); put(o)


# The bulbs themselves are shapes around their lamps, so what they are made of must not stand in the way.
for o in lamps: point(*o)
for z in np.arange(-2, -24, -4.4):
    for s in (-1, 1): sheet((s * 3.1, 7.6, z), (0, 11, z), .9, 42, (1, .70, .44))
for a in np.linspace(0, TAU, 13)[:-1]: sheet((math.sin(a) * 12, 10.2, HEART + math.cos(a) * 12), (math.sin(a) * 8, 16, HEART + math.cos(a) * 8), 1.2, 62, (1, .68, .42))
for a in np.linspace(-1.9, 1.9, 7): sheet((math.sin(a) * 11.6, 9.2, HEART + math.cos(a) * 11.6), (math.sin(a) * 7.5, 1, HEART + math.cos(a) * 7.5), .5, 95, (1, .74, .5))
sheet((0, 15, HEART), (0, 0, HEART), 7, 260, (.5, .45, 1))

scene.render.engine = 'CYCLES'; c = scene.cycles; c.samples = SAMPLES; c.use_denoising = False; c.max_bounces = 5; c.diffuse_bounces = 4; c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False; scene.view_settings.view_transform = 'Standard'
stone.visible_shadow = True
# A bulb lets the light of the lamp inside it through.
layer = data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); data.color_attributes.active_color = layer; data.normals_split_custom_set_from_vertices(there(N).tolist())
glow = data.materials[BULB].node_tree; path, mix, clear = glow.nodes.new('ShaderNodeLightPath'), glow.nodes.new('ShaderNodeMixShader'), glow.nodes.new('ShaderNodeBsdfTransparent'); out = next(n for n in glow.nodes if n.type == 'OUTPUT_MATERIAL'); shine = next(n for n in glow.nodes if n.type == 'EMISSION'); glow.links.new(path.outputs['Is Shadow Ray'], mix.inputs[0]); glow.links.new(shine.outputs[0], mix.inputs[1]); glow.links.new(clear.outputs[0], mix.inputs[2]); glow.links.new(mix.outputs[0], out.inputs[0])
bpy.ops.object.select_all(action='DESELECT'); stone.select_set(True); bpy.context.view_layer.objects.active = stone; scene.render.bake.use_pass_color = False; scene.render.bake.target = 'VERTEX_COLORS'
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); light = np.empty(len(P) * 4, np.float32); layer.data.foreach_get('color', light); light = light.reshape(-1, 4)[:, :3]
# The polished floor is kept apart, since what stands on it shows in it.
floor = M[F[:, 0]] == CHECK
for name, faces in (('rooms', F[~floor]), ('polish', F[floor])):
    used = np.unique(faces); back = np.zeros(len(P), int); back[used] = np.arange(len(used))
    for part, what in ((P, 'p'), (N, 'n'), (U, 'u'), (M, 'm'), (light, 'l')): np.asarray(part[used], np.float32).tofile(f'{OUT}/{name}.{what}')
    back[faces].astype(np.uint32).tofile(f'{OUT}/{name}.f')
json.dump(dict(lamps=[[round(float(v), 2) for v in l[:4]] for l in lamps]), open(f'{OUT}/rooms.json', 'w'))
for i in range(21):
    if (M == i).any(): print(i, np.percentile(light[M == i].mean(1), [5, 50, 95, 99.5]).round(3), flush=True)
