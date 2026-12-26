"""Joins the separately rendered parts of the film into one run of frames for pack.py.

  python tools/film/join.py <out folder> wide|tall <render folder> [<older render folder> ...]

Parts are folders named like sew-96_103_1-1600-40 holding 0096.png ...; the first folder that has a frame wins.
thread 0-95, sew 96-191 and pull 180-239. The loom dissolves into the cloth, the bench into the shop.
"""
import sys
from pathlib import Path

from PIL import Image

out, shape, *folders = sys.argv[1:]
out = Path(out)
out.mkdir(parents=True, exist_ok=True)
found = {}
for folder in folders:
    for part in Path(folder).iterdir():
        if part.name.endswith("-tall") == (shape == "tall") and not part.name.endswith(".part"):
            for f in part.rglob("[0-9]*.png"):
                found.setdefault((part.name.split("-")[0], int(f.stem)), f)

need = [("thread", f) for f in range(96)] + [("sew", f) for f in range(96, 192)] + [("pull", f) for f in range(180, 240)]
missing = [f"{k} {f}" for k, f in need if (k, f) not in found]
if missing:
    sys.exit(f"{len(missing)} frames are missing: {', '.join(missing[:12])}")

smooth = lambda t: t * t * (3 - 2 * t)
for f in range(240):
    to = out / f"{f + 1:04d}.png"
    if to.exists():
        continue
    open_ = lambda kind, n=f: Image.open(found[kind, n]).convert("RGB")
    if f < 90:
        picture = open_("thread")
    elif f < 96:
        picture = Image.blend(open_("thread"), open_("sew", 96), smooth((f - 89) / 7))
    elif f < 180:
        picture = open_("sew")
    elif f < 192:
        picture = Image.blend(open_("sew"), open_("pull"), smooth((f - 179) / 13))
    else:
        picture = open_("pull")
    picture.save(to.with_suffix(".tmp"), "PNG", compress_level=1)
    to.with_suffix(".tmp").replace(to)
print(len(list(out.glob("*.png"))), "frames")
