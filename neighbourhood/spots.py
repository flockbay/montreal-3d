"""Where a visit may go first: the largest parks of the area.

    AREA=petite-patrie python -m neighbourhood.spots
"""

import json
import math
from collections import defaultdict

from neighbourhood.area import PILOT, PLACE, local
from neighbourhood.district import layer


def largest(parks, many=3):
    """Rows of name and outline to the names, middles and sizes of the largest, whose pieces count together."""
    pieces = defaultdict(list)
    for name, shape in parks:
        pieces[name].append(shape)
    ranked = sorted(pieces.items(), key=lambda p: -sum(s.area for s in p[1]))[:many]
    found = []
    for name, shapes in ranked:
        middle = max(shapes, key=lambda s: s.area).centroid
        x, z = local(middle.x, middle.y)
        # Metres across the view: the park and the first homes around it.
        across = 1.1 * math.sqrt(sum(s.area for s in shapes)) + 60
        found.append({"name": name, "x": round(x), "z": round(z), "scale": int(round(across, -1))})
    return found


def named(kind, link, name):
    """The full name of a park. The city writes only the last word of most."""
    return " ".join(word for word in (kind, link, name) if word).replace("' ", "'")


if __name__ == "__main__":
    if PILOT:
        raise SystemExit("The places to see in Villeray were chosen by hand.")
    parks = [(named(*words), shape) for shape, _, *words in layer("parks", "Type", "Lien", "Nom")]
    spots = {"explore": largest(parks), "also": [], "about": []}
    PLACE.mkdir(parents=True, exist_ok=True)
    (PLACE / "spots.json").write_text(json.dumps(spots, ensure_ascii=False, indent=2) + "\n")
    print(*(s["name"] for s in spots["explore"]), sep=", ")
