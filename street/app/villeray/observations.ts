import type { Face, Roof, District } from "./geo";
import type { Pole } from "./curb";

type Opening = {
  kind: "window" | "door" | "balcony";
  x: number;
  y: number;
  w: number;
  h: number;
  support?: number;
};

export type Observation = {
  address: string;
  color: string | null;
  confidence: number;
  openings: Opening[];
};

export type Panel = Omit<Opening, "x" | "support"> & { u: number };
export type Elevation = {
  color: string | null;
  openings: Panel[];
};
export type Elevations = Map<Face, Elevation>;

function width(f: Face) {
  return Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
}

// The municipal projection uses the longest continuous edge of each civic range.
export function mainFace(roof: Roof, address: string) {
  let face: Face | undefined;
  for (const f of roof.faces)
    if (f.address === address && (!face || width(f) > width(face))) face = f;
  return face;
}

function panels(shapes: Opening[], w: number, h: number) {
  const result: Panel[] = [];
  for (const shape of [...shapes].sort(
    (a, b) => (b.support ?? 1) - (a.support ?? 1),
  )) {
    const { x, y, kind } = shape;
    if (!(
      x >= 0 &&
      y >= 0 &&
      shape.w > 0 &&
      shape.h > 0 &&
      x + shape.w <= 1.001 &&
      y + shape.h <= 1.001
    ))
      continue;
    // A photo's left edge is B. Positive u points from the wall midpoint to B.
    const rect = {
      kind,
      u: w * (0.5 - x - shape.w / 2),
      y: h * (1 - y - shape.h / 2),
      w: shape.w * w,
      h: shape.h * h,
    };
    if (kind === "balcony") {
      if (rect.w >= 1 && rect.h > 0.15 && rect.y > 1) result.push(rect);
      continue;
    }
    if (rect.h < 0.45 || rect.w < 0.36 || rect.h > 4.5 || rect.w > 5.8)
      continue;
    if (
      result.some(
        (p) =>
          p.kind !== "balcony" &&
          Math.abs(rect.u - p.u) < (rect.w + p.w) / 2 &&
          Math.abs(rect.y - p.y) < (rect.h + p.h) / 2,
      )
    )
      continue;
    result.push(rect);
  }
  return result;
}

export function observations(
  buildings: Roof[],
  captured: Set<number>,
  rows: Observation[],
) {
  const index = new Map(rows.map((r) => [r.address, r]));
  const result: Elevations = new Map();
  if (!index.size) return result;
  for (const roof of buildings) {
    if (captured.has(roof.id)) continue;
    for (const face of roof.faces) {
      const row = index.get(face.address);
      if (!row || !(row.confidence > 0) || mainFace(roof, row.address) !== face)
        continue;
      const color =
        row.color && /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : null;
      const openings = panels(
        row.openings,
        width(face),
        roof.pitch?.eave ?? roof.h,
      );
      if (color || openings.length) result.set(face, { color, openings });
    }
  }
  return result;
}

export function streetEye(
  f: Face,
  h: number,
  aspect: number,
  trees: District["trees"],
  poles: Pole[],
  outside: (x: number, z: number) => boolean,
) {
  const cx = (f.a[0] + f.b[0]) / 2,
    cz = (f.a[1] + f.b[1]) / 2,
    w = width(f),
    dx = (f.b[0] - f.a[0]) / w,
    dz = (f.b[1] - f.a[1]) / w;
  const desired = Math.min(
    14,
    Math.max(10, h * 1.1, f.setback + 5, (w * 0.64) / aspect),
  );
  const blockers: [number, number, number][] = [];
  function obstacle(x: number, z: number, r: number) {
    const u = (x - cx) * dx + (z - cz) * dz,
      v = (x - cx) * dz - (z - cz) * dx;
    if (v > 0 && v < desired + 2 && Math.abs(u) < 8) blockers.push([u, v, r]);
  }
  for (const [x, z, ht] of trees) obstacle(x, z, Math.min(2.2, ht * 0.15));
  for (const p of poles) obstacle(p.x, p.z, 0.75);
  let best,
    cost = Infinity;
  for (let depth = desired; depth >= 3; depth -= 1) {
    if (desired - depth > cost) break;
    for (const side of [1.6, -1.6, 0, 3, -3, 4.5, -4.5]) {
      let penalty = desired - depth + Math.abs(Math.abs(side) - 1.6) * 0.18;
      for (const [u, v, r] of blockers)
        if (v <= depth + r)
          penalty += Math.max(0, r - Math.abs(u - (side * v) / depth)) * 3;
      if (penalty >= cost) continue;
      const x = cx + depth * dz + side * dx,
        z = cz - depth * dx + side * dz;
      if (!outside(x, z)) continue;
      if (
        [0.25, 0.5, 0.75].some(
          (t) => !outside(cx + (x - cx) * t, cz + (z - cz) * t),
        )
      )
        continue;
      best = {
        x,
        z,
        range: Math.hypot(depth, side),
        yaw: Math.atan2(x - cx, z - cz),
      };
      cost = penalty;
    }
  }
  return best;
}
