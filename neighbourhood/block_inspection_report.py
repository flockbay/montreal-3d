"""Render matched cameras and compare opening counts without exporting raw imagery."""

import json
import os
import subprocess
from collections import Counter
from pathlib import Path

from neighbourhood import block_visual as visual
from neighbourhood.block_comparison import image
from neighbourhood.block_feedback import delta, photometric
from neighbourhood.block_inspection import build, count, detailed, plans, score
from neighbourhood.block_visual import OUT, ROOT, overlap, read, renderer, rgb

folder = OUT / "pilot"
results = OUT / "inspection"


def reviews(name, house, local):
    labels = read(Path(__file__).with_name("block_inspection.json"))[name]
    mesh = count(house["before"]["panels"])
    ref = labels["crossview"].split()[:2]
    second = {
        key: dict(zip(visual.FIELDS, labels[key].split(), strict=True))
        for key in ["photo", "render"]
    }
    return {
        "mesh": mesh,
        "ref": ref,
        "initial": labels["notes"],
        "votes": [
            {
                "photo": r["photo"],
                "render": r["render"],
                "score": score(r["photo"], r["render"], ref, mesh),
            }
            for r in [local, second]
        ],
    }


def tint(draw, h, m, color, views):
    # Masonry correction uses only the two fitting views and a third check view.
    frames = draw(h, detailed(m), views, color)
    for _ in range(3):
        step = delta(
            [
                visual.residual(h, m, v, b, "wall")
                for v, b in zip(views[:2], frames[:2], strict=True)
            ],
            "wall",
        )
        if step is None:
            break
        trial = visual.corrected(color, step)
        rendered = draw(h, detailed(m), views, trial)
        gains = []
        for view, a, b in zip(views, frames, rendered, strict=True):
            old, new = [photometric(view, rgb(raw)) for raw in [a, b]]
            gains.append(None if None in (old, new) else old - new)
        if not visual.accept(gains[:2], gains[2], 0.3):
            break
        frames, color = rendered, trial
    return color


def report():
    rows = []
    cases = read(folder / "inputs.json")
    if [c["house"]["name"] for c in cases] != list(plans):
        raise ValueError("Pilot addresses differ")
    visual.load_views(cases)
    results.mkdir(exist_ok=True)
    with renderer() as draw:
        for i, c in enumerate(cases):
            h = c["house"]
            name = h["name"]
            dst = folder / f"{i:03}"
            p = plans[name]
            model = build(h["width"], p)
            vs = c["views"]
            fit = vs["dense"][:2] + vs["check"][:1]
            audit = vs["audit"][0]
            if audit["id"] in [v["id"] for v in fit]:
                raise ValueError("Repeated camera")
            color = tint(draw, h, model, "#" + p["palette"][0], fit)
            visual.rails.save(
                results / f"layout{i}.json", {"color": color, "model": model}
            )
            proposal = read(dst / "proposal.json")
            metrics = [
                overlap(h, m, audit) for m in [h["before"], proposal["model"], model]
            ]
            raw = draw(h, detailed(model), [fit[0], audit], color)
            views = []
            for j, (v, ab) in enumerate(
                [
                    (fit[0], ("before0", "after")),
                    (audit, ("audit-before", "audit-after")),
                ]
            ):
                dest = results / f"model{i}-{j}.jpg"
                dest.write_bytes(raw[j])
                paths = [dst / (s + ".jpg") for s in ab] + [dest]
                views.append([image(ROOT / v["file"]), *map(image, paths)])
            errors = [photometric(audit, rgb(path.read_bytes())) for path in paths]
            rows.append(
                dict(
                    name=name,
                    note=p["note"],
                    views=views,
                    overlap=metrics,
                    error=errors,
                    **reviews(name, h, read(dst / "review.json")),
                )
            )
            print(name, metrics, errors, flush=True)
    return rows


def summary(rows):
    sums = []
    for i in range(2):
        votes = [row["votes"][i]["score"] for row in rows]
        sums.append(
            {
                **{
                    k: list(map(sum, zip(*(v[k] for v in votes), strict=True)))
                    for k in ["photo", "render"]
                },
                "changes": dict(Counter(x for vote in votes for x in vote["changes"])),
            }
        )
    print(sums)
    for key in ["overlap", "error"]:
        good = [r[key] for r in rows if None not in r[key] and None not in r["overlap"]]
        if good:
            print(key, len(good), [sum(a) / len(a) for a in zip(*good, strict=True)])
    return sums


def orbit(h, proposal, candidate, photos):
    return {
        "name": h["name"],
        "width": h["width"],
        "height": h["height"],
        "inspection": plans[h["name"]]["note"],
        "photos": photos,
        "models": [
            dict(h["before"], brick=h["color"]),
            dict(proposal["model"], brick=proposal["color"] or h["color"]),
            dict(detailed(candidate["model"]), brick=candidate["color"]),
        ],
    }


def gallery(rows):
    houses = []
    for i, (case, row) in enumerate(
        zip(read(folder / "inputs.json"), rows, strict=True)
    ):
        photos = [
            {"image": images[0], "camera": case["views"][key][0]["id"], "outline": []}
            for images, key in zip(row["views"], ["dense", "audit"], strict=True)
        ]
        houses.append(
            orbit(
                case["house"],
                read(folder / f"{i:03}/proposal.json"),
                read(results / f"layout{i}.json"),
                photos,
            )
        )
    dest = Path.home() / "Downloads/Montreal3D-Inspection-Orbit.html"
    script = 'import {bundle} from "./street/entrance-study.mjs"; import {readFileSync} from "node:fs"; process.stdout.write(bundle(JSON.parse(readFileSync(0,"utf8"))))'
    with dest.open("w") as stream:
        dest.chmod(0o600)
        subprocess.run(
            ["node", "--input-type=module", "-e", script],
            cwd=ROOT,
            input=json.dumps(houses),
            text=True,
            stdout=stream,
            check=True,
        )


def publish(rows):
    gallery(rows)
    for row, c in zip(rows, read(folder / "inputs.json"), strict=True):
        row["cameras"] = [c["views"][k][0]["id"] for k in ["dense", "audit"]]
    payload = json.dumps(
        {"rows": rows, "tally": summary(rows)}, ensure_ascii=False
    ).replace("<", "\\u003c")
    dest = Path.home() / "Downloads/Montreal3D-Inspection.html"
    dest.write_text(
        Path(__file__)
        .with_name("block_inspection.html")
        .read_text()
        .replace("/*data*/", payload)
    )
    dest.chmod(0o600)


if __name__ == "__main__":
    os.umask(0o077)
    data = report()
    visual.rails.save(results / "inspection.json", data)
    publish(data)
