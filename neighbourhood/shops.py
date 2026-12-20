"""Join Montréal commercial survey records to mapped street frontages."""

import csv
import gzip
import json
import math
import re
import subprocess
import unicodedata
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from functools import lru_cache

import numpy as np
import shapely as sh
from rasterio.warp import transform

from neighbourhood.district import OUT, WORK, E, N, layer

DIR = WORK / "shops"
SURVEYS = ["locaux-commerciaux0", "locaux-commerciaux1", "etablissements-alimentaires0"]
RESOURCES = [
    "01ded48e-f982-4703-975e-4be0769ef3ee",
    "fb2e534a-c573-45b5-b62b-8f99e3a37cd1",
    "28a4957d-732e-48f9-8adb-0624867d9bb0",
]


def download():
    DIR.mkdir(parents=True, exist_ok=True)
    for key, resource in zip(SURVEYS, RESOURCES):
        dst = DIR / (key + ".csv")
        if dst.exists():
            continue
        url = "https://donnees.montreal.ca/api/3/action/resource_show?id=" + resource
        info = json.loads(subprocess.check_output(["curl", "-fsSL", url]))["result"]
        headers = subprocess.check_output(["curl", "-fsSI", info["url"]], text=True)
        location = next(
            (
                line.split(": ", 1)[1]
                for line in headers.splitlines()
                if line.lower().startswith("location:")
            ),
            info["url"],
        )
        tmp = dst.with_suffix(".tmp")
        if subprocess.run(
            ["curl", "-fsSL", "--max-time", "120", "-o", str(tmp), location],
            check=False,
        ).returncode:
            raise RuntimeError("Survey download failed")
        tmp.replace(dst)


def normalize(text):
    base = unicodedata.normalize("NFD", text.casefold())
    return " ".join(
        re.findall(
            "[a-z0-9]+", "".join(c for c in base if not unicodedata.combining(c))
        )
    )


@lru_cache(None)
def civic(text):
    match = re.match(r"^\s*(\d+)(?:[–-](\d+))?(?:-?[A-Za-z])?\s+(.+)", text)
    if not match:
        return 0, 0, ""
    a, b, street = match.groups()
    street = re.sub(" est$", " e", re.sub(" ouest$", " o", normalize(street)))
    return int(a), int(b or a), street


def contains(roof, shop):
    a, b, street = civic(roof)
    n, _, road = civic(shop)
    return bool(street and street == road and a <= n <= b and (n - a) % 2 == 0)


def survey(key):
    with (DIR / (key + ".csv")).open(encoding="utf-8-sig") as f:
        rows = [
            r
            for r in csv.DictReader(f)
            if r.get("LONG", r.get("longitude")) and r.get("LAT", r.get("latitude"))
        ]
    xs, ys = transform(
        4326,
        2950,
        [float(r.get("LONG", r.get("longitude"))) for r in rows],
        [float(r.get("LAT", r.get("latitude"))) for r in rows],
    )
    inside = sh.contains_xy(layer("boundary")[0][0], xs, ys)
    return [
        dict(r, point=[x - E, N - y]) for r, x, y, ok in zip(rows, xs, ys, inside) if ok
    ]


def distance(a, b):
    return math.dist(a, b)


def project(point, a, b):
    length = distance(a, b)
    t = sum((p - x) * (y - x) for p, x, y in zip(point, a, b)) / length**2
    return t * length, distance(point, along(a, b, min(length, max(0, t * length))))


def along(a, b, s):
    return [round(x + (y - x) * s / distance(a, b), 3) for x, y in zip(a, b)]


def shopfront(r, by_street):
    address = r["ADRESSE"]
    point = r["point"]
    candidates = []
    street_points = by_street[civic(address)[2]]
    coords = np.array([site for _, _, site in street_points])
    axis = None
    if len(coords) >= 6:
        near = coords[np.argsort(np.linalg.norm(coords - point, axis=1))[:32]]
        values, vectors = np.linalg.eigh(np.cov(near.T))
        if values[1] > values[0] * 2:
            axis = vectors[:, 1]
    for civic_name, b, site in by_street[civic(address)[2]]:
        if not contains(civic_name, address) or distance(site, point) > 32:
            continue
        matches = [f for f in b["faces"] if f["address"] == civic_name]
        if not matches:
            ring = b["rings"][0]
            for i, setback in enumerate(b["front"]):
                if setback < 0:
                    continue
                a, d = ring[i], ring[(i + 1) % len(ring)]
                if project(point, a, d)[1] > 10 or project(site, a, d)[1] > 16:
                    continue
                matches.append({"a": a, "b": d, "setback": setback, "fallback": True})
        for f in matches:
            a, d = f["a"], f["b"]
            if distance(a, d) < 2.3:
                continue
            if (
                axis is not None
                and abs(np.dot(axis, np.subtract(d, a))) / distance(a, d) < 0.78
            ):
                continue
            if axis is None and f.get("fallback"):
                continue
            t, gap = project(point, a, d)
            if gap > 18:
                continue
            score = (
                gap + 0.17 * distance(site, point) + max(0, 4 - distance(a, d)) * 0.75
            )
            candidates.append((score, b, f, t))
    if not candidates:
        return None
    return min(candidates, key=lambda c: c[0])


def similar(s, t):
    a = normalize(s)
    b = normalize(t)
    return a == b or (
        min(len(a), len(b)) > 3
        and (a in b or b in a or SequenceMatcher(None, a, b).ratio() >= 0.8)
    )


def compile_shops():
    current, prior, food = map(survey, SURVEYS)
    previous = {civic(r["ADRESSE"]): r["NOM_ETAB"] for r in prior}
    permits = defaultdict(list)
    for r in food:
        if r["statut"] == "Ouvert":
            permits[civic(r["address"])].append(r["name"])
    by_street = defaultdict(list)
    for b in json.loads((OUT / "district.json").read_text())["buildings"]:
        for name, site in zip(b["addresses"], b["sites"]):
            by_street[civic(name)[2]].append((name, b, site))
    skips = Counter()
    groups = defaultdict(list)
    records = []
    conflicts = []
    for r in current:
        addr = r["ADRESSE"]
        name = " ".join(r["NOM_ETAB"].split())
        if name == "VACANT":
            skips["vacant"] += 1
            continue
        if (
            r["MULTIOCCUPANT"] == "Oui"
            or r["ENFANT"] == "Oui"
            or not r["ETAGE"].startswith("RC")
            or normalize(name)
            in {
                "bureau",
                "bureaux",
                "nettoyeur",
                "dentiste",
                "clinique medicale",
                "local commercial",
                "restaurant",
                "depanneur",
                "n a",
            }
        ):
            skips["shared, secondary or unclear"] += 1
            continue
        match = shopfront(r, by_street)
        if not match:
            skips["no unambiguous civic link"] += 1
            continue
        _score, b, f, t = match
        status = permits[civic(addr)]
        if addr == "220 rue Villeray" and "LA COURTEPOINTE" in status:
            name = "La Courtepointe"
        if addr == "7331 avenue Henri-Julien" and "RESTAURANT BERTO" in status:
            name = "Berto"
        corroborated = any(similar(name, s) for s in status)
        if status and not corroborated and r["ID_USAGE1"] in {"A", "D"}:
            conflicts.append(
                {
                    "key": r["ID"].strip("{}"),
                    "address": addr,
                    "name": name,
                    "operators": sorted(set(status)),
                    "point": r["point"],
                    "roof": b["id"],
                }
            )
            skips["food listing differs"] += 1
            continue
        row = {
            "name": name,
            "address": addr,
            "roof": b["id"],
            "key": r["ID"].strip("{}"),
            "category": r["USAGE1"],
            "kind": r["ID_USAGE1"],
            "style": "inferred",
            "previous": similar(name, previous.get(civic(addr), "")),
            "food": corroborated,
            "fallback": f.get("fallback", False),
            "a": f["a"],
            "b": f["b"],
            "setback": f["setback"],
            "t": t,
            "faceA": f["a"],
            "faceB": f["b"],
        }
        if addr == "220 rue Villeray" and name == "La Courtepointe":
            row.update(
                style="vertical",
                reference="https://www.lacourtepointemtl.com/",
                photoDate="Operator gallery",
            )
        if addr == "7331 avenue Henri-Julien" and name == "Berto":
            row.update(
                style="projecting",
                reference="https://miseajour.studio/berto",
                photoDate="Design studio",
            )
        if addr == "7659 rue Saint-Denis" and "HUIS CLOS" in status:
            row.update(
                name="Huis Clos",
                style="window",
                reference="https://commons.wikimedia.org/wiki/File:1_Huit_Clos_Villeray_Montr%C3%A9al_111.jpg",
                photoDate="2017",
            )
        if addr == "521 rue Faillon E" and name == "Restaurant Daou":
            adjoining = next(
                (
                    other
                    for other in b["faces"]
                    if contains(other["address"], "519 rue Faillon E")
                    and distance(f["b"], other["a"]) < 0.1
                ),
                None,
            )
            if adjoining and any(
                s["ADRESSE"] == "519 rue Faillon E" and s["NOM_ETAB"] == name
                for s in current
            ):
                row.update(
                    style="raised",
                    address="519 rue Faillon E",
                    reference="https://commons.wikimedia.org/wiki/File:Daou_Restaurant_Villeray_Montr%C3%A9al_6780.jpg",
                    photoDate="2017",
                    extension=adjoining["b"],
                    food=any(
                        similar(name, p) for p in permits[civic("519 rue Faillon")]
                    ),
                )
        if addr == "7468 rue Drolet" and name == "Postes Canada":
            row.update(style="plaque", photoDate="Drolet capture")
        groups[(b["id"], *f["a"], *f["b"])].append(row)
    for group in groups.values():
        group.sort(key=lambda r: r["t"])
        for i, r in enumerate(group):
            a, b = r["a"], r["b"]
            length = distance(a, b)
            low = 0 if i == 0 else (group[i - 1]["t"] + r["t"]) / 2
            high = length if i + 1 == len(group) else (r["t"] + group[i + 1]["t"]) / 2
            if length > 13:
                low = max(low, r["t"] - 5.5)
                high = min(high, r["t"] + 5.5)
            if high - low < 2.25 or any(
                abs(r["t"] - o["t"]) < 1.7 for o in group if o is not r
            ):
                skips["overlap"] += 1
                continue
            r["a"] = along(a, b, low)
            r["b"] = along(a, b, high)
            if "extension" in r:
                r["b"] = r.pop("extension")
            records.append(r)
    for r in records:
        del r["t"]
    return {
        "total": len(current),
        "vacant": skips["vacant"],
        "excluded": dict(skips),
        "stores": records,
        "conflicts": conflicts,
    }


if __name__ == "__main__":
    download()
    result = compile_shops()
    rows = result["stores"]
    print(
        result["total"],
        result["excluded"],
        len(rows),
        Counter(k for r in rows for k in ["previous", "food", "fallback"] if r[k]),
    )
    (DIR / "matches.json").write_text(json.dumps(result, ensure_ascii=False))
    (OUT / "shops.bin").write_bytes(
        gzip.compress(
            json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode(),
            6,
            mtime=0,
        )
    )
