"""Evaluate parcel cross-sections for street-facing roof edges.

    uv run --with geopandas python -m neighbourhood.strip
    uv run --with geopandas python -m unittest neighbourhood.test_strip

The source products under runs/district/lots stay read-only. Proposed links are
stored separately from the measured roof outlines. A zero setback means the
roof already touches or projects above the sidewalk polygon.
"""

import csv
import json
from collections import Counter, defaultdict

import geopandas as gp
import numpy as np
import shapely as sh
from shapely.affinity import translate

from neighbourhood.lots import MAP, WORK, save, sidewalk_distance, street_axes

OUT = WORK.parent / "strip"
STREETS = ("rue Saint-Hubert", "rue Jarry Est", "rue Drolet")


def normal(edge):
    (x, y), (xx, yy) = edge.coords
    return np.array([y - yy, xx - x]) / edge.length


def project(edge, lot, depth):
    """Project one unambiguous parcel slice onto an oriented roof edge."""
    dx, dy = depth * normal(edge)
    piece = translate(edge, -dx, -dy).intersection(lot)
    if piece.geom_type != "LineString" or piece.length < 2.25:
        return None
    return translate(piece, dx, dy)


def conflict(edge, other):
    # Endpoint rounding and slight parcel azimuths can leave centimetre slivers.
    return edge.distance(other) < 0.02 and edge.intersection(other.buffer(0.02)).length > 0.08


def key(r):
    return r["address"], r["x"], r["y"]


def shape(r):
    return sh.LineString([r["a"], r["b"]])


def roof_edges(buildings):
    origins = []
    segments = []
    for fid, g in buildings.geometry.items():
        ring = sh.orient_polygons(g.simplify(0.14), exterior_cw=True).exterior
        xy = np.asarray(ring.coords)
        ok = np.linalg.norm(np.diff(xy, axis=0), axis=1) >= 2.25
        origins.extend([fid] * int(ok.sum()))
        segments.extend(zip(xy[:-1][ok], xy[1:][ok]))
    return np.array(origins), sh.STRtree(sh.linestrings(segments))


def disputed(segments):
    # Reject both claims when different addresses would occupy the same interval.
    keys = list(segments)
    tree = sh.STRtree(list(segments.values()))
    result = set()
    for i, j in tree.query(tree.geometries, predicate="dwithin", distance=0.02).T:
        if i < j and conflict(tree.geometries[i], tree.geometries[j]):
            result.update([keys[i], keys[j]])
    return result


def mismatch(segment, lot):
    reason = "outside parcel" if segment.disjoint(lot) else "partial intersection"
    return reason, round(float(segment.centroid.distance(lot)), 3)


def scan(samples, buildings, lots, sidewalks, streets):
    xy = np.array([(row["x"], row["y"]) for _, row in samples])
    axes = street_axes(samples, xy)
    origins, edges = roof_edges(buildings)
    claims = defaultdict(list)
    for i, j in lots.sindex.query(sh.points(xy), predicate="within").T:
        claims[i].append(j)
    reason = {}
    slices = []
    for i, (fid, row) in enumerate(samples):
        if row["street"] not in streets:
            continue
        if len(claims[i]) != 1:
            reason[i] = "ambiguous parcel"
            continue
        lot = lots.geometry.iloc[claims[i][0]]
        near = edges.query(lot, predicate="dwithin", distance=1.25)
        selected = near[origins[near] == fid]
        if not len(selected):
            reason[i] = "no roof edge"
            continue
        if not axes[i].any():
            reason[i] = "uncertain street axis"
            continue
        reason[i] = "no parallel edge"
        for j in selected:
            edge = edges.geometries[j]
            n = normal(edge)
            if abs(axes[i] @ n) > 0.4 or (xy[i] - edge.coords[0]) @ n >= -0.05:
                continue
            for depth in [0, 1.0, 1.25]:
                segment = project(edge, lot, depth)
                if segment is not None:
                    slices.append((i, j, depth, segment))
            reason[i] = "short or split slice"
    matches = defaultdict(lambda: defaultdict(dict))
    if not slices:
        return matches, reason, claims
    coordinates = np.array([g.coords for i, j, d, g in slices])
    distances = sidewalk_distance(coordinates[:, 0], coordinates[:, 1], sidewalks, buildings)
    for (i, j, d, g), setback in zip(slices, distances):
        reason[i] = "no clear sidewalk"
        if np.isfinite(setback):
            matches[i][j][d] = g, setback
    return matches, reason, claims


def estimate(slices, row):
    candidates = []
    for depths in slices.values():
        if 1.0 not in depths or 1.25 not in depths:
            continue
        g, s = depths[1.0]
        h, t = depths[1.25]
        if g.hausdorff_distance(h) <= 0.2 and abs(s - t) <= 0.25:
            candidates.append((g, s, 0 in depths))
    point = sh.Point(row["x"], row["y"])
    return min(candidates, key=lambda item: item[0].centroid.distance(point), default=None)


def summarize(rows):
    baseline = sum(r["baseline"] for r in rows)
    added = sum(r["added"] for r in rows)
    odd = sum(int(r["address"].split()[0].split("–")[0]) % 2 for r in rows if r["added"])
    checked = [r["agreement"] for r in rows if r["agreement"] is not None]
    causes = Counter(r["cause"] for r in rows if not r["baseline"])
    gaps = [r["midpoint_gap_m"] for r in rows if r["added"]]
    touching = sum(r["sidewalk_m"] == 0 for r in rows if r["added"])
    return {
        "total": len(rows),
        "baseline": baseline,
        "added": added,
        "added_even": added - odd,
        "added_odd": odd,
        "combined": baseline + added,
        "touching": touching,
        "median_gap_m": round(float(np.median(gaps)), 4) if gaps else None,
        "checked": len(checked),
        "agreed": sum(checked),
        "agreement": round(sum(checked) / len(checked), 4) if checked else None,
        "causes": dict(causes.most_common()),
    }


def audit(streets=STREETS):
    buildings = gp.read_file(MAP, layer="roofs", fid_as_index=True)
    sidewalks = gp.read_file(MAP, layer="sidewalks", where="CATEGORIET='Trottoir'")
    lots = gp.read_file(WORK / "assessments.gpkg", columns=[]).drop_duplicates("geometry")
    addresses = json.loads((WORK / "addresses.json").read_text())
    roofs = json.loads((WORK / "roofs.json").read_text())
    fronts = json.loads((WORK / "fronts.json").read_text())
    samples = [(int(fid), r) for fid, group in roofs.items() for r in group]
    index = {key(r): i for i, (_, r) in enumerate(samples)}
    occupied = defaultdict(list)
    baseline = defaultdict(list)
    for fid, group in fronts.items():
        for r in group:
            occupied[fid].append(shape(r))
            baseline[key(r)].append(shape(r))
    matches, reason, claims = scan(samples, buildings, lots, sidewalks, streets)
    rows = []
    pending = {}
    proposals = defaultdict(list)
    for address in addresses:
        if address["street"] not in streets:
            continue
        k = key(address)
        i = index.get(k)
        row = dict(**address, baseline=bool(baseline[k]), added=False, cause="", agreement=None)
        rows.append(row)
        if i is None:
            row["cause"] = "no roof"
            continue
        fid, r = samples[i]
        row["fid"] = str(fid)
        candidates = matches[i]
        prediction = estimate(candidates, r)
        if baseline[k]:
            if prediction:
                row["agreement"] = any(g.hausdorff_distance(prediction[0]) <= 0.25 for g in baseline[k])
            continue
        if not prediction:
            row["cause"] = "unstable width" if candidates else reason[i]
            continue
        projected, setback, strict = prediction
        if any(conflict(projected, g) for g in occupied[str(fid)]):
            row["cause"] = "overlap"
            continue
        if strict:
            row["cause"] = "ambiguous civic"
            continue
        pending[i] = row, projected, setback
    contested = disputed({i: g for i, (_, g, _) in pending.items()})
    for i, (row, g, setback) in pending.items():
        if i in contested:
            row["cause"] = "competing projection"
            continue
        fid, r = samples[i]
        row["added"] = True
        row["cause"], row["midpoint_gap_m"] = mismatch(g, lots.geometry.iloc[claims[i][0]])
        row["sidewalk_m"] = round(float(setback), 2)
        a, b = np.array(g.coords).round(3).tolist()
        proposals[str(fid)].append(dict(**r, a=a, b=b, setback=row["sidewalk_m"]))
    summary = {street: summarize([r for r in rows if r["street"] == street]) for street in streets}
    return proposals, rows, summary


def table(path, rows):
    with path.open("w", newline="") as stream:
        columns = list(dict.fromkeys(k for r in rows for k in r))
        writer = csv.DictWriter(stream, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def write_reports(out):
    out.mkdir(exist_ok=True, parents=True)
    streets = sorted({r["street"] for r in json.loads((WORK / "addresses.json").read_text())})
    district, rows, summary = audit(streets)
    heldout = summarize([r for r in rows if r["street"] not in STREETS])
    focus = {name: summary[name] for name in STREETS if name in summary}
    proposals = {fid: [r for r in group if r["street"] in STREETS] for fid, group in district.items()}
    save(out / "district.json", district)
    save(out / "district_qa.json", summary)
    save(out / "heldout.json", heldout)
    save(out / "proposals.json", {k: v for k, v in proposals.items() if v})
    save(out / "qa.json", focus)
    table(out / "review.csv", rows)
    report = {**focus, "Other streets": heldout, "District": summarize(rows)}
    table(
        out / "qa.csv",
        [
            dict(
                street=street, **{k: v for k, v in values.items() if k != "causes"}, **values["causes"]
            )
            for street, values in report.items()
        ],
    )


def normal_shift(normals, offsets):
    design = np.column_stack([normals, np.ones(len(offsets))])
    coefs, _, rank, _ = np.linalg.lstsq(design, offsets, rcond=None)
    if rank < 3:
        raise ValueError("Normals do not span two independent directions")
    return {
        "count": len(offsets),
        "east_m": float(coefs[0]),
        "north_m": float(coefs[1]),
        "outward_m": float(coefs[2]),
        "median_residual_m": float(np.median(np.abs(offsets - design @ coefs))),
    }


def surface_check(folder):
    """Check for a shared horizontal offset against steep 2015 height transitions."""
    import rasterio
    from scipy.ndimage import map_coordinates

    faces = [
        r
        for source in [WORK / "fronts.json", folder / "district.json"]
        for group in json.loads(source.read_text()).values()
        for r in group
    ]
    mid = np.array([(np.asarray(r["a"]) + r["b"]) / 2 for r in faces])
    normals = np.array([normal(shape(r)) for r in faces])
    steps = np.linspace(-2.5, 2.5, 51)
    x, y = (mid[:, None, :] + steps[None, :, None] * normals[:, None, :]).transpose(2, 0, 1)

    def sample(file):
        with rasterio.open(MAP.parent / file) as src:
            if src.crs.to_epsg() != 2950:
                raise ValueError("Expected metric surface in EPSG:2950")
            grid = src.read(1).astype(float)
            grid[grid == src.nodata] = np.nan
            col, row = (~src.transform) * (x, y)
            return map_coordinates(grid, [row - 0.5, col - 0.5], order=1, cval=np.nan)

    h = sample("surface.tif") - sample("ground.tif")
    valid = (
        (h[:, 0] > 4)
        & (h[:, 0] < 17)
        & (h[:, -1] < 2)
        & (h[:, -1] > -1)
        & np.all(np.isfinite(h), axis=1)
    )
    distances = steps[np.argmin(np.abs(h[valid] - 0.5 * h[valid, 0, None]), axis=1)]
    save(folder / "surface.json", normal_shift(normals[valid], distances))


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--surface", action="store_true", help="Also compare the municipal elevation grids"
    )
    args = parser.parse_args()
    write_reports(OUT)
    if args.surface:
        surface_check(OUT)
    print((OUT / "qa.csv").read_text())
