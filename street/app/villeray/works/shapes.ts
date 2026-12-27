import * as T from "three";
import { Kit, type Stuff, type Vec } from "../kit.ts";
import { boardCells, boardSizes } from "./boards.ts";
import { heavy, type Board } from "./setup.ts";

const orange: Stuff = { colour: "#ff4f0a", rough: 0.55 },
  band: Stuff = { colour: "#f4f4ee", rough: 0.35 },
  rubber: Stuff = { colour: "#1b1b1c", rough: 0.9 },
  black: Stuff = { colour: "#151515", rough: 0.6 },
  yellow: Stuff = { colour: "#e0a010", rough: 0.45 },
  steel: Stuff = { colour: "#8d9194", rough: 0.4, metal: 0.7 },
  dark: Stuff = { colour: "#33363a", rough: 0.6, metal: 0.3 },
  glass: Stuff = { colour: "#1a2329", rough: 0.08, metal: 0.2 },
  white: Stuff = { colour: "#e9e9e4", rough: 0.4 },
  wood: Stuff = { colour: "#b08a57", rough: 0.85 };

/** Solids and one lettered board, with a place on the sheet for every corner. */
class Shape extends Kit {
  private drawn = new Map<number, [number, number]>();
  /** A board that faces ahead. */
  board(name: Board, [x, y, z]: Vec) {
    const [w, h] = boardSizes[name],
      [u, v, wide, tall] = boardCells[name];
    const corners =
      w === h
        ? [
            [0, -0.5],
            [0.5, 0],
            [0, 0.5],
            [-0.5, 0],
          ]
        : [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
          ];
    this.of(dark);
    const first = this.positions.length / 3;
    // Seen from ahead, what is on its right lies at a smaller z.
    this.prism(corners.map(([a, b]) => [a * w, b * h] as [number, number]), 0, 0.012);
    const count = this.positions.length / 3;
    for (let i = first; i < count; i++) {
      const [a, b, c] = this.positions.slice(i * 3, i * 3 + 3);
      const front = this.normals[i * 3 + 2] > 0.5;
      this.positions.splice(i * 3, 3, x + c, y + b, z - a);
      const [na, nb, nc] = this.normals.slice(i * 3, i * 3 + 3);
      this.normals.splice(i * 3, 3, nc, nb, -na);
      if (!front) continue;
      this.colours.splice(i * 3, 3, 1, 1, 1);
      this.finish.splice(i * 3, 3, 0.4, 0, 0);
      this.drawn.set(i, [(u + 1 + (a / w + 0.5) * (wide - 2)) / 1024, 1 - (v + 1 + (0.5 - b / h) * (tall - 2)) / 512]);
    }
    return this;
  }
  /** A bar across the way ahead. */
  across(x: number, y: number, z0: number, z1: number, r: number, sides = 8) {
    return this.tube(
      [
        [x, y, z0],
        [x, y, z1],
      ],
      r,
      sides,
    );
  }
  wheel(x: number, r: number, inner: number, outer: number) {
    const way = Math.sign(outer - inner);
    this.of(rubber).across(x, r, inner, outer, r, 28);
    this.of(steel).across(x, r, outer - way * 0.05, outer + way * 0.012, r * 0.6, 22);
    this.of(dark).across(x, r, outer, outer + way * 0.018, r * 0.44, 18);
    this.of(steel).across(x, r, outer, outer + way * 0.045, r * 0.22, 12);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      this.across(x + Math.cos(a) * r * 0.33, r + Math.sin(a) * r * 0.33, outer, outer + way * 0.035, r * 0.05, 5);
    }
    return this;
  }
  geometry() {
    const g = super.geometry();
    const [x, y, w, h] = boardCells.blank;
    const plain = [(x + w / 2) / 1024, 1 - (y + h / 2) / 512];
    const uv = Array.from({ length: this.positions.length / 3 }, (_, i) => this.drawn.get(i) ?? plain);
    return g.setAttribute("uv", new T.Float32BufferAttribute(uv.flat(), 2));
  }
}

/** The small cone that marks a job of a day, on its square foot. */
export function cone() {
  const k = new Shape();
  k.of(orange).box([0, 0.018, 0], [0.36, 0.036, 0.36]);
  const at = (h: number) => 0.135 - 0.145 * h;
  const parts: [number, number, Stuff][] = [
    [0.036, 0.34, orange],
    [0.34, 0.44, band],
    [0.44, 0.52, orange],
    [0.52, 0.67, band],
    [0.67, 0.73, orange],
  ];
  for (const [a, b, stuff] of parts) k.of(stuff).turned([[at(a), a], [at(b), b]], 12);
  return k.of(orange).turned([[at(0.73), 0.73], [0.02, 0.74], [0, 0.735]], 8).geometry();
}
/** The orange post of Montréal, which everyone there calls a cone: a tall drum with nine bands on a heavy rubber foot. */
export function drum() {
  const k = new Shape();
  k.of(rubber).turned([[0.31, 0], [0.305, 0.05], [0.25, 0.085], [0.2, 0.1], [0, 0.1]], 16);
  const at = (h: number) => 0.182 - 0.028 * h;
  k.of(orange).turned([[at(0.1), 0.1], [at(0.24), 0.24]], 16);
  const [low, high, bands] = [0.24, 1.13, 9];
  for (let i = 0; i < bands; i++) {
    const [a, b] = [i, i + 1].map((n) => low + ((high - low) * n) / bands);
    k.of(i % 2 ? orange : band).turned([[at(a), a], [at(b), b]], 16);
  }
  k.of(orange).turned([[at(1.13), 1.13], [0.13, 1.17], [0.06, 1.185], [0, 1.185]], 16);
  // The grip by which it is carried.
  return k.box([0, 1.21, 0], [0.035, 0.07, 0.13]).geometry();
}
/** Two striped rails on feet, with a lamp at each end. */
export function barricade() {
  const k = new Shape();
  for (const z of [-0.95, 0.95]) {
    k.of(black).box([0, 0.03, z], [0.62, 0.06, 0.07]);
    k.of(dark).box([0, 0.56, z], [0.045, 1.06, 0.045]);
    k.of({ colour: "#ffb01e", rough: 0.2, glow: 0.5 }).across(-0.03, 1.17, z - 0.0, z + 0.05, 0.075, 10);
    k.of(black).box([0, 1.1, z], [0.07, 0.07, 0.1]);
  }
  for (const y of [0.46, 0.88]) {
    k.of(orange).box([0, y, 0], [0.03, 0.22, 2.36]);
    // Slanted stripes on both faces.
    for (const side of [1, -1])
      for (let i = 0; i < 7; i++) {
        const z = -1.06 + i * 0.325,
          x = side * 0.0165;
        const strip: Vec[][] = [
          [[x, y - 0.11, z], [x, y - 0.11, z + 0.16]],
          [[x, y + 0.11, z + 0.1], [x, y + 0.11, z + 0.26]],
        ];
        k.of(black).sheet(side > 0 ? strip : strip.map((r) => [...r].reverse()));
      }
  }
  return k.geometry();
}
/** A board on folding legs. */
export function standing(name: Board) {
  const k = new Shape();
  const [, h] = boardSizes[name];
  const low = h > 0.6 ? 0.42 : 0.62;
  for (const z of [-0.36, 0.36])
    for (const x of [-0.4, 0.34])
      k.of(dark).tube([[x, 0.02, z], [-0.02, low, z * 0.25]], 0.014, 5);
  k.of(steel).tube([[-0.015, low - 0.05, 0], [-0.015, low + h * 0.9, 0]], 0.016, 6);
  k.of(rubber).box([-0.03, 0.06, 0], [0.24, 0.12, 0.4]);
  return k.board(name, [0.002, low + h / 2, 0]).geometry();
}

/** The outline of a crawler track, from the side. */
const loop = (long: number, tall: number): [number, number][] => {
  const r = tall / 2,
    c = long / 2 - r;
  const arc = (x: number, from: number) =>
    Array.from({ length: 6 }, (_, i): [number, number] => {
      const t = from + (Math.PI * i) / 5;
      return [x + Math.cos(t) * r, r + Math.sin(t) * r];
    });
  return [...arc(c, -Math.PI / 2), ...arc(-c, Math.PI / 2)];
};
function crawler(k: Shape, long: number, tall: number, half: number, wide: number) {
  for (const side of [-1, 1]) {
    const z = side * (half - wide / 2);
    k.of(rubber).prism(loop(long, tall), z - wide / 2, z + wide / 2);
    // Lugs along the top and the bottom.
    for (let x = -long / 2 + tall / 2; x <= long / 2 - tall / 2; x += 0.13)
      for (const y of [tall, 0.012]) k.box([x, y, z], [0.05, 0.026, wide]);
    const out = z + (side * wide) / 2;
    k.of(yellow).box([0, tall / 2, out], [long - tall * 1.15, tall * 0.36, 0.05]);
    for (const x of [-1, 1]) k.of(dark).across((x * (long - tall)) / 2, tall / 2, out - 0.03, out + 0.03, tall * 0.33, 12);
  }
}
export function tracks() {
  const k = new Shape();
  crawler(k, 2.05, 0.5, 0.85, 0.36);
  k.of(dark).box([0, 0.36, 0], [1.15, 0.26, 1.05]);
  k.turned([[0.42, 0.48], [0.42, 0.62], [0, 0.62]], 16);
  // The blade that pushes the earth back.
  k.of(yellow).box([-1.28, 0.3, 0], [0.06, 0.38, 1.66]);
  for (const z of [-0.3, 0.3]) k.box([-0.95, 0.27, z], [0.66, 0.09, 0.09]);
  return k.geometry();
}
/** The cab, the arm and the bucket of a small digger, turning around the middle of its tracks. */
export function digger() {
  const k = new Shape();
  k.of(dark).box([-0.05, 0.68, 0], [1.75, 0.12, 1.42]);
  // The engine and its round counterweight.
  k.of(yellow).prism([[-1.02, 0.72], [-0.2, 0.72], [-0.2, 1.42], [-0.62, 1.42], [-0.96, 1.3], [-1.04, 1.05]], -0.72, 0.72);
  k.of(dark).box([-0.62, 1.43, 0.3], [0.5, 0.02, 0.5]);
  k.of(steel).tube([[-0.75, 1.4, -0.45], [-0.75, 1.66, -0.45]], 0.035, 8);
  // The cab stands to the left of the arm.
  const cab: [number, number][] = [[-0.3, 0.74], [0.78, 0.74], [0.84, 1.2], [0.62, 2.24], [-0.24, 2.24], [-0.34, 1.5]];
  k.of(glass).prism(cab, -0.7, 0.14);
  k.of(yellow).prism([[-0.36, 2.22], [0.7, 2.22], [0.66, 2.32], [-0.3, 2.32]], -0.74, 0.18);
  for (const z of [-0.7, 0.14]) {
    k.of(dark).tube([[0.81, 0.78, z], [0.85, 1.2, z], [0.63, 2.24, z]], 0.032, 6);
    k.tube([[-0.31, 0.78, z], [-0.35, 1.5, z], [-0.25, 2.24, z]], 0.032, 6);
    k.tube([[0.28, 0.78, z], [0.24, 2.24, z]], 0.026, 6);
  }
  k.of(yellow).box([0.24, 0.92, -0.715], [1.08, 0.36, 0.03]);
  // Arm: boom up and out, stick down, bucket.
  const z = 0.36;
  k.of(dark).box([0.92, 0.84, z], [0.4, 0.38, 0.3]);
  k.of(yellow).prism([[0.92, 0.78], [1.08, 0.86], [1.5, 1.72], [2.42, 2.2], [2.36, 2.38], [1.36, 2.02], [0.86, 0.98]], z - 0.1, z + 0.1);
  k.prism([[2.3, 2.52], [2.16, 2.4], [2.62, 0.72], [2.74, 0.74], [2.62, 1.9]], z - 0.075, z + 0.075);
  const ram = (a: Vec, b: Vec) => {
    const m: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    k.of(dark).tube([a, m], 0.052, 8);
    k.of({ colour: "#d8dadb", rough: 0.15, metal: 0.9 }).tube([m, b], 0.03, 8);
  };
  ram([1.12, 0.78, z], [1.72, 1.7, z]);
  ram([1.5, 2.22, z], [2.2, 2.5, z]);
  ram([2.56, 2.2, z], [2.84, 1.02, z]);
  k.of(dark).tube([[2.8, 1.04, z], [2.68, 0.66, z]], 0.035, 6);
  k.of({ colour: "#4c4a45", rough: 0.55, metal: 0.5 });
  k.prism([[2.62, 0.72], [2.86, 0.7], [2.98, 0.42], [2.86, 0.14], [2.56, 0.06], [2.34, 0.2], [2.52, 0.34]], z - 0.26, z + 0.26);
  for (let i = 0; i < 4; i++) k.of(steel).box([2.31, 0.17, z - 0.21 + i * 0.14], [0.14, 0.035, 0.05]);
  for (const side of [-0.55, 0.05]) k.of({ colour: "#fff6d8", glow: 0.35, rough: 0.2 }).box([0.72, 2.27, side], [0.05, 0.07, 0.12]);
  return k.geometry();
}

/** The front of a heavy truck, up to its cab, and the frame and wheels under all of it. */
function lorry(k: Shape, paint: Stuff, long: number) {
  const half = long / 2,
    w = 1.17;
  k.of(dark).box([-0.1, 0.78, 0], [long - 0.5, 0.2, 0.84]);
  // Bonnet and cab.
  k.of(paint).prism([[half - 1.35, 0.72], [half - 0.12, 0.72], [half - 0.06, 1.3], [half - 0.16, 1.52], [half - 1.35, 1.68]], -0.88, 0.88);
  k.prism([[half - 2.75, 0.66], [half - 1.3, 0.66], [half - 1.3, 1.66], [half - 2.75, 1.66]], -w, w);
  k.of(glass).prism([[half - 2.72, 1.64], [half - 1.32, 1.64], [half - 1.66, 2.5], [half - 2.72, 2.5]], -w + 0.03, w - 0.03);
  k.of(paint).prism([[half - 2.8, 2.48], [half - 1.62, 2.48], [half - 1.78, 2.64], [half - 2.76, 2.66]], -w, w);
  for (const z of [-w + 0.02, w - 0.02]) {
    k.tube([[half - 1.31, 1.62, z], [half - 1.65, 2.52, z]], 0.045, 6);
    k.box([half - 2.68, 2.06, z], [0.12, 0.9, 0.05]);
    k.of(dark).tube([[half - 1.4, 1.72, z], [half - 1.24, 1.8, z * 1.14]], 0.016, 5);
    k.box([half - 1.22, 1.98, z * 1.15], [0.07, 0.46, 0.2]);
    k.of(steel).box([half - 2.05, 0.52, z * 0.97], [0.62, 0.06, 0.24]);
    k.of(paint);
  }
  // Grille, bumper, lamps, orange beacons.
  k.of(steel).box([half - 0.075, 1.06, 0], [0.05, 0.5, 0.86]);
  for (let i = 0; i < 5; i++) k.of(black).box([half - 0.045, 0.88 + i * 0.09, 0], [0.02, 0.045, 0.78]);
  k.of(dark).box([half - 0.02, 0.6, 0], [0.16, 0.26, 2.2]);
  for (const z of [-0.68, 0.68]) k.of({ colour: "#f3f3ea", rough: 0.12, glow: 0.12 }).box([half - 0.08, 1.05, z], [0.06, 0.2, 0.26]);
  for (const z of [-0.7, 0.7]) k.of({ colour: "#ff9a16", rough: 0.2, glow: 0.7 }).box([half - 2.2, 2.71, z], [0.16, 0.1, 0.24]);
  // Fenders and wheels: one axle ahead, two behind.
  for (const side of [-1, 1]) {
    k.of(paint).box([half - 0.86, 1.06, side * 1.02], [1.16, 0.08, 0.32]);
    k.wheel(half - 0.86, 0.5, side * 0.84, side * 1.15);
    for (const x of [-half + 0.78, -half + 1.92]) k.wheel(x, 0.5, side * 0.62, side * 1.15);
    k.of({ colour: "#a3121a", rough: 0.3, glow: 0.12 }).box([-half + 0.05, 0.82, side * 0.92], [0.05, 0.12, 0.26]);
    k.of(steel).across(half - 3.15, 0.72, side * 0.62, side * 1.12, 0.27, 14);
  }
}
export function dumper() {
  const k = new Shape(),
    half = heavy.dumper[0];
  lorry(k, { colour: "#b3201f", rough: 0.35 }, half * 2);
  const paint: Stuff = { colour: "#9b9d9c", rough: 0.55, metal: 0.35 };
  const front = half - 2.95,
    rear = -half + 0.02;
  k.of(paint).box([(front + rear) / 2, 1.1, 0], [front - rear, 0.12, 2.26]);
  for (const z of [-1.12, 1.12]) {
    k.of(paint).box([(front + rear) / 2, 1.72, z], [front - rear, 1.2, 0.07]);
    k.box([(front + rear) / 2, 2.34, z * 1.02], [front - rear + 0.06, 0.09, 0.13]);
    for (let i = 0; i < 6; i++) k.box([rear + 0.25 + (i * (front - rear - 0.5)) / 5, 1.72, z * 1.045], [0.09, 1.2, 0.07]);
  }
  k.box([rear + 0.04, 1.68, 0], [0.07, 1.12, 2.2]);
  k.box([front - 0.04, 1.85, 0], [0.08, 1.5, 2.26]);
  // The shield over the cab.
  k.prism([[front - 0.05, 2.58], [front + 0.95, 2.76], [front + 0.95, 2.82], [front - 0.05, 2.66]], -1.1, 1.1);
  // Its load: broken road and earth.
  const n = 9;
  k.of({ colour: "#5d4d3d", rough: 1 }).sheet(
    Array.from({ length: n }, (_, i) =>
      Array.from({ length: 7 }, (_, j): Vec => {
        const u = i / (n - 1),
          v = j / 6;
        const bulge = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        return [rear + 0.1 + u * (front - rear - 0.2), 1.98 + 0.42 * bulge + 0.09 * Math.sin(i * 5.1 + j * 3.7), -1.06 + 2.12 * v];
      }),
    ),
  );
  return k.geometry();
}
/** The truck that sucks a sewer clean: a tank and a thick hose on a boom. */
export function sucker() {
  const k = new Shape(),
    half = heavy.sucker[0];
  lorry(k, white, half * 2);
  const front = half - 3.1,
    rear = -half + 0.3;
  const blue: Stuff = { colour: "#2b5f8f", rough: 0.35 };
  const tank = (x: number, r: number): [Vec, number] => [[x, 1.98, 0], r];
  const parts = [tank(rear - 0.12, 0.7), tank(rear + 0.02, 0.98), tank(front - 0.5, 0.98), tank(front - 0.34, 0.7)];
  k.of(white).tube(parts.map(([p]) => p), parts.map(([, r]) => r), 20);
  for (const x of [rear + 0.35, (rear + front) / 2, front - 0.8]) k.of(blue).tube([[x - 0.05, 1.98, 0], [x + 0.05, 1.98, 0]], 1.0, 20);
  k.of(dark).box([(front + rear) / 2, 0.98, 0], [front - rear, 0.14, 1.5]);
  for (const side of [-1, 1]) k.of(blue).box([-0.35, 1.0, side * 0.96], [1.1, 0.5, 0.34]);
  // The hose reaches down behind.
  k.of(dark).tube([[front - 0.4, 3.02, 0], [0, 3.12, 0], [rear - 0.3, 3.0, 0.1]], 0.06, 8);
  k.of({ colour: "#23262a", rough: 0.75 }).tube(
    [[front - 0.5, 2.98, 0], [0, 3.3, 0], [rear - 0.4, 3.22, 0.1], [rear - 0.95, 2.5, 0.1], [rear - 1.02, 1.3, 0.05], [rear - 1.0, 0.1, 0]],
    0.11,
    10,
  );
  return k.geometry();
}
export function roller() {
  const k = new Shape();
  for (const x of [-0.86, 0.86]) {
    k.of({ colour: "#a7abad", rough: 0.3, metal: 0.75 }).across(x, 0.42, -0.6, 0.6, 0.42, 24);
    k.of(yellow).prism([[x - 0.5, 0.55], [x + 0.5, 0.55], [x + 0.42, 0.9], [x - 0.42, 0.9]], -0.68, 0.68);
    for (const z of [-0.65, 0.65]) k.box([x, 0.55, z], [0.18, 0.5, 0.06]);
  }
  k.of(yellow).prism([[-0.75, 0.62], [0.95, 0.62], [1.02, 1.12], [0.35, 1.2], [0.1, 0.86], [-0.75, 0.86]], -0.5, 0.5);
  k.of(black).box([-0.42, 1.0, 0], [0.46, 0.14, 0.46]);
  k.box([-0.66, 1.26, 0], [0.1, 0.46, 0.46]);
  k.tube([[0.2, 1.12, 0], [0.02, 1.42, 0]], 0.025, 6);
  k.across(0.02, 1.42, -0.17, 0.17, 0.02, 6);
  k.of(yellow).tube([[-0.8, 0.86, -0.58], [-0.86, 2.16, -0.58], [-0.86, 2.16, 0.58], [-0.8, 0.86, 0.58]], 0.035, 8);
  k.of({ colour: "#ff9a16", rough: 0.2, glow: 0.7 }).turned([[0.06, 1.2], [0.06, 1.32], [0, 1.34]], 10, 0.8, 0);
  return k.geometry();
}
/** A small rig that drills into the ground for samples. */
export function drill() {
  const k = new Shape();
  crawler(k, 1.9, 0.42, 0.72, 0.28);
  k.of(orange).prism([[-1.05, 0.46], [0.45, 0.46], [0.45, 0.86], [0.1, 1.18], [-1.05, 1.18]], -0.5, 0.5);
  k.of(black).box([-0.5, 1.2, 0], [0.7, 0.03, 0.66]);
  k.of(steel).box([0.98, 1.85, 0], [0.16, 3.3, 0.24]);
  for (let i = 0; i < 9; i++) k.of(dark).box([1.07, 0.5 + i * 0.34, 0], [0.03, 0.05, 0.22]);
  k.of(orange).box([1.16, 2.25, 0], [0.32, 0.46, 0.34]);
  k.of(steel).tube([[1.2, 2.05, 0], [1.2, 0.02, 0]], 0.045, 8);
  for (let i = 0; i < 9; i++) k.of(dark).turned([[0.045, 0.06 + i * 0.12], [0.1, 0.09 + i * 0.12], [0.045, 0.12 + i * 0.12]], 10, 1.2, 0);
  k.of(orange).tube([[0.1, 1.05, 0.3], [0.94, 2.1, 0.1]], 0.05, 8);
  k.of(black).box([0.3, 1.2, -0.42], [0.3, 0.26, 0.2]);
  return k.geometry();
}
/** The open container for rubble. */
export function skip() {
  const k = new Shape();
  const [l, w] = heavy.skip;
  const paint: Stuff = { colour: "#2f6b46", rough: 0.6, metal: 0.2 };
  k.of(paint).box([0, 0.24, 0], [l * 2, 0.1, w * 2 - 0.1]);
  for (const z of [-1, 1]) {
    k.box([0, 0.92, z * (w - 0.06)], [l * 2, 1.36, 0.05]);
    k.box([0, 1.62, z * (w - 0.05)], [l * 2 + 0.04, 0.1, 0.12]);
    for (let i = 0; i < 9; i++) k.box([-l + 0.2 + (i * (l * 2 - 0.4)) / 8, 0.92, z * (w - 0.02)], [0.08, 1.36, 0.06]);
    k.of(dark).box([0, 0.11, z * 0.5], [l * 2, 0.16, 0.12]);
    for (const x of [-l + 0.3, l - 0.3]) k.across(x, 0.12, z * 0.62, z * 0.82, 0.12, 10);
    k.of(paint);
  }
  for (const x of [-1, 1]) k.box([x * (l - 0.03), 0.92, 0], [0.06, 1.36, w * 2 - 0.12]);
  // Planks, plaster and old roofing up to its edge.
  const heap = (i: number, a: number, b: number) => Math.abs(Math.sin(i * a + b) * 43758.5) % 1;
  k.of({ colour: "#7b7469", rough: 1 }).box([0, 1.1, 0], [l * 2 - 0.16, 0.2, w * 2 - 0.2]);
  const kinds = ["#c9c3b4", "#8f8778", "#a8794a", "#4b4a48", "#b9a98c", "#6b3f33"];
  for (let i = 0; i < 34; i++) {
    const flat = heap(i, 3.1, 7);
    k.of({ colour: kinds[i % 6], rough: 0.95 }).box(
      [(heap(i, 12.9, 1) - 0.5) * (l * 2 - 1.2), 1.2 + heap(i, 7.7, 3) * 0.28, (heap(i, 4.3, 5) - 0.5) * (w * 2 - 0.9)],
      flat > 0.5 ? [0.9, 0.05, 0.16] : [0.34, 0.16, 0.3],
    );
  }
  return k.geometry();
}
/** The trailer whose lamps make an arrow. */
export function arrows() {
  const k = new Shape();
  k.of(orange).box([0, 0.52, 0], [1.3, 0.34, 0.7]);
  k.of(dark).box([1.0, 0.42, 0], [0.9, 0.07, 0.09]);
  for (const side of [-1, 1]) k.wheel(-0.1, 0.3, side * 0.42, side * 0.6);
  k.of(steel).tube([[-0.4, 0.6, 0], [-0.4, 2.0, 0]], 0.045, 8);
  k.of(black).box([-0.45, 2.1, 0], [0.07, 0.95, 1.9]);
  const lamp: Stuff = { colour: "#ffb22a", rough: 0.2, glow: 2.2 };
  // It faces back, to those who come up behind it, and is made to be mirrored.
  const lit: [number, number][] = [[-0.7, 0], [-0.42, 0], [-0.14, 0], [0.14, 0], [0.42, 0], [0.7, 0], [0.46, 0.24], [0.46, -0.24], [0.24, 0.38], [0.24, -0.38]];
  for (const [z, y] of lit) k.of(lamp).tube([[-0.48, 2.1 + y, z], [-0.505, 2.1 + y, z]], 0.06, 10);
  return k.geometry();
}
export function reel() {
  const k = new Shape();
  for (const z of [-0.5, 0.5]) k.of(wood).across(0, 0.72, z - 0.04, z + 0.04, 0.72, 20);
  k.of({ colour: "#22252a", rough: 0.6 }).across(0, 0.72, -0.46, 0.46, 0.52, 20);
  for (const z of [-0.6, 0.6]) k.of(dark).box([0, 0.72, z], [0.12, 0.12, 0.08]);
  k.of({ colour: "#22252a", rough: 0.6 }).tube([[0.5, 0.86, 0.2], [0.75, 0.4, 0.2], [0.98, 0.05, 0.15], [1.5, 0.04, -0.1]], 0.035, 7);
  return k.geometry();
}
export function bricks() {
  const k = new Shape();
  for (const z of [-0.4, 0, 0.4]) k.of(wood).box([0, 0.05, z], [1.1, 0.1, 0.1]);
  k.box([0, 0.12, 0], [1.1, 0.04, 0.95]);
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 4; x++)
      for (let z = 0; z < 3; z++) {
        const tint = ["#9a4a36", "#8b412f", "#a5553f", "#93513f"][(x * 7 + y * 5 + z * 3) % 4];
        if (y === 4 && x > 1) continue;
        k.of({ colour: tint, rough: 0.92 }).box([-0.4 + x * 0.265, 0.21 + y * 0.125, -0.3 + z * 0.3], [0.255, 0.118, 0.29]);
      }
  return k.geometry();
}
/** A scaffold on wheels. */
export function tower() {
  const k = new Shape();
  const [l, w] = heavy.tower;
  for (const x of [-l + 0.05, l - 0.05])
    for (const z of [-w + 0.05, w - 0.05]) {
      k.of(yellow).tube([[x, 0.12, z], [x, 3.0, z]], 0.024, 6);
      k.of(rubber).across(x, 0.08, z - 0.025, z + 0.025, 0.08, 10);
    }
  k.of(yellow);
  for (const x of [-l + 0.05, l - 0.05]) for (let y = 0.4; y < 3; y += 0.4) k.across(x, y, -w + 0.05, w - 0.05, 0.018, 5);
  for (const z of [-w + 0.05, w - 0.05]) {
    k.tube([[-l + 0.05, 0.4, z], [l - 0.05, 1.95, z]], 0.016, 5);
    k.tube([[l - 0.05, 0.4, z], [-l + 0.05, 1.95, z]], 0.016, 5);
    for (const y of [2.5, 2.95]) k.tube([[-l + 0.05, y, z], [l - 0.05, y, z]], 0.018, 5);
  }
  k.of(wood).box([0, 2.02, 0], [l * 2, 0.05, w * 2 - 0.1]);
  return k.geometry();
}
export function pipes() {
  const k = new Shape();
  const pvc: Stuff = { colour: "#3f8f5a", rough: 0.4 };
  for (const [y, z] of [[0.2, -0.24], [0.2, 0.06], [0.45, -0.09]]) k.of(pvc).tube([[-1.55, y, z], [1.45, y, z], [1.46, y, z], [1.58, y, z]], [0.14, 0.14, 0.16, 0.16], 14);
  for (const x of [-1, 0.9]) k.of(wood).box([x, 0.03, -0.05], [0.1, 0.06, 0.8]);
  return k.geometry();
}
export function fence() {
  const k = new Shape();
  const wire: Stuff = { colour: "#a9adae", rough: 0.45, metal: 0.6 };
  k.of(wire).tube([[-1.18, 0.1, 0], [-1.18, 1.85, 0], [1.18, 1.85, 0], [1.18, 0.1, 0]], 0.02, 6);
  k.tube([[-1.18, 0.2, 0], [1.18, 0.2, 0]], 0.012, 5);
  for (let i = 1; i < 16; i++) k.box([-1.18 + i * 0.1475, 1.02, 0], [0.008, 1.64, 0.008]);
  for (let i = 1; i < 9; i++) k.box([0, 0.2 + i * 0.183, 0], [2.36, 0.008, 0.008]);
  for (const x of [-1.18, 1.18]) k.of({ colour: "#b9b6ad", rough: 0.95 }).box([x, 0.07, 0], [0.22, 0.14, 0.6]);
  return k.geometry();
}
/** Loose earth and broken road, one metre around, to be scaled. */
export function spoil() {
  const k = new Shape();
  const rows = 8,
    sides = 18;
  const rough = (i: number, j: number) => Math.sin(i * 4.7 + j * 2.9) * Math.cos(i * 1.9 - j * 5.3);
  k.of({ colour: "#6d5a45", rough: 1 }).sheet(
    Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: sides + 1 }, (_, j): Vec => {
        const t = i / rows,
          a = (-j / sides) * Math.PI * 2;
        const r = (1 - t) * (1 + 0.09 * rough(i, j % sides));
        return [Math.cos(a) * r, Math.max(0, (1 - (1 - t) ** 1.5) * (1 + 0.08 * rough(i + 9, j % sides))), Math.sin(a) * r];
      }),
    ),
  );
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4,
      r = 0.25 + 0.7 * ((i * 0.37) % 1);
    k.of({ colour: i % 3 ? "#83796b" : "#3b3a39", rough: 1 }).box([Math.cos(a) * r, (1 - r ** 1.5) * 0.98, Math.sin(a) * r], [0.13, 0.12, 0.11]);
  }
  return k.geometry();
}
export function barrow() {
  const k = new Shape();
  k.of({ colour: "#1f5d3a", rough: 0.45 }).prism([[-0.42, 0.62], [-0.22, 0.32], [0.3, 0.3], [0.5, 0.62]], -0.3, 0.3);
  k.of(rubber).across(0.55, 0.19, -0.05, 0.05, 0.19, 14);
  for (const z of [-0.24, 0.24]) k.of(wood).tube([[0.55, 0.2, z * 0.3], [-0.95, 0.58, z * 1.15]], 0.02, 6);
  for (const z of [-0.2, 0.2]) k.of(dark).tube([[-0.25, 0.36, z], [-0.32, 0.02, z]], 0.016, 6);
  return k.geometry();
}
/** The ring of a manhole with its lid beside it, and a guard around the hole. */
export function manhole() {
  const k = new Shape();
  const iron: Stuff = { colour: "#3a3837", rough: 0.6, metal: 0.5 };
  k.of(iron).turned([[0.44, 0], [0.44, 0.03], [0.36, 0.03], [0.36, 0.01]], 24);
  k.of({ colour: "#050505", rough: 1 }).turned([[0.36, 0.012], [0, 0.012]], 24);
  k.of(iron).turned([[0.35, 0], [0.35, 0.05], [0, 0.05]], 24, 0.1, 0.92);
  for (const [x, z] of [[-0.6, -0.55], [0.6, -0.55], [0.6, 0.5], [-0.6, 0.5]]) k.of(orange).tube([[x, 0, z], [x, 1.02, z]], 0.02, 6);
  for (const y of [0.55, 1.0]) k.tube([[0.6, y, 0.5], [0.6, y, -0.55], [-0.6, y, -0.55], [-0.6, y, 0.5]], 0.018, 6);
  return k.geometry();
}
/** A plain block, one metre each way, standing on the ground. */
export const block = () => new Shape().of({ colour: "#ffffff", rough: 0.9 }).box([0, 0.5, 0], [1, 1, 1]).geometry();
