import type { Dog } from "./bustle.ts";
import type { Dress, Person, Shape } from "./folk.ts";
import { reachFor, turnBy, worn, type Moves } from "./moves.ts";
import { dice } from "./persona.ts";

/** What carries each bone of a dog. The front legs stand where people have arms, and the tail where they have collarbones. */
const parents = [-1, 0, 1, 2, 3, 4, 0, 3, 7, 8, 0, 10, 11, 12, 6, 3, 15, 16, 0, 18, 19, 20];
const [neck, head, tail, tip] = [4, 5, 6, 14];
/** The legs in the order of a walk: hind left, front left, hind right, front right. */
const legs: [number, number, number][] = [
  [10, 11, 12],
  [7, 8, 9],
  [18, 19, 20],
  [15, 16, 17],
];
const coats: (Dress | undefined)[] = [
  undefined,
  undefined,
  { dye: [0.16, 0.15, 0.15, 0.9] },
  { dye: [1.55, 1.12, 0.62, 0.75] },
  { dye: [0.75, 0.42, 0.24, 0.7] },
  { dye: [1.5, 1.42, 1.3, 0.65] },
];

/** Moves dogs: how far each has walked says where its legs are. */
export function kennel(shapes: readonly Shape[]) {
  const bodies = shapes.map((s) => worn({ count: parents.length, parents, joints: s.joints } as Moves, s));
  const known = new Map<number, { person: Person; clock: number; last: number; gone: number; phase: number }>();
  let round = 0;
  function add(d: Dog) {
    const luck = dice(d.owner + 77),
      shape = Math.floor(luck() * shapes.length);
    const person: Person = {
      ...{ x: d.x, y: d.y, z: d.z, heading: d.heading, shape, slope: [0, 0] as const },
      tall: shape ? 0.78 + luck() * 0.24 : 0.82 + luck() * 0.36,
      pose: { turns: new Float32Array(parents.length * 4), seat: new Float32Array(3) },
      own: bodies[shape],
      dress: coats[Math.floor(luck() * coats.length)],
    };
    const state = { person, clock: luck() * 9, last: 0, gone: d.gone, phase: 0 };
    known.set(d.owner, state);
    return state;
  }
  return {
    /** The next pose of every dog, and where its collar is. */
    advance(all: Iterable<Dog>, dt: number) {
      round++;
      const shown: { from: number; to: [number, number, number]; person: Person }[] = [];
      for (const d of all) {
        const state = known.get(d.owner) ?? add(d),
          { person } = state,
          { pose, own, tall } = person;
        state.clock += dt;
        state.last = round;
        Object.assign(person, { x: d.x, y: d.y, z: d.z, heading: d.heading });
        const { turns, seat } = pose,
          { joints } = own;
        for (let i = 0; i < turns.length; i += 4) turns.set([0, 0, 0, 1], i);
        const pace = d.pace / tall,
          high = joints[0][1],
          go = Math.min(1, pace / 0.5),
          trots = pace > 1.7,
          stride = high * (1.05 + 0.75 * Math.min(2.4, pace)),
          phase = (state.phase += (d.gone - state.gone) / tall / stride),
          down = trots ? 0.5 : 0.62;
        state.gone = d.gone;
        seat.set(joints[0]);
        seat[1] += go * (trots ? 0.02 : 0.008) * Math.cos(phase * Math.PI * 4) - go * 0.012 * high;
        const bend = (bone: number, way: "y" | "z", a: number) =>
          turnBy(turns, bone * 4, 0, way === "y" ? Math.sin(a / 2) : 0, way === "z" ? Math.sin(a / 2) : 0, Math.cos(a / 2));
        const nod = 0.05 * go * Math.sin(phase * Math.PI * 4) + 0.06 * Math.sin(state.clock * 0.9),
          glance = 0.3 * Math.sin(state.clock * 0.53) * Math.sin(state.clock * 0.21);
        for (const b of [neck, head]) {
          bend(b, "z", nod - 0.12 * go);
          bend(b, "y", glance * (b === head ? 1 : 0.5));
        }
        const wag = Math.sin(state.clock * (7 + go * 3)) * 0.34;
        bend(tail, "y", wag);
        bend(tip, "y", wag * 1.7);
        const rest = own.places(pose).slice();
        legs.forEach((leg, k) => {
          const t = (((phase + (trots ? (k % 2 ? 0.5 : 0) + (k > 1 ? 0.5 : 0) : k * 0.25)) % 1) + 1) % 1;
          const end = leg[2] * 3,
            swing = (t - down) / (1 - down);
          const ahead = t < down ? 0.5 - t / down : -0.5 + swing;
          const lift = t < down ? 0 : Math.sin(Math.PI * swing) * high * 0.2;
          reachFor(pose, own, leg, [
            rest[end] + ahead * stride * down * go,
            joints[leg[2]][1] + lift * go,
            joints[leg[2]][2] * 0.92,
          ]);
        });
        const at = own.places(pose),
          c = Math.cos(d.heading) * tall,
          s = Math.sin(d.heading) * tall;
        const [u, h, v] = [at[neck * 3], at[neck * 3 + 1] + 0.05, at[neck * 3 + 2]];
        shown.push({ from: d.owner, to: [d.x + u * c + v * s, d.y + h * tall, d.z + v * c - u * s], person });
      }
      for (const [owner, { last }] of known) if (last !== round) known.delete(owner);
      return shown;
    },
  };
}
export type Kennel = ReturnType<typeof kennel>;
