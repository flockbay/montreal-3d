"""Keep the BIXI stations, fuel stations and street works that are this area's own, by the rule of `seam.py`.

    AREA=petite-patrie python -m neighbourhood.share_places
"""

import json

from neighbourhood import seam
from neighbourhood.area import PLACE


def own(rows):
    return [r for r, k in zip(rows, seam.mine_local([(r["x"], r["z"]) for r in rows])) if k]


def lines(rows, **how):
    return "\n" + ",\n".join(json.dumps(r, ensure_ascii=False, **how) for r in rows) + "\n"


def share(name, text):
    """The text of one list with this area's rows only, in the form that its maker gave it."""
    found, tight = json.loads(text), {"separators": (",", ":")}
    if name == "bixiStations":
        return f"[{lines(own(found))}]\n"
    if name == "fuelStations":
        rows = json.dumps({"day": found["day"], "stations": own(found["stations"])}, ensure_ascii=False, **tight)
        return rows.replace('{"brand"', '\n{"brand"') + "\n"
    return f'{{"date":"{found["date"]}","permits":[{lines(own(found["permits"]), **tight)}]}}\n'


if __name__ == "__main__":
    for name in ("bixiStations", "fuelStations", "summer", "winter"):
        file = PLACE / f"{name}.json"
        before, after = file.read_text(), share(name, file.read_text())
        if len(json.loads(before)) and after != before:
            file.write_text(after)
        print(name, before.count('"x":'), "places,", after.count('"x":'), "kept")
