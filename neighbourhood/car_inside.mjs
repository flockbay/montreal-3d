/** Metres kept between a lining and the body around it. */
const room = 0.025;

/**
 * Seats and linings that came from another car, drawn in where they would stand out through the body.
 * Both are lists of places; `index` names the corners of the triangles of the body, and `clear` says
 * which corners are of glass. A lining over the windscreen slides back to where the roof begins.
 */
export function tucked(points, { points: body, index }, clear = () => false) {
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
  /** How far on its way from the middle of the cabin to this place the body ends, as a share of it. What lies closer is within it. */
  function met(x, [low, wide], [dy, dz]) {
    let last = 0,
      glass = false;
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
      if (far > 0.05 && along >= 0 && along <= 1 && far > last) {
        last = far;
        glass = clear(index[t]);
      }
    }
    return { last, glass };
  }
  for (let i = 0; i < out.length; i += 3) {
    const [x, y, z] = out.subarray(i, i + 3);
    // Below the windows, a car has walls of its own inside its doors.
    if (y < 0.75) continue;
    // Seen from the middle of the cabin, in the same slice of the car.
    const from = [Math.min(0.95, y), z * 0.25];
    const way = [y - from[0], z - from[1]],
      long = Math.hypot(...way);
    if (long < 0.05) continue;
    let at = x,
      { last, glass } = met(x, from, way);
    // One that meets nothing is ahead of the cabin or behind it.
    const over = () => last > 0 && last - room / long < 1;
    if (!over()) continue;
    for (let back = 0.03; back < 0.9 && x > 0 && y > 1.05 && over() && glass; back += 0.03) {
      at = x - back;
      ({ last, glass } = met(at, from, way));
    }
    if (glass && at !== x) ({ last } = met((at = x), from, way));
    out[i] = at;
    if (!over()) continue;
    const share = Math.max(0, last - room / long);
    out[i + 1] = from[0] + way[0] * share;
    out[i + 2] = from[1] + way[1] * share;
  }
  return out;
}
