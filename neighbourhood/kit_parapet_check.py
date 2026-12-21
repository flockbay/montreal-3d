"""Compare frozen roof silhouettes with hand marks on separate cameras."""

import base64
import os
import re
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import kit_crosscheck, kit_gallery_check, kit_parapet, kit_register
from neighbourhood import kit_district as dk
from neighbourhood import kit_parapet_trial as trial

CHECKS = Path(__file__).with_name("kit_parapet_checks.json")
BANDS = ((266, 545), (548, 762), (810, 1040))
LOW = ((525, 740), (755, 940), (940, 1120))


def errors(view, part, flat, marks, bands=BANDS):
    """Half-scale extended photo labels. Report absolute vertical errors in full pixels."""
    if not marks or not view["shift"]:
        return
    dx, dy = view["shift"]
    x, y = np.array(marks).T * 2
    x = x - 150 - dx
    if np.any(y - 210 >= bands[0][0]):
        raise ValueError("Silhouette overlaps alignment area")
    target = y - 610 - dy
    return [
        round(float(np.mean(np.abs(t - target))), 1)
        for t in [flat, kit_parapet.profile(x, part)]
    ]


def encode(row, view, crop):
    im = trial.image(row, view, crop)
    photo = base64.b64encode(cv.imencode(".jpg", im, [1, 90])[1]).decode()
    return view | {"photo": "data:image/jpeg;base64," + photo}


def cards():
    rows, results = trial.replay()
    marks = dk.read(CHECKS)
    output = []
    for k, n in marks.items():
        row, r = rows[k], results[k]
        part = r["part"]
        if row["reserved"] != n["id"]:
            raise ValueError("Check camera changed")
        test = dk.camera(row["face"], row["reserved"])
        crop = [-150, -610, dk.crop(row)[2] + 300, 1550]
        original = dk.working(k, row)
        w = row["width"]
        target = test | {"image": trial.image(row, test, dk.crop(row))}
        bands = LOW if row["face"]["floors"] == 2 else BANDS
        offset = kit_register.align(original, target, w, bands)["shift"]
        view = test | {"label": "Check", "registered": bool(offset), "shift": offset}
        draft = errors(view, part, r["auto"]["wall"][1], n["roof"], bands)
        score = errors(view, part, r["review"]["wall"][1], n["roof"], bands)
        views = ([view] if offset else []) + row["views"]
        raw, flat, raised = trial.models(r, w)
        scores = [f"{s:.1f} px" for s in score] if score else ["Unscored"] * 2
        decks = r["review"]["decks"][:-1]
        corners = []
        if n["corners"]:
            for pt in n["corners"]:
                if pt and any(lo <= pt[1] * 2 < hi for lo, hi in kit_register.BANDS):
                    raise ValueError("Corner overlaps alignment area")
            shift = kit_register.align(original, target, w)["shift"]
            corners = kit_gallery_check.errors(
                decks, test | {"shift": shift, "registered": bool(shift)}, n
            )
        depth = " / ".join(f"{d[3]:.2f} m" for d in decks)
        reason = "I triangulated the balcony fronts from two working views. "
        if corners:
            control, fitted = np.mean(corners, axis=0)
            reason += f"The {len(corners)} visible corners averaged {fitted:.1f} px error, against {control:.1f} px at a fixed 1.35 m depth."
        else:
            reason += "No independent corner score. The camera could not align with the balcony edges excluded."
        results_text = (
            f"I marked {len(n['roof'])} visible points on a separate photo. Mean vertical error was {draft[0]:.1f} px in the automatic draft, {scores[0]} with the flat roof and {scores[1]} with the fitted profile."
            if score
            else "Both available views informed the design. The third camera was blocked."
        )
        output.append(
            {
                "name": row["name"],
                "width": w,
                "height": row["height"],
                "crop": crop,
                "views": [encode(row, v, crop) for v in views],
                "baseline": raw,
                "models": [flat, raised],
                "grades": scores,
                "draftError": draft[0] if draft else None,
                "note": n["note"],
                "error": score,
                "cornerErrors": corners,
                "review": [
                    [
                        "Automatic roofline",
                        f"{part['shape'].capitalize()} · {part['rise']} cm rise",
                        results_text,
                    ],
                    ["Balcony depth", depth, reason],
                    [
                        "Photo review",
                        f"{len(r['auto']['openings'])} to {len(r['review']['openings'])} openings",
                        "I used the two working photos to place openings, choose stairs and estimate finishes. The automated draft shows the remaining gaps.",
                    ],
                ],
            }
        )
    return output


def gallery():
    dest = Path.home() / "Downloads/Montreal3D-Parapets.html"
    examples = cards()
    for card in examples:
        print(card["name"], card["error"], card["cornerErrors"])
    dk.report.write_gallery(examples, dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', '"Reference"').replace(
        '"Revised"', '"Fitted roof"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace(
        "Façade study", "Rooflines"
    )
    html = html.replace("</style>", " #jump{max-width:min(54vw,365px)} </style>")
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\1Choose Flat roof to isolate the parapet on the reviewed building. Automatic draft shows the starting geometry. I measured the design outline before the metal cap, in full-size photo pixels. Lower is closer. The score covers the roofline alone.</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    html = kit_crosscheck.method_picker(
        html, "Reference", "Automatic draft", "Flat roof"
    )
    dest.write_text(html.replace("stats(row.baseline)", '"Automatic"'))


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
