"""Fit metric rectangles to oriented frame and slab edges in registered views."""

import cv2 as cv
import numpy as np

from neighbourhood.block_occlusion import W


def bounds(p, width, z):
    x = width / 2 - p["u"]
    return np.array(
        [x - p["w"] / 2, x + p["w"] / 2, p["y"] - p["h"] / 2, p["y"] + p["h"] / 2, z]
    )


def panel(p, width, box):
    l, r, b, t, _ = map(float, box)
    return dict(p, u=(width - l - r) / 2, y=(t + b) / 2, w=r - l, h=t - b)


def edges(im):
    smooth = cv.GaussianBlur(im, (5, 5), 1.15)
    a, b = [np.abs(cv.Sobel(smooth, cv.CV_32F, i, 1 - i)) for i in (1, 0)]

    def direction(primary, other):
        g = np.clip((primary - 0.65 * other - 12) / 100, 0, 1)
        return cv.GaussianBlur(cv.dilate(g, np.ones((3, 3), np.uint8)), (7, 7), 1.6)

    return direction(a, b), direction(b, a)


class Scene:
    def __init__(self, views, width, height):
        self.w, self.h = width, height
        self.views = [(v, *edges(im)) for v, im in views]
        self.scale = W / width

    def sample(self, x, y, z, vertical=False):
        vals = []
        x, y, z = np.broadcast_arrays(x, y, z)
        for v, dx, dy in self.views:
            cx, cy, d = v["pose"]
            px = ((x + (x - cx) * z / (d - z)) * self.scale + v["shift"][0]).astype("f")
            py = (
                (self.h - y - (y - cy) * z / (d - z)) * self.scale + v["shift"][1]
            ).astype("f")
            a = cv.remap(
                dx if vertical else dy,
                px.reshape(len(x), -1),
                py.reshape(len(x), -1),
                cv.INTER_LINEAR,
                borderValue=-3,
            )
            vals.append(a.reshape(x.shape))
        return np.stack(vals)

    def line(self, across, start, end, z, vertical=False, n=21):
        along = start + (end - start) * np.linspace(0.06, 0.94, n)
        coords = (across[..., None], along[:, None, :])
        s = self.sample(
            *(coords if vertical else coords[::-1]), z[:, None, None], vertical
        )
        valid = (s >= 0).sum(axis=0)
        return (np.maximum(s, 0).sum(axis=0) / np.maximum(valid, 2)).mean(-1)

    def pair(self, parts, prior):
        a, b = parts
        delta = a["u"] - b["u"]
        sill = a["y"] - a["h"] / 2
        if abs(sill - b["y"] + b["h"] / 2) > 0.1 or abs(delta) < 0.6:
            return None
        height = (a["h"] + b["h"]) / 2
        seed = dict(a, h=height, y=sill + height / 2, w=(a["w"] + b["w"]) / 2)
        box = self.fit(seed, prior, delta)
        if box is None:
            return None
        return box, box + [delta, delta, 0, 0, 0]

    def fit(self, p, prior, partner=0):
        if (
            len(self.views) < 3
            or np.ptp([v["pose"][0] / v["pose"][2] for v, *_ in self.views]) < 0.19
        ):
            return None
        l, r, b, t, _ = bounds(p, self.w, prior)
        if p["kind"] == "balcony":
            return self.deck(l, r, b, t, prior)
        door = p["kind"] == "door"
        depths = np.unique(
            np.r_[
                np.arange(-0.65 if door else -0.38, 0.131 if door else 0.31, 0.025),
                prior,
            ]
        )
        n = len(depths)

        def spans(a, b, low, high, vertical):
            offsets = np.arange(-0.46, 0.461, 0.02)
            starts = a + offsets
            ends = b + offsets
            span = ends[None, :] - starts[:, None]
            penalty = (
                0.075 * ((span - (b - a)) / 0.32) ** 2
                + 0.045 * ((offsets[:, None] + offsets[None, :]) / 0.65) ** 2
            )
            ok = (
                (starts[:, None] > 0.055)
                & (ends[None, :] < (self.w if vertical else self.h) - 0.055)
                & (span > 0.69 * (b - a))
                & (span < 1.45 * (b - a))
            )
            if partner and vertical:
                ok &= (
                    (starts[:, None] + partner > 0.055)
                    & (ends[None, :] + partner < self.w - 0.055)
                    & (span < abs(partner) - 0.055)
                )
            if door and not vertical:
                # The sill already meets the landing. A slab edge can dominate the door head.
                ok = (
                    (abs(offsets[:, None]) < 0.001)
                    & (abs(offsets[None, :]) <= 0.305)
                    & (ends[None, :] < self.h - 0.16)
                )
            if door and vertical:
                low = low + 0.18 * (high - low)
            if not ok.any():
                return None
            lines = np.tile(np.r_[starts, ends], (n, 1))
            score = self.line(lines, low[:, None], high[:, None], depths, vertical)
            if partner:
                offset = 0 if vertical else partner
                other = self.line(
                    lines + (partner if vertical else 0),
                    low[:, None] + offset,
                    high[:, None] + offset,
                    depths,
                    vertical,
                )
                score = (score + other) / 2
            left, right = np.split(score, 2, axis=1)
            if door and not vertical:
                left *= 0.25
            grid = left[:, :, None] + right[:, None, :] - np.where(ok, penalty, 100)
            i, j = np.unravel_index(grid.reshape(n, -1).argmax(1), span.shape)
            return starts[i], ends[j], grid[np.arange(n), i, j]

        bottom, top = np.full(n, b), np.full(n, t)
        for _ in range(2):
            sides = spans(l, r, bottom, top, True)
            if sides is None:
                return None
            left, right, xscore = sides
            levels = spans(b, t, left, right, False)
            if levels is None:
                return None
            bottom, top, yscore = levels
        total = xscore + yscore - 0.09 * ((depths - prior) / 0.38) ** 2
        j = total.argmax()
        if total[j] < 0.59 or xscore[j] < 0.23 or yscore[j] < 0.10:
            return None
        return np.array([left[j], right[j], bottom[j], top[j], depths[j]])

    def deck(self, l, r, b, t, prior):
        depths = np.unique(np.r_[np.arange(0.6, 2.46, 0.05), prior])
        xs = np.arange(max(0.05, l - 4), min(self.w - 0.04, r + 4), 0.05)
        if len(xs) < 12:
            return None
        levels = np.arange(b - 0.72, b + 0.57, 0.03)
        responses = self.sample(
            xs[None, None, :], levels[None, :, None], depths[:, None, None]
        )
        weights = np.array(
            [
                min(
                    1,
                    (
                        0.62
                        * cam["pose"][2]
                        / max(0.01, abs(cam["pose"][0] - self.w / 2))
                    )
                    ** 4,
                )
                for cam, *_ in self.views
            ]
        )[:, None, None, None]
        curve = (np.maximum(responses, 0) * weights).sum(0) / np.maximum(
            ((responses >= 0) * weights).sum(0), 1.65
        )
        # Integrate continuous slab evidence past the initial extent in either direction.
        mid = np.clip(np.searchsorted(xs, (l + r) / 2), 1, len(xs) - 1)
        integral = np.cumsum(curve - 0.39, axis=2)
        start = integral[:, :, :mid].argmin(-1)
        end = mid + integral[:, :, mid:].argmax(-1)

        def at(idx):
            return np.take_along_axis(integral, idx[..., None], 2)[..., 0]

        base = (at(end) - at(start)) * 0.05
        score = (
            base
            - 0.28 * ((depths[:, None] - prior) / 0.45) ** 2
            - 0.11 * ((levels[None, :] - b) / 0.55) ** 2
        )
        j, k = np.unravel_index(score.argmax(), score.shape)
        if score[j, k] < 0.29:
            return None
        left, right = xs[start[j, k]], xs[end[j, k]]
        if right - left < max(0.9, 0.55 * (r - l)):
            return None
        bottom = levels[k]

        # The slab often continues along a return wall. Look for a corner near each end.
        def corner(x):
            candidates = np.arange(
                max(0.05, x - 0.68), min(x + 0.7, self.w - 0.025), 0.025
            )
            votes = self.sample(
                candidates[:, None],
                bottom + np.linspace(-0.15, 0.19, 19)[None, :],
                depths[j],
                True,
            )
            weight = weights.reshape(-1, 1)
            mean = votes.mean(2)
            evidence = (np.maximum(mean, 0) * weight).sum(0) / np.maximum(
                ((mean >= 0) * weight).sum(0), 1.8
            )
            index = np.argmax(evidence - 0.075 * ((candidates - x) / 0.6) ** 2)
            if evidence[index] > 0.23 and (mean[:, index] > 0.19).sum() >= 2:
                return candidates[index]
            return x

        left, right = corner(left), corner(right)
        if right - left < max(0.9, 0.55 * (r - l)):
            return None
        rails = bottom + np.arange(0.72, 1.21, 0.02)
        top = self.line(
            rails[None, :],
            np.array([[left]]),
            np.array([[right]]),
            depths[j : j + 1],
            n=61,
        )[0]
        upper = rails[np.argmax(top - 0.04 * ((rails - bottom - (t - b)) / 0.21) ** 2)]
        return np.array([left, right, bottom, upper, depths[j]])

    def score(self, box, deck):
        """Oriented edge strength along visible sides, separately in each camera."""
        l, r, b, t, z = box
        weights = [0.08, 0.08, 0.60, 0.24] if deck else [0.29, 0.29, 0.21, 0.21]
        along = np.linspace(0.04, 0.96, 61)
        xs = l + along * (r - l)
        ys = b + along * (t - b)
        sides = [self.sample(np.array([[x]]), ys[None, :], z, True) for x in [l, r]]
        sides.extend(self.sample(xs[None, :], np.array([[y]]), z) for y in [b, t])
        scores = []
        for lines in zip(*sides, strict=True):
            a = np.array(lines).reshape(4, -1)
            count = (a >= 0).sum(1)
            visible = (count > 16) * weights
            if visible.sum() < 0.54:
                scores.append(None)
            else:
                scores.append(
                    round(
                        float(
                            np.average(
                                np.maximum(a, 0).sum(1) / np.maximum(count, 1),
                                weights=visible,
                            )
                        ),
                        4,
                    )
                )
        return scores
