import * as T from "three";
import { unpacked } from "./unpacked";
import { carFleet, type Car } from "./cars";
import { outfit, type Outfit } from "./outfit";
import { reflections } from "./reflections";
import { pavementHeight } from "./slabs";
import type { Season } from "./seasons";
import type { Sky } from "./light";

export type Life = Outfit & {
  cars: Car[];
};
type Cut = { axis: T.Vector4; span: T.Vector4 };

/** Everything that stands or lies between the house fronts. Loads after the first view. */
export function streetLife(
  render: T.WebGLRenderer,
  heights: number[],
  snow: { value: number },
  cuts: Cut[],
  phone: boolean,
  changed: (shadows: boolean) => void,
  signal: AbortSignal,
) {
  const group = new T.Group();
  const ground = (x: number, z: number) => pavementHeight(heights, x, z);
  const mirror = reflections(render, () => changed(false));
  const eye = new T.Vector3();
  let cars: ReturnType<typeof carFleet> | undefined,
    things: ReturnType<typeof outfit> | undefined;
  // Where the viewer looks, and from how far; nothing is known before the first view.
  let view: [x: number, z: number, range: number] | undefined;
  const close = 165;
  function arrange() {
    cars?.follow(eye);
    if (!things || !view) return;
    const [x, z, range] = view;
    things.visible = range < close;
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
    group.add(cars, things);
    arrange();
    changed(true);
  }
  load().catch((e) => {
    if (!signal.aborted) console.warn("Street life unavailable", e);
  });
  signal.addEventListener("abort", () => {
    cars?.dispose();
    things?.dispose();
    mirror.dispose();
  });
  return Object.assign(group, {
    /** Moves the detail to the viewer. Called before each new view is drawn. */
    follow(camera: T.PerspectiveCamera, x: number, z: number, range: number) {
      eye.copy(camera.position);
      view = [x, z, range];
      arrange();
    },
    setSeason(season: Season, sky: Sky) {
      mirror
        .show(sky, season === "winter" ? 1 : 0)
        .catch(() => console.warn("Reflections unavailable"));
    },
  });
}
