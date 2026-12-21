"""Write the private comparison with file links to the mini's photo cache."""

import json
from pathlib import Path
from neighbourhood.avenue_review import WORK, pair, read, references


def comparisons():
    first = read(WORK / "answer.json")
    decisions = read(WORK / "review/decisions.json")
    frozen = read(WORK / "review/comparison.json")
    gallery = WORK / "seams/complete"
    final = read(gallery / "answer.json")
    report = read(WORK / "provenance.json")["records"]
    overlap = read(WORK / "overlaps.json")
    photos = references()
    angles = read(WORK / "angles/inventory.json")
    signs = read(Path(__file__).with_name("avenue_signs.json"))
    if (
        not first.keys()
        == decisions.keys()
        == final.keys()
        == report.keys()
        == photos.keys()
    ):
        raise ValueError("Incomplete street comparison")
    result = []
    for k, row in sorted(final.items(), key=lambda item: item[1]["stop"]):
        if row["name"] != first[k]["name"] or any(
            frozen[k][label] != digest
            for label, digest in pair(WORK / "compare", k).items()
        ):
            raise ValueError(f"Frozen pair changed for {k}")

        def uri(p):
            return p.resolve(strict=True).as_uri()

        def view(label):
            return uri(gallery / "compare" / f"{k}-{label}.png")

        vote = decisions[k]["choice"]
        verdict = {"tie": "Tie", "hidden": "Unclear"}.get(
            vote, "Municipal model" if vote == first[k]["city"] else "Base model"
        )
        images = [
            uri(photos[k][field])
            for field in ("reference", "alternate")
            if photos[k][field]
        ]
        if source := report[k].get("approachSource"):
            images[1:] = [uri(WORK / "angles" / f"{k}-{source}.jpg")]
        if len(images) == 1 and row["name"] in signs:
            # A separate working angle can reveal a sign after the blind review.
            detail = photos[k]["reference"].with_name(f"{k}-1.jpg")
            images.append(uri(detail))
        result.append(
            dict(
                name=row["name"],
                stop=row["stop"],
                images=images,
                angles=[
                    uri(WORK / "angles" / f"{k}-{c}.jpg") for c in angles[k]["review"]
                ],
                sheet=uri(WORK / "angles" / f"{k}.jpg"),
                city=view(row["city"]),
                old=view("AB".replace(row["city"], "")),
                verdict=verdict,
                flags=report[k]["flags"],
                overlap=bool(overlap.get(row["name"], {}).get("review")),
            )
        )
    return result


if __name__ == "__main__":
    page = Path(__file__).with_suffix(".html").read_text()
    output = Path.home() / "Downloads/Montreal3D-Avenue-Comparison.html"
    rows = json.dumps(comparisons(), ensure_ascii=False).replace("<", r"\u003c")
    output.write_text(page.replace("/* DATA */", rows))
    output.chmod(0o600)
    print(output)
