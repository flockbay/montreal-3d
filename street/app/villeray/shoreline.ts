import * as T from "three";
import type { Daylight } from "./light";
import type { SkyUniforms } from "./sky";
import type { District } from "./geo";
import type { Park } from "./park";
import type { pavement } from "./pavement";
import { pavementHeight } from "./slabs";
import { shore } from "./shore";
import { waters, type Basin } from "./water";

// How long the ripples keep moving after the last touch, and how often they are drawn.
const lull = 24_000,
  beat = [1000 / 30, 1000 / 20];

/** The pond of the area, if it has one, and its pools, with their banks. */
export function openWater(
  data: District,
  fields: Park,
  paths: ReturnType<typeof pavement>,
  sky: SkyUniforms,
  light: Daylight,
  phone: boolean,
) {
  const y = (x: number, z: number) => pavementHeight(data.heights, x, z);
  const pond: Basin | undefined = data.jarry.pond.length
    ? { rings: data.jarry.pond, level: fields.shore.level }
    : undefined;
  const pools: Basin[] = (fields.outlines.pool ?? []).map((rings) => ({
    rings,
    level: Math.min(...rings[0].map(([x, z]) => y(x, z))) - 0.09,
  }));
  if (!pond && !pools.length) return;
  const sun = { way: light.direction, light: light.color };
  const water = waters(pond, pools, sky, sun, paths.snow, phone);
  const banks = shore(
    pond,
    pools,
    {
      reeds: fields.shore?.reeds ?? [],
      stones: fields.shore?.stones ?? [],
      fountain: fields.items.fountain ?? [],
    },
    ["concrete", "asphalt"].flatMap((kind) => fields.outlines[kind] ?? []),
    y,
    paths.ground,
    paths.scans,
    water.uniforms.waterTime,
  );
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const group = new T.Group();
  group.add(water, banks);
  let touched = 0,
    shown = 0;
  return Object.assign(group, {
    setWinter: banks.setWinter,
    setRange: banks.setRange,
    frame: water.frame,
    reflect: water.reflect,
    drain: water.drain,
    /** Moves the ripples on when they are close. Says whether the picture keeps changing. */
    flow(camera: T.Camera, time: number, moved: boolean) {
      if (still || !water.ripplesShow(camera)) return false;
      if (moved) touched = time;
      if (time - touched > lull) return false;
      water.uniforms.waterTime.value += Math.min(0.1, (time - shown) / 1000);
      shown = time;
      return true;
    },
    beat: beat[phone ? 1 : 0],
  });
}
