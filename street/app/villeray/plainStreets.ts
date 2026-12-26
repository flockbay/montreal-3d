import * as T from "three";
import type { Point } from "./geo.ts";

type Steps = number[];
/** Outlines and lines as a first point and the steps from each to the next, in decimetres. */
export type StreetRecord = { walks: Steps[][]; roads: Steps[][]; lines: Steps[] };

/** The points that a list of steps in decimetres leads to, in metres. */
export function followed(steps: Steps) {
  const points: Point[] = [];
  let x = 0,
    z = 0;
  for (let i = 0; i < steps.length; i += 2)
    points.push([(x += steps[i]) / 10, (z += steps[i + 1]) / 10]);
  return points;
}

/** The sidewalks and roadways of the streets that start within `reach` of the middle. */
export function plainStreets({ walks, roads, lines }: StreetRecord, reach: Point) {
  const close = ([x, z]: Steps) => Math.abs(x) < reach[0] * 10 && Math.abs(z) < reach[1] * 10;
  const outlines = (list: Steps[][]) =>
    list.filter((rings) => close(rings[0])).map((rings) => rings.map(followed));
  return {
    walks: outlines(walks),
    roads: outlines(roads),
    lines: lines.filter(close).map(followed),
  };
}

// Metres across a centre line, and between two places where it meets the ground.
const width = 0.14,
  step = 8;
/** Yellow lines along the middle of the streets, on the ground. */
export function centreLines(lines: Point[][], ground: (x: number, z: number) => number) {
  const position: number[] = [],
    index: number[] = [];
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const side = [((a[1] - b[1]) / long) * width / 2, ((b[0] - a[0]) / long) * width / 2];
      const n = Math.ceil(long / step);
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n,
          z = a[1] + ((b[1] - a[1]) * k) / n,
          first = position.length / 3;
        for (const s of [-1, 1])
          position.push(x + s * side[0], ground(x, z) + 0.012, z + s * side[1]);
        if (k) index.push(first - 2, first - 1, first, first - 1, first + 1, first);
      }
    }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  const up = new Int8Array((position.length / 3) * 4);
  for (let i = 1; i < up.length; i += 4) up[i] = 127;
  shape.setAttribute("normal", new T.BufferAttribute(up, 4, true));
  shape.setIndex(index);
  return shape;
}
/** Paint that lies on the ground and thins out under snow. */
export function linePaint(snow: { value: number }) {
  const paint = new T.MeshLambertMaterial({
    color: new T.Color(0.5, 0.33, 0.06),
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.fragmentShader =
      "uniform float snow;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        "diffuseColor.a=.8*(1.-.85*snow);",
      );
  };
  return paint;
}
