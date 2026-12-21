"""Solid stringers, winding treads and balustrades for the private stairwell study."""

from pathlib import Path

import numpy as np


def _winders(edges):
    """Fair the inner edge where the turn is too tight for a full width offset."""
    points = edges[:, :, [0, 2]].copy()
    span = points[:, 1] - points[:, 0]
    target = np.linalg.norm(span, axis=1)
    travel = np.diff(points.mean(axis=1), axis=0)
    # Mirroring a stair also swaps the handedness of its edge pairs.
    signed = span[:-1, 0] * travel[:, 1] - span[:-1, 1] * travel[:, 0]
    direction = -1 if np.median(signed) < 0 else 1
    for _ in range(128):
        span = points[:, 1] - points[:, 0]
        widths = np.linalg.norm(span, axis=1)
        if np.any(widths < 0.35):
            raise ValueError("Stair edges too close")
        tangent = (
            direction * np.column_stack((-span[:, 1], span[:, 0])) / widths[:, None]
        )
        # The tread must advance at both corners of each side, including the
        # tight inside edge of the bend. Preserve each landing and all heights.
        travel = np.diff(points, axis=0)
        advance = np.minimum(
            np.einsum("ijk,ik->ij", travel, tangent[:-1]),
            np.einsum("ijk,ik->ij", travel, tangent[1:]),
        )
        heading = travel / np.maximum(
            np.linalg.norm(travel, axis=2, keepdims=True), 1e-8
        )
        sharp = np.sum(heading[1:] * heading[:-1], axis=2) < 0.8
        if (
            advance.min() >= 0.069
            and not sharp.any()
            and np.max(abs(widths - target)) < 0.002
        ):
            edges[:, :, [0, 2]] = points
            return
        push = (
            np.maximum(0.07 - advance, 0)[:, :, None]
            * (tangent[:-1] + tangent[1:])[:, None, :]
            / 4
        )
        # Relax sudden reversals, then recover the width lost inside the turn.
        bend = np.diff(points, n=2, axis=0) * sharp[:, :, None]
        points[1:-1] += push[:-1] - push[1:] + 0.18 * bend
        correction = span * ((target - widths) / widths)[:, None] * 0.2
        points[:, 0] -= correction
        points[:, 1] += correction
    raise ValueError("Crossed or narrow winding treads")


def prepare(model, *, closed=True, beam="#a79e8c", height=0.98):
    edges = np.array(model["flight"], dtype=float)
    if (
        edges.shape[1:] != (2, 3)
        or len(edges) < 2
        or not np.isfinite(edges).all()
        or not np.allclose(edges[:, 0, 1], edges[:, 1, 1])
        or np.any(np.diff(edges[:, 0, 1]) >= 0)
        or not 0 < height < 2
    ):
        raise ValueError("Expected horizontal edge pairs from upper to lower landing")
    _winders(edges)
    model["flight"] = edges.tolist()
    model["stairwellFlight"] = {"closed": closed, "beam": beam, "height": height}
    return model


def inject(source):
    marker = "if (m.flight) {"
    if source.count(marker) != 1 or "if (m.stairwellFlight ||" in source:
        raise ValueError("Expected one study flight renderer")
    snippet = Path(__file__).resolve().parents[1] / "street/stairwell-flight.js"
    return source.replace(marker, snippet.read_text().rstrip() + " else " + marker)
