import * as T from "three";
import type { Drawing, Loose } from "./facades.ts";
import type { Point } from "./geo.ts";
import { sorted } from "./yardBars.ts";

type XYZ = [x: number, y: number, z: number];
type One = NonNullable<Drawing["loose"]>[number];
type Bar = [place: T.Matrix4, color: string, surface: number, bar?: string];

/** Nothing on the road reaches what begins higher than this above the foot of a front. */
const reach = 1.7;

/** Something that a blow can take off a front, where it stands in the world. */
export type Trim = {
  key: string;
  kind: Loose;
  a: Point;
  b: Point;
  /** The heights of its foot and its top. */
  foot: number;
  top: number;
  /** Its bars among all: the first, how many are bars, and how many after them are glass. */
  from: number;
  bars: number;
  panes: number;
};
/** The trims of a square, the place and the colour of each bar, and what the glass shows. */
export type Trims = {
  /** The middle of each front in this square, the way it faces and half its width, five numbers for each. */
  fronts: number[];
  list: Trim[];
  places: Float32Array;
  colors: Float32Array;
  surfaces: Float32Array;
};

const letters: Record<Loose, string> = { window: "w", door: "d", rail: "r", post: "p", hand: "h" };
/** A trim is known by its kind, its home and its number there. */
export const trimKey = ({ elements: e }: T.Matrix4, [kind, n]: readonly [Loose, number, ...unknown[]]) =>
  letters[kind] + n + "," + Math.round(e[12] * 10) + "," + Math.round(e[14] * 10);

/** The lowest and the highest point of a trim, from the foot of its home. */
function heights(d: Drawing, [, , b0, b1, r0, r1]: One) {
  let low = Infinity,
    high = -Infinity;
  for (let i = b0; i < b1; i++) {
    const [, y, , , h] = d.boxes[i];
    low = Math.min(low, y - h / 2);
    high = Math.max(high, y + h / 2);
  }
  for (let i = r0; i < r1; i++)
    for (const [, y] of [d.rods[i][0], d.rods[i][1]]) {
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  return [low, high];
}
/** Whether a car can reach it. */
export function within(d: Drawing, one: One) {
  const [low, high] = heights(d, one);
  return low < reach && high > 0.15;
}

/** What can be taken off one front, with the bars that draw it from the thickest down. */
export function trimmed(d: Drawing, frame: T.Matrix4, objects: Bar[], walls: Bar[]) {
  const held = new Map<string, { trim: Omit<Trim, "from">; all: Bar[] }>();
  const groups = new Map<string, One[]>();
  for (const one of d.loose ?? []) {
    if (!within(d, one)) continue;
    const key = trimKey(frame, one);
    groups.set(key, [...(groups.get(key) ?? []), one]);
  }
  const p = new T.Vector3();
  for (const [key, ones] of groups) {
    const low: XYZ = [Infinity, Infinity, Infinity],
      high: XYZ = [-Infinity, -Infinity, -Infinity];
    const meet = (at: readonly number[]) => {
      for (let i = 0; i < 3; i++) {
        low[i] = Math.min(low[i], at[i]);
        high[i] = Math.max(high[i], at[i]);
      }
    };
    for (const [, , b0, b1, r0, r1] of ones) {
      for (const [x, y, z, w, h, , , , turn = 0] of d.boxes.slice(b0, b1)) {
        const [u, v] = [(Math.cos(turn) * w) / 2, (Math.sin(turn) * w) / 2];
        meet([x - u, y - h / 2, z + v]);
        meet([x + u, y + h / 2, z - v]);
      }
      for (const [a, b] of d.rods.slice(r0, r1)) {
        meet(a);
        meet(b);
      }
    }
    // Its longest line on the ground.
    const rod = ones.flatMap(([, , , , r0, r1]) => d.rods.slice(r0, r1)).sort((s, t) => long(t) - long(s))[0];
    const falls = rod && (rod[1][0] - rod[0][0]) * (rod[1][2] - rod[0][2]) < 0;
    const [a, b] = [
      [low[0], falls ? high[2] : low[2]],
      [high[0], falls ? low[2] : high[2]],
    ].map(([x, z]): Point => {
      p.set(x, 0, z).applyMatrix4(frame);
      return [p.x, p.z];
    });
    const base = frame.elements[13];
    held.set(key, { trim: { key, kind: ones[0][0], a, b, foot: base + low[1], top: base + high[1], bars: 0, panes: 0 }, all: [] });
  }
  for (const [list, of] of [[objects, "bars"], [walls, "panes"]] as const) {
    for (const { bar } of sorted(list)) {
      const one = bar[3] === undefined ? undefined : held.get(bar[3]);
      if (!one) continue;
      one.all.push(bar);
      one.trim[of]++;
    }
  }
  return [...held.values()].filter(({ all }) => all.length);
}
const long = ([a, b]: Drawing["rods"][number]) => Math.hypot(b[0] - a[0], b[2] - a[2]);

/** Puts the trims of many fronts side by side as plain numbers, ready to be handed over. */
export function trimsOf(all: ReturnType<typeof trimmed>, homes: readonly (readonly [Drawing, T.Matrix4, ...unknown[]])[]): Trims {
  const many = all.reduce((n, { all }) => n + all.length, 0),
    places = new Float32Array(many * 16),
    colors = new Float32Array(many * 3),
    surfaces = new Float32Array(many),
    paint = new T.Color();
  let from = 0;
  const list = all.map(({ trim, all }): Trim => {
    const one = { ...trim, from };
    for (const [place, color, surface] of all) {
      place.toArray(places, from * 16);
      paint.set(color).toArray(colors, from * 3);
      surfaces[from++] = surface;
    }
    return one;
  });
  const fronts = homes.flatMap(([d, { elements: e }]) => [e[12], e[14], e[8], e[10], Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) / 2]);
  return { fronts, list, places, colors, surfaces };
}
