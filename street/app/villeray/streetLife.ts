import { bikeStands } from "./streetStands";
import * as T from "three";
import { unpacked } from "./unpacked";
import { carFleet, type Car } from "./cars";
import { outfit, type Outfit } from "./streetOutfit";
import { roadworks, type Surface } from "./roadworks";
import type { pavingScans } from "../paving";
import { reflections } from "./reflections";
import { pavementHeight, sidewalkRise } from "./slabs";
import type { Season } from "./seasons";
import type { Sky } from "./light";
import type { Sight } from "./sight";
import type { Chores } from "./chores";
import { alongCar, clearing } from "./clearing";
import type { Point } from "./geo";
import { contactShadows, type Contact } from "./contacts";
import { winterStreets } from "./winterStreets";

export type Life = Outfit & Surface & { cars: Car[] };
type Cut = { axis: T.Vector4; span: T.Vector4 };

/** Everything that stands or lies between the house fronts. Loads after the first view. */
export function streetLife(
  render: T.WebGLRenderer,
  heights: number[],
  snow: { value: number },
  cuts: Cut[],
  scans: ReturnType<typeof pavingScans>,
  pave: (islands: Point[][][], gaps: Point[][][]) => void,
  phone: boolean,
  changed: (shadows: boolean) => void,
  /** Readies the programs of a part before it is shown. */
  poised: (part: T.Object3D) => Promise<void>,
  work: Chores,
  signal: AbortSignal,
) {
  const group = new T.Group();
  const ground = (x: number, z: number) => pavementHeight(heights, x, z);
  const mirror = reflections(render, () => changed(false));
  const eye = new T.Vector3();
  let sight: Sight | undefined;
  let cars: Awaited<ReturnType<typeof carFleet>> | undefined,
    things: ReturnType<typeof outfit> | undefined,
    road: ReturnType<typeof roadworks> | undefined,
    painted = true;
  // Where the viewer looks, and from how far; nothing is known before the first view.
  let view: [x: number, z: number, range: number] | undefined;
  const close = 165;
  let dark: Contact[] = [];
  const contacts = contactShadows(phone ? 500 : 1400);
  let winter: ReturnType<typeof winterStreets> | undefined;
  // Where a walker was set down, and what is kept out of that first picture.
  let landed: ReturnType<typeof clearing> | undefined;
  // Someone on foot never stands inside a car.
  const crowded = (x: number, z: number, heading: number) =>
    alongCar(x, z, heading).some(
      ([u, v]) => Math.hypot(u - eye.x, v - eye.z) < 1.3,
    );
  function arrange() {
    const walking = view?.[2] === 0;
    if (landed && (!walking || landed.left(eye.x, eye.z))) landed = undefined;
    if (sight)
      cars?.follow(sight, eye, landed?.car ?? (walking ? crowded : undefined));
    if (!things || !road || !view) return;
    const [x, z, range] = view;
    things.visible = road.details.visible = range < close;
    if (things.visible) road.focus(x, z);
    if (things.visible) things.focus(x, z, landed?.thing);
    if (winter) {
      if (things.visible) winter.focus(x, z);
      else winter.visible = false;
    }
    touch(x, z);
  }
  // Where things meet the ground near the viewer.
  function touch(x: number, z: number) {
    contacts.visible = Boolean(cars) && view![2] < close * 1.6;
    if (!cars || !contacts.visible) return;
    const reach = phone ? 70 : 130;
    const strength = 1 - 0.3 * snow.value;
    contacts.set([
      ...cars.around(x, z, reach).map((c) => {
        const [long, wide] = cars!.halves[c[4]];
        return [
          ...c.slice(0, 4),
          long - 0.12,
          wide - 0.06,
          c[6],
          c[7],
          0.86 * strength,
          0.34,
        ];
      }),
      ...dark.filter(
        ([u, , v]) =>
          Math.abs(u - x) < reach * 0.6 &&
          Math.abs(v - z) < reach * 0.6 &&
          !landed?.thing(u, v),
      ),
    ]);
  }
  async function load() {
    const file = await fetch("/district/streetlife.bin", { signal });
    if (!file.ok) return;
    const life: Life = await unpacked(file);
    signal.throwIfAborted();
    // A car never blocks the driveway of a drawn home.
    // Nor does one stand on the bank beside a sunken road.
    const steep = (x: number, z: number) =>
      Math.hypot(
        ground(x + 2, z) - ground(x - 2, z),
        ground(x, z + 2) - ground(x, z - 2),
      ) > 0.56;
    const free = life.cars.filter(
      ([x, z]) =>
        !steep(x, z) &&
        !cuts.some(({ axis, span }) => {
          const u = (x - axis.x) * axis.z + (z - axis.y) * axis.w,
            v = (z - axis.y) * axis.z - (x - axis.x) * axis.w;
          return (
            Math.abs(u) < span.x + 2.3 &&
            v > 0 &&
            v < Math.max(span.z, span.w) + 3
          );
        }),
    );
    cars = await carFleet(free, ground, snow, mirror, phone, signal);
    things = outfit(life, ground, snow, mirror, phone, work);
    const base = (
      rows: number[][],
      long: number,
      wide: number,
      strength: number,
      reach: number,
      rise = sidewalkRise,
    ) =>
      rows.map(([x, z, h = 0]) => [
        x,
        ground(x, z) + rise,
        z,
        h,
        long,
        wide,
        0,
        0,
        strength,
        reach,
      ]);
    dark = [
      ...base(life.lamps, 0.13, 0.13, 0.6, 0.2),
      ...base(life.signals, 0.12, 0.12, 0.6, 0.2),
      ...base(life.stops, 0.04, 0.04, 0.55, 0.12),
      ...base(life.poles, 0.16, 0.16, 0.6, 0.24, 0),
      ...base(life.hydrants, 0.13, 0.13, 0.65, 0.2),
      ...base(life.post, 0.26, 0.26, 0.7, 0.22),
      ...base(life.bins, 0.33, 0.27, 0.75, 0.2, 0.02),
    ];
    const cleared = cars;
    winter = winterStreets(
      life,
      ground,
      (x, z) =>
        cleared
          .around(x, z, phone ? 75 : 115)
          .map((c) => [c[0], c[2], c[3], ...cleared.halves[c[4]]]),
      (x, z) =>
        cuts.some(({ axis, span }) => {
          const u = (x - axis.x) * axis.z + (z - axis.y) * axis.w,
            v = (z - axis.y) * axis.z - (x - axis.x) * axis.w;
          return (
            Math.abs(u) < span.x + 0.5 &&
            v > -0.5 &&
            v < Math.max(span.z, span.w) + 3
          );
        }),
      snow,
      scans,
      phone,
      work,
    );
    road = roadworks(
      life,
      ground,
      () => free.map(([x, z, h]): [number, number, number] => [x, z, h]),
      snow,
      scans,
      phone,
      work,
    );
    await road.lay();
    signal.throwIfAborted();
    pave(life.islands, life.gaps);
    road.setPaint(painted);
    await mirror.first;
    const parts = [cars, things, road, contacts, winter];
    await Promise.all(parts.map(poised));
    signal.throwIfAborted();
    group.add(...parts);
    arrange();
    changed(true);
    return bikeStands(life);
  }
  const bikes = load().catch((e) => {
    if (!signal.aborted) console.warn("Street life unavailable", e);
    return undefined;
  });
  signal.addEventListener("abort", () => {
    cars?.dispose();
    things?.dispose();
    road?.dispose();
    mirror.dispose();
  });
  return Object.assign(group, {
    /** Where racks and rented bicycles stand. */
    bikes,
    /** Moves the detail to the viewer. Called before each new view is drawn. */
    follow(
      camera: T.PerspectiveCamera,
      seen: Sight,
      x: number,
      z: number,
      range: number,
    ) {
      eye.copy(camera.position);
      sight = seen;
      view = [x, z, range];
      arrange();
    },
    /** Keeps the sight clear from where a walker is set down to the front they came for. */
    land(at: Point, front?: [Point, Point]) {
      landed = clearing(at, front);
    },
    setPaint(on: boolean) {
      painted = on;
      road?.setPaint(on);
    },
    setSeason(season: Season, sky: Sky) {
      mirror
        .show(sky, season === "winter" ? 1 : 0)
        .catch(() => console.warn("Reflections unavailable"));
    },
  });
}
