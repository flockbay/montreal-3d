import * as T from "three";
import { wallRing, type Drawing, type Drawings } from "./facades";
import {
  along,
  around,
  atStreet,
  backWall,
  distance,
  facades,
  frontHeight,
  height,
  roofY,
  shellHoles,
  type District,
  type Face,
  type Point,
  type Roof,
} from "./geo";
import type { Elevations } from "./observations";
import { outfit } from "./outfit";
import { openingMaterial, Panels, plainWalls, Walls } from "./panels";
import {
  area,
  heights,
  layRoof,
  numbers,
  parapet,
  region,
  overhung,
  roomRings,
  Sheets,
  unitRing,
  type RoofRecords,
  type Thing,
  type Volume,
} from "./roofs";
import { grain, roofMaterial } from "./roofSurface";
import { pavementHeight, sidewalkRise } from "./slabs";
import { typicalDrawings, type Typicals } from "./typical";
import {
  Dresser,
  rearTone,
  useOf,
  wallTone,
  weathered,
  type Wall,
} from "./walls";

// Metres along each side of one block of buildings.
const block = 300;
// Beyond this many metres the drawn fronts are replaced by their openings alone.
export const frontsUpTo = 500;

// The walls that carry a ridge turn where the roof does.
function split(b: Roof, a: Point, d: Point): Point[] {
  const p = b.pitch;
  if (!p) return [a];
  const offset = ([x, z]: Point) =>
    (x - p.center[0]) * p.axis[0] + (z - p.center[1]) * p.axis[1];
  const s = offset(a),
    e = offset(d);
  if (s * e >= 0) return [a];
  const t = s / (s - e);
  return [a, [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t]];
}

type Set = { walls: Walls; roofs: Sheets; panels: Panels; far: Panels };
const fresh = (): Set => ({
  walls: new Walls(),
  roofs: new Sheets(),
  panels: new Panels(),
  far: new Panels(),
});
const discard = (group: T.Group) =>
  group.traverse((o) => (o as Partial<T.Mesh>).geometry?.dispose());
type Block = {
  x: number;
  z: number;
  members: number[];
  plain: T.Group;
  full?: T.Group;
};

/**
 * Every building as plain walls under its true roof, at once. Parapets, windows, galleries and
 * what stands on the roofs follow in small steps around the view, once `approach` asks for them.
 */
export function buildings(
  data: District,
  records: RoofRecords,
  elevations: Elevations,
  drawings: Drawings,
  snow: { value: number },
  borrowed: Typicals,
  tiles: T.DataArrayTexture | undefined,
  phone: boolean,
  motion: { moving: boolean },
  changed: () => void,
  signal: AbortSignal,
) {
  const step = (x: number, z: number) =>
    pavementHeight(data.heights, x, z) + sidewalkRise;
  const byRoof: Volume[][] = data.buildings.map((b, owner) => {
    if (b.modelled) return [];
    const base = height(data.heights, ...b.center);
    const at = (
      h: number,
      rings: Point[][],
      layer: Volume["layer"],
    ): Volume => ({
      roof: b,
      owner,
      base,
      h,
      rings,
      layer,
    });
    const sectioned = b.faces.some((f) => drawings.get(f)?.remaining);
    if (!sectioned) {
      if (b.homes) return b.homes.map(({ h, rings }) => at(h, rings, "always"));
      const ring = wallRing(b, drawings);
      return [
        at(
          b.h,
          ring === b.rings[0] ? b.rings : [ring, ...b.rings.slice(1)],
          "always",
        ),
      ];
    }
    // The municipal shell can represent several homes of unequal height.
    const list = [
      at(b.h, [wallRing(b, drawings), ...b.rings.slice(1)], "plain"),
    ];
    for (const fit of new Set(b.faces.flatMap((f) => drawings.get(f) ?? []))) {
      if (!fit.upper || b.pitch) continue;
      const top = step(...atStreet(fit.a, fit.b, 0)) + fit.height - 0.14;
      list.push(at(top - base, fit.upper, "read"));
      for (const [k, rings] of (fit.remaining ?? []).entries())
        list.push(at(fit.levels?.[k] ?? b.h, rings, "read"));
    }
    return list;
  });
  let above: ReturnType<typeof heights> | undefined;
  const modelled = overhung(data.buildings.filter((b) => b.modelled));

  /** The brick of the front nearest to a place. */
  const brickOf = (b: Roof) => {
    const bricks = facades(b).flatMap((f): [Face, T.Color][] => {
      const own = drawings.get(f)?.brick ?? borrowed.get(f)?.brick;
      return own ? [[f, weathered(own, 0.6)]] : [];
    });
    const usual = wallTone(b, 0).color;
    return (x: number, z: number) => {
      let least = Infinity,
        found = usual;
      for (const [f, own] of bricks) {
        const away = distance(f, x, z);
        if (away < least) [least, found] = [away, own];
      }
      return found;
    };
  };
  type Edge = { a: Point; d: Point; run: number; out: Point };
  const edges = (b: Roof, rings: Point[][]) =>
    rings.flatMap((ring, hole) => {
      const turn = Math.sign(area(ring)) * (hole ? -1 : 1);
      const points = b.pitch
        ? ring.flatMap((a, j) => split(b, a, ring[(j + 1) % ring.length]))
        : ring;
      return points.flatMap((a, j): Edge[] => {
        const d = points[(j + 1) % points.length];
        const run = Math.hypot(d[0] - a[0], d[1] - a[1]);
        if (run < 0.01) return [];
        return [
          {
            a,
            d,
            run,
            out: [((d[1] - a[1]) / run) * turn, (-(d[0] - a[0]) / run) * turn],
          },
        ];
      });
    });
  const top = (v: Volume, p: Point) =>
    v.base + (v.roof.pitch ? roofY(v.roof, p) : v.h);

  function plainly(i: number, set: Set, v: Volume) {
    const b = v.roof,
      home = useOf(b) === "home";
    const beside = brickOf(b);
    const usual = wallTone(b, 0);
    const looks = facades(b).length
      ? undefined
      : home
        ? rearTone(usual.color, b.id * 101)
        : usual;
    for (const { a, d, out } of edges(b, v.rings)) {
      const { color, surface } = looks ?? {
        color: beside((a[0] + d[0]) / 2, (a[1] + d[1]) / 2),
        surface: usual.surface,
      };
      const foot =
        Math.min(
          v.base,
          height(data.heights, ...a),
          height(data.heights, ...d),
        ) - 0.55;
      set.walls.add(a, d, foot, top(v, a), top(v, d), out, color, surface, i);
    }
    layRoof(v, records[b.id], set.roofs);
  }

  function dress(i: number, set: Set, things: Thing[]) {
    const b = data.buildings[i];
    const y = height(data.heights, ...b.center);
    const use = useOf(b),
      usual = wallTone(b, 0),
      faces = facades(b),
      beside = brickOf(b);
    const make = new Dresser(set.panels, things);
    const units = (records[b.id]?.u ?? []).map((u) =>
      region([unitRing(u, b.center)]),
    );
    // The stretches of a wall that belong to different homes.
    const homes = ({
      a,
      d,
      run,
      out,
    }: Edge): [from: number, to: number, unit: number][] => {
      const unitAt = (t: number) =>
        units.findIndex((holds) =>
          holds(
            a[0] + (d[0] - a[0]) * t - out[0] * 0.4,
            a[1] + (d[1] - a[1]) * t - out[1] * 0.4,
          ),
        );
      if (units.length < 2 || run < 4)
        return [[0, run, Math.max(0, units.length > 1 ? unitAt(0.5) : 0)]];
      const spans: [number, number, number][] = [];
      const n = Math.ceil(run / 0.6);
      for (let k = 0; k < n; k++) {
        const unit = unitAt((k + 0.5) / n);
        const last = spans.at(-1);
        if (last && (unit === last[2] || unit < 0 || last[1] - last[0] < 1.6))
          last[1] = ((k + 1) * run) / n;
        else
          spans.push([(k * run) / n, ((k + 1) * run) / n, Math.max(0, unit)]);
      }
      return spans;
    };
    const recessed = faces.flatMap((f) => {
      const d = drawings.get(f);
      return d?.insets?.length ? [d] : [];
    });
    const gate = Math.floor(numbers(b.id)() * 4);
    for (const v of byRoof[i]) {
      if (v.layer === "plain") continue;
      layRoof(v, records[b.id], set.roofs, {
        above: above!,
        things,
        closed: modelled,
      });
      for (const [j, edge] of edges(b, v.rings).entries()) {
        const { a, d, run, out } = edge;
        const front = faces.some(
          (f) => along(f.a, f.b, a, d) || along(a, d, f.a, f.b),
        );
        const back = use === "home" && run > 1.3 && backWall(a, d, out, faces);
        for (const [from, to, unit] of front ? [[0, run, 0]] : homes(edge)) {
          const at = (t: number): Point => [
            a[0] + ((d[0] - a[0]) * t) / run,
            a[1] + ((d[1] - a[1]) * t) / run,
          ];
          const p = at(from),
            q = at(to),
            [mx, mz] = at((from + to) / 2);
          const seed = b.id * 101 + unit;
          const { color, surface } = front
            ? { color: beside(mx, mz), surface: usual.surface }
            : use === "home"
              ? rearTone(beside(mx, mz), seed)
              : usual;
          const y1 = top(v, p),
            y2 = top(v, q);
          const low =
            Math.min(
              y,
              height(data.heights, ...p),
              height(data.heights, ...q),
            ) - 0.55;
          // A recess in a drawn front needs the same opening in the solid building behind it.
          const holes = recessed.length ? shellHoles(p, q, recessed, step) : [];
          if (!holes.length)
            set.walls.add(p, q, low, y1, y2, out, color, surface, i);
          else
            for (const [u, w, bottom, left, right] of around(
              to - from,
              low,
              y1,
              y2,
              holes,
            ))
              set.walls.add(
                at(from + u),
                at(from + w),
                bottom,
                left,
                right,
                out,
                color,
                surface,
                i,
              );
          if (front || run < 0.7) continue;
          const beyond = (n: number) =>
            above!(mx + out[0] * n, mz + out[1] * n, v.layer);
          const foot = height(
            data.heights,
            mx + out[0] * 0.6,
            mz + out[1] * 0.6,
          );
          const next = beyond(0.35);
          if (next > Math.min(y1, y2) - 1.2) continue;
          const wall: Wall = {
            a: p,
            b: q,
            out,
            foot,
            color,
            surface,
            top: Math.min(y1, y2),
            clear: next > foot ? next + 0.4 : -Infinity,
            owner: i,
            seed: seed * 7 + j,
            room:
              [0.7, 1.3, 1.9, 2.6, 3.5, 5, 7].find(
                (n) => beyond(n) > foot + 1.4,
              ) ?? 10,
          };
          if (use === "shed") {
            // Garages open on the lane behind them.
            const lane = records[b.id]?.g;
            make.shed(
              wall,
              lane === undefined
                ? j === gate && wall.room > 3
                : out[0] * Math.cos(lane) + out[1] * Math.sin(lane) > 0.8,
            );
          } else if (use === "school") make.school(wall, false);
          else if (use === "works") make.works(wall, false);
          else if (use === "shop") make.shop(wall, false);
          else if (use === "tower") make.tower(wall);
          else if (back) make.rear(wall, wall.clear < foot);
          else make.side(wall);
        }
      }
    }
    const rooms = records[b.id]?.rooms ?? [];
    for (const [k, ring] of roomRings(b, records[b.id]).entries()) {
      const [x, z, , , , rise, level] = rooms[k];
      // The roof that the survey saw around the room; without it there is nothing to stand on.
      const under = byRoof[i].find(
        (v) =>
          v.layer !== "plain" &&
          Math.abs(v.h - level) < 1.6 &&
          ring.every((p) => region(v.rings)(...p)),
      );
      if (!under || b.pitch) continue;
      const deck = under.base + under.h - parapet(b, under.h),
        high = under.h + rise;
      const look =
        use === "home"
          ? rearTone(beside(b.center[0] + x, b.center[1] + z), b.id * 101 + k)
          : usual;
      const room: Volume = { ...under, h: high, rings: [ring], rim: 0.08 };
      layRoof(room, undefined, set.roofs, { above: above!, things: [] });
      const sides = edges(b, [ring]);
      const ways = sides.map(({ a, d, out }) => {
        const p: Point = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
        return [1, 2, 3, 4.5, 6].findIndex(
          (n) => !region(under.rings)(p[0] + out[0] * n, p[1] + out[1] * n),
        );
      });
      const widest = ways.reduce(
        (best, n, j) =>
          (n < 0 ? 9 : n) > (ways[best] < 0 ? 9 : ways[best]) ? j : best,
        0,
      );
      for (const [j, { a, d, out }] of sides.entries()) {
        const roofline = under.base + high;
        set.walls.add(
          a,
          d,
          deck - 0.05,
          roofline,
          roofline,
          out,
          look.color,
          look.surface,
          i,
        );
        make.rooftop(
          {
            a,
            b: d,
            out,
            foot: deck,
            top: roofline,
            clear: -Infinity,
            ...look,
            owner: i,
            seed: b.id * 131 + k * 7 + j,
            room: 3,
          },
          j === widest,
          use === "home",
        );
      }
    }
    const met = new Set<Drawing>();
    for (const f of faces) {
      const mid = atStreet(f.a, f.b, 0),
        before = atStreet(f.a, f.b, 1);
      const out: Point = [before[0] - mid[0], before[1] - mid[1]];
      const h = frontHeight(b, f);
      const plan = borrowed.get(f),
        drawing = drawings.get(f);
      const shift = (p: Point): Point => [
        p[0] + out[0] * 0.07,
        p[1] + out[1] * 0.07,
      ];
      const wall: Wall = {
        a: shift(f.a),
        b: shift(f.b),
        out,
        foot: step(...atStreet(f.a, f.b, 0.3)),
        top: y + h,
        clear: -Infinity,
        color: plan
          ? weathered(plan.brick, 0.6)
          : f.use === b.use
            ? usual.color
            : wallTone({ ...b, use: f.use }, 1).color,
        surface: plan ? 1 : usual.surface,
        owner: i,
        seed: b.id * 7 + Math.round(f.a[0] * 3 + f.a[1]),
        room: Math.max(0, f.setback),
      };
      if (drawing) {
        if (met.has(drawing)) continue;
        met.add(drawing);
        new Dresser(set.far, []).drawn(
          drawing,
          {
            ...wall,
            color: weathered(drawing.brick, 0.6),
            surface: Math.min(11, drawing.surface ?? 1),
            foot: step(...atStreet(drawing.a, drawing.b, 0)),
          },
          false,
        );
        continue;
      }
      if (elevations.has(f)) continue;
      set.walls.add(
        wall.a,
        wall.b,
        y - 0.12,
        y + h - 0.15,
        y + h - 0.15,
        out,
        wall.color,
        wall.surface,
        i,
      );
      if (plan) {
        for (const home of typicalDrawings(f, plan, y + h - wall.foot))
          make.drawn(
            home,
            { ...wall, foot: step(...atStreet(home.a, home.b, 0)) },
            true,
          );
        continue;
      }
      const kind = useOf({ ...b, use: f.use });
      if (kind === "school") make.school(wall, true);
      else if (kind === "works") make.works(wall, true);
      else if (kind === "shop") make.shop(wall, true);
      else if (kind === "tower") make.tower(wall);
      else if (kind === "shed") make.shed(wall, true);
      else make.street(wall);
    }
  }

  const noise = grain();
  const materials = {
    walls: plainWalls(tiles, noise),
    roofs: roofMaterial(noise, snow),
    panels: openingMaterial(tiles, noise, snow),
  };
  let read = true,
    beyond = false;
  function meshes(set: Set) {
    const group = new T.Group();
    const add = (meshes: T.Mesh[], name: string, group: T.Group) => {
      for (const mesh of meshes) {
        mesh.name = name;
        mesh.receiveShadow = true;
        mesh.castShadow = name === "walls" || name === "roofs";
        group.add(mesh);
      }
    };
    if (set.walls.count) add(set.walls.meshes(materials.walls), "walls", group);
    if (set.roofs.owners.length)
      add(
        set.roofs.meshes(materials.roofs, block / (phone ? 2 : 1)),
        "roofs",
        group,
      );
    if (set.panels.count)
      add(set.panels.meshes(materials.panels), "panels", group);
    if (set.far.count) {
      // A group of its own, since the meshes show themselves whenever they come into view.
      const far = new T.Group();
      far.name = "far";
      add(set.far.meshes(materials.panels), "far", far);
      group.add(far);
    }
    return group;
  }
  const group = new T.Group();
  const blocks = new Map<string, Block>();
  data.buildings.forEach((b, i) => {
    if (!byRoof[i].length) return;
    const [x, z] = b.center.map((n) => Math.floor(n / block));
    const key = x + " " + z;
    if (!blocks.has(key))
      blocks.set(key, { x, z, members: [], plain: new T.Group() });
    blocks.get(key)!.members.push(i);
  });
  for (const place of blocks.values()) {
    const set = fresh();
    for (const i of place.members)
      for (const v of byRoof[i]) if (v.layer !== "plain") plainly(i, set, v);
    place.plain = meshes(set);
    group.add(place.plain);
  }
  // The city's own records, without anything read from photographs.
  let municipal: T.Group | undefined;
  function show() {
    if (!read && !municipal) {
      const set = fresh();
      byRoof.forEach((list, i) =>
        list.forEach((v) => v.layer !== "read" && plainly(i, set, v)),
      );
      municipal = meshes(set);
      group.add(municipal);
    }
    if (municipal) municipal.visible = !read;
    for (const { plain, full } of blocks.values()) {
      plain.visible = read && !full;
      if (!full) continue;
      full.visible = read;
      const far = full.getObjectByName("far");
      if (far) far.visible = beyond;
    }
  }

  const dressing = outfit(snow);
  let spot: [x: number, z: number, reach: number] | undefined,
    running = false;
  const away = ({ x, z }: Block) => {
    const gap = (from: number, at: number) =>
      Math.max(0, from * block - at, at - (from + 1) * block);
    return Math.hypot(gap(x, spot![0]), gap(z, spot![1]));
  };
  function* work() {
    for (;;) {
      const waiting = [...blocks.values()]
        .filter((p) => !p.full && away(p) < spot![2])
        .sort((a, b) => away(a) - away(b));
      if (!waiting.length) return;
      if (!above) {
        above = heights(byRoof.flat());
        yield;
      }
      const asked = spot;
      // Several blocks appear together, so the picture settles only a few times.
      const made: [Block, T.Group, Thing[]][] = [];
      for (const place of waiting.slice(0, away(waiting[0]) > 0 ? 8 : 4)) {
        const set = fresh();
        const things: Thing[] = [];
        for (const i of place.members) {
          dress(i, set, things);
          yield;
        }
        made.push([place, meshes(set), things]);
        yield;
        if (spot !== asked) break;
      }
      for (const [place, full, things] of made) {
        place.full = full;
        group.add(full);
        dressing.keep(place.x + " " + place.z, things);
      }
      for (const place of blocks.values())
        if (place.full && away(place) > spot![2] * 1.5 + block) {
          discard(place.full);
          group.remove(place.full);
          place.full = undefined;
          dressing.keep(place.x + " " + place.z, []);
        }
      show();
      changed();
      yield;
    }
  }
  // Works a few milliseconds at a time, so that the map keeps answering.
  function start() {
    if (running) return;
    running = true;
    const steps = work();
    const slice = () => {
      if (signal.aborted) return;
      const moving = motion.moving;
      const end = performance.now() + (moving ? 2 : phone ? 7 : 11);
      while (performance.now() < end)
        if (steps.next().done) {
          running = false;
          return;
        }
      // One slice a frame leaves a moving view its rhythm.
      if (moving) requestAnimationFrame(slice);
      else setTimeout(slice, 3);
    };
    setTimeout(slice, 0);
  }
  return Object.assign(group, {
    outfit: dressing,
    /** Whether the view still lacks buildings in full detail within `near` metres. */
    waiting: (near: number) =>
      Boolean(spot) &&
      [...blocks.values()].some((p) => !p.full && away(p) < near),
    /** Asks for full detail around a place, seen from `range` metres. */
    approach(x: number, z: number, range: number) {
      const reach = T.MathUtils.clamp(range * 2 + 220, 420, phone ? 950 : 1300);
      if (
        spot &&
        Math.hypot(x - spot[0], z - spot[1]) < 40 &&
        Math.abs(reach - spot[2]) < 60
      )
        return;
      spot = [x, z, reach];
      start();
    },
    /** What the photographs showed or only the city's records, and fronts as seen from afar. */
    show(photographed: boolean, afar: boolean) {
      if (read === photographed && beyond === afar) return;
      read = photographed;
      beyond = afar;
      show();
    },
    dispose() {
      for (const place of blocks.values())
        for (const g of [place.plain, place.full]) if (g) discard(g);
      noise.dispose();
    },
  });
}
