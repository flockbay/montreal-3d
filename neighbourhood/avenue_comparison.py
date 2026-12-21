"""Write the private comparison with file links to the mini's photo cache."""

import json
from pathlib import Path
from neighbourhood.avenue_review import WORK, pair, read, references


def comparisons():
    first = read(WORK / "answer.json")
    decisions = read(WORK / "review/decisions.json")
    frozen = read(WORK / "review/comparison.json")
    from neighbourhood.avenue_gardens import CACHE, benchmark

    from neighbourhood.avenue_signoff import (
        CAPTURE,
        SIGNOFF,
        drawings,
        renders,
        same_views,
    )
    from neighbourhood.avenue_release import PUBLIC

    accepted = read(SIGNOFF)
    actual = drawings((PUBLIC / "district/facades.bin").read_bytes())
    evaluation = read(WORK / "grade/evaluation.json")
    last = WORK / "audit/final"
    last_keys = read(last / "answer.json")
    gallery = CAPTURE
    fits = read(WORK / "yards/comparison.json")
    connections = read(WORK / "yards/connections.json")
    detection = read(CACHE / "detections.json")
    sites = read(CACHE / "sites.json")
    applied = read(CACHE / "placed.json")
    prior = WORK / "landmarks/baseline"
    previous = read(prior / "answer.json")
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
    scan = read(WORK / "landmarks/results.json")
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
        site = sites[k]
        raw = detection[k]
        by_resolution = sorted(raw["views"], key=lambda i: -site["views"][i]["ppm"])
        yard = dict(
            fit=fits[k],
            reserved=uri(WORK / "audit/check" / f"{k}-{site['check']}.jpg"),
            checkPhoto=uri(WORK / "yards" / f"{k}-{site['check']}.jpg"),
            connection=connections.get(k),
            applied=applied[k]["applied"],
            gate=applied[k]["gate"],
            images=[
                dict(
                    src=uri(CACHE / f"{k}-{i}.jpg"), camera=i, check=i == site["check"]
                )
                for i in by_resolution
            ],
            **{field: raw[field] for field in ("beds", "ground", "fences", "gates")},
        )
        review = accepted.get(k)
        if (
            review
            and review["decision"] == "accept"
            and review["drawing"] == actual[k]
            and same_views(review["renders"], renders(k, final))
        ):
            yard["signoff"] = review["note"]
            yard["evidence"] = [
                (
                    uri(WORK / "angles" / f"{k}-{i}.jpg")
                    if i in angles[k]["review"]
                    else uri(CACHE / f"{k}-{i}.jpg")
                )
                for i in review["evidence"]
            ]
            images = list(dict.fromkeys(yard["evidence"] + images))
        if k == "7469":
            yard["preview"] = uri(WORK / "yards/pilot.png")
            yard["independent"] = uri(WORK / "yards/separate.png")
            yard["automatic"] = uri(CACHE / "automatic.png")
            yard["overlap"] = benchmark(k, raw, CACHE / "before.bin")
        result.append(
            dict(
                name=row["name"],
                yard=yard,
                previous=uri(
                    last / "compare" / f"{k}-{last_keys[k]['city']}-garden.png"
                ),
                previousBare=uri(last / "compare" / f"{k}-{last_keys[k]['city']}.png"),
                stop=row["stop"],
                recess=scan["adjustments"].get(k, {}).get("recess"),
                pairs=[
                    dict(
                        v,
                        example=(
                            uri(WORK / "landmarks" / v["example"])
                            if "example" in v
                            else None
                        ),
                    )
                    for v in scan["pairs"]
                    if k in (v["left"], v["right"])
                ],
                images=images,
                geometry=[
                    uri(WORK / "grade/angles" / f"{k}-{c}.jpg")
                    for c in angles[k]["review"]
                ],
                reservedGeometry=uri(
                    WORK / "grade/angles" / f"{k}-{angles[k]['check']}.jpg"
                ),
                questions=evaluation[k]["questions"],
                angles=[
                    uri(WORK / "angles" / f"{k}-{c}.jpg") for c in angles[k]["review"]
                ],
                sheet=uri(WORK / "angles" / f"{k}.jpg"),
                city=view(row["city"] + "-garden"),
                bare=view(row["city"]),
                prior=uri(prior / "compare" / f"{k}-{previous[k]['city']}-garden.png"),
                priorBare=uri(prior / "compare" / f"{k}-{previous[k]['city']}.png"),
                old=view("AB".replace(row["city"], "") + "-garden"),
                oldBare=view("AB".replace(row["city"], "")),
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
