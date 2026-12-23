"""Cut the pictures the viewer needs out of the 2018 provincial orthophoto.

The sheet is one JPEG 2000 tile of 98,145 by 70,066 pixels, 2 GB on disk. Readers
that ask for it block by block go through all of it every time. `strips` decodes the
district at 20 cm in a few passes. `region` gives a wider view at 1.6 m from the
start of the file alone, because the file stores coarse detail before fine detail.

    python -m neighbourhood.orthophoto runs/lidar/quebec.jp2 runs/lidar/district.tif <ortho.npz>
"""

import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2 as cv
import numpy as np

from neighbourhood.district import E, N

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
    strips(sys.argv[1], sys.argv[2])
    region(sys.argv[1], sys.argv[3])
