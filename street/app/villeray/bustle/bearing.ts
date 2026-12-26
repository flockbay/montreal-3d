import * as T from "three";
import type { Person, Shape } from "./folk.ts";
import type { Balance } from "./cyclist.ts";
import type { Fall } from "./mishaps.ts";
import { blend, carried, reachFor, turnBy, worn, type Clip, type Moves, type Pose } from "./moves.ts";
import type { Persona } from "./persona.ts";
import { handsOnGround, laid, lying } from "./tumble.ts";
import type { Move } from "./walkers.ts";

/** Someone in the street: where they are, and what they are doing. */
export type Passing = {
  slot: number;
  who: Persona;
  x: number;
  y: number;
  z: number;
  heading: number;
  move: Move;
  /** Metres or seconds into the movement, or rounds of the pedals. */
  gone: number;
  /** Whose hand a child holds. */
  led?: number;
  /** Pushes something, or walks a dog. */
  with?: "stroller" | "dog";
  /** Lies on the ground, or gets up from it. */
  fall?: Fall;
  /** Staggers, pushed this way. */
  reel?: { x: number; z: number; t: number; hard: number };
  /** Has lost what they held in a hand. */
  dropped?: boolean;
  /** Holds an arm. */
  holds?: boolean;
  /** How a cyclist keeps upright. */
  balance?: Balance;
};
type State = {
  person: Person;
  /** The recording as it is shown, before it is told on the bones of someone. */
  shown: Pose;
  before: Pose;
  clip: string;
  faded: number;
  turn: number;
  seen: number;
  /** Seconds since a fall began. */
  fell?: number;
};
/** Who someone was drawn as, for what they carry. */
export type Drawn = { of: Passing; person: Person };

const swap = 0.32,
  /** How soon the will lets go of a body that falls. */
  slip = 0.12;
/** Where the hands lie on the handle of a stroller, ahead of the one who pushes it. */
export const handle = { ahead: 0.46, high: 1.02, aside: 0.17 };

/** Moves everyone who passes by, each in a pose of their own. */
export function bearing(moves: Moves, shapes: readonly Shape[]) {
  const bodies = shapes.map((s) => worn(moves, s));
  const states = new Map<number, State>();
  const arms = ["L", "R"].map((s) => ["UpperArm", "Forearm", "Hand"].map((b) => moves.bone(`${s} ${b}`))) as [
    number,
    number,
    number,
  ][];
  const above = ["Spine1", "Spine2", "Neck", "L Clavicle", "R Clavicle"]
    .concat(["L", "R"].flatMap((s) => [`${s} UpperArm`, `${s} Forearm`, `${s} Hand`]))
    .map(moves.bone);
  const head = moves.bone("Head"),
    neck = moves.bone("Neck"),
    leg = ["L Thigh", "L Calf", "L Foot"].map(moves.bone) as [number, number, number];
  const spare = moves.pose();
  let frame = 0;

  function clipOf({ move, slot, gone, who }: Passing) {
    if (move === "walk" || move === "back") return who.walk;
    if (move === "run") return who.sex === "f" ? "run f" : "jog";
    if (move === "sit") return who.sex === "f" ? "seated f" : "seated";
    if (move === "talk")
      // They take turns to speak.
      return Math.floor(gone / 5.5 + slot * 0.5) % 2 ? "listen" : who.sex === "f" ? "talk f" : "talk m";
    return move === "idle" ? who.idle : move;
  }
  /** How far into a recording someone is, in rounds of it. */
  function shareOf(clip: Clip, { move, gone, slot }: Passing, size: number) {
    if (move === "ride") return gone;
    if (move === "film") return Math.min(gone / clip.seconds, 0.5);
    if (move === "back") return -gone / (clip.travel[0] * size);
    if (move === "walk" || move === "run" || move === "bruised") return gone / (clip.travel[0] * size);
    return (gone + ((slot * 3.7) % clip.seconds)) / clip.seconds;
  }
  function stateOf(p: Passing) {
    let state = states.get(p.slot);
    if (state && state.person.shape === p.who.shape) return state;
    const person: Person = {
      ...{ x: p.x, y: p.y, z: p.z, heading: p.heading },
      ...{ shape: p.who.shape, tall: p.who.tall, slope: [0, 0] as const, riding: p.move === "ride" },
      ...{ pose: moves.pose(), own: bodies[p.who.shape], dress: p.who.dress },
    };
    state = { person, shown: moves.pose(), before: moves.pose(), clip: "", faded: 1, turn: 0, seen: 0 };
    states.set(p.slot, state);
    return state;
  }
  const copied = (into: Pose, { turns, seat }: Pose) => {
    into.turns.set(turns);
    into.seat.set(seat);
  };
  /** Where a hand is, against the feet of its person. */
  function handOf({ pose, own }: Pick<Person, "pose" | "own">, side: number) {
    const at = own.places(pose),
      k = arms[side][2] * 3;
    return [at[k], at[k + 1], at[k + 2]] as const;
  }
  /** What someone sees at a place of the street, ahead of them, above their feet and to their right. */
  function seenFrom(p: Person, x: number, y: number, z: number): [number, number, number] {
    const c = Math.cos(p.heading),
      s = Math.sin(p.heading),
      dx = x - p.x,
      dz = z - p.z;
    return [(dx * c - dz * s) / p.tall, (y - p.y) / p.tall, (dz * c + dx * s) / p.tall];
  }
  /** Where in the street something is that lies ahead of someone, above their feet and to their right. */
  function placeOf(p: Person, [u, h, v]: readonly [number, number, number]): [number, number, number] {
    const c = Math.cos(p.heading) * p.tall,
      s = Math.sin(p.heading) * p.tall;
    return [p.x + u * c + v * s, p.y + h * p.tall, p.z + v * c - u * s];
  }

  /** Lies as the body has fallen, until a recording of getting up takes over. */
  function lie(p: Passing, fall: Fall, state: State, dt: number) {
    const { person } = state,
      { pose, own } = person;
    if (state.fell === undefined) {
      state.fell = 0;
      copied(state.before, pose);
    }
    state.fell += dt;
    laid(moves, own, fall.body, person, pose);
    if (state.fell < slip && !fall.clip) blend(pose, state.before, 1 - state.fell / slip);
    if (fall.clip) {
      moves.read(moves.clips[fall.clip], fall.share, state.shown);
      copied(spare, state.shown);
      blend(pose, own.fit(spare), fall.got);
      handsOnGround(pose, own);
      state.clip = fall.clip;
      state.faded = 1;
    }
  }
  /** Tips a whole body to its right, about the ground under it. */
  function tip({ turns, seat }: Pose, by: number) {
    const [c, s] = [Math.cos(by), Math.sin(by)];
    for (let i = 0; i < turns.length; i += 4) turnBy(turns, i, Math.sin(by / 2), 0, 0, Math.cos(by / 2));
    [seat[1], seat[2]] = [seat[1] * c - seat[2] * s, seat[1] * s + seat[2] * c];
  }
  function balance({ pose, own }: Person, { lean, foot, look }: Balance) {
    tip(pose, lean);
    if (foot > 0.02) {
      const at = own.places(pose),
        k = leg[2] * 3;
      const to = [0.16, 0.09, -0.27].map((v, j) => at[k + j] + (v - at[k + j]) * foot) as [number, number, number];
      reachFor(pose, own, leg, to);
    }
    if (Math.abs(look) > 0.02)
      for (const [b, share] of [[neck, 0.4], [head, 0.95]]) turnBy(pose.turns, b * 4, 0, Math.sin((look * share) / 2), 0, Math.cos((look * share) / 2));
  }

  function hold(p: Passing, state: State, dt: number) {
    const { person } = state,
      { pose, own } = person;
    if (p.fall) return lie(p, p.fall, state, dt);
    state.fell = undefined;
    const name = clipOf(p),
      clip = moves.clips[name];
    if (name !== state.clip) {
      if (state.clip) {
        copied(state.before, state.shown);
        state.faded = 0;
      }
      state.clip = name;
    }
    moves.read(clip, shareOf(clip, p, own.grown * p.who.tall), state.shown);
    if (state.faded < 1) {
      state.faded = Math.min(1, state.faded + dt / swap);
      const t = 1 - state.faded;
      blend(state.shown, state.before, t * t * (3 - 2 * t));
    }
    copied(pose, state.shown);
    own.fit(pose);
    if (p.who.stoop && p.move !== "ride") {
      const a = -p.who.stoop / 2;
      for (const b of above) turnBy(pose.turns, b * 4, 0, 0, Math.sin(a), Math.cos(a));
      turnBy(pose.turns, head * 4, 0, 0, Math.sin(a * 0.35), Math.cos(a * 0.35));
    }
    if (p.balance) balance(person, p.balance);
    if (p.reel) {
      // The push goes through the chest first.
      const { x, z, t, hard } = p.reel,
        [c, s] = [Math.cos(p.heading), Math.sin(p.heading)];
      const by = Math.sin(Math.min(1, t / 0.8) * Math.PI) * 0.11 * hard,
        [ahead, right] = [x * c - z * s, z * c + x * s];
      for (const b of above) turnBy(pose.turns, b * 4, right * Math.sin(by), 0, -ahead * Math.sin(by), Math.cos(by));
    }
    if (p.holds && (p.move === "bruised" || p.move === "idle")) {
      const at = own.places(pose),
        [e, h] = [arms[1][1] * 3, arms[1][2] * 3];
      reachFor(pose, own, arms[0], [0, 1, 2].map((j) => at[e + j] * 0.6 + at[h + j] * 0.4 + (j ? 0 : 0.05)) as [number, number, number]);
    }
    if (p.with === "stroller" && p.move !== "sit") {
      const { ahead, high, aside } = handle;
      for (const side of [0, 1])
        reachFor(pose, own, arms[side], [(ahead - 0.09) / p.who.tall, (high - 0.02) / p.who.tall, (side ? aside : -aside) / p.who.tall]);
    } else if (p.with === "dog" && p.move !== "run") {
      const [u, h, v] = handOf(person, 1);
      reachFor(pose, own, arms[1], [u * 0.4 + 0.16, h + 0.12, v]);
    }
    const guide = p.led === undefined ? undefined : states.get(p.led)?.person;
    if (guide && p.move !== "run") {
      // The right hand of a child reaches up to the left one of who they walk with.
      const [x, y, z] = placeOf(guide, handOf(guide, 0)),
        to = seenFrom(person, x, y - 0.03, z);
      if (Math.hypot(to[0], to[2]) < 0.75) reachFor(pose, own, arms[1], to);
    }
  }

  return {
    /** The next pose of everyone. Those far away get theirs every other time. */
    advance(all: Iterable<Passing>, dt: number, eye: { x: number; z: number }): Drawn[] {
      frame++;
      const drawn: Drawn[] = [];
      for (const p of all) {
        const state = stateOf(p),
          { person } = state;
        Object.assign(person, { x: p.x, y: p.y, z: p.z, heading: p.heading, dress: p.who.dress });
        const away = Math.hypot(p.x - eye.x, p.z - eye.z);
        state.turn += dt;
        if (!state.seen || away < 30 || p.fall || (frame + p.slot) % 2 === 0) {
          hold(p, state, state.turn);
          state.turn = 0;
        }
        state.seen = frame;
        drawn.push({ of: p, person });
      }
      for (const [slot, { seen }] of states) if (seen !== frame) states.delete(slot);
      return drawn;
    },
    /** Where a hand of someone is in the street. */
    hand: (person: Person, side: 0 | 1) => placeOf(person, handOf(person, side)),
    placeOf,
    /** Lays something that was put on a resting body where a bone has taken it. */
    worn(person: Person, bone: string, into: T.Matrix4) {
      const k = moves.bone(bone),
        { turns } = person.pose,
        at = person.own.places(person.pose);
      const [x, y, z] = person.own.joints[k];
      const by = carried(turns, k * 4, x, y, z);
      turn.set(turns[k * 4], turns[k * 4 + 1], turns[k * 4 + 2], turns[k * 4 + 3]);
      spot.set(at[k * 3] - by[0], at[k * 3 + 1] - by[1], at[k * 3 + 2] - by[2]);
      into.compose(spot, turn, size.setScalar(1));
      return into.premultiply(standing(person));
    },
    standing,
    lies: lying(moves),
  };
}
export type Bearing = ReturnType<typeof bearing>;

const spot = new T.Vector3(),
  size = new T.Vector3(),
  turn = new T.Quaternion(),
  upright = new T.Vector3(0, 1, 0),
  stood = new T.Matrix4(),
  about = new T.Quaternion();
/** Takes what is told against someone's feet to the street. */
function standing(p: Person) {
  return stood.compose(new T.Vector3(p.x, p.y, p.z), about.setFromAxisAngle(upright, p.heading), new T.Vector3().setScalar(p.tall));
}
