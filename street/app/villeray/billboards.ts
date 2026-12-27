import * as T from "three";
import type { AdSheet } from "./ads.ts";
import { cityLights } from "./cityLights.ts";
import { inside, type Point, type Roof } from "./geo.ts";
import { Kit, type Vec } from "./kit.ts";
import { luckOf } from "./luck.ts";
import type { Post } from "./driving/obstacles.ts";

/** A billboard on a roof or on a post of its own: the middle of its foot, the way it faces and its width in metres. */
export type Billboard = { x: number; z: number; heading: number; wide: number; /** Metres from the ground up to the roof it stands on. */ roof?: number };
type Front = { a: Point; b: Point; roof: Pick<Roof, "id" | "h" | "rings" | "pitch" | "modelled" | "homes"> };

/** How many times as wide as high the advertisements are. */
const shape = 3;
/** Metres between any two, from the edge of a roof, and from a kerb. */
const apart = 80,
  behind = 0.9;
/** One in so many shop fronts could carry one. */
const often = 0.5;

/**
 * Where the billboards of a neighbourhood stand: those that the open map knows, on the roof there
 * or on a post, and more over the shops of streets that have few.
 */
export function billboardPlan(known: readonly Point[], fronts: readonly Front[], roads: readonly Point[][], holds: (x: number, z: number) => boolean, /** Whether a post finds room there. */ free: (x: number, z: number) => boolean): Billboard[] {
  const found: Billboard[] = [];
  const near = (x: number, z: number, room: number) => found.some((o) => Math.hypot(o.x - x, o.z - z) < room);
  const over = (front: Front): Billboard | undefined => {
    const { a, b, roof } = front;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long < 5.5 || roof.pitch || roof.modelled || roof.homes || roof.h < 5.5 || roof.h > 15) return;
    let [u, v] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (inside([x + u, z + v], roof.rings)) [u, v] = [-u, -v];
    const wide = Math.min(8.4, long - 0.8);
    // All of it stands on the roof.
    const along: Point = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const stands = [-1, 0, 1].every((k) => [behind, behind + 1.5].every((d) => inside([x - u * d + (along[0] * k * wide) / 2.1, z - v * d + (along[1] * k * wide) / 2.1], roof.rings)));
    return stands ? { x: x - u * behind, z: z - v * behind, heading: Math.atan2(-v, u), wide, roof: roof.h } : undefined;
  };
  for (const [x, z] of known) {
    if (!holds(x, z) || near(x, z, 25)) continue;
    const front = fronts
      .map((f) => ({ f, away: Math.hypot((f.a[0] + f.b[0]) / 2 - x, (f.a[1] + f.b[1]) / 2 - z) }))
      .filter(({ away }) => away < 18)
      .sort((p, q) => p.away - q.away)
      .map(({ f }) => over(f))
      .find(Boolean);
    if (front) found.push(front);
    else if (free(x, z)) found.push({ x, z, heading: across(roads, x, z), wide: 7.2 });
  }
  for (const f of fronts.toSorted((p, q) => luckOf(...p.a) - luckOf(...q.a))) {
    if (luckOf(...f.a) > often) break;
    if (near((f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2, apart)) continue;
    const board = over(f);
    if (board && holds(board.x, board.z)) found.push(board);
  }
  return found;
}
/** The way along the nearest road, so that whoever drives there reads it. */
function across(roads: readonly Point[][], x: number, z: number) {
  let least = Infinity,
    heading = 0;
  for (const points of roads)
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]],
        [u, v] = [b[0] - a[0], b[1] - a[1]],
        square = u * u + v * v || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / square));
      const away = Math.hypot(a[0] + u * t - x, a[1] + v * t - z);
      if (away < least) [least, heading] = [away, Math.atan2(-v, u)];
    }
  return heading;
}

const steel = { colour: "#4b4f52", rough: 0.6, metal: 0.5 },
  frame = { colour: "#2b2e31", rough: 0.5, metal: 0.4 };
/** How high the foot of the picture is over the ground, on a post, and over a roof. */
const lift = { post: 4.6, roof: 1.25 };

/** The billboards with their posts, frames and lamps. The pictures shine a little by night. */
export function billboards(plan: readonly Billboard[], { areas, map }: { areas: AdSheet["boards"]; map: T.Texture }, ground: (x: number, z: number) => number) {
  const kit = new Kit(),
    [positions, normals, uvs]: number[][] = [[], [], []];
  const order = [...plan].sort((a, b) => a.x + a.z - b.x - b.z);
  order.forEach((board, n) => {
    const { x, z, heading, wide, roof } = board;
    const tall = wide / shape,
      foot = roof === undefined ? lift.post : lift.roof,
      middle = foot + tall / 2;
    kit.stand(x, ground(x, z) + (roof ?? 0), z, heading).of(steel);
    if (roof === undefined) kit.box([0, foot / 2, 0], [0.42, foot, 0.42]).box([0, foot + 0.05, 0], [0.3, 0.3, wide * 0.94]);
    else
      for (const k of [-0.42, -0.14, 0.14, 0.42]) {
        kit.box([-0.12, foot / 2 + tall * 0.3, k * wide], [0.09, foot + tall * 0.6, 0.09]);
        kit.box([-0.75, foot / 2, k * wide], [0.07, foot, 0.07]).box([-0.42, foot, k * wide], [0.7, 0.06, 0.06]);
      }
    kit.of(frame).box([0, middle, 0], [0.16, tall + 0.24, wide + 0.24]);
    kit.box([0.25, foot - 0.2, 0], [0.5, 0.05, wide]);
    for (const k of [-0.3, 0, 0.3]) kit.box([0.72, foot - 0.12, k * wide], [0.5, 0.05, 0.05]).box([0.95, foot - 0.06, k * wide], [0.14, 0.1, 0.42]);
    for (const side of roof === undefined ? [1, -1] : [1]) {
      const area = areas[(n * 7 + (side < 0 ? 4 : 0)) % areas.length];
      const corner = (u: number, v: number) => {
        // Seen from the front, the left of the picture is on the left.
        const at = kit.world([side * 0.09, middle + v * tall, -side * u * wide] as Vec),
          from = kit.world([0, middle + v * tall, -side * u * wide] as Vec);
        positions.push(...at);
        normals.push(...at.map((p, j) => (p - from[j]) / 0.09));
        uvs.push(area[0] + (u + 0.5) * area[2], 1 - (area[1] + (0.5 - v) * area[3]));
      };
      for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) corner(u, v);
    }
  });
  const group = new T.Group();
  const stands = new T.Mesh(kit.geometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 }));
  const shown = new T.BufferGeometry();
  shown.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  shown.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  shown.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  const paper = new T.MeshLambertMaterial({ map, emissive: "#fff", emissiveMap: map, emissiveIntensity: 0 });
  const pictures = new T.Mesh(shown, paper);
  pictures.onBeforeRender = () => {
    paper.emissiveIntensity = cityLights.nightNow.value[0] * 0.55;
  };
  [stands.name, pictures.name] = ["billboards", "advertisements"];
  group.add(stands, pictures);
  return Object.assign(group, {
    /** What a car runs into. */
    posts: plan.filter(({ roof }) => roof === undefined).map(({ x, z }): Post => [x, z, 0.3]),
    dispose() {
      for (const m of [stands, pictures]) m.geometry.dispose();
      stands.material.dispose();
      paper.dispose();
      map.dispose();
    },
  });
}
