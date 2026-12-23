import type { Drawing, Sign, SignLook } from "./facades";
import type { Rect, ShopFront } from "./shopFronts";
import { tone } from "./craft.ts";
import { shopGlass, surfaces } from "./surfaces.ts";

type Box = Drawing["boxes"][number];
type Cover = [kind: "film" | "posters" | "curtain" | "blinds" | "paper", share: number, color: string];
type Bay = {
  kind: "window" | "door" | "double_door" | "flat_door" | "pier" | "shutter";
  at: Rect;
  // Panes side by side, and the height of the bar under a smaller row of glass.
  panes?: number;
  rail?: number;
  // Metres that it stands back from the front.
  back?: number;
  leaf?: string;
  base?: string;
  cover?: Cover;
};
type Lettered = {
  type: "board" | "box" | "letters" | "window" | "blade" | "awning";
  at: Rect;
  ink: string;
  font: string;
  text: string;
  board?: string;
  edge?: string;
  small?: string;
};
/** What a dated photo shows of one shop: metres from the left end of its front and from the sidewalk. */
export type Portrait = {
  seen: string;
  // The name on a sign newer than the city's survey.
  name?: string;
  frame: [color: string, thick?: 1];
  bays: Bay[];
  cladding?: [material: string, color: string];
  fascia?: [bottom: number, top: number, color: string, material: string];
  signs?: Lettered[];
  awning?: { at: Rect; out: number; shape: "sloped" | "box" | "dome" | "folded"; color: string; stripe?: string };
  lamps?: [kind: string, count: number, color: string, height?: number];
  outside?: [kind: string, left: number, right: number, color: string][];
};
/** The parts of a portrait that only a shop close by shows. */
export type Closer = {
  // Entrances that stand back from the street: the opening, how deep, and the doors at the back of it.
  recesses: { at: Rect; deep: number; doors: Bay[]; floor: string }[];
  covers: [at: Rect, ...Cover][];
  blades: { at: Rect; board: string; ink: string; look: SignLook; text: string }[];
  lamps?: Portrait["lamps"];
  outside: NonNullable<Portrait["outside"]>;
};

const behind = "#1d1e1f";
// Tiles of the wall sheet that stand for a cladding.
const tiles: Record<string, string> = {
  brick: "smooth_brick", stone: "cut_stone", tile: "cut_stone", metal: "siding", wood: "boards", stucco: "stucco", panel: "panel",
};
const tileOf = (material?: string) => {
  const i = surfaces.indexOf(tiles[material ?? ""] ?? "");
  return i < 0 ? undefined : i;
};
const apart = (a: string, b: string) =>
  Math.hypot(...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
const cm = (n: number) => Math.round(n * 1000) / 1000;

export type Place = {
  // Where the left end of the portrait and its sidewalk lie on the wall.
  left: number;
  foot: number;
  width: number;
  // The plane of the front, and that of the wall behind it, which must not show at the ends.
  face: number;
  back: number;
  // Nothing of the front may rise above this.
  most: number;
  // The brick or stone of the wall above, and its tile.
  wall?: { color: string; surface: number };
};
const glass = (r: Rect): Box => [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2, -0.093, r[1] - r[0], r[3] - r[2], 0.01, "#59646a", 0, 0, shopGlass];

/** Builds a front from its portrait: boxes and signs for the wall, glass and doors for the room behind. */
export function portraitFront(p: Portrait, at: Place, base: Pick<ShopFront, "kind" | "name" | "known" | "civic" | "seed">) {
  const boxes: Box[] = [],
    signs: Sign[] = [];
  const move = ([l, r, b, t]: Rect): Rect => [cm(l + at.left), cm(r + at.left), cm(b + at.foot), cm(Math.min(at.most, t + at.foot))];
  const put = (l: number, r: number, b: number, t: number, back: number, front: number, color: string, surface?: number) => {
    if (r - l > 0.004 && t - b > 0.004)
      boxes.push([cm((l + r) / 2), cm((b + t) / 2), cm((back + front) / 2), cm(r - l), cm(t - b), cm(front - back), color, 0, 0, surface]);
  };
  const { face } = at;
  const [frame, thick] = p.frame;
  const bar = thick ? 0.11 : 0.055;
  const [material, shade] = p.cladding ?? [undefined, undefined];
  // Masonry of nearly the colour of the wall above is that same wall.
  const same = at.wall && shade && (material === "brick" || material === "stone") && apart(shade, at.wall.color) < 95;
  const stone = same ? at.wall!.color : shade,
    tile = same ? at.wall!.surface : tileOf(material);
  const bays = p.bays.map((b) => ({ ...b, at: move(b.at), rail: b.rail === undefined ? undefined : b.rail + at.foot }));
  const open = bays.filter((b) => b.kind !== "pier" && b.kind !== "flat_door" && b.kind !== "shutter");
  const L = at.left,
    R = at.left + at.width;
  const top = Math.max(...bays.map((b) => b.at[3]));
  const opening: Rect = open.length
    ? [open[0].at[0], open[open.length - 1].at[1], Math.min(...open.map((b) => b.at[2])), Math.max(...open.map((b) => b.at[3]))]
    : [L, R, at.foot, top];
  put(L, R, Math.min(at.foot, opening[2]), top, -0.15, -0.105, behind);

  const panes: Rect[] = [];
  const closer: Closer = { recesses: [], covers: [], blades: [], outside: [] };
  let door: Rect | undefined;
  for (const b of bays) {
    const [l, r, low, high] = b.at;
    const wall = stone ?? frame;
    // The wall under and over an opening that is smaller than the front.
    if (b.kind !== "pier" && top - high > 0.03) put(l, r, high, top, at.back, face, wall, tile);
    if (b.kind === "pier") {
      put(l, r, at.foot, top, at.back, face, wall, tile);
      continue;
    }
    if (b.kind === "shutter") {
      put(l, r, low, high, -0.09, -0.03, b.leaf ?? "#9a9d9f");
      for (let v = low + 0.06; v < high - 0.06; v += 0.24) put(l, r, v, v + 0.1, -0.05, -0.018, tone(b.leaf ?? "#9a9d9f", 0.85));
      if (low - at.foot > 0.05) put(l, r, at.foot, low, at.back, face, b.base ?? wall);
      continue;
    }
    const doorway = b.kind !== "window";
    if (b.kind === "flat_door") {
      const leaf = b.leaf ?? "#5a4636",
        head = b.rail ?? high;
      put(l, r, low, high, -0.1, -0.07, tone(leaf, 0.6));
      put(l + 0.07, r - 0.07, low, head - 0.05, -0.07, -0.045, leaf);
      for (const [q, s] of [[0.12, 0.45], [0.52, 0.9]]) put(l + 0.2, r - 0.2, low + (head - low) * q, low + (head - low) * s, -0.045, -0.034, tone(leaf, 0.84));
      for (const [x0, x1] of [[l, l + 0.07], [r - 0.07, r]]) put(x0, x1, low, high, -0.1, 0.005, frame);
      put(l, r, high - 0.06, high, -0.1, 0.005, frame);
      if (low - at.foot > 0.03) put(l, r, at.foot, low, at.back, face + 0.05, "#a5a39c");
      continue;
    }
    if (low - at.foot > 0.03) {
      if (doorway) put(l, r, at.foot, low, at.back, face + 0.02, "#a5a39c");
      else {
        put(l, r, at.foot, low - 0.04, at.back, b.base ? face - 0.015 : face, b.base ?? wall, b.base ? undefined : tile);
        put(l, r, low - 0.045, low + 0.005, -0.1, face + 0.035, b.base ? tone(b.base, 0.8) : frame);
      }
    }
    // What stands back shows as a shaded opening from afar. Close by the room behind it takes over.
    const deep = b.back !== undefined;
    const z0 = deep ? -0.088 : -0.075,
      z1 = deep ? -0.062 : Math.min(0.03, face);
    const ink = deep ? tone(frame, 0.62) : frame;
    const n = b.kind === "double_door" ? 2 : (b.panes ?? 1);
    const step = (r - l) / n;
    const rows = b.rail && b.rail < high - 0.1 && b.rail > low + 0.3 ? [low, b.rail, high] : [low, high];
    const leaf = doorway ? (b.leaf ?? frame) : frame;
    for (let i = 0; i < n; i++)
      for (let k = 0; k + 1 < rows.length; k++) {
        const swings = doorway && k === 0;
        const m = swings ? 0.09 : bar / 2;
        const pane: Rect = [cm(l + i * step + m), cm(l + (i + 1) * step - m), cm(rows[k] + (swings ? 0.02 : bar / 2)), cm(rows[k + 1] - bar / 2)];
        if (pane[1] - pane[0] < 0.05 || pane[3] - pane[2] < 0.05) continue;
        if (!deep) panes.push(pane);
        boxes.push(glass(pane));
        if (swings) {
          const color = deep ? tone(leaf, 0.7) : leaf;
          for (const [x0, x1] of [[pane[0] - 0.09, pane[0]], [pane[1], pane[1] + 0.09]]) put(x0, x1, low, rows[1], z0, z1 - 0.012, color);
          put(pane[0], pane[1], low, low + 0.2, z0, z1 - 0.014, color);
          if (!door || deep) door = pane;
        }
      }
    for (let i = 0; i <= n; i++) {
      const u = Math.min(r - bar / 2, Math.max(l + bar / 2, l + i * step));
      if (!(doorway && i > 0 && i < n)) put(u - bar / 2, u + bar / 2, low, high, z0, z1, ink);
    }
    for (const v of rows.slice(1)) put(l, r, v - bar, v, z0, z1 - 0.004, ink);
    if (!doorway) put(l, r, low, low + bar, z0, z1 - 0.004, ink);
    if (deep) {
      const last = closer.recesses[closer.recesses.length - 1];
      if (last && Math.abs(last.at[1] - l) < 0.05) {
        last.at = [last.at[0], r, Math.min(last.at[2], low), Math.max(last.at[3], high)];
        last.deep = Math.max(last.deep, b.back!);
        last.doors.push(b);
      } else closer.recesses.push({ at: [l, r, low, high], deep: b.back!, doors: [b], floor: "#8d8a84" });
    } else if (b.cover) closer.covers.push([[l + bar, r - bar, low + bar, rows[rows.length > 2 ? 1 : rows.length - 1] - bar], ...b.cover]);
  }

  const band = p.fascia && ([p.fascia[0] + at.foot, Math.min(at.most, p.fascia[1] + at.foot)] as const);
  if (band && band[1] - band[0] > 0.08) {
    if (band[0] - top > 0.02) put(L, R, top, band[0], at.back, face, stone ?? p.fascia![2], stone ? tile : undefined);
    put(L, R, Math.max(top, band[0]), band[1], at.back, face + 0.05, p.fascia![2], tileOf(p.fascia![3]));
    put(L - 0.02, R + 0.02, band[1] - 0.05, band[1] + 0.01, at.back, face + 0.09, tone(p.fascia![2], 0.78));
  } else if (stone && at.most > top) put(L, R, top, Math.min(at.most, top + 0.16), at.back, face, stone, tile);
  const wallAt = (v: number) => (band && v > band[0] && v < band[1] ? face + 0.05 : face);

  if (p.awning) awning(p.awning, move, at, boxes);
  let signed = false;
  for (const s of p.signs ?? []) {
    const [l, r, b, t] = move(s.at);
    const look: SignLook = [s.font, s.small ?? "", s.edge ?? ""];
    if (r - l < 0.12 || t - b < 0.05) continue;
    if (s.type === "blade") {
      closer.blades.push({ at: [l, r, b, t], board: s.board ?? "#f2efe6", ink: s.ink, look, text: s.text });
      continue;
    }
    let out = wallAt((b + t) / 2);
    if (s.type === "window") out = -0.04;
    else if (s.type === "awning" && p.awning) {
      const a = move(p.awning.at);
      const edge = p.awning.shape === "box" ? [a[2], a[3]] : [a[2], a[2] + valance(a)];
      const [x0, x1] = [Math.max(l, a[0] + 0.05), Math.min(r, a[1] - 0.05)];
      if (x1 - x0 < 0.3) continue;
      signs.push([x0, x1, cm(Math.max(edge[0] + 0.02, Math.min(b, edge[1] - 0.2))), cm(edge[1] - 0.02), cm(p.awning.out + face + 0.025), s.ink, s.text, undefined, look]);
      signed = true;
      continue;
    } else if (s.type === "letters") out += 0.035;
    else {
      const deep = s.type === "box" ? 0.2 : 0.05;
      // A lit box stands in a metal case, a board has at most a thin border.
      put(l - 0.025, r + 0.025, b - 0.025, t + 0.025, Math.min(out, at.back + 0.1), out + deep - 0.008, s.edge ?? (s.type === "box" ? "#8b8e90" : tone(s.board ?? "#f2efe6", 0.8)));
      put(l, r, b, t, out + deep - 0.01, out + deep, s.board ?? "#f2efe6");
      out += deep;
    }
    signs.push([l, r, b, t, cm(out + 0.008), s.ink, s.text, s.type === "board" || s.type === "box" ? (s.board ?? "#f2efe6") : undefined, look]);
    signed = true;
  }
  if (p.lamps) closer.lamps = p.lamps.length > 3 ? [p.lamps[0], p.lamps[1], p.lamps[2], p.lamps[3]! + at.foot] : p.lamps;
  closer.outside = (p.outside ?? []).map(([kind, l, r, color]) => [kind, cm(l + at.left), cm(r + at.left), color]);
  const front: ShopFront = { ...base, opening, panes, ...(door ? { door } : {}), frame, signed, busy: [], closer };
  return { front, boxes, signs };
}

const valance = (a: Rect) => Math.min(0.3, Math.max(0.16, (a[3] - a[2]) * 0.3));

/** Cloth over the front: strips of one or two colours that fall towards the street, and their edge. */
function awning(a: NonNullable<Portrait["awning"]>, move: (r: Rect) => Rect, { face }: Place, boxes: Box[]) {
  const [l, r, b, t] = move(a.at);
  const w = r - l,
    mid = (l + r) / 2,
    out = a.out;
  if (w < 0.4 || t - b < 0.1) return;
  const box = (x: number, y: number, z: number, wide: number, tall: number, deep: number, color: string, tilt = 0) =>
    boxes.push([cm(x), cm(y), cm(z + face), cm(wide), cm(tall), cm(deep), color, cm(-tilt), 0]);
  if (a.shape === "folded") {
    box(mid, t - 0.09, 0.1, w, 0.17, 0.2, a.color);
    box(mid, t - 0.17, 0.19, w, 0.05, 0.05, tone(a.color, 0.8));
    return;
  }
  const drop = a.shape === "box" ? 0 : valance([l, r, b, t]);
  const edge = b + drop;
  const n = a.stripe ? Math.max(3, Math.round(w / 0.28) | 1) : 1;
  const sheets: [z0: number, y0: number, z1: number, y1: number][] =
    a.shape === "box"
      ? [[0, t, out, t - 0.02]]
      : a.shape === "dome"
        ? Array.from({ length: 4 }, (_, i) => [i, i + 1].flatMap((k) => [out * Math.sin((k * Math.PI) / 8), edge + (t - edge) * Math.cos((k * Math.PI) / 8)]) as [number, number, number, number])
        : [[0, t, out, edge]];
  for (let i = 0; i < n; i++) {
    const color = i % 2 && a.stripe ? a.stripe : a.color,
      x = l + ((i + 0.5) * w) / n;
    for (const [z0, y0, z1, y1] of sheets) box(x, (y0 + y1) / 2, (z0 + z1) / 2, w / n, 0.02, Math.hypot(z1 - z0, y0 - y1) + 0.02, color, Math.atan2(y0 - y1, z1 - z0));
    box(x, a.shape === "box" ? (b + t) / 2 : b + drop / 2, out, w / n, a.shape === "box" ? t - b : drop, 0.025, a.shape === "box" ? color : tone(color, 0.93));
  }
  const steps = a.shape === "box" ? 1 : 5;
  for (let i = 0; i < steps; i++) {
    const f = (i + 0.5) / steps;
    const high = a.shape === "box" ? t : a.shape === "dome" ? edge + (t - edge) * Math.sqrt(1 - f * f) : t - (t - edge) * f;
    for (const x of [l + 0.012, r - 0.012]) box(x, (b + high) / 2, out * f, 0.024, high - b - 0.01, out / steps + 0.002, tone(a.color, 0.8));
  }
}

const rectOf = ([x, y, , w, h]: Box): Rect => [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
const overlap = (a: number, b: number, c: number, d: number) => Math.min(b, d) - Math.max(a, c);

/** Leaves out some boxes of a drawing and keeps what refers to the others by number. */
export function withoutBoxes(d: Drawing, gone: Set<number>): Drawing {
  if (!gone.size) return d;
  const before = [0];
  d.boxes.forEach((_, i) => before.push(before[i] + (gone.has(i) ? 0 : 1)));
  return {
    ...d,
    boxes: d.boxes.filter((_, i) => !gone.has(i)),
    ...(d.path === undefined ? {} : { path: before[d.path] }),
    ...(d.paths ? { paths: d.paths.map((i) => before[i]) } : {}),
    ...(d.parts ? { parts: d.parts.map(([kind, from, to, ...rest]) => [kind, before[from], before[to], ...rest] as NonNullable<Drawing["parts"]>[number]) } : {}),
  };
}

/** The boxes and signs before one opening of a drawn wall that a portrait replaces. */
export function replaced(d: Drawing, opening: Rect, portrait: Portrait) {
  const [l, r, low, t] = opening;
  const gone = new Set<number>();
  const held = new Set([d.path ?? [], d.paths ?? []].flat());
  for (const [, from, to] of d.parts ?? []) for (let i = from; i < to; i++) held.add(i);
  const over = (b: Rect) => overlap(b[0], b[1], l - 0.3, r + 0.3) > 0.55 * (b[1] - b[0]);
  const lettered = Boolean(portrait.signs?.length);
  // Signs of a portrait count from the left end of its opening.
  const covered = (b: Rect) => (portrait.signs ?? []).some(({ type, at }) => type !== "blade" && overlap(b[0], b[1], at[0] + l, at[1] + l) > 0.2 && overlap(b[2], b[3], at[2], at[3]) > 0.1);
  const signs = (d.signs ?? []).filter(([x0, x1, y0, y1]) => !(lettered && (over([x0, x1, y0, y1]) || covered([x0, x1, y0, y1])) && y0 > (portrait.bays.length ? low : t - 1.2) && y0 < t + 1.9));
  for (const s of d.signs ?? [])
    if (!signs.includes(s))
      d.boxes.forEach((b, i) => {
        if (!held.has(i) && b[2] > 0 && b[2] < 0.5 && !b[7] && rectOf(b).every((v, k) => Math.abs(v - (s[k] as number)) < 0.2)) gone.add(i);
      });
  // Cloth on posts belongs to the porch it covers, and stays.
  const before = d.boxes.flatMap((b, i) => {
    const q = rectOf(b);
    return !held.has(i) && b[2] > 0.15 && q[2] > t - 0.9 && q[3] < t + 1.6 && q[0] > l - 1 && q[1] < r + 1 && over(q) ? [i] : [];
  });
  const cloth = before.some((i) => d.boxes[i][7]);
  const posts = d.rods.some(([p, q]) => [p, q].some(([x, y, z]) => z > 0.3 && x > l - 0.8 && x < r + 0.8 && y > t - 0.7 && y < t + 0.9));
  if (cloth && !posts) for (const i of before) gone.add(i);
  return { gone, signs, covered: cloth && posts };
}
