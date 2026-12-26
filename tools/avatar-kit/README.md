# Chartopia avatar kits (V2: Toy and Anime)

Builds `public/trenchstar-game/avatars/<style>.glb`: one skeleton, every body,
hair, outfit, hat and extra skinned to it, plus the shared moves. The game
loads a kit once per style and every player on the floor reuses it.

## Rebuild

1. Python 3.13 venv with `pip install bpy==5.3.1 pillow numpy` (headless Blender).
2. Get the KayKit Character Animations (CC0, Kay Lousberg); point
   `KAYKIT_ANIMS` at the folder holding `Rig_Medium_General.glb`,
   `Rig_Medium_MovementBasic.glb` and `Rig_Medium_Simulation.glb`.
3. Build and pack:

```
python kit.py -- toy out/toy.glb
python kit.py -- anime out/anime.glb
npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
node pack.mjs out/toy.glb ../../public/trenchstar-game/avatars/toy.glb
node pack.mjs out/anime.glb ../../public/trenchstar-game/avatars/anime.glb
```

## Rules

- A look is small numbers (see `avatar2.js`). Options are numbered by position,
  so only ever add new parts and options to the end.
- Keep one avatar (body + head + one of each part) near 13K triangles, and a kit
  under 1 MB packed, so 16 people on a phone stay smooth.
- Part names are the contract with the game: `body`, `head`, `shoes`,
  `top_*`, `bottom_*`, `hair_*` (plus `hair_*_hat`, cut at the hat rim),
  `hat_*`, `acc_*`. Materials are named by colour slot (`skin`, `face`, `hair`,
  `top`, `trim`, `bottom`, `shoe`, `sole`, `hat`, `metal`).
- Pack with `prune({ keepAttributes: true })`: the head's UVs carry the face.
- Don't dedup materials: the slots look identical before they are recoloured.
