import { text } from "./locale.ts";
import type { NamedStreet } from "./streetNames";
import type { Point } from "./geo";
export type Plate = {
  code: string;
  text: string;
  arrow: number;
  id: number;
  order: number;
  /** Resident permit sector, from the borough's map. */
  sector?: number;
};
export type Pole = {
  id: number;
  x: number;
  z: number;
  normal: Point;
  signs: Plate[];
};
export type Route = {
  id: number;
  name: string;
  kind: string;
  length: number;
  separator: string;
  kinds: string[];
  points: Point[];
  displayPoints?: Point[];
  season: string;
};
export type Crossing = {
  id: number;
  kind: string;
  lines: [number, number, number, number, number][];
};
export type Streets = {
  poles: Pole[];
  routes: Route[];
  crossings: Crossing[];
  names: NamedStreet[];
  date: string;
};
const dividers = new Map([
  ["Clôture", "Fence"],
  ["Délinéateur", "Delineator posts"],
  ["Mail", "Median"],
  ["Non applicable", "Not applicable"],
  ["Marquage au sol", "Pavement markings"],
  ["Jersey", "Jersey barrier"],
  ["Surélévation", "Raised lane"],
  ["Stationnement", "Parked cars"],
]);

export function separator(name: string) {
  return text(name, dividers.get(name) ?? name);
}

export function arrow(n: number) {
  return (
    ({ 0: "", 2: "←", 3: "→", 8: "↔" } as Record<number, string>)[n] ?? "?"
  );
}
export function nearestPole(poles: Pole[], x: number, z: number) {
  let distance = Infinity,
    closest: Pole | undefined;
  for (const p of poles) {
    const r = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (r < distance) {
      distance = r;
      closest = p;
    }
  }
  return closest;
}
export const bikeColors: Record<string, string> = {
  painted: "#00a7b9",
  shared: "#e7892e",
  velorue: "#e7892e",
  protected: "#008052",
  offroad: "#008052",
};
export function routeCenter(r: Route): Point {
  const pts = r.displayPoints ?? r.points;
  const lengths = pts
    .slice(1)
    .map(([x, z], i) => Math.hypot(x - pts[i][0], z - pts[i][1]));
  let left = lengths.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lengths.length; i++) {
    const t = left / lengths[i];
    if (t <= 1)
      return [
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t,
      ];
    left -= lengths[i];
  }
  return pts[0];
}
export function pickRoute(
  tap: Point,
  routes: Route[],
  project: (p: Point) => Point | undefined,
) {
  let best = 12,
    match: { route: Route; x: number; z: number; name: string } | undefined;
  for (const route of routes) {
    const pts = route.displayPoints ?? route.points;
    for (let i = 1; i < pts.length; i++) {
      const a = project(pts[i - 1]),
        b = project(pts[i]);
      if (!a || !b) continue;
      const dx = b[0] - a[0],
        dz = b[1] - a[1];
      const t = Math.min(
        1,
        Math.max(
          0,
          ((tap[0] - a[0]) * dx + (tap[1] - a[1]) * dz) / (dx * dx + dz * dz),
        ),
      );
      const distance = Math.hypot(
        a[0] + t * dx - tap[0],
        a[1] + t * dz - tap[1],
      );
      if (distance < best) {
        best = distance;
        const [x, z] = routeCenter(route);
        match = { route, x, z, name: route.name };
      }
    }
  }
  return match;
}
