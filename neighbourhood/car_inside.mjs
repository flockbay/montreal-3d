/** Metres kept between a lining and the body around it. */
const room = 0.025;

/**
 * Seats and linings that came from another car, drawn in where they would stand out through the body.
 * Both are lists of places; `index` names the corners of the triangles of the body.
 */
export function tucked(points, { points: body, index }) {
  const out = Float32Array.from(points);
  // The body in slices of a tenth of a metre, so that each place asks only a few of its triangles.
  const slices = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const xs = [0, 1, 2].map((k) => body[index[t + k] * 3]);
    for (let s = Math.floor(Math.min(...xs) * 10); s <= Math.floor(Math.max(...xs) * 10); s++) {
      if (!slices.has(s)) slices.set(s, []);
      slices.get(s).push(t);
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const [x, y, z] = out.subarray(i, i + 3);
    // Below the windows, a car has walls of its own inside its doors.
    if (y < 0.75) continue;
    // Seen from the middle of the cabin, in the same slice of the car.
    const [low, wide] = [Math.min(0.95, y), z * 0.25];
    const [dy, dz] = [y - low, z - wide],
      long = Math.hypot(dy, dz);
    if (long < 0.05) continue;
    let first = Infinity;
    for (const t of slices.get(Math.floor(x * 10)) ?? []) {
      const [a, b, c] = [0, 1, 2].map((k) => body.subarray(index[t + k] * 3, index[t + k] * 3 + 3));
      // Where the triangle crosses this slice, as a line, and where that line crosses the look.
      const ends = [[a, b], [b, c], [c, a]].flatMap(([p, q]) =>
        p[0] < x === q[0] < x ? [] : [[1, 2].map((k) => p[k] + ((q[k] - p[k]) * (x - p[0])) / (q[0] - p[0]))],
      );
      if (ends.length !== 2) continue;
      const [[py, pz], [qy, qz]] = ends,
        [ey, ez] = [qy - py, qz - pz];
      const cross = dy * ez - dz * ey;
      if (Math.abs(cross) < 1e-9) continue;
      const far = ((py - low) * ez - (pz - wide) * ey) / cross,
        along = ((py - low) * dz - (pz - wide) * dy) / cross;
      if (far > 0.05 && along >= 0 && along <= 1) first = Math.min(first, far);
    }
    const share = first - room / long;
    if (share >= 1 || first === Infinity) continue;
    out[i + 1] = low + dy * Math.max(0, share);
    out[i + 2] = wide + dz * Math.max(0, share);
  }
  return out;
}
