"""The simplified map of the whole island that players open, and the ways of its buses.

The streets come from the city's Géobase, the parks from its list of green spaces, the water from
OpenStreetMap, and the metro and the buses from the timetable of the STM.

    python -m neighbourhood.city_map
"""

import csv
import gzip
import io
import json
import zipfile
from collections import Counter

import numpy as np
import shapely as sh
from pyproj import Transformer

from neighbourhood.area import CITY, ROOT

# The middle of the first map, which every other one lies around.
ORIGIN = 295300, 5045000
OUT = ROOT / "street/public/map"
# Metres of water that show around the streets.
MARGIN = 3000
# Metres that an outline may lose on its way into the file.
FINE, ROUGH = 2.5, 9
# Square metres from which a park or a pond is on the map.
PARK, POND = 2500, 6000
# A way that a line takes less often than this is a detour, or a night at the garage.
USUAL = 0.08

# How the city sorts its streets, from 0 for a lane of homes to 8 for a highway, as three widths.
WIDTHS = {8: 3, 7: 2, 6: 2, 5: 1, 9: 1, 0: 0, 4: 0}


# The timetable writes its stations in capitals and each in its own way. These need more than small letters.
STATIONS = {
    "CHAMPS DE MARS": "Champ-de-Mars",
    "CÔTE-DES-NEIGES": "Côte-des-Neiges",
    "CÔTE-STE-CATHERINE": "Côte-Sainte-Catherine",
    "DE L'ASSOMPTION": "Assomption",
    "DE L'ÉGLISE": "De l’Église",
    "IBERVILLE": "D’Iberville",
    "LASALLE": "LaSalle",
    "LONGUEUIL- U. DE SHERBROOKE": "Longueuil",
    "LUCIEN-L'ALLIER": "Lucien-L’Allier",
    "MCGILL": "McGill",
    "PIE IX": "Pie-IX",
    "PLACE D'ARMES": "Place-d’Armes",
    "PLACE DES ARTS": "Place-des-Arts",
    "PLACE ST-HENRI": "Place-Saint-Henri",
    "BERRI-UQAM": "Berri-UQAM",
    "SQUARE VICTORIA-OACI": "Square-Victoria–OACI",
    "ST-LAURENT": "Saint-Laurent",
    "UNIVERSITÉ DE MONTREAL": "Université-de-Montréal",
}


def station(name):
    """How a station of the metro writes its name."""
    bare = " ".join(name.upper().replace("’", "'").removeprefix("STATION").split())
    return STATIONS.get(bare) or bare.title()


def flat(line, fine):
    """The corners of a line in whole metres, one number after the other: the first place, then the steps."""
    at = np.round(sh.get_coordinates(sh.simplify(line, fine))).astype(int)
    kept = np.concatenate([[True], np.any(np.diff(at, axis=0) != 0, axis=1)])
    at = at[kept]
    return np.concatenate([at[:1], np.diff(at, axis=0)]).ravel().tolist() if len(at) > 1 else None


def local(shape):
    return sh.transform(shape, lambda p: np.column_stack([p[:, 0] - ORIGIN[0], ORIGIN[1] - p[:, 1]]))


def streets(roads):
    """Rows of a name, a width and the corners, with the blocks of a street joined."""
    rows = []
    kinds = {}
    for name, sort, line in zip(roads.ODONYME, roads.CLASSE.astype(int), roads.geometry.values):
        if sort in WIDTHS and line is not None:
            named = name if name and "non-nomm" not in name.lower() else ""
            kinds.setdefault((named, WIDTHS[sort]), []).append(line)
    for (name, wide), lines in sorted(kinds.items(), key=lambda kind: (kind[0][1], kind[0][0])):
        for part in sh.get_parts(sh.line_merge(sh.union_all(lines))):
            corners = flat(local(part), FINE)
            if corners:
                rows.append([name, wide, corners])
    return rows


def areas(shapes, least, box):
    """The outlines of what is at least so large, without its small holes."""
    rows = []
    for shape in shapes:
        for part in sh.get_parts(sh.intersection(sh.make_valid(shape), box)):
            if part.geom_type != "Polygon" or part.area < least:
                continue
            rings = [flat(r, ROUGH) for r in (part.exterior, *part.interiors) if sh.Polygon(r).area > least]
            rings = [r for r in rings if r and len(r) > 6]
            if rings:
                rows.append(rings)
    return rows


def water(osm, to_metres):
    """The rivers and lakes of OpenStreetMap, each put together from its banks."""
    found = []
    line = lambda way: sh.LineString(np.column_stack(to_metres.transform([p["lon"] for p in way], [p["lat"] for p in way])))
    for thing in osm["elements"]:
        if thing.get("tags", {}).get("natural") != "water":
            continue
        if thing["type"] == "way":
            if len(thing["geometry"]) > 3:
                found.append(sh.Polygon(line(thing["geometry"])))
            continue
        sides = {"outer": [], "inner": []}
        for m in thing["members"]:
            if len(m.get("geometry", [])) > 1 and m["role"] in sides:
                sides[m["role"]].append(line(m["geometry"]))
        outer, inner = (sh.union_all(list(sh.get_parts(sh.polygonize([sh.union_all(s)])))) if s else sh.Polygon() for s in sides.values())
        found.append(sh.difference(sh.make_valid(outer), sh.make_valid(inner)))
    return local(sh.union_all([sh.make_valid(f) for f in found]))


class Timetable:
    """The lines of the STM: which ways they take, and where the metro stops."""

    def __init__(self, archive, to_metres):
        self.pack = zipfile.ZipFile(archive)
        self.to_metres = to_metres
        self.routes = {r["route_id"]: r for r in self.rows("routes.txt")}
        # How often each line goes each way along each path.
        self.taken = Counter((r["route_id"], r["direction_id"], r["trip_headsign"], r["shape_id"]) for r in self.rows("trips.txt"))
        points = {}
        for r in self.rows("shapes.txt"):
            points.setdefault(r["shape_id"], []).append((int(r["shape_pt_sequence"]), float(r["shape_pt_lon"]), float(r["shape_pt_lat"])))
        self.paths = {name: self.metres([p[1:] for p in sorted(all)]) for name, all in points.items()}

    def rows(self, name):
        return csv.DictReader(io.TextIOWrapper(self.pack.open(name), "utf-8-sig"))

    def metres(self, places):
        x, y = self.to_metres.transform(*np.array(places).T)
        return np.column_stack([x - ORIGIN[0], ORIGIN[1] - y])

    def ways(self, kind):
        """Rows of a line, a colour and its corners, for every path that it usually takes."""
        whole = Counter()
        for (route, way, _, _), n in self.taken.items():
            whole[route, way] += n
        kept = Counter()
        for (route, way, sign, path), n in self.taken.items():
            if self.routes[route]["route_type"] == kind and n > USUAL * whole[route, way]:
                kept[route, sign, path] += n
        for (route, sign, path), _ in sorted(kept.items()):
            corners = flat(sh.LineString(self.paths[path]), FINE)
            if corners:
                yield route, "#" + (self.routes[route].get("route_color") or "009ee0").lower(), sign, corners

    def stations(self):
        """The stations of the metro, once each."""
        found = {}
        for r in self.rows("stops.txt"):
            name = station(r["stop_name"])
            if r["location_type"] == "1" and name not in found:
                x, z = self.metres([(float(r["stop_lon"]), float(r["stop_lat"]))])[0]
                found[name] = [name, round(x), round(z)]
        return sorted(found.values())


def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    packed = gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
    (OUT / name).write_bytes(packed)
    print(name, {k: len(v) for k, v in data.items()}, len(packed), "bytes")


def build(city, water_file):
    import geopandas as gp

    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)
    roads = gp.read_file(city / "geobase.zip").to_crs(2950)
    lines = streets(roads)
    x0, y0, x1, y1 = sh.total_bounds(local(roads.geometry.values))
    box = sh.box(x0 - MARGIN, y0 - MARGIN, x1 + MARGIN, y1 + MARGIN)
    green = [local(sh.transform(sh.geometry.shape(f["geometry"]), lambda p: np.column_stack(to_metres.transform(*p.T)))) for f in json.loads((city / "espace_vert.json").read_text())["features"] if f["geometry"]]
    timetable = Timetable(city / "gtfs.zip", to_metres)
    # Both ways lie under the same line.
    metro = list({route: [route, colour, corners] for route, colour, _, corners in timetable.ways("1")}.values())
    write(
        "city.bin",
        {
            "box": [round(v) for v in box.bounds],
            "water": areas(sh.get_parts(water(json.loads(water_file.read_text()), to_metres)), POND, box),
            "parks": areas(sh.get_parts(sh.union_all([sh.make_valid(g) for g in green])), PARK, box),
            "streets": lines,
            "metro": metro,
            "stations": timetable.stations(),
        },
    )
    write("buses.bin", {"lines": [[route, timetable.routes[route]["route_long_name"], sign, corners] for route, _, sign, corners in timetable.ways("3")]})


if __name__ == "__main__":
    build(CITY, ROOT / "runs/around/water.json")
