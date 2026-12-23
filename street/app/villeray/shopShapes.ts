import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Shape } from "./shopRooms.ts";

const moved = (g: T.BufferGeometry, x: number, y: number, z: number, w = 1, h = 1, d = 1) => {
  g.scale(w, h, d).translate(x, y, z);
  return g.index ? g.toNonIndexed() : g;
};
const block = (x: number, y: number, z: number, w: number, h: number, d: number) =>
  moved(new T.BoxGeometry(), x, y + h / 2, z, w, h, d);
function tube(a: number[], b: number[], size: number) {
  const p = new T.Vector3(...a),
    q = new T.Vector3(...b),
    axis = q.clone().sub(p);
  const g = new T.CylinderGeometry(size / 2, size / 2, axis.length(), 5, 1, true);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()));
  const m = p.add(q).multiplyScalar(0.5);
  return moved(g, m.x, m.y, m.z);
}
function lathe(points: [number, number][], turns: number) {
  return moved(new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), turns), 0, 0, 0);
}

// Every shape stands on its foot and fills a unit cube, except the bicycle, which is in metres.
const makers: Record<Shape, () => T.BufferGeometry> = {
  box: () => block(0, 0, 0, 1, 1, 1),
  cylinder: () => moved(new T.CylinderGeometry(0.5, 0.5, 1, 10), 0, 0.5, 0),
  ball: () => moved(new T.IcosahedronGeometry(0.5, 1), 0, 0.5, 0),
  // Small round things in great numbers: few faces, shaded as if they were smooth.
  fruit: () => {
    const g = new T.IcosahedronGeometry(0.5, 0);
    const p = g.attributes.position;
    const n = p.array.map((v) => v * 2);
    g.setAttribute("normal", new T.BufferAttribute(n, 3));
    return moved(g, 0, 0.5, 0);
  },
  shade: () => lathe([[0.5, 0], [0.36, 0.45], [0.2, 0.9], [0.08, 1]], 12),
  torso: () => lathe([[0.001, 0], [0.36, 0], [0.34, 0.25], [0.3, 0.42], [0.42, 0.7], [0.5, 0.88], [0.42, 0.96], [0.14, 1], [0.001, 1]], 12),
  chair: () =>
    mergeGeometries([
      block(0, 0.5, 0, 0.94, 0.05, 0.94),
      block(0, 0.68, -0.43, 0.9, 0.3, 0.05),
      ...[-1, 1].flatMap((s) => [
        block(s * 0.42, 0, 0.42, 0.06, 0.5, 0.06),
        block(s * 0.42, 0, -0.43, 0.06, 1, 0.06),
        block(s * 0.42, 0.22, 0, 0.04, 0.04, 0.84),
      ]),
    ])!,
  plant: () => {
    const leaves: T.BufferGeometry[] = [];
    for (let i = 0; i < 30; i++) {
      const a = i * 2.4,
        tilt = 0.25 + (1.05 * i) / 30,
        long = 0.42 + 0.18 * ((i * 7) % 5) / 5;
      const g = new T.PlaneGeometry(0.17, long, 2, 3);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k) / long + 0.5;
        p.setXYZ(k, p.getX(k) * Math.sin(Math.PI * Math.min(0.97, 0.12 + 0.85 * y)), y * long, -y * y * 0.16 - Math.abs(p.getX(k)) * 0.3);
      }
      g.rotateX(tilt).rotateY(a);
      g.computeVertexNormals();
      leaves.push(moved(g, 0, 0.05 + 0.4 * ((i * 11) % 30) / 30, 0));
    }
    return mergeGeometries(leaves)!;
  },
  bottle: () => lathe([[0.001, 0], [0.5, 0], [0.5, 0.6], [0.18, 0.78], [0.18, 1], [0.001, 1]], 8),
  bicycle: () => {
    const wheel = (x: number) => moved(new T.TorusGeometry(0.33, 0.018, 4, 22), x, 0.35, 0);
    const spokes = (x: number) => [0, 1, 2, 3].map((k) => tube([x - 0.32 * Math.cos(k * 0.785), 0.35 - 0.32 * Math.sin(k * 0.785), 0], [x + 0.32 * Math.cos(k * 0.785), 0.35 + 0.32 * Math.sin(k * 0.785), 0], 0.005));
    return mergeGeometries([
      wheel(-0.52), wheel(0.52), ...spokes(-0.52), ...spokes(0.52),
      tube([-0.52, 0.35, 0], [-0.06, 0.3, 0], 0.024), tube([-0.52, 0.35, 0], [-0.2, 0.78, 0], 0.02),
      tube([-0.06, 0.3, 0], [-0.24, 0.92, 0], 0.032), tube([-0.06, 0.3, 0], [0.36, 0.78, 0], 0.034),
      tube([-0.2, 0.78, 0], [0.34, 0.86, 0], 0.032), tube([0.52, 0.35, 0], [0.32, 1.0, 0], 0.028),
      tube([0.32, 1.0, -0.27], [0.32, 1.0, 0.27], 0.026), block(-0.25, 0.92, 0, 0.26, 0.05, 0.13),
      tube([-0.06, 0.3, -0.1], [-0.06, 0.16, -0.1], 0.02), tube([-0.06, 0.3, 0.1], [-0.06, 0.44, 0.1], 0.02),
    ])!;
  },
};
/** The geometry that all parts of one shape share. */
export const shapeOf = (shape: Shape) => makers[shape]();
