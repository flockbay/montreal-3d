import * as T from "three";
import { cityLights } from "./cityLights.ts";
import { evening } from "./evening.ts";
import { gameClock, openingHour } from "./hours.ts";
import { headingOf, type Daylight, type Sky } from "./light.ts";
import type { Season } from "./seasons.ts";
import type { skyDome } from "./sky.ts";

/** What the camera is told about the air and the light. */
type Look = {
  air: T.Color;
  glow: T.Color;
  sunWay: T.Vector3;
  white: T.Vector3;
  exposure: number;
  adapt: number;
};
/** The light in which a visit opens, a fine afternoon of each season. */
const weather: Record<
  Season,
  { sky: Sky; sun: string; power: number; fill: number; air: string | [number, number, number]; glow: string }
> = {
  spring: { sky: "summer", sun: "#fff6ea", power: 6.2, fill: 0.62, air: [0.66, 0.79, 0.95], glow: "#f1ecdf" },
  summer: { sky: "summer", sun: "#fff4e4", power: 8.5, fill: 0.37, air: [0.66, 0.79, 0.95], glow: "#f1ecdf" },
  autumn: { sky: "winter", sun: "#ffdcb0", power: 6.9, fill: 0.4, air: "#cfd6da", glow: "#ffe9c8" },
  winter: { sky: "winter", sun: "#ffe9d2", power: 4.6, fill: 0.55, air: "#cfd6da", glow: "#ffe9c8" },
};
const strength = 1.15;

/** The day in the streets: a clock, and everything that takes its light from the hour. */
export function daytime(light: Daylight, dome: ReturnType<typeof skyDome>, look: Look, hour?: number) {
  let season: Season = "summer",
    chosen = hour !== undefined,
    shown = -1,
    seconds = 0;
  const clock = gameClock(hour ?? openingHour(season));
  const air = new T.Color(),
    glow = new T.Color(),
    share = new T.Color();
  let now = evening(season, clock.hour),
    usual = now;
  /** Tells the hour to everything that is lit. */
  function shine() {
    shown = clock.hour;
    now = evening(season, shown);
    const turned = headingOf(now.way) - headingOf(light.photographed);
    light.shine(now, turned);
    // How much light comes from the sky low down, against what a visit opens with.
    share.setRGB(...(now.horizon.map((v, i) => v / usual.horizon[i]) as [number, number, number]));
    dome.shine(now, turned, share);
    look.sunWay.copy(light.direction);
    look.air.copy(air).multiply(share);
    // Lamps light the haze over the streets.
    look.air.r += 0.017 * now.lamps;
    look.air.g += 0.0125 * now.lamps;
    look.air.b += 0.0085 * now.lamps;
    look.glow.copy(glow).multiply(share);
    const [r, g, b] = now.glow,
      [r0, g0, b0] = usual.glow;
    look.glow.r += Math.max(0, r - r0) * 0.6;
    look.glow.g += Math.max(0, g - g0) * 0.6;
    look.glow.b += Math.max(0, b - b0) * 0.6;
    look.exposure = 1.42 * now.exposure;
    look.adapt = now.adapt;
    const heaven = now.zenith.map((v, i) => (v + now.horizon[i]) / (usual.zenith[i] + usual.horizon[i]));
    cityLights.dayNow.value.set(heaven);
    cityLights.nightNow.value.set([now.lamps, now.dark, shown, seconds]);
  }
  return {
    clock,
    /** The light of the hour, as it was last told. */
    get light() {
      return now;
    },
    get season() {
      return season;
    },
    /** Which photograph of the sky it goes with. */
    get sky() {
      return weather[season].sky;
    },
    set(to: Season) {
      // Whoever chose no hour gets the best one of the season.
      if (!chosen) clock.hour = openingHour(to);
      season = to;
      usual = evening(season, openingHour(season));
      const { sky, sun, power, fill, air: far, glow: low } = weather[season];
      light.set(sky, usual.height, sun, power, fill);
      dome.show(sky).catch(() => console.warn("Sky unavailable"));
      dome.uniforms.strength.value = strength;
      // Far things take on the colour of the sky low above them.
      if (typeof far === "string") air.set(far);
      else air.setRGB(...far);
      glow.set(low);
      if (season === "winter") look.white.set(1.0, 1.0, 1.01);
      else look.white.set(1.01, 1.0, 0.975);
      shine();
    },
    /** Goes to an hour at once. */
    choose(to: number) {
      chosen = true;
      clock.hour = to;
      shine();
    },
    /** Lets time pass. Says whether the light changed. */
    advance(dt: number) {
      seconds = (seconds + dt) % 3600;
      if (!clock.still) chosen = true;
      clock.advance(dt);
      cityLights.nightNow.value[3] = seconds;
      if (clock.hour === shown) return false;
      shine();
      return true;
    },
  };
}
export type Daytime = ReturnType<typeof daytime>;
