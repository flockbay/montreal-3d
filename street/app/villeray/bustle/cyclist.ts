import { turnBetween } from "./path.ts";
import type { Round } from "./traffic.ts";

/** How someone on a bicycle holds it. */
export type Balance = {
  /** How far the wheels point to the left of the lane. */
  yaw: number;
  /** How far the bicycle leans to the right. */
  lean: number;
  /** How far a foot is on the ground, from 0 to 1. */
  foot: number;
  /** How far the head is turned to the left, towards what comes. */
  look: number;
  /** Seconds since they noticed something, and seconds that they still mind it. */
  alert: number;
  minds: number;
  /** Where beside the lane they want to be. */
  to: number;
  was?: number;
};
export const upright = (): Balance => ({ yaw: 0, lean: 0, foot: 0, look: 0, alert: 0, minds: 0, to: 0 });
type Rolling = { x: number; z: number; heading: number; pace: number; aside: number };

const gravity = 9.81;
/** How far ahead in time someone sees that they are in the way, and how long it takes them to act. */
const horizon = 2.4;
const between = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/**
 * Steers and brakes out of the way of what comes, the way a bicycle can: it moves along its wheels
 * and leans into every bend. Says when the one who rides loses the balance. `nerve` is from 0 to 1.
 */
export function steer(m: Rolling, b: Balance, threats: readonly Round[], dt: number, nerve: number, free: (x: number, z: number) => boolean = () => true): boolean {
  const c = Math.cos(m.heading),
    s = -Math.sin(m.heading),
    lane = m.heading - b.yaw,
    [lc, ls] = [Math.cos(lane), -Math.sin(lane)];
  let soonest = horizon,
    push = 0,
    seen: number | undefined,
    wish = b.minds > 0 ? b.to : 0,
    need = 0;
  for (const r of threats) {
    const dx = m.x - r.x,
      dz = m.z - r.z;
    if (dx * dx + dz * dz > 4900) continue;
    const vx = r.vx - c * m.pace,
      vz = r.vz - s * m.pace,
      fast = vx * vx + vz * vz;
    const when = fast ? Math.max(0, (dx * vx + dz * vz) / fast) : 0;
    if (when > soonest) continue;
    // Where it passes, seen along the lane.
    const px = dx - vx * when,
      pz = dz - vz * when,
      room = r.radius + 1.15;
    if (px * px + pz * pz > room * room) continue;
    soonest = when;
    seen = Math.atan2(dz, -dx);
    const side = pz * lc - px * ls,
      ahead = px * lc + pz * ls;
    const crossing = Math.abs(r.vz * lc - r.vx * ls) > 0.6 * Math.hypot(r.vx, r.vz);
    // Before one that crosses they brake, or hurry on.
    push = crossing ? (ahead > 0.4 ? 2.2 : -5.5) : -0.6;
    need = room - Math.abs(side) + 0.25;
    // Whoever has chosen a side stays with it.
    const way = b.minds > 0 && b.to ? Math.sign(b.to - m.aside) || Math.sign(b.to) : side < -0.05 ? -1 : 1;
    wish = m.aside;
    if (crossing) continue;
    // As far as there is road beside them, a little ahead.
    for (const far = between(m.aside + way * need, 3); Math.abs(far - wish) > 0.05; ) {
      const next = wish + between(far - wish, 0.35),
        off = next - m.aside;
      if (![0, 2.5].every((on) => free(m.x + lc * on - ls * off, m.z + ls * on + lc * off))) break;
      wish = next;
    }
  }
  const late = 0.12 + (1 - nerve) * 0.4;
  if (seen !== undefined) {
    b.alert += dt;
    if (b.alert > late) {
      b.to = wish;
      b.minds = 0.9;
    }
  } else {
    b.minds = Math.max(0, b.minds - dt);
    if (!b.minds) b.alert = 0;
  }
  const acts = b.minds > 0;
  if (acts && push) m.pace = Math.max(0, Math.min(8, m.pace + push * dt));

  const off = (acts ? b.to : 0) - m.aside;
  const rolls = Math.max(m.pace, 1.2);
  const wanted = m.pace < 0.3 ? b.yaw : -Math.asin(between(((acts ? 1.9 : 0.8) * off) / rolls, acts ? 0.62 : 0.24));
  // No faster round than the tyres hold.
  const quick = Math.min(2.6, (acts ? 6.5 : 2.2) / rolls) * Math.min(1, m.pace);
  b.yaw += between(wanted - b.yaw, quick * dt);
  m.aside -= m.pace * Math.sin(b.yaw) * dt;

  const round = dt > 0 && b.was !== undefined ? turnBetween(b.was, m.heading) / dt : 0;
  b.was = m.heading;
  const stops = m.pace < 0.45;
  b.foot += between(Number(stops) - b.foot, 4.5 * dt);
  // A push on the pedals sways a little, and a foot on the ground takes some of the weight.
  const lean = stops ? -0.13 : between(-Math.atan((m.pace * round) / gravity), 0.5);
  b.lean += (lean - b.lean) * (1 - Math.exp(-7 * dt));
  const glance = seen !== undefined && b.alert > late * 0.5 ? between(turnBetween(m.heading, seen), 1.25) : 0;
  b.look += (glance - b.look) * (1 - Math.exp(-9 * dt));
  return acts && nerve < 0.35 && soonest < 0.55 && need > 0.7 && m.pace > 2.5;
}
