/**
 * Finds triangles that lie in one plane, look the same way and overlap, in the shapes a builder
 * makes. Whatever draws them, the chip cannot tell which is in front, and they flicker.
 */
import * as T from "three";

const near = 0.0006;
/** Triangles of a mesh in the world, each with what tells it from others. */
export function triangles(mesh, look = () => "") {
  const { index, attributes } = mesh.geometry,
    p = attributes.position,
    { start, count } = mesh.geometry.drawRange,
    all = index?.count ?? p.count,
    many = Math.min(all - start, count) / 3,
    out = [];
  mesh.updateMatrixWorld();
  const forms = mesh.isInstancedMesh ? mesh.count : 1,
    m = new T.Matrix4();
  for (let i = 0; i < forms; i++) {
    if (mesh.isInstancedMesh) mesh.getMatrixAt(i, m), m.premultiply(mesh.matrixWorld);
    else m.copy(mesh.matrixWorld);
    for (let t = 0; t < many; t++) {
      const at = [0, 1, 2].map((k) => {
        const v = index ? index.getX(start + 3 * t + k) : start + 3 * t + k;
        return new T.Vector3().fromBufferAttribute(p, v).applyMatrix4(m);
      });
      out.push({ at, look: look(i, t), who: i });
    }
  }
  return out;
}
/** The part of one triangle that lies within another, both as points of a plane. */
function shared(a, b) {
  let poly = a;
  const turn = Math.sign((b[1][0] - b[0][0]) * (b[2][1] - b[0][1]) - (b[1][1] - b[0][1]) * (b[2][0] - b[0][0]));
  for (let i = 0; i < 3 && poly.length; i++) {
    const [px, py] = b[i],
      [qx, qy] = b[(i + 1) % 3];
    const side = ([x, y]) => turn * ((qx - px) * (y - py) - (qy - py) * (x - px));
    const next = [];
    poly.forEach((c, k) => {
      const d = poly[(k + 1) % poly.length],
        s = side(c),
        t = side(d);
      if (s >= 0) next.push(c);
      if (s > 0 !== t > 0 && s !== t) {
        const f = s / (s - t);
        next.push([c[0] + (d[0] - c[0]) * f, c[1] + (d[1] - c[1]) * f]);
      }
    });
    poly = next;
  }
  let sum = 0;
  poly.forEach(([x, y], k) => {
    const [u, v] = poly[(k + 1) % poly.length];
    sum += x * v - u * y;
  });
  return Math.abs(sum) / 2;
}
/** Every pair that fights, with the area they share in square metres. `both` also takes faces seen from behind. */
export function fights(all, { least = 1e-4, both = false } = {}) {
  const planes = new Map(),
    found = [],
    origin = all[0]?.at[0].clone() ?? new T.Vector3();
  for (const one of all) {
    const [a, b, c] = one.at.map((p) => p.clone().sub(origin));
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.length() < 2e-6) continue;
    n.normalize();
    if (both && (n.y < -0.01 || (Math.abs(n.y) <= 0.01 && (n.x < -0.01 || (Math.abs(n.x) <= 0.01 && n.z < 0))))) n.negate();
    const d = n.dot(a),
      slot = Math.floor(d / 0.002),
      facing = [n.x, n.y, n.z].map((v) => Math.round(v * 40)).join();
    const drop = [0, 1, 2].sort((i, j) => Math.abs(n.getComponent(j)) - Math.abs(n.getComponent(i)))[0],
      flat = [a, b, c].map((p) => [0, 1, 2].filter((i) => i !== drop).map((i) => p.getComponent(i)));
    const xs = flat.map((p) => p[0]),
      ys = flat.map((p) => p[1]);
    const made = { one, n, a, flat, drop, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    for (let k = slot - 1; k <= slot + 1; k++)
      for (const other of planes.get(facing + "/" + k) ?? []) {
        if (other.one.look === one.look || other.drop !== drop || other.n.dot(n) < 0.99999) continue;
        const [x0, y0, x1, y1] = made.box,
          [u0, v0, u1, v1] = other.box;
        if (x0 >= u1 || u0 >= x1 || y0 >= v1 || v0 >= y1) continue;
        if (made.flat.some((_, i) => Math.abs(other.n.dot([a, b, c][i].clone().sub(other.a))) > near)) continue;
        const area = shared(flat, other.flat) / Math.abs(n.getComponent(drop));
        if (area > least) found.push({ a: other.one, b: one, area, normal: n.toArray(), at: one.at[0].toArray() });
      }
    const key = facing + "/" + slot,
      plane = planes.get(key);
    if (plane) plane.push(made);
    else planes.set(key, [made]);
  }
  return found;
}
