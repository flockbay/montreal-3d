"""Rebuild sealed district proposals before opening independent comparison views."""

import json
import os
import re
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect_report as report
from neighbourhood import kit, kit_review, kit_trial
from neighbourhood import kit_district as dk
from neighbourhood.kit_probe import WORK

SEALED = Path(__file__).with_name("kit_transfer_fits.json")


def counts(results, field):
    totals = kit_trial.match([], [])
    for row in results.values():
        if not row["review"]:
            continue
        found = (row[field] or {}).get("openings", [])
        for kind, summary in kit_trial.match(row["review"]["openings"], found).items():
            for key, n in summary.items():
                totals[kind][key] += n
    return totals


def reconstruct(row, result):
    models = kit_trial.build(row, result)
    if kit.signature(models) != result["geometry"]:
        raise ValueError("Changed geometry")
    return models


def reserve(k, row):
    cid = row["reserved"]
    files = dk.files()
    if str(report.read(files[cid])["id"]) != cid:
        raise ValueError("Missing check metadata")
    face = row["face"]
    test = dk.camera(face, cid)
    camera_path = WORK / f"{k}-{cid}.json"
    image_path = camera_path.with_suffix(".jpg")
    if not camera_path.exists() or not image_path.exists():
        shifts, offset, _, _ = report.cal.calibrate(face, row["views"], test, files)
        if set(shifts) != {0, 1}:
            raise ValueError("Lost working registration")
        job = (
            None,
            {"house": {"width": row["width"]}},
            face,
            row["views"],
            test,
            files,
        )
        if not cv.imwrite(
            str(image_path), report.photo(job, test, dk.crop(row)), [1, 94]
        ):
            raise OSError(image_path)
        camera_path.write_text(
            json.dumps({"source": kit.signature(row), "offset": offset})
        )
    cached = report.read(camera_path)
    if cached["source"] != kit.signature(row):
        raise ValueError("Stale registration")
    delta = cached["offset"]
    return {
        **test,
        "photo": kit_review.encode(image_path),
        "registered": delta is not None,
        "label": "Check" if delta is not None else "Check · approximate",
        "shift": [v * row["width"] * 100 / report.cal.W for v in (delta or [0, 0])],
    }, image_path


def stats(model):
    doors = sum(p["kind"] == "door" for p in model["panels"])
    windows = sum(p["kind"] == "window" for p in model["panels"])
    return f"{doors} door{'s' if doors != 1 else ''} · {windows} window{'s' if windows != 1 else ''}"


def slab_errors(view, width, slabs, marks):
    if not view["registered"]:
        return []
    decks = [
        {"before": [*item["deck"][:3], 1.35, "plain"], "after": item["deck"]}
        for item in slabs
    ]
    pairs = kit.family("balcony").landmarks({}, width, {"decks": decks})
    return kit_review.distances(view, width, pairs, marks)


def baseline(row, proposal, opening):
    if (
        proposal["review"] != opening["review"]
        or proposal["library"] != opening["library"]
    ):
        raise ValueError("Different reference elevation")
    return reconstruct(row, opening)[0]


def compare(check):
    rows = dk.examples()
    frozen = report.read(SEALED if check else WORK / "proposals.json")
    results = kit_trial.verify(rows, frozen)
    models = {k: reconstruct(rows[k], r) for k, r in results.items()}
    first = kit_trial.verify(
        rows, report.read(SEALED.with_name("kit_predictions.json"))
    )
    scores = {}
    observations = (
        report.read(SEALED.with_name("kit_slab_observations.json")) if check else {}
    )
    cards = []
    for k, r in results.items():
        row = rows[k]
        views = [
            {**v, "photo": kit_review.encode(dk.DIST / f"{k}-{i}.jpg")}
            for i, v in enumerate(row["views"])
        ]
        width = row["width"]
        card = {
            "name": row["name"],
            "width": width,
            "height": row["height"],
            "crop": dk.crop(row),
            "models": models[k],
            "baseline": baseline(row, r, first[k]),
            "views": views,
        }
        reference = r["review"]
        auto = r["auto"]
        library = r["library"]
        card["grades"] = [
            stats(models[k][0]) if auto else "No proposal",
            stats(models[k][1]) if reference else "Geometry withheld",
        ]
        card["note"] = reference["note"] if reference else library["note"]
        card["review"] = review = [
            [library["form"], "From two photos", dimensions(library)]
        ]
        score = None
        if reference:
            m = kit_trial.match(reference["openings"], (auto or {}).get("openings", []))
            n = sum(v["correct"] for v in m.values())
            extras = sum(v["extra"] for v in m.values())
            base = kit_trial.match(
                reference["openings"], (first[k]["auto"] or {}).get("openings", [])
            )
            start = sum(v["correct"] for v in base.values())
            review.append(
                [
                    r["mode"],
                    f"{start} → {n} of {len(reference['openings'])} matched",
                    f"Openings only vs with parts. {extras} extra with parts. Matches require the same type and 40% overlap.",
                ]
            )
        if check:
            test, path = reserve(k, row)
            views.append(test)
            if test["registered"] and reference:
                im = cv.imread(str(path), 0)
                score = [report.support(card, model, im, test) for model in models[k]]
            if score and None not in score:
                review.append(
                    [
                        "Check photo",
                        f"{score[0]:.0%} with parts · {score[1]:.0%} reviewed",
                        "Share of jamb samples near a vertical edge. A railing can also produce a strong edge.",
                    ]
                )
            elif not test["registered"]:
                review.append(
                    [
                        "Check photo",
                        "Unscored",
                        "The two working cameras did not agree on its alignment.",
                    ]
                )
            corners = slab_errors(
                test, width, library["slabs"], observations.get(k, [])
            )
            scores[k] = {
                "registered": test["registered"],
                "jambs": score,
                "corners": corners,
            }
            if corners:
                before, after = (sum(x) / len(x) for x in zip(*corners, strict=True))
                review.append(
                    [
                        "Balcony corners",
                        f"{before:.1f} vs {after:.1f} px",
                        f"Mean error at {len(corners)} visible corners. Fixed 1.35 m depth first, then depth from paired marks. Lower is closer.",
                    ]
                )
        cards.append(card)
    print("Automatic opening counts", counts(results, "auto"))
    if check:
        (WORK / "scores.json").write_text(json.dumps(scores, indent=2))
    return cards


def dimensions(library):
    if library.get("slabs"):
        return (
            "Estimated projection, top to bottom. "
            + " · ".join(f"{p['projection']:.2f} m" for p in library["slabs"])
            + "."
        )
    if b := library.get("bay"):
        return f"{b['span']:.2f} m wide and {b['height']:.2f} m high."
    return "The two photos do not support a full elevation."


def gallery(check=False):
    cards = compare(check)
    target = (
        Path.home() / "Downloads/Montreal3D-Villeray-Trial.html"
        if check
        else WORK / "draft.html"
    )
    report.write_gallery(cards, target)
    page = target.read_text()
    page = page.replace('first + " → " + (grade ?? "pending")', "first")
    page = page.replace('"First pass"', '"Automatic"').replace(
        '"Revised"', '"AI review"'
    )
    page = page.replace(
        'orbit ? "Free orbit" : "Registered camera"',
        'orbit ? "Free orbit" : v.registered ? "Registered camera" : "Approximate camera"',
    )
    page = page.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Five streets in Villeray"
    )
    page = page.replace(
        "</style>",
        " #jump{max-width:min(67vw,365px)} @media(max-width:700px){#jump{max-width:54vw}} </style>",
    )
    page = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Automatic uses geometry inferred from two photos. For AI review I drew each façade directly from those views and fitted the measured parts. The Check camera was reserved. Stair paths, materials and hidden details are estimates.</p>",
        page,
        flags=re.DOTALL,
        count=1,
    )
    target.write_text(
        method_picker(page, "Automatic drawing", "Openings only", "With parts")
    )


def method_picker(page, title, alternate, primary):
    from html import escape

    page = page.replace(
        "</header>",
        f"""</header>
    <div id="methods" role="group" aria-label="{escape(title)} method">
      <small>{escape(title)}</small>
      <button id="plain" aria-pressed="false">{escape(alternate)}</button>
      <button id="fitted" aria-pressed="true">{escape(primary)}</button>
    </div>""",
    ).replace(
        "</style>",
        """#methods{margin-top:14px}
    #methods small{margin-right:6px}
    @media(max-width:700px){#methods small{display:none} #methods button{flex:1}}
    </style>""",
    )
    page = page.replace(
        "house = data[i];",
        """const row = data[i];
    const plain = $("#plain").getAttribute("aria-pressed") === "true";
    house = plain ? {...row,models:[row.baseline,row.models[1]],grades:[stats(row.baseline),row.grades[1]]} : row;""",
    )
    page = page.replace(
        "load(0);",
        """for(const choice of all("#methods button")){
      choice.onclick = () => {
        const angle = $("#angle").selectedIndex;
        const pose = {orbit,yaw,pitch,zoom};
        for (const button of all("#methods button")) button.setAttribute("aria-pressed",String(choice===button));
        load($("#jump").selectedIndex);
        $("#angle").selectedIndex = angle;
        align();
        if (pose.orbit) {
          ({orbit,yaw,pitch,zoom} = pose);
          draw();
        }
        all("#tabs button")[1].click();
      };
    }
    load(0);""",
    )
    return page


if __name__ == "__main__":
    import sys

    os.umask(0o077)
    WORK.mkdir(exist_ok=True, parents=True)
    gallery("--check" in sys.argv)
