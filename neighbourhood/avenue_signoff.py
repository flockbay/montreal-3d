"""Check photo references and rendered evidence for each edited frontage."""

from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import json

from neighbourhood.avenue_review import WORK, digest, read

SIGNOFF = Path(__file__).with_suffix(".json")
FOLDER = WORK / "grade"
CAPTURE = FOLDER / "final"


def drawings(payload):
    grouped = defaultdict(list)
    for row in json.loads(gzip.decompress(payload)):
        if row["name"].endswith("avenue De Chateaubriand"):
            grouped[row["name"][:4]].append(row)
    return {
        k: sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
        for k, rows in grouped.items()
    }


def pending(before, candidate, decisions):
    return sorted(
        k
        for k, fingerprint in candidate.items()
        if before.get(k) != fingerprint
        and (
            decisions.get(k, {}).get("drawing") != fingerprint
            or decisions.get(k, {}).get("decision") != "accept"
        )
    )


def renders(k, answer):
    return {
        name: digest(CAPTURE / "compare" / name)
        for name in [
            f"{k}-{answer[k]['city']}{suffix}.png" for suffix in ("", "-garden")
        ]
    }


def comparison(k, receipt):
    from neighbourhood.avenue_audit import inventory, study
    from neighbourhood.avenue_views import projections

    stamp = sha256(json.dumps(study[k], sort_keys=True).encode())
    for camera, photo in projections(k, inventory()[k]):
        name = photo.name
        image = FOLDER / "angles" / name
        if (
            not image.exists()
            or not photo.exists()
            or receipt["images"].get(name) != digest(image)
        ):
            return None
        stamp.update((camera + digest(photo) + receipt["images"][name]).encode())
    return stamp.hexdigest()


def same_views(recorded, current):
    # The A/B label is randomized each capture. Compare the two layers by content.
    def layers(images):
        return {name.endswith("-garden.png"): value for name, value in images.items()}

    return len(recorded) == 2 and layers(recorded) == layers(current)


def check(previous, payload, decisions):
    candidate = drawings(payload)
    # Even the same drawing can look different when the renderer or a neighbour changes.
    missing = set(pending({}, candidate, decisions))
    paths = [
        CAPTURE / "renders.json",
        FOLDER / "angles/receipt.json",
        FOLDER / "cameras.json",
        CAPTURE / "answer.json",
    ]
    if not all(p.is_file() for p in paths):
        return sorted(candidate)
    receipt, angles, _, answer = map(read, paths)
    if any(
        r["facades"] != sha256(payload).hexdigest() for r in (receipt, angles)
    ) or angles["cameras"] != digest(paths[2]):
        return sorted(candidate)
    from neighbourhood.avenue_audit import study

    for k in candidate.keys() - missing:
        record = decisions[k]
        if k not in answer:
            missing.add(k)
            continue
        try:
            images = renders(k, answer)
        except FileNotFoundError:
            missing.add(k)
            continue
        if (
            not record.get("note", "").strip()
            or set(record.get("evidence", [])) != set(study[k]["evidence"])
            or not record.get("comparison")
            or record["comparison"] != comparison(k, angles)
            or not same_views(record.get("renders", {}), images)
            or any(
                receipt["images"].get(name) != value for name, value in images.items()
            )
        ):
            missing.add(k)
    return sorted(missing)


def require_review(previous, payload, preview):
    candidate = drawings(payload)
    changed = pending(drawings(previous), candidate, {})
    FOLDER.mkdir(parents=True, exist_ok=True)
    missing = check(previous, payload, read(SIGNOFF) if SIGNOFF.exists() else {})
    queue = {
        k: dict(drawing=candidate[k], needsReview=k in missing)
        for k in sorted(set(changed) | set(missing))
    }
    (FOLDER / "queue.json").write_text(json.dumps(queue, indent=2))
    if missing and not preview:
        raise ValueError("Visual review required for " + ", ".join(missing))


def review_packet(payload, decisions):
    from neighbourhood.avenue_audit import study

    receipt = read(FOLDER / "angles/receipt.json")
    answer = read(CAPTURE / "answer.json")
    for item in (receipt, read(CAPTURE / "renders.json")):
        if item["facades"] != sha256(payload).hexdigest():
            raise ValueError("Rebuild the previews before assigning reviews")
    candidate = drawings(payload)
    return {
        k: dict(
            decision="pending",
            note="",
            evidence=study[k]["evidence"],
            comparison=comparison(k, receipt),
            drawing=candidate[k],
            renders=renders(k, answer),
        )
        for k in check(b"", payload, decisions)
    }


if __name__ == "__main__":
    payload = (FOLDER / "preview/district/facades.bin").read_bytes()
    packet = review_packet(payload, read(SIGNOFF))
    (FOLDER / "pending.json").write_text(json.dumps(packet, indent=2))
    print(len(packet), "frontages need visual review")
