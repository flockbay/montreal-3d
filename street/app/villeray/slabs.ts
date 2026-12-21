import * as T from "three";
import type { Point } from "./geo";

export const sidewalkRise = 0.105;

// Terrain triangles share the diagonal between the north-east and south-west corners.
export function pavementHeight(heights: number[], x: number, z: number) {
  const u = Math.max(0, Math.min(511.99999, 256 + x / 8)),
    v = Math.max(0, Math.min(447.99999, 224 + z / 8));
  const i = Math.floor(u) + 513 * Math.floor(v),
    s = u % 1,
    t = v % 1;
  return (
    (s + t <= 1
      ? heights[i] * (1 - s - t) + heights[i + 1] * s + heights[i + 513] * t
      : heights[i + 514] * (s + t - 1) +
        heights[i + 1] * (1 - t) +
        heights[i + 513] * (1 - s)) / 100
  );
}

type Vertex = [number, number, number, number];

// Cut a face at grid lines so a long sidewalk never bridges a dip in the street.
function subdivide(
  poly: Vertex[],
  axis: number,
  emit: (points: Vertex[]) => void,
) {
  if (axis === 3) {
    emit(poly);
    return;
  }
  const coord = ([x, z]: Vertex) => (axis === 0 ? x : axis === 1 ? z : x + z);
  const values = poly.map(coord);
  const last = Math.max(...values) - 1e-7;
  for (
    let edge = (Math.floor((Math.min(...values) + 1e-7) / 8) + 1) * 8;
    edge < last;
    edge += 8
  ) {
    const low: Vertex[] = [],
      high: Vertex[] = [];
    let p = poly[poly.length - 1];
    for (const q of poly) {
      const a = coord(p) - edge,
        b = coord(q) - edge;
      if (a * b < 0) {
        const t = a / (a - b);
        const mid = p.map((v, i) => v + (q[i] - v) * t) as Vertex;
        low.push(mid);
        high.push(mid);
      }
      if (b <= 0) low.push(q);
      if (b >= 0) high.push(q);
      p = q;
    }
    subdivide(low, axis + 1, emit);
    poly = high;
  }
  subdivide(poly, axis + 1, emit);
}

function direction(outer: Point[]): Point {
  let longest = 0,
    dx = 1,
    dz = 0;
  for (const [i, p] of outer.entries()) {
    const q = outer[(i + 1) % outer.length],
      length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length > longest) {
      dx = (q[0] - p[0]) / length;
      dz = (q[1] - p[1]) / length;
      longest = length;
    }
  }

  return [dx, dz];
}

export function treeBeds(
  walks: Point[][][],
  trees: number[][],
  inside: (pt: Point, outline: Point[][]) => boolean,
  cx: number,
  cz: number,
) {
  const nearby = trees.filter(
    ([x, z]) => Math.abs(x - cx) < 80 && Math.abs(z - cz) < 80,
  );
  const beds = [];
  for (const outline of walks) {
    const outer = outline[0];
    if (
      outer.every(([x]) => x < cx - 81) ||
      outer.every(([x]) => x > cx + 81) ||
      outer.every(([, z]) => z < cz - 81) ||
      outer.every(([, z]) => z > cz + 81)
    )
      continue;
    const [dx, dz] = direction(outer);
    for (const [x, z] of nearby) {
      if (inside([x, z], outline))
        beds.push({ x, z, angle: Math.atan2(dz, dx), outline });
    }
  }
  return beds;
}

export function sidewalkGeometry(
  walks: Point[][][],
  heights: number[],
  cx: number,
  cz: number,
) {
  const positions: number[] = [],
    uv: number[] = [];
  for (const rings of walks) {
    const outer = rings[0];
    if (
      outer.every(([x]) => x < cx - 90) ||
      outer.every(([x]) => x > cx + 90) ||
      outer.every(([, z]) => z < cz - 90) ||
      outer.every(([, z]) => z > cz + 90)
    )
      continue;
    const contours = rings.map((r) => r.map((p) => new T.Vector2(...p)));
    const triangles = T.ShapeUtils.triangulateShape(
      contours[0],
      contours.slice(1),
    );
    const points = contours.flat();
    const [dx, dz] = direction(outer);
    function vertex([x, z, rise, kind]: Vertex) {
      positions.push(x, pavementHeight(heights, x, z) + rise, z);
      uv.push(x * dx + z * dz, kind);
    }
    function face(poly: Vertex[]) {
      subdivide(poly, 0, (part) => {
        for (let j = 2; j < part.length; j++) {
          vertex(part[0]);
          vertex(part[j]);
          vertex(part[j - 1]);
        }
      });
    }
    for (const tri of triangles)
      face(tri.map((i) => [points[i].x, points[i].y, sidewalkRise, 0]));
    for (const [index, ring] of contours.entries()) {
      const sign = T.ShapeUtils.isClockWise(ring) === (index === 0) ? -1 : 1;
      const normals = ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length];
        return new T.Vector2(p.y - q.y, q.x - p.x)
          .normalize()
          .multiplyScalar(sign);
      });
      const inner = ring.map((p, i) => {
        const m = normals[i]
          .clone()
          .add(normals[(i + ring.length - 1) % ring.length])
          .normalize();
        return p
          .clone()
          .addScaledVector(m, 0.165 / Math.max(0.55, m.dot(normals[i])));
      });
      for (const [i, a] of ring.entries()) {
        const j = (i + 1) % ring.length,
          b = ring[j],
          c = inner[j],
          d = inner[i];
        face([
          [a.x, a.y, -0.025, 1],
          [b.x, b.y, -0.025, 1],
          [b.x, b.y, 0.111, 1],
          [a.x, a.y, 0.111, 1],
        ]);
        face([
          [a.x, a.y, 0.111, 2],
          [b.x, b.y, 0.111, 2],
          [c.x, c.y, 0.111, 3],
          [d.x, d.y, 0.111, 3],
        ]);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
