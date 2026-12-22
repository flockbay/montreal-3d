"""Place municipal parking records on their poles and infer facing from the road edge.

Resident permit sectors come from the borough's public map, which lists them by street segment.
"""

import csv
import json
import math
import subprocess

import shapely as sh
import shapely.geometry
from rasterio.warp import transform
from shapely.ops import nearest_points

from neighbourhood.district import WORK, layer, local

SOURCE = "https://donnees.montreal.ca/api/3/action/package_show?id=stationnement-sur-rue-signalisation-courant"
DIR = WORK / "curb"
CSV = DIR / "signalisation_stationnement.csv"
BOROUGH_MAP = "https://spectrum.montreal.ca/connect/analyst/controller/connectProxy/rest/Spatial/FeatureService"
SECTOR_TABLES = {"segments": "VSP_TRA_SRRR_TRONCON", "zones": "VSP_TRA_SRRR_SECTEUR"}
# Segments are drawn along the curb, a few metres from the pole.
BESIDE = 6


def download():
    DIR.mkdir(exist_ok=True, parents=True)
    info = json.loads(subprocess.check_output(["curl", "-fsSL", SOURCE]))["result"]
    resource = next(
        r
        for r in info["resources"]
        if r["id"] == "7f1d4ae9-1a12-46d7-953e-6b9c18c78680"
    )
    headers = subprocess.check_output(["curl", "-fsSI", resource["url"]], text=True)
    url = next(
        (
            line.split(": ", 1)[1]
            for line in headers.splitlines()
            if line.lower().startswith("location:")
        ),
        resource["url"],
    )
    tmp = CSV.with_suffix(".part")
    result = subprocess.run(
        ["curl", "-fsSL", "--retry", "2", "--max-time", "120", "-o", str(tmp), url],
        check=False,
    )
    if result.returncode:
        raise RuntimeError("Municipal CSV download failed")
    if "FLECHE_PAN" not in tmp.read_text().splitlines()[0]:
        raise ValueError("Check parking CSV columns")
    tmp.replace(CSV)
    (DIR / "survey.json").write_text(
        json.dumps({k: resource[k] for k in ["id", "last_modified", "url"]})
    )


def download_sectors():
    for name, table in SECTOR_TABLES.items():
        query = f'url=/tables/features.json?q=SELECT * FROM "/19_VSMPE/Stationnement/{table}"'
        text = subprocess.check_output(
            ["curl", "-fsSL", "--max-time", "60", "-G", BOROUGH_MAP, "--data-urlencode", query]
        )
        if not json.loads(text)["features"]:
            raise ValueError("Borough map returned no permit sectors")
        (DIR / f"permit_{name}.json").write_bytes(text)


def permit_areas(name):
    """Shapes and sector numbers of one table of the borough map, in the CSV's coordinates."""
    features = json.loads((DIR / f"permit_{name}.json").read_bytes())["features"]
    return [
        (sh.geometry.shape(f["geometry"]), int(f["properties"]["SECTEUR_NO"].split()[-1]))
        for f in features
    ]


def permit_sector(point, segments, zones):
    """The sector of the permit segment beside a pole, or of the one zone around it."""
    distance, sector = min(((area.distance(point), n) for area, n in segments), default=(math.inf, None))
    if distance < BESIDE:
        return sector
    around = {n for area, n in zones if area.contains(point)}
    return around.pop() if len(around) == 1 else None


def installed(r):
    return (
        r["DESCRIPTION_REP"] == "Réel"
        and r["PAS_SUR_RUE"] != "1"
        and "Enlever" not in r["DESCRIPTION_RAC"]
    )


def orientation(point, roads):
    poly = roads.geometries[roads.nearest(point)]
    target = nearest_points(point, poly.boundary)[1]
    sign = -1 if poly.contains(point) else 1
    dx, dz = sign * (target.x - point.x), sign * (point.y - target.y)
    d = math.hypot(dx, dz)
    return [round(dx / d, 4), round(dz / d, 4)] if d > 1e-5 else [0, 1]


def build():
    boundary = layer("boundary")[0][0]
    xmin, ymin, xmax, ymax = boundary.bounds
    roads = sh.STRtree(
        [g for g, _, kind in layer("roads", "CATEGORIEC") if kind == "Rue"]
    )
    with CSV.open(encoding="utf-8-sig") as f:
        rows = [
            r
            for r in csv.DictReader(f)
            if installed(r)
            and r["X"]
            and r["Y"]
            and xmin - 3 < float(r["X"]) < xmax + 3
            and ymin - 3 < float(r["Y"]) < ymax + 3
        ]
    a, b = transform(
        32188, 2950, [float(r["X"]) for r in rows], [float(r["Y"]) for r in rows]
    )
    segments, zones = permit_areas("segments"), permit_areas("zones")
    poles = {}
    for x, y, r in zip(a, b, rows):
        if not sh.contains_xy(boundary, x, y):
            continue
        key = int(r["POTEAU_ID_POT"])
        u, v = local(x, y)
        if key not in poles:
            poles[key] = {
                "id": key,
                "x": round(u, 2),
                "z": round(v, 2),
                "normal": orientation(sh.Point(x, y), roads),
                "signs": [],
            }
        sign = {
            "code": r["CODE_RPA"],
            "text": r["DESCRIPTION_RPA"],
            "id": int(r["PANNEAU_ID_PAN"]),
            "order": int(r["POSITION_POP"]),
            "arrow": int(r["FLECHE_PAN"]),
        }
        if "S3R" in sign["text"]:
            sector = permit_sector(sh.Point(float(r["X"]), float(r["Y"])), segments, zones)
            if sector:
                sign["sector"] = sector
        poles[key]["signs"].append(sign)
    for pole in poles.values():
        pole["signs"].sort(key=lambda p: -p["order"])
    return list(poles.values())


def transport():
    source = WORK / "markings/markings.json"
    names = WORK / "street_names.json"
    return {
        "poles": build(),
        "routes": json.loads((WORK / "cycling/routes.json").read_text()),
        "crossings": json.loads(source.read_text()) if source.exists() else [],
        "names": json.loads(names.read_text()) if names.exists() else [],
        "date": json.loads((DIR / "survey.json").read_text())["last_modified"][:10],
    }


if __name__ == "__main__":
    import gzip

    if not CSV.exists() or not (DIR / "survey.json").exists():
        download()
    if not all((DIR / f"permit_{name}.json").exists() for name in SECTOR_TABLES):
        download_sectors()
    result = transport()
    dest = WORK / "public/streets.bin"
    dest.parent.mkdir(exist_ok=True)
    dest.write_bytes(
        gzip.compress(
            json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode(),
            6,
            mtime=0,
        )
    )
    print(
        len(result["poles"]),
        "poles",
        sum(len(p["signs"]) for p in result["poles"]),
        "signs",
        len(result["routes"]),
        "segments",
        len(result["crossings"]),
        "crossing groups",
    )
