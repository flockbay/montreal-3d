import type { Build } from "./builds.ts";
import type { Controls, Limp } from "./car.ts";
import type { Blow } from "./dents.ts";

/** What is wrong with a car, part by part. All go from 0, whole, to 1. */
export type Faults = {
  /** The engine, or the battery and motor of an electric car. At 1 it never runs again. */
  engine: number;
  radiator: number;
  /** How hot the engine is for want of water. */
  heat: number;
  /** The wheels with their axles, and their tyres: front right, front left, rear right, rear left. */
  corners: [number, number, number, number];
  tyres: [number, number, number, number];
  /** The headlights and tail lights, in the same order. */
  lamps: [number, number, number, number];
  steering: number;
  brakes: number;
  /** To which side the car goes under the brakes, from -1 to the right to 1 to the left. */
  brakePull: number;
  gearbox: number;
  /** The gear that it hangs in, or 0. */
  stuck: number;
  /** What brings the push to the wheels, and which axle goes without once it breaks. */
  shaft: number;
  lost: "front" | "rear";
  horn: number;
  radio: number;
  /** Seconds that something burns under the bonnet. */
  fire: number;
};
export const faultless = (): Faults => ({
  engine: 0,
  radiator: 0,
  heat: 0,
  corners: [0, 0, 0, 0],
  tyres: [0, 0, 0, 0],
  lamps: [0, 0, 0, 0],
  steering: 0,
  brakes: 0,
  brakePull: 0,
  gearbox: 0,
  stuck: 0,
  shaft: 0,
  lost: "rear",
  horn: 0,
  radio: 0,
  fire: 0,
});

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const isElectric = (build: Build) => build.gears === 1;
/** Whether the engine lies behind the seats. */
export const sternEngined = (build: Build) => build.nose > 0.55 && build.mass < 3 && !isElectric(build);
/** How much more a car takes than a sedan: heavy ones and those on long springs do, low ones do not. */
export const toughness = ({ mass, travel }: Build) =>
  clamp((mass / 1.6) ** 0.35 * (travel / 0.09) ** 0.5, 0.6, 2.3);
/** A change of speed that breaks nothing, in metres per second. */
const harmless = 3;
/** From here on an engine misfires, and further on it dies by itself. */
const misfires = 0.45,
  dying = 0.85;
/** How long a fire lasts, in seconds. */
const burning = 26;

const add = (f: Faults, part: "engine" | "radiator" | "steering" | "brakes" | "gearbox" | "shaft" | "horn" | "radio", by: number) =>
  (f[part] = Math.min(1, f[part] + by));

/** What a blow breaks behind the metal that it dents. */
export function wound(f: Faults, { x, z, dx, dz, speed, share }: Blow, [long, wide]: readonly number[], build: Build) {
  if (speed <= harmless) return;
  const hard = ((speed - harmless) / toughness(build)) ** 1.25 * share;
  const along = Math.abs(dx),
    across = Math.abs(dz),
    front = dx < 0 ? clamp((x / long - 0.4) * 2) * along : 0,
    rear = dx > 0 ? clamp((-x / long - 0.4) * 2) * along : 0;
  if (isElectric(build)) add(f, "engine", hard * 0.02 * (0.7 * (front + rear) + across));
  else {
    const [near, side] = sternEngined(build) ? [rear + 0.45 * front, x < 0] : [front, x > long * 0.2];
    add(f, "engine", hard * 0.015 * (near + (side ? 0.25 * across : 0)));
    add(f, "radiator", hard * 0.03 * front);
  }
  let wheels = 0,
    ahead = 0,
    turned = 0,
    pushed = 0;
  for (let i = 0; i < 4; i++) {
    const u = x - (i < 2 ? 0.6 : -0.6) * long,
      v = z - (i % 2 ? -wide : wide);
    const near = Math.exp(-(u * u + v * v) / 0.56);
    f.corners[i] = Math.min(1, f.corners[i] + hard * 0.035 * near);
    f.tyres[i] = Math.min(1, f.tyres[i] + hard * 0.07 * near);
    const past = x - (i < 2 ? long : -long),
      beside = z - (i % 2 ? -0.74 : 0.74) * wide;
    f.lamps[i] = Math.min(1, f.lamps[i] + hard * 0.06 * Math.exp(-(past * past + beside * beside) / 0.56));
    wheels += near;
    if (i < 2) ahead += near;
    turned += i % 2 ? near : -near;
    pushed += near * (i < 2 ? build.front : 1 - build.front);
  }
  add(f, "steering", hard * 0.02 * (ahead + 0.4 * front));
  add(f, "brakes", hard * 0.016 * (wheels + 0.4 * front));
  // The brake that was hit holds less, and the other side wins.
  f.brakePull = clamp(f.brakePull + hard * 0.02 * turned * -1, -1, 1);
  add(f, "gearbox", hard * 0.012 * (front * build.front + rear * (1 - build.front) + 0.3 * across));
  if (f.gearbox >= 0.6 && !isElectric(build)) f.stuck ||= speed > 20 ? 3 : 2;
  if (f.shaft < 1) f.lost = x > 0 ? "front" : "rear";
  add(f, "shaft", hard * 0.022 * pushed);
  add(f, "horn", hard * 0.022 * front);
  add(f, "radio", hard * 0.014);
  if (f.engine >= 1 && hard > 45) f.fire ||= burning;
}

/** Up to this speed any kerb leaves a wheel whole, in metres per second. */
export const rough = 22;
/** A wheel goes over a kerb at so many metres per second. */
export function kerbed(f: Faults, wheel: number, pace: number, build: Build) {
  const hard = (Math.abs(pace) - rough) / toughness(build);
  if (hard <= 0) return;
  f.corners[wheel] = Math.min(1, f.corners[wheel] + hard * 0.002);
  f.tyres[wheel] = Math.min(1, f.tyres[wheel] + hard * 0.004);
}

/** How bright a lamp still is at a moment: a loose one flickers. */
export const shining = (fault: number, clock: number) =>
  fault >= 1 ? 0 : fault > 0.5 && Math.sin(clock * 23) * Math.sin(clock * 7.3) > 0.9 - fault ? 0.15 : 1;

/** How far a wheel lets the body down, in metres. */
export const sag = (f: Faults, wheel: number) =>
  (f.tyres[wheel] >= 1 ? 0.06 : 0) + 0.035 * f.corners[wheel];

/** What the driver hears of it for once. */
export type Cue = "pop" | "stall" | "start" | "cough" | "die" | "crank";
/** How a car with faults behaves while someone drives it. */
export function ailing(
  build: Build,
  luck: () => number = Math.random,
  /** Whether the engine runs when someone gets in. */
  runs = true,
) {
  const limp: Limp = { running: runs, power: 1, brakes: 1, hold: [1, 1], drag: 0, stuck: 0, front: build.front };
  const asked: Controls = { pedal: 0, wheel: 0, handbrake: false };
  // Seconds until the next misfire or its end, until a stalled engine turns again, of the last cough.
  let next = 1,
    stalled = 0,
    coughing = 0,
    cranked = 0,
    turn = 0;
  const ails = {
    limp,
    /** Whether the engine runs, and whether it misses a beat right now. */
    running: runs,
    cut: false,
    cue: undefined as Cue | undefined,
    /** How many tyres are flat, and whether the worst one has just come round. */
    flat: 0,
    thump: false,
    /** How loudly the radiator boils. */
    hiss: 0,
    /** What is left of the horn. */
    horn: 1,
    /** Goes on for a moment. Gives back what the hands and feet still bring about. */
    advance(dt: number, f: Faults, to: Controls, pace: number, rolled: number, knock: number): Controls {
      const fast = Math.abs(pace),
        gas = Math.max(0, to.pedal);
      ails.cue = undefined;
      if (f.radiator >= 0.3 && ails.running) {
        f.heat = Math.min(1, f.heat + (dt * f.radiator * (0.35 + 0.65 * gas)) / 45);
        if (f.heat >= 1) f.engine = Math.min(1, f.engine + dt * 0.011);
      }
      // An engine this far gone breaks itself.
      if (f.engine >= dying && ails.running) f.engine = Math.min(1, f.engine + dt * 0.004 * (0.4 + gas));
      ails.hiss = ails.running || f.fire ? clamp((f.heat - 0.35) * 1.5) : Math.max(0, ails.hiss - dt * 0.06);

      ails.cut = false;
      if (f.engine >= 1) {
        stalled = 0;
        if (ails.running) {
          if (!coughing) {
            ails.cue = "cough";
            // A blow that breaks everything leaves no time for it.
            coughing = knock > 14 ? 0.05 : 1.3;
            if (!isElectric(build) && f.heat >= 1) f.fire ||= burning;
          }
          ails.cut = Math.sin(coughing * 23) > -0.2;
          if ((coughing = Math.max(0, coughing - dt)) === 0) {
            ails.running = false;
            ails.cue = "die";
          }
        } else if (Math.abs(to.pedal) > 0.2 && fast < 3) {
          if ((cranked -= dt) < 0) {
            cranked = 2.6;
            ails.cue = "crank";
          }
        }
      } else if (stalled) {
        if ((stalled = Math.max(0, stalled - dt)) === 0) {
          ails.running = true;
          ails.cue = "start";
        }
      } else {
        ails.running = true;
        coughing = 0;
        const worn = clamp((f.engine - misfires) / (1 - misfires));
        if (worn) {
          next -= dt * (0.4 + 0.6 * gas);
          if (next < 0) {
            ails.cut = true;
            if (next < -0.05 - 0.16 * worn) {
              next = (0.25 + 1.5 * luck()) * (1.25 - worn);
              ails.cue = "pop";
              // Now and then it does not catch itself.
              if (f.engine > 0.72 && luck() < 0.09) stall();
            }
          }
          if (knock > 6 && f.engine > 0.6) stall();
        }
      }
      function stall() {
        ails.running = false;
        ails.cue = "stall";
        stalled = 1.5 + luck();
      }

      let flat = 0;
      for (const t of f.tyres) if (t >= 1) flat++;
      ails.flat = flat;
      const round = Math.floor(rolled / 2.1);
      ails.thump = flat > 0 && round !== turn && fast > 0.8;
      turn = round;
      ails.horn = f.horn >= 1 ? 0 : 1 - 0.6 * f.horn;

      const [fr, fl, rr, rl] = f.corners,
        [a, b, c, d] = f.tyres.map((t) => Number(t >= 1));
      limp.running = ails.running;
      limp.power = ails.cut
        ? 0
        : (1 - 0.65 * clamp((f.engine - 0.2) / 0.7)) * (f.heat > 0.8 ? 0.8 : 1);
      limp.brakes = 1 - 0.6 * f.brakes;
      limp.hold[0] = 1 - 0.15 * (a + b) - 0.08 * (fr + fl);
      limp.hold[1] = 1 - 0.15 * (c + d) - 0.08 * (rr + rl);
      limp.drag = 0.9 * flat + 0.35 * (fr + fl + rr + rl);
      limp.stuck = f.stuck;
      limp.front = build.front;
      if (f.shaft >= 1) {
        if (build.front > 0 && build.front < 1) limp.front = f.lost === "front" ? 0 : 1;
        else limp.power *= 0.5;
      }

      // The car goes to its worse side, the wheel has play, and a bent rim shakes it.
      const play = 0.3 * f.steering,
        held = Math.abs(to.wheel);
      const kept = held > play ? (Math.sign(to.wheel) * (held - play)) / (1 - play) : 0;
      const off = (fl - fr) * 0.16 + (rl - rr) * 0.05 + (b - a) * 0.12 + (d - c) * 0.04;
      const wobble = Math.max(fr, fl, 0.6 * Math.max(a, b)) * 0.045 * Math.sin(rolled / 0.33) * clamp((fast - 5) / 10);
      const braking = to.pedal < 0 && pace > 2 ? f.brakePull * 0.25 * -to.pedal : 0;
      asked.pedal = to.pedal;
      asked.handbrake = to.handbrake;
      asked.direct = to.direct;
      asked.press = to.press;
      asked.wheel = clamp(kept + (off + braking) * clamp(fast / 7) + wobble, -1, 1);
      return asked;
    },
  };
  return ails;
}
export type Ails = ReturnType<typeof ailing>;

/** The parts that the bar shows, in the order of its number. */
export const shown = [
  "engine",
  "front right wheel",
  "front left wheel",
  "rear right wheel",
  "rear left wheel",
  "steering",
  "brakes",
  "gearbox",
] as const;
export type Part = (typeof shown)[number];
const graded = (v: number, some: number, much: number) => (v >= much ? 2 : v >= some ? 1 : 0);
/** What is hurt and how badly as one number, which only changes when the sign in the bar does. */
export function signOf(f: Faults) {
  let sign = Math.max(graded(f.engine, 0.3, dying), graded(f.radiator, 0.4, 9)),
    place = 1;
  const put = (level: number) => (sign += level * (place *= 3));
  for (let i = 0; i < 4; i++) put(f.tyres[i] >= 1 ? 2 : graded(f.corners[i], 0.3, 0.85));
  put(graded(f.steering, 0.35, 0.8));
  put(graded(f.brakes, 0.35, 0.8));
  put(f.stuck || f.shaft >= 1 ? 2 : graded(f.gearbox, 0.35, 0.6));
  return sign;
}
/** The hurt parts behind such a number, and how bad each is: 1 or 2. */
export const namesOf = (sign: number) =>
  shown.flatMap((part, i) => {
    const bad = Math.floor(sign / 3 ** i) % 3;
    return bad ? [{ part, bad }] : [];
  });
