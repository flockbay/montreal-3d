"""Compile the STM's scheduled stop passages into one download per route."""

import csv
import datetime as dt
import gzip
import io
import json
from collections import defaultdict
from itertools import groupby

import numpy as np
import shapely as sh
from shapely.ops import substring


def seconds(stamp):
    h, m, s = map(int, stamp.split(":"))
    return (h * 60 + m) * 60 + s


def service_days(calendar, changes, ids):
    weekdays = "monday tuesday wednesday thursday friday saturday sunday".split()
    start = min(dt.date.fromisoformat(r["start_date"]) for r in calendar)
    end = max(dt.date.fromisoformat(r["end_date"]) for r in calendar)
    days = [set() for _ in range((end - start).days + 1)]
    for row in calendar:
        for i in range((dt.date.fromisoformat(row["start_date"]) - start).days,
                       (dt.date.fromisoformat(row["end_date"]) - start).days + 1):
            if row[weekdays[(start.weekday() + i) % 7]] == "1":
                days[i].add(ids[row["service_id"]])
    for row in changes:
        day = days[(dt.date.fromisoformat(row["date"]) - start).days]
        service = ids[row["service_id"]]
        if row["exception_type"] == "1":
            day.add(service)
        else:
            day.discard(service)
    return (start - dt.date(1970, 1, 1)).days, [sorted(d) for d in days]


def distances(corners, places):
    """Stops in their order along the same rounded path the game uses, including loops."""
    path = sh.LineString(np.cumsum(np.reshape(corners, (-1, 2)), axis=0))
    points = sh.points(places)
    along = sh.line_locate_point(path, points)
    # Opposite platforms at a terminus can share the same stop coordinates.
    if points[0].distance(sh.Point(path.coords[0])) < 30:
        along[0] = 0
    if points[-1].distance(sh.Point(path.coords[-1])) < 30:
        along[-1] = path.length
    # At a terminus the route may pass its last stop on the way out.
    for i in range(1, len(along)):
        if along[i] < along[i - 1]:
            tail = substring(path, along[i - 1], path.length)
            along[i] = along[i - 1] + (tail.project(points[i]) if tail.length else 0)
    return np.rint(along).astype(int).tolist()


def buses(timetable, folder, flat, fine):
    calendar = list(timetable.rows("calendar.txt"))
    changes = list(timetable.rows("calendar_dates.txt"))
    ids = {v: i for i, v in enumerate(sorted({r["service_id"] for r in calendar + changes}))}
    first, days = service_days(calendar, changes, ids)
    routes = timetable.routes
    lines, ways, trips = [], {}, {}
    for row in timetable.rows("trips.txt"):
        route, shape, sign = row["route_id"], row["shape_id"], row["trip_headsign"]
        if routes[route]["route_type"] != "3":
            continue
        key = route, shape, sign
        if key not in ways:
            corners = flat(sh.LineString(timetable.paths[shape]), fine)
            ways[key] = len(lines)
            lines.append([route, routes[route]["route_long_name"], sign, corners])
        trips[row["trip_id"]] = route, ways[key], ids[row["service_id"]]
    stops = {r["stop_id"]: (float(r["stop_lon"]), float(r["stop_lat"])) for r in timetable.rows("stops.txt")}
    positions = dict(zip(stops, timetable.metres(list(stops.values()))))
    patterns = defaultdict(dict)
    # The STM groups stop_times by trip. Drop each trip's source rows after converting it.
    with timetable.pack.open("stop_times.txt") as raw:
        rows = csv.reader(io.TextIOWrapper(raw, "utf-8-sig"))
        header = next(rows)
        trip, when, stop, order = map(header.index, ["trip_id", "departure_time", "stop_id", "stop_sequence"])
        for key, calls in groupby(rows, key=lambda r: r[trip]):
            if key not in trips:
                continue
            route, line, service = trips.pop(key)
            calls = sorted(calls, key=lambda r: int(r[order]))
            sequence = tuple(r[stop] for r in calls)
            pattern = patterns[route].setdefault((line, sequence), {})
            times = [seconds(r[when]) for r in calls]
            pattern.setdefault(service, []).append([times[0], *[b - a for a, b in zip(times, times[1:])]])
    if trips:
        raise ValueError(f"{len(trips)} bus trips have no timetable")
    folder.mkdir(exist_ok=True, parents=True)
    for number, patterns_of_line in patterns.items():
        rows = []
        for (line, sequence), trips_by_service in patterns_of_line.items():
            along = distances(lines[line][3], [positions[k] for k in sequence])
            if along[0] >= along[-1]:
                raise ValueError(f"No distance between the termini of route {number}")
            rows.append([line, along, {k: sorted(v) for k, v in trips_by_service.items()}])
        packed = json.dumps(rows, separators=(",", ":")).encode()
        (folder / f"{number}.bin").write_bytes(gzip.compress(packed, 6, mtime=0))
    return {"lines": lines, "calendar": [first, days]}
