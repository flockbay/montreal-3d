import type { Point } from "../geo.ts";
import { blind, walkLeft } from "./lights.ts";
import { onWay, type Footway, type Footways, type Onward } from "./footways.ts";
import { turnBetween } from "./path.ts";
import type { Round } from "./traffic.ts";

export type Move = "walk" | "idle" | "run" | "ride" | "sit" | "talk" | "phone";
export type Walker = {
  slot: number;
  /** Which of the people it is. */
  who: number;
  way: Footway;
  back: boolean;
  /** The crossing that it waits for. */
  next?: Onward;
  /** The rest of a crossing in several legs. */
  then?: Onward;
  /** Metres along the way, and metres per second when nothing hinders. */
  s: number;
  pace: number;
  /** Metres to the right of the middle of the way. */
  side: number;
  /** Where its way was, and how far it was driven off it. */
  hx: number;
  hz: number;
  dx: number;
  dz: number;
  x: number;
  z: number;
  heading: number;
  /** What it does, since when, and what it did before. */
  move: Move;
  since: number;
  before: Move;
  /** Metres or seconds into the movement. */
  gone: number;
  waits: number;
  /** Seconds that a fright still lasts. */
  fright: number;
  /** Stands there for good, like at a bus stop. */
  stays: boolean;
  /** What it does while it stays or waits. */
  rest: Move;
  /** Who it walks along with, and how many metres to the left of them and behind them. */
  mate?: Walker;
  abreast: number;
  behind: number;
  /** The people it stands and talks with, whom others go around as one. */
  circle?: readonly Walker[];
  /** How fast it went a moment ago. */
  went: number;
};

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** People on the sidewalks. They mind the lights, and jump aside for a car. */
export function walkers(
  ways: Footways,
  luck: () => number = Math.random,
  /** Whether someone can step straight from one place to another. */
  free: (from: Point, to: Point) => boolean = () => true,
) {
  const all = new Set<Walker>();

  function onwards(w: Walker): Onward {
    if (w.then) return w.then;
    const id = w.way.ends[w.back ? 0 : 1];
    const choices = ways
      .from(id)
      .filter(({ way }) => way !== w.way)
      .map((o) => ({
        ...o,
        weight: o.way.across ? 0.8 : o.way.path.long < 34 ? 1.4 : 1,
      }));
    if (!choices.length) return { way: w.way, back: !w.back };
    let pick = luck() * choices.reduce((sum, c) => sum + c.weight, 0);
    return choices.find((c) => (pick -= c.weight) <= 0) ?? choices[0];
  }
  /** Whether a walker sets out across a street now. */
  function crosses({ way, pace }: Walker, back: boolean, clock: number, rounds: Round[]) {
    const { turn, group } = way.across!;
    const long = way.path.long;
    if (turn && !blind(turn)) return walkLeft(turn, 1 - group, clock) > long / (pace * 1.1);
    const [ax, az] = onWay(way, 0, back),
      [bx, bz] = onWay(way, long, back);
    return rounds.every((r) => {
      const pace = Math.hypot(r.vx, r.vz);
      if (pace < 1.2) return true;
      // How soon it reaches the line that the walker takes.
      const cross = r.vx * (bz - az) - r.vz * (bx - ax);
      if (Math.abs(cross) < 1e-6) return true;
      const t = ((ax - r.x) * (bz - az) - (az - r.z) * (bx - ax)) / cross,
        at = ((ax - r.x) * r.vz - (az - r.z) * r.vx) / cross;
      return t < 0 || t > 3.2 + (long / 1.4) * 0.6 || at < -0.25 || at > 1.25;
    });
  }
  function go(w: Walker, move: Move) {
    if (w.move === move) return;
    w.before = w.move;
    w.move = move;
    w.since = 0;
    w.gone = 0;
  }

  function step(w: Walker, dt: number, clock: number, rounds: Round[], threats: Round[]) {
    w.since += dt;
    let pace = w.stays ? 0 : w.pace;
    if (w.waits > 0) {
      w.waits -= dt;
      pace = 0;
    }
    // The way does not go on alone: who was held up comes back to it first.
    if (Math.hypot(w.dx, w.dz) > 2) pace = 0;
    // Hurries when still on the road.
    if (w.way.across) pace *= 1.15;
    const long = w.way.path.long;
    const { mate } = w;
    if (mate) {
      // Goes where the other one goes.
      Object.assign(w, { way: mate.way, back: mate.back, s: Math.max(0, mate.s - w.behind), side: mate.side - w.abreast });
      pace = mate.went;
    } else if (pace && w.s + pace * dt > long) {
      const next = w.next ?? onwards(w);
      const over = w.s + pace * dt - long;
      const was = { way: w.way, back: w.back };
      w.way = next.way;
      w.back = next.back;
      if (w.way.across && !crosses(w, w.back, clock, rounds)) {
        Object.assign(w, was);
        w.next = next;
        w.s = long;
        w.waits = 0.4 + luck() * 0.5;
        pace = 0;
      } else {
        w.next = undefined;
        w.then = next.then;
        w.s = over;
      }
    } else w.s += pace * dt;

    const here = onWay(w.way, w.s, w.back),
      there = onWay(w.way, w.s + 0.6, w.back);
    let way = Math.atan2(here[1] - there[1], there[0] - here[0]);
    const c = Math.cos(way),
      s = -Math.sin(way);
    // Off the line that everyone would take.
    const home: Point = [here[0] - s * w.side, here[1] + c * w.side];
    // Where the way turns at once, the walker takes a few steps to follow.
    const moved = Math.hypot(home[0] - w.hx, home[1] - w.hz),
      most = pace * dt * 1.3;
    if (moved > most + 1e-4) {
      w.dx -= (home[0] - w.hx) * (1 - most / moved);
      w.dz -= (home[1] - w.hz) * (1 - most / moved);
    }
    [w.hx, w.hz] = home;
    const x = home[0] + w.dx,
      z = home[1] + w.dz;
    let flee: Point | undefined;
    for (const r of threats) {
      const fast = Math.hypot(r.vx, r.vz);
      const ux = r.vx / fast,
        uz = r.vz / fast;
      const ahead = (x - r.x) * ux + (z - r.z) * uz,
        aside = (z - r.z) * ux - (x - r.x) * uz;
      if (ahead < -0.5 || ahead > fast * 1.5 + 1.5) continue;
      if (Math.abs(aside) > r.radius + 0.85) continue;
      const sign = aside < 0 ? -1 : 1;
      const out: Point = [-uz * sign, ux * sign];
      flee = free([x, z], [x + out[0] * 1.4, z + out[1] * 1.4])
        ? out
        : [-out[0], -out[1]];
      break;
    }
    if (flee) {
      w.dx += flee[0] * 4.6 * dt;
      w.dz += flee[1] * 4.6 * dt;
      w.fright = 0.7;
      way = Math.atan2(-flee[1], flee[0]);
      if (!w.stays) w.s = Math.max(0, w.s - pace * dt);
    } else if (w.fright > 0) {
      w.fright -= dt;
      if (!w.stays) w.s = Math.max(0, w.s - pace * dt);
      pace = 0;
    } else {
      const off = Math.hypot(w.dx, w.dz);
      if (off > 0.02) {
        const back = Math.min(off, (off > 0.7 ? 1.1 : 0.5) * dt) / off;
        if (off > 0.7) {
          way = Math.atan2(w.dz + s * pace * -1, -w.dx + c * pace);
          pace = Math.max(pace, 1.1);
        }
        w.dx -= w.dx * back;
        w.dz -= w.dz * back;
      }
    }
    const astray = !flee && Math.hypot(w.dx, w.dz) > 0.7;
    // Nobody walks through a car or through someone else.
    for (const r of rounds) {
      const dx = home[0] + w.dx - r.x,
        dz = home[1] + w.dz - r.z,
        room = r.radius + 0.3,
        square = dx * dx + dz * dz;
      if (square >= room * room || r.of === w || !square) continue;
      if (w.circle && (r.of === w.circle || w.circle.includes(r.of as Walker))) continue;
      // Those who go together walk close to each other.
      const theirs = (r.of as Walker | undefined)?.mate;
      if (mate ? r.of === mate || theirs === mate : theirs === w) continue;
      const d = Math.sqrt(square);
      // Two who meet pass each other on the right.
      const ux = dx / d + s * -0.35 * (pace ? 1 : 0),
        uz = dz / d + c * 0.35 * (pace ? 1 : 0);
      w.dx += ux * (room - d);
      w.dz += uz * (room - d);
      // Who was left behind on the other side of a car walks around it.
      if (astray) {
        w.dx -= (dz / d) * 1.3 * dt;
        w.dz += (dx / d) * 1.3 * dt;
      }
    }
    w.x = home[0] + w.dx;
    w.z = home[1] + w.dz;
    w.went = w.fright > 0 ? 0 : pace;
    w.heading += turnBetween(w.heading, way) * ease(flee ? 14 : 7, dt);
    if (flee) go(w, "run");
    else if (pace > 0.1) go(w, "walk");
    // A short pause in one's stride is no stop.
    else if (w.waits > 0.25 || w.stays || w.fright > 0) go(w, w.fright > 0 ? "idle" : w.rest);
    w.gone += w.move === "run" ? 4.6 * dt : w.move === "walk" ? pace * dt : dt;
  }

  return {
    all,
    add(
      slot: number,
      who: number,
      way: Footway,
      s: number,
      back: boolean,
    ): Walker {
      const [x, z] = onWay(way, s, back),
        [u, v] = onWay(way, s + 0.6, back);
      const heading = Math.atan2(z - v, u - x),
        side = 0.05 + luck() * 0.35;
      const hx = x + Math.sin(heading) * side,
        hz = z + Math.cos(heading) * side;
      const w: Walker = {
        slot,
        who,
        way,
        back,
        s,
        pace: 1.15 + luck() * 0.4,
        side,
        hx,
        hz,
        dx: 0,
        dz: 0,
        x: hx,
        z: hz,
        heading,
        move: "walk",
        before: "walk",
        since: 9,
        gone: luck() * 9,
        waits: 0,
        fright: 0,
        stays: false,
        rest: "idle",
        abreast: 0,
        behind: 0,
        went: 0,
      };
      all.add(w);
      return w;
    },
    /** Someone who waits at one place. */
    post(slot: number, who: number, [x, z]: Point, heading: number, rest: Move = "idle") {
      const c = Math.cos(heading),
        s = -Math.sin(heading);
      const spot: Footway = {
        path: {
          points: [
            [x, z],
            [x + c, z + s],
          ],
          at: [0, 1],
          long: 1,
        },
        ends: [-1, -1],
      };
      const w = this.add(slot, who, spot, 0, false);
      w.stays = true;
      w.side = 0;
      [w.hx, w.hz] = [w.x, w.z] = [x, z];
      w.move = w.before = w.rest = rest;
      return w;
    },
    /** Someone who walks along with another one. */
    join(slot: number, who: number, mate: Walker, abreast: number, behind: number) {
      const w = this.add(slot, who, mate.way, mate.s, mate.back);
      const c = Math.cos(mate.heading),
        s = -Math.sin(mate.heading);
      Object.assign(w, { mate, abreast, behind, side: mate.side - abreast });
      w.hx = w.x = mate.x + s * abreast - c * behind;
      w.hz = w.z = mate.z - c * abreast - s * behind;
      return w;
    },
    /** Makes one circle of people who stand and talk. */
    gather(circle: readonly Walker[]) {
      for (const w of circle) w.circle = circle;
    },
    leave(w: Walker) {
      all.delete(w);
      for (const o of all) if (o.mate === w) all.delete(o);
    },
    /**
     * Everyone goes on for a moment. `street` is what moves or stands there, and `threats` what
     * comes at people.
     */
    advance(dt: number, clock: number, street: Round[], threats: Round[]) {
      const circles = new Set([...all].flatMap(({ circle }) => (circle ? [circle] : [])));
      const rounds = [...street, ...[...all].map(partOf), ...[...circles].map(roundOf)];
      for (const w of all) step(w, dt, clock, rounds, threats);
    },
  };
}
export type Walkers = ReturnType<typeof walkers>;

const partOf = (w: Walker): Round => ({
  x: w.x,
  z: w.z,
  radius: 0.26,
  vx: 0,
  vz: 0,
  of: w,
});
/** The ground that people who talk take up together. */
const roundOf = (circle: readonly Walker[]): Round => {
  const x = circle.reduce((sum, w) => sum + w.x, 0) / circle.length,
    z = circle.reduce((sum, w) => sum + w.z, 0) / circle.length;
  const radius = Math.max(...circle.map((w) => Math.hypot(w.x - x, w.z - z))) + 0.2;
  return { x, z, radius, vx: 0, vz: 0, of: circle };
};
/** What drivers see of a walker: where they are, and on the road also where they will be. */
export function seenAs(w: Walker): Round[] {
  const c = Math.cos(w.heading) * w.pace,
    s = -Math.sin(w.heading) * w.pace;
  const moving = w.way.across && w.move === "walk";
  return (moving ? [0, 0.8, 1.6] : [0]).map((t) => ({
    x: w.x + c * t,
    z: w.z + s * t,
    radius: 0.35,
    vx: moving ? c : 0,
    vz: moving ? s : 0,
    of: w,
  }));
}
