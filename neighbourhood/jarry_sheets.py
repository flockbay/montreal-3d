"""Extract only the three Jarry sheets from Montréal's 2017-2022 base map."""

import io
import subprocess
import zipfile
from pathlib import Path

import geopandas as gp
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / "runs/district/jarry"
URL = "https://depot.ville.montreal.qc.ca/geomatique/compilation_cartographique/2017-2022/compilation_carto_2017-2022_DWG.zip"


class MapArchive(io.RawIOBase):
    def __init__(self):
        self.offset = 0
        headers = subprocess.check_output(
            [
                "curl",
                "-fsSL",
                "-r",
                "-256",
                "--max-filesize",
                "256",
                "-D",
                "-",
                "-o",
                "/dev/null",
                URL,
            ]
        )
        self.size = int(
            headers.lower().split(b"content-range: bytes ")[1].split(b"/")[1].split()[0]
        )

    def tell(self):
        return self.offset

    def seek(self, offset, whence=0):
        self.offset = (0, self.offset, self.size)[whence] + offset
        return self.offset

    def read(self, n=-1):
        start = self.offset
        stop = min(start + n, self.size) if n >= 0 else self.size
        if start >= stop:
            return b""
        if stop - start > 8_000_000:
            raise ValueError("Unexpected map request size")
        result = subprocess.check_output(
            [
                "curl",
                "-fsSL",
                "--retry",
                "2",
                "--max-filesize",
                str(stop - start),
                "-r",
                f"{start}-{stop - 1}",
                URL,
            ]
        )
        if len(result) != stop - start:
            raise OSError("Incomplete map range")
        self.offset = stop
        return result


def extract():
    DIR.mkdir(exist_ok=True, parents=True)
    parks = gp.read_file(ROOT / "data/Villeray.gpkg", layer="parks")
    boundary = parks[parks.Nom == "Jarry"].geometry.union_all()
    layers = {"CARTO-VOI-PASSAGE-PIETON": [], "CARTO-DRA-EAU-JOUR": []}
    for sheet in ("0630", "0631", "0730"):
        drawing = DIR / (sheet + ".dwg")
        dxf = drawing.with_suffix(".dxf")
        if not drawing.exists():
            with zipfile.ZipFile(MapArchive()) as z:
                drawing.write_bytes(z.read(f"31H12-010-{sheet}_2017-2022.dwg"))
        if not dxf.exists():
            with drawing.with_suffix(".log").open("w") as stream:
                subprocess.run(
                    ["dwg2dxf", drawing.name],
                    cwd=DIR,
                    stdout=stream,
                    stderr=subprocess.STDOUT,
                    check=True,
                )
        # The title block identifies NAD83 SCRS. DXF has no embedded CRS.
        data = gp.read_file(dxf).set_crs(2950)
        for name, lines in layers.items():
            group = data[data.Layer == name]
            lines.extend(sh.force_2d(group[group.intersects(boundary)].geometry.values))
    for name, lines in layers.items():
        print(name, len(lines))
        (DIR / (name + ".wkb")).write_bytes(sh.to_wkb(sh.MultiLineString(lines)))


if __name__ == "__main__":
    extract()
