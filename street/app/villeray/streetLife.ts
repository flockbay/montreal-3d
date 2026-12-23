import * as T from "three";
import { unpacked } from "./unpacked";
import { carFleet, type Car } from "./cars";
import { outfit, type Outfit } from "./outfit";
import { roadworks, type Surface } from "./roadworks";
import type { pavingScans } from "../paving";
import { reflections } from "./reflections";
import { pavementHeight } from "./slabs";
import type { Season } from "./seasons";
import type { Sky } from "./light";

export type Life = Outfit &
  Surface & {
    cars: Car[];
  };
type Cut = { axis: T.Vector4; span: T.Vector4 };

/** Everything that stands or lies between the house fronts. Loads after the first view. */
export function streetLife(
  render: T.WebGLRenderer,
  heights: number[],
  snow: { value: number },
  cuts: Cut[],
  scans: ReturnType<typeof pavingScans>,
  phone: boolean,
  changed: (shadows: boolean) => void,
  signal: AbortSignal,
) {
  const group = new T.Group();
  const ground = (x: number, z: number) => pavementHeight(heights, x, z);
  const mirror = reflections(render, () => changed(false));
  const eye = new T.Vector3();
  let cars: ReturnType<typeof carFleet> | undefined,
    things: ReturnType<typeof outfit> | undefined,
    road: ReturnType<typeof roadworks> | undefined,
    painted = true;
  // Where the viewer looks, and from how far; nothing is known before the first view.
  let view: [x: number, z: number, range: number] | undefined;
  const close = 165;
  function arrange() {
    cars?.follow(eye);
    if (!things || !road || !view) return;
    const [x, z, range] = view;
    things.visible = road.details.visible = range < close;
    if (things.visible) road.focus(x, z);
    if (things.visible && things.focus(x, z)) changed(true);
  }
  async function load() {
    const file = await fetch("/district/streetlife.bin", { signal });
    if (!file.ok) return;
    const life: Life = await unpacked(file);
    signal.throwIfAborted();
    // A car never blocks the driveway of a drawn home.
    const free = life.cars.filter(
      ([x, z]) =>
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
    cars = carFleet(free, ground, snow, mirror, phone);
    things = outfit(life, ground, snow, mirror, phone);
    road = roadworks(
      life,
      ground,
      () => free.map(([x, z, h]): [number, number, number] => [x, z, h]),
      snow,
      scans,
      phone,
    );
    road.setPaint(painted);
    group.add(cars, things, road);
    arrange();
    changed(true);
  }
  load().catch((e) => {
    if (!signal.aborted) console.warn("Street life unavailable", e);
  });
  signal.addEventListener("abort", () => {
    cars?.dispose();
    things?.dispose();
    road?.dispose();
    mirror.dispose();
  });
  return Object.assign(group, {
    /** Moves the detail to the viewer. Called before each new view is drawn. */
    follow(camera: T.PerspectiveCamera, x: number, z: number, range: number) {
      eye.copy(camera.position);
      view = [x, z, range];
      arrange();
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
