"""Cut the pictures that a build needs out of the 2018 provincial orthophoto.

`runs/areas/city/sheet-2018.tif` is sheet 31H12 SE at 20 cm in EPSG:2950 as a tiled file, which reads in any window at
once. It was made one time from the province's JPEG 2000 file, whose every read takes 5 GB of memory: read this one.
The sheet covers the city from the middle of Saint-Laurent to Anjou, and from Ahuntsic to Vieux-Montréal.
"""

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.windows import Window

from neighbourhood.area import CITY

SHEET = CITY / "sheet-2018.tif"
SOURCE = "© Gouvernement du Québec, 2018, MOS_18_31H12_SE_20CM_F08. CC BY 4.0."
METRES, COARSE = 0.2, 8
# The photo of an area and the wider view around it, in metres east and south of the middle of its map.
DISTRICT = (-2200, -1900, 2200, 2000)
REGION = (-4096, -3840, 4096, 4352)
ROWS = 1024


def window(src, box):
    """The first column and row of a box (west, south, east, north), and its width and height, in pixels of the sheet."""
    west, south, east, north = box
    left, top = round((west - src.bounds.left) / METRES), round((src.bounds.top - north) / METRES)
    return left, top, round((east - west) / METRES), round((north - south) / METRES)


def photo(sheet, out, box):
    """A box of the sheet as a file of its own, and the share of it that the sheet shows. Beyond the sheet it is black."""
    part = out.with_suffix(".part.tif")
    look = dict(tiled=True, blockxsize=512, blockysize=512, compress="JPEG", jpeg_quality=92, photometric="YCBCR")
    with rasterio.open(sheet) as src:
        left, top, wide, tall = window(src, box)
        across = max(0, min(src.width, left + wide) - max(0, left))
        down = max(0, min(src.height, top + tall) - max(0, top))
        share = across * down / (wide * tall)
        with rasterio.open(part, "w", driver="GTiff", crs="EPSG:2950", width=wide, height=tall, count=3, dtype="uint8", transform=from_origin(box[0], box[3], METRES, METRES), **look) as cut:
            for y in range(0, tall, ROWS):
                deep = min(ROWS, tall - y)
                cut.write(src.read([1, 2, 3], window=Window(left, top + y, wide, deep), boundless=True, fill_value=0), window=Window(0, y, wide, deep))
            cut.update_tags(SOURCE=SOURCE, SHOWN=f"{share:.4f}")
    part.replace(out)
    return share


def view(sheet, out, box):
    """What the sheet shows of a box at 1.6 m: its colours, and where they lie."""
    with rasterio.open(sheet) as src:
        held, step = src.bounds, COARSE * METRES
        near = lambda out, limit: np.ceil(round(max(0, limit - out) / step, 6)) * step
        box = (box[0] + near(box[0], held.left), box[1] + near(box[1], held.bottom), box[2] - near(held.right, box[2]), box[3] - near(held.top, box[3]))
        left, top, wide, tall = window(src, box)
        rows = []
        for y in range(0, tall, ROWS):
            deep = min(ROWS, tall - y)
            fine = src.read([1, 2, 3], window=Window(left, top + y, wide, deep), boundless=True, fill_value=0)
            rows.append(fine.reshape(3, deep // COARSE, COARSE, wide // COARSE, COARSE).mean((2, 4)).astype("uint8"))
    np.savez(out, a=np.concatenate(rows, 1), b=list(box))
