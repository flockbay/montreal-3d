import * as T from "three";
import type { Chore, Chores } from "./chores";
import { distant, furniture, playthings, plot } from "./playthings";
import { trimmed } from "./lean";
import { Solids, solidMaterial } from "./solids";
import type { Breakables, Breaker } from "./driving/breaking";
import type { Post, Wall } from "./driving/obstacles";
import { blank, rewrite } from "./driving/patch";
import type { Frail } from "./driving/strength";
import { broken, fittingSolids } from "./driving/parkSolids";
import { traced } from "./driving/traced";
import type { Part } from "./driving/rubble";

type Items = Record<string, number[][]>;

// Closer than this, a site gets the shape with every slat, or with every leaf.
const slats = 150,
  leaves = 60;
// Playgrounds stand together in squares of this size.
const cell = 160;
/** The squares in which the way of a car is readied. */
const yard = 80;

function standing([x, z, angle]: number[], level: number) {
  return new T.Matrix4().makeRotationY(angle ?? 0).setPosition(x, level, z);
}

/** How far around the target things are drawn, with a margin for its next moves. */
export function around(range: number) {
  return Math.max(110, range * 0.9) + 60;
}

/** Benches, tables, lamps, garden beds and play equipment of every park. */
export function fittings(
  items: Items,
  y: (x: number, z: number) => number,
  snow: { value: number },
  phone: boolean,
  work: Pick<Chores, "give">,
) {
  const group = new T.Group();
  const material = solidMaterial(snow);
  const refills: ((x: number, z: number, range: number) => void)[] = [];
  // What was knocked over stands here no more.
  const taken = new Set<number[]>();
  function mesh(shape: Solids, count: number) {
    const m = new T.InstancedMesh(shape.geometry(), material, count);
    m.castShadow = m.receiveShadow = true;
    m.count = 0;
    group.add(m);
    return m;
  }
  function repeated(
    draw: (s: Solids) => void,
    far: ((s: Solids) => void) | undefined,
    sites: number[][],
    reach: number,
    detailed: number,
  ) {
    const shape = (d: (s: Solids) => void) => {
      const s = new Solids();
      d(s);
      return mesh(s, sites.length);
    };
    const near = shape(draw),
      simple = far ? shape(far) : near;
    const places = sites.map((site) => standing(site, y(site[0], site[1])));
    refills.push((x, z, range) => {
      near.count = simple.count = 0;
      // The simple shapes cost little, so they reach as far as they can be seen.
      const within = far ? reach : Math.min(reach, around(range));
      if (range < reach)
        sites.forEach((site, i) => {
          if (taken.has(site)) return;
          const away = Math.hypot(site[0] - x, site[1] - z);
          if (away > within) return;
          const m = Math.max(away, range) < detailed ? near : simple;
          m.setMatrixAt(m.count++, places[i]);
        });
      for (const m of new Set([near, simple])) {
        m.visible = m.count > 0;
        if (!m.count) continue;
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      }
    });
  }
  for (const [kind, draw] of Object.entries(furniture)) {
    const sites = items[kind] ?? [];
    if (sites.length)
      repeated(draw, distant[kind], sites, kind === "lamp" ? 900 : 420, slats);
  }
  for (const crop of [0, 1, 2]) {
    const sites = (items.plot ?? []).filter((p) => p[5] % 3 === crop);
    if (sites.length)
      repeated(
        (s) => plot(s, crop, phone),
        (s) => plot(s, crop, phone, true),
        sites,
        phone ? 300 : 520,
        leaves,
      );
  }
  // Which points of the shape of its square belong to each piece of play equipment that is drawn.
  const places = new Map<number[], { points: T.BufferAttribute; from: number; many: number }>(),
    felled = new Set<number[]>();
  const grounds = new Map<string, { place: T.Vector2; things: [kind: string, item: number[]][] }>();
  for (const kind of Object.keys(playthings))
    for (const item of items[kind] ?? []) {
      const [i, j] = [item[0], item[1]].map((v) => Math.floor(v / cell)),
        key = i + "," + j;
      if (!grounds.has(key))
        grounds.set(key, { place: new T.Vector2(i + 0.5, j + 0.5).multiplyScalar(cell), things: [] });
      grounds.get(key)!.things.push([kind, item]);
    }
  // No equipment stands further from the middle of its square, with its own size.
  const radius = cell * Math.SQRT1_2 + 12;
  for (const [key, { place, things }] of grounds) {
    const m = new T.Mesh(new Solids().geometry(), material);
    m.castShadow = m.receiveShadow = true;
    m.visible = false;
    group.add(m);
    let near = false,
      stands = false,
      view = [Infinity, Infinity, 0];
    function show() {
      const [x, z, range] = view,
        { center, radius } = m.geometry.boundingSphere!;
      const away = Math.hypot(center.x - x, center.z - z) - radius;
      m.visible = stands && range < 1500 && away < Math.max(300, around(range));
    }
    /** Builds it as someone comes near, and lets go of it once they are far away again. */
    function* build(): Chore {
      if (near === stands) return;
      const s = new Solids(),
        spans: [item: number[], from: number, many: number][] = [];
      if (near)
        for (const [kind, item] of things) {
          yield;
          const from = s.position.length;
          s.place = standing(item, y(item[0], item[1]));
          playthings[kind](s, item);
          spans.push([item, from / 3, (s.position.length - from) / 3]);
        }
      yield;
      // What fell while nobody was near takes no room in the picture: all its points fall together.
      for (const [item, from, many] of spans)
        if (felled.has(item))
          for (let i = 3 * from; i < 3 * (from + many); i++) s.position[i] = s.position[3 * from + (i % 3)];
      m.geometry.dispose();
      m.geometry = trimmed(s.geometry());
      m.geometry.computeBoundingSphere();
      const points = m.geometry.attributes.position as T.BufferAttribute;
      for (const [, item] of things) places.delete(item);
      for (const [item, from, many] of spans) places.set(item, { points, from, many });
      stands = near;
      show();
    }
    m.geometry.computeBoundingSphere();
    refills.push((x, z, range) => {
      view = [x, z, range];
      show();
      const away = Math.hypot(place.x - x, place.y - z) - radius,
        limit = Math.max(300, around(range));
      const wanted = range < 1500 && away < limit + (near ? 260 : 60);
      if (wanted !== near) {
        near = wanted;
        work.give("ground " + key, build());
      }
    });
  }
  let last: [number, number, number] | undefined;
  /** One thing at its place, as a shape by itself. */
  function alone(draw: (s: Solids) => void, site: number[]): Part[] {
    const s = new Solids();
    s.place = standing(site, y(site[0], site[1]));
    draw(s);
    return [{ material, shape: s.geometry() }];
  }
  // Play equipment by the squares of the ground in which a car asks for it.
  const played = new Map<string, [kind: string, item: number[]][]>();
  for (const kind of Object.keys(playthings))
    for (const item of items[kind] ?? []) {
      const key = `${Math.floor(item[0] / yard)},${Math.floor(item[1] / yard)}`;
      played.set(key, [...(played.get(key) ?? []), [kind, item]]);
    }
  /** A swing, a slide or a climbing frame gives way and falls apart. */
  function topples(kind: string, item: number[], breaker: Breaker): Frail {
    const large = ["tower", "dome", "climber", "swings", "arch"].includes(kind);
    const draw = (s: Solids) => playthings[kind](s, item);
    return {
      stuff: large ? "frame" : "toy",
      tall: large ? 2.5 : 1.2,
      whole: true,
      fell: (one) =>
        breaker.fell(
          {
            key: item,
            heading: item[2] ?? 0,
            parts: () => broken(alone(draw, item), large ? 10 : 3),
            show(on) {
              if (on) felled.delete(item);
              else felled.add(item);
              const drawn = places.get(item);
              if (!drawn) return;
              const { points, from, many } = drawn;
              if (on) rewrite(points, from, alone(draw, item)[0].shape.attributes.position.array);
              else blank(points, from, many);
            },
          },
          one,
        ),
    };
  }
  // Who breaks things, once someone drives.
  let breaking: Breaker | undefined;
  return Object.assign(group, {
    /** Benches, tables, bins, beds and lamps, which give way. */
    breakables(breaker: Breaker): Breakables {
      breaking = breaker;
      return {
        ...fittingSolids(items, (kind, site, one) => {
          const draw = kind === "plot" ? (s: Solids) => plot(s, site[5] % 3, phone) : furniture[kind];
          const show = (on: boolean) => {
            if (on) taken.delete(site);
            else taken.add(site);
            if (last) for (const refill of refills) refill(last[1], last[2], last[0]);
          };
          if (kind === "lamp") {
            const [x, z] = site;
            return breaker.topple({ key: site, foot: [x, y(x, z), z], tall: 4.7, parts: () => alone(draw, site), show }, one);
          }
          breaker.fell(
            {
              key: site,
              heading: site[2] ?? 0,
              parts: () => alone(draw, site),
              show,
            },
            one,
          );
        }),
        samples: alone((s) => s.box([0, 0, 0], [1, 1, 1], "#888888"), [0, 0, 0]),
      };
    },
    /** Swings, slides and climbing frames of a square of so many metres, as a car meets them. */
    *structures(i: number, j: number): Chore<{ walls: Wall[]; posts: Post[] }> {
      const found: { walls: Wall[]; posts: Post[] } = { walls: [], posts: [] };
      for (const [kind, item] of played.get(i + "," + j) ?? []) {
        yield;
        const s = new Solids(),
          level = y(item[0], item[1]);
        s.place = standing(item, level);
        playthings[kind](s, item);
        const { walls, posts } = traced(s.position, undefined, () => level),
          frail = breaking && topples(kind, item, breaking);
        for (const [a, b, c, d] of walls) found.walls.push([a, b, c, d, frail]);
        for (const [a, b, r] of posts) found.posts.push([a, b, r, undefined, undefined, frail]);
      }
      return found;
    },
    /** Draws what stands around the target; true when that has changed. */
    setRange(range: number, x: number, z: number) {
      if (last) {
        const [r, p, q] = last;
        const near = Math.max(range, 1),
          before = Math.max(r, 1);
        if (
          Math.hypot(x - p, z - q) < 25 &&
          Math.max(near / before, before / near) < 1.25
        )
          return false;
      }
      last = [range, x, z];
      for (const refill of refills) refill(x, z, range);
      return true;
    },
  });
}
