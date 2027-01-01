# The square itself

Builds the town hall, the ground, the trees, the lamps and the sky for `riftn.com/square`, works out how the light falls on them, and packs the lot into `public/square/world.bin.gz` and `public/square/world/`.

Doing the light here is what keeps the page light: a phone only looks it up.

1. Get the sources from [Poly Haven](https://polyhaven.com) (CC0) into one folder: the sky `the_sky_is_on_fire` (4k exr), the textures `patterned_cobblestone`, `granite_tile`, `marble_01`, `beige_wall_002`, `roof_slates_03`, `leafy_grass`, `bark_platanus` (`Diffuse`, `nor_gl`, `Rough`, `Displacement`, `AO` as 1k or 2k jpg), and the models `street_lamp_01`, `modular_street_seating` (1k gltf).
2. `pip install bpy numpy pillow` (Blender as a Python module, no window needed).
3. Run, with `src` for the sources and `out` for the results in between:

```
python3 sky.py src/the_sky_is_on_fire_4k.exr out
python3 trees.py out
python3 props.py src out
python3 bake.py out out ground     # a few minutes; WIDE=900 for a quick look
python3 bake.py out out hall
node tools/square-world/pack.mjs src out
node tools/square-world/ledges.mjs # where snow hangs over the hall's ledges in winter
python3 bakerooms.py src out        # the rooms inside the hall
node tools/square-world/pack.mjs src out public/square rooms
```

`hall.py` is the building, `rooms.py` what is inside it, `grounds.py` is where things stand, `bake.py look` renders a still to check both. The page keeps the walkable edge in `src/pages/square/ground.ts`; `grounds.py` has to agree with it, and with the corners in the backend's `src/square/square.engine.ts`. The rooms lie on a part of the map south of the square, and `src/pages/square/indoors.ts` says where: its numbers are those of `rooms.py`.
