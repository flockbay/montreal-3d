"""Register separate municipal cameras after checking the frozen drawings."""

import os
from pathlib import Path
from statistics import mean

import cv2 as cv

from neighbourhood import (
    kit,
    kit_axes_check,
    kit_batch,
    kit_colonnade_trial,
    kit_duplex_check,
    kit_gallery_check,
    kit_multiview,
    kit_parapet_trial,
    kit_register,
    kit_register_check,
    kit_showcase,
)
from neighbourhood import kit_district as dk

MARKS = Path(__file__).with_name("kit_colonnade_checks.json")


def guard(used, audit, marked):
    if (
        set(audit) != set(marked)
        or set(used) & set(audit)
        or len(audit) != len(set(audit))
    ):
        raise ValueError("Require separate audit cameras and all outcomes")


def register(row, views, cid):
    v = dk.camera(row["face"], cid)
    image = kit_parapet_trial.image(row, v, dk.crop(row))
    result = kit_register.pool(views, v | {"image": image}, row["width"])
    if result:
        return v | {"shift": result["shift"], "registered": True, "label": "Check"}


def evaluate():
    return audit(*kit_colonnade_trial.replay(), MARKS)


def crest_checks():
    from neighbourhood import kit_triplex_crest

    return audit(
        *kit_triplex_crest.replay(), MARKS.with_name("kit_triplex_crest_checks.json")
    )


def audit(rows, results, observations):
    all_rows, previous = kit_batch.replay()
    reserved = {r["reserved"] for r in all_rows.values()}
    marks = dk.read(observations)
    if set(marks) != {k for k, r in results.items() if r["plan"]}:
        raise ValueError("Incomplete survey")
    samples = []
    for k, labels in marks.items():
        row = rows[k]
        fit = results[k]
        ids = kit_duplex_check.order(k, row)
        guard(fit["used"] + fit["failed"], ids, labels)
        views, _ = kit_multiview.working(k, row, reserved)
        if [v["id"] for v in views] != fit["used"]:
            raise ValueError("Changed fitting cameras")
        sample = {
            "row": row,
            "conflicts": fit.get("conflicts", []),
            "before": previous[k],
            "plan": fit["plan"],
            "checks": [],
            "failed": [],
            "views": [
                {j: v[j] for j in ["pose", "id", "shift", "registered"]} for v in views
            ],
        }
        for cid in ids:
            v = register(row, views, cid)
            if bool(v) != bool(labels[cid]):
                raise ValueError("Changed camera registration")
            if not v:
                sample["failed"].append(cid)
                continue
            obs = labels[cid] | {"id": cid}
            kit_register_check.validate_marks(obs)
            scores = [
                kit_axes_check.tally(p["openings"], obs["openings"], v["shift"])
                for p in (previous[k]["plan"], fit["plan"])
            ]
            corners = kit_gallery_check.errors(fit["plan"]["decks"][:2], v, obs)
            sample["checks"].append(
                {"view": v, "obs": obs, "scores": scores, "corners": corners}
            )
        samples.append(sample)
    return samples


def cards():
    output = []
    for sample in evaluate() + crest_checks():
        row = sample["row"]
        plan = sample["plan"]
        checks = sample["checks"]
        crop = [-400, -600, 2000, 1700]
        conflict = bool(sample["conflicts"])
        if conflict:
            note = "Withheld from the atlas. The stair projects into the mapped sidewalk. Check 3 shows the curved flight and the arched windows that the drawing still squares off."
            access = "The long flight extends 53 cm beyond the mapped sidewalk edge. The front steps also cross it. The estimated grade differs by 21 cm."
            camera = "Seven working photos. Check 2 informed development. Checks 1 and 3 show the opposite side of the same panoramas used for the square columns."
        else:
            note = "The tree hides much of the upper entrance. Switch to Check 2 to see the balcony projection and Fit 2 for the roof. The check cameras did not supply any dimensions."
            access = "The raised porch is separate from the long left flight. The curb limits the landing position. The rail and door finishes are approximate."
            camera = "Five working photos. I excluded one unstable alignment. The wall measures 12.75 m in the model and 10.48 m in the municipal envelope."
        photos = []
        for i, record in enumerate(checks, 1):
            v = kit_duplex_check.encode(row, record["view"], crop)
            v.update(
                label=f"Check {i}", marks=kit_showcase.project(v, crop, record["obs"])
            )
            photos.append(v)
            print(row["name"], i, record["scores"], record["corners"])
        for i, v in enumerate(sample["views"], 1):
            photos.append(kit_duplex_check.encode(row, v | {"label": f"Fit {i}"}, crop))
        values = [c for r in checks for c in r["corners"]]
        fixed, fitted = [mean(v) for v in zip(*values, strict=True)]
        n = sum(len(r["obs"]["openings"]) for r in checks)
        before, after = [sum(r["scores"][i][0] for r in checks) for i in (0, 1)]
        unmatched = sum(r["scores"][1][2] for r in checks)
        depth = plan["decks"][0][3]
        output.append(
            {
                "name": row["name"],
                "width": row["width"],
                "height": row["height"],
                "crop": crop,
                "models": [
                    sample["before"]["model"],
                    kit.construct(plan, row["width"], {}),
                ],
                "views": photos,
                "grades": [f"{s}/{n} visible matches" for s in (before, after)],
                "note": note,
                "review": [
                    [
                        "Visible openings",
                        f"{before} to {after} of {n}",
                        f"Counts include repeated views of one opening. I counted {n - after} misses and {unmatched} unmatched predictions across {len(checks)} photos. Some are hidden.",
                    ],
                    [
                        "Balcony corners",
                        f"{fixed:.1f} to {fitted:.1f} px",
                        f"Mean error on {len(values)} visible corners with depth fixed at 1.35 m and estimated at {depth:.2f} m. The two slabs share a depth.",
                    ],
                    [
                        "Street access",
                        f"{plan['entry'][2]} estimated rises",
                        access,
                    ],
                    [
                        "Camera check",
                        f"{len(checks)} of {len(checks) + len(sample['failed'])} aligned",
                        camera,
                    ],
                ],
            }
        )
    return output


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    kit_duplex_check.write(
        cards(),
        "Montreal3D-Galleries",
        "Batch",
        "Fitted",
        "The two proposals come from eleven difficult façades. I marked visible openings and balcony corners in separate photographs. A match requires the same type and at least 40% intersection over union. The marks test placement. They cannot confirm features hidden by branches or parked cars.",
        "Villeray",
    )
