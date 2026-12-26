import { lifted } from "./apart.ts";

// Triangles whose planes lie closer than this share the depths of a picture.
const touching = 0.0006;
// An overlap smaller than this, in square metres, never fills a pixel.
const least = 2e-5;

type Face = { list: number[]; look: number; area: number; box: number[]; rank: number };

/** The area that two triangles of a plane share. Each is six numbers, counterclockwise. */
function shared(a: number[], b: number[]) {
  let poly = a;
  for (let e = 0; e < 6 && poly.length; e += 2) {
    const px = b[e],
      py = b[e + 1],
      dx = b[(e + 2) % 6] - px,
      dy = b[(e + 3) % 6] - py;
    const next: number[] = [];
    for (let i = 0; i < poly.length; i += 2) {
      const x = poly[i],
        y = poly[i + 1],
        u = poly[(i + 2) % poly.length],
        v = poly[(i + 3) % poly.length];
      const s = dx * (y - py) - dy * (x - px),
        t = dx * (v - py) - dy * (u - px);
      if (s >= 0) next.push(x, y);
      if (s > 0 !== t > 0 && s !== t) next.push(x + ((u - x) * s) / (s - t), y + ((v - y) * s) / (s - t));
    }
    poly = next;
  }
  let sum = 0;
  for (let i = 0; i < poly.length; i += 2)
    sum += poly[i] * poly[(i + 3) % poly.length] - poly[(i + 2) % poly.length] * poly[i + 1];
  return sum / 2;
}

/**
 * Brings faces apart that lie in one plane, look the same way and show something different, in a
 * shape made of loose triangles. The smaller of two comes out by a millimetre or two, so a trim
 * always shows on its wall. `look` tells what a triangle shows.
 */
export function unstack(position: Float32Array, many: number, look: (triangle: number) => number) {
  const planes = new Map<string, { t: number; at: number }[]>();
  const normals = new Float32Array(many * 3);
  for (let t = 0; t < many; t++) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = position.subarray(9 * t, 9 * t + 9);
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az,
      vx = cx - ax,
      vy = cy - ay,
      vz = cz - az;
    let x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    const long = Math.hypot(x, y, z);
    if (long < 1e-7) continue;
    normals.set([(x /= long), (y /= long), (z /= long)], 3 * t);
    const key = Math.round(x * 500) * 1e8 + Math.round(y * 500) * 1e4 + Math.round(z * 500) + "";
    const row = { t, at: x * ax + y * ay + z * az };
    const plane = planes.get(key);
    if (plane) plane.push(row);
    else planes.set(key, [row]);
  }
  for (const rows of planes.values()) {
    if (rows.length < 2) continue;
    rows.sort((a, b) => a.at - b.at);
    for (let from = 0; from < rows.length; ) {
      let to = from + 1;
      while (to < rows.length && rows[to].at - rows[to - 1].at < touching) to++;
      const together = rows.slice(from, to).map(({ t }) => t);
      from = to;
      if (together.some((t) => look(t) !== look(together[0]))) spread(together);
    }
  }

  function spread(together: number[]) {
    const n = normals.subarray(3 * together[0], 3 * together[0] + 3);
    // The two ways along the plane in which it is seen widest, turned so that faces stay counterclockwise.
    const drop = [0, 1, 2].reduce((a, b) => (Math.abs(n[b]) > Math.abs(n[a]) ? b : a));
    const [i, j] = n[drop] > 0 ? [(drop + 1) % 3, (drop + 2) % 3] : [(drop + 2) % 3, (drop + 1) % 3];
    const flat = new Map(together.map((t) => [t, [0, 1, 2].flatMap((k) => [position[9 * t + 3 * k + i], position[9 * t + 3 * k + j]])]));
    // Triangles that show the same and share a corner are one face.
    const parent = new Map(together.map((t) => [t, t]));
    const root = (t: number) => {
      while (parent.get(t) !== t) t = parent.get(t)!;
      return t;
    };
    const corners = new Map<string, number>();
    for (const t of together)
      for (let k = 0; k < 3; k++) {
        const key = look(t) + "/" + flat.get(t)!.slice(2 * k, 2 * k + 2).map((v) => Math.round(v * 2000));
        const other = corners.get(key);
        if (other === undefined) corners.set(key, t);
        else parent.set(root(t), root(other));
      }
    const faces = new Map<number, Face>();
    for (const t of together) {
      const [a, b, c, d, e, f] = flat.get(t)!,
        key = root(t);
      let face = faces.get(key);
      if (!face) faces.set(key, (face = { list: [], look: look(t), area: 0, box: [Infinity, Infinity, -Infinity, -Infinity], rank: 0 }));
      face.list.push(t);
      face.area += ((c - a) * (f - b) - (e - a) * (d - b)) / 2;
      face.box = [Math.min(face.box[0], a, c, e), Math.min(face.box[1], b, d, f), Math.max(face.box[2], a, c, e), Math.max(face.box[3], b, d, f)];
    }
    const order = [...faces.values()].sort((a, b) => b.area - a.area);
    const meet = (a: Face, b: Face) =>
      a.box[0] < b.box[2] &&
      b.box[0] < a.box[2] &&
      a.box[1] < b.box[3] &&
      b.box[1] < a.box[3] &&
      a.list.some((s) => b.list.some((t) => shared(flat.get(s)!, flat.get(t)!) > least));
    order.forEach((face, k) => {
      for (const under of order.slice(0, k))
        if (under.look !== face.look && under.rank >= face.rank && meet(face, under)) face.rank = under.rank + 1;
      if (face.rank)
        for (const t of face.list) for (let c = 0; c < 9; c++) position[9 * t + c] += n[c % 3] * lifted * face.rank;
    });
  }
}
