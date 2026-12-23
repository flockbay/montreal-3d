import * as T from "three";
import { unpacked } from "./unpacked";
import { carFleet, type Car } from "./cars";
import { reflections } from "./reflections";
import { pavementHeight } from "./slabs";
import type { Season } from "./seasons";
import type { Sky } from "./light";

export type Life = {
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
  let cars: ReturnType<typeof carFleet> | undefined;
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
    group.add(cars);
    cars.follow(eye);
    changed(true);
  }
  load().catch((e) => {
    if (!signal.aborted) console.warn("Street life unavailable", e);
  });
  signal.addEventListener("abort", () => {
    cars?.dispose();
    mirror.dispose();
  });
  return Object.assign(group, {
    /** Moves the detail to the viewer. Called before each new view is drawn. */
    follow(camera: T.PerspectiveCamera) {
      eye.copy(camera.position);
      cars?.follow(eye);
    },
    setSeason(season: Season, sky: Sky) {
      mirror
        .show(sky, season === "winter" ? 1 : 0)
        .catch(() => console.warn("Reflections unavailable"));
    },
  });
}
