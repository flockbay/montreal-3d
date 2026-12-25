/**
 * One closed skin around a car, for the levels seen from farther away.
 *
 * What stands outside is carved out of a block of small cubes by looking at the car from all
 * around. The border of what is left has no gaps between doors, nothing behind panels and no loose
 * pieces, so it stays whole with few triangles. Its points then move onto the real surface.
 */

import { isWheel } from "../street/app/villeray/carModels.ts";

/** Which of a list of numbers comes most often. The first wins a tie. */
function commonest(list) {
  let best = list[0],
    most = 0;
  for (const a of list) {
    let n = 0;
    for (const b of list) if (a === b) n++;
    if (n > most) [best, most] = [a, n];
  }
  return best;
}

/**
 * The right half of the skin (z above 0) of a car that looks the same on both sides.
 * Each view has the depth and the owner of each dot, as `pictured` in car_models.mjs makes them.
 */
export function skinOf({ kinds, index, normals }, views, [length, height, width], step, floor) {
  const cells = [Math.ceil(length / step) + 4, Math.ceil(height / step) + 3, Math.ceil(width / 2 / step) + 4];
  const [nx, ny, nz] = cells;
  // Two layers lie across the middle, where the skin stays open.
  const at = (i, j, k) => [(i - nx / 2) * step, (j - 1) * step, (k - 1.5) * step];
  const number = (i, j, k) => (k * ny + j) * nx + i;
  const dot = ({ u, v, up, way, dots, size }, x, y, z) => {
    const h = y - 0.8;
    const sx = Math.round(size / 2 + (x * u[0] + z * u[2]) * dots),
      sy = Math.round(size / 2 + (x * v[0] + h * v[1] + z * v[2]) * up * dots);
    return [sy * size + sx, x * way[0] + h * way[1] + z * way[2]];
  };
  const full = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k++)
    for (let j = 1; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const [x, y, z] = at(i, j, k);
        if (y < floor) continue;
        let clear = 0;
        for (const view of views) {
          const [o, deep] = dot(view, x, y, z);
          // A sheet without thickness still fills the cube it runs through.
          if (deep >= (view.depth[o] ?? -Infinity) + step * 0.55 && ++clear > 3) break;
        }
        // One or two views may look in through a pinhole.
        full[number(i, j, k)] = Number(clear < 4);
      }
  // Only what is joined to the air around the car is outside.
  const reached = new Uint8Array(full.length),
    next = [0];
  const steps = [number(1, 0, 0), number(0, 1, 0), number(0, 0, 1)];
  reached[0] = 1;
  while (next.length) {
    const n = next.pop(),
      place = [n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny)];
    steps.forEach((step, d) => {
      for (const way of [-1, 1]) {
        if (place[d] + way < 0 || place[d] + way >= cells[d]) continue;
        const beside = n + way * step;
        if (full[beside] || reached[beside]) continue;
        reached[beside] = 1;
        next.push(beside);
      }
    });
  }
  reached.forEach((yes, n) => (full[n] = 1 - yes));

  // A point for each cube of eight places of which some are full and some are not.
  const points = [],
    vertex = new Int32Array(full.length).fill(-1);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2]);
  const edges = corners.flatMap((a, m) =>
    corners.flatMap((b, n) => (n > m && a.filter((v, k) => v !== b[k]).length === 1 ? [[m, n]] : [])),
  );
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const own = corners.map(([a, b, c]) => full[number(i + a, j + b, k + c)]);
        const crossed = edges.filter(([m, n]) => own[m] !== own[n]);
        if (!crossed.length) continue;
        const middle = [0, 1, 2].map(
          (d) => crossed.reduce((sum, [m, n]) => sum + corners[m][d] + corners[n][d], 0) / crossed.length / 2,
        );
        vertex[number(i, j, k)] = points.length / 3;
        const point = at(i + middle[0], j + middle[1], k + middle[2]);
        if (k === 1) point[2] = Math.max(0, point[2]);
        if (k === 0) point[2] = 0;
        points.push(...point);
      }
  const quads = [];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const n = number(i, j, k);
        for (let d = 0; d < 3; d++) {
          if (full[n] === full[n + steps[d]]) continue;
          const [a, b] = [steps[(d + 1) % 3], steps[(d + 2) % 3]];
          const around = [n, n - a, n - a - b, n - b].map((c) => vertex[c]);
          if (around.some((v) => v < 0)) continue;
          quads.push(full[n] ? around : around.toReversed());
        }
      }

  const count = points.length / 3;
  const beside = Array.from({ length: count }, () => new Set());
  for (const quad of quads)
    quad.forEach((v, c) => beside[v].add(quad[(c + 1) % 4]).add(quad[(c + 3) % 4]));
  const facings = () => {
    const out = new Float32Array(count * 3);
    for (const [a, b, c, d] of quads) {
      const u = [0, 1, 2].map((n) => points[c * 3 + n] - points[a * 3 + n]),
        w = [0, 1, 2].map((n) => points[d * 3 + n] - points[b * 3 + n]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const v of [a, b, c, d]) for (let k = 0; k < 3; k++) out[v * 3 + k] += n[k];
    }
    for (let v = 0; v < count; v++) {
      // The other half goes on straight across the middle.
      if (points[v * 3 + 2] === 0) out[v * 3 + 2] = 0;
      const l = Math.hypot(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) out[v * 3 + k] /= l;
    }
    return out;
  };
  const eased = (share, which) => {
    const from = points.slice();
    for (let v = 0; v < count; v++) {
      if (which && !which[v]) continue;
      const near = [...beside[v]];
      for (let k = 0; k < 3; k++) {
        if (k === 2 && from[v * 3 + 2] === 0) continue;
        const mean = near.reduce((sum, n) => sum + from[n * 3 + k], 0) / near.length;
        points[v * 3 + k] += (mean - points[v * 3 + k]) * share;
      }
    }
  };
  eased(0.5);
  eased(0.5);
  const facing = facings();
  let owners = new Uint8Array(count);
  const adrift = new Uint8Array(count),
    source = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const [x, y, z] = points.slice(v * 3, v * 3 + 3),
      n = facing.subarray(v * 3, v * 3 + 3);
    // From the view that looks at it most squarely among those that see it.
    let best, straight = 0.2;
    for (const view of views) {
      const { way } = view;
      const square = way[0] * n[0] + way[1] * n[1] + way[2] * n[2];
      if (square <= straight) continue;
      const [o, deep] = dot(view, x, y, z);
      if (Math.abs(view.depth[o] - deep) < step * 1.6) [best, straight] = [{ view, o, off: view.depth[o] - deep }, square];
    }
    if (!best) {
      adrift[v] = 1;
      owners[v] = 255;
      continue;
    }
    const { view, o, off } = best;
    for (let k = 0; k < 3; k++) if (k < 2 || z) points[v * 3 + k] += view.way[k] * off;
    if (z) points[v * 3 + 2] = Math.max(0, points[v * 3 + 2]);
    const first = index[view.owner[o] * 3];
    owners[v] = kinds[first];
    source.set(normals.subarray(first * 3, first * 3 + 3), v * 3);
  }
  for (let k = 0; k < 4; k++) eased(1, adrift);
  eased(0.35);
  // Dots of one part within another are its gaps and its letters.
  for (let k = 0; k < 3; k++)
    owners = owners.map((own, v) => {
      const near = [own, ...beside[v]].map((n, i) => (i ? owners[n] : n)).filter((n) => n !== 255);
      return near.length ? commonest(near) : own;
    });
  return { points: Float32Array.from(points), normals: facings(), owners, quads };
}

/** The skin as a mesh: each part has vertices of its own along its border. */
export function meshOf({ points, normals, owners, quads }, as) {
  const at = new Map(),
    made = { points: [], normals: [], kinds: [], wheel: [], index: [] };
  for (const quad of quads) {
    // Nobody looks at it from below.
    if (quad.every((v) => points[v * 3 + 1] < 0.5 && normals[v * 3 + 1] < -0.6)) continue;
    const part = commonest(quad.map((v) => owners[v])),
      kind = as(part);
    const own = quad.map((v) => {
      const key = v * 256 + part;
      if (!at.has(key)) {
        at.set(key, made.kinds.length);
        made.kinds.push(kind);
        made.wheel.push(isWheel(part));
        for (let k = 0; k < 3; k++) {
          made.points.push(points[v * 3 + k]);
          made.normals.push(normals[v * 3 + k]);
        }
      }
      return at.get(key);
    });
    // Along the diagonal that bends less.
    const far = (m, n) => Math.hypot(...[0, 1, 2].map((k) => points[quad[m] * 3 + k] - points[quad[n] * 3 + k]));
    const cut = far(0, 2) < far(1, 3) ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
    for (const c of cut) made.index.push(own[c]);
  }
  return {
    points: Float32Array.from(made.points),
    normals: Float32Array.from(made.normals),
    kinds: Uint8Array.from(made.kinds),
    index: Uint32Array.from(made.index),
    /** Which vertices lie on a wheel. */
    wheel: made.wheel,
  };
}
