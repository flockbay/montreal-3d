import { speeds, type Driven } from "./car.ts";
import { ease, spring, turnBetween } from "./springs.ts";
import type { DrivenTown } from "./town.ts";

type Vec = [x: number, y: number, z: number];
/** From behind, from closer, or from above the bonnet. */
export const views = ["far", "near", "bonnet"] as const;
export type View = (typeof views)[number];
/** Where the camera stands, what it looks at, the angle of its lens from top to bottom and how it leans. */
export type Shot = { eye: Vec; at: Vec; lens: number; lean: number };
/** Cars around the camera: their place, and how long, wide and tall they are. */
export type Bulk = [
  x: number,
  z: number,
  heading: number,
  long: number,
  wide: number,
  top: number,
];

const between = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));
const smooth = (low: number, high: number, v: number) => {
  const t = between((v - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Something that never jumps and never repeats soon. */
const sway = (t: number) =>
  0.6 * Math.sin(t) + 0.4 * Math.sin(t * 1.73 + 1.3);

/** The camera of someone who drives. */
export function follower(me: Driven, tall: number, town: DrivenTown) {
  let view: View = "far",
    glance = 0,
    tilt = 0,
    // Seconds since the driver last looked around.
    idle = Infinity,
    // Where a stick looks, for as long as it is held.
    held: [aside: number, up: number] | undefined,
    behind = false,
    backing = 0,
    rested = 0,
    trauma = 0,
    clock = 0,
    share = 1,
    calm = false;
  const way = spring(me.heading, 6.2, 1),
    round = spring(0, 4.6, 1),
    lead = spring(0, 5, 1),
    pull = spring(0, 3.4, 0.72),
    wide = spring(0, 3, 0.95),
    lift = spring(0, 5, 1);
  let height: number | undefined;
  const long = me.long;

  return {
    get view() {
      return view;
    },
    set view(to: View) {
      view = to;
    },
    /** Without shaking, for those it makes sick. */
    set calm(on: boolean) {
      calm = on;
    },
    /** Turns the head, in radians to the left and upwards. It stays there for a while. */
    look(aside: number, up: number) {
      glance += aside;
      tilt = between(tilt + up, -0.25, 0.9);
      idle = 0;
    },
    /** Looks as far as a stick is pushed, from -1 to 1 to the left and upwards, and back when it is let go. */
    lean(aside: number, up: number) {
      held = aside || up ? [aside, up] : undefined;
      if (held) idle = Infinity;
    },
    /** Looks back for as long as it is asked to. */
    behind(on: boolean) {
      behind = on;
    },
    /** Whether a stick still turns it. */
    get moving() {
      return Boolean(held);
    },
    /** Shakes for a moment, more after a harder blow. */
    shake(speed: number) {
      if (calm) return;
      trauma = Math.min(1, Math.max(trauma, speed * 0.062));
    },
    /** The next picture. `lie` is the body of the car: its height and its slope to the nose and the right. */
    follow(
      dt: number,
      lie: readonly [number, number, number],
      portrait: boolean,
      around: () => Bulk[],
    ): Shot {
      const [ahead, left] = speeds(me);
      const pace = Math.hypot(ahead, left);
      clock += dt;
      trauma = Math.max(0, trauma - dt * 1.9);

      // It follows where the car goes more than where its nose points, so a slide shows its flank.
      const slip = ahead > 1 ? between(Math.atan2(left, ahead), -1.3, 1.3) : 0;
      const along = me.heading + slip * 0.8 * smooth(2, 7, pace);
      way.follow(
        way.at + turnBetween(way.at, along),
        dt,
        // A narrow picture has no room for the car to swing aside.
        (portrait ? 7.5 : 5) + 2.6 * smooth(4, 22, pace),
      );
      // Backing up for a moment turns it round.
      rested = pace < 0.3 ? rested + dt : 0;
      if (ahead < -1.2) backing += dt;
      else if (ahead > 0.4 || rested > 1.2) backing = 0;
      const reversed = round.follow(Number(backing > 0.7), dt);

      idle += dt;
      if (held) {
        const quick = ease(9, dt);
        glance += (held[0] * 2.7 - glance) * quick;
        tilt += (between(held[1] * 0.75, -0.2, 0.75) - tilt) * quick;
      } else if (idle === Infinity || (idle > 1.4 && pace > 2)) {
        const back = ease(3.2, dt);
        glance = turnBetween(0, glance) * (1 - back);
        tilt *= 1 - back;
      }
      const turned = reversed * Math.PI + (behind ? Math.PI : 0);
      const bend =
        between(me.spin * 0.24, -0.2, 0.2) * (portrait ? 0.3 : 1) * smooth(1, 7, pace);
      const inward = lead.follow(bend * (1 - 2 * reversed), dt) * (behind ? 0 : 1);

      const rush = 1 - Math.exp(-Math.max(0, ahead) / 15);
      const shaking = trauma * trauma;
      const jolt = (n: number) => shaking * sway(clock * 41 + n * 11);
      const [y, pitch, roll] = lie;

      if (view === "bonnet") {
        // A tall flat front has no bonnet to look over.
        const flat = tall > 2.1;
        const u = long * (flat ? 1.02 : 0.46),
          h = tall * (flat ? 0.62 : 0.82);
        const nose = me.heading + glance + (behind ? Math.PI : 0) + inward * 0.5;
        const c = Math.cos(me.heading),
          s = -Math.sin(me.heading);
        const place = behind ? -long * 0.98 : u;
        const eye: Vec = [
          me.x + c * place,
          y + h + place * pitch + jolt(1) * 0.02,
          me.z + s * place,
        ];
        const down = pitch * 0.55 * Math.cos(glance) - 0.035 - tilt * 0.5 + jolt(2) * 0.012;
        return {
          eye,
          at: [eye[0] + Math.cos(nose) * 8, eye[1] + down * 8, eye[2] - Math.sin(nose) * 8],
          lens: (portrait ? 74 : 56) + 9 * wide.follow(rush, dt),
          lean: -roll * 0.6 * Math.cos(glance) + jolt(3) * 0.01,
        };
      }

      const near = view === "near";
      const facing = way.at + glance + turned;
      const back = near ? 3.1 : portrait ? 5.4 : 4.3;
      const far =
        back + long + pace * 0.03 + pull.follow(between(me.pull[0] * 0.1, -0.7, 0.75), dt);
      const up = tall + (near ? 0.42 : portrait ? 1.05 : 0.72) + Math.max(0, long - 2.6) * 0.15;
      const flat = far * Math.cos(between(tilt, 0, 1.2) * 0.9);
      const spot = town.solid.clear(
        me.x - Math.cos(facing) * flat,
        me.z + Math.sin(facing) * flat,
        0.4,
      );
      const seen = town.solid.sight([me.x, me.z], spot);
      const free = seen < 1 ? Math.max(0.2, seen - 0.06) : 1;
      share = free < share ? free : share + (free - share) * ease(3, dt);
      const x = me.x + (spot[0] - me.x) * share,
        z = me.z + (spot[1] - me.z) * share;
      // Over the roof of whatever else stands there.
      let over = 0;
      for (const [u, v, heading, l, w, top] of around()) {
        const c = Math.cos(heading),
          s = -Math.sin(heading);
        const p = Math.abs((x - u) * c + (z - v) * s) - l,
          q = Math.abs((z - v) * c - (x - u) * s) - w;
        const inside = 1 - smooth(0.3, 1.5, Math.max(p, q));
        over = Math.max(over, inside * (top + 0.4 - up));
      }
      height = height === undefined ? y : height + (y - height) * ease(9, dt);
      const above = height + up + lift.follow(Math.max(over, (1 - share) * 1.3), dt);
      const eye: Vec = [
        x,
        Math.max(town.level(x, z) + 0.5, above + Math.sin(tilt) * far) + jolt(1) * 0.05,
        z,
      ];
      // Level enough for the horizon to stand above the roof of the car.
      const slope = portrait ? 0.15 : near ? 0.055 : 0.07;
      const reach = 3;
      const fix = height + up - (far + reach) * slope;
      const point = facing + inward;
      const down = fix + (tall * 0.6 - fix + 0.3) * smooth(0, 0.5, Math.abs(tilt));
      return {
        eye,
        at: [
          eye[0] + (me.x - x) * Math.cos(inward) + Math.cos(point) * reach + (me.z - z) * Math.sin(inward),
          down + jolt(2) * 0.09,
          eye[2] + (me.z - z) * Math.cos(inward) - Math.sin(point) * reach - (me.x - x) * Math.sin(inward),
        ],
        lens: (portrait ? 66 : near ? 56 : 51) + (portrait ? 11 : 15) * wide.follow(rush, dt),
        lean: jolt(3) * 0.014,
      };
    },
  };
}
export type Follower = ReturnType<typeof follower>;
