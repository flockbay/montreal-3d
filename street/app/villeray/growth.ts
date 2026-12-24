import { directions, halves } from "./snug.ts";
import * as T from "three";

/** Habits of growth. Several species share one, with their own colours and sizes. */
export type Form =
  | "silver"
  | "norway"
  | "locust"
  | "ash"
  | "linden"
  | "elm"
  | "oak"
  | "column"
  | "ornamental"
  | "ginkgo"
  | "spruce"
  | "pine"
  | "larch"
  | "shrub"
  | "hedge";
export type Age = "young" | "grown" | "great";
export type Leaf =
  | "maple"
  | "fine"
  | "compound"
  | "heart"
  | "oval"
  | "oak"
  | "fan"
  | "spruce"
  | "pine"
  | "larch"
  | "small";

type Habit = {
  leaf: Leaf;
  // Where the crown starts, as a part of the height.
  base: number;
  // Widest point of the crown, from its bottom (0) to its top (1).
  waist: number;
  // How square the outline is: 1 is a spindle, 2 an ellipse, 4 nearly a box.
  square: number;
  // Pull towards the light, and how deep the gaps between the boughs are.
  rise: number;
  gaps: number;
  // Leaf sprays compared with a dense crown, and how much they hang.
  density: number;
  hang: number;
};
const habit = (
  leaf: Leaf,
  base: number,
  waist: number,
  square: number,
  rise: number,
  gaps: number,
  density = 1,
  hang = 0,
): Habit => ({ leaf, base, waist, square, rise, gaps, density, hang });
export const habits: Record<Form, Habit> = {
  silver: habit("maple", 0.25, 0.6, 2.1, 0.32, 0.5, 0.9, 0.35),
  norway: habit("maple", 0.24, 0.46, 2.3, 0.12, 0.28, 1.12, 0.1),
  locust: habit("fine", 0.29, 0.66, 2, 0.12, 0.6, 0.66, 0.15),
  ash: habit("compound", 0.26, 0.54, 2.1, 0.26, 0.46, 0.85, 0.2),
  linden: habit("heart", 0.2, 0.36, 2, 0.2, 0.26, 1.12, 0.15),
  elm: habit("oval", 0.27, 0.72, 2.2, 0.5, 0.48, 0.92, 0.55),
  oak: habit("oak", 0.25, 0.5, 2.3, 0.05, 0.5, 0.95, 0),
  column: habit("maple", 0.17, 0.5, 2.7, 0.75, 0.3, 1, -0.4),
  ornamental: habit("small", 0.27, 0.52, 2.2, 0.1, 0.38, 1, 0.15),
  ginkgo: habit("fan", 0.22, 0.36, 1.7, 0.2, 0.55, 0.8, -0.1),
  spruce: habit("spruce", 0.05, 0, 1, 0, 0, 1),
  pine: habit("pine", 0.2, 0.22, 1.6, 0, 0, 0.8),
  larch: habit("larch", 0.12, 0, 1, 0, 0, 0.75),
  shrub: habit("small", 0.02, 0.45, 2.1, 0.25, 0.3, 1, -0.1),
  hedge: habit("small", 0.01, 0.5, 5, 0.3, 0.08, 1.25, -0.2),
};
/** Radius and height in metres of the plant each model is grown as. */
const statures: Record<Age, [number, number]> = {
  young: [1.35, 4.8],
  grown: [3.5, 10],
  great: [7, 16],
};
export function stature(form: Form, age: Age): [number, number] {
  if (form === "shrub") return [0.42, 0.8];
  if (form === "hedge") return [0.36, 0.95];
  const [r, h] = statures[age];
  if (form === "column") return [r * 0.62, h * 1.05];
  if (form === "spruce" || form === "larch") return [r * 0.72, h * 1.08];
  return [r, h];
}

export function sequence(seed: number) {
  let state = (Math.imul(seed, 7919) + 2654435) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Random = () => number;

function lumps(seed: number) {
  const at = (i: number, j: number, k: number) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const mix = T.MathUtils.lerp;
  return (x: number, y: number, z: number) => {
    const [i, j, k] = [x, y, z].map(Math.floor);
    const [u, v, w] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t));
    const side = (c: number) =>
      mix(
        mix(at(i, j, c), at(i + 1, j, c), u),
        mix(at(i, j + 1, c), at(i + 1, j + 1, c), u),
        v,
      );
    return mix(side(k), side(k + 1), w);
  };
}

/** Half width of a crown, from 0 to 1, at a height between its bottom and its top. */
export function outline(form: Form, t: number) {
  if (t <= 0 || t >= 1) return 0;
  const { waist, square } = habits[form];
  if (form === "spruce" || form === "larch")
    return Math.pow(1 - t, 0.86) * Math.min(1, 0.55 + t * 5);
  const reach = t < waist ? 1 - t / waist : (t - waist) / (1 - waist);
  return Math.pow(1 - Math.pow(reach, square), 1 / square);
}

type Node = {
  at: T.Vector3;
  way: T.Vector3;
  parent: number;
  children: number[];
  radius: number;
  // Distance in steps to the furthest tip.
  reach: number;
};
class Skeleton {
  nodes: Node[] = [];
  add(at: T.Vector3, parent: number) {
    const from = this.nodes[parent];
    const way = from
      ? at.clone().sub(from.at).normalize()
      : new T.Vector3(0, 1, 0);
    from?.children.push(this.nodes.length);
    this.nodes.push({ at, way, parent, children: [], radius: 0, reach: 0 });
    return this.nodes.length - 1;
  }
  /** A bough carries the wood of everything beyond it. The trunk is 1 at chest height. */
  thicken(tip: number, power: number, height: number) {
    const { nodes } = this;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      let sum = 0;
      for (const c of n.children) {
        sum += Math.pow(nodes[c].radius, power);
        n.reach = Math.max(n.reach, nodes[c].reach + 1);
      }
      n.radius = Math.pow(sum + Math.pow(tip, power) * (sum ? 0.12 : 1), 1 / power);
    }
    const chest = nodes.reduce((a, b) =>
      b.radius > nodes[0].radius * 0.55 &&
      Math.abs(b.at.y - 1.4) < Math.abs(a.at.y - 1.4)
        ? b
        : a,
    );
    const scale = 1 / chest.radius;
    for (const n of nodes) {
      n.radius *= scale;
      n.radius = n.radius > 1 ? 1 + (n.radius - 1) * 0.3 : Math.pow(n.radius, 1.3);
      if (height > 2)
        n.radius *= 1 + 0.75 * Math.exp(-Math.max(0, n.at.y) / (0.028 * height)) * +(n.radius > 0.5);
    }
  }
}

/** Boughs grow towards free light inside the outline of the crown. */
function colonise(form: Form, R: number, H: number, rand: Random, seed: number, count: number) {
  const { base, rise, gaps } = habits[form];
  const bushy = form === "shrub" || form === "hedge";
  const noise = lumps(seed);
  const tall = H * (1 - base);
  const points: T.Vector3[] = [];
  for (let tries = 0; points.length < count && tries < count * 60; tries++) {
    const t = rand(),
      a = rand() * Math.PI * 2,
      d = Math.sqrt(rand());
    const bump = 0.78 + 0.44 * noise(Math.cos(a) * 1.3 + 7, t * 3.2, Math.sin(a) * 1.3 + 7);
    const w = outline(form, t) * bump;
    if (d > w || rand() > 0.25 + 0.75 * Math.pow(d / Math.max(w, 0.05), 2)) continue;
    const p = new T.Vector3(d * Math.cos(a), t, d * Math.sin(a));
    if (noise(p.x * 2.4 + 20, p.y * 4 + 20, p.z * 2.4 + 20) < gaps * 0.3) continue;
    points.push(p.set(p.x * R, H * base + t * tall, p.z * R));
  }
  const tree = new Skeleton();
  const step = Math.cbrt(R * R * tall) * (bushy ? 0.16 : 0.105);
  const lean = [rand() - 0.5, rand() - 0.5].map((v) => v * 0.05);
  let tip = tree.add(new T.Vector3(0, bushy ? -0.02 : -0.25, 0), -1);
  const leader =
    H * base + tall * ({ column: 0.55, ginkgo: 0.7, linden: 0.42, pine: 0.6, ash: 0.3 }[form as string] ?? 0.1);
  for (let y = bushy ? 0.04 : 0.02; y < leader; y += y < 0.7 ? 0.22 + y * 0.3 : step)
    tip = tree.add(
      new T.Vector3(
        lean[0] * y + 0.02 * R * Math.sin(y * 1.1 + seed),
        y,
        lean[1] * y + 0.02 * R * Math.cos(y * 0.9 + seed),
      ),
      tip,
    );
  const { nodes } = tree;
  const nearest = points.map(() => 0),
    far = points.map(() => Infinity),
    done = points.map(() => false);
  // Low on the trunk nothing sprouts: street trees are pruned for the walkers.
  let seen = 0;
  const lowest = H * base * (bushy ? 0 : 0.82);
  const kill = step * 1.55;
  for (let round = 0; round < 70; round++) {
    for (; seen < nodes.length; seen++) {
      const n = nodes[seen];
      if (n.at.y < lowest) continue;
      points.forEach((p, i) => {
        if (done[i]) return;
        // Leaning steeply down is no way to reach the light.
        const drop = Math.max(0, n.at.y - p.y);
        const d = p.distanceTo(n.at) + drop * 0.9;
        if (d < far[i]) [far[i], nearest[i]] = [d, seen];
        if (d < kill) done[i] = true;
      });
    }
    const pulls = new Map<number, T.Vector3>();
    points.forEach((p, i) => {
      if (done[i] || far[i] === Infinity) return;
      const n = nodes[nearest[i]];
      const pull = p.clone().sub(n.at).normalize();
      const sum = pulls.get(nearest[i]);
      if (sum) sum.add(pull);
      else pulls.set(nearest[i], pull);
    });
    if (!pulls.size) break;
    for (const [i, pull] of pulls) {
      const n = nodes[i];
      const way = pull
        .normalize()
        .addScaledVector(n.way, 0.45)
        .add(new T.Vector3((rand() - 0.5) * 0.5, rise + (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.5))
        .normalize();
      const at = n.at.clone().addScaledVector(way, step * (0.85 + 0.3 * rand()));
      if (n.children.some((c) => nodes[c].at.distanceTo(at) < step * 0.45)) {
        points.forEach((_, k) => {
          if (nearest[k] === i && !done[k] && rand() < 0.5) done[k] = true;
        });
        continue;
      }
      tree.add(at, i);
    }
  }
  // Wood bends slowly: every joint moves towards the middle of its neighbours.
  const eased = nodes.map((n) => {
    if (n.parent < 0 || !n.children.length || n.at.y < leader) return n.at;
    const next = n.children.reduce((a, b) => (nodes[a].way.dot(n.way) > nodes[b].way.dot(n.way) ? a : b));
    return n.at.clone().multiplyScalar(0.4).addScaledVector(nodes[n.parent].at, 0.3).addScaledVector(nodes[next].at, 0.3);
  });
  nodes.forEach((n, i) => {
    n.at = eased[i];
    if (n.parent >= 0) n.way.subVectors(n.at, nodes[n.parent].at).normalize();
  });
  tree.thicken(1, 2.35, H);
  return tree;
}

/** A single stem with tiers of boughs, long at the foot and short at the top. */
function tiered(form: Form, R: number, H: number, rand: Random, age: Age) {
  const tree = new Skeleton();
  const { base } = habits[form];
  const spine: number[] = [];
  let tip = tree.add(new T.Vector3(0, -0.2, 0), -1);
  const rungs = age === "young" ? 26 : 44;
  for (let i = 0; i <= rungs; i++) {
    const y = 0.02 + (i / rungs) * (H * 0.985);
    spine.push((tip = tree.add(new T.Vector3(0.012 * R * Math.sin(y), y, 0.012 * R * Math.cos(y * 1.3)), tip)));
  }
  const airy = form === "pine";
  const tiers = airy ? (age === "great" ? 17 : 13) : age === "young" ? 15 : age === "grown" ? 24 : 32;
  let turn = 0;
  for (let i = 0; i < tiers; i++) {
    const t = 1 - Math.pow(1 - (i + 0.3 + 0.4 * rand()) / tiers, 1.25);
    const y = H * (base + t * (0.97 - base));
    const from = spine[Math.min(rungs, Math.round((y / (H * 0.985)) * rungs))];
    const boughs = t > 0.86 ? 4 : form === "larch" ? 5 : 6;
    turn += 1.1;
    for (let k = 0; k < boughs; k++) {
      const a = turn + ((k + (rand() - 0.5) * 0.55) / boughs) * Math.PI * 2;
      const length = R * outline(form, t) * (airy ? 0.55 + 0.55 * rand() : 0.74 + 0.36 * rand()) + 0.04 * R;
      const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
      const pieces = length > R * 0.35 ? 5 : 3;
      let at = from;
      const start = tree.nodes[from].at;
      for (let s = 1; s <= pieces; s++) {
        const u = s / pieces;
        // Old boughs sag under their weight and lift again at the end.
        const sag = length * ((0.12 + 0.45 * t) * u - (0.62 - 0.42 * t) * u * u + 0.2 * u * u * u);
        at = tree.add(
          start
            .clone()
            .addScaledVector(out, length * u)
            .add(new T.Vector3(0, sag, 0)),
          at,
        );
      }
    }
  }
  tree.thicken(1, 2.1, H);
  // The stem tapers steadily whatever its boughs weigh.
  for (const i of spine) {
    const n = tree.nodes[i];
    const flare = 1 + 0.6 * Math.exp(-n.at.y / (0.025 * H));
    n.radius = Math.max(0.04, (1 - n.at.y / H) / (1 - 1.4 / H)) * flare;
  }
  tree.nodes.forEach((n, i) => {
    if (!spine.includes(i) && n.parent >= 0) n.radius = Math.min(n.radius, (form === "larch" ? 0.3 : 0.17) * (0.3 + n.reach / 5));
  });
  tree.nodes[0].radius = 1.7;
  return tree;
}

/** Share of the sprays that grow straight from a bough. */
export const onWood = 0.5;
type Spray = {
  at: T.Vector3;
  way: T.Vector3;
  side: T.Vector3;
  size: number;
  cell: number;
  seed: number;
};
function sprays(form: Form, tree: Skeleton, R: number, H: number, rand: Random, count: number, size: number) {
  const made: Spray[] = [];
  const { hang, base } = habits[form];
  const heart = new T.Vector3(0, H * (base + (1 - base) * 0.42), 0);
  const add = (at: T.Vector3, way: T.Vector3, facing: T.Vector3, s: number) => {
    const side = way.clone().cross(facing).normalize();
    made.push({ at, way: way.normalize(), side, size: s, cell: Math.floor(rand() * 4), seed: rand() });
  };
  const wild = (k: number) =>
    new T.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(2 * k);
  if (form === "spruce" || form === "larch" || form === "pine") {
    const boughs = tree.nodes.filter((n) => n.parent >= 0 && Math.hypot(n.at.x, n.at.z) > R * 0.05);
    const each = count / boughs.length;
    for (const n of boughs) {
      const from = tree.nodes[n.parent].at;
      const outward = new T.Vector3(n.at.x, 0, n.at.z).normalize();
      const across = new T.Vector3(-outward.z, 0, outward.x);
      // More of them grow by the stem, which would show as a dark pole.
      const core = Math.hypot(n.at.x, n.at.z) < R * 0.4;
      const inner = form === "pine" ? (core ? 0.5 : 1.25) : core ? 1.6 : 0.6;
      const share = Math.floor(each * inner + rand());
      for (let k = 0; k < share; k++) {
        const at = from.clone().lerp(n.at, rand());
        if (form === "pine") {
          // Tufts stand up along the outer half of every bough, with air between the tiers.
          const way = outward.clone().multiplyScalar(0.7).addScaledVector(across, (rand() - 0.5) * 1.6);
          add(at, way.setY(0.15 + 0.6 * rand()), new T.Vector3(0, 1, 0).add(wild(0.8)), size * (0.65 + 0.5 * rand()));
          continue;
        }
        if (k % 5 > 2) {
          // Twigs that hang from the bough hide the stem from the side.
          const down = outward.clone().multiplyScalar(0.35).addScaledVector(across, (rand() - 0.5) * 1.3);
          add(at, down.setY(-0.8), outward.clone().add(wild(0.5)), size * (0.6 + 0.4 * rand()));
          continue;
        }
        const dir = k % 3 === 0 ? 0 : k % 3 === 1 ? 1 : -1;
        const way = outward
          .clone()
          .multiplyScalar(0.75)
          .addScaledVector(across, dir * (0.55 + 0.5 * rand()))
          .add(new T.Vector3(0, n.at.y > H * 0.88 ? 0.7 : -0.22 - 0.3 * rand(), 0));
        const facing = new T.Vector3(0, 1, 0).addScaledVector(across, (rand() - 0.5) * 1.7).add(wild(0.25));
        const fit = Math.min(1, 0.5 + (1.3 * (H - n.at.y)) / H);
        add(at, way, facing, size * fit * (0.75 + 0.5 * rand()));
      }
    }
    // Inner twigs hang around the stem and hide it between the tiers.
    const sheath = form === "spruce" ? Math.round(count * 0.15) : 0;
    for (let k = 0; k < sheath; k++) {
      const t = (k + rand()) / sheath,
        a = k * 2.39996;
      const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
      const at = out.clone().multiplyScalar(R * (0.07 + 0.16 * rand()) * (1.05 - t));
      at.y = H * (base + 0.05 + t * (0.88 - base));
      const way = new T.Vector3(-out.z, 0, out.x).multiplyScalar(rand() - 0.5).addScaledVector(out, 0.2);
      add(at, way.setY(-0.9), out.add(wild(0.3)), size * (0.8 + 0.4 * rand()));
    }
    // The leader and its youngest shoots close the top.
    for (let k = 0; k < 16; k++)
      add(
        new T.Vector3(0, H * (0.86 + 0.0075 * k), 0),
        new T.Vector3(Math.cos(k * 2.4) * (1.1 - 0.055 * k), 0.75, Math.sin(k * 2.4) * (1.1 - 0.055 * k)),
        new T.Vector3(-Math.cos(k * 2.4), 0.8, -Math.sin(k * 2.4)),
        size * (0.7 - 0.02 * k),
      );
    return made;
  }
  const twigs = tree.nodes.filter((n) => n.reach <= 4 && n.parent >= 0 && n.at.y > H * base * 0.8);
  const step = twigs[0].at.distanceTo(tree.nodes[twigs[0].parent].at);
  // The first of them sit on the wood, so that a bare plant can show those alone.
  const attached = Math.round(count * onWood);
  for (let i = 0; i < count; i++) {
    const held = i < attached;
    const place = held ? (i + rand()) / attached : (i - attached + rand()) / (count - attached);
    const n = twigs[Math.floor(place * twigs.length)];
    const outward = n.at.clone().sub(heart);
    outward.divide(new T.Vector3(R, H * (1 - base) * 0.5, R)).normalize();
    const at = held ? n.at.clone().lerp(tree.nodes[n.parent].at, rand()) : n.at.clone().add(wild(step * 0.8));
    const way = n.way
      .clone()
      .multiplyScalar(0.55)
      .addScaledVector(outward, 0.5)
      .add(wild(held ? 0.5 : 0.75))
      .add(new T.Vector3(0, -hang * rand() * 1.3, 0));
    add(at, way, outward.clone().add(new T.Vector3(0, 0.5, 0)).add(wild(0.95)), size * (0.72 + 0.5 * rand()));
  }
  return made;
}

const around: T.Vector3[] = [];
for (const x of [-1, 0, 1])
  for (const y of [-1, 0, 1])
    for (const z of [-1, 0, 1])
      if (x || y || z) around.push(new T.Vector3(x, y, z).normalize());

/**
 * How much light reaches a point of the crown from each direction, as a mean
 * and a slope: open + dot(slope, direction).
 */
function openness(leaves: Spray[], R: number, H: number, clear: number) {
  const n = 18,
    grid = new Float32Array(n * n * n);
  const cell = [(2.6 * R) / n, (1.15 * H) / n, (2.6 * R) / n];
  const index = (x: number, y: number, z: number) => {
    const i = Math.floor((x + 1.3 * R) / cell[0]),
      j = Math.floor((y + 0.05 * H) / cell[1]),
      k = Math.floor((z + 1.3 * R) / cell[2]);
    return i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n ? -1 : (i * n + j) * n + k;
  };
  const room = cell[0] * cell[1] * cell[2];
  for (const s of leaves)
    for (const u of [0.25, 0.75])
      for (const v of [-0.25, 0.25]) {
        const p = s.at.clone().addScaledVector(s.way, u * s.size).addScaledVector(s.side, v * s.size);
        const i = index(p.x, p.y, p.z);
        if (i >= 0) grid[i] += (0.25 * s.size * s.size * clear) / room;
      }
  const pace = Math.cbrt(room) * 0.95;
  return (p: T.Vector3): [number, number, number, number] => {
    const light: [number, number, number, number] = [0, 0, 0, 0];
    for (const d of around) {
      let thick = 0;
      for (let s = 0.55; s < 9; s++) {
        const i = index(p.x + d.x * s * pace, p.y + d.y * s * pace, p.z + d.z * s * pace);
        if (i < 0) break;
        thick += grid[i] * pace;
      }
      const through = Math.exp(-thick) / around.length;
      light[0] += 3 * through * d.x;
      light[1] += 3 * through * d.y;
      light[2] += 3 * through * d.z;
      light[3] += through;
    }
    return light;
  };
}
type Openness = ReturnType<typeof openness>;

/**
 * Sprays and boughs keep their own size however wide the tree is: `position` is
 * a part of the radius and height, `reach` the way from there in metres (leaves)
 * or in trunk radii (wood). The fourth part of `reach` is a number of its own.
 */
function geometry(parts: Record<string, [number[], number]>, index: number[]) {
  const g = new T.BufferGeometry();
  for (const [name, [values, size]] of Object.entries(parts))
    g.setAttribute(
      name,
      name === "normal"
        ? directions(values)
        : name === "reach" || name === "light"
          ? halves(values, size)
          : new T.Float32BufferAttribute(values, size),
    );
  g.setIndex(index);
  return g;
}
/** `slim` narrows the sprays: shoots of conifers are long and thin. */
function leafGeometry(leaves: Spray[], R: number, H: number, open: Openness, slim = 1) {
  const position: number[] = [],
    reach: number[] = [],
    uv: number[] = [],
    light: number[] = [],
    index: number[] = [];
  leaves.forEach((s, i) => {
    const flip = s.seed * 97 - Math.floor(s.seed * 97) < 0.5;
    const ends = [0.12, 0.9].map((v) => open(s.at.clone().addScaledVector(s.way, v * s.size)));
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      position.push(s.at.x / R, s.at.y / H, s.at.z / R);
      const p = s.way.clone().multiplyScalar(v - 0.04).addScaledVector(s.side, (u - 0.5) * slim).multiplyScalar(s.size);
      reach.push(p.x, p.y, p.z, s.seed);
      uv.push(((s.cell % 2) + (flip ? 1 - u : u)) / 2, (Math.floor(s.cell / 2) + v) / 2);
      light.push(...ends[v]);
    }
    const j = i * 4;
    index.push(j, j + 1, j + 2, j, j + 2, j + 3);
  });
  return geometry({ position: [position, 3], reach: [reach, 4], uv: [uv, 2], light: [light, 4] }, index);
}
function woodGeometry(
  tree: Skeleton,
  R: number,
  H: number,
  open: Openness,
  least: number,
  sides: (r: number) => number,
  trunk: number,
) {
  const position: number[] = [],
    reach: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    light: number[] = [],
    pieces: [number, number[]][] = [];
  const { nodes } = tree;
  const lit = new Map<number, [number, number, number, number]>();
  const chains: number[][] = [[0]];
  for (let c = 0; c < chains.length; c++) {
    const chain = chains[c];
    for (let i = chain[chain.length - 1]; ; ) {
      const next = nodes[i].children
        .filter((k) => nodes[k].radius >= least)
        .sort((a, b) => nodes[b].radius - nodes[a].radius);
      for (const side of next.slice(1)) chains.push([i, side]);
      if (!next.length) break;
      chain.push((i = next[0]));
    }
    if (chain.length < 2) continue;
    // A bough leaves its parent with its own thickness.
    const start = c ? nodes[chain[1]].radius * 1.15 : nodes[0].radius;
    const count = sides(start);
    const wraps = Math.max(1, Math.round((start * trunk * Math.PI * 2) / 0.45));
    const across = new T.Vector3(1, 0, 0);
    let along = 0;
    chain.forEach((i, k) => {
      const n = nodes[i],
        first = position.length / 3;
      const way = k ? n.way.clone() : nodes[chain[1]].way.clone();
      if (k && k < chain.length - 1) way.add(nodes[chain[k + 1]].way).normalize();
      across.addScaledVector(way, -across.dot(way));
      if (across.lengthSq() < 0.01) across.set(way.y, way.z, way.x).addScaledVector(way, -way.dot(across));
      across.normalize();
      const third = way.clone().cross(across);
      const r = k ? Math.min(start, n.radius) * (k === chain.length - 1 ? 0.55 : 1) : start;
      if (k) along += n.at.distanceTo(nodes[chain[k - 1]].at);
      if (!lit.has(i)) lit.set(i, open(n.at));
      const piece: number[] = [];
      if (k) pieces.push([r, piece]);
      const roots = !c && n.at.y < 0.2 && H > 2;
      for (let j = 0; j <= count; j++) {
        const a = (j / count) * Math.PI * 2;
        const out = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(third, Math.sin(a));
        const wide = r * (roots ? 1 + 0.16 * Math.sin(a * 4 + 1) : 1);
        position.push(n.at.x / R, n.at.y / H, n.at.z / R);
        reach.push(out.x * wide, out.y * wide, out.z * wide, 0);
        normal.push(out.x, out.y, out.z);
        uv.push((j / count) * wraps, along / 1.1);
        light.push(...lit.get(i)!);
        if (k && j) {
          const b = first + j,
            d = b - count - 1;
          piece.push(d - 1, b, b - 1, d - 1, d, b);
        }
      }
    });
  }
  // Thick wood first, so that a part of the list draws the main boughs alone.
  pieces.sort((a, b) => b[0] - a[0]);
  const g = geometry(
    { position: [position, 3], reach: [reach, 4], normal: [normal, 3], uv: [uv, 2], light: [light, 4] },
    pieces.flatMap(([, piece]) => piece),
  );
  g.userData.thick = pieces.reduce((n, [r, piece]) => n + (r >= 0.2 ? piece.length : 0), 0);
  return g;
}

/** Spruces, pines and larches, whose sprays are round and never flat. */
export const needled = (leaf: Leaf) => ["spruce", "pine", "larch"].includes(leaf);

const needles: Record<Age, [number, number, number]> = {
  young: [520, 150, 0.44],
  grown: [2700, 850, 0.6],
  great: [5400, 1500, 0.72],
};
const plenty: Record<Age, [number, number, number, number]> = {
  // Sprays close by and further off, their size in metres and the points that draw the boughs.
  young: [850, 210, 0.3, 130],
  grown: [3900, 900, 0.36, 430],
  great: [6150, 1600, 0.48, 760],
};

/** One plant: leaves and wood, in full and in a lighter version. */
export function growPlant(form: Form, age: Age, seed: number) {
  const [R, H] = stature(form, age);
  const { leaf, density } = habits[form];
  const rand = sequence(seed * 101 + form.length * 17 + H * 3);
  const low = form === "shrub" || form === "hedge";
  const layered = needled(leaf);
  let [many, few, size, points] = plenty[age];
  if (low) [many, few, size, points] = [96, 48, 0.29, 40];
  if (layered) [many, few, size] = needles[age];
  if (layered) {
    many *= 1.6;
    few *= 1.45;
    size *= 0.84;
  }
  many = Math.round(many * density);
  few = Math.round(few * density);
  const tree = layered ? tiered(form, R, H, rand, age) : colonise(form, R, H, rand, seed, points);
  const full = sprays(form, tree, R, H, rand, many, size);
  // The tips of the sprays, and no longer the boughs, reach the measured radius and height.
  const spans = full.map((s) => s.at.clone().addScaledVector(s.way, s.size * 0.75));
  const widest = spans.map((p) => Math.hypot(p.x, p.z)).sort((a, b) => a - b)[Math.floor(spans.length * 0.985)];
  const top = Math.max(...spans.map((p) => p.y));
  const fit = new T.Vector3(R / widest, H / top, R / widest);
  for (const n of tree.nodes) n.at.multiply(fit);
  for (const s of full) s.at.multiply(fit);
  const open = openness(full, R, H, leaf === "spruce" ? 0.45 : leaf === "larch" || leaf === "pine" ? 0.28 : leaf === "fine" ? 0.27 : 0.38);
  const wider = Math.sqrt(many / few) * 0.88;
  const spare = sprays(form, tree, R, H, rand, few, size * wider);
  // Bigger sprays start further in, so that both versions have the same outline.
  for (const s of spare) s.at.addScaledVector(s.way, -0.75 * s.size * (1 - 1 / wider));
  // Nothing grows into the soil.
  for (const s of [...full, ...spare]) s.at.y -= Math.min(0, s.at.y + s.way.y * s.size);
  const trunk = low ? 0.02 : { young: 0.05, grown: 0.15, great: 0.32 }[age];
  const shuffle = (list: Spray[]) => {
    if (!layered) return list;
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const roundness = (r: number) => (r > 0.6 ? 12 : r > 0.25 ? 7 : r > 0.09 ? 4 : 3);
  const slim = leaf === "larch" ? 0.8 : layered ? 0.55 : 1;
  const larch = leaf === "larch";
  return {
    form,
    age,
    leaf,
    radius: R,
    height: H,
    trunk,
    near: {
      leaves: leafGeometry(shuffle(full), R, H, open, slim),
      wood: woodGeometry(tree, R, H, open, larch ? 0.03 : layered ? 0.045 : 0.017, roundness, trunk),
    },
    middle: {
      leaves: leafGeometry(shuffle(spare), R, H, open, slim),
      wood: woodGeometry(tree, R, H, open, layered && !larch ? 0.2 : 0.06, (r) => (r > 0.6 ? 6 : 3), trunk),
    },
  };
}
export type Plant = ReturnType<typeof growPlant>;
