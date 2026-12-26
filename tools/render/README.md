# How the pictures were made

The film, the shop and the product photographs are path traced in Blender Cycles on GitHub Actions. These are the scripts that made the files now in `src/assets`.

| Script | Makes |
| --- | --- |
| `products.mjs`, `drape.mjs` | product list, and cloth sewn and draped for each piece |
| `cloth.py` | shared: garments as Blender meshes with their material |
| `plan.py`, `store.py` | the shop's layout, then the shop as a scene |
| `shoot.py` | the shop's pictures, the light on each display piece, the film's last part |
| `thread.py`, `filmsew.py` | the film's thread, loom, cutting and sewing |
| `studio2.py` | product photographs |
| `pack.py` | `src/assets/shop` from the above: `python pack.py <work> src/assets/shop plan_out.json fronts` |
| `run.sh`, `render.yml`, `sheet.py` | one render job, the workflow, contact sheets |

`tools/film` joins and packs the film.

To render again, push `render.yml` to `.github/workflows` and the scripts to a `render` branch, list the jobs in `jobs.txt`, and publish the scene files as a release named `render-inputs`. Those files are not in the repository; a copy is in `.render/`, which Git ignores, on the machine that made them. Back it up.

`tools/shop` is the earlier version of the shop and is no longer used.
