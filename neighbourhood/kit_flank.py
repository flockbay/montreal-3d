"""Find stacked single portals and a possible extra entrance at one flank."""

import numpy as np

from neighbourhood import kit_axes, kit_drawing, kit_landing


def portal(v, h, y, center):
    options = []
    for x in range(center - 6, center + 7):
        jambs = v[y + 3 : y + 42, [x - 11, x + 11]].mean(axis=0)
        transom = h[y + 4 : y + 11, x - 9 : x + 9].mean(axis=1).max()
        if jambs.min() > 0.19 and transom > 0.4:
            options.append((jambs.mean() + transom - 0.014 * abs(x - center), x))
    return max(options)[1] if options else None


def side(v, h, y, sign, edge, center):
    options = []
    for offset in range(12, 26):
        door = edge + sign * offset
        transom = h[y + 4 : y + 12, door - 9 : door + 10].mean(axis=1).max()
        jambs = v[y + 3 : y + 42, [door - 11, door + 11]].mean(axis=0)
        head = h[y - 4 : y + 2, door - 9 : door + 10].mean(axis=1).max()
        if transom < 0.48 or head < 0.32 or jambs.min() < 0.2:
            continue
        for distance in range(29, 45):
            sash = door + sign * distance
            if sign * (center - sash) < 27:
                continue
            frame = v[y + 3 : y + 42, [sash - 13, sash + 13]].mean(axis=0)
            lintel = h[y - 3 : y + 3, sash - 10 : sash + 11].mean(axis=1).max()
            sill = h[y + 41 : y + 51, sash - 10 : sash + 11].mean(axis=1).max()
            if frame.min() < 0.15 or lintel < 0.28 or sill < 0.22:
                continue
            score = transom + head + jambs.mean() + lintel + sill + frame.mean()
            options.append((score, door, sash))
    return max(options)[1:] if options else None


def grid(width, v, h):
    axes = kit_axes.locate(
        width, {"center": 200 + round(width * 50), "base": -400}, v, h
    )
    if (
        not axes
        or axes["sides"].min() < 0.22
        or axes["sides"].mean() < 0.33
        or axes["lintel"].mean() < 0.36
        or axes["sill"].mean() < 0.34
        or (axes["supports"].mean(2) > 0.23).sum() < 4
    ):
        return
    return axes


def draw(width, views, image, v, h, top):
    axes = grid(width, v, h)
    if not axes:
        return
    mid = axes["center"] // 4
    heads = axes["heads"]
    levels = [y // 4 + 100 for y in heads]
    centers = [portal(v, h, y, mid) for y in levels[:2]]
    if not all(centers) or abs(centers[0] - centers[1]) > 4:
        return
    wall = [200, top, 200 + round(width * 100), 860]
    decks = kit_landing.fit(views, wall, heads[:2])
    if not decks:
        return
    openings = []
    for center, y, (l, r, level, _, _) in zip(centers, heads[:2], decks, strict=True):
        if not l + 44 <= center * 4 <= r - 44:
            return
        openings.append(["glazed", center * 4 - 44, y, center * 4 + 44, level])
    flanks = []
    for sign, edge in [(1, wall[0]), (-1, wall[2])]:
        pair = side(v, h, levels[1], sign, edge // 4, centers[1])
        if pair:
            door, window = pair
            flanks.append(door * 4)
            openings.append(
                ["glazed", door * 4 - 44, heads[1], door * 4 + 44, decks[1][2]]
            )
        for i, y in enumerate(heads):
            x = axes["center"] - sign * axes["flank"]
            if i == 1 and pair:
                x = window * 4
            half = axes["sash"] // 2
            if not wall[0] <= x - half < x + half <= wall[2]:
                return
            openings.append(["pair", x - half, y, x + half, y + axes["height"]])
    if len(flanks) != 1:
        return
    # The exterior door needs a level return before the first downward step.
    x = flanks[0]
    decks[1][0] = min(decks[1][0], x - 58)
    decks[1][1] = max(decks[1][1], x + 58)
    # The street entry can be wider and offset from the balcony doors.
    y = levels[2]
    candidates = []
    for x in range(mid - 12, mid + 13):
        for radius in range(11, 21):
            jamb = v[y + 5 : y + 47, [x - radius, x + radius]].mean(0)
            lintel = h[y - 4 : y + 3, x - 10 : x + 10].mean(1).max()
            if jamb.min() < 0.16 or lintel < 0.35:
                continue
            line = h[y + 54 : y + 68, x - 10 : x + 10].mean(1)
            if line.max() < 0.2:
                continue
            score = (
                jamb.mean() + 0.44 * lintel + 0.3 * line.max() - 0.004 * abs(mid - x)
            )
            candidates.append((score, x, radius, 54 + int(line.argmax())))
    if candidates:
        _, x, radius, height = max(candidates)
        if (
            heads[2] + 4 * height <= 860
            and radius + abs(mid - x) + axes["sash"] // 8 < axes["flank"] // 4
        ):
            openings.append(
                [
                    "light",
                    4 * (x - radius),
                    heads[2],
                    4 * (x + radius),
                    heads[2] + 4 * height,
                ]
            )
    return {
        "wall": wall,
        "openings": openings,
        "decks": decks,
        "posts": False,
        "lintel": True,
        "plainLintel": True,
        "brick": kit_drawing.brick(image, openings, 50, 0, wall[2] // 4),
        "stone": "#a7927b",
        "trim": "#342e29",
        "iron": "#252221",
        "flank": flanks[0],
    }


def threshold(images, x, y):
    # The bright leaf or low porch normally ends above a darker riser.
    signals = images[:, y + 49 : y + 72, x - 11 : x + 11].mean(axis=(2, 3))
    change = signals[:, :-4] - signals[:, 4:]
    support = np.stack(
        [np.max(change[:, i : i + 3], axis=1) for i in range(change.shape[1] - 2)]
    )
    support = np.clip(support, 0, 33)
    scores = support.mean(axis=1)
    index = int(np.argmax(scores))
    plateau = np.flatnonzero(
        (scores == scores[index]) & (abs(np.arange(len(scores)) - index) <= 5)
    )
    index = round(float(np.mean(plateau)))
    if (support[index] > 11).sum() >= max(3, len(images) // 2):
        return y + 52 + index


def path(deck, x, grade, end, drift):
    start = round(100 * deck[3])
    count = round((grade - deck[2]) / 18)
    if not 15 <= count <= 26 or not count * 16 <= end - start <= count * 32:
        return
    return [count, 98, [[x, deck[2], start], [x + drift, grade, end]]]


def approach(plan, views, grade, toe):
    from neighbourhood import block_architect as arch
    from neighbourhood import kit_turn

    deck = plan["decks"][1]
    x = plan["flank"]
    if max(o[4] for o in plan["openings"]) >= grade:
        return
    options = []
    for end in range(toe - 135, toe + 1, 9):
        for drift in range(-85, 86, 5):
            if plan["wall"][0] + 42 <= x + drift <= plan["wall"][2] - 42:
                flight = path(deck, x, grade, end, drift)
                if flight:
                    options.append(flight)
    if not options:
        return
    points = np.array([arch.flight(spec) for spec in options])
    weights = np.array([0.33, 0.13, 0.18, 0.16, 0.1, 0.1])
    votes = np.stack(
        [kit_turn.rate(points, v, kit_turn.field(v)) @ weights for v in views]
    )
    score = votes.mean(axis=0)
    i = int(score.argmax())
    if score[i] < 0.1 or (votes[:, i] > 0.09).sum() < 3:
        return
    plan["flight"] = options[i]
    plan["wall"][3] = grade
    plan["access"] = [x - 49, x + 49]
    deck[4] = "access"


def porch(plan, images, grade, views):
    entry = next((o for o in plan["openings"] if o[0] == "light"), None)
    if not entry:
        return
    mid = (entry[1] + entry[3]) // 2
    t = threshold(images, mid // 4, entry[2] // 4 + 100)
    if not t:
        return
    a, b, _, z, _ = plan["decks"][1]
    y = 4 * t - 400
    near = y - round(
        float(
            np.median(
                [(y - 860 + v["pose"][1] * 100) * z / v["pose"][2] for v in views]
            )
        )
    )
    n = round((grade - near) / 17)
    if (
        max(o[4] for o in plan["openings"] if o != entry) >= grade
        or not 1 <= n <= 5
        or not 13 * n <= grade - near <= 21 * n
        or not 198 <= near - entry[2] <= 272
    ):
        return
    half = min(mid - a, b - mid, abs(mid - plan["flank"]) - 70, 140)
    if half < 82:
        return
    entry[4] = near
    plan["wall"][3] = grade
    plan["decks"].append([mid - half, mid + half, near, z, "low"])
    plan.update(entry=[mid, 132, n], postHeight=77, open=True, handrail=plan["iron"])
