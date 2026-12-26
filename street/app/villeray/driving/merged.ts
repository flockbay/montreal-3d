import * as T from "three";

/** One shape repeated at many places as a single one, each with its own colour. */
export function merged(all: readonly (readonly [T.BufferGeometry, readonly (readonly [T.Matrix4, T.Color])[]])[]) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [];
  const p = new T.Vector3(),
    turn = new T.Matrix3();
  for (const [shape, places] of all) {
    const { index, attributes } = shape,
      end = Math.min(index?.count ?? attributes.position.count, shape.drawRange.count);
    for (const [place, tint] of places) {
      turn.getNormalMatrix(place);
      for (let k = 0; k < end; k++) {
        const at = index ? index.getX(k) : k;
        position.push(...p.fromBufferAttribute(attributes.position, at).applyMatrix4(place));
        normal.push(...p.fromBufferAttribute(attributes.normal, at).applyMatrix3(turn).normalize());
        color.push(tint.r, tint.g, tint.b);
      }
    }
  }
  if (!position.length) return;
  const g = new T.BufferGeometry();
  for (const [name, list] of Object.entries({ position, normal, color }))
    g.setAttribute(name, new T.Float32BufferAttribute(list, 3));
  return g;
}
