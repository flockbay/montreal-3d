import type { Ground } from "./town.ts";

/** What a driver hears of the car, frame by frame. */
export type Gauges = {
  /** Turns of the engine per minute, with its idle and its red line. */
  turns: number;
  idling: number;
  redline: number;
  /** -1 backs up, 1 to 5 go ahead. */
  gear: number;
  shifting: boolean;
  /** How hard the engine pulls, from 0 to 1. */
  load: number;
  /** Speed ahead, in metres per second. */
  pace: number;
  /** How fast the tyres of each axle scrub over the ground, in metres per second. */
  slip: { front: number; rear: number };
  surface: Ground;
  /** 1 on a dry road, about half in snow. */
  grip: number;
  /** How hard something was hit, in metres per second. */
  knock: number;
  /** How hard the wheels went over a kerb, from 0 to 1. */
  kerb: number;
};

const tops = [0, 6, 12, 19, 27, 40],
  idling = 850,
  redline = 6300;

/** Reads the gauges off a car that only knows its speed, its throttle and its slide. */
export function gaugesOf() {
  const now: Gauges = {
    turns: idling,
    idling,
    redline,
    gear: 1,
    shifting: false,
    load: 0,
    pace: 0,
    slip: { front: 0, rear: 0 },
    surface: "road",
    grip: 1,
    knock: 0,
    kerb: 0,
  };
  let changing = 0;
  return function read(
    dt: number,
    pace: number,
    throttle: number,
    slide: number,
    surface: Ground,
    grip: number,
    knock: number,
  ) {
    const speed = Math.abs(pace);
    let gear = Math.max(1, Math.abs(now.gear));
    if (speed > tops[gear] * 0.95 && gear < tops.length - 1) gear++;
    else if (gear > 1 && speed < tops[gear - 1] * 0.75) gear--;
    if (pace < -0.5) gear = 1;
    if (gear !== Math.abs(now.gear)) changing = 0.2;
    changing = Math.max(0, changing - dt);
    const pulling = changing ? 0 : throttle;
    const turns = Math.max(
      idling + pulling * 1300,
      (Math.min(1, speed / tops[gear]) * redline * (gear > 1 ? 0.9 : 0.8)),
    );
    const ease = 1 - Math.exp(-dt * 14);
    now.turns += (turns - now.turns) * ease;
    now.load += (pulling - now.load) * ease;
    now.gear = pace < -0.5 ? -1 : gear;
    now.shifting = changing > 0;
    now.kerb =
      surface !== now.surface && speed > 1.5 ? Math.min(1, 0.25 + speed / 16) : 0;
    now.pace = pace;
    now.slip.rear = Math.max(0, slide - 0.6);
    now.surface = surface;
    now.grip = grip;
    now.knock = knock;
    return now;
  };
}
