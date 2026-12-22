import type { Drawing } from "./facades";
import { glazed, surfaces } from "./surfaces.ts";

type XYZ = [number, number, number];
type Box = Drawing["boxes"][number];
type Rod = Drawing["rods"][number];

const tile = (name: string) => surfaces.indexOf(name);
const stone = tile("concrete"),
  wood = tile("boards");
// In the order the glass shader draws them.
export const hangings = [
  "dark",
  "blind",
  "half_blind",
  "curtains",
  "sheer",
  "shade",
  "door",
  "frosted",
] as const;
type Hanging = (typeof hangings)[number];

const channels = (color: string) =>
  [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
export function tone(color: string, factor: number) {
  return (
    "#" +
    channels(color)
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v * factor)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
const woody = (color: string) => {
  const [r, g, b] = channels(color);
  return r > g * 1.12 && g > b * 1.08 && r < 215;
};

// The same home always gets the same small differences.
function chance(d: Drawing) {
  let state = 7;
  for (const c of d.name) state = (state * 31 + c.charCodeAt(0)) % 2147483647;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

class Bench {
  boxes: Box[] = [];
  rods: Rod[] = [];

  // A part measures from the middle of its own opening, turned with its wall.
  at(x: number, y: number, z: number, yaw = 0) {
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    return (
      u: number,
      v: number,
      out: number,
      w: number,
      h: number,
      depth: number,
      color: string,
      surface?: number,
      roll = 0,
    ) => {
      if (w <= 0 || h <= 0 || depth <= 0) return;
      this.boxes.push([
        x + u * cos + out * sin,
        y + v,
        z - u * sin + out * cos,
        w,
        h,
        depth,
        color,
        0,
        yaw,
        surface,
        roll,
      ]);
    };
  }
  rod(a: XYZ, b: XYZ, size: number, color: string, tall?: number) {
    this.rods.push(
      tall === undefined ? [a, b, size, color] : [a, b, size, color, tall],
    );
  }
}
type Place = ReturnType<Bench["at"]>;

const pane = "#ffffff";
function hanging(random: () => number, door = false): Hanging {
  if (door) return random() < 0.6 ? "door" : "frosted";
  const pick = random();
  return pick < 0.24
    ? "dark"
    : pick < 0.42
      ? "blind"
      : pick < 0.6
        ? "half_blind"
        : pick < 0.8
          ? "curtains"
          : pick < 0.92
            ? "sheer"
            : "shade";
}

// Four bars around an opening `w` by `h`, `bar` wide and `depth` deep from `out`.
function border(
  put: Place,
  u: number,
  v: number,
  w: number,
  h: number,
  bar: number,
  out: number,
  depth: number,
  color: string,
) {
  for (const s of [-1, 1])
    put(u + s * (w / 2 - bar / 2), v, out, bar, h, depth, color);
  for (const s of [-1, 1])
    put(u, v + s * (h / 2 - bar / 2), out, w - 2 * bar, bar, depth, color);
}

export function windowParts(
  put: Place,
  w: number,
  h: number,
  kind: string,
  frame: string,
  sill: string,
  look: Hanging,
) {
  const glass = glazed + hangings.indexOf(look);
  const dark = tone(frame, 0.72);
  border(put, 0, 0, w, h, 0.055, -0.1, 0.12, frame);
  border(put, 0, 0, w - 0.11, h - 0.11, 0.016, -0.115, 0.1, dark);
  const iw = w - 0.11,
    ih = h - 0.11;
  put(0, 0, -0.165, iw, ih, 0.02, pane, glass);
  const upright = (u: number, wide = 0.05, v = 0, tall = ih) => {
    put(u, v, -0.115, wide, tall, 0.08, frame);
    put(u, v, -0.07, wide * 0.45, tall, 0.02, frame);
  };
  const rail = (v: number, wide = 0.05, u = 0, across = iw) =>
    put(u, v, -0.11, across, wide, 0.09, frame);
  if (kind === "sash") {
    if (w > h * 1.15) {
      // A wide low window slides sideways.
      upright(0, 0.055);
      border(put, iw / 4, 0, iw / 2, ih, 0.032, -0.13, 0.05, frame);
    } else {
      // Two sashes, the lower one in front of the upper one.
      rail(0, 0.055);
      border(put, 0, ih / 4, iw, ih / 2, 0.034, -0.14, 0.04, frame);
      border(put, 0, -ih / 4, iw, ih / 2, 0.042, -0.105, 0.05, frame);
    }
  } else if (kind === "pair" || kind === "triple") {
    const n = kind === "pair" ? 2 : 3;
    const light = h > 1.55 ? ih * 0.24 : 0;
    const widths = n === 3 && w > 1.9 ? [0.26, 0.48, 0.26] : Array(n).fill(1 / n);
    let u = -iw / 2;
    const low = ih - light;
    widths.forEach((part, i) => {
      const span = iw * part;
      if (i) upright(u, 0.06, -light / 2, low);
      border(put, u + span / 2, -light / 2, span, low, 0.04, -0.13, 0.05, frame);
      u += span;
    });
    if (light) {
      rail(ih / 2 - light, 0.06);
      border(put, 0, ih / 2 - light / 2, iw, light, 0.03, -0.135, 0.04, frame);
    }
  } else if (kind === "stair") {
    const rows = Math.max(2, Math.round(h / 0.55));
    for (let i = 1; i < rows; i++) rail(ih * (i / rows - 0.5), 0.035);
    upright(0, 0.035);
  } else border(put, 0, 0, iw, ih, 0.036, -0.13, 0.05, frame);
  // The sill slopes out over the wall, with a drip under its nose.
  put(0, -h / 2 - 0.045, 0.02, w + 0.2, 0.09, 0.2, sill, stone);
  put(0, -h / 2 - 0.098, 0.005, w + 0.16, 0.022, 0.13, tone(sill, 0.8), stone);
  put(0, -h / 2 + 0.008, -0.05, w, 0.02, 0.12, frame);
}

function lever(put: Place, u: number, v: number, out: number, side: number) {
  const brass = "#a88d5a";
  put(u, v, out, 0.045, 0.2, 0.02, brass);
  put(u, v + 0.02, out + 0.035, 0.022, 0.022, 0.06, brass);
  put(u - side * 0.05, v + 0.02, out + 0.06, 0.12, 0.022, 0.018, brass);
  put(u, v + 0.17, out + 0.005, 0.05, 0.05, 0.025, brass);
}

export function doorParts(
  put: Place,
  w: number,
  h: number,
  kind: string,
  frame: string,
  leaf: string,
  side: number,
  look: Hanging,
) {
  const glass = glazed + hangings.indexOf(look);
  const back = -0.165;
  if (kind === "slider") {
    const metal = frame;
    border(put, 0, 0, w, h, 0.055, -0.1, 0.12, metal);
    put(0, 0, back, w - 0.1, h - 0.1, 0.02, pane, glass);
    for (const s of [-1, 1])
      border(
        put,
        s * (w / 4 - 0.02),
        0,
        w / 2,
        h - 0.1,
        0.055,
        s > 0 ? -0.11 : -0.135,
        0.04,
        metal,
      );
    put(0.06, -0.05, -0.08, 0.025, 0.24, 0.03, "#8f9294");
    return;
  }
  // Steel threshold and the jambs with their stops.
  put(0, -h / 2 + 0.012, -0.04, w + 0.02, 0.035, 0.24, "#8b8d8a");
  for (const s of [-1, 1]) {
    put(s * (w / 2 - 0.035), 0, -0.075, 0.07, h, 0.15, frame);
    put(s * (w / 2 - 0.082), 0, -0.12, 0.024, h, 0.06, tone(frame, 0.8));
  }
  put(0, h / 2 - 0.035, -0.075, w - 0.14, 0.07, 0.15, frame);
  let top = h / 2 - 0.07,
    left = -w / 2 + 0.07,
    right = w / 2 - 0.07;
  const foot = -h / 2 + 0.03;
  if (h > 2.24) {
    const bar = foot + 2.06;
    put(0, bar + 0.03, -0.085, w - 0.14, 0.06, 0.13, frame);
    const tall = top - bar - 0.06;
    put(0, top - tall / 2, back, w - 0.14, tall, 0.02, pane, glass);
    border(put, 0, top - tall / 2, w - 0.14, tall, 0.025, -0.14, 0.04, frame);
    top = bar;
  }
  if (kind === "side" && w > 1.15) {
    const post = side > 0 ? right - (w - 0.14) * 0.32 : left + (w - 0.14) * 0.32;
    const [a, b] = side > 0 ? [post, right] : [left, post];
    const tall = top - foot;
    put(post, foot + tall / 2, -0.085, 0.06, tall, 0.13, frame);
    put((a + b) / 2, foot + tall / 2, back, b - a, tall, 0.02, pane, glass);
    border(put, (a + b) / 2, foot + tall / 2, b - a, tall, 0.045, -0.13, 0.05, frame);
    put((a + b) / 2, foot + 0.35, -0.13, b - a, 0.7, 0.05, leaf);
    if (side > 0) right = post - 0.03;
    else left = post + 0.03;
  }
  const leaves = kind === "double" ? 2 : 1;
  const span = (right - left) / leaves,
    tall = top - foot;
  for (let i = 0; i < leaves; i++) {
    const u = left + span * (i + 0.5),
      v = foot + tall / 2;
    const inner = span - 0.012;
    const line = tone(leaf, 0.72),
      lift = tone(leaf, 1.12);
    // Glass sits in the leaf between its stiles, so the leaf is built around it.
    const lower = kind === "small" ? tall * 0.62 : tall * 0.3,
      stile = Math.min(0.13, inner * 0.17),
      head = kind === "small" ? 0.17 : 0.13;
    put(u, foot + lower / 2, -0.13, inner, lower, 0.05, leaf);
    for (const s of [-1, 1])
      put(u + s * (inner / 2 - stile / 2), v + lower / 2, -0.13, stile, tall - lower, 0.05, leaf);
    put(u, top - head / 2, -0.13, inner - 2 * stile, head, 0.05, leaf);
    const gw = inner - 2 * stile,
      gh = tall - lower - head,
      gv = top - head - gh / 2;
    put(u, gv, -0.15, gw, gh, 0.02, pane, glass);
    border(put, u, gv, gw + 0.03, gh + 0.03, 0.028, -0.1, 0.025, lift);
    // Raised panels under the glass, two across and one or two high.
    const rows = kind === "small" ? 2 : 1,
      across = inner > 0.62 ? 2 : 1;
    const area = lower - 0.2,
      pw = (inner - 0.14 - 0.08 * across) / across,
      ph = (area - 0.08 * (rows - 1)) / rows;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < across; c++) {
        const pu = u + (c - (across - 1) / 2) * (pw + 0.08),
          pv = foot + 0.13 + ph / 2 + r * (ph + 0.08);
        border(put, pu, pv, pw, ph, 0.018, -0.101, 0.012, line);
        put(pu, pv, -0.1, pw - 0.09, ph - 0.09, 0.016, lift);
      }
    if (leaves === 1 || i === 1) {
      const s = leaves === 1 ? side : -1;
      lever(put, u + s * (inner / 2 - 0.07), foot + 0.96, -0.095, s);
    }
    if (i) put(u - span / 2, v, -0.1, 0.05, tall, 0.03, tone(leaf, 0.9));
  }
}

// `v` is the top of the opening.
export function headParts(
  put: Place,
  w: number,
  h: number,
  style: string,
  color: string,
  brick: string,
  random: () => number,
) {
  // Bricks on end that lean away from the middle.
  const soldiers = (across: number, rise: number, tall: number, tint: string) => {
    const n = Math.max(5, 2 * Math.round(across / 0.15) + 1);
    put(0, rise * 0.4 + tall / 2, 0.004, across * 0.98, tall * 0.94, 0.02, tone("#b5ab9b", 0.92));
    for (let i = 0; i < n; i++) {
      const f = (2 * i + 1) / n - 1;
      put(
        (f * across) / 2,
        tall / 2 + rise * (1 - f * f),
        0.014,
        across / n - 0.012,
        tall,
        0.03,
        tone(tint, 0.84 + 0.3 * random()),
        undefined,
        -f * Math.min(0.24, (4 * rise) / across + 0.08),
      );
    }
  };
  const key = (tall: number, wide: number) => {
    for (let i = 0; i < 4; i++)
      put(0, (tall * (i + 0.5)) / 4 - 0.015, 0.035, wide + 0.022 * i, tall / 4, 0.11, color, stone);
  };
  const block = (u: number, v: number, a: number, b: number, depth = 0.08) =>
    put(u, v, depth / 2 - 0.01, a, b, depth, color, stone);
  if (style === "lintel" || style === "flat_stone") {
    block(0, 0.1, w + 0.3, 0.2);
    put(0, 0.215, 0.042, w + 0.35, 0.03, 0.12, tone(color, 1.04), stone);
    put(0, -0.004, 0.02, w + 0.28, 0.012, 0.07, tone(color, 0.6));
  } else if (style === "keystone_and_ends") {
    soldiers(w + 0.02, 0.035, 0.22, brick);
    key(0.3, 0.13);
    for (const s of [-1, 1]) block(s * (w / 2 + 0.075), 0.09, 0.16, 0.3, 0.075);
  } else if (style === "raised_centre") {
    block(0, 0.09, w + 0.32, 0.18);
    block(0, 0.225, w * 0.46, 0.1, 0.095);
    put(0, 0.285, 0.05, w * 0.5, 0.025, 0.13, tone(color, 1.04), stone);
    for (const s of [-1, 1])
      put(s * (w * 0.36 + 0.08), 0.19, 0.04, w * 0.26 + 0.15, 0.022, 0.11, tone(color, 1.04), stone);
  } else if (style === "brick_arch")
    soldiers(w + 0.14, Math.min(0.12, w * 0.09), 0.21, tone(color, 1));
  else {
    // Dressed stones all around, with a joint between each pair.
    block(0, 0.075, w + 0.3, 0.15);
    const n = Math.max(3, Math.round(h / 0.32));
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++)
        block(
          s * (w / 2 + 0.07 + (i % 2) * 0.012),
          -h * ((i + 0.5) / n),
          0.14 + (i % 2) * 0.025,
          h / n - 0.012,
        );
  }
}

function corniceParts(put: Place, w: number, color: string) {
  const dark = tone(color, 0.62);
  for (const [v, depth, tall] of [
    [-0.035, 0.42, 0.07],
    [-0.1, 0.34, 0.06],
    [-0.16, 0.25, 0.06],
    [-0.54, 0.1, 0.05],
    [-0.6, 0.07, 0.06],
  ])
    put(0, v, depth / 2, w, tall, depth, color, stone);
  put(0, -0.35, 0.02, w, 0.33, 0.04, tone(color, 0.94), stone);
  put(0, -0.195, 0.1, w, 0.012, 0.2, dark);
  const small = Math.max(4, Math.round(w / 0.16));
  for (let i = 0; i < small; i++)
    put(w * ((i + 0.5) / small - 0.5), -0.235, 0.075, 0.08, 0.07, 0.09, color, stone);
  const large = Math.max(2, Math.round(w / 0.95));
  for (let i = 0; i <= large; i++) {
    const u = (w - 0.2) * (i / large - 0.5);
    put(u, -0.27, 0.13, 0.13, 0.14, 0.26, color, stone);
    put(u, -0.39, 0.09, 0.11, 0.12, 0.18, color, stone);
    put(u, -0.49, 0.06, 0.09, 0.1, 0.11, color, stone);
  }
}

function deckParts(put: Place, w: number, thick: number, depth: number, color: string) {
  // Boards underfoot and overhead, closed by a rim the colour of the balcony.
  const plank = woody(color) ? color : "#8d7a66";
  const under = woody(color) ? tone(color, 0.95) : tone(color, 0.9);
  const rim = Math.max(0.16, thick);
  put(0, -0.018, depth / 2 + 0.02, w + 0.08, 0.036, depth + 0.05, plank, wood);
  put(0, -rim + 0.02, depth / 2, w - 0.08, 0.02, depth - 0.06, under, wood);
  put(0, -rim / 2 - 0.03, depth - 0.02, w, rim - 0.02, 0.045, color, wood);
  for (const s of [-1, 1])
    put(s * (w / 2 - 0.022), -rim / 2 - 0.03, depth / 2, 0.045, rim - 0.02, depth - 0.05, color, wood);
  const n = Math.max(1, Math.round(w / 0.62));
  for (let i = 1; i < n; i++)
    put(w * (i / n - 0.5), -rim + 0.002, depth / 2, 0.045, 0.035, depth - 0.08, tone(under, 0.86), wood);
}

export function railParts(b: Bench, p: XYZ, q: XYZ, height: number, color: string) {
  const at = (f: number, h: number): XYZ => [
    p[0] + (q[0] - p[0]) * f,
    p[1] + (q[1] - p[1]) * f + h,
    p[2] + (q[2] - p[2]) * f,
  ];
  const run = Math.hypot(q[0] - p[0], q[2] - p[2]);
  if (run < 0.02) return;
  b.rod(at(0, height), at(1, height), 0.042, color, 0.024);
  b.rod(at(0, height - 0.1), at(1, height - 0.1), 0.016, color);
  b.rod(at(0, 0.09), at(1, 0.09), 0.02, color);
  const n = Math.max(1, Math.round(run / 0.115));
  for (let i = 0; i <= n; i++) {
    const end = i === 0 || i === n;
    b.rod(
      at(i / n, end ? 0 : 0.09),
      at(i / n, end ? height + 0.05 : height),
      end ? 0.034 : 0.0125,
      color,
    );
    if (end) {
      const [x, y, z] = at(i / n, height + 0.07);
      b.boxes.push([x, y, z, 0.05, 0.045, 0.05, color]);
    }
  }
}

function postParts(b: Bench, p: XYZ, q: XYZ, color: string) {
  for (const s of [-1, 1])
    b.rod([p[0] + s * 0.075, p[1], p[2]], [q[0] + s * 0.075, q[1], q[2]], 0.026, color);
  const tall = p[1] - q[1];
  const n = Math.max(1, Math.round(tall / 0.75));
  for (let i = 0; i < n; i++) {
    const y = q[1] + (tall * (i + 0.5)) / n;
    // A ring held between the two bars.
    let last: XYZ | undefined;
    for (let k = 0; k <= 8; k++) {
      const a = (k * Math.PI) / 4;
      const next: XYZ = [p[0] + 0.06 * Math.cos(a), y + 0.06 * Math.sin(a), p[2]];
      if (last) b.rod(last, next, 0.009, color);
      last = next;
    }
  }
  b.boxes.push([q[0], q[1] + 0.012, q[2], 0.24, 0.025, 0.12, color]);
  b.boxes.push([p[0], p[1] - 0.03, p[2], 0.22, 0.05, 0.07, color]);
}

function flightParts(b: Bench, d: Drawing) {
  const lift = ([x, y, z]: XYZ, h: number): XYZ => [x, y + h, z];
  for (let i = 1; i < d.flight.length; i++) {
    const a = d.flight[i - 1],
      c = d.flight[i];
    for (const side of [0, 1]) {
      const p = a[side],
        q = c[side];
      b.rod(lift(p, -0.1), lift(q, -0.1), 0.022, d.iron, 0.2);
      b.rod(lift(p, 0.12), lift(q, 0.12), 0.016, d.iron);
      b.rod(lift(p, 0.86), lift(q, 0.86), 0.014, d.iron);
      b.rod(lift(p, 0.96), lift(q, 0.96), 0.042, d.iron, 0.026);
      const last = i === d.flight.length - 1;
      b.rod(lift(p, -0.05), lift(p, i === 1 ? 1.03 : 0.96), i === 1 ? 0.036 : 0.0135, d.iron);
      const mid = p.map((v, k) => (v + q[k]) / 2) as XYZ;
      b.rod(lift(mid, 0.02), lift(mid, 0.96), 0.0125, d.iron);
      if (last) {
        b.rod(q, lift(q, 1.03), 0.036, d.iron);
        b.boxes.push([q[0], q[1] + 1.06, q[2], 0.055, 0.05, 0.055, d.iron]);
      }
    }
  }
}

// Draw a home's named parts in full. Boxes that no part stands for keep their shape
// and take a surface that suits their colour.
export function craft(d: Drawing): Drawing {
  const random = chance(d);
  const b = new Bench();
  const spent = new Set<number>(),
    gone = new Set<number>();
  const paths = new Set([d.path ?? -1, ...(d.paths ?? [])]);
  const usual = hanging(random);
  for (const part of d.parts ?? []) {
    const [kind, b0, b1, r0, r1, ...rest] = part;
    for (let i = b0; i < b1; i++) spent.add(i);
    for (let i = r0; i < r1; i++) gone.add(i);
    if (kind === "rail" || kind === "post") {
      const [ax, ay, az, bx, by, bz, ...look] = rest as number[];
      if (kind === "rail")
        railParts(b, [ax, ay, az], [bx, by, bz], look[0], rest[7] as string);
      else postParts(b, [ax, ay, az], [bx, by, bz], rest[6] as string);
      continue;
    }
    const [x, y, z, w, h, yaw] = rest as number[];
    const look = rest.slice(6) as string[];
    const put = b.at(x, y, z, yaw);
    if (kind === "window")
      windowParts(
        put,
        w,
        h,
        look[0],
        look[1],
        "#c8bba6",
        random() < 0.6 ? usual : hanging(random),
      );
    else if (kind === "door")
      doorParts(put, w, h, look[0], look[1], look[2], x > 0 ? -1 : 1, hanging(random, look[0] !== "slider"));
    else if (kind === "head")
      headParts(put, w, h, look[0], look[1], d.brick, random);
    else if (kind === "cap") {
      put(0, 0.005, -0.38, w, 0.05, 1.0, look[0]);
      put(0, -0.05, 0.075, w, 0.09, 0.025, tone(look[0], 0.93));
    } else if (kind === "cornice") corniceParts(put, w, look[0]);
    else if (kind === "deck")
      deckParts(put, w, h, Number(look[0]), look[1]);
  }
  const place = new Map<number, number>();
  d.boxes.forEach((box, i) => {
    if (spent.has(i)) return;
    place.set(i, b.boxes.length);
    const [, , , w, h, depth, color, tilt, turn, surface] = box;
    if (paths.has(i) || surface !== undefined || Math.min(w, h, depth) < 0.025)
      b.boxes.push(box);
    else
      b.boxes.push([
        ...(box.slice(0, 7) as [number, number, number, number, number, number, string]),
        tilt ?? 0,
        turn ?? 0,
        woody(color) ? wood : stone,
      ]);
  });
  const ramp = d.rampRails;
  let rampRails: [number, number] | undefined;
  d.rods.forEach((r, i) => {
    if (gone.has(i)) return;
    if (ramp && i === ramp[0]) rampRails = [b.rods.length, b.rods.length + ramp[1] - ramp[0]];
    b.rods.push(r);
  });
  flightParts(b, d);
  return {
    ...d,
    full: true,
    boxes: b.boxes,
    rods: b.rods,
    ...(d.path === undefined ? {} : { path: place.get(d.path) }),
    ...(d.paths ? { paths: d.paths.map((i) => place.get(i)!) } : {}),
    ...(rampRails ? { rampRails } : {}),
  };
}
