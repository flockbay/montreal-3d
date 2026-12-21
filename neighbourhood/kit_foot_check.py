"""Measure frozen ground contacts against fixed photo marks in separate cameras."""

import os
import re
from pathlib import Path

import cv2 as cv

from neighbourhood import block_architect as arch
from neighbourhood import kit_district as dk
from neighbourhood import kit_foot_trial as trial
from neighbourhood import kit_turn_check as check

REASONS = {
    "weak edges": "Too few horizontal tread lines agree across the two photos.",
    "competing locations": "More than one position fits the visible edges.",
    "no route": "The drawing has no confirmed stair route to refine.",
    "threshold": "The proposed grade crosses a ground opening.",
    "outside wall": "The foot falls outside the search area.",
    "folded flight": "The bend leaves too little room for the treads.",
    "camera pair": "Two different registered cameras are required.",
}


def markers(view, mark, crop, route, result):
    if not mark or not view["registered"] or not route:
        return None
    points = [[mark[0] * 2.5 - 250, mark[1] * 2.5 + 200]]
    for fit in [route, result]:
        x, y, z = fit["flight"][2][-1]
        points.append(arch.project(x, y, z / 100, view["pose"], view["shift"]))
    return [
        [round(float(x - crop[0]), 1), round(float(y - crop[1]), 1)] for x, y in points
    ]


def cards():
    _, results = trial.replay()
    for k, row, plan, view, obs, _, route, prior in check.evaluate():
        record = results[k]
        fit = record["fit"]
        result = fit or route
        _, before, after = trial.models(row, plan, route, fit)
        views = ([view] if view["registered"] else []) + row["views"]
        crop = [-250, -610, dk.crop(row)[2] + 500, 1680]
        errors = None
        grades = ["Route" if route else "No route", "Fitted" if fit else "Unchanged"]
        if fit:
            label = "Parallel flights" if fit["paired"] else "Tread edges"
            a, b = fit["lines"]
            why = f"The two photos support {a} and {b} of the six expected lower tread edges."
            if fit["paired"]:
                why += " Both cameras also show evidence of an adjacent flight."
        else:
            label = "Unchanged"
            why = REASONS[record["decision"]]
        note = "No clear foot in the check image."
        if prior:
            errors = [prior[1], check.error(result["flight"][2][-1], view, obs["foot"])]
            grades = [f"{e:.1f} px" for e in errors]
            note = f"With the preset path the error was {prior[0]:.1f} px. The route fit scored {grades[0]} and the tread test scored {grades[1]}."
        elif not view["registered"]:
            note = (
                "The check image did not align. Only the two working views appear here."
            )
        elif not route:
            note = "No stair position to score."
        yield {
            "name": row["name"],
            "width": row["width"],
            "height": row["height"],
            "crop": crop,
            "models": [before, after],
            "views": [check.picture(row, v, crop) for v in views],
            "registered": view["registered"],
            "camera": view["id"],
            "errors": errors,
            "grades": grades,
            "note": obs["note"],
            "points": markers(view, obs["foot"], crop, route, result),
            "review": [
                ["Working photos", label, why],
                ["Check camera", "Foot position" if errors else "Unscored", note],
                [
                    "Ground level",
                    "Estimated",
                    "The calculation assumes a typical rise and spacing. I can’t confirm the exact step count from these photos.",
                ],
            ],
        }


INSET = """<div id="contact" hidden>
<svg role="img" aria-label="Bottom step in the separate camera">
<image id="closeup"/>
<g fill="none" stroke-width="4">
<circle id="mark" r="19" stroke="white"/>
<path id="route" stroke="#ffa32a" d="M-10 -10L10 10M-10 10L10 -10"/>
<circle id="fit" r="11" stroke="#42f6ed"/>
</g>
</svg>
<div><strong>Bottom step · Check photo</strong>
<p>The white ring marks the bottom step I saw. <span id="initialMarker">The orange cross shows the first estimate. </span> The turquoise circle shows the result of this test.</p>
<b id="verdict"></b></div></div>"""

SHOW = """const box = $("#contact");
box.hidden = !house.points;
if (house.points) {
  const [[x,y]] = house.points;
  const [, , width,height] = house.crop;
  const left = Math.min(Math.max(x-240,0),width-480);
  $("#contact svg").setAttribute("viewBox", [left,Math.min(y-155,height-250),480,250].join(" "));
  const image = $("#closeup");
  image.setAttribute("width", width);
  image.setAttribute("height", height);
  image.setAttribute("href",house.views[0].photo);
  ["mark","route","fit"].forEach((id,index) => {
    const node = $("#"+id);
    const point = house.points[index];
    node.style.display = point ? "" : "none";
    if (point) node.setAttribute("transform","translate("+point.join(" ")+")");
  });
  const [before, after] = house.errors;
  $("#initialMarker").hidden = before === null;
  $("#verdict").textContent = before === null ? "No original platform to compare" : before === after ? "Kept the first estimate" :
    Math.abs(before-after).toFixed(1) + " px " + (before>after ? "closer to the mark" : "farther from the mark");
}
"""


def write_comparison(dest, rows, title, before, after, summary, feature="bottom step"):
    rows.sort(
        key=lambda r: (
            (-1000 if r["errors"][0] is None else -abs(r["errors"][0] - r["errors"][1]))
            if r["errors"]
            else 1
        )
    )
    dk.report.write_gallery(rows, dest)
    html = dest.read_text().replace('first + " → " + (grade ?? "pending")', "first")
    html = html.replace('"First pass"', f'"{before}"').replace(
        '"Revised"', f'"{after}"'
    )
    html = html.replace('v.name.split(" ")[0]', "v.name").replace("Façade study", title)
    html = html.replace(
        "</style>",
        """#jump{max-width:min(54vw,365px)}
    #contact:not([hidden]){display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin:16px 0}
    #contact[hidden]{display:none}
    #contact div{display:block;flex:1;min-width:230px;max-width:500px}
    #contact p{margin:10px 0}
    #contact svg{width:min(100%,374px);aspect-ratio:480/250;background:#293832}
    </style>""",
    )
    inset = INSET.replace("Bottom step", feature.capitalize()).replace(
        "bottom step", feature
    )
    html = html.replace("</section>", "</section>" + inset, 1).replace(
        "house = data[i];", "house = data[i];" + SHOW
    )
    html = re.sub(
        '(<details id="features".*?<p>).*?</p>',
        r"\g<1>" + summary + "</p>",
        html,
        flags=re.DOTALL,
        count=1,
    )
    dest.write_text(html)


def gallery():
    write_comparison(
        Path.home() / "Downloads/Montreal3D-StairFeet.html",
        list(cards()),
        "Bottom steps",
        "Route",
        "Tread test",
        "Eight of 16 stair positions could be scored in six separate cameras. Mean error fell from 62 to 52 pixels. Two improved, two got worse and four stayed put. I used the same check photos as the route study. These are development results.",
    )


if __name__ == "__main__":
    os.umask(0o077)
    cv.setNumThreads(2)
    gallery()
