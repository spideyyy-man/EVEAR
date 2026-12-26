"""Packs rendered film frames for the player (src/lib/film.ts).

  python tools/film/pack.py <frames folder> --chapters 1,41,81,121,161,201 --centres .5,.5,.5,.5,.5,.5

The folder holds 0001.png, 0002.png, ... all one 16:9 size, at least 1280x720.
--chapters  first frame of thread, loom, cloth, sewn, shirt, shop (numbered as the files are)
--centres   where a phone looks in each chapter, 0 left to 1 right. The shop has to be .5: the live shop is centred.
--tall      a second folder of 9:16 frames, if the phone film was rendered on its own

Writes src/assets/film/{wide,tall}.bin, film.json and a poster per chapter.
A bin is: header length (uint32 LE), JSON {width, height, frames, sizes}, then the WebP pictures
coarse to fine (every 16th, 8th, 4th, 2nd, all), so the first part of the download already plays end to end.
"""
import argparse
import io
import json
import struct
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

NAMES = ["thread", "loom", "cloth", "sewn", "shirt", "shop"]
OUT = Path(__file__).resolve().parents[2] / "src/assets/film"
WIDE = (1280, 720)


def numbers(text, kind):
    values = [kind(v) for v in text.split(",")]
    if len(values) != len(NAMES):
        raise argparse.ArgumentTypeError(f"needs {len(NAMES)} values: {', '.join(NAMES)}")
    return values


def frames_in(folder, ratio, least):
    files = sorted(Path(folder).glob("[0-9]*.png"))
    if len(files) < 2:
        sys.exit(f"{folder}: no numbered .png frames")
    for n, f in enumerate(files, 1):
        if int(f.stem) != n:
            sys.exit(f"{folder}: frame {n:04d}.png is missing")
    sizes = {Image.open(f).size for f in files}
    if len(sizes) > 1:
        sys.exit(f"{folder}: frames differ in size: {sorted(sizes)}")
    w, h = sizes.pop()
    if abs(w / h - ratio) > 0.01 or h < least:
        sys.exit(f"{folder}: {w}x{h} does not fit; needs {ratio:.3f}:1 and at least {least} high")
    return files, (w, h)


def coarse_to_fine(count):
    """The last frame goes with the first pass: it is the one the live shop takes over from."""
    order = []
    seen = set()
    for step in (16, 8, 4, 2, 1):
        for i in [*range(0, count, step), count - 1]:
            if i not in seen:
                seen.add(i)
                order.append(i)
    return order


def centre_at(i, starts, centres, count):
    """The crop holds each chapter's centre at its middle and pans between them without a corner."""
    ends = [*starts[1:], count]
    middles = [(a + b - 1) / 2 for a, b in zip(starts, ends)]
    middles[-1] = starts[-1]  # settled before the film meets the live shop
    if i <= middles[0]:
        return centres[0]
    for m0, m1, c0, c1 in zip(middles, middles[1:], centres, centres[1:]):
        if i <= m1:
            t = (i - m0) / (m1 - m0)
            return c0 + (c1 - c0) * t * t * (3 - 2 * t)
    return centres[-1]


# where each chapter's words stand (left, top, right, bottom); keep in step with CHAPTERS in Film.tsx
WORDS = {
    "wide": [(0, 0.5, 0.7, 1), (0.5, 0.2, 1, 0.45), (0, 0.7, 0.4, 1), (0.25, 0.75, 0.75, 1), (0.68, 0.12, 0.97, 0.36), (0.6, 0.75, 1, 1)],
    "tall": [(0, 0.75, 1, 1), (0, 0.12, 1, 0.3), (0, 0.8, 1, 1), (0, 0.8, 1, 1), (0, 0.8, 1, 1), (0, 0.8, 1, 1)],
}
HEADER = (0, 0, 1, 0.1)


def tones(image, box):
    """The darkest and lightest grey there, leaving out specks."""
    w, h = image.size
    part = image.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))).convert("L")
    part.thumbnail((320, 320))  # fine enough to keep the dark gaps of a weave
    greys = sorted(part.tobytes())
    return greys[len(greys) // 20], greys[-1 - len(greys) // 20]


def shade(dark, light):
    """Type is pale (+) or ink (-), whichever needs less shade behind it for 4.5:1. The size is that shade's opacity."""
    pale = max(light - 108, 0) / max(light - 15, 1)
    ink = max(132 - dark, 0) / max(243 - dark, 1)
    return round(max(pale, 0.01), 2) if pale <= ink else -round(max(ink, 0.01), 2)


def steady(spans, i, reach=6):
    """One shade for a stretch of film, so that the type does not flicker."""
    near = spans[max(0, i - reach) : i + reach + 1]
    return shade(sum(d for d, _ in near) // len(near), sum(l for _, l in near) // len(near))


def stand(span):
    """One shade for a chapter's words, for the harder of the frames they stand on (see lineRise in src/lib/film.ts)."""
    span = span[6:-6]
    darks, lights = (sorted(v) for v in zip(*span))
    return shade(darks[len(span) // 6], lights[-1 - len(span) // 6])


def webp(image, quality):
    out = io.BytesIO()
    image.save(out, "WEBP", quality=quality, method=5)
    return out.getvalue()


def pack(name, picture, size, count, starts, quality):
    order = coarse_to_fine(count)

    def one(i):
        image = picture(i)
        chapter = sum(i >= s for s in starts) - 1
        return webp(image, quality), tones(image, HEADER), tones(image, WORDS[name][chapter])

    with ThreadPoolExecutor() as pool:
        done = list(pool.map(one, order))
    blobs = [d[0] for d in done]
    head = json.dumps(
        {"width": size[0], "height": size[1], "frames": order, "sizes": [len(b) for b in blobs]},
        separators=(",", ":"),
    ).encode()
    path = OUT / f"{name}.bin"
    path.write_bytes(struct.pack("<I", len(head)) + head + b"".join(blobs))
    # the first poster is the first frame and the last one the last, so both ends join up
    ends = [*starts[1:], count]
    stills = [0, *[(a + b) // 2 for a, b in zip(starts[1:-1], ends[1:-1])], count - 1]
    for chapter, i in zip(NAMES, stills):
        (OUT / f"{chapter}-{name}.webp").write_bytes(webp(picture(i), 72))
    print(f"{path.name}: {count} frames {size[0]}x{size[1]}, {path.stat().st_size / 1e6:.1f} MB, first pass {sum(len(b) for b in blobs[: count // 16 + 2]) / 1e3:.0f} kB")
    header, words = ([d[n] for _, d in sorted(zip(order, done), key=lambda p: p[0])] for n in (1, 2))
    spans = [words[a:b] for a, b in zip(starts, ends)]
    return {
        "header": [steady(header, i) for i in range(count)],
        "words": [stand(s) for s in spans],
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("frames")
    ap.add_argument("--chapters", type=lambda t: numbers(t, int), required=True)
    ap.add_argument("--centres", type=lambda t: numbers(t, float), default=[0.5] * len(NAMES))
    ap.add_argument("--tall")
    ap.add_argument("--quality", type=int, default=62)
    a = ap.parse_args()

    files, (w, h) = frames_in(a.frames, 16 / 9, 720)
    count = len(files)
    starts = [c - 1 for c in a.chapters]
    if starts[0] != 0 or any(y - x < 12 for x, y in zip(starts, [*starts[1:], count])):
        ap.error(f"--chapters must start at 1, rise, and leave each chapter 12 of the {count} frames or more")
    if any(not 0 <= c <= 1 for c in a.centres) or a.centres[-1] != 0.5:
        ap.error("--centres lie between 0 and 1, and the last one is .5")

    OUT.mkdir(parents=True, exist_ok=True)

    def wide(i):
        return Image.open(files[i]).convert("RGB").resize(WIDE, Image.LANCZOS, reducing_gap=3)

    if a.tall:
        tall_files, (tw, th) = frames_in(a.tall, 9 / 16, 720)
        if len(tall_files) != count:
            sys.exit(f"{a.tall}: {len(tall_files)} frames, the wide film has {count}")
        tall_size = (720, 1280) if th > 1280 else (tw, th)

        def tall(i):
            return Image.open(tall_files[i]).convert("RGB").resize(tall_size, Image.LANCZOS)
    else:
        crop = round(h * 9 / 16)
        tall_size = (720, 1280) if h > 1280 else (crop // 2 * 2, h)

        def tall(i):
            x = min(max(centre_at(i, starts, a.centres, count) * w - crop / 2, 0), w - crop)
            return Image.open(files[i]).convert("RGB").resize(tall_size, Image.LANCZOS, box=(x, 0, x + crop, h))

    shades = {
        "wide": pack("wide", wide, WIDE, count, starts, a.quality),
        "tall": pack("tall", tall, tall_size, count, starts, a.quality),
    }
    (OUT / "film.json").write_text(
        json.dumps({"count": count, "starts": starts, "wide": WIDE, "tall": tall_size, "shade": shades}) + "\n"
    )


if __name__ == "__main__":
    main()
