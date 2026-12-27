import { ease, spring, turnBetween } from "../driving/springs.ts";
import { between as rests, down as laidDown, layFoot, soleOn } from "../bustle/footing.ts";
import { between, blend, reachFor, turnBy, worn, type Clip, type Frame, type Moves, type Pose } from "../bustle/moves.ts";

/** Where a body is, how it moves, and the height of its feet. */
export type Course = {
  x: number;
  y: number;
  z: number;
  heading: number;
  pace: number;
  turning: number;
  airborne: boolean;
  rise: number;
};
const legs = ["L", "R"].map((s) => ["Thigh", "Calf", "Foot", "Toe0"].map((b) => `${s} ${b}`));
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
/** Seconds before someone who stands finds something to do, and from one such thing to the next. */
const restful = 6,
  pause = 14;
type Foot = {
  /** Where it stands on the ground, and since when it steps to another place. */
  at?: [x: number, z: number];
  /** How far from the recording it still is. */
  off: [x: number, z: number];
  step: number;
  from: [x: number, z: number];
  height?: number;
};

/**
 * Moves a body the way it goes: the recordings of a walk, a jog and a sprint flow into each other
 * with their steps in time, feet stay where they are put down, and stand on what is under them.
 */
export function gait(moves: Moves, who: Frame, floor: (x: number, z: number, y: number) => number) {
  const own = worn(moves, who);
  const bones = legs.map((leg) => leg.map(moves.bone)),
    head = moves.bone("Head"),
    trunk = moves.bone("Spine1");
  const { idle, walk, jog, sprint } = moves.clips;
  const goes = [walk, jog, sprint];
  const speeds = goes.map(({ travel, seconds }) => (travel[0] / seconds) * own.grown);
  /** What the body does by itself while nobody moves it. */
  const pastimes = ["look m", "scratch", "stretch", "look m2", "face", "yawn"].map((name) => moves.clips[name]);
  const pose = moves.pose(),
    other = moves.pose(),
    third = moves.pose();
  const feet: Foot[] = legs.map(() => ({ off: [0, 0], step: 1, from: [0, 0] }));
  let phase = 0,
    clock = 0,
    pace = 0,
    base: number | undefined,
    air = 0,
    lean = 0,
    tip = 0,
    footfall = 0,
    still = 0,
    pastime = pastimes[0],
    at = 0,
    busy = 0;
  const dip = spring(0, 3.2, 0.62);
  let sink = 0;
  /** Which recordings make up a pace: the slower one, and how much of the next. */
  function mixture(v: number): [number, number] {
    if (v <= speeds[0]) return [0, 0];
    if (v <= speeds[1]) return [0, (v - speeds[0]) / (speeds[1] - speeds[0])];
    return [1, Math.min(1, (v - speeds[1]) / (speeds[2] - speeds[1]))];
  }
  return {
    pose,
    own,
    /** How many times a foot has come down. */
    get footfalls() {
      return footfall;
    },
    /** Bends the knees after a jump. */
    land(hard: number) {
      sink = Math.min(0.24, hard * 0.05);
    },
    /** Forgets where the feet stood, after someone was elsewhere. */
    lift() {
      for (const f of feet) Object.assign(f, { at: undefined, off: [0, 0], step: 1, height: undefined });
      base = undefined;
      pace = 0;
    },
    /**
     * The next pose, in metres from where the body stands. `act` is another movement that takes
     * over, by a share from 0 to 1, and leaves the feet to its recording.
     */
    advance(dt: number, to: Course, act?: { pose: Pose; share: number }) {
      clock += dt;
      const before = pace;
      pace += (to.pace - pace) * ease(14, dt);
      const [n, w] = mixture(pace);
      const slow = smooth(pace / (speeds[0] * 0.8));
      const [a, b] = [goes[n], goes[Math.min(2, n + 1)]];
      const stride = (a.travel[0] * (1 - w) + b.travel[0] * w) * own.grown * Math.max(0.45, slow);
      if (!to.airborne) phase += (pace * dt) / stride;
      moves.read(idle, clock / idle.seconds, pose);
      still = pace < 0.05 && !to.airborne && !to.turning && !act ? still + dt : 0;
      const bored = still - restful,
        since = bored % pause;
      if (bored > 0) pastime = pastimes[Math.floor(bored / pause) % pastimes.length];
      // Whoever is called away in the middle of it lets go of it softly.
      const wanted = bored > 0 && since < pastime.seconds - 0.4;
      at = bored > 0 ? since : at + dt;
      busy += (Number(wanted) - busy) * ease(wanted ? 5 : 6, dt);
      if (busy > 0.01) blend(pose, moves.read(pastime, at / pastime.seconds, other), smooth(busy));
      if (slow > 0) {
        moves.read(a, phase, other);
        if (w > 0) {
          moves.read(b, phase, third);
          blend(other, third, w);
        }
        blend(pose, other, slow);
      }
      air += (Number(to.airborne) - air) * ease(to.airborne ? 12 : 16, dt);
      own.fit(pose);
      // Into a bend, and forward while gathering speed.
      const wish = Math.max(-0.3, Math.min(0.3, Math.atan((pace * to.turning) / 9.81) * 0.6));
      lean += (wish - lean) * ease(7, dt);
      const push = dt > 0 ? (pace - before) / dt : 0;
      tip += (Math.max(-0.13, Math.min(0.16, push * 0.022)) - tip) * ease(6, dt);
      const [cx, sx, cz, sz] = [Math.cos(lean / 2), Math.sin(lean / 2), Math.cos(tip / 2), Math.sin(tip / 2)];
      // About the way ahead, to the left for a turn to the left, and about the axis to the right.
      const roll = [-sx * cz, -sx * sz, -cx * sz, cx * cz];
      const { turns, seat } = pose;
      for (let i = 0; i < turns.length; i += 4) turnBy(turns, i, roll[0], roll[1], roll[2], roll[3]);
      const high = seat[1];
      seat[0] += Math.sin(tip) * high;
      seat[2] -= Math.sin(lean) * high;
      sink *= 1 - ease(9, dt);
      seat[1] -= dip.follow(sink * 3, dt) + 0.05 * air;

      const c = Math.cos(to.heading),
        s = Math.sin(to.heading);
      const world = (u: number, v: number): [number, number] => [to.x + u * c + v * s, to.z + v * c - u * s];
      const places = own.places(pose).slice();
      const share = 1 - (act?.share ?? 0);
      const grounded = !to.airborne && share > 0;
      const wants = feet.map((foot, side) => {
        const [thigh, calf, ankle, toe] = bones[side];
        const [px, py, pz] = [0, 1, 2].map((j) => places[ankle * 3 + j]);
        const [u, v] = world(px, pz);
        const stands = (k: Clip) => Number(k.stands![side][Math.floor((phase % 1) * k.frames)]);
        const down = 1 - slow + slow * (stands(a) * (1 - w) + stands(b) * w) > 0.5;
        if (!grounded) {
          foot.at = undefined;
          foot.off = [foot.off[0] * (1 - ease(12, dt)), foot.off[1] * (1 - ease(12, dt))];
        } else if (foot.step < 1) {
          // A small step to where the body now wants the foot.
          foot.step = Math.min(1, foot.step + dt / 0.3);
          const left = 1 - smooth(foot.step);
          foot.off = [foot.from[0] * left, foot.from[1] * left];
          if (foot.step === 1) foot.at = [u, v];
        } else if (down) {
          if (!foot.at) {
            foot.at = [u + foot.off[0], v + foot.off[1]];
            footfall++;
          }
          foot.off = [foot.at[0] - u, foot.at[1] - v];
          const far = Math.hypot(...foot.off);
          const waits = pace < 0.15;
          if (far > (waits ? 0.09 : 0.3) && (!waits || feet[1 - side].step >= 1)) {
            foot.at = undefined;
            if (waits) Object.assign(foot, { step: 0, from: [...foot.off] });
          }
        } else {
          foot.at = undefined;
          const left = 1 - ease(9, dt);
          foot.off = [foot.off[0] * left, foot.off[1] * left];
        }
        const spot: [number, number] = [u + foot.off[0] * share, v + foot.off[1] * share];
        // A foot in the air rises before the step that it goes to.
        const reach = down ? 0 : 0.12 + pace * 0.04;
        const sole = soleOn((x, z) => floor(x, z, to.y), ...spot, to.heading);
        const ground = Math.max(
          sole.height,
          reach ? floor(spot[0] + c * reach, spot[1] - s * reach, to.y) : -Infinity,
        );
        const height = Math.max(to.y - 0.5, Math.min(to.y + 0.5, ground));
        foot.height ??= height;
        foot.height += (height - foot.height) * ease(height > foot.height ? 22 : 14, dt);
        const lifted = foot.step < 1 ? Math.sin(Math.PI * foot.step) * 0.055 : 0;
        return { thigh, calf, ankle, toe, spot, py: py + lifted, sole };
      });
      if (!grounded) {
        base = to.y;
        for (const f of feet) f.height = to.y;
      } else {
        const rest = rests(feet[0].height!, feet[1].height!);
        base ??= rest;
        base += (rest - base) * ease(11, dt);
      }
      if (grounded)
        wants.forEach(({ thigh, calf, ankle, toe, spot, py, sole }, side) => {
          const dx = spot[0] - to.x,
            dz = spot[1] - to.z;
          reachFor(pose, own, [thigh, calf, ankle], [
            dx * c - dz * s,
            py + (feet[side].height! - base!) * share,
            dz * c + dx * s,
          ]);
          layFoot(pose, [ankle, toe], sole, laidDown(py) * share);
        });
      if (air > 0.01) {
        // The legs are drawn up on the way up and stretch towards the ground.
        const tuck = air * Math.max(0, 0.6 + to.rise * 0.12);
        const now = own.places(pose).slice();
        wants.forEach(({ thigh, calf, ankle }, side) =>
          reachFor(pose, own, [thigh, calf, ankle], [
            now[ankle * 3] + (side ? -0.12 : 0.16) * tuck,
            Math.max(now[ankle * 3 + 1], 0.11) + (side ? 0.2 : 0.3) * tuck,
            now[ankle * 3 + 2],
          ]),
        );
      }
      if (act && act.share > 0) blend(pose, act.pose, act.share);
      return { x: to.x, y: base!, z: to.z, heading: to.heading };
    },
    /** Turns the head towards something, in radians to the left and up. */
    look(left: number, up: number, share: number) {
      const l = Math.max(-1.1, Math.min(1.1, turnBetween(0, left))) * share,
        u = Math.max(-0.5, Math.min(0.5, up)) * share;
      const way = between(1, 0, 0, Math.cos(l) * Math.cos(u), Math.sin(u), -Math.sin(l) * Math.cos(u));
      turnBy(pose.turns, head * 4, ...way);
      const half = between(1, 0, 0, Math.cos(l * 0.3), 0, -Math.sin(l * 0.3));
      turnBy(pose.turns, trunk * 4, ...half);
    },
  };
}
export type Gait = ReturnType<typeof gait>;
