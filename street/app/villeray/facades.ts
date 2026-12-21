import * as T from "three";
import type { Face, Roof, Point } from "./geo";

type XYZ = [number, number, number];
export type Drawing = {
  name: string;
  roof: number;
  a: Point;
  b: Point;
  height: number;
  projection?: XYZ;
  path?: number;
  brick: string;
  iron: string;
  wall: [number, number, number, number][];
  boxes: [number, number, number, number, number, number, string][];
  rods: [XYZ, XYZ, number, string][];
  flight: [XYZ, XYZ][];
};
export type Drawings = Map<Face, Drawing>;

const near = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;

export function bindDrawings(
  roofs: Roof[],
  drawings: Drawing[],
  captured: Set<number>,
) {
  const byId = new Map(roofs.map((b) => [b.id, b]));
  const result: Drawings = new Map();
  for (const d of drawings) {
    if (captured.has(d.roof)) continue;
    const faces =
      byId
        .get(d.roof)
        ?.faces.filter(
          (f) =>
            f.address === d.name &&
            (d.projection || (near(f.a, d.a) && near(f.b, d.b))),
        ) ?? [];
    if (
      faces.length !== (d.projection ? 2 : 1) ||
      !faces.some((f) => near(f.a, d.a)) ||
      !faces.some((f) => near(f.b, d.b))
    )
      continue;
    for (const f of faces) result.set(f, d);
  }
  return result;
}

// A mapped balcony cover can protrude beyond both flanking brick walls.
// Leave the returns at the wall, and let the fitted decks occupy the opening.
export function wallRing(b: Roof, drawings: Drawings) {
  const covers = new Set(
    b.faces.map((f) => drawings.get(f)).filter((d) => d?.projection),
  );
  const ring = b.rings[0];
  if (!covers.size) return ring;
  return ring.filter(([x, z]) => {
    for (const d of covers) {
      const [start, end, depth] = d!.projection!;
      const [a, c] = d!.a,
        dx = d!.b[0] - a,
        dz = d!.b[1] - c,
        w = Math.hypot(dx, dz);
      const u = ((x - a) * dx + (z - c) * dz) / w,
        v = ((x - a) * dz - (z - c) * dx) / w;
      if (
        Math.abs(v - depth) < 0.12 &&
        Math.min(Math.abs(u - start), Math.abs(u - end)) < 0.12
      )
        return false;
    }
    return true;
  });
}

export function frontageFrame(d: Drawing, ground: number) {
  const [x, z] = d.a,
    [a, b] = d.b;
  const across = new T.Vector3(x - a, 0, z - b).normalize();
  const front = new T.Vector3(-across.z, 0, across.x);
  // Leave room between the municipal shell and recessed glazing.
  const origin = new T.Vector3(
    (x + a) / 2,
    ground,
    (z + b) / 2,
  ).addScaledVector(front, 0.21);
  return new T.Matrix4()
    .makeBasis(across, new T.Vector3(0, 1, 0), front)
    .setPosition(origin);
}

export function facadeMeshes(
  drawings: Drawing[],
  height: (x: number, z: number) => number,
  masonry?: T.Material,
) {
  const group = new T.Group();
  const tiles = new Map<string, Drawing[]>();
  for (const d of drawings) {
    const key = d.a.map((n) => Math.floor(n / 80)).join("/");
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key)!.push(d);
  }
  const solid = new T.MeshLambertMaterial();
  const unit = new T.BoxGeometry();
  const up = new T.Vector3(0, 1, 0);
  const treadMaterial = new T.MeshLambertMaterial({
    color: "#58544d",
    side: T.DoubleSide,
  });
  for (const rows of tiles.values()) {
    const objects: [T.Matrix4, string][] = [];
    const walls: [T.Matrix4, string][] = [];
    const steps: number[] = [];
    for (const d of rows) {
      const ground = height((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2);
      const frame = frontageFrame(d, ground);
      function box(
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        depth: number,
        color: string,
        wall = false,
      ) {
        const local = new T.Matrix4()
          .makeScale(w, h, depth)
          .setPosition(x, y, z);
        (wall ? walls : objects).push([local.premultiply(frame), color]);
      }
      for (const [l, r, b, t] of d.wall)
        box(
          (l + r) / 2,
          (b + t) / 2,
          -0.145,
          r - l,
          t - b,
          0.29,
          d.brick,
          true,
        );
      for (const [i, b] of d.boxes.entries()) {
        if (i !== d.path) {
          box(...b);
          continue;
        }
        // Keep the top flush with the foot of the stair and slope towards the sidewalk.
        const [x, y, z, w, h, depth, color] = b;
        const end = new T.Vector3(x, 0, z + depth / 2).applyMatrix4(frame);
        const from = y + h / 2,
          to = height(end.x, end.z) - ground + 0.025;
        const slab = new T.Matrix4().makeScale(w, 0.22, depth);
        slab.elements[9] = to - from;
        slab.setPosition(x, (from + to - 0.22) / 2, z);
        objects.push([slab.premultiply(frame), color]);
      }
      function rod(a: XYZ, b: XYZ, size: number, color: string) {
        const p = new T.Vector3(...a),
          q = new T.Vector3(...b);
        const axis = q.clone().sub(p),
          length = axis.length();
        if (length < 0.0001) return;
        const local = new T.Matrix4().compose(
          p.lerp(q, 0.5),
          new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
          new T.Vector3(size, length, size),
        );
        objects.push([local.premultiply(frame), color]);
      }
      for (const r of d.rods) rod(...r);
      const lift = ([x, y, z]: XYZ, h: number): XYZ => [x, y + h, z];
      for (let i = 1; i < d.flight.length; i++) {
        const a = d.flight[i - 1],
          b = d.flight[i];
        const top = b[0][1] + (a[0][1] - b[0][1]) * 0.52;
        const outline = [a[0], a[1], b[1], b[0]];
        const vertices = [top, top - 0.048].flatMap((h) =>
          outline.map(([x, , z]) =>
            new T.Vector3(x, h, z).applyMatrix4(frame).toArray(),
          ),
        );
        for (const [p, q, r, s] of [
          [0, 1, 2, 3],
          [7, 6, 5, 4],
          [0, 4, 5, 1],
          [1, 5, 6, 2],
          [2, 6, 7, 3],
          [3, 7, 4, 0],
        ])
          for (const j of [p, q, r, p, r, s]) steps.push(...vertices[j]);
        for (const side of [0, 1]) {
          const p = a[side],
            q = b[side];
          for (const [h, size] of [
            [-0.075, 0.107],
            [0.14, 0.029],
            [0.98, 0.051],
          ])
            rod(lift(p, h), lift(q, h), size, d.iron);
          const mid: XYZ = [
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2,
            (p[2] + q[2]) / 2,
          ];
          rod(lift(p, -0.09), lift(p, 0.98), i === 1 ? 0.052 : 0.032, d.iron);
          rod(lift(mid, -0.09), lift(mid, 0.98), 0.021, d.iron);
          if (i === d.flight.length - 1) rod(q, lift(q, 0.98), 0.052, d.iron);
        }
      }
    }
    for (const parts of [objects, walls]) {
      const mesh = new T.InstancedMesh(
        unit,
        parts === walls && masonry ? masonry : solid,
        parts.length,
      );
      parts.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(
          i,
          new T.Color(color).multiplyScalar(parts === walls ? 1.25 : 1),
        );
      });
      group.add(mesh);
    }
    if (steps.length) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(steps, 3));
      g.computeVertexNormals();
      group.add(new T.Mesh(g, treadMaterial));
    }
  }
  return group;
}
