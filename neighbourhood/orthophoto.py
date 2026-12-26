"""Cut the pictures the viewer needs out of the 2018 provincial orthophoto.

The sheet is one JPEG 2000 tile of 98,145 by 70,066 pixels, 2 GB on disk. Readers
that ask for it block by block go through all of it every time. `strips` decodes the
district at 20 cm in a few passes. `region` gives a wider view at 1.6 m from the
start of the file alone, because the file stores coarse detail before fine detail.
Either takes 4 to 5 GB of memory, so a build does neither on its own: `assembled` puts
an area together from the cuts of its neighbours, and says how much of it is at 20 cm.

    python -m neighbourhood.orthophoto runs/lidar/quebec.jp2 <photo.tif> [<ortho.npz>]
"""

import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2 as cv
import numpy as np

from neighbourhood.area import E, N

LEFT, TOP, METRES = 285216.8, 5053976.0, 0.2
DISTRICT = (-2200, -1900, 2200, 2000)
REGION = (-4096, -3840, 4096, 4352)
PACKET = b"\x00\xff\x92"


def pixels(box):
    """Columns and rows of the sheet that cover a box in district metres."""
    x0, z0, x1, z1 = box
    return [round(v / METRES) for v in (E + x0 - LEFT, TOP - (N - z0), E + x1 - LEFT, TOP - (N - z1))]


def decode(source, out, window, *options):
    subprocess.run(["opj_decompress", "-threads", "4", "-d", ",".join(map(str, window)), "-i", str(source), "-o", str(out), *options], check=True, capture_output=True)


def strips(source, out, rows=3900):
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.windows import Window

    left, top, right, bottom = pixels(DISTRICT)
    shape = dict(width=right - left, height=bottom - top, count=3, dtype="uint8", crs="EPSG:2950")
    look = dict(tiled=True, blockxsize=512, blockysize=512, compress="JPEG", jpeg_quality=92, photometric="YCBCR")
    with TemporaryDirectory() as folder, rasterio.open(out, "w", driver="GTiff", transform=from_origin(E + DISTRICT[0], N - DISTRICT[1], METRES, METRES), **shape, **look) as sheet:
        for y in range(top, bottom, rows):
            part = Path(folder) / "strip.tif"
            decode(source, part, (left, y, right, min(bottom, y + rows)))
            with rasterio.open(part) as d:
                sheet.write(d.read([1, 2, 3]), window=Window(0, y - top, right - left, d.height))


def assembled(out, box, cuts, views):
    """A photo of a box (west, south, east, north) from what is decoded already; returns the share at 20 cm.

    The cuts of other areas come first. The rest comes from their wider views at 1.6 m, which is the same photo and shows
    colours but no lines. What no picture holds stays black. The share is noted in the file, and a cut that was filled
    in like this is no source for another."""
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.windows import Window

    west, south, east, north = box
    wide, tall = round((east - west) / METRES), round((north - south) / METRES)
    fine = np.zeros((tall, wide), bool)
    look = dict(tiled=True, blockxsize=512, blockysize=512, compress="JPEG", jpeg_quality=92, photometric="YCBCR")
    sheets = []
    for path in cuts:
        with rasterio.open(path) as src:
            if float(src.tags().get("FINE", 1)) == 1:
                sheets.append((path, round((src.bounds.left - west) / METRES), round((north - src.bounds.top) / METRES), src.width, src.height))
    held = [(d["b"], d["a"]) for d in map(np.load, views)]
    part = Path(out).with_suffix(".part.tif")
    with rasterio.open(part, "w", driver="GTiff", width=wide, height=tall, count=3, dtype="uint8", crs="EPSG:2950", transform=from_origin(west, north, METRES, METRES), **look) as photo:
        for y in range(0, tall, 512):
            deep = min(512, tall - y)
            strip, done = np.zeros((3, deep, wide), "uint8"), fine[y : y + deep]
            for (x0, y0, x1, y1), shades in held:
                step = (x1 - x0) / shades.shape[2]
                across = (west + (np.arange(wide) + 0.5) * METRES - x0) / step - 0.5
                down = (y1 - north + (np.arange(y, y + deep) + 0.5) * METRES) / step - 0.5
                inside = np.logical_and.outer((down >= 0) & (down <= shades.shape[1] - 1), (across >= 0) & (across <= shades.shape[2] - 1))
                u, v = np.meshgrid(across.astype("f"), down.astype("f"))
                top = max(0, int(down[0]) - 2)
                some = shades[:, top : int(down[-1]) + 4].transpose(1, 2, 0)
                if some.shape[0] and inside.any():
                    drawn = cv.remap(np.ascontiguousarray(some), u, v - top, cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)
                    strip[:, inside & ~strip.any(0)] = drawn[inside & ~strip.any(0)].T
            for path, left, top, w, h in sheets:
                a, b, c, d = max(0, left), max(y, top), min(wide, left + w), min(y + deep, top + h)
                if a < c and b < d:
                    with rasterio.open(path) as src:
                        strip[:, b - y : d - y, a:c] = src.read([1, 2, 3], window=Window(a - left, b - top, c - a, d - b))
                    done[b - y : d - y, a:c] = True
            photo.write(strip, window=Window(0, y, wide, deep))
        share = float(fine.mean())
        photo.update_tags(FINE=f"{share:.4f}", SOURCE="© Gouvernement du Québec, 2018. CC BY 4.0.")
    part.replace(out)
    return share


def beginning(source, size):
    """The first `size` bytes of the sheet, closed with empty packets so that it decodes."""
    with open(source, "rb") as f:
        head = f.read(size)
    return head[: head.rfind(PACKET[1:]) + 2] + PACKET * 3_000_000


def region(source, out, size=200_000_000):
    with TemporaryDirectory() as folder:
        head, picture = Path(folder) / "head.jp2", Path(folder) / "region.tif"
        head.write_bytes(beginning(source, size))
        decode(head, picture, pixels(REGION), "-r", "3", "-allow-partial")
        photo = cv.imread(str(picture), cv.IMREAD_COLOR)[..., ::-1]
    x0, z0, x1, z1 = REGION
    np.savez(out, a=photo.transpose(2, 0, 1), b=[E + x0, N - z1, E + x1, N - z0])


if __name__ == "__main__":
    part = Path(sys.argv[2]).with_suffix(".part.tif")
    strips(sys.argv[1], part)
    part.replace(sys.argv[2])
    if sys.argv[3:]:
        region(sys.argv[1], sys.argv[3])
