import type { Point } from "./geo";
export type Plate = {
  code: string;
  text: string;
  arrow: number;
  id: number;
  order: number;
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
  date: string;
};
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
export function label(text: string) {
  const rest = text.replace(/^\\?[PA]\s*/, "").trim();
  const rows: string[] = [];
  for (const part of rest.split(
    /\s+(?=1 AVRIL|EXCEPTE|LUN|MARDI|JEUDI|MERCR|VENDR|SAMEDI|DIMANCHE|SEPT\b|[0-9]+h)/,
  )) {
    let line = "";
    for (const word of part.split(/\s+/)) {
      if (line && line.length + word.length >= 17) {
        rows.push(line);
        line = "";
      }
      line += (line ? " " : "") + word;
    }
    if (line) rows.push(line);
  }
  return rows;
}
export function drawSign(c: CanvasRenderingContext2D, s: Plate) {
  const dark = "#181d22",
    red = "#ce2534",
    allow = s.text.startsWith("P"),
    stop = s.text.startsWith("\\A");
  const color = allow ? "#188353" : red;
  c.fillStyle = "#fffef9";
  c.fillRect(0, 0, 192, 288);
  c.strokeStyle = dark;
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(5, 5, 182, 278, 14);
  c.stroke();
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = dark;
  const lines = label(s.text);
  const radius = lines.length > 4 ? 34 : lines.length > 2 ? 45 : 56;
  const y = radius + 17;
  c.font = "bold " + Math.round(radius * 1.54) + "px Arial";
  c.fillText("P", 96, y + 4);
  c.strokeStyle = color;
  c.lineWidth = radius * 0.16;
  c.beginPath();
  c.arc(96, y, radius, 0, 2 * Math.PI);
  c.stroke();
  if (!allow) {
    const r = radius * 0.71;
    c.beginPath();
    c.moveTo(96 - r, y - r);
    c.lineTo(96 + r, y + r);
    if (stop) {
      c.moveTo(96 + r, y - r);
      c.lineTo(96 - r, y + r);
    }
    c.stroke();
  }
  const top = y + radius + 9,
    bottom = s.arrow ? 222 : 273;
  const gap = (bottom - top) / Math.max(1, lines.length);
  lines.forEach((line, i) => {
    const mid = top + (i + 0.5) * gap,
      permit = line === "EXCEPTE S3R";
    c.font = "bold " + Math.min(32, gap * 0.8) + "px Arial";
    if (permit) {
      c.fillStyle = red;
      c.fillRect(14, mid - gap * 0.44, 164, gap * 0.88);
    }
    c.fillStyle = permit ? "#ffffff" : dark;
    c.fillText(line, 96, mid + 1, 159);
  });
  if (s.arrow) {
    c.fillStyle = dark;
    c.fillRect(42, 245, 108, 9);
    for (const k of [-1, 1]) {
      if (s.arrow !== 8 && s.arrow !== (k < 0 ? 2 : 3)) continue;
      c.beginPath();
      c.moveTo(96 + k * 72, 249);
      c.lineTo(96 + k * 36, 229);
      c.lineTo(96 + k * 36, 269);
      c.fill();
    }
  }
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
