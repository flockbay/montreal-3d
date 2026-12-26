import * as T from "three";
import type { Fallout } from "./fallout.ts";
import { sternEngined } from "./faults.ts";
import type { Pile } from "./pile.ts";
import type { Fleet, Ride } from "./ride.ts";
import type { Sparks } from "./sparks.ts";
import type { Puff } from "./trails.ts";

const splinters = ["#dfe9e6", "#a9c0ba", "#f4faf8"].map((c) => new T.Color(c)),
  scraps = ["#0c0d0f", "#17181a", "#8d9093", "#2a2c2f"].map((c) => new T.Color(c));
/** From here on a radiator lets off steam, and an engine smoke. */
const steams = 0.4,
  smokes = 0.6;
/** So many seconds after the last hit the steam begins, and takes as long again to thicken. */
const calm = 1.5;

const still = { vx: 0, vz: 0 };
/** The car that someone drives. */
type Driver = Pick<Ride, "car" | "me" | "feet" | "gauges">;

/** What crashes throw about: sparks, glass, scraps of plastic, and the steam of a broken engine. */
export function aftermath(
  fleet: Fleet,
  pile: Pile,
  air: Pick<Fallout, "shower">,
  fire: Pick<Sparks, "fly">,
  ground: (x: number, z: number) => number,
  puff: (one: Puff) => void,
  luck: () => number = Math.random,
) {
  let due = 0,
    turn = 0,
    now = 0;
  // When each car was last hit.
  const struck = new Map<number, number>();
  let mine: Driver | undefined;
  function throwAbout(dt: number) {
    for (let i = 0; i < pile.clashing; i++) {
      const { x, y, z, nx, nz, hard, rub, vx, vz, glass, a, b } = pile.clashes[i];
      const floor = ground(x, z),
        at = [x, floor + y, z] as const;
      if (rub > 4) {
        const many = Math.min(5, rub * dt * 9);
        const count = Math.floor(many) + Number(luck() < many % 1);
        if (count) fire.fly(count, [x, floor + 0.25 + luck() * 0.5, z], [vx * 0.5 + nx * 1.5, 1, vz * 0.5 + nz * 1.5], 2.6, floor);
      }
      if (hard > 2) {
        struck.set(a, now);
        struck.set(b, now);
      }
      if (hard < 5) continue;
      fire.fly(Math.round(Math.min(34, hard * 1.6)), at, [nx * hard * 0.25 + vx * 0.3, 1.6, nz * hard * 0.25 + vz * 0.3], 1.5 + hard * 0.26, floor);
      const throwOff = (count: number, colors: T.Color[], size: number, high: number) =>
        air.shower({
          at: [x, floor + high, z],
          spread: [0.5, 0.3],
          way: [vx * 0.45 + nx * hard * 0.12, 1.2, vz * 0.45 + nz * hard * 0.12],
          wild: 1.6 + hard * 0.13,
          count,
          colors,
          size,
          chip: true,
          floor: floor + 0.01,
        });
      throwOff(Math.round(Math.min(26, hard * 1.3)), scraps, 0.045, y);
      if (glass) throwOff(Math.round(Math.min(70, hard * 4)), splinters, 0.018, 0.95);
    }
  }
  /** A bare rim strikes sparks from the road. */
  function strike(dt: number, { car, me, feet, gauges }: Driver) {
    const pace = Math.hypot(me.vx, me.vz),
      faults = fleet.marks?.harm(car)?.faults;
    if (!gauges.ails?.flat || !faults || pace < 7 || gauges.surface === "grass" || gauges.grip < 0.75) return;
    faults.tyres.forEach((t, i) => {
      const many = t >= 1 ? Math.min(3, pace * dt * 1.6) : 0,
        count = Math.floor(many) + Number(luck() < many % 1);
      if (count && feet[i]) fire.fly(count, feet[i], [me.vx * 0.45, 0.9, me.vz * 0.45], 1.6, feet[i][1]);
    });
  }
  /** Steam, smoke or fire over the bonnets of the worst ones nearby. */
  function smoulder(dt: number, x: number, z: number) {
    due += dt * 9;
    if (due < 1) return;
    due = Math.min(due - 1, 1);
    let most = 3;
    for (const [car, { harm }] of fleet.marks?.each() ?? []) {
      const { radiator, engine, heat, fire: burns } = harm.faults;
      if (burns) harm.faults.fire = Math.max(0, burns - 1 / 9);
      const steamy = radiator >= steams,
        smoky = engine >= smokes;
      if (!(steamy || smoky || burns) || !most) continue;
      const [u, v, w, heading, model] = fleet.row(car);
      if (Math.abs(u - x) > 70 || Math.abs(w - z) > 70) continue;
      const since = now - (struck.get(car) ?? -Infinity);
      if (since < calm) continue;
      most--;
      // Each has its turn, and the worse it is the more often.
      if (!burns && car !== mine?.car && (turn + car) % 3 && heat < 0.7 && engine < 0.85) continue;
      const stern = smoky && Boolean(fleet.build && sternEngined(fleet.build(car)));
      const m = Math.floor(model),
        reach = fleet.halves[m][0] * (stern ? -0.55 : 0.6),
        tall = (fleet.heights?.[m] ?? 1.5) * 0.6;
      const by = pile.awake.get(car);
      const { vx, vz } = by ?? (car === mine?.car ? mine.me : still);
      const pace = Math.hypot(vx, vz);
      const rise = (kind: Puff["kind"], strength: number, lift: number, wide = 0.6, late = 0) =>
        puff({
          kind,
          at: [
            u + Math.cos(heading) * reach + (luck() - 0.5) * wide - vx * late,
            v + tall,
            w - Math.sin(heading) * reach + (luck() - 0.5) * wide - vz * late,
          ],
          way: [vx * 0.85 + (luck() - 0.5) * 0.3, lift + luck() * 0.7, vz * 0.85 + (luck() - 0.5) * 0.3],
          strength,
        });
      const begins = Math.min(1, since / calm - 0.9);
      if (burns) {
        // It catches, burns low under the bonnet and goes out by itself.
        const high = Math.min(1, burns / 7, since / calm / 2);
        for (let n = 0; n < 4; n++) rise("flame", 0.5 + 0.5 * high, 0.15 + 0.5 * high, 0.6 * high + 0.1);
      }
      // At speed the wind draws it out into a plume over the roof.
      const many = Math.min(3, 1 + Math.floor(pace / 6));
      for (let n = 0; n < many; n++) {
        const dark = burns || (smoky && (!steamy || luck() < 0.2 + engine));
        rise(dark ? "fumes" : "steam", (0.35 + 0.65 * (dark ? engine : Math.max(0.4, heat))) * begins, 1.1 + pace * 0.09, 0.6, n / many / 9);
      }
    }
    turn++;
  }
  return {
    /** Goes on for a moment around a viewer. */
    advance(dt: number, x: number, z: number, driver?: Driver) {
      now += dt;
      mine = driver;
      if (driver) strike(dt, driver);
      throwAbout(dt);
      smoulder(dt, x, z);
    },
  };
}
export type Aftermath = ReturnType<typeof aftermath>;
