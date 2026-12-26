import type { Shape } from "../shopRooms.ts";
import type { Stuff } from "./strength.ts";

/** One part of what a shop sets out, in the frame of its wall: along it, up, and from it to the road. */
export type Laid = { shape: Shape; u: number; v: number; z: number; w: number; h: number; d: number };
/** Parts that stand and fall together, by their numbers, with the room they take on the ground. */
export type ShopThing = { stuff: Stuff; parts: number[]; room: [left: number, right: number, near: number, far: number]; tall: number };

type Room = ShopThing["room"];
// Whatever is open above the heads, such as a parasol, joins nothing below it.
const overhead = 1.5;
const roomOf = ({ shape, u, z, w, d }: Laid): Room => {
  // A bicycle is drawn in metres, along the wall.
  const [x, y] = shape === "bicycle" ? [0.85, 0.2] : [w / 2, d / 2];
  return [u - x, u + x, z - y, z + y];
};
const meet = (p: Room, q: Room) => p[0] < q[1] && q[0] < p[1] && p[2] < q[3] && q[2] < p[3];
const around = (p: Room, q: Room): Room => [Math.min(p[0], q[0]), Math.max(p[1], q[1]), Math.min(p[2], q[2]), Math.max(p[3], q[3])];
const far = ([l, r, n, f]: Room, { u, z }: Laid) => Math.hypot(Math.max(l - u, 0, u - r), Math.max(n - z, 0, z - f));

function stuffOf(shapes: ReadonlySet<Shape>, long: number): Stuff {
  if (shapes.has("bicycle")) return "bicycle";
  if (shapes.has("chair")) return "chair";
  if (shapes.has("plant")) return "pots";
  if (shapes.has("fruit")) return "stall";
  return long > 1.2 ? "bench" : "bistro";
}
/** Finds which parts of a terrace, a stall or a row of pots make up one thing: those that touch as seen from above. */
export function shopThings(laid: readonly Laid[]): ShopThing[] {
  let found: { parts: number[]; room: Room }[] = [];
  const high: number[] = [];
  laid.forEach((one, n) => {
    if (one.v > overhead) return high.push(n);
    let own = { parts: [n], room: roomOf(one) };
    // People push their chairs under the table, and still each stands for itself.
    if (one.shape !== "chair") {
      const apart: typeof found = [];
      for (const other of found) {
        if (laid[other.parts[0]].shape !== "chair" && meet(other.room, own.room)) own = { parts: [...other.parts, ...own.parts], room: around(other.room, own.room) };
        else apart.push(other);
      }
      found = apart;
    }
    found.push(own);
  });
  // What hangs above the ground, such as a crate in a stall or a parasol, belongs to what stands nearest.
  const stands = found.filter(({ parts }) => parts.some((n) => laid[n].v < 0.1)),
    hosts = stands.filter(({ parts }) => laid[parts[0]].shape !== "chair");
  for (const n of [...found.filter((one) => !stands.includes(one)).flatMap(({ parts }) => parts), ...high]) {
    let host = hosts[0];
    for (const one of hosts) if (far(one.room, laid[n]) < far(host.room, laid[n])) host = one;
    if (!host) continue;
    host.parts.push(n);
    if (laid[n].v <= overhead) host.room = around(host.room, roomOf(laid[n]));
  }
  return stands.map(({ parts, room }) => ({
    parts,
    room,
    stuff: stuffOf(new Set(parts.map((n) => laid[n].shape)), room[1] - room[0]),
    tall: Math.max(...parts.map((n) => laid[n].v + laid[n].h)),
  }));
}
/** Round posts that fill the room of a thing: places along the wall and away from it, and their radius. */
export function postsIn([l, r, n, f]: Room): [u: number, z: number, radius: number][] {
  const [w, d] = [r - l, f - n],
    radius = Math.max(0.05, Math.min(w, d) / 2),
    many = Math.max(1, Math.ceil(Math.max(w, d) / (radius * 2.4)));
  return Array.from({ length: many }, (_, i) => {
    const t = many === 1 ? 0.5 : (radius + (i * (Math.max(w, d) - 2 * radius)) / (many - 1)) / Math.max(w, d);
    return w > d ? [l + w * t, (n + f) / 2, radius] : [(l + r) / 2, n + d * t, radius];
  });
}
