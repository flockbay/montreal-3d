import type { Figure } from "../bustle/crowd.ts";
import { framesAt, type PeopleModels } from "../bustle/peopleModels.ts";
import type { Body } from "../driving/car.ts";
import { atWork } from "../hours.ts";
import type { Job, Worksite } from "./setup.ts";

type Hand = { x: number; z: number; heading: number; raised: boolean; job: Job; who: number; phase: number; dx: number; dz: number; here: boolean };
/** How close a car may come before someone gets out of its way, and how fast they do. */
const near = 2.3,
  hurry = 5.5;

/** The people who work at the sites, each with the tool of their job. */
export function crews(models: Omit<PeopleModels<Job>, "poses" | "levels">, level: (x: number, z: number, raised: boolean) => number) {
  const casts = Map.groupBy(
    models.people.map(({ job }, who) => ({ job, who })),
    ({ job }) => job,
  );
  let hands: Hand[] = [],
    clock = 0,
    hour = 12;
  return {
    /** Sends them to these works. */
    send(sites: readonly Worksite[]) {
      hands = sites.flatMap(({ crew }, n) =>
        crew.map((w, k) => {
          const cast = casts.get(w.job)!;
          const luck = Math.abs(Math.sin(w.x * 12.9898 + w.z * 78.233) * 43758.5453) % 1;
          return { ...w, who: cast[(n + k) % cast.length].who, phase: luck, dx: 0, dz: 0, here: atWork(hour, luck) };
        }),
      );
    },
    /**
     * Sends home whoever has done their hours, and has them back in the morning. As long as time
     * only passes, nobody comes or goes before someone's eyes.
     */
    keepHours(now: number, seen: (x: number, z: number) => boolean) {
      const jumped = Math.abs(now - hour) > 0.2 && Math.abs(now - hour) < 23.8;
      hour = now;
      let changed = false;
      for (const h of hands) {
        const due = atWork(now, h.phase);
        if (due === h.here || (!jumped && seen(h.x, h.z))) continue;
        h.here = due;
        changed = true;
      }
      return changed;
    },
    /** Goes on with the work for a moment. Whoever a car comes too close to steps aside. */
    advance(dt: number, car?: Pick<Body, "x" | "z" | "heading" | "long" | "wide">) {
      clock += dt;
      for (const h of hands) {
        let gx = 0,
          gz = 0;
        if (car && Math.abs(h.x - car.x) < 9 && Math.abs(h.z - car.z) < 9) {
          const c = Math.cos(car.heading),
            s = -Math.sin(car.heading);
          const u = (h.x - car.x) * c + (h.z - car.z) * s,
            v = (h.z - car.z) * c - (h.x - car.x) * s;
          const past = Math.max(0, Math.abs(u) - car.long);
          const away = Math.hypot(past, Math.max(0, Math.abs(v) - car.wide));
          if (away < near) {
            const side = (v < 0 ? -1 : 1) * (car.wide + near - Math.abs(v));
            gx = -s * side;
            gz = c * side;
          }
        }
        const step = Math.hypot(gx - h.dx, gz - h.dz),
          share = step ? Math.min(1, (hurry * dt) / step) : 1;
        h.dx += (gx - h.dx) * share;
        h.dz += (gz - h.dz) * share;
      }
    },
    /** Those within so many metres, as they are now. */
    figures(x: number, z: number, reach: number): Figure[] {
      return hands.flatMap((h) => {
        const u = h.x + h.dx,
          v = h.z + h.dz;
        if (!h.here || Math.abs(u - x) > reach || Math.abs(v - z) > reach) return [];
        const [, seconds] = models.people[h.who].moves[h.job];
        return {
          who: h.who,
          x: u,
          y: level(u, v, h.raised),
          z: v,
          heading: h.heading,
          frames: framesAt(models, h.job, clock / seconds + h.phase),
          slope: [0, 0] as [number, number],
          tall: 1,
          riding: false,
        };
      });
    },
  };
}
export type Crews = ReturnType<typeof crews>;
