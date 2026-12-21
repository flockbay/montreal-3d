"""Use a crest supported by disjoint views to locate the entrance axis."""

from pathlib import Path

from neighbourhood import (
    kit,
    kit_crest,
    kit_multiview,
    kit_parapet,
    kit_triplex,
    kit_triplex_trial,
)
from neighbourhood import kit_colonnade_trial as trial

SEALED = Path(__file__).with_name("kit_triplex_crest_fits.json")


def cohort():
    rows, _, fits = kit_triplex_trial.replay()
    return (
        {k: r for k, r in rows.items() if fits[k]["skip"] == "uncertain roof"},
        fits,
        kit_triplex_trial.cohort()[2],
    )


def conflicts(plan, curb):
    if not curb:
        return ["no curb position"]
    _, grade, depth = plan["flight"][2][-1]
    approach = 100 * plan["decks"][2][3] + (plan["entry"][2] - 1) * plan["going"]
    return [
        name
        for name, problem in [
            ("upper flight", depth > curb["toe"]),
            ("front steps", approach > curb["toe"]),
            ("grade", abs(grade - curb["level"]) > 17),
        ]
        if problem
    ]


def predict(k, row, prior, reserved, tree):
    views, failed = kit_multiview.working(k, row, reserved)
    used = [v["id"] for v in views]
    if used != prior["used"] or failed != prior["failed"]:
        raise ValueError("Working views changed")
    record = {"used": used, "failed": failed, "plan": None, "conflicts": []}
    crest = kit_crest.fit(
        row, {"views": [{"id": v["id"], "shift": v["shift"]} for v in views]}
    )
    if not crest:
        return record | {"skip": "crest lacks agreement"}
    plan, reason = kit_triplex.draw(row["width"], views, None, crest=crest)
    if not plan:
        return record | {"skip": reason}
    # Fit independently of the curb, then retain any contradiction for review.
    draft, reason = trial.approach(row, views, plan, None)
    if not draft:
        return record | {"skip": reason}
    result = kit_parapet.apply(draft, crest)
    if not result:
        return record | {"skip": "crest does not fit above openings"}
    curb = kit_multiview.curb(row, tree)
    return record | {
        "plan": result,
        "skip": None,
        "curb": curb,
        "conflicts": conflicts(result, curb),
        "geometry": kit.signature(kit.construct(result, row["width"], {})),
    }


def replay():
    return trial.verify(*cohort(), SEALED)


if __name__ == "__main__":
    trial.freeze(*cohort(), predict, SEALED)
