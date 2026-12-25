import {
  body,
  coast,
  collide,
  drive,
  driven,
  rounds,
  speeds,
  type Body,
  type Controls,
} from "./car.ts";
import { bump } from "./obstacles.ts";
import type { DrivenTown } from "./town.ts";

type Vec = [x: number, y: number, z: number];
/** The cars of the district, by their number. A row holds x, y, z, heading, model, look and two slopes. */
export type Fleet = {
  nearby(x: number, z: number, limit: number): number[];
  row(car: number): Float32Array;
  halves: [long: number, wide: number][];
};
/** What the drawing of the driven car needs beside its place. */
export type Helm = {
  steer: number;
  rolled: number;
  braking: boolean;
  /** How far each wheel is pushed up, in metres: front right and left, rear right and left. */
  travel?: [number, number, number, number];
};

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const turnBetween = (from: number, to: number) => {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};

const roomOf = (fleet: Fleet, car: number) =>
  fleet.halves[Math.floor(fleet.row(car)[4])];

/** The car to take from a place: a near one, sooner with free road ahead of it. */
export function carToTake(
  fleet: Fleet,
  x: number,
  z: number,
  reach: number,
  /** Whether a car there can set off: it stands on the road. */
  onRoad: (x: number, z: number) => boolean = () => true,
) {
  let best: number | undefined,
    least = Infinity;
  const near = fleet.nearby(x, z, reach + 12);
  for (const car of near) {
    const [u, , v, heading] = fleet.row(car);
    const away = Math.hypot(u - x, v - z);
    if (away > reach) continue;
    const c = Math.cos(heading),
      s = -Math.sin(heading);
    const blocked = near.some((other) => {
      const [p, , q] = fleet.row(other);
      const ahead = (p - u) * c + (q - v) * s,
        aside = (q - v) * c - (p - u) * s;
      return other !== car && ahead > 2 && ahead < 9 && Math.abs(aside) < 1.6;
    });
    const cost = away + (blocked ? 25 : 0) + (onRoad(u, v) ? 0 : 80);
    if (cost < least) {
      least = cost;
      best = car;
    }
  }
  return best;
}

/** Someone at the wheel of one of the parked cars. */
export function ride(
  fleet: Fleet,
  car: number,
  town: DrivenTown,
  /** 1 on a dry road. */
  hold: () => number,
  /** The speed of a car that someone else drives. */
  speedOf: (car: number) => readonly [number, number] | undefined = () =>
    undefined,
) {
  const bodyOf = (n: number): Body => {
    const [x, , z, heading] = fleet.row(n);
    const b = body(x, z, heading, ...roomOf(fleet, n));
    [b.vx, b.vz] = speedOf(n) ?? [0, 0];
    return b;
  };
  const me = driven(bodyOf(car));
  /** Other cars that were hit and still move. */
  const pushed = new Map<number, Body>();
  const lean = { ahead: 0, aside: 0 };
  let gaze = me.heading,
    glance = 0,
    tilt = 0,
    idle = Infinity,
    share = 1;

  /** Sets a car on its wheels where its body is. */
  function seat(n: number, b: Body, dt: number, ahead = 0, aside = 0) {
    const row = fleet.row(n);
    const c = Math.cos(b.heading),
      s = -Math.sin(b.heading);
    const wheel = (u: number, v: number) =>
      town.level(b.x + c * u - s * v, b.z + s * u + c * v);
    const u = b.long * 0.6,
      v = b.wide * 0.8;
    const [fr, fl, br, bl] = [
      wheel(u, v),
      wheel(u, -v),
      wheel(-u, v),
      wheel(-u, -v),
    ];
    const follow = ease(16, dt);
    row[0] = b.x;
    row[1] += ((fr + fl + br + bl) / 4 + 0.004 - row[1]) * follow;
    row[2] = b.z;
    row[3] = b.heading;
    row[6] += ((fr + fl - br - bl) / (4 * u) + ahead - row[6]) * follow;
    row[7] += ((fr + br - fl - bl) / (4 * v) + aside - row[7]) * follow;
  }

  return {
    car,
    me,
    pushed,
    get helm(): Helm {
      return { steer: me.steer, rolled: me.rolled, braking: me.braking };
    },
    /** Speed ahead, in metres per second. */
    get pace() {
      return speeds(me)[0];
    },
    /** Turns the head, in radians to the left and upwards. */
    look(aside: number, up: number) {
      glance += aside;
      tilt = Math.max(-0.25, Math.min(0.75, tilt + up));
      idle = 0;
    },
    /** Goes on for a moment. Says how hard something was hit and which cars came to rest. */
    advance(dt: number, to: Controls) {
      town.approach(me.x, me.z);
      const under = town.under(me.x, me.z);
      const grass = under === "grass";
      const c = Math.cos(me.heading),
        s = -Math.sin(me.heading);
      const footing = {
        grip: hold() * (grass ? 0.62 : 1),
        drag: grass ? 1.6 : 0,
        slope:
          (town.level(me.x + c * 1.4, me.z + s * 1.4) -
            town.level(me.x - c * 1.4, me.z - s * 1.4)) /
          2.8,
      };
      // A kerb is a bump, not a hill.
      footing.slope = Math.max(-0.12, Math.min(0.12, footing.slope));
      const parked = new Map(
        fleet
          .nearby(me.x, me.z, 16)
          .filter((n) => n !== car && !pushed.has(n))
          .map((n) => [n, bodyOf(n)]),
      );
      const before = speeds(me)[0];
      let knock = 0;
      const steps = Math.max(1, Math.ceil(dt * 120)),
        step = dt / steps;
      for (let i = 0; i < steps; i++) {
        const [x, z] = [me.x, me.z];
        drive(me, to, footing, step);
        for (const b of pushed.values()) {
          coast(b, step);
          town.solid.meet(b);
        }
        knock = Math.max(knock, town.solid.meet(me));
        const wet = rounds(me).find(([u, v]) => town.closed(u, v));
        if (wet) {
          const away = Math.hypot(me.x - wet[0], me.z - wet[1]) || 1;
          const back: [number, number] = [
            (me.x - wet[0]) / away,
            (me.z - wet[1]) / away,
          ];
          me.x = x;
          me.z = z;
          knock = Math.max(knock, collide(me, undefined, wet, back, 0.01));
        }
        for (const [n, b] of parked)
          for (const mover of [me, ...pushed.values()]) {
            const { vx, vz } = b;
            const hit = bump(mover, b);
            if (!hit && b.vx === vx && b.vz === vz) continue;
            if (mover === me) knock = Math.max(knock, hit);
            parked.delete(n);
            pushed.set(n, b);
            break;
          }
        const movers = [...pushed.values()];
        movers.forEach((b, k) => {
          knock = Math.max(knock, bump(me, b));
          for (const other of movers.slice(k + 1)) bump(b, other);
        });
      }
      const pace = speeds(me)[0];
      // The nose dips under the brakes and the body leans out of a bend.
      const gain = Math.max(-12, Math.min(8, (pace - before) / dt || 0));
      const soft = ease(7, dt);
      lean.ahead += (gain * 0.0042 - lean.ahead) * soft;
      lean.aside +=
        (Math.max(-9, Math.min(9, me.spin * pace)) * 0.0075 - lean.aside) *
        soft;
      seat(car, me, dt, lean.ahead, lean.aside);
      const rested: number[] = [];
      for (const [n, b] of pushed) {
        seat(n, b, dt);
        if (Math.hypot(b.vx, b.vz) > 0.03 || Math.abs(b.spin) > 0.02) continue;
        pushed.delete(n);
        rested.push(n);
      }
      return { knock, rested, under };
    },
    /** Whether anything still moves. */
    get moving() {
      return (
        pushed.size > 0 ||
        Math.hypot(me.vx, me.vz) > 0.02 ||
        Math.abs(me.steer) > 0.002
      );
    },
    /** Where the camera flies behind the car, and what it looks at. */
    chase(dt: number): { eye: Vec; at: Vec } {
      const pace = speeds(me)[0];
      idle += dt;
      if (idle > 1.4 && Math.abs(pace) > 2) {
        const back = ease(2.4, dt);
        glance -= turnBetween(0, glance) * back;
        tilt -= tilt * back;
      }
      gaze += turnBetween(gaze, me.heading) * ease(3.4, dt);
      const way = gaze + glance;
      const [, y] = fleet.row(car);
      const tall = Math.max(0, me.long - 2.2);
      const far = 6.5 + tall * 2 + Math.min(2, Math.abs(pace) * 0.06),
        high = 2.55 + tall * 0.6;
      const flat = far * Math.cos(tilt * 0.9);
      const back: [number, number] = [
        me.x - Math.cos(way) * flat,
        me.z + Math.sin(way) * flat,
      ];
      const free = Math.max(0.2, town.solid.sight([me.x, me.z], back) - 0.06);
      share = free < share ? free : share + (free - share) * ease(4, dt);
      const x = me.x + (back[0] - me.x) * share,
        z = me.z + (back[1] - me.z) * share;
      const ground = town.level(x, z);
      return {
        eye: [
          x,
          Math.max(
            ground + 0.6,
            y + high + Math.sin(tilt) * far + (1 - share) * 1.2,
          ),
          z,
        ],
        at: [me.x + Math.cos(way) * 1.6, y + 1.2, me.z - Math.sin(way) * 1.6],
      };
    },
    /** Free ground beside the car, on the driver's side if there is room. */
    door(free: (x: number, z: number) => boolean): [number, number] {
      const c = Math.cos(me.heading),
        s = -Math.sin(me.heading);
      const side = me.wide + 0.75,
        end = me.long + 0.9;
      const spots: [number, number][] = [
        [0.3, -side],
        [0.3, side],
        [-end, 0],
        [end, 0],
      ].map(([u, v]) => [me.x + c * u - s * v, me.z + s * u + c * v]);
      return spots.find(([x, z]) => free(x, z)) ?? [me.x, me.z];
    },
  };
}
export type Ride = ReturnType<typeof ride>;
