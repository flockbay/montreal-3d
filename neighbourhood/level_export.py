"""Prepare a local Blender input with survey-checked sections of shared roofs."""

import json

import numpy as np
import rasterio
import shapely as sh

from neighbourhood.district import OUT, E, N, local
from neighbourhood.elevation import roof_colour, sample
from neighbourhood.roof_levels import DEST, world


def approved(row):
    reference = min(np.mean(row[k]) for k in ("flat", "served"))
    return np.mean(row["levels"]) < reference - 0.05


def sections(building, proposals):
    parts = [sh.from_wkt(p["wkt"]) for p in proposals]
    whole = world(building["rings"])
    if (
        abs(sum(p.area for p in parts) - whole.area) > 0.001
        or sh.union_all(parts).symmetric_difference(whole).area > 0.001
    ):
        raise ValueError(f"Parcel cuts changed footprint {building['id']}")
    result = []
    for part, entry in zip(parts, proposals, strict=True):
        g = sh.orient_polygons(part, exterior_cw=True)
        rings = [
            [[round(x - E, 6), round(N - y, 6)] for x, y in r.coords[:-1]]
            for r in [g.exterior, *g.interiors]
        ]
        result.append(
            {
                **building,
                "h": entry["height"],
                "rings": rings,
                "center": local(g.centroid.x, g.centroid.y),
                "source": "2015 surface by parcel",
                "confidence": "medium",
                "reason": "Shared outline split at estimated height changes",
                "addresses": [],
                "sites": [],
                "faces": [],
            }
        )
        # The Blender shell reads the assigned faces directly.
        del result[-1]["front"]
    for face in building["faces"]:
        segment = sh.LineString([(x + E, N - z) for x, z in (face["a"], face["b"])])
        candidates = [i for i, p in enumerate(parts) if p.buffer(0.18).covers(segment)]
        if len(candidates) != 1:
            raise ValueError(f"Ambiguous frontage {face['address']}")
        result[candidates[0]]["faces"].append(face)
    for address, site in zip(building["addresses"], building["sites"], strict=True):
        point = sh.Point(site[0] + E, N - site[1])
        index = min(range(len(parts)), key=lambda i: parts[i].distance(point))
        result[index]["addresses"].append(address)
        result[index]["sites"].append(site)
    return result


def surface_colour(part, transform, photo):
    interior = part.buffer(-0.9)
    if interior.is_empty:
        return None
    color, occlusion = roof_colour(sample(interior, transform, photo))
    return color if occlusion <= 0.6 else None


def build():
    data = json.loads((OUT / "district.json").read_text())
    proposals = json.loads((DEST / "proposals.json").read_text())
    selected = {
        r["id"] for r in json.loads((DEST / "checks.json").read_text()) if approved(r)
    }
    with rasterio.open(DEST.parent / "elevation/aerial.tif") as src:
        photo = src.read().transpose(1, 2, 0)
        transform = src.transform
    observed = 0
    objects = []
    for b in data["buildings"]:
        if b["id"] in selected:
            for piece in sections(b, proposals[str(b["id"])]):
                color = surface_colour(world(piece["rings"]), transform, photo)
                if color:
                    observed += 1
                    piece["color"] = color
                objects.append(piece)
        else:
            objects.append(b)
    data["buildings"] = objects
    (DEST / "district.json").write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    )
    print(observed, "section colours from imagery")
    print(len(selected), "surveyed outlines split,", len(objects), "building objects")


if __name__ == "__main__":
    build()
