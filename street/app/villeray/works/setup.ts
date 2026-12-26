import { axisPoint, lengthOf } from "../axes.ts";
import type { Point } from "../geo.ts";
import { after, along, before, double, flow, leftOver, offOf, shuts, single, type Site } from "./places.ts";

/** Things that a car sends flying. */
export type LightWork = "cones" | "drums" | "barricades" | "boards";
/** Things that stop a car, with half of their length and half of their width in metres. */
export const heavy = {
  digger: [1.95, 0.85],
  dumper: [3.7, 1.22],
  sucker: [3.9, 1.22],
  roller: [1.35, 0.7],
  drill: [1.3, 0.75],
  skip: [2.9, 1.15],
  arrows: [1.1, 0.75],
  reel: [0.45, 0.6],
  bricks: [0.6, 0.5],
  tower: [1.0, 0.45],
  pipes: [1.6, 0.4],
  fence: [1.2, 0.03],
} as const;
export type Heavy = keyof typeof heavy;
/** Things that lie flat or that nobody minds. */
export type Flat = "pits" | "manholes" | "asphalt" | "concrete" | "plates" | "spoil" | "barrows";
export type Kind = LightWork | Heavy | Flat;
/** What a board says. */
export type Board = "works" | "worker" | "closed" | "detour" | "passLeft" | "passRight" | "walkClosed";

/** Something that stands there: its place, heading, and whether it is on the sidewalk. */
export type Thing = {
  kind: Kind;
  x: number;
  z: number;
  heading: number;
  raised: boolean;
  /** Metres long, wide and deep or high, where one shape comes in many sizes. */
  size?: [number, number, number];
  board?: Board;
  /** How far a machine has turned its cab and arm on its tracks. */
  slew?: number;
};
/** A pickup or a van of the crew, which is one of the parked cars. */
export type Parked = { model: "pickup" | "van"; x: number; z: number; heading: number };
export type Job = "dig" | "rake" | "watch" | "talk" | "paddle";
export type Worker = { job: Job; x: number; z: number; heading: number; raised: boolean };
export type Worksite = {
  site: Site;
  things: Thing[];
  cars: Parked[];
  crew: Worker[];
  /** The middle, for whoever comes near or looks at it. */
  x: number;
  z: number;
  reach: number;
};

const chance = (id: string) => {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
};


/** Where a place lies in a site: metres along the axis, and from the kerb on its side into the street. */
export function inSite(s: Site, x: number, z: number) {
  const { s: at, off } = along(s.points, [x, z]);
  return { at, fromKerb: (s.side > 0 ? s.right : s.left) - s.side * off };
}

/** Whether a place lies within so many metres of the part of the roadway that is taken. */
export function onSite(s: Site, x: number, z: number, room: number) {
  if (!s.outer) return false;
  const { at, fromKerb: d } = inSite(s, x, z);
  const [up, down] = flow(s) > 0 ? [before, after] : [after, before];
  if (at < s.from - up - room || at > s.to + down + room) return false;
  if (d > s.outer + room || d < s.inner - room) return false;
  // The cones before and after lead slowly out into the street and back.
  const past = at < s.from ? (s.from - at) / up : at > s.to ? (at - s.to) / down : 0;
  return d < s.outer - Math.max(0, past) * (s.outer - s.inner) + room;
}
/** Whether a parked car would stand in the works, or where the traffic gets past them. */
export function clears(s: Site, x: number, z: number) {
  if (!s.outer) return false;
  const { at, fromKerb: d } = inSite(s, x, z);
  if (at < s.from - before - 3.5 || at > s.to + before + 3.5) return false;
  const wide = s.right + s.left;
  if (d < -0.5 || d > wide + 0.5) return false;
  if (d > s.inner - 1.2 && d < s.outer + 1.2) return true;
  const free = leftOver(s);
  const needs = s.oneway || shuts(s, s.side) ? single : double;
  return !s.closed && free - 2.4 < needs && d > s.outer;
}
/** How far the works reach over the sidewalk of a side, from its kerb. */
export function overWalk(s: Site, side: 1 | -1) {
  const how = side === s.side ? s.walk : s.far;
  return how === "closed" ? 9 : how === "narrowed" ? 1.15 : 0;
}

/** Sets up a site by the kind of work, the room it has and what it closes. */
export function layout(s: Site, axes: readonly (readonly [Point[], ...unknown[]])[]): Worksite {
  const luck = chance(s.id);
  const things: Thing[] = [],
    cars: Parked[] = [],
    crew: Worker[] = [];
  const long = s.to - s.from,
    way = flow(s);
  // The kerb is to the right of the traffic beside the works, or to its left.
  const kerbward = s.side * way > 0 ? -Math.PI / 2 : Math.PI / 2;
  /** A place so many metres into the site, the way the traffic goes, and so many from the kerb. */
  const spot = (u: number, d: number): Point => axisPoint(s.points, way > 0 ? s.from + u : s.to - u, offOf(s, d));
  const ahead = (u: number) => {
    const [a, b] = [spot(u - 0.5, 0), spot(u + 0.5, 0)];
    return Math.atan2(a[1] - b[1], b[0] - a[0]);
  };
  const add = (kind: Kind, u: number, d: number, turn = 0, more: Partial<Thing> = {}) => {
    const [x, z] = spot(u, d);
    things.push({ kind, x, z, heading: ahead(u) + turn, raised: d < 0, ...more });
  };
  const board = (says: Board, u: number, d: number, turn = 0) => add("boards", u, d, Math.PI + turn, { board: says });
  const work = (job: Job, u: number, d: number, turn = 0) => {
    const [x, z] = spot(u, d);
    crew.push({ job, x, z, heading: ahead(u) + turn, raised: d < 0 });
  };
  const park = (model: Parked["model"], u: number, d: number) => {
    const [x, z] = spot(u, d);
    cars.push({ model, x, z, heading: ahead(u) });
  };
  const { inner, outer } = s,
    wide = outer - inner,
    middle = (inner + outer) / 2;
  const main = s.right + s.left > 12.5;

  // ---- What keeps people out ----
  if (outer) {
    const guard: Kind = main || wide > 6 ? "drums" : "cones";
    const edge = outer - 0.22;
    if (!s.closed) {
      const steps = Math.max(4, Math.round(wide * 1.3));
      for (let i = 0; i < steps; i++)
        add(guard, -before + (before * (i + 0.5)) / steps, inner + 0.3 + (edge - inner - 0.3) * ((i + 0.5) / steps));
      board("works", -before - 14, -0.45);
      board(kerbward < 0 ? "passLeft" : "passRight", -1.2, middle);
      if (main && wide > 4) add("arrows", -3.4, middle + 0.2);
    }
    const n = Math.max(3, Math.round(long / 2.7));
    for (let i = 0; i <= n; i++) add("cones", (long * i) / n, edge, luck() * 6);
    if (inner) for (let i = 0; i <= n; i += 2) add("cones", (long * i) / n, inner + 0.2, luck() * 6);
    for (let i = 1; i < 4; i++) add("cones", long + (after * i) / 4, edge + (inner + 0.3 - edge) * (i / 4), luck() * 6);
  }
  for (const block of s.blocks) {
    const [points, right, left, a, b] = axes[block] as [Point[], number, number, number | undefined, number | undefined];
    const whole = lengthOf(points);
    for (const end of [0, 1] as const) {
      const at = end ? Math.min(whole - 1, (b ?? whole - 13) + 1) : Math.max(1, (a ?? 13) - 1);
      const [p, q] = [axisPoint(points, at - 0.4, 0), axisPoint(points, at + 0.4, 0)];
      // They face whoever would come in.
      const heading = Math.atan2(p[1] - q[1], q[0] - p[0]) + (end ? 0 : Math.PI);
      const count = Math.max(2, Math.floor((right + left - 0.6) / 2.6));
      for (let i = 0; i < count; i++) {
        const off = -left + ((right + left) * (i + 0.5)) / count;
        const [x, z] = axisPoint(points, at, off);
        things.push({ kind: "barricades", x, z, heading: heading + (luck() - 0.5) * 0.16, raised: false });
      }
      for (const [says, off] of [
        ["closed", right * 0.45],
        ["detour", -left * 0.5],
      ] as const) {
        const [x, z] = axisPoint(points, at + (end ? 1.1 : -1.1), off);
        things.push({ kind: "boards", x, z, heading, raised: false, board: says });
      }
    }
  }
  // The sidewalks that are closed or made narrow, on both sides of the street.
  const over = s.right + s.left;
  for (const [how, own] of [
    [s.walk, true],
    [s.far, false],
  ] as const) {
    if (!how) continue;
    const d = (v: number) => (own ? -v : over + v);
    const raised = { raised: true };
    if (how === "closed") {
      for (const [u, turn] of [
        [-1.5, Math.PI],
        [long + 1.5, 0],
      ]) {
        add("barricades", u, d(1.25), turn, raised);
        add("boards", u + (turn ? -0.9 : 0.9), d(0.75), turn, { ...raised, board: "walkClosed" });
      }
    }
    if (!own || !outer) {
      const n = Math.floor(long / 2.45);
      const inset = how === "closed" ? 0.25 : 1.05;
      for (let i = 0; i < n; i++) add("fence", (long * (i + 0.5)) / n, d(inset), 0, raised);
    }
  }

  // ---- The work ----
  const deep = Math.min(wide, 5.2);
  const pit = (u: number, d: number, l: number, w: number, h: number) => add("pits", u, d, 0, { size: [l, w, h] });
  const spoil = (u: number, d: number, r: number) => add("spoil", u, d, luck() * 6, { size: [r, r, r * 0.62] });
  /** A hole with its machine, its earth and its people, one behind the other or side by side. */
  function dig(l: number, truck: boolean) {
    const w = Math.min(1.9, Math.max(1.15, deep * 0.4)),
      line = inner + 0.45 + w / 2;
    const from = truck ? 9.6 : 3.4;
    if (truck) add("dumper", 4.1, inner + 1.4);
    if (deep > 4) {
      pit(from + 1 + l / 2, line, l, w, 1.9);
      add("digger", from + 1.5 + l * 0.55, line + w / 2 + 1.15, 0, { slew: kerbward });
      spoil(from + 0.2, line + w / 2 + 1.1, 1);
      work("dig", from + 0.3, Math.min(outer - 0.6, line + w / 2 + 2.2), kerbward);
    } else {
      spoil(from - 0.2, inner + 1.15, 0.95);
      pit(from + 1.6 + l / 2, line, l, w, 1.7);
      add("digger", from + 1.6 + l + 2.6, inner + 1.25, Math.PI);
      work("dig", from + 0.9, inner + 1.95, 0.5);
    }
    const end = from + (deep > 4 ? 1 : 6) + l;
    if (long - end > 4) add("pipes", long - 2.2, inner + 0.75);
    if (long - end > 7) add("plates", long - 5.6, inner + 1.1);
    work("talk", from + 1.2 + l * 0.85, s.walk ? -0.6 : outer - 0.55, kerbward + Math.PI * Number(Boolean(s.walk)));
    work("watch", from + 0.6 + l * 0.6, s.walk ? -0.7 : outer - 0.5, kerbward + Math.PI * Number(Boolean(s.walk)));
  }
  const kerbside = inner + 1.25;
  switch (outer ? s.trade : "") {
    case "sewer":
      dig(s.trade === "sewer" && long > 26 ? 7 : 4.5, long > 24);
      break;
    case "excavation":
      dig(3.6, false);
      break;
    case "gas":
    case "cable":
      park("van", 2.9, kerbside);
      spoil(7.1, kerbside, 0.7);
      pit(9.9, kerbside - 0.2, 2.8, 1.2, 1.3);
      if (s.trade === "cable") add("reel", long - 1.6, kerbside);
      else add("pipes", long - 1.8, inner + 0.75);
      work("dig", 7.9, inner + 2.05, 0);
      work("watch", 12, kerbside, Math.PI);
      break;
    case "paving": {
      add("asphalt", long / 2 + 4, middle, 0, { size: [long - 9, Math.max(1.8, wide - 0.9), 1] });
      add("dumper", 4.1, inner + 1.36);
      add("roller", long * 0.72, middle);
      work("rake", long * 0.36, inner + 0.9, 0.2);
      work("rake", long * 0.42, outer - 0.8, 0.5);
      work("talk", long * 0.86, inner + 0.7, Math.PI);
      break;
    }
    case "sidewalk":
      park("pickup", 3.2, kerbside);
      add("concrete", long * 0.6, -0.95, 0, { size: [long * 0.6, 1.55, 1], raised: true });
      spoil(8.4, kerbside, 0.8);
      add("barrows", 11, kerbside, 0.6);
      work("rake", long * 0.55, 0.6, kerbward);
      work("dig", 9.6, kerbside + 0.6, Math.PI);
      break;
    case "inspection":
      add("sucker", 4.6, inner + 1.32);
      add("manholes", 10.6, kerbside);
      work("watch", 11.6, kerbside, Math.PI);
      work("talk", 10.4, outer - 0.45, kerbward);
      break;
    case "drilling":
      park("pickup", 3.1, kerbside);
      add("drill", 8.7, kerbside);
      work("watch", 10.8, kerbside + 0.3, Math.PI);
      work("talk", 8.6, outer - 0.4, kerbward);
      break;
    case "roof":
    case "building":
      add("skip", 3.6, inner + 1.28);
      if (long > 14) park("pickup", 10.6, kerbside);
      add("bricks", long - 1.4, kerbside);
      work("talk", 7.4, kerbside, Math.PI);
      break;
    case "moving":
      park("van", 3.4, kerbside);
      break;
    case "other":
      park("pickup", 3.2, kerbside);
      work("watch", 7.2, kerbside, 0);
      work("talk", 8.6, kerbside + 0.2, Math.PI);
  }
  if (!outer && s.walk) {
    // Only the sidewalk is taken: a strip along it, behind a fence.
    const d = s.walk === "closed" ? -1.25 : -0.52;
    if (s.trade === "excavation") {
      pit(long * 0.35, d, 3.2, 0.85, 1.2);
      spoil(long * 0.35 + 3, d, 0.6);
      work("dig", long * 0.35 + 4, d, Math.PI);
    } else {
      add("bricks", 1.4, d, 0, { raised: true });
      if (s.walk === "closed") add("tower", long * 0.55, d - 0.2, 0, { raised: true });
      add("bricks", long - 1.8, d, 0.1, { raised: true });
      work("talk", 3.4, d, 0);
    }
  }
  // Someone turns the traffic to the one way that is left.
  if (outer && !s.closed && !s.oneway && shuts(s, s.side)) work("paddle", -2.6, outer - 0.5, Math.PI);

  const [x, z] = spot(long / 2, middle);
  return { site: s, things, cars, crew, x, z, reach: long / 2 + before };
}

/** Half the length and half the width of what a car sends flying, with some air around it. */
const light = { cones: [0.25, 0.25], drums: [0.32, 0.32], barricades: [0.3, 0.68], boards: [0.3, 0.5] } as const;
/** The same works with nothing in a post, a tree or a hydrant: each thing moves a little along its row, or stays away. */
export function aroundPosts(works: Worksite, posts: readonly (readonly [x: number, z: number, radius: number])[]): Worksite {
  const near = posts.filter(([x, z]) => Math.hypot(x - works.x, z - works.z) < works.reach + 8);
  if (!near.length) return works;
  const things = works.things.flatMap((thing): Thing[] => {
    const { kind, x, z, heading } = thing;
    const [long, wide] = kind in heavy ? heavy[kind as Heavy] : kind in light ? light[kind as LightWork] : [0, 0];
    if (!long) return [thing];
    const c = Math.cos(heading),
      s = Math.sin(heading);
    const free = (u: number, v: number) =>
      near.every(([a, b, radius]) => {
        const ahead = Math.max(0, Math.abs((a - u) * c - (b - v) * s) - long),
          aside = Math.max(0, Math.abs((a - u) * s + (b - v) * c) - wide);
        return Math.hypot(ahead, aside) >= radius;
      });
    for (const by of [0, 0.5, -0.5, 1, -1]) {
      const [u, v] = [x + s * by, z + c * by];
      if (free(u, v)) return [by ? { ...thing, x: u, z: v } : thing];
    }
    return [];
  });
  return { ...works, things };
}

/** The sides of everything that stops a car, as straight walls, and what each belongs to. */
export function* wallsOf({ things }: Pick<Worksite, "things">): Generator<[number, number, number, number, Worksite["things"][number]]> {
  for (const thing of things) {
    const { kind, x, z, heading, size } = thing;
    const half = kind === "pits" ? [size![0] / 2, size![1] / 2] : (heavy as Record<string, readonly [number, number]>)[kind];
    if (!half) continue;
    const c = Math.cos(heading),
      s = Math.sin(heading);
    const at = (u: number, v: number): Point => [x + u * c + v * s, z - u * s + v * c];
    const [l, w] = half;
    const ring = kind === "fence" ? [at(-l, 0), at(l, 0)] : [at(-l, -w), at(l, -w), at(l, w), at(-l, w)];
    for (let i = 0; i < (ring.length > 2 ? ring.length : 1); i++) {
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
      yield [a[0], a[1], b[0], b[1], thing];
    }
  }
}
