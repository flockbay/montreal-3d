import { bicycleHubs } from "../bicycleShapes.ts";
import { ease, turnBetween } from "../driving/springs.ts";
import type { Point } from "../geo.ts";
import { passage, type Ways } from "./stroll.ts";

/** What the hands and the feet of a rider ask for, from -1 to 1: pedals or brakes, and the bars to the right. */
export type Riding = { ahead: number; aside: number; sprint: boolean };
/** Metres a second that someone keeps up on flat ground, and in a sprint. */
export const speeds = { cruise: 6.6, sprint: 10.8 };
const gravity = 9.81,
  girth = 0.26,
  base = bicycleHubs.front - bicycleHubs.rear,
  /** A little more than a kerb. */
  climb = 0.16,
  hop = 2.4,
  /** The most that the tyres hold in a bend. */
  most = 0.6;
const between = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** A bicycle with someone on it, which rolls along its wheels and leans into its bends. */
export function cycler(x: number, z: number, heading: number, ways: Ways) {
  const me = {
    x,
    y: 0,
    z,
    heading,
    pace: 0,
    turning: 0,
    rise: 0,
    airborne: false,
  };
  const pass = passage(ways, girth, climb);
  const hub = (at: number): Point => [me.x + Math.cos(me.heading) * at, me.z - Math.sin(me.heading) * at];
  let slope = 0,
    lean = 0,
    foot = 1,
    look = 0,
    rolled = 0,
    pedalled = 0;
  const heights = [bicycleHubs.rear, bicycleHubs.front].map((at) => ways.floor(...hub(at), ways.floor(x, z, Infinity)));
  me.y = (heights[0] + heights[1]) / 2;
  const { rear, front } = bicycleHubs,
    middle = (front + rear) / 2;

  /** Moves both wheels, each around what it meets. */
  function go(far: number, turn: number) {
    const ends = [hub(rear), hub(front)];
    const way = me.heading + turn;
    const [c, s] = [Math.cos(way), -Math.sin(way)];
    const [x, z] = [me.x + c * far, me.z + s * far];
    const [a, b] = [rear, front].map((at, k) => pass(ends[k], [x + c * at, z + s * at], heights[k], me.airborne));
    me.heading = turnBetween(0, Math.atan2(a[1] - b[1], b[0] - a[0]));
    me.x = (a[0] + b[0]) / 2 - Math.cos(me.heading) * middle;
    me.z = (a[1] + b[1]) / 2 + Math.sin(me.heading) * middle;
  }
  return {
    me,
    /** How the ground rises ahead, how far it leans to the right, and how far the left foot is down. */
    get slope() {
      return slope;
    },
    get lean() {
      return lean;
    },
    get foot() {
      return foot;
    },
    /** How far the head is turned to the left. */
    get look() {
      return look;
    },
    get rolled() {
      return rolled;
    },
    get pedalled() {
      return pedalled;
    },
    /** How far the front wheel points to the left. */
    get steer() {
      return between((me.turning * base) / Math.max(1.6, Math.abs(me.pace)), -0.5, 0.5);
    },
    jump() {
      if (me.airborne) return;
      me.airborne = true;
      me.rise = hop;
    },
    /** Goes on for a moment. Says how much speed it lost at once to something in the way. */
    advance(dt: number, { ahead, aside, sprint }: Riding) {
      const push = sprint && ahead >= 0 ? 1 : Math.max(0, ahead),
        // The same legs are slower uphill.
        top = (sprint ? speeds.sprint : speeds.cruise * Math.max(0.35, push)) * Math.max(0.35, 1 - 3.2 * Math.max(0, slope));
      if (!me.airborne) {
        // Hills and the wind take some of what the legs give.
        const pull = push && me.pace < top ? (sprint ? 3.6 : 2.6) * Math.min(1, (top - me.pace) / 1.4 + 0.2) : 0;
        const drag = me.pace > 0 ? 0.12 + 0.0022 * me.pace * me.pace : 0;
        const waits = !push && me.pace < 0.6;
        me.pace += (pull - drag - (waits ? 0 : gravity * 0.55 * slope)) * dt;
        // Feet walk it backwards.
        if (ahead < 0) me.pace = me.pace > 0.1 ? Math.max(0, me.pace + 6.2 * ahead * dt) : Math.max(-0.95, me.pace - 1.6 * dt);
        else if (waits) me.pace -= Math.sign(me.pace) * Math.min(Math.abs(me.pace), 1.8 * dt);
      }
      const fast = Math.abs(me.pace);
      const nimble = Math.min(2.3, Math.max(0.8, (fast / base) * 1.3), (gravity * Math.tan(most)) / Math.max(1, fast));
      me.turning += (-aside * nimble * (me.pace < -0.1 ? -1 : 1) - me.turning) * ease(me.airborne ? 1 : 6.5, dt);
      const from: Point = [me.x, me.z],
        was = me.heading,
        far = me.pace * dt,
        steps = Math.max(1, Math.ceil(Math.abs(far) / 0.12));
      for (let i = 0; i < steps; i++) go(far / steps, (me.turning * dt) / steps);
      let lost = 0;
      if (dt > 0 && far) {
        const done = Math.max(0, ((me.x - from[0]) * Math.cos(was) - (me.z - from[1]) * Math.sin(was)) / far) * fast;
        if (done < fast * 0.92) {
          lost = fast - done;
          me.pace = Math.sign(me.pace) * done;
        }
      }
      rolled += me.pace * dt;
      // Nobody's legs go round faster than this, so there is another gear.
      if (push && me.pace > 0) pedalled += Math.min(me.pace, 6.9) * dt;

      const floors = [rear, front].map((at, k) => ways.floor(...hub(at), Math.max(heights[k], me.y)));
      const floor = (floors[0] + floors[1]) / 2;
      if (me.airborne || floor < me.y - 0.45) {
        me.airborne = true;
        me.rise -= gravity * dt;
        me.y += me.rise * dt;
        heights.fill(me.y);
        if (me.rise <= 0 && me.y <= floor) {
          Object.assign(me, { y: floor, rise: 0, airborne: false });
          heights.splice(0, 2, ...floors);
        }
      } else {
        for (const k of [0, 1]) heights[k] += (floors[k] - heights[k]) * ease(6 + 3.5 * fast, dt);
        me.y = (heights[0] + heights[1]) / 2;
      }
      slope += ((me.airborne ? 0.06 : between((heights[1] - heights[0]) / base, -0.5, 0.5)) - slope) * ease(18, dt);

      const stands = fast < 0.45 && !push;
      foot += between(Number(stands) - foot, -4 * dt, 4 * dt);
      // A foot on the ground takes some of the weight.
      const wanted = stands || foot > 0.8 ? -0.13 : between(-Math.atan((me.pace * me.turning) / gravity), -most, most);
      lean += (wanted - lean) * ease(7, dt);
      look += (between(me.turning * 0.35, -0.6, 0.6) - look) * ease(6, dt);
      return lost;
    },
  };
}
export type Cycler = ReturnType<typeof cycler>;
