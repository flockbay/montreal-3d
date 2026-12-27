"""Adds people to the cast of the viewer without baking everyone again.

python3 cast_join.py <folder of the cast> <folder of the new people> <who leaves>…
Both folders hold cast.bin, cast.webp and cast-phone.webp as person_bake.py and cast_sheet.sh write
them. The first of the new people take the places of those who leave, the others come after everyone.
"""
import gzip
import json
import subprocess
import sys
import tempfile
from pathlib import Path


def read(path):
    """Everyone in a file: what is told of them, and their numbers as they are packed."""
    packed = gzip.decompress(path.read_bytes())
    at = 4 + int.from_bytes(packed[:4], "little")
    found = []
    for one in json.loads(packed[4:at])["people"]:
        size = sum(rows * 12 + corners for rows, corners in one["levels"]) * 2
        found.append((one, packed[at : at + size]))
        at += size
    assert at == len(packed)
    return found


def joined(cast, new, leave):
    """Where everyone comes from: the file, 0 or 1, and their number in it."""
    names = [one["name"] for one, _ in cast]
    order = [(0, n) for n in range(len(cast))]
    coming = [(1, n) for n in range(len(new))]
    for name in leave:
        order[names.index(name)] = coming.pop(0)
    return order + coming


def sheet(files, order, out, size, quality):
    """Everyone's clothes in one picture again, eight side by side."""
    wide, high = size, size * 3 // 2
    with tempfile.TemporaryDirectory() as folder:
        cells = []
        for k, (which, n) in enumerate(order):
            cell = f"{folder}/{k:03d}.png"
            crop = f"{wide}x{high}+{n % 8 * wide}+{n // 8 * high}"
            subprocess.run(["magick", files[which], "-crop", crop, "+repage", f"PNG32:{cell}"], check=True)
            cells.append(cell)
        whole = f"{folder}/all.png"
        subprocess.run(["magick", "montage", "-background", "rgba(0,0,0,0)", "-tile", "8x", "-geometry", "+0+0", *cells, f"PNG32:{whole}"], check=True)
        how = ["-quality", str(quality), "-define", "webp:alpha-quality=70", "-define", "webp:exact=true"]
        subprocess.run(["magick", whole, *how, out], check=True)


if __name__ == "__main__":
    folder, other = map(Path, sys.argv[1:3])
    both = read(folder / "cast.bin"), read(other / "cast.bin")
    order = joined(*both, sys.argv[3:])
    everyone = [both[which][n] for which, n in order]
    for name, size, quality in (("cast.webp", 512, 82), ("cast-phone.webp", 256, 80)):
        sheet([folder / name, other / name], order, folder / name, size, quality)
    text = json.dumps({"people": [one for one, _ in everyone]}, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 4) % 4)
    packed = len(text).to_bytes(4, "little") + text + b"".join(part for _, part in everyone)
    (folder / "cast.bin").write_bytes(gzip.compress(packed, 9, mtime=0))
    print(len(everyone), "people:", *(one["name"] for one, _ in everyone))
