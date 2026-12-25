# Rebuilding the shop

These Blender 5.3 scripts model the room from `src/lib/shop-plan.json` and trace its light. The site only needs their output in `src/assets/shop`.

Run each with `blender -b --factory-startup -P <script> -- <arguments>`. `W` is a work folder outside the repo that holds:

- `W/lab`: everything the scripts write.
- `W/ph`: `street.hdr` (Poly Haven `urban_street_04`, 2k) and `m/<name>/` glTF folders at 1k for `modern_arm_chair_01`, `potted_plant_02`, `potted_plant_04` and `ceramic_vase_02`.
- `W/humans`: Blender Studio's Human Base Meshes bundle.

| Step | Script | Arguments |
| --- | --- | --- |
| 1 | `figures.py` | `W path/to/src/assets/tee.glb` |
| 2 | `folds.py` (needs `W/lab/teeN.npy`, the shirt's vertices scaled to the site's frame) | `W` |
| 3 | `room.py` (needs `W/lab/cuts.json`, the silhouettes from `products.ts` by slug) | `W path/to/shop-plan.json 1024 24` |
| 4 | `bake.py` | `W verts 0 128`, then `W floor 1536 32`, then `W shell 2048 28` |
| 5 | `denoise.py` | `W floor`, then `W shell` |
| 6 | `pack.py` (needs `W/lab/balance.json`, an RGB white balance) | `W W/lab/out path/to/shop-plan.json` |
| 7 | `shrink.py` (plain Python) | `W/lab/out path/to/src/assets/shop` |
| 8 | `lightmaps.py` (plain Python with Pillow and SciPy) | `W path/to/src/assets/shop` |

`LIGHT_RANGE` in `src/three/shop/light.ts` must match the range in steps 6 and 8.
