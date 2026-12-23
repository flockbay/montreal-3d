import { Color, SRGBColorSpace } from "three";
import type { Drawing } from "./facades";

type XYZ = [number, number, number];
// A leafy or stony lump: place before the front, width, height, colour and shape.
export type Clump = {
  at: XYZ;
  w: number;
  h: number;
  color: string;
  shape: "leaf" | "bloom" | "blade" | "soil" | "box";
  turn: number;
};
const green = "#55703a";
const greens = [green, "#4c6b35", "#637c45", "#476338", "#6d8244"];

/** Bare twigs and dry leaves in a winter photo say nothing about the colour in summer. */
export function inLeaf(color: string, place: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  // From orange to olive brown. Red leaves and pale stems keep their own colour.
  const dry = r >= g && g >= b && (g - b) * 6 >= r - b;
  return dry ? greens[Math.abs(Math.round(place * 7)) % greens.length] : color;
}

/** Leaves are duller than a photo in the sun shows them: golden spirea is olive, ninebark dark wine red. */
export function muted(color: string) {
  const c = new Color(color),
    { h, s, l } = c.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
  const green = h > 0.12 && h < 0.5;
  const most = green ? (h < 0.2 ? [0.29, 0.3] : [0.34, 0.34]) : [0.28, 0.23];
  if (s <= most[0] && l <= most[1]) return color;
  // Pink and purple turn to the red of wine.
  const hue = h >= 0.5 ? 0.98 : h;
  c.setHSL(hue, Math.min(s, most[0]), Math.min(l, most[1]), SRGBColorSpace);
  return "#" + c.getHexString();
}

// Steps, stairs and paths that no plant should grow through.
function obstacles(d: Drawing) {
  const spots: [number, number, number, number][] = [];
  const paths = new Set([d.path ?? -1, ...(d.paths ?? [])]);
  d.boxes.forEach(([x, y, z, w, h, depth], i) => {
    if (paths.has(i)) spots.push([x - w / 2, x + w / 2, 0, 14]);
    else if (y - h / 2 < 0.6 && depth > 0.12 && w > 0.3 && z + depth / 2 > 0.35)
      spots.push([x - w / 2, x + w / 2, z - depth / 2, z + depth / 2]);
  });
  for (let i = 1; i < d.flight.length; i++) {
    const corners = [...d.flight[i - 1], ...d.flight[i]];
    if (corners[0][1] > 2) continue;
    const xs = corners.map((p) => p[0]),
      zs = corners.map((p) => p[2]);
    spots.push([
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...zs),
      Math.max(...zs),
    ]);
  }
  // A way stays open from every door at ground level to the sidewalk.
  for (const [kind, , , , , u, middle, , w, h] of d.parts ?? [])
    if (kind === "door" && +middle - +h / 2 < 1.2)
      spots.push([
        +u - Math.max(0.5, +w / 2),
        +u + Math.max(0.5, +w / 2),
        0,
        14,
      ]);
  return spots;
}

// Spread the plants a photo showed over the yard, between the wall and the sidewalk.
export function arrange(
  d: Drawing,
  contact: (u: number) => number,
  ground: (u: number, v: number) => number,
): Clump[] {
  const result: Clump[] = [];
  const blocked = obstacles(d);
  let state = 17 + d.name.length * 131 + Math.round(Math.abs(d.a[0]) * 10);
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const free = (u: number, v: number, room: number) =>
    !blocked.some(
      ([l, r, near, far]) =>
        u > l - room && u < r + room && v > near - room && v < far + room,
    );
  for (const [kind, x, w, h, seen, depth] of d.plants ?? []) {
    if (["lawn", "gravel", "paving"].includes(kind)) continue;
    const color = ["planter", "flowers"].includes(kind)
      ? seen
      : inLeaf(seen, x);
    // A plant nearer the camera than the wall looks taller than it is.
    const height = Math.min(
      { tall_shrub: 1.7, conifer: 3.2, shrub: 1.1, grasses: 1.4 }[kind] ?? 0.7,
      h * (depth === "wall" ? 0.9 : 0.7),
    );
    const step =
      kind === "conifer"
        ? 0.9
        : kind === "tall_shrub" || kind === "shrub"
          ? 0.55
          : 0.32;
    const rows = kind === "conifer" || kind === "planter" ? 1 : 2;
    const count = Math.min(14, Math.max(1, Math.round(w / step)));
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < count; i++) {
        const u = x + w * ((i + 0.5 + (random() - 0.5) * 0.5) / count - 0.5);
        const end = contact(u);
        if (!(end > 0.9 && end < 14)) continue;
        const room = end - 0.35;
        const middle =
          depth === "wall"
            ? 0.55
            : depth === "sidewalk"
              ? room - 0.2
              : room * 0.55;
        const v = Math.min(
          room,
          Math.max(0.4, middle + (row - (rows - 1) / 2) * step),
        );
        if (!free(u, v, 0.18)) continue;
        const y = ground(u, v);
        const tall = Math.max(
          0.12,
          height * (0.8 + 0.35 * random()) * (row ? 0.85 : 1),
        );
        const turn = random() * 6.3;
        const add = (
          shape: Clump["shape"],
          wide: number,
          high: number,
          tint: string,
          up = 0,
          du = 0,
          dv = 0,
        ) =>
          result.push({
            at: [u + du, y + up, v + dv],
            w: wide,
            h: high,
            color: tint,
            shape,
            turn,
          });
        if (kind === "planter") {
          add("box", 0.42, 0.36, color);
          add("leaf", 0.26, 0.4, green, 0.3);
          for (let k = 0; k < 6; k++)
            add(
              "bloom",
              0.05,
              0.05,
              ["#d9577b", "#f2d16b", "#efe9f5"][k % 3],
              0.5 + 0.15 * random(),
              (random() - 0.5) * 0.4,
              (random() - 0.5) * 0.4,
            );
          continue;
        }
        add("soil", 0.3, 0.03, "#4a382a");
        if (kind === "grasses") {
          for (let k = 0; k < 16; k++)
            add(
              "blade",
              0.013,
              tall * (0.7 + 0.4 * random()),
              color,
              0,
              (random() - 0.5) * 0.3,
              (random() - 0.5) * 0.3,
            );
        } else if (kind === "flowers") {
          const leaf = Math.min(0.5, tall * 0.8);
          add("leaf", 0.24, leaf, green);
          for (let k = 0; k < 9; k++)
            add(
              "bloom",
              0.045,
              0.045,
              color,
              leaf * (0.75 + 0.35 * random()),
              (random() - 0.5) * 0.42,
              (random() - 0.5) * 0.42,
            );
        } else
          add(
            "leaf",
            kind === "ground_cover"
              ? 0.3
              : Math.max(0.38, tall * (kind === "conifer" ? 0.28 : 0.4)),
            tall,
            muted(color),
          );
      }
  }
  return result;
}
