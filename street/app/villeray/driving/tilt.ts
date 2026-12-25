/** How a hard blow throws a car up on two of its wheels, and how it falls back. */
export type Tilt = {
  /** Slopes to the nose and to the right side, upwards positive, and how fast they grow. */
  pitch: number;
  pitching: number;
  roll: number;
  rolling: number;
  /** How high all four wheels are off the ground. */
  hop: number;
  rising: number;
};
export const tilt = (): Tilt => ({ pitch: 0, pitching: 0, roll: 0, rolling: 0, hop: 0, rising: 0 });

const gravity = 9.81;
/** A car stands on two wheels at most this steeply. It never falls over. */
const steepest = 0.5;
const within = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/** Takes a sudden change of speed, in metres per second ahead and to the left. */
export function toss(t: Tilt, ahead: number, left: number, tall: number) {
  const hard = Math.hypot(ahead, left);
  if (hard < 1.6) return;
  // The tyres hold on to the ground while the body goes, so the side it goes to dips.
  t.rolling = within(t.rolling + left * 0.24 * (tall / 1.5), 2.5);
  t.pitching = within(t.pitching + ahead * 0.095, 1.25);
  t.rising = Math.min(1.9, t.rising + Math.max(0, hard - 4) * 0.11);
}
/** Falls back for a moment. `half` and `track` are the ways from the middle to an axle and to a wheel. */
export function fall(t: Tilt, dt: number, half: number, track: number) {
  if (!t.pitch && !t.roll && !t.hop && !t.pitching && !t.rolling && !t.rising) return false;
  const high = 0.55;
  t.rising -= gravity * dt;
  t.hop += t.rising * dt;
  if (t.hop <= 0) {
    t.hop = 0;
    t.rising = t.rising < -1.4 ? -0.22 * t.rising : 0;
  }
  [t.roll, t.rolling] = tip(t.roll, t.rolling, dt, (gravity * track) / (track ** 2 + high ** 2));
  [t.pitch, t.pitching] = tip(t.pitch, t.pitching, dt, (gravity * half) / (half ** 2 + high ** 2));
  return true;
}
/** One way of tipping: the weight pulls it back over the wheels it stands on. */
function tip(at: number, speed: number, dt: number, pull: number): [number, number] {
  if (!at && !speed) return [0, 0];
  const side = Math.sign(at || speed);
  speed -= side * pull * dt;
  at += speed * dt;
  if (at * side <= 0) {
    // All wheels are down again, with a last small hop to the other side.
    return Math.abs(speed) > 0.5 ? [0, -0.2 * speed] : [0, 0];
  }
  if (Math.abs(at) > steepest) return [side * steepest, 0];
  return [at, speed];
}
/** How far the middle of a tilted car lies above where it stands on four wheels. */
export const lifted = (t: Tilt, half: number, track: number) =>
  t.hop + Math.abs(t.roll) * track + Math.abs(t.pitch) * half;
