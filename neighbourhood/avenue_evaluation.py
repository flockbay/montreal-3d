"""Review physical contradictions separately from uncertain photographic interpretations."""

import math
import json

from neighbourhood.avenue_grade import access
from neighbourhood.avenue_review import WORK, read


def cameras():
    import numpy as np
    from neighbourhood.avenue_views import photos, report, projection, local
    from neighbourhood.avenue_audit import inventory

    files = photos()
    jobs = {}
    for _, _, face, *_ in report.cal.inputs():
        k = face["address"][:4]
        row = inventory()[k]
        ids = [*row["review"], row["check"]]
        poses = np.array([projection.camera(read(files[i]))[0] for i in ids])
        positions = local(poses, face)
        width = math.dist(face["a"], face["b"])
        # Camera axes in the same cropped elevation as avenue_views.sheets.
        jobs[k] = dict(
            a=face["a"],
            b=face["b"],
            width=width,
            reserved=row["check"],
            eyes={
                i: [x - width / 2, h, d]
                for i, (x, d, h) in zip(ids, positions, strict=True)
            },
        )
    return jobs


def evaluate(plan, drawing):
    errors = []
    questions = []
    doors = list(access(plan))
    if any(d["role"] == "unknown" and not d["deck"] for d in doors):
        questions.append("door function uncertain")
    if any(o[0] == "garage" for o in plan["openings"]):
        if plan.get("garageGrade") == "below":
            if not drawing.get("drive") or drawing["drive"][2] >= 0:
                errors.append("garage floor at street level")
            if "path" not in drawing:
                errors.append("entrance walk missing")
            else:
                _, y, _, _, h, *_ = drawing["boxes"][drawing["path"]]
                if abs(y + h / 2) > 0.06:
                    errors.append("raised entrance walk")
        elif plan.get("garageGrade") != "level":
            questions.append("garage level needs evidence")
    return dict(errors=errors, questions=questions, doors=doors)


def inspect(drawings, records):
    from neighbourhood.avenue_audit import study, inventory, validate

    results = {}
    for row in drawings:
        key = row["name"][:4]
        validate(study[key], inventory()[key])
        report = evaluate(records[key]["plan"], row)
        if key in results:
            results[key]["errors"].extend(report["errors"])
        else:
            results[key] = report
    if set(results) != set(records):
        raise ValueError("Incomplete review inventory")
    return results


if __name__ == "__main__":
    from neighbourhood.avenue_signoff import FOLDER

    jobs = cameras()
    (FOLDER / "cameras.json").write_text(json.dumps(jobs, allow_nan=False))
    print(
        len(jobs),
        "addresses,",
        sum(len(r["eyes"]) for r in jobs.values()),
        "projected views",
    )
