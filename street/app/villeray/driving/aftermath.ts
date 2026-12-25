import * as T from "three";
import type { Fallout } from "./fallout.ts";
import type { Pile } from "./pile.ts";
import type { Fleet } from "./ride.ts";
import type { Sparks } from "./sparks.ts";
import type { Puff } from "./trails.ts";

const splinters = ["#dfe9e6", "#a9c0ba", "#f4faf8"].map((c) => new T.Color(c)),
  scraps = ["#0c0d0f", "#17181a", "#8d9093", "#2a2c2f"].map((c) => new T.Color(c));
/** From here on a pushed-in front lets off steam, and further on smoke. */
const steams = 0.5,
  smokes = 0.85;
/** So many seconds after the last hit the steam begins, and takes as long again to thicken. */
const calm = 1.5;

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
  /** Steam or smoke over the bonnets of the worst ones nearby. */
  function smoulder(dt: number, x: number, z: number) {
    due += dt * 9;
    if (due < 1) return;
    due = Math.min(due - 1, 1);
    let most = 3;
    for (const [car, { harm }] of fleet.marks?.each() ?? []) {
      if (harm.front < steams || !most) continue;
      const [u, v, w, heading, model] = fleet.row(car);
      if (Math.abs(u - x) > 70 || Math.abs(w - z) > 70) continue;
      const since = now - (struck.get(car) ?? -Infinity);
      if (since < calm) continue;
      most--;
      // Each has its turn, and the worse it is the more often.
      if ((turn + car) % 3 && harm.front < smokes) continue;
      const m = Math.floor(model),
        reach = fleet.halves[m][0] * 0.6,
        tall = (fleet.heights?.[m] ?? 1.5) * 0.6;
      const by = pile.awake.get(car);
      puff({
        kind: harm.front > smokes && luck() < 0.6 ? "fumes" : "steam",
        at: [
          u + Math.cos(heading) * reach + (luck() - 0.5) * 0.6,
          v + tall,
          w - Math.sin(heading) * reach + (luck() - 0.5) * 0.6,
        ],
        way: [(by?.vx ?? 0) * 0.6 + (luck() - 0.5) * 0.3, 1.1 + luck() * 0.7, (by?.vz ?? 0) * 0.6 + (luck() - 0.5) * 0.3],
        strength: (0.35 + harm.front * 0.6) * Math.min(1, since / calm - 0.9),
      });
    }
    turn++;
  }
  return {
    /** Goes on for a moment around a viewer. */
    advance(dt: number, x: number, z: number) {
      now += dt;
      throwAbout(dt);
      smoulder(dt, x, z);
    },
  };
}
export type Aftermath = ReturnType<typeof aftermath>;
