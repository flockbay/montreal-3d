import type { Point } from "../geo.ts";
import { blind, walkLeft } from "./lights.ts";
import { onWay, type Footway, type Footways, type Onward } from "./footways.ts";
import { turnBetween } from "./path.ts";
import type { Round } from "./traffic.ts";

export type Move =
  | ("walk" | "idle" | "run" | "ride" | "sit" | "talk" | "phone")
  // Around a car that comes too close, or a fall.
  | ("back" | "bruised" | "dust" | "angry" | "call" | "film" | "crouch");
/** What someone does about a car that comes at them. */
type Alarm = {
  /** Seconds since they could see it, and since it is no danger any more. */
  t: number;
  calm: number;
  /** The way out, as a heading. */
  out: number;
  /** Steps back with the eyes on the car, instead of running. */
  back: boolean;
  dash: number;
  leapt?: boolean;
};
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
  /** How long it takes them to act, in seconds. */
  nerve: number;
  /** Children, and whoever has one with them, see a car in time and are quick. */
  safe?: boolean;
  alarm?: Alarm;
  /** Throws themselves out of the way, this fast. */
  leap?: Point;
  /** Pushed this way by someone, for so many seconds since. */
  reel?: { x: number; z: number; t: number; hard: number };
  /** Lies on the ground or gets up, and is moved by the fall. */
  down?: boolean;
  /** Something to look at, and what to do meanwhile, for so many seconds. They may walk closer to it. */
  watch?: { x: number; z: number; how: Move; left: number; to?: Point };
  /** Left their way, and walks straight back to it. */
  strays?: boolean;
  /** Walks this way since a fall. */
  limps?: boolean;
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

/** Whoever is touched by a car that is faster than this falls, in metres a second. */
export const struck = 2.4;
const strides: ReadonlySet<Move> = new Set(["walk", "run", "back", "bruised"]);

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

  /**
   * What comes at a place within so many seconds: on which side of its way that is, in how many
   * seconds it is there, how far it is to get clear, and the direction that it comes along.
   */
  function comes(x: number, z: number, threats: Round[], within: number) {
    let found: { side: 1 | -1; soon: number; need: number; from: Point } | undefined;
    for (const r of threats) {
      const fast = Math.hypot(r.vx, r.vz),
        ux = r.vx / fast,
        uz = r.vz / fast;
      const ahead = (x - r.x) * ux + (z - r.z) * uz,
        aside = (z - r.z) * ux - (x - r.x) * uz,
        soon = Math.max(0, ahead - r.radius) / fast;
      const need = r.radius + 0.75 - Math.abs(aside);
      if (ahead < -0.5 || ahead > fast * within + 1.5 || need < 0 || (found && found.soon <= soon)) continue;
      found = { side: aside < 0 ? (-1 as const) : (1 as const), soon, need, from: [ux, uz] };
    }
    return found;
  }

  function step(w: Walker, dt: number, clock: number, rounds: Round[], threats: Round[]) {
    w.since += dt;
    const [ox, oz] = [w.x, w.z];
    let pace = w.stays ? 0 : w.pace * (w.limps ? 0.62 : 1);
    if (w.alarm || w.watch || w.reel) pace = 0;
    if (w.waits > 0) {
      w.waits -= dt;
      pace = 0;
    }
    // The way does not go on alone: who was held up comes back to it first.
    if (w.strays || Math.hypot(w.dx, w.dz) > 2) pace = 0;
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
    // Everything here moves someone along the way their feet point, never sideways.
    const along = (heading: number, metres: number) => {
      w.dx += Math.cos(heading) * metres;
      w.dz -= Math.sin(heading) * metres;
    };
    let turns = 7,
      does: Move | undefined;
    const danger = comes(x, z, threats, w.safe ? 3 : 1.6);
    if (danger && !w.alarm) w.alarm = { t: 0, calm: 0, out: w.heading, back: false, dash: 0 };
    const { alarm, watch } = w;
    if (alarm || watch) w.strays = true;
    if (alarm) {
      alarm.t += dt;
      const acts = alarm.t > (w.safe ? 0.05 : w.nerve);
      if (danger) {
        const { side, soon, need, from } = danger;
        alarm.calm = 0;
        if (acts && !alarm.dash) {
          const out = (sign: number) => Math.atan2(-from[0] * sign, -from[1] * sign);
          let sign: number = side;
          const to = (sign: number): Point => [x - from[1] * sign * 1.4, z + from[0] * sign * 1.4];
          if (!free([x, z], to(sign)) && free([x, z], to(-sign))) sign = -sign;
          alarm.out = out(sign);
          // Whoever already looks at it from its side only steps back.
          alarm.back = need < 1.1 && soon > 0.5 && Math.cos(turnBetween(w.heading, alarm.out)) < -0.2;
        }
        if (acts) {
          alarm.dash = Math.min(alarm.back ? 2 : w.safe ? 5.4 : 4.4, alarm.dash + (w.safe ? 14 : 6.5) * dt);
          if (!w.safe && !alarm.leapt && need > 0.35 && soon < 0.5 && soon > 0.12) {
            alarm.leapt = true;
            if (w.nerve < 1) w.leap = [Math.cos(alarm.out) * 4, -Math.sin(alarm.out) * 4];
          }
        }
      } else {
        alarm.calm += dt;
        alarm.dash = Math.max(0, alarm.dash - 7 * dt);
        if (alarm.calm > 1 + w.nerve * 0.5) w.alarm = undefined;
      }
      if (alarm.dash > 0) {
        way = alarm.back ? alarm.out + Math.PI : alarm.out;
        turns = 15;
        const eases = Math.max(0, Math.cos(turnBetween(w.heading, way)));
        along(w.heading, alarm.dash * eases * dt * (alarm.back ? -1 : 1));
        does = alarm.back ? "back" : "run";
      } else {
        // Startled, they look at what comes, or after it.
        const near = threats.reduce<Round | undefined>(
          (best, r) => (!best || Math.hypot(r.x - x, r.z - z) < Math.hypot(best.x - x, best.z - z) ? r : best),
          undefined,
        );
        way = near ? Math.atan2(z - near.z, near.x - x) : w.heading;
        does = "idle";
      }
    } else if (w.reel) {
      const { reel } = w;
      reel.t += dt;
      // A few quick steps catch the push.
      const share = Math.max(0, 1 - reel.t / 0.55);
      w.dx += reel.x * reel.hard * share * dt;
      w.dz += reel.z * reel.hard * share * dt;
      way = w.heading;
      does = share ? "bruised" : "idle";
      w.strays = true;
      if (reel.t > 0.8) w.reel = undefined;
    } else if (watch) {
      watch.left -= dt;
      if (watch.left <= 0) w.watch = undefined;
      const [tx, tz] = watch.to ?? [x, z],
        far = Math.hypot(tx - x, tz - z);
      if (far > 0.3) {
        way = Math.atan2(z - tz, tx - x);
        along(w.heading, Math.min(far, 1.7 * dt) * Math.max(0, Math.cos(turnBetween(w.heading, way))));
        does = "walk";
      } else {
        way = Math.atan2(z - watch.z, watch.x - x);
        does = watch.how;
      }
    } else {
      const off = Math.hypot(w.dx, w.dz);
      if (off < 0.3) w.strays = false;
      if (off > 0.02) {
        let by = off > 0.7 ? 1.1 : 0.4;
        if (w.strays && off > 0.3) {
          // They first turn round, and then walk straight back.
          way = Math.atan2(w.dz, -w.dx);
          by = 1.25 * Math.max(0, Math.cos(turnBetween(w.heading, way)));
        }
        if (off > 0.7 || w.strays) pace = Math.max(pace, 1.1);
        const back = Math.min(1, (by * dt) / off);
        w.dx -= w.dx * back;
        w.dz -= w.dz * back;
      }
    }
    const astray = !w.alarm && Math.hypot(w.dx, w.dz) > 0.7;
    // Nobody walks through a car or through someone else.
    for (const r of rounds) {
      const dx = home[0] + w.dx - r.x,
        dz = home[1] + w.dz - r.z,
        room = r.radius + 0.3,
        square = dx * dx + dz * dz;
      if (square >= room * room || r.of === w || !square) continue;
      // A car that comes too fast is not walked around.
      if (!w.safe && Math.hypot(r.vx, r.vz) > struck) continue;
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
    w.went = does ? 0 : pace;
    const [mx, mz] = [w.x - ox, w.z - oz],
      fast = dt > 0 ? Math.hypot(mx, mz) / dt : 0;
    // The feet point where the body really goes.
    if (!does && !w.strays && pace > 0.1 && fast > 0.4 && fast < 4)
      way += Math.max(-1.2, Math.min(1.2, turnBetween(way, Math.atan2(-mz, mx))));
    w.heading += turnBetween(w.heading, way) * ease(turns, dt);
    if (does) go(w, does);
    else if (pace > 0.1) go(w, w.limps ? "bruised" : "walk");
    // A short pause in one's stride is no stop.
    else if (w.waits > 0.25 || w.stays) go(w, w.rest);
    w.gone += strides.has(w.move) ? Math.min(6, fast) * dt : dt;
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
        // Most are quick, and a few have their mind elsewhere.
        nerve: 0.18 + luck() ** 2 * 1.5,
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
      for (const w of all) if (!w.down) step(w, dt, clock, rounds, threats);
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
