"""Reproject the exposed end of a duplex gallery after fitting the fascia."""

import os
from pathlib import Path

import cv2 as cv

from neighbourhood import (
    kit,
    kit_columns,
    kit_duplex_check,
    kit_gallery_check,
    kit_ledge,
)
from neighbourhood import kit_district as dk


def cards():
    rows, base, fits = kit_ledge.replay()
    parts = kit_columns.replay(rows, base, fits)
    output = []
    for k, obs in dk.read(Path(__file__).with_name("kit_ledge_marks.json")).items():
        row, initial, measured = rows[k], base[k]["plan"], fits[k]
        note = "The balcony extends to the right edge of the brickwork. The tree hides the left corner in the check photo."
        if parts[k]:
            measured = kit_columns.attach(measured, parts[k])
            note += f" The two working views suggest {parts[k]['width']} cm square columns. Select Side to compare them."
        view, _ = kit_duplex_check.align(k, row)
        if not view or view["id"] != obs["id"]:
            raise ValueError("Cannot compare this corner in another camera")
        plans = [initial, measured]
        decks = [p["decks"][0] for p in plans]
        errors = [kit_gallery_check.errors([d], view, obs)[0] for d in decks]
        crop = [-150, -500, 1800, 1550]
        output.append(
            {
                "name": row["name"],
                "width": row["width"],
                "height": row["height"],
                "crop": crop,
                "models": [kit.construct(p, row["width"], {}) for p in plans],
                "views": [
                    kit_duplex_check.encode(row, v, crop) for v in [view, *row["views"]]
                ],
                "grades": [f"{e[1]:.1f} px error" for e in errors],
                "errors": errors,
                "note": note,
                "review": [
                    [
                        "Width",
                        " to ".join(f"{(d[1] - d[0]) / 100:.2f} m" for d in decks),
                        "The white fascia extends past the upper doors. The stair still meets the same spot on the ground.",
                    ],
                    [
                        "Depth",
                        " to ".join(f"{d[3]:.2f} m" for d in decks),
                        f"Keeping the fitted width and setting depth to 1.35 m gives {errors[1][0]:.1f} px of error. One corner cannot resolve depth on its own.",
                    ],
                    [
                        "Right corner",
                        " to ".join(f"{e[1]:.1f} px" for e in errors),
                        "The final gap is smaller than my marking uncertainty. I could register only one of two alternate angles from the same drive.",
                    ],
                ],
            }
        )
    return output


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    examples = cards()
    for card in examples:
        print(card["name"], card["errors"])
    kit_duplex_check.write(
        examples,
        "Montreal3D-ExtendedBalcony",
        "Duplex",
        "Fascia fit",
        "This development test revisits a known miss. Two working views supplied the geometry. I checked the exposed corner in a third view after freezing the fit. Lower error is better.",
    )
