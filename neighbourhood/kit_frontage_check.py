"""Check wall openings and projecting balconies in reserved Saint-Denis views."""

import os
import re
from pathlib import Path
from statistics import mean

from neighbourhood import (
    kit,
    kit_crosscheck,
    kit_frontage_trial,
    kit_gallery_check,
    kit_review,
    kit_trial,
    kit_uprights,
)
from neighbourhood import kit_district as dk


def score(k, result, view):
    obs = dk.read(Path(__file__).with_name("kit_frontage_checks.json"))[k]
    if not view["registered"]:
        return
    corners = kit_gallery_check.errors(result["automatic"]["decks"], view, obs)
    openings = [
        [
            kind,
            *[
                round(x * 2 - view["shift"][i % 2] - (400 if i % 2 else 0))
                for i, x in enumerate(box)
            ],
        ]
        for kind, *box in obs["boxes"]
    ]
    visible = [o for i, o in enumerate(openings) if i not in obs["obscured"]]
    out = {"visible": len(visible), "total": len(openings), "corners": corners}
    for name in ("generic", "automatic"):
        predictions = result[name]["openings"]
        tally = kit_trial.match(openings, predictions)
        clear = kit_trial.match(visible, predictions)
        out[name] = {
            "correct": sum(v["correct"] for v in tally.values()),
            "extra": sum(v["extra"] for v in tally.values()),
            "visible": sum(v["correct"] for v in clear.values()),
        }
    return out


def cards():
    rows, results = kit_frontage_trial.replay()
    output = []
    for k, row in rows.items():
        r = results[k]
        w = row["width"]
        test, _ = kit_crosscheck.reserve(k, row)
        report = score(k, r, test)
        if not report:
            raise ValueError("Unregistered check for " + k)
        before, after = [mean(col) for col in zip(*report["corners"], strict=True)]
        generic, automatic = report["generic"], report["automatic"]
        display = r["assembled"]
        size = kit_uprights.fit(r["automatic"]["decks"], dk.working(k, row))
        if size:
            display = kit_uprights.finish(display, size)
        models = [
            kit.construct(p, w, {}) for p in (r["generic"], r["automatic"], display)
        ]
        views = [
            v | {"photo": kit_review.encode(dk.DIST / f"{k}-{i}.jpg")}
            for i, v in enumerate(row["views"])
        ]
        depth = r["automatic"]["decks"][0][3]
        output.append(
            {
                "name": row["name"],
                "width": w,
                "height": row["height"],
                "views": [test, *views],
                "crop": dk.crop(row),
                "baseline": models[1],
                "models": [models[0], models[2]],
                "grades": [kit_crosscheck.stats(models[0]), f"{depth:.2f} m balcony"],
                "note": "The earlier crop stopped at one wing. The white canopy, stair position and finishes come from my review. I had seen this check view before."
                if k == "wing7478"
                else "The tree hides much of the entrance. I kept this camera aside until the drawing was frozen. I estimated the stair direction."
                + (
                    f" I added the {size} cm square posts after scoring."
                    if size
                    else ""
                ),
                "review": [
                    [
                        "Street wall",
                        f"{r['longest']:.2f} to {w:.2f} m",
                        "A projecting section splits the mapped wall. The two wings share one address and a continuous roof outline.",
                    ],
                    [
                        "Openings",
                        f"{generic['correct']} to {automatic['correct']} of {report['total']}",
                        f"The check photo shows {report['visible']} clearly. Of these the original matched {generic['visible']} and the fitted layout matched {automatic['visible']}. I estimated the obscured outlines.",
                    ],
                    [
                        "Balcony corners",
                        f"{before:.1f} to {after:.1f} px",
                        f"Mean error at {len(report['corners'])} marked corners with a fixed 1.35 m depth and with the measured {depth:.2f} m depth.",
                    ],
                ],
            }
        )
    return output


def gallery():
    target = Path.home() / "Downloads/Montreal3D-Frontages.html"
    dk.report.write_gallery(cards(), target)
    html = target.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', '"Drawing"').replace(
        '"Revised"', '"With stairs"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Saint-Denis"
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Both automatic drawings use the full wall. The fitted drawing checks for two upper doors, three at the landing and two below. With stairs adds my estimates of the route, step count, parapet and materials. I marked openings after the freeze. Matches require the right type and at least 40% overlap by intersection over union.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    target.write_text(
        kit_crosscheck.method_picker(html, "Drawing", "Fitted layout", "Generic layout")
    )


if __name__ == "__main__":
    os.umask(0o077)
    gallery()
