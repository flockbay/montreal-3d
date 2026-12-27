import type { Build } from "../bicycleShapes.ts";
import { gear, type Ridden } from "../bustle/bicycles.ts";
import type { Moves, Pose, Worn } from "../bustle/moves.ts";
import { reachFor } from "../bustle/moves.ts";
import { balancing } from "../bustle/saddle.ts";
import { meets, sliding, type Toppled } from "../bustle/toppling.ts";
import type { Block } from "../bustle/tumble.ts";
import { ease, turnBetween } from "../driving/springs.ts";
import type { Point } from "../geo.ts";
import { cycler, type Cycler } from "./cycling.ts";
import type { Stroller, Ways, Wish } from "./stroll.ts";

/** A bicycle that stands in the street. Taking it gives a way to put it back. */
export type Cycle = { x: number; z: number; heading: number; build: Build; colour: string; take(): () => void };
/** One that the player has taken, whose place in the street stays empty until the game ends. */
type Own = Toppled & { lies: boolean; giveBack: () => void };
type Me = Stroller["me"];
type Stage = "walk" | "fetch" | "mount" | "ride" | "off";
type Spot = { x: number; z: number; heading: number };

/** Where someone stands who holds a bicycle: so far to its left. */
const side = 0.44,
  leaning = 0.1,
  /** Metres a second lost at once from which nobody stays in the saddle. */
  thrown = 4.4;
/** How many bicycles stay about that the player took. */
export const mostOwn = 6;
/** Where a bicycle is taken to be mounted: ahead, to the right, and turned to the left. */
const rooms: readonly [ahead: number, right: number, turn: number][] = [
  [0, 0, 0],
  [0, 0.7, 0],
  [0, -0.7, 0],
  [-1.5, 0, Math.PI / 2],
  [-1.5, 0, -Math.PI / 2],
  [-2, 0, 0],
  [0, 1.3, 0],
  [0, -1.3, 0],
  [2, 0, 0],
];
const smooth = (t: number) => t * t * (3 - 2 * t);
const from = ({ x, z, heading }: Spot, ahead: number, right: number): Point => {
  const c = Math.cos(heading),
    s = Math.sin(heading);
  return [x + ahead * c + right * s, z + right * c - ahead * s];
};

/** Takes bicycles that stand in the street, rides them and leaves them somewhere else. */
export function bicyclist(
  moves: Moves,
  own: Worn,
  ways: Ways,
  parked: (x: number, z: number, reach: number) => readonly Cycle[],
  cars: (x: number, z: number) => readonly Block[],
) {
  const pose = moves.pose(),
    balance = balancing(moves),
    leg = ["Thigh", "Calf", "Foot"].map((b) => moves.bone(`R ${b}`)) as [number, number, number],
    arm = ["UpperArm", "Forearm", "Hand"].map((b) => moves.bone(`R ${b}`)) as [number, number, number];
  const slide = sliding({ level: (x, z) => ways.floor(x, z, Infinity), hold: ways.hold, luck: Math.random });
  let all: Own[] = [],
    stage: Stage | undefined,
    t = 0,
    wanted: Cycle | undefined,
    bike: Own | undefined,
    wheels: Cycler | undefined,
    start: Spot & { roll: number } = { x: 0, z: 0, heading: 0, roll: 0 },
    ready: Spot = start,
    takes = 0,
    beside: Point = [0, 0],
    stops = false;

  /** Whether someone could stand there. */
  const free = ([x, z]: Point, room: number) => {
    const [u, v] = ways.hold(x, z, room);
    if (Math.hypot(u - x, v - z) > 0.06 || ways.shut(x, z)) return false;
    return !cars(x, z).some((car) => meets(car, x, z, room));
  };
  const clear = (at: Spot) => [-0.5, 0.5].every((k) => free(from(at, k, 0), 0.24));
  function readyFor(at: Spot): Spot {
    for (const [ahead, right, turn] of rooms) {
      const [x, z] = from(at, ahead, right),
        spot = { x, z, heading: at.heading + turn };
      if (clear(spot) && free(from(spot, 0, -side), 0.2)) return spot;
    }
    return at;
  }
  function begin(next: Stage) {
    stage = next;
    t = 0;
  }
  /** Lets go of the bicycle, which goes on by itself. */
  function drop(vx: number, vz: number) {
    if (bike) {
      const roll = bike.roll || (Math.random() < 0.5 ? -0.1 : 0.1);
      Object.assign(bike, { vx, vz, roll, lies: true, idle: true, steer: 0, spin: (Math.random() - 0.5) * 3, fall: Math.sign(roll) * 1.2, whirl: Math.hypot(vx, vz) });
    }
    bike = wheels = stage = undefined;
  }
  /** The saddle, with whoever sits in it. */
  function seated() {
    moves.read(moves.clips.ride, wheels!.pedalled / gear, pose);
    own.fit(pose);
    balance(pose, own, wheels!, wheels!.slope);
  }
  function follow(me: Me) {
    const { x, y, z, heading } = wheels!.me;
    Object.assign(bike!, { x, y, z, heading, slope: wheels!.slope, roll: wheels!.lean, rolled: wheels!.rolled, pedalled: wheels!.pedalled, steer: wheels!.steer });
    Object.assign(me, wheels!.me, { astride: true });
  }
  return {
    get stage() {
      return stage;
    },
    /** Everything that the player ever took, wherever it is now. */
    cycles: (): readonly Ridden[] => all,
    /** The nearest bicycle that nobody rides, with its middle at most so many metres away. */
    near(me: Me, reach: number): Cycle | undefined {
      const left = all.map(({ x, z, heading, look, giveBack }): Cycle => ({ x, z, heading, ...look!, take: () => giveBack }));
      const far = ({ x, z }: Cycle) => Math.hypot(x - me.x, z - me.z);
      return [...left, ...parked(me.x, me.z, reach)]
        .filter((c) => far(c) < reach && Math.abs(ways.floor(c.x, c.z, me.y) - me.y) < 0.6)
        .sort((a, b) => far(a) - far(b))[0];
    },
    /** Goes to a bicycle to ride it. */
    take(cycle: Cycle) {
      wanted = cycle;
      begin("walk");
    },
    /** Brakes to get off. */
    leave() {
      if (stage !== "ride") return false;
      return (stops = true);
    },
    jump() {
      if (stage === "ride") wheels!.jump();
    },
    slow(by: number) {
      if (wheels) wheels.me.pace *= by;
    },
    /** The one who rides is not in the saddle any more. */
    drop,
    /** Goes on with it for a moment. Says when it threw its rider off, and how fast they went. */
    advance(dt: number, wish: Wish, walker: Stroller): { pose?: Pose; share: number; hold: number; thrown?: number; stands?: boolean } {
      const { me } = walker;
      t += dt;
      const nothing = { share: 0, hold: 0 };
      if (stage === "walk") {
        const to = from(wanted!, 0, -side),
          far = Math.hypot(to[0] - me.x, to[1] - me.z);
        // Whoever pushes the stick has changed their mind.
        if (t > 0.35 && wish.push > 0.5) {
          stage = undefined;
          return nothing;
        }
        const close = Math.hypot(wanted!.x - me.x, wanted!.z - me.z) < 1.15;
        if (far > 0.2 && !(close && t > 2.2) && t < 4) {
          walker.advance(dt, { way: Math.atan2(me.z - to[1], to[0] - me.x), push: far < 1 ? 0.35 : 0.6, sprint: false });
          return nothing;
        }
        const { x, z, heading, build, colour } = wanted!;
        const giveBack = wanted!.take();
        const known = all.find((b) => b.giveBack === giveBack);
        bike = known ?? {
          ...{ slot: -1, x, y: ways.floor(x, z, me.y), z, heading, slope: 0, rolled: 0, pedalled: 0, look: { build, colour } },
          ...{ vx: 0, vz: 0, spin: 0, fall: 0, whirl: 0, roll: leaning, bent: 0, lies: false, giveBack },
        };
        Object.assign(bike, { lies: false, idle: true, bent: 0, vx: 0, vz: 0 });
        all = [...all.filter((b) => b !== known), bike];
        if (all.length > mostOwn) all.shift()!.giveBack();
        start = { x: bike.x, z: bike.z, heading: bike.heading, roll: bike.roll };
        ready = readyFor(start);
        takes = 0.3 + Math.hypot(ready.x - start.x, ready.z - start.z) * 0.6 + Math.abs(turnBetween(start.heading, ready.heading)) * 0.35 + Math.abs(start.roll) * 0.45;
        beside = [me.x, me.z];
        begin("fetch");
        me.pace = 0;
      }
      if (stage === "fetch") {
        const k = smooth(Math.min(1, t / takes));
        bike!.x = start.x + (ready.x - start.x) * k;
        bike!.z = start.z + (ready.z - start.z) * k;
        bike!.heading = start.heading + turnBetween(start.heading, ready.heading) * k;
        bike!.roll = start.roll * (1 - k);
        bike!.y = ways.floor(bike!.x, bike!.z, me.y);
        const [u, v] = from(bike!, 0, -side),
          // From wherever they stood they come to its side.
          left = Math.max(0, 1 - t / Math.min(takes, 0.5));
        const [x, z] = [u + (beside[0] - from(start, 0, -side)[0]) * left * left, v + (beside[1] - from(start, 0, -side)[1]) * left * left];
        me.pace = dt > 0 ? Math.min(1.6, Math.hypot(x - me.x, z - me.z) / dt) : 0;
        Object.assign(me, { x, z, y: ways.floor(x, z, me.y), turning: 0 });
        me.heading = turnBetween(0, me.heading + turnBetween(me.heading, bike!.heading) * ease(9, dt));
        if (t < takes) return { share: 0, hold: Math.min(1, t / 0.25) };
        wheels = cycler(bike!.x, bike!.z, bike!.heading, ways);
        beside = [me.x, me.z];
        stops = false;
        me.pace = 0;
        begin("mount");
      }
      if (stage === "mount" || stage === "off") {
        const whole = stage === "mount" ? 0.75 : 0.65,
          gone = Math.min(1, t / whole),
          k = smooth(stage === "mount" ? gone : 1 - gone);
        seated();
        follow(me);
        if (stage === "off") bike!.roll = wheels!.lean * k + leaning * (1 - k);
        // One leg swings over the wheel behind.
        const high = Math.sin(Math.PI * k),
          at = own.places(pose),
          j = leg[2] * 3;
        reachFor(pose, own, leg, [at[j] - 0.42 * high, at[j + 1] + 0.5 * high, at[j + 2] - 0.12 * high]);
        me.x = beside[0] + (me.x - beside[0]) * k;
        me.z = beside[1] + (me.z - beside[1]) * k;
        me.heading = turnBetween(0, bike!.heading);
        if (gone < 1) return { pose, share: k, hold: 1 - k };
        if (stage === "mount") {
          bike!.idle = false;
          begin("ride");
        } else {
          Object.assign(me, { astride: false, pace: 0, turning: 0, y: ways.floor(me.x, me.z, me.y) });
          Object.assign(bike!, { idle: true, steer: 0 });
          bike = wheels = stage = undefined;
          return { ...nothing, stands: true };
        }
      }
      const { ahead = 0, aside = 0, sprint } = wish;
      const pace = wheels!.me.pace;
      const lost = wheels!.advance(dt, stops ? { ahead: pace > 0.2 ? -1 : 0, aside, sprint: false } : { ahead, aside, sprint });
      follow(me);
      seated();
      if (lost > thrown) return { pose, share: 1, hold: 0, thrown: pace };
      if (stops && Math.abs(wheels!.me.pace) < 0.3 && !wheels!.me.airborne) {
        // Beside it wherever there is room, first on its left.
        const [left, right] = [from(bike!, 0, -side), from(bike!, 0, side)];
        beside = free(left, 0.2) || !free(right, 0.2) ? left : right;
        begin("off");
      }
      return { pose, share: 1, hold: 0 };
    },
    /** Holds the bars from beside it, with the right hand. */
    grip(body: Pose, share: number) {
      const at = own.places(body),
        j = arm[2] * 3;
      reachFor(body, own, arm, [0.2, 1.04, side - 0.25].map((v, i) => at[j + i] + (v - at[j + i]) * share) as [number, number, number]);
    },
    /** What nobody holds falls over when it is hit, and slides until it lies still. */
    tend(dt: number) {
      for (const b of all) {
        if (b === bike) continue;
        const near = cars(b.x, b.z);
        if (!b.lies) {
          const by = near.find((car) => meets(car, b.x, b.z, 0.3));
          if (!by) continue;
          Object.assign(b, { lies: true, vx: by.vx, vz: by.vz, whirl: 0, fall: b.roll < 0 ? -1 : 1 });
        }
        slide(b, dt, near);
      }
    },
    /** Everything goes back to where it was taken. */
    tidy() {
      for (const b of all) b.giveBack();
      all = [];
      bike = wheels = stage = undefined;
    },
  };
}
export type Bicyclist = ReturnType<typeof bicyclist>;
