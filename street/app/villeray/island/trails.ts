import type { Point } from "../geo.ts";
import { lookoutHeight } from "./royal.ts";
import { Solids } from "../solids.ts";
import type { MountainPark } from "./mountainPark.ts";

/** Horizontal treads on sloping ground, and the concrete rim of Beaver Lake. */
export function trailFurniture({ steps, shore }: MountainPark, level: (x: number, z: number) => number) {
  const s = new Solids();
  const flights: { x: number; z: number; ux: number; uz: number; width: number; length: number; tops: number[] }[] = [];
  function run(points: Point[], span: number, spacing: number, wood: boolean, rail: boolean, bank: boolean) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], dx = points[i][0] - x, dz = points[i][1] - z;
      const length = Math.hypot(dx, dz);
      if (length < 0.01) continue;
      // The chalet includes the full staircase and landing in its mesh.
      if (!bank && lookoutHeight(x + dx / 2, z + dz / 2) !== undefined) continue;
      const count = Math.max(1, Math.round(length / spacing));
      const angle = Math.atan2(dx, dz), depth = length / count;
      const at = (u: number, t: number): [number, number, number] => {
        const a = x + dx * t + dz * u / length, b = z + dz * t - dx * u / length;
        return [a, level(a, b), b];
      };
      // The terrain grid misses narrow cuts. Keep the downhill stringer within reach of the ground.
      let width = span;
      if (!bank) {
        for (let k = 0; k <= count; k++) {
          const fall = Math.abs(at(-span / 2, k / count)[1] - at(span / 2, k / count)[1]);
          const rise = Math.abs(at(0, Math.min(count, k + 1) / count)[1] - at(0, k / count)[1]);
          const margin = 1.4 - rise;
          if (fall > margin) width = Math.min(width, Math.max(1, span * margin / fall));
        }
      }
      const tops: number[] = [];
      if (!bank) flights.push({ x, z, ux: dx / length, uz: dz / length, width, length, tops });
      for (let k = 0; k < count; k++) {
        if (bank) {
          const [a, y, b] = at(0, (k + 0.5) / count);
          s.box([a, y - 0.04, b], [width, 0.29, depth + 0.035], "#bcb6a9", 0, 0, angle);
          continue;
        }
        // The mountain can fall away faster across a switchback than along it.
        const edge = (u: number): [number, number, number][] => {
          const [a, y, b] = at(u, k / count), [c, h, d] = at(u, (k + 1) / count);
          const top = Math.max(y, h) + 0.075;
          return [[a, y - 0.1, b], [a, top, b], [c, top, d], [c, h - 0.1, d]];
        };
        const left = edge(-width / 2), right = edge(width / 2);
        const top = Math.max(left[1][1], right[1][1]);
        for (const end of [left, right]) end[1][1] = end[2][1] = top;
        tops.push(top);
        s.skin([left, right], wood ? (k % 3 ? "#977859" : "#886b50") : "#a5a09a");
        for (const side of [left, right])
          s.skin([[side[0], side[1]], [side[3], side[2]]], wood ? "#624d38" : "#887e72");
      }
      if (rail) {
        // Leave the turn between flights open.
        const start = i > 1 ? width / 2 : 0, end = length - (i < points.length - 1 ? width / 2 : 0);
        if (end <= start) continue;
        const bays = Math.ceil((end - start) / 1.9);
        for (const side of [-1, 1]) {
          const top: [number, number, number][] = [];
          for (let k = 0; k <= bays; k++) {
            const t = (start + (end - start) * k / bays) / length;
            const [a, y, b] = at(side * (width / 2 - 0.08), t);
            const h = tops[Math.min(count - 1, Math.floor(t * count))] + 0.95;
            s.box([a, (y + h) / 2, b], [0.085, h - y + 0.12, 0.085], wood ? "#635342" : "#393b39", 0, 0, angle);
            top.push([a, h, b]);
          }
          s.tube(top, 0.049, wood ? "#826748" : "#404340");
        }
      }
    }
  }
  for (const line of shore) run(line, 0.55, 1.6, false, false, true);
  for (const [width, spacing, timber, rail, line] of steps)
    run(line, width, Math.max(0.24, Math.min(0.56, spacing)), timber, rail, false);
  return Object.assign(s, {
    floor(x: number, z: number) {
      let y: number | undefined;
      for (const f of flights) {
        const a = x - f.x, b = z - f.z;
        if (Math.abs(a * f.uz - b * f.ux) > f.width / 2) continue;
        const t = (a * f.ux + b * f.uz) / f.length;
        if (t >= 0 && t < 1) y = Math.max(y ?? -Infinity, f.tops[Math.floor(t * f.tops.length)]);
      }
      return y;
    },
  });
}
