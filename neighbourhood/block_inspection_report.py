"""Render matched cameras and compare opening counts without exporting raw imagery."""

import json
import os
import subprocess
from pathlib import Path

from neighbourhood import block_visual as visual
from neighbourhood.block_comparison import image
from neighbourhood.block_feedback import delta, photometric
from neighbourhood.block_inspection import build, detailed, plans
from neighbourhood.block_visual import OUT, ROOT, overlap, read, renderer, rgb

folder = OUT / "pilot"
results = OUT / "inspection"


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
            prior = read(OUT / "porches" / f"layout{i}.json")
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
            cameras = [fit[0], audit]
            models = [h["before"], prior["model"], model]
            metrics = [overlap(h, m, audit) for m in models]
            images = [
                draw(h, models[0], cameras),
                draw(h, detailed(models[1]), cameras, prior["color"]),
                draw(h, detailed(model), cameras, color),
            ]
            views = []
            for j, v in enumerate(cameras):
                paths = [ROOT / v["file"]]
                for k, frames in enumerate(images):
                    dst = results / f"sample-{i}-{k}-{j}.jpg"
                    dst.write_bytes(frames[j])
                    paths.append(dst)
                views.append(list(map(image, paths)))
            errors = [photometric(audit, rgb(frames[-1])) for frames in images]
            rows.append(
                {
                    "name": name,
                    "note": p["note"],
                    "porch": p["porch"]["note"],
                    "ground": model["porch"],
                    "views": views,
                    "overlap": metrics,
                    "error": errors,
                    "height": h["height"],
                    "width": h["width"],
                }
            )
            print(name, metrics, errors, flush=True)
    return rows


def orbit(h, prior, candidate, photos):
    return {
        "name": h["name"],
        "width": h["width"],
        "height": h["height"],
        "inspection": plans[h["name"]]["porch"]["note"],
        "photos": photos,
        "models": [
            dict(h["before"], brick=h["color"]),
            dict(detailed(prior["model"]), brick=prior["color"]),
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
                read(OUT / "porches" / f"layout{i}.json"),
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
    payload = json.dumps({"rows": rows}, ensure_ascii=False).replace("<", "\\u003c")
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
