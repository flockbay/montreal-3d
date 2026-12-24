"""Export façade geometry in metres relative to each district street edge."""

import gzip
import json
import math
import re

from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / "street/public"
# Depth of the ground pad under a standalone drawing. The map supplies the yard instead.
GROUND = 4.5
CREDIT = "Saint-Denis and Henri-Julien · reconstructed façades"


def geometry(row, d):
    from neighbourhood import kit_atlas

    kit_atlas.verify(d)
    return drawing(row["face"], d["name"], d["width"], d["model"])


def drawing(f, name, width, m):
    wall = m["wallCells"]
    square = [c for c in wall if len(c) < 8]
    left, right = min(c[0] for c in square), max(c[1] for c in square)
    middle = (left + right) / 2
    scale = math.dist(f["a"], f["b"]) / (right - left)
    grade = m["terrain"]["street"]

    def point(p):
        x, y, z = p
        return [(x - middle) * scale, y - grade, z]

    # The map supplies the yard and terrain. Retain the sill and entry route.
    boxes = []
    approach = {}
    at = []
    for i, (u, y, z, w, h, depth, color, *slope) in enumerate(m["boxes"]):
        at.append(len(boxes))
        if depth == GROUND:
            continue
        x = width / 2 - u
        # Compress deep shop recesses into the facing in front of the solid shell.
        if i and z - depth / 2 < -0.15 and i not in m.get("deep", ()):

            def recess(v):
                return v if v >= -0.15 else -0.15 - 0.04 * (1 - math.exp(v + 0.15))

            front, back = recess(z + depth / 2), recess(z - depth / 2)
            z, depth = (front + back) / 2, front - back
        if (
            h == 0.03
            and math.isclose(z + depth / 2, 4.8)
            and math.isclose(y, grade - 0.01)
        ):
            if "path" in approach:
                approach.setdefault("paths", []).append(len(boxes))
            else:
                approach["path"] = len(boxes)
        boxes.append([*point((x, y, z)), w * scale, h, depth, color, *slope])
    at.append(len(boxes))

    def part(kind, b0, b1, r0, r1, *rest):
        """A named part, with the boxes and rods it stands for and its place on the front."""
        own = [kind, at[b0], at[b1], r0, r1]
        if kind in ("rail", "post"):
            a, b, *look = rest
            return own + [round(v, 3) for p in (a, b) for v in point(p)] + look
        u, y, z, w, h, yaw, *look = rest
        place = [*point((width / 2 - u, y, z)), w * scale, h, yaw]
        return own + [round(v, 3) for v in place] + look

    return {
        "name": name,
        **{k: f[k] for k in ("roof", "a", "b", "projection") if k in f},
        "height": m.get("roof", max(c[3] for c in wall)) - grade,
        "wall": [
            [(l - middle) * scale, (r - middle) * scale, b - grade, t - grade, *finish]
            for l, r, b, t, *finish in wall
        ],
        "brick": m["brick"],
        "iron": m["iron"],
        "flight": [[point(a), point(b)] for a, b in m["flight"] or []],
        "rods": [[point(a), point(b), size, color] for a, b, size, color in m["rods"]],
        "boxes": boxes,
        **approach,
        **({"parts": [part(*p) for p in m["parts"]]} if m.get("parts") else {}),
        **(
            {
                "sheets": [[color, [[round(v, 3) for v in point(p)] for p in points]] for color, points in m["sheets"]]
            }
            if m.get("sheets")
            else {}
        ),
        **(
            {
                "yard": [
                    [kind, round((l - middle) * scale, 3), round((r - middle) * scale, 3), h, color]
                    for kind, l, r, h, color in m["yard"]
                ]
            }
            if m.get("yard")
            else {}
        ),
        **{k: m[k] for k in ("surface", "stair") if k in m},
        **(
            {
                "signs": [
                    [round((l - middle) * scale, 3), round((r - middle) * scale, 3), round(b - grade, 3), round(t - grade, 3), *rest]
                    for l, r, b, t, *rest in m["signs"]
                ]
            }
            if m.get("signs")
            else {}
        ),
        **({"pitched": pitch(m["pitched"], middle, scale)} if m.get("pitched") else {}),
        **(
            {
                "insets": [
                    [round((l - middle) * scale, 4), round((r - middle) * scale, 4), round(b - grade, 4), round(t - grade, 4), d]
                    for l, r, b, t, d in m["insets"]
                ]
            }
            if m.get("insets")
            else {}
        ),
    }


def pitch(roof, middle, scale):
    return roof | ({"peak": (roof["peak"] - middle) * scale} if "peak" in roof else {})


def export():
    from neighbourhood import kit_batch, kit_trial, kit_district as dk
    from neighbourhood.kit_probe import WORK

    rows, _, _ = kit_batch.cohort()
    selected = kit_trial.verify(rows, dk.read(WORK / "selected-drawings.json"))
    kit_batch.exclude_checks(rows, {k: v["used"] for k, v in selected.items()})
    sources = sorted({s for d in selected.values() for s in d["used"]})
    if not all(re.fullmatch(r"[0-9]+", s) for s in sources):
        raise ValueError("Unexpected source identifier")
    return [geometry(rows[k], d) for k, d in selected.items()], sources


if __name__ == "__main__":
    drawings, ids = export()
    encoded = json.dumps(drawings, allow_nan=False, separators=(",", ":")).encode()
    (PUBLIC / "district/facades.bin").write_bytes(gzip.compress(encoded, mtime=0))
    credits = PUBLIC / "district-sources.txt"
    body = credits.read_text().split(CREDIT)[0].rstrip()
    credits.write_text(
        body + "\n\n" + CREDIT + "\n"
        "Ville de Montréal (VdM) on Mapillary, CC BY-SA 4.0. We used multiple "
        "panoramas to estimate wall colours, openings, balconies and stairs. "
        "These façade adaptations are available under the same licence.\n"
        "https://creativecommons.org/licenses/by-sa/4.0/\n"
        + "".join(f"https://www.mapillary.com/app/?pKey={i}&focus=photo\n" for i in ids)
    )
