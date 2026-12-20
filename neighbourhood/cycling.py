"""Compile the Montréal cycling network in local Villeray metres."""

import json
import subprocess
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse

import geopandas as gp
import numpy as np
import shapely as sh

from neighbourhood.lots import MAP, save

OUT = Path("runs/district/cycling")
KINDS = {"1": "shared", "3": "painted", "4": "protected", "5": "offroad", "8": "velorue"}


def dataset(name, filename):
    dest = OUT / filename
    if not dest.exists():
        curl = ["curl", "-fsS", "--max-time", "90", "--retry", "2"]
        data = json.loads(
            subprocess.check_output(
                [*curl, "https://donnees.montreal.ca/api/3/action/package_show?id=" + name]
            )
        )
        url = next(
            item["url"] for item in data["result"]["resources"] if item["url"].endswith("/" + filename)
        )
        headers = subprocess.check_output([*curl, "-I", url], text=True)
        target = next(
            (
                line.split(": ", 1)[1]
                for line in headers.splitlines()
                if line.lower().startswith("location:")
            ),
            url,
        )
        if urlparse(target).scheme != "https":
            raise ValueError("Unexpected municipal download URL")
        temp = dest.with_suffix(".part")
        subprocess.run([*curl, "-L", target, "-o", temp], check=True)
        temp.replace(dest)
    return dest


def local(line):
    return [[round(x - 295300, 2), round(5045000 - y, 2)] for x, y in line.coords]


def cross_section(line, fraction):
    p = np.asarray(line.interpolate(fraction, normalized=True).coords[0])
    v = np.asarray(line.interpolate(fraction + 0.02, normalized=True).coords[0]) - p
    return p, np.array([-v[1], v[0]]) / np.linalg.norm(v)


def street(line, road_id, roads):
    if road_id in roads.index:
        return roads.loc[road_id], "id"
    # Replaced street segment identifiers can leave an unmatched line.
    near = []
    for fraction in (0.1, 0.25, 0.5, 0.75, 0.9):
        point = line.interpolate(fraction, normalized=True)
        candidates = roads.sindex.nearest(point, max_distance=10, return_all=False)
        if not len(candidates[1]):
            return None, "unknown"
        near.append(roads.iloc[candidates[1, 0]])
    if len({road.ODONYME for road in near}) != 1:
        return None, "unknown"
    return near[2], "nearby"


def alignment(line, road):
    offsets = []
    for t in [0.25, 0.5, 0.75]:
        p, n = cross_section(line, t)
        axis = road.geometry
        q = axis.interpolate(axis.project(sh.Point(p)))
        offsets.append((p - q.coords[0]) @ n)
    delta = axis.project(sh.Point(line.coords[-1])) - axis.project(sh.Point(line.coords[0]))
    return float(np.median(offsets)), int(road.SENS_CIR) * int(np.sign(delta))


def display(line, side, walks):
    if side not in ("left", "right"):
        return line, 0.0
    sign = 1 if side == "left" else -1
    widths = []
    for t in [0.25, 0.5, 0.75]:
        p, n = cross_section(line, t)
        ray = sh.LineString([p, p + sign * 12 * n])
        hits = walks.query(ray, predicate="intersects")
        if len(hits):
            widths.append(
                min(sh.Point(p).distance(walks.geometries[i].intersection(ray)) for i in hits)
            )
    if len(widths) < 2 or max(widths) - min(widths) > 2:
        return line, 0.0
    amount = sign * float(np.clip(np.median(widths) - 1.25, 0, 5.5))
    moved = line.offset_curve(amount)
    if moved.geom_type != "LineString" or abs(moved.length - line.length) > line.length * 0.1:
        return line, 0.0
    return moved, round(amount, 2)


def segment(group, line, roads, walks):
    rows = sorted(group, key=lambda r: int(r.TYPE_VOIE_CODE), reverse=True)
    r = rows[0]
    kind = KINDS[r.TYPE_VOIE_CODE]
    bidirectional = r.TYPE_VOIE2_CODE in ("44", "84", "31") or len(rows) > 1
    offroad = kind == "offroad"
    road, link = street(line, int(r.ID_TRC), roads)
    name = (
        road.ODONYME
        if road is not None
        else "Route verte"
        if r.ROUTE_VERTE == "Oui"
        else "Réseau cyclable"
    )
    distance, flow = alignment(line, road) if road is not None else (None, 0)
    if link != "id":
        flow = 0
    lanes = sum(int(item.NBR_VOIE) for item in rows)
    source = (
        "offroad"
        if offroad
        else "unlinked"
        if distance is None
        else "street-axis"
        if abs(distance) < 0.5
        else "offset"
    )
    if bidirectional or (lanes == 2 and flow == 0):
        direction = "both"
    elif flow:
        direction = "forward" if flow > 0 else "reverse"
    else:
        direction = "unknown"
    side = "unknown"
    if kind in ("painted", "protected"):
        if direction == "both" and r.TYPE_VOIE2_CODE != "44":
            side = "both"
        elif source == "offset" and 0.8 <= abs(distance) <= 10:
            side = "left" if distance > 0 else "right"
        elif direction in ("forward", "reverse"):
            side = "right" if direction == "forward" else "left"
    moved, shift = display(line, side, walks) if link == "id" else (line, 0.0)
    return {
        "id": int(r.ID_CYCL),
        "ids": [int(item.ID_CYCL) for item in rows],
        "roadId": int(r.ID_TRC),
        "name": name,
        "nameSource": link,
        "kind": kind,
        "kinds": [KINDS[item.TYPE_VOIE_CODE] for item in rows],
        "season": "year-round" if r.SAISONS4 == "Oui" else "seasonal",
        "direction": direction,
        "side": side,
        "source": source,
        "lanes": lanes,
        "separator": r.SEPARATEUR_DESC if isinstance(r.SEPARATEUR_DESC, str) else "",
        "routeVerte": r.ROUTE_VERTE == "Oui",
        "subtype": r.TYPE_VOIE2_DESC,
        "points": local(line),
        "displayPoints": local(moved),
        "displayOffset": shift,
        "length": round(line.length, 3),
    }


def build():
    OUT.mkdir(exist_ok=True, parents=True)
    data = gp.read_file(dataset("pistes-cyclables", "reseau_cyclable.geojson")).to_crs(2950)
    roads = gp.read_file(dataset("geobase", "geobase.zip")).to_crs(2950).set_index("ID_TRC")
    boundary = gp.read_file(MAP, layer="boundary").geometry.union_all()
    walks = sh.STRtree(gp.read_file(MAP, layer="sidewalks", where="CATEGORIET='Trottoir'").geometry)
    clipped = gp.clip(data[data.AVANCEMENT_CODE == "E"], boundary)
    unique = defaultdict(list)
    for row in clipped.sort_values("ID_CYCL").itertuples():
        for piece in sh.get_parts(row.geometry):
            if piece.geom_type == "LineString" and piece.length > 0:
                unique[piece.normalize().wkb].append((row, piece))
    routes = []
    lengths = Counter()
    for members in unique.values():
        line = members[0][1]
        entry = segment([r for r, _ in members], line, roads, walks)
        routes.append(entry)
        lengths[entry["kind"]] += line.length
    if abs(sum(lengths.values()) - clipped.union_all().length) > 0.1:
        raise ValueError("Partial overlaps require a network review")
    stats = {
        "records": len(clipped),
        "segments": len(routes),
        "metres": dict(lengths),
        "total": sum(lengths.values()),
        "duplicateMetres": clipped.length.sum() - sum(lengths.values()),
        "source": Counter(row["source"] for row in routes),
        "seasonalMetres": sum(r["length"] for r in routes if r["season"] == "seasonal"),
        "displayShifted": sum(r["displayOffset"] != 0 for r in routes),
        "inferredNames": sum(r["nameSource"] == "nearby" for r in routes),
    }
    return routes, stats


if __name__ == "__main__":
    routes, stats = build()
    save(OUT / "routes.json", routes)
    save(OUT / "summary.json", stats)
    print(stats)
