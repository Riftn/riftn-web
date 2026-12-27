"""The lamp posts and benches: scanned models, thinned out, with the shade they cast on themselves.

    python3 props.py <folder with the downloads> <folder to write to>
"""
import json, sys
import bpy, numpy as np
from mathutils import Matrix

SOURCE, OUT = sys.argv[1:3]; IRON, WOOD, BULB, PANE = 5, 7, 9, 11; made = {}


def take(name, wanted=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SOURCE}/{name}/{name}.gltf'); scene = bpy.context.scene
    every = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}; keep = []
    for part in wanted or every:
        o = every[part].copy(); o.data = every[part].data.copy(); scene.collection.objects.link(o); o.matrix_world = every[part].matrix_world; keep.append(o)
    for o in every.values(): bpy.data.objects.remove(o)
    return scene, keep


def finish(label, scene, parts, budget, kind, size=1):
    bpy.context.view_layer.update(); total = sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles)) for o in parts)
    for o in parts:
        weld = o.modifiers.new('w', 'WELD'); weld.merge_threshold = .0004
        cut = o.modifiers.new('d', 'DECIMATE'); cut.ratio = min(1, budget / total); cut.use_collapse_triangulate = True
    floor = bpy.data.meshes.new('floor'); floor.from_pydata([(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [], [(0, 1, 2, 3)]); f = bpy.data.objects.new('floor', floor); scene.collection.objects.link(f)
    graph = bpy.context.evaluated_depsgraph_get(); P, N, U, M, F, base = [], [], [], [], [], 0
    for o in parts:
        e = o.evaluated_get(graph); d = e.data; d.calc_loop_triangles(); w = np.array(o.matrix_world); r = np.array(o.matrix_world.to_3x3().inverted().transposed())
        seen = {}; names = [m.name for m in o.data.materials]; normals = d.corner_normals
        for t in d.loop_triangles:
            for l, v in zip(t.loops, t.vertices):
                n = r @ np.array(normals[l].vector); n /= np.linalg.norm(n) or 1; key = (v, *np.round(n, 1), t.material_index)
                if key not in seen: p = w @ np.array([*d.vertices[v].co, 1]); seen[key] = base + len(seen); P.append(p[:3] * size); N.append(n); M.append(kind(names[t.material_index])); U.append((p[0] + p[1], p[2]))
                F.append(seen[key])
        base += len(seen)
    P, N, F = np.array(P), np.array(N), np.array(F).reshape(-1, 3); hit = np.zeros(len(P)); tree = __import__('mathutils.bvhtree', fromlist=['x']).BVHTree.FromPolygons([*P.tolist(), (-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [*F.tolist(), (len(P), len(P) + 1, len(P) + 2), (len(P), len(P) + 2, len(P) + 3)])
    rays = np.random.default_rng(2).normal(size=(48, 3)); rays /= np.linalg.norm(rays, axis=1)[:, None]
    for i, (p, n) in enumerate(zip(P, N)):
        d = rays * np.sign(rays @ n)[:, None]; hit[i] = np.mean([1 if (h := tree.ray_cast(p + n * .004, q, .6))[0] is None else (h[3] / .6) ** .7 for q in d])
    app = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); made[label] = dict(p=app(P).round(4).tolist(), n=app(N).round(2).tolist(), u=np.round(U, 3).tolist(), m=[int(m) for m in M], o=hit.round(2).tolist(), f=F.tolist())
    print('prop', label, len(P), 'points', len(F), 'triangles', app(P).min(0).round(2), app(P).max(0).round(2), flush=True)


scene, parts = take('street_lamp_01'); finish('lamp', scene, parts, 2600, lambda m: BULB if 'bulb' in m else PANE if 'glass' in m else IRON, 1.12)
bench = ['seat', 'seat_back', 'legs_single', 'legs_double', 'back_support_l', 'back_support_r', 'arm_rest_01', 'arm_rest_02', 'crossbar']
scene, parts = take('modular_street_seating', bench)
for o in parts: o.matrix_world = Matrix.Translation((1.16, 0, 0)) @ o.matrix_world
finish('bench', scene, parts, 1700, lambda m: WOOD if 'timber' in m else IRON)
json.dump(made, open(f'{OUT}/props.json', 'w'))
