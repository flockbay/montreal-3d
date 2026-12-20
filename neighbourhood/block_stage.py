"""Stage the reviewed municipal trial in a separate, empty static site."""

import argparse
import hashlib
import json
import shutil
from pathlib import Path

from neighbourhood.block_targets import ROOT

work = ROOT / "runs/blocks"
published = ROOT / "runs/district/montreal/publish"
web = ROOT / "street"
review = json.loads(Path(__file__).with_name("block_review.json").read_bytes())


def reviewed(data):
    if data["examples"] != [v["address"] for v in review["views"]]:
        raise ValueError("Unreviewed tour order")
    for i, v in enumerate(review["views"], 1):
        if v["id"] != data["sources"][v["address"]]:
            raise ValueError("Source changed")
        checked(work / "references" / f"{i}.webp", v["sha256"])


def checked(file, checksum):
    data = file.read_bytes()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f"Review required for {file.name}")
    return data


def stage(out):
    data = checked(work / "trial.json", review["trial"])
    credits = checked(work / "credits.txt", review["credits"])
    reviewed(json.loads(data))
    out.mkdir()
    # Reuse the exact public surveys, maps and catalogue. Build outputs can contain orphan surveys.
    for folder in ("blocks", "catalogue", "district"):
        shutil.copytree(published / folder, out / folder)
    build = web / "out"
    for name in ("_next", "_not-found", "villeray"):
        shutil.copytree(build / name, out / name)
    for file in build.iterdir():
        if file.suffix in {".html", ".txt", ".svg"} and file.is_file():
            shutil.copyfile(file, out / file.name)
    (out / "district/trial.json").write_bytes(data)
    views = out / "district/views"
    views.mkdir()
    with (out / "district-sources.txt").open("ab") as file:
        file.write(credits)
        file.write(
            b"\nReference views are cropped and rectified. Ville de Montreal via Mapillary, CC BY-SA 4.0.\n"
        )
        for i, v in enumerate(review["views"], 1):
            name = f"{i}.webp"
            (views / name).write_bytes(checked(work / "references" / name, v["sha256"]))
            file.write(
                f"/district/views/{name} https://www.mapillary.com/app/?pKey={v['id']}&focus=photo\n".encode()
            )
    config = json.loads((web / "vercel.json").read_bytes())
    config["redirects"] = [
        {"source": "/", "destination": "/villeray.html?trial=1", "permanent": False}
    ]
    (out / "vercel.json").write_text(json.dumps(config, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    stage(parser.parse_args().destination)
