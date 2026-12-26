import type { Body } from "../driving/car.ts";
import type { Point } from "../geo.ts";
import type { Ridden } from "./bicycles.ts";
import type { Mover, Round } from "./traffic.ts";
import { fade, gettingUp, rising, smooth, tumble, type Block, type Blow, type Lying, type Obstacles, type Tumble } from "./tumble.ts";
import { struck, type Move, type Walker } from "./walkers.ts";

type Vec = readonly [number, number, number];
/** How someone who fell is to be drawn: where the body lies, and how far a recording has taken over. */
export type Fall = { body: Tumble; clip?: string; share: number; got: number };
/** Something that was hit, for whoever hears, feels and sees it. */
export type Knock = {
  what: "body" | "bicycle" | "shoulder" | "player";
  x: number;
  z: number;
  /** Metres a second between the two. */
  speed: number;
  vx: number;
  vz: number;
  /** Whose voice is heard. */
  slot: number;
  woman?: boolean;
  /** The car that did it, and where it was hit. */
  car?: Body;
};
type Down = {
  w: Walker;
  body: Tumble;
  stage: "falls" | "lies" | "rises" | "sits";
  t: number;
  hard: boolean;
  /** How the body lay when it began to get up, and seconds that it stays there. */
  clip: "rise front" | "rise back";
  rest: number;
  /** Where the one is who did it. */
  by?: { x: number; z: number };
};
type Toppled = Ridden & { vx: number; vz: number; spin: number; fall: number; whirl: number; roll: number; bent: number };
type Victim = Pick<Walker, "x" | "z" | "slot">;
/** Something to look at. */
type Sight = { x: number; z: number; t: number; hard: boolean; victim: Victim; seen: Set<Walker>; close: number };

const gravity = 9.81;
/** Metres a second from which someone stays on the ground. */
export const heavy = 8.5;
/** How many bicycles stay in the street after a fall. */
export const mostFallen = 8;
/** Where in the recording of getting up from the back someone sits. */
const sitting = 0.34;
const flat: Lying = { ahead: 0, right: 0, high: 0.1, way: 0, up: 0 };

/** Where a point lies in a box on the ground, and how fast the box comes at it. */
function meets(b: Pick<Body, "x" | "z" | "heading" | "long" | "wide" | "vx" | "vz">, x: number, z: number, room: number) {
  const c = Math.cos(b.heading),
    s = -Math.sin(b.heading);
  const u = (x - b.x) * c + (z - b.z) * s,
    v = (z - b.z) * c - (x - b.x) * s;
  const p = b.long + room - Math.abs(u),
    q = b.wide + room - Math.abs(v);
  if (p <= 0 || q <= 0) return;
  const ahead = (b.vx * c + b.vz * s) * Math.sign(u),
    aside = (b.vz * c - b.vx * s) * Math.sign(v);
  // Someone deep in the box came in by the end that moves.
  const speed = Math.max(p < 1.4 ? ahead : 0, q < 0.45 ? aside : 0);
  // The nearest way out.
  const [e, f] = q < p ? [0, Math.sign(v) || 1] : [Math.sign(u) || 1, 0];
  return { speed, deep: Math.min(p, q), out: [c * e - s * f, s * e + c * f] as const };
}

/** What happens to people when something runs into them. */
export function mishaps(
  luck: () => number,
  {
    level,
    hold,
    joints,
  }: {
    level(x: number, z: number): number;
    hold(x: number, z: number, room: number): readonly [number, number];
    joints(shape: number): readonly Vec[];
  },
) {
  const downs = new Map<number, Down>(),
    sights: Sight[] = [];
  let toppled: Toppled[] = [],
    knocks: Knock[] = [],
    lies: Record<"front" | "back", Lying> = { front: flat, back: flat },
    beat = 0;

  function fall(w: Walker, tall: number, from: "stands" | "rides", velocity: readonly [number, number], blow: Blow, hard = false, by?: Down["by"]) {
    const place = { x: w.x, y: level(w.x, w.z), z: w.z, heading: w.heading, tall };
    const body = tumble(joints(w.who), place, from, velocity, blow);
    Object.assign(w, { down: true, alarm: undefined, watch: undefined, reel: undefined, leap: undefined, circle: undefined, mate: undefined });
    downs.set(w.slot, { w, body, stage: "falls", t: 0, hard, clip: "rise back", rest: hard ? 1.4 + luck() : 0.4 + luck() * 0.9, by });
  }
  /** Others look at what happened. */
  function show(victim: Victim, hard: boolean) {
    sights.push({ x: victim.x, z: victim.z, t: 0, hard, victim, seen: new Set(), close: 0 });
  }

  /** Finds the place and the way in which the recording takes over from the body. */
  function rise(d: Down) {
    const { w, body } = d;
    d.clip = body.up > 0 || d.hard ? "rise back" : "rise front";
    Object.assign(w, gettingUp(body, lies[d.clip === "rise back" ? "back" : "front"]));
    d.stage = "rises";
    d.t = 0;
  }
  function done(d: Down) {
    const { w } = d;
    downs.delete(w.slot);
    // Their way goes on from where they are.
    Object.assign(w, { down: false, dx: w.x - w.hx, dz: w.z - w.hz, limps: true, strays: true, before: "idle", move: "idle", since: 9, gone: 0 });
    const how: Move = d.by && luck() < 0.5 ? "angry" : "dust";
    const [x, z] = d.by && how === "angry" ? [d.by.x, d.by.z] : [w.x + Math.cos(w.heading), w.z - Math.sin(w.heading)];
    w.watch = { x, z, how, left: 2.6 + luck() * 2 };
  }
  function goOn(d: Down, dt: number, world: Obstacles) {
    const { w, body } = d;
    d.t += dt;
    if (d.stage === "falls" || d.stage === "lies") {
      body.advance(dt, world);
      [w.x, , w.z] = body.middle();
      if (d.stage === "falls" && (body.still > 0.25 || d.t > 6)) Object.assign(d, { stage: "lies", t: 0 });
      else if (d.stage === "lies" && d.t > d.rest) {
        // Whoever stays on the ground first turns over to sit up.
        const over = d.hard && body.up < 0.35 && d.t < d.rest + 2.5;
        body.roll(over ? 2.4 : 0);
        if (!over) rise(d);
      }
      return;
    }
    // Whoever is hit while they get up falls again.
    if (world.cars().some((car) => (meets(car, w.x, w.z, 0.3)?.speed ?? 0) > 1.2)) return void Object.assign(d, { stage: "falls", t: 0 });
    if (d.stage === "rises") {
      const share = shareOf(d);
      if (d.hard && share >= sitting) d.stage = "sits";
      else if (share >= 1) done(d);
    }
  }
  const shareOf = (d: Down) =>
    d.stage === "sits" ? sitting + Math.sin(d.t * 1.3) * 0.004 : Math.max(0, d.t - fade * 0.6) / rising[d.clip];

  /** A bicycle without anyone on it falls over and slides until it lies still. */
  function slide(b: Toppled, dt: number, cars: readonly Block[]) {
    const side = Math.sign(b.roll) || 1;
    if (Math.abs(b.roll) < 1.32) {
      b.fall += (gravity / 0.6) * Math.sin(b.roll + side * 0.12) * dt;
      b.roll += b.fall * dt;
      if (Math.abs(b.roll) >= 1.32) {
        b.roll = side * 1.32;
        // It bounces once.
        b.fall *= -0.22;
        if (Math.abs(b.fall) > 0.5) b.roll -= side * 0.01;
      }
    }
    for (const car of cars) {
      const hit = meets(car, b.x, b.z, 0.35);
      if (!hit) continue;
      const { deep, out } = hit;
      b.x += out[0] * deep;
      b.z += out[1] * deep;
      const into = Math.min(0, (b.vx - car.vx) * out[0] + (b.vz - car.vz) * out[1]);
      b.vx -= out[0] * into;
      b.vz -= out[1] * into;
      if (hit.speed > 0.3 && Math.hypot(b.vx, b.vz) < Math.hypot(car.vx, car.vz)) {
        b.spin += (luck() - 0.5) * 3;
        b.bent = Math.min(1, b.bent + hit.speed * 0.03);
      }
    }
    const speed = Math.hypot(b.vx, b.vz),
      slower = Math.max(0, speed - (Math.abs(b.roll) > 1 ? 4.6 : 1.5) * dt) / (speed || 1);
    b.vx *= slower;
    b.vz *= slower;
    b.spin *= 1 - Math.min(1, 2.2 * dt);
    const [x, z] = [b.x + b.vx * dt, b.z + b.vz * dt],
      [p, q] = hold(x, z, 0.3);
    if (p !== x || q !== z) b.vx = b.vz = 0;
    b.x = p;
    b.z = q;
    b.heading += b.spin * dt;
    b.y = level(b.x, b.z);
    // The wheels spin on in the air.
    b.whirl *= 1 - Math.min(1, 0.55 * dt);
    b.rolled += b.whirl * dt;
  }

  /** Those who saw it stop and stare, and after a bad fall some come closer to help. */
  function gather(all: Iterable<Walker>) {
    for (const sight of sights) {
      const { victim } = sight;
      sight.x = victim.x;
      sight.z = victim.z;
      if (sight.t < 0.4) continue;
      for (const w of all) {
        if (sight.seen.has(w) || w.down || w.safe || w.alarm || w.watch || w.reel || w.rest === "sit" || w.way.across) continue;
        const far = Math.hypot(w.x - sight.x, w.z - sight.z);
        if (far > (sight.hard ? 22 : 13) || luck() < 0.35) continue;
        sight.seen.add(w);
        const left = sight.hard ? 1e6 : 2.5 + luck() * 5;
        const pick = luck();
        let how: Move = pick < 0.3 ? "film" : "idle",
          to: Point | undefined;
        if (sight.hard && sight.close < 4) {
          // The first kneels down, the second calls for help.
          how = (["crouch", "call", "idle", "film"] as const)[sight.close];
          const room = [0.95, 1.7, 1.9, 3.2][sight.close++];
          const a = Math.atan2(w.z - sight.z, w.x - sight.x) + (luck() - 0.5) * 0.8;
          to = [sight.x + Math.cos(a) * room, sight.z + Math.sin(a) * room];
        }
        w.watch = { x: sight.x, z: sight.z, how, left, to };
      }
    }
  }

  return {
    downs: downs as ReadonlyMap<number, Down>,
    /** Whether anything has to be moved. */
    get busy() {
      return downs.size > 0 || toppled.length > 0;
    },
    learn(how: typeof lies) {
      lies = how;
    },
    fall,
    show,
    /** What was hit since the last question. */
    knocks() {
      const all = knocks;
      if (all.length) knocks = [];
      return all;
    },
    tell(knock: Knock) {
      knocks.push(knock);
    },
    /**
     * Whether a car runs into someone, by how much and to where it throws them. The car loses a
     * little of its speed.
     */
    hit(b: Body, x: number, z: number, vx: number, vz: number, room = 0.2): { blow: Blow; speed: number } | undefined {
      const met = meets({ ...b, vx: b.vx - vx, vz: b.vz - vz } as Body, x, z, room);
      if (!met || met.speed < struck) return;
      return { blow: { vx: b.vx, vz: b.vz, high: 0.55 }, speed: met.speed };
    },
    /** A bicycle falls, and goes on by itself. */
    topple(m: Mover, y: number, [vx, vz]: readonly [number, number], hard: number) {
      const side = m.rider?.lean ? Math.sign(m.rider.lean) : luck() < 0.5 ? -1 : 1;
      toppled.push({
        ...{ slot: m.slot, x: m.x, y, z: m.z, heading: m.heading, slope: 0, rolled: m.rolled },
        ...{ vx, vz, spin: (luck() - 0.5) * (1 + hard * 0.5), fall: side * (0.6 + hard * 0.12), whirl: m.pace },
        ...{ roll: side * 0.2 + (m.rider?.lean ?? 0), bent: Math.min(1, Math.max(0, hard - 3) * 0.12) },
      });
      if (toppled.length > mostFallen) toppled.shift();
    },
    bicycles: () => toppled as readonly Ridden[],
    /** Someone's fall, to be drawn. */
    of(slot: number): Fall | undefined {
      const d = downs.get(slot);
      if (!d) return;
      if (d.stage === "falls" || d.stage === "lies") return { body: d.body, share: 0, got: 0 };
      return { body: d.body, clip: d.clip, share: shareOf(d), got: smooth(d.stage === "sits" ? 1 : d.t / fade) };
    },
    /** Those who lie in the street are gone around. */
    *rounds(): Iterable<Round> {
      for (const { w, body, stage } of downs.values()) {
        if (stage === "rises" || stage === "sits") continue;
        for (const k of [5, 12, 13])
          yield { x: body.spots[k * 3], z: body.spots[k * 3 + 2], radius: 0.25, vx: 0, vz: 0, of: w };
      }
      for (const b of toppled) yield { x: b.x, z: b.z, radius: 0.6, vx: 0, vz: 0, of: b };
    },
    advance(dt: number, all: Iterable<Walker>, cars: (x: number, z: number) => readonly Block[]) {
      for (const d of [...downs.values()]) goOn(d, dt, { ground: level, hold, cars: () => cars(d.w.x, d.w.z) });
      for (const b of toppled) slide(b, dt, cars(b.x, b.z));
      for (const sight of sights) sight.t += dt;
      for (let i = sights.length - 1; i >= 0; i--) {
        const { victim, t, hard } = sights[i];
        if (hard ? !downs.has(victim.slot) : t > 6) sights.splice(i, 1);
      }
      if ((beat += dt) > 0.4) {
        beat = 0;
        if (sights.length) gather(all);
      }
    },
    /** Forgets someone who is gone, and what lies out of sight. */
    forget(slot: number) {
      const d = downs.get(slot);
      if (!d) return;
      for (const { victim, seen } of sights) if (victim === d.w) for (const w of seen) if (w.watch && w.watch.left > 100) w.watch.left = 1;
      downs.delete(slot);
    },
    clear(gone: (x: number, y: number, z: number) => boolean) {
      if (toppled.length) toppled = toppled.filter(({ x, y, z }) => !gone(x, y, z));
    },
    rest() {
      downs.clear();
      sights.length = 0;
      toppled = [];
      knocks = [];
    },
  };
}
export type Mishaps = ReturnType<typeof mishaps>;
