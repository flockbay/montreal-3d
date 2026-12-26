import type { Fleet, Ride } from "../driving/ride.ts";
import type { Pile } from "../driving/pile.ts";
import { rounds, type Body } from "../driving/car.ts";
import { covers, type DrivenTown } from "../driving/town.ts";
import type { Point } from "../geo.ts";
import type { Figure } from "./crowd.ts";
import { gear, type Ridden } from "./bicycles.ts";
import type { Signal } from "./lights.ts";
import { footways, onWay, type Footway } from "./footways.ts";
import { pointAt } from "./path.ts";
import { framesAt, type PeopleModels } from "./peopleModels.ts";
import { streets, type Lane, type StreetPlan, type Works } from "./streets.ts";
import { swerve, traffic, type Mover, type Round } from "./traffic.ts";
import { seenAs, walkers, type Walker } from "./walkers.ts";

type Sees = (x: number, y: number, z: number, radius: number) => boolean;
/** How many go about at once around the viewer. */
export type Bustling = { cars: number; bicycles: number; people: number };
export const usual = (phone: boolean): Bustling =>
  phone
    ? { cars: 26, bicycles: 6, people: 24 }
    : { cars: 44, bicycles: 10, people: 46 };

/** Those who dress for the snow, and those who only come out in the sun. */
const lightly = new Set([
  "Female_Adult_01",
  "Female_Adult_12",
  "Female_Adult_17",
  "Male_Adult_01",
  "Male_Adult_08",
  "Male_Adult_16",
]);
/** A car that is hurt this much, from 0 to 1, does not drive on. */
const broken = 0.3;
const nowhere = 1e6;
const drivers = 260,
  strollers = 95;

/** The life in the streets around someone who drives: traffic, bicycles and people on foot. */
export function bustle(
  plan: StreetPlan & { buses: readonly (readonly number[])[]; islands: Point[][][] },
  fleet: Fleet,
  /** The cars that are on their way, not parked. */
  restless: number[],
  town: DrivenTown,
  many: Bustling,
  winter: () => boolean,
  luck: () => number = Math.random,
  /** Whether rented bicycles stand within so many metres. */
  docked: (x: number, z: number, room: number) => boolean = () => false,
  works?: Works,
) {
  const cell = 16;
  const key = (i: number, j: number) => i * 4096 + j;
  const parked = new Map<number, Float32Array[]>();
  const roving = new Set(restless);
  for (const n of fleet.nearby(0, 0, 5000)) {
    if (roving.has(n)) continue;
    const row = fleet.row(n);
    const k = key(Math.floor(row[0] / cell), Math.floor(row[2] / cell));
    const here = parked.get(k);
    if (here) here.push(row);
    else parked.set(k, [row]);
  }
  /** Whether a parked car, a rented bicycle or the works of a street stand within so many metres. */
  function taken(x: number, z: number, room: number) {
    if (docked(x, z, room) || works?.takes(x, z, room)) return true;
    const reach = 2.8 + room;
    for (let u = Math.floor((x - reach) / cell); u <= Math.floor((x + reach) / cell); u++)
      for (let v = Math.floor((z - reach) / cell); v <= Math.floor((z + reach) / cell); v++)
        for (const [p, , q, heading, model] of parked.get(key(u, v)) ?? []) {
          const dx = x - p,
            dz = z - q;
          if (dx * dx + dz * dz > reach * reach) continue;
          const [long, wide] = fleet.halves[Math.floor(model)];
          const c = Math.cos(heading),
            s = -Math.sin(heading);
          const a = Math.max(0, Math.abs(dx * c + dz * s) - long),
            b = Math.max(0, Math.abs(dz * c - dx * s) - wide);
          if (a * a + b * b < room * room) return true;
        }
    return false;
  }
  const raised = covers(plan.islands.map(([kerb]) => [kerb]));
  /** Whether a kerbed island is within so many metres. */
  const kerbed = (x: number, z: number, room: number) =>
    raised(x, z) ||
    raised(x + room, z) ||
    raised(x - room, z) ||
    raised(x, z + room) ||
    raised(x, z - room);
  const network = streets(plan, (x, z, room) => taken(x, z, room) || kerbed(x, z, room), works);
  const ways = footways(
    plan,
    network,
    town.paved,
    (x, z) => !town.solid.posted(x, z, 0.35) && !docked(x, z, 0.3) && !works?.takes(x, z, 0.3),
    works?.barred,
  );
  const cars = traffic(
    network,
    luck,
    (x, z) => town.under(x, z) === "road" && !taken(x, z, 1.02),
  );
  const people = walkers(ways, luck, (a, b) => town.solid.sight(a, b) === 1);

  // Where the cars stood before anyone drove.
  const home = new Map(restless.map((n) => [n, [...fleet.row(n)]]));
  const going = new Map<number, Mover>(),
    /** Cars that were pushed off their way, or left standing, and for how long. */
    dazed = new Map<number, { mover?: Mover; rested: number; parked?: boolean; kept?: boolean }>();
  // How many of the traffic stand around like that.
  let standing = 0;
  let spare: number[] = [],
    lanes: { lane: Lane; weight: number }[] = [],
    walks: Footway[] = [],
    /** Corners nearby whose ways on are still to be worked out. */
    corners: number[] = [],
    whole = 0,
    started = false;
  const centre = { x: Infinity, z: Infinity };
  const shown = new Map<number, [number, number]>();
  const honked = new Map<Mover, number>();
  const cyclists = new Map<number, number>();
  let models: PeopleModels | undefined;
  let waiting = new Map<string, Walker>();

  /** Sets a car on the road where its mover is. */
  function seat(m: Mover, dt: number) {
    const row = fleet.row(m.slot);
    const c = Math.cos(m.heading),
      s = -Math.sin(m.heading);
    const u = m.long * 0.6,
      v = m.wide * 0.8;
    const level = (a: number, b: number) =>
      town.level(m.x + c * a - s * b, m.z + s * a + c * b);
    const [front, back, right, left] = [level(u, 0), level(-u, 0), level(0, v), level(0, -v)];
    const follow = 1 - Math.exp(-14 * dt);
    row[0] = m.x;
    row[1] += ((front + back) / 2 + 0.004 - row[1]) * follow;
    row[2] = m.z;
    row[3] = m.heading;
    row[6] += ((front - back) / (2 * u) - (m.braking && m.pace > 0.5 ? 0.012 : 0) - row[6]) * follow;
    row[7] += ((right - left) / (2 * v) - row[7]) * follow;
    // The wheels turn and the lamps at the back light up.
    const turned = (m.rolled / (2 * Math.PI * 0.33)) % 1;
    row[4] = Math.floor(row[4]) + 0.01 + 0.98 * turned;
    row[5] = (row[5] % 32) + (m.braking ? 32 : 0);
  }
  function hide(n: number) {
    const row = fleet.row(n);
    fleet.marks?.mend(n);
    row[0] = row[2] = nowhere;
    row[4] = Math.floor(row[4]);
    row[5] %= 32;
  }
  /** Looks around for lanes and sidewalks where someone may come from. */
  function look(x: number, z: number) {
    if (Math.hypot(x - centre.x, z - centre.z) < 25) return;
    Object.assign(centre, { x, z });
    lanes = [];
    whole = 0;
    for (const lane of network.lanes) {
      if (lane.drive.long < 16) continue;
      const near = [0, 0.5, 1].some((t) => {
        const [u, v] = pointAt(lane.drive, lane.drive.long * t);
        return Math.hypot(u - x, v - z) < drivers;
      });
      if (!near) continue;
      const weight = lane.drive.long * (lane.main ? 2.6 : 1);
      whole += weight;
      lanes.push({ lane, weight });
    }
    walks = ways.near(x, z, strollers).filter(({ path }) => path.long > 6);
    corners = walks.flatMap(({ ends }) => ends);
  }
  /** Finds a place on the road that nobody looks at, or any place when life begins. */
  function placeFor(kind: "car" | "bicycle", x: number, z: number, sees: Sees | undefined) {
    let pick = luck() * whole;
    const found = lanes.find(({ weight }) => (pick -= weight) <= 0);
    if (!found) return;
    const { lane } = found;
    const line = kind === "car" ? lane.drive : lane.ride;
    const s = 4 + luck() * (line.long - 10);
    const [u, v] = pointAt(line, s);
    const away = Math.hypot(u - x, v - z);
    if (away > drivers || away < (sees ? 60 : 13)) return;
    if (sees && away < 235 && sees(u, town.level(u, v) + 1, v, 5)) return;
    for (const m of cars.movers)
      if (Math.abs(m.x - u) < 12 && Math.abs(m.z - v) < 12) return;
    for (const n of dazed.keys()) {
      const row = fleet.row(n);
      if (Math.hypot(row[0] - u, row[2] - v) < 12) return;
    }
    return { lane, s };
  }
  function dressed() {
    return models!.people
      .map(({ name }, who) => ({ name, who }))
      .filter(({ name }) => !winter() || !lightly.has(name))
      .map(({ who }) => who);
  }
  /** Someone who does not look like those nearby. */
  function someone(x: number, z: number) {
    const near = new Map<number, number>();
    for (const w of people.all)
      if (Math.hypot(w.x - x, w.z - z) < 60)
        near.set(w.who, (near.get(w.who) ?? 0) + 1);
    const choice = dressed()
      .map((who) => ({ who, seen: (near.get(who) ?? 0) + luck() * 0.9 }))
      .sort((a, b) => a.seen - b.seen);
    return choice[0].who;
  }
  let nextSlot = 0,
    beat = 1;

  function populate(x: number, z: number, sees: Sees | undefined) {
    const tries = sees ? 3 : 700;
    for (let k = 0; k < tries && going.size + Math.min(8, standing) < many.cars && spare.length; k++) {
      const place = placeFor("car", x, z, sees);
      if (!place) continue;
      const n = spare.pop()!;
      const row = fleet.row(n);
      const m = cars.add("car", n, fleet.halves[Math.floor(row[4])], place.lane, place.s);
      going.set(n, m);
      row[1] = town.level(m.x, m.z);
      row[6] = row[7] = 0;
      seat(m, 1);
    }
    if (!models) return;
    const riders = Math.round(many.bicycles * (winter() ? 0.3 : 1));
    for (let k = 0; k < tries && cyclists.size < riders; k++) {
      const place = placeFor("bicycle", x, z, sees);
      if (!place) continue;
      const slot = nextSlot++;
      const m = cars.add("bicycle", slot, [0.88, 0.3], place.lane, place.s);
      cyclists.set(slot, someone(m.x, m.z));
    }
    const strolling = Math.round(many.people * (winter() ? 0.75 : 1));
    for (let k = 0; k < tries && people.all.size < strolling && walks.length; k++) {
      const way = walks[Math.floor(luck() * walks.length)];
      const s = luck() * way.path.long;
      const [u, v] = onWay(way, s, false);
      const away = Math.hypot(u - x, v - z);
      if (away > strollers || away < (sees ? 30 : 6)) continue;
      if (sees && away < 80 && sees(u, town.level(u, v) + 1, v, 3)) continue;
      if ([...people.all].some((w) => Math.hypot(w.x - u, w.z - v) < 2)) continue;
      people.add(nextSlot++, someone(u, v), way, luck() < 0.5 ? s : way.path.long - s, luck() < 0.5);
    }
  }
  /** People who wait for the bus. */
  function atStops(x: number, z: number) {
    const now = new Map<string, Walker>();
    for (const [u, v, heading, shelter] of plan.buses) {
      if (Math.hypot(u - x, v - z) > strollers + 10) continue;
      const count = Math.floor(Math.abs(Math.sin(u * 7.1 + v * 3.3)) * 3);
      for (let k = 0; k < count; k++) {
        const name = `${u},${v},${k}`;
        let w = waiting.get(name);
        if (!w) {
          const c = Math.cos(heading),
            s = -Math.sin(heading);
          const a = shelter ? -0.5 : -0.35 - 0.3 * k,
            b = shelter ? 2 + k * 1.3 : 1 + k * 0.85;
          const spot: Point = [u + c * a - s * b, v + s * a + c * b];
          if (town.under(...spot) !== "walk" || !town.paved(...spot) || town.solid.posted(...spot, 0.3)) continue;
          w = people.post(nextSlot++, someone(...spot), spot, heading + (luck() - 0.5) * 1.2);
          w.gone = luck() * 20;
        }
        now.set(name, w);
      }
    }
    for (const [name, w] of waiting) if (!now.has(name)) people.leave(w);
    waiting = now;
  }

  function figureOf(w: Walker): Figure {
    const { moves } = models!.people[w.who];
    const tall = 0.95 + ((w.slot * 0.37) % 1) * 0.09;
    const rounds =
      w.move === "idle" || w.move === "ride"
        ? w.gone / moves.idle[1]
        : w.gone / (moves[w.move][0] * tall);
    let frames = framesAt(models!, w.move, rounds);
    const [last, since] = shown.get(w.slot) ?? [frames[0], 9];
    // One movement flows into the next.
    if (w.since < 0.28 && w.before !== w.move && since < 9)
      frames = [last, frames[2] < 0.5 ? frames[0] : frames[1], w.since / 0.28];
    else shown.set(w.slot, [frames[2] < 0.5 ? frames[0] : frames[1], 0]);
    return {
      who: w.who,
      x: w.x,
      y: town.level(w.x, w.z),
      z: w.z,
      heading: w.heading,
      frames,
      slope: [0, 0],
      tall,
      riding: false,
    };
  }

  return {
    clock: () => cars.clock,
    turns: network.turns,
    /** The signals that lie on the ground. Whoever comes to their crossings stops and takes turns. */
    darken(out: ReadonlySet<Signal>) {
      for (const turn of network.turns.values()) turn.dark = new Set(turn.signals.filter((s) => out.has(s)));
    },
    /** People come out once their shapes are there. */
    populateWith(shapes: PeopleModels) {
      models = shapes;
    },
    /** Life begins around a place. */
    start(x: number, z: number, driven?: number) {
      if (started) return;
      started = true;
      spare = [];
      for (const n of restless) {
        if (n === driven) dazed.set(n, { rested: -Infinity });
        else {
          hide(n);
          spare.push(n);
        }
      }
      look(x, z);
      populate(x, z, undefined);
    },
    /** How fast a car goes that someone runs into. */
    speedOf(n: number): [number, number] | undefined {
      const m = going.get(n);
      return m && [Math.cos(m.heading) * m.pace, -Math.sin(m.heading) * m.pace];
    },
    /** A car in the traffic stops for someone who comes to its door. It drives on when they don't. */
    halt(n: number) {
      const mover = going.get(n);
      if (!mover) return;
      cars.leave(mover);
      going.delete(n);
      dazed.set(n, { mover, rested: -4 });
    },
    /** The driver of a car gets out at a place, and walks away. Says whether there was one. */
    oust(n: number, [x, z]: Point) {
      this.halt(n);
      const state = dazed.get(n);
      if (!state?.mover) return false;
      state.mover = undefined;
      state.rested = -Infinity;
      if (!models) return true;
      let least = Infinity,
        best: { way: Footway; s: number; back: boolean } | undefined;
      for (const way of ways.near(x, z, 40))
        for (const back of [false, true])
          for (let s = 0; s < way.path.long; s += 1.5) {
            const [u, v] = onWay(way, s, back);
            const away = Math.hypot(u - x, v - z);
            if (way.across || away >= least) continue;
            least = away;
            best = { way, s, back };
          }
      if (!best) return true;
      const w = people.add(nextSlot++, someone(x, z), best.way, best.s, best.back);
      w.dx = x - w.hx;
      w.dz = z - w.hz;
      Object.assign(w, { x, z, waits: 0, move: "idle", before: "idle" });
      return true;
    },
    /**
     * Everyone goes on for a moment, around someone at the wheel or on foot. Says who loses their
     * patience.
     */
    advance(
      dt: number,
      x: number,
      z: number,
      ride: Ride | undefined,
      sees: Sees,
      /** The cars that were hit and slide. */
      pile: Pile | undefined = ride?.pile,
      /** What fell over and lies about. */
      lying: readonly Round[] = [],
    ) {
      if (models && people.all.size === 0 && !cyclists.size) {
        // The first people are there when they are first drawn.
        populate(x, z, undefined);
      }
      // Newcomers can wait a moment.
      if ((beat += dt) > 0.12) {
        beat = 0;
        look(x, z);
        populate(x, z, sees);
        if (models) atStops(x, z);
      }
      // One corner at a time, so that no frame waits for all of them.
      if (corners.length) ways.from(corners.pop()!);
      const others: Round[] = [],
        threats: Round[] = [];
      const stands = (
        b: Omit<Body, "spin" | "mass">,
        of: unknown,
      ) => {
        const { vx, vz, wide: radius } = b;
        for (const [u, v] of rounds(b as Body)) {
          const r = { x: u, z: v, radius, vx, vz, of };
          others.push(r);
          if (Math.hypot(vx, vz) > 1.6) threats.push(r);
        }
      };
      for (const r of lying) if (Math.hypot(r.x - x, r.z - z) < drivers) others.push(r);
      for (const [n, b] of pile?.awake ?? []) {
        stands(b, n);
        const m = going.get(n),
          state = dazed.get(n);
        if (m) {
          cars.leave(m);
          going.delete(n);
          dazed.set(n, { mover: m, rested: 0 });
        } else if (state) state.rested = Math.min(0, state.rested);
        else dazed.set(n, { parked: !roving.has(n), rested: 0 });
      }
      if (ride) {
        stands(ride.me, "player");
        const mover = going.get(ride.car);
        if (mover) {
          cars.leave(mover);
          going.delete(ride.car);
        }
        // It stays where its driver leaves it, for as long as the game goes on.
        if (!dazed.get(ride.car)?.kept)
          dazed.set(ride.car, { parked: !roving.has(ride.car), rested: -Infinity, kept: true });
      } else others.push({ x, z, radius: 0.35, vx: 0, vz: 0, of: "player" });
      standing = 0;
      for (const [n, state] of dazed) {
        const row = fleet.row(n);
        const away = Math.hypot(row[0] - x, row[2] - z);
        if (!state.parked && !state.kept) standing++;
        // Whoever cannot drive on puts the hazard lights on.
        const hurt = Boolean(state.mover) && (fleet.marks?.harm(n)?.total ?? 0) > broken;
        if (n !== ride?.car) row[5] = (row[5] % 32) + (state.mover ? (hurt && state.rested > 0.8 ? 64 : 32) : 0);
        if (n === ride?.car || pile?.awake.has(n)) continue;
        const [long, wide] = fleet.halves[Math.floor(row[4])];
        stands({ x: row[0], z: row[2], heading: row[3], long, wide, vx: 0, vz: 0 }, n);
        state.rested += dt;
        if (!state.kept && away > 120 && !sees(row[0], row[1], row[2], 5)) {
          dazed.delete(n);
          if (state.parked) pile?.restore(n);
          else {
            hide(n);
            spare.unshift(n);
          }
        } else if (state.mover && !hurt && state.rested > 3) {
          if (cars.rejoin(state.mover, row[0], row[2], row[3])) {
            going.set(n, state.mover);
            dazed.delete(n);
          } else state.rested = -5;
        }
      }

      const street = [...others];
      for (const m of cars.movers) for (const r of m.rounds) street.push(r);
      people.advance(dt, cars.clock, street, threats);
      for (const w of people.all) others.push(...seenAs(w));
      for (const m of cars.movers) if (m.kind === "bicycle") swerve(m, threats, dt);
      const gone = cars.advance(dt, others);
      const impatient: Mover[] = [];
      for (const m of [...cars.movers, ...gone]) {
        const away = Math.hypot(m.x - x, m.z - z);
        const left = gone.includes(m);
        const lost =
          away > drivers + 40 ||
          (m.stuck > 40 && away > 70 && !sees(m.x, town.level(m.x, m.z), m.z, 6));
        if (left || lost) {
          cars.leave(m);
          honked.delete(m);
          if (m.kind === "bicycle") cyclists.delete(m.slot);
          else {
            going.delete(m.slot);
            hide(m.slot);
            spare.unshift(m.slot);
          }
          continue;
        }
        if (m.kind === "car") {
          seat(m, dt);
          // It could not stop in time.
          if (pile && m.pace > 0.4)
            for (const n of dazed.keys()) {
              const row = fleet.row(n);
              if (n !== ride?.car && Math.abs(row[0] - m.x) < 6 && Math.abs(row[2] - m.z) < 6) pile.disturb(n, m.slot);
            }
        }
        if (m.blocker === "player" && m.stuck > (m.kind === "car" ? 2.5 : 1)) {
          const next = honked.get(m) ?? 0;
          if (cars.clock > next) {
            honked.set(m, cars.clock + 4 + luck() * 6);
            impatient.push(m);
          }
        }
      }
      for (const w of people.all)
        if (!w.stays && Math.hypot(w.x - x, w.z - z) > strollers + 25) {
          people.leave(w);
          shown.delete(w.slot);
        }
      return impatient;
    },
    /** Those on their way through the streets. */
    movers: cars.movers as ReadonlySet<Mover>,
    /** The cars to draw where they are now. */
    *moving() {
      yield* going.keys();
      yield* dazed.keys();
    },
    figures(): Figure[] {
      if (!models) return [];
      const all = [...people.all].map(figureOf);
      for (const m of cars.movers) {
        if (m.kind !== "bicycle") continue;
        const who = cyclists.get(m.slot)!;
        all.push({
          who,
          x: m.x,
          y: town.level(m.x, m.z),
          z: m.z,
          heading: m.heading,
          frames: framesAt(models, "ride", m.rolled / gear),
          slope: [0, 0],
          tall: 1,
          riding: true,
        });
      }
      return all;
    },
    bicycles(): Ridden[] {
      const all: Ridden[] = [];
      for (const m of cars.movers) {
        if (m.kind !== "bicycle" || !models) continue;
        const { x, z, heading, slot, rolled } = m;
        const c = Math.cos(heading) * 0.5,
          s = -Math.sin(heading) * 0.5;
        all.push({
          slot,
          x,
          y: town.level(x, z),
          z,
          heading,
          slope: town.level(x + c, z + s) - town.level(x - c, z - s),
          rolled,
        });
      }
      return all;
    },
    /** Everyone goes home, and the cars are where they were. */
    rest() {
      if (!started) return;
      started = false;
      for (const m of [...cars.movers]) cars.leave(m);
      for (const w of [...people.all]) people.leave(w);
      going.clear();
      dazed.clear();
      cyclists.clear();
      waiting.clear();
      shown.clear();
      honked.clear();
      centre.x = Infinity;
      for (const [n, row] of home) fleet.row(n).set(row);
    },
  };
}
export type Bustle = ReturnType<typeof bustle>;
